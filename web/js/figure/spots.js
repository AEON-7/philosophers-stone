// Where somebody who was called comes from, and where they stop (docs/SUMMON.md). Plain arithmetic, no three.js, no page:
// tests/js/summon-spots.test.mjs.
//
//   const walk = roomOf(realm)                              one walk for every realm: a place's own (places/walk.js), or the same
//                                                           object made from an older hall's colliders, ground and bounds
//   besideSpot({ walk, him, doors, others, eye, from })     -> { x, z, y, waits } | null     where they stop (from: where they are, if they are here already)
//   outside(view, him, x, z, y)                             degrees by which a face there is off his picture (0: he sees it)
//   standsWell({ walk, him, p, eye, rules })                they stand well already, where they are
//   twoSpots({ walk, him, eye, doors, others, rules })      -> { x, z, y, yaw, moved } | null   where he is set down so that both have room
//   nearerOnWay({ walk, from, goal, him, eye, sight })      -> { x, z, y, path } | null    a hidden spot further on along a long way
//   entrance({ walk, him, goal, eye, doors, others, sight }) -> { x, z, y, kind, seen, path } | null    where they come from
//   exit({ ... })                                           the same, for leaving
//   ownSide({ walk, him, from, spot, doors, others, eye })  -> { x, z, y, side } | null     where they stop when he stands between them and `spot` on a narrow way
//   comesAfter({ walk, him, trail, eye, doors, others, sight }) -> { x, z, y, goal, path } | null    a hidden spot a few steps behind him, on the way he came by, and where they stop from there
//   sees(eye, sight, x, y, z)                               does he see a person standing there?
//
// him: { x, z, y (his feet), yaw (0 looks to -Z, as in core/nav.js) }.  eye: { x, y, z, dir: [x, y, z], half (radians: half the
// width of his picture), up (half its height) }.  doors: [{ x, z, y, in: [x, z] (the way into the room), r }].  others: [{ x, z, y, r }].
import { createWalk } from '../world/places/walk.js';
import { mouthOf } from '../core/doors.js';

const D = Math.PI / 180;
export const RULES = {
  near: 2.25, nearest: 1.9, farthest: 2.9,      // m from him to the one who stands beside him
  sides: [28, 23, 35, 44, 58, 76, 96, 118, 140],   // degrees off the line he looks along
  narrow: [28, 16, 10],                         // the same in a narrow picture (a phone held upright): nearly before him, or he would not see them
  rise: 1.35,                                   // m higher or lower than he stands (a steep stair)
  company: 0.95,                                // m between two who stand (middle to middle, more than their widths)
  pass: 1.95,                                   // how far from him a way goes past, where there is room
  reach: [0.9, 1.4, 1.9],                       // so much further off than that, if only there he sees them
  waitWithin: 7,                                // no room beside him: how far off they may wait
  come: [4.5, 10], doorWithin: [3.2, 13], way: 20,       // m: how far off they come in, and the longest way
  margin: 8 * D,                                // how far outside his picture is unseen
  shoulder: 0.45,                               // half a person's width, for what is seen of them at the picture's edge
};
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
export const lengthOf = (from, path) => { let s = 0, x = from[0], z = from[1]; for (const p of path || []) { s += dist(x, z, p[0], p[1]); x = p[0]; z = p[1]; } return s; };

const fromLine = (h, p, q) => { const ex = q[0] - p[0], ez = q[1] - p[1], l = ex * ex + ez * ez || 1e-9, k = Math.min(1, Math.max(0, ((h.x - p[0]) * ex + (h.z - p[1]) * ez) / l)); return dist(p[0] + ex * k, p[1] + ez * k, h.x, h.z); };

const rooms = new WeakMap();
/** The walk of a realm. An older hall has none: one is made of its colliders, its ground and its bounds, and made again when
 *  the list of its colliders has grown (a thing that was built later).  `mine(c)`: a collider that is a person, not a wall. */
export function roomOf(realm, mine = () => false) {
  if (realm.walk) return realm.walk;
  const list = (realm.colliders || []).filter(c => !c.person && !mine(c)), had = rooms.get(realm);
  if (had && had.n === list.length) return had.walk;
  const W = createWalk(), b = realm.bounds || { r: 200 }, cx = b.x || 0, cz = b.z || 0, r = b.r || 200, g = realm.ground || (() => 0);
  W.floor({ in: (x, z) => dist(x, z, cx, cz) <= r, box: [cx - r, cz - r, cx + r, cz + r] }, (x, z) => g(x, z) || 0);
  W.parts(list);
  for (const w of realm.water || []) W.deny(w);
  if (had) W.movers.push(...had.walk.movers);
  rooms.set(realm, { walk: W, n: list.length });
  return W;
}

