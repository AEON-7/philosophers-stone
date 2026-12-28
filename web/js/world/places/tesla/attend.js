// WHAT TESLA TAKES PART IN.  Fetched only when he has come in (home.js), so nobody else asks for it.  He uses what stands in his house as a visitor would, and never more than the page itself can do:
// nothing here asks the Temple for anything.
//
//   works   he comes to the bench the visitor has open, and looks at what lies there; when a new piece has come over the great stand he goes and looks at it from two sides, and
//           nods, or shakes his head at one that is open somewhere and could not be printed (that is what the maker said of it, nothing he makes up)
//   main    at the lever of the two coils he throws it, his hand on the grip, when they sleep; when a visitor throws it he looks up at what it wakes
//
//   attend[half]({ live, half, ctx }) -> { update(dt), dispose(), state }          state: for tests
import { THREE } from '../../../core/engine.js';
import { SPOTS } from './spots.js';

const LEVER = SPOTS.main.lever;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export const CALM = 1.0, LOOKS = 11, GAZE = [5.5, 3.5], AGAIN = 6, OLD = 120;          // seconds: a bench must be in use so long before he sets out; how long he stays on each side of the stand; on the thing, off it; before he asks for a way again; a piece nobody showed him in this time is no news
export const REACH = 0.95, PUSH = 0.42, FREE = 0.75, AWAKE = 7, FIRST = 1.8, NEAR = 16, GIVES = 0.34, QUIET = 90;          // the hand to the lever, with it, back; how long he looks at what he woke; how long he stands there first; GIVES: so far the lever goes in his hand, the rest it falls by itself; QUIET: when a visitor has put the coils to sleep, they sleep at least so long

/** Is he standing at one of these places, with nothing else in hand? */
const at = (st, ...ids) => st.mode === 'idle' && !st.goal && !st.sit && ids.includes(st.place);

function works({ live, half, ctx }) {
  const fig = live.figure, st = fig.state, { things, stand } = half.shop, eye = V(), BY = { board: 'board', join: 'join', 'shelf-e1': 'shelf' };
  let seen = things.piece, fresh = null, age = 0, side = 0, wish = '', since = 0, now = '', err = null, there = 0, wait = 0, next = 0, said = false;
  const name = p => p && [p.source, p.id, p.version].join(), off = things.on(() => { const p = things.piece, was = name(seen); if (p === seen) return; seen = p; if (was && name(p) !== was) { fresh = p; age = side = there = 0; said = false; } });          // (the first one, and the same one fetched again, are no news)
  /** The place where something is in use, or ''. */
  function use() {
    const p = half.panel?.(), f = ctx.nav.focused;
    if (p?.isOpen) { const tab = p.el.querySelector('[role=tab][aria-selected=true]')?.dataset.tab; return tab === 'print' ? 'print' : tab === 'bench' ? (f?.id === 'stand' ? 'stand' : 'model') : now; }
    return (f && BY[f.id]) || (fresh ? ['stand', 'round'][side] : '');
  }
  const point = () => now === 'model' || now === 'print' ? eye.fromArray(things.eye[now].look) : now === 'stand' || now === 'round' ? eye.set(stand.x, 1.95, stand.z) : eye.set(SPOTS.works[now].look[0], now === 'shelf' ? 1.5 : 1.0, SPOTS.works[now].look[1]);
  function go(to) { now = to; there = wait = next = 0; if (!to) { err = null; fig.stay(false); return; } fig.stay(true); err = at(st, to) ? null : fig.errand(to); }
  return {
    get state() { return { now, fresh: !!fresh, side, there: +there.toFixed(1), errand: err && err.state }; },
    update(dt) {
      if (fresh && (age += dt) > OLD && !now) fresh = null;
      const w = use(); if (w !== wish) { wish = w; since = 0; } since += dt; if (wish !== now && since > CALM) go(wish);
      if (!now) return;
      if (!at(st, now)) { next = 0; if (err?.state === 'ended' && (wait += dt) > AGAIN) go(now); return; }          // (somebody stood in his way: he tries once more, after a moment)
      there += dt; next -= dt; if (next <= 0 && !st.attending && fig.lookAt(point(), GAZE[0])) next = GAZE[0] + GAZE[1];          // (turned toward somebody he greeted, he turns back to it)
      if (!fresh || now !== ['stand', 'round'][side]) return;
      if (!said && there > 4 && side) { said = true; fig.gesture(fresh.facts.parts.every(k => k.closed) ? 'yes' : 'soft_no'); }
      if (there > LOOKS) { if (side) { fresh = null; side = 0; } else side = 1; }
    },
    dispose() { off(); fig.stay(false); },
  };
}

