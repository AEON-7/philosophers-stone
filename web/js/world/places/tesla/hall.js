// The hall of coils.  Metres; the tower stands at (0, T); +z is south, where one comes in.  Heights: hall floor 0, landing and galleries 8,
// porch 10.95, terrace under the great window 14.  Taken over from the concept view (web/lab/concepts/tesla.js); what the camera never saw is new.
import { NIGHT_LOOK, HOME, THREE, createWalk, createMason, createField, createZones, createMirror, pour, sparks, lampLight, ownEnvironment, stillShadows } from '../common.js';
import { stage, mesh, instanced } from '../mystics-tools.js';
import { duskSky } from '../tesla-air.js';
import * as P from '../tesla-parts.js';
import { tower as raise, netGeometry } from './tower.js';
import { tree, ribbons, turns } from './storm.js';
import { plateau } from './plateau.js';
import { doorLight, farRoof } from './doorway.js';
const { V, lerp, box, cyl, merge, place, lathe, Profile, MeshBuilder, TAU, mulberry32 } = P;

/** THE HOUR.  Every strength and colour of the light in one table: the world's clock can drive these later (all are plain uniforms or intensities). */
export const HOUR = {
  sky: { zenith: 0x04071c, mid: 0x121b4c, low: 0x2f3c86, glow: 0x6a5aa8, fog: 0x141a3c, starLow: -0.02, starHigh: 0.22, galaxy: 0.8, cloud: 0.7 },
  deck: { cover: -0.10, dark: 0x0b0f26, lit: 0x5a64b8, edge: 0x8f8cf0, edgeK: 0.5 },
  fog: { density: 0.0030, falloff: 0, color: 0x0f1230 }, hemi: { sky: 0x2a3a7a, ground: 0x140c10, k: 0.05 }, env: 1.15,
  moon: { color: 0x8fa4ff, k: 0.42, at: [34, 70, -52] }, eye: { color: 0xffcb90, k: 22 }, pour: { color: 0xffcf96, crown: 0.62, robe: 0.13 },
  ring: 46, bolt: 15, plasma: 0.36, discharge: 0.85, lamps: 1,
};

const T = -6, R = 21.2, SP = 15, BAY = 12, Z0 = -54, Z1 = 42, EYE = { x: 0, z: T, r: 6.0 }, LAND = 8, PORCH = 10.95, TERR = 14, CROWN = 20.2;
const STAIR = { z0: 26, n: 48, run: 0.30, w: 8.4 }, RING = { R: 10.4, a: 1.25, y: 3.25 }, FRONT = 33.4, LOG = { z0: -55.6, z1: -66.5 }, SIDE = 25.2;
const ry = a => new THREE.Matrix4().makeRotationY(a), at = (x, y, z, a = 0) => ry(a).setPosition(x, y, z);

