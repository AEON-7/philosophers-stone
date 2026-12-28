// A group that walks behind the one who leads, as plain arithmetic (docs/CIRCLE.md, "They walk with you").  No three.js, no page: tests/js/walk-rules.test.mjs.
//
//   const line = lineOf([[x, z], ...])             her way: line.len, line.at(s) -> { x, z, tx, tz }, line.of(x, z, from) -> s: how far along it somebody is
//   laneOf({ line, side, y, clear, stand })        a way beside hers, `side` metres to the left (+) or right (-) of it as she walks, nearer to it wherever there is less room
//                                                  -> { pts: [[x, z, s], ...], wide: how much of it had the whole room, 0 to 1 }
//   slotsOf({ sides, width, gap })                 where each of n walks: how far behind her, how far to the side
//   gatherSpots({ him, hers, look, n, ... })       where they stand at a stop: in his picture where there is room, never between him and what he looks at
const D = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** m behind the one who leads: his own place is BEHIND, he sees her and those at her sides; the others are behind him, near enough to hear. */
export const BEHIND = 4.1;
/** Two at her sides a step behind her, two more abreast of her where the way is wide; whoever else there is, behind him. */
const FRONT = [{ back: 0.9, side: 1.25 }, { back: 1.2, side: -1.3 }], WIDE = [{ back: 0.7, side: 2.35 }, { back: 0.95, side: -2.4 }], REAR = [{ back: 6.0, side: 0.85 }, { back: 6.4, side: -0.9 }, { back: 7.6, side: 0.3 }, { back: 8.3, side: -1.1 }, { back: 9.2, side: 0.6 }];
/** share(side): how much of the way has room so far to the side.  -> [{ back, side, front }, ...] n of them, the ones he sees first */
export function slotsOf(n, share = () => 1) {
  const l = []; for (const s of FRONT) if (share(s.side) >= 0.6) l.push({ ...s, front: true }); if (l.length) for (const s of WIDE) if (share(s.side) >= 0.92) l.push({ ...s, front: true });
  for (const s of REAR) l.push({ ...s, front: false }); return l.slice(0, n);
}
/** Who takes which: those who stand to the left of her way keep to the left, whoever is nearest to the place goes first.  at: [{ s, off }] along and across her way (+ left).  -> the number of a slot for each */
export function share(at, slots) {
  const free = slots.map((_, i) => i), out = at.map(() => -1), all = [];
  at.forEach((a, k) => slots.forEach((p, i) => all.push([Math.abs(a.off - p.side) + Math.max(0, a.s + p.back) * 0.25 + (p.front ? 0 : 1.5) + (Math.sign(a.off) !== Math.sign(p.side) && Math.abs(a.off) > 0.5 ? 1.5 : 0), k, i])));
  for (const [, k, i] of all.sort((a, b) => a[0] - b[0])) if (out[k] < 0 && free.includes(i)) { out[k] = i; free.splice(free.indexOf(i), 1); }
  return out;
}

export function lineOf(way) {
  const p = [way[0].slice(0, 2)]; for (const q of way.slice(1)) { const a = p[p.length - 1]; if (Math.hypot(q[0] - a[0], q[1] - a[1]) > 0.05) p.push([q[0], q[1]]); } if (p.length < 2) p.push([p[0][0], p[0][1] + 0.01]);
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const len = s[s.length - 1];
  const point = v => { v = clamp(v, 0, len); let i = 1; while (i < p.length - 1 && s[i] < v) i++; const k = (v - s[i - 1]) / (s[i] - s[i - 1] || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; };
  return { len, pts: p,
    /** The direction is taken over a metre and a half: beside a corner the way bends, it does not break. */
    at(v) { const [x, z] = point(v), a = point(v - 0.75), b = point(v + 0.75), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x, z, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l }; },
    /** from: not further back than this, and not much further on (a way that comes back beside itself). */
    of(x, z, from = 0, reach = Infinity) {
      let best = Infinity, r = from; for (let i = 1; i < p.length; i++) { if (s[i] < from || s[i - 1] > from + reach) continue; const ex = p[i][0] - p[i - 1][0], ez = p[i][1] - p[i - 1][1], l = ex * ex + ez * ez || 1e-9, k = clamp(((x - p[i - 1][0]) * ex + (z - p[i - 1][1]) * ez) / l, 0, 1), v = s[i - 1] + (s[i] - s[i - 1]) * k, d = Math.hypot(p[i - 1][0] + ex * k - x, p[i - 1][1] + ez * k - z); if (d < best - 1e-6 && v >= from - 1e-6) { best = d; r = v; } }
      return r;
    },
    /** How far to the left of it (+) or to the right somebody stands who is at s. */
    off(x, z, v) { const a = this.at(v); return (x - a.x) * a.tz - (z - a.z) * a.tx; },
  };
}