function main({ live, half }) {
  const fig = live.figure, st = fig.state, { lever } = half, knob = V(), hand = V(), S = V(), along = V(), palm = V(), eye = V(); let state = 'off', t = 0, stood = 0, on = lever.on, err = null, w = 0, mine = false, steps = 0, looked = 0, rest = 0;
  const to = n => { state = n; t = 0; looked = 0; };
  /** He stopped a hand's breadth from where the lever lies right for his arm: one small step mends it. */
  const off = () => Math.hypot(LEVER.at[0] - st.x, LEVER.at[1] - st.z) > 0.05;
  /** His hand on the lever's grip: from behind and a little above, the fingers over it, the wrist a little higher; asked by the figure each frame, after its clips. */
  function holds(dt, H) {
    lever.grip(knob); H.shoulder(S); const f = V(Math.sin(st.yaw), 0, Math.cos(st.yaw)); w = state === 'reach' ? ease(t / REACH) : state === 'push' ? 1 : 1 - ease(t / FREE);
    if (state === 'free') hand.addScaledVector(f, dt * 0.5 * (1 - ease(t / 0.35))); else { hand.copy(knob); if (state === 'reach') hand.y += 0.13 * (1 - ease((t - 0.4) / 0.5)); }          // (from above; and after the push for a moment where it was going, and sinks)
    along.copy(hand).sub(S); const far = along.length(), most = H.reach * 0.985; if (far > most) hand.copy(S).addScaledVector(along, most / far);
    along.copy(f).addScaledVector(V(0, 1, 0), -0.35).normalize(); palm.set(0, -1, 0).addScaledVector(f, 0.45);
    return { at: hand, along, palm, w, grip: state === 'reach' ? 0.55 * ease((t - 0.35) / 0.5) : state === 'push' ? 0.6 : 0.6 * (1 - ease(t / 0.3)), skew: 12, deep: 0.045 };
  }
  function letGo() { lever.take(null); fig.hold(null); fig.watch(null); fig.work(false); fig.stay(false); }
  const LAMPS = [[9.5, 1.95, 15.2, 0, 4], [20.4, 10.4, 6, 3.8, 3.2]];          // the two coils, then the lamps along the gallery: from second .., for .. seconds
  function look() { const l = LAMPS[looked]; if (l && t >= l[3] && !(looked && st.attending) && fig.lookAt(eye.fromArray(l), l[4])) looked++; }
  return {
    get state() { return { state, on: lever.on, w: +w.toFixed(2), reach: st.hand && +S.distanceTo(knob).toFixed(2) }; },
    update(dt) {
      t += dt; rest -= dt; const threw = lever.on && !on; if (on && !lever.on) rest = QUIET; on = lever.on; if (at(st, 'coils', 'lever')) stood += dt; else stood = 0;
      if (state === 'off') {
        if (threw && st.mode === 'idle' && Math.abs(st.y) < 1 && Math.hypot(st.x - 9.5, st.z - 15.2) < NEAR) { mine = false; to('awake'); return; }
        if (lever.on || rest > 0 || stood < FIRST || (st.attending && st.place !== 'lever')) return;
        fig.stay(true); steps = 0; err = st.place === 'lever' ? null : fig.errand('lever'); to('going'); return;
      }
      if (state === 'going') {
        if (lever.on) { if (err) fig.dropErrand('the coils are awake'); fig.stay(false); mine = false; to('awake'); return; }
        if (at(st, 'lever') && !st.rs.leg) { if (steps < 2 && off() && fig.sidestep(LEVER.at[0] - st.x, LEVER.at[1] - st.z, 0.9)) { steps++; return; } if (t < 0.4 && !err) return; fig.work(true); fig.watch(lever.grip(eye)); fig.hold(holds, 'R'); to('reach'); }
        else if (err?.state === 'ended' && !at(st, 'lever') || t > 40) { fig.stay(false); stood = -20; to('off'); }
        return;
      }
      if (state === 'reach') { if (t >= REACH) to('push'); return; }
      if (state === 'push') { const k = Math.min(1, t / PUSH); lever.take(lever.on ? null : GIVES * k * k); if (k >= 1 || lever.on) { if (!lever.on) lever.throw(); lever.take(null); on = lever.on; mine = true; to('free'); } return; }
      if (state === 'free') { if (t > 0.3) fig.watch(eye.set(9.5, 1.95, 15.2)); if (t >= FREE) { letGo(); to('awake'); } return; }
      if (state === 'awake') { look(); if (t >= AWAKE) { if (mine && at(st, 'lever') && !st.attending) fig.errand('coils'); stood = 0; to('off'); } }
    },
    dispose() { letGo(); },
  };
}

export const attend = { works, main };
