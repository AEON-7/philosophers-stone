// THE COAST the library stands on, in the coordinates of the quay (water at 0): the land with its red tables, the second library on its hill, the
// lighthouse and its causeway, the ship that waits.  The harbour half shows it all; the hall shows the same coast from the rim, in fewer pieces
// (far: true, which then also brings a simple quay, its palms and its lamps).
import { THREE } from '../common.js';
import { mulberry32, merge, place, prep, box, cyl, lathe, Profile, MeshBuilder, fixWinding } from '../library-parts.js';
import { V, UP, at, bins } from './make.js';
import { TAU, Q } from './plan.js';
import { strata, inlay } from './paint.js';

const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const h2 = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b; };
export const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3 + 3) * 0.17;
/** The land: a flat shore, a hill for the second library, tables of red rock behind it. */
export function land(x, z) {
  const coast = smooth(-150, -118, x + 14 * (fbm(z * 0.02, 1) - 0.5)) * smooth(206, 200, z), d = Math.hypot(x - 262, (z + 200) * 0.9), hill = 34 * smooth(120, 22, d + 26 * (fbm(x * 0.02, z * 0.02) - 0.5));
  const n = fbm(x * 0.0042 + 3.1, z * 0.0042 + 9.4), back = smooth(230, 460, x - z * 0.55 + 90 * (n - 0.5)) * smooth(-20, 190, x + 120 * (n - 0.5)), t = (n * 1.5 - 0.18) * back, mesa = 62 * smooth(0.16, 0.24, t) + 66 * smooth(0.40, 0.47, t) + 48 * smooth(0.66, 0.72, t);
  const gully = 1 - Math.abs(2 * fbm(x * 0.021 + 4, z * 0.021) - 1), cut = back * Math.min(1, mesa / 40);
  return -6 + (6 + Q - 0.15) * coast + (hill + mesa + 26 * cut * (gully * gully - 0.55) + 14 * back * (fbm(x * 0.055, z * 0.055) - 0.4)) * coast;
}

