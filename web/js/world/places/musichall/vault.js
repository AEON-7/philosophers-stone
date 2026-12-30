// THE VAULT: the sunflower.  21 ribs of cedar turn one way, 34 of pearl the other, and in every seed between them lies a star.
import { THREE, sparks } from '../common.js';
import { V, lerp, clamp, TAU, mulberry32, mesh, instanced, basis, sweep, surface, starGeometry } from '../mystics-tools.js';
import { MeshBuilder, lathe, fixWinding } from '../../../core/geo.js';
import { RV, RC, YS, YC } from './plan.js';
import { noMoon } from './tune.js';

// the vault's own line, and its conformal length s (equal steps of s are cells of equal shape)
const PH1 = Math.acos(RC / RV), prof = p => [RV * Math.cos(p * PH1), YS + (YC - YS) * Math.sin(p * PH1) / Math.sin(PH1)];
const TAB = (() => { const t = [[0, 0]]; let s = 0, a = prof(0); for (let i = 1; i <= 400; i++) { const b = prof(i / 400); s += Math.hypot(b[0] - a[0], b[1] - a[1]) / ((a[0] + b[0]) / 2); t.push([s, i / 400]); a = b; } return t; })();
export const SMAX = TAB[400][0]; const atS = s => { s = clamp(s, 0, SMAX); let i = 1; while (i < 400 && TAB[i][0] < s) i++; const a = TAB[i - 1], b = TAB[i]; return lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0] || 1)); };
/** A point of the vault: angle, conformal height, distance inward (in shares of the radius).  Returns the point, the inward normal and the radius. */
export function vault(th, s, inward = 0) {
  const p = atS(s), [r, y] = prof(p), e = 1e-3, a = prof(Math.max(0, p - e)), b = prof(Math.min(1, p + e)); let nr = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nr, ny); nr /= l; ny /= l;
  const [c, d] = [Math.cos(th), Math.sin(th)], n = V(nr * c, ny, nr * d); return { p: V(r * c, y, r * d).addScaledVector(n, inward * r), n, r };
}
export function buildVault(engine, st, put, q, dim, gold, cedar) {
  const { L } = st, back = new MeshBuilder(); dim = noMoon(L.get('alabaster', { vein: 0.3, bump: 0.99 })); gold = noMoon(L.get('gold', { bump: 0.99 })); cedar = noMoon(L.get('cedar', { bump: 0.159 })); surface(back, q === 2 ? 180 : q ? 120 : 72, q === 2 ? 56 : q ? 40 : 26, (u, v) => vault(u * TAU, v * SMAX).p, { toward: V(0, 12, 0) }); put(mesh(fixWinding(back.build()), noMoon(L.get('lapis', { roughness: 0.4, side: 'double' }))));
  const rib = (count, turn, width, depth, sec) => { const mb = new MeshBuilder(), N = q === 2 ? 74 : q ? 56 : 34; for (let k = 0; k < count; k++) { const p = [], side = [], up = [], size = []; for (let i = 0; i <= N; i++) { const s = SMAX * i / N, th = k / count * TAU + turn * s, o = vault(th, s), o2 = vault(th + turn * 1e-3, s + 1e-3), t = o2.p.clone().sub(o.p); if (i === N) t.copy(o.p).sub(vault(th - turn * 1e-3, s - 1e-3).p); t.normalize(); p.push(o.p); up.push(o.n); side.push(t.cross(o.n).normalize()); size.push(o.r); } sweep(mb, p, side, up, sec(width, depth).reverse(), size, { closed: false }); } return fixWinding(mb.build()); };
  const full = (w, d) => [[-w, -0.006, 0.7], [-w, d * 0.42, 0.25], [-w * 0.72, d * 0.42, 0.45], [-w * 0.72, d * 0.80, 0.15], [-w * 0.40, d * 0.86, 0.25], [-w * 0.34, d, 0], [w * 0.34, d, 0], [w * 0.40, d * 0.86, 0.25], [w * 0.72, d * 0.80, 0.15], [w * 0.72, d * 0.42, 0.45], [w, d * 0.42, 0.25], [w, -0.006, 0.7]];
  const plain = (w, d) => [[-w, -0.006, 0.7], [-w * 0.86, d * 0.5, 0.25], [-w * 0.5, d, 0.05], [w * 0.5, d, 0.05], [w * 0.86, d * 0.5, 0.25], [w, -0.006, 0.7]], moulded = q ? full : plain;
  put(mesh(rib(34, 21 / 34, 0.0160, 0.026, moulded), dim), mesh(rib(21, -34 / 21, 0.0190, 0.034, moulded), cedar));
  put(mesh(rib(21, -34 / 21, 0.0028, 0.0385, (w, d) => [[-w, d - 0.006, 0], [-w, d, 0], [w, d, 0], [w, d - 0.006, 0]]), gold, { cast: false }));
  // a star in every seed; some of them are lamps
  const stars = [], lamps = [], rnd = mulberry32(88), D = 34 * 34 + 21 * 21;
  for (let i = -80; i < 80; i++) for (let j = -80; j < 80; j++) { // 34 th - 21 s = 2 pi (i + 1/2),  21 th + 34 s = 2 pi (j + 1/2)
    const p = TAU * (i + 0.5), q2 = TAU * (j + 0.5), th = (34 * p + 21 * q2) / D, s = (34 * q2 - 21 * p) / D; if (th < 0 || th >= TAU || s < 0.05 || s > SMAX - 0.02) continue;
    const o = vault(th, s, 0.004), x = V(-Math.sin(th), 0, Math.cos(th)), z = x.clone().cross(o.n), k = o.r * 0.034; stars.push(basis(x, o.n, z, o.p, k));
    if (rnd() < 0.30) { const b = 0.4 + rnd() * rnd() * 1.6; lamps.push({ at: o.p.clone().addScaledVector(o.n, 0.03 * o.r).toArray(), size: 0.30 + 0.35 * b * o.r / RV, color: rnd() < 0.8 ? 0xffc271 : 0xdfe6ff, k: 0.9 * b }); }
  }
  const lights = sparks(engine, lamps, { halo: 0.10, heart: 0.14 }); put(instanced(starGeometry(8, 0.44, 0.16), gold, stars, { cast: false }), lights);
  const ring = [[RC + 0.36, YC + 0.10, 0, true], [RC + 0.30, YC - 0.55, 0, true], [RC + 0.16, YC - 0.72, 0, true], [RC, YC - 0.66, 0, true], [RC - 0.04, YC - 0.2, 0, true], [RC, YC + 1.6, 0, true]]; put(mesh(lathe(ring, q ? 96 : 48), L.get('gold', { side: 'double' })));
  return { lights };
}
