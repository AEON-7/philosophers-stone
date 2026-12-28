// The Forge (#/forge): where the model itself is remade.  A round foundry hall cut into the mountain behind the plaza's
// dormant gate: basalt piers under a coffered dome, a smoke-hole over the Great Anvil, two crucibles, the refusal map in its
// apse, three moulds on a casting channel, ingot racks, and the hearth with its bellows.  The owner tags replies in
// conversation; here those tags arrive as metal.  Every number shown is a count from the server (docs/FORGE.md): nothing
// here is text and nothing is invented.  Three states (forge-core.js): sealed (not the owner), cold (no counts), lit; and
// waiting, before the server has answered at all: as dark as sealed, but it does not say "sealed".
// Built once; a poll only restyles (visibility, uniforms, heights, instance counts, light intensities).
//
// Address switches, for looking at the hall without a forge (honoured only on a local address: core/local.js):
//   ?forge=demo          the made-up counts of core/forge-fixture.js (one more tag every second look)
//   ?forge=demo&forgelooks=18   take that many looks before the first one shown (18 fills both crucibles; 22 readies a second mould)
//   ?forge=cold          treat the visitor as the owner of a forge with no settings file: the cold hall, with its reason
import { THREE } from '../core/engine.js';
import { HeightFog, setFogSun } from '../core/glsl.js';
import { createMirror } from '../core/reflect.js';
import { Profile, merge, place, TAU } from '../core/geo.js';
import { placePart, hitProxy, groundOf } from './place.js';
import { demoSwitch } from '../core/local.js';
import { look as readLook, waiting as waitingLook, strikes, words, NEED, SHOWN, MOULD_NAMES } from './forge-core.js';
import * as P from './forge-parts.js';

// ------------------------------------------------------------------------------------------------ layout (metres; +Z is south)
const RI = 22, TD = 3, RO = RI + TD, SPRING = 13, HOLE = 3;             // inside radius, wall, springline, the 6 m smoke-hole
const PIER_R = 18.3, PIERS = 12;                                         // piers stand on the half-bays, so every axis is open
const DAIS = { r: 5.1, n: 3, rise: 0.16, run: 0.6 }, DAIS_Y = DAIS.n * DAIS.rise;
const CRU_X = 9.6;                                                       // crucibles west (talks) and east (stones) of the dais
const DOOR = { w: 6.4, h: 8.2 };
const VEST = { w: 10.8, h: 9.4, z0: 24.5, z1: 36.8 }, GATE_Z = 33.6, SPAWN_Z = 17.6;     // the visitor arrives just inside the door, clear of the piers
const APSE = { w: 11, h: 11, r: 5.5, y: 0.3 }, APSE_Z = -Math.sqrt(RO * RO - APSE.r * APSE.r), MAP_Z = -23.5, MAP_Y = APSE.y + 5.4;
const TAP_Z = -5.75, MAN_Z = -11.2, MOULD_Z = -14.2, MOULD_X = [-4.2, 0, 4.2], MOULD_KEYS = ['refresh_map', 'hunt', 'train_cycle'];
const HALF = Math.PI / 2, DEG = Math.PI / 180;
const HEARTH_A = 240 * DEG;
// The racks: four tall stands side by side in one bay of the south-east wall (the 30 degree arch, between the piers at 15 and
// 45 degrees), on a chord RACK_U metres out along the bay's axis, in the order pairs, bad, good, gold as seen from the hall.
// Between those piers' shafts there are only 6.8 m (5.7 m between their plinths), so the row (7.3 m) stands behind the pier
// line, in the bay's recess: there it keeps 0.58 m from either plinth and 1.1 m from the wall, and from its stop 8 to 10 m
// back the two piers leave 8.7 m of it in view.  `v`: each stand's place along the chord (+ to the right, seen from the hall).
const RACK_A = 30 * DEG, RACK_U = 20.3, RACK_PITCH = 1.9;
const RACKS = [{ key: 'pairs', v: -1.5, pairs: true }, { key: 'bad', v: -0.5 }, { key: 'good', v: 0.5 }, { key: 'gold', v: 1.5 }].map(r => ({ ...r, v: r.v * RACK_PITCH }));
const bayAt = (u, v, a = RACK_A) => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];   // the bay's frame: u out along its axis, v along the wall
// the wall's twelve bays: an arch with a roundel in each but the door's, the apse's and the hearth's.  The door carries its roundel
// over the lintel, the hearth on its chimney breast; the apse holds the Map.
const EMBLEMS = { 0: 'ingot', 30: 'hammer', 60: 'tongs', 90: 'key', 120: 'wheel', 150: 'spearhead', 180: 'crucible', 210: 'bellows', 240: 'flame', 300: 'anvil', 330: 'ring' };
const ARCHES = [0, 30, 60, 120, 150, 180, 210, 300, 330].map(d => d * DEG);

