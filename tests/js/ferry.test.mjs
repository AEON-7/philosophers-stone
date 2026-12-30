// The boat on Thoth's river (web/js/world/places/thoth/ferry.js): its courses keep clear of everything, it never jumps, and it lies exactly where the plank goes out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BERTHS, STOPS, COURSES, HULL, MIST, courseOf, legsOf, createFerry, meantBy, orderIn } from '../../web/js/world/places/thoth/ferry.js';

// what lies in the water.  River: river.js; shore: shore.js.  [x, z, half width, half depth, turn] boxes and [x, z, r] rounds, and the sides one may not pass
const THINGS = {
  river: { discs: [[10.8, 81.5, 0.9], [15.6, 73, 2.0], [14.6, 90, 1.4], [16.4, 98, 1.0], [2.6, 101.6, 1.0]], boxes: [[6.6, 65.5, 4.7, 0.9, 0.42], [-2.05, 94.1, 5.95, 4.5, 0], [-2.1, 71.85, 1.9, 18.5, -0.062], [0, 26, 33, 28.4, 0]] },
  shore: { discs: [], boxes: [[78, 325.4, 12, 1.9, 0], [100, 365, 86, 34.6, 0], [-100, 365, 86, 34.6, 0], [64, 591, 50, 261, 0], [-64, 591, 50, 261, 0], [26, 903.6, 12, 1.8, 0], [0, 925, 60, 23.2, 0], [54, 870, 10, 40, 0], [-54, 870, 10, 40, 0]] },
};
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** How far the hull (a long rounded thing) is from everything in that half: metres, less than 0 is a collision. */
function room(half, x, z, turn, r = HULL.beam) {
  let best = 1e9; const T = THINGS[half];
  for (let k = -5; k <= 5; k++) { const f = k / 5 * (HULL.half - 0.4), px = x + Math.cos(turn) * f, pz = z - Math.sin(turn) * f, w = r * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(k) / 5.4, 2.6)));
    for (const [a, b, c] of T.discs) best = Math.min(best, Math.hypot(px - a, pz - b) - c - w);
    for (const [a, b, hw, hd, ry] of T.boxes) { const dx = px - a, dz = pz - b, cs = Math.cos(ry), sn = Math.sin(ry), lx = Math.abs(dx * cs - dz * sn) - hw, lz = Math.abs(dx * sn + dz * cs) - hd; best = Math.min(best, (lx > 0 || lz > 0 ? Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) : Math.max(lx, lz)) - w); } }
  return best;
}
const ways = []; for (const a of STOPS) for (const b of [...STOPS, 'drift']) if (a !== b) ways.push([a, b]);
function sail(a, b, { dt = 1 / 20, each, calm = false, most = 400 } = {}) {
  const F = createFerry({ at: a, calm }); assert.equal(F.go(b), true); let t = 0, was = { ...F.pose }, crossed = 0;
  while (F.state !== 'berth' && t < most) { const p = F.step(dt); t += dt; if (F.cross) { assert.ok(Math.hypot(p.x - MIST.x, p.z - MIST.z) < 0.6, 'it leaves a half in the mist'); crossed++; F.crossed(); was = { ...p, half: p.half }; continue; } if (F.state !== 'berth' || true) each?.(p, was, t, F); was = { ...p }; }
  return { F, t, crossed };
}