/** Room for a person and a little air: stands there, and could stand a hand's breadth to each side. */
export function roomy(walk, x, z, y, air = 0.22) {
  if (!walk.stand(x, z, y, 0.02)) return false;
  for (const [dx, dz] of [[air, 0], [-air, 0], [0, air], [0, -air]]) if (!walk.stand(x + dx, z + dz, y, 0.02)) return false;
  return true;
}
/** Level floor all round, an arm's length each way: there she can stop and turn (a turn carries her a step aside).  Not so on the narrow step round a bed. */
export function even(walk, x, z, y, reach = 0.5) {
  for (let k = 0; k < 8; k++) { const g = walk.ground(x + Math.cos(k * Math.PI / 4) * reach, z + Math.sin(k * Math.PI / 4) * reach, y); if (g !== undefined && Math.abs(g - y) > 0.06) return false; }
  return true;
}
const crowded = (others, x, z, y, gap) => (others || []).some(o => Math.abs((o.y || 0) - y) < 1.6 && dist(o.x, o.z, x, z) < Math.max(gap, (o.r || 0) + 0.5));
const FACE = 1.55, WAIST = 1.05, FLAT = { half: 43 * D, up: 27 * D, pitch: 0, y: null };
/** How his picture lies: from an eye (see above), his glance up or down only so far as it says where he is going. */
export const viewOf = (eye) => (eye ? { half: eye.half, up: eye.up || FLAT.up, y: eye.y, pitch: Math.max(-0.45, Math.min(0.45, Math.asin(Math.max(-1, Math.min(1, eye.dir[1])))))} : FLAT);
/** Degrees by which the face of somebody who stands at (x, z), feet at y, is off his picture: a shoulder's width inside its side
 *  edge and a hand's breadth inside its upper and lower one is 0.  yaw: which way the picture looks (his own, unless it is given). */
export function outside(view, him, x, z, y, yaw = him.yaw) {
  const d = Math.max(0.3, dist(x, z, him.x, him.z)), a = wrap(Math.atan2(-(x - him.x), -(z - him.z)) - yaw), up = y + FACE - (view.y ?? him.y + 1.65);
  // as the picture has it: to the side and up over the depth before the eye (at the side of a picture a thing lies nearer its lower edge)
  const c = Math.cos(view.pitch), s = Math.sin(view.pitch), deep = d * Math.cos(a) * c + up * s, side = Math.asin(Math.min(1, RULES.shoulder / d));
  if (deep < 0.25) return Math.max(5, (Math.abs(a) + side - view.half) / D);
  const h = Math.atan(d * Math.abs(Math.sin(a)) / deep) + side - view.half, v = Math.atan(Math.abs(up * c - d * Math.cos(a) * s) / deep) + 5 * D - view.up;
  return (Math.max(0, h) + Math.max(0, v)) / D;
}
/** Does he see their face, now?  (sees() asks the opposite question: whether anything at all of them might be seen.) */
export const seesFace = (eye, sight, x, y, z) => outside(viewOf(eye), { x: eye.x, z: eye.z, y: eye.y - 1.65, yaw: 0 }, x, z, y, Math.atan2(-eye.dir[0], -eye.dir[2])) < 3 && !(sight && sight.blocked(eye.x, eye.y, eye.z, x, y + FACE, z));
export const inDoor = (doors, x, z, y) => (doors || []).some(d => (d.y === undefined || Math.abs(d.y - y) < 1.6) && (dist(d.x, d.z, x, z) < (d.r || 1) + 0.6 || (d.mouth && d.mouth(x, z, 0.3))));
const point = (him, deg, d) => { const a = him.yaw + deg * D; return [him.x - Math.sin(a) * d, him.z - Math.cos(a) * d]; };       // + = to his left

/** Degrees by which somebody at (x, z) is out of the free part of his picture: all of it, or, with a leaf of the page open, about rules.at (degrees to his left). */
/** The highest he may look with her face still in the picture, thirteen degrees above its lower edge (she stands lower on a stair, and he looks up into a dome). Never lower than 25 degrees down. */
export function pitchFor(view, him, p) {
  const ahead = Math.max(0.6, dist(p.x, p.z, him.x, him.z) * Math.cos(wrap(Math.atan2(-(p.x - him.x), -(p.z - him.z)) - him.yaw)));
  return Math.max(-25 * D, Math.atan2(p.y + FACE - (him.y + 1.65), ahead) + view.up - 13 * D);
}
/** The same for a stop of a walk she leads: the highest he may look with her whole upper body, from the waist up, above the lower edge of what is free.
 *  cover: the share of his picture's height that a leaf of the page takes at the bottom (the strip of the walk on a phone, 0 to 0.7).  ahead: how far before him she stands, along his glance. */
