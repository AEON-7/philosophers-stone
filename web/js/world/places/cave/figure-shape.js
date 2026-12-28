// THE SHAPE OF A PERSON IN CLOTH, as bare numbers: no three.js in here, so that it can also be worked out beside the page (figure-worker.js).
// See figures.js, which makes a geometry of it.  figureShape({ pose, seed, cell, hood, wide }) -> { P, N, I, O }: points, normals, triangles, shade
const mulberry32 = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };      // as in core/geo.js
const len3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);                      // (Math.hypot is many times slower)
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const mix = (a, b, t) => a + (b - a) * t, sat = x => Math.min(1, Math.max(0, x)), st = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const crease = (s, p, e = 0.014) => Math.pow(s * s + e, p * 0.5);                          // a fold's valley, round at the bottom as cloth is
const cone = (x, y, z, a, b, r0, r1) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = sat((px * X + py * Y + pz * Z) / (X * X + Y * Y + Z * Z)); return len3(px - X * t, py - Y * t, pz - Z * t) - mix(r0, r1, t); };
const egg = (x, y, z, c, r) => { const X = (x - c[0]) / r[0], Y = (y - c[1]) / r[1], Z = (z - c[2]) / r[2], k = len3(X, Y, Z); return (k - 1) * Math.min(r[0], r[1], r[2]) * (0.55 + 0.45 * Math.min(1, k)); };
const slab = (x, y, z, c, h, r) => { const X = Math.abs(x - c[0]) - h[0] + r, Y = Math.abs(y - c[1]) - h[1] + r, Z = Math.abs(z - c[2]) - h[2] + r; return len3(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(Math.max(X, Y, Z), 0) - r; };

/** Surface nets: the zero skin of f in a box. */
function skin(f, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [A, B, C] = n, F = new Float32Array(A * B * C), id = new Int32Array(A * B * C).fill(-1), P = [], I = [], D = [], at = (i, j, k) => i + A * (j + B * k);
  const S = 3, R = S * cell * 0.5, far = R * 1.75 * 1.25 + 0.05;
  for (let k = 0; k < C; k += S) for (let j = 0; j < B; j += S) for (let i = 0; i < A; i += S) { const d = f(lo[0] + i * cell + R, lo[1] + j * cell + R, lo[2] + k * cell + R), flat = Math.abs(d) > far && lo[1] + j * cell > 0.02, k1 = Math.min(C, k + S), j1 = Math.min(B, j + S), i1 = Math.min(A, i + S);
    for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) F[at(a, b, c)] = flat ? d : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell); }
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float64Array(8);
  for (let k = 0; k < C - 1; k++) for (let j = 0; j < B - 1; j++) for (let i = 0; i < A - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { v[q] = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) m++; } if (!m || m === 8) continue;
    let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); c++; }
    D.push(v[1] - v[0] + v[3] - v[2] + v[5] - v[4] + v[7] - v[6], v[2] - v[0] + v[3] - v[1] + v[6] - v[4] + v[7] - v[5], v[4] - v[0] + v[5] - v[1] + v[6] - v[2] + v[7] - v[3]); id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < C - 1; k++) for (let j = 1; j < B - 1; j++) for (let i = 1; i < A - 1; i++) { const o = F[at(i, j, k)] < 0;
    if (o !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o);
    if (o !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o);
    if (o !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o); }
  const N = new Float32Array(P.length), O = new Float32Array(P.length / 3 * 2);
  for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]], a = D[i], b = D[i + 1], c = D[i + 2], l = Math.hypot(a, b, c) || 1; N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l; const far = f(x + a / l * 0.06, y + b / l * 0.06, z + c / l * 0.06); O[i / 3 * 2] = sat(0.9 - far / 0.06) * 0.8; }
  return { P: new Float32Array(P), N, I: new Uint32Array(I), O };
}

