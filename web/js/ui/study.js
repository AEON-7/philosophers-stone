// WHAT STANDS ON THE TABLE OF FORMS AND HANGS IN THE PICTURE FRAME, by whom, and since when.  world/places/einstein/display.js makes it when the room is raised for whoever has the switch `study`.
//   const s = createStudy(ctx, { forms, frame, him })     forms, frame: the two things (forms.js, frame.js)     him(): his figure when he is there himself, or null
//   s.forms, s.frame: what the two stops put on their cards (ui/inspector.js calls card())     s.tick(t): once a frame while one is in the room     s.dispose()
// Three ways in: a ```form or ```chart block of a reply (the talk hands its lines on and never reads them aloud: lib/talk-marks.js), his own words or his hand on the card, and what
// the blackboard's page holds.  Nothing is invented: a table shows the rows that were given, and under each stands where it is from.
// WHERE IT LIVES.  In this window's memory and nowhere else: not in the address, the title or the storage, and never sent.  A picture he hangs is read by this page only.  What a
// conversation showed is laid again from its own history after a reload.
import { THREE } from '../core/engine.js';
import { blocksOf } from '../lib/talk-marks.js';
import { FORMS, COLOURS, parseForm, parseChart, wish, plain } from '../world/places/einstein/display-lines.js';
import { whose } from './board.js';

