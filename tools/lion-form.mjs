// THE SPHINX OF THOTH'S SHORE AS A FORMULA: a lion lying down with a calm human face that is nobody's.  A distance field of soft unions; tools/bake-lion.mjs draws its skin once
// and writes it to web/assets/thoth/.  No scan, no copy of the known one and no known person: the serpent on the brow has a lotus petal for a hood, and nothing stands between the paws.
// The lines of the face (eye, brow, lip, band) stand in web/js/world/places/thoth/lion-lines.js, where the paint reads them too.
// 1 unit = the height of the head; about 9.6 long, 3.5 high, looks to +z, lies on y = 0.12 (its plinth is built round it: shore.js).
import { EYE, TAIL as LINE, LIP, BAND, PLEAT, eyeY, lids, brow, mouth, bandY } from '../web/js/world/places/thoth/lion-lines.js';
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sqrt = Math.sqrt, abs = Math.abs, max = Math.max, min = Math.min;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k), sq = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const egg = (x, y, z, c, r) => { const X = (x - c[0]) / r[0], Y = (y - c[1]) / r[1], Z = (z - c[2]) / r[2]; return (sqrt(X * X + Y * Y + Z * Z) - 1) * min(r[0], r[1], r[2]); };
const pill = (x, y, z, a, b, r0, r1) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z), 0, 1), p = x - a[0] - X * t, q = y - a[1] - Y * t, s = z - a[2] - Z * t; return sqrt(p * p + q * q + s * s) - lerp(r0, r1, t); };
const brick = (x, y, z, c, h, r) => { const X = abs(x - c[0]) - h[0] + r, Y = abs(y - c[1]) - h[1] + r, Z = abs(z - c[2]) - h[2] + r, p = max(X, 0), q = max(Y, 0), s = max(Z, 0); return sqrt(p * p + q * q + s * s) + min(max(X, Y, Z), 0) - r; };

