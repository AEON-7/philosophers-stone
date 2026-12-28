// The Plaza (Hall of Temples): the hub every visitor arrives in.
//
// A visitor arrives on the south avenue at blue hour: a water mirror holds the Commons rotunda ahead,
// lantern-lined processional ways radiate to tall gate beacons, and two staggered rings of persona
// temples (one real small building each, type by `arch`, size by glory) stand around a garden band.
//
// Layout (metres, +Z south): Commons at the origin (rotunda Ri 18 + portico south), inner plaza to R 62,
// garden parterres R 62-90 (the builder's lots), temple rings R 104 / 138, gates R 172, bounds R 210.
import { THREE } from '../core/engine.js';
import { HeightFog, setFogSun } from '../core/glsl.js';
import { createMirror } from '../core/reflect.js';
import { Profile, lathe, merge, place, prep, box, groundOcc, TAU } from '../core/geo.js';
import { placePart, groundOf, hitProxy, mulberry32, hashStr, toWorld } from './place.js';
import { buildShrine, shrineTier, hueColor, shrineHalfWidth } from './shrines.js';
import { consolidate, instancePart, instanceChunks, polarKey, cypressPart, mat4At, faceCentre, createHalos, doorVeils, banners as bannerMesh, crownOrbs, lanternPart, waterMirror,
  avenueGeometry, parterre, forecourtGeometry, farTrees, steppedPlatform, dreamPlume } from './plaza-parts.js';
import { createPulse, pulseLook, pulseDemo } from './pulse.js';
import { demoSwitch } from '../core/local.js';
import { GATES, gateOf } from '../stone/world.js';