/** A date palm.  detail 2: a ringed trunk, fronds with a spine and leaflets that hang; 1: as seen across the quay; 0: a silhouette. */
export function palm(seed, h = 12, detail = 1) {
  const rnd = mulberry32(seed), trunk = [], fr = new MeshBuilder(), bend = (rnd() - 0.5) * 1.8, bz = (rnd() - 0.5) * 1.4, P0 = t => V(bend * t * t, h * t, bz * t * t), n = [4, 7, 26][detail], sides = [4, 7, 12][detail];
  for (let i = 0; i < n; i++) { const a = P0(i / n), b = P0((i + 1) / n), k = 1 - i / n, foot = 0.5 * Math.exp(-i / n * 14), wide = detail === 2 ? 0.035 : 0, g = new THREE.CylinderGeometry(0.17 + 0.05 * k + wide + foot * 0.3, 0.20 + 0.06 * k - wide * 0.4 + foot * 0.4, a.distanceTo(b) + 0.03, sides, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); trunk.push(g); }
  const top = P0(1); if (detail === 2) { const c = new THREE.SphereGeometry(0.42, 12, 8); c.scale(1, 1.3, 1); c.translate(top.x, top.y + 0.05, top.z); trunk.push(c); }
  const fronds = [14, 26, 30][detail], J = [5, 11, 26][detail];
  for (let k = 0; k < fronds; k++) {
    const kk = k * 26 / fronds, a = k * 2.399 + rnd() * 0.3, up = 1.15 - 1.75 * Math.pow(kk / 26, 0.9), L = 3.7 + rnd() * 1.1, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), P = t => top.clone().addScaledVector(d, L * t * (1 - 0.18 * t)).add(V(0, L * (up * t * 0.75 - 0.62 * t * t), 0));
    for (let j = 1; j < J; j++) for (const sd of [-1, 1]) {
      const t = j / J, half = detail === 2 ? 0.011 : 0.035 * 11 / J, p = P(t - half), q = P(t + half), w = (0.95 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)) + 0.12) * (detail === 2 ? 0.92 + rnd() * 0.16 : 1), m = P(t), N = V(0, 1, 0).addScaledVector(s, sd * 0.5).normalize();
      if (detail === 2) {                                                              // a narrow blade, folded once, its point hanging
        const mid = m.clone().addScaledVector(s, sd * w * 0.55).addScaledVector(d, 0.20).add(V(0, 0.02 * w, 0)), tip = m.clone().addScaledVector(s, sd * w).addScaledVector(d, 0.42).add(V(0, -0.36 * w, 0)), e = d.clone().multiplyScalar(0.034), N2 = V(0, 1, 0).addScaledVector(s, sd * 0.9).normalize();
        const i0 = fr.vv(p, N), i1 = fr.vv(q, N), i2 = fr.vv(mid.clone().add(e), N2), i3 = fr.vv(mid.clone().sub(e), N2), i4 = fr.vv(tip, N2); fr.tri(i0, i1, i2); fr.tri(i0, i2, i3); fr.tri(i3, i2, i4);
      } else { const tip = p.clone().addScaledVector(s, sd * w).addScaledVector(d, 0.45).add(V(0, -0.42 * w, 0)); fr.tri(fr.vv(p, N), fr.vv(q, N), fr.vv(tip, N)); }
    }
    if (detail) { const M = detail === 2 ? 9 : 4; for (let j = 0; j < M; j++) { const A = P(j / M), C = P((j + 1) / M), w0 = 0.075 * (1 - j / M) + 0.012, w1 = 0.075 * (1 - (j + 1) / M) + 0.012, lift = detail === 2 ? 0.03 : 0; for (const sd of [-1, 1]) { const N = V(0, 1, 0).addScaledVector(s, sd).normalize(); fr.quad(fr.vv(A.clone().add(V(0, lift, 0)), N), fr.vv(A.clone().addScaledVector(s, sd * w0), N), fr.vv(C.clone().addScaledVector(s, sd * w1), N), fr.vv(C.clone().add(V(0, lift, 0)), N)); } } }      // the spine
  }
  return { trunk: merge(trunk), fronds: fr.build() };
}
/** The hull of a small ship, bow toward -z: ribs from bow to stern, open above. */
export function hull(L = 15, W = 4.4, fine = true) {
  const mb = new MeshBuilder(), S = t => { const w = W / 2 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.03 + t * 0.92)), 0.62), sheer = 1.25 + 2.3 * Math.pow(Math.abs(t - 0.52) * 2, 3.2), keel = -0.8 + 1.5 * Math.pow(Math.abs(t - 0.5) * 2, 6); return { w, sheer, keel, z: (t - 0.5) * L }; }, nu = fine ? 40 : 16, nv = fine ? 18 : 8;
  const P = (u, v, off = 0) => { const s = S(u), a = (v - 0.5) * Math.PI, x = Math.sin(a) * (s.w + off) * Math.pow(Math.max(1e-4, Math.abs(Math.sin(a))), -0.25 * Math.abs(Math.cos(a))), y = s.keel + (s.sheer - s.keel) * Math.pow(1 - Math.cos(a), 1.35); return V(x, y, s.z); };
  for (const [off, flip] of [[0, 1], [-0.1, -1]]) mb.grid(nu, nv, (u, v) => { const e = 0.004, n = P(Math.min(1, u + e), v, off).sub(P(Math.max(0, u - e), v, off)).cross(P(u, Math.min(1, v + e), off).sub(P(u, Math.max(0, v - e), off))).normalize().multiplyScalar(flip); if (!Number.isFinite(n.x)) n.set(0, 1, 0); return { p: P(u, v, off), n, occ: flip < 0 ? 0.35 : 0 }; });
  const wale = []; for (const v of [0, 1]) { const pts = []; for (let i = 0; i <= 40; i++) pts.push(P(i / 40, v, 0.02)); wale.push(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), fine ? 60 : 16, 0.085, fine ? 6 : 4))); }
  const b = S(0), bow = new THREE.CatmullRomCurve3([V(0, 0.2, b.z + 0.3), V(0, 2.2, b.z - 0.15), V(0, 3.9, b.z - 0.5), V(0, 5.1, b.z - 0.25), V(0, 5.5, b.z + 0.35), V(0, 5.1, b.z + 0.7), V(0, 4.75, b.z + 0.5)]);
  const deck = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const s = S(i / 40); i ? deck.lineTo(s.w * 0.93, -s.z) : deck.moveTo(s.w * 0.93, -s.z); } for (let i = 40; i >= 0; i--) { const s = S(i / 40); deck.lineTo(-s.w * 0.93, -s.z); }
  return { shell: fixWinding(mb.build()), trim: merge([...wale, prep(new THREE.TubeGeometry(bow, fine ? 40 : 12, 0.13, fine ? 8 : 5))]), deck: prep(new THREE.ShapeGeometry(deck).rotateX(-Math.PI / 2).translate(0, 0.62, 0)) };
}
export const sail = () => { const mb = new MeshBuilder(); mb.grid(16, 12, (u, v) => { const b = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.1)), e = Math.cos(Math.PI * u) * 1.2; return { p: V((u - 0.5) * 7.4, 4 + v * 6.6, -1.3 * b), n: V(e * 0.3, 0, 1).normalize() }; }); return mb.build(); };
/** A column for the middle distance: a smooth shaft (flutes break up into sparks from here), a gilt bell for a capital. */
export function farColumn(h, d, seg = 18) {
  const r = d / 2, res = seg > 12 ? 3 : 1, p = new Profile(r * 1.4, 0, res); p.up(d * 0.14).torus(d * 0.16, d * 0.05).to(r * 1.08, p.y).cavetto(d * 0.08, -r * 0.08).to(r, h * 0.33).to(r * 0.85, h - d * 1.15);
  const c = new Profile(r * 0.85, h - d * 1.15, res); c.torus(d * 0.07, d * 0.03).to(r * 0.92, c.y).cavetto(d * 0.55, r * 0.45).torus(d * 0.10, d * 0.04).to(r * 1.5, c.y).up(d * 0.12).to(0, h);
  return { shaft: lathe(p, seg), cap: lathe(c, seg) };
}

