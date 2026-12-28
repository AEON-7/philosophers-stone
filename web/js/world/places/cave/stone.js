import { THREE } from '../common.js';
import { makeNoise } from './noise.js';
import { mergeVertices } from '../../../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { V, mulberry32, prep, merge, TAU } from '../dojo-lib.js';
const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);                       // (Math.hypot is many times slower)

const strip = g => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
/** A stone: a boulder split along a few planes, then weathered.  The garden's own (dojo-lib), but with as many faces as its size asks for. */
export function boulder(r, seed, tall = 1, fine = 18) {
  const N = makeNoise(seed + 300), q = mulberry32(seed), g = prep(mergeVertices(strip(new THREE.IcosahedronGeometry(1, fine)), 1e-4)), p = g.attributes.position, cut = [], v = V();
  for (let k = 0; k < 9; k++) { const a = q() * TAU, y = -0.15 + q() * 1.0; cut.push([V(Math.cos(a) * Math.sqrt(Math.max(0, 1 - y * y)), y, Math.sin(a) * Math.sqrt(Math.max(0, 1 - y * y))).normalize(), 0.62 + 0.26 * q()]); }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cut) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * 0.9); } const k = 1 + 0.16 * N.fbm(v.x * 1.7, v.y * 1.7, v.z * 1.7, 5) + 0.05 * Math.abs(N.fbm(v.x * 6, v.y * 3, v.z * 6, 3)); p.setXYZ(i, v.x * k * r * 1.1, v.y * k * r * tall + r * 0.22, v.z * k * r); }
  g.computeVertexNormals(); const o = g.attributes.aOcc; for (let i = 0; i < p.count; i++) o.setX(i, 0.6 * Math.max(0, 1 - p.getY(i) / (0.4 * r))); return g;
}

/** AN ARCH OF GREAT ROUGH BLOCKS where a passage opens: it stands astride the way (which runs along `ry`: 0 = along z) and holds the edge of the rock.
 *  at: [x, floor, z]; r: half the clear width; spring: where the round part begins above the floor; t: how broad the stones are; deep: along the way; foot: how far down the jambs go */
export function archway({ at, ry = 0, r = 1.5, spring = 1.9, t = 0.85, deep = 1.3, foot = 0.6, n = 9, seed = 1 }) {
  const q = mulberry32(seed * 91 + 7), g = [], gap = 0.0015, block = (pts, d) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); const b = prep(new THREE.ExtrudeGeometry(s, { depth: d - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.022, bevelOffset: -0.022, bevelSegments: 1 })); b.translate(0, 0, -d / 2 + 0.03); return b; };
  for (let i = 0; i < n; i++) { const a = Math.PI * i / n + gap, b = Math.PI * (i + 1) / n - gap, R = r + t * (0.92 + 0.22 * q()), k = 4, pts = []; for (let j = 0; j <= k; j++) { const c = a + (b - a) * j / k; pts.push([Math.cos(c) * r, spring + Math.sin(c) * r]); } for (let j = k; j >= 0; j--) { const c = a + (b - a) * j / k; pts.push([Math.cos(c) * R, spring + Math.sin(c) * R]); } g.push(block(pts, deep * (0.94 + 0.12 * q()))); }
  const m = Math.max(2, Math.round((spring + foot) / 0.75)); for (const s of [-1, 1]) for (let i = 0; i < m; i++) { const y0 = -foot + (spring + foot) * i / m + gap, y1 = -foot + (spring + foot) * (i + 1) / m - gap, R = r + t * (0.95 + 0.25 * q()); g.push(block(s > 0 ? [[r, y0], [R, y0], [R, y1], [r, y1]] : [[-R, y0], [-r, y0], [-r, y1], [-R, y1]], deep * (0.96 + 0.12 * q()))); }
  // behind the joints one dark body of stone, a finger's breadth within the faces: the joints are carved lines, not slits
  { const i = r + 0.012, o = r + t * 0.86, s = new THREE.Shape(); s.moveTo(-o, -foot + 0.03); s.lineTo(-i, -foot + 0.03); s.lineTo(-i, spring); s.absarc(0, spring, i, Math.PI, 0, true); s.lineTo(i, -foot + 0.03); s.lineTo(o, -foot + 0.03); s.lineTo(o, spring); s.absarc(0, spring, o, 0, Math.PI, false); s.closePath();
    const b = prep(new THREE.ExtrudeGeometry(s, { depth: deep * 0.92, bevelEnabled: false, curveSegments: 16 })); b.translate(0, 0, -deep * 0.46); const oc = b.attributes.aOcc; for (let k = 0; k < oc.count; k++) oc.setX(k, 0.95); g.push(b); }
  const all = merge(g); all.rotateY(ry); all.translate(...at); return all;
}
/** For the same arch: how far a point is from its stones (negative: within them, by the margin `into`), to take away rock that would show through. */
export const archDist = ({ at, ry = 0, r = 1.5, spring = 1.9, t = 0.85, deep = 1.3, foot = 0.6 }, into = 0.15) => { const c = Math.cos(ry), s = Math.sin(ry); return (x, y, z) => { const X = x - at[0], Z = z - at[2], u = X * c - Z * s, w = X * s + Z * c, h = y - at[1], k = h > spring ? hyp(u, h - spring) : Math.abs(u); return Math.max(Math.abs(w) - deep * 0.47 + into, r - into - k, k - r - t * 0.92 + into, -foot + into - h); }; };
