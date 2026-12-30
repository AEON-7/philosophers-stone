// WHAT STANDS ACROSS THE RIVER.  The great works of the Nile as they might have been in their prime, and beyond it: pyramids in one unbroken skin of
// polished white, their capstones of gold and lapis held clear of the stone by a line of light; a guardian lion with a calm human face that is nobody's;
// an avenue of obelisks tipped with gold; a temple in three terraces before its cliff; a tower that lights the harbour.  Far views: one drawing for all the
// stone, shaded by its own arithmetic (the haze of the distance, the light of the hour, the seams of the casing).  Learned from many, a copy of none.
import { THREE, own, sparks } from '../common.js';
import { V, lerp, clamp, TAU, MeshBuilder, mulberry32, prep, merge, place, box, cyl, lathe } from './parts.js';

const KIND = { stone: 0, gold: 1, lapis: 2, light: 3, dark: 4, rock: 5 };                  // written into aOcc.x
const as = (geo, kind) => { const g = prep(geo), o = g.attributes.aOcc; for (let i = 0; i < o.count; i++) o.setXY(i, KIND[kind], 0); return g; };

/** A four-sided thing of slices: [[half width, y], ...]. */
export function tapered(list, kind, turn = 0) { const mb = new MeshBuilder(); for (let i = 0; i + 1 < list.length; i++) { const [a, y] = list[i], [b, Y] = list[i + 1]; for (let k = 0; k < 4; k++) { const p = [[1, 1], [-1, 1], [-1, -1], [1, -1]], [u, v] = p[k], [s, t] = p[(k + 1) % 4]; mb.flat(V(u * a, y, v * a), V(s * a, y, t * a), V(s * b, Y, t * b), V(u * b, Y, v * b), [0, 0, 0, 0], 0, V((u + s) / 2, 0.01, (v + t) / 2)); } } const g = as(mb.build(), kind); if (turn) g.rotateY(turn); return g; }
/** b: half the base, h: the height.  The capstone floats a hand's breadth (of a giant) above the stone. */
export function pyramid(b, h, turn = 0) {
  const at = t => b * (1 - t), cut = 0.84, lift = 0.022, g = [tapered([[at(0) * 1.03, 0], [at(0) * 1.03, h * 0.012], [at(0.012), h * 0.012], [at(cut), h * cut]], 'stone'), tapered([[at(cut) * 0.97, h * cut], [at(cut) * 0.30, h * (cut + 0.001)]], 'light'), tapered([[at(cut) * 0.62, h * cut], [at(cut) * 0.62, h * (cut + lift)]], 'light')];
  const y = h * lift; g.push(tapered([[at(cut) * 0.5, h * cut + y], [at(cut), h * cut + y], [at(cut + 0.035), h * (cut + 0.035) + y]], 'lapis'), tapered([[at(cut + 0.035) * 1.012, h * (cut + 0.035) + y], [0.01, h * 1.0 + y]], 'gold'));
  for (const t of [0.382, 0.618]) g.push(tapered([[at(t) + b * 0.0016, h * t], [at(t + 0.0035) + b * 0.0016, h * (t + 0.0035)]], 'light'));      // two seams of light round the casing, at the golden cuts
  const m = merge(g); if (turn) m.rotateY(turn); return m;
}
export function obelisk(h = 30) { const b = h * 0.055; return merge([tapered([[b * 1.9, 0], [b * 1.9, h * 0.04], [b * 1.5, h * 0.04], [b * 1.5, h * 0.075]], 'stone'), tapered([[b, h * 0.075], [b * 0.66, h * 0.90]], 'stone'), tapered([[b * 0.70, h * 0.90], [b * 0.70, h * 0.906]], 'light'), tapered([[b * 0.68, h * 0.908], [0.01, h]], 'gold')]); }
/** The tower of the harbour: square, eight-sided, round; its light on the top. */
export function lightTower(h = 120) {
  const oct = (r0, r1, y0, y1, n, kind) => as(lathe([[0.001, y0, 0, true], [r0, y0, 0, true], [r1, y1, 0, true], [0.001, y1, 0, true]], n), kind), g = [tapered([[h * 0.17, 0], [h * 0.17, h * 0.05], [h * 0.115, h * 0.05], [h * 0.095, h * 0.46], [h * 0.11, h * 0.47], [h * 0.11, h * 0.485], [0.01, h * 0.486]], 'stone'), oct(h * 0.066, h * 0.056, h * 0.485, h * 0.70, 8, 'stone'), oct(h * 0.068, h * 0.068, h * 0.70, h * 0.715, 8, 'gold'), oct(h * 0.040, h * 0.036, h * 0.715, h * 0.82, 20, 'stone'), oct(h * 0.046, h * 0.046, h * 0.82, h * 0.83, 20, 'gold'), oct(h * 0.026, h * 0.026, h * 0.83, h * 0.885, 16, 'light')];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.push(as(place(cyl(h * 0.004, h * 0.004, h * 0.055, 6), [Math.cos(a) * h * 0.038, h * 0.83, Math.sin(a) * h * 0.038]), 'gold')); }
  g.push(as(lathe([[h * 0.046, h * 0.885, 0, true], [h * 0.044, h * 0.90, 0, false], [h * 0.030, h * 0.945, 0, false], [h * 0.006, h * 0.965, 0, false], [0.01, h, 0, true]], 24), 'gold'), tapered([[h * 0.0965, h * 0.44], [h * 0.0957, h * 0.447]], 'light')); return merge(g);
}
/** A temple in three terraces: each a deep hall behind square pillars, a ramp up the middle, gold on the edges. w wide, faces +z. */
export function terraces(w = 240, h = 22) {
  const g = []; for (let k = 0; k < 3; k++) { const W = w * (1 - k * 0.14), z = -k * 62, y = k * h; g.push(as(place(box(W, h, 70), [0, y, z - 45]), 'dark'), as(place(box(W + 3, h * 0.16, 74), [0, y + h * 0.86, z - 44]), 'stone'), as(place(box(W + 3.6, h * 0.035, 0.8), [0, y + h * 1.02, z - 6.8]), 'gold')); const n = Math.round(W / 9.5); for (let i = 0; i <= n; i++) { const x = -W / 2 + i * W / n; if (Math.abs(x) < 9) continue; g.push(as(place(box(3.6, h * 0.86, 4), [x, y, z - 8.5]), 'stone')); }
    const r = new MeshBuilder(), y1 = y + h, z1 = z - 8; r.flat(V(-7.5, y, z + 44), V(7.5, y, z + 44), V(7.5, y1, z1), V(-7.5, y1, z1), [0, 0, 0, 0], 0, V(0, 1, 0.4)); for (const s of [-1, 1]) { r.flat(V(s * 7.5, y, z + 44), V(s * 7.5, y, z1), V(s * 7.5, y1 + 1.6, z1), V(s * 7.5, y + 1.6, z + 44), [0, 0, 0, 0], 0, V(s, 0, 0)); r.flat(V(s * 9, y, z + 44), V(s * 9, y, z1), V(s * 9, y1 + 1.6, z1), V(s * 9, y + 1.6, z + 44), [0, 0, 0, 0], 0, V(s, 0, 0)); r.flat(V(s * 7.5, y + 1.6, z + 44), V(s * 9, y + 1.6, z + 44), V(s * 9, y1 + 1.6, z1), V(s * 7.5, y1 + 1.6, z1), [0, 0, 0, 0], 0, V(0, 1, 0.4)); } g.push(as(r.build(), 'stone')); }
  g.push(as(place(box(1.4, h * 0.5, 0.5), [0, h * 3.02, -131]), 'light')); return merge(g);
}
/** The cliff behind it: faults and ledges. */
export function cliff(w = 520, h = 120, seed = 3) {
  const r = mulberry32(seed), n = 132, mb = new MeshBuilder(), W = [0, 1, 2, 3].map(k => [r() * 9, 5 + k * 7.3 + r() * 3]), rib = u => { let s = 0; W.forEach(([p, f], k) => { s += Math.abs(Math.sin(u * f * Math.PI + p)) / (1 + k * 0.7); }); return s / 2.2; }, P = [];
  for (let i = 0; i <= n; i++) { const u = i / n, e = Math.min(1, Math.min(u, 1 - u) * 4.2), q = rib(u); P.push([(u - 0.5) * w + (r() - 0.5) * 1.5, -34 + 26 * q - (1 - e) * 60, h * (0.22 + 0.78 * Math.pow(e, 0.6)) * (0.90 + 0.10 * q + 0.02 * r()), q]); }
  const L = [[0, 26, 0.4], [0.20, 15, 0.8], [0.38, 7, 1], [0.41, 2, 1.1], [0.70, -2, 1.1], [0.73, -9, 0.8], [0.97, -12, 0.7], [1, -16, 0.5]], at = (p, k) => V(p[0], p[2] * L[k][0], p[1] * L[k][2] + L[k][1]);      // scree at the foot, two walls, two ledges
  for (let i = 0; i < n; i++) { const a = P[i], b = P[i + 1]; for (let k = 0; k + 1 < L.length; k++) mb.flat(at(a, k), at(b, k), at(b, k + 1), at(a, k + 1), [0, 0, 0, 0], 0, V(0, 0.1, 1)); const c = at(a, L.length - 1), d = at(b, L.length - 1); mb.flat(c, d, V(d.x, d.y * 0.98, d.z - 120), V(c.x, c.y * 0.98, c.z - 120), [0, 0, 0, 0], 0, V(0, 1, 0)); } return as(mb.build(), 'rock');
}