export const pitchOver = (up, eyeY, p, ahead, cover = 0) => Math.max(-25 * D, Math.atan2(p.y + WAIST - eyeY, Math.max(0.6, ahead)) + Math.atan((1 - 2 * cover) * Math.tan(up)));
export function hiddenBy(rules, view, him, x, z, y) {
  if (rules.at === undefined) return outside(view, him, x, z, y);
  return Math.max(0, Math.abs(wrap(Math.atan2(-(x - him.x), -(z - him.z)) - him.yaw) / D - rules.at) - (rules.give ?? 12));      // (give: how far to either side of it is free too)
}
/** Beside him: about two metres off, to one side of what he looks at, where a person has room and nothing solid is between. */
export function besideSpot({ walk, him, doors = [], others = [], side = 1, rules = RULES, eye = null, from = null, level = 6 }) {
  let y0 = walk.ground(him.x, him.z, him.y); if (y0 === undefined) y0 = him.y;
  let at = [him.x, him.z, y0]; if (!walk.stand(at[0], at[1], y0, 0.05)) at = walk.free(him.x, him.z, y0, 2) || walk.free(him.x, him.z, y0, 9) || at;
  const view = viewOf(eye), slim = view.half < 32 * D, degs = slim ? rules.narrow.concat(rules.sides.slice(1)) : rules.sides, list = [];
  // whoever is here already stays on the side they are on: they do not cross before him to stand at his other hand
  const mine = from ? (wrap(Math.atan2(-(from.x - him.x), -(from.z - him.z)) - him.yaw) >= 0 ? 1 : -1) : side, over = from ? 1.6 : 0.15;
  // where he sees their face without turning his head comes first, a little further off if need be; two metres and a hand to his
  // side is best; right before him nobody stands who can help it
  for (const d of [rules.near, rules.near + 0.35, rules.farthest, rules.farthest + 0.5, ...rules.reach.map(r => rules.farthest + r)]) for (const deg of degs) for (const s of [mine, -mine]) {
    const [x, z] = point(him, deg * s, d), y = walk.clear(at, [x, z]); if (y === undefined || Math.abs(y - at[2]) > rules.rise) continue;
    const off = hiddenBy(rules, view, him, x, z, y); if (d > rules.farthest + 0.51 && off > 1) continue;
    list.push({ x, z, y, waits: false, deg: deg * s, cost: off * 0.25 + Math.abs(deg - rules.sides[0]) * 0.03 + (rules.at === undefined ? Math.max(0, 18 - deg) * 0.08 : 0) + (d - rules.near) * (slim ? 0.7 : 1.5) + (s === mine ? 0 : over) + Math.max(0, Math.abs(y - at[2]) - 0.2) * level });      // (level: what a metre higher or lower costs: at the top of a stair they stand on the landing, not down on its steps, if there is a place there)
  }
  list.sort((a, b) => a.cost - b.cost);
  // (hard by a parapet, with a hand's breadth to spare, rather than out of his picture altogether)
  // (and beside a step, or on it, only where there is no level floor nearly as good)
  let hard = null, rough = null; const plain = ({ cost, ...c }) => c;
  for (const c of list) {
    if ((hard && c.cost > hard.cost + 3) || (rough && c.cost > rough.cost + 1.5)) break;
    if (crowded(others, c.x, c.z, c.y, rules.company) || inDoor(doors, c.x, c.z, c.y)) continue;
    if (roomy(walk, c.x, c.z, c.y)) { if (even(walk, c.x, c.z, c.y)) return plain(c); rough ||= c; } if (!hard && roomy(walk, c.x, c.z, c.y, 0.08)) hard = c;
  }
  if (rough || hard) return plain(rough || hard);
  // no room at his side: the nearest free spot he can be reached from, never closer than two metres, not right before him if it can be helped
  let best = null, score = Infinity;
  for (let d = rules.near; d <= rules.waitWithin; d += 0.5) for (let k = 0; k < 24; k++) {
    const deg = k * 15 - 180, [x, z] = point(him, deg, d);
    for (const y of walk.heights ? walk.heights(x, z) : [walk.ground(x, z, at[2])]) {
      if (y === undefined || Math.abs(y - at[2]) > 2.2 || !roomy(walk, x, z, y, 0.1) || crowded(others, x, z, y, rules.company) || inDoor(doors, x, z, y)) continue;
      const seen = hiddenBy(rules, view, him, x, z, y) < 3, w = d + (Math.abs(deg) < 14 ? 0.8 : 0) + (seen ? 0 : 1.2) + Math.abs(y - at[2]); if (w >= score) continue;
      const way = walk.plan([x, z, y], at, 1500); if (!way || lengthOf([x, z], way) > rules.waitWithin * 1.8) continue;
      best = { x, z, y, deg, waits: true, seen: seen && d <= 4.5 && Math.abs(y - at[2]) < 0.8 && walk.clear(at, [x, z]) !== undefined }; score = w;      // (seen: a narrow path, and they stand a little before him on it, where he sees them)
    }
    if (best && score < d) return best;
  }
  return best;
}

