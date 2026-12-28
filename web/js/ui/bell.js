// The bell: ask somebody to come to where you stand (docs/SUMMON.md).  A small bell in the corner, G, "/summon celina", or his
// own words in a talk.  The list, the honest line beside the bell, and nothing else: how they come is figure/summon.js, which
// is loaded when the bell is first rung, so a visitor who never rings it loads nothing of it.
//
//   const bell = createBell(ctx);  ctx.bell = bell;
//   bell.open()  bell.close()  bell.isOpen
//   bell.ask('celina', { follow })  bell.send('celina')  bell.keep('celina', on)     -> { ok, say, … }, and the line says it
//   bell.rows('summon cel')         lines for the palette        bell.heard(text, persona)   words said in a talk
import { h, glyph, cap } from './hud.js';
import { setColorVar } from './color.js';
import { wordsFor, lineFor } from './summon-words.js';

const LAST = 'empyrean-last-called', SHOWN = 8;

export function createBell(ctx) {
  const { ui, corner } = ctx.hud, { ls } = ui;
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'js/ui/bell.css'; document.head.appendChild(l); }
  let S = null, loading = null, open = false, sel = 0, rows = [], status = null, lineT = 0, ret = null;

  const btn = h('button', { class: 'orb minor bell', type: 'button', 'aria-label': 'Ask somebody to come to you', 'aria-expanded': 'false', 'aria-pressed': 'false', title: 'Ask somebody to come to you  (G)', html: glyph('bell') });
  corner.insertBefore(btn, corner.children[1] || null);
  ui.addControls(ui.touch ? [['Bell', 'ask somebody to come']] : [['G', 'ask somebody to come'], ['F', 'follow me'], ['L', 'lead the way']]);
  const line = h('div', { class: 'bell-line', role: 'status', 'aria-live': 'polite' }), wrap = h('div', { class: 'bell-spot' }); btn.replaceWith(wrap); wrap.append(btn, line);
  const input = h('input', { type: 'text', class: 'bell-in', autocomplete: 'off', spellcheck: 'false', placeholder: 'Who shall come?', 'aria-label': 'Who shall come to you', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'bell-list', maxlength: '60' });
  const mates = h('div', { class: 'bell-mates' }), list = h('ul', { class: 'bell-list', id: 'bell-list', role: 'listbox', 'aria-label': 'Who can come' }), foot = h('p', { class: 'bell-foot' }), many = h('button', { class: 'btn quiet bell-many', type: 'button', text: 'A gathering of minds: call several…', hidden: '' });
  const el = h('section', { class: 'bell-card panel', role: 'dialog', 'aria-label': 'Ask somebody to come to you', hidden: '' }, mates, input, list, foot, many);
  document.getElementById('hud').append(el); el.classList.add('ui-live'); el.hidden = true;

  const need = () => (S ? Promise.resolve(S) : (loading ||= import('../figure/summon.js').then(m => {
    S = m.createSummon(ctx); ctx.summon = S;
    S.on('*', ev => { if (ctx.circle?.walks(ev.persona) || (ctx.circle?.holds(ev.persona) && S._of(ev.persona)?.after)) { mark(); if (open) paint(); return; }      // (one of several who walk with him: their own strip says who is there)
      if (S._of(ev.persona)?.led) line.classList.remove('on'); else if (performance.now() > firm || ev.type === 'gone' || ev.type === 'leaving') say(ev.say, { here: 6, waits: 9, gone: 3, follow: 5 }[ev.type] || 0, ev.type === 'here' && ui.canChat() && !ui.touch ? 'T to speak' : ''); mark(); if (open) paint(); });
    return S;
  }).catch(e => { loading = null; console.warn('the bell:', e && e.message); throw e; })));
  const folk = () => ui.personas.filter(p => p.persona !== 'commons' && ctx.comes(p.persona));            // (the Commons is a hall, not somebody; who has no body yet cannot come: core/local.js, whoComes)
  const nameOf = p => (p ? p.display_name || cap(p.persona) : '');
  const known = () => folk().map(p => ({ id: p.persona, names: [nameOf(p)] }));
  const company = () => (S ? S.list().filter(c => c.state !== 'leaving') : []);
  const onWay = c => c.state === 'asked' || c.state === 'coming', standing = c => !onWay(c);

  /** keep: so many seconds nothing about where they are takes its place (a sentence he is to read, while they set out). */
  let firm = 0;
  function say(text, secs = 0, more = '', keep = 0) { firm = keep ? performance.now() + keep * 1000 : 0; line.textContent = ''; line.append(h('span', { text })); if (more) line.append(h('em', { text: more })); line.classList.add('on'); clearTimeout(lineT); if (secs) lineT = setTimeout(rest, secs * 1000); }
  /** Nothing more to say of the last thing: whoever is still on the way is named, else the line goes. */
  function rest() { const c = company().find(onWay); if (c) say(c.say); else line.classList.remove('on'); }
  /** Rung again while they are on their way: they are still coming, and nobody is sent home by it. */
  const patience = () => { const c = company().find(onWay); if (c) say(c.say, 5); return !!c; };
  function mark() { const n = company().length; btn.setAttribute('aria-pressed', String(!!n)); btn.classList.toggle('waiting', company().some(onWay)); }

  /** Where each one is now, as far as this page honestly knows it. */
  function whereIs(p) {
    const c = company().find(x => x.persona === p.persona); if (c) return c.state === 'here' ? 'with you' : c.state === 'waits' ? 'waits close by' : 'on the way to you';
    const r = ctx.realm, lives = r && r.living; if (lives && lives.state === 'in' && r.avatar && r.avatar.persona === p.persona) return 'here, at home';
    const pr = ctx.hud.state.presence, d = pr && pr.dream; if (d && d.active && d.persona === p.persona) return 'dreaming, in the ' + (p.title || 'temple');
    return 'at home, ' + (p.title ? 'in the ' + p.title.replace(/^the /i, '') : 'in the temple');
  }
  /** Come with me, or stay: the one switch is "Follow me" (together.js); the bell only knows it too. */
  const keepOn = (p, on) => (ctx.together ? ctx.together.follow(p, on) : api.keep(p, on));
  const away = p => !!(status && status.available && status.available[p.persona] === false);
  function ranked() {
    const last = ls.get(LAST, ''), q = input.value.trim().toLowerCase(), w = p => (p.persona === last ? 1e6 : p.persona === 'celina' ? 1e5 : Number(p.glory) || 0) - (away(p) ? 1e7 : 0);
    let l = folk().filter(p => !company().some(c => c.persona === p.persona));
    if (q) l = l.filter(p => [p.persona, nameOf(p), p.title || ''].some(s => s.toLowerCase().split(/\s+/).some(x => x.startsWith(q)) || s.toLowerCase().startsWith(q)));
    return l.sort((a, b) => w(b) - w(a) || nameOf(a).localeCompare(nameOf(b)));
  }
  const faces = new Map();
  function face(p) {
    const box = setColorVar(h('span', { class: 'mono bell-face', 'aria-hidden': 'true', text: (nameOf(p).replace(/^the\s+/i, '')[0] || '?').toUpperCase() }), '--hue', p.palette && p.palette.primary);
    const put = f => { if (!f) return; const i = new Image(); i.alt = ''; i.decoding = 'async'; i.onload = () => { const [fx, fy, fh] = Array.isArray(f.face) && f.face.length === 3 ? f.face : [0.5, 0.38, 0.6], S0 = 40, H = S0 / Math.max(0.3, Math.min(1, fh * 1.1)), W = H * i.naturalWidth / i.naturalHeight; i.style.width = W + 'px'; i.style.height = H + 'px'; i.style.left = Math.min(0, Math.max(S0 - W, S0 / 2 - fx * W)) + 'px'; i.style.top = Math.min(0, Math.max(S0 - H, S0 / 2 - fy * H)) + 'px'; box.textContent = ''; box.append(i); }; i.src = f.url; };
    const key = p.persona; if (faces.has(key)) { faces.get(key).then(put); return box; }
    const got = need().then(s => s.portraitOf(key)).catch(() => null); faces.set(key, got); got.then(put); return box;
  }
  function paint() {
    const here = company(); mates.textContent = '';
    for (const c of here) {
      const go = h('button', { class: `btn ${onWay(c) ? 'quiet' : 'primary'} bell-home`, 'data-on-way': onWay(c) ? '1' : null, type: 'button', text: onWay(c) ? 'No need to come' : 'Thank you, that is all' }), with_ = h('button', { class: 'btn quiet bell-with', type: 'button', role: 'switch', 'aria-checked': String(!!c.follow), text: 'Come with me' });
      go.addEventListener('click', () => { api.send(c.persona); close(); }); with_.addEventListener('click', () => { keepOn(c.persona, !c.follow).then(() => { if (open) paint(); }); });
      mates.append(h('div', { class: 'bell-mate' }, face(ui.personas.find(p => p.persona === c.persona) || { persona: c.persona, display_name: c.name }), h('div', { class: 'bell-say' }, h('b', { text: c.name }), h('span', { text: c.say.replace(c.name + ' ', '') })), h('div', { class: 'bell-acts' }, go, with_)));
    }
    mates.hidden = !here.length; rows = ranked(); const more = rows.length - SHOWN; rows = rows.slice(0, SHOWN); if (sel >= rows.length) sel = Math.max(0, rows.length - 1);
    if (sel < 0 && (input.value.trim() || !here.some(onWay))) sel = 0;               // (-1: somebody is on the way, nobody else is chosen until he chooses)
    list.textContent = '';
    rows.forEach((p, i) => {
      const no = away(p), li = h('li', { class: 'pal-opt bell-opt', role: 'option', id: 'bell-o' + i, 'aria-selected': String(i === sel), 'aria-disabled': String(no) }, face(p),
        h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: nameOf(p) }), h('span', { class: 'row-sub', text: no ? 'does not answer just now' : whereIs(p) })), h('span', { class: 'ret', text: '↵', 'aria-hidden': 'true' }));
      li.addEventListener('pointermove', () => { if (sel !== i) { sel = i; mark2(); } }); li.addEventListener('click', () => choose(p)); list.append(li);
    });
    foot.textContent = !ui.personas.length ? 'Nobody can be asked just now.' : !rows.length ? 'Nobody by that name can be asked.' : more > 0 ? `and ${more} more: type a name` : ''; foot.hidden = !foot.textContent; mark2();
  }
  function mark2() { [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === sel))); if (rows.length && sel >= 0) input.setAttribute('aria-activedescendant', 'bell-o' + sel); else input.removeAttribute('aria-activedescendant'); }
  async function choose(p) { if (!p) return; if (away(p)) { say(`${nameOf(p)} does not answer just now`, 5); return; } close(); await api.ask(p.persona); }

  async function openCard() {
    if (open) return; open = true; ret = document.activeElement; sel = company().some(onWay) ? -1 : 0; input.value = ''; el.hidden = false; btn.setAttribute('aria-expanded', 'true');
    ui.pushLayer({ name: 'bell', close }); need().catch(() => {}); ctx.chat?.several?.().then(y => { many.hidden = !y; }); if (!ui.personas.length) await ui.loadPersonas(); if (!open) return; paint(); requestAnimationFrame(() => el.classList.add('on'));
    const first = company().some(onWay) ? null : mates.querySelector('.bell-home'); (first || input).focus({ preventScroll: true });
    try { status = await ctx.once('chatStatus', () => ctx.api.chatStatus(), true); } catch (e) { status = null; } if (open) paint2();
  }
  // (who answers is known a moment later: the list is painted again, what he has in his hand keeps the focus)
  function paint2() { const f = document.activeElement, was = f && f.classList.contains('bell-home'); paint(); if (was) mates.querySelector('.bell-home')?.focus({ preventScroll: true }); }
  function close() { if (!open) return; open = false; el.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); ui.popLayer('bell'); setTimeout(() => { if (!open) el.hidden = true; }, 240); (ret && ret !== document.body && !el.contains(ret) && document.contains(ret) ? ret : document.getElementById('view'))?.focus?.({ preventScroll: true }); }

  many.hidden = true; many.addEventListener('click', () => { close(); ctx.chat?.gather?.().catch?.(() => say('That could not be opened just now', 5)); });
  btn.addEventListener('click', () => (open ? close() : openCard()));
  document.addEventListener('pointerdown', ev => { if (open && !el.contains(ev.target) && !wrap.contains(ev.target)) close(); }, true);
  input.addEventListener('input', () => { sel = 0; paint(); });
  el.addEventListener('keydown', ev => {
    const k = ev.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') { ev.preventDefault(); if (rows.length) { sel = sel < 0 ? (k === 'ArrowDown' ? 0 : rows.length - 1) : (sel + (k === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length; mark2(); } if (document.activeElement !== input) input.focus({ preventScroll: true }); }
    else if (k === 'Enter' && document.activeElement === input) { ev.preventDefault(); if (sel < 0) { close(); patience(); } else choose(rows[sel]); }
    // the bell again, nothing typed yet: the card closes (unless somebody's name begins so)
    else if ((k === 'g' || k === 'G') && !ev.ctrlKey && !ev.metaKey && !ev.altKey && document.activeElement === input && !input.value && !folk().some(p => [p.persona, nameOf(p).toLowerCase()].some(n => n.startsWith('g')))) { ev.preventDefault(); if (!ev.repeat) { close(); patience(); } }
    else if (k === 'Tab') ui.trapTab(ev, el);
    if (k !== 'Escape') ev.stopPropagation();
  });
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  window.addEventListener('keydown', ev => {
    if (ctx.shot || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || typing() || (ev.key !== 'g' && ev.key !== 'G') || document.body.classList.contains('veiled')) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (!open) { openCard(); return; }
    const c = company().find(x => standing(x) && !x.band); close(); if (c) api.send(c.persona); else patience();              // the bell again: thank you, that is all
  }, true);

  const api = {
    say, open: openCard, close, get isOpen() { return open; }, get summon() { return S; }, load: need,
    async ask(p, o = {}) {
      let s; try { s = await need(); } catch (e) { say('The bell does not ring just now', 5); return { ok: false, why: 'code', say: 'The bell does not ring just now' }; }
      const r = await s.summon(p, o); if (r.ok) { ls.set(LAST, String(p)); if (!r.already && !o.quiet) { try { ctx.audio?.bell?.(); } catch (e) { /* silent */ } } if (r.already || /two at a time/.test(r.say)) say(r.say, 5); } else say(r.say, 6); mark(); return r;
    },
    async send(p) { if (!S) return { ok: false, say: 'Nobody is with you' }; if (p && S._of(p)?.band && ctx.circle) { await ctx.circle.home(p); mark(); return { ok: true, say: '' }; } const r = S.dismiss(p || null); if (!r.ok) say(r.say, 4); mark(); return r; },
    async keep(p, on = true) { if (!S) return { ok: false, say: 'Nobody is with you' }; const r = S.follow(p || null, on); say(r.say, 5); return r; },
    /** What a talk says to somebody: the few short sentences of summon-words.js. The words go to the persona all the same. */
    heard(text, persona) {
      const w = wordsFor(text, known()); if (!w) return null; if (w.also) { [w.who, ...w.also].forEach((q, i) => api.does({ ...w, also: null, who: q }, persona, i > 0)); return w; }      // "Celina and Tesla, come here"
      return api.does(w, persona);
    },
    does(w, persona, quiet = false) {
      const p = w.who || persona, in_ = company().some(c => c.persona === p); if (!p || !ctx.comes(p)) return null;
      if (w.do === 'lead') { if (!ctx.together) return null; if (!quiet) ctx.together.lead({ persona: p, to: w.to || null, quiet: !!w.to });      // ("take me to Paris": a thing said, not a place here; two are asked: the first leads)
        return { ...w, who: p }; }
      if (w.do === 'summon') { if (!in_) api.ask(p, { quiet }); } else if (w.do === 'follow') { if (ctx.together) ctx.together.follow(p, true); else if (in_) api.keep(p, true); else api.ask(p, { follow: true }); } else if (!in_) return null; else if (w.do === 'stay') keepOn(p, false); else api.send(p);
      return { ...w, who: p };
    },
    rows(q) {
      const w = lineFor(q, known()), here = company(), row = (name, sub, p, run, command) => ({ group: 'Company', glyphName: 'bell', name, sub, idx: null, command, run });
      if (w) {
        if (w.do === 'dismiss') return here.filter(c => !w.who || c.persona === w.who).map(c => row(`${c.name}: thank you, that is all`, c.name + ' goes home', c.persona, () => api.send(c.persona), true));
        if (w.do === 'follow' || w.do === 'stay') return here.filter(c => !w.who || c.persona === w.who).map(c => row(w.do === 'follow' ? `Come with me, ${c.name}` : `${c.name} stays here`, 'through every door, or not', c.persona, () => keepOn(c.persona, w.do === 'follow'), true));
        const ids = !w.rest ? ranked().slice(0, 5).map(p => p.persona) : w.maybe || (w.who ? [w.who] : []);
        return ids.slice(0, 5).map(id => ui.personas.find(p => p.persona === id)).filter(Boolean).map(p => row(`Ask ${nameOf(p)} to come to you`, whereIs(p), p.persona, () => api.ask(p.persona), true));
      }
      const t = q.trim().toLowerCase(); if (t.length < 3) return [];
      return folk().filter(p => nameOf(p).toLowerCase().startsWith(t) || p.persona.startsWith(t)).slice(0, 2).map(p => row(`Ask ${nameOf(p)} to come to you`, whereIs(p), p.persona, () => api.ask(p.persona), false));
    },
  };
  return api;
}