test('every way ends at its berth, to the centimetre, and passes the mist only between the two halves', () => {
  for (const [a, b] of ways) { const { F, t, crossed } = sail(a, b), goal = b === 'drift' ? a : b; assert.equal(F.at, goal, `${a} to ${b}`); const B = BERTHS[goal]; assert.ok(Math.hypot(F.pose.x - B.x, F.pose.z - B.z) < 0.01 && Math.abs(wrap(F.pose.turn - B.turn)) < 1e-9); assert.equal(crossed, BERTHS[a].half === BERTHS[goal].half ? 0 : 1); assert.ok(t > 20 && t < 190, `${a} to ${b} takes ${t.toFixed(0)} s`); }
});
test('it never jumps: no step over what its speed allows, no turn faster than a slow head follows, the last step to the berth a hand at most', () => {
  for (const [a, b] of ways) sail(a, b, { each: (p, w, t) => { const d = Math.hypot(p.x - w.x, p.z - w.z); assert.ok(d < 0.56, `${a} to ${b} at ${t.toFixed(1)}: ${d}`); const r = Math.abs(wrap(p.turn - w.turn)) * 20; assert.ok(r < 0.62, `${a} to ${b} at ${t.toFixed(1)} s turns ${r.toFixed(2)} rad a second`); if (p.state === 'berth') assert.ok(d < 0.13 && Math.abs(wrap(p.turn - w.turn)) < 0.02); } });
});
test('the hull keeps clear of the landing, the papyrus, the waiting boat, the stones under the water and every quay', () => {
  for (const [a, b] of ways) { let least = 9, at = null; sail(a, b, { each: p => { const r = room(p.half, p.x, p.z, p.turn); if (r < least) { least = r; at = [p.half, +p.x.toFixed(1), +p.z.toFixed(1)]; } } }); assert.ok(least > 0.3, `${a} to ${b}: ${least.toFixed(2)} m at ${at}`); }
});
test('stop: at rest within a few lengths, and on again; turn back: home without touching anything, wherever it was asked', () => {
  for (const [a, b] of ways) for (const when of [3, 14, 25, 38, 52, 70]) {
    const F = createFerry({ at: a }); F.go(b); let t = 0; const step = () => { const p = F.step(1 / 20); t += 1 / 20; if (F.cross) F.crossed(); return p; }; while (t < when && F.state !== 'berth') step(); if (F.state === 'berth') continue;
    const x = F.pose.x, z = F.pose.z, half = F.pose.half; F.stop(); for (let k = 0; k < 200; k++) step(); assert.ok(F.stopped, 'it lies still'); if (F.pose.half === half) assert.ok(Math.hypot(F.pose.x - x, F.pose.z - z) < 42); const y = { ...F.pose }; for (let k = 0; k < 40; k++) step(); assert.ok(Math.hypot(F.pose.x - y.x, F.pose.z - y.z) < 1e-9); F.on();
    const said = F.back(); let least = 9, at = null; while (F.state !== 'berth' && t < 900) { const p = step(), r = room(p.half, p.x, p.z, p.turn); if (r < least) { least = r; at = [p.half, +p.x.toFixed(1), +p.z.toFixed(1)]; } }
    assert.equal(F.state, 'berth'); if (said) assert.ok(F.at === a || F.at === b); assert.ok(least > 0.25, `${a} to ${b}, back at ${when}: ${least.toFixed(2)} at ${at}`);
  }
});
test('the seconds it says are the seconds it takes', () => {
  for (const [a, b] of ways) { const F = createFerry({ at: a }); F.go(b); F.step(0); const said = F.left; let t = 0; while (F.state !== 'berth') { F.step(1 / 60); if (F.cross) F.crossed(); t += 1 / 60; } assert.ok(Math.abs(said - t) < 0.06 * t + 2.5, `${a} to ${b}: said ${said.toFixed(1)}, took ${t.toFixed(1)}`); }
});
test('at once, and lying somewhere without having sailed there', () => {
  const F = createFerry(); F.go('sphinx'); F.step(0.1); assert.deepEqual(F.arrive(), { stop: 'sphinx', half: 'shore' }); assert.equal(F.at, 'sphinx'); assert.equal(F.pose.half, 'shore'); assert.equal(F.go('sphinx'), false); assert.equal(F.go('nowhere'), false); assert.ok(F.lie('pyramid')); assert.equal(F.pose.x, BERTHS.pyramid.x);
});
test('what a sentence asks of the boat', () => {
  const go = { pyramid: ['the pyramid please', 'Take us to the great pyramid', 'to the pyramids!', 'I want to see the tomb', 'sail to the Pyramid', 'the chamber'], sphinx: ['sphinx', 'The Sphinx, please', 'take me to the sphynx', 'go to the big lion', 'the guardian', 'to the white shore', 'can we go and see the sphinx'], landing: ['home', 'take us back', 'the landing stage', "let's go home", 'back to the start', 'the gate'], drift: ['let it drift', 'just drift', 'anywhere', 'drift', 'let us drift a while'] };
  for (const [k, l] of Object.entries(go)) for (const s of l) assert.deepEqual(meantBy(s), { go: k }, s);
  for (const s of ['', 'hello', 'what is the weather', 'the small pyramid', 'the other pyramid', "don't go to the pyramid", 'not the sphinx', 'never drift', 'tell me about stars', 'x'.repeat(300)]) assert.equal(meantBy(s), null, s);
  assert.deepEqual(meantBy('stop here', true), { do: 'stop' }); assert.deepEqual(meantBy('go on', true), { do: 'on' }); assert.deepEqual(meantBy('turn back', true), { do: 'back' }); assert.deepEqual(meantBy('turn round please', true), { do: 'back' }); assert.deepEqual(meantBy('arrive at once', true), { do: 'arrive' }); assert.deepEqual(meantBy('back from the sphinx to the pyramid'), { go: 'sphinx' });
});
test('a course is as long as it is drawn', () => { const c = courseOf([[0, 0], [10, 0], [20, 0]]); assert.ok(Math.abs(c.length - 20) < 0.01); assert.ok(Math.abs(c.at(5).x - 5) < 0.05); for (const k of Object.keys(COURSES)) { const [a, b] = k.split('>'); void a; void b; } assert.equal(legsOf('landing', 'sphinx').length, 2); assert.equal(legsOf('sphinx', 'pyramid').length, 1); });

test('in a talk only a clause that asks for it is an order to the boat', () => {
  const at = (t, away) => { const m = orderIn(t, away); return m ? m.go || m.do : null; };
  for (const [t, w] of [['Take us to the Sphinx', 'sphinx'], ['Okay, take me to the Great Pyramid please.', 'pyramid'], ["Let's sail to the pyramids", 'pyramid'], ['Can you take us to the Sphinx?', 'sphinx'], ['Beautiful night. Let it drift.', 'drift'], ['Sail back to the landing', 'landing'], ['let us visit the great sphinx', 'sphinx']]) assert.equal(at(t), w, t);
  for (const t of ['The Sphinx is older than the pyramids', 'I went to the pyramids once', 'What does the Sphinx mean to you?', 'Take us to the Sphinx tomorrow', "I can't stop thinking about it", 'Do you know who built the great pyramid', 'I drift through my days']) assert.equal(at(t), null, t);
  for (const [t, w] of [['Stop the boat', 'stop'], ['stop here please', 'stop'], ['Turn back.', 'back'], ["let's turn around", 'back'], ['Sail on', 'on']]) assert.equal(at(t, true), w, t);
  for (const t of ["Don't stop talking", 'I never want this to stop', 'stop worrying about it', 'We should turn to another question', 'Go on, tell me more']) assert.equal(at(t, true), null, t);
});
