// Command palette (/ or Ctrl/⌘+K): fuzzy jump to any realm, persona, point of interest here, or stone (searched live).
import { setColorVar } from './color.js';
const MAX = 14;

/** Subsequence fuzzy score; higher is better, -1 is no match. Returns [score, matched indexes]. */
export function fuzzy(q, text) {
  q = q.toLowerCase(); const t = String(text || '').toLowerCase();
  if (!q) return [0, []];
  const at = t.indexOf(q);
  if (at >= 0) { const word = at === 0 || /[\s\-·(]/.test(t[at - 1]); return [200 - at * 2 + (word ? 60 : 0) - (t.length - q.length) * 0.2, [...Array(q.length)].map((_, i) => at + i)]; }
  let score = 0, ti = 0, run = 0; const idx = [];
  for (const c of q) {
    const f = t.indexOf(c, ti);
    if (f < 0) return [-1, []];
    run = f === ti ? run + 1 : 0;
    score += 4 + run * 6 + (f === 0 || /[\s\-·]/.test(t[f - 1]) ? 10 : 0) - Math.min(8, f - ti);
    idx.push(f); ti = f + 1;
  }
  if (idx[idx.length - 1] - idx[0] > q.length * 2 + 1) return [-1, []];      // scattered letters are not a match
  return [score - t.length * 0.1, idx];
}

export function createPalette(ctx, ui) {
  const { h, glyph, cap } = ui;
  const scrim = h('div', { class: 'scrim pal-scrim', 'aria-hidden': 'true' });
  const input = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'pal-list', 'aria-autocomplete': 'list', 'aria-label': 'Go to a realm, persona, place or stone',
    placeholder: 'Go to a realm, persona, place or stone…', autocomplete: 'off', spellcheck: 'false' });
  const list = h('ul', { class: 'pal-list', id: 'pal-list', role: 'listbox', 'aria-label': 'Results' });
  const el = h('section', { class: 'palette panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Command palette', 'aria-hidden': 'true' },
    h('div', { class: 'pal-in' }, h('span', { html: glyph('search') }), input), list,
    h('footer', { class: 'pal-foot' }, h('span', {}, h('kbd', { text: '↑↓' }), 'choose'), h('span', {}, h('kbd', { text: '↵' }), 'go'), h('span', {}, h('kbd', { text: 'Esc' }), 'close')));

  let open = false, items = [], sel = 0, stones = [], stoneQ = '', stoneState = 'idle', timer = 0, ret = null, seq = 0;

  scrim.addEventListener('click', () => close());
  input.addEventListener('input', () => { sel = 0; render(); searchStones(); });
  el.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); move(ev.key === 'ArrowDown' ? 1 : -1); }
    else if (ev.key === 'Enter') { ev.preventDefault(); choose(items[sel]); }
    else if (ev.key === 'Tab') { ev.preventDefault(); move(ev.shiftKey ? -1 : 1); }
    if (ev.key !== 'Escape') ev.stopPropagation();
  });

  const visitor = () => !!ui.caps && ui.caps.role === 'reader';
  function searchStones() {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 3) { stones = []; stoneState = 'idle'; stoneQ = ''; render(); return; }
    if (q === stoneQ) return;
    if (visitor()) { stones = []; stoneState = 'sealed'; stoneQ = q; render(); return; }      // a visitor: the answer is known, so it is not asked for
    stoneState = 'wait'; render();
    timer = setTimeout(async () => {
      const my = ++seq;
      let res = null, sealed = false;
      try { res = await ctx.api.search(q); } catch (e) { res = null; sealed = !!e && (e.status === 403 || e.status === 404); }
      if (my !== seq || !open) return;
      stoneQ = q;
      stones = res ? [...(res.stones || []), ...(res.shattered || []).map(s => ({ ...s, shattered: true }))].filter(s => s && s.id != null && s.persona) : [];
      stoneState = res ? 'done' : sealed ? 'sealed' : 'fail';
      render();
    }, 280);
  }

  function candidates(typed = false) {
    const out = [];
    for (const r of ui.REALMS) if (!r.owner || ui.forgeOpen) out.push({ group: 'Realms', glyphName: r.glyph, name: r.title, sub: r.sub, keys: [r.title, r.id], run: () => ctx.go(r.route) });
    for (const r of ui.places()) out.push({ group: 'Realms', glyphName: r.glyph, name: r.title, sub: r.sub, keys: [r.title, r.route.slice(2)], run: () => ctx.go(r.route) });
    if (typed) for (const r of ui.rooms()) out.push({ group: 'Realms', glyphName: r.glyph, name: r.title, sub: r.sub, keys: r.keys, run: () => ctx.go(r.route) });          // the rooms of a great house: found by name, never all of them at once
    for (const p of ui.personas) {
      const name = p.display_name || cap(p.persona);
      out.push({ group: 'Personas', mono: (name.replace(/^the\s+/i, '')[0] || '?').toUpperCase(), hue: p.palette && p.palette.primary, name, sub: p.title || 'Temple of ' + name,
        keys: [name, p.persona, p.title || ''], weight: (p.glory || 0) * 3, run: () => ctx.go('#/temple/' + p.persona) });
    }
    if (ctx.songs) out.push({ group: 'Here', glyphName: 'play', weight: 4, ...ctx.songs.entry() });
    for (const q of (ui.realm && ui.realm.pois) || []) {
      if (q.kind === 'shrine' && ui.personas.some(p => p.persona === q.id)) continue;       // the persona row already covers it
      out.push({ group: 'Here', glyphName: ui.kindGlyph(q.kind), name: q.title || cap(q.kind), sub: cap(q.kind === 'shrine' ? 'temple' : q.kind || 'place') + ' · in this realm', keys: [(q.title || '').split(',')[0], q.title || '', q.kind || ''], weight: 20, run: () => ui.goPoi(q) });
    }
    return out;
  }

  function mark(text, idx) {
    if (!idx || !idx.length) return [text];
    const s = new Set(idx), out = []; let buf = '', on = false;
    for (let i = 0; i < text.length; i++) {
      const m = s.has(i);
      if (m !== on) { if (buf) out.push(on ? h('mark', { text: buf }) : buf); buf = ''; on = m; }
      buf += text[i];
    }
    if (buf) out.push(on ? h('mark', { text: buf }) : buf);
    return out;
  }

  function render() {
    const q = input.value.trim().replace(/^\/+/, '');
    let ranked;
    if (!q) {
      ranked = candidates().filter(c => c.group !== 'Personas').concat(candidates().filter(c => c.group === 'Personas').sort((a, b) => b.weight - a.weight).slice(0, 4).map(c => ({ ...c, group: 'Brightest temples' })));
    } else {
      ranked = [];
      for (const c of candidates(true)) {
        const s = Math.max(...c.keys.map((k, i) => { const [v] = fuzzy(q, k); return v < 0 ? -1 : v - Math.min(i, 3) * 5; }));
        if (s < 0) continue;
        const [, idx] = fuzzy(q, c.name);
        ranked.push({ ...c, score: s + (c.weight || 0) * 0.3, idx });
      }
      ranked.sort((a, b) => b.score - a.score);
      ranked = ranked.slice(0, MAX);
      const order = ['Here', 'Realms', 'Personas'];
      // keep the best group first, then the rest in their natural order
      const best = ranked[0] && ranked[0].group;
      ranked.sort((a, b) => (a.group === best ? -1 : 0) - (b.group === best ? -1 : 0) || order.indexOf(a.group) - order.indexOf(b.group) || b.score - a.score || a.name.localeCompare(b.name, undefined, { numeric: true }));
    }
    // "summon <name>", "dismiss", or a name: the bell's own lines (ui/bell.js); a command stands first, a name's line after the rest
    const calls = q ? ctx.bell?.rows?.(q) || [] : [];
    if (calls.length) ranked = calls[0].command ? [...calls, ...ranked] : [...ranked, ...calls];
    for (const s of stones.slice(0, 8)) {
      ranked.push({ group: 'Stones', glyphName: 'stone', name: s.claim || 'stone ' + s.id, claim: true, sub: `${ui.personaName(s.persona)}${s.value && s.value.stage ? ' · ' + s.value.stage : ''}${s.value && typeof s.value.value === 'number' ? ' ' + s.value.value.toFixed(2) : ''}${s.shattered ? ' · shattered' : ''}`,
        run: () => ctx.go(`#/temple/${s.persona}/stone/${s.id}`) });
    }
    items = ranked;
    if (sel >= items.length) sel = Math.max(0, items.length - 1);
    list.textContent = '';
    let group = null;
    items.forEach((it, i) => {
      if (it.group !== group) { group = it.group; list.append(h('li', { class: 'pal-group', role: 'presentation', text: group })); }
      const li = h('li', { class: 'pal-opt', role: 'option', id: 'pal-o' + i, 'aria-selected': String(i === sel) },
        it.mono ? setColorVar(h('span', { class: 'mono', text: it.mono, 'aria-hidden': 'true' }), '--hue', it.hue) : h('span', { class: 'row-glyph', html: glyph(it.glyphName), 'aria-hidden': 'true' }),
        h('span', { class: 'row-main' }, h('span', { class: 'row-name' + (it.claim ? ' pal-claim' : '') }, ...(it.claim ? [it.name] : mark(it.name, it.idx))), it.sub ? h('span', { class: 'row-sub', text: it.sub }) : ''),
        h('span', { class: 'ret', text: '↵', 'aria-hidden': 'true' }));
      li.addEventListener('pointermove', () => { if (sel !== i) { sel = i; paint(); } });
      li.addEventListener('click', () => choose(it));
      list.append(li);
    });
    if (stoneState === 'sealed') list.append(h('li', { class: 'pal-note', text: 'Searching the stones is for the owner only. Their temples stand open: go and read what is set there.' }));
    else if (q && !items.length && stoneState !== 'wait') list.append(h('li', { class: 'pal-note', text: q.length < 3 ? 'Nothing by that name. Type a little more to search the stones too.' : 'Nothing answers to that, not even among the stones.' }));
    else if (stoneState === 'wait') list.append(h('li', { class: 'pal-note', text: 'Searching the stones…' }));
    else if (stoneState === 'fail') list.append(h('li', { class: 'pal-note', text: 'The stones could not be searched just now.' }));
    else if (stoneState === 'done' && !stones.length && q.length >= 3) list.append(h('li', { class: 'pal-note', text: 'No stone speaks of that.' }));
    else if (!q) list.append(h('li', { class: 'pal-note', text: visitor() ? 'Type the name of a realm, a persona or a place.' : 'Type a name, or three letters of a thought to search the stones.' }));
    paint();
  }
  function paint() {
    list.querySelectorAll('.pal-opt').forEach((li, i) => li.setAttribute('aria-selected', String(i === sel)));
    const cur = list.querySelector('#pal-o' + sel);
    if (cur) { input.setAttribute('aria-activedescendant', cur.id); cur.scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  }
  function move(d) { if (!items.length) return; sel = (sel + d + items.length) % items.length; paint(); }
  function choose(it) { if (!it) return; close(); it.run(); }

  async function openPalette(q = '') {
    if (!open) {
      open = true; ret = document.activeElement;
      el.classList.add('on'); scrim.classList.add('on'); el.setAttribute('aria-hidden', 'false');
      ui.pushLayer({ name: 'palette', modal: true, close: () => close() });
    }
    input.value = q; sel = 0; stones = []; stoneQ = ''; stoneState = 'idle';
    render();
    setTimeout(() => open && input.focus({ preventScroll: true }), 40);
    if (!ui.personas.length) { await ui.loadPersonas(); if (open) render(); }
    if (q) searchStones();
  }
  function close() {
    if (!open) return;
    open = false; seq++; clearTimeout(timer);
    el.classList.remove('on'); scrim.classList.remove('on'); el.setAttribute('aria-hidden', 'true');
    ui.popLayer('palette');
    if (el.contains(document.activeElement)) (ret && ret !== document.body && document.contains(ret) ? ret : document.getElementById('view'))?.focus?.({ preventScroll: true });
  }
  return { el, scrim, open: openPalette, close, get isOpen() { return open; }, setRealm() { if (open) render(); } };
}
