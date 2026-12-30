// Celina's great palace in numbers (web/js/world/places/palace/plan.js, spots.js) and the furniture one can use (places/use.js).
//   node --test tests/js/palace.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalk, shapeOf } from '../../web/js/world/places/walk.js';
import { HEIGHTS, poseOf, upOf, taken, gettingUp } from '../../web/js/world/places/use.js';
import { WINGS, HALVES, DOORS, OUTER, GOWN_STANDS, doorsOf, arrivalsOf, toHouse, fromHouse, dirToHouse } from '../../web/js/world/places/palace/plan.js';
import { SPOTS, TOUR } from '../../web/js/world/places/palace/spots.js';

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e, dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const POSES = ['stand', 'sit', 'lean', 'lie', 'read', 'write', 'turn', 'paint', 'dance'];
/** The bare floor of a half as the plan gives it, without walls: enough to ask whether a spot lies in a room and out of the water. */
function floorOf(id) {
  const W = createWalk(), H = HALVES[id]; for (const r of H.rooms) W.floor(r.p ? { poly: r.p } : { ring: r.ring }, r.y); for (const s of H.stairs || []) W.stair({ ...s }); for (const w of H.wet || []) W.deny(w); return W;
}

test('every half belongs to a wing, and what is still to be built has rooms, a floor to arrive on and a way in', () => {
  for (const [id, h] of Object.entries(HALVES)) { assert.ok(WINGS[h.wing], id); assert.ok(h.title && h.what && h.file && h.at.length === 3, id); assert.ok(doorsOf(id).length >= 1, id); if (!h.built) { assert.ok(h.rooms.length && h.spawn, id); const W = floorOf(id), [x, z] = h.spawn.at; assert.ok(W.stand(x, z, h.floor ?? h.rooms[0].y), id + ' spawn'); } }
});
test('the frames of the house go there and back', () => {
  for (const id of Object.keys(HALVES)) { const p = [3.5, 1.2, -7.25], q = fromHouse(id, toHouse(id, p)); assert.ok(dist(p, q) < 1e-9, id); const d = dirToHouse(id, [0, 1]); assert.ok(near(Math.hypot(...d), 1)); }
});
test('doors meet: each leads to one half and back, faces the other, is wide enough for two, and one arrives on free floor', () => {
  for (const d of DOORS) {
    const [a, A, oa] = d.a, [b, B, ob] = d.b; assert.ok(HALVES[a] && HALVES[b] && a !== b); assert.ok(d.w >= 2.3, `${a}-${b}: ${d.w} m`); for (const o of [oa, ob]) assert.ok(near(Math.hypot(...o), 1), `${a}-${b}`);
    assert.equal(doorsOf(a).filter(x => x.to.half === b).length, 1); assert.equal(doorsOf(b).filter(x => x.to.half === a).length, 1); assert.ok(arrivalsOf(a)[b] && arrivalsOf(b)[a]);
    const p = toHouse(a, A), q = toHouse(b, B); if (!/boat/.test(d.a[3] || '')) { assert.ok(dist([p[0], p[2]], [q[0], q[2]]) < 50, `${a}-${b} lie ${dist(p, q).toFixed(1)} m apart`); }
    for (const [h] of [[a], [b]]) if (!HALVES[h].built) { const o = h === a ? b : a, r = arrivalsOf(h)[o], W = floorOf(h); assert.ok(W.stand(r.at[0], r.at[1], r.at[2]), `one arrives in ${h} from ${o} at ${r.at}`); }
  }
  for (const o of OUTER) assert.ok(HALVES[o.half]);
});
test('every half can be reached on foot from the causeway', () => {
  const seen = new Set(['approach']), go = ['approach']; while (go.length) { const h = go.pop(); for (const d of doorsOf(h)) if (d.to.half && !seen.has(d.to.half)) { seen.add(d.to.half); go.push(d.to.half); } } assert.deepEqual([...seen].sort(), Object.keys(HALVES).sort());
});
test('her places: every half has them, on its floor and out of the water, with exact heights for what she uses', () => {
  assert.deepEqual(Object.keys(SPOTS).sort(), Object.keys(HALVES).sort());
  for (const [half, list] of Object.entries(SPOTS)) { const W = HALVES[half].built ? null : floorOf(half); for (const [id, s] of Object.entries(list)) {
    if (!s.at || typeof s.at[0] !== 'number') continue; const n = `${half}/${id}`; assert.ok(POSES.includes(s.pose), n); assert.ok(s.look, n); if (W) { const q = s.pose === 'sit' ? s.up : s.at; assert.ok(W.stand(q[0], q[1], s.y), n + ' is not on the floor'); }
    if (s.pose === 'lean') assert.ok(s.use.rail && near(s.use.rail.y - s.y, half === 'room' ? 0.92 : 1.0, 1e-6) && s.other, n); if (s.pose === 'lie') assert.ok(s.use.bed && s.use.edge && s.use.head && s.use.feet && s.use.pillow && s.other, n); if (['read', 'write'].includes(s.pose)) assert.ok(s.use.book, n); if (s.pose === 'sit' && !['divan', 'low-table', 'bed-edge'].includes(id)) assert.ok(s.use.seat && s.up, n);
  } }
  for (const l of Object.values(TOUR)) { for (const [h, s] of l) assert.ok(SPOTS[h]?.[s], `the walk stops at ${h}/${s}`); }
});
test('the long walk never jumps: from one stop to the next it is the same half or the half behind one door', () => {
  const l = TOUR.long; for (let i = 1; i < l.length; i++) if (l[i][0] !== l[i - 1][0]) { const two = doorsOf(l[i - 1][0]).map(d => d.to.half); assert.ok(two.includes(l[i][0]), `${l[i - 1]} -> ${l[i]}`); }
});
test('twelve stands for twelve gowns, apart from one another and out of the way of the doors', () => {
  assert.equal(GOWN_STANDS.length, 12); GOWN_STANDS.forEach((a, i) => { GOWN_STANDS.slice(i + 1).forEach(b => assert.ok(dist(a.at, b.at) > 2.4, `${a.id} ${b.id}`)); assert.ok(dist(a.at, [0, 8.2]) > 3 && dist(a.at, [0, -8.2]) > 3, a.id); });
});

