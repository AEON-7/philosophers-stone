// THE CLIFF THE CAVE OPENS IN.  In plan a bow: behind the terrace, then forward round both of its ends as two headlands that go down into the cloud.  It is one sheet of
// rock with a hole at the mouth; a collar grows out of the very edge of the throat (rim) and runs in behind the sheet, so that nothing is open and no edge is thin.
import { THREE } from '../common.js';
import { V, smooth, lerp } from '../dojo-lib.js';
import { net } from './cavern.js';
const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);                       // (Math.hypot is many times slower)

const BOW = [[-52, -30], [-36, -37], [-28.5, -36], [-26.2, -27], [-25.0, -17], [-22.2, -11.2], [-14, -9.1], [0, -9.3], [15, -9.1], [23.2, -11.2], [26.0, -17], [27.2, -27], [29.5, -36], [37, -37], [53, -30]];
export function buildCliff({ N, rim, gates, q }) {
  const curve = new THREE.CatmullRomCurve3(BOW.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), G = n => Math.round(n * (q === 2 ? 1 : q ? 0.8 : 0.45)), nu = G(260), nv = G(120), lut = curve.getSpacedPoints(nu), tan = lut.map((p, i) => lut[Math.min(nu, i + 1)].clone().sub(lut[Math.max(0, i - 1)]).normalize());
  const rough = (x, y, z) => { const lay = y * 0.62 + 0.16 * (x + z); return 3.6 * N.fbm(x * 0.085, lay * 0.10, z * 0.085 + 7, 5) + 2.0 * (0.36 - Math.abs(N.fbm(x * 0.24 + 3, lay * 0.62, z * 0.24 + 11, 4))) + 0.5 * N.fbm(x * 0.9, lay * 1.6, z * 0.9, 3); };
  const calm = (x, y, z) => { let k = 0; for (const [a, c] of gates) k = Math.max(k, smooth(3.6, 1.9, hyp(x - a, z - c)) * smooth(7.5, 4.6, y)); return k; };
  // how far the sheet may lean towards the hollow side of a bend before it would fold over itself
  const wide = Math.round(nu / 18), arc = curve.getLength() / nu, soft = tan.map((_, i) => { const s = V(0, 0, 0); for (let k = -wide; k <= wide; k++) s.add(tan[Math.max(0, Math.min(nu, i + k))]); return s.normalize(); });
  const bend = soft.map((t, i) => { const a = soft[Math.max(0, i - 2)], b = soft[Math.min(nu, i + 2)]; return Math.abs(Math.asin(Math.max(-1, Math.min(1, a.x * b.z - a.z * b.x)))) / (4 * arc); });
  const outOf = (i, y) => { const p = lut[i], k = calm(p.x, y, p.z), lim = 0.55 / Math.max(0.02, bend[i]), back = 0.055 * Math.max(0, y - 5) + 0.012 * Math.max(0, y - 20) ** 1.5 + 0.05 * Math.min(0, y + 4), d = lerp(rough(p.x, y, p.z) * lerp(1, 1.7, smooth(8, 30, y)) - 0.6, 0.25, k); return lim * Math.tanh(d / lim) + back; };
  const faceZ = (x, y) => { let i = 0; for (let k = 0; k <= nu; k++) if (lut[k].z > -12.5 && Math.abs(lut[k].x - x) < Math.abs(lut[i].x - x)) i = k; return lut[i].z + soft[i].x * outOf(i, y); };
  const wall = net(nu, nv, (u, v) => {
    const i = Math.round(u * nu), p = lut[i], t = soft[i], y = v < 0.12 ? lerp(-46, -4, v / 0.12) : v < 0.62 ? lerp(-4, 16, (v - 0.12) / 0.5) : lerp(16, 46, (v - 0.62) / 0.38), top = 9 * smooth(0.93, 1, v), out = outOf(i, y) + top;
    return V(p.x - t.z * out, y - top * 0.5, p.z + t.x * out);
  }, { occ: () => 0.05, turn: (p, n) => (p.x + n.x * 4 - 0.5) ** 2 + (p.z + n.z * 4 + 60) ** 2 > (p.x - 0.5) ** 2 + (p.z + 60) ** 2 });
  const collar = net(G(200), G(26), (u, w) => { const e = rim(u), a = Math.atan2(e.y - 1, e.x), r = hyp(e.x, e.y - 1) + 7.5 * w, x = Math.cos(a) * r, y = 1 + Math.sin(a) * r, k = smooth(0, 0.35, w); return V(x, y, lerp(e.z, Math.min(e.z + 2.5, faceZ(x, y) - 0.25), k) + 4.5 * smooth(0.6, 1, w)); }, { occ: () => 0.05, turn: (p, n) => n.z > 0 });
  return { wall, collar };
}
/** GLSL and test for the hole in the sheet: an ellipse somewhat larger than the mouth. */
export const HOLE = { x: 0.2, y: 1.6, a: 10.4, b: 11.8 };
export const holeGLSL = `{ vec2 h = ( vWPos.xy - vec2( ${HOLE.x.toFixed(2)}, ${HOLE.y.toFixed(2)} ) ) / vec2( ${HOLE.a.toFixed(2)}, ${HOLE.b.toFixed(2)} ); if ( dot( h, h ) < 1.0 && vWPos.z > -16.0 ) discard; }`;
export function openHole(g) { const p = g.attributes.position, I = g.index.array, keep = [], inside = i => ((p.getX(i) - HOLE.x) / HOLE.a) ** 2 + ((p.getY(i) - HOLE.y) / HOLE.b) ** 2 < 1 && p.getZ(i) > -16; for (let i = 0; i < I.length; i += 3) if (!(inside(I[i]) && inside(I[i + 1]) && inside(I[i + 2]))) keep.push(I[i], I[i + 1], I[i + 2]); g.setIndex(keep); return g; }