/** Does p, where they stand already, do as well?  (Whoever stands before him in his picture does not walk round him to be "beside".) */
export function standsWell({ walk, him, p, eye = null, rules = RULES }) {
  const d = dist(p.x, p.z, him.x, him.z);
  return d > 1.7 && d < Math.max(3.9, rules.farthest + 0.5) && Math.abs(p.y - him.y) < 0.8 && hiddenBy(rules, viewOf(eye), him, p.x, p.z, p.y) < 3 && walk.clear([him.x, him.z, him.y], [p.x, p.z]) !== undefined;
}

/** What her way from a to b costs her with him where he stands, in metres: he is passed with an arm's length to spare, or not at all; a step up or down counts, for each takes her three seconds.
 *  Infinity: there is none. */
export function wayPast(walk, a, b, him, cap = 2600) {
  const lim = Math.min(0.95, dist(a.x, a.z, him.x, him.z) - 0.05, dist(b.x, b.z, him.x, him.z) - 0.05), path = walk.plan([a.x, a.z, a.y], [b.x, b.z, b.y], cap, (p, q) => fromLine(him, p, q) < lim); if (!path) return Infinity;
  let y = a.y, x = a.x, z = a.z, rise = 0; for (const p of path) { const n = Math.max(1, Math.ceil(dist(x, z, p[0], p[1]) / 0.25)); for (let i = 1; i <= n; i++) { const g = walk.ground(x + (p[0] - x) * i / n, z + (p[1] - z) * i / n, y) ?? y; if (Math.abs(g - y) > 0.06) rise += Math.abs(g - y); y = g; } x = p[0]; z = p[1]; }
  return lengthOf([a.x, a.z], path) + rise * 6;
}
/** She comes after him, and he stands still: `spot` is where he would see her best (besideSpot).  When he fills the narrow way to it, and the way round is long (a whole garden, a basin, the rows
 *  of a theatre up and down again), she does not walk it: she stops on her own side of him, two metres off, and stays there until he walks on. */
export function ownSide({ walk, him, from, spot = null, doors = [], others = [], rules = RULES, eye = null }) {
  const cost = spot && !spot.waits ? wayPast(walk, from, spot, him) : Infinity; if (cost <= (spot ? dist(from.x, from.z, spot.x, spot.z) : 0) * 1.6 + 2.5) return spot;
  let y0 = walk.ground(him.x, him.z, him.y); if (y0 === undefined) y0 = him.y; let at = [him.x, him.z, y0]; if (!walk.stand(at[0], at[1], y0, 0.05)) at = walk.free(him.x, him.z, y0, 2) || at;
  const view = viewOf(eye), list = [];
  for (const d of [2.1, 2.5, 1.85, 2.9, 3.4]) for (let k = 0; k < 24; k++) {
    const deg = k * 15 - 180, [x, z] = point(him, deg, d), y = walk.clear(at, [x, z]); if (y === undefined || Math.abs(y - at[2]) > rules.rise || crowded(others, x, z, y, rules.company) || inDoor(doors, x, z, y)) continue;
    const off = hiddenBy(rules, view, him, x, z, y); list.push({ x, z, y, deg, waits: false, side: true, w: dist(from.x, from.z, x, z) * 0.6 + Math.min(off, 90) * 0.03 + Math.abs(d - 2.1) + (Math.abs(deg) < 14 ? 0.8 : 0) + Math.abs(y - at[2]) * 1.5 + Math.abs(y - from.y) });
  }
  list.sort((a, b) => a.w - b.w); let tried = 0, rough = null, best = null, least = Infinity;
  for (const { w, ...c } of list) {                                      // (level floor before the edge of a step, if it is nearly as good)
    if (tried > 12 || (rough && w > rough.w + 1.2)) break; if (!roomy(walk, c.x, c.z, c.y, 0.1)) continue; const flat = even(walk, c.x, c.z, c.y, 0.35); if (!flat && rough) continue;
    tried++; const n = wayPast(walk, from, c, him, 1200); if (n > dist(from.x, from.z, c.x, c.z) * 1.6 + 2.5 + Math.abs(c.y - from.y) * 6) continue;
    if (flat) { best = c; least = n; break; } rough = { c, n, w };
  }
  if (!best && rough) { best = rough.c; least = rough.n; }
  return best && cost > least + 4 ? best : spot || best;
}
/** He has gone on ahead, and she is out of his sight, far behind: a spot a few steps behind him, where he sees neither it nor her, on the way he came by (trail: where he walked, the newest last),
 *  or, with no such way, anywhere near him that he does not see; and where she stops, coming from there. */