/** clear([x, z, y], [x, z]) -> the floor there, or undefined: a wall, a drop; stand(x, z, y): is there room for somebody. */
export function laneOf({ line, side, from = 0, to = line.len, y = 0, clear, stand, step = 0.75, slope = 0.45 }) {
  const n = Math.max(1, Math.ceil((to - from) / step)), S = [], full = Math.abs(side), sg = Math.sign(side) || 1; let h = y;
  for (let i = 0; i <= n; i++) { const s = from + (to - from) * i / n, a = line.at(s); if (S.length) h = clear([S[i - 1].x, S[i - 1].z, h], [a.x, a.z]) ?? h; const q = { s, x: a.x, z: a.z, y: h, nx: a.tz * sg, nz: -a.tx * sg, m: 0 };
    for (const k of full ? [1, 0.8, 0.6, 0.4, 0.2] : []) { const x = a.x + q.nx * full * k, z = a.z + q.nz * full * k, g = clear([a.x, a.z, h], [x, z]); if (g !== undefined && Math.abs(g - h) < 0.7 && stand(x, z, g) && stand(x + q.nx * 0.2, z + q.nz * 0.2, g)) { q.m = full * k; break; } } S.push(q); }
  const wide = full ? S.filter(q => q.m > full * 0.75).length / S.length : 1;
  // nearer to her way in good time before a narrow place, and out again after it
  const d = (to - from) / n; for (let i = 1; i <= n; i++) S[i].m = Math.min(S[i].m, S[i - 1].m + slope * d); for (let i = n - 1; i >= 0; i--) S[i].m = Math.min(S[i].m, S[i + 1].m + slope * d);
  const pt = q => [q.x + q.nx * q.m, q.z + q.nz * q.m]; for (let round = 0; round < 4; round++) { let bad = false; for (let i = 1; i <= n; i++) if (clear([...pt(S[i - 1]), S[i - 1].y], pt(S[i])) === undefined) { S[i - 1].m *= round > 2 ? 0 : 0.5; S[i].m *= round > 2 ? 0 : 0.5; bad = true; } if (!bad) break; }
  // as few corners as will do: a hand's breadth beside the line is the same line.  Before and in a narrow place every one of them stays: whoever cuts a corner there has a shoulder in the door post
  const all = S.map(q => [...pt(q), q.s, q.y]), out = [all[0]]; let i = 0;
  while (i < all.length - 1) { let j = i + 1; for (let k = i + 2; k < all.length && all[k][2] - all[i][2] < 9; k++) { const a = all[i], b = all[k], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1e-9; let ok = S[k].m > full * 0.95; for (let m = i + 1; m < k && ok; m++) ok = S[m].m > full * 0.95 && Math.abs((all[m][0] - a[0]) * ez - (all[m][1] - a[1]) * ex) / l < 0.16; if (!ok || clear([a[0], a[1], a[3]], [b[0], b[1]]) === undefined) break; j = k; } out.push(all[j]); i = j; }
  return { pts: out.map(q => [q[0], q[1], q[2]]), wide };
}

/** Where they stand at a stop.  him: { x, z, yaw } as he will stand and look (yaw 0 to -Z); hers: the place of the one who leads; look: [x, z] what they came for, or null; free: { left, right } the part of his picture that no
 *  page covers (circle-rules.js, freePart); stand(x, z): is there room, and is the way from him free; taken: others who stand there.  -> [{ x, z, seen, cost }, ...] n at most, the best first */