/** shop: is the Workshop open for this visitor (index.js)? */
export async function hall(engine, { q, ctx, shop = false }) {
  const h = HOUR, st = stage(engine, { colors: { zenith: 0x050818, mid: 0x141c48, horizon: 0x2c3570, fog: 0x141a3c }, key: 0, rim: 0, hemi: h.hemi.k, hemiSky: h.hemi.sky, hemiGround: h.hemi.ground, env: 0.4, fog: [h.fog.density, h.fog.falloff], fogColor: h.fog.color, haze: 0, lobe: 0, shadow: false });
  const { scene, L, K, F } = st, shadows = engine.tier.shadows > 0, put = (...o) => scene.add(...o), walk = createWalk(), occluders = [], fields = [], unseen = [], zones = createZones();
  scene.remove(st.key, st.key.target, st.rim); st.sky.object.visible = false;                         // two lamps that give nothing here would still be reckoned at every point
  const sky = duskSky(engine, st.S.core, { ...h.sky, sun: [0.1, 0.02, -1], sunColor: 0x9a8cff, sunK: 0.0, galaxyNormal: [0.55, 0.45, -0.70], deck: { side: [0.15, -1], slope: 0.16, scale: 0.85, drift: [0.2, 0.55], ...h.deck } });
  sky.object.renderOrder = 6; put(sky.object); scene.environment = sky.env;                            // the dear sky is painted last, and only where no stone stands before it

  const ashlar = { course: 0.75, block: 1.9, joint: 0.008 }, wallMat = L.get('pearl', { color: 0x8d8796, roughness: 0.45, ashlar }), smoothPearl = L.get('pearl', { roughness: 0.32 }), gold = L.get('gold'), ink = L.get('ink', { roughness: 0.22 });
  const cop = (tag, color, roughness, metal) => P.dressed(L.get('gold', { color, roughness }), 'tesla-' + tag, `metalnessFactor = ${metal.toFixed(2)};`);
  const copper = cop('copper', 0xc4714a, 0.34, 0.7), bright = cop('bright', 0xf0a878, 0.24, 0.66), wire = cop('wire', 0xc87a50, 0.38, 0.62), roof = cop('roof', 0xa8684a, 0.42, 0.7), iron = cop('iron', 0x6e5044, 0.42, 0.42);
  // what shares a stone is gathered by region and becomes one mesh each: [porch and landing, far end]
  const heap = () => ({ wall: [], stone: [], gold: new MeshBuilder(), ink: [], bars: [] }), south = heap(), north = heap();
  const m = createMason({ parent: scene, walk, occluders, mat: smoothPearl });

  /** A flight of real steps cut from one piece: from and to are the middles of its lowest and highest edge; thick: how much stone lies under the steps (all of it down to `base` when solid). */
  const flight = (from, to, w, { solid = false, thick = 0.34, cheek = 0 } = {}) => {
    const rise = to[1] - from[1], run = Math.hypot(to[0] - from[0], to[2] - from[2]), n = Math.round(rise / 0.1695), a = -Math.atan2(to[2] - from[2], to[0] - from[0]), s = new THREE.Shape(); s.moveTo(0, 0);
    for (let i = 0; i < n; i++) { s.lineTo(i / n * run, (i + 1) / n * rise); s.lineTo((i + 1) / n * run, (i + 1) / n * rise); }
    if (solid) s.lineTo(run, 0); else { s.lineTo(run, rise - thick - 0.1); s.lineTo(thick * 1.6, 0); } s.closePath();
    const out = [P.prep(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2))];
    if (cheek) for (const k of [-1, 1]) { const c = new THREE.Shape(); c.moveTo(-0.12, 0); c.lineTo(run, 0); c.lineTo(run, rise + cheek); c.lineTo(-0.12, cheek + 0.1); c.closePath(); out.push(P.prep(new THREE.ExtrudeGeometry(c, { depth: 0.3, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 }).translate(0, 0, k * (w / 2 + 0.17) - 0.15))); }
    return merge(out).rotateY(a).translate(...from);
  };
  /** A brass rail along points of the floor: a hand rail, a thin one near the foot, posts and rods. */
  const rail = (mb, pts, { top = 1.05, solid = true, y0 = -0.4 } = {}) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], l = a.distanceTo(b), n = Math.max(1, Math.round(l / 0.5)), up = k => V(0, k, 0);
      P.tube(mb, [a.clone().add(up(top)), b.clone().add(up(top))], 0.045, 8); P.tube(mb, [a.clone().add(up(0.14)), b.clone().add(up(0.14))], 0.022, 5);
      for (let j = 0; j <= n; j++) { const p = a.clone().lerp(b, j / n), big = j === 0 || j === n || j % 4 === 0; P.tube(mb, [p, p.clone().add(up(top))], big ? 0.036 : 0.013, big ? 6 : 4); }
      if (solid) walk.wall([a.x, a.z], [b.x, b.z], { t: 0.06, y0: Math.min(a.y, b.y) + y0, y1: Math.max(a.y, b.y) + top });
    }
  };

  // ------------------------------------------------------------------ the floor: black, polished; the lines of the tower's field run over it in brass, to the feet of the columns
  const poles = [[0, T, 48]]; for (const x of [-1, 1]) for (const z of [-42, -30, -18, -6, 6, 18]) poles.push([x * 17.2, z, -4]);
  const floorMat = P.dressed(L.get('ink', { roughness: 0.11, mirror: true, vein: 0.2 }), 'tesla-floor', P.fieldLines(poles, 0.055));
  const floor = mesh(P.prep(new THREE.PlaneGeometry(2 * SIDE + 0.4, 27 - LOG.z1).rotateX(-Math.PI / 2).translate(0, 0, (27 + LOG.z1) / 2)), floorMat, { cast: false }); floor.userData.noLamps = true; put(floor);
  walk.floor({ rect: [-SIDE, LOG.z1, SIDE, 26.2] }, 0, { name: 'hall' });

  // ------------------------------------------------------------------ the vault
  const ribs = []; for (let z = Z0; z <= Z1; z += BAY) ribs.push(at(0, 0, z));
  unseen.push(mesh(netGeometry({ q, R: R + 0.1, spring: SP, z0: Z0, z1: Z1, bay: BAY, eye: { ...EYE, r: EYE.r + 0.3 } }), roof), mesh(P.purlinGeometry({ R: R + 0.15, spring: SP, z0: Z0, z1: Z1, eye: EYE }), iron, { cast: false })); put(instanced(P.ribGeometry(R, SP), roof, ribs), ...unseen);
  put(mesh(P.eyeRing({ R, spring: SP, eye: EYE, w: 0.8, h: 1.0 }), copper), mesh(P.eyeRing({ R: R - 0.52, spring: SP, eye: EYE, w: 0.22, h: 0.14, inset: -0.28 }), gold));

  // ------------------------------------------------------------------ the two ends: a great fan window each, and under it a wall.  North it has three doors and two more on the gallery; south it is closed
  put(instanced(P.fanGeometry(17.2, SP + 0.2), roof, [at(0, 0, Z0 + 0.1), at(0, 0, Z1 - 0.1)]));
  const arch = (s, x, y, w, top) => { const p = new THREE.Path(), r = w / 2; p.moveTo(x - r, y); p.lineTo(x - r, top - r); p.absarc(x, top - r, r, Math.PI, 0, true); p.lineTo(x + r, y); p.closePath(); s.holes.push(p); };
  const gable = holes => { const s = new THREE.Shape(); s.moveTo(-26, 0); s.lineTo(26, 0); s.lineTo(26, 40); s.lineTo(-26, 40); s.closePath(); const f = new THREE.Path(); f.moveTo(17.3, SP + 0.2); f.absarc(0, SP + 0.2, 17.3, 0, Math.PI, false); f.lineTo(17.3, SP + 0.2); s.holes.push(f); holes?.(s); return P.prep(new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false, curveSegments: 48 })); };
  north.wall.push(gable(s => { arch(s, 0, 0.001, 6, 11); for (const x of [-9.6, 9.6]) arch(s, x, 0.001, 3.8, 8.3); for (const x of [-22.9, 22.9]) arch(s, x, LAND, 2.4, LAND + 3.4); }).translate(0, 0, Z0 - 1.6));
  south.wall.push(gable().translate(0, 0, Z1));
  { const e = K.entablature({ length: 40, height: 1.5, width: 1.0, sides: 2, stone: 'pearl' }).object; e.position.set(0, SP - 1.35, Z0 + 0.5); e.updateMatrix(); put(e); }
  { const zc = Z0 - 0.8, w = (a, b, y0, y1) => { walk.box({ x: (a + b) / 2, z: zc, w: b - a, d: 1.6, y0, y1 }); occluders.push({ type: 'seg', x1: a, z1: zc, x2: b, z2: zc, t: 0.8, y0, y1 }); };
    for (const s of [-1, 1]) { const o = (a, b, y0, y1) => w(Math.min(a * s, b * s), Math.max(a * s, b * s), y0, y1); o(3, 7.7, 0, 13); o(11.5, 26, 0, LAND - 0.6); o(7.7, 11.5, 8.3, 13); o(11.5, 21.7, LAND - 0.6, 13); o(24.1, 26, LAND - 0.6, 13); o(21.7, 24.1, LAND + 3.4, 13); o(17.3, 26, 13, 40); }
    w(-3, 3, 11, 13); w(-17.3, 17.3, 13, SP + 0.2); walk.wall([-26, Z1 + 0.8], [26, Z1 + 0.8], { t: 0.8 }); occluders.push({ type: 'seg', x1: -26, z1: Z1 + 0.8, x2: 26, z2: Z1 + 0.8, t: 0.8, y0: 0, y1: SP }); }

  // ------------------------------------------------------------------ the two sides: great columns, a gallery on small ones, instruments behind
  const zs = ribs.map(r => r.elements[14]).filter(z => z > Z0 + 1 && z < 30), sides = (list, x) => list.flatMap(z => [at(x, 0, z), at(-x, 0, z, Math.PI)]);
  const inst = (o, mats, to = scene) => { o.updateMatrixWorld(true); o.traverse(c => { if (c.isMesh) to.add(instanced(c.geometry, c.material, mats.map(k => k.clone().multiply(c.matrixWorld)))); }); };
  /** The same column in two or three thicknesses, near and far: one field for each of its stones. */
  const columns = (o, levels, mats) => {
    const byMat = new Map(); levels.forEach(([detail, upto], i) => { const c = K.column({ ...o, detail }).object; c.updateMatrixWorld(true); const g = new Map(); c.traverse(x => { if (x.isMesh) { const b = x.geometry.clone().applyMatrix4(x.matrixWorld); if (!g.has(x.material)) g.set(x.material, []); g.get(x.material).push(b); } }); for (const [mat, l] of g) { if (!byMat.has(mat)) byMat.set(mat, []); byMat.get(mat).push({ geo: merge(l), mat, upto }); } c.traverse(x => x.geometry?.dispose()); });
    for (const l of byMat.values()) { const f = createField(mats, l, { cell: 12, shadow: shadows ? l.length - 1 : -1, name: 'column' }); put(f.object); fields.push(f); }
  };
  columns({ height: SP - 1.7, order: 'ionic', stone: 'pearl', capital: 'gold', diameter: 1.45 }, q > 1 ? [[2, 17], [1, 400]] : q ? [[1, 400]] : [[1, 20], [0, 400]], sides(zs, 19.3)); for (const z of zs) for (const s of [-1, 1]) walk.post({ x: s * 19.3, z, r: 1.04, y1: SP });
  for (const x of [-1, 1]) { const e = K.entablature({ length: Z1 - Z0, height: 1.7, width: 1.5, sides: 2, stone: 'pearl' }).object; e.position.set(x * 19.6, SP - 1.7, (Z0 + Z1) / 2); e.rotation.y = Math.PI / 2; e.updateMatrix(); put(e); }
  inst(K.column({ height: SP - 1.7 - LAND, order: 'ionic', stone: 'pearl', capital: 'gold', detail: 1, diameter: 0.62 }).object, [at(19.6, LAND, 30), at(-19.6, LAND, 30)]); for (const s of [-1, 1]) walk.post({ x: s * 19.6, z: 30, r: 0.46, y0: LAND });
  // what the lightning seeks: a copper ball on a stem over every column
  { const p = new Profile(0.34, 0, 5); p.up(0.12).torus(0.18, 0.1).out(-0.14).up(0.55).torus(0.12, 0.07).to(0, p.y); const s = P.prep(new THREE.SphereGeometry(0.52, q ? 28 : 16, q ? 18 : 10)); s.translate(0, 1.35, 0); put(instanced(merge([lathe(p, q ? 24 : 12), s]), bright, [...zs, 30].flatMap(z => [at(18.55, SP + 0.02, z), at(-18.55, SP + 0.02, z)]))); }
  const all = [Z0 + BAY / 2, ...zs.map(z => z + BAY / 2)], bays = sides(all, 0), work = all.filter(z => z < 20), rotor = [];
  let bulbs = null; const bulbAt = [];
  {
    // gallery floor, its edge, the wall behind, all in one bay (x > 0) and then set down on both sides; a last bay without instruments closes the porch's flanks
    const st1 = [box(5.2, 0.55, BAY), box(0.5, 0.26, BAY)]; place(st1[0], [22.9, LAND - 0.55, 0]); place(st1[1], [20.3, LAND - 0.80, 0]); const full = [...bays, ...sides([36], 0)];
    put(instanced(merge(st1), smoothPearl, bays)); const lip = box(0.06, 0.10, BAY); place(lip, [20.27, LAND - 0.32, 0]); put(instanced(lip, gold, bays));
    const w = box(0.8, SP + 0.5, BAY); place(w, [25.6, 0, 0]); put(instanced(w, wallMat, full)); const ceil = box(6, 0.4, BAY); place(ceil, [23.2, SP - 0.4, 0]); put(instanced(ceil, L.get('lapis', { roughness: 0.34 }), full)); { const b = [0, 4, 8].map(d => place(box(5.2, 0.26, 0.34), [22.8, SP - 0.66, d - 4])); put(instanced(merge(b), smoothPearl, full)); }
    for (const s of [-1, 1]) { walk.wall([s * 25.6, LOG.z1 - 1], [s * 25.6, Z1 + 1], { t: 0.4 }); occluders.push({ type: 'seg', x1: s * 25.6, z1: LOG.z1 - 1, x2: s * 25.6, z2: Z1 + 1, t: 0.4, y0: 0, y1: SP }); walk.floor({ rect: [Math.min(s * 20.3, s * SIDE), Z0, Math.max(s * 20.3, s * SIDE), FRONT] }, LAND, { name: 'gallery' }); }
    const spots = []; for (const z of all) for (const d of [-4, 0, 4]) spots.push(z + d); columns({ height: LAND - 0.80, order: 'doric', stone: 'pearl', capital: 'pearl', diameter: 0.62 }, q > 0 ? [[1, 11], [0, 400]] : [[0, 400]], sides(spots, 20.6)); for (const z of spots) if (z < 26) for (const s of [-1, 1]) walk.post({ x: s * 20.6, z, r: 0.42, y1: LAND - 0.6 });
    // rail: brass; whole bays, and the last one cut open where the landing meets the gallery
    { const mb = new MeshBuilder(), line = (z0, z1) => { P.tube(mb, [V(20.35, LAND + 1.08, z0), V(20.35, LAND + 1.08, z1)], 0.045, 8); P.tube(mb, [V(20.35, LAND + 0.16, z0), V(20.35, LAND + 0.16, z1)], 0.025, 5); const n = Math.round((z1 - z0) * 2); for (let i = 0; i < n; i++) { const z = z0 + (i + 0.5) * (z1 - z0) / n; P.tube(mb, [V(20.35, LAND, z), V(20.35, LAND + 1.08, z)], i % 6 === 0 ? 0.04 : 0.014, i % 6 ? (q ? 4 : 3) : 6); } };
      line(-BAY / 2, BAY / 2); put(instanced(P.done(mb), gold, sides(all.slice(0, -1), 0))); const last = new MeshBuilder(), keep = mb.p; void keep; for (const s of [-1, 1]) rail(last, [V(s * 20.35, LAND, 18), V(s * 20.35, LAND, 26.35)], { top: 1.08, solid: false }); put(mesh(P.done(last), gold));
      for (const s of [-1, 1]) walk.wall([s * 20.35, Z0], [s * 20.35, 26.4], { t: 0.07, y0: LAND - 0.4, y1: LAND + 1.1 }); }
    // on the ground: a lapis wall of dials in a gold frame, and a dynamo before it
    const face = (w, h, y, k, tag) => P.dressed(L.get('lapis', { roughness: 0.3 }), tag, `{ float sd = sign( vWPos.x ), zf = mod( vWPos.z - ${(Z0).toFixed(1)}, ${BAY.toFixed(1)} ) - ${(BAY / 2).toFixed(1)}, id = floor( ( vWPos.z - ${(Z0).toFixed(1)} ) / ${BAY.toFixed(1)} ) + sd * 3.0; vec2 rq = vec2( zf * sd + ${(w / 2).toFixed(2)}, vWPos.y - ${y.toFixed(2)} ); vec2 rf = fwidth( vec2( vWPos.z, vWPos.y ) ); totalEmissiveRadiance += readout( rq, ${w.toFixed(2)}, ${h.toFixed(2)}, id, max( rf.x, rf.y ) ) * ${k.toFixed(2)}; diffuseColor.rgb *= 0.8; }`, { pars: P.DIALS });
    { const w = 7.6, hh = 3.4, y = 1.5, x = 25.1, bays = sides(work, 0), g = P.prep(new THREE.PlaneGeometry(w, hh).rotateY(-Math.PI / 2).translate(x, y + hh / 2, 0)); put(instanced(g, face(w, hh, y, 0.5, 'tesla-dials-a'), bays)); const f = K.frameGeometry(w, hh, P.FRAME, 1); place(f, [x + 0.03, y + hh / 2, 0], -Math.PI / 2); put(instanced(P.prep(f), gold, bays)); }
    // on the gallery, in every bay, a round-headed niche and in it a great bulb where an arc walks over quicksilver
    { const ar = new THREE.Shape(); ar.moveTo(-1.7, 0); ar.lineTo(1.7, 0); ar.lineTo(1.7, 3.0); ar.absarc(0, 3.0, 1.7, 0, Math.PI, false); ar.closePath(); const nb = P.prep(new THREE.ShapeGeometry(ar, 24)); place(nb, [25.12, LAND + 0.9, 0], -Math.PI / 2); put(instanced(nb, L.get('ink', { roughness: 0.3, color: 0x07060c }), bays));
      const mb = new MeshBuilder(), out = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI; out.push(V(25.1, LAND + 3.9 + Math.sin(a) * 1.82, Math.cos(a) * 1.82)); } P.bar(mb, [V(25.1, LAND + 0.9, 1.82), ...out, V(25.1, LAND + 0.9, -1.82)], 0.3, 0.2, (i, p) => V(0, p.y - LAND - 3.9 > 0 ? p.y - LAND - 3.9 : 0, p.z).normalize()); put(instanced(P.done(mb), gold, bays)); const sill = box(0.34, 0.16, 4.1); place(sill, [25.05, LAND + 0.76, 0]);  put(instanced(sill, smoothPearl, bays));
      const foot = new Profile(0.75, LAND, 5); foot.up(0.12).out(-0.1).up(0.9).torus(0.14, 0.07).to(0.42, foot.y).up(0.15).to(0, foot.y); const bx = sides(all, 24.0); { const o = instanced(lathe(foot, q ? 28 : 16), smoothPearl, bx); put(o); unseen.push(o); } for (const b of bx) walk.post({ x: b.elements[12], z: b.elements[14], r: 0.78, y0: LAND - 0.3 });
      const bulb = lathe(new THREE.SplineCurve([[0.36, 1.2], [0.44, 1.45], [0.86, 1.95], [1.06, 2.55], [0.92, 3.2], [0.50, 3.75], [0.24, 4.2], [0.15, 4.6], [0.001, 4.70]].map(a => new THREE.Vector2(...a))).getPoints(q ? 26 : 14).map(v => [Math.max(0, v.x), LAND + v.y, 0]), q ? 36 : 18); const bm = new THREE.InstancedMesh(bulb, P.glassMaterial(0.9), bx.length); bx.forEach((b, i) => bm.setMatrixAt(i, b)); bm.renderOrder = 9; put(bm);
      { const c = new MeshBuilder(); P.tube(c, [V(0, LAND + 1.2, 0), V(0, LAND + 1.75, 0)], 0.05, 8); P.tube(c, [V(0, LAND + 4.68, 0), V(0, LAND + 4.9, 0)], 0.06, 8); put(instanced(P.done(c), gold, bx)); }
      const rnd = mulberry32(5), gl = []; for (const b of bx) { const k = rnd() < 0.3 ? 0.12 : 0.5 + 0.5 * rnd(), x = b.elements[12], z = b.elements[14]; bulbAt.push({ x, z, k }); gl.push({ at: [x, LAND + 2.4, z], size: 3.0, color: 0x6a4cff, k: 1.7 * k }, { at: [x, LAND + 1.5, z], size: 1.3, color: 0xcfc0ff, k: 1.6 * k }); } bulbs = sparks(engine, gl, { halo: 0.42, heart: 0.05 }); put(bulbs); }
    // the dynamos: a yoke, and in it a drum with its bars that turns, slowly
    { const S = 0.9, cx = 23.05, rot = [], still = [], g = []; const drum = lathe([[0.45, -1.7, 0, true], [1.45, -1.7, 0.2, true], [1.55, -1.55, 0, true], [1.55, -1.15, 0, true], [1.30, -1.10, 0.5, true], [1.30, 1.10, 0.5, true], [1.55, 1.15, 0, true], [1.55, 1.55, 0, true], [1.45, 1.7, 0.2, true], [0.45, 1.7, 0, true], [0.45, 2.5, 0.2, true], [0, 2.5, 0, true]], 40); place(drum, [0, 0, 0], [Math.PI / 2, 0, 0], S);
      const axle = cyl(0.3, 0.3, 5.0, 16); place(axle, [0, 0, -2.5 * S], [Math.PI / 2, 0, 0], S); for (let i = 0; i < 14; i++) { const c = box(0.34, 2.5, 0.16), a = i / 14 * TAU; place(c, [0, -1.25, 0]); place(c, [Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0], [Math.PI / 2, 0, 0]); c.scale(S, S, S); rot.push(c); }
      const yoke = lathe([[1.95, -0.55, 0.2, true], [2.35, -0.55, 0, true], [2.35, 0.55, 0, true], [1.95, 0.55, 0.2, true], [1.95, -0.55, 0.2, true]], 48); place(yoke, [0, 2.0, 0], [Math.PI / 2, 0, 0]); still.push(yoke); for (const z of [-2.3, 2.3]) { const b = box(1.2, 2.0, 0.4); place(b, [0, 0.3, z]); const c = cyl(0.62, 0.62, 0.42, 24); place(c, [0, 2.0, z - 0.21], [Math.PI / 2, 0, 0]); still.push(b, c); } for (const s of [-1, 1]) { const b = box(0.5, 1.7, 1.0); place(b, [s * 1.75, 0.3, 0]); still.push(b); } g.push(box(4.4, 0.45, 5.6)); const sg = merge(still); sg.scale(S, S, S); g[0].scale(S, S, S);
      const band = new MeshBuilder(), nut = []; for (const z of [-1.62, -1.12, 1.12, 1.62]) P.tube(band, Array.from({ length: 48 }, (_, i) => V(Math.cos(i / 48 * TAU) * (Math.abs(z) > 1.5 ? 1.5 : 1.42) * S, Math.sin(i / 48 * TAU) * (Math.abs(z) > 1.5 ? 1.5 : 1.42) * S, z * S)), 0.028, 5, true); const spin = P.done(band); for (const z of [-2.3, 2.3]) for (const x of [-0.42, 0.42]) { const c = cyl(0.075, 0.075, 0.09, 6); place(c, [x * S, 2.3 * S, z * S]); nut.push(c); } for (const e of [-0.4, 0.4]) for (let i = 1; i < 8; i++) { const a = i / 8 * Math.PI, c = cyl(0.06, 0.06, 0.07, 6); place(c, [0, 2.35, 0]); place(c, [0, 0, 0], [0, 0, a - Math.PI / 2]); place(c, [0, 2.0, e], 0, 1); c.scale(S, S, S); nut.push(c); } for (const e of [-1, 1]) { const c = lathe([[0.62, 0, 0.2, true], [0.62, 0.05, 0, true], [0.50, 0.09, 0.3, true], [0.34, 0.09, 0, true], [0.34, 0.16, 0, true], [0, 0.2, 0.4, true]], 24); place(c, [0, 2.0 * S, e * 2.5 * S], [e * Math.PI / 2, 0, 0], S); nut.push(c); } for (const [w, d, x, z] of [[4.44, 0.05, 0, 2.8], [4.44, 0.05, 0, -2.8], [0.05, 5.6, 2.2, 0], [0.05, 5.6, -2.2, 0]]) { const c = box(w * S, 0.05, d * S); place(c, [x * S, 0.41 * S, z * S]); nut.push(c); } const set = work.flatMap(z => [at(cx, 0, z), at(-cx, 0, z, Math.PI)]); put(instanced(sg, iron, set), instanced(g[0], ink, set)); rot.push(axle);
      const hub = set.map(b => b.clone().multiply(at(0, 2.0 * S, 0))), a = instanced(drum, copper, hub), b = instanced(merge(rot), iron, hub); a.instanceMatrix.setUsage(THREE.DynamicDrawUsage); b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const e = instanced(spin, gold, hub), f = instanced(merge(nut), gold, set); e.instanceMatrix.setUsage(THREE.DynamicDrawUsage); put(a, b, e, f); unseen.push(e, f); rotor.push({ hub, list: [a, b, e] });
      for (const z of work) for (const s of [-1, 1]) walk.box({ x: s * cx, z, w: 4.3, d: 5.1, y1: 4 }); }
  }

  // ------------------------------------------------------------------ the landing, and the stair down
  const { z0: zf } = STAIR, hw = STAIR.w / 2, len = STAIR.n * STAIR.run, rise = LAND / STAIR.n, balMats = [];
  const landingMat = P.dressed(L.get('ink', { roughness: 0.16, vein: 0.5 }), 'tesla-landing', P.fieldLines([[0, 26, 24], [-6.2, 26.35, -4], [6.2, 26.35, -4], [0, 48, -16]], 0.022));
  /** A balustrade of turned stone from x0 to x1 at height y: the balusters go to one instanced mesh. */
  const balustrade = (x0, x1, y, z) => { const l = x1 - x0, c = (x0 + x1) / 2, a = box(l, 0.14, 0.40), b = box(l, 0.16, 0.44); place(a, [c, y + 0.96, z]); place(b, [c, y, z]); south.stone.push(a, b); const g = box(l, 0.03, 0.42); place(g, [c, y + 1.10, z]); south.bars.push(g); const n = Math.floor(l / 0.40); for (let i = 0; i < n; i++) balMats.push(at(c + (i - (n - 1) / 2) * 0.40, y, z)); walk.wall([x0, z], [x1, z], { t: 0.22, y0: y - 0.4, y1: y + 1.1 }); };
  {
    const s = south.stone, g = south.bars, mb = south.gold;
    const slab = box(40.6, 0.7, FRONT - zf); place(slab, [0, LAND - 0.7, (FRONT + zf) / 2]); const deck = box(2 * 18.85, 0.3, Z1 - FRONT); place(deck, [0, PORCH - 0.3, (Z1 + FRONT) / 2]); put(mesh(merge([slab, deck]), landingMat));
    const wall = box(52, LAND - 0.7, 0.8); place(wall, [0, 0, zf + 0.6]); s.push(wall); walk.wall([-26, zf + 0.6], [26, zf + 0.6], { t: 0.4, y1: LAND - 0.65 }); walk.floor({ rect: [-20.4, zf, 20.4, FRONT] }, LAND, { name: 'landing' });
    for (let i = 0; i < STAIR.n; i++) { const b = box(STAIR.w, rise * 1.0 + 0.30, STAIR.run + 0.02); place(b, [0, LAND - rise * (i + 1) - 0.30, zf - STAIR.run * (i + 0.5)]); s.push(b); const e = box(STAIR.w, 0.022, 0.05); place(e, [0, LAND - rise * (i + 1) - 0.004, zf - STAIR.run * (i + 1) + 0.03]); g.push(e); }
    for (const x of [-1, 1]) { const c = new THREE.Shape(); c.moveTo(0, 0); c.lineTo(len + 0.5, 0); c.lineTo(len + 0.5, 0.75); c.lineTo(0, LAND + 0.45); c.closePath(); const e = P.prep(new THREE.ExtrudeGeometry(c, { depth: 0.42, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 })); place(e, [0, 0, 0], Math.PI / 2); place(e, [x * (hw + 0.21) - 0.21, 0, zf]); s.push(e);
      P.tube(mb, [V(x * (hw + 0.21), LAND + 1.12, zf), V(x * (hw + 0.21), 1.45, zf - len - 0.3)], 0.05, 8); for (let i = 0; i <= 12; i++) { const t = i / 12; P.tube(mb, [V(x * (hw + 0.21), lerp(LAND + 0.4, 0.75, t), zf - t * (len + 0.3)), V(x * (hw + 0.21), lerp(LAND + 1.12, 1.45, t), zf - t * (len + 0.3))], 0.03, 6); }
      walk.wall([x * (hw + 0.21), zf - len - 0.5], [x * (hw + 0.21), zf + 0.4], { t: 0.24, y1: LAND + 1.1 }); }
    walk.stair({ from: [0, 0, zf - len], to: [0, LAND, zf], width: STAIR.w - 0.06, sides: false, treads: STAIR.n });
    // the stair's flanks: lapis under the slope, in a brass line
    for (const x of [-1, 1]) { const X = x * (hw + 0.462), top = d => LAND - 0.30 - (LAND - 0.30) * d / (len + 0.5), c = [[0.7, top(0.7)], [len - 1.9, top(len - 1.9)], [0.7, 0.55], [len - 1.9, 0.55]], pt = ([d, y]) => V(X, y, zf - d), p = P.prep(new THREE.PlaneGeometry(1, 1)), [a, b, e, f] = c.map(pt);
      const q4 = x > 0 ? [a, b, e, f] : [b, a, f, e]; q4.forEach((v, i) => p.attributes.position.setXYZ(i, v.x, v.y, v.z)); p.computeVertexNormals(); (south.lapis ||= []).push(p); P.tube(mb, [a, b, f, e], 0.035, 6, true); }
    balustrade(-20.4, -(hw + 0.4), LAND, zf + 0.35); balustrade(hw + 0.4, 20.4, LAND, zf + 0.35);
    // two terminals at the head of the stair: a dark column, and on it a ball of copper
    inst(K.column({ height: 4.6, order: 'ionic', stone: 'ink', capital: 'gold', detail: q > 1 ? 2 : 1, diameter: 0.62 }).object, [at(-6.2, LAND, zf + 0.35), at(6.2, LAND, zf + 0.35)]); for (const x of [-6.2, 6.2]) walk.post({ x, z: zf + 0.35, r: 0.5, y0: LAND - 0.4 });
    const ball = P.prep(new THREE.SphereGeometry(0.62, q ? 40 : 24, q ? 26 : 16)); ball.translate(0, 5.45, 0); const neck = new Profile(0.30, 4.6, 5); neck.torus(0.14, 0.08).out(-0.12).up(0.2).to(0.1, 4.95); put(instanced(merge([ball, lathe(neck, 24)]), bright, [at(-6.2, LAND, zf + 0.35), at(6.2, LAND, zf + 0.35)]));
    // the desk one can touch: lapis under a gold rim, a drawn reading on it
    const desk = new THREE.Group(); desk.position.set(2.9, LAND, 27.9); desk.rotation.y = -0.42; put(desk); walk.box({ x: 2.9, z: 27.9, w: 1.7, d: 0.96, ry: -0.42, y0: LAND - 0.3, y1: LAND + 1.6 });
    const foot = new Profile(0.42, 0, 5); foot.up(0.07).torus(0.08, 0.04).out(-0.18).scotia(0.12, 0.05, -0.06).up(0.52).cavetto(0.16, 0.12).to(0, foot.y); desk.add(mesh(lathe(foot, 40), smoothPearl));
    const top = new THREE.Group(); top.position.set(0, 1.03, 0); top.rotation.x = 0.55; desk.add(top); top.add(mesh(box(1.72, 0.09, 1.02), ink)); const deskU = { uDesk: { value: new THREE.Matrix4() } };
    const scr = P.prep(new THREE.PlaneGeometry(1.56, 0.86).rotateX(-Math.PI / 2).translate(0, 0.094, 0)); top.add(mesh(scr, P.dressed(L.get('lapis', { roughness: 0.22, scale: 3.2 }), 'tesla-desk', `{ vec3 lp = ( uDesk * vec4( vWPos, 1.0 ) ).xyz; vec2 rq = vec2( lp.x + 0.78, 0.43 - lp.z ), rf = fwidth( rq ); totalEmissiveRadiance += readout( rq, 1.56, 0.86, 4.0, max( rf.x, rf.y ) ) * 0.7; }`, { pars: 'uniform mat4 uDesk;' + P.DIALS, uniforms: deskU })));
    const fr = K.frameGeometry(1.56, 0.86, P.FRAME, 0.4); fr.rotateX(-Math.PI / 2).translate(0, 0.09, 0); top.add(mesh(P.prep(fr), gold)); desk.updateMatrixWorld(true); deskU.uDesk.value.copy(top.matrixWorld).invert();
    unseen.push(desk);
  }

  // ------------------------------------------------------------------ the porch: where one comes in, three steps' height over the landing's floor and more; the picture was taken here
  {
    const n = 17, foot = 28.8, w = 3.8, front = box(37.7, PORCH - LAND - 0.3, 0.6); for (let i = 0; i < n; i++) { const e = box(w, 0.02, 0.05); place(e, [0, LAND + (PORCH - LAND) * (i + 1) / n - 0.012, foot + (FRONT - foot) * i / n + 0.022]); south.bars.push(e); } place(front, [0, LAND, FRONT + 0.3]); south.wall.push(front); const lipS = box(37.7, 0.3, 0.12); place(lipS, [0, PORCH - 0.3, FRONT - 0.06]); south.stone.push(lipS); const lipG = box(37.7, 0.05, 0.04); place(lipG, [0, PORCH - 0.36, FRONT - 0.03]); south.bars.push(lipG);
    south.stone.push(flight([0, LAND, foot], [0, PORCH, FRONT], w, { solid: true, cheek: 0.42 })); walk.stair({ from: [0, LAND, foot], to: [0, PORCH, FRONT], width: w }); walk.floor({ rect: [-18.85, FRONT, 18.85, Z1] }, PORCH, { name: 'porch' });
    for (const s of [-1, 1]) { walk.wall([s * (w / 2 + 0.34), FRONT + 0.3], [s * 26, FRONT + 0.3], { t: 0.3, y0: LAND - 0.3, y1: PORCH - 0.4 }); balustrade(Math.min(s * 2.25, s * 18.8), Math.max(s * 2.25, s * 18.8), PORCH, FRONT + 0.3);
      // the porch's flanks carry the long beam: a wall from the landing's floor to the beam, its inner face with a pilaster at each end; beyond it the gallery is closed
      const f = box(1.5, SP - 1.7 - LAND, Z1 - FRONT); place(f, [s * 19.6, LAND, (Z1 + FRONT) / 2]); south.wall.push(f); const c = box(6.0, SP - LAND, 0.6); place(c, [s * 22.8, LAND, FRONT + 0.3]); south.wall.push(c); walk.box({ x: s * 19.6, z: (Z1 + FRONT) / 2, w: 1.5, d: Z1 - FRONT, y0: LAND - 0.3 }); walk.wall([s * 20, FRONT + 0.3], [s * 26, FRONT + 0.3], { t: 0.3, y0: LAND - 0.3 }); occluders.push({ type: 'seg', x1: s * 19.6, z1: FRONT, x2: s * 19.6, z2: Z1, t: 0.75, y0: LAND, y1: SP }, { type: 'seg', x1: s * 2, z1: FRONT + 0.3, x2: s * 26, z2: FRONT + 0.3, t: 0.3, y0: LAND, y1: PORCH });
      // lapis in gold frames along the porch's face, as one sees it from below
      for (const x of [4.6, 9.4, 14.2]) { const g = K.frameGeometry(3.6, 1.5, P.FRAME, 0.6); place(g, [s * x, LAND + 1.32, FRONT - 0.005], Math.PI); south.bars.push(P.prep(g)); const p = P.prep(new THREE.PlaneGeometry(3.6, 1.5).rotateY(Math.PI)); place(p, [s * x, LAND + 1.32, FRONT - 0.02]); south.lapis = [...(south.lapis || []), p]; }
      // a bench against the wall, from which one sees the lightning over the rail
      const b = box(3.4, 0.10, 0.62), k = [-1.3, 1.3].map(d => place(box(0.26, 0.36, 0.5), [s * 13.2 + d, PORCH, Z1 - 0.55])); place(b, [s * 13.2, PORCH + 0.36, Z1 - 0.55]); south.stone.push(b, ...k); walk.box({ x: s * 13.2, z: Z1 - 0.55, w: 3.4, d: 0.62, y0: PORCH - 0.2, y1: PORCH + 0.46 });
      // the lamps beside the middle door
      const lp = new Profile(0.34, PORCH, 5); lp.up(0.08).out(-0.08).torus(0.10, 0.05).out(-0.12).to(0.045, PORCH + 0.5).to(0.035, PORCH + 2.35).to(0.11, PORCH + 2.42).to(0.13, PORCH + 2.48).to(0, PORCH + 2.48); south.bars.push(lathe(lp, 24).translate(s * 3.2, 0, 40.4)); walk.post({ x: s * 3.2, z: 40.4, r: 0.35, y0: PORCH - 0.3 });
    }
    if (south.lapis) put(mesh(merge(south.lapis), L.get('lapis', { roughness: 0.3 }), { cast: false }));
    const gate = (x, hue) => m.gateway([x, PORCH, Z1 - 0.62], [0, -1], { w: 2.0, h: 2.9, F, mat: smoothPearl, hue }); gate(0, 0.1); gate(-7.2, 0.62); gate(7.2, 0.75);
    const p = new Profile(0.10, 0.14, 5); p.up(0.05).to(0.06, 0.24).ovolo(0.16, 0.055).to(0.05, 0.62).cavetto(0.2, 0.03).torus(0.06, 0.03).to(0.10, 0.90).up(0.06); const slim = new Profile(0.10, 0.14, 1); slim.up(0.05).to(0.06, 0.24).to(0.115, 0.32).to(0.05, 0.62).to(0.08, 0.82).to(0.10, 0.90).up(0.06); const f = createField(balMats, q ? [{ geo: lathe(p, 14), mat: smoothPearl, upto: q > 1 ? 16 : 8 }, { geo: lathe(slim, 7), mat: smoothPearl, upto: 400 }] : [{ geo: lathe(slim, 6), mat: smoothPearl, upto: 400 }], { cell: 6, shadow: shadows ? 1 : -1, name: 'balusters' }); put(f.object); fields.push(f); unseen.push(f.object);
  }

  // ------------------------------------------------------------------ the far end: a loggia behind the wall, stairs in it, and over it a terrace under the great window
  {
    const { z0: a, z1: b } = LOG, w = north.wall, s = north.stone, zm = (a + b) / 2, back = box(52, TERR + 0.72, 1); place(back, [0, 0, b - 0.5]); w.push(back); walk.wall([-26, b - 0.5], [26, b - 0.5], { t: 0.5, y1: TERR + 0.9 }); occluders.push({ type: 'seg', x1: -26, z1: b - 0.5, x2: 26, z2: b - 0.5, t: 0.5, y0: 0, y1: TERR });
    const cope = box(52.2, 0.16, 1.2); place(cope, [0, TERR + 0.72, b - 0.5]); s.push(cope); for (const k of [-1, 1]) { const g = box(0.8, TERR + 0.72, a - b); place(g, [k * 25.6, 0, zm]); w.push(g); const c = box(1.0, 0.16, a - b); place(c, [k * 25.6, TERR + 0.72, zm]); s.push(c); }
    // the terrace: a slab with two wells for the stairs
    const sh = new THREE.Shape(); sh.moveTo(-25.6, -a); sh.lineTo(-25.6, -b); sh.lineTo(25.6, -b); sh.lineTo(25.6, -a); sh.closePath(); for (const k of [-1, 1]) { const o = new THREE.Path(), x0 = Math.min(k * 9.2, k * 15.5), x1 = Math.max(k * 9.2, k * 15.5); o.moveTo(x0, -a - 0.0); o.lineTo(x1, -a - 0.0); o.lineTo(x1, 58.5); o.lineTo(x0, 58.5); o.closePath(); sh.holes.push(o); }
    { const g = new THREE.ExtrudeGeometry(sh, { depth: 0.46, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, TERR - 0.5, 0); s.push(P.prep(g)); const top = P.prep(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, TERR - 0.04, 0)); put(mesh(top, P.dressed(L.get('ink', { roughness: 0.2, vein: 0.6, color: 0x17131f }), 'tesla-terrace', P.fieldLines([[0, -54, 36], [-16, -69, -9], [16, -69, -9], [0, -74, -18]], 0.03)))); }
    walk.floor({ rect: [-9.2, b, 9.2, a] }, TERR, { name: 'terrace' }); for (const k of [-1, 1]) { walk.floor({ rect: [Math.min(k * 9.2, k * SIDE), b, Math.max(k * 9.2, k * SIDE), -58.5] }, TERR); walk.floor({ rect: [Math.min(k * 15.5, k * SIDE), -58.5, Math.max(k * 15.5, k * SIDE), a] }, TERR); }
    // one step along the window, so that one can look down through it into the hall
    for (const [d, y] of [[2.15, 0.25], [1.7, 0.5], [1.25, 0.75]]) { const g = box(15, y, d); place(g, [0, TERR, a - d / 2]); s.push(g); walk.floor({ rect: [-7.5, a - d, 7.5, a] }, TERR + y); }
    for (const k of [-1, 1]) {
      s.push(flight([k * 5.6, 0, -64.75], [k * 20, LAND, -64.75], 3.4, { solid: true })); walk.stair({ from: [k * 5.6, 0, -64.75], to: [k * 20, LAND, -64.75], width: 3.4, sides: false }); rail(north.gold, [V(k * 5.75, 0.1, -63.12), V(k * 20, LAND, -63.12)], { solid: false }); walk.wall([k * 5.6, -63.08], [k * 20, -63.08], { t: 0.09, y0: -0.2, y1: LAND + 1.0 });
      const g = box(5.7, 0.5, a - b); place(g, [k * 22.75, LAND - 0.5, zm]); s.push(g); walk.floor({ rect: [Math.min(k * 20, k * SIDE), b, Math.max(k * 20, k * SIDE), a] }, LAND, { name: 'landing north' }); walk.floor({ rect: [k * 22.9 - 1.2, a - 0.1, k * 22.9 + 1.2, Z0 + 0.1] }, LAND); const sill = box(2.4, 0.3, 1.6); place(sill, [k * 22.9, LAND - 0.298, Z0 - 0.8]); s.push(sill);
      rail(north.gold, [V(k * 20.06, LAND, -63.08), V(k * 20.06, LAND, -58.42)]);
      s.push(flight([k * 20, LAND, -57.05], [k * 9.2, TERR, -57.05], 2.7)); walk.stair({ from: [k * 20, LAND, -57.05], to: [k * 9.2, TERR, -57.05], width: 2.7, sides: false, open: true }); rail(north.gold, [V(k * 20, LAND, -58.44), V(k * 9.2, TERR, -58.44)], { solid: false }); walk.wall([k * 20.06, -58.46], [k * 9.2, -58.46], { t: 0.07, y0: LAND - 0.2, y1: TERR + 1.05 }); walk.wall([k * 20, a], [k * 9.2, a], { t: 0.02, y0: LAND, y1: TERR + 1 });
      rail(north.gold, [V(k * 9.2, TERR, -58.56), V(k * 15.56, TERR, -58.56), V(k * 15.56, TERR, a - 0.05)], { y0: -0.3 });
      const bench = box(3.2, 0.12, 0.7), under = box(2.9, 0.05, 0.56), legs = [-1.15, 1.15].flatMap(d => [place(box(0.34, 0.06, 0.62), [k * 5.2 + d, TERR, -63.9]), place(box(0.2, 0.28, 0.5), [k * 5.2 + d, TERR + 0.06, -63.9])]); place(under, [k * 5.2, TERR + 0.33, -63.9]); place(bench, [k * 5.2, TERR + 0.38, -63.9]); s.push(bench, under, ...legs); walk.box({ x: k * 5.2, z: -63.9, w: 3.2, d: 0.7, y0: TERR - 0.2, y1: TERR + 0.55 });
    }
    // the bronze door to the Workshop, for whoever has it: a stone frame, and two leaves that stand open into the loggia, each with its half of the brass wheel
    if (shop) { const f = new THREE.Shape(); f.moveTo(-3.5, 0); f.lineTo(3.5, 0); f.lineTo(3.5, 9.6); f.lineTo(-3.5, 9.6); f.closePath(); arch(f, 0, 0.001, 5.4, 8.8); s.push(P.prep(new THREE.ExtrudeGeometry(f, { depth: 0.5, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 24 })).translate(0, 0, b)); walk.box({ x: 0, z: b + 0.1, w: 7.0, d: 0.2, y1: 9 });
      const leaves = [], open = 1.72, o = () => V(0, 0, 1); for (const k of [-1, 1]) {
        const leaf = new THREE.Shape(); leaf.moveTo(0, 0); leaf.lineTo(k * 2.69, 0); leaf.lineTo(k * 2.69, 6.1); for (let i = 1; i <= 16; i++) leaf.lineTo(k * Math.cos(i / 32 * Math.PI) * 2.69, 6.1 + Math.sin(i / 32 * Math.PI) * 2.69); leaf.closePath(); const g = P.prep(new THREE.ExtrudeGeometry(leaf, { depth: 0.16, bevelEnabled: false })), mb = new MeshBuilder(), half = (r, z, n = 30) => Array.from({ length: n + 1 }, (_, i) => V(k * Math.sin(i / n * Math.PI) * r, 5.0 + Math.cos(i / n * Math.PI) * r, z));
        for (const z of [-0.01, 0.17]) { P.bar(mb, [V(k * 0.05, 0, z), V(k * 0.05, 8.72, z)], 0.10, 0.10, o); for (const r of [0.7, 1.15, 1.6]) P.bar(mb, half(r, z), 0.06, 0.06, o); for (let i = 0; i <= 8; i++) { const c = k * Math.sin(i / 8 * Math.PI), e = Math.cos(i / 8 * Math.PI); P.bar(mb, [V(c * 0.7, 5 + e * 0.7, z), V(c * 1.6, 5 + e * 1.6, z)], 0.04, 0.05, o); } for (const [y0, y1] of [[0.35, 1.55], [1.8, 3.1]]) P.bar(mb, [V(k * 0.35, y0, z), V(k * 2.4, y0, z), V(k * 2.4, y1, z), V(k * 0.35, y1, z)], 0.06, 0.06, o, true); }
        // turned about its hinge until it stands a little more than square to the wall
        const turn = new THREE.Matrix4().makeTranslation(k * 2.78, 0, b + 0.52).multiply(new THREE.Matrix4().makeRotationY(k * open)).multiply(new THREE.Matrix4().makeTranslation(-k * 2.7, 0, 0)); leaves.push(g.applyMatrix4(turn)); north.gold2 = [...(north.gold2 || []), P.done(mb).applyMatrix4(turn)]; const tip = V(0, 0, 0.08).applyMatrix4(turn); walk.wall([k * 2.8, b + 0.5], [tip.x, tip.z], { t: 0.12, y1: 9 }); }
      put(mesh(merge(leaves), iron)); const deep = doorLight(st, { w: 5.4, h: 8.8, at: [0, 0, b + 0.06], out: 1, kind: 'works' }); put(deep); unseen.push(deep); }
    // for everybody else the shut door to the plateau: two leaves of bronze in the same frame
    else { const f = new THREE.Shape(); f.moveTo(-3.5, 0); f.lineTo(3.5, 0); f.lineTo(3.5, 9.6); f.lineTo(-3.5, 9.6); f.closePath(); arch(f, 0, 0.001, 5.4, 8.8); s.push(P.prep(new THREE.ExtrudeGeometry(f, { depth: 0.5, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 24 })).translate(0, 0, b)); walk.box({ x: 0, z: b + 0.25, w: 7.0, d: 0.6, y1: 9 });
      const leaf = new THREE.Shape(); leaf.moveTo(-2.7, 0); leaf.lineTo(2.7, 0); leaf.lineTo(2.7, 6.1); leaf.absarc(0, 6.1, 2.7, 0, Math.PI, false); leaf.closePath(); const g = P.prep(new THREE.ExtrudeGeometry(leaf, { depth: 0.16, bevelEnabled: false, curveSegments: 32 })).translate(0, 0, b), mb = north.gold, z = b + 0.17; put(mesh(g, copper));
      const o = () => V(0, 0, 1); P.bar(mb, [V(0, 0, z), V(0, 8.75, z)], 0.10, 0.10, o); for (const r of [0.7, 1.15, 1.6]) P.bar(mb, Array.from({ length: 60 }, (_, i) => V(Math.cos(i / 60 * TAU) * r, 5.0 + Math.sin(i / 60 * TAU) * r, z)), 0.06, 0.06, o, true); for (let i = 0; i < 16; i++) { const c = Math.cos(i / 16 * TAU), e = Math.sin(i / 16 * TAU); P.bar(mb, [V(c * 0.7, 5 + e * 0.7, z), V(c * 1.6, 5 + e * 1.6, z)], 0.04, 0.05, o); }
      for (const k of [-1, 1]) for (const [y0, y1] of [[0.35, 1.55], [1.8, 3.1]]) P.bar(mb, [V(k * 0.35, y0, z), V(k * 2.4, y0, z), V(k * 2.4, y1, z), V(k * 0.35, y1, z)], 0.06, 0.06, o, true); }
    // three lamps that stand in the loggia (their glow is what one sees through the doors from the landing) and one at the head of each stair
    const lp = new Profile(0.42, 0, 5); lp.up(0.10).out(-0.10).torus(0.12, 0.06).out(-0.14).to(0.07, 0.7).to(0.05, 3.05).to(0.20, 3.2).to(0.22, 3.28).to(0, 3.28); const lampG = lathe(lp, 24); for (const x of [-9.6, 0, 9.6]) { north.bars.push(lampG.clone().translate(x, 0, -60)); walk.post({ x, z: -60, r: 0.42, y1: 4 }); } for (const k of [-1, 1]) { P.tube(north.gold, [V(k * 25.2, LAND + 3.2, -61), V(k * 24.5, LAND + 3.2, -61), V(k * 24.5, LAND + 3.0, -61)], 0.04, 8); }
  }
  // the heaps become meshes
  for (const [r, name] of [[south, 'south'], [north, 'north']]) { const l = [mesh(merge(r.wall), wallMat, { name: name + '-wall' }), mesh(merge(r.stone), smoothPearl, { name: name + '-stone' }), mesh(merge([...r.bars, ...(r.gold2 || []), P.done(r.gold)]), gold, { name: name + '-gold' })]; put(...l); unseen.push(l[2]); }

  // ------------------------------------------------------------------ the tower and the ring
  const tw = raise({ q, crown: { y: CROWN, R: 4.55, r: 1.45 } }), tower = new THREE.Group(); tower.position.set(0, 0, T); tower.updateMatrix(); put(tower);
  tower.add(mesh(tw.copper, wire), mesh(tw.bright, bright), mesh(tw.stone, smoothPearl), mesh(tw.gold, gold), mesh(tw.dark, ink));
  { const mb = new MeshBuilder(), pts = (r, y) => Array.from({ length: q ? 128 : 64 }, (_, i, n = q ? 128 : 64) => V(Math.cos(i / n * TAU) * r, y, Math.sin(i / n * TAU) * r)); for (const b of [-0.75, -0.25, 0.35]) P.tube(mb, pts(4.55 + 1.47 * Math.cos(b), CROWN + 1.35 * Math.sin(b)), 0.045, 6, true); tower.add(mesh(P.done(mb), gold)); }
  walk.floor({ disc: [0, T, 7.4] }, 0.34); walk.floor({ disc: [0, T, 6.5] }, 0.68); walk.post({ x: 0, z: T, r: 5.62 });
  const ring = P.plasma(L, { R: RING.R, a: RING.a - 0.06, k: h.plasma, core: 0xff3a12, steps: [11, 18, 22][q] }); ring.position.set(0, RING.y, T); if (!q) { ring.geometry.dispose(); ring.geometry = new THREE.TorusGeometry(RING.R, RING.a - 0.06, 18, 90).rotateX(Math.PI / 2); } put(ring);
  const glass = new THREE.Mesh(new THREE.TorusGeometry(RING.R, RING.a, q ? 32 : 20, q ? 160 : 90).rotateX(Math.PI / 2), P.glassMaterial(0.7)); glass.position.copy(ring.position); glass.renderOrder = 9; put(glass); unseen.push(glass);
  {
    // sixteen copper hoops round the glass, each on a marble shoe; three brass rings that run with it.  Between the shoes one walks in under the glass
    const N = 16, mb = new MeshBuilder(), P0 = []; for (let i = 0; i < (q ? 48 : 26); i++) { const a = i / (q ? 48 : 26) * TAU; P0.push(V(Math.cos(a) * 1.78, Math.sin(a) * 1.78, 0)); } P.bar(mb, P0, 0.34, 0.26, (i, p) => p.clone().normalize(), true); const hoop = P.done(mb);
    const shoe = new THREE.Shape(); shoe.moveTo(-1.5, 0); shoe.lineTo(1.5, 0); shoe.lineTo(1.5, 0.35); shoe.lineTo(1.12, 0.45); shoe.lineTo(1.05, RING.y - 1.42); shoe.absarc(0, RING.y, 1.90, -0.95, Math.PI + 0.95, true); shoe.lineTo(-1.12, 0.45); shoe.lineTo(-1.5, 0.35); shoe.closePath(); const sg = P.prep(new THREE.ExtrudeGeometry(shoe, { depth: 0.56, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: q ? 24 : 9 })); sg.translate(0, 0, -0.28);
    const hp = [], sp = [], c = []; for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * TAU, x = Math.cos(a) * RING.R, z = T + Math.sin(a) * RING.R; hp.push(at(x, RING.y, z, -a)); sp.push(at(x, 0, z, -a)); c.push(at(x, RING.y + 1.94, z, -a)); walk.box({ x, z, w: 3.1, d: 0.64, ry: -a, y1: 4 }); }
    put(instanced(hoop, copper, hp), instanced(sg, smoothPearl, sp)); put(instanced(box(0.5, 0.18, 0.42), gold, c));
    const rl = new MeshBuilder(), n = q ? 160 : 96; for (const [r, y] of [[RING.R + 2.02, RING.y], [RING.R + 1.72, RING.y + 1.02], [RING.R - 1.72, RING.y + 1.02], [RING.R + 1.72, RING.y - 1.02]]) { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push(V(Math.cos(a) * r, y, T + Math.sin(a) * r)); } P.tube(rl, pts, 0.055, q ? 8 : 5, true); } put(mesh(P.done(rl), gold));
  }

  // ------------------------------------------------------------------ the discharge
  const C = V(0, CROWN, T), from = (a, up = 0.4) => V(Math.cos(a) * (4.55 + 1.45 * Math.cos(up)), CROWN + 1.35 * Math.sin(up), T + Math.sin(a) * (4.55 + 1.45 * Math.cos(up))), to = (sx, z) => V(sx * 18.55, SP + 1.65, z); void C;
  const arcs = [[0.35, 0.7, 1, 6, 11, 1], [-0.5, 0.8, 1, -18, 23, 0.9], [2.75, 0.75, -1, 6, 37, 1], [3.7, 0.9, -1, -18, 41, 0.85], [2.2, 0.6, -1, 18, 59, 0.75], [0.95, 0.9, 1, 18, 67, 0.6], [-0.95, 0.7, 1, -30, 71, 0.5]];
  const free = [[1.5, 5], [-1.6, 8], [0.1, 13], [3.2, 17], [2.4, 19], [-2.4, 29]], NA = arcs.length + free.length, sets = [0, 1].map(v => {
    const list = [], thin = q === 0;
    arcs.forEach(([a, up, s, z, seed, k], i) => { const A = from(a, up), B = to(s, z), mid = A.clone().lerp(B, 0.42); mid.y += 6.5 - 1.5 * Math.abs(z - T) / 24 + v * 1.2; tree(list, A, B, { via: mid, seed: seed + v * 101, k, w: 1, branches: 8, rough: 0.17, arc: i, thin }); });
    free.forEach(([a, seed], i) => { const A = from(a, 0.9), d = V(Math.cos(a) * 5.5, 5.5 + (seed % 3), Math.sin(a) * 5.5); tree(list, A, A.clone().add(d), { seed: seed + v * 101, k: 0.42, w: 0.6, branches: 6, rough: 0.24, arc: arcs.length + i, thin }); });
    return ribbons(engine, list, { width: q ? 0.34 : 0.27, k: h.discharge * (q ? 1 : 1.1) });
  }); for (const s of sets) put(s.object);
  const storm = turns(sets, NA), tips = arcs.flatMap(([a, up, s, z, , k]) => [{ at: to(s, z).toArray(), size: 2.2, color: 0xa98cff, k: 0.7 * k }, { at: from(a, up).toArray(), size: 2.0, color: 0xb49cff, k: 0.6 * k }]), tipGlow = sparks(engine, tips, { halo: 0.35, heart: 0.07 }); put(tipGlow);
  const idle = () => { for (const s of sets) s.object.visible = s.state.slice(0, NA).some(v => v.y > 0.002 && v.x > 0); };

  // ------------------------------------------------------------------ the table of the two coils: throw the lever, and light runs down the hall
  const lever = table({ put, walk, engine, mats: { bright, copper, gold, smoothPearl, ink, wire } });

  // ------------------------------------------------------------------ light: what falls through the open eye, the moon, and what stands in the hall
  const H = SP + R - 0.5, beam = new THREE.Group(); put(beam);
  // above the crown the light comes down whole; the crown stops most of it, and what falls past stands about the tower like a robe
  { const a = pour(st, { radius: 6.1, top: 5.4, height: H - 20.5, color: h.pour.color, strength: h.pour.crown, edge: 0.12, soft: 1.3, comb: 0.95, rays: 9, head: 1.8, headLength: 6, foot: 0, steps: q ? 13 : 5 }); a.position.set(0, 20.5, T); const b = pour(st, { radius: 8.0, top: 6.1, height: 20.5, color: h.pour.color, strength: h.pour.robe, edge: 0.25, soft: 1.2, comb: 1.0, rays: 10, head: 0.8, headLength: 4, foot: -0.5, steps: q ? 11 : 5 }); b.position.set(0, 0, T); beam.add(a, b); }
  const motes = F.motes({ radius: 6, height: 30, count: 900, beamRadius: 5.6, color: 0xffe0b0, size: 0.05, intensity: 1.0 }); motes.position.set(0, 1, T); put(motes);
  const spot = new THREE.SpotLight(h.eye.color, h.eye.k, 0, Math.atan(8.2 / H), 0.55, 0); spot.position.set(0, H + 4, T); spot.target.position.set(0, 0, T); if (q) put(spot, spot.target);
  const moon = new THREE.DirectionalLight(h.moon.color, h.moon.k); moon.position.set(...h.moon.at); moon.target.position.set(0, 0, T + 6); if (q) put(moon, moon.target); else { moon.updateMatrixWorld(); moon.target.updateMatrixWorld(); }        // on a weak machine the moon and the light from the eye are reckoned with the lamps below, without their glint
  if (shadows) { spot.castShadow = true; spot.shadow.mapSize.setScalar(q > 1 ? 2048 : 1024); spot.shadow.camera.near = 6; spot.shadow.camera.far = 60; spot.shadow.bias = -0.0003; spot.shadow.normalBias = 0.03;
    moon.castShadow = true; moon.shadow.mapSize.setScalar(q > 1 ? 4096 : 2048); const c = moon.shadow.camera; c.left = c.bottom = -52; c.right = c.top = 52; c.near = 10; c.far = 170; moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.06; }
  // filament lamps: two at every great column, on the gallery's edge
  const fl = []; for (const z of zs) for (const s of [-1, 1]) for (const d of [-3, 3]) fl.push({ at: [s * 20.35, LAND + 2.35, z + d], size: 1.3, color: 0xffa24a, k: 0.95 }); for (const s of [-1, 1]) fl.push({ at: [s * 3.2, PORCH + 2.66, 40.4], size: 1.8, color: 0xffa24a, k: 1.0 }, { at: [s * 24.5, LAND + 2.85, -61], size: 1.5, color: 0xffa24a, k: 0.95 }); put(sparks(engine, fl, { halo: 0.22, heart: 0.09 }));
  { const mb = new MeshBuilder(); P.tube(mb, [V(0, LAND + 1.0, 0), V(0, LAND + 2.15, 0)], 0.025, 6); put(instanced(P.done(mb), gold, fl.slice(0, zs.length * 4).map(l => at(l.at[0], 0, l.at[2])))); }
  put(sparks(engine, [-9.6, 0, 9.6].map(x => ({ at: [x, 3.6, -60], size: 7, color: 0xff8a40, k: 0.9 })), { halo: 0.3, heart: 0.0001 }), sparks(engine, [-9.6, 0, 9.6].map(x => ({ at: [x, 3.52, -60], size: 1.6, color: 0xffb060, k: 1 })), { halo: 0.25, heart: 0.12 }));

  // a far lamp gives its light to the stone and leaves out its glint: half the reckoning, and nobody misses it
  const wide = `#define wide( at, col, reach ) { vec3 dv = ( at ) - P; float d2 = dot( dv, dv ), k2 = d2 / ( ( reach ) * ( reach ) ), fc = dot( lampN, dv ); if ( k2 < 1.0 && fc > 0.0 ) { float fo = 1.0 - k2 * k2; reflectedLight.directDiffuse += ( col ) * ( fo * fo / max( d2, 0.05 ) * fc * inversesqrt( d2 ) * 0.318310 ) * material.diffuseColor; } }
    vec3 lampN = inverseTransformDirection( geometryNormal, viewMatrix );`;
  const lamps = { uRingK: { value: h.ring }, uBoltK: { value: h.bolt }, uLampK: { value: h.lamps }, uCoilK: lever.uniform };
  const mc = moon.color.clone().multiplyScalar(moon.intensity * 0.31831), md = moon.position.clone().sub(moon.target.position).normalize(), g3 = v => `vec3( ${v.map(n => n.toFixed(5)).join(', ')} )`;
  const small = t => q ? t : t.replace(/\blamp\(/g, 'wide(') + `\n    reflectedLight.directDiffuse += ${g3(mc.toArray())} * max( dot( lampN, ${g3(md.toArray())} ), 0.0 ) * material.diffuseColor;\n    { vec3 sv = normalize( ${g3(spot.position.toArray())} - P ); float sc = smoothstep( ${Math.cos(spot.angle).toFixed(5)}, ${Math.cos(spot.angle * (1 - spot.penumbra)).toFixed(5)}, sv.y ); if ( sc > 0.0 ) reflectedLight.directDiffuse += ${g3(spot.color.clone().multiplyScalar(spot.intensity * 0.31831).toArray())} * sc * max( dot( lampN, sv ), 0.0 ) * material.diffuseColor; }`;                                        // the low tier: the same lamps, light without glints
  // near things first, then walls, floor, roof and sky: what is hidden is not reckoned
  scene.traverse(o => { if (o.isMesh && !o.renderOrder && o.material.isMeshStandardMaterial) o.renderOrder = o === floor ? 3 : /roof|iron|wire/.test(o.material.name) ? 4 : /wall/.test(o.name) || o.material.name === 'pearlfloor' ? 2 : 0; });
  lampLight(scene, { key: 'tesla', glsl: small(wide + /* glsl */`
    if ( P.z > ${(LOG.z0 - 0.5).toFixed(1)} ) { vec2 c = P.xz - vec2( 0.0, ${T.toFixed(1)} ); float l = max( length( c ), 0.01 ); vec2 n = c / l; vec3 hot = vec3( 1.0, 0.42, 0.22 ), vio = vec3( 0.55, 0.30, 1.0 );
      lamp( vec3( n.x * ${RING.R.toFixed(1)}, ${RING.y.toFixed(2)}, ${T.toFixed(1)} + n.y * ${RING.R.toFixed(1)} ), hot * uRingK * ${q ? '1.0' : '1.5'}, 44.0 );
      ${q ? '' : 'if ( false )'} { vec2 t = vec2( - n.y, n.x ); for ( int i = -1; i <= 1; i += 2 ) { vec2 m = normalize( n + t * float( i ) * 1.1 ); wide( vec3( m.x * ${RING.R.toFixed(1)}, ${RING.y.toFixed(2)}, ${T.toFixed(1)} + m.y * ${RING.R.toFixed(1)} ), mix( hot, vio, 0.25 ) * uRingK * 0.5, 44.0 ); } }
      wide( vec3( n.x * 7.5, 25.5, ${T.toFixed(1)} + n.y * 7.5 ), vio * uBoltK, 40.0 ); }
    if ( P.z > 24.0 && P.y > 7.0 ) { lamp( vec3( sign( P.x ) * 3.2, ${(PORCH + 2.66).toFixed(2)}, 40.4 ), vec3( 1.0, 0.62, 0.32 ) * 9.0 * uLampK, 22.0 ); }
    if ( P.z < -53.0 && P.y < 13.9 ) { float xs = clamp( floor( P.x / 9.6 + 0.5 ), -1.0, 1.0 ) * 9.6; lamp( vec3( xs, 3.6, -60.0 ), vec3( 1.0, 0.5, 0.2 ) * 16.0 * uLampK, 14.0 ); lamp( vec3( sign( P.x ) * 24.5, ${(LAND + 2.85).toFixed(2)}, -61.0 ), vec3( 1.0, 0.55, 0.25 ) * 7.0 * uLampK, 13.0 ); }
    if ( P.z < 26.0 && P.z > -55.0 ) { float s = sign( P.x ), zf = mod( P.z + 6.0, 12.0 ) - 6.0, zc = P.z - zf; lamp( vec3( s * 20.35, ${(LAND + 2.35).toFixed(2)}, zc + sign( zf ) * 3.0 ), vec3( 1.0, 0.55, 0.22 ) * 3.4 * uLampK, 9.0 ); wide( vec3( s * 22.5, 5.6, zc + sign( zf ) * 6.0 ), vec3( 1.0, 0.58, 0.28 ) * 6.5 * uLampK, 9.0 ); }
    if ( uCoilK > 0.001 ) lamp( vec3( 9.5, 2.1, 15.2 ), vec3( 0.62, 0.40, 1.0 ) * 3.0 * uCoilK, 7.0 );`),
    pars: 'uniform float uRingK, uBoltK, uLampK, uCoilK;', uniforms: lamps });

  // ------------------------------------------------------------------ what lies outside: drawn only for those who stand on the terrace
  const out = plateau(engine, st, { moon: h.moon, q }); if (shop) out.object.add(farRoof()); put(out.object); zones.zone(out.object, { rect: [-30, -70, 30, -54.5] }, { y: [TERR + 0.5, 100] });

  const mirror = createMirror(engine, L, { y: 0, scale: 0.42, hide: [floor, motes, out.object, ...unseen] }), calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const col = bulbs.geometry.attributes.aC, col0 = col.array.slice(), tc = tipGlow.geometry.attributes.aC, tc0 = tc.array.slice(), M = new THREE.Matrix4(), RZ = new THREE.Matrix4(); let turned = 0, wave = 0;
  const live = (t, dt, cam) => {
    const still = calm.matches, d = Math.min(dt, 0.25); st.update(t, dt, cam); sky.update(still ? 0 : t, cam); storm.update(d, still); idle(); lever.update(d, still);
    let sum = 0; for (let i = 0; i < arcs.length; i++) { const b = storm.bright[i]; sum += b; for (let k = 0; k < 6; k++) tc.array[i * 6 + k] = tc0[i * 6 + k] * (0.15 + 0.85 * b); } tc.needsUpdate = true; lamps.uBoltK.value = h.bolt * (0.75 + 0.25 * sum / arcs.length);
    if (!still) { turned += d * 0.35; for (const { hub, list } of rotor) { RZ.makeRotationZ(turned); hub.forEach((b, i) => { M.multiplyMatrices(b, RZ); for (const l of list) l.setMatrixAt(i, M); }); for (const l of list) l.instanceMatrix.needsUpdate = true; } }
    // the wave the lever sends: bulb after bulb brightens, the nearest first, and they stay so while the coils are awake
    wave = lever.on ? Math.min(90, wave + d * 11) : Math.max(0, wave - d * 30); bulbAt.forEach((b, i) => { const far = Math.hypot(b.x - 9.5, b.z - 15.2), x = Math.min(1, Math.max(0, (wave - far) / 14)), k = 1 + x * x * (3 - 2 * x) * (0.9 / b.k); for (let j = 0; j < 6; j++) col.array[i * 6 + j] = col0[i * 6 + j] * k; }); col.needsUpdate = true;
    if (out.object.visible) out.update(t, d, still, cam);
  };

  const plan = walk.plan; walk.plan = (a, b, cap, ...more) => plan(a, b, cap ?? 40000, ...more);                       // four storeys one above another: the longest way needs more looking than the default allows
  return {
    stage: st, walk, occluders, look: NIGHT_LOOK, parts: [zones, ...fields], lever, hour: { table: HOUR, lamps, spot, moon, sky: sky.uniforms, hemi: st.hemi },
    spawn: { at: [0.7, 35.1], look: [0, 11.3, T] },
    views: { 'd-tesla-1': { pos: [0.7, 12.6, 34.3], look: [0, 11.4, T], fov: 67 }, 'd-tesla-2': { pos: [10.4, 1.75, 11.9], look: [-1.0, 8.6, T], fov: 71 } },
    stops: [
      { id: 'desk', title: 'The desk of dials', note: 'One day the readings of the real experiments will stand here; the needles and the wave are only drawn, and nothing is connected yet.', at: [2.9, LAND + 1.1, 27.9], size: [1.8, 0.9, 1.3], focus: { pos: [1.6, LAND + 1.65, 28.72], look: [2.9, LAND + 1.02, 27.7], fov: 60 } },
      { id: 'ring', title: 'The ring of fire', note: 'One day a real computation of a plasma will run in this vessel; what glows now is drawn, not computed, and it is not connected yet.', at: [4, RING.y, 3.6], size: [3, 2.6, 2.6], focus: { pos: [10.4, 1.65, 11.9], look: [-1.0, 8.6, T], fov: 71 }, far: 40 },
      { id: 'tower', title: 'The step under the tower', seat: true, note: 'One walks in under the glass and sits at the foot of the tower, with the ring all round.', at: [0, 0.8, 0.6], size: [3, 0.8, 1.2], focus: { pos: [0, 0.34, 0.95], look: [2.2, 3.0, 14], fov: 74 } },
      { id: 'lever', title: 'The two coils', sub: 'click the lever', note: 'Throw the lever and the two coils wake each other, then the lamps along the galleries follow, one after another; it is a play of light, not an experiment.', at: [9.5, 1.5, 15.2], size: [2.6, 1.9, 1.1], focus: { pos: [9.2, 1.65, 18.1], look: [9.0, 2.2, 10], fov: 60 }, act: () => lever.throw() },
      { id: 'power', title: 'The power house', note: 'One day each of these machines will turn as fast as one of the laboratory’s real computers works; they are not connected yet and turn by themselves.', at: [-22.8, 2, -12], size: [4, 3.6, 5], focus: { pos: [-21.6, 1.65, -6.1], look: [-23.4, 1.95, -12], fov: 66 } },
      { id: 'gallery', title: 'Beside the lightning', note: 'From the gallery one stands level with the discharge; it grows, hangs and fades slowly, and never flashes. The great bulbs along the wall answer the lever on the floor below.', at: [20.35, LAND + 1, -24], size: [0.6, 1.2, 3], focus: { pos: [21.2, LAND + 1.65, -24], look: [0, 14.5, -5], fov: 70 } },
      ...(shop ? [] : [{ id: 'bay', title: 'The shut door', note: 'Behind it a bay for engines and rockets is planned, worked out by formula; it is not built yet and the door stays shut.', at: [0, 3, -66.2], size: [5.4, 6, 0.8], focus: { pos: [-2.4, 1.65, -57.4], look: [0, 4.2, -66.5], fov: 66 } }]),
      { id: 'window', title: 'The great window', note: 'From the terrace one looks back through the window into the hall.', at: [0, 16.4, -54.4], size: [5, 2.4, 1], focus: { pos: [0.4, TERR + 0.75 + 1.65, -56.05], look: [0, 14.2, T], fov: 66 } },
      { id: 'storm', title: 'The far storm', seat: true, note: 'A bench over the dry plateau; the storm stays where it is, a long way off.', at: [5.2, TERR + 0.6, -63.9], size: [3.2, 0.8, 0.9], focus: { pos: [5.2, TERR, -63.9], look: [-14, TERR + 9, -160], fov: 66 } },
    ],
    doors: [{ to: HOME, at: [0, PORCH, Z1 - 0.62], out: [0, -1], r: 0.95, h: 2.9, w: 2.0 }, { to: 'einstein', at: [-7.2, PORCH, Z1 - 0.62], out: [0, -1], r: 0.95, h: 2.9, w: 2.0 }, { to: 'dojo', at: [7.2, PORCH, Z1 - 0.62], out: [0, -1], r: 0.95, h: 2.9, w: 2.0 },
      ...(shop ? [{ to: { half: 'works' }, title: 'The Workshop', sub: 'where things are made', at: [0, 0, -65.6], out: [0, 1], r: 0.95, w: 5.4, h: 6 }] : [])],
    arrivals: shop ? { works: { at: [0, -62.2], look: [0, 3, -30] } } : {},
    ways: {
      down: [[0, 30.5, 9.1], [-1.0, 28.0, LAND], [0.8, 20], [0, 9, 0]],
      around: [[0, 9, 0], [-14.6, -6, 0], [0, -21, 0], [14.6, -6, 0], [10.2, 12.4, 0]],
      under: [[0, 9, 0], [0, 1.0, 0.34], [-6.9, -6, 0.34], [0, -13, 0.34], [0, -22, 0]],
      west: [[-12, 29, LAND], [-22, 24, LAND], [-21.8, -20, LAND], [-22.9, -57, LAND], [-14, -57.05, 11.3], [0, -61, TERR], [0.3, -56.2, TERR + 0.75]],
      east: [[21.5, 28.5, LAND], [21.8, -40, LAND], [22.9, -62, LAND], [12, -64.75, 3.6], [3, -62, 0], [0, -50, 0], [22, -42, 0]],
    },
    update(t, dt, cam) { live(t, dt, cam); mirror.render(cam, scene); },
    afterPlace(eng) {
      ownEnvironment(eng, st, [9, 13, 10], h.env, [beam, motes, sets[0].object, sets[1].object, ring, glass, floor]); mirror.warm(eng.camera, scene); stillShadows(eng);
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
/** A marble table with two small coils in tune, brothers of the great tower, and between them a brass lever. */
function table({ put, walk, engine, mats }) {
  const X = 9.5, Z = 15.2, TOP = 0.92, g = { bright: [], copper: [], gold: [], stone: [], ink: [] };
  { const t = box(2.5, 0.10, 0.95); place(t, [0, TOP - 0.10, 0]); g.ink.push(t); const u = box(2.3, 0.10, 0.78); place(u, [0, TOP - 0.2, 0]); g.stone.push(u); for (const x of [-0.85, 0.85]) { const f = new THREE.Shape(); f.moveTo(-0.34, 0); f.lineTo(0.34, 0); f.lineTo(0.34, 0.1); f.quadraticCurveTo(0.2, 0.16, 0.18, 0.4); f.quadraticCurveTo(0.2, 0.62, 0.34, TOP - 0.2); f.lineTo(-0.34, TOP - 0.2); f.quadraticCurveTo(-0.2, 0.62, -0.18, 0.4); f.quadraticCurveTo(-0.2, 0.16, -0.34, 0.1); f.closePath(); g.stone.push(P.prep(new THREE.ExtrudeGeometry(f, { depth: 0.2, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 })).translate(0, 0, -0.1).rotateY(Math.PI / 2).translate(x, 0, 0)); } const e = box(2.52, 0.018, 0.97); place(e, [0, TOP - 0.045, 0]); g.gold.push(e); }
  for (const x of [-0.85, 0.85]) {
    const b = new Profile(0.26, TOP, 5); b.up(0.05).torus(0.05, 0.025).out(-0.05).up(0.03).to(0, b.y); g.stone.push(lathe(b, 40).translate(x, 0, 0));
    const w = []; for (let i = 0; i <= 120; i++) { const t = i / 120; w.push([0.105 + 0.006 * Math.abs(Math.sin(i / 2 * Math.PI)), TOP + 0.12 + t * 0.62, i % 2 ? 0 : 0.5]); } g.copper.push(lathe(w, 32).translate(x, 0, 0));
    const mb = new MeshBuilder(), pt = []; for (let i = 0; i <= 200; i++) { const t = i / 200, a = t * 4.5 * TAU, r = 0.17 + 0.09 * t; pt.push(V(x + Math.cos(a) * r, TOP + 0.15 + 0.10 * t, Math.sin(a) * r)); } P.tube(mb, pt, 0.010, 6); g.bright.push(P.done(mb));
    const cr = new THREE.TorusGeometry(0.17, 0.065, 18, 48).rotateX(Math.PI / 2); g.bright.push(P.prep(cr).translate(x, TOP + 0.80, 0)); const cap = lathe([[0.11, TOP + 0.74, 0, true], [0.17, TOP + 0.76, 0], [0.17, TOP + 0.84, 0], [0.0, TOP + 0.87, 0, true]], 32); g.copper.push(cap.translate(x, 0, 0)); g.bright.push(P.prep(new THREE.SphereGeometry(0.055, 20, 14)).translate(x, TOP + 0.93, 0));
  }
  // the switch: a slate, two jaws, and the lever with its round grip
  { const s = box(0.34, 0.035, 0.52); place(s, [0, TOP, 0.12]); g.stone.push(s); for (const d of [-0.07, 0.07]) { const j = box(0.03, 0.14, 0.09); place(j, [d, TOP + 0.03, 0.02]); g.gold.push(j); } }
  const arm = new MeshBuilder(); P.tube(arm, [V(-0.05, 0, 0), V(-0.05, 0.30, 0)], 0.012, 8); P.tube(arm, [V(0.05, 0, 0), V(0.05, 0.30, 0)], 0.012, 8); P.tube(arm, [V(-0.06, 0.29, 0), V(0.06, 0.29, 0)], 0.014, 8); P.tube(arm, [V(0, 0.29, 0), V(0, 0.40, 0)], 0.022, 10); const grip = merge([P.done(arm), P.prep(new THREE.SphereGeometry(0.042, 20, 14)).translate(0, 0.42, 0)]);
  const group = new THREE.Group(); group.position.set(X, 0, Z); group.updateMatrixWorld(true); put(group);
  group.add(mesh(merge(g.bright), mats.bright), mesh(merge(g.copper), mats.copper), mesh(merge(g.gold), mats.gold), mesh(merge(g.stone), mats.smoothPearl), mesh(merge(g.ink), mats.ink)); const hand = mesh(grip, mats.gold, { cast: false }); hand.position.set(0, TOP + 0.10, 0.02); hand.matrixAutoUpdate = true; group.add(hand); walk.box({ x: X, z: Z, w: 2.5, d: 0.97, y1: 2 });
  // the answer: a thin thread of light between the two crowns, and a breath of violet on each
  const list = []; const a = V(X - 0.85, TOP + 0.98, Z), b = V(X + 0.85, TOP + 0.98, Z), mid = V(X, TOP + 1.42, Z); [3, 8].forEach((seed, i) => tree(list, a, b, { via: mid.clone().add(V(0, i * 0.12, 0.05 - i * 0.1)), seed, k: 0.9 - i * 0.3, w: 0.8, branches: 5, rough: 0.12, arc: i }));
  const thread = ribbons(engine, list, { width: 0.05, k: 0 }); thread.object.userData.soft = true; put(thread.object); const glow = sparks(engine, [{ at: a.toArray(), size: 0.8, color: 0xa98cff }, { at: b.toArray(), size: 0.8, color: 0xa98cff }], { halo: 0.4, heart: 0.08 }), gc = glow.geometry.attributes.aC, g0 = gc.array.slice(); gc.array.fill(0); put(glow);
  const uniform = { value: 0 }; let on = false, k = 0, clock = 0, pull = 0, held = null;
  return {
    uniform, get on() { return on; }, throw() { on = !on; },
    /** For a hand that throws it (attend.js): where its round grip is; and how far it is drawn while somebody holds it (0 .. 1), or null. */
    grip(out) { return hand.localToWorld(out.set(0, 0.42, 0)); }, take(v) { held = v; },
    update(dt, still) {
      if (!still) clock += dt; pull = held ?? pull + ((on ? 1 : 0) - pull) * Math.min(1, dt * 5); k = on ? Math.min(1, k + dt / 2.2) : Math.max(0, k - dt / 1.6); const s = k * k * (3 - 2 * k);
      hand.rotation.x = 0.95 - 1.15 * pull; thread.state.forEach(v => v.set(on ? Math.min(1.1, k * 1.15) : 1.1, on ? 1 : s)); thread.uniforms.uK.value = 0.8 * (on ? Math.min(1, k * 4) : s); thread.uniforms.uT.value = clock * 1.6; uniform.value = s * (0.9 + 0.1 * Math.sin(clock * 1.7)); for (let i = 0; i < 6; i++) gc.array[i] = g0[i] * s * 0.8; gc.needsUpdate = true;
    },
  };
}