export function comesAfter({ walk, him, trail = [], eye, doors = [], others = [], sight = null, rules = RULES, spot = null, near = 3, far = 6.5 }) {
  const fits = (x, z, y) => {
    if (!roomy(walk, x, z, y, 0.08) || crowded(others, x, z, y, rules.company) || inDoor(doors, x, z, y) || sees(eye, sight, x, y, z)) return null;
    const goal = ownSide({ walk, him, from: { x, z, y }, spot, doors, others, rules, eye }); if (!goal || goal.waits) return null;
    const path = walk.plan([x, z, y], [goal.x, goal.z, goal.y], 1200); return path && lengthOf([x, z], path) <= 9 ? { x, z, y, kind: 'behind', seen: false, goal, path, length: lengthOf([x, z], path) } : null;
  };
  let s = 0, a = him; for (let i = trail.length - 1; i >= 0; i--) { const p = trail[i]; s += dist(a.x, a.z, p.x, p.z); a = p; const d = dist(p.x, p.z, him.x, him.z); if (s > far * 1.6) break; if (d < near || d > far) continue; const y = walk.ground(p.x, p.z, p.y); if (y === undefined || Math.abs(y - p.y) > 0.6) continue; const f = fits(p.x, p.z, y); if (f) return f; }
  let y0 = walk.ground(him.x, him.z, him.y); if (y0 === undefined) y0 = him.y; let tried = 0;
  for (const d of [3.6, 4.4, 5.4, 6.4]) for (const deg of [180, 160, -160, 140, -140, 120, -120, 100, -100, 80, -80]) { const [x, z] = point(him, deg, d), y = walk.ground(x, z, y0); if (y === undefined || Math.abs(y - y0) > 1.5 || !walk.stand(x, z, y, 0.02)) continue; if (tried++ > 14) return null; const f = fits(x, z, y); if (f) return f; }
  return null;
}

/** Where he stands so that somebody beside him is in his picture: here if it goes; else the nearest spot, up to a few steps back or aside, from which he looks
 *  (nearly) the same way.  -> { x, z, y, yaw, moved } or null: nowhere near */
export function twoSpots({ walk, him, eye = null, doors = [], others = [], rules = RULES }) {
  const fits = (h) => { const e = eye && { ...eye, y: h.y + 1.65 }, g = besideSpot({ walk, him: h, doors, others, rules, eye: e }); return !!g && (g.waits ? g.seen : hiddenBy(rules, viewOf(e), h, g.x, g.z, g.y) < 4); };
  if (fits(him)) return { x: him.x, z: him.z, y: him.y, yaw: him.yaw, moved: false };
  const at = [him.x, him.z, him.y], list = [];
  for (let d = 0; d <= 4; d += 0.5) for (const a of d ? [180, 160, -160, 140, -140, 115, -115, 90, -90] : [0]) for (const t of [0, 14, -14, 28, -28]) list.push({ d, a, t, cost: d + Math.abs(t) / 14 + (d ? (180 - Math.abs(a)) / 90 : 0) });
  list.sort((p, q) => p.cost - q.cost); let tried = 0;
  for (const c of list) {
    if (!c.d && !c.t) continue; const [x, z] = c.d ? point(him, c.a, c.d) : [him.x, him.z], y = c.d ? walk.clear(at, [x, z]) : him.y; if (y === undefined || Math.abs(y - him.y) > 0.6 || (c.d && (!roomy(walk, x, z, y) || inDoor(doors, x, z, y) || crowded(others, x, z, y, 1.6)))) continue;
    if (tried++ > 400) break; const h = { x, z, y, yaw: him.yaw + c.t * D }; if (fits(h)) return { ...h, moved: true };
  }
  return null;
}

/** At a stop: where he stands (`his`, the stop's own place, or a few steps from it) and where she stands, chosen together.  From his place he looks at `look` and has her in the same picture, he gets there
 *  without passing through her, and she gets to hers.  from: where the two are now ({ him, her }).  -> { his: { x, z, y, yaw }, hers } or null: nowhere here do the two of them stand so */