export const HS = 0.94, HC = [0, 1.86, 0.46];                                        // the head: how much smaller than drawn, and round which point
const TAIL = [[0, 0.42, -4.72], [0.72, 0.24, -4.98], [1.22, 0.20, -4.62], [1.40, 0.20, -3.9], [1.42, 0.22, -3.05]];
export function body(x0, y, z) {
  const x = abs(x0);
  let d = pill(x, y, z, [0, 0.98, -3.72], [0, 1.22, 0.1], 0.70, 0.78);                                                            // the trunk, lean at the waist
  d = smin(d, egg(x, y, z, [0.44, 0.84, -3.50], [0.55, 0.84, 1.08]), 0.30);                                                     // thigh
  d = smin(d, egg(x, y, z, [0.30, 1.34, -3.42], [0.34, 0.44, 0.62]), 0.22);                                                     // hip bone
  d = smax(d, ((y - 1.66) * 0.60 + (-3.78 - z) * 0.80), 0.22);                                                                  // from the hip it falls in one plane to the tail
  d = smax(d, -pill(x, y, z, [0.92, 1.42, -2.72], [1.06, 0.62, -2.36], 0.050, 0.075), 0.16);                                    // where the thigh meets the flank
  d = smin(d, brick(x, y, z, [0, 1.12, 0.42], [0.70, 0.88, 0.56], 0.42), 0.30); d = smin(d, egg(x, y, z, [0, 1.00, 0.84], [0.54, 0.66, 0.27]), 0.24);      // chest: broad and quiet
  d = smin(d, egg(x, y, z, [0.60, 0.98, 0.12], [0.36, 0.84, 0.70]), 0.12);                                                      // shoulder blade
  d = smin(d, brick(x, y, z, [0.56, 0.30, 1.95], [0.25, 0.32, 2.0], 0.15), 0.14);                                               // foreleg: flat on top, not a sausage
  d = smin(d, brick(x, y, z, [0, 0.52, -1.75], [0.56, 0.52, 1.75], 0.30), 0.22);                                                 // the belly lies on the stone
  const paw = (px, pz, L) => { let p = brick(x, y, z, [px, 0.25, pz], [0.30, 0.25, L], 0.16); for (const k of [-1.5, -0.5, 0.5, 1.5]) p = smin(p, pill(x, y, z, [px + k * 0.150, 0.27, pz + L - 0.30], [px + k * 0.158, 0.185, pz + L + 0.10], 0.112, 0.090), 0.045); return p; };
  d = smin(d, paw(0.57, 3.95, 0.42), 0.13);
  d = smin(d, brick(x, y, z, [1.02, 0.26, -2.75], [0.21, 0.26, 1.15], 0.15), 0.10); d = smin(d, paw(1.03, -1.75, 0.36), 0.12);   // hind foot, along the ground
  for (let i = 0; i < 4; i++) d = smin(d, pill(x0, y, z, TAIL[i], TAIL[i + 1], 0.115 - 0.006 * i, 0.109 - 0.006 * i), 0.05); d = smin(d, egg(x0, y, z, [1.42, 0.24, -2.85], [0.13, 0.13, 0.26]), 0.05);
  d = smax(d, -egg(x, y, z, [1.02, 0.86, -1.15], [0.34, 0.46, 0.62]), 0.30);                                                     // a quiet hollow behind the shoulder
  for (let i = 0; i < 4; i++) d = smax(d, -pill(x, y, z, [0.80, 1.45 - 0.06 * i, -0.72 - 0.34 * i], [0.86, 0.95, -0.98 - 0.32 * i], 0.030, 0.012), 0.10);      // ribs, only just
  // the broad collar lies on the breast, a finger thick, its rows raised
  { const r = sqrt(x * x + (y - 1.98) * (y - 1.98) * 0.92 + (z - 0.50) * (z - 0.50) * 0.30); if (z > 0.2 && r > 0.44 && r < 1.02 && y < 2.1) { const k = sq(r, 0.44, 0.52) * (1 - sq(r, 0.90, 0.95)) * sq(z, 0.2, 0.5), row = abs(((r - 0.50) / 0.08 % 1 + 1) % 1 - 0.5) * 2; d -= k * (0.022 + 0.007 * (1 - row * row)); } }
  return d;
}
// ---- the head.  First a mask of cross-sections, wide at the cheekbones and drawn in to the chin, cut off below by the plane of the jaw; then the sockets, the nose, the lips; last what was laid on: rims, lines, brows.
// [height, half its width, how far forward]
const CUT = [[2.10, 0.150, 0.900], [2.22, 0.205, 0.992], [2.30, 0.262, 1.020], [2.38, 0.315, 1.006], [2.47, 0.356, 1.010], [2.57, 0.390, 1.000], [2.68, 0.414, 0.992], [2.80, 0.420, 0.990], [2.90, 0.413, 1.018], [3.00, 0.402, 1.006], [3.14, 0.378, 0.960], [3.40, 0.300, 0.800]];
const cut = (y, k) => { let i = 1; while (i < CUT.length - 2 && y > CUT[i + 1][0]) i++; const A = CUT[i - 1], B = CUT[i], C = CUT[i + 1], E = CUT[Math.min(CUT.length - 1, i + 2)], h = C[0] - B[0], t = clamp((y - B[0]) / h, -0.5, 1), mb = (C[k] - A[k]) / (C[0] - A[0]) * h, mc = (E[k] - B[k]) / (E[0] - B[0]) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * B[k] + (t3 - 2 * t2 + t) * mb + (3 * t2 - 2 * t3) * C[k] + (t3 - t2) * mc; };
const step1 = (d, w, s) => 1 - sq(d, w - s, w + s), hump = (d, w) => Math.exp(-d * d / (w * w));
export function face(x0, y, z) {
  const x = abs(x0), zc = 0.50, a = cut(y, 1), b = cut(y, 2) - zc, u = x / a, v = abs(z - zc) / b, N = 2.45;
  let h = (Math.pow(Math.pow(u, N) + Math.pow(v, N), 1 / N) - 1) * min(a, b) * 0.96;
  h = smax(h, (2.232 + 0.36 * (1.0 - z) + 0.10 * x * x - y) * 0.94, 0.040);                                                       // the plane under the jaw: a clear edge from the chin to the ear
  h = smax(h, y - 3.06, 0.03);
  h = smin(h, egg(x, y, z, [0, 2.302, 0.985], [0.112, 0.074, 0.074]), 0.060);                                                     // the chin, a firm block
  h = smin(h, egg(x, y, z, [0.228, 2.640, 0.872], [0.120, 0.105, 0.112]), 0.090);                                                 // cheekbone
  h = smin(h, egg(x, y, z, [0, 2.470, 0.965], [0.165, 0.110, 0.085]), 0.070);                                                     // the round on which the lips lie
  // brow and socket
  h = smin(h, pill(x, y, z, [0.040, 2.912, 1.004], [0.310, 2.920, 0.898], 0.030, 0.028), 0.070);
  h = smax(h, -egg(x, eyeY(x, y), z, [0.180, 0.010, 1.075], [0.150, 0.080, 0.108]), 0.045); h = smax(h, -egg(x, y, z, [0.074, 2.822, 1.085], [0.050, 0.070, 0.074]), 0.050);      // and the hollow beside the nose
  // the nose: a ridge between two planes, its underside cut flat
  { const t = clamp((2.925 - y) / 0.335, 0, 1), zf = 1.030 + 0.104 * t, w = lerp(0.026, 0.034, t), back = max(0, zf - z); let n = smax((x - w - back * lerp(0.42, 0.50, t)) * 0.88, z - zf, 0.026); n = smax(n, max((2.580 + 0.10 * (z - 1.05) - y) * 0.98, y - 2.96), 0.024); n = max(n, 0.90 - z);
    let ala = egg(x, y, z, [0.058, 2.612, 1.050], [0.034, 0.035, 0.050]); n = smin(n, ala, 0.018); n = smin(n, egg(x, y, z, [0, 2.612, 1.104], [0.044, 0.034, 0.038]), 0.024); h = smin(h, n, 0.026); h = smax(h, -pill(x, y, z, [0.030, 2.562, 1.084], [0.040, 2.640, 1.020], 0.0155, 0.010), 0.008); }
  if (z > 0.72) {
    // the eye: a ball under two lids, a raised rim, the long painted line and the brow in relief
    const ye = eyeY(x, y), L = lids(x), ball = egg(x, ye, z, [0.180, 0.004, 0.905], [0.128, 0.082, 0.098]); h = smin(h, ball, 0.004); const F = sq(z, 0.72, 0.80);
    const e = clamp((x - EYE.x) / EYE.w, -1.12, 1.0), g = lids(EYE.x + e * EYE.w * 0.999) || [0, 0], out = max(ye - g[0], g[1] - ye, abs(x - EYE.x) - EYE.w), rim = 0.0115; h -= F * 0.0125 * step1(abs(out - rim), rim, 0.0055); if (out < 0) h += F * 0.0060 * sq(-out, 0, 0.012);
    { const t = (x - LINE.from) / (LINE.to - LINE.from); if (t > -0.2 && t < 1.1) h -= F * 0.0125 * step1(abs(ye - LINE.y), lerp(LINE.h, LINE.h1, clamp(t, 0, 1)), 0.004) * sq(t, -0.10, 0.0) * step1(t, 1.0, 0.04); }
    { const [by, bh, t] = brow(x); if (t > -0.1 && t < 1.1) h -= F * 0.0125 * step1(abs(y - by), bh, 0.005) * sq(t, -0.03, 0.05) * step1(t, 1.0, 0.03); }
    // the lips: full, with a cut edge; the line between them; two drilled corners; the groove above
    const M = mouth(x); if (M && y > 2.36 && y < 2.56) { const [m, up, lo] = M, t = x / LIP.w, k = 1 - t ** 4, e = 0.0065; if (y >= m) { const q = clamp((y - m) / max(1e-4, up - m), 0, 1.5); h -= k * 0.020 * (0.70 + 0.30 * sq(q, 0, 0.7)) * step1(y, up - e, e); } else { const q = clamp((m - y) / max(1e-4, m - lo), 0, 1.5); h -= k * 0.025 * (0.74 + 0.26 * Math.sin(Math.PI * min(1, q))) * step1(-y, -lo - e, e); } h += 0.017 * k * hump(y - m, 0.0085); }
    { const cy = LIP.y + LIP.rise * LIP.w * LIP.w; h += 0.010 * hump(Math.hypot(x - LIP.w + 0.002, y - cy), 0.020); } h += 0.0070 * hump(x, 0.017) * sq(y, 2.500, 2.520) * (1 - sq(y, 2.555, 2.580)); h += 0.010 * hump(y - 2.388, 0.020) * (1 - sq(x, 0.05, 0.13));
  }
  return h;
}
/** The ear lies on the cloth, turned forward: a rim, a hollow, a lobe. */
const EAR = { at: [0.478, 2.735, 0.722], out: [0.42, -0.04, 0.90] };
const EN = (() => { const l = Math.hypot(...EAR.out), w = EAR.out.map(v => v / l), u0 = [w[2], 0, -w[0]], m = Math.hypot(...u0), u = u0.map(v => v / m); return [u, [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], w]; })();
export function ear(x0, y, z) {
  const p = [abs(x0) - EAR.at[0], y - EAR.at[1], z - EAR.at[2]], [U, V, W] = EN, u = p[0] * U[0] + p[1] * U[1] + p[2] * U[2], v = p[0] * V[0] + p[1] * V[1] + p[2] * V[2], w = p[0] * W[0] + p[1] * W[1] + p[2] * W[2]; if (Math.hypot(u, v, w) > 0.30) return Math.hypot(u, v, w) - 0.20;
  const half = 0.064 + 0.018 * sq(v, -0.08, 0.06), r = (Math.hypot(u / half, (v - 0.004) / 0.138) - 1) * 0.066, q = (Math.hypot((u + 0.006) / 0.040, (v - 0.016) / 0.092) - 1) * 0.040, s = (Math.hypot((u + 0.016) / 0.022, (v + 0.010) / 0.040) - 1) * 0.022;
  const top = 0.032 + 0.012 * hump(r + 0.013, 0.011) - 0.019 * step1(q, -0.004, 0.006) + 0.012 * hump(r + 0.034, 0.007) * sq(v, -0.03, 0.03) - 0.008 * step1(s, 0, 0.005);
  return smax(r, max(w - top, -0.10 - w), 0.012) * 0.92;
}
/** What the head wears besides the cloth: a serpent whose hood is an open lotus petal, rising from the band and laid back over the crown; and a narrow plaited beard, tied on. */
export function regalia(x0, y, z) {
  const x = abs(x0); let c = 9; if (y > 2.98) { const t = clamp((y - 3.06) / 0.30, 0, 1), zc = 1.022 - 0.022 * t + 0.05 * t * t, half = 0.118 * Math.pow(Math.sin(Math.PI * clamp(0.16 + 0.80 * t, 0, 1)), 0.8); c = smax(smax(x - half, abs(z - zc + 1.6 * x * x) - 0.020, 0.012), max(y - 3.36, 3.03 - y), 0.02) * 0.8; c = smin(c, pill(x, y, z, [0, 3.075, 1.046], [0, 3.34, 1.066], 0.026, 0.024), 0.026);
    c = smin(c, pill(x, y, z, [0, 3.352, 1.060], [0, 3.346, 1.132], 0.042, 0.025), 0.02); let k = 9; const S = [[0, 3.10, 1.00], [0, 3.215, 0.905], [0.058, 3.315, 0.775], [-0.054, 3.390, 0.600], [0.050, 3.425, 0.405], [0, 3.418, 0.210]]; for (let i = 0; i < 5; i++) k = smin(k, pill(x0, y, z, S[i], S[i + 1], 0.034 - 0.004 * i, 0.030 - 0.004 * i), 0.02); c = max(smin(c, k, 0.012), 3.046 - y); }
  let b = 9; if (y < 2.36) { const t = clamp((2.25 - y) / 0.46, 0, 1), w = lerp(0.052, 0.074, t), zc = 1.000 + 0.045 * t * t; b = smax(brick(x, y, z, [0, 2.03, zc], [w, 0.235, 0.044], 0.016), 1.79 - y, 0.01) - 0.0045 * (1 - abs(((y * 26) % 1 + 1) % 1 * 2 - 1)); b = min(b, brick(x, y, z, [0, 1.98, 0.86], [0.022, 0.20, 0.15], 0.01)); }
  return min(c, b);
}
export function cloth(x0, y, z) {
  const x = abs(x0); let c = egg(x, y, z, [0, 2.85, 0.36], [0.50, 0.575, 0.70]);                                                // the crown: a low even dome
  const s = sq(y, 3.10, 2.12), w = lerp(0.45, 0.93, Math.pow(clamp((3.12 - y) / 1.0, 0, 1), 0.85)), zf = lerp(0.80, 0.70, s), zb = lerp(-0.10, -0.02, s);
  c = smin(c, smax(smax(x - w, max(z - (zf - 0.22 * Math.pow(x / 0.93, 2)), zb - z + 0.35 * x), 0.022), max(y - 3.12, 2.02 - y), 0.022) * 0.80, 0.12);      // the wings: flat, widening to below the jaw, with an edge
  c = smin(c, pill(x, y, z, [0, 2.5, -0.02], [0, 1.55, -0.52], 0.30, 0.13), 0.16);                                             // gathered behind, laid on the back
  c = smin(c, brick(x, y, z, [0.405, 1.93, lerp(1.115, 0.560, sq(y, 1.72, 2.66))], [0.150, 0.69, 0.085], 0.022), 0.030);       // two lappets: they come out from under the wing and lie flat on the breast
  const ph = (y + PLEAT.lean * x) * PLEAT.n, k = abs((ph % 1 + 1) % 1 - 0.5) * 2; if (y > 1.25) c -= 0.0075 * (1 - sq(k, 0.42, 0.58));      // pleats: every gold fold stands before the blue one, a cut between them
  c = smax(c, -egg(x, y, z, [0, 2.62, 1.12], [0.506, 0.575, 0.62]), 0.010);                                                     // the opening for the face
  const b = smax(max(Math.hypot(x / 0.470, (z - 0.36) / 0.690) - 1.018, 0.80 - Math.hypot(x / 0.470, (z - 0.36) / 0.690)) * 0.5, abs(y - bandY(x)) - BAND.h, 0.010); return z > 0.10 ? min(c, b) : c;      // the band over the brow
}
const three = (x, y, z) => {
  const X = x / HS, Y = (y - HC[1] + 0.12) / HS + HC[1], Z = (z - HC[2]) / HS + HC[2], d = max(body(x, y, z), 0.07 - y); if (y < 1.0) return [d, 9, 9, 9];
  return [d, min(smin(face(X, Y, Z), pill(abs(X), Y, Z, [0, 1.75, 0.36], [0, 2.52, 0.44], 0.44, 0.305), 0.030), ear(X, Y, Z)) * HS, cloth(X, Y, Z) * HS, regalia(X, Y, Z) * HS]; };
