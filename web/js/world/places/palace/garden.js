// What grows and what burns in the orange court: orange trees grown from their own branches, white flowers, lamps in the arcades, candles by the water,
// and the silk that hangs in the arches.  Trees and flowers stand in three thicknesses (near, middle, far), so that the court stays light to draw.
import { THREE, createField } from '../common.js';
import { V, lerp, TAU, MeshBuilder, mulberry32, prep, merge, cyl, lathe, Profile, silkMaterial, cloth, lantern, lanternMaterial, giveLocal } from '../palace-parts.js';
import { M, scatter } from './tools.js';

/** An orange tree: a short trunk that forks four times, leaves in clusters at the ends, fruit among them. */
function orange(seed, H = 4.6) {
  const r = mulberry32(seed), wood = [], leaves = [], fruit = [], limb = (a, b, ra, rb) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(rb, ra, d.length(), 7, 1, true); g.translate(0, d.length() / 2, 0); g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); wood.push(prep(g)); };
  const grow = (p, d, l, w, n) => { const q = p.clone().addScaledVector(d, l); limb(p, q, w, w * 0.72); if (n === 0) { for (let i = 0; i < 120; i++) { const a = r() * TAU, y = r() * 2 - 1, s = Math.sqrt(1 - y * y), R = 0.66 * Math.cbrt(r()) + 0.05, o = V(Math.cos(a) * s, y * 0.8, Math.sin(a) * s), c = q.clone().addScaledVector(o, R), up = o.clone().lerp(V((r() - 0.5), 0.6, (r() - 0.5)), 0.5).normalize(); leaves.push(new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r() * TAU)), V(1, 1, 1).multiplyScalar(1.0 + 0.6 * r()))); } if (r() < 0.62) fruit.push(q.clone().add(V((r() - 0.5) * 0.7, -0.28 - 0.25 * r(), (r() - 0.5) * 0.7))); return; }
    const k = n > 2 ? 3 : 2 + (r() < 0.5 ? 1 : 0); let a = r() * TAU; for (let i = 0; i < k; i++) { a += TAU / k + (r() - 0.5) * 0.5; const t = 0.42 + 0.35 * r(), e = V(Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)); grow(q, e.lerp(d, 0.35).normalize(), l * (0.66 + 0.16 * r()), w * 0.66, n - 1); } };
  grow(V(0, 0, 0), V((r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12).normalize(), H * 0.34, 0.12, 3); return { wood: merge(wood), leaves, fruit };
}
const leafGeo = (n = 4) => { const mb = new MeshBuilder(), P = (t, s) => { const w = 0.032 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)), 0.8) * s; return V(w, 0.012 * Math.abs(s) - 0.03 * t * t, t * 0.13); }; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = P(i / n, 0), b = P((i + 1) / n, 0), c = P((i + 1) / n, s), d = P(i / n, s); mb.flat(a, b, c, d, [0.2, 0.2, 0, 0], 0, V(0, 1, 0)); } return mb.build(); };
/** The leaf seen from afar: two triangles folded along the rib. */
const leafFar = () => { const g = new THREE.BufferGeometry(), a = [0, 0, 0], b = [0.031, 0.004, 0.055], c = [0, -0.03, 0.13], d = [-0.031, 0.004, 0.055]; g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, -0.25, 0.97, 0, 0, 1, 0.1, 0.25, 0.97, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); return prep(g); };
const petalGeo = () => prep(new THREE.OctahedronGeometry(1, 0));

