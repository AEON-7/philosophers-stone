// A great timber hall in the manner of Japanese building, from no one building: posts and beams, a veranda all round, two roofs
// of layered cypress bark with deep eaves, the upper one hipped below and gabled above, and a raised vent along its ridge.
// Local frame: centre of the plan at 0,0; it faces +z; the ground is y = 0 and the floor stands at F.
import { THREE } from '../../../core/engine.js';
import { box, cyl, lathe } from '../../../core/geo.js';
import { V, MeshBuilder, merge, place, fixWinding, taperedTube, prep, smooth } from '../dojo-lib.js';

/** The steps before and behind the hall: how far out (local z) the lowest edge lies, how long the flight is, how high it begins. */
export const STEPS = { n: 5, out: 14.2, run: 1.95, y0: 0.06 };
const F = 1.25, X = [-13, -7.8, -2.6, 2.6, 7.8, 13], Z = [-8, -2.7, 2.7, 8], VX = 15.8, VZ = 10.8, DOOR = 4.0, UP = 9.6;
/** One curved slope: d metres in from the eave, s metres along it.  Points come from P(s, d); half(d) is half its length there. */
export function slope(top, edge, under, { P, half, dmax, thick = 0.46, nu = 56, nv = 18, deep, dUnder = 0.4 }) {
  const n = (s, d, sg = 1) => { const e = 0.02, a = P(s + e, d).sub(P(s - e, d)), b = P(s, Math.min(dmax, d + e)).sub(P(s, Math.max(0, d - e))), q = a.cross(b).normalize(); if (q.y < 0) q.negate(); return q.multiplyScalar(sg); };
  nu = Math.max(8, Math.round(nu * LEAN)); if (LEAN < 1) nv = Math.max(4, nv >> 1); top.grid(nu, nv, (u, v) => { const d = v * dmax, h = half(d), s = (u * 2 - 1) * h; return { p: P(s, d), n: n(s, d), occ: 0, wea: 0.8 * Math.exp(-d * 1.6) }; });
  // the edge: four thick layers of bark, each a little further back than the one above
  const L = 4; for (let k = 0; k < L; k++) edge.grid(nu, 2, (u, v) => { const s = (u * 2 - 1) * half(0), inn = 0.05 * k + 0.015 * v, p = P(s * (1 - inn / half(0)), inn); p.y = P(s, 0).y - thick * (k + v * 0.93) / L; const o = P(s, 0).sub(P(s, 0.3)).setY(0).normalize(); return { p, n: o.clone().add(V(0, 0.15 - 0.3 * v, 0)).normalize(), occ: 0.1 + 0.5 * v }; });
  // below: boards, following the roof
  under.grid(nu, 6, (u, v) => { const d = 0.2 + v * (deep - 0.2), s = (u * 2 - 1) * half(d), p = P(s, d); p.y -= thick * lerpv(1, dUnder / thick, v); return { p, n: n(s, d, -1), occ: 0.2 + 0.4 * v }; });
}
let LEAN = 1;
const lerpv = (a, b, t) => a + (b - a) * t;
const curve = (rise, dmax, k) => d => rise * ((1 - k) * d / dmax + k * (d / dmax) ** 2);