// ---- the guardian: a lion lying down, a calm human face under a plain folded head-cloth.  A body of soft unions, its skin drawn once.
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, sq = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const egg = (x, y, z, c, r) => { const X = (x - c[0]) / r[0], Y = (y - c[1]) / r[1], Z = (z - c[2]) / r[2], k = Math.sqrt(X * X + Y * Y + Z * Z); return (k - 1) * Math.min(r[0], r[1], r[2]); }, pill = (x, y, z, a, b, r0, r1) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z), 0, 1); const p = x - a[0] - X * t, q = y - a[1] - Y * t, s = z - a[2] - Z * t; return Math.sqrt(p * p + q * q + s * s) - (r0 + (r1 - r0) * t); }, brick = (x, y, z, c, h, r) => { const X = Math.abs(x - c[0]) - h[0] + r, Y = Math.abs(y - c[1]) - h[1] + r, Z = Math.abs(z - c[2]) - h[2] + r, p = Math.max(X, 0), q = Math.max(Y, 0), s = Math.max(Z, 0); return Math.sqrt(p * p + q * q + s * s) + Math.min(Math.max(X, Y, Z), 0) - r; };      // (Math.hypot is many times slower than the root, and this is asked a million times)
/** 1 unit = the head's height; about 7 long, 3.4 high; looks to +z. */
function lionField(x0, y, z, bare = false) {
  const x = Math.abs(x0); let d = pill(x, y, z, [0, 0.95, -2.9], [0, 1.12, 0.2], 0.72, 0.76); d = smin(d, egg(x, y, z, [0.30, 0.85, -3.0], [0.62, 0.86, 0.95]), 0.35); d = smin(d, egg(x, y, z, [0, 1.25, 0.35], [0.74, 0.95, 0.66]), 0.4);
  d = smin(d, pill(x, y, z, [0.50, 0.30, 0.2], [0.50, 0.24, 2.7], 0.34, 0.25), 0.16); d = smin(d, egg(x, y, z, [0.50, 0.22, 2.85], [0.31, 0.24, 0.40]), 0.12); d = smin(d, pill(x, y, z, [0.86, 0.24, -3.2], [0.86, 0.20, -1.4], 0.30, 0.21), 0.14); d = smin(d, pill(x0, y, z, [0.78, 0.20, -3.6], [-0.2, 0.24, -4.1], 0.13, 0.11), 0.12);
  d = smin(d, brick(x, y, z, [0, -0.02, -0.55], [1.32, 0.16, 4.1], 0.04), 0.03);                                                      // its plinth
  let h = egg(x, y, z, [0, 2.76, 0.62], [0.40, 0.56, 0.46]); h = smin(h, pill(x, y, z, [0, 2.0, 0.42], [0, 2.4, 0.52], 0.36, 0.32), 0.2);                  // head, neck
  h = smin(h, egg(x, y, z, [0, 2.44, 0.90], [0.20, 0.16, 0.18]), 0.16); h = Math.min(h, smin(h, pill(x, y, z, [0, 2.86, 1.05], [0, 2.67, 1.14], 0.045, 0.075), 0.07)); h = smin(h, egg(x, y, z, [0, 2.545, 1.045], [0.15, 0.035, 0.07]), 0.04);        // chin, nose, lips
  h = Math.max(h, -egg(x, y, z, [0.165, 2.84, 1.115], [0.105, 0.055, 0.07])); h = smin(h, egg(x, y, z, [0.165, 2.835, 1.02], [0.085, 0.045, 0.05]), 0.02); h = smin(h, pill(x, y, z, [0.06, 2.925, 1.06], [0.27, 2.925, 0.98], 0.028, 0.022), 0.05);          // eyes, brows
  if (bare) h = smin(egg(x, y, z, [0, 2.74, 0.55], [0.36, 0.52, 0.40]), pill(x, y, z, [0, 1.9, 0.42], [0, 2.4, 0.52], 0.36, 0.30), 0.2);      // the fine face comes over it
  let c = Math.max(egg(x, y, z, [0, 2.82, 0.44], [0.60, 0.62, 0.56]), z - 0.86 + 0.25 * sq(y, 2.9, 3.3)); c = smin(c, brick(x, y, z, [0.50, 2.35, 0.48], [0.14, 0.52, 0.30], 0.08), 0.18); c = smin(c, brick(x, y, z, [0.36, 1.72, 0.86], [0.13, 0.42, 0.10], 0.06), 0.14); c += 0.012 * Math.sin((y + 0.25 * x) * 42);        // the cloth and its folds
  c = Math.max(c, -egg(x, y, z, [0, 2.70, 1.10], [0.36, 0.56, 0.50])); return smin(d, Math.min(h, c), 0.06);
}
/** The guardian's face, finer than its body: cut from the same measures, set into the head-cloth.  Nobody's features: even, still, a little smile left out. */
const smax = (a, b, k) => -smin(-a, -b, k);
function faceField(x0, y, z) {
  const x = Math.abs(x0); let h = egg(x, y, z, [0, 2.78, 0.62], [0.39, 0.57, 0.455]); h = smin(h, egg(x, y, z, [0, 2.45, 0.69], [0.265, 0.25, 0.345]), 0.15); h = smin(h, egg(x, y, z, [0, 2.275, 0.965], [0.10, 0.07, 0.085]), 0.10); h = smin(h, egg(x, y, z, [0.175, 2.625, 0.90], [0.115, 0.11, 0.115]), 0.12);
  h = smin(h, pill(x, y, z, [0.075, 2.892, 1.030], [0.265, 2.868, 0.925], 0.026, 0.020), 0.07); h = smax(h, -egg(x, y, z, [0.158, 2.798, 1.085], [0.115, 0.058, 0.075]), 0.045);      // brow, socket
  h = smin(h, pill(x, y, z, [0, 2.93, 1.020], [0, 2.625, 1.118], 0.030, 0.044), 0.085); h = smin(h, egg(x, y, z, [0, 2.602, 1.128], [0.050, 0.040, 0.046]), 0.03); h = smin(h, egg(x, y, z, [0.050, 2.590, 1.082], [0.030, 0.027, 0.040]), 0.035);      // nose
  h = smin(h, egg(x, y, z, [0.160, 2.795, 0.962], [0.108, 0.053, 0.068]), 0.004);
  if (z > 0.8) { const e = (x - 0.160) / 0.106, a = 1 - e * e, g = (d, w) => Math.exp(-d * d / (w * w)), m = 1 - sq(x, 0.050, 0.140);                                      // lids and lips lie on the skin, wherever it is
    if (a > 0) { const n = Math.sqrt(sq(a, 0, 0.35)); h -= n * (0.013 * g(y - 2.794 - 0.042 * a, 0.012) + 0.009 * g(y - 2.790 + 0.036 * a, 0.010)); }
    h -= m * (0.018 * g(y - 2.488 + 1.0 * x * x - 0.10 * x * (1 - sq(x, 0.02, 0.05)), 0.020) + 0.020 * g(y - 2.436 - 1.2 * x * x, 0.022) - 0.009 * g(y - 2.463 - 0.05 * x, 0.007)); }
  return Math.max(h, egg(x, y, z, [0, 2.70, 1.10], [0.41, 0.60, 0.42]));
}
function nets(f, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [A, B, C] = n, F = new Float32Array(A * B * C), id = new Int32Array(A * B * C).fill(-1), P = [], I = [], at = (i, j, k) => i + A * (j + B * k), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  // blocks of four: where the middle is farther from the skin than the block is wide, the whole block is inside or outside and is not asked again
  for (let K = 0; K < C; K += 4) for (let J = 0; J < B; J += 4) for (let H = 0; H < A; H += 4) { const m = f(lo[0] + (H + 1.5) * cell, lo[1] + (J + 1.5) * cell, lo[2] + (K + 1.5) * cell), far = Math.abs(m) > cell * 3.6 + 0.03; for (let k = K; k < Math.min(C, K + 4); k++) for (let j = J; j < Math.min(B, J + 4); j++) for (let i = H; i < Math.min(A, H + 4); i++) F[at(i, j, k)] = far ? m : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); }
  for (let k = 0; k < C - 1; k++) for (let j = 0; j < B - 1; j++) for (let i = 0; i < A - 1; i++) { const v = []; let m = 0; for (let q = 0; q < 8; q++) { v[q] = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) m++; } if (!m || m === 8) continue; let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += lerp(a & 1, b & 1, t); y += lerp(a >> 1 & 1, b >> 1 & 1, t); z += lerp(a >> 2, b >> 2, t); c++; } id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell); }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < C - 1; k++) for (let j = 1; j < B - 1; j++) for (let i = 1; i < A - 1; i++) { const o = F[at(i, j, k)] < 0; if (o !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o); if (o !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o); if (o !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o); }
  const N = [], e = cell * 0.4; for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]], a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; N.push(a / l, b / l, c / l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return prep(g);
}
/** The same guardian to stand before: head's height 1, faces +z, feet at y = 0.14 on its own slab. */
export const guardian = (cell, fine = cell * 0.4) => merge([nets((x, y, z) => lionField(x, y, z, true), [-1.6, -0.3, -4.8], [1.6, 3.6, 3.7], cell), nets(faceField, [-0.45, 2.05, 0.60], [0.45, 3.35, 1.30], fine)]);
export const lion = (size = 24, cell = 0.075) => { const g = as(nets(lionField, [-1.6, -0.3, -4.8], [1.6, 3.6, 3.7], cell), 'stone'); g.scale(size, size, size); return g; };