/** Leaves that stir: a breath of wind, each leaf in its own time (aOcc.y). */
function stirring(m, S, tag, k) { m.onBeforeCompile = sh => { sh.uniforms.uTime = S.uniforms.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOcc; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float w = aOcc.y * 6.2831853, g = 0.5 + 0.5 * sin( uTime * 0.31 + position.x * 0.6 + position.z * 0.4 ); transformed += vec3( sin( uTime * 1.3 + w ), 0.6 * sin( uTime * 1.7 + w * 3.0 ), cos( uTime * 1.1 + w * 2.0 ) ) * ${k.toFixed(4)} * ( 0.35 + 0.65 * g ); }`); }; m.customProgramCacheKey = () => 'stir-' + tag; return m; }

export function garden({ S, court, low, mesh, many, gold, marble, beds, X, Z, BAY, q, PL, fields }) {
  const flames = [], noShadow = { cast: false }, high = q >= 2, leaf = stirring(new THREE.MeshStandardMaterial({ color: 0x5c9a50, roughness: 0.38, side: THREE.DoubleSide }), S, 'leaf', 0.012), bark = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.9 }), fruitM = new THREE.MeshStandardMaterial({ color: 0xf08a1c, roughness: 0.5, emissive: 0x3a1600, emissiveIntensity: 0.5 }), earth = new THREE.MeshStandardMaterial({ color: 0x1a130e, roughness: 1 });
  const add = (items, levels, o, parent = court) => { const f = createField(items, levels, { still: true, ...o }); parent.add(f.object); fields.push(f); return f; };
  const kinds = [11, 23, 37].map(s => orange(s)), O = [], W = [[], [], []]; let n0 = 0;
  for (const [x0, z0, x1, z1] of beds) { mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, -0.98, (z0 + z1) / 2), earth, { ...noShadow, parent: low }); const n = 3; for (let i = 0; i < n; i++) { const k = n0++ % 3, m = M((x0 + x1) / 2 + ((i % 2) - 0.5) * 1.0, -1.0, lerp(z0 + 1.9, z1 - 1.9, i / (n - 1)), n0 * 2.1, 0.96 + 0.1 * ((n0 * 7) % 3)); W[k].push(m); kinds[k].fruit.forEach(f => { const c = f.clone().applyMatrix4(m); O.push(M(c.x, c.y, c.z, 0, 0.082)); }); } }
  const nearLeaf = leafGeo(2), farLeaf = leafFar();
  W.forEach((l, k) => {
    many(kinds[k].wood, bark, l); const L = kinds[k].leaves;
    const levels = high ? [{ geo: scatter(nearLeaf, L), mat: leaf, upto: 8.5 }, { geo: scatter(farLeaf, L, { every: 2, grow: 1.34 }), mat: leaf, upto: 19 }, { geo: scatter(farLeaf, L, { every: 4, grow: 1.8 }), mat: leaf, upto: 90 }]
      : [{ geo: scatter(farLeaf, L, { every: q ? 1 : 2, grow: q ? 1.05 : 1.34 }), mat: leaf, upto: 12 }, { geo: scatter(farLeaf, L, { every: 4, grow: 1.8 }), mat: leaf, upto: 90 }];
    add(l, levels, { cell: 3, shadow: q ? (high ? 1 : 0) : -1, name: 'orange-' + k }).object.userData.soft = true;
  });
  add(O, [{ geo: prep(new THREE.SphereGeometry(1, 10, 8)), mat: fruitM, upto: 9 }, { geo: prep(new THREE.SphereGeometry(1, 6, 4)), mat: fruitM, upto: 60 }], { cell: 6, name: 'fruit' }).object.userData.soft = true;
  // low flowers over the earth, white in the dark: three plants, set down a thousand times
  { const r = mulberry32(5), at = [[], [], []]; for (const [x0, z0, x1, z1] of beds) for (let i = 0; i < 260; i++) { const x = lerp(x0 + 0.15, x1 - 0.15, r()), z = lerp(z0 + 0.15, z1 - 0.15, r()); at[i % 3].push(M(x, -0.95, z, r() * 6, 0.85 + 0.35 * r())); }
    const white = new THREE.MeshStandardMaterial({ color: 0xfbf8f4, roughness: 0.6, emissive: 0x20222c });
    for (let k = 0; k < 3; k++) { const g = [], f = [], one = []; const h = 0.42 + 0.17 * k; for (let i = 0; i < 6; i++) g.push(M((r() - 0.5) * 0.22, h * (0.25 + 0.7 * r()), (r() - 0.5) * 0.22, r() * 6, 2.4, -0.7 * r())); const c = [(r() - 0.5) * 0.1, (r() - 0.5) * 0.1]; { for (let j = 0; j < 5; j++) { const a = j / 5 * TAU; f.push(M(c[0] + Math.cos(a) * 0.05, h + 0.02, c[1] + Math.sin(a) * 0.05, -a, [0.072, 0.016, 0.042])); } one.push(M(c[0], h + 0.02, c[1], 0, [0.105, 0.016, 0.105])); }
      add(at[k], [{ geo: scatter(nearLeaf, g), mat: leaf, upto: 7 }, { geo: scatter(farLeaf, g, { grow: 1.1 }), mat: leaf, upto: 40 }], { cell: 5, name: 'plant-' + k }, low).object.userData.soft = true;
      add(at[k].filter((_, i) => i % 3 < 2), [{ geo: scatter(petalGeo(), f), mat: white, upto: high ? 9 : 5 }, { geo: scatter(petalGeo(), one), mat: white, upto: 40 }], { cell: 5, name: 'flower-' + k }, low).object.userData.soft = true; } }
  // lamps in every second bay of the arcades
  const skin = giveLocal(lanternMaterial(S)), T = lantern(), at = [], rods = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -Z + 6.4 * (i + 0.5), y = 3.55; at.push(M(s * 11.3, y - 0.42, z, i)); flames.push({ at: [s * 11.3, y, z], size: 1.2, k: 0.45, color: 0xffa24a }); rods.push(M(s * 11.3, y + 0.55, z)); }
  many(cyl(0.01, 0.01, 2.02, 5), gold, rods, noShadow); const lamps = extra => { many(T.body, skin, [...at, ...extra], noShadow); many(T.solid, gold, [...at, ...extra], noShadow); };
  // candles in glass along the water
  const cup = lathe([[0.001, 0, 0, true], [0.07, 0, 0, true], [0.08, 0.02, 0, true], [0.03, 0.04, 0, false], [0.025, 0.10, 0, false], [0.09, 0.15, 0, false], [0.10, 0.17, 0, true], [0.085, 0.17, 0, true], [0.02, 0.12, 0.5, true]], 20), cs = []; for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) { cs.push(M(s * 2.55, 0.0, i * 2.4)); flames.push({ at: [s * 2.55, 0.24, i * 2.4], size: 0.42, k: 1.1, color: 0xffa24a }); } many(cup, gold, cs, noShadow);
  // petals on the water, drifting
  const petals = []; { const r = mulberry32(31); for (let i = 0; i < 110; i++) petals.push([(r() - 0.5) * 3.7, 13 - Math.pow(r(), 1.6) * 22, r() * 6, r() * TAU]); }
  const afloat = petals.filter(p => p[1] < PL - 0.1), pet = many(prep(new THREE.SphereGeometry(1, 8, 5)), new THREE.MeshStandardMaterial({ color: 0xf2e2e0, roughness: 0.6 }), afloat.map(p => M(p[0], -0.088, p[1], p[2], [0.040, 0.006, 0.026])), { ...noShadow, soft: true });
  // a fountain that only just rises
  { const b = new Profile(0.20, -0.7, 6); b.up(0.62).to(0.10, b.y + 0.05).cyma(0.34, 0.03).torus(0.05, 0.03).cavetto(0.20, 0.52).torus(0.05, 0.02).out(-0.08).to(0.10, b.y - 0.10).up(0.12).ovolo(0.10, 0.12).to(0, b.y); mesh(lathe(b, 64), marble, { m: M(0, 0, 1.4) }); mesh(cyl(0.60, 0.60, 0.004, 48), new THREE.MeshStandardMaterial({ color: 0x0a2230, roughness: 0.06 }), { m: M(0, 0.47, 1.4), ...noShadow }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; flames.push({ at: [Math.cos(a) * 0.40, 0.53, 1.4 + Math.sin(a) * 0.40], size: 0.24, k: 0.9, color: 0xffa850 }); } }
  // silk in the arches, the evening wind in it
  const silk = silkMaterial(S, { color: 0xcfe6ea, sheer: 0.40, tag: 'court-silk', glow: 1.3 }), pearl = silkMaterial(S, { color: 0xf2e6d6, sheer: 0.46, tag: 'court-pearl', glow: 1.3 }), nu = high ? 60 : 30, nv = high ? 34 : 18;
  const hang = (s, i, k, mat, seed) => { const z0 = -Z + i * BAY + 0.22, z1 = z0 + BAY - 0.44, x = s * (X - 3.4 + 0.22); const o = mesh(cloth(nu, nv, (u, v) => { const b = Math.pow(v, 1.35) * k, f = 0.075 * Math.sin(u * TAU * 5 + seed + v * 1.4) * (0.4 + v); return V(x - s * (b * (1.5 * (0.55 + 0.45 * Math.sin(u * 2.4 + seed))) + f), lerp(4.45, 0.08, v) + b * (0.35 + 0.25 * Math.sin(u * 3 + seed)), lerp(z0, z1, u) - b * 0.6); }, (u, v) => v), mat, { cast: false, soft: true }); o.renderOrder = 5; };
  hang(-1, 9, 0.75, silk, 0.4); hang(-1, 7, 0.95, pearl, 1.6); hang(-1, 5, 0.6, silk, 2.2); hang(1, 8, 0.55, pearl, 0.9); hang(1, 6, 0.8, silk, 2.9); hang(-1, 3, 0.7, pearl, 0.2); hang(1, 4, 0.6, pearl, 1.2);
  const mt = new THREE.Matrix4(), mq = new THREE.Quaternion(), up = V(0, 1, 0), mp = V(), ms = V(0.040, 0.006, 0.026); let tick = 0;
  return { flames, lamps, drift(t) { if (tick++ % 2) return; afloat.forEach((p, i) => { mp.set(Math.max(-1.93, Math.min(1.93, p[0] + 0.16 * Math.sin(t * 0.05 + p[3]))), -0.088, p[1] + 0.20 * Math.cos(t * 0.043 + p[3] * 2)); pet.setMatrixAt(i, mt.compose(mp, mq.setFromAxisAngle(up, p[2] + 0.5 * Math.sin(t * 0.07 + p[3])), ms)); }); pet.instanceMatrix.needsUpdate = true; } };
}
