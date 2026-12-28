// The noise of ../dojo-lib.js (makeNoise), number for number the same, worked out about three times quicker: the corners of a cell share their lookups.
// A cave is almost nothing but noise, and nobody should wait before its door.
import { mulberry32 } from '../../../core/geo.js';
export function makeNoise(seed) {
  const r = mulberry32(seed), P = new Uint16Array(512), G = new Float64Array(256), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]; for (let i = 0; i < 256; i++) G[i] = Math.fround(r() * 2 - 1);
  const n3 = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), dx = x - X, dy = y - Y, dz = z - Z, u = dx * dx * dx * (dx * (dx * 6 - 15) + 10), v = dy * dy * dy * (dy * (dy * 6 - 15) + 10), w = dz * dz * dz * (dz * (dz * 6 - 15) + 10);
    const a = P[X & 255], b = P[X + 1 & 255], y0 = Y & 255, y1 = Y + 1 & 255, z0 = Z & 255, z1 = Z + 1 & 255, a0 = P[a + y0], b0 = P[b + y0], a1 = P[a + y1], b1 = P[b + y1];
    const c0 = G[P[a0 + z0]], c1 = G[P[a1 + z0]], c2 = G[P[a0 + z1]], c3 = G[P[a1 + z1]], e0 = c0 + (G[P[b0 + z0]] - c0) * u, e1 = c1 + (G[P[b1 + z0]] - c1) * u, e2 = c2 + (G[P[b0 + z1]] - c2) * u, e3 = c3 + (G[P[b1 + z1]] - c3) * u, k0 = e0 + (e1 - e0) * v, k1 = e2 + (e3 - e2) * v;
    return k0 + (k1 - k0) * w;
  };
  const fbm = (x, y, z, o = 5) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * n3(x, y, z); a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s; };
  return { n3, fbm };
}