export const lion = (x, y, z) => { const [d, f, c, r] = three(x, y, z); return f > 8 ? min(d, c, r) : min(smin(smin(d, f, 0.06), c, 0.008), r); };      // (a small fillet where the cloth lies on the skin: a sharp seam would run in teeth through the net)
/** What is painted here, as soft distances, so that an edge between two corners of the net stays where it is: below 0 is [cloth, face and neck, serpent and beard]. */
export const paint = (x, y, z) => { const [d, f, c, r] = three(x, y, z); return [clamp((c - min(d, f)) * 10, -1, 1), clamp((f - d) * 10, -1, 1), clamp((r - min(d, f, c)) * 10, -1, 1)]; };

/** The skin of a field between lo and hi: a net of cells, one corner in each cell the skin runs through, settled on the skin itself.  -> { p: [x, y, z, ...], n, i } */
export function skin(f, lo, hi, cell, keep = null, settle = true) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [A, B, C] = n, F = new Float32Array(A * B * C), id = new Int32Array(A * B * C).fill(-1), P = [], I = [], at = (i, j, k) => i + A * (j + B * k), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let K = 0; K < C; K += 4) for (let J = 0; J < B; J += 4) for (let H = 0; H < A; H += 4) { const m = f(lo[0] + (H + 1.5) * cell, lo[1] + (J + 1.5) * cell, lo[2] + (K + 1.5) * cell), far = abs(m) > cell * 4.6 + 0.05; for (let k = K; k < min(C, K + 4); k++) for (let j = J; j < min(B, J + 4); j++) for (let i = H; i < min(A, H + 4); i++) F[at(i, j, k)] = far ? m : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); }
  for (let k = 0; k < C - 1; k++) for (let j = 0; j < B - 1; j++) for (let i = 0; i < A - 1; i++) {
    const v = []; let m = 0; for (let q = 0; q < 8; q++) { v[q] = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) m++; } if (!m || m === 8) continue; let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += lerp(a & 1, b & 1, t); y += lerp(a >> 1 & 1, b >> 1 & 1, t); z += lerp(a >> 2, b >> 2, t); c++; } id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (keep) { const m = [0, 1, 2].map(q => (P[a * 3 + q] + P[b * 3 + q] + P[c * 3 + q] + P[d * 3 + q]) / 4); if (!keep(...m)) return; } flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < C - 1; k++) for (let j = 1; j < B - 1; j++) for (let i = 1; i < A - 1; i++) { const o = F[at(i, j, k)] < 0; if (o !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o); if (o !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o); if (o !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o); }
  // only the corners that are used, and how the skin lies there
  const map = new Int32Array(P.length / 3).fill(-1), p = [], nn = []; for (let q = 0; q < I.length; q++) { const a = I[q]; if (map[a] < 0) { map[a] = p.length / 3; let x = P[a * 3], y = P[a * 3 + 1], z = P[a * 3 + 2]; const e = cell * 0.35, o = [x, y, z]; if (settle) for (let g = 0; g < 4; g++) { const v0 = f(x, y, z), a1 = (f(x + e, y, z) - f(x - e, y, z)) / (2 * e), b1 = (f(x, y + e, z) - f(x, y - e, z)) / (2 * e), c1 = (f(x, y, z + e) - f(x, y, z - e)) / (2 * e), k = v0 / max(0.2, a1 * a1 + b1 * b1 + c1 * c1), h = cell * 0.45; x = clamp(x - a1 * k, o[0] - h, o[0] + h); y = clamp(y - b1 * k, o[1] - h, o[1] + h); z = clamp(z - c1 * k, o[2] - h, o[2] + h); } p.push(x, y, z); const u = f(x + e, y, z) - f(x - e, y, z), v = f(x, y + e, z) - f(x, y - e, z), w = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(u, v, w) || 1; nn.push(u / l, v / l, w / l); } I[q] = map[a]; }
  return { p, n: nn, i: I };
}
/** Three nets: the body, the head and the breast finer, the face finest.  These are the boxes where the one ends and the other begins (they overlap by a little). */
export const HEAD = { lo: [-1.02, 1.32, -0.80], hi: [1.02, 3.62, 1.42] }, FACE = { lo: [-0.56, 1.98, 0.46], hi: [0.56, 3.30, 1.30] };
const inBox = (B, g) => (x, y, z) => x > B.lo[0] + g && x < B.hi[0] - g && y > B.lo[1] + g && y < B.hi[1] - g && z > B.lo[2] + g && z < B.hi[2] - g, padded = (B, e) => [B.lo.map(v => v - e), B.hi.map(v => v + e)];
export function lionSkin(cell, fine, finest) {
  const a = inBox(HEAD, 0.02 + cell), b = inBox(HEAD, 0), c = inBox(FACE, 0.01 + fine), d = inBox(FACE, 0);
  return [skin(lion, [-1.75, -0.12, -5.30], [1.75, 3.66, 4.75], cell, (x, y, z) => y > 0.082 && !a(x, y, z)), skin(lion, ...padded(HEAD, 2 * fine), fine, (x, y, z) => b(x, y, z) && !c(x, y, z)), skin(lion, ...padded(FACE, 2 * finest), finest, d)];
}
/** How open the sky is over a point of the skin, 0..1, from the field itself. */
export const open = (x, y, z, n) => { let o = 1; for (const [h, k] of [[0.06, 0.30], [0.18, 0.34], [0.5, 0.36]]) o -= k * clamp(1 - lion(x + n[0] * h, y + n[1] * h, z + n[2] * h) / h, 0, 1); return clamp(o, 0, 1); };