const COL = {
  ember: new THREE.Color(0xff8a3a), gold: new THREE.Color(0xffb44a), steel: new THREE.Color(0x9fc8ff), cold: new THREE.Color(0x9fb8e8),
  keyWarm: new THREE.Color(0xffd0a0), keyCold: new THREE.Color(0xa8c2ff), off: new THREE.Color(0x070708),
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
const facing = a => Math.atan2(-Math.cos(a), -Math.sin(a));              // the turn that points a Part's +Z at the hall's centre

export async function build(ctx, params = {}) {
  const { engine, M, K, F, labels, api, nav } = ctx;
  const tier = engine.tier, shadows = tier.shadows > 0, low = tier.name === 'low';
  const scene = new THREE.Scene();
  const hall = new THREE.Group(); hall.name = 'forge';              // everything the floor reflects, and every light (one light set in both passes)
  const roof = new THREE.Group(); roof.name = 'dome'; hall.add(roof);   // lifted off for the Oracle; holds no light
  scene.add(hall);
  const sky = ctx.createSky('ember'); scene.add(sky.object);
  scene.environment = sky.env; scene.environmentIntensity = 0.6;
  setFogSun(sky.sunDir, new THREE.Color(0x000000), 0, 0);
  scene.fog = new HeightFog(new THREE.Color(0x140b08), 0.0035, 0.03);   // a little smoke hanging in the hall
  const time = { value: 0 }, pxScale = { value: 800 };
  const timers = [];
  let disposed = false, built = null, settled = false;

  // ---------------------------------------------------------------------------------------------- data (first look)
  const mode = demoSwitch('forge', ctx.query), demo = mode === 'demo', coldSwitch = mode === 'cold';
  const soft = async fn => { try { return await fn(); } catch (e) { return null; } };
  const asks = [];                                         // when the hall asked /x/forge (page time, ms): for tests
  // a look, or null when the server did not answer: only the server's own "not the owner" seals the hall, so a dropped
  // request (a restart, a timeout) keeps the last look instead of sealing the owner's forge for a poll or two
  const takeLook = async () => {
    // ?forge=cold: no request is made; the hall is shown as the owner would find it before any settings exist
    if (coldSwitch) return readLook({ allowed: true, configured: false, reason: 'not configured', personas: [] }, { connected: false, reason: 'not configured', detail: 'no settings file' });
    asks.push(Math.round(performance.now())); if (asks.length > 40) asks.splice(0, 20);
    const f = await soft(() => api.x.forge());
    if (!f) return null;
    if (f.allowed !== true) return readLook(f, null);
    return readLook(f, await soft(() => api.x.forgeStatus()), { demo });
  };
  if (demo) { const n = clamp(Math.floor(Number(demoSwitch('forgelooks', ctx.query)) || 0), 0, 400); for (let i = 0; i < n; i++) await soft(() => api.x.forgeStatus()); }
  const born = Date.now();
  const first = await Promise.race([takeLook(), new Promise(r => setTimeout(() => r(null), 7000))]);
  let cur = first || waitingLook();                        // no answer yet: the hall waits (dark), it is not sealed

  // ---------------------------------------------------------------------------------------------- materials
  const mat = {
    wall: M.get('travertine', { color: 0x343233, bump: 0.6, ashlar: { radial: true, course: 1.06, block: 2.5, joint: 0.004, strength: 0.5 } }),
    pier: M.get('travertine', { color: 0x3a3838, bump: 0.6, ashlar: { radial: true, course: 0.98, block: 3.4, joint: 0.004, strength: 0.4 } }),
    trim: M.get('travertine', { color: 0x413e3d, bump: 0.35 }),
    rock: M.get('travertine', { color: 0x211f1e, bump: 1.5, scale: 0.6 }),
    step: M.get('travertine', { color: 0x2b292a, bump: 0.4, roughness: 0.5 }),
    paving: M.get('paving', { tint: 0x4a4644, pattern: { kind: 'grid', w: 1.8, d: 1.2 } }),
    iron: M.get('gold', { color: 0x565960, roughness: 0.48 }),
    pot: M.get('bronze', { color: 0x3a2c22, roughness: 0.5 }),
    bronze: M.get('bronze'), gold: M.get('gold'),
    steel: M.get('gold', { color: 0xc6d0e2, roughness: 0.22 }),
    slag: M.get('travertine', { color: 0x2a2320, bump: 1.8, roughness: 0.95, scale: 2.5 }),
    ore: M.get('travertine', { color: 0x3a2a22, bump: 1.6, scale: 2.0 }),
    wood: M.get('bark', { color: 0x3a2a1e }), leather: M.get('bark', { color: 0x4c2c1c, bump: 0.5 }),
    sand: M.get('travertine', { color: 0x1c1917, bump: 1.4, roughness: 0.96, scale: 3 }),
    panel: M.get('bronze', { color: 0x3b2619, roughness: 0.6 }),
    field: M.get('bronze', { color: 0x231812, roughness: 0.62 }),           // the roundels' dark ground, so the gilt emblem reads
    // private instances (a tag keeps them out of other realms' hands): their glow is driven from here
    cell: M.get('obsidian', { roughness: 0.14, emissive: 0xff8436, emissiveIntensity: 0, tag: 'forge-map' }),
    blade: M.get('gold', { color: 0xfff0d2, roughness: 0.2, emissive: 0xffd08a, emissiveIntensity: 0.3, tag: 'forge-blade' }),
    billet: M.get('gold', { color: 0x2b2b30, roughness: 0.6, tag: 'forge-billet' }),
    rim: M.get('gold', { color: 0xd9a35a, roughness: 0.32, emissive: 0xff7a26, emissiveIntensity: 0, tag: 'forge-rim' }),          // the roundels' rims: they glow when the forge is lit
    inlay: M.get('bronze', { color: 0xb07a48, roughness: 0.34, tag: 'forge-inlay' }),
    // the ingots on the racks: the racks stand in the arches' shade, so in a lit hall the metal gives a little light of its own
    // (each rack's own instanced mesh already: no new draw call), enough that a full shelf reads from a sparse one
    ingotGold: M.get('gold', { emissive: 0xffa040, emissiveIntensity: 0, tag: 'forge-ingot-gold' }),
    ingotSteel: M.get('gold', { color: 0xc6d0e2, roughness: 0.22, emissive: 0x9fc8ff, emissiveIntensity: 0, tag: 'forge-ingot-steel' }),
    ingotSlag: M.get('travertine', { color: 0x2a2320, bump: 1.8, roughness: 0.95, scale: 2.5, emissive: 0xff5a20, emissiveIntensity: 0, tag: 'forge-ingot-slag' }),
  };
  // the inlay lies 6 mm over the floor: pull it a few depth units forward too, so it never shimmers at a grazing look
  mat.inlay.polygonOffset = true; mat.inlay.polygonOffsetFactor = -1; mat.inlay.polygonOffsetUnits = -4;
  const molten = o => P.moltenMaterial(time, M.uniforms.uNoiseA, o);
  const own = [];                                         // materials, geometries and textures made here: freed in dispose
  const keep = x => { own.push(x); return x; };

  // ---------------------------------------------------------------------------------------------- bags
  const colliders = [], occluders = [], interactables = [], pois = [], triggers = [], toGround = [], scopeSlots = [];
  const put = (part, t = {}) => { const p = placePart(hall, part, t); colliders.push(...p.colliders); occluders.push(...(p.occluders || [])); return p; };
  const fixed = m => { m.matrixAutoUpdate = false; m.updateMatrix(); return m; };

  // ---------------------------------------------------------------------------------------------- the hall
  // The floor is the kit's polished nero, honed a little: a mirror-bright floor turns each of the four lamps into a blown-out
  // puddle of glare, and this one still holds the fire.  One ring of inlay at the foot of the dais, slabs beyond the piers.
  const floorMat = M.get('nero', { mirror: !low, roughness: 0.5, pattern: { seed: 2.45, sectileIn: 99, sectileOut: 99, cells: 24, styIn: PIER_R - 1.75, styOut: PIER_R - 1.4, slabs: 36, ringStep: 2.2, inlay: 0.5, cx: 0, cz: 0 } });
  const floor = { object: K.mesh(keep(new THREE.CircleGeometry(RO + 0.2, 128).rotateX(-HALF)), floorMat, { cast: false, name: 'floor' }) };
  hall.add(floor.object);
  // the bronze inlay: rings at six and fourteen metres, a spoke to each pier's base, a star where they cross (echoing the coffers)
  const inlay = K.mesh(keep(P.inlayGeo([6, 14], Array.from({ length: PIERS }, (_, k) => (k + 0.5) * TAU / PIERS), DAIS.r + 0.5, PIER_R - 1.45)), mat.inlay, { cast: false, name: 'inlay' });
  hall.add(inlay);
  const drum = K.drum({ radius: RI, height: SPRING, thickness: TD, detail: tier.detail,
    doors: [{ angle: HALF, width: DOOR.w, height: DOOR.h }, { angle: -HALF, width: APSE.w, height: APSE.h }],
    niches: ARCHES.map(a => ({ angle: a > Math.PI ? a - TAU : a, width: P.ARCH.w, height: P.ARCH.spring + P.ARCH.w / 2 - P.ARCH.sill, sill: P.ARCH.sill, depth: P.ARCH.depth })),
    stone: mat.wall, outerStone: mat.rock });
  put(drum);
  {
    // dado and springline cornice; the dado stops at the two openings
    const hs = Math.asin(DOOR.w / 2 / RI) + 0.02, ha = Math.asin(APSE.w / 2 / RI) + 0.02;
    const base = new Profile(RI, 0, 3); base.to(RI - 0.16, 0).up(0.3, 0.4).cyma(0.12, 0.13, true).to(RI, base.y);
    hall.add(K.ringMolding(base.pts, { arcs: [[HALF + hs, 3 * HALF - ha], [3 * HALF + ha, HALF - hs + TAU]], stone: mat.trim, segs: 160 }).object);
    const cor = new Profile(RI, -1.0, 4); cor.to(RI - 0.05, -1.0).up(0.3).out(-0.05).up(0.25).ovolo(0.12, -0.14).up(0.08).out(-0.42).up(0.2).cyma(0.14, -0.12).to(RI, cor.y);
    const c = K.ringMolding(cor.pts, { stone: mat.trim, segs: 192 }); c.object.position.y = SPRING; c.object.updateMatrix(); c.object.updateMatrixWorld(true); hall.add(c.object);
  }
  // the arcade: every bay's arch, and the roundels (in the arches, over the door, on the hearth's breast) in three draws for the lot
  const roundels = { field: [], rim: [], relief: [] };
  const bayFrame = (a, r = RI) => new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), facing(a)), new THREE.Vector3(1, 1, 1));
  const emblemAt = [];                                       // each roundel's centre (world), for tests: labels keep clear of them
  const addRoundel = (kind, m4) => { const g = P.roundelGeo(kind); for (const k of Object.keys(roundels)) roundels[k].push(g[k].applyMatrix4(m4)); emblemAt.push(new THREE.Vector3().setFromMatrixPosition(m4).toArray()); };
  {
    const stone = [], trim = [], bay = P.archBay(RI);
    for (const a of ARCHES) {
      const m4 = bayFrame(a);
      stone.push(bay.stone.clone().applyMatrix4(m4)); trim.push(bay.trim.clone().applyMatrix4(m4));
      addRoundel(EMBLEMS[Math.round(a / DEG)], m4.clone().multiply(new THREE.Matrix4().makeTranslation(0, P.ARCH.roundel, -P.ARCH.depth)));
    }
    bay.stone.dispose(); bay.trim.dispose();
    const door = bayFrame(HALF); trim.push(P.doorFrame(RI, DOOR.w, DOOR.h).applyMatrix4(door));
    addRoundel(EMBLEMS[90], door.clone().multiply(new THREE.Matrix4().makeTranslation(0, DOOR.h + 2.05, 0.04)));
    hall.add(K.mesh(keep(merge(stone)), mat.wall, { name: 'arcade' }), K.mesh(keep(merge(trim)), mat.trim, { name: 'arcade-trim' }));
  }
  const dome = K.dome({ radius: RI, height: 12, springY: SPRING, oculus: HOLE, wall: TD, extBase: 2.0, drumOuter: RO, rings: 4, coffers: 24, detail: tier.detail,
    ribStone: mat.trim, panel: mat.panel, rosette: 'gold', outer: mat.rock });
  roof.add(dome.object); occluders.push(...dome.occluders.map(o => ({ ...o, roof: true })));
  const holeTop = dome.info.yOut;

  // the mountain the hall is cut into.  Nothing of it is seen from the floor: it is the ground the Oracle's cut-away sits in
  { const rock = fixed(new THREE.Mesh(keep(P.rockGeo(RO - 0.05, 150, SPRING - 0.04)), mat.rock)); rock.frustumCulled = false; scene.add(rock); }
  // the wall's cut top, shown only while the dome is lifted: the kit's drum has no upper face, and the eye above would see through it
  const wallTop = fixed(new THREE.Mesh(keep(new THREE.RingGeometry(RI + 0.02, RO + 0.3, 96).rotateX(-HALF).translate(0, SPRING + 0.01, 0)), mat.trim)); wallTop.visible = false; scene.add(wallTop);

  // twelve piers with bronze collars, the ring they carry with its gilt key, and an iron cresset on each
  const pierAngles = Array.from({ length: PIERS }, (_, k) => (k + 0.5) * TAU / PIERS);
  const cressetMat = keep(molten({ hot: 0xffb050, deep: 0xc83a08, intensity: 0, flow: [0.02, -0.03], crust: 0.45, bias: 0, scale: 9 }));
  const flameSpots = [];                                     // every flame in the hall's air: the cressets', then the corona's
  {
    const cr = P.cressetGeo(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const ring = (geo, material, cast) => {
      const im = new THREE.InstancedMesh(keep(geo), material, PIERS);
      pierAngles.forEach((a, k) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); im.setMatrixAt(k, m4.compose(new THREE.Vector3(Math.cos(a) * PIER_R, 0, Math.sin(a) * PIER_R), q, one)); });
      im.castShadow = cast && shadows; im.receiveShadow = shadows; im.frustumCulled = false; im.matrixAutoUpdate = false;
      hall.add(im); return im;
    };
    ring(P.pierGeo(), mat.pier, true); ring(P.collarGeo(), mat.bronze, false); ring(cr.iron, mat.iron, false); ring(cr.coals, cressetMat, false);
    for (const a of pierAngles) { const [x, z] = polar(a, PIER_R + cr.flame[0]); flameSpots.push([x, cr.flame[1], z]); }
    const EH = 1.9, ent = K.entablature({ radius: PIER_R, height: EH, width: P.PIER.d, stone: mat.trim, detail: tier.detail });
    ent.object.position.y = P.PIER.h; ent.object.updateMatrix(); ent.object.updateMatrixWorld(true); hall.add(ent.object);
    // the frieze's gilt meander, on both faces: one canvas, one material (the kit's frieze runs from 0.33 to 0.6 of the height)
    const key = keep(P.meanderTexture()), off = P.PIER.d / 2 + 0.01 * EH + 0.006, y0 = P.PIER.h + 0.34 * EH, y1 = P.PIER.h + 0.59 * EH;
    const band = keep(new THREE.MeshStandardMaterial({ map: key, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
    for (const r of [PIER_R - off, PIER_R + off]) {
      const m = new THREE.Mesh(keep(P.bandGeo(r, y0, y1, Math.round(TAU * r / (y1 - y0) / 8))), band);
      m.receiveShadow = shadows; m.matrixAutoUpdate = false; m.updateMatrix(); m.name = 'meander'; hall.add(m);
    }
    for (const a of pierAngles) {
      const [x, z] = polar(a, PIER_R);
      colliders.push({ type: 'circle', x, z, r: 1.42 });
      occluders.push({ type: 'circle', x, z, r: 1.0, y0: 0, y1: P.PIER.h });
    }
    occluders.push({ type: 'ring', x: 0, z: 0, r: PIER_R, t: P.PIER.d / 2, y0: P.PIER.h, y1: P.PIER.h + EH });
  }

  // the corona: a bronze ring hung on twelve chains under the smoke-hole, the shaft falling through it onto the anvil
  const coronaCoal = keep(molten({ hot: 0xffb050, deep: 0xc83a08, intensity: 0, flow: [0.02, -0.03], crust: 0.45, bias: 0, scale: 9 }));
  {
    const domeY = r => SPRING + 12 * Math.sqrt(Math.max(0, 1 - (r / RI) ** 2));
    const g = P.coronaGeo(domeY, { links: !low });
    const band = K.mesh(keep(g.bronze), mat.bronze, { name: 'corona' }); hall.add(band);
    hall.add(fixed(new THREE.Mesh(keep(g.coals), coronaCoal)));
    if (g.link) {
      const im = new THREE.InstancedMesh(keep(g.link), mat.bronze, g.links.length);
      g.links.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = shadows; im.frustumCulled = false; im.matrixAutoUpdate = false; im.name = 'chains'; hall.add(im);
    }
    flameSpots.push(...g.flames);
  }

  // the entrance passage and the gate home
  {
    hall.add(fixed(new THREE.Mesh(keep(P.vestibuleGeo(VEST.w, VEST.h, VEST.z0, VEST.z1)), mat.rock)));
    const sill = P.slab(VEST.w, 0.2, VEST.z1 - VEST.z0, 0.01); place(sill, [0, -0.17, (VEST.z0 + VEST.z1) / 2]);       // 3 cm proud of the hall floor: a threshold, not a seam
    const sm = fixed(new THREE.Mesh(keep(sill), mat.paving)); sm.receiveShadow = shadows; hall.add(sm);
    for (const sx of [-1, 1]) {
      colliders.push({ type: 'seg', x1: sx * (DOOR.w / 2 + 0.2), z1: 21.6, x2: sx * (DOOR.w / 2 + 0.2), z2: VEST.z0 + 0.3, t: 0.2 });
      colliders.push({ type: 'seg', x1: sx * (VEST.w / 2 + 0.3), z1: VEST.z0, x2: sx * (VEST.w / 2 + 0.3), z2: VEST.z1, t: 0.3 });
      occluders.push({ type: 'seg', x1: sx * (VEST.w / 2 + 0.3), z1: VEST.z0, x2: sx * (VEST.w / 2 + 0.3), z2: VEST.z1, t: 0.3, y0: 0, y1: VEST.h });
    }
    colliders.push({ type: 'seg', x1: -VEST.w / 2, z1: VEST.z1 + 0.3, x2: VEST.w / 2, z2: VEST.z1 + 0.3, t: 0.3 });
    const gate = K.gate({ width: 4.8, height: 7.6, hue: 0.6, stone: mat.trim });
    put(gate, { x: 0, z: GATE_Z, rot: Math.PI });
    triggers.push({ x: 0, z: GATE_Z - 0.2, r: 2.0, go: '#/hall' });
  }

  // the apse: a raised floor, the half-dome behind, and the Map standing in its mouth
  const mapRing = P.mapRing(K, { bronze: mat.bronze, stone: mat.trim }, 5.4);
  let cells;
  {
    const ag = P.apseGeo(APSE.r, APSE.h - APSE.r); place(ag, [0, 0, APSE_Z]);
    hall.add(fixed(new THREE.Mesh(keep(ag), mat.wall)));
    const pg = P.slab(APSE.w + 0.4, APSE.y, 9.6, 0.04); place(pg, [0, 0, -21.0 - 4.8]);
    const pm = fixed(new THREE.Mesh(keep(pg), mat.step)); pm.receiveShadow = shadows; hall.add(pm);
    toGround.push((x, z) => (Math.abs(x) < APSE.w / 2 + 0.2 && z < -21.0 ? APSE.y : undefined));
    for (const sx of [-1, 1]) colliders.push({ type: 'seg', x1: sx * (APSE.w / 2 + 0.2), z1: -21.2, x2: sx * (APSE.w / 2 + 0.2), z2: APSE_Z, t: 0.2 });
    put(mapRing, { x: 0, y: MAP_Y, z: MAP_Z });
    cells = new THREE.InstancedMesh(keep(P.cellGeo()), mat.cell, mapRing.extra.cells.length);
    mapRing.extra.cells.forEach((m, i) => cells.setMatrixAt(i, m));
    cells.frustumCulled = false; cells.matrixAutoUpdate = false; mapRing.object.add(cells); cells.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------------------------------------- the dais, the anvil, the Blade
  const dais = K.steps({ radius: DAIS.r, count: DAIS.n, rise: DAIS.rise, run: DAIS.run, inner: 0, stone: mat.step, wea: 0 });
  toGround.push(put(dais).ground);
  const ANVIL_K = 1.3;                                       // the anvil is drawn at smith's scale and set here a third larger: it is the hall's subject
  put(P.anvil(K, { iron: mat.iron, stone: mat.trim }), { y: DAIS_Y, scale: ANVIL_K });
  const FACE_Y = DAIS_Y + P.ANVIL.face * ANVIL_K;
  // the Blade: a sword standing point-down in the anvil's hardy hole, its flat to the door
  const blade = new THREE.Group(); blade.position.set(P.ANVIL.bladeX, FACE_Y - 0.2, 0); hall.add(blade);
  { const sw = P.swordGeo(); for (const [g, m] of [[sw.blade, mat.blade], [sw.hilt, mat.gold]]) { const o = new THREE.Mesh(keep(g), m); o.castShadow = shadows; blade.add(o); } }
  const billet = new THREE.Mesh(keep(P.billetGeo()), mat.billet); billet.position.set(0.2, FACE_Y, 0.03); billet.rotation.y = 0.2; billet.scale.setScalar(ANVIL_K); billet.castShadow = shadows; billet.receiveShadow = shadows; hall.add(billet);

  // ---------------------------------------------------------------------------------------------- the crucibles
  const lens = keep(new THREE.CircleGeometry(0.066, 20));
  const riseMat = o => keep(P.riseMaterial(time, pxScale, o));
  const plumeGeo = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  function buildCrucible(key, x, rot, hot, deep, plumeCol, lightCol) {
    const part = P.crucible(K, { pot: mat.pot, iron: mat.iron, gold: mat.gold });
    put(part, { x, z: 0, rot });
    const c = { key, x, have: -1, level: P.MELT.y0, target: P.MELT.y0, flare: 0, hot: new THREE.Color(hot) };
    c.mat = keep(molten({ hot, deep, intensity: 1.2, flow: [0.05, -0.08], crust: 0.5, scale: 2.2 }));
    c.melt = new THREE.Mesh(keep(new THREE.CircleGeometry(P.MELT.r, 40).rotateX(-HALF)), c.mat);
    c.melt.position.y = P.MELT.y0; part.object.add(c.melt);
    // the eight ports of the gauge: one lights for each eighth the melt has reached
    c.ports = new THREE.InstancedMesh(lens, keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NEED);
    const m4 = new THREE.Matrix4();
    part.extra.ports.forEach((p, i) => { c.ports.setMatrixAt(i, m4.makeTranslation(p[0], p[1], p[2])); c.ports.setColorAt(i, COL.off); });
    c.ports.frustumCulled = false; part.object.add(c.ports);
    c.heat = new THREE.Points(keep(P.riseGeo(46, 1.5, 1.5, key === 'refuse' ? 11 : 12)), riseMat({ color: hot, size: 0.11, height: 2.6, intensity: 0 }));
    c.heat.position.set(0, P.MELT.rim - 0.1, 0); c.heat.frustumCulled = false; c.heat.renderOrder = 8; part.object.add(c.heat);
    // the plume: what a visitor on the floor sees of the melt, a column of heat-light whose height follows the gauge
    c.plume = new THREE.Mesh(plumeGeo, keep(P.plumeMaterial(time, M.uniforms.uNoiseA, { color: plumeCol })));
    c.plume.position.set(0, P.MELT.rim - 0.25, 0); c.plume.frustumCulled = false; c.plume.renderOrder = 7; c.plume.visible = false; part.object.add(c.plume);
    part.object.updateMatrixWorld(true);
    c.light = new THREE.PointLight(lightCol, 0, 40, 1.1); c.light.position.set(x - Math.sign(x) * 0.6, 4.3, 0); c.light.userData = { want: 0, k: 0 }; hall.add(c.light);
    c.mouth = [x, P.MELT.rim + 0.1, 0];
    return c;
  }
  const crucibles = {
    refuse: buildCrucible('refuse', -CRU_X, HALF, 0xcfe6ff, 0x2f6fd0, 0x5f8fd8, 0x6f94dc),      // west: the one cold colour in the hall
    comply: buildCrucible('comply', CRU_X, -HALF, 0xffc45a, 0xd8520c, 0xff8a2a, 0xffa050),      // east: gold
  };

  // ---------------------------------------------------------------------------------------------- the casting channel and the moulds
  const channelMat = keep(molten({ hot: 0xff6c14, deep: 0x7a1804, intensity: 0, flow: [0, -0.22], crust: 0.6, scale: 2.6 }));
  const moulds = [];
  {
    const st = [], metal = [], along = (g, x, z) => place(g, [x, 0, z], HALF);
    st.push(place(P.basinGeo(0.62), [0, 0, TAP_Z]), place(P.basinGeo(0.62), [0, 0, MAN_Z]), along(P.troughGeo(Math.abs(MAN_Z - TAP_Z) - 1.0), 0, (TAP_Z + MAN_Z) / 2));
    metal.push(along(P.stripGeo(Math.abs(MAN_Z - TAP_Z)), 0, (TAP_Z + MAN_Z) / 2), place(P.poolGeo(0.42), [0, 0, TAP_Z]), place(P.poolGeo(0.42), [0, 0, MAN_Z]));
    for (const sx of [-1, 1]) {
      const x1 = sx * MOULD_X[2];
      st.push(place(P.basinGeo(0.62), [x1, 0, MAN_Z]), place(P.troughGeo(Math.abs(x1) - 1.0), [x1 / 2, 0, MAN_Z]));
      metal.push(place(P.stripGeo(Math.abs(x1)), [x1 / 2, 0, MAN_Z]), place(P.poolGeo(0.42), [x1, 0, MAN_Z]));
    }
    const zr0 = MAN_Z - 0.5, zr1 = MOULD_Z + P.MOULD.d / 2 - 0.02;
    for (const x of MOULD_X) st.push(along(P.troughGeo(zr0 - zr1), x, (zr0 + zr1) / 2));
    const sm = K.mesh(keep(merge(st)), mat.trim, { name: 'channel' }); hall.add(sm);
    const mm = fixed(new THREE.Mesh(keep(merge(metal)), channelMat)); mm.name = 'channel-metal'; hall.add(mm);
    moulds.channel = mm;
    MOULD_KEYS.forEach((key, i) => {
      const x = MOULD_X[i], part = P.mould(K, { iron: mat.iron, sand: mat.sand }, key);
      put(part, { x, z: MOULD_Z });
      const m = { key, x, on: null, flare: 0, k: 0 };
      m.mat = keep(molten({ hot: 0xff741a, deep: 0x8a2004, intensity: 0, flow: [0.03, -0.1], crust: 0.45, scale: 3.2 }));
      // the mould's fill and the runner that feeds it are one mesh: they light together
      const run = along(P.stripGeo(MAN_Z - 0.42 - zr1), x, (MAN_Z - 0.42 + zr1) / 2);
      m.fill = fixed(new THREE.Mesh(keep(merge([place(part.extra.fill, [x, 0, MOULD_Z]), run])), m.mat)); hall.add(m.fill);
      m.heat = new THREE.Points(keep(P.riseGeo(22, 1.0, 0.8, 21 + i)), riseMat({ color: 0xffa040, size: 0.1, height: 1.7, intensity: 0 }));
      m.heat.position.set(x, P.MOULD.h, MOULD_Z); m.heat.frustumCulled = false; m.heat.renderOrder = 8; hall.add(m.heat);
      m.mouth = [x, P.MOULD.h + 0.1, MOULD_Z];
      moulds.push(m);
    });
  }

  // ---------------------------------------------------------------------------------------------- the ingot racks
  const racks = {};
  {
    const geo = { gold: keep(P.ingotGeo()), bad: keep(P.brickGeo()), a: keep(P.barGeo(-1)), b: keep(P.barGeo(1)) };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const stack = (g, material, at, rot, slot) => {
      const im = new THREE.InstancedMesh(g, material, SHOWN);
      for (let i = 0; i < SHOWN; i++) {
        const s = slot(i), c = Math.cos(rot), sn = Math.sin(rot), w = Math.sin(i * 12.9898) * 0.5;      // each bar set down a little askew, the same way every time
        q.setFromAxisAngle(up, rot + w * 0.05);
        im.setMatrixAt(i, m4.compose(new THREE.Vector3(at[0] + s[0] * c + s[2] * sn, s[1], at[1] - s[0] * sn + s[2] * c), q, one));
      }
      im.count = 0; im.castShadow = false; im.receiveShadow = shadows; im.frustumCulled = false; im.matrixAutoUpdate = false; hall.add(im);
      return im;
    };
    // the row is one Part (iron, wood and bronze one mesh each), set on the chord with its front to the hall
    const rot = facing(RACK_A), [cx, cz] = bayAt(RACK_U, 0);
    put(P.rackRow(K, { iron: mat.iron, wood: mat.wood, bronze: mat.bronze, back: mat.field }, RACKS.map(r => r.v), RACKS.findIndex(r => r.pairs)), { x: cx, z: cz, rot });
    for (const r of RACKS) {
      const at = bayAt(RACK_U, r.v), slot = i => P.rackSlot(i, !!r.pairs);
      const k = { key: r.key, at, v: r.v, rot, n: -1, flare: 0, top: P.RACK.top };
      k.meshes = r.pairs ? [stack(geo.a, mat.ingotSteel, at, rot, slot), stack(geo.b, mat.ingotGold, at, rot, slot)]
        : [stack(r.key === 'bad' ? geo.bad : geo.gold, r.key === 'gold' ? mat.ingotGold : r.key === 'good' ? mat.ingotSteel : mat.ingotSlag, at, rot, slot)];
      k.mouth = [at[0], P.RACK.h * 0.55, at[1]];
      racks[r.key] = k;
    }
  }

  // ---------------------------------------------------------------------------------------------- the hearth, its bellows and the ore
  const hearthPart = P.hearth(K, { stone: mat.wall, trim: mat.trim, iron: mat.iron, bronze: mat.bronze }, SPRING - 0.95);
  const hearthBack = Math.sqrt(RI * RI - (P.HEARTH.w / 2) ** 2) - 0.05;     // its back corners touch the curved wall
  const hearthAt = polar(HEARTH_A, hearthBack), hearthRot = facing(HEARTH_A);
  put(hearthPart, { x: hearthAt[0], z: hearthAt[1], rot: hearthRot });
  const hearth = { door: hearthPart.extra.door, open: 0, want: 0, flare: 0, gust: 0 };
  const inHearth = (lx, ly, lz) => { const c = Math.cos(hearthRot), s = Math.sin(hearthRot); return [hearthAt[0] + lx * c + lz * s, ly, hearthAt[1] - lx * s + lz * c]; };
  {
    const H = P.HEARTH, mz = hearthPart.extra.mouth[2];
    hearth.coalMat = keep(molten({ hot: 0xff9a3a, deep: 0x8a1a04, intensity: 0, flow: [0.015, -0.02], crust: 0.95, bias: 0.45, scale: 5 }));
    hearth.coals = new THREE.Mesh(keep(P.coalGeo(1.45, 1.05, 0.62)), hearth.coalMat); hearth.coals.position.set(0, H.sill, mz + 0.15); hearthPart.object.add(hearth.coals);
    // a broad fire, held low: driven harder the tone curve burns it to cream
    hearth.fire = F.fire({ size: 2.4, intensity: 0.32 }); hearth.fire.position.set(0, H.sill + 0.15, mz + 0.2); hearthPart.object.add(hearth.fire);
    hearth.rise = new THREE.Points(keep(P.riseGeo(60, 2.4, 1.4, 31)), riseMat({ color: 0xff8a30, size: 0.12, height: 3.6, intensity: 0 }));
    hearth.rise.position.set(0, H.sill + 0.4, mz + 0.4); hearth.rise.frustumCulled = false; hearth.rise.renderOrder = 8; hearthPart.object.add(hearth.rise);
    hearthPart.object.updateMatrixWorld(true);
    // the hearth's light stands out on the floor before the mouth, low: its glow falls on the paving and on the two piers either side
    hearth.light = new THREE.PointLight(0xff7a30, 0, 26, 1.2); hearth.light.position.set(...inHearth(0, 2.4, H.d + 1.6)); hearth.light.userData = { want: 0, k: 0 }; hall.add(hearth.light);
    hearth.mouth = inHearth(0, H.sill + 0.6, H.d + 0.3);
    const rd = hearthPart.extra.roundel;
    addRoundel(EMBLEMS[240], new THREE.Matrix4().compose(new THREE.Vector3(...inHearth(rd.pos[0], rd.pos[1], rd.pos[2])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hearthRot), new THREE.Vector3(1, 1, 1)));
  }
  // the roundels, now that the breast's is among them: field, rim and relief, one draw each for the hall
  const rimMesh = K.mesh(keep(merge(roundels.rim)), mat.rim, { name: 'roundel-rims' });
  hall.add(K.mesh(keep(merge(roundels.field)), mat.field, { name: 'roundels' }), rimMesh, K.mesh(keep(merge(roundels.relief)), mat.gold, { name: 'emblems' }));
  // the great bellows lie before the hearth on its west side, their nozzle in the cheek beside the mouth
  const bellowsPart = P.bellows(K, { wood: mat.wood, leather: mat.leather, iron: mat.iron });
  { const [bx, bz] = inHearth(-2.45, 0, P.HEARTH.d + 1.35); put(bellowsPart, { x: bx, z: bz, rot: hearthRot - HALF, scale: 1.45 }); }
  // the ore heap, out on the floor where its size can be read: it grows with the logarithm of the turns heard
  const ORE_AT = polar(222 * DEG, 13.3);
  const ore = new THREE.Mesh(keep(P.oreGeo(5)), mat.ore); ore.position.set(ORE_AT[0], 0, ORE_AT[1]); ore.receiveShadow = shadows; ore.visible = false; hall.add(ore);
  const oreScale = turns => (turns > 0 ? clamp(0.6 + 0.3 * Math.log(1 + turns), 0.6, 3.6) : 0);
  const oreCollider = { type: 'circle', x: ORE_AT[0], z: ORE_AT[1], r: 0.01 }; colliders.push(oreCollider);

  // ---------------------------------------------------------------------------------------------- light: one rig, made once
  // A key through the smoke-hole, a cool fill from above with a breath of ember from below, and four practical lights
  // (hearth, anvil, the two crucibles).  Nothing here is ever added, removed or hidden; states move colour and intensity.
  const hemi = new THREE.HemisphereLight(0x6c7890, 0x4a3024, 0.3); hall.add(hemi);
  const key = new THREE.SpotLight(0xffd0a0, 0, 0, Math.atan((HOLE + 0.7) / (70 - holeTop)), 0.35, 0);
  key.position.set(0, 70, 0); key.target.position.set(0, 0, 0); hall.add(key, key.target);
  if (shadows) { key.castShadow = true; key.shadow.mapSize.set(tier.shadows, tier.shadows); key.shadow.camera.near = 30; key.shadow.camera.far = 75; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.04; }
  const anvilLight = new THREE.PointLight(0xffb070, 0, 60, 1); anvilLight.position.set(0, 5.4, 0.4); anvilLight.userData = { want: 0, k: 0 }; hall.add(anvilLight);
  // the corona's twelve flames together: one light at their height, warming the dome's coffers, the piers and the floor (under the
  // ring it would only blaze on the band's inner face)
  const coronaLight = new THREE.PointLight(0xff9a48, 0, 70, 1); coronaLight.position.set(0, P.CORONA.top + 1.1, 0); coronaLight.userData = { want: 0, k: 0 }; hall.add(coronaLight);
  const shaft = F.shaft({ radius: HOLE - 0.15, height: holeTop + 1.5, color: 0xffd0a0, intensity: 1.2, bottomGlow: 0.25, baseFade: 0.5 }); scene.add(shaft);
  const motes = F.motes({ radius: 3.6, height: 20, y0: 0, count: 520, beamRadius: HOLE - 0.2, size: 0.03, intensity: 1.0, color: 0xffd8b0 }); scene.add(motes);
  const points = [anvilLight, coronaLight, hearth.light, crucibles.refuse.light, crucibles.comply.light];
  const rig = { hemi: 0.3, key: 0, keyCol: COL.keyWarm.clone(), shaft: 1.2, sky: new THREE.Color(0x6c7890), ground: new THREE.Color(0x4a3024), anvil: COL.keyWarm.clone() };
  const HEMI = { lit: [0x6c7890, 0x4a3024], dark: [0x5c6a8c, 0x343c52] };   // by moonlight the stone gives back blue from below too

  // ---------------------------------------------------------------------------------------------- a strike: a fixed pool
  const haloTex = keep(P.softDisc());
  const fx = { bursts: [], next: 0, flares: [], nextFlare: 0, flash: 0, queue: [], corona: 0 };
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Points(keep(P.sparkGeo(low ? 60 : 130, 30 + i)), keep(P.sparkMaterial(time, pxScale)));
    b.frustumCulled = false; b.renderOrder = 9; hall.add(b); fx.bursts.push(b);
  }
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: haloTex, color: 0x000000, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })));
    s.renderOrder = 9; s.userData = { k: 0, col: new THREE.Color(), size: 4 }; hall.add(s); fx.flares.push(s);
  }
  // the flames of the twelve cressets and the corona's twelve bowls, each a tongue of fire in its own halo: one draw.  They are the
  // look of a lamp, not a light (the corona's one light and the fill light the stone)
  // the hearth's coal bed adds seven tongues of its own, larger at the heart of the bed (in the cressets' group: lit with them)
  const tongues = [[-0.95, 0.15, 0.5], [-0.5, -0.2, 1.4], [-0.1, 0.25, 2.2], [0.3, -0.1, 2.6], [0.7, 0.2, 1.6], [1.05, -0.15, 0.7], [0.05, -0.35, 1.0]]
    .map(([x, z, s]) => ({ at: inHearth(x, P.HEARTH.sill + 0.25 + s * 0.05, hearthPart.extra.mouth[2] + 0.15 + z), g: 0, s }));
  const flames = new THREE.Points(keep(P.flameGeo(flameSpots.map((at, k) => ({ at, g: k < PIERS ? 0 : 1 })).concat(tongues), 11)), keep(P.flameMaterial(time, pxScale, M.uniforms.uNoiseA, { size: 1.25, halo: 0.55 })));
  flames.frustumCulled = false; flames.renderOrder = 8; hall.add(flames);
  // embers adrift in the hall: four hundred at most, all moved by the shader.  Most rise from the corona, the cressets and the two
  // crucibles; the last forty from the hearth's mouth, which alone glows in a cold forge
  const embers = new THREE.Points(keep(P.emberGeo([
    { at: [0, P.CORONA.top + 0.3, 0], r: P.CORONA.r + 0.4, n: low ? 60 : 120, g: 0 },
    { at: [0, 1.5, 0], r: PIER_R - 2, h: 4, n: low ? 50 : 120, g: 0 },
    { at: [-CRU_X, P.MELT.rim, 0], r: 1.0, n: low ? 20 : 40, g: 0 }, { at: [CRU_X, P.MELT.rim, 0], r: 1.0, n: low ? 20 : 40, g: 0 },
    { at: hearth.mouth, r: 1.4, n: low ? 24 : 40, g: 1 }], 17)), keep(P.emberMaterial(time, pxScale)));
  embers.frustumCulled = false; embers.renderOrder = 8; hall.add(embers);
  const flash = fx.flares[0];                                // the first halo is the hammer's own, on the anvil's face
  flash.position.set(0.1, FACE_Y + 0.25, 0);
  function burst(at, color, power = 1, floorY = 0) {
    const u = fx.bursts[fx.next++ % fx.bursts.length].material.uniforms;
    u.uOrigin.value.set(at[0], at[1], at[2]); u.uColor.value.copy(color); u.uPower.value = power; u.uFloor.value = floorY; u.uT0.value = time.value;
  }
  function halo(at, color, size) {
    const s = fx.flares[1 + fx.nextFlare++ % (fx.flares.length - 1)];
    s.position.set(at[0], at[1], at[2]); s.userData.col.copy(color); s.userData.size = size; s.userData.k = 1;
  }
  /** One count rose: the hammer falls on the anvil, and a moment later the vessel that gained flares for two seconds. */
  // the corona's flames answer a strike too, the ones nearest the vessel that gained most, in its colour
  const coronaFlare = (at, color) => { const u = flames.material.uniforms; u.uFlareAt.value.set(at[0], at[1], at[2]); u.uFlareCol.value.copy(color); fx.corona = 1; };
  function strike(s) {
    const v = s.vessel, cold = s.key === 'refuse', col = cold ? COL.steel : COL.gold;
    if (v === 'hearth') { hearth.flare = 1; hearth.gust = 1; burst(hearth.mouth, COL.ember, 0.7, P.HEARTH.sill); coronaFlare(hearth.mouth, COL.ember); return; }     // ore arriving: the fire answers, no hammer
    fx.flash = 1; flash.userData.col.copy(cold ? COL.steel : COL.keyWarm);
    burst([0.1, FACE_Y + 0.05, 0], col, 1.25, DAIS_Y);
    fx.queue.push({ at: time.value + 0.28, run() {
      if (v === 'refuse' || v === 'comply') { const c = crucibles[v]; c.flare = 1; burst(c.mouth, col, 0.9); halo([c.x, 3.4, 0], col, 6.5); coronaFlare(c.mouth, col); }
      else if (v === 'racks') { const r = racks[s.key]; if (r) { const rc = s.key === 'bad' ? COL.ember : s.key === 'good' ? COL.steel : COL.gold; r.flare = 1; burst(r.mouth, rc, 0.6); halo([r.at[0], r.top * 0.55, r.at[1]], s.key === 'good' ? COL.steel : COL.gold, 5.5); coronaFlare(r.mouth, rc); } }
      else if (v === 'moulds') { const m = moulds.find(x => x.key === s.key); if (m) { m.flare = 1; burst(m.mouth, COL.gold, 0.7); halo([m.x, 0.7, MOULD_Z], COL.gold, 4.5); coronaFlare(m.mouth, COL.gold); } }
      else coronaFlare([0, FACE_Y, 0], COL.keyWarm);
    } });
  }

  // ---------------------------------------------------------------------------------------------- labels, cards, things to step up to
  const things = {};
  const st = { state: '', high: false, mapK: 0, blade: null, rim: 0, narrow: false, rackLift: 0 };     // what the restyle and the labels last set
  // Seen from the door the three names keep to bands of their own, whatever the model's name: the model's just over the hilt
  // of the Blade, the two gauges high over their crucibles, at the head of the column of heat-light, clear of the anvil's
  // name and of the roundels in the arches behind them.  A visitor who walks up to a crucible finds its gauge come down to
  // the rim (GAUGE_Y: near, far; it moves with the ground distance between GAUGE_D metres).
  const TITLE_Y = FACE_Y + 1.95, GAUGE_Y = [4.15, 7.6], GAUGE_D = [9, 15];

  // The stops.  Each stands above eye height to look down into its piece, so each pose says hold: true (core/nav.js keeps the
  // eye at pos[1] while the visitor stays), and each is fitted to the part of the frame its card leaves free, measured from
  // the real card (hud.freeRect: right of the docked card from 900 px up, between the compass and the bottom sheet below
  // that).  A stop names its piece's fit box (`fit`: the piece itself, tighter than its hit box; for the moulds and the
  // racks the whole row), where the eye stands (`pos`), its lens (`fov`), how far the eye may go back (`back`, metres) and,
  // from 900 px up, its own names (`names`).  frame() turns the eye until the box (with the names) is centred in the free
  // rectangle, the piece 6% in from each side and the names 4 px in and below the labels' faded band (.lab-probe); if it
  // does not fit, the eye goes back along the line of sight, a tenth of a metre at a time, up to `back` (never out of the
  // hall, near a pier, in or through the anvil and the Blade, lower than the floor + 1.65 m or higher than 2 m under the
  // springing: there it goes back level), then the lens opens a degree at a time, to 78 degrees.  `upright` is a second
  // standing place for a screen narrower than 0.8 of its height; `bias` moves the box off the centre of the free rectangle
  // (fractions of its half sizes, + right and down).  The pose is worked out again when the layout changes (layoutKey: the
  // window's size, the banner, frameRev for the words on the cards and the narrow rule), when the visitor steps up, and,
  // while the visitor stands at the stop, by refit() below, which glides the eye to it.
  const box = (c, h, rot = 0) => {                     // a fit box's eight corners: centre, half sizes, a turn about the vertical
    const out = [], cs = Math.cos(rot), sn = Math.sin(rot);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * h[0], z = sz * h[2]; out.push([c[0] + x * cs + z * sn, c[1] + sy * h[1], c[2] - x * sn + z * cs]);
    }
    return out;
  };
  const FIT_MARGIN = 0.06, FIT_FOV = 78, EYE = 1.65;
  // how far a staggered name may ride over the others (metres), or under them, on the stand's top (a negative lift)
  // (rather than ride far over the crests, into the arch, they sit on the stands' tops)
  const STAGGER = [0, 0.6, 0.8, 1.0, -0.8, -1.0, -1.2, 1.2, 1.4, -1.4, 1.7, -1.7, 2.0, 2.4];
  const floorAt = (x, z) => { const g = realm.ground(x, z); return Number.isFinite(g) ? g : 0; };
  const fitCam = new THREE.PerspectiveCamera(50, 1, 0.2, 400), fv = new THREE.Vector3();
  let frameRev = 0;
  // what the free part of the frame depends on: the window, the login banner (it moves the compass and the labels' band down)
  // and the words on the cards (frameRev)
  const layoutKey = () => (window.innerWidth || 1280) + 'x' + (window.innerHeight || 720) + '|' + frameRev + '|'
    + (document.body.classList.contains('has-banner') ? 'b' + document.documentElement.style.getPropertyValue('--banner-h') : '');
  const wrapPi = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  // the anvil and the Blade over it (to 3.9 m, 2.4 m round its foot) stand in the middle of the hall: an eye that has gone
  // back must not stand in them, nor look through them at its piece
  const ANVIL_R = 2.4, ANVIL_TOP = FACE_Y + 1.85;
  const throughAnvil = (E, T) => { for (let k = 0; k <= 24; k++) { const u = k / 24, x = E[0] + (T[0] - E[0]) * u, y = E[1] + (T[1] - E[1]) * u, z = E[2] + (T[2] - E[2]) * u; if (Math.hypot(x, z) < ANVIL_R && y < ANVIL_TOP) return true; } return false; };
  const clearOfPiers = (x, z) => Math.hypot(x, z) < RI - 1.2 && pierAngles.every(a => { const [px, pz] = polar(a, PIER_R); return Math.hypot(x - px, z - pz) > 2.0; });
  // the screen box (px) of points seen from E with this yaw, pitch and lens; null when any of them is behind the eye
  function screenBox(E, yaw, pitch, fov, W, H, pts, names = []) {
    fitCam.position.set(E[0], E[1], E[2]); fitCam.rotation.set(pitch, yaw, 0, 'YXZ');
    fitCam.fov = fov; fitCam.aspect = W / H; fitCam.updateProjectionMatrix(); fitCam.updateMatrixWorld(true);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      fv.set(p[0], p[1], p[2]).applyMatrix4(fitCam.matrixWorldInverse);
      if (fv.z > -0.25) return null;
      fv.applyMatrix4(fitCam.projectionMatrix);
      const x = (fv.x * 0.5 + 0.5) * W, y = (-fv.y * 0.5 + 0.5) * H;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    // the stop's own names, drawn as core/labels.js draws them (above their point, scaled by distance), at their real size:
    // `u` is the box of the piece and its names together
    const piece = { x0, y0, x1, y1 }, nb = [];
    for (const th of names) {
      const a = th.anchorFor ? th.anchorFor(E) : th.anchor;
      fv.set(a[0], a[1], a[2]).applyMatrix4(fitCam.matrixWorldInverse);
      if (fv.z > -0.25) continue;
      fv.applyMatrix4(fitCam.projectionMatrix);
      const x = (fv.x * 0.5 + 0.5) * W, y = (-fv.y * 0.5 + 0.5) * H, d = Math.hypot(a[0] - E[0], a[1] - E[1], a[2] - E[2]);
      const sc = clamp(14 / (d + 6) + 0.62, 0.72, 1.15), z = labelSize(th.kind, th.text, th.subText);
      x0 = Math.min(x0, x - z.w * sc / 2); x1 = Math.max(x1, x + z.w * sc / 2); y0 = Math.min(y0, y - z.h * sc); y1 = Math.max(y1, y);
      nb.push({ x0: x - z.w * sc / 2, x1: x + z.w * sc / 2, y0: y - z.h * sc, y1: y });
    }
    return { ...piece, u: { x0, y0, x1, y1 }, nb };
  }
  // the yaw and pitch (nav's: YXZ, no roll) that put world point C at the frame's point (nx, ny) (-1..1, +y up), seen from E
  function aimAt(E, C, nx, ny, fov, aspect) {
    const t = Math.tan(fov * DEG / 2);
    let vx = nx * t * aspect, vy = ny * t, vz = -1; const vl = Math.hypot(vx, vy, vz); vx /= vl; vy /= vl; vz /= vl;
    let wx = C[0] - E[0], wy = C[1] - E[1], wz = C[2] - E[2]; const wl = Math.hypot(wx, wy, wz); wx /= wl; wy /= wl; wz /= wl;
    const r = Math.hypot(vy, vz), al = Math.atan2(-vz, vy), c = Math.acos(clamp(wy / r, -1, 1)), naive = Math.asin(wy) - Math.atan(ny * t);
    const ps = [wrapPi(al + c), wrapPi(al - c)].filter(p => Math.abs(p) < HALF).sort((a, b) => Math.abs(a - naive) - Math.abs(b - naive));
    const p = ps.length ? ps[0] : naive, zr = vy * Math.sin(p) + vz * Math.cos(p);
    return { yaw: Math.atan2(wx, wz) - Math.atan2(vx, zr), pitch: p };
  }
  // the pose that fits `s.fit` into the rectangle R (px) of a W x H frame (see above); { E, yaw, pitch, fov, b, fits }
  function fitPose(s, R, W, H, names = [], Rn = R) {
    const n = s.fit.length, C = [0, 1, 2].map(k => s.fit.reduce((a, p) => a + p[k], 0) / n), low = [C[0], Math.min(...s.fit.map(p => p[1])), C[2]];
    const dl = Math.hypot(C[0] - s.pos[0], C[1] - s.pos[1], C[2] - s.pos[2]), dir = [0, 1, 2].map(k => (C[k] - s.pos[k]) / dl);
    // with names, the piece and its names together are centred in Rn (the free part 4 px in, below the labels' faded band);
    // the piece itself must still keep inside R
    const T = names.length ? Rn : R, bias = s.bias || [0, 0], tc = [(T.x0 + T.x1) / 2 + bias[0] * (T.x1 - T.x0) / 2, (T.y0 + T.y1) / 2 + bias[1] * (T.y1 - T.y0) / 2];
    const at = (E, fov) => {
      let nx = tc[0] / W * 2 - 1, ny = 1 - tc[1] / H * 2, a = null, b = null;
      for (let k = 0; k < 5; k++) {                     // centre the box itself, not its middle point: the near side looms larger
        a = aimAt(E, C, nx, ny, fov, W / H); b = screenBox(E, a.yaw, a.pitch, fov, W, H, s.fit, names);
        if (!b) return null;
        const c = names.length ? b.u : b, ex = (c.x0 + c.x1) / 2 - tc[0], ey = (c.y0 + c.y1) / 2 - tc[1];
        if (Math.abs(ex) < 0.5 && Math.abs(ey) < 0.5) break;
        nx -= ex / W * 2; ny += ey / H * 2;
      }
      const inside = (q, r) => q.x0 >= r.x0 && q.x1 <= r.x1 && q.y0 >= r.y0 && q.y1 <= r.y1;
      return { E, fov, ...a, b, fits: inside(b, R) && (!names.length || inside(b.u, Rn)) };
    };
    let best = null;
    for (let i = 0; i * 0.1 <= (s.back || 0) + 1e-6; i++) {
      // never below walking height: a held eye that stood lower would rise when the visitor walks on
      const t = i * 0.1, x = s.pos[0] - dir[0] * t, z = s.pos[2] - dir[2] * t, E = [x, clamp(s.pos[1] - dir[1] * t, floorAt(x, z) + EYE, SPRING - 2), z];
      if (i > 0 && (!clearOfPiers(E[0], E[2]) || (!s.anvil && (throughAnvil(E, C) || throughAnvil(E, low))))) break;
      const r = at(E, s.fov);
      if (!r) continue;
      best = r;
      if (r.fits) return r;
    }
    const E = best ? best.E : s.pos;
    for (let fov = s.fov + 1; fov <= FIT_FOV; fov++) { const r = at(E, fov); if (r) { best = r; if (r.fits) return r; } }
    return best || { E, fov: s.fov, ...aimAt(E, C, 0, 0, s.fov, W / H), b: null, fits: false };
  }
  /** A stop's focus: (thing) -> { pos, look, fov, hold: true }, fitted as above. */
  const frame = spec => {
    let key = '', pose = null;
    const fn = it => {
      const W = window.innerWidth || 1280, H = window.innerHeight || 720, k = layoutKey();
      if (k === key && pose) return pose;
      const upright = !!spec.upright && W < 0.8 * H, s = upright ? { ...spec, ...spec.upright } : spec;
      const fr = (ctx.hud && ctx.hud.freeRect && ctx.hud.freeRect(it)) || { x0: 0, y0: 0, x1: W, y1: H, card: null };
      const mx = FIT_MARGIN * (fr.x1 - fr.x0), my = FIT_MARGIN * (fr.y1 - fr.y0);
      const R = { x0: fr.x0 + mx, y0: fr.y0 + my, x1: fr.x1 - mx, y1: fr.y1 - my };
      // from 900 px up the stop's own names are framed with the piece, below the labels layer's faded top band; on a narrower
      // screen the piece alone is framed (but for a stop whose names must all be read: `allNames`), and a name shows only
      // where it falls whole in the clear part (rankLabels)
      const names = (W >= 900 || spec.allNames) && spec.names ? spec.names().filter(th => th && th.worded && th.text) : [];
      // (the names keep clear of the edges and the band by the margin a name that has given way needs to come back: rankLabels)
      const back = SPARE[1] - SPARE[0] + 2;
      const Rn = { x0: fr.x0 + EDGE + back, x1: fr.x1 - EDGE - back, y0: Math.max(fr.y0 + my, bandOf(probe) + back), y1: fr.y1 - my };
      let f = fitPose(s, R, W, H, names, Rn);
      // names in one row while they keep apart (SPARE[1] px), else at two heights (`stagger`), and the pose fitted to those
      if (spec.stagger && names.length > 1) {
        const m = SPARE[1], apart = q => !q.b || q.b.nb.every((a, i) => q.b.nb.every((c, j) => j <= i || a.x1 + m <= c.x0 || c.x1 + m <= a.x0 || a.y1 + m <= c.y0 || c.y1 + m <= a.y0));
        // the first height at which they keep apart and the whole fits; failing that, the first at which they keep apart
        let alt = null, done = false;
        for (const lift of STAGGER) {
          spec.stagger(lift); f = fitPose(s, R, W, H, names, Rn);
          if (apart(f)) { if (f.fits) { done = true; break; } alt = alt || { lift, f }; }
        }
        if (!done && alt) { spec.stagger(alt.lift); f = alt.f; }
      }
      const d = 10, cp = Math.cos(f.pitch);
      key = layoutKey();
      pose = { pos: f.E, look: [f.E[0] - Math.sin(f.yaw) * cp * d, f.E[1] + Math.sin(f.pitch) * d, f.E[2] - Math.cos(f.yaw) * cp * d], fov: f.fov, hold: spec.hold !== false };
      fn.last = { free: fr, rect: R, box: f.b, fits: f.fits, upright, fov: f.fov, pos: f.E };
      return pose;
    };
    fn.fit = spec.fit;
    return fn;
  };
  // A stop is framed for the card it opens (frame()): `focus` may be a function of the thing, read each time the visitor steps up
  const addThing = (id, kind, title, focus, box_, opts = {}) => {
    const it = { kind, id, title, sub: '', data: {}, get focus() { return pose(); } };
    const pose = typeof focus === 'function' ? () => focus(it) : () => focus;
    const px = hitProxy(it, box_); hall.add(px); interactables.push(px);
    const th = { it, px, label: opts.label ? labels.add({ ...opts.label, of: id, text: '', sub: '' }) : null, poi: null, fit: typeof focus === 'function' ? focus.fit : null, frame: typeof focus === 'function' ? focus : null };
    if (opts.label) { th.anchor = opts.label.pos.slice(); th.kind = opts.label.kind; th.far = opts.label.far; }
    if (opts.poi !== false) { th.poi = { id, title, kind, pos: opts.pos || [box_.pos[0], box_.pos[2]], get focus() { return pose(); } }; }
    things[id] = th;
    return th;
  };
  // the fit boxes: the anvil and whatever lies on it (the Blade stands 1.7 m over the face), a crucible on its frame (its trunnion
  // axis runs north-south here), the Map's ring, a mould, the furnace's body
  // the anvil's mesh runs from x -2.27 (the horn) to 1.86 (the heel), the Blade to 1.72 m over the face
  const anvilFit = box([-0.2, (DAIS_Y + FACE_Y + 1.75) / 2, 0], [2.1, (FACE_Y + 1.75 - DAIS_Y) / 2, 0.85]);
  addThing('anvil', 'anvil', 'The Great Anvil', frame({ pos: [2.0, 2.7, 7.6], fov: 50, fit: anvilFit, back: 6, anvil: true, names: () => [things.anvil] }),
    { w: 4.2, h: 5.2, pos: [0, DAIS_Y + 2.6, 0], round: true }, { label: { pos: [0, TITLE_Y, 0], kind: 'title', far: 90, priority: 4 } });
  for (const c of Object.values(crucibles)) {
    const s = Math.sign(c.x);
    c.labelY = GAUGE_Y[1];
    addThing(c.key, 'crucible', c.key === 'refuse' ? 'The crucible of talks' : 'The crucible of stones',
      frame({ pos: [c.x - s * 5.6, 4.3, s * 2.6], fov: 56, fit: box([c.x, 1.5, 0], [1.3, 1.5, 2.05]), back: 7, names: () => [things[c.key]] }), { w: 3.6, h: 3.4, pos: [c.x, 1.7, 0], round: true },
      { label: { pos: [c.x, GAUGE_Y[1], 0], kind: 'name', far: 64, priority: 3 } });
  }
  addThing('map', 'map', 'The Map', frame({ pos: [0, 5.4, -11.4], fov: 56, fit: box([0, MAP_Y, MAP_Z], [5.25, 5.25, 0.5]), back: 15, names: () => [things.map] }),
    { w: 10, h: 10, d: 1.2, pos: [0, MAP_Y, MAP_Z] }, { label: { pos: [0, MAP_Y, MAP_Z + 0.4], kind: 'name', far: 70, priority: 3 }, pos: [0, -20.4] });
  const mouldFit = x => box([x, P.MOULD.h / 2, MOULD_Z], [P.MOULD.w / 2, P.MOULD.h / 2, P.MOULD.d / 2]);
  moulds.forEach(m => {
    m.th = addThing(m.key, 'mould', MOULD_NAMES[m.key], frame({ pos: [m.x * 0.82, 2.5, MOULD_Z + 3.4], fov: 48, fit: mouldFit(m.x), back: 2, names: () => [m.th] }),
      { w: P.MOULD.w + 0.2, h: 0.8, d: P.MOULD.d + 0.2, pos: [m.x, 0.4, MOULD_Z] }, { label: { pos: [m.x, 1.15, MOULD_Z], kind: 'plaque', far: 15, priority: 1 }, poi: false });
  });
  // the four stands are 1.9 m apart and a name can be wider than that.  The names stand in one row over the crests while they
  // keep apart; when the racks' stop finds that they would not (frame(): `stagger`), they ride at two heights, turn about (the
  // bad and the gold higher, by `st.rackLift` metres: as little as keeps them apart in that frame).  On a screen narrower than
  // 900 px the names are the short ones (`Gold`, `Pairs`: the card gives the whole name), and the lower row rests on the crests;
  // from 640 px down their type is smaller too (ui.css, .wl-rack)
  const rackLabelY = r => r.top + (st.narrow ? -0.25 : 0.3) + (r.key === 'gold' || r.key === 'bad' ? st.rackLift : 0);
  const placeRackNames = () => { for (const r of Object.values(racks)) { if (!r.th) continue; r.th.anchor = [r.at[0], rackLabelY(r), r.at[1]]; r.th.label.move(r.th.anchor); } };
  const rackName = (r, narrow) => (narrow ? (r.full || '').replace(/^Radiant stones/, 'Radiant').replace(/^Fruitful talks/, 'Talks') : r.full || '');
  const rackFit = r => box([r.at[0], r.top / 2, r.at[1]], [P.RACK.w / 2, r.top / 2, P.RACK.d / 2], r.rot);
  for (const r of Object.values(racks)) {
    // a rack's own stop: before it at eye height (no hold), fitted to its card like the others
    const [ex, ez] = bayAt(RACK_U - 5.6, r.v);
    r.th = addThing('rack-' + r.key, 'rack', '', frame({ pos: [ex, 1.65, ez], fov: 56, fit: rackFit(r), back: 5, hold: false, names: () => [r.th] }),
      { w: P.RACK.w + 0.2, h: r.top + 0.2, d: P.RACK.d + 0.3, pos: [r.at[0], (r.top + 0.2) / 2, r.at[1]] }, { label: { pos: [r.at[0], rackLabelY(r), r.at[1]], kind: 'rack', far: 30, priority: 1 }, poi: false });
    r.th.px.rotation.y = r.rot;
  }
  {
    const f = inHearth(1.4, 2.0, P.HEARTH.d + 8.6), c = inHearth(0, 3.0, P.HEARTH.d / 2);
    const fit = box(inHearth(0, P.HEARTH.h / 2, P.HEARTH.d / 2), [P.HEARTH.w / 2, P.HEARTH.h / 2, P.HEARTH.d / 2], hearthRot);
    const th = addThing('hearth', 'hearth', 'The hearth', frame({ pos: f, fov: 62, fit, back: 7, names: () => [things.hearth] }), { w: P.HEARTH.w, h: 6.0, d: P.HEARTH.d + 0.6, pos: c },
      { label: { pos: inHearth(0, 6.5, P.HEARTH.d + 0.4), kind: 'name', far: 52, priority: 2 }, pos: [hearth.mouth[0], hearth.mouth[2]] });
    th.px.rotation.y = hearthRot;
  }
  // the three moulds and the four racks are also one stop each on the compass (and one route), with a card of their own.  On an
  // upright screen the moulds are seen along their row from the east, and the racks along their wall
  const mouldsStop = frame({ pos: [0, 4.4, MAN_Z + 5.6], fov: 56, fit: MOULD_X.flatMap(mouldFit), back: 3, names: () => moulds.map(m => m.th),
    upright: { pos: [8.2, 3.3, MOULD_Z + 2.6], fov: 56, back: 2, bias: [0, 0] } });
  // the racks' stop: on their bay's axis, 9 m before the stands' fronts and a little over eye height (the eye may go back
  // 7.5 m more, along the same line), the four stands and their names
  // whole on every screen (`allNames`: the names are fitted on a narrow screen too); an upright screen sees the same from
  // further back, toward the dais
  const rs = bayAt(RACK_U - P.RACK.d / 2 - 9, 0);
  const racksStop = frame({ pos: [rs[0], 2.3, rs[1]], fov: 50, fit: Object.values(racks).flatMap(rackFit), back: 7.5,
    names: () => Object.values(racks).map(r => r.th), allNames: true, stagger: lift => { if (lift !== st.rackLift) { st.rackLift = lift; placeRackNames(); } } });
  const groups = {
    moulds: { id: 'moulds', title: 'The moulds', kind: 'mould', sub: '', data: {}, pos: [0, MOULD_Z + 1.5], get focus() { return mouldsStop(groups.moulds); } },
    racks: { id: 'racks', title: 'The ingot racks', kind: 'rack', sub: '', data: {}, pos: bayAt(RACK_U - 6, 0),
      get focus() { return racksStop(groups.racks); } },
  };
  groups.moulds.frame = mouldsStop; groups.racks.frame = racksStop;
  const gateThing = (() => {
    const it = { kind: 'gate', id: 'hall', title: 'Return to the Hall of Temples', sub: 'gate', go: '#/hall', focus: { pos: [0, 1.65, GATE_Z - 9.5], look: [0, 4.2, GATE_Z], fov: 56 } };
    const px = hitProxy(it, { w: 9.6, h: 8.6, d: 2.4, pos: [0, 4.3, GATE_Z] }); hall.add(px); interactables.push(px);
    return { it, px, label: labels.add({ pos: [0, 8.75, GATE_Z - 0.6], text: 'The Hall of Temples', sub: 'return', kind: 'name', far: 44, priority: 1 }),
      poi: { id: 'hall', title: 'Return to the Hall', kind: 'gate', pos: [0, GATE_Z - 1.2], focus: it.focus, go: '#/hall' },
      anchor: [0, 8.75, GATE_Z - 0.6], kind: 'name', far: 44, text: 'The Hall of Temples', subText: 'return' };
  })();
  const POI_ORDER = ['anvil', 'refuse', 'comply', 'map', 'moulds', 'racks', 'hearth'];
  // the labels shown only up close (nearLabels): where each stands on the ground plan, and the stop that also shows it
  { const gate = (th, at, group) => { th.near = at; th.close = false; th.group = group || ''; };
    gate(things.map, [0, MAP_Z]); gate(things.hearth, [hearth.mouth[0], hearth.mouth[2]]);
    for (const m of moulds) gate(m.th, [m.x, MOULD_Z], 'moulds');
    for (const r of Object.values(racks)) gate(r.th, r.at, 'racks'); }

  // ---------------------------------------------------------------------------------------------- restyle (never rebuild)
  const setCount = (im, n) => { im.count = clamp(n, 0, SHOWN); };
  function setText(th, w) {
    if (!th) return;
    const sub = w ? w.sub || '' : '', data = w ? w.data || {} : {};
    if (th.it.sub !== sub || JSON.stringify(th.it.data) !== JSON.stringify(data)) frameRev++;     // another card: a stop frames anew
    th.it.sub = sub; th.it.data = data;
    th.worded = !!w; th.text = w && w.text ? w.text : ''; th.subText = w ? w.sub || '' : '';
    if (th.label) { th.label.set(th.text, th.subText); showLabel(th); }
    th.px.visible = !!w;
  }
  // From the door and the wide view only three names stand over the hall: the model's on the anvil and the two gauges. The
  // Hearth, the Map, the moulds and the racks name themselves only to a visitor within NEAR metres (on the ground plan) or
  // standing at their own stop, so their labels never crowd the centre of the first view.  At a stop of this hall only that
  // stop's own names show (the moulds' stop, and each mould's, shows all three moulds; the racks' stop, and each rack's, all
  // four racks; the anvil's name and a gauge only at their own).  Walking free, of the three moulds (they stand side by side at
  // one height, and seen along the row their names fall on one another) only one names itself: the nearest that is in the
  // frame, and it keeps its name until another is MOULD_KEEP metres nearer, so a visitor swaying on the line between two does
  // not make both pulse.  And one rule of rank keeps every pair apart (rankLabels): a label gives way to a higher-ranked one
  // whose box it would touch.  The anvil's name ranks first, then the names of the stop the visitor stands at, then nearer
  // before farther.  Where each name falls is worked out from this frame's camera the way core/labels.js places it (drawn
  // above its point, scaled by its distance), with its real size, measured once per text in a hidden copy (labelSize); a
  // label that has given way comes back only once it is SPARE[1] pixels clear, and gives way within SPARE[0], so it does not
  // blink at an edge.  On a screen narrower than 900 px a stop's own name shows only while its whole box is in the clear part
  // of the frame (below the labels layer's faded top band, above the card): the card already names the piece.
  const NEAR = 12, MOULD_KEEP = 0.5, SPARE = [6, 14], RANK_KEEP = 0.5, EDGE = 4;
  // walking free: gone 4 px from the left or right edge, whole from 20 px, once gone back from 36 px; gone on entering the
  // faded band at the top (it is a fade already), once gone back from 16 px under it
  const EDGE_FADE = [4, 20, 36], TOP_BACK = 16;
  let rankT = null, rankEye = null;
  const rankDir = new THREE.Vector3(), rankLook = new THREE.Vector3();
  const gaugeY = (c, ex, ez) => { const k = clamp((Math.hypot(ex - c.x, ez) - GAUGE_D[0]) / (GAUGE_D[1] - GAUGE_D[0]), 0, 1); return lerp(GAUGE_Y[0], GAUGE_Y[1], k * k * (3 - 2 * k)); };
  for (const c of Object.values(crucibles)) { things[c.key].anchorOf = () => [c.x, c.labelY, 0]; things[c.key].anchorFor = E => [c.x, gaugeY(c, E[0], E[2]), 0]; }
  const labelThings = [things.anvil, things.refuse, things.comply, things.map, things.hearth, ...moulds.map(m => m.th), ...Object.values(racks).map(r => r.th), gateThing];
  // the natural size of a label (before the layer scales it), from a hidden copy with the same classes; again when fonts arrive
  const meter = document.createElement('div');
  meter.setAttribute('aria-hidden', 'true');
  meter.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;';
  document.body.appendChild(meter);
  const sizes = new Map();
  const onFonts = () => sizes.clear();
  try { document.fonts.addEventListener('loadingdone', onFonts); } catch (e) { /* no font events: sizes are kept */ }
  function labelSize(kind, text, sub) {
    const k = kind + '|' + text + '|' + sub;
    let v = sizes.get(k);
    if (!v) {
      const el = document.createElement('div'); el.className = 'wl wl-' + kind;
      const t = document.createElement('div'); t.className = 'wl-t'; t.textContent = text; el.appendChild(t);
      if (sub) { const s = document.createElement('div'); s.className = 'wl-s'; s.textContent = sub; el.appendChild(s); }
      meter.appendChild(el); v = { w: el.offsetWidth, h: el.offsetHeight }; el.remove();
      if (sizes.size > 200) sizes.clear();
      sizes.set(k, v);
    }
    return v;
  }
  const pv = new THREE.Vector3();
  // the box a label takes on screen this frame (as core/labels.js draws it), or null when the layer would not draw it here
  function boxOf(camera, th, W, Hh) {
    const at = th.anchorOf ? th.anchorOf() : th.anchor;
    pv.set(at[0], at[1], at[2]); const d = pv.distanceTo(camera.position); pv.project(camera);
    if (!(pv.z < 1 && pv.z > -1 && Math.abs(pv.x) < 1.15 && Math.abs(pv.y) < 1.15) || d > th.far) return null;
    const s = clamp(14 / (d + 6) + 0.62, 0.72, 1.15), size = labelSize(th.kind, th.text, th.subText);
    const x = (pv.x * 0.5 + 0.5) * W, y = (-pv.y * 0.5 + 0.5) * Hh, w = size.w * s;
    return { x0: x - w / 2, x1: x + w / 2, y0: y - size.h * s, y1: y, d, inFrame: Math.abs(pv.x) <= 1 && Math.abs(pv.y) <= 1 };
  }
  // the labels layer's faded top band (ui.css --lab-cut and --lab-fade): read again at most every half second
  const layerEl = document.getElementById('labels');
  const probe = document.createElement('div');                  // the same band, without the arrival title's (ui.css .lab-probe)
  probe.className = 'lab-probe'; probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;';
  meter.appendChild(probe);
  let band = { at: -1, key: '', top: 0 };
  // a computed length-percentage as the layer has it: '62px', '33%' (of the window's height), 'calc(62px + 52px)'
  const lengthOf = v => { let n = 0; for (const m of String(v).matchAll(/(-?[\d.]+)(px|%)/g)) n += m[2] === '%' ? +m[1] * window.innerHeight / 100 : +m[1]; return n; };
  function topBand(t) {
    const k = window.innerWidth + 'x' + window.innerHeight + document.body.className;
    if (k !== band.key || t - band.at > 0.5) {
      let top = 0;
      top = bandOf(layerEl);
      band = { at: t, key: k, top };
    }
    return band.top;
  }
  // the bottom of a band (--lab-cut + --lab-fade) on an element; none under ?shot=1, where the layer is not masked
  function bandOf(el) {
    if (document.body.classList.contains('shot') || !el) return 0;
    try { const cs = getComputedStyle(el); return lengthOf(cs.getPropertyValue('--lab-cut')) + lengthOf(cs.getPropertyValue('--lab-fade')); } catch (e) { return 0; }
  }
  // a label shows when it has words, when a near-only label is near (or at its stop), when it is not another stop's (`away`),
  // and when the rule of rank has not made it give way (`yield`)
  function showLabel(th) { th.label.show(!!th.worded && (!th.near || th.close) && !th.away && !th.yield); }
  const farThings = [things.anvil, things.refuse, things.comply, gateThing];
  const nearThings = [things.map, things.hearth, ...moulds.map(m => m.th), ...Object.values(racks).map(r => r.th)];
  const mine = (th, f) => th.it === f || th.poi === f;
  const stopOf = f => (!f ? null : f === groups.moulds || f === groups.racks ? f.id : (nearThings.find(th => mine(th, f)) || {}).group || (Object.values(things).some(th => mine(th, f)) ? '' : null));
  const ownAt = (th, f, at) => at !== null && (mine(th, f) || (!!th.group && at === th.group));
  let named = null;                                       // the one mould named walking free
  let stopCard = { f: null, key: '', card: null };        // the card the stop the visitor stands at opens (hud.freeRect), once per stop
  function nearLabels(camera, t = 0) {
    const e = camera.position, f = nav.focused, at = stopOf(f);          // at: null walking free, else the stop's group ('' for none)
    const W = window.innerWidth || 1280, Hh = window.innerHeight || 720, narrow = W < 900;
    for (const c of Object.values(crucibles)) {
      const y = gaugeY(c, e.x, e.z);
      if (Math.abs(y - c.labelY) > 0.01) { c.labelY = y; things[c.key].label.move([c.x, y, 0]); }
    }
    if (narrow !== st.narrow) {
      st.narrow = narrow; frameRev++;                    // other names and heights: a stop frames anew
      placeRackNames();
      for (const r of Object.values(racks)) if (r.th.worded) { r.th.text = rackName(r, narrow); r.th.label.set(r.th.text, r.th.subText); }
    }
    camera.updateMatrixWorld();
    for (const th of farThings) { const away = at !== null && !mine(th, f); if (away !== !!th.away) { th.away = away; showLabel(th); } }
    // walking free: the one mould to name
    if (at !== null) named = null;
    else {
      let best = null, cur = null;
      for (const m of moulds) {
        const th = m.th; th.d = Math.hypot(e.x - th.near[0], e.z - th.near[1]);
        if (!th.worded || th.d >= NEAR) continue;
        pv.set(th.anchor[0], th.anchor[1], th.anchor[2]).project(camera);
        if (!(pv.z < 1 && pv.z > -1 && Math.abs(pv.x) <= 1 && Math.abs(pv.y) <= 1)) continue;
        if (th === named) cur = th;
        if (!best || th.d < best.d) best = th;
      }
      named = cur && best && best.d > cur.d - MOULD_KEEP ? cur : best;
    }
    for (const th of nearThings) {
      th.d = Math.hypot(e.x - th.near[0], e.z - th.near[1]);
      const close = at !== null ? ownAt(th, f, at) : th.group === 'moulds' ? th === named : th.d < NEAR;
      if (close === th.close) continue;
      th.close = close; showLabel(th);
    }
    rankLabels(camera, f, at, W, Hh, narrow, t);
  }
  // The rule of rank: of the labels that would show, in rank order, each keeps its place unless its box touches one already kept
  function rankLabels(camera, f, at, W, Hh, narrow, t) {
    let card = null;
    if (narrow && at !== null) {
      const k = layoutKey();
      if (stopCard.f !== f || stopCard.key !== k) stopCard = { f, key: k, card: (ctx.hud && ctx.hud.freeRect && ctx.hud.freeRect(f) || {}).card || null };
      card = stopCard.card;
    }
    const top = narrow && at !== null ? topBand(t) : 0, free = at === null, band = free ? bandOf(probe) : 0;
    const dt = clamp(t - (rankT ?? t), 0, 0.1); rankT = t;
    // a glide, or a jump of the eye (a place, a new realm), starts every name afresh: the margin is for a visitor at rest or
    // walking, against flicker at an edge, not for a view that was never seen
    const cp = camera.position, cd = camera.getWorldDirection(rankDir), jump = nav.mode === 'glide' || !rankEye
      || Math.hypot(cp.x - rankEye[0], cp.y - rankEye[1], cp.z - rankEye[2]) > 0.5 || cd.dot(rankLook) < 0.98;
    rankEye = [cp.x, cp.y, cp.z]; rankLook.copy(cd);
    const cand = [];
    for (const th of labelThings) {
      if (!th.worded || (th.near && !th.close) || th.away) { th.box = null; th.out = true; th.fresh = true; edgeFade(th, 0, dt); continue; }
      th.box = boxOf(camera, th, W, Hh);
      // walking free, a name fades out as its box nears the frame's left or right edge or enters the faded band at the top
      // (ui.css, .lab-probe), so it is gone before it would be cut; once out it comes back only when it is clear by a margin.
      // A name that was not there a frame ago (no words, too far, out of the frame) is judged without the margin
      if (free && th.box) {
        const b = th.box, side = Math.min(b.x0, W - b.x1), top = b.y0 - band, gone = side < EDGE_FADE[0] || top < 0;
        if (th.fresh || jump) th.out = gone; else if (gone) th.out = true; else if (side > EDGE_FADE[2] && top > TOP_BACK) th.out = false;
        th.fresh = false;
        edgeFade(th, th.out ? 0 : smooth((side - EDGE_FADE[0]) / (EDGE_FADE[1] - EDGE_FADE[0])), dt);
      } else { th.out = !th.box; th.fresh = !th.box; edgeFade(th, th.box ? 1 : 0, dt); }
      const own = at !== null && ownAt(th, f, at);
      const rank = th === things.anvil ? -1e9 : (own ? -1e6 : 0) + th.box?.d - (th.yield ? 0 : RANK_KEEP);
      cand.push({ th, rank: th.box ? rank : -1e12 });
    }
    cand.sort((a, b) => a.rank - b.rank);
    const kept = [];
    for (const { th } of cand) {
      const b = th.box;
      let give = false;
      if (b && !th.out) {
        const m = SPARE[th.yield ? 1 : 0], mm = th.yield ? SPARE[1] - SPARE[0] : 0;
        give = kept.some(k => b.x0 < k.x1 + m && k.x0 < b.x1 + m && b.y0 < k.y1 + m && k.y0 < b.y1 + m);
        // a stop's own name on a narrow screen: whole, below the faded band and clear of the card, or not at all; and readable:
        // a name the layer would draw faint with distance (under 0.9) is not drawn
        if (!give && narrow && at !== null) {
          const E = EDGE + mm;
          give = b.x0 < E || b.x1 > W - E || b.y0 < top + mm || b.y1 > Hh - E
            || (!!card && b.x0 < card.x1 + E && card.x0 < b.x1 + E && b.y0 < card.y1 + E && card.y0 < b.y1 + E)
            || layerFade(th, b.d) < (th.yield ? 0.92 : 0.9);
        }
        if (!give) kept.push(b);
      }
      if (give !== !!th.yield) { th.yield = give; showLabel(th); }
    }
  }
  // the labels layer's own fade with distance (core/labels.js): full to 3/4 of `far`, nothing at `far`
  const layerFade = (th, d) => clamp((th.far - d) / (th.far * 0.25), 0, 1);
  const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  // a name's edge fade: down at once (it follows the edge, so it is never seen cut), back up eased (it never pops)
  function edgeFade(th, want, dt) {
    const k = th.dim ?? 1, n = want < k ? want : k + (want - k) * Math.min(1, dt * 6);
    if (Math.abs(n - k) > 1e-4 || th.dim === undefined) { th.dim = n; if (th.label && th.label.fade) th.label.fade(n); }
  }

  /** Lay a look over the hall.  `warm` is the veiled rehearsal: no strikes are read out of it. */
  function apply(L, warm = false) {
    const W = words(L), lit = L.state === 'lit', cold = L.state === 'cold', sealed = !lit && !cold;     // sealed or waiting: the same dark hall
    // counts that rose since the last look land one after another, so each blow is seen (and, but for ore reaching the hearth, heard)
    if (!warm && settled) strikes(cur, L).slice(0, 8).forEach((s, i) => fx.queue.push({ at: time.value + 0.2 + i * 0.55, run: () => {
      strike(s); if (s.vessel !== 'hearth') { try { ctx.audio?.strike?.({ cold: s.key === 'refuse' }); } catch (e) { /* sound is optional */ } } } }));
    if (!warm) cur = L;
    realm.subtitle = W.subtitle;

    // words: the anvil always speaks; every other thing only when there are counts
    setText(things.anvil, W.anvil);
    things.anvil.it.title = sealed ? 'The Forge' : 'The Great Anvil';
    for (const k of ['refuse', 'comply']) setText(things[k], lit ? W[k] : null);
    setText(things.map, lit ? W.map : null);
    for (const m of moulds) setText(m.th, lit ? W.moulds[m.key] : null);
    for (const r of Object.values(racks)) { r.full = lit ? W.racks[r.key].text : ''; setText(r.th, lit ? { ...W.racks[r.key], text: rackName(r, st.narrow), data: W.racks.data } : null); r.th.it.title = lit ? r.full.split(' · ')[0] : ''; }
    setText(things.hearth, lit ? W.hearth : null);
    gateThing.worded = !sealed; showLabel(gateThing);    // sealed: the hall says "The Forge", "sealed", and nothing else
    groups.moulds.sub = lit ? `${MOULD_KEYS.filter(k => L.moulds[k]).length} of 3 ready` : '';
    groups.moulds.data = lit ? Object.fromEntries(MOULD_KEYS.map(k => [k === 'refresh_map' ? 'refresh_the_map' : k === 'train_cycle' ? 'training_cycle' : k, W.moulds[k].sub])) : {};
    groups.racks.sub = lit ? 'what the tags have cast' : ''; groups.racks.data = lit ? W.racks.data : {};
    pois.length = 0;
    for (const id of POI_ORDER) { if (!lit && id !== 'anvil') continue; pois.push(groups[id] || things[id].poi); }
    pois.push(...extraPois, gateThing.poi);

    // light
    // sealed and cold are the hall by moonlight: a cool fill that lets the coffers, the ring and the near piers be read, and the
    // shaft's own pool on the floor sending a little blue back up (the anvil's lamp, set low and cool, stands in for that bounce)
    rig.hemi = lit ? 7 : cold ? 15 : 17;
    rig.sky.setHex(HEMI[lit ? 'lit' : 'dark'][0]); rig.ground.setHex(HEMI[lit ? 'lit' : 'dark'][1]);
    rig.anvil.setHex(lit ? 0xffb070 : 0x7f96c8);
    if (lit) anvilLight.position.set(0, 5.4, 0.4); else anvilLight.position.set(0, 1.4, 2.2);
    rig.key = lit ? 16 : cold ? 7 : 22;
    rig.keyCol.copy(lit ? COL.keyWarm : COL.keyCold);
    rig.shaft = lit ? 0.3 : cold ? 0.2 : 0.6;
    anvilLight.userData.want = lit ? 15 : cold ? 4 : 5;
    hearth.light.userData.want = lit ? 22 : cold ? 0.25 : 0;
    hearth.want = sealed ? 0 : 1;                          // the hearth's door: shut on a sealed hall
    hearth.fire.visible = lit;
    // lit, a dark crust split by bright seams (all bright, the bed reads as one cream lump); cold, a few seams still red
    hearth.coalMat.uniforms.uI.value = lit ? 1.5 : cold ? 0.55 : 0; hearth.coalMat.uniforms.uBias.value = lit ? 0.16 : 0.42;
    hearth.rise.material.uniforms.uI.value = lit ? 0.5 : 0;
    cressetMat.uniforms.uI.value = lit ? 1.5 : 0; coronaCoal.uniforms.uI.value = lit ? 1.5 : 0;
    flames.material.uniforms.uI.value.set(lit ? 1 : 0, lit ? 1 : 0);
    coronaLight.userData.want = lit ? 9 : 0;
    st.rim = lit ? 0.1 : 0;
    embers.visible = !sealed; embers.material.uniforms.uI.value.set(lit ? 1 : 0, lit ? 1 : cold ? 0.7 : 0);   // a cold forge: only the hearth's last sparks
    channelMat.uniforms.uI.value = lit ? 1.35 : 0;      // the tone curve carries a hard-driven orange to cream: molten metal is held low to stay metal
    moulds.channel.visible = lit;

    // the anvil: a dark billet until a checkpoint is in use, then the Blade
    const want = lit && L.model ? (L.checkpoint ? 'blade' : 'billet') : 'bare';
    if (want !== st.blade) { st.blade = want; blade.visible = want === 'blade'; billet.visible = want === 'billet'; shadowDirty = true; }

    // crucibles: the melt stands at `have` eighths; one port lights for each
    for (const c of Object.values(crucibles)) {
      const have = lit ? L[c.key].have : 0;
      c.target = P.MELT.y0 + have * P.MELT.step - 0.03; c.melt.visible = have > 0;
      if (!settled) { c.level = c.target; c.melt.position.y = c.level; }
      if (have !== c.have) {
        c.have = have;
        const on = c.hot.clone().multiplyScalar(1.9);
        for (let i = 0; i < NEED; i++) c.ports.setColorAt(i, i < have ? on : COL.off);
        c.ports.instanceColor.needsUpdate = true;
      }
      c.light.userData.want = have > 0 ? 1.2 + have * 0.45 : 0;        // held low: on the polished floor a brighter lamp is a pool of glare
      c.heat.material.uniforms.uI.value = have > 0 ? 0.1 + 0.05 * have : 0;
      c.plume.visible = have > 0; c.plumeI = have > 0 ? 0.05 + 0.03 * have : 0;
      c.plume.material.uniforms.uH.value = 0.9 + 0.42 * have;
    }
    // the Map: dark until both are full, then one even shimmer (no cell is ever lit alone: there is no per-cell count yet)
    st.mapOn = lit && L.mapReady;
    // moulds
    for (const m of moulds) { m.on = lit && L.moulds[m.key]; m.fill.visible = !!m.on; m.heat.material.uniforms.uI.value = m.on ? 0.42 : 0; }
    // racks: at most sixty of each; the label carries the true number
    const n = { gold: L.ingots.gold, good: L.ingots.good, bad: L.ingots.bad, pairs: L.pairs };
    for (const r of Object.values(racks)) { const c = lit ? n[r.key] : 0; if (c !== r.n) { r.n = c; for (const im of r.meshes) setCount(im, c); } }
    // ore
    const os = lit ? oreScale(L.turns) : 0;
    ore.visible = os > 0; if (os > 0) ore.scale.setScalar(os);
    oreCollider.r = os > 0 ? 0.75 * os : 0.01;

    // the environment the metals reflect follows the state (two captures of one size: only a texture changes hands)
    if (envs.lit) scene.environment = lit ? envs.lit : envs.dark;
    st.state = L.state;
    if (!settled) style(0, 1);
    if (shadowDirty && shadows) { engine.renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    if (pendingSub && !warm) { const p = pendingSub; pendingSub = ''; realm.onRoute(p); }
  }

  /** Everything that moves between looks: eased once the hall is shown, at once while it is being built. */
  function style(dt, snap = 0) {
    const t = time.value, e = snap ? 1 : 1 - Math.exp(-dt * 2.6), lit = st.state === 'lit';
    hemi.intensity += (rig.hemi - hemi.intensity) * e; hemi.color.lerp(rig.sky, e); hemi.groundColor.lerp(rig.ground, e); anvilLight.color.lerp(rig.anvil, e);
    key.color.lerp(rig.keyCol, e); key.intensity += (rig.key - key.intensity) * e;
    const su = shaft.material.uniforms; su.uColor.value.lerp(rig.keyCol, e); su.uI.value += (rig.shaft - su.uI.value) * e;
    motes.material.uniforms.uColor.value.lerp(rig.keyCol, e);
    // the hammer's flash and the two-second flares
    fx.flash = Math.max(0, fx.flash - dt * 3.2);
    const fl = dt / 2;
    hearth.flare = Math.max(0, hearth.flare - fl); hearth.gust = Math.max(0, hearth.gust - dt / 3);
    const flick = lit ? 0.92 + 0.08 * Math.sin(t * 7.1) * Math.sin(t * 2.3) : 1;
    for (const l of points) l.userData.k += (l.userData.want - l.userData.k) * e;
    anvilLight.intensity = anvilLight.userData.k + fx.flash * 50;
    hearth.light.intensity = hearth.light.userData.k * flick * (1 + hearth.flare * 1.6);
    coronaLight.intensity = coronaLight.userData.k * flick * (1 + fx.corona * 0.8);
    fx.corona = Math.max(0, fx.corona - fl); flames.material.uniforms.uFlare.value = Math.sin(Math.min(1, fx.corona * 1.15) * Math.PI) * 0.7 + fx.corona * 0.3;
    mat.rim.emissiveIntensity += (st.rim - mat.rim.emissiveIntensity) * e;
    { const g = mat.rim.emissiveIntensity * 10; mat.ingotGold.emissiveIntensity = 0.32 * g; mat.ingotSteel.emissiveIntensity = 0.22 * g; mat.ingotSlag.emissiveIntensity = 0.5 * g; }
    for (const c of Object.values(crucibles)) {
      c.flare = Math.max(0, c.flare - fl);
      const env = Math.sin(Math.min(1, c.flare * 1.15) * Math.PI) * 0.6 + c.flare * 0.4;
      c.light.intensity = c.light.userData.k * (1 + env * 2.4);
      c.mat.uniforms.uI.value = 1.2 * (1 + env * 1.3);
      c.plume.material.uniforms.uI.value = (c.plumeI || 0) * (1 + env * 1.6);
      c.level += (c.target - c.level) * (snap ? 1 : 1 - Math.exp(-dt * 0.9)); c.melt.position.y = c.level;
    }
    for (const m of moulds) { m.flare = Math.max(0, m.flare - fl); m.k += ((m.on ? 1 : 0) - m.k) * e; m.mat.uniforms.uI.value = (1.4 + m.flare * 2.2) * Math.max(m.k, 0.02); }
    for (const r of Object.values(racks)) r.flare = Math.max(0, r.flare - fl);
    flash.userData.k = fx.flash;
    for (const s of fx.flares) {
      const u = s.userData, k = s === flash ? u.k * u.k : Math.sin(Math.min(1, u.k) * Math.PI) ** 0.8;
      if (s !== flash) u.k = Math.max(0, u.k - fl);
      s.material.color.copy(u.col).multiplyScalar(k * (s === flash ? 3.2 : 0.55)); s.scale.setScalar(s === flash ? 3.4 + (1 - u.k) * 3 : u.size);
    }
    // the hearth's shutter, the bellows, the map's shimmer
    hearth.open += (hearth.want - hearth.open) * (snap ? 1 : 1 - Math.exp(-dt * 1.4));
    hearth.door.position.y = P.HEARTH.doorY + hearth.open * P.HEARTH.lift;
    bellowsPart.extra.breathe(lit ? 0.5 + 0.5 * Math.sin(t * (0.9 + hearth.gust * 2.4)) : 0.1);
    hearth.fire.scale.setScalar(1 + hearth.flare * 0.5);
    st.mapK += ((st.mapOn ? 1 : 0) - st.mapK) * (snap ? 1 : 1 - Math.exp(-dt * 0.7));
    mat.cell.emissiveIntensity = st.mapK * (0.2 + 0.11 * Math.sin(t * 0.6));    // ready to light, not alight: one slow even shimmer
    mat.blade.emissiveIntensity = 0.3 + 0.06 * Math.sin(t * 1.3) + fx.flash * 0.8;      // a glow that leaves its four faces readable: driven harder it is a candle
  }

  // Every look the hall can take, drawn once while it is still veiled: sealed, cold, lit and empty, lit and full, and a strike
  // (sparks, halos, flares).  After this a poll only meets programs that already exist.
  function warmUp() {
    const r = engine.renderer, rt = engine.composer.readBuffer, prevRT = r.getRenderTarget();
    const cam = engine.camera.clone(); cam.position.set(0, 1.65, 19); cam.lookAt(0, 5, -6); cam.updateMatrixWorld(true);
    const owner = { allowed: true, configured: true }, model = (o) => ({ connected: true, models: [{ model_name: 'warm', turns: 0, training_pairs: 0, by_kind: {}, needed_to_light: { refuse: NEED, comply: NEED }, proposals: {}, active_checkpoint: null, ...o }] });
    const full = model({ turns: 4000, training_pairs: 90, by_kind: { refuse: 9, comply: 9, good: 90, bad: 90, gold: 90 }, needed_to_light: { refuse: 0, comply: 0 },
      proposals: { refresh_map: true, hunt: true, train_cycle: true }, active_checkpoint: 'warm' });
    const looks = [readLook(null, null), readLook(owner, { connected: false, reason: 'unreachable' }), readLook(owner, model({})), readLook(owner, full)];
    const draw = () => {
      if (mirror) mirror.render(cam, scene);
      if (shadows) r.shadowMap.needsUpdate = true;
      try { r.setRenderTarget(rt); r.render(scene, cam); } finally { r.setRenderTarget(prevRT); }
    };
    // every piece is drawn in the rehearsal, whichever way the eye happens to face: nothing is left to upload on the first turn of the head
    const culled = []; scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    wallTop.visible = true;
    for (const L of looks) { apply(L, true); style(0, 1); draw(); }
    for (const key of ['refuse', 'gold', 'hunt', 'turns']) strike({ key, vessel: key === 'gold' ? 'racks' : key === 'hunt' ? 'moulds' : key === 'turns' ? 'hearth' : 'refuse' });
    for (const q of fx.queue.splice(0)) q.run();
    style(0.016, 0); draw();
    for (const o of culled) o.frustumCulled = true; wallTop.visible = st.high;
    // put the rehearsal away: no flare, no spark and no halo is left burning
    fx.flash = 0; fx.corona = 0; hearth.flare = hearth.gust = 0;
    for (const c of Object.values(crucibles)) c.flare = 0; for (const m of moulds) m.flare = 0; for (const k of Object.values(racks)) k.flare = 0;
    for (const s of fx.flares) s.userData.k = 0; for (const b of fx.bursts) b.material.uniforms.uT0.value = -1000;
    apply(cur, true); style(0, 1);
  }

  // ---------------------------------------------------------------------------------------------- mirror, realm
  const mirror = low ? null : createMirror(engine, M, { y: 0.002, scale: tier.name === 'high' ? 0.5 : 0.33, hide: [floor.object, inlay], only: [hall] });
  const envs = { dark: null, lit: null };
  const allOccluders = () => (st.high ? occluders.filter(o => !o.roof) : occluders);
  const extraPois = [];                                      // what the overlay builder adds to the compass
  let shadowDirty = true, pendingSub = '';

  // A stop is fitted again when the frame changes under it: a resize (a window narrowed, a phone turned), the banner, the
  // card's words.  REFIT_WAIT seconds after the last change, if the visitor still stands at a stop of this hall that is fitted
  // (frame()), the eye glides to the pose fitted for the new frame (nav.refocus: about 0.6 s, the focus and its card kept,
  // the eye's height carried by the glide).  A glide under way (the step up itself) ends first.
  const REFIT_WAIT = 0.3, layout = { key: '', due: 0 };
  const fitted = f => !!f && (f === groups.moulds || f === groups.racks || Object.values(things).some(th => th.it === f && th.frame));
  function refit(t) {
    const k = layoutKey();
    if (k !== layout.key) { if (layout.key) layout.due = t + REFIT_WAIT; layout.key = k; return; }
    if (!layout.due || t < layout.due || nav.mode === 'glide') return;
    layout.due = 0;
    const f = nav.focused;
    if (!fitted(f)) return;
    const p = f.focus, s = nav.state, a = Math.atan2(-(p.look[0] - p.pos[0]), -(p.look[2] - p.pos[2]));
    const dl = Math.hypot(p.look[0] - p.pos[0], p.look[2] - p.pos[2]), pitch = Math.atan2(p.look[1] - p.pos[1], dl);
    const moved = Math.hypot(p.pos[0] - s.x, p.pos[1] - s.y, p.pos[2] - s.z) > 0.02 || Math.abs(wrapPi(a - s.yaw)) > 0.004 || Math.abs(pitch - s.pitch) > 0.004 || Math.abs((p.fov || 60) - s.fov) > 0.3;
    if (moved) { nav.refocus(p, 0.6); fitLog.push({ t: +t.toFixed(2), key: k, to: p.pos.map(v => +v.toFixed(2)) }); if (fitLog.length > 20) fitLog.shift(); }
  }
  const fitLog = [];

  const realm = {
    id: 'forge', title: 'The Forge', subtitle: '',
    soundLevel: () => (st.state === 'lit' ? 1 : st.state === 'cold' ? 0.2 : 0),     // the sound bed: the fire, embers, or nothing (sealed, waiting)
    scene,
    look: { exposure: 1.12, bloom: { strength: 0.36, radius: 0.62, threshold: 0.92 },
      grade: { contrast: 1.1, saturation: 1.08, vignette: 0.42, grain: 0.03, shadows: [0.012, 0.004, -0.004], highlights: [0.014, 0.004, -0.012] } },
    colliders, get occluders() { return allOccluders(); }, bounds: { r: 58 }, oracle: { dist: 58 },
    ground: groundOf(toGround, 0),
    spawn: { pos: [0, SPAWN_Z], yaw: 0, pitch: 0.27 },
    // the glide starts just inside the door and a little high, where the first frame holds the dome, the corona and its shaft,
    // the anvil and both crucibles with the near piers out at the edges, and settles to the standing pose
    arrival: { from: { pos: [0, 3.6, 21.4], look: [0, 5.0, 0], fov: 62 }, secs: 3.2 },
    interactables, triggers, pois, veil: [0.07, 0.03, 0.02],
    async afterPlace() {
      // the hall lights itself: one probe for the dark hall and one for the lit one, each taken twice so metal reflects lit metal
      const hide = [shaft, motes]; hall.traverse(o => { if (o.isPoints || o.isSprite) hide.push(o); });
      const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
      const at = new THREE.Vector3(0, 4.6, 7), rd = engine.renderer;
      const probe = L => {
        apply(L, true); style(0, 1); rd.shadowMap.needsUpdate = true;
        const env = engine.captureEnv(at, 128); scene.environment = env;
        const env2 = engine.captureEnv(at, 128); env.dispose();
        return env2;
      };
      const litLook = cur.state === 'lit' ? cur : readLook({ allowed: true }, { connected: true, models: [{ model_name: 'probe', turns: 30, by_kind: { good: 12, bad: 4, gold: 6 }, needed_to_light: { refuse: 3, comply: 3 }, training_pairs: 6 }] });
      envs.dark = probe(readLook(null, null));
      scene.environment = sky.env;
      envs.lit = probe(litLook);
      hide.forEach((o, i) => { o.visible = vis[i]; });
      try { warmUp(); } catch (e) { console.warn('forge warm-up', e); }
      if (shadows) { rd.shadowMap.autoUpdate = false; rd.shadowMap.needsUpdate = true; }
      // dreamed things, when the overlay has any for this hall: frames on the ambulatory wall, keepsakes in its niches
      try {
        const bm = await import('./builder.js');
        if (bm && typeof bm.buildScope === 'function') {
          const b = await Promise.race([bm.buildScope(ctx, 'forge', { slots: scopeSlots, lots: [] }), new Promise(r => setTimeout(() => r(null), 6000))]);
          if (b && b.object && !disposed) {
            built = b; hall.add(b.object);
            colliders.push(...(b.colliders || [])); occluders.push(...(b.occluders || [])); interactables.push(...(b.interactables || [])); extraPois.push(...(b.pois || []));
            apply(cur, true);
          } else if (b && b.dispose) b.dispose();
        }
      } catch (e) { built = null; }
      realm.update(0, 0, engine.camera);
      settled = true;                                     // from here on changes ease, and a risen count is a strike
    },
    onRoute(sub) {
      const id = String(sub || '').toLowerCase().replace(/^\/+|\/+$/g, '').split('/')[0];
      // the hall's bare address (Back from a stop, a link to #/forge): like every realm it moves nobody, but a stop of this
      // hall that is still focused ends there, so the card closes and a held eye comes down where it stands
      if (!id) { pendingSub = ''; if (stopOf(nav.focused) !== null) nav.release(); return; }
      // a sealed or cold hall has only its anvil to step up to; a waiting one remembers the address until the first answer
      const known = POI_ORDER.includes(id) || things[id];
      if (!known) return;
      if (st.state === 'waiting') { pendingSub = id; return; }
      const thing = st.state === 'lit' ? (groups[id] || (things[id] && things[id].it)) : things.anvil.it;
      if (!thing) return;
      const go = () => { if (!disposed) nav.focus(thing.focus, thing); };
      if (nav.mode !== 'glide') { go(); return; }
      // a glide is under way: our own arrival (step up once it settles) or a focus on this very thing (nothing to do)
      if (nav.state.focused) return;
      const off = nav.on('mode', m => { if (m === 'glide') return; off(); clearTimeout(tid); if (!nav.state.focused) go(); });
      const tid = setTimeout(off, 12000); timers.push(tid);
    },
    update(t, dt, camera) {
      time.value = t;
      pxScale.value = (engine.renderHeight || engine.renderer.domElement.height) * 0.5 / Math.tan(THREE.MathUtils.degToRad((camera.fov || 60) / 2));
      sky.update(t, dt, camera);
      nearLabels(camera, t);
      refit(t);
      for (let i = 0; i < fx.queue.length;) { if (fx.queue[i].at <= t) fx.queue.splice(i, 1)[0].run(); else i++; }
      style(dt, settled ? 0 : 1);
      // the Oracle's cut-away: lift the dome off when the eye is high above the hall (two heights, so it never chatters)
      const high = camera.position.y > (st.high ? 27 : 30);
      if (high !== st.high) { st.high = high; roof.visible = !high; wallTop.visible = high; labels.setSight(allOccluders()); }
      // from above the hall opens up: more fill, so the layout can be read
      if (high) hemi.intensity = Math.max(hemi.intensity, 9);
      if (built && built.update) { try { built.update(t, dt, camera); } catch (e) { /* dreams are optional */ } }
      if (mirror) { if (!high) mirror.render(camera, scene); else M.uniforms.uMirrorOn.value = 0; }
    },
    dispose() {
      disposed = true;
      for (const id of timers) clearTimeout(id);
      if (built && built.dispose) { try { built.dispose(); } catch (e) { /* gone */ } }
      if (mirror) { mirror.dispose(); M.uniforms.uMirrorOn.value = 0; }
      for (const k of ['dark', 'lit']) if (envs[k]) envs[k].dispose();
      for (const o of own) o.dispose();
      meter.remove();
      try { document.fonts.removeEventListener('loadingdone', onFonts); } catch (e) { /* no font events */ }
    },
  };

  // dreams: each sunk panel of the ambulatory wall takes one hanging, and a piece may stand on the floor before it.  The racks'
  // bay has none.  The 60 degree bay held racks until 0.2.0's last pass: its slots come last, so what hangs elsewhere keeps its place
  const slotsOf = a => {
    const n = [-Math.cos(a), 0, -Math.sin(a)], [wx, wz] = polar(a, RI + P.ARCH.depth - 0.02), [px, pz] = polar(a, RI - 1.3);
    scopeSlots.push({ kind: 'wall', pos: [wx, 3.35, wz], normal: n, w: 2.8, h: 3.2, noEmpty: true });
    scopeSlots.push({ kind: 'plinth', pos: [px, 0, pz], normal: [0, 1, 0], w: 1.2, h: 1.2 });
  };
  const LATE = 60 * DEG;
  for (const a of ARCHES) if (Math.abs(a - RACK_A) > 0.2 && Math.abs(a - LATE) > 0.2) slotsOf(a);
  slotsOf(LATE);

  realm.debug = { apply, warmUp, style, strike, look: () => cur, asks: () => asks.slice(-20), emblems: { at: emblemAt, r: P.ARCH.R }, readLook, hall, roof, mirror, crucibles, moulds, racks, hearth, rig, key, hemi, points, fx, things, envs,
    groups, gate: gateThing,
    /** a stop's fit box (corners) and what frame() last made of it: { fit, last: { free, rect, box, fits, upright, fov, pos } } */
    stop: id => { const g = groups[id], th = things[id], fr = g ? g.frame : th && th.frame; return fr ? { fit: fr.fit, last: fr.last || null } : th && th.fit ? { fit: th.fit, last: null } : null; },
    /** the box each label of the hall would take on screen now, as the rule of rank sees it (tests compare it with the page) */
    labelBoxes: () => { const cam = engine.camera, W = window.innerWidth, Hh = window.innerHeight; cam.updateMatrixWorld(); return labelThings.filter(th => th.worded).map(th => { const box = boxOf(cam, th, W, Hh);
      return { text: th.text, box, shown: !!th.worded && (!th.near || th.close) && !th.away && !th.yield, far: th.far, fade: box ? +layerFade(th, box.d).toFixed(3) : 0 }; }); },
    named: () => (named ? named.it.id : null),
    /** the two lower corners of a rack's first ingot, in the world (tests: how wide an ingot is drawn) */
    ingot: key => { const r = racks[key], [x, y, z] = P.rackSlot(0, key === 'pairs'), c = Math.cos(r.rot), s = Math.sin(r.rot);
      return [-0.1, 0.1].map(dx => [r.at[0] + (x + dx) * c + z * s, y, r.at[1] - (x + dx) * s + z * c]); },
    /** the stops fitted again since the hall was built, for tests: [{ t, key, to }] */
    refits: () => fitLog.slice(),
    /** for tuning: what frame() makes of a stop's spec, with the card of stop `id` */
    tryFrame: (spec, id) => { const fn = frame({ ...spec, fit: spec.fit || (groups[id] ? groups[id].frame.fit : things[id].frame.fit) }), it = groups[id] || things[id].it; return { pose: fn(it), last: fn.last }; } };

  // first styling, then the live poll (restyle only).  A sealed hall asks nothing more: the counts are not this visitor's.
  apply(cur, true);
  const interval = demo ? 5000 : 20000;                     // the demonstration looks more often, so a visitor sees a tag land
  // no answer at the first look is not an answer: the hall waits and asks again until one comes, each ask starting 3 s after
  // the last one ended for its first 30 s and 20 s after from then on (an ask that hangs takes up to its 4 s limit first, so
  // such asks start about 7 s apart); that answer decides (sealed only when the server says so)
  let wasOpen = cur.state === 'lit' || cur.state === 'cold', heard = !!first;
  const again = () => (heard ? interval : Date.now() - born < 30000 ? 3000 : 20000);
  const tick = async () => {
    if (disposed) return;
    const L = await Promise.race([takeLook(), new Promise(r => setTimeout(() => r(null), 12000))]);
    if (disposed) return;
    if (L) { heard = true; apply(L); wasOpen = wasOpen || L.state !== 'sealed'; }
    if (wasOpen || !heard) timers.push(setTimeout(tick, again()));
  };
  if (wasOpen || !heard) timers.push(setTimeout(tick, again()));

  return realm;
}
