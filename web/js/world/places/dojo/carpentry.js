// What a careful carpenter and a careful gardener make here: roofed gates, fences of split bamboo, rails, benches, a stone basin,
// a rack of bows, paths of flat stones.  Every builder puts its pieces into lists by material (merged later) and its numbers into `walk`.
import { THREE } from '../common.js';
import { box, cyl, lathe } from '../../../core/geo.js';
import { V, MeshBuilder, mulberry32, prep, merge, place, fixWinding, taperedTube, pine, smooth, lerp } from '../dojo-lib.js';
import { slope } from './dojo-hall.js';

/** Lists of geometry by material name; `lay` moves everything put in since `from` (so a piece is made at the origin and set down). */
export function pile() {
  const G = {}; return { G, add(k, ...g) { (G[k] ||= []).push(...g.filter(Boolean)); }, mark: () => Object.fromEntries(Object.entries(G).map(([k, l]) => [k, l.length])),
    lay(from, pos, ry = 0) { for (const [k, l] of Object.entries(G)) for (let i = from[k] || 0; i < l.length; i++) place(l[i], pos, ry); } };
}
const turn = (x, z, ry) => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];

/** A gabled roof of layered bark over a gate or a pavilion: half length hw along x, half depth hd, eaves at y, `rise` to the ridge. */
export function gable(P, { hw, hd, y, rise, q = 2, over = 0.35 }) {
  const top = new MeshBuilder(), edge = new MeshBuilder(), under = new MeshBuilder(), h = d => rise * (0.66 * d / hd + 0.34 * (d / hd) ** 2);
  for (const s of [-1, 1]) slope(top, edge, under, { P: (u, d) => V(s * u, y + h(d) + 0.16 * Math.pow(Math.abs(u) / hw, 3) * (1 - d / hd), s * (hd - d)), half: () => hw, dmax: hd, deep: hd - 0.05, thick: 0.24, nu: q ? 20 : 8, nv: 8, dUnder: 0.22 });
  P.add('bark', fixWinding(top.build())); P.add('edge', fixWinding(edge.build())); P.add('under', fixWinding(under.build()));
  P.add('edge', place(box(hw * 2 + 0.3, 0.26, 0.34), [0, y + rise - 0.06, 0]), place(box(hw * 2 + 0.5, 0.07, 0.5), [0, y + rise + 0.19, 0]));
  for (const e of [-1, 1]) for (const s of [-1, 1]) { const l = []; for (let i = 0; i <= 5; i++) { const d = hd * i / 5; l.push(V(e * (hw - 0.02), y + h(d) - 0.14 + 0.16 * (1 - i / 5), s * (hd - d))); } P.add('edge', taperedTube(l, 0.13, 0.13, 4)); }
  for (const e of [-1, 1]) { const m = new MeshBuilder(), a = V(e * (hw - over), y - 0.05, -hd + 0.5), b = V(e * (hw - over), y - 0.05, hd - 0.5), c = V(e * (hw - over), y + rise - 0.15, 0); for (const s of [-1, 1]) { const n = V(s, 0, 0), i = [a, b, c].map(p => m.v(p.x, p.y, p.z, s, 0, 0, 0.3, 0)); void n; s * e > 0 ? m.tri(i[0], i[2], i[1]) : m.tri(i[0], i[1], i[2]); } P.add('plaster', m.build()); }
  const n = Math.round(hw * 2 / 0.42); if (q) for (let i = 0; i <= n; i++) for (const s of [-1, 1]) P.add('timber', taperedTube([V(-hw + 0.2 + i * (hw * 2 - 0.4) / n, y - 0.24 + 0.05, s * (hd - 0.18)), V(-hw + 0.2 + i * (hw * 2 - 0.4) / n, y + h(hd - 0.25) - 0.30, s * 0.25)], 0.045, 0.045, 4));
}
/** A roofed timber gate, its way along z: w clear width, h clear height.  o: { leaves: open doors standing to -z or +z } */
export function gate(P, walk, pos, ry, { w = 4.4, h = 3.7, q = 2, leaves = 0 } = {}) {
  const m = P.mark(), r = 0.2 + w * 0.012, X = w / 2 + r;
  for (const e of [-1, 1]) {
    P.add('stone', place(box(r * 2 + 0.26, 0.26, r * 2 + 0.26, { occBottom: 0.3 }), [e * X, -0.04, 0])); P.add('timber', place(box(r * 2, h + 0.5, r * 2), [e * X, 0.2, 0]));
    for (const s of [-1, 1]) { P.add('stone', place(cyl(0.2, 0.25, 0.2, 10), [e * X, -0.04, s * 1.15])); P.add('timber', place(cyl(0.12, 0.13, h - 0.1, 10), [e * X, 0.14, s * 1.15]), place(box(0.12, 0.2, 1.1), [e * X, h - 0.75, s * 0.6]), place(box(0.12, 0.2, 1.1), [e * X, 0.8, s * 0.6])); }
    P.add('dark', place(box(0.2, 0.26, 3.2), [e * X, h + 0.42, 0])); P.add('gold', place(box(r * 2 + 0.05, 0.16, r * 2 + 0.05), [e * X, 0.5, 0]));
  }
  P.add('timber', place(box(w + 4 * r + 1.1, 0.42, 0.34), [0, h, 0]), place(box(w + 2 * r, 0.2, 0.18), [0, h - 0.5, 0]), place(box(w + 4 * r + 0.8, 0.2, 0.2), [0, h + 0.68, 1.35]), place(box(w + 4 * r + 0.8, 0.2, 0.2), [0, h + 0.68, -1.35]), place(box(w + 4 * r + 0.8, 0.24, 0.22), [0, h + 1.5, 0]));
  for (const x of [-0.25, 0.25]) P.add('timber', place(box(0.16, 1.1, 0.16), [x * (w + 2 * r), h + 0.42, 0]));
  P.add('gold', place(cyl(0.2, 0.2, 0.06, 20).rotateX(Math.PI / 2), [0, h + 0.21, 0.2]), place(cyl(0.2, 0.2, 0.06, 20).rotateX(Math.PI / 2), [0, h + 0.21, -0.2]));
  gable(P, { hw: w / 2 + 2 * r + 1.0, hd: 2.05, y: h + 0.86, rise: 1.15, q });
  const solid = []; for (const e of [-1, 1]) { solid.push([e * X, 0, r * 2 + 0.26, r * 2 + 0.26], [e * X, 0, 0.4, 2.7]); }
  if (leaves) for (const e of [-1, 1]) { const L = w / 2 - 0.06, z = leaves * (L / 2 + r); P.add('timber', place(box(0.09, h - 0.55, L), [e * (w / 2 + 0.06), 0.08, z])); for (const y of [0.3, h * 0.42, h - 0.9]) P.add('dark', place(box(0.15, 0.16, L + 0.02), [e * (w / 2 + 0.06), y, z])); for (const y of [0.38, h * 0.42 + 0.08]) for (let i = 0; i < 4; i++) P.add('gold', place(prep(new THREE.SphereGeometry(0.045, 8, 6)), [e * (w / 2 - 0.02), y, z - L / 2 + (i + 0.5) * L / 4])); solid.push([e * (w / 2 + 0.06), z, 0.16, L]); }
  P.lay(m, pos, ry); for (const [x, z, ww, dd] of solid) { const [a, b] = turn(x, z, ry); walk.box({ x: pos[0] + a, z: pos[2] + b, w: ww, d: dd, ry }); }
}
/** A fence of split bamboo on cedar posts along [[x, z], ...], standing on ground(x, z). */
export function fence(P, walk, pts, ground, { h = 1.0, step = 0.16, q = 2, solid = true } = {}) {
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), n = Math.max(1, Math.round(L / 1.9)), at = t => [ax + (bx - ax) * t, az + (bz - az) * t];
    for (let i = 0; i <= n; i++) { const [x, z] = at(i / n), y = ground(x, z); P.add('dark', place(cyl(0.055, 0.065, h + 0.32, 8), [x, y - 0.2, z])); P.add('snow', place(cyl(0.05, 0.068, 0.05, 8), [x, y + h + 0.11, z])); }
    for (let i = 0; i < n; i++) { const [x, z] = at((i + 0.5) / n), y = ground(x, z); for (const [yy, t] of [[0.18, 0.04], [h * 0.55, 0.04], [h - 0.06, 0.055]]) P.add('cane', place(box(L / n, t, 0.05), [x, y + yy, z], ry)); }
    const c = Math.round(L / (q ? step : step * 2)); for (let i = 1; i < c; i++) { const [x, z] = at(i / c), y = ground(x, z); P.add('cane', place(prep(new THREE.CylinderGeometry(0.02, 0.022, h + 0.02, q ? 5 : 3, 1, true)), [x, y + h / 2, z])); }
    if (solid) walk.wall([ax, az], [bx, bz], { t: 0.08 });
  }
}
/** A plain bench: a thick board on two trestles; w along x.  One sits at its middle. */
export function bench(P, walk, pos, ry, w = 1.9) {
  const m = P.mark(); P.add('timber', place(box(w, 0.075, 0.44), [0, 0.385, 0])); for (const e of [-1, 1]) P.add('dark', place(box(0.09, 0.37, 0.38), [e * (w / 2 - 0.26), 0, 0]), place(box(0.12, 0.06, 0.46), [e * (w / 2 - 0.26), 0, 0])); P.add('dark', place(box(w - 0.5, 0.09, 0.06), [0, 0.17, 0]));
  P.lay(m, pos, ry); walk.box({ x: pos[0], z: pos[2], w, d: 0.46, ry, y0: pos[1] - 0.2, y1: pos[1] + 0.47 });
}
/** Flat stones laid as a path along [[x, z], ...]; returns nothing but stones: the ground carries the feet. */
export function path(P, pts, ground, { seed = 5, size = 0.62, gap = 0.78, both = 0.34, lift = 0.035 } = {}) {
  const r = mulberry32(seed); let side = 1;
  for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / gap), nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, o = side * both * (0.8 + 0.4 * r()); side = -side; const x = ax + (bx - ax) * t + nx * o, z = az + (bz - az) * t + nz * o, m = 6 + Math.floor(r() * 3), s = new THREE.CylinderGeometry(size * (0.72 + 0.3 * r()), size * (0.8 + 0.25 * r()), 0.10, m); P.add('slab', place(prep(s), [x, ground(x, z) + lift - 0.05 + 0.012 * r(), z], r() * 6, [1.15 + 0.3 * r(), 1, 1])); } }
}
/** A stone basin with a bamboo spout; the water in it is a mesh of its own (returned), and so is the falling thread. */
export function basin(P, walk, pos, waterMat, threadMat) {
  const m = P.mark(), prof = [[0.40, -0.06], [0.46, 0.10], [0.50, 0.34], [0.47, 0.60], [0.43, 0.68], [0.34, 0.68], [0.30, 0.62], [0.24, 0.50], [0.001, 0.48]];
  P.add('stone', lathe(prof.map((p, i) => [p[0], p[1], i > 6 ? 0.5 : 0, i === 4 || i === 5]), 28)); const r = mulberry32(4);
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, d = 0.92 + 0.2 * r(), s = 0.13 + 0.09 * r(); P.add('stone', place(prep(new THREE.IcosahedronGeometry(s, 2)), [Math.cos(a) * d, 0.02, Math.sin(a) * d], r() * 6, [1.2, 0.7, 1])); }
  P.add('cane', place(cyl(0.045, 0.05, 1.12, 10), [-0.66, 0, -0.1]), taperedTube([V(-0.74, 0.98, -0.11), V(-0.1, 0.90, -0.02)], 0.036, 0.034, 10)); P.lay(m, pos, 0);
  const w = new THREE.Mesh(prep(new THREE.CircleGeometry(0.325, 32).rotateX(-Math.PI / 2)), waterMat); w.position.set(pos[0], pos[1] + 0.635, pos[2]); w.updateMatrix(); w.matrixAutoUpdate = false;
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.27, 6, 1, true).translate(0, 0.135, 0), threadMat); t.position.set(pos[0] - 0.085, pos[1] + 0.63, pos[2] - 0.02); t.updateMatrix(); t.matrixAutoUpdate = false; t.userData.soft = true;
  walk.post({ x: pos[0], z: pos[2], r: 0.98 }); return [w, t];
}
/** Long bows on a rack against a wall that looks to -x, with a stand of arrows. */
export function bows(P, walk, pos) {
  const m = P.mark(), L = 3.2; P.add('dark', place(box(0.3, 0.12, L), [0, 0, 0]), place(box(0.1, 0.1, L), [0.06, 1.35, 0])); for (const e of [-1, 0, 1]) P.add('dark', place(box(0.1, 1.45, 0.1), [0.1, 0, e * (L / 2 - 0.06)]));
  for (let k = 0; k < 6; k++) { const z = -L / 2 + 0.35 + k * 0.5, l = []; for (let i = 0; i <= 16; i++) { const t = i / 16; l.push(V(-0.02 - 0.17 * Math.sin(Math.PI * Math.pow(t, 0.8)) + 0.05 * Math.sin(t * 9.4), 0.13 + 2.2 * t, z)); } P.add(k % 2 ? 'cane' : 'dark', taperedTube(l, 0.019, 0.013, 6)); P.add('plaster', taperedTube([l[0], l[16]], 0.004, 0.004, 3)); P.add('gold', place(cyl(0.024, 0.024, 0.16, 8), [l[6].x, l[6].y, z])); }
  P.lay(m, pos, 0); walk.box({ x: pos[0], z: pos[2], w: 0.44, d: L + 0.1 });
}
/** The numbers of one pine's trunk, which leans. */
export function trunk(walk, [x, z, H, lean, seed]) {
  for (let y = 0; y <= 2.1; y += 0.35) { const t = y / (H * 0.94), sw = Math.sin(t * 5.2 + seed) * 0.42 * (1 - t * 0.4) * H / 7; walk.post({ x: x + lean[0] * t * t + sw * 0.8, z: z + lean[1] * t * t + Math.cos(t * 4.4 + seed * 2) * 0.32 * H / 7 * t, r: 0.036 * H * 1.16 + 0.08 }); }
}
/** Garden pines: { bark: geometry[], tufts: Matrix4[] }, each trunk barred.  list: [x, z, H, lean, seed, pads, spread] */
export function pines(walk, list, density) {
  const bark = [], tufts = [];
  for (const [x, z, H, lean, seed, pads, spread] of list) {
    const p = pine({ seed, H, lean, pads, spread, density }); p.bark.translate(x, 0, z); bark.push(p.bark); const T = new THREE.Matrix4().makeTranslation(x, 0, z); for (const m of p.tufts) tufts.push(m.premultiply(T));
    trunk(walk, [x, z, H, lean, seed]);
  }
  return { bark, tufts };
}
/** One tuft of needles with as many blades as its distance needs. */
export function tuft(blades, len, w, seed = 2) {
  const r = mulberry32(seed), mb = new MeshBuilder();
  for (let i = 0; i < blades; i++) { const a = i * 2.39996, up = 0.05 + 0.95 * (i + 0.5) / blades, s = Math.sqrt(1 - up * up), d = V(Math.cos(a) * s, up, Math.sin(a) * s), L = len * (0.75 + 0.5 * r()), n = d.clone().lerp(V(0, 1, 0), 0.45).normalize(), b = d.clone().multiplyScalar(0.02), e = d.clone().multiplyScalar(L), sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    mb.tri(mb.v(b.x + sx, b.y, b.z + sz, n.x, n.y, n.z, 0.6, 0), mb.v(b.x - sx, b.y, b.z - sz, n.x, n.y, n.z, 0.6, 0), mb.v(e.x, e.y, e.z, n.x, n.y, n.z, 0, 1)); }
  return mb.build();
}
/** Someone at the string, carved: a veiled archer at full draw, side-on to the lane (the targets lie at -z), on a low round base. */
export function archer(P, walk, pos) {
  const m = P.mark(), B = 0.14, key = [[0.09, 0.350, 0.310], [0.30, 0.300, 0.265], [0.62, 0.235, 0.195], [0.90, 0.176, 0.138], [1.02, 0.172, 0.134], [1.18, 0.200, 0.146], [1.32, 0.218, 0.142], [1.40, 0.196, 0.124], [1.455, 0.140, 0.104], [1.50, 0.080, 0.082]];      // height, half the width along the lane, half the depth
  const at = y => { let i = 1; while (i < key.length - 1 && key[i][0] < y) i++; const p = key[Math.max(0, i - 2)], a = key[i - 1], b = key[i], n = key[Math.min(key.length - 1, i + 1)], h = b[0] - a[0], t = Math.min(1, Math.max(0, (y - a[0]) / h)), t2 = t * t, t3 = t2 * t; return [1, 2].map(k => (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * (b[k] - p[k]) / (b[0] - p[0]) * h + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * (n[k] - a[k]) / (n[0] - a[0]) * h); };
  const body = (y0, y1, nv, more = 0) => { const f = (u, v) => { const y = lerp(y0, y1, v), a = u * Math.PI * 2, [w, d] = at(y), low = Math.pow(Math.max(0, 1 - y / 0.98), 0.8), k = 1 + more + 0.105 * low * (Math.sin(a * 9 + 2.4 * y) * 0.75 + 0.25 * Math.sin(a * 15 - y * 3)) + 0.012 * Math.sin(a * 7 + y * 11) * (1 - low); return V(Math.cos(a) * d * k, y, Math.sin(a) * w * k); }, e = 2e-3, mb = new MeshBuilder();
    mb.grid(72, nv, (u, v) => { const p = f(u, v), n = f(u + e, v).sub(f(u - e, v)).cross(f(u, v + e).sub(f(u, v - e))).normalize(); if (n.x * p.x + n.z * p.z < 0) n.negate(); return { p, n, occ: 0.35 * Math.max(0, 0.4 - p.y) }; }); return fixWinding(mb.build()); };
  const ball = (p, s, r = 0) => place(prep(new THREE.SphereGeometry(1, 24, 18)), p, r, s), arm = (...p) => { const o = []; p.forEach(([a, r], i) => { o.push(ball(a, r)); if (i) o.push(taperedTube([V(...p[i - 1][0]), V(...a)], p[i - 1][1], r, 18)); }); return o; };
  P.add('cloth', body(0.09, 0.97, 26), body(0.90, 1.00, 4, 0.05)); P.add('dark', place(cyl(0.60, 0.64, 0.09, 48), [0, 0, 0]));
  // a sleeve: round over the arm, hanging below it, open towards the hand
  const sleeve = (p, q, r0, r1, H, k0 = 0) => { const A = V(...p), C = V(...q), ax = C.clone().sub(A), L = ax.length(); ax.divideScalar(L); const side = V().crossVectors(ax, V(0, 1, 0)).normalize(), up = V().crossVectors(side, ax).normalize(), e = 2e-3;
    const f = (u, v) => { const a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), t = Math.min(1, v / 0.9), r = lerp(r0, r1, t) * (v > 0.9 ? 1 - 0.55 * (v - 0.9) / 0.1 : 1), hang = H * smooth(k0, 0.85, t) * (v > 0.9 ? 1 - 0.75 * (v - 0.9) / 0.1 : 1), dn = Math.max(0, -s), w = r * (1 - 0.55 * dn * smooth(0, 0.1, hang)) * (1 + 0.10 * dn * Math.sin(t * 13)); return A.clone().addScaledVector(ax, L * (v > 0.9 ? 1 - 0.035 * (v - 0.9) / 0.1 : t + 0.05 * dn * t)).addScaledVector(side, c * w).addScaledVector(V(0, 1, 0), s * r - Math.pow(dn, 0.8) * hang).addScaledVector(up, 0); };
    const mb = new MeshBuilder(); mb.grid(36, 22, (u, v) => { const v1 = Math.min(1, v + e), v0 = Math.max(0, v - e), p = f(u, v), n = f(u + e, v).sub(f(u - e, v)).cross(f(u, v1).sub(f(u, v0))).normalize(), m = f(0, v).add(f(0.5, v)).multiplyScalar(0.5).add(V(0, -0.3 * H * smooth(k0, 0.85, v), 0)); if (n.dot(p.clone().sub(m)) < 0) n.negate(); return { p, n, occ: v > 0.9 ? 0.6 : 0 }; }); return fixWinding(mb.build()); };
  const S0 = [0, 1.392, -0.165], S1 = [0, 1.392, 0.165], WR = [0.135, 1.497, -0.755], EL = [0.045, 1.445, 0.45], HD = [0.148, 1.500, 0.20];
  P.add('figure', body(0.95, 1.50, 22), ball(S0, 0.098), ball(S1, 0.098), sleeve(S0, [0.112, 1.478, -0.63], 0.096, 0.068, 0.17, 0.25),                                       // the arm that holds the bow
    ...arm([S1, 0.094], [EL, 0.080]), sleeve(EL, [0.128, 1.488, 0.275], 0.080, 0.066, 0.19, -0.6),                                                               // the arm that has drawn, folded back
    place(lathe([[0.168, 1.385], [0.140, 1.45], [0.104, 1.515], [0.094, 1.56], [0.104, 1.625], [0.106, 1.69], [0.090, 1.745], [0.055, 1.782], [0.001, 1.795]], 36), [0, 0, 0], 0, [0.94, 1, 1.02]));               // the veil, over head and shoulders
  P.add('timber', taperedTube([V(0.095, 1.468, -0.55), V(...WR)], 0.036, 0.026, 12), taperedTube([V(0.110, 1.480, 0.33), V(...HD)], 0.036, 0.026, 12));
  P.add('timber', ball([B, 1.50, -0.775], [0.032, 0.046, 0.036]), ball([0.150, 1.502, 0.185], [0.034, 0.036, 0.046])); P.add('gold', place(prep(new THREE.TorusGeometry(0.1075, 0.006, 6, 40).rotateX(Math.PI / 2)), [0, 1.665, 0], 0, [0.94, 1, 1.02]));
  const limb = (s, H, back) => Array.from({ length: 17 }, (_, i) => { const t = i / 16; return V(B, 1.50 + s * H * (t - 0.10 * t * t), -0.80 + back * t * t - 0.035 * Math.sin(t * Math.PI * 2)); }), up = limb(1, 1.24, 0.46), down = limb(-1, 0.86, 0.36), hand = V(0.150, 1.503, 0.170);
  P.add('cane', taperedTube(up, 0.0165, 0.0095, 8), taperedTube(down, 0.0165, 0.0095, 8), taperedTube([V(0.150, 1.508, 0.21), V(B + 0.004, 1.508, -0.98)], 0.0055, 0.0055, 6)); P.add('dark', place(cyl(0.0205, 0.0205, 0.15, 10), [B, 1.425, -0.80]), taperedTube([V(B + 0.004, 1.508, -0.975), V(B + 0.004, 1.508, -1.03)], 0.009, 0.001, 6));
  for (const l of [up, down]) P.add('plaster', taperedTube([l[16], hand], 0.0028, 0.0028, 4));
  P.lay(m, pos, 0); walk.post({ x: pos[0], z: pos[2], r: 0.66 }); walk.post({ x: pos[0] + B, z: pos[2] - 0.8, r: 0.26 });
}
/** Turns the piles into meshes: one for each material. */
export function raise(K, P, mats, parent, opts = {}) { for (const [k, l] of Object.entries(P.G)) { const g = merge(l); if (!g) continue; if (!mats[k]) throw new Error('dojo: no material for ' + k); parent.add(K.mesh(g, mats[k], { name: k, ...opts })); } }
/** A wide straw hat, its brim at y = 0. */
export const hat = () => lathe([[0.001, 0.04], [0.31, -0.085], [0.33, -0.075], [0.17, 0.045], [0.03, 0.13], [0.001, 0.135]], 28);