/** Where the palms stand on the quay and along the shore. */
export function palmSpots() {
  const rnd = mulberry32(11), l = [], clear = (x, z) => { const o = ((x - 88) * 416 + (z - 216) * 174) / 451; return z > -90 && Math.abs(o) < 7 ? x + Math.sign(o || 1) * (8 - Math.abs(o)) * 1.1 : x; }, spot = (x, z, s) => l.push({ kind: Math.floor(rnd() * 3), x: x = Math.abs(z - 145) < 9 && x > 122 && x < 150 ? 152 : clear(x, z), z, y: Math.max(0, land(x, z)) - 0.1, ry: rnd() * TAU, s });
  for (let i = 0; i < 34; i++) { const s = i % 2 ? 1 : -1; spot(s * (30 + rnd() * 96), 116 + rnd() * 76, 0.85 + rnd() * 0.5); } for (let i = 0; i < 40; i++) spot(130 + rnd() * 160, -60 + rnd() * 240, 0.8 + rnd() * 0.6); return l;
}

export function shore(st, { q = 2, far = false, shadows = false } = {}) {
  const { S, K } = st, group = new THREE.Group(), B = bins(group, { shadows }), flames = [], quiet = { cast: false };
  // stones of its own: the hall lights this coast by other lamps than its walls
  const trim = S.get('pearl', { vein: far ? 0.21 : 0.3, glow: 0 }), rock = strata(S.core.get('travertine', { color: 0x906252, scale: far ? 0.351 : 0.35 }), far ? 1 : 0.6), dark = S.core.get('travertine', { color: far ? 0x7a4633 : 0x7a4632, scale: 0.6 }), gold = S.get('gold', far ? { bump: 0.9 } : {}), wood = new THREE.MeshStandardMaterial({ color: 0x5a3520, roughness: 0.62, side: THREE.DoubleSide });
  { const nx = far ? [90, 130, 170][q] : [110, 170, 260][q], nz = far ? [74, 110, 140][q] : [92, 140, 200][q], X0 = -420, X1 = 1150, Z0 = -950, Z1 = 215, mb = new MeshBuilder(), fine = (a, b, m, t) => { const k = (m - a) / (b - a), e = far ? 1.7 : 1, f = Math.pow(k / (1 - k), 1 / e), c = f / (1 + f); return t < c ? a + (m - a) * (1 - Math.pow(1 - t / c, e)) : m + (b - m) * Math.pow((t - c) / (1 - c), e); };      // from the rim the mesh is finest where the cliffs stand nearest
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = far ? fine(X0, X1, 260, i / nx) : X0 + (X1 - X0) * i / nx, z = far ? fine(Z0, Z1, -60, j / nz) : Z0 + (Z1 - Z0) * j / nz; mb.v(x, land(x, z), z, 0, 1, 0); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, y = k => mb.p[k * 3 + 1]; if (Math.max(y(a), y(a + 1), y(a + nx + 1), y(a + nx + 2)) < -3) continue; mb.quad(a, a + nx + 1, a + nx + 2, a + 1); } const g = mb.build(); g.computeVertexNormals(); B.add(g, rock, 'land', quiet); }
  // the second library on its hill: a round temple, one window lit
  { const hy = land(262, -200), T = K.tholos({ radius: 11, columns: 14, height: 11, roof: 'dome', detail: 0 }); T.object.position.set(262, hy, -200); T.object.traverse(o => { o.matrixAutoUpdate = true; }); T.object.updateMatrixWorld(true);
    T.object.traverse(o => { if (!o.isMesh || !o.material.isMeshStandardMaterial) return; const mat = o.material.name === 'gold' ? gold : trim; if (o.isInstancedMesh) { const M = new THREE.Matrix4(), l = []; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); const g = o.geometry.clone(); g.applyMatrix4(M); g.applyMatrix4(o.matrixWorld); l.push(prep(g)); } B.add(merge(l), mat, 'coast'); } else { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); B.add(prep(g), mat, 'coast'); } });
    B.add(place(cyl(8, 8, 10.5, 32), [262, hy + 0.5, -200]), trim, 'coast'); const w = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 4.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(1.6) })); w.position.set(262 - 3.4, hy + 5, -200 + 7.5); w.rotation.y = -0.42; group.add(w); flames.push({ at: [258.6, hy + 5, -191.5], size: 11, k: 0.35, color: 0xff9a3a }); }
  // the lighthouse: square, then eight-sided, then round; a causeway
  const px = -300, pz = -240;
  { const t = (w0, w1, h, y, n) => { const g = new THREE.CylinderGeometry(w1, w0, h, n, 1, false, n === 4 ? Math.PI / 4 : 0); g.translate(px, y + h / 2, pz); const u = g.toNonIndexed(); u.computeVertexNormals(); return prep(u); }, r2 = Math.SQRT2, stone = new THREE.IcosahedronGeometry(1, far ? 2 : 4), p = stone.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), k = 0.8 + 0.5 * fbm(v.x * 3 + 5, v.z * 3 + v.y * 2); p.setXYZ(i, px + v.x * 60 * k, -4 + v.y * 14 * k, pz + v.z * 44 * k); } stone.computeVertexNormals(); B.add(prep(stone), dark, 'coast');
    B.add(merge([t(19 * r2, 18 * r2, 8, 5, 4), t(13.5 * r2, 10.5 * r2, 48, 13, 4), t(12.2 * r2, 12.2 * r2, 2, 61, 4), t(8.6, 7.6, 24, 63, 8), t(9, 9, 1.4, 87, 8), t(4.4, 4.0, 9, 88.4, 20), t(6.0, 6.0, 1.0, 97.4, 20), t(6.2, 0.6, 5, 108.6, 20)]), trim, 'coast');
    const cs = []; for (let i = 0; i < 8; i++) { const a = i * TAU / 8; cs.push(place(cyl(0.45, 0.45, 10.2, 8), [px + Math.cos(a) * 4.7, 98.4, pz + Math.sin(a) * 4.7])); } B.add(merge(cs), trim, 'coast');
    const w = []; for (let k = 0; k < 5; k++) w.push(prep(new THREE.PlaneGeometry(0.9, 2.2)).translate(px + 1.5, 22 + k * 8.5, pz + 13.0 - k * 0.6)); const wi = new THREE.Mesh(merge(w), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9a3c).multiplyScalar(0.9) })); group.add(wi);
    flames.push({ at: [px, 103.5, pz], size: 60, k: 0.55, color: 0xffa648 }, { at: [px, 103.5, pz], size: 20, k: 2.2, color: 0xffcf80 });
    const arch = []; for (let i = 0; i < 12; i++) arch.push(place(box(3, 9, 7), [px + 60 + i * 11, -4, pz + 26 + i * 15])); arch.push(place(box(Math.hypot(150, 200), 1.6, 6), [px + 122, 4.6, pz + 112], -Math.atan2(200, 150))); B.add(merge(arch), trim, 'coast'); }
  // the ship that waits off the quay
  const h = hull(15, 4.4, !far), put = (m, g, mat, o) => { const c = g.clone(); c.applyMatrix4(m); B.add(c, mat, 'ships', o); }, waits = at(88, 0, 226, -1.2, 1.25), cloth = new THREE.MeshStandardMaterial({ color: 0x7d6a58, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x7a2a1a, emissiveIntensity: 0.28 });
  put(waits, h.shell, wood); put(waits, h.trim, wood); put(waits, h.deck, wood); put(waits, merge([cyl(0.09, 0.13, 11.5, 8), place(prep(new THREE.CylinderGeometry(0.07, 0.07, 8.2, 6).rotateZ(Math.PI / 2)), [0, 10.7, 0])]), wood); { const g = sail(); g.applyMatrix4(waits); const o = new THREE.Mesh(g, cloth); o.name = 'sail'; o.matrixAutoUpdate = false; group.add(o); }      // thin cloth: the last light comes through it, so no shadow lies on it
  if (far) {
    const ground = inlay(S.get('paving', { slab: { w: 3.2, d: 2.1, joint: 0.51 } })), glazed = S.get('lapis', { scale: 0.5 }), leaf = S.get('palmleaf', { color: 0x3a5a2b, side: 'double' }), bark = S.get('bark', { bump: 0.79 });
    B.add(prep(new THREE.PlaneGeometry(262, 105.4).rotateX(-Math.PI / 2).translate(0, Q + 0.01, 150.3)), ground, 'quay'); B.add(place(box(260, Q + 6, 8), [0, -6.01, 199]), trim, 'quay'); for (const s of [-1, 1]) B.add(place(box(5, Q + 7.4, 9), [s * 38, -6, 203]), trim, 'quay');
    const c = farColumn(9.4, 1.05, 8), l = []; for (let i = 0; i < 12; i++) for (const x of [-20, -13, 13, 20]) l.push(at(x, Q, 108 + i * 7.6)); B.many(c.shaft, trim, l); B.many(c.cap, gold, l); for (const s of [-1, 1]) for (const x of [13, 20]) B.add(place(box(1.0, 1.9, 91), [s * x, Q + 9.4, 150]), trim, 'quay'); for (const s of [-1, 1]) { B.add(place(box(9.4, 0.4, 91), [s * 16.5, Q + 11.3, 150]), trim, 'quay');
      // the roofs as only the rim sees them: a field of blue glaze over every bay, held in marble, a gilt ridge down the middle
      const pans = [], ribs = [[4.45, 0.5], [-4.45, 0.5]].map(([x, w]) => place(box(w, 0.75, 91), [s * 16.5 + x, Q + 11.3, 150])); for (let i = 0; i <= 12; i++) ribs.push(place(box(8.9, 0.6, 0.7), [s * 16.5, Q + 11.3, 104.8 + i * 7.55])); for (let i = 0; i < 12; i++) for (const h of [-1, 1]) { const b = box(3.6, 0.12, 6.1); b.rotateZ(-h * 0.10); pans.push(place(b, [s * 16.5 + h * 2.1, Q + 11.75, 108.6 + i * 7.55])); }
      B.add(merge(ribs), trim, 'quay'); B.add(merge(pans), glazed, 'quay'); B.add(place(box(0.42, 0.5, 91), [s * 16.5, Q + 11.7, 150]), gold, 'quay'); }
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) flames.push({ at: [s * 10.2, Q + 2.6, 111.8 + i * 15.2], size: 3, k: 1.1, color: 0xffa040 });
    const k = palm(21, 12, q >= 2 ? 1 : 0), spots = palmSpots().map(p => at(p.x, p.y, p.z, p.ry, p.s)); B.many(k.trunk, bark, spots); B.many(k.fronds, leaf, spots);
    for (let i = -7; i <= 7; i++) if (i) flames.push({ at: [i * 17, Q + 3.2, 199.4], size: 3, k: 1.1, color: 0xffa040 }); for (const s of [-1, 1]) flames.push({ at: [s * 38, Q + 3.2, 203], size: 7, k: 1.6, color: 0xff9a3a });
  }
  B.flush(); group.traverse(o => { if (o.isMesh) o.updateMatrixWorld(true); });
  return { group, flames, light: [px, 103, pz], stones: { trim, rock, dark, gold, wood, cloth }, put };
}
