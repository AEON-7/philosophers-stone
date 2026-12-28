// A figure under silk: a head, shoulders, hands held before the chest, a long gown, and over it a veil that hangs as cloth hangs:
// drawn tight between what holds it up, falling straight below, and folding more the longer it has fallen.  Nobody's face, nobody's body.
import { MeshBuilder, fixWinding, TAU, mulberry32 } from '../../core/geo.js';
import { V, lerp, clamp, sstep, surface } from './mystics-tools.js';

const len = Math.hypot;
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
const cone = (x, y, z, a, b, ra, rb) => { const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)); return len(px - ex * h, py - ey * h, pz - ez * h) - lerp(ra, rb, h); };
/** Distance to the body (metres, 1.75 m tall, looking along +z). */
function body(x, y, z, bow) {
  const k = clamp((y - 1.40) / 0.3), zh = z - bow * k * k * 0.09, ax = Math.abs(x);
  let d = (len(ax / 0.84, (y - 1.635) / 1.16, (zh - 0.005) / 1.02) - 1 * 0.1) * 0.9;                       // the head
  d = smin(d, len(ax / 0.70, (y - 1.575) / 1.0, (zh - 0.045) / 0.95) - 0.068, 0.03);                      // jaw
  d = smin(d, cone(ax, y, zh, [0, 1.655, 0.095], [0, 1.60, 0.118], 0.010, 0.014), 0.022);                  // a ridge where a nose would be
  d = smin(d, cone(x, y, zh, [0, 1.36, -0.02], [0, 1.52, -0.005], 0.060, 0.052), 0.04);
  d = smin(d, cone(x, y, z * 1.2, [-0.15, 1.385, -0.02], [0.15, 1.385, -0.02], 0.066, 0.066), 0.07);
  d = smin(d, cone(x, y, z * 1.2, [0, 1.25, 0.0], [0, 1.02, 0.0], 0.150, 0.120), 0.08);
  d = smin(d, cone(x, y, z * 1.15, [0, 0.92, 0], [0, 0.0, 0.0], 0.150, 0.225), 0.10);
  d = smin(d, cone(ax, y, z, [0.200, 1.35, -0.01], [0.225, 1.08, 0.03], 0.050, 0.044), 0.03);
  d = smin(d, cone(ax, y, z, [0.225, 1.08, 0.03], [0.030, 1.14, 0.225], 0.042, 0.034), 0.03);
  return d;
}
/** o: { height, bow (0 upright .. 1.5 bowed), seed, segs, rows, cling (0..1) } */
export function veiled({ height = 1.75, bow = 0.7, seed = 1, segs = 180, rows = 150, cling = 0.34 } = {}) {
  const H = 1.7535, R = rows, ax = bow * 0.045, rnd = mulberry32(seed), ph = [rnd(), rnd(), rnd(), rnd()].map(v => v * TAU);
  // for every direction: how far out the body is at each height, and the silk over it
  const prof = [], yOf = j => { const t = j / R; return H * (1 - Math.pow(t, 1.25)); };
  const axis = y => ax * sstep(1.3, 1.6, y);
  for (let i = 0; i < segs; i++) {
    const th = i / segs * TAU, c = Math.cos(th), s = Math.sin(th), b = [], cl = [];
    for (let j = 0; j <= R; j++) { const y = yOf(j); let r = 0.6; for (let q = 0; q < 26; q++) { const d = body(c * r, y, s * r + axis(y), bow); if (d < 0.0008) break; r -= d * 0.85; if (r < 0) { r = 0; break; } } b.push(Math.max(r, 0) + 0.008); }
    // tight between its supports: the upper hull in (fallen, out), then never inward again
    const hull = []; for (let j = 0; j <= R; j++) { const p = [H - yOf(j), b[j]]; while (hull.length > 1) { const [a, d] = [hull[hull.length - 2], hull[hull.length - 1]]; if ((d[0] - a[0]) * (p[1] - a[1]) - (d[1] - a[1]) * (p[0] - a[0]) >= 0) hull.pop(); else break; } hull.push(p); }
    let k = 0, far = 0; for (let j = 0; j <= R; j++) { const x = H - yOf(j); while (k < hull.length - 2 && hull[k + 1][0] < x) k++; const [a, d] = [hull[k], hull[k + 1]], h = a[1] + (d[1] - a[1]) * clamp((x - a[0]) / (d[0] - a[0] || 1)); const kk = cling * sstep(1.02, 1.30, yOf(j)); far = Math.max(far * 0.9995, lerp(h, b[j], kk)); cl.push(j < 2 ? b[j] : lerp(far, Math.max(lerp(h, b[j], kk), 0), sstep(1.15, 1.35, yOf(j)))); }
    prof.push(cl);
  }
  const at = (i, y) => { const t = Math.pow(clamp(1 - y / H), 1 / 1.25) * R, j = Math.min(R - 1, Math.floor(t)), f = t - j, p = prof[((i % segs) + segs) % segs]; return lerp(p[j], p[j + 1], f); };
  // the supports pull the silk tight; around the body the profile is smoothed so that no thread turns a corner
  const soft = (th, y) => { const u = th / TAU * segs, i = Math.floor(u), f = u - i; let r = 0, w = 0; for (let k = -4; k <= 5; k++) { const g = Math.exp(-((k - f) ** 2) / 7); r += at(i + k, y) * g; w += g; } return r / w; };
  const ridge = a => { const q = 0.5 + 0.5 * Math.cos(a); return Math.pow(q, 0.62) * 2 - 1.15; };                // broad backs, narrow valleys
  const folds = (th, y) => { const fall = clamp((1.42 - y) / 1.42), g = th + 0.10 * Math.sin(y * 3.1 + ph[0]) * fall + 0.05 * Math.sin(th * 2 + ph[1]);
    const front = Math.pow(0.5 + 0.5 * Math.sin(th), 2), a1 = 0.034 * Math.pow(fall, 0.9), a2 = 0.016 * Math.pow(fall, 0.7);
    return a1 * ridge(g * 11 + ph[2] + 1.6 * Math.sin(g * 2 + ph[3])) + a2 * ridge(g * 23 + ph[0] - y * 1.5) * (0.6 + 0.4 * Math.sin(g * 3 + ph[1])) + 0.010 * front * fall * ridge(g * 34 + y * 2.2) + 0.028 * Math.pow(fall, 4)
      + 0.006 * sstep(1.0, 1.25, y) * sstep(1.52, 1.35, y) * ridge(g * 14 + y * 9 * Math.cos(th)); };                       // the small pulls about neck and shoulders
  const f = (u, v) => { const th = u * TAU, y = H * (1 - Math.pow(v, 1.25)), r = Math.max(0, soft(th, y) + folds(th, y) * sstep(0, 0.12, v)); return V(Math.cos(th) * r, y, Math.sin(th) * r + axis(y)).multiplyScalar(height / H); };
  const mb = new MeshBuilder();
  surface(mb, segs, rows, f, { e: 3e-3, flip: false, occ: (u, v) => { const y = H * (1 - Math.pow(v, 1.25)), d = folds(u * TAU, y); return clamp(0.12 - d * 11, 0, 0.75) * sstep(0.1, 0.4, v) + 0.35 * Math.exp(-y * 9); } });
  // all normals look outward
  const n = mb.n, p = mb.p; for (let i = 0; i < n.length; i += 3) if (n[i] * p[i] + n[i + 2] * (p[i + 2] - axis(1) * 0) + (p[i + 1] > 1.7 * height / H ? n[i + 1] : 0) < 0) { n[i] *= -1; n[i + 1] *= -1; n[i + 2] *= -1; }
  return fixWinding(mb.build());
}
