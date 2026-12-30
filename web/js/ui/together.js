// Together with her (docs/TOGETHER.md): "Follow me" and "Lead the way", in the talk and beside her name when he stands near her, the keys F and L,
// and the quiet strip of a walk.  Small, and always there; what does the walking is figure/together.js, loaded when one of these is first wanted.
//
//   const T = createTogetherUi(ctx);  ctx.together = T;
//   T.travel(hash, persona | [..])   the addressed companion guides a trip when possible           -> Promise
//   T.follow(persona, on)  T.lead({ persona, to, route })                                         -> Promise<{ ok, say, why? }>
//   T.walkOn()  T.stayHere()  T.elsewhere()  T.end()  T.brake() (Esc: true when it stopped something)
//   T.state -> { following: persona | null, walk: null | { persona, name, stage, title, note, inStep, paused } }      T.on(fn) -> off
import { h } from './hud.js';
import { createSight } from '../core/sight.js';
import { meetsFigure } from '../core/local.js';
import { officeRoute } from '../alive/wish.js';

const KEY = 'empyrean-follow-me', NEAR = 5;
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(the|a|an) /, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function createTogetherUi(ctx) {
  const { ui } = ctx.hud, { ls } = ui, { nav, engine } = ctx, ears = new Set();
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'js/ui/together.css'; document.head.appendChild(l); }
  let C = null, loading = null, wanted = ls.get(KEY, '') || null;

  const need = () => (C ? Promise.resolve(C) : (loading ||= Promise.all([ctx.bell.load(), import('../figure/together.js')]).then(([S, m]) => {
    C = m.createTogether(ctx, S, { say: (t, s = 4) => ctx.bell.say(t, s), changed });
    // what he asked for is kept in his own browser; whoever goes home, or is told to stay, is no longer asked for
    S.on('follow', ev => { const on = !!S._of(ev.persona)?.follow; if (on) keep(ev.persona); else if (wanted === ev.persona) keep(null); changed(); });
    S.on('leaving', ev => { if (wanted === ev.persona) keep(null); }); S.on('*', changed);
    return C;
  }).catch(e => { loading = null; console.warn('together:', e && e.message); throw e; })));
  const keep = (p) => { wanted = p; ls.set(KEY, p || ''); };
  const who = (p) => { const r = ui.personas.find(x => x.persona === p); return { name: (r && (r.display_name || r.title)) || null, color: (r && r.palette && r.palette.primary) || null }; };
  const failed = { ok: false, why: 'code', say: 'That does not work just now' };

  /** Who can go ahead of him: she who answers the bell, and in a talk of several whoever is there in person (ui/circle.js). */
  const mayLead = (p) => ctx.comes(p) || !!(ctx.circle && ctx.circle.leads && ctx.circle.leads(p));
  // ---------------------------------------------------------------- whom he means, when he names nobody
  const living = () => { const r = ctx.realm, l = r && r.living; return l && l.state === 'in' && l.figure && r.avatar ? { persona: r.avatar.persona, at: l.figure.state } : null; };
  const mate = () => { const l = ctx.summon ? ctx.summon.list().filter(c => c.state !== 'leaving') : []; return l.find(c => c.led) || l.find(c => c.follow) || l.find(c => ctx.comes(c.persona)) || l[0] || null; };
  function nearHim() {                                                                 // somebody with a body, close by: { persona, x, y, z }
    const s = nav.state, d = (a) => Math.hypot(a.x - s.x, a.z - s.z) + (Math.abs((a.y || 0) - s.foot) > 1.6 ? 99 : 0); let best = null, bd = NEAR;
    for (const c of ctx.summon ? ctx.summon.list() : []) if (c.at && mayLead(c.persona) && c.state !== 'leaving' && c.state !== 'asked' && d(c.at) < bd) { bd = d(c.at); best = { persona: c.persona, ...c.at }; }
    const l = living(); if (l && ctx.comes(l.persona) && d(l.at) < bd) best = { persona: l.persona, x: l.at.x, y: l.at.y, z: l.at.z };
    return best;
  }
  const meant = () => (ctx.chat && ctx.chat.isOpen && ctx.chat.persona) || (C && C.state && C.state.persona) || nearHim()?.persona || mate()?.persona || living()?.persona || wanted || null;
  const following = (p) => !!(p && ctx.summon && ctx.summon.list().some(c => c.persona === p && c.follow && c.state !== 'leaving')) || (!!p && wanted === p);

  // ---------------------------------------------------------------- the buttons (the talk has a pair, her name has a pair)
  const pairs = [];
  function pair(persona, cls = '') {
    const f = h('button', { class: 'tg-b tg-follow', type: 'button', role: 'switch', 'aria-checked': 'false', title: 'She comes with you wherever you go; she walks, and does not run  (F)' }, h('i', { 'aria-hidden': 'true' }), h('span', { text: 'Follow me' }), h('kbd', { text: 'F' }));
    const l = h('button', { class: 'tg-b tg-lead', type: 'button', 'aria-pressed': 'false', title: 'She leads, your view goes with her  (L)' }, h('span', { text: 'Lead the way' }), h('kbd', { text: 'L' }));
    f.addEventListener('click', () => { const p = persona(); if (p) api.follow(p, !following(p)); }); l.addEventListener('click', () => { const p = persona(); if (!p) return; const w = C && C.state; if (w && w.persona === p) api.end(); else api.lead({ persona: p }); });
    const el = h('div', { class: 'tg-pair ' + cls, role: 'group', 'aria-label': 'Together' }, f, l); pairs.push({ el, f, l, persona }); paint(); return el;
  }
  /** (The pair that hangs beside a figure is shown by placeTag alone: painted while it has no place it would lie in the corner, over the menu.) */
  const ofCompany = p => !!(p && ctx.circle && ctx.summon && ctx.summon._of && ctx.summon._of(p)?.band);      // (one of a talk of several goes with him anyway, until he sends them home: ui/circle.js)
  function paint() {
    const w = C && C.state;
    for (const q of pairs) { const p = q.persona(), co = ofCompany(p); if (q.f.hidden !== co) q.f.hidden = co; const none = (!!p && !mayLead(p)) || (q.el.classList.contains('tg-near') && !(parseFloat(q.el.style.opacity) > 0)); if (q.el.hidden !== none) q.el.hidden = none; const on = following(p), led = !!(w && w.persona === p); q.f.setAttribute('aria-checked', String(on)); q.l.setAttribute('aria-pressed', String(led)); const t = led ? 'End the walk' : 'Lead the way'; if (q.l.children[0].textContent !== t) q.l.children[0].textContent = t; }
  }

  // ---------------------------------------------------------------- the strip of a walk
  const sEye = h('span', { class: 'tg-eye' }), sTitle = h('b', { class: 'tg-to' }), sNote = h('p', { class: 'tg-note' }), bOn = h('button', { class: 'btn tg-on', type: 'button', text: 'Walk on' }), bStay = h('button', { class: 'btn quiet tg-stay', type: 'button', text: 'Stay here' }), bElse = h('button', { class: 'btn quiet tg-else', type: 'button', text: 'Somewhere else' });
  const strip = h('section', { class: 'tg-strip panel', role: 'region', 'aria-label': 'The walk', hidden: '' }, h('div', { class: 'tg-what', role: 'status', 'aria-live': 'polite' }, sEye, sTitle, sNote), h('div', { class: 'tg-acts' }, bOn, bStay, bElse));
  document.getElementById('hud').append(strip); strip.classList.add('ui-live'); strip.hidden = true;
  bOn.addEventListener('click', () => { api.walkOn(); blurB(); }); bStay.addEventListener('click', () => { api.stayHere(); blurB(); }); bElse.addEventListener('click', () => { api.elsewhere(); blurB(); });
  const blurB = () => { if (strip.contains(document.activeElement)) document.getElementById('view')?.focus?.({ preventScroll: true }); };
  let shown = ''; const v = new ctx.THREE.Vector3();
  // no place's name lies across the head or the name of whoever is with him
  ctx.labels?.clearOf?.(() => {
    if (!ctx.summon || nav.mode !== 'pilgrim') return null; const out = []; for (const c of ctx.summon.list()) if (c.at && c.state !== 'leaving' && c.state !== 'asked' && Math.hypot(c.at.x - nav.state.x, c.at.z - nav.state.z) < 9) { const b = boxOf(c.at, [1.25, 1.8, 2.2]); if (b) { const m = (b[0] + b[2]) / 2, w = Math.max(56, (b[2] - b[0]) / 2); out.push({ x: c.at.x, z: c.at.z, box: [m - w, b[1] - 44, m + w, b[3]] }); } } return out;
  });
  function paintStrip() {
    const w = C && C.state, key = w ? [w.stage, w.title, w.note, w.inStep, w.paused, w.say].join('|') : ''; if (key === shown) return; const fresh = !shown; shown = key; strip.hidden = !w; document.body.classList.toggle('walking', !!w); if (!w) return;
    const stopped = w.paused || !w.inStep; strip.dataset.state = w.paused ? 'paused' : !w.inStep ? 'free' : w.stage;
    sEye.textContent = w.paused ? `${w.name} stays with you` : !w.inStep ? `${w.name} waits for you` : w.stage === 'at' ? `With ${w.name}` : w.stage === 'meet' ? `${w.name} comes to meet you` : w.stage === 'come' || w.stage === 'cross' ? `${w.name} is on the way` : `${w.name} leads the way`;
    sTitle.textContent = w.title ? (w.stage === 'at' ? w.title : w.door ? 'through to ' + w.title : 'to ' + w.title) : ''; sTitle.hidden = !w.title;
    sNote.textContent = w.note; sNote.hidden = !w.note; bOn.classList.toggle('primary', stopped); bOn.hidden = !stopped && w.stage !== 'at'; bStay.textContent = w.paused ? 'End the walk' : 'Stay here'; if (fresh) { side = strip.dataset.side = 'mid'; } layT = 0;
  }
  /** Where it lies.  While they walk: low in the middle, over her feet at most.  At a stop: narrow, on the side where she does not stand.  Never over her face or her upper body: looked at five times a second.
   *  On a phone it stays at the lower edge, and his view rises only so far that she stands above it (figure/together.js). */
  let side = 'mid', layT = 0, calm = 0, aside = 0, moved = 0, yawWas = 0, hid = 0; const SIDES = { walk: ['mid', 'right', 'left'], right: ['right', 'left', 'mid'], left: ['left', 'right', 'mid'], talk: ['mid', 'left', 'right'], phone: ['mid'] };
  function layStrip(dt) {
    if ((layT -= dt) > 0) return; layT = 0.2; const w = C.state, c = ctx.summon && ctx.summon.list().find(x => x.led), W = window.innerWidth, her = c && c.at && nav.mode === 'pilgrim' ? upperBody(c.at) : null, talk = document.querySelector('.ch.shown'), free = talk && W > 700 ? talk.getBoundingClientRect().left : W;      // (with the talk open his picture ends at its leaf: its right side is just before that)
    if (free < W) strip.style.setProperty('--tg-talk', Math.round(W - free) + 'px');
    const list = SIDES[W <= 700 ? 'phone' : !w.near ? (talk ? 'talk' : 'walk') : w.side ? (w.side === 'right' ? 'left' : 'right') : her && (her[0] + her[2]) / 2 > free / 2 ? 'left' : 'right'];      // (at a stop: the side where she will stand is known before his view has turned there)
    const clear = (s) => { strip.dataset.side = s; if (!her) return true; const r = strip.getBoundingClientRect(); return r.right + 6 < her[0] || r.left - 6 > her[2] || r.bottom < her[1] || r.top > her[3]; };
    // on a phone it has one place, the lower edge: while he passes close by her, or his view still rises to its place, it steps out of the way; never for longer than some seconds, his hand must find it
    if (W <= 700) { aside = clear('mid') ? Math.max(0, aside - 1) : aside + 0.2; strip.classList.toggle('tg-aside', aside > 0 && aside < 6 && !clear('mid')); } else if (aside) { aside = 0; strip.classList.remove('tg-aside'); }
    // while his view turns it stays where it is (she passes behind it, and it steps out of the way for that moment), and it has lain in a place for three seconds before it goes elsewhere
    { const y = nav.state.yaw, turning = Math.abs(Math.sin(y - yawWas)) > 0.02; yawWas = y; moved += 0.2; if (W > 700) { const free = clear(side); hid = free ? 0 : hid + 0.2; const wait = !free && (turning || moved < 3) && hid < 4; strip.classList.toggle('tg-aside', wait); if (wait || (turning && free && side !== list[0])) return; } }
    // where it lies it stays, unless it is in front of her; back to the middle only when that has been free for a second
    const good = list.includes(side) && clear(side); if (good && (side === list[0] || (w.near && side !== 'mid'))) { calm = 0; return; }
    const to = list.find(clear) || list[0]; if (good && !w.near && to !== side && (calm += 0.2) < 1.1) { strip.dataset.side = side; return; }
    calm = 0; strip.dataset.side = to; if (to === side) return; side = to; moved = 0; if (strip.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) strip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
  }
  /** Her head and her upper body, from the waist, as they lie on the page: [left, top, right, bottom]; null when they are not in the picture. */
  const upperBody = (p) => boxOf(p, [1.0, 1.4, 1.78]);
  function boxOf(p, heights) {
    const cam = engine.camera, e = cam.matrixWorld.elements, w = window.innerWidth, H = window.innerHeight, l = Math.hypot(e[0], e[2]) || 1, o = [Infinity, Infinity, -Infinity, -Infinity];
    for (const y of heights) for (const s of [-0.32, 0.32]) { v.set(p.x + e[0] / l * s, p.y + y, p.z + e[2] / l * s).project(cam); if (!(v.z < 1 && v.z > -1)) return null; const x = (v.x * 0.5 + 0.5) * w, q = (-v.y * 0.5 + 0.5) * H; o[0] = Math.min(o[0], x); o[2] = Math.max(o[2], x); o[1] = Math.min(o[1], q); o[3] = Math.max(o[3], q); }
    return o[2] < 0 || o[0] > w || o[1] > H || o[3] < 0 ? null : o;
  }
  function changed() { paint(); paintStrip(); mark(); for (const fn of ears) { try { fn(api.state); } catch (e) { console.warn(e); } } }

  // ---------------------------------------------------------------- beside her name, when he stands near her
  let tagOf = null, tagT = 0, tagK = 0, walled = false, sight = null, sightOf = null;
  /** Is a wall between him and them?  (The buttons are no thing of the world: nothing else would hide them.) */
  function behindWall(n) { const l = ctx.realm && ctx.realm.occluders; if (sightOf !== l || (sight && sight.n !== l.length)) { sightOf = l; sight = l && l.length ? createSight(l) : null; if (sight) sight.n = l.length; } const e = engine.camera.position; return !!sight && [1.6, 1.0].every(y => sight.blocked(e.x, e.y, e.z, n.x, (n.y || 0) + y, n.z)); }
  const tag = pair(() => tagOf, 'tg-near'); tag.hidden = true; document.getElementById('hud').append(tag); tag.classList.add('ui-live');
  function mark() { tag.dataset.persona = tagOf || ''; }
  /** Where the two buttons lie: to the right of her head; where the edge of a narrow page would push them over her, to the left of it; and with room at neither, below her shoulders.  They change over only when they must, and go
   *  back when the right has been free for a second. */
  let hand = 'r', freeT = 0, tw = 130, th = 92;
  function beside(n, cx, y, off, w, dt) {
    const b = boxOf(n, [1.25, 1.8]), at = { r: [Math.min(w - tw - 12, Math.max(8, cx + off)), y], l: [Math.max(8, Math.min(w, cx - off) - tw), y], u: [Math.min(w - tw - 12, Math.max(8, cx - tw / 2)), b ? b[3] + 6 : y] };
    const m = b ? (b[2] - b[0]) * 0.12 : 0, free = (k) => !b || k === 'u' || !(at[k][0] < b[2] - m && at[k][0] + tw > b[0] + m && at[k][1] < b[3] && at[k][1] + th > b[1] - 4);
    if (!free(hand)) { hand = ['r', 'l', 'u'].find(free); freeT = tagK = 0; } else if (hand !== 'r' && (freeT = free('r') ? freeT + dt : 0) > 1) { hand = 'r'; freeT = tagK = 0; }
    return at[hand];
  }
  function placeTag(dt) {
    tagT -= dt; if (tagT <= 0) { tagT = 0.25; const s = nav.state, n = !ctx.shot && s.mode === 'pilgrim' && ui.canChat() && !(ctx.chat && ctx.chat.isOpen) && !(ctx.circle && ctx.circle.isOpen) && !(C && C.state) && !document.body.classList.contains('veiled') ? nearHim() : null; if ((n && n.persona) !== tagOf) { tagOf = n ? n.persona : null; mark(); if (n) paint(); } walled = !!n && behindWall(n); if (!tag.hidden && tag.offsetWidth) { tw = tag.offsetWidth; th = tag.offsetHeight; } }
    const n = tagOf && nearHim(); let show = false;
    if (n && n.persona === tagOf) {
      const cam = engine.camera, w = window.innerWidth, H = window.innerHeight; v.set(n.x, n.y + 1.98, n.z); const d = v.distanceTo(cam.position); v.project(cam);
      if (v.z < 1 && v.z > -1 && Math.abs(v.x) < 0.95) { show = d > 1 && !walled; const [x, y] = beside(n, (v.x * 0.5 + 0.5) * w, Math.min(H - 150, Math.max(w <= 700 && ctx.circle && ctx.circle.id && !ctx.circle.isOpen ? 164 : 70, (-v.y * 0.5 + 0.5) * H)), Math.min(170, 150 / Math.max(1, d) * H / 540), w, dt); tag.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`; }
    }
    const k = Math.min(1, Math.max(0, tagK + (show ? dt : -dt) * 4)); if (k !== tagK) { tagK = k; tag.hidden = k <= 0; tag.style.opacity = k.toFixed(2); }
  }

  // ---------------------------------------------------------------- keys
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  window.addEventListener('keydown', ev => {
    if (ctx.shot || ev.ctrlKey || ev.metaKey || ev.altKey || document.body.classList.contains('veiled')) return;
    if (ev.key === 'Escape') { const l = ctx.hud.state.layers; if (!(l && l.length) && api.brake()) { ev.preventDefault(); ev.stopImmediatePropagation(); } return; }
    if (ev.repeat || typing()) return; const k = ev.key.toLowerCase(), w = C && C.state;
    if (k !== 'f' && k !== 'l') return; if (!ui.canChat()) return;
    if (w && (w.paused || !w.inStep)) { ev.preventDefault(); api.walkOn(); return; }          // one key: in step again
    const p = (k === 'l' && ctx.circle && ctx.circle.leader && ctx.circle.leader()) || meant(); if (!w && ofCompany(p) && (k === 'f' || !mayLead(p))) { ev.preventDefault(); ctx.bell.say(k === 'f' ? 'They go with you until you send them home' : 'Nobody here can lead the way yet', 5); return; }
    if (!p || !mayLead(p)) { ctx.bell.say('Nobody is with you. G asks somebody to come', 5); return; }
    ev.preventDefault(); if (k === 'f') { if (!w) api.follow(p, !following(p)); } else if (!w) api.lead({ persona: p });
  }, true);

  // ---------------------------------------------------------------- the talk is open and the address changes: she whom he speaks with comes along,
  // however far off she stands in this realm (where he arrives in her temple she is forty metres away, and they talk all the same)
  const athome = (p) => { const r = ctx.realm, l = r && r.living; return !!(l && r.avatar && r.avatar.persona === p && l.state !== 'failed' && l.state !== 'gone'); };
  /** Who does not answer the bell (figure/stays.js) comes along all the same when he takes him somewhere himself, but only as himself: with a figure of his own that this visitor may meet, never as a form of light. */
  const inPerson = async (p) => { try { const m = await ctx.once('meta', () => ctx.api.x.meta()); return !!(m && m.figures && m.figures[p]) && await meetsFigure(ctx, p); } catch (e) { return false; } };
  let leaving = null;
  window.addEventListener('hashchange', () => {
    const p = ctx.chat && ctx.chat.isOpen && ctx.chat.persona; if (!p || !ctx.comes(p) || leaving === location.hash || /\/speak$/.test(location.hash)) return;
    if (!athome(p) && !(ctx.summon && ctx.summon.list().some(c => c.persona === p))) return;
    if (C) { if (!C.state) C.along(p, who(p), true); } else need().then(c => { if (!c.state) c.along(p, who(p), true); }, () => {});
  });

  // ---------------------------------------------------------------- the page was loaded anew: whoever he had asked to follow him comes again, and is with him when the veil lifts, as after a door
  async function comeBack() {
    const p = wanted; if (!ctx.comes(p)) { keep(null); return; } await ctx.once('meta', () => ctx.api.x.meta()).catch(() => null); if (!ui.canChat()) return;
    const [c, l] = await Promise.all([need(), ctx.once('personas', () => ctx.api.personas()).catch(() => null)]); if (wanted !== p || c.state) return;
    if (l && !l.some(x => x && x.persona === p)) { keep(null); changed(); return; }
    while (nav.mode === 'oracle') await new Promise(r => setTimeout(r, 500)); if (wanted === p && !c.state) await c.again(p, who(p)); changed();
  }
  if (wanted && !ctx.shot) comeBack().catch(e => console.warn('together:', e && e.message));

  const api = {
    /** personas: one, or several (a talk of several goes somewhere: two at most have room beside him). */
    async travel(hash, personas) {
      if (location.hash === hash) { if (C?.state) C.end(); return; }
      const office = officeRoute(hash);
      if (office && C?.state) C.end();
      // Use the same targeted walk as L, including doors and cross-realm
      // transitions. A declined or interrupted walk must never teleport later.
      if (!office && typeof personas === 'string' && nav.mode === 'pilgrim' && !ctx.realm?.place?.crossing && mayLead(personas)) {
        const trip = await api.lead({ persona: personas, to: hash, quiet: true });
        if (trip.ok) return trip.there;
      }
      const all = []; for (const p of [].concat(personas)) if (all.length < 2 && (ctx.comes(p) || await inPerson(p))) all.push(p);
      const persona = all[0]; if (!persona) { ctx.go(hash); return; }                                  // (nobody to come along: he goes, as he always did)
      // (not kept waiting for the code: she comes after them as soon as it is there)
      let gone = false; const come = need().then(c => { if (!c.state || all.includes(c.state.persona)) for (const p of all) c.along(p, { ...who(p), ...(ctx.comes(p) ? {} : { invited: true }) }, gone); }).catch(() => {}); await Promise.race([come, new Promise(r => setTimeout(r, 1200))]);
      gone = true; leaving = hash; ctx.go(hash); setTimeout(() => { if (leaving === hash) leaving = null; }, 1500);
    },
    async follow(p, on = true, quiet = false) { p = p || meant(); if (!p || !ctx.comes(p)) return { ok: false, why: 'nobody', say: 'Nobody is with you' }; if (!on && !C && wanted === p) { keep(null); changed(); return { ok: true, say: '' }; } try { const c = await need(); if (on && c.state?.persona === p) c.end(); if (on && wanted && wanted !== p) c.follow(wanted, false); const r = c.follow(p, on, who(p)); if (!on && wanted === p) keep(null); if (r.say && !quiet) ctx.bell.say(r.say, on ? 7 : 4, '', on ? 5 : 0); changed(); return r; } catch (e) { return failed; } },
    async lead(o = {}) { const p = o.persona || meant(); if (!p || !mayLead(p)) return { ok: false, why: 'nobody', say: 'Nobody is with you' }; try { const c = await need(), r = c.lead({ ...o, persona: p, who: who(p) }); if (!r.ok && !o.quiet) ctx.bell.say(r.say, 5); changed(); return r; } catch (e) { return failed; } },
    walkOn: () => !!(C && C.walkOn()), stayHere: () => !!(C && C.stayHere()), elsewhere: () => !!(C && C.elsewhere()), end: () => { const n = C && C.state && C.state.name, r = !!(C && C.end()); if (r) ctx.bell.say(`${n} is with you`, 3); return r; },
    /** Esc.  The first press stops her and his view at once; pressed again there, the walk is over. */
    brake() { if (!C || !C.state) return false; if (C.state.paused) { C.end(); return true; } return C.stayHere(); },
    /** What he says in a talk: summon-words.js reads the short sentences ("take me for a walk", "lead the way to the sea"). */
    pair, get state() { return { following: wanted, walk: C ? C.state : null }; }, on(fn) { ears.add(fn); return () => ears.delete(fn); },
    /** A place of the register by its own name, as far as this visitor's lists name it. */
    addressOf(name) { const n = plain(name); if (n.length < 4) return null; const l = ui.places(), p = l.find(x => plain(x.title) === n) || l.find(x => plain(x.title).includes(n)); return p ? p.route : /^(hall|hall of temples|great hall)$/.test(n) ? '#/hall' : null; },
    update(t, dt) { if (C) C.update(t, dt); placeTag(dt); if (C && C.state) { paintStrip(); layStrip(dt); } else if (shown) paintStrip(); },
    load: need, get core() { return C; }, paint,
  };
  return api;
}