export const WHO = 'einstein', PATIENCE = 12, KEPT = 12;
const DRAWINGS = { lightcone: 'The cone of light', lightclock: 'A clock made of light', net: 'A weight in the net', bend: 'Light passes a star', orbit: 'An orbit that does not close', spirals: 'Two bodies, turning', wave: 'A wave', train: 'The train', atom: 'An atom' };
// Folded under the question by splitNote in ui/chat.js. Keep a short reminder
// of the block syntax even after a harness has compressed the first turn.
export const NOTE = `[The blackboard is still there. This room also has a table of 3D forms and a picture frame.
When asked to show something, include the actual fenced block, not just a description. Explain in words outside the block; its contents are drawn, not spoken.
For the table use a \`\`\`form block with ONE line like: bulb n 8 twist 0 cut 0 (Mandelbulb), julia c1 -0.13 c2 -0.26 c3 0.85 c4 0.09, menger step 3 turn 0 cut 0 (Menger sponge), or plant angle 27 depth 7 thin 0.76 (tree). Only these four are supported. Optional extra lines: breathe n from 6 to 9 in 20 s; color lapis-gold, pearl-rose, verdigris or ember.
For frame data use a \`\`\`chart block. First line: line, bars, dots, number or table followed by a title. Then one command per line: source followed by the source, columns seconds | metres, then row 0 | 0 for each pair of values. Use only known or explicitly calculated values. Close each block with three backticks on their own line.]`;
const AGAIN = '[To show work use fenced blocks: board (title, math, axes, plot, picture), form (bulb, julia, menger or plant with parameters), chart (type and title, source, columns, row). One command per line. Explain outside the blocks.]';
const capital = s => String(s || '').replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, c => c.toUpperCase()), hour = at => (at ? ', ' + new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function createStudy(ctx, { forms, frame, him = () => null, poses = {} }) {
  if (!document.querySelector('link[href="js/ui/study.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'js/ui/study.css'; document.head.appendChild(l); }
  const say = t => ctx.hud?.toast?.(t), calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), off = [], paint = { forms: null, frame: null }, now = () => performance.now();
  let by = { house: true }, pieces = [], open = -1, last = -1e9, gone = false, hint = '';

  /* ------------------------------------------------------------------ the two things */
  function stand(form, from) { if (calm()) form.breathe = null; by = from; hint = ''; const p = forms.show(form); paint.forms?.(); return p.then(() => paint.forms?.()); }
  function hang(piece) { pieces.push(piece); if (pieces.length > KEPT) pieces.shift()?.bitmap?.close?.(); turnTo(pieces.length - 1); }
  function turnTo(i) { if (!pieces[i]) return; open = i; frame.hang(pieces[i]); paint.frame?.(); }
  /** Show the exhibit immediately, but don't divert him on the way to a queued lesson. */
  const walkTo = id => {
    const f = him(), slate = ctx.board?.state;
    if (!f || f.state.holds || f.state.pose === 'sit' || slate?.approaching || slate?.pen?.idle === false) return;
    try { f.errand?.(id); } catch (e) { /* he stays where he is */ }
  };

  /* ------------------------------------------------------------------ what a reply carries */
  let block = null, queue = [], chat = null, told = false, noted = false;
  const unmade = l => say(`The table cannot show ${l.join(' or ')} yet.`);
  function take(b, quiet) {
    const from = { persona: b.persona, at: quiet ? 0 : Date.now() };
    if (b.k === 'form') { const { form, unmade: u } = parseForm(b.lines); if (form) { stand(form, from); if (!quiet) walkTo('forms'); } else if (!quiet) { if (u.length) unmade(u); else say('He wanted to show a form, but the table could not read it. The lines are in the conversation.'); } }
    else { const { chart, why } = parseChart(b.lines); if (chart) { hang({ kind: 'chart', chart, title: chart.title || 'A table', source: `In ${capital(b.persona)}’s words${hour(from.at)}, not checked: ${chart.source || 'source not named'}` }); if (!quiet) walkTo('picture'); } else if (!quiet) say(`The table he sent could not be hung: ${why}.`); }
  }
  function heard(e) {
    if (e.open === 'form' || e.open === 'chart') block = { k: e.open, lines: [], persona: e.persona, after: e.after || 0, t: now() }; else if (block && 'line' in e && e.block === block.k) block.lines.push(e.line); else if (block && e.close === block.k) { queue.push(block); block = null; }
  }
  function history({ persona, items }) { told = items.some(m => m.by === 'you' && m.text.includes(NOTE.slice(0, 60))); queue = []; const got = {}; for (const m of items) if (m.by !== 'you') for (const b of blocksOf(m.text)) if (b.block === 'form' || b.block === 'chart') got[b.block] = b.lines; for (const k of Object.keys(got)) take({ k, lines: got[k], persona }, true); }
  function join() {
    const c = ctx.chat; if (!c || !c.on) return;
    if (c !== chat) { chat = c; off.push(c.on('block', heard), c.on('history', history), c.on('new', () => { told = false; }), c.on('lost', () => { told = false; }), c.on('stop', () => { block = null; queue = []; }), c.on('heard', e => { if (e.noted && noted) told = true; noted = false; })); }
    if (c.noteFor && !c.noteFor.study) {                                                    // the board's own note comes first; when the room is left it is alone again
      const was = c.noteFor, f = (p, o) => { const a = was(p, o); noted = !gone && p === WHO && !!a; return [a, noted ? (told ? AGAIN : NOTE) : ''].filter(Boolean).join('\n\n'); }; f.study = true; c.noteFor = f; off.push(() => { if (c.noteFor === f) c.noteFor = was; });
    }
  }

  /* ------------------------------------------------------------------ where the eye stands: the whole thing in the part of the window that is free */
  let fitted = '', looked = 0, at0 = null;
  function fit(t) {
    const th = ctx.nav?.state?.focused; if (th !== at0) { if (at0?.id === 'forms') delete at0.verb; if (th?.id === 'forms') th.verb = 'drag to turn it'; at0 = th; }
    const P = th && poses[th.id]; if (!P || ctx.shot || !ctx.nav.refocus) { fitted = ''; return; } if (Math.abs(t - looked) < 0.3) return; looked = t;
    const W = innerWidth, H = innerHeight, panel = ctx.chat && ctx.chat.isOpen ? document.querySelector('.ch:not(.mini)') : null, c = panel && panel.getBoundingClientRect(), r = (document.querySelector('.card.on') && ctx.hud?.freeRect && ctx.hud.freeRect(th)) || {}; let x0 = 0, y0 = 40, x1 = W, y1 = H;
    if (r.card) { if (r.card.x1 > W * 0.5) y1 = r.card.y0; else x0 = r.card.x1; } if (c && c.left > W * 0.4) x1 = Math.min(x1, c.left); else if (c) y1 = Math.min(y1, c.top);
    const fov = 50, f = H / 2 / Math.tan(fov * Math.PI / 360), d = Math.max(P.near, Math.min(P.far, Math.max(f * P.w / Math.max(160, x1 - x0), f * P.h / Math.max(140, y1 - y0)))), cx = (x0 + x1) / 2 - W / 2, cy = (y0 + y1) / 2 - H / 2, [dx, dz] = P.dir, a = -cx / f * d, right = [-dz, dx];
    const b = P.square ? Math.max(-0.9, Math.min(0.9, a)) : 0;             // (before a wall he steps aside and it stays square)
    const pose = { pos: [P.at[0] - dx * d + right[0] * b, P.eye, P.at[2] - dz * d + right[1] * b], look: [P.at[0] + right[0] * a, P.at[1] + cy / f * d, P.at[2] + right[1] * a], fov }, key = [...pose.pos, ...pose.look].map(v => v.toFixed(2)).join(); if (key !== fitted && ctx.nav.refocus(pose, 0.7)) { fitted = key; th.focus = { ...pose }; }
  }

  /* ------------------------------------------------------------------ his hand on the body: it turns, not he */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), view = ctx.engine.renderer.domElement; let drag = null;
  const listen = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); off.push(() => el.removeEventListener(ev, fn, o)); }, at = () => ctx.nav?.state?.focused?.id;
  listen(window, 'pointerdown', e => { if (e.target !== view || at() !== 'forms' || e.button) return; ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, ctx.engine.camera); if (!forms.under(ray)) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.stopImmediatePropagation(); e.preventDefault(); }, true);
  listen(window, 'pointermove', e => { if (!drag || e.pointerId !== drag.id) return; forms.spin((e.clientX - drag.x) * 0.008, (e.clientY - drag.y) * 0.006); drag.x = e.clientX; drag.y = e.clientY; e.stopImmediatePropagation(); }, true);
  for (const n of ['pointerup', 'pointercancel']) listen(window, n, e => { if (drag && e.pointerId === drag.id) { drag = null; e.stopImmediatePropagation(); } }, true);

  /* ------------------------------------------------------------------ the cards */
  const speak = (speakBtn) => speakBtn('Speak with Einstein', WHO, undefined, 'primary'), key = (h, t, label, fn) => h('button', { class: 'bd-key', type: 'button', 'aria-label': label, title: label, onclick: fn }, t), still = el => { el.addEventListener('keydown', e => { if (e.key === 'Escape') el.blur(); if (e.key !== 'Tab') e.stopPropagation(); }); return el; };
  const shown = (f, v) => (f.step >= 1 ? String(Math.round(v)) : v.toFixed(f.step < 0.05 ? 2 : 1)).replace('-', '\u2212');
  const formsCard = ({ h, btn, speakBtn, parts, acts, ghost, canChat }) => {
    parts.length = 0; const formula = h('p', { class: 'sd-formula' }), says = h('p', { class: 'sd-says' }), who = h('p', { class: 'sd-by' }), kinds = h('div', { class: 'sd-kinds', role: 'group', 'aria-label': 'Which form' }), rows = h('div', { class: 'sd-rows' }), info = h('p', { class: 'sd-hint', role: 'status' }), ask = still(h('input', { type: 'text', maxlength: '120', 'aria-label': 'Ask for a form', placeholder: 'a Menger sponge, cut open', autocomplete: 'off' }));
    const wished = () => { const t = ask.value.trim(); if (!t) return; const w = wish(t); if (w.form) { ask.value = ''; stand(w.form, { human: true }); } else { hint = w.unmade.length ? `The table cannot show ${w.unmade.join(' or ')} yet.` : 'It knows these four, and their colours.'; paint.forms?.(); } };
    ask.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); wished(); } });
    const buttons = Object.entries({ bulb: 'Mandelbulb', julia: 'Julia', menger: 'Menger', plant: 'Tree' }).map(([k, t]) => { const b = h('button', { type: 'button', onclick: () => { if (forms.form.kind !== k) stand({ ...plain(k), colour: forms.form.colour }, { human: true }); } }, t); b.dataset.k = k; return b; }); kinds.append(...buttons);
    let sliders = [], of = null; const build = () => { of = forms.form.kind; rows.textContent = ''; sliders = FORMS[of].set.filter(f => !f.quiet).map(f => { const id = 'sd-' + f.k, r = still(h('input', { type: 'range', id, min: String(f.from), max: String(f.to), step: String(f.step) })), o = h('output', { for: id }); r.addEventListener('input', () => { forms.set(f.k, Number(r.value)); by = { ...by, touched: true }; fill(); }); rows.append(h('div', { class: 'sd-row' }, h('label', { for: id }, f.name), r, o)); return { f, r, o }; }); };
    const small = (t, fn) => h('button', { type: 'button', onclick: fn }, h('span', {}, t)), breatheB = small('Let it breathe', () => { const f = forms.form, d = FORMS[f.kind].breath; forms.breathe(f.breathe ? null : { k: d[0], from: d[1], to: d[2], secs: d[3] }); fill(); }), turnB = small('Hold it still', () => { forms.turn(!forms.turning); fill(); }), colourB = small('Other colours', () => { const l = Object.keys(COLOURS); forms.colour(l[(l.indexOf(forms.form.colour) + 1) % l.length]); fill(); });
    parts.push(formula, says, kinds, rows, h('div', { class: 'sd-kinds sd-acts' }, breatheB, turnB, colourB), h('div', { class: 'sd-ask' }, ask, key(h, 'Show', 'Show this form', wished)), info, who); if (canChat) acts.push(speak(speakBtn));
    const fill = () => { const f = forms.form, F = FORMS[f.kind]; if (of !== f.kind) build(); formula.textContent = `${f.name || F.title}:  ${F.formula}`; says.textContent = F.says; who.textContent = by.house ? 'Worked out while you look. Choose, or ask.' : (by.persona ? `${capital(by.persona)} showed it${hour(by.at)}` : 'Your own') + (by.persona && by.touched ? ', changed by you' : '') + '. Gone when you close this window.';
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.k === f.kind)); for (const s of sliders) { const v = forms.now[s.f.k] ?? f.set[s.f.k], live = f.breathe?.k === s.f.k; if (document.activeElement !== s.r || live) s.r.value = String(live ? v : f.set[s.f.k]); s.o.textContent = shown(s.f, live ? v : f.set[s.f.k]); } breatheB.lastChild.textContent = f.breathe ? 'Stop breathing' : 'Let it breathe'; breatheB.hidden = calm(); turnB.lastChild.textContent = forms.turning ? 'Hold it still' : 'Let it turn'; info.textContent = hint; };
    fill(); if (!ghost) paint.forms = () => { if (who.isConnected) fill(); };                // (a card that is gone is not painted; the next one puts itself here)
  };
  let table = false; const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp'; file.hidden = true;
  async function mine(f) {
    if (!f) return; if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return say('The frame takes PNG, JPEG and WebP.'); if (f.size > 12 * 1024 * 1024) return say('That picture is too large: twelve megabytes at most.');
    try { let b = await createImageBitmap(f); const k = Math.min(1, 1600 / Math.max(b.width, b.height)); if (k < 1) { const s = await createImageBitmap(b, { resizeWidth: Math.round(b.width * k), resizeHeight: Math.round(b.height * k), resizeQuality: 'high' }); b.close(); b = s; } if (gone) return b.close(); hang({ kind: 'picture', bitmap: b, title: '', source: 'Your picture, seen in this window only' }); } catch (e) { say('That file could not be read as a picture.'); }
  }
  file.addEventListener('change', () => { mine(file.files[0]); file.value = ''; }); const drawing = name => ({ kind: 'drawing', name, title: DRAWINGS[name], source: 'A drawing that belongs to the room' });
  const pageNow = () => { const s = ctx.board?.state, p = s && s.pages[s.open]; return p && p.lines?.length ? p : null; };
  const frameCard = ({ h, btn, speakBtn, parts, acts, ghost, canChat }) => {
    parts.length = 0; const name = h('span', {}), who = h('p', { class: 'sd-by' }), tab = h('div', { class: 'sd-table', tabindex: '0', role: 'region', 'aria-label': 'The table' }), back = key(h, '‹', 'The piece before', () => turnTo(open - 1)), forth = key(h, '›', 'The next piece', () => turnTo(open + 1));
    const drawB = btn('A drawing', () => { const l = Object.keys(DRAWINGS), p = pieces[open]; hang(drawing(l[(l.indexOf(p?.name) + 1) % l.length])); }), pageB = btn('The page of the blackboard', () => { const p = pageNow(); if (p) hang({ kind: 'page', lines: p.lines.slice(), title: p.name || p.title || 'A page of the blackboard', source: capital(whose(p)[0]) + whose(p).slice(1) }); }), mineB = btn('A picture of mine', () => file.click()), tableB = btn('Show the table', () => { table = !table; fill(); });
    parts.push(h('div', { class: 'sd-nav' }, back, name, forth), who, tab, h('p', { class: 'sd-hint', text: 'Ask Einstein for numbers and he can hang them here as a chart. What hangs here is gone when you close this window.' })); if (canChat) acts.push(speak(speakBtn)); acts.push(tableB, drawB, pageB, mineB);
    const fill = () => { const p = pieces[open], c = p?.chart; back.disabled = open <= 0; forth.disabled = open >= pieces.length - 1; name.textContent = p?.title || 'A picture'; who.textContent = p ? p.source + (/[.!?]$/.test(p.source) ? '' : '.') : ''; pageB.hidden = !pageNow(); tableB.hidden = !c; tableB.lastChild.textContent = table ? 'Hide the table' : 'Show the table'; tab.hidden = !c || !table;
      if (c && table) { const t = h('table', {}); t.append(h('tr', {}, ...c.columns.map(x => h('th', { scope: 'col' }, x + (c.unit && c.columns.indexOf(x) > 0 ? ` (${c.unit})` : ''))))); for (const r of c.rows) t.append(h('tr', {}, ...r.map(x => h('td', {}, x)))); tab.replaceChildren(t); } };
    fill(); if (!ghost) paint.frame = () => { if (who.isConnected) fill(); };
  };

  // Only the live controls travel on the transient place sheet. Never copy
  // a custom name, chart, local image or previous page into the question.
  function snapshot() {
    const f = forms.form;
    if (gone || !f || !Object.hasOwn(FORMS, f.kind)) return null;
    const set = {};
    for (const { k } of FORMS[f.kind].set) {
      const v = f.breathe?.k === k ? forms.now[k] : f.set[k];
      if (!Number.isFinite(v)) return null;
      set[k] = +v.toFixed(3);
    }
    return { kind: f.kind, set, varying: f.breathe?.k || '' };
  }
  hang(drawing('lightcone')); const first = stand(plain('bulb'), { house: true }); let painted = 0;
  return {
    forms: { card: formsCard, snapshot }, frame: { card: frameCard }, first, stand, hang, wish: t => { const w = wish(t); if (w.form) stand(w.form, { human: true }); return w; },
    tick(t) {
      last = now(); join(); fit(t); if (queue.length && ((ctx.chat ? ctx.chat.spoken : Infinity) >= queue[0].after || last - queue[0].t > PATIENCE * 1000)) take(queue.shift());
      if (forms.form.breathe && paint.forms && last - painted > 120) { painted = last; paint.forms(); }
    },
    get state() { return { by, pieces, open, queue, told }; },
    dispose() { gone = true; for (const f of off.splice(0)) { try { f?.(); } catch (e) { /* gone */ } } for (const p of pieces) p.bitmap?.close?.(); pieces = []; paint.forms = paint.frame = null; },
  };
}
