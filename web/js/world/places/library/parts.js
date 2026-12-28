// Two pieces of this place in a finer cut than the shared ones: the alcove, closed all round, and the figure of one who reads.
import { MeshBuilder, fixWinding, merge, prep } from '../../../core/geo.js';
import { alcove as shared } from '../library-parts.js';
import { V } from './make.js';

const TAU = Math.PI * 2;
/** The shared alcove leaves two centimetres open between its jamb and the shelf beside it, and a hand's breadth under the shelves, and the evening shows through.
 *  Here the jamb runs on behind the shelf, and a skirting goes round the little room. */
export function alcove(o = {}) {
  const { open = 2.7, spring = 3.35, deep = 2.6 } = o, a = shared(o), mb = new MeshBuilder(), r = open / 2, P = V;
  for (const s of [-1, 1]) { mb.flat(P(s * r, 0, -0.45), P(s * r, 0, -deep), P(s * r, spring + 0.04, -deep), P(s * r, spring + 0.04, -0.45), [0.6, 0.8, 0.8, 0.6], 0, V(-s, 0, 0)); mb.flat(P(s * (r - 0.03), 0, -0.5), P(s * (r - 0.03), 0, -deep), P(s * (r - 0.03), 0.12, -deep), P(s * (r - 0.03), 0.12, -0.5), [0.6, 0.8, 0.5, 0.4], 0, V(-s, 0, 0)); }
  mb.flat(P(-r, 0, -deep - 0.01), P(r, 0, -deep - 0.01), P(r, spring + 0.04, -deep - 0.01), P(-r, spring + 0.04, -deep - 0.01), [0.8, 0.8, 0.8, 0.8], 0, V(0, 0, 1)); mb.flat(P(-r, 0, -deep + 0.03), P(r, 0, -deep + 0.03), P(r, 0.12, -deep + 0.03), P(-r, 0.12, -deep + 0.03), [0.8, 0.8, 0.5, 0.5], 0, V(0, 0, 1));
  return { ...a, stone: merge([a.stone, prep(fixWinding(mb.build()))]) };
}

/** One in a long hooded cloak who bends over a page: a curve without corners from the hem to the hood, folds that fall from the shoulders, the opening of the
 *  hood in shade.  1.75 m, faces +z, no face shown.  bend: how far the head is bowed. */
export function reader({ height = 1.75, segs = 96, rows = 84, bend = 0.8 } = {}) {
  //           height  side   depth  forward
  const K = [[0.00, 0.330, 0.300, 0.00], [0.04, 0.300, 0.272, 0.00], [0.22, 0.250, 0.225, 0.00], [0.42, 0.226, 0.196, 0.00], [0.56, 0.222, 0.180, 0.00], [0.67, 0.226, 0.172, 0.005], [0.76, 0.232, 0.160, 0.01], [0.815, 0.205, 0.146, 0.015],
    [0.850, 0.150, 0.128, 0.02], [0.880, 0.118, 0.122, 0.025], [0.915, 0.112, 0.128, 0.03], [0.950, 0.098, 0.116, 0.025], [0.978, 0.066, 0.080, 0.012], [0.995, 0.022, 0.028, 0.00], [1.00, 0.001, 0.001, 0.00]];
  const curve = (t, k) => { let i = 1; while (i < K.length - 1 && K[i][0] < t) i++; const p1 = K[i - 1], p2 = K[i], p0 = K[Math.max(0, i - 2)], p3 = K[Math.min(K.length - 1, i + 1)], h = p2[0] - p1[0], u = Math.min(1, Math.max(0, (t - p1[0]) / h));
    const m1 = (p2[k] - p0[k]) / Math.max(1e-6, p2[0] - p0[0]) * h, m2 = (p3[k] - p1[k]) / Math.max(1e-6, p3[0] - p1[0]) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1[k] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[k] + (u3 - u2) * m2; };
  const f = (u, v) => {
    const a = u * TAU - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), low = Math.pow(1 - v, 0.9), top = Math.max(0, Math.min(1, (v - 0.78) / 0.07)), front = Math.pow(Math.max(0, s), 6);
    const deep = 0.075 * low + 0.022 * (1 - top), fold = deep * (0.50 * Math.cos(a * 11 + 1.4 * Math.sin(v * 4.2)) + 0.30 * Math.cos(a * 17 + 2.1 + v * 3) + 0.30 * Math.cos(a * 5 - v * 2.4)) * Math.min(1, (1 - v) * 9 + 0.05);
    const arms = 0.085 * Math.exp(-Math.pow((v - 0.625) / 0.055, 2)) * Math.pow(Math.max(0, s), 2.2), sleeve = 0.020 * Math.exp(-Math.pow((v - 0.60) / 0.10, 2)) * Math.pow(Math.abs(c), 4);
    const hood = -0.075 * Math.exp(-Math.pow((v - 0.915) / 0.026, 2)) * front, brim = 0.030 * Math.exp(-Math.pow((v - 0.958) / 0.018, 2)) * Math.pow(Math.max(0, s), 2);      // the opening of the hood and its edge
    const w = Math.max(0, v - 0.70) / 0.30;
    return V(c * (curve(v, 1) * (1 + fold * 2.2) + sleeve), v * height - bend * 0.07 * w * w, s * (curve(v, 2) * (1 + fold * 2.2) + arms + hood + brim) + curve(v, 3) + bend * 0.17 * Math.pow(w, 1.7));
  };
  const mb = new MeshBuilder(), e = 1e-3;
  mb.grid(segs, rows, (u, v) => { const n = f(u, Math.min(1, v + e)).sub(f(u, Math.max(0, v - e))).cross(f(u + e, v).sub(f(u - e, v))); if (n.lengthSq() < 1e-16) n.set(0, 1, 0); n.normalize();
    const s = Math.max(0, Math.sin(u * TAU - Math.PI / 2)); return { p: f(u, v), n, occ: Math.min(1, 0.30 * Math.exp(-v * 16) + 0.9 * Math.exp(-Math.pow((v - 0.915) / 0.028, 2)) * Math.pow(s, 8)) }; });
  return fixWinding(mb.build());
}