/** mats: { timber, dark, bark, edge, plaster, paper, stone, floor, gold, lapis }  o: { north: true opens the back } */
export function buildDojoHall(K, mats, o = {}) {
  LEAN = o.q === 0 ? 0.4 : 1; const q = o.q ?? 2, fine = q > 0;
  const G = { timber: [], dark: [], top: [], edge: [], under: [], plaster: [], paper: [], back: [], stone: [], floor: [], gold: [], rafters: [] }, grp = new THREE.Group();
  const post = (h, r) => lathe([[r, 0, 0.2], [r, h * 0.5], [r * 0.93, h]], 14, { wea: 0 });
  // ---- footing, floor, veranda, steps
  G.stone.push(place(box(35, 0.34, 25, { occBottom: 0.4 }), [0, 0, 0]));
  for (const x of [-VX, ...X, VX]) for (const z of [-VZ, ...Z, VZ]) { G.stone.push(place(cyl(0.34, 0.42, 0.3, 10), [x, 0.3, z])); G.dark.push(place(cyl(0.16, 0.16, F - 0.5, 8), [x, 0.5, z])); }
  G.floor.push(place(box(26.2, 0.12, 16.2), [0, F - 0.12, 0]));
  for (let i = 0; i < 118; i++) { const x = -17.6 + i * 0.3; for (const s of [-1, 1]) G.dark.push(place(box(0.285, 0.08, 4.2), [x + 0.15, F - 0.16, s * 10.15])); }              // boards run out to the edge
  for (const s of [-1, 1]) for (let i = 0; i < 54; i++) G.dark.push(place(box(4.6, 0.08, 0.285), [s * 15.35, F - 0.16, -7.95 + i * 0.3]));
  for (const s of [-1, 1]) G.dark.push(place(box(35.2, 0.05, 4.1), [0, F - 0.19, s * 10.12]), place(box(4.5, 0.05, 16.4), [s * 15.32, F - 0.19, 0]));              // no light falls through the joints
  for (const s of [-1, 1]) { G.timber.push(place(box(35.6, 0.24, 0.18), [0, F - 0.40, s * 12.1]), place(box(0.18, 0.24, 24), [s * 17.5, F - 0.40, 0])); }
  for (let k = 0; k < STEPS.n; k++) for (const s of [-1, 1]) { const y = STEPS.y0 + (F - STEPS.y0) * (k + 1) / (STEPS.n + 1), z = STEPS.out - (k + 0.5) * STEPS.run / STEPS.n; G.timber.push(place(box(6.2, 0.12, 0.44), [0, y - 0.12, s * z]), place(box(6.0, 0.14, 0.05), [0, y - 0.24, s * (z - 0.1)])); }
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const L = Math.hypot(STEPS.run, F), g = box(0.14, 0.34, L); G.dark.push(place(g, [e * 3.17, STEPS.y0 + (F - STEPS.y0) / 2 - 0.34, s * (STEPS.out - STEPS.run / 2)], [s * Math.atan2(F - STEPS.y0, STEPS.run), 0, 0])); }
  // rail of the veranda, open at the steps
  for (const s of [-1, 1]) for (const y of [0.42, 0.78]) { if (!(o.north && s < 0)) for (const e of [-1, 1]) G.timber.push(place(box(14.2, 0.09, 0.09), [e * 10.4, F - 0.08 + y, s * 12.0])); G.timber.push(place(box(0.09, 0.09, 24), [s * 17.4, F - 0.08 + y, 0])); }
  for (const s of [-1, 1]) { if (!(o.north && s < 0)) for (let x = 3.35; x <= 17.5; x += 1.75) for (const e of [-1, 1]) G.timber.push(place(box(0.1, 0.86, 0.1), [e * x, F - 0.08, s * 12.0])); for (let z = -10.5; z < 12; z += 1.75) G.timber.push(place(box(0.1, 0.86, 0.1), [s * 17.4, F - 0.08, z])); }
  // ---- posts of the veranda, posts of the hall, beams, brackets
  const vy = F + 3.75;
  for (const x of [-VX, ...X, VX]) for (const s of [-1, 1]) { if (o.north && s < 0) continue; G.timber.push(place(post(vy - F, 0.17), [x, F, s * VZ])); G.dark.push(place(box(1.15, 0.16, 0.24), [x, vy - 0.16, s * VZ]), place(box(0.62, 0.14, 0.24), [x, vy - 0.3, s * VZ])); }
  for (const z of Z) for (const s of [-1, 1]) { G.timber.push(place(post(vy - F, 0.17), [s * VX, F, z])); G.dark.push(place(box(0.24, 0.16, 1.15), [s * VX, vy - 0.16, z])); }
  for (const s of [-1, 1]) { G.timber.push(place(box(0.24, 0.30, VZ * 2 + 1.2), [s * VX, vy, 0])); if (o.north && s < 0) continue; G.timber.push(place(box(VX * 2 + 1.2, 0.30, 0.24), [0, vy, s * VZ]), place(box(VX * 2, 0.16, 0.13), [0, vy - 0.78, s * VZ])); }
  for (const x of X) for (const z of Z) { if (Math.abs(x) < 7 && (Math.abs(z) < 7 || (o.north && z < 0))) continue; G.timber.push(place(post(UP - F, 0.25), [x, F, z])); }                                      // the four inner posts are left out: one clear room
  for (const s of [-1, 1]) for (const [y, h, t] of [[F + DOOR, 0.36, 0.36], [F + DOOR + 1.05, 0.2, 0.3], [UP - 2.2, 0.24, 0.32], [UP - 0.42, 0.42, 0.42]]) { if (!(o.north && s < 0 && y < UP - 1)) G.timber.push(place(box(26.4, h, t), [0, y, s * 8])); else for (const e of [-1, 1]) G.timber.push(place(box(5.4, h, t), [e * 10.4, y, s * 8])); G.timber.push(place(box(t, h, 16.4), [s * 13, y, 0])); }
  for (const x of X) for (const s of [-1, 1]) for (const [w, h, y, dz] of [[0.62, 0.2, 0, 0], [0.26, 0.22, 0.2, 0.55], [0.5, 0.2, 0.42, 0.9], [0.26, 0.22, 0.62, 1.1]]) { G.dark.push(place(box(w, h, 0.62 + dz * 2), [x, UP + y, s * 8]), place(box(0.62 + dz * 2, h, w), [x, UP + y, s * 8])); }
  for (const z of [-2.7, 2.7]) for (const s of [-1, 1]) G.dark.push(place(box(0.95, 0.22, 0.26), [s * 13.45, UP + 0.2, z]), place(box(0.26, 0.2, 0.3), [s * 13.3, UP, z]), place(box(0.26, 0.2, 0.3), [s * 13.7, UP + 0.42, z]), place(box(1.3, 0.22, 0.26), [s * 13.62, UP + 0.62, z]));      // they carry the eave outside; none hangs into the room
  // ---- walls: white plaster above, paper screens in the bays, the middle three of the front open
  const lattice = (x, z, w, h, y, ry, nx, ny, frame = 0.1, sheet = 'paper') => { const L = []; for (let i = 1; i < nx; i++) L.push(place(box(0.032, h, 0.05), [-w / 2 + i * w / nx, 0, 0])); for (let j = 1; j < ny; j++) L.push(place(box(w, 0.032, 0.05), [0, j * h / ny, 0])); for (const e of [-1, 1]) L.push(place(box(frame, h, 0.09), [e * (w / 2 - frame / 2), 0, 0])); L.push(place(box(w, frame, 0.09), [0, 0, 0]), place(box(w, frame, 0.09), [0, h - frame, 0])); const g = merge(L); G.dark.push(place(g.clone(), [x, y, z], ry)); G[sheet].push(place(box(w - 0.05, h - 0.05, 0.02), [x, y + 0.02, z], ry)); };
  const bay = (x, z, ry, open, sheet) => { for (const e of [-1.24, 1.24]) { const c = Math.cos(ry), s = Math.sin(ry); if (!open) lattice(x + e * c, z - e * s, 2.36, DOOR - 0.5, F + 0.42, ry, 4, 9, 0.1, sheet); } if (!open) G.dark.push(place(box(4.9, 0.42, 0.12), [x, F, z], ry), place(box(0.16, DOOR - 0.4, 0.12), [x, F + 0.42, z], ry)); };
  X.slice(0, 5).forEach((x, i) => { const c = x + 2.6, mid = i > 0 && i < 4; bay(c, 8, 0, mid); bay(c, -8, 0, mid && !!o.north, mid ? 'back' : 'paper'); });
  for (const s of [-1, 1]) for (const z of [-5.35, 0, 5.35]) bay(s * 13, z, Math.PI / 2, false);
  for (const s of [-1, 1]) for (const [y, h] of [[F + DOOR + 0.36, 0.7], [F + DOOR + 1.2, 1.9]]) if (!(o.north && s < 0)) { G.plaster.push(place(box(25.8, h, 0.16), [0, y, s * 8])); } 
  for (const s of [-1, 1]) for (const [y, h] of [[F + DOOR + 0.36, 0.7], [F + DOOR + 1.2, 1.9]]) G.plaster.push(place(box(0.16, h, 15.8), [s * 13, y, 0]));
  if (o.north) for (const e of [-1, 1]) G.plaster.push(place(box(5.2, 2.9, 0.16), [e * 10.4, F + DOOR + 0.36, -8]));
  for (const s of [-1, 1]) X.slice(0, 5).forEach(x => { const c = x + 2.6; if (!(o.north && s < 0 && Math.abs(c) < 7)) lattice(c, s * 8.02, 4.5, 1.5, UP - 1.95, 0, 14, 3, 0.08); });
  for (const s of [-1, 1]) for (const z of [-5.35, 0, 5.35]) lattice(s * 13.02, z, 4.6, 1.5, UP - 1.95, Math.PI / 2, 14, 3, 0.08);
  // ---- the lower roof: four slopes from the eave up to the wall
  const top = new MeshBuilder(), edge = new MeshBuilder(), under = new MeshBuilder();
  const roof = (a, b, y0, dmax, h, lift, corner) => { const Y = (s, d, hl) => { const u = Math.abs(s) / Math.max(0.01, hl - d); return y0 + h(d) + lift * Math.pow(Math.max(0, (Math.min(1, u) - 0.45) / 0.55), 2.2) * Math.pow(Math.max(0, 1 - d / corner), 1.6); };
    return [[a, (s, d) => V(s, Y(s, d, a), b - d)], [a, (s, d) => V(-s, Y(s, d, a), -b + d)], [b, (s, d) => V(a - d, Y(s, d, b), -s)], [b, (s, d) => V(-a + d, Y(s, d, b), s)]]; };
  const la = 19.0, lb = 14.0, ly = vy + 0.62, ld = 6.1, lh = curve(2.75, ld, 0.35), low = roof(la, lb, ly, ld, lh, 0.55, 4.5);
  low.forEach(([hl, P], i) => { if (!(o.north && i === 1)) slope(top, edge, under, { P, half: d => hl - d, dmax: ld, deep: 3.6, thick: 0.40 }); });
  // ---- the upper roof: hipped to dg, then gabled
  const ua = 17.2, ub = 12.2, uy = UP + 1.15, H = 8.6, uh = curve(H, ub, 0.36), dg = 6.4, gx = ua - dg, over = 1.3, upp = roof(ua, ub, uy, ub, uh, 0.75, 5);
  upp.forEach(([hl, P], i) => {
    if (i < 2) { slope(top, edge, under, { P, half: d => hl - d, dmax: dg, deep: 5.0, thick: 0.52, nu: 64 }); const Q = (s, d) => P(s, d); top.grid(fine ? 40 : 14, fine ? 16 : 6, (u, v) => { const d = dg - 0.02 + v * (ub - 0.95 - dg), s = (u * 2 - 1) * (gx + over), q = V(P(0, d).x, uy + uh(d), P(0, d).z); q.x = i ? -s : s; const m = (uh(Math.min(ub, d + 0.02)) - uh(d - 0.02)) / 0.04; void Q; return { p: q, n: V(0, 1, (i ? -1 : 1) * m).normalize(), occ: 0, wea: 0.5 * smooth(ub - 1.6, ub, d) }; }); }
    else slope(top, edge, under, { P, half: d => hl - d, dmax: dg, deep: 5.0, thick: 0.52, nu: 48 });
  });
  const ridgeY = uy + H;
  // the gables: a white field in shade, a lattice, curved barge boards, a pendant
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 14; i++) { const d = dg - 0.3 + (ub - dg + 0.3) * i / 14; pts.push([ub - d, uy + uh(d)]); }
    const sh = new THREE.Shape(); sh.moveTo(-pts[0][0], pts[0][1] - 0.3); for (const [z, y] of pts) sh.lineTo(-z, y - 0.45); for (const [z, y] of [...pts].reverse()) sh.lineTo(z, y - 0.45); sh.lineTo(pts[0][0], pts[0][1] - 0.3);
    const f = new THREE.ShapeGeometry(sh); f.rotateY(s * Math.PI / 2); f.translate(s * gx, 0, 0); G.dark.push(prep(f, 0.3));
    for (let z = -5; z <= 5.01; z += 0.5) { const y1 = uy + uh(ub - Math.abs(z)) - 0.7, y0 = uy + uh(dg) - 0.1; if (y1 > y0 + 0.2) G.timber.push(place(box(0.09, y1 - y0, 0.09), [s * (gx + 0.08), y0, z])); }
    for (const e of [-1, 1]) { const p = []; for (let i = 0; i <= 16; i++) { const d = dg - 0.55 + (ub - dg + 0.55) * i / 16; p.push(V(s * (gx + over), uy + uh(d) - 0.24, e * (ub - d))); } for (const [w, dy, k] of [[0.26, 0, 'edge2'], [0.16, -0.36, 'timber']]) { const q = p.map(a => a.clone().add(V(-s * (k === 'timber' ? 0.12 : 0), dy, 0))); (k === 'timber' ? G.timber : G.edge).push(taperedTube(q, w, w, 6)); } }
    G.gold.push(place(prep(new THREE.OctahedronGeometry(0.42)), [s * (gx + over + 0.02), ridgeY - 1.0, 0], 0, [0.25, 1.5, 0.8]));
  }
  // ridge: a boxed crest; above its middle the raised vent through which the light comes down
  for (const s of [-1, 1]) { G.edge.push(place(box(6.6, 0.75, 0.85), [s * 8.8, ridgeY - 0.22, 0])); G.dark.push(place(box(6.9, 0.16, 1.15), [s * 8.75, ridgeY + 0.52, 0])); G.gold.push(place(cyl(0.34, 0.34, 0.12, 20).rotateZ(Math.PI / 2), [s * 12.12 + 0.06, ridgeY + 0.18, 0])); }
  const vw = 5.4; for (let i = 0; i <= 14; i++) for (const s of [-1, 1]) G.timber.push(place(box(0.13, 1.5, 0.13), [-vw + i * vw / 7, ridgeY - 0.75, s * 1.15]));
  for (const s of [-1, 1]) for (const y of [0.05, 0.42]) G.timber.push(place(box(vw * 2, 0.07, 0.07), [0, ridgeY + y, s * 1.17]));
  // the little roof over the vent is open in its middle: there the light comes in
  const lip = d => ridgeY + 0.72 + 1.25 * ((0.75 * d / 2.3) + 0.25 * (d / 2.3) ** 2);
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) { slope(top, edge, under, { P: (q, d) => V(s * q + e * 4.0, lip(d), s * (2.3 - d)), half: () => 2.4, dmax: 2.3, deep: 2.2, thick: 0.2, nu: 10, nv: 6, dUnder: 0.16 }); for (const x of [1.62, 6.38]) G.edge.push(taperedTube([0, 0.8, 1.6, 2.3].map(d => V(e * x, lip(d) - 0.08, s * (2.3 - d))), 0.13, 0.13, 4)); }
    G.edge.push(place(box(5.4, 0.34, 0.42), [e * 4.2, ridgeY + 1.86, 0]));
  }
  // ---- rafters, in two ranks under each eave; inside, the rafters that climb to the light
  const raf = (P, half, y, d1, step, t) => { for (let s = -half + 0.35; s < half - 0.3; s += step * (fine ? 1 : 2)) { const dd = Math.min(d1, half - Math.abs(s) - 0.05); if (dd < 0.7) continue; const a = P(s, 0.32), b = P(s, dd); a.y -= y; b.y -= y; G.rafters.push(taperedTube([a, b], t, t, 4)); } };
  low.forEach(([hl, P], i) => { if (!(o.north && i === 1)) raf(P, hl, 0.52, 5.6, 0.42, 0.085); }); for (const [hl, P] of upp) raf(P, hl, 0.66, 4.6, 0.46, 0.10);
  if (o.inside) {
    const inb = new MeshBuilder();
    for (const s of [-1, 1]) {
      for (let x = -12.6; x <= 12.7; x += fine ? 0.84 : 1.68) { const p = [], d1 = Math.abs(x) > gx - 0.2 ? ua - Math.abs(x) - 0.2 : ub - 1.2; if (d1 < 4.4) continue; for (let i = 0; i <= 9; i++) { const d = 4.0 + (d1 - 4.0) * i / 9; p.push(V(x, uy + uh(d) - 0.75, s * (ub - d))); } G.rafters.push(taperedTube(p, 0.085, 0.085, 4)); }
      inb.grid(fine ? 30 : 12, fine ? 10 : 5, (u, v) => { const d = 3.8 + (ub - 1.1 - 3.8) * v, m = (uh(d + 0.02) - uh(d - 0.02)) / 0.04; return { p: V((u * 2 - 1) * (d < dg ? Math.min(13.1, ua - d - 0.15) : gx - 0.1), uy + uh(d) - 0.62, s * (ub - d)), n: V(0, -1, -s * m).normalize(), occ: 0.1 }; });
      for (const d of [6.4, 9.0]) G.timber.push(place(box(d < dg ? 21.4 : 21, 0.34, 0.3), [0, uy + uh(d) - 1.12, s * (ub - d)]));
      inb.grid(fine ? 24 : 10, fine ? 6 : 3, (u, v) => { const d = 4.1 + (dg - 4.1) * v, m = (uh(d + 0.02) - uh(d - 0.02)) / 0.04; return { p: V(s * (ua - d - 0.1), uy + uh(d) - 0.62, (u * 2 - 1) * (ub - d)), n: V(-s * m, -1, 0).normalize(), occ: 0.1 }; });
      { const sh = new THREE.Shape(); sh.moveTo(-(ub - dg), uy + uh(dg) - 0.7); for (let i = 0; i <= 10; i++) { const d = dg + (ub - dg) * i / 10; sh.lineTo(-(ub - d), uy + uh(d) - 0.7); } for (let i = 10; i >= 0; i--) { const d = dg + (ub - dg) * i / 10; sh.lineTo(ub - d, uy + uh(d) - 0.7); } const f = new THREE.ShapeGeometry(sh); f.rotateY(-s * Math.PI / 2); f.translate(s * (gx - 0.15), 0, 0); G.dark.push(prep(f, 0.3)); }
      G.plaster.push(place(box(0.1, 1.9, 15.6), [s * 12.95, UP + 0.3, 0]));
    }
    G.under.push(fixWinding(inb.build()));
    for (const x of X) { if (Math.abs(x) > 10) { G.timber.push(place(box(0.42, 0.62, 16), [x, UP - 0.3, 0])); continue; } const a = Math.abs(x) < 3; G.timber.push(place(box(0.42, 0.62, 16), [x, UP - 0.3, 0])); if (!a || true) { const y1 = uy + uh(9.0) - 1.1; for (const z of [-3.2, 3.2]) G.timber.push(place(box(0.3, y1 - UP - 0.3, 0.3), [x, UP + 0.3, z])); G.timber.push(place(box(0.34, 0.46, 7.4), [x, y1 - 0.3, 0])); } }
  }
  G.top.push(fixWinding(top.build())); G.edge.push(fixWinding(edge.build())); G.under.push(fixWinding(under.build()));
  const add = (k, mat, cast = true) => { const g = merge(G[k]); if (!g) return null; const m = K.mesh(g, mat, { name: 'hall-' + k, cast }); grp.add(m); return m; };
  add('timber', mats.timber); add('dark', mats.dark); add('top', mats.bark); add('edge', mats.edge); add('under', mats.under); add('plaster', mats.plaster); add('stone', mats.stone); add('gold', mats.gold); add('rafters', mats.timber);
  add('back', mats.back, false); const paper = add('paper', mats.paper, false), floor = add('floor', mats.floor);
  return { object: grp, paper, floor, F, ridgeY, UP, DOOR, VX, VZ, X, Z, uh, uy, ub };
}