export function pairAt({ walk, his, look = null, from = null, eye = null, doors = [], others = [], side = 1, rules = RULES, apart = 1.2 }) {
  const at = [his.x, his.z, his.y], view = viewOf(eye), list = [[0, 0]], best = { cost: Infinity }; for (const d of [0.7, 1.4, 2.1, 2.8, 3.6]) for (let k = 0; k < 12; k++) list.push([d, k * 30]);
  let tried = 0, checks = 0; for (const [d, a] of list) {
    if (d * 1.1 >= best.cost || tried > 40) break; const x = his.x + Math.sin(a * D) * d, z = his.z + Math.cos(a * D) * d, y = d ? walk.clear(at, [x, z]) : his.y; if (y === undefined || Math.abs(y - his.y) > 0.9 || (d && (!roomy(walk, x, z, y, 0.12) || inDoor(doors, x, z, y) || crowded(others, x, z, y, 1.3)))) continue;
    const yaw = look ? Math.atan2(-(look[0] - x), -(look[1] - z)) : his.yaw, h = { x, z, y, yaw }; tried++;
    for (const s of [side, -side]) {
      const g = besideSpot({ walk, him: h, doors, others, side: s, rules, eye: eye && { ...eye, y: y + 1.65 } }); if (!g || (g.waits && !g.seen)) continue;
      const off = hiddenBy(rules, view, h, g.x, g.z, g.y); if (off > 34) continue; let cost = d * 1.1 + off * 0.1 + (s === side ? 0 : 0.2) + Math.abs(g.y - y) * 0.8; if (cost >= best.cost) continue;
      if (from && from.him && checks++ < 10) {
        // (he walks behind her: a few metres short of her place he is when he turns off to his own.  On a narrow path his is therefore on this side of hers, not beyond her)
        let p = [from.him.x, from.him.z, from.him.y]; const r = from.her && walk.plan([from.her.x, from.her.z, from.her.y], [g.x, g.z, g.y], 5000); if (from.her && !r) cost += 6; else if (r && lengthOf([from.her.x, from.her.z], r) > 4.5) { const w = [[from.her.x, from.her.z], ...r]; let left = 3.3; for (let i = w.length - 1; i > 0; i--) { const l = dist(w[i][0], w[i][1], w[i - 1][0], w[i - 1][1]); if (left <= l) { const q = left / l, qx = w[i][0] + (w[i - 1][0] - w[i][0]) * q, qz = w[i][1] + (w[i - 1][1] - w[i][1]) * q; p = [qx, qz, walk.ground(qx, qz, g.y) ?? g.y]; break; } left -= l; } }
        const near = dist(p[0], p[1], g.x, g.z), lim = Math.min(apart, near - 0.05, dist(x, z, g.x, g.z) - 0.05), there = dist(p[0], p[1], x, z) < 0.4, way = there ? [] : walk.plan(p, [x, z, y], 5000, (m, n) => fromLine(g, m, n) < lim), bare = there ? [] : walk.plan(p, [x, z, y], 5000);
        if (!way || lengthOf(p, way) > lengthOf(p, bare) * 1.4 + 2) cost += 4; if (dist(from.him.x, from.him.z, g.x, g.z) < 1.6) cost += 1.5;
      }
      if (cost < best.cost) Object.assign(best, { cost, his: h, hers: g }); if (s === side && off <= 1) break;
    }
  }
  return best.his ? { his: best.his, hers: best.hers } : null;
}

/** Does he see any of a person who stands at (x, z), feet at y?  sight: core/sight.js createSight(...), or null. */
export function sees(eye, sight, x, y, z, margin = RULES.margin) {
  const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz); if (d < 0.6) return true;
  const [fx, fy, fz] = eye.dir, fl = Math.hypot(fx, fz);
  if (fl > 0.25) {                                                      // (looking almost straight up or down, the sides mean nothing: taken as seen)
    const off = Math.abs(wrap(Math.atan2(dx, dz) - Math.atan2(fx, fz))) - Math.atan2(RULES.shoulder, d);
    // tilted, the picture is wider at the floor or the roof than at its middle
    const tilt = Math.min(1.2, Math.abs(Math.atan2(fy, fl))); if (off > Math.min(2.6, eye.half / Math.max(0.35, Math.cos(tilt))) + margin) return false;
  }
  if (!sight) return true;
  // head, breast and knees, and both shoulders: hidden only when all of it is
  const sx = -dz / d * 0.35, sz = dx / d * 0.35;
  for (const [ox, h, oz] of [[0, 1.62, 0], [0, 1.1, 0], [0, 0.4, 0], [sx, 1.3, sz], [-sx, 1.3, -sz]]) if (!sight.blocked(eye.x, eye.y, eye.z, x + ox, y + h, z + oz)) return true;
  return false;
}

/** Where they come in. A true door out of his sight first, then a free spot just past the edge of his picture (or behind a wall),
 *  then a door he does see (they step out of it), and at the last the edge of the picture itself, in the light. */