export function figureShape({ pose = 'sit', seed = 1, cell = 0.014, hood = true, wide = 1 } = {}) {
  const r = mulberry32(seed * 71 + 5), ph = r() * 6, tilt = (r() - 0.5) * 0.05, nod = 0.01 + 0.05 * r(), turn = (r() - 0.5) * 0.05, sit = pose === 'sit' || pose === 'lean', fwd = pose === 'lean' ? 0.17 : 0.03 + 0.03 * r(), side = r() < 0.5 ? -1 : 1, Y = sit ? 0 : 0.42, big = 0.96 + 0.08 * r();
  const sh = 1.075 + Y, zs = fwd, hx = turn + tilt, hy = 1.335 + Y - fwd * 0.12, hz = fwd * 1.35 + nod;
  // hands: in the lap, on a table's edge, folded before the body, or up on a pole
  const el = [], ha = []; for (const s of [-1, 1]) { if (pose === 'lean') { el.push([s * 0.265, 0.845, 0.20]); ha.push([s * 0.09, 0.80, 0.43]); } else if (pose === 'carry') { el.push([s * 0.25, 1.24, 0.13]); ha.push([s * 0.02, s === side ? 1.74 : 1.38, 0.28]); } else if (sit) { el.push([s * 0.255, 0.80, 0.03]); ha.push([s * 0.07, 0.68 + 0.02 * s, 0.25]); } else { el.push([s * 0.245, 1.20, 0.03]); ha.push([s * 0.05, 1.12 + 0.025 * s, 0.16]); } }
  const f0 = (x, y, z) => {
    // the cloth over head and shoulders
    let d = egg(x, y, z, [hx, hy, hz], [0.090, 0.118, 0.104]); if (hood) d = smin(d, cone(x, y, z, [hx * 0.9, hy + 0.012, hz - 0.028], [turn * 0.4, sh + 0.02, zs - 0.035], 0.100, 0.115), 0.05); else d = Math.min(d, egg(x, y, z, [hx, hy + 0.05, hz - 0.095], [0.05, 0.05, 0.05])); if (hood) d = smin(d, egg(x, y, z, [hx, hy + 0.012, hz + 0.006], [0.103, 0.134, 0.118]), 0.03);
    d = smin(d, cone(x, y, z, [0, sh + 0.10, zs * 0.95], [0, sh, zs * 0.9], 0.052, 0.085), 0.06);
    let b = cone(x, y, z, [-0.155 * wide, sh - 0.015, zs - 0.01], [0.155 * wide, sh - 0.015, zs - 0.01], 0.076, 0.076); b = smin(b, egg(x, y, z, [0, sh - 0.17, zs * 0.8], [0.185 * wide, 0.22, 0.128]), 0.10); b = smin(b, egg(x, y, z, [0, 0.63 + Y, zs * 0.25 - 0.01], [0.180, 0.20, 0.140]), 0.14); d = smin(d, b, 0.075);
    for (const i of [0, 1]) { const s = i ? 1 : -1; let a = cone(x, y, z, [s * 0.185 * wide, sh - 0.03, zs], el[i], 0.066, 0.058); a = smin(a, cone(x, y, z, el[i], ha[i], 0.060, 0.040), 0.05); if (pose === 'carry' || pose === 'lean') a = smin(a, cone(x, y, z, el[i], [mix(el[i][0], ha[i][0], 0.5), Math.min(el[i][1], ha[i][1]) - 0.10, mix(el[i][2], ha[i][2], 0.45)], 0.05, 0.022), 0.07); if (pose === 'stand') { const m = [mix(el[i][0], ha[i][0], 0.62), ha[i][1] - 0.20, mix(el[i][2], ha[i][2], 0.62)]; a = smin(a, cone(x, y, z, [mix(el[i][0], ha[i][0], 0.72), ha[i][1] + 0.01, mix(el[i][2], ha[i][2], 0.78)], m, 0.058, 0.030), 0.045); } d = smin(d, a, pose === 'stand' ? 0.035 : 0.055); }
    // the hood is open: a hollow with a clear edge, and set back in its shade a face without features
    if (hood && z > hz && y > hy - 0.2) { const c = -egg(x, y, z, [hx, hy - 0.030, hz + 0.128], [0.066, 0.108, 0.088]); d = -smin(-d, -c, 0.022); d = smin(d, egg(x, y, z, [hx, hy - 0.022, hz + 0.004], [0.066, 0.100, 0.080]), 0.012); }
    if (sit) { for (const s of [-1, 1]) { let l = cone(x, y, z, [s * 0.095, 0.555, 0], [s * 0.115, 0.545, 0.43], 0.100, 0.082); l = smin(l, cone(x, y, z, [s * 0.115, 0.52, 0.44], [s * 0.125, 0.06, 0.42 + 0.05 * s], 0.080, 0.075), 0.06); d = smin(d, l, 0.09); }
      d = smin(d, slab(x, y, z, [0, 0.54, 0.22], [0.15, 0.055, 0.24], 0.05), 0.08); const fl = 0.5 - y; d = smin(d, slab(x, y, z, [0, 0.27, 0.43 + 0.05 * Math.max(0, fl)], [0.17 + 0.10 * Math.max(0, fl), 0.28, 0.045 + 0.05 * Math.max(0, fl)], 0.04), 0.09);
      d = smin(d, slab(x, y, z, [0, 0.51, -0.02], [0.225, 0.045, 0.155], 0.04), 0.08);
    } else { const t = sat((1.0 - y) / 1.0), rx = 0.172 + 0.105 * t * t + 0.02 * t, rz = 0.130 + 0.120 * t * t, k = Math.hypot(x / rx, (z - 0.01 + 0.03 * t) / rz); d = smin(d, Math.max((k - 1) * Math.min(rx, rz) * 0.9, y - 1.02, -y), 0.10); if (pose === 'stand') { const c = sat((1.50 - y) / 1.1), cx = mix(0.185, 0.262, Math.pow(c, 0.8)), cz = mix(0.10, 0.185, Math.pow(c, 0.8)), q = Math.hypot(x / cx, (z + 0.015) / cz); d = smin(d, Math.max((q - 1) * cz * 0.95, y - 1.50, 0.46 + 0.10 * Math.sin(Math.atan2(z, x) * 2 + ph) - y), 0.06); } }
    return d; };
  // folds: they fan out from one shoulder over breast and back, and fall straight where the cloth hangs free
  const f = (X, Yy, Z) => { const x = X / big, y = Yy / big, z = Z / big, d = f0(x, y, z); if (d > 0.09 || d < -0.09) return d * big; if (y < 0.004) return Math.max(d, 0.004 - y) * big;
    const sx = side * 0.17, up = st(0.60 + Y, 0.80 + Y, y) * st(sh + 0.06, sh - 0.06, y), hang = sit ? st(0.52, 0.34, y) : st(1.12, 0.55, y); let fan = 0, far = 0, fall = 0;       // each fold only where there is one
    if (up > 0) { const a = Math.atan2(y - sh - 0.09, (x - sx) * 1.0) + 0.25 * Math.sin(z * 7 + ph); fan = 1 - crease((Math.sin(a * 7.5 + ph + 1.2 * Math.sin(y * 9 + ph))), 0.7); far = st(0.05, 0.30, len3(x - sx, y - sh, 0)); }
    const w = Math.atan2(z - (sit ? (y < 0.5 ? 0.36 : 0) : 0), x); if (hang > 0) { const p = w * (sit ? 8 : 6) + ph + 0.7 * Math.sin(y * 5 + ph) + 0.5 * Math.sin(w * 3 + ph); fall = (1.06 - crease(Math.sin(p), 0.75, 0.075)) * 1.5 - 0.40 + 0.10 * Math.sin(w * 13 + y * 2); }
    let lap = sit ? st(0.44, 0.52, y) * st(0.74, 0.62, y) * st(0.06, 0.22, z) : 0, hd = hood ? st(sh - 0.02, sh + 0.10, y) * st(hy + 0.06, hy - 0.06, y) : 0;
    if (lap > 0) lap *= 1 - crease((Math.sin(z * 17 + 8 * x * x * 6 + ph + Math.sin(x * 14))), 0.7); if (hd > 0) hd *= 1 - crease((Math.sin(w * 5 + ph + y * 4)), 0.7);
    return (d + 0.034 * fan * up * far + 0.042 * hang * fall + 0.018 * lap + 0.014 * hd) * 0.85 * big; };
  const top = (pose === 'carry' ? 1.92 : 1.50 + Y) * 1.05;
  return skin(f, [-0.42, -0.02, sit ? -0.30 : -0.36], [0.42, top, sit ? 0.66 : 0.42], cell);
}