/** The far shore, in its own frame: the bank lies along x at z = 0, the land goes away to -z.  o: { at, turn, T (colours, hours.js), light (towards the sun or moon, in the world), night } */
/** set 'shore': only what stays far when one walks over there (shore.js).  lion false: another one stands there (lion.js).  edge: how high the sun begins, a uniform or nothing. */
export function farShore(st, { q = 2, T, light, at, turn = 0, night = false, water = 0, set = '', lion: old = true, edge = null }) {
  const object = new THREE.Group(); object.position.set(...at); object.rotation.y = turn; object.updateMatrixWorld(true);
  const L = [], put = (g, x, y, z, ry = 0) => { L.push(place(g, [x, y, z], ry)); }, cell = q > 1 ? 0.075 : q ? 0.09 : 0.13, tops = [];
  if (set === 'shore') {
    put(pyramid(118, 150, 0), 420, 0, -930); put(pyramid(84, 108, 0), -330, 0, -880); put(pyramid(24, 32, 0), 178, 0, -560); put(pyramid(24, 32, 0), 238, 0, -560); put(lightTower(112), -300, -2, -30); tops.push([-300, 96, -30, 34]); put(cliff(620, 150), 660, 0, -520, -0.5); put(terraces(230, 20), 585, 0, -390, -0.5);
    for (const s of [-1, 1]) put(tapered([[14, 0], [11, 32], [12.6, 32.4], [12.6, 34]], 'stone'), s * 19, 0, 330); put(as(box(9.6, 5, 7), 'stone'), 0, 16, 330);      // the gate one came from, beyond the mist
  } else if (night) {                                                                     // on the axis of the gate: the avenue, the guardian, the great pyramid
    put(pyramid(150, 190, 0), 0, 0, -760); put(pyramid(118, 150, 0), 420, 0, -930); put(pyramid(84, 108, 0), -330, 0, -880); put(pyramid(24, 32, 0), 178, 0, -560); put(pyramid(24, 32, 0), 238, 0, -560);
    if (old) put(lion(17, cell), -78, 0, -120, 0.35); else for (const [w, h, d, z, y] of [[57.6, 3, 160.5, -5.25, 0], [51.6, 4.5, 154.5, -5.25, 3]]) put(as(place(box(w, h, d), [0, 0, z]), 'stone'), -92, y, -122, 0.35);      // (its plinth; the Sphinx itself: lion.js)
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) put(obelisk(34), s * 26, 0, -70 - i * 56);
    put(lightTower(112), -300, -2, -30); tops.push([-300, 96, -30, 34]); put(cliff(620, 150), 660, 0, -520, -0.5); put(terraces(230, 20), 585, 0, -390, -0.5);
  } else {                                                                         // left and right of the sun; the axis is the hall's own picture and stays free
    put(pyramid(165, 210, 0.32), -470, 0, -560); put(pyramid(130, 165, 0.32), -900, 0, -760); put(pyramid(92, 118, 0.32), -265, 0, -820); put(pyramid(27, 35, 0.32), -640, 0, -420); put(pyramid(27, 35, 0.32), -710, 0, -430);
    put(lion(21, cell), -205, 0, -70, 0.55); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) put(obelisk(38), -470 + s * 28 + i * 0, 0, -30 - i * 52);
    put(lightTower(128), 215, -2, -30); tops.push([215, 110, -30, 40]); put(cliff(760, 170), 640, 0, -420, -0.42); put(terraces(260, 22), 575, 0, -270, -0.42); put(pyramid(60, 78, 0.2), 1150, 0, -300);
  }
  const m = new THREE.ShaderMaterial({ fog: false, uniforms: { uL: { value: light.clone().normalize() }, uLit: { value: new THREE.Color(T.lit) }, uShade: { value: new THREE.Color(T.shade) }, uHaze: { value: new THREE.Color(T.haze) }, uFill: { value: new THREE.Color(T.fill) }, uGold: { value: new THREE.Color(T.gold) }, uLine: { value: new THREE.Color(T.line[0]).multiplyScalar(T.line[1]) }, uBase: { value: at[1] }, uTime: st.S.uniforms.uTime, uNoiseA: { value: st.S.core.noise.A }, uN: { value: night ? 1 : 0 }, uEdge: edge || { value: -999 }, uSoft: { value: 9 } },
    vertexShader: 'attribute vec2 aOcc; varying vec3 vN, vW; varying float vK; void main(){ vK = aOcc.x; vN = normalize( mat3( modelMatrix ) * normal ); vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uL, uLit, uShade, uHaze, uGold, uLine, uFill; uniform float uBase, uTime, uN, uEdge, uSoft; uniform sampler2D uNoiseA; varying vec3 vN, vW; varying float vK;
      void main(){ vec3 n = normalize( vN ), v = normalize( cameraPosition - vW ); float d = distance( cameraPosition, vW ), y = vW.y - uBase, w = dot( n, uL ), k = mix( clamp( ( w + 0.75 ) / 1.75, 0.0, 1.0 ), clamp( w, 0.0, 1.0 ), uN ), g = texture2D( uNoiseA, vec2( vW.x + vW.z, vW.y * 2.0 ) * 0.004 ).r;
        k *= smoothstep( uEdge - uSoft, uEdge + uSoft, y ); k = k * k * ( 0.86 + 0.28 * g ) + 0.10 * max( n.y, 0.0 ); vec3 c = mix( uShade, uLit, k ) + uFill * ( 0.75 * max( dot( n, normalize( vec3( - 0.62, 0.45, uN > 0.5 ? - 0.55 : 0.62 ) ) ), 0.0 ) + 0.25 * max( n.y, 0.0 ) );
        float px = fwidth( vW.y ) / 6.0, cs = abs( fract( vW.y / 6.0 ) - 0.5 ); c *= 1.0 - 0.14 * smoothstep( 0.46, 0.49, cs ) * ( 1.0 - smoothstep( 0.05, 0.3, px ) );
        if ( vK > 4.5 ) { float s1 = texture2D( uNoiseA, vec2( ( vW.x + vW.z ) * 0.0006, y * 0.022 ) ).r, s2 = texture2D( uNoiseA, vec2( ( vW.x - vW.z ) * 0.011, y * 0.0016 ) ).g; c *= mix( vec3( 0.62, 0.40, 0.27 ), vec3( 0.36, 0.40, 0.50 ), uN ) * ( 0.55 + 0.75 * s1 ) * ( 0.62 + 0.70 * s2 ); } else if ( vK > 3.5 ) c = uShade * 0.35; else if ( vK > 2.5 ) c = uLine * ( 0.85 + 0.15 * sin( uTime * 0.6 + vW.x * 0.01 ) ); else if ( vK > 1.5 ) c = mix( vec3( 0.006, 0.02, 0.12 ), uLit, 0.25 * k ); else if ( vK > 0.5 ) { float s = pow( max( dot( reflect( - v, n ), uL ), 0.0 ), 6.0 ); c = uGold * ( 0.25 + 0.75 * k + 1.4 * s ); }
        float h = 1.0 - exp( - d * 0.00042 ); h = clamp( h + 0.42 * exp( - y / 26.0 ) * smoothstep( 200.0, 900.0, d ), 0.0, 0.92 ); if ( vK > 2.5 && vK < 3.5 ) h *= 0.35; c = mix( c, uHaze, h ); gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
      }` });
  const o = new THREE.Mesh(merge(L), m); o.updateMatrixWorld(true); object.add(o);
  { const a = tops.map(([x, y, z, s]) => ({ at: V(x, y, z).applyMatrix4(object.matrixWorld).toArray(), size: s, k: 1.0, color: 0xffd9a0 })), pts = sparks(st.engine, a, { halo: 0.22, heart: 0.06 }); pts.userData.soft = true; object.userData.lamp = pts; st.scene.add(pts); }
  return { object, material: m, update() {} };
}
