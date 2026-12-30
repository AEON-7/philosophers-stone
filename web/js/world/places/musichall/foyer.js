// THE FOYER: a high vaulted room of pearl and lapis south of the hall.  Three doors lead away from it; the fourth, tall and open, shows the tent of strings.
import { THREE, createMason, sparks } from '../common.js';
import { V, TAU, mesh, instanced, basis, starGeometry, surface } from '../mystics-tools.js';
import { MeshBuilder, Profile, lathe, merge, box, cyl, place, prep, sweepLine, fixWinding } from '../../../core/geo.js';
import { FOYER, TOP, RO, YS } from './plan.js';
import { veins } from './tune.js';

export const GATES = { home: [0, TOP, FOYER.z1 - 0.36], library: [-(FOYER.hw - 0.36), TOP, 23.7], dojo: [FOYER.hw - 0.36, TOP, 23.7] };
export const MONO = { x: -2.62, z: 27.0, h: 0.86, len: 1.5 }, BENCH = { x: 2.72, z: 26.9 };

export function buildFoyer(engine, st, put, walk, occluders, q, H) {
  const { L, F } = st, S = FOYER, len = S.z1 - S.z0, mid = (S.z0 + S.z1) / 2, W = S.hw + S.t, U = o => ({ ...o, bump: 0.98 });            // stones of its own, so that its lamps cost nothing in the hall
  const pearl = L.get('pearl', U({ vein: 0.7, roughness: 0.4 })), trim = L.get('alabaster', U({ vein: 0.3 })), lapis = veins(L.get('lapis', U({ scale: 1.7, roughness: 0.34 }))), gold = L.get('gold', U({})), black = L.get('ink', U({ roughness: 0.14 })), cedar = L.get('cedar', U({})); pearl.shadowSide = THREE.DoubleSide;
  // ---- floor: black, a pearl road down the middle, gold between
  put(mesh(place(box(2 * S.hw, 0.02, S.z1 - 19.05), [0, TOP - 0.014, (S.z1 + 19.05) / 2]), black, { cast: false }));
  put(mesh(place(box(1.9, 0.02, S.z1 - 19.6), [0, TOP - 0.010, (S.z1 + 19.6) / 2]), L.get('pearlfloor', U({ vein: 0.6 })), { cast: false }));
  { const g = []; for (const x of [-1.02, 1.02]) g.push(place(box(0.05, 0.02, S.z1 - 19.5), [x, TOP - 0.009, (S.z1 + 19.5) / 2])); for (const z of [23.7]) for (const s of [-1, 1]) g.push(place(box(S.hw - 1.05, 0.02, 0.05), [s * (S.hw + 1.05) / 2, TOP - 0.009, z - 1.2]), place(box(S.hw - 1.05, 0.02, 0.05), [s * (S.hw + 1.05) / 2, TOP - 0.009, z + 1.2])); put(mesh(merge(g), gold, { cast: false })); }

  // ---- the shell: two walls, a south wall with a round window, the roof
  const H1 = YS + 0.25; put(mesh(merge([-1, 1].map(s => place(box(2 * S.t, H1 + 14, len + 0.25), [s * W, -14, mid - 0.1]))), pearl));
  { const s = new THREE.Shape(); s.moveTo(-W - S.t, -14); s.lineTo(W + S.t, -14); s.lineTo(W + S.t, H1); s.lineTo(-W - S.t, H1); s.closePath(); const h = new THREE.Path(); h.absarc(0, TOP + 5.75, 0.95, 0, TAU, true); s.holes.push(h);
    put(mesh(place(prep(new THREE.ExtrudeGeometry(s, { depth: 2 * S.t, bevelEnabled: false, curveSegments: q ? 24 : 12 })), [0, 0, S.z1]), pearl));
    const ring = z => place(prep(new THREE.TorusGeometry(1.0, 0.07, q ? 8 : 5, q ? 48 : 24)), [0, TOP + 5.75, z]), bars = []; for (let i = 0; i < 4; i++) { const b = prep(new THREE.BoxGeometry(1.94, 0.035, 0.05)); b.rotateZ(i * Math.PI / 4); bars.push(place(b, [0, TOP + 5.75, S.z1 + S.t])); } put(mesh(merge([ring(S.z1 + 0.01), ring(S.z1 + 2 * S.t - 0.01), ...bars]), gold)); }
  put(mesh(place(box(2 * (W + S.t) + 0.5, 0.28, len + 1.0), [0, H1, mid + 0.2]), trim));
  put(mesh(merge([...[-1, 1].map(s => place(box(0.22, 0.34, len + 0.9), [s * (W + S.t + 0.08), H1 - 0.34, mid + 0.15])), place(box(2 * (W + S.t) + 0.38, 0.34, 0.22), [0, H1 - 0.34, S.z1 + 2 * S.t + 0.08])]), trim));

  // what hides a name from the terrace: the two walls and the south end
  for (const s of [-1, 1]) occluders.push({ type: 'seg', x1: s * W, z1: S.z0 + 0.2, x2: s * W, z2: S.z1 + S.t, t: S.t, y0: 0, y1: H1 });
  occluders.push({ type: 'seg', x1: -W, z1: S.z1 + S.t, x2: W, z2: S.z1 + S.t, t: S.t, y0: 0, y1: H1 });

  // ---- the vault: lapis, ribs of cedar and pearl, stars between them
  const R = S.hw, sp = S.spring, mb = new MeshBuilder(), at = (u, z, r = R) => V(-Math.cos(u * Math.PI) * r, sp + Math.sin(u * Math.PI) * r, z); surface(mb, q ? 36 : 18, 2, (u, v) => at(u, S.z0 - 0.3 + v * (len + 0.35)), { toward: V(0, sp, mid) }); put(mesh(fixWinding(mb.build()), L.get('lapis', U({ scale: 1.7, roughness: 0.4, side: 'double' })), { cast: false }));
  const PIL = [19.40, 21.75, 25.65, 28.35], rib = (z, w, d) => { const g = lathe([[R + 0.02, -w, 0.5, true], [R - d * 0.6, -w, 0.1, true], [R - d * 0.6, -w * 0.66, 0.2, true], [R - d, -w * 0.5, 0, true], [R - d, w * 0.5, 0, true], [R - d * 0.6, w * 0.66, 0.2, true], [R - d * 0.6, w, 0.1, true], [R + 0.02, w, 0.5, true]].reverse(), q ? 32 : 16, { a0: 0, a1: Math.PI }); g.rotateX(-Math.PI / 2); return place(fixWinding(g), [0, sp, z]); };
  put(mesh(merge(PIL.map(z => rib(z, 0.24, 0.17))), trim, { cast: false })); const small = []; for (let i = 0; i < PIL.length - 1; i++) { const n = i === 1 ? 4 : 2; for (let k = 1; k < n; k++) small.push(PIL[i] + (PIL[i + 1] - PIL[i]) * k / n); } put(mesh(merge(small.map(z => rib(z, 0.085, 0.09))), cedar, { cast: false }));
  const beams = []; for (const u of [1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6]) { const p = at(u, mid), a = Math.PI / 2 - u * Math.PI, b = prep(new THREE.BoxGeometry(0.13, 0.11, len + 0.2)); b.rotateZ(a); beams.push(place(b, [p.x * 0.985, sp + (p.y - sp) * 0.985, mid])); } put(mesh(merge(beams), cedar, { cast: false }));
  const stars = [], zs = [...PIL, ...small].sort((a, b) => a - b); for (let i = 0; i < zs.length - 1; i++) for (let k = 0; k < 6; k++) { const u = (k + 0.5) / 6, p = at(u, (zs[i] + zs[i + 1]) / 2, R - 0.012), n = V(Math.cos(u * Math.PI), -Math.sin(u * Math.PI), 0), x = V(0, 0, 1); stars.push(basis(x, n, x.clone().cross(n), p, 0.24)); } put(instanced(starGeometry(8, 0.44, 0.16), gold, stars, { cast: false }));

  // ---- the walls within: a dado, pilasters with gold heads, a moulding at the spring, panels of lapis in gold
  const cor = [[0, 0, 0.3, true], [0.05, 0, 0.1, true], [0.05, 0.10, 0.1, true], [0.12, 0.18, 0.35, false], [0.22, 0.24, 0.1, true], [0.22, 0.36, 0, true], [0, 0.40, 0.3, true]], side = (pr, y) => [-1, 1].map(s => { const g = sweepLine(pr, len + 0.3); g.rotateY(-s * Math.PI / 2); return place(g, [s * S.hw, y, mid]); });
  put(mesh(merge([...side(cor, sp - 0.40), ...[-1, 1].flatMap(s => PIL.flatMap(z => [place(box(0.16, 0.34, 0.62), [s * (S.hw - 0.08), TOP, z]), place(box(0.11, sp - TOP - 1.0, 0.46), [s * (S.hw - 0.055), TOP + 0.34, z]), place(box(0.17, 0.10, 0.60), [s * (S.hw - 0.085), sp - 0.5, z])]))]), trim));
  put(mesh(merge([-1, 1].flatMap(s => PIL.flatMap(z => [place(box(0.14, 0.18, 0.50), [s * (S.hw - 0.07), sp - 0.68, z]), place(box(0.125, 0.05, 0.50), [s * (S.hw - 0.063), TOP + 0.40, z]), ...[-0.12, 0, 0.12].map(d => place(box(0.02, sp - TOP - 1.35, 0.018), [s * (S.hw - 0.115), TOP + 0.52, z + d]))]))), gold));
  const pan = [], fr = [], dado = []; for (const s of [-1, 1]) for (const [a, b] of [[PIL[0], PIL[1]], [PIL[2], PIL[3]]]) { const z = (a + b) / 2, w = b - a - 0.78, x = s * S.hw, y0 = TOP + 1.05, h = sp - TOP - 1.05 - 0.75; pan.push(place(box(0.03, h, w), [x - s * 0.005, y0, z])); for (const d of [-1, 1]) fr.push(place(box(0.06, h + 0.10, 0.05), [x - s * 0.01, y0 - 0.05, z + d * (w / 2 + 0.02)])); for (const y of [y0 - 0.05, y0 + h]) fr.push(place(box(0.06, 0.05, w + 0.09), [x - s * 0.01, y, z])); dado.push(place(box(0.10, 0.80, w + 0.1), [x - s * 0.02, TOP, z]), place(box(0.14, 0.08, w + 0.16), [x - s * 0.02, TOP + 0.80, z])); }
  put(mesh(merge(pan), lapis), mesh(merge(fr), gold), mesh(merge(dado), black));

  // ---- the three gates
  const group = new THREE.Group(); put(group); const m = createMason({ parent: group, walk, occluders, mat: trim }); m.gateway(GATES.home, [0, -1], { F, h: 3.3, hue: 0.60 }); m.gateway(GATES.library, [1, 0], { F, h: 3.1, hue: 0.96 }); m.gateway(GATES.dojo, [-1, 0], { F, h: 3.1, hue: 0.62 });

  { // what the hand finds on them: a gold round moulding along each arch, a narrow line outside it, feet and springing stones, a star in each upper corner
    const go = [], tr = [], st2 = []; for (const [at0, ry, h] of [[GATES.home, Math.PI, 3.3], [GATES.library, Math.PI / 2, 3.1], [GATES.dojo, -Math.PI / 2, 3.1]]) {
      const w = 2.2, ys = h - w / 2, f = 0.355, put2 = (list, g) => { g.rotateY(ry); g.translate(...at0); list.push(g); }, ring = (r, t) => { const g = prep(new THREE.TorusGeometry(r, t, q ? 8 : 5, q ? 36 : 18, Math.PI)); g.translate(0, ys, f); return g; };
      put2(go, ring(w / 2 + 0.075, 0.028)); put2(go, ring(w / 2 + 0.20, 0.011)); for (const x of [-1, 1]) { const leg = (o, t) => { const g = prep(new THREE.CylinderGeometry(t, t, ys - 0.40, q ? 8 : 5, 1, true)); g.translate(x * (w / 2 + o), 0.40 + (ys - 0.40) / 2, f); return g; }; put2(go, leg(0.075, 0.028)); put2(go, leg(0.20, 0.011));
        put2(tr, place(box(0.46, 0.40, 0.80), [x * (w / 2 + 0.215), 0, 0])); put2(go, place(box(0.47, 0.03, 0.81), [x * (w / 2 + 0.215), 0.40, 0]));
        const n = V(0, 0, 1), m = basis(V(1, 0, 0), n, V(0, -1, 0), V(x * (w / 2 + 0.10), h + 0.10, f), 0.17); const g = starGeometry(8, 0.44, 0.16); g.applyMatrix4(m); put2(st2, g); }
      put2(go, place(box(2.2 + 0.84, 0.035, 0.03), [0, h + 0.36, f])); }
    put(mesh(merge(go), gold), mesh(merge(tr), trim), mesh(merge(st2), gold, { cast: false })); }

  // ---- the tall door to the hall, from both sides
  put(mesh(merge([[1.48, 1], [-1.48, 1]].map(([x]) => place(box(0.34, 5.1, 1.16), [x, TOP, 18.64])).concat([place(box(3.62, 0.40, 1.22), [0, TOP + 5.08, 18.64]), place(box(3.9, 0.14, 1.36), [0, TOP + 5.48, 18.64])])), trim));
  put(mesh(merge([-1, 1].flatMap(s => [18.05, 19.23].map(z => place(box(0.04, 5.0, 0.04), [s * 1.33, TOP + 0.05, z]))).concat([18.05, 19.23].map(z => place(box(2.7, 0.04, 0.04), [0, TOP + 5.06, z])))), gold));

  // ---- the monochord: one string on a long box of cedar, with a bridge at the half
  const M = MONO; put(mesh(merge([place(box(0.44, 0.10, 1.10), [M.x, TOP, M.z]), place(box(0.34, M.h - 0.32, 0.98), [M.x, TOP + 0.10, M.z]), place(box(0.44, 0.06, 1.12), [M.x, TOP + M.h - 0.22, M.z])]), trim)); const top = TOP + M.h; put(mesh(merge([place(box(0.26, 0.16, M.len), [M.x, top - 0.16, M.z]), ...[-1, 1].map(s => place(box(0.22, 0.05, 0.03), [M.x, top, M.z + s * (M.len / 2 - 0.08)]))]), L.get('cedar', U({ color: 0x8c6238, roughness: 0.32 }))));
  { const g = [prep(new THREE.CylinderGeometry(0.0028, 0.0028, M.len - 0.10, 6).rotateX(Math.PI / 2))]; place(g[0], [M.x, top + 0.053, M.z]); g.push(place(prep(new THREE.CylinderGeometry(0.004, 0.035, 0.05, 4)), [M.x, top + 0.026, M.z])); for (const s of [-1, 1]) g.push(place(cyl(0.012, 0.014, 0.075, 8), [M.x, top, M.z + s * (M.len / 2 - 0.035)])); for (let i = 1; i < 12; i++) g.push(place(box(i === 6 ? 0.10 : 0.05, 0.003, 0.005), [M.x + 0.07, top, M.z + (i / 12 - 0.5) * (M.len - 0.16)])); put(mesh(merge(g), gold)); }
  walk.box({ x: M.x, z: M.z, w: 0.46, d: M.len + 0.02, y0: TOP - 1, y1: top + 0.1, name: 'monochord' });
  // ---- a bench to sit on, and two standing lamps
  const B = BENCH; put(mesh(merge([place(box(0.52, 0.09, 1.9), [B.x, TOP + 0.37, B.z]), ...[-0.72, 0.72].map(z => place(box(0.40, 0.37, 0.22), [B.x, TOP, B.z + z]))]), trim), mesh(place(box(0.46, 0.05, 1.80), [B.x, TOP + 0.455, B.z]), L.get('cloth', U({ color: 0x23306e, roughness: 0.85 })))); walk.box({ x: B.x, z: B.z, w: 0.54, d: 1.92, y0: TOP - 1, y1: TOP + 0.55, name: 'bench' });
  const lamps = [[-2.75, 21.75 - 0.75], [2.75, 21.75 - 0.75]], pr = new Profile(0.17, 0, 3); pr.up(0.03).to(0.05, 0.10).torus(0.06, 0.025).to(0.02, 0.22).up(1.30).torus(0.07, 0.03).ovolo(0.10, 0.13).up(0.02).to(0.12, pr.y).to(0.10, pr.y - 0.06).to(0.0, pr.y - 0.08); const y1 = TOP + 1.70;
  put(instanced(lathe(pr, q ? 16 : 9), gold, lamps.map(([x, z]) => new THREE.Matrix4().setPosition(x, TOP, z)))); for (const [x, z] of lamps) walk.post({ x, z, r: 0.2, y0: TOP - 1, name: 'lamp' });
  const flames = sparks(engine, lamps.map(([x, z]) => ({ at: [x, y1 + 0.05, z], size: 1.1, color: H.lamps, k: 1.1 })), { halo: 0.24, heart: 0.12 }); put(flames); void RO; return { flames, lamps: lamps.map(([x, z]) => [x, y1 + 0.1, z]) };
}