// ---- the furniture
function bedroom() { const W = createWalk(); W.floor({ rect: [-5, -5, 5, 5] }, 0); W.box({ x: 0, z: 0, w: 2.4, d: 2.2, y1: 1.2 }); W.box({ x: 0, z: -2.0, w: 6, d: 1.7, y1: 3 }); return W; }
const bed = { id: 'bed', use: 'lie', at: [0, 0.8, 0], size: [2, 1, 2], focus: { pos: [0, 0.8, -0.7], look: [0, 6, 1] }, up: [-1.9, 0.4] };
test('the eye of one who sits, lies, leans; a stop with `seat: true` sits as it always did', () => {
  const W = bedroom(); assert.ok(near(poseOf(bed, W).pos[1], 0.8 + HEIGHTS.lie)); assert.equal(poseOf(bed, W).hold, true);
  assert.ok(near(poseOf({ id: 'a', use: 'sit', focus: { pos: [3, 0, 3], look: [0, 1, 0] } }, W).pos[1], HEIGHTS.sit)); assert.ok(near(poseOf({ id: 'b', seat: true, focus: { pos: [3, 0, 3], look: [0, 1, 0] } }, W).pos[1], 1.18)); assert.ok(near(poseOf({ id: 'c', use: 'lean', focus: { pos: [3, 0, 3], look: [0, 1, 0] } }, W).pos[1], HEIGHTS.lean));
  const plain = { id: 'd', focus: { pos: [3, 1.6, 3], look: [0, 1, 0] } }; assert.deepEqual(poseOf(plain, W).pos, [3, 1.6, 3]); assert.equal(poseOf(plain, W).hold, false); assert.throws(() => poseOf({ ...plain, use: 'fly' }, W));
});
test('whoever lets go of the bed gets up at its side, softly, and then walks', () => {
  const W = bedroom(), pose = poseOf(bed, W), up = upOf(bed, W); assert.deepEqual(up, [-1.9, 0.4, 0]); gettingUp(W, [{ pose, up }]); let p = { x: 0, z: -0.7, y: 0 }, far = 0; for (let i = 0; i < 60; i++) { const n = W.move(p.x, p.z, p.y, 0, 0); far = Math.max(far, Math.hypot(n.x - p.x, n.z - p.z)); p = n; }
  assert.ok(W.stand(p.x, p.z, p.y, 0.02), 'on the floor'); assert.ok(far < 0.0501, 'softly: ' + far); assert.ok(p.x < -1.2, 'at the side one was told, not behind the bed'); const q = W.move(p.x, p.z, p.y, -0.06, 0); assert.ok(near(q.x, p.x - 0.06, 1e-3), 'and is free');
  assert.throws(() => upOf({ ...bed, up: [0, 0] }, W), /nobody can stand/);
});
test('a place where someone sits is taken', () => { const pose = { pos: [2, 1.18, 2] }; assert.ok(taken(pose, [{ x: 2.1, z: 2, y: 0, r: 0.4 }])); assert.ok(!taken(pose, [{ x: 3, z: 2, y: 0, r: 0.4 }])); assert.ok(!taken(pose, [])); });
