// THE CIRCLE COMES ALIVE: the five solids before Plato's cave are instruments, and he who sits down among them can breathe with them (docs/BREATH.md).  For whoever has the switch `breath`;
// everybody else finds the five as a thing to look at.  The place builds them (world/places/cave/solids.js); here are the hand, the sea, the breath, the guide and the few words on the glass.
//
//   const circle = createCircle(ctx, five, { heart: [x, z], floor });    circle.stops -> what the place adds to its own      circle.ready(scene)   once it stands
//   circle.update(t, dt, cam)     circle.open()   he has sat down     circle.hush  0..1: how much of the place's own sounds may be heard     circle.dispose()
import { h } from '../ui/hud.js';
import { plan as makePlan, at as scoreAt, place, spread, linesFor, rhythm } from './score.js';
import { createSound, KINDS } from './sound.js';
import { createGuide } from './guide.js';
import { createPanel } from './panel.js';
import { createRecord } from './record.js';

const NEAR = 7.4, KEY = 'temple-breath', REST = 2.6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable || (a.tagName === 'INPUT' && !/^(radio|checkbox|button)$/.test(a.type))); };

export function createCircle(ctx, five, { heart }) {
  const { nav, engine } = ctx, canvas = engine.renderer.domElement, offs = []; let gone = false, scene = null, touch = [], boxes = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const seated = () => nav.focused?.id === 'circle', near = () => seated() || Math.hypot(nav.state.x - heart[0], nav.state.z - heart[1]) < NEAR, here = () => !gone && !ctx.shot && !document.body.classList.contains('veiled') && !!scene && engine.scene === scene;

  // ---------------------------------------------------------------- the sound has a context of its own: quick to the finger, and it can be stopped as a whole while nobody looks
  let sound = null, ac = null;
  function wake() {
    if (ctx.shot) return null; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { if (!ac) { ac = new AC({ latencyHint: 'interactive' }); sound = createSound(ac); } if (ac.state === 'suspended' && !document.hidden) ac.resume().catch(() => {}); } catch (e) { console.info('breath: no sound (' + (e && e.message) + ')'); ac = sound = null; } return sound;
  }
  const loud = () => (ctx.audio && ctx.audio.enabled ? ctx.audio.volume : 0);

  // ---------------------------------------------------------------- the five under the hand
  let last = -1e9;
  function ring(i, force = 0.8) {
    const s = wake(), p = five.at(i), v = view.copy(p).project(engine.camera); five.strike(i, force); last = performance.now(); if (s) { s.volume(loud()); s.strike(i, { force, pan: v.z < 1 ? clamp(v.x, -1, 1) * 0.6 : 0 }); }
    if (!round) panel.say(five.five[i].title + ' · ' + five.five[i].of, 2400);
  }
  const view = five.at(0).clone(), ray = { origin: five.at(0).clone(), direction: five.at(0).clone() }, down = new Set();
  /** Which of the five lies under this point of the window. */
  function under(ev) { const r = canvas.getBoundingClientRect(); ray.origin.setFromMatrixPosition(engine.camera.matrixWorld); ray.direction.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2, 0.5).unproject(engine.camera).sub(ray.origin).normalize(); return five.hit(ray); }
  // The finger that goes down sounds it at once.  The first finger is the walker's too (a drag that begins on a solid still turns the head); every further one that falls on a solid is a
  // note of the chord and nothing else: the walker would take two fingers for a pinch, and stand up.
  on(window, 'pointerdown', ev => { if (ev.target !== canvas || ev.button || !here()) return; const i = under(ev), more = down.size > 0; if (i < 0) return; down.add(ev.pointerId); held.set(ev.pointerId, i); ring(i, ev.pressure && ev.pointerType === 'pen' ? 0.4 + 0.6 * ev.pressure : 0.8); if (more) { ev.stopImmediatePropagation(); ev.preventDefault(); } }, true);
  // What the walker picks with this same event must be the solid too, whatever wide view has its box in between: for this one event the solid's own box stands right before the eye (the next
  // frame puts it back).
  const front = i => { const m = boxes[i]; if (m) { m.position.copy(ray.direction).multiplyScalar(2.4).add(ray.origin); m.updateMatrixWorld(true); } }, held = new Map();
  on(window, 'pointermove', ev => { if (ev.target !== canvas || ev.buttons || ev.pointerType === 'touch' || !here()) return; const i = under(ev); if (i >= 0) front(i); }, true);
  on(window, 'pointerup', ev => { const i = held.get(ev.pointerId); held.delete(ev.pointerId); if (i !== undefined && here() && under(ev) >= 0) front(i); }, true);
  for (const e of ['pointerup', 'pointercancel']) on(window, e, ev => down.delete(ev.pointerId), true);
  on(window, 'keydown', ev => { if (!here() || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || typing() || !/^[1-5]$/.test(ev.key) || !near()) return; ev.preventDefault(); ev.stopImmediatePropagation(); ring(+ev.key - 1); }, true);
  const stops = five.five.map((f, i) => ({ id: 'five-' + f.id, title: f.title, sub: f.of, label: false, listed: false, at: [0, -50, 0], size: [f.r * 1.7, f.r * 1.7, f.r * 1.7], focus: { pos: [heart[0], 2, heart[1] + 3], look: [heart[0], 2, heart[1]] }, now: () => ({ verb: `touch it, or press ${f.key}` }), act: () => { if (performance.now() - last > 700) ring(i); } }));      // `act` is for whoever comes to them without a pointer

  // ---------------------------------------------------------------- what he chose last time
  const kept = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })(), wish = { rhythm: rhythm(kept.rhythm).id, minutes: [3, 5, 10].includes(kept.minutes) ? kept.minutes : 3, kinds: Array.isArray(kept.kinds) ? kept.kinds.filter(k => KINDS.some(x => x[0] === k)) : ['sea'], guide: typeof kept.guide === 'string' ? kept.guide : '' };
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(wish)); } catch (e) { /* private mode */ } };
  const guides = createGuide(ctx.api, id => ctx.hud?.ui?.personaName?.(id)), panel = createPanel(ctx, { wish, change(k, v) { wish[k] = v; keep(); if (k === 'kinds' && round) round.sea?.choose(v); }, begin, end: () => (round ? finish('ended') : nav.release()), leave: () => nav.release(), sit, guides, record: createRecord() });

  function sit() { const t = touch.find(m => m.userData.interact.id === 'circle')?.userData.interact; if (t) nav.focus(t.focus, t); }

  // ---------------------------------------------------------------- a round.  ONE clock: the sound's own.  Light, words and sentences follow it; when it stands still, all stand still
  let round = null, quietFor = 0;
  const time = r => (r.byEar ? ac.currentTime - r.t0 : r.t);
  function begin() {
    if (round || !seated()) return; const s = wake(), p = makePlan(wish.rhythm, wish.minutes), t0 = (s ? ac.currentTime : 0) + p.lead; quietFor = 0;
    round = { plan: p, wish: { ...wish }, byEar: !!s, t0, t: -p.lead, heard: s ? ac.currentTime : 0, stuck: 0, sea: null, word: '', lines: [], given: 0, first: null, free: 0, next: null, said: null, lead: null, t_: -p.lead, lock: null };
    if (s) { s.volume(loud()); round.sea = s.begin(p, t0, wish.kinds); round.sea.upTo(t0 + 20); }
    ctx.audio?.leave?.(); document.body.classList.add('breathing'); panel.round(true);
    if (wish.guide) { const r = round, name = guides.name(wish.guide); r.name = name; r.lead = guides.lead({ id: wish.guide, name, plan: p, minutes: wish.minutes, line: l => { if (round === r) r.lines.push(l); }, told(k, t) { if (round !== r) return; if (t) panel.note(t, k === 'failed' || k === 'written' ? 9000 : 6000); if (k === 'failed') r.lead = null; r.state = k; } }); }
    navigator.wakeLock?.request?.('screen').then(l => { if (round) round.lock = l; else l.release(); }).catch(() => {});                                // the window must not go dark in the middle of a breath
  }
  function finish(how) {
    const r = round; if (!r) return; round = null; const secs = clamp(time(r), 0, r.plan.end); r.lead?.stop(); r.sea?.end(how === 'whole' ? 1 : 1.8); if (sound) sound.quiet(); r.lock?.release?.().catch?.(() => {});
    five.breathe(null); document.body.classList.remove('breathing'); panel.round(false, seated()); panel.word(''); if (!gone && ctx.realm) ctx.audio?.enter?.(ctx.realm);
    if (how === 'whole') panel.say('It is done. Stay as long as you like.', 9000); panel.kept({ rhythm: r.plan.rhythm.id, seconds: Math.round(secs), whole: how === 'whole' });
  }
  const WORDS = { in: 'in', hold: 'hold', out: 'out', rest: 'hold' };
  function step(dt) {
    const r = round, p = r.plan; if (!seated()) return finish('stood');
    if (!r.byEar) r.t += Math.min(dt, 0.25);
    else if (ac.currentTime > r.heard) { r.heard = ac.currentTime; r.stuck = 0; } else if ((r.stuck += dt) > 2) { r.t = r.heard - r.t0; r.byEar = false; }      // the sound's clock does not run (no sound card, or the browser will not have it): then the page keeps the time
    const t = time(r) - (r.byEar ? Math.min(0.4, ac.outputLatency || 0) : 0), a = scoreAt(p, t); r.t_ = t; if (a.stage === 'over') return finish('whole');
    if (r.sea) r.sea.upTo(ac.currentTime + 14); five.breathe(a.stage === 'breath' ? a.level : a.stage === 'lead' ? 0.16 * (1 - a.x) : 0.10 * a.x);
    const w = a.stage === 'lead' ? (a.x < 0.75 ? 'sit easily' : '') : a.stage === 'tail' ? 'let it go' : WORDS[a.act]; if (w + a.n + a.i !== r.word) { r.word = w + a.n + a.i; panel.word(w, a.act); } panel.left(Math.max(0, p.end - Math.max(0, t)));
    guided(r, Math.max(0, time(r)));
  }
  /** The next sentence of the guide: where it belongs, and when it is time, his voice or hers over a sea that steps back. */
  function guided(r, t) {
    if (r.said && t > r.said.end) { panel.line(''); r.said = null; } if (!r.lines.length || r.given >= 90) return; const l = r.lines[0], p = r.plan;
    if (r.next === null) { if (r.first === null) r.first = t + 0.5; const k = Math.max(linesFor(r.wish.minutes), r.given + r.lines.length), ideal = spread(p, k, r.first)[r.given]; r.next = place(p, Math.max(t + 0.4, r.free), l.secs, ideal ?? t); if (r.next === null) { r.lines.shift(); r.given++; r.missed = (r.missed || 0) + 1; return; } }
    if (t < r.next - 0.15) return; if (t > r.next + 0.8) { r.next = null; return; }      // too late for this place (the pictures stood still): it gets another
    const start = Math.max(r.next, t), late = start + l.secs; r.lines.shift(); r.given++; r.next = null;
    if (l.samples && r.byEar && sound) sound.say(l.samples, l.rate, r.t0 + start); r.said = { end: late + 0.6 }; r.free = late + REST; panel.line(l.text, r.name); (r.log ||= []).push([+start.toFixed(2), +l.secs.toFixed(2), l.text, !!l.samples]);
  }

  // ---------------------------------------------------------------- nobody looks: all of it is held where it is, and goes on from there
  on(document, 'visibilitychange', () => { if (!ac) return; if (document.hidden) { sound.hush(true, 0.05); setTimeout(() => { if (document.hidden && ac && ac.state === 'running') ac.suspend().catch(() => {}); }, 260); } else ac.resume().then(() => sound && sound.hush(false, 0.4)).catch(() => {}); });
  offs.push(nav.on('focus', th => { if (gone) return; if (round && !(th && th.id === 'circle')) finish('stood'); if (!(th && th.id === 'circle')) panel.close(); }));

  return {
    stops, ring, get round() { return round; }, get hush() { return round ? 0 : 1; }, get sound() { return sound; }, get context() { return ac; }, panel, wish, begin, finish, sit,
    open() { if (!here() && !scene) return; panel.open(); },
    ready(s) { scene = s; touch = s.getObjectByName('touch')?.children || []; boxes = five.five.map(f => touch.find(m => m.userData.interact?.id === 'five-' + f.id)); for (const m of boxes) if (m) m.userData.interact.noFocus = true; },
    update(t, dt, cam) {
      if (!scene || gone) return; boxes.forEach((m, i) => { if (m) { m.position.copy(five.list[i].o.position); m.updateMatrixWorld(true); m.position.toArray(stops[i].at); } });      // (whoever asks what stands here is told where it is now)
      if (sound) { sound.volume(loud()); if (!round && ac.state === 'running' && !document.hidden) { quietFor = performance.now() - last > 9000 ? quietFor + dt : 0; if (quietFor > 6) { quietFor = 0; ac.suspend().catch(() => {}); } } } if (round) step(dt); panel.near(near() && !seated() && here() && nav.mode !== 'glide');
    },
    leave() { if (round) finish('left'); panel.close(); panel.near(false); if (ac && ac.state === 'running') setTimeout(() => { if (!round && ac && ac.state === 'running') ac.suspend().catch(() => {}); }, 2500); },
    dispose() { if (gone) return; gone = true; if (round) finish('left'); for (const f of offs) f(); panel.dispose(); const a = ac, s = sound; ac = sound = null; if (a) setTimeout(() => { s?.close(); a.close().catch(() => {}); }, 1800); },
  };
}