export function entrance({ walk, him, goal, eye, sight = null, doors = [], others = [], rules = RULES, leaving = false }) {
  const list = [], add = (x, z, y, kind, cost) => {
    if (crowded(others, x, z, y, rules.company) || dist(x, z, him.x, him.z) < 2.6) return;
    const seen = sees(eye, sight, x, y, z); list.push({ x, z, y, kind, seen, cost: cost + (seen ? (kind === 'door' ? 30 : 60) : 0) });
  };
  for (const d of doors) {
    const way = d.in || [him.x - d.x, him.z - d.z], l = Math.hypot(way[0], way[1]) || 1;
    for (const s of [0.5, 0.9, 1.4, 2]) {                               // just inside it, where one can stand
      const x = d.x + way[0] / l * s, z = d.z + way[1] / l * s, h = dist(x, z, him.x, him.z), y = walk.ground(x, z, d.y ?? him.y);
      if (y === undefined || !walk.stand(x, z, y, 0.03)) continue;
      if (h >= rules.doorWithin[0] && h <= rules.doorWithin[1]) add(x, z, y, 'door', h * 0.3);
      break;
    }
  }
  const [near, far] = rules.come, base = Math.atan2(him.x - goal.x, him.z - goal.z);        // the yaw (his) toward the goal
  for (let d = near; d <= far + 0.01; d += 0.9) for (let k = 0; k < 36; k++) {
    const a = k * 10 * D, x = him.x - Math.sin(a) * d, z = him.z - Math.cos(a) * d;
    for (const y of walk.heights ? walk.heights(x, z) : [walk.ground(x, z, him.y)]) {
      if (y === undefined || Math.abs(y - him.y) > 4 || !roomy(walk, x, z, y, 0.12)) continue;
      const off = Math.abs(wrap(a - him.yaw)), edge = Math.abs(off - eye.half - rules.margin - 0.2);
      // the best: a middling way, just past the edge of what he sees, on the side where they will stand
      add(x, z, y, 'spot', 6 + Math.abs(d - (rules.mid || 6.2)) * 0.8 + edge * 3 + Math.abs(wrap(a - base)) * 1.6 + Math.abs(y - him.y) * 2);
    }
  }
  list.sort((a, b) => a.cost - b.cost);
  // (floor nobody can walk to him from, beyond a parapet say: one try, and whatever is openly joined to that spot is out too)
  // and a way that need not squeeze past him comes before one that must
  // and one that comes to him without a long way round him or a basin before one that does not (nobody crosses close before him: from his other hand they would go all round his back, minding())
  const front = { x: him.x - Math.sin(him.yaw) * 1.9, z: him.z - Math.cos(him.yaw) * 1.9 }; front.r = Math.min(0.9, dist(goal.x, goal.z, front.x, front.z) - 0.7);
  const across = (c, path) => !leaving && front.r > 0.1 && path.some((p, i) => fromLine(front, i ? path[i - 1] : [c.x, c.z], p) < front.r + 0.44);
  const cut = [], round = [], apart = (p, q) => fromLine(him, p, q) < rules.pass - 0.15; let tried = 0, tight = null, long = null;
  for (const c of list) {
    if (cut.some(q => Math.hypot(q.x - c.x, q.z - c.z) < 7 && walk.clear([q.x, q.z, q.y], [c.x, c.z, c.y]) !== undefined)) continue;
    if (c.seen && long && !long.seen) break;                            // (rather the long way than out of nothing before his eyes)
    if (round.some(q => Math.hypot(q.x - c.x, q.z - c.z) < 1.5)) continue;
    if (tried++ > 16) break;
    const a = [c.x, c.z, c.y], b = [goal.x, goal.z, goal.y], find = (shut) => (leaving ? walk.plan(b, a, 1800, shut) : walk.plan(a, b, 1800, shut));
    let path = find(apart), squeeze = false; if (!path) { squeeze = true; if (tight) { if (tried > 9) break; } path = find(null); }
    if (!path) { cut.push(c); continue; }
    const L = leaving ? lengthOf([goal.x, goal.z], path) : lengthOf([c.x, c.z], path);
    if (L > rules.way || L < (leaving ? 1.5 : 2.2)) continue;
    if (!squeeze && (L > dist(c.x, c.z, goal.x, goal.z) * 1.5 + 2 || across(c, path))) { round.push(c); if (!long || L < long.length) long = { ...c, path, length: L }; continue; }
    if (!squeeze) return { ...c, path, length: L }; tight ||= { ...c, path, length: L, squeeze };
  }
  return long || tight;
}
export const exit = (o) => entrance({ ...o, leaving: true });

/** A long way to him from where she lives (out of her temple, down the steps and across the square): the hidden spot beside that
 *  way from which it is still at least `rules.last` metres, so that he sees her come out of the door and need not wait while she
 *  crosses the house.  null: none, or the way is short. */