export function gatherSpots({ him, hers, look = null, n, free, stand = () => true, taken = [] }) {
  const out = [], l = [], who = [hers, ...taken].filter(Boolean), away = look ? Math.hypot(look[0] - him.x, look[1] - him.z) : 9;
  for (const r of [1.7, 2.1, 2.6, 3.1, 3.7]) for (let a = -165; a <= 165; a += 11) {
    const b = him.yaw + a * D, x = him.x - Math.sin(b) * r, z = him.z - Math.cos(b) * r, w = Math.asin(Math.min(1, 0.45 / r)), seen = a * D + w <= free.left && a * D - w >= free.right, mid = Math.abs(a) * D - w;
    if (mid < 9 * D && r < away + 0.6) continue;                                              // (not before what they came for)
    const beside = clamp((Math.abs(a) - 100) / 65, 0, 1); l.push({ x, z, a: a * D, w, r, seen, cost: (seen ? 0 : 1.1) + beside * 1.4 + Math.abs(r - 2.2) * 0.5 + (Math.abs(a) < 24 ? 0.4 : 0) });
  }
  const angle = p => ({ a: wrap(Math.atan2(-(p.x - him.x), -(p.z - him.z)) - him.yaw), w: Math.asin(Math.min(1, 0.45 / Math.max(0.6, Math.hypot(p.x - him.x, p.z - him.z)))) });
  while (out.length < n) {
    const all = who.concat(out), as = all.map(angle); let best = null;
    for (const c of l) {
      if (c.no || all.some(o => Math.hypot(o.x - c.x, o.z - c.z) < 1.15)) continue;
      const hides = c.seen ? as.reduce((m, o) => Math.max(m, 1 - Math.abs(wrap(o.a - c.a)) / ((o.w + c.w) * 0.85)), 0) : 0, near = Math.min(...all.map(o => Math.hypot(o.x - c.x, o.z - c.z))), cost = c.cost + hides * 3 + Math.max(0, near - 1.6) * 0.18;
      if (!best || cost < best.k) best = { k: cost, c };
    }
    if (!best) break; if (!stand(best.c.x, best.c.z)) { best.c.no = true; continue; } best.c.no = true; out.push({ x: best.c.x, z: best.c.z, seen: best.c.seen, cost: best.k });
  }
  return out;
}

/** Who goes to which of these spots: nobody by a long way round, nobody through the place where he stands or the one who leads, and no two across each other's way.  from: where each of them comes out of his lane [{ x, z }];
 *  avoid: [{ x, z }].  -> the number of a spot for each, or -1 */
export function whoWhere(from, spots, avoid = []) {
  const n = from.length, m = spots.length, near = (o, a, b) => { const ex = b.x - a.x, ez = b.z - a.z, l = ex * ex + ez * ez || 1e-9, k = clamp(((o.x - a.x) * ex + (o.z - a.z) * ez) / l, 0, 1); return Math.hypot(a.x + ex * k - o.x, a.z + ez * k - o.z); };
  const side = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x), meet = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  const one = from.map(f => spots.map(s => (s.cost || 0) + Math.hypot(s.x - f.x, s.z - f.z) * 0.35 + avoid.reduce((t, o) => t + (near(o, f, s) < 1.05 ? 2.2 : 0), 0))); let best = null; const got = [];
  (function go(i, used, cost) {
    if (best && cost >= best.cost) return; if (i === n) { best = { cost, l: got.slice() }; return; }
    for (let j = 0; j < m; j++) { if (used & (1 << j)) continue; let c = cost + one[i][j]; for (let k = 0; k < i; k++) if (got[k] >= 0) { if (meet(from[i], spots[j], from[k], spots[got[k]])) c += 1.6; if (near(spots[got[k]], from[i], spots[j]) < 0.9 || near(spots[j], from[k], spots[got[k]]) < 0.9) c += 1.2; } got[i] = j; go(i + 1, used | (1 << j), c); }
    if (m < n) { got[i] = -1; go(i + 1, used, cost + 4); }
  })(0, 0, 0);
  return best ? best.l : from.map(() => -1);
}