// The sanctum we came back from (realms.js hands us only the previous realm id; remember the route).
let lastTemple = null;
try {
  window.addEventListener('hashchange', e => { const m = /#\/temple\/([a-z0-9][a-z0-9_-]{0,39})/.exec(e.oldURL || ''); if (m) lastTemple = m[1]; });
  const nav0 = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  const m0 = nav0 && /#\/temple\/([a-z0-9][a-z0-9_-]{0,39})/.exec(nav0.name || '');
  if (m0) lastTemple = m0[1];
} catch (e) { /* no window (tests) */ }

const Ri = 18, T = 5, Ro = Ri + T, FL = 1.5, SPRING = 16, DOME_H = 20, ZP = 24.2;
const R_IN = 106, R_OUT = 139, R_GATE = 172, R_PAVE = 158, BOUNDS = 205, R_HEDGE = 207;
const GARDEN = [60, 84];

// own reflection uniforms for the water mirror (module-level: the cached material keeps its compiled uniforms)
const myMirror = { uMirrorTex: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } };

const SOUTH = { a: Math.PI / 2, w: 15 };
const AVENUES = [SOUTH, ...GATES.map(g => ({ a: g.a, w: 10, gate: g.id }))];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const firstWords = (s, n = 7) => { const w = String(s || '').split(/\s+/).filter(Boolean); return w.slice(0, n).join(' ') + (w.length > n ? '…' : ''); };

// ---------------------------------------------------------------------------------------------
// Composition of the temple rings: inhabited and higher-glory temples on the inner ring; within each
// sector between two avenues the best temple takes the centre and matching types flank it in pairs.
// ---------------------------------------------------------------------------------------------
function layoutTemples(people) {
  const rank = p => ((p.displayed || p.stones || 0) > 0 ? 1000 : 0) + (p.glory || 0) * 10;
  const ranked = people.slice().sort((a, b) => rank(b) - rank(a) || (hashStr(a.persona) % 997) - (hashStr(b.persona) % 997));
  const nIn = Math.min(ranked.length, Math.round(ranked.length * 0.45));
  const rings = [{ R: R_IN, items: ranked.slice(0, nIn) }, { R: R_OUT, items: ranked.slice(nIn) }];
  const av = AVENUES.slice().sort((p, q) => p.a - q.a);
  const out = [];
  rings.forEach((ring, ri) => {
    const R = ring.R, clear = 16.5;
    const sectors = av.map((v, i) => {
      const nx = av[(i + 1) % av.length];
      let a0 = v.a + (v.w / 2 + clear) / R, a1 = nx.a + (i === av.length - 1 ? TAU : 0) - (nx.w / 2 + clear) / R;
      return { a0, a1, len: Math.max(0, (a1 - a0) * R), items: [] };
    });
    // largest-remainder share of the ring by usable arc length
    const total = sectors.reduce((s, x) => s + x.len, 0) || 1, n = ring.items.length;
    sectors.forEach(s => { s.want = n * s.len / total; s.cap = Math.floor(s.want); });
    let left = n - sectors.reduce((s, x) => s + x.cap, 0);
    sectors.slice().sort((p, q) => (q.want - q.cap) - (p.want - p.cap)).forEach(s => { if (left > 0) { s.cap++; left--; } });
    // deal temples to sectors in rank order so every quarter gets a mix
    const order = sectors.slice().sort((p, q) => q.len - p.len);
    let k = 0;
    for (const it of ring.items) {
      for (let tries = 0; tries < order.length; tries++) { const s = order[(k + tries) % order.length]; if (s.items.length < s.cap) { s.items.push(it); k = (k + tries + 1) % order.length; break; } }
    }
    for (const s of sectors) {
      const m = s.items.length; if (!m) continue;
      const slots = new Array(m);
      const pool = s.items.slice();
      const take = pred => { const i = pool.findIndex(pred); return i >= 0 ? pool.splice(i, 1)[0] : null; };
      let lo, hi;
      if (m % 2) { const c = (m - 1) / 2; slots[c] = pool.shift(); lo = c - 1; hi = c + 1; } else { lo = m / 2 - 1; hi = m / 2; }
      while (lo >= 0 && pool.length) {
        const a = pool.shift(); const b = take(x => x.arch === a.arch) || pool.shift();
        slots[lo--] = a; if (b) slots[hi++] = b;
      }
      // stagger the outer ring half a slot against the inner one
      // each temple takes an arc as wide as its facade plus its cypress pair; spare arc is shared evenly
      const items = slots.filter(Boolean), widths = items.map(p => 2 * (shrineHalfWidth(p) + 5.2));
      const avail = (s.a1 - s.a0) * R, total = widths.reduce((a, b) => a + b, 0);
      const extra = Math.max(0, avail - total) / items.length;
      let cursor = s.a0 * R + Math.min(0, avail - total) / 2;          // overfull: centre the overflow
      items.forEach((p, i) => { const wd = widths[i] + extra; out.push({ p, ring: ri, R, a: (cursor + wd / 2) / R }); cursor += wd; });
    }
  });
  return out;
}

export async function build(ctx, params = {}) {
  const { engine, M, K, F, nav, labels, api } = ctx;
  const tier = engine.tier, shadows = tier.shadows > 0, hi = tier.name === 'high', mid = tier.name === 'med';
  // geometric detail by tier (2 high, 1 med, 0 low): the hero rotunda, far temples, lanterns and trees get lighter below high
  const DET = Number.isFinite(tier.detail) ? tier.detail : (hi ? 2 : mid ? 1 : 0);
  const scene = new THREE.Scene();
  const sky = ctx.createSky('bluehour');
  const disposers = [];
  let disposed = false;

  // ---------------------------------------------------------------- data (each may fail; the realm stands without it)
  // the pulse (sparks per persona) is asked for now, beside the rest, and waited for at most 1.5 s once the temples stand
  const pulseDemoOn = demoSwitch('pulse', ctx.query) === 'demo';                  // on a local address only (core/local.js)
  // (a visitor is not told who stirred: the Commons' answer says so, and then it is not asked for at all)
  const commonsAsked = api.temple('commons').catch(() => null);
  let pulseSealed = false;
  const askPulse = () => commonsAsked.then(c => { pulseSealed = !!(c && Array.isArray(c.for_owner)); return pulseSealed ? null : api.x.pulse(); }).catch(() => null);
  const pulseFirst = pulseDemoOn ? null : Promise.race([askPulse(), new Promise(r => setTimeout(r, 1500, null))]);
  const [peopleAll, commons, areasRes, forgeRes] = await Promise.all([
    ctx.once('personas', () => api.personas()).catch(() => []),
    commonsAsked,
    api.areas().catch(() => null),
    // is this visitor the Forge's owner?  Asked once, here; an answer later than 1.5 s leaves the gate dormant
    Promise.race([api.x.forge().catch(() => null), new Promise(r => setTimeout(() => r(null), 1500))]),
  ]);
  const forgeOpen = !!(forgeRes && forgeRes.allowed === true);
  const people = (Array.isArray(peopleAll) ? peopleAll : []).filter(p => p && p.persona && p.persona !== 'commons').slice(0, 60);
  const commonsRec = (Array.isArray(peopleAll) ? peopleAll : []).find(p => p && p.persona === 'commons') || null;
  const areas = new Map(((areasRes && areasRes.areas) || []).map(a => [a.id, a]));
  let makeStone = null, buildScope = null;
  try { ({ makeStone } = await import('./stones.js')); } catch (e) { makeStone = null; }
  try { ({ buildScope } = await import('./builder.js')); } catch (e) { buildScope = null; }

  // ---------------------------------------------------------------- top-level groups (the mirrors reflect some of them)
  // G.lights holds every light of the realm (a fixed rig, never hidden; the mirrors reflect it too, see `reflect`):
  // a light count that changes between passes or while walking makes three.js recompile every lit material.
  const G = {};
  for (const k of ['lights', 'commons', 'city', 'ground', 'gates', 'trees', 'fx', 'props']) { G[k] = new THREE.Group(); G[k].name = k; scene.add(G[k]); }
  scene.add(sky.object);

  // ---------------------------------------------------------------- atmosphere + light (hero recipe, scaled to the plaza)
  scene.environment = sky.env; scene.environmentIntensity = 1.0;
  setFogSun(sky.sunDir, sky.colors.horizon.clone().multiplyScalar(0.22), 0, 0.0004);
  const fog = new HeightFog(sky.colors.fog, 0.0032, 0.06);
  scene.fog = fog;
  const hemi = new THREE.HemisphereLight(sky.colors.fill, 0x0c0a14, 0.38);
  G.lights.add(hemi);
  const key = new THREE.DirectionalLight(sky.colors.key, 2.4);
  key.position.copy(sky.sunDir).multiplyScalar(420); key.target.position.set(0, 0, 0);
  G.lights.add(key, key.target);
  if (shadows) {
    key.castShadow = true;
    const ms = hi ? 4096 : tier.shadows;
    key.shadow.mapSize.set(ms, ms);
    const s = key.shadow.camera; s.left = -158; s.right = 158; s.top = 158; s.bottom = -158; s.near = 200; s.far = 680;
    key.shadow.bias = -0.0005; key.shadow.normalBias = 0.08;
  }
  const rim = new THREE.DirectionalLight(sky.colors.rim, 0.45);
  rim.position.copy(sky.moonDir).multiplyScalar(100);
  G.lights.add(rim);

  const colliders = [], grounds = [], interactables = [], triggers = [], pois = [];
  const occluders = [];                 // what hides a label: the Commons' walls and dome, the portico, every temple's mass
  const halos = createHalos(420);
  G.fx.add(halos.object);
  const updaters = [];

  // ---------------------------------------------------------------- ground, plaza, distant ranges
  const grass = new THREE.Mesh(prep(new THREE.CircleGeometry(1600, 96).rotateX(-Math.PI / 2)), M.get('grass', { color: 0x323f28 }));
  grass.position.y = -0.03; grass.receiveShadow = shadows; grass.matrixAutoUpdate = false; grass.updateMatrix();
  G.ground.add(grass);
  const plaza = K.floor({ radius: R_PAVE, material: 'paving', matOpts: { pattern: { kind: 'radial', w: 1.9, d: 1.25 } }, y: 0, segs: 256 });
  G.ground.add(plaza.object);
  {
    const curb = new Profile(R_PAVE + 0.6, -0.03, 3); curb.up(0.24, 0.4).ovolo(0.06, 0.05).to(R_PAVE, curb.y).to(R_PAVE, 0.0);
    // open where every avenue crosses
    const sorted = AVENUES.slice().sort((p, q) => p.a - q.a), cg = [];
    sorted.forEach((v, i) => { const nx = sorted[(i + 1) % sorted.length]; const a0 = v.a + (v.w / 2 + 0.6) / R_PAVE, a1 = nx.a + (i === sorted.length - 1 ? TAU : 0) - (nx.w / 2 + 0.6) / R_PAVE; cg.push(lathe(curb, Math.max(8, Math.round((a1 - a0) * 60)), { wea: 0.6, a0, a1 })); });
    G.ground.add(K.mesh(merge(cg), 'travertine', { cast: false }));
    // a gilt-and-nero inlay ring at the inner plaza edge, and a second at the temple promenade
    // (layered 2.2 cm and 1.2 cm apart: closer layers z-fight from eye level across the plaza; still under the 6 cm avenues)
    for (const [r, w] of [[59.2, 0.5], [90.5, 0.4]]) {
      const ring = new THREE.RingGeometry(r - w, r + w, 256, 1); ring.rotateX(-Math.PI / 2); ring.translate(0, 0.022, 0);
      G.ground.add(K.mesh(prep(ring), M.get('nero', { roughness: 0.25 }), { cast: false }));
      const g2 = new THREE.RingGeometry(r - 0.06, r + 0.06, 256, 1); g2.rotateX(-Math.PI / 2); g2.translate(0, 0.034, 0);
      G.ground.add(K.mesh(prep(g2), 'gold', { cast: false }));
    }
  }
  scene.add(K.range({ radius: 1380, height: 300, seed: 5 }).object, K.range({ radius: 820, height: 120, seed: 11 }).object);

  // ---------------------------------------------------------------- the Commons: rotunda, portico, altar (hero composition)
  const rot = K.rotunda({ radius: Ri, thickness: T, floorY: FL, springY: SPRING, domeHeight: DOME_H, oculus: 3.5, mirror: hi || mid, detail: DET });
  const rotP = placePart(G.commons, rot, {});
  colliders.push(...rotP.colliders.filter(c => !(c.type === 'ring' && (c.gaps || []).some(([a0, a1]) => a1 - a0 >= TAU - 1e-3))));
  grounds.push(rotP.ground); occluders.push(...rotP.occluders);
  const por = K.portico({ detail: DET >= 1 ? 1 : 0, width: 31, columns: 8, height: 11, depth: 11.6, floorY: FL, doorWidth: 5.6, doorHeight: 10.5, blockDepth: 6.2 });
  const porP = placePart(G.commons, por, { z: ZP });
  colliders.push(...porP.colliders); grounds.push(porP.ground); occluders.push(...porP.occluders);
  {
    // the portico platform is a 1.5 m wall at its sides and beside the stair
    const hw = 31 / 2 + 0.6, z1 = ZP + 11.6 + 0.3, sw = 31 * 0.39;
    for (const sx of [-1, 1]) colliders.push({ type: 'seg', x1: sx * hw, z1: ZP + 2.6, x2: sx * hw, z2: z1 }, { type: 'seg', x1: sx * hw, z1, x2: sx * sw, z2: z1 });
  }
  const floorMesh = rot.object.children.find(c => c.material && c.material.name === 'nero');

  const altar = new THREE.Group(); G.commons.add(altar);
  const st = K.steps({ radius: 2.3, count: 3, rise: 0.2, run: 0.36, inner: 0, wea: 0, stone: M.get('nero', { roughness: 0.1 }) });
  const stP = placePart(altar, st, { y: FL }); grounds.push((x, z) => (x * x + z * z < 2.4 * 2.4 ? stP.ground(x, z) : undefined));
  const ped = K.plinth({ w: 1.25, h: 1.05, round: true, stone: 'alabaster' });
  placePart(altar, ped, { y: FL + 0.6 });
  colliders.push({ type: 'circle', x: 0, z: 0, r: 0.95 });
  {
    const band = lathe(new Profile(0.98, 0, 3).torus(0.12, 0.04).to(0.0, 0.12), 64); band.translate(0, FL + 0.6 - 0.02, 0); altar.add(K.mesh(band, 'gold'));
    const cr = new Profile(0.0, 0, 3); cr.to(0.42, 0).cyma(0.12, 0.08, true).up(0.03).to(0.26, 0.24).to(0, 0.2);
    const cradle = lathe(cr, 48); cradle.translate(0, FL + 1.65, 0); altar.add(K.mesh(cradle, 'gold'));
  }
  const crystalY = FL + 1.65 + 0.2 + 0.62;
  const oculusTop = rot.info.oculusTop;
  const shaft = F.shaft({ radius: 3.25, height: oculusTop - FL + 2, color: 0xffd6a0, intensity: 2.0, bottomGlow: 0.0, baseFade: 0.3 });
  shaft.position.y = FL; G.fx.add(shaft);
  const motes = F.motes({ radius: 3.6, height: 22, y0: 0, count: 900, beamRadius: 3.2, size: 0.03, intensity: 1.2 });
  motes.position.y = FL; G.fx.add(motes);
  const spot = new THREE.SpotLight(0xffd6a0, 21, 0, Math.atan(3.3 / (oculusTop - FL)) * 1.12, 0.45, 0);
  spot.position.set(0, oculusTop + 1, 0); spot.target.position.set(0, FL, 0);
  G.lights.add(spot, spot.target);
  if (shadows) {
    spot.castShadow = true; spot.shadow.mapSize.set(Math.min(1024, tier.shadows), Math.min(1024, tier.shadows));
    spot.shadow.camera.near = 20; spot.shadow.camera.far = oculusTop + 2; spot.shadow.bias = -0.0002; spot.shadow.normalBias = 0.02;
  }
  const bounce = new THREE.PointLight(0xffc890, 12, 0, 1.1);
  bounce.position.set(0, FL - 1.6, 0); G.lights.add(bounce);
  {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    cap.position.y = oculusTop + 0.3; cap.castShadow = shadows; scene.add(cap);
  }

  // ---------------------------------------------------------------- stones of the Commons: sanctum on the altar, rooms in the niches
  const stones = [];
  function fallbackStone(stone, scale) {
    const grp = new THREE.Group();
    const v = (stone && stone.value) || {};
    const stage = v.stage || 'ore';
    const big = stage === 'crystal' || stage === 'radiant' || stage === 'transcendent';
    const g = new THREE.LatheGeometry([new THREE.Vector2(0, -0.62), new THREE.Vector2(0.24, -0.14), new THREE.Vector2(0.24, 0.14), new THREE.Vector2(0, 0.62)], big ? 6 : 5).toNonIndexed();
    g.computeVertexNormals(); prep(g);
    const val = typeof v.value === 'number' ? v.value : 0.3;
    const m = new THREE.Mesh(g, M.get('crystal', { glow: 0.25 + val * 0.6, glowColor: big ? 0xcfc2ff : 0xd8c4a0 }));
    m.scale.setScalar(scale * (0.75 + val * 0.5)); m.castShadow = shadows; grp.add(m);
    const gl = F.glow({ color: big ? 0xd8ccff : 0xe8c890, size: 1.6 * scale, intensity: 0.12 + val * 0.2 }); grp.add(gl);
    return { object: grp, update: (t) => { m.rotation.y = 0.3 + t * 0.05; }, dispose() {} };
  }
  function addStone(stone, { pos, scale, focus, plaque }) {
    if (!stone) return null;
    let s = null;
    if (makeStone) { try { s = makeStone(ctx, stone, { scale }); } catch (e) { console.warn('plaza: makeStone failed, using the crystal fallback', e); s = null; } }
    if (!s || !s.object) s = fallbackStone(stone, scale);
    s.object.position.set(pos[0], pos[1], pos[2]);
    G.commons.add(s.object);
    const v = stone.value || {};
    const val = typeof v.value === 'number' ? v.value : null;
    const interact = { kind: 'stone', id: String(stone.id ?? ''), title: firstWords(stone.claim), sub: [v.stage, val != null ? val.toFixed(2) : ''].filter(Boolean).join(' · '), data: stone,
      ...(s.interact || {}), focus };
    const proxy = hitProxy(interact, { w: 0.9 * scale + 0.4, h: 1.6 * scale + 0.4, d: 0.9 * scale + 0.4, pos: [pos[0], pos[1], pos[2]] });
    G.commons.add(proxy); interactables.push(proxy);
    if (plaque) labels.add(plaque);
    stones.push(s);
    return proxy.userData.interact;
  }
  const altarFocus = { pos: [0, FL + 1.65, 6.4], look: [0, crystalY - 0.3, 0], fov: 55 };
  const sanctumStone = commons && commons.sanctum && commons.sanctum.stone;
  let altarThing = null;
  if (sanctumStone) altarThing = addStone(sanctumStone, { pos: [0, crystalY, 0], scale: 1, focus: altarFocus,
    plaque: { pos: [0, FL + 0.95, 1.05], text: (commons.sanctum.name || 'Central Sanctum'), sub: 'the altar of the Commons', kind: 'plaque', far: 11 } });
  else {
    // no sanctum stone yet: the cradle holds a dormant crystal and says what it waits for
    const s = fallbackStone({ value: { stage: 'ore', value: 0.08 } }, 0.8); s.object.position.set(0, crystalY, 0); G.commons.add(s.object); stones.push(s);
    labels.add({ pos: [0, FL + 0.95, 1.05], text: 'The altar waits', sub: 'no stone has been set in the Commons yet', kind: 'plaque', far: 11 });
  }
  // niches: rotunda.info.niches (bays between the doors); the room stones take the far (north) half, nearest the axis first
  const nicheList = (rot.info.niches || []).map(n => ({ ...n, a: wrapA(n.angle) }));
  const northFirst = nicheList.slice().sort((p, q) => Math.abs(wrapA(p.a + Math.PI / 2)) - Math.abs(wrapA(q.a + Math.PI / 2)));
  const rooms = (commons && Array.isArray(commons.rooms)) ? commons.rooms : [];
  const usedNiches = new Set();
  rooms.slice(0, northFirst.length).forEach((room, i) => {
    const n = northFirst[i]; usedNiches.add(n);
    const ca = Math.cos(n.a), sa = Math.sin(n.a);
    const r0 = Ri + 0.55, sill = FL + (n.sill ?? 0.95);
    const pl = K.plinth({ w: 0.62, h: 0.78, round: true, stone: 'alabaster' });
    placePart(G.commons, pl, { x: ca * r0, z: sa * r0, y: sill });
    const sY = sill + 0.78 + 0.5;
    const focus = { pos: [ca * 14.6, FL + 1.65, sa * 14.6], look: [ca * r0, sY - 0.25, sa * r0], fov: 52 };
    const plaque = { pos: [ca * (Ri - 0.25), FL + 0.62, sa * (Ri - 0.25)], text: room.name || ('Chamber of ' + (room.discipline || 'the Commons')), sub: room.discipline || '', kind: 'plaque', far: 13 };
    const main = room.altar_stone || null;
    if (main) addStone(main, { pos: [ca * r0, sY, sa * r0], scale: 0.62, focus, plaque });
    else { labels.add({ ...plaque, sub: 'its altar waits for a stone' }); }
    const extra = Array.isArray(room.niche_stones) ? room.niche_stones.slice(0, 2) : [];
    extra.forEach((ns, j) => {
      const tg = [-sa, ca], off = (j ? 1 : -1) * 0.75;
      addStone(ns, { pos: [ca * r0 + tg[0] * off, sill + 0.35, sa * r0 + tg[1] * off], scale: 0.36, focus });
    });
  });
  const wallSlots = rotP.slots.filter(s => s.kind === 'wall').filter(s => {
    const a = Math.atan2(s.pos[2], s.pos[0]);
    for (const n of usedNiches) if (Math.abs(wrapA(a - n.a)) < 0.05) return false;
    return true;
  });

  // ---------------------------------------------------------------- portico braziers, the twin pylons, the water mirror
  const zSteps = ZP + 11.6 + 0.3 + 6 * 0.42;
  const braziers = [];
  for (const sx of [-1, 1]) {
    const b = K.brazier({ scale: 1.25, light: tier.name === 'low' ? 0 : 9, distance: 16 });
    const bp = placePart(G.props, b, { x: sx * 7.2, z: zSteps + 1.6 }); colliders.push(...bp.colliders); braziers.push(b);
  }
  for (const sx of [-1, 1]) {
    const pyl = K.obelisk({ height: 15.5, base: 1.0, beacon: true, hue: 0.11 });
    const pp = placePart(G.props, pyl, { x: sx * 12.6, z: 41.6 }); colliders.push(...pp.colliders);
  }
  const waterMat = M.get('water', { mirror: true, roughness: 0.035, bump: 0.55, color: 0x0a0d14 });
  // the water mirror samples its own reflection (the nave floor keeps the shared one)
  {
    const orig = waterMat.userData.plazaOrig || waterMat.onBeforeCompile;
    waterMat.userData.plazaOrig = orig;
    waterMat.onBeforeCompile = (sh, r) => { orig(sh, r); Object.assign(sh.uniforms, myMirror); };
    waterMat.needsUpdate = true;
  }
  const WM = { z0: 43.2, z1: 70.4, w: 10.5 };
  const wm = waterMirror(K, M, { w: WM.w, l: WM.z1 - WM.z0, material: waterMat });
  placePart(G.ground, wm.part, { z: (WM.z0 + WM.z1) / 2 });

  // ---------------------------------------------------------------- avenues, garden parterres, lots
  const aveGeo = { pave: [], run: [], curb: [], court: [] };
  for (const v of AVENUES) {
    const r0 = v === SOUTH ? zSteps + 0.2 : Ro + 6.8, r1 = v === SOUTH ? 236 : R_GATE - 13;
    const g = avenueGeometry({ a: v.a, r0, r1, w: v.w, runner: v === SOUTH ? 0 : 2.4 });
    aveGeo.pave.push(g.pave); if (g.run) aveGeo.run.push(g.run); aveGeo.curb.push(...g.curbs);
    if (v === SOUTH) { const g2 = avenueGeometry({ a: v.a, r0: WM.z1 + 1.2, r1: 236, w: 2.6, runner: 0 }); aveGeo.run.push(g2.pave.translate(0, 0.02, 0)); }
  }
  const pavingAve = M.get('paving', { pattern: { kind: 'radial', w: 2.1, d: 1.05 }, tint: 0xf4ece0 });
  G.ground.add(K.mesh(merge(aveGeo.run), M.get('paving', { pattern: { kind: 'radial', w: 2.6, d: 1.3 }, tint: 0x8c8496 }), { cast: false }));
  G.ground.add(K.mesh(merge(aveGeo.curb), 'travertine'));
  const lots = [];
  {
    const sorted = AVENUES.slice().sort((p, q) => p.a - q.a);
    const lawn = [], curb = [], hedge = [];
    const Rm = (GARDEN[0] + GARDEN[1]) / 2;
    sorted.forEach((v, i) => {
      const nx = sorted[(i + 1) % sorted.length];
      const a0 = v.a + (v.w / 2 + 3.5) / Rm, a1 = nx.a + (i === sorted.length - 1 ? TAU : 0) - (nx.w / 2 + 3.5) / Rm;
      const midA = (a0 + a1) / 2, gap = 3.2 / Rm;
      for (const [b0, b1] of [[a0, midA - gap], [midA + gap, a1]]) {
        if (b1 - b0 < 0.08) continue;
        const pt = parterre({ r0: GARDEN[0], r1: GARDEN[1], a0: b0, a1: b1 });
        lawn.push(pt.lawn); curb.push(pt.curb); if (pt.hedge) hedge.push(pt.hedge);
        const la = (b0 + b1) / 2;
        lots.push({ pos: [Math.cos(la) * Rm, Math.sin(la) * Rm], r: Math.min(9, (b1 - b0) * Rm * 0.35), rot: faceCentre(la) });
      }
    });
    G.ground.add(K.mesh(merge(lawn), M.get('grass', { color: 0x2c4636 }), { cast: false }));
    G.ground.add(K.mesh(merge(curb), 'travertine', { cast: false }));
    if (hedge.length) G.ground.add(K.mesh(merge(hedge), 'foliage'));
    lots.sort((p, q) => Math.hypot(p.pos[0], p.pos[1] - 74) - Math.hypot(q.pos[0], q.pos[1] - 74));
  }

  // ---------------------------------------------------------------- lanterns + cypress along the processional ways
  const lantern = lanternPart(K, M, { lite: DET < 2 });
  // lanterns are instanced per avenue (the south way in two), so rows behind the camera are culled
  const lanternRows = new Map();
  const lanternRow = k => { let a = lanternRows.get(k); if (!a) lanternRows.set(k, a = []); return a; };
  const treeMats = [];
  const rnd = mulberry32(41);
  for (const v of AVENUES) {
    const ca = Math.cos(v.a), sa = Math.sin(v.a), tx = -sa, tz = ca;
    const r0 = v === SOUTH ? WM.z1 + 4 : Ro + 10, r1 = v === SOUTH ? 194 : R_GATE - 16;
    const off = v.w / 2 + 1.5;
    for (let r = r0; r <= r1; r += 12) for (const sx of [-1, 1]) {
      const x = ca * r + tx * off * sx, z = sa * r + tz * off * sx;
      lanternRow(v === SOUTH ? 'south' : v.gate).push(mat4At(x, 0, z, -v.a));
      colliders.push({ type: 'circle', x, z, r: 0.38 });
      halos.add([x, lantern.lightY, z], new THREE.Color(1.0, 0.66, 0.36).multiplyScalar(0.55), 2.2);
    }
    // cypress rows through the temple rings (between the avenue and the temples)
    const c0 = v === SOUTH ? 96 : 98, c1 = v === SOUTH ? 236 : R_GATE - 18, coff = v.w / 2 + 4.6;
    for (let r = c0; r <= c1; r += 8.5) for (const sx of [-1, 1]) {
      const x = ca * r + tx * coff * sx, z = sa * r + tz * coff * sx, s = 0.85 + rnd() * 0.3;
      treeMats.push(mat4At(x, 0, z, rnd() * 6, s, s * (0.9 + rnd() * 0.25)));
      if (r < BOUNDS) colliders.push({ type: 'circle', x, z, r: 0.6 });
    }
  }
  // the water mirror's own lantern rows
  for (let z = WM.z0 + 2; z <= WM.z1 - 1; z += 9) for (const sx of [-1, 1]) {
    const x = sx * (SOUTH.w / 2 + 1.5);
    lanternRow('water').push(mat4At(x, 0, z, 0)); colliders.push({ type: 'circle', x, z, r: 0.38 });
    halos.add([x, lantern.lightY, z], new THREE.Color(1.0, 0.66, 0.36).multiplyScalar(0.55), 2.2);
  }
  for (const rows of lanternRows.values()) G.props.add(instancePart(lantern, rows, shadows));
  // a crescent of cypress at the inner plaza edge, open at every avenue
  for (let k = 0; k < 64; k++) {
    const a = k / 64 * TAU + 0.02, r = 56.4 + rnd() * 1.0;
    if (AVENUES.some(v => Math.abs(wrapA(a - v.a)) < (v.w / 2 + 6) / r)) continue;
    const s = 0.8 + rnd() * 0.4, x = Math.cos(a) * r, z = Math.sin(a) * r;
    treeMats.push(mat4At(x, 0, z, rnd() * 6, s, s * (0.85 + rnd() * 0.35))); colliders.push({ type: 'circle', x, z, r: 0.6 });
  }
  // the kit cypress at high; the same tree with a lighter mesh at med (12 x 22) and low (9 x 16)
  const cypress = DET >= 2 ? K.tree({ kind: 'cypress', height: 13, seed: 3 }) : cypressPart(K, { height: 13, seed: 3, ws: DET ? 12 : 9, hs: DET ? 22 : 16 });
  const sectorKey = polarKey(8, 0, Math.PI / 8);
  {
    const far = [], farO = [];
    const ft = farTrees(K);
    for (let k = 0; k < 520; k++) {
      const a = rnd() * TAU, r = 214 + Math.pow(rnd(), 0.7) * 380;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 24 && z > 0) continue;
      if (GATES.some(g => Math.abs(wrapA(a - g.a)) < 0.07)) continue;
      const cl = Math.sin(a * 5 + r * 0.02) + Math.sin(a * 11 - r * 0.013);
      if (cl < 0.1) continue;
      const s = 0.8 + rnd() * 0.6, q = rnd() * 6;
      (rnd() < 0.55 ? far : farO).push(mat4At(x, 0, z, q, s, s * (0.8 + rnd() * 0.5)));
    }
    G.trees.add(instancePart(ft.cypress, far, false), instancePart(ft.olive, farO, false));
  }
  // ---------------------------------------------------------------- the lawn ring beyond the paving: groves, a hedge boundary, the south arch
  {
    const lawnR = new THREE.RingGeometry(R_PAVE + 0.6, R_HEDGE + 3, 256, 2); lawnR.rotateX(-Math.PI / 2); lawnR.translate(0, 0.02, 0);
    G.ground.add(K.mesh(prep(lawnR), M.get('grass', { color: 0x354a38 }), { cast: false }));
    const hp = new Profile(R_HEDGE + 0.7, 0.0, 3); hp.up(0.95).ovolo(0.16, -0.14).to(R_HEDGE - 0.55, 1.12).cyma(0.16, -0.14).to(R_HEDGE - 0.7, 0.0);
    const gapS = (SOUTH.w / 2 + 2) / R_HEDGE;
    const hg = lathe(hp, 360, { a0: SOUTH.a + gapS, a1: SOUTH.a + TAU - gapS }); groundOcc(hg, 0, 0.7, 0.5);
    G.trees.add(K.mesh(hg, 'foliage'));
    for (const sx of [-1, 1]) { const pier = K.plinth({ w: 1.3, h: 2.2 }); const pp2 = placePart(G.props, pier, { x: sx * (SOUTH.w / 2 + 1.6), z: R_HEDGE }); colliders.push(...pp2.colliders); }
    // groves in the lawn ring, clumped between the avenues
    const grove = [];
    const sorted = AVENUES.slice().sort((p, q) => p.a - q.a);
    sorted.forEach((v, i) => {
      const nx = sorted[(i + 1) % sorted.length];
      const a0 = v.a + 0.12, a1 = nx.a + (i === sorted.length - 1 ? TAU : 0) - 0.12;
      for (let c = 0; c < 3; c++) {
        const ca = a0 + (a1 - a0) * (c + 0.5) / 3 + (rnd() - 0.5) * 0.08, cr = 176 + rnd() * 20;
        if (GATES.some(g => Math.abs(wrapA(ca - g.a)) < 0.16)) continue;
        const n = 4 + Math.floor(rnd() * 5);
        for (let k = 0; k < n; k++) {
          const a = ca + (rnd() - 0.5) * 9 / cr, r = cr + (rnd() - 0.5) * 9, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.75 + rnd() * 0.5;
          grove.push(mat4At(x, 0, z, rnd() * 6, s, s * (0.85 + rnd() * 0.4)));
          if (r < BOUNDS) colliders.push({ type: 'circle', x, z, r: 0.6 * s });
        }
      }
    });
    G.trees.add(instanceChunks(farTrees(K).cypressMid, grove, shadows, sectorKey));
    const arch = K.arch({ span: 9, height: 14, depth: 3.2, pier: 2.2 });
    const ap = placePart(G.props, arch, { x: 0, z: 200 }); colliders.push(...ap.colliders);
  }

  // ---------------------------------------------------------------- the persona temples
  const placed = layoutTemples(people);
  // temples are merged per material within 8 sectors, so the sectors out of view are culled
  const stagings = new Map();
  const stagingAt = a => { const k = sectorKey(Math.cos(a), Math.sin(a)); let g = stagings.get(k); if (!g) stagings.set(k, g = new THREE.Group()); return g; };
  const veils = [], cloth = [], temples = new Map();
  const spawnXZ = [0, 74];
  for (const L of placed) {
    const p = L.p;
    const cx = Math.cos(L.a) * L.R, cz = Math.sin(L.a) * L.R, r = faceCentre(L.a);
    // detail by distance from the spawn: near temples get fluted columns at high; beyond ~60 m med and low build lite ones
    const dS = Math.hypot(cx - spawnXZ[0], cz - spawnXZ[1]);
    const near = dS < 50 && DET >= 2, lite = DET < 2 && dS > 60;
    let part;
    try { part = buildShrine(ctx, p, { detail: near ? 1 : 0, lite, accents: false }); } catch (e) { console.warn('plaza: shrine failed for', p.persona, e); continue; }
    const tf = { x: cx, z: cz, rot: r };
    const pp = placePart(stagingAt(L.a), part, tf);
    colliders.push(...pp.colliders); occluders.push(...pp.occluders);
    const info = part.info;
    const rad = info.radius + 6;
    if (pp.ground) grounds.push((x, z) => ((x - cx) * (x - cx) + (z - cz) * (z - cz) > rad * rad ? undefined : pp.ground(x, z)));
    const w = (lx, lz) => toWorld(lx, lz, tf);
    const col = hueColor(info.hue);
    // door veil and banners (instanced below)
    const d = info.door, [dx, dz] = w(d.x, d.z + 0.03);
    veils.push({ matrix: new THREE.Matrix4().compose(new THREE.Vector3(dx, d.y, dz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), new THREE.Vector3(d.w * 0.98, d.h * 0.98, 1)),
      color: col.clone().multiplyScalar(0.85 + Math.min(1, (p.glory || 0) / 3) * 0.8) });
    for (const b of info.banners) {
      const [bx, bz] = w(b.x, b.z);
      cloth.push({ matrix: new THREE.Matrix4().compose(new THREE.Vector3(bx, b.y, bz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), new THREE.Vector3(b.w, b.h, 1)),
        color: hueColor(info.hue, 0.36, 0.62) });
    }
    for (const sx of [-1, 1]) {
      const [qx, qz] = w(sx * (info.halfW + 4.2), info.halfD * 0.35), sc = 0.8 + rnd() * 0.25;
      treeMats.push(mat4At(qx, 0, qz, rnd() * 6, sc, sc * (0.95 + rnd() * 0.2))); colliders.push({ type: 'circle', x: qx, z: qz, r: 0.6 });
    }
    {
      const len = 9, [rx, rz] = w(0, info.halfD + len / 2 - 0.4);
      aveGeo.pave.push(place(box(d.w + 3.2 * info.s, 0.05, len), [rx, 0, rz], r));
    }
    const [kx, kz] = w(info.crown[0], info.crown[2]);
    const crown = [kx, info.crown[1], kz];
    // viewing spot: on the axis in front of the door, outside the trigger
    const fd = Math.max(10, info.height * 0.95);
    const [fx, fz] = w(0, info.halfD + fd);
    const [tx, tz] = w(0, d.z + 1.0);
    const g0 = groundOf([pp.ground, ...grounds.slice(0, 2)])(fx, fz);
    const focus = { pos: [fx, g0 + 1.65, fz], look: [cx, info.height * 0.42, cz], fov: 58 };
    triggers.push({ x: tx, z: tz, r: 1.25, go: '#/temple/' + p.persona });
    const title = p.display_name || p.persona;
    const interact = { kind: 'shrine', id: p.persona, title, sub: info.tier.name, focus, go: '#/temple/' + p.persona, data: p };
    const proxy = hitProxy(interact, { w: info.halfW * 2, h: info.height + 2, d: info.halfD * 2, pos: [cx, (info.height + 2) / 2, cz] });
    proxy.rotation.y = r; G.city.add(proxy); interactables.push(proxy);
    const poi = { id: p.persona, title, kind: 'shrine', pos: [cx, cz], focus, go: '#/temple/' + p.persona };
    pois.push(poi);
    labels.add({ pos: [crown[0], crown[1] + 1.1 * info.s, crown[2]], text: title, sub: info.tier.name, kind: 'name', far: 46 });
    temples.set(p.persona, { p, info, crown, col, focus, cx, cz, a: L.a, R: L.R, rot: r, halo: -1, idx: temples.size, glory: p.glory || 0, pulse: 0, door: w(0, d.z), fd, ground: pp.ground, interact: proxy.userData.interact, poi });
  }
  // viewing spots: on the paved promenade, clear of every temple; a three-quarter view when the axis falls on a lawn
  {
    const list = [...temples.values()];
    const onLawn = (x, z) => { const r = Math.hypot(x, z); return r > GARDEN[0] - 1.5 && r < GARDEN[1] + 0.9; };
    const blocked = (x, z, self) => list.some(o => o !== self && Math.hypot(x - o.cx, z - o.cz) < o.info.radius + 1.5) || Math.hypot(x, z) > BOUNDS - 3 ||
      AVENUES.some(v => { const r = Math.hypot(x, z), da = Math.abs(wrapA(Math.atan2(z, x) - v.a)); return r > 30 && da * r < v.w / 2 + 2.2; });
    // small things (trees, lanterns, poles) must not crowd the spot or stand in the first stretch of the view
    const small = colliders.filter(c => c.type === 'circle' && c.r <= 1.0);
    const crowded = (x, z, tx, tz) => {
      const ex = tx - x, ez = tz - z, L2 = ex * ex + ez * ez;
      for (const c of small) {
        const dx = c.x - x, dz = c.z - z;
        if (dx * dx + dz * dz < 9) return true;
        const k = (dx * ex + dz * ez) / L2;
        if (k > 0 && k < 0.6) { const px = dx - ex * k, pz = dz - ez * k; if (px * px + pz * pz < 1.3 * 1.3) return true; }
      }
      return false;
    };
    for (const tp of list) {
      const nx = -Math.cos(tp.a), nz = -Math.sin(tp.a);            // the door looks toward the Commons
      let best = null;
      const c0 = Math.max(12.5, tp.info.height * 1.2), sg = hashStr(tp.p.persona) & 1 ? 1 : -1;
      for (const k of [1, 0.88, 1.15, 0.75]) for (const off of [0.4 * sg, -0.4 * sg, 0, 0.62 * sg, -0.62 * sg, 0.85, -0.85]) {
        const c = Math.cos(off), sn = Math.sin(off), dx = nx * c - nz * sn, dz = nx * sn + nz * c;
        const ext = Math.hypot(tp.info.halfD * c, tp.info.halfW * sn), dist = ext + c0 * k;
        const x = tp.cx + dx * dist, z = tp.cz + dz * dist;
        if (onLawn(x, z) || blocked(x, z, tp) || crowded(x, z, tp.cx, tp.cz)) continue;
        best = [x, z, dist - ext, dist, ext]; break;
      }
      if (!best) continue;                                         // keep the on-axis spot
      { const [x, z, gap, dc, ext] = best; tp.focus.pos[0] = x; tp.focus.pos[2] = z; tp.focus.pos[1] = groundOf([tp.ground, ...grounds.slice(0, 2)])(x, z) + 1.65;
        // a wider lens when the spot is close, so the crown and pediment stay in frame:
        // half the vertical field must reach from the look pitch up to the roof seen at the facade distance
        const eye = tp.focus.pos[1], top = tp.info.height + 0.8, df = Math.max(3, gap + ext * 0.3);
        const half = Math.atan((top - eye) / df) - Math.atan((tp.focus.look[1] - eye) / dc) + 0.07;
        const need = 2 * half * 180 / Math.PI;
        tp.focus.fov = clamp(need, 54, 72);
        // nav keeps the lens of the focused *thing*, so the interactable and the poi carry it too
        if (tp.interact) tp.interact.fov = tp.focus.fov;
        if (tp.poi) tp.poi.fov = tp.focus.fov; }
    }
  }
  for (const [k, st] of stagings) G.city.add(consolidate(st, { shadows, name: 'temples-' + k }));
  G.trees.add(instanceChunks(cypress, treeMats, shadows, sectorKey));
  G.ground.add(K.mesh(merge(aveGeo.pave), pavingAve, { cast: false }));
  G.city.add(doorVeils(veils, F));
  G.city.add(bannerMesh(cloth, M, shadows));
  const orbs = crownOrbs(temples.size);
  G.city.add(orbs);
  {
    const m4 = new THREE.Matrix4();
    for (const t of temples.values()) {
      orbs.setMatrixAt(t.idx, m4.compose(new THREE.Vector3(...t.crown), new THREE.Quaternion(), new THREE.Vector3(t.info.s, t.info.s, t.info.s)));
      t.halo = halos.add(t.crown, 0x000000, 6.5 * t.info.s);
    }
    orbs.instanceMatrix.needsUpdate = true; orbs.computeBoundingSphere();
  }
  // the pulse: embers rise from the crowns of temples whose personas had sparks today, and sparks this week
  // brighten the crown (scaled into the orb's instance colour in update). The pool stands from the start.
  const embers = createPulse(ctx, { temples: [...temples.values()].map(t => ({ id: t.p.persona, x: t.crown[0], y: t.crown[1], z: t.crown[2], hue: t.info.hue, s: t.info.s })) });
  G.fx.add(embers.object); updaters.push((t, dt, camera) => embers.update(t, dt, camera)); disposers.push(() => embers.dispose());
  function applyPulse(pu) {
    if (disposed) return;
    const now = pulseDemoOn || !Number.isFinite(pu && pu.at) ? Date.now() / 1000 : pu.at;
    const look = pulseLook(pulseDemoOn ? pulseDemo([...temples.keys()], now) : pu, now, temples.keys());
    embers.apply(look);
    for (const tp of temples.values()) {
      const e = look.get(tp.p.persona);
      tp.glow = e ? e.glow : 0;
      // the card's rows (a copy: the persona record is shared with the rest of the app)
      if (tp.interact) tp.interact.data = e && e.d7 > 0 ? { ...tp.p, sparks_today: e.d1, sparks_this_week: e.d7 } : pulseSealed && !pulseDemoOn ? { ...tp.p, sparks_sealed: true } : tp.p;
    }
  }
  applyPulse(pulseDemoOn ? null : await pulseFirst);
  // reveal order: the crowns light in a wave by glory, then by distance from the spawn
  const revealOrder = [...temples.values()].sort((p, q) => (q.glory - p.glory) || (Math.hypot(p.cx, p.cz - 74) - Math.hypot(q.cx, q.cz - 74)));
  revealOrder.forEach((t, i) => { t.delay = 0.9 + i * 0.07; });

  // ---------------------------------------------------------------- realm gates and their beacons
  const gateStage = new THREE.Group();
  const beams = [];
  for (const g of GATES) {
    const area = g.area ? areas.get(g.area) : null;
    const face = g.forge && forgeOpen ? g.forge : g, dormant = !!g.dormant && face === g;       // what this gate is for this visitor, this build
    const enabled = !dormant && (area ? area.enabled !== false : true);
    const hue = area && Number.isFinite(area.hue) ? area.hue : face.hue;
    const blurb = (area && area.blurb) || face.blurb;
    const cx = Math.cos(g.a) * R_GATE, cz = Math.sin(g.a) * R_GATE, r = faceCentre(g.a);
    const tf = { x: cx, z: cz, rot: r };
    const plat = steppedPlatform(22, 9, 3, 0.22, 0.6);
    const platMesh = K.mesh(plat.geo, 'travertine'); platMesh.position.set(cx, 0, cz); platMesh.rotation.y = r; platMesh.updateMatrix(); gateStage.add(platMesh);
    grounds.push((x, z) => { const dx = x - cx, dz = z - cz; if (dx * dx + dz * dz > 400) return undefined; const c = Math.cos(-r), s2 = Math.sin(-r); return plat.ground(dx * c + dz * s2, -dx * s2 + dz * c); });
    const gate = K.gate({ width: 7.6, height: 14.5, hue });
    gate.object.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.uI && o.material.uniforms.uCol) { if (!enabled) o.visible = false; else { o.material.uniforms.uI.value = 0.85; if (face.veil) o.material.uniforms.uCol.value.setRGB(...face.veil); } } });
    const gp = placePart(gateStage, gate, { ...tf, y: plat.top }); colliders.push(...gp.colliders);
    if (enabled) for (const sx of [-1, 1]) {
      const bz = K.brazier({ scale: 1.15, light: 0 });
      const [bx, bzz] = toWorld(sx * 6.8, 3.4, tf);
      const bp = placePart(G.props, bz, { x: bx, z: bzz, y: plat.top, rot: r }); colliders.push(...bp.colliders);
    }
    for (const sx of [-1, 1]) {
      const ob = K.obelisk({ height: 22, base: 1.15, beacon: false });
      const [ox, oz] = toWorld(sx * 10.5, 3, tf);
      const op = placePart(gateStage, ob, { x: ox, z: oz, rot: r, y: 0.66 }); colliders.push(...op.colliders);
      const top = 0.66 + 1.15 * 1.5 + 22 + 1.15 * 1.05;
      const col = enabled ? hueColor(hue, 0.62) : new THREE.Color(0.35, 0.36, 0.42);
      halos.add([ox, top, oz], col.clone().multiplyScalar(enabled ? 1.1 : 0.12), enabled ? 9 : 4);
      // the crown gem itself (shares the orb instancing look but is cheap enough as one mesh per beacon)
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(enabled ? 5 : 0.6) }));
      gem.position.set(ox, top, oz); gem.scale.y = 1.6; gem.matrixAutoUpdate = false; gem.updateMatrix(); G.gates.add(gem);
    }
    // forecourt
    const [fcx, fcz] = toWorld(0, 5, tf);
    const fc = forecourtGeometry(14, g.a + Math.PI, 6.5 / 14); fc.translate(fcx, 0, fcz); aveGeo.court.push(fc);
    const disc = new THREE.CircleGeometry(14, 64); disc.rotateX(-Math.PI / 2); disc.translate(fcx, 0.05, fcz); G.ground.add(K.mesh(prep(disc), pavingAve, { cast: false }));
    if (enabled) {
      const beam = F.shaft({ radius: 1.8, height: 340, color: face.beam ? new THREE.Color(...face.beam) : hueColor(hue, 0.62, 0.8), intensity: 1.4, topFade: 200, bottomGlow: 0.0, baseFade: 0.2 });
      const [bx, bz] = toWorld(0, -2.5, tf);
      beam.position.set(bx, 13.2, bz); G.gates.add(beam); beams.push(beam);
      triggers.push({ x: cx, z: cz, r: 2.6, go: face.go });
    }
    // far enough back that the whole gate, its lintel and the title stand in frame with air around them
    const [fx, fz] = toWorld(0, 24, tf);
    const focus = { pos: [fx, 1.65, fz], look: [cx, 8, cz], fov: 58 };
    const interact = { kind: 'gate', id: g.id, title: face.title, sub: enabled ? blurb : (dormant ? 'dormant' : 'closed for now'), focus, go: enabled ? face.go : dormant ? '#/realms' : undefined,
      data: { realm: blurb, state: enabled ? 'open' : (dormant ? 'dormant: waiting for a realm to be dreamed' : 'closed: the realm is resting') } };
    const proxy = hitProxy(interact, { w: 14, h: 15.5, d: 3, pos: [cx, 8, cz] }); proxy.rotation.y = r;
    G.gates.add(proxy); interactables.push(proxy);
    pois.push({ id: g.id, title: face.title, kind: 'gate', pos: [cx, cz], focus, go: enabled ? face.go : undefined });
    labels.add({ pos: [cx, 17.4, cz], text: face.title, sub: enabled ? '' : dormant ? 'yours to build, or to be let in' : 'dormant', kind: 'title', far: 120, priority: 1 });
    g._live = { cx, cz, r, tf, enabled, focus };
  }
  G.gates.add(consolidate(gateStage, { shadows, name: 'gate-stone' }));
  G.ground.add(K.mesh(merge(aveGeo.court), 'travertine', { cast: false }));

  // ---------------------------------------------------------------- mist, the Commons interactable, labels
  const mist = F.mist({ inner: 30, outer: 260, y: 0.35, layers: 3, color: sky.colors.fog.clone().lerp(new THREE.Color(0xb0a4c8), 0.35), opacity: 0.1 });
  G.fx.add(mist);
  const commonsFocus = { pos: [0, 1.65, 74], look: [0, 16, 0], fov: 56 };
  {
    const tr = shrineTier(commonsRec ? commonsRec.glory : 0);
    const interact = { kind: 'shrine', id: 'commons', title: 'The Commons', sub: commonsRec ? tr.name : 'the shared dialectic', focus: commonsFocus, go: '#/temple/commons', data: commonsRec || { title: 'Temple of The Commons' } };
    const proxy = hitProxy(interact, { w: Ro * 2 + 1, h: 36, d: Ro * 2 + 1, pos: [0, 18, 0], round: true });
    G.commons.add(proxy); interactables.push(proxy);
    pois.unshift({ id: 'commons', title: 'The Commons', kind: 'shrine', pos: [0, 0], focus: commonsFocus, go: '#/temple/commons' });
    labels.add({ pos: [0, 24.6, ZP + 11.4], text: 'The Commons', sub: 'the shared dialectic under the gold dome', kind: 'title', far: 95, priority: 1 });
  }

  // ---------------------------------------------------------------- what agents add (optional module)
  let scope = null;
  if (buildScope) {
    try {
      scope = await buildScope(ctx, 'plaza', { slots: wallSlots, lots, ground: (x, z) => groundOf(grounds, 0)(x, z),
        avoid: (x, z, r) => { const d = Math.hypot(x, z); return d + r > 92 && d - r < 185; } });   // not in the temple rings or the gates
      if (scope) {
        if (typeof scope.ground === 'function') grounds.push(scope.ground);
        if (scope.object) G.props.add(scope.object);
        if (scope.colliders) colliders.push(...scope.colliders);
        if (scope.occluders) occluders.push(...scope.occluders);
        if (scope.interactables) interactables.push(...scope.interactables);
        if (scope.pois) pois.push(...scope.pois);
      }
    } catch (e) { console.warn('plaza: buildScope failed', e); scope = null; }
  }

  // ---------------------------------------------------------------- empty lots: a dressed stone foundation that says what it waits for
  {
    const taken = new Set(((scope && scope.usedLots) || []).map(l => l.pos ? l.pos.join(',') : String(l)));
    const pads = [], inlay = [];
    let n = 0;
    for (const lot of lots) {
      if (taken.has(lot.pos.join(','))) continue;
      const R = Math.max(3.2, Math.min(5.5, lot.r * 0.62)), [x, z] = lot.pos;
      const pp = new Profile(R + 0.35, 0.02, 3); pp.up(0.14, 0.3).ovolo(0.06, -0.05).to(R, pp.y).up(0.12).to(R - 0.35, pp.y).to(R - 0.35, pp.y - 0.05).to(0, pp.y - 0.05);
      pads.push(lathe(pp, 48).translate(x, 0, z));
      const ring = new THREE.RingGeometry(R * 0.55 - 0.05, R * 0.55 + 0.05, 64, 1); ring.rotateX(-Math.PI / 2); ring.translate(x, 0.27, z); inlay.push(prep(ring));
      const star = new THREE.RingGeometry(0.0, 0.32, 8, 1); star.rotateX(-Math.PI / 2); star.translate(x, 0.272, z); inlay.push(prep(star));
      const interact = { kind: 'lot', id: 'lot-' + (n++), title: 'An open foundation', sub: 'waiting for a structure to be dreamed here',
        focus: { pos: [x - Math.cos(Math.atan2(z, x)) * (R + 6), 1.65, z - Math.sin(Math.atan2(z, x)) * (R + 6)], look: [x, 0.6, z], fov: 55 },
        data: { state: 'empty', note: 'agents raise pavilions, easels and plinths on these foundations when they dream' } };
      const proxy = hitProxy(interact, { w: R * 2, h: 0.6, d: R * 2, pos: [x, 0.3, z], round: true });
      G.props.add(proxy); interactables.push(proxy);
    }
    if (pads.length) { G.ground.add(K.mesh(merge(pads), M.get('travertine', { tint: 0xf0e9de }), { cast: false })); G.ground.add(K.mesh(merge(inlay), 'gold', { cast: false })); }
  }

  // ---------------------------------------------------------------- dreaming: plume over the dreamer's temple
  const plume = dreamPlume({ r0: 6, r1: 15, height: 72 });
  G.fx.add(plume); updaters.push(t => plume.userData.update(t));
  let dreamer = null, dreamK = 0, dreamTarget = 0, plumeK = 0;
  const seen = new Set();
  let firstPoll = true;
  let pulseAgain = false;               // the first poll runs at build, right after the first pulse: do not ask twice
  let pulseMiss = 0;
  async function poll() {
    const pq = pulseAgain && !pulseDemoOn && !pulseSealed ? askPulse() : null;
    pulseAgain = true;
    let pr = null;
    try { pr = await api.x.presence(); } catch (e) { pr = null; }
    applyPresence(pr);
    if (!pq) return;
    const pu = await pq;
    if (disposed) return;
    // one missed answer (a restart, a slow upstream) must not put every ember out: the last look stays until two in a row fail
    if (!pu) { if (++pulseMiss < 2) return; } else pulseMiss = 0;
    applyPulse(pu);
  }
  function applyPresence(pr) {
    if (disposed || !pr) return;
    const d = pr.dream || {};
    const who = d.active && d.persona && temples.has(d.persona) ? d.persona : null;
    if (who !== dreamer) {
      dreamer = who;
      if (who) { const t = temples.get(who); plume.position.set(t.cx, Math.max(2, t.crown[1] - 10), t.cz); plume.scale.setScalar(Math.max(1, t.info.s)); plume.userData.setColor(hueColor(t.info.hue, 0.6, 0.8)); }
    }
    dreamTarget = d.active ? 0.3 : 0;
    const now = Date.now() / 1000;
    for (const r of (pr.recent || [])) {
      const k = (r.at || 0) + ':' + (r.persona || '') + ':' + (r.title || '');
      if (seen.has(k)) continue; seen.add(k);
      if (firstPoll && now - (r.at || 0) > 900) continue;
      const t = temples.get(r.persona); if (t) t.pulse = 1;
    }
    firstPoll = false;
  }
  poll();
  const pollId = setInterval(poll, 20000);
  disposers.push(() => clearInterval(pollId));

  // ---------------------------------------------------------------- the light rig: every light (braziers, and any an agent's structure
  // brought) moves into G.lights, keeping its world position, and remembers the group it came from.
  scene.updateMatrixWorld(true);
  const rig = [];
  scene.traverse(o => { if (o.isLight) rig.push(o); });
  for (const L of rig) {
    let home = L.parent; while (home && home.parent !== scene) home = home.parent;
    L.userData.home = home && home !== G.lights ? home : null;
    if (L.parent !== G.lights) G.lights.attach(L);
  }

  // ---------------------------------------------------------------- planar reflections: nave floor (shared) and the water mirror (own uniforms)
  const useMirrors = hi || mid;
  const floorOnly = [sky.object, G.commons], waterOnly = [sky.object, G.commons, G.props, G.gates, G.trees, G.fx];
  const floorMirror = useMirrors && floorMesh ? createMirror(engine, M, { y: FL + 0.002, scale: hi ? 0.5 : 0.33, hide: [floorMesh], only: [...floorOnly, G.lights] }) : null;
  const waterMirrorR = useMirrors ? createMirror(engine, M, { y: 0.095, scale: hi ? 0.5 : 0.33, hide: [wm.water], only: [...waterOnly, G.lights] }) : null;
  if (floorMirror) disposers.push(() => floorMirror.dispose());
  if (waterMirrorR) disposers.push(() => waterMirrorR.dispose());
  // A reflection pass sees the same lights as the main pass (same shader programs, nothing to compile), but only the
  // lights of the groups it reflects shine in it: the others are dimmed to 0 for the pass, so it looks as it always did.
  // The pass must not bake the static shadow maps either (it draws only part of the scene).
  function reflect(mirror, only, camera) {
    const sm = engine.renderer.shadowMap, bake = sm.needsUpdate;
    sm.needsUpdate = false;
    for (const L of rig) { L.userData.i0 = L.intensity; if (!only.includes(L.userData.home)) L.intensity = 0; }
    try { mirror.render(camera, scene); }
    finally { for (const L of rig) L.intensity = L.userData.i0; sm.needsUpdate = bake; }
  }

  // ---------------------------------------------------------------- interior / exterior balance (hero)
  // Blended over half a second (eased), with hysteresis at the door, so nothing cuts in one frame; the environment
  // (two PMREMs of the same size, so no shader change) switches at the midpoint of the blend.
  const outside = { hemi: 0.38, fogD: 0.0032, col: sky.colors.fog.clone() };
  const inside = { hemi: 0.07, fogD: 0.00045, col: new THREE.Color(0x1c1620) };
  const KEY_I = key.intensity, RIM_I = rim.intensity, R_DOOR = Ri + T - 0.5, BLEND_S = 0.5;
  let interiorEnv = null, inK = 0, inWant = false, inSnap = true;
  function applyInside(k) {
    const s = k * k * (3 - 2 * k);
    hemi.intensity = outside.hemi + (inside.hemi - outside.hemi) * s;
    fog.density = outside.fogD + (inside.fogD - outside.fogD) * s;
    fog.color.copy(outside.col).lerp(inside.col, s);
    const lit = shadows ? 1 : 1 - s;
    key.intensity = KEY_I * lit; rim.intensity = RIM_I * lit;
    const env = s >= 0.5 && interiorEnv ? interiorEnv : sky.env;
    if (scene.environment !== env) scene.environment = env;
  }

  // ---------------------------------------------------------------- spawn
  let spawn = { pos: [0, 74], yaw: 0, pitch: 0.1 };
  let arrival = { from: { pos: [0, 3.4, 224], look: [0, 16, 0], fov: 44 }, secs: 5.2 };
  const from = String(params.from || '');
  const sanctumOf = /^(?:sanctum|temple)[:/](.+)$/.exec(from);
  const back = sanctumOf ? sanctumOf[1] : (from === 'sanctum' ? lastTemple : null);
  if (back === 'commons') {
    // out of the Commons' own sanctum: at the foot of the portico stair, looking out over the water mirror
    spawn = { pos: [0, zSteps + 2.9], yaw: Math.PI, pitch: 0.02 };
    arrival = null;
  } else if (back && temples.has(back)) {
    const t = temples.get(back);
    spawn = { pos: [t.focus.pos[0], t.focus.pos[2]], yaw: Math.atan2(t.focus.pos[0], t.focus.pos[2]) };
    arrival = null;
  } else if (from && gateOf(from)) {
    const g = GATES.find(x => x.id === gateOf(from));
    const [sx, sz] = toWorld(0, 13, g._live.tf);
    spawn = { pos: [sx, sz], yaw: Math.atan2(sx, sz) };
    arrival = null;
  } else if (from) arrival = null;
  if (params.sub === 'commons') { spawn = { pos: [0, 8.5], yaw: 0 }; arrival = null; }
  if (params.sub && temples.has(params.sub)) { const t = temples.get(params.sub); spawn = { pos: [t.focus.pos[0], t.focus.pos[2]], yaw: Math.atan2(t.focus.pos[0], t.focus.pos[2]) }; arrival = null; }

  // ---------------------------------------------------------------- the realm
  let t0 = -1, pendingAltar = false;
  const tmpC = new THREE.Color();
  const ground = groundOf(grounds, 0);
  for (const s of [...interactables]) s.updateMatrixWorld(true);

  function focusAltar() {
    const s = nav.state;
    const inside = Math.hypot(s.x, s.z) < Ri - 0.5;
    if (inside || nav.mode !== 'pilgrim') { nav.focus(altarFocus, altarThing); return; }
    // walk in through the door (the walker routes through the rotunda's openings), then step up
    nav.walkTo([0, 7.2], { run: true }); pendingAltar = true;
  }

  const realm = {
    id: 'plaza', title: 'Hall of Temples',
    subtitle: people.length ? `${people.length} temples around the Commons` : 'the Commons, at blue hour',
    scene, colliders, occluders, ground, bounds: { r: BOUNDS }, oracle: { dist: 260 },
    water: [{ rect: [-WM.w / 2 - 0.5, WM.z0 - 0.5, WM.w / 2 + 0.5, WM.z1 + 0.5] }],      // nobody who is called walks through the mirror (figure/spots.js)
    spawn, arrival: arrival || undefined,
    interactables, triggers, pois,
    veil: [0.05, 0.05, 0.12],
    /** test hook: apply a presence record as if it had been polled ({ dream:{active,persona}, recent:[{persona,at}] }) */
    presence: pr => applyPresence(pr),
    /** test hook: apply a pulse as if it had been polled ({ at, personas:{ id:{ last, d1, d7 } } }) */
    pulse: pu => applyPulse(pu),
    /** test hook: run the presence poll now (it asks /x/presence and /x/pulse as every 20 s), resolves when done */
    pollNow: () => poll(),
    look: {
      exposure: 1.0,
      bloom: { strength: 0.26, radius: 0.45, threshold: 0.88 },
      grade: { contrast: 1.07, saturation: 1.03, vignette: 0.3, grain: 0.03, shadows: [-0.004, 0.0, 0.018], highlights: [0.015, 0.006, -0.01] },
    },
    async afterPlace(c) {
      const eng = c.engine;
      const hide = [motes, mist, halos.object];
      hide.forEach(o => { o.visible = false; });
      applyInside(0);
      eng.renderer.shadowMap.needsUpdate = true;
      const at = new THREE.Vector3(0, FL + 3.5, 6);
      interiorEnv = eng.captureEnv(at, 256);
      scene.environment = interiorEnv;
      const second = eng.captureEnv(at, 256);
      interiorEnv.dispose(); interiorEnv = second;
      scene.environment = sky.env;
      hide.forEach(o => { o.visible = true; });
      // warm-up (the realm is still veiled): every lighting state the realm can be in, and each reflection pass once
      // from inside and from outside, so every shader variant is compiled before the first step (engine.ready()
      // then compiles the whole scene for the real target in the state the visitor starts in)
      {
        const r = eng.renderer, cam = eng.camera.clone(), prev = r.getRenderTarget();
        const poses = [[0, FL + 1.65, 8, 0, FL + 1, 0], [0, 1.65, 74, 0, 12, 0]];
        for (const k of [1, 0]) {
          applyInside(k);
          for (const [x, y, z, lx, ly, lz] of poses) {
            cam.position.set(x, y, z); cam.lookAt(lx, ly, lz); cam.updateMatrixWorld();
            if (floorMirror) { M.uniforms.uMirrorTex.value = floorMirror.rt.texture; reflect(floorMirror, floorOnly, cam); }
            if (waterMirrorR) { M.uniforms.uMirrorTex.value = waterMirrorR.rt.texture; reflect(waterMirrorR, waterOnly, cam); }
          }
          // the dream plume is hidden until a persona dreams: compile it now too (it is a plain mesh; its visibility is free)
          plume.visible = true;
          try { r.setRenderTarget(eng.composer.readBuffer); r.compile(scene, cam); } catch (e) { /* compiled on first draw */ }
          finally { r.setRenderTarget(prev); plume.visible = false; }
        }
        M.uniforms.uMirrorOn.value = 0; myMirror.uMirrorOn.value = 0;
      }
      inSnap = true;
      realm.update(0, 0, eng.camera);
      if (shadows) { eng.renderer.shadowMap.autoUpdate = false; eng.renderer.shadowMap.needsUpdate = true; }
    },
    onRoute(sub) {
      if (!sub) return;
      if (sub === 'commons') { focusAltar(); return; }
      const t = temples.get(sub);
      if (t) { nav.focus(t.focus, null); return; }
      const g = GATES.find(x => x.id === sub);
      if (g) nav.focus(g._live.focus, null);
    },
    update(t, dt, camera) {
      if (t0 < 0) t0 = t;
      sky.update(t, dt, camera);
      halos.update(camera, engine.renderer, engine.renderHeight);
      const cp = camera.position, r = Math.hypot(cp.x, cp.z);
      // inside / outside with hysteresis (enter 0.4 m deeper than you leave), then a half-second blend
      if (inWant) { if (r > R_DOOR + 0.4 || cp.y > FL + 41) inWant = false; }
      else if (r < R_DOOR - 0.4 && cp.y < FL + 39) inWant = true;
      if (inSnap) { inSnap = false; inWant = r < R_DOOR && cp.y < FL + 40; inK = inWant ? 1 : 0; applyInside(inK); }
      else if (inK !== (inWant ? 1 : 0)) {
        inK = inWant ? Math.min(1, inK + dt / BLEND_S) : Math.max(0, inK - dt / BLEND_S);
        applyInside(inK);
      }
      const isIn = inWant;
      // crowns: reveal wave, glory brightness, dream pulses
      const life = t - t0;
      let dirty = false;
      for (const tp of temples.values()) {
        const rev = ctx.shot ? 1 : clamp((life - tp.delay) / 0.9, 0, 1);
        if (tp.pulse > 0) tp.pulse = Math.max(0, tp.pulse - dt / 3.2);
        const g = Math.min(1, tp.glory / 3);
        const pul = tp.pulse > 0 ? Math.sin((1 - tp.pulse) * Math.PI * 3) * 0.5 + 0.5 : 0;
        const k = rev * (1.5 + 3.2 * g) * (1 + 2.2 * pul * tp.pulse) * (dreamer === tp.p.persona ? 1.6 : 1) * (1 + 0.8 * (tp.glow || 0));
        if (tp.k !== k) { tp.k = k; dirty = true;
          orbs.setColorAt(tp.idx, tmpC.copy(tp.col).multiplyScalar(k));
          halos.setRGB(tp.halo, tp.col.r * k * 0.24, tp.col.g * k * 0.24, tp.col.b * k * 0.24);
        }
      }
      if (dirty && orbs.instanceColor) orbs.instanceColor.needsUpdate = true;
      // dream: sky leans violet a little, the plume breathes over the dreamer's temple
      dreamK += (dreamTarget - dreamK) * Math.min(1, dt * 0.5);
      if (Math.abs(dreamTarget - dreamK) > 0.001 || dreamK > 0.001) sky.setDream(dreamK);
      plumeK += ((dreamer ? 1 : 0) - plumeK) * Math.min(1, dt * 0.6);
      plume.userData.setIntensity(plumeK * 0.9);
      for (const u of updaters) u(t, dt, camera);
      for (const s of stones) s.update && s.update(t, dt, camera);
      if (scope && scope.update) scope.update(t, dt, camera);
      // planar reflections
      if (waterMirrorR) {
        const dW = Math.hypot(cp.x, Math.max(0, Math.abs(cp.z - 57) - 14));
        if (!isIn && dW < 150) {
          M.uniforms.uMirrorTex.value = waterMirrorR.rt.texture;
          reflect(waterMirrorR, waterOnly, camera);
          myMirror.uMirrorTex.value = waterMirrorR.rt.texture; myMirror.uMirrorMat.value.copy(M.uniforms.uMirrorMat.value); myMirror.uMirrorOn.value = M.uniforms.uMirrorOn.value;
        } else myMirror.uMirrorOn.value = 0;
      }
      if (floorMirror) {
        if (isIn || r < Ro + 16) { M.uniforms.uMirrorTex.value = floorMirror.rt.texture; reflect(floorMirror, floorOnly, camera); }
        else M.uniforms.uMirrorOn.value = 0;
      } else M.uniforms.uMirrorOn.value = 0;
      if (pendingAltar && nav.mode === 'pilgrim') {
        const s = nav.state;
        if (Math.hypot(s.x, s.z - 7.2) < 1.2 || (!s.moving && Math.hypot(s.x, s.z) < Ri)) { pendingAltar = false; nav.focus(altarFocus, altarThing); }
        else if (!s.moving && life > 1) pendingAltar = false;
      }
    },
    dispose() {
      disposed = true;
      for (const d of disposers) { try { d(); } catch (e) { /* keep going */ } }
      for (const s of stones) { try { s.dispose && s.dispose(); } catch (e) { /* keep going */ } }
      if (scope && scope.dispose) { try { scope.dispose(); } catch (e) { /* keep going */ } }
      if (interiorEnv) interiorEnv.dispose();
      myMirror.uMirrorOn.value = 0;
      M.uniforms.uMirrorOn.value = 0;
      sky.env && sky.env.dispose && sky.env.dispose();
    },
  };
  // the door veils animate with the shared effect clock
  const veilMesh = G.city.children.find(o => o.isInstancedMesh && o.material && o.material.uniforms && o.material.uniforms.uTime);
  if (veilMesh) updaters.push(t => veilMesh.userData.update(t));
  return realm;
}