export function nearerOnWay({ walk, from, goal, him, eye, sight = null, others = [], rules = RULES, least = 8, most = 34 }) {
  const way = walk.plan([from.x, from.z, from.y], [goal.x, goal.z, goal.y], 9000); if (!way) return null;
  const pts = [[from.x, from.z]]; for (const p of way) { const a = pts[pts.length - 1], n = Math.max(1, Math.ceil(dist(a[0], a[1], p[0], p[1]) / 0.75)); for (let k = 1; k <= n; k++) pts.push([a[0] + (p[0] - a[0]) * k / n, a[1] + (p[1] - a[1]) * k / n]); }
  let y = from.y; for (const p of pts) { y = walk.ground(p[0], p[1], y) ?? y; p[2] = y; }
  let left = 0; if (lengthOf(pts[0], pts) < least + 4) return null;
  for (let i = pts.length - 1; i > 0; i--) {
    const p = pts[i], q = pts[i - 1]; left += dist(p[0], p[1], q[0], q[1]); if (left < least) continue; if (left > most) return null;
    const l = dist(p[0], p[1], q[0], q[1]) || 1, nx = -(p[1] - q[1]) / l, nz = (p[0] - q[0]) / l;
    for (const s of [0, 1, -1, 1.8, -1.8, 2.6, -2.6, 3.4, -3.4]) {
      const x = q[0] + nx * s, z = q[1] + nz * s, h = walk.clear([q[0], q[1], q[2]], [x, z]);
      if (h === undefined || !roomy(walk, x, z, h, 0.12) || crowded(others, x, z, h, rules.company) || sees(eye, sight, x, h, z, 0)) continue;
      const path = walk.plan([x, z, h], [goal.x, goal.z, goal.y], 9000); if (path) return { x, z, y: h, kind: 'door', seen: false, path };
    }
  }
  return null;
}

/** The doors of a realm: what one walks into to go elsewhere, a place's doors, and where one arrives. */
export function doorsOf(realm, him) {
  const out = [];
  for (const t of realm.triggers || []) out.push({ x: t.x, z: t.z, y: t.y, r: t.r });
  for (const d of (realm.place && realm.place.doors) || []) if (Array.isArray(d.at)) out.push({ x: d.at[0], z: d.at[2], y: d.at[1], in: d.out, r: d.r, ...(Array.isArray(d.out) ? { mouth: mouthOf(d.at, d.out, d.r || 1.1, d.w) } : {}) });
  return him ? out.filter(d => d.y === undefined || Math.abs(d.y - him.y) < 5) : out;
}

/** The way of somebody who was called: a planner (places.js) that also keeps clear of `others()`, and passes him with an arm's
 *  length to spare (`him()`: { x, z, yaw } or null) where there is room for it, so that nobody has to stop short of him and wait;
 *  and behind his back rather than close before his eyes. */
export function minding(planner, others, him = () => null) {
  const plan = planner.plan;
  return { ...planner, plan(from, to, o = {}) {
    const h = him(), a = o.avoid || [], all = a.concat(others()), wide = h ? all.concat([{ x: h.x, z: h.z, r: RULES.pass - 0.45 }]) : null;
    const get = (avoid) => plan(from, to, { ...o, avoid }), far = h && Math.hypot(h.x - to[0], h.z - to[1]) > RULES.pass; let way = (far && get(wide)) || null;
    if (way && lengthOf(from, way) > dist(from[0], from[1], to[0], to[1]) * 1.6 + 5) {      // a long way about for the sake of an arm's length (round a whole basin): close behind his back then
      const c = { x: h.x - Math.sin(h.yaw || 0) * 0.7, z: h.z - Math.cos(h.yaw || 0) * 0.7, r: 0.5 }, rest = all.filter(o => dist(o.x, o.z, h.x, h.z) > 0.3);
      for (const l of [[{ x: h.x, z: h.z, r: 0.75 }, c], [{ x: h.x, z: h.z, r: 0.42 }, c], [{ x: h.x, z: h.z, r: 0.42 }]]) { const near = get(rest.concat(l)); if (near && lengthOf(from, near) * 1.7 + 3 < lengthOf(from, way)) return near; }
    }
    if (way && h.yaw !== undefined) {                                   // does it cross before him, close?  then round behind him, if that is not a long way about
      const c = { x: h.x - Math.sin(h.yaw) * 1.9, z: h.z - Math.cos(h.yaw) * 1.9 }; c.r = Math.min(0.9, Math.hypot(to[0] - c.x, to[1] - c.z) - 0.7);
      let near = Infinity; for (let i = 1; i < way.length; i++) near = Math.min(near, fromLine(c, way[i - 1], way[i]));
      if (c.r > 0.1 && near < c.r + 0.44) { const back = get(wide.concat([c])); if (back && lengthOf(from, back) < lengthOf(from, way) * 1.7 + 3) return back; }
    }
    return way || get(all) || plan(from, to, o);
  } };
}
