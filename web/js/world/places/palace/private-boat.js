// THE SMALL BOAT at the foot of the Sea Stair (wing "private"): a slim hull of lapis with gilt strakes and tall curled ends, a seat of cushions under silk, a lamp at
// the prow.  Built round its own origin, the water at y = 0, along x, prow to +x.  It stirs a little; so it is a group of its own.
import { THREE } from '../common.js';
import { V, lerp, MeshBuilder, prep, merge, place, box, cyl, fixWinding, cloth, silkMaterial } from '../palace-parts.js';
import { pillow, M } from './tools.js';

const L = 4.0, wide = u => 0.92 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.75), sheer = u => 0.62 + 1.15 * Math.pow(Math.abs(u), 4.5) * (u > 0 ? 1.25 : 1), keel = u => -0.34 + 0.75 * Math.pow(Math.abs(u), 5);
export function smallBoat({ S, K, colours }) {
  const g = new THREE.Group(), high = K.high, nu = high ? 40 : 20, nv = high ? 10 : 6, lap = K.mat.lapis, gold = K.mat.gold, wood = K.mat.wood, lots = new Map(), add = (geo, mat, o = {}) => { if (o.soft) { const m = K.mesh(geo, mat, { parent: g, ...o }); m.userData.keep = true; return m; } const p = prep(geo); if (o.m) p.applyMatrix4(o.m); if (!lots.has(mat)) lots.set(mat, []); lots.get(mat).push(p); };
  const P = (u, v, k = 1) => { const b = wide(u) * k, y0 = keel(u), y1 = sheer(u), a = v * Math.PI / 2; return V(u * L, lerp(y0, y1, 1 - Math.cos(a) * 1.0), Math.sin(a) ** 0.7 * b); };
  const skin = (k, inn) => { const mb = new MeshBuilder(), e = 1e-3; for (const s of [-1, 1]) mb.grid(nu, nv, (a, v) => { const u = (a * 2 - 1) * 0.995, p = P(u, v, k), n = P(u + e, v, k).sub(P(u - e, v, k)).cross(P(u, Math.min(1, v + e), k).sub(P(u, Math.max(0, v - e), k))); if (n.lengthSq() < 1e-16) n.set(0, 0, 1); n.normalize(); if (n.z < 0) n.negate(); if (inn) n.negate(); p.z *= s; n.z *= s; return { p, n, occ: inn ? 0.4 : 0 }; }); return fixWinding(mb.build()); };
  add(skin(1, false), lap); add(skin(0.93, true), wood);
  for (const s of [-1, 1]) for (const [v, k] of [[1, 0.035], [0.72, 0.018]]) { const pts = []; for (let i = 0; i <= 36; i++) { const p = P((i / 18 - 1) * 0.995, v, 1.01); pts.push(V(p.x, p.y, p.z * s)); } add(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), high ? 48 : 24, k, 5)), gold, { cast: false }); }
  for (const s of [-1, 1]) { const c = V(s * L * 0.985, sheer(s) - 0.02, 0), pts = []; for (let i = 0; i <= 22; i++) { const t = i / 22, a = lerp(-0.9, 4.6, t), r = 0.34 * (1 - 0.72 * t); pts.push(V(c.x + s * (Math.cos(a) * r - 0.10), c.y + 0.30 + Math.sin(a) * r, 0)); } add(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.045, 6)), gold); }                 // the curl of prow and stern
  add(place(box(5.2, 0.05, 1.34), [0, 0.02, 0]), wood); const mat = c => K.mat.cloth(c);
  add(place(prep(new THREE.BoxGeometry(1.9, 0.20, 1.26, 6, 2, 4)), [-1.0, 0.24, 0]), mat(0x8a2338)); colours.forEach((c, i) => add(pillow(0.58, 0.22, 0.50, i + 2), mat(c), { m: M(-1.72 + (i > 1 ? 0.55 : 0), 0.52, (i % 2 ? 1 : -1) * 0.32, 0.2 * i, 1, 0, -0.9) }));
  // the canopy: four slim posts, silk that hangs between them
  const posts = []; for (const x of [-2.05, 0.15]) for (const z of [-0.70, 0.70]) posts.push(place(cyl(0.022, 0.026, 1.75, 8), [x, 0.42, z])); add(merge(posts), gold);
  const silk = silkMaterial(S, { color: 0xf0d8c8, sheer: 0.55, tag: 'boat-silk', glow: 1.6 }), sm = geo => { const o = add(geo, silk, { cast: true, soft: true, noAir: true }); o.renderOrder = 5; }; sm(cloth(high ? 30 : 14, high ? 18 : 10, (u, v) => { const x = lerp(-2.12, 0.22, u), z = (v - 0.5) * 1.52; return V(x, 2.16 + 0.42 * Math.cos((v - 0.5) * Math.PI) - 0.10 * Math.sin(u * Math.PI) + 0.012 * Math.sin(v * 40), z); }, () => 0.25));
  for (const x of [-2.05, 0.15]) for (const s of [-1, 1]) sm(cloth(high ? 14 : 8, high ? 18 : 10, (u, v) => V(x + (u - 0.5) * 0.36 * (0.5 + v), lerp(2.16, 0.5, v), s * (0.74 + 0.05 * Math.sin(u * 14) * (0.3 + v))), (u, v) => 0.7 * v));
  // the lamp at the prow, the oar
  const lx = 3.15, ly = sheer(lx / L) + 0.62; add(place(cyl(0.016, 0.02, 0.9, 6), [lx, sheer(lx / L) - 0.35, 0]), gold); const oar = merge([place(cyl(0.022, 0.028, 3.4, 7), [0, 0, 0]), place(prep(new THREE.SphereGeometry(1, 10, 6).scale(0.10, 0.42, 0.02)), [0, 3.55, 0])]); add(oar, wood, { m: M(-0.4, 0.35, -0.62, 0, 1, 0, -Math.PI / 2 + 0.10) });
  for (const [mat, l] of lots) K.mesh(merge(l), mat, { parent: g }).userData.keep = true;
  return { group: g, lamp: [lx, ly, 0] };
}
