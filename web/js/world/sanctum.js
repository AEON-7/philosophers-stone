// The Sanctum: one persona's temple.  A domed rotunda whose drum is carved with round-headed chapels
// (one per room, plus the Reliquary and the Quarry), an altar under the oculus holding the stone the
// persona values most, the persona standing behind it, threads of light between related stones, a
// portico and forecourt to the south, a dream cloister ringing the precinct, and the return gate.
//   #/temple/<persona>[/speak | /stone/<id> | /room/<id> | /reliquary | /quarry | /place/<pl-id>]
import { THREE } from '../core/engine.js';
import { demoSwitch } from '../core/local.js';
import { HeightFog, setFogSun } from '../core/glsl.js';
import { createMirror } from '../core/reflect.js';
import { Profile, lathe, prep, merge, box, place, TAU } from '../core/geo.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { placePart, groundOf, hitProxy, mulberry32, hashStr, toWorld } from './place.js';
import { meetsFigure } from '../core/local.js';
import { gloryTier, tokens as designTokens } from '../lib/design.js';
import { makeStone, makeShards, makeSpark, ensureStoneTokens } from './stones.js';
import { sanctumHall, chapelApse, motifDressing, personaFigure, banner, rockGeo } from './sanctum-parts.js';
import { cardFor } from './temples/words.js';

const cap = s => String(s || '').replace(/(^|[-_ ])(\w)/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase()).trim();
const words = (s, n = 7) => { const w = String(s || '').replace(/\s+/g, ' ').trim().split(' '); return w.length <= n ? w.join(' ') : w.slice(0, n).join(' ') + '…'; };
const EYE = 1.65;

/** A persona with a card (docs/TEMPLES.md) has a building and a land of its own, for whoever has the switch `temples`; everybody else, and every other
 *  persona, finds the rotunda below, as it was.  A card whose temple cannot be raised leaves the visitor in the rotunda too. */
export async function build(ctx, params) {
  const card = await cardFor(ctx, params.persona).catch(() => null);
  if (card) { try { return await (await import('./temples/index.js')).build(ctx, params, card); } catch (e) { console.error(e); ctx.labels.clear(); } }
  return rotunda(ctx, params);
}

async function rotunda(ctx, params) {
  const { engine, M, K, F: FX } = ctx;
  const persona = params.persona;
  const tier = engine.tier, shadows = tier.shadows > 0, hiq = tier.name === 'high' || tier.name === 'med';
  const scene = new THREE.Scene();
  const disposers = [];
  const updaters = [];
  // Whoever may meet the persona as a living figure (core/local.js, meetsFigure: the server says) finds her in the statue's
  // place once she is ready (web/js/figure/host.js); for everybody else the statue stands and nothing of hers is asked for.
  // Her files are asked for now, as the temple starts to build (under the veil: docs/FIGURE.md, "The swap")
  let figureHostMod = null, figurePreNow = null, left = false;
  const figureMod = meetsFigure(ctx, persona).then(yes => (yes && !left ? import('../figure/host.js').then(m => (figureHostMod = m)) : null));
  const figurePre = figureMod.then(m => (m && !left ? (figurePreNow = m.prefetchFigure(persona, tier.name, engine.renderer, !!ctx.shot)) : null));
  figurePre.catch(e => console.info('figure: the statue stays (' + (e && e.message ? e.message : e) + ')'));

  // ------------------------------------------------------------------ data (any of it may be missing)
  const [temple, personas] = await Promise.all([
    ctx.api.temple(persona).catch(() => null),
    ctx.once('personas', () => ctx.api.personas()).catch(() => []),
  ]);
  await ensureStoneTokens(ctx);
  const rec = (Array.isArray(personas) ? personas : []).find(p => p.persona === persona) || {};
  // ?demo=stones: a fixture temple that shows every stage and modifier (never shown otherwise)
  const demo = demoSwitch('demo', ctx.query) === 'stones';                  // on a local address only (core/local.js)
  const tp = demo ? { ...(temple || {}), ...stoneFixture() } : (temple || {});
  const name = tp.display_name || rec.display_name || cap(persona);
  const hue = Number.isFinite(tp.hue) ? tp.hue : Number.isFinite(rec.hue) ? rec.hue : (hashStr(persona) % 1000) / 1000;
  const pal = tp.palette || rec.palette || {};
  const safeColor = (hex, fb) => { try { return hex ? new THREE.Color(hex) : fb; } catch (e) { return fb; } };
  const primary = safeColor(pal.primary, new THREE.Color().setHSL(hue, 0.55, 0.55));
  const avatarInfo = tp.avatar || {};
  const glory = Number(rec.glory) || 0;
  const gt = gloryTier(glory);
  const rooms = (Array.isArray(tp.rooms) ? tp.rooms : []).slice(0, 12);
  const sanctumStone = tp.sanctum && tp.sanctum.stone && tp.sanctum.stone.value ? tp.sanctum.stone : null;
  const reliquary = Array.isArray(tp.reliquary) ? tp.reliquary : [];
  const quarry = Array.isArray(tp.quarry) ? tp.quarry : [];
  const kept = part => !demo && Array.isArray(tp.for_owner) && tp.for_owner.includes(part);   // what the server left out for a visitor
  const links = Array.isArray(tp.links) ? tp.links : [];
  const proposals = Array.isArray(tp.link_proposals) ? tp.link_proposals : [];
  const lightCol = new THREE.Color(0xffd6a0).lerp(primary, 0.28);

  // ------------------------------------------------------------------ dimensions
  const nCh = rooms.length + 2;
  const N = nCh <= 11 ? 12 : 16;
  let Ri = 13 + gt.index * 1.2; if (N === 16) Ri = Math.max(Ri, 16); Ri = Math.min(19, Ri);
  const TH = 5.6, FL = 1.5, spring = Ri * 0.92, domeH = Ri * 1.08;
  const colR = Ri - 4.4, colH = Math.min(11, Ri * 0.62);
  const bayArc = Ri * TAU / N;
  const chW = Math.min(5.2, bayArc * 0.66), chH = Math.min(colH * 1.0, spring - 2.2), chD = TH - 1.3;
  const dw = Math.min(5.6, 4.2 + gt.index * 0.3), porH = colH * 1.05, dhh = Math.min(9.6, porH - 0.9);

  // chapel layout: the door bay faces +Z; Reliquary and Quarry flank it; rooms spread evenly around the rest
  const bayAng = i => i * TAU / N;
  const doorBay = N / 4;
  const ring = []; for (let k = 2; k <= N - 2; k++) ring.push((doorBay + k) % N);   // bays from door-right round to door-left
  const defs = [];
  defs.push({ kind: 'reliquary', id: 'reliquary', angle: bayAng(doorBay - 1), title: 'The Reliquary', sub: 'shattered stones' });
  defs.push({ kind: 'quarry', id: 'quarry', angle: bayAng((doorBay + 1) % N), title: 'The Quarry', sub: 'sparks and ore' });
  rooms.forEach((room, k) => {
    const j = Math.round((k + 0.5) * ring.length / rooms.length - 0.5);
    defs.push({ kind: 'room', id: String(room.id || 'room-' + k), room, angle: bayAng(ring[Math.min(ring.length - 1, j)]), title: room.name || cap(room.id) || 'Chapel', sub: room.discipline ? cap(room.discipline) : (room.motif || '') });
  });
  const chapelDefs = defs.map(d => ({ angle: d.angle, width: chW, height: chH, depth: chD }));

  // ------------------------------------------------------------------ sky, fog, light
  const sky = ctx.createSky('bluehour');
  {
    const tint = new THREE.Color().setHSL(hue, 0.55, 0.3);
    sky.uniforms.uZenith.value.lerp(tint.clone().multiplyScalar(0.12), 0.18);
    sky.uniforms.uMid.value.lerp(tint, 0.1);
    sky.rebuildEnv();
  }
  disposers.push(() => { try { sky.env.dispose(); } catch (e) { /* gone */ } });
  scene.add(sky.object);
  scene.environment = sky.env; scene.environmentIntensity = 1.0;
  setFogSun(sky.sunDir, sky.colors.horizon.clone().multiplyScalar(0.2), 0, 0.0005);
  const fog = new HeightFog(sky.colors.fog, 0.0036, 0.06);
  scene.fog = fog;
  const hemi = new THREE.HemisphereLight(sky.colors.fill, 0x0c0a14, 0.35); scene.add(hemi);
  const key = new THREE.DirectionalLight(sky.colors.key, 2.4);
  key.position.copy(sky.sunDir).multiplyScalar(120); key.target.position.set(0, 0, 4); scene.add(key, key.target);
  if (shadows) {
    key.castShadow = true; key.shadow.mapSize.set(tier.shadows, tier.shadows);
    const s = key.shadow.camera; s.left = -50; s.right = 50; s.top = 50; s.bottom = -50; s.near = 40; s.far = 230;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.05;
  }
  const rim = new THREE.DirectionalLight(sky.colors.rim, 0.45); rim.position.copy(sky.moonDir).multiplyScalar(100); scene.add(rim);

  // ------------------------------------------------------------------ precinct paving (grass and horizon come after the grounds, below)
  const precinctR = 46.5;
  scene.add(K.floor({ radius: precinctR, material: 'paving', matOpts: { pattern: { kind: 'radial', w: 1.8, d: 1.2 } }, y: 0, segs: 192 }).object);
  { const c = new Profile(precinctR + 0.6, -0.04, 3); c.up(0.2, 0.4).ovolo(0.06, 0.05).to(precinctR, c.y).to(precinctR, 0.0); scene.add(K.mesh(lathe(c, 256, { wea: 0.6 }), 'travertine', { cast: false })); }

  // ------------------------------------------------------------------ the hall
  const colliders = [], grounds = [], interactables = [], pois = [], triggers = [], wallSlots = [], plinthSlots = [];
  const occluders = [];                 // what hides a label: the hall's drum and dome, the portico, the cloister wall, what the grounds raise
  const inside = new THREE.Group(); inside.name = 'sanctum-interior'; scene.add(inside);
  const hall = sanctumHall(K, M, { radius: Ri, thickness: TH, floorY: FL, springY: spring, domeHeight: domeH, columns: { count: N, radius: colR, height: colH }, door: { width: dw, height: dhh }, chapels: chapelDefs, mirror: hiq, detail: 2 });
  const hp = placePart(scene, hall);
  colliders.push(...hp.colliders); grounds.push(hp.ground); wallSlots.push(...hp.slots); occluders.push(...hp.occluders);
  const info = hall.info;
  const floorMesh = info.floorMesh;

  // portico + forecourt
  const Zp = info.Ro + 1.2, porDepth = 6.2;
  const porW = Math.round(info.Ro * 1.06), porCols = porW > 25 ? 8 : 6;
  const por = K.portico({ width: porW, columns: porCols, height: porH, depth: porDepth, floorY: FL, doorWidth: dw, doorHeight: dhh, blockDepth: Zp - info.Ro + 0.7 });
  // 2 mm low: the platform's top laps the podium's paved top (both at FL) near the door; flush, they z-fought
  const pp = placePart(scene, por, { z: Zp, y: -0.002 });
  colliders.push(...pp.colliders); grounds.push(pp.ground); occluders.push(...pp.occluders);
  const portSlots = pp.slots;
  const stepsEnd = Zp + porDepth + 0.3 + Math.round(FL / 0.25) * 0.42;
  const gateZ = Math.max(46.5, stepsEnd + 11);
  const spawnZ = gateZ - 5.6;
  // tilt the arrival view to take in the pediment (vertical fov 60°); capped, so a big temple is still a threshold view
  const spawnPitch = (() => {
    const pi = por.info || {}, d = spawnZ - (Zp + (pi.zFront ?? porDepth)), top = (pi.topY ?? (FL + porH * 1.2)) + (pi.slope ? (porW * 0.21) * 0.6 : 0);
    const need = Math.atan2(top - EYE, Math.max(4, d)) - Math.PI / 6 + 0.04;
    return Math.min(0.32, Math.max(0.12, need));
  })();

  // ------------------------------------------------------------------ interior light: oculus shaft, bounce, door glow
  const oculusTop = info.oculusTop;
  const shaft = FX.shaft({ radius: Ri * 0.19 * 0.93, height: oculusTop - FL + 2, color: lightCol, intensity: 2.0, bottomGlow: 0.0, baseFade: 0.3 });
  shaft.position.y = FL; scene.add(shaft);
  const motes = FX.motes({ radius: Ri * 0.2, height: Math.min(22, oculusTop - FL), y0: 0, count: 800, beamRadius: Ri * 0.18, size: 0.03, intensity: 1.2 });
  motes.position.y = FL; scene.add(motes);
  const spot = new THREE.SpotLight(lightCol, 21, 0, Math.atan(Ri * 0.18 / (oculusTop - FL)) * 1.12, 0.45, 0);
  spot.position.set(0, oculusTop + 1, 0); spot.target.position.set(0, FL, 0); scene.add(spot, spot.target);
  if (shadows) {
    spot.castShadow = true; spot.shadow.mapSize.set(Math.min(1024, tier.shadows), Math.min(1024, tier.shadows));
    spot.shadow.camera.near = 12; spot.shadow.camera.far = oculusTop + 2; spot.shadow.bias = -0.0002; spot.shadow.normalBias = 0.02;
  }
  const bounce = new THREE.PointLight(0xffc890, 10, 0, 1.1); bounce.position.set(0, FL - 1.6, 0); scene.add(bounce);
  const capM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const ocCap = new THREE.Mesh(new THREE.CircleGeometry(Ri * 0.6, 32).rotateX(-Math.PI / 2), capM);
  ocCap.position.y = oculusTop + 0.3; ocCap.castShadow = shadows; scene.add(ocCap);
  const doorLight = new THREE.PointLight(primary.clone().lerp(new THREE.Color(1, 0.85, 0.65), 0.35), 7, 14, 1.6);
  doorLight.position.set(0, FL + dhh * 0.55, Ri - 1.2); scene.add(doorLight);

  // labels of the interior (the walls hide them from outside: `occluders`, core/sight.js)
  const innerLabels = [];
  const inLabel = (o) => { const h = ctx.labels.add(o); innerLabels.push({ h, pos: o.pos }); return h; };
  // ------------------------------------------------------------------ stones registry (for threads and routes)
  const stoneAt = new Map();          // id -> { pos: Vector3, focus, interact }
  const stones = [];                  // made stones (update + dispose)
  const addStone = (s, parent, localPos, focusPose, extra = {}) => {
    s.object.position.copy(localPos); parent.add(s.object); stones.push(s);
    parent.updateMatrixWorld(true);
    const wp = parent.localToWorld(localPos.clone());
    const interact = { ...s.interact, focus: focusPose, ...extra };
    const proxy = hitProxy(interact, { w: s.radius * 2.2, h: s.radius * 3.0, d: s.radius * 2.2, pos: [wp.x, wp.y, wp.z] });
    scene.add(proxy); interactables.push(proxy);
    if (s.interact.id !== undefined && s.interact.id !== null) stoneAt.set(String(s.interact.id), { pos: wp, focus: focusPose, interact });
    return { wp, interact };
  };

  // ------------------------------------------------------------------ the altar under the oculus
  const altar = new THREE.Group(); altar.name = 'altar'; inside.add(altar);
  {
    const st = K.steps({ radius: 2.3, count: 3, rise: 0.2, run: 0.36, inner: 0, wea: 0, stone: M.get('nero', { roughness: 0.1 }) });
    const sp = placePart(altar, st, { y: FL }); grounds.push((x, z) => (Math.hypot(x, z) < 2.3 ? sp.ground(x, z) : undefined));
    const ped = K.plinth({ w: 1.25, h: 1.05, round: true, stone: 'alabaster' });
    const pdp = placePart(altar, ped, { y: FL + 0.6 }); colliders.push({ type: 'circle', x: 0, z: 0, r: 0.95 });
    const band = lathe(new Profile(0.98, 0, 3).torus(0.12, 0.04).to(0.0, 0.12), 64); band.translate(0, FL + 0.6 - 0.02, 0); altar.add(K.mesh(band, 'gold'));
    const cr = new Profile(0.0, 0, 3); cr.to(0.42, 0).cyma(0.12, 0.08, true).up(0.03).to(0.26, 0.24).to(0, 0.2);
    const cradle = lathe(cr, 48); cradle.translate(0, FL + 1.65, 0); altar.add(K.mesh(cradle, 'gold'));
    // bronze plaque set into the top step, facing the door
    const pl = box(0.9, 0.035, 0.42); pl.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.32)); pl.translate(0, FL + 0.6, 1.62);
    altar.add(K.mesh(pl, 'bronze'));
  }
  const cradleTop = FL + 1.65 + 0.2;
  const altarFocus = { pos: [0, FL + EYE, 5.6], look: [0, cradleTop + 0.9, 0], fov: 58 };
  let sanctumMade = null;
  if (sanctumStone) {
    const probe = makeStone(ctx, sanctumStone, { scale: 1.9, hue, sigil: false }); const rr = probe.radius, stg = probe.stage; probe.dispose();
    const y = cradleTop + rr * (stg === 'crystal' ? 1.4 : 1.1) + 0.1;
    sanctumMade = makeStone(ctx, sanctumStone, { scale: 1.9, hue, sigilY: cradleTop + 0.03 - y });
    const look = [0, y, 0];
    addStone(sanctumMade, inside, new THREE.Vector3(0, y, 0), { pos: [0, FL + EYE, Math.min(colR - 1.2, 4.6 + sanctumMade.radius * 2.0)], look: [0, y + sanctumMade.radius * 0.35, 0], fov: 60 });
    altarFocus.look = look;
    inLabel({ pos: [0, FL + 0.9, 1.75], text: (tp.sanctum && tp.sanctum.name) || 'Central Sanctum', sub: 'the stone ' + name + ' values most', kind: 'plaque', far: 14 });
  } else {
    // a bare cradle that still glows, waiting
    const g = FX.glow({ color: lightCol, size: 1.4, intensity: 0.32 }); g.position.y = cradleTop + 0.25; inside.add(g);
    inLabel({ pos: [0, FL + 0.9, 1.75], text: 'The altar awaits its first stone', sub: 'no stone has been set in the Temple of ' + name + ' yet', kind: 'plaque', far: 16 });
    const proxy = hitProxy({ kind: 'altar', id: 'altar', title: 'The altar awaits its first stone', sub: (tp.sanctum && tp.sanctum.name) || 'Central Sanctum',
      data: { note: 'When ' + name + ' sets a first stone, it will rest here under the oculus.' }, focus: altarFocus }, { w: 1.6, h: 2.4, d: 1.6, pos: [0, FL + 1.2, 0], round: true });
    scene.add(proxy); interactables.push(proxy);
  }
  pois.push({ id: 'altar', title: (tp.sanctum && tp.sanctum.name) || 'The altar', kind: 'altar', pos: [0, 0], focus: altarFocus });

  // ------------------------------------------------------------------ the persona
  // off the axis, beside the altar, on a low dais, turned toward the visitor who comes in at the door
  const figX = -Math.min(3.6, colR * 0.42), figZ = -Math.min(1.8, colR * 0.2), daisH = 0.36;
  const figYaw = Math.atan2(0.0 - figX, (Ri - 2) - figZ);
  const fwd = [Math.sin(figYaw), Math.cos(figYaw)];
  const dais = K.steps({ radius: 1.35, count: 2, rise: daisH / 2, run: 0.3, inner: 0, wea: 0, stone: M.get('nero', { roughness: 0.1 }) });
  const dp = placePart(inside, dais, { x: figX, z: figZ, y: FL }); grounds.push((x, z) => (Math.hypot(x - figX, z - figZ) < 1.35 ? dp.ground(x, z) : undefined));
  const clothCol = (() => { const h = {}; primary.getHSL(h); return new THREE.Color().setHSL(h.h, Math.min(0.8, h.s * 1.1 + 0.1), Math.min(0.26, h.l * 0.6)); })();
  const fig = personaFigure(K, M, { hue, color: clothCol });
  const fp = placePart(inside, fig, { x: figX, z: figZ, y: FL + daisH, rot: figYaw });
  colliders.push(...fp.colliders);
  const statueCollider = fp.colliders.find(c => c.type === 'circle') || null;
  const headY = FL + daisH + fig.info.headY;
  const along = (d, y) => [figX + fwd[0] * d, y, figZ + fwd[1] * d];
  const nimbus = FX.glow({ color: primary.clone().lerp(new THREE.Color(1, 0.9, 0.7), 0.4), size: 1.5, intensity: 0.5 });
  nimbus.position.set(...along(-0.22, headY + 0.05)); inside.add(nimbus);
  const halo = FX.glow({ color: primary, size: 3.8, intensity: 0.16 }); halo.position.set(...along(-0.35, FL + daisH + 1.25)); inside.add(halo);
  const figLight = new THREE.PointLight(primary.clone().lerp(new THREE.Color(1, 0.86, 0.7), 0.55), 3.2, 7, 1.5);
  figLight.position.set(...along(1.9, FL + 3.1)); scene.add(figLight);
  const fpos = along(2.9, FL + EYE);
  const personaFocus = { pos: fpos, look: [figX, headY - 0.3, figZ], fov: 55 };
  const speakAct = () => { try { ctx.chat?.open?.(persona); } catch (e) { /* chat not installed */ } };
  let personaProxy = null, speakPoi = null;
  {
    const greeting = avatarInfo.greeting || '';
    const interact = { kind: 'persona', id: persona, title: name, sub: avatarInfo.title || tp.epithet || 'speak', focus: personaFocus, act: speakAct,
      data: { persona, greeting, epithet: tp.epithet || '', title: tp.title || '' } };
    const proxy = hitProxy(interact, { w: 1.1, h: 2.5, d: 1.1, pos: [figX, FL + daisH + 1.25, figZ] });
    scene.add(proxy); interactables.push(proxy); personaProxy = proxy;
    pois.push(speakPoi = { id: 'speak', title: 'Speak with ' + name, kind: 'persona', pos: [figX, figZ], focus: personaFocus, data: { persona } });
    inLabel({ pos: [figX, headY + 0.55, figZ], text: name, sub: avatarInfo.title || tp.epithet || 'click to speak', kind: 'name', far: 26, priority: 3 });
  }
  const nameLabel = innerLabels[innerLabels.length - 1];      // lifted above the face medallion while it shows
  let portraitTex = null, portraitPic = null;
  if (avatarInfo.portrait) {
    const back = along(-1.25, 0);
    const fr = K.frame({ w: 0.95, h: 1.2, frame: 0.12 });
    const stele = K.plinth({ w: 1.5, h: 2.6, d: 0.4, stone: 'travertine' });
    placePart(inside, stele, { x: back[0], z: back[2], y: FL, rot: figYaw });
    portraitTex = new THREE.TextureLoader().load('/' + String(avatarInfo.portrait).replace(/^\/+/, ''), t => { t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }, undefined, () => {});
    fr.picture.material = new THREE.MeshStandardMaterial({ map: portraitTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: portraitTex, emissiveIntensity: 0.15 });
    portraitPic = fr.picture;
    const fb = along(-1.02, 0);
    placePart(inside, fr, { x: fb[0], z: fb[2], y: FL + 2.6 + 0.75, rot: figYaw });
    colliders.push({ type: 'circle', x: back[0], z: back[2], r: 0.9 });
  }
  // The figure's face during a conversation (ui/voice/stage.js calls setFace with the live or face-kit canvas):
  // a softly lit oval medallion just above the figure, or, when the temple gave portrait art, the living face inside
  // that frame. One CanvasTexture; the chat refreshes it (<= 12/s) only while the persona speaks.
  // Every material here is built in its final form: the medallion always has a map (a 1x1 placeholder until a face
  // arrives), and swapping texture objects never touches a material flag, so no shader is compiled mid-conversation.
  let figureIn = false, living = null;
  const faceRig = (() => {
    const FW = 0.44, FH = 0.58, aspect = FH / FW;
    let tex = null, cv = null, crop = [0.5, 0.34, 0.6], dims = '', show = 0, target = 0;
    const blankCv = document.createElement('canvas'); blankCv.width = 1; blankCv.height = 1;
    { const g = blankCv.getContext('2d'); if (g) { g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1); } }
    const blank = new THREE.CanvasTexture(blankCv); blank.colorSpace = THREE.SRGBColorSpace;
    blank.minFilter = THREE.LinearFilter; blank.magFilter = THREE.LinearFilter; blank.generateMipmaps = false;
    const grp = new THREE.Group(); grp.visible = false;
    grp.position.set(...along(-0.1, headY + 0.6)); grp.rotation.y = figYaw; inside.add(grp);
    const mask = document.createElement('canvas'); mask.width = 64; mask.height = 84;
    { const g = mask.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 84); g.save(); g.translate(32, 42); g.scale(1, 84 / 64);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.8, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.fill(); g.restore(); }
    const maskTex = new THREE.CanvasTexture(mask);
    const faceM = new THREE.MeshBasicMaterial({ map: blank, alphaMap: maskTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false, color: 0xcfc9bd });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), faceM); disc.raycast = () => {}; disc.renderOrder = 13; grp.add(disc);     // after the glows (9), the shaft (10), the motes (11)
    const rimG = new THREE.TorusGeometry(1, 0.026, 6, 72); rimG.scale(FW / 2 + 0.012, FH / 2 + 0.012, 0.5);
    const rim = K.mesh(rimG, 'gold', { cast: false }); rim.raycast = () => {}; rim.visible = false; grp.add(rim);
    const back = FX.glow({ color: primary.clone().lerp(new THREE.Color(1, 0.9, 0.7), 0.5), size: 1.25, intensity: 0.3 }); back.position.z = -0.06; grp.add(back);
    const onPortrait = () => !!portraitPic;
    function fit() {
      if (!tex || !cv || !cv.width || !cv.height) return;
      const d = cv.width + 'x' + cv.height; if (d === dims) return; dims = d;
      const want = onPortrait() ? 1.2 / 0.95 : aspect;
      const [cx, cy, sd] = crop, sx = Math.min(1, sd), sy = Math.min(1, sd * cv.width / cv.height * want);
      tex.repeat.set(sx, sy);
      tex.offset.set(Math.max(0, Math.min(1 - sx, cx - sx / 2)), Math.max(0, Math.min(1 - sy, 1 - cy - sy / 2)));
    }
    function drop() {
      if (portraitPic) { portraitPic.material.map = portraitTex; portraitPic.material.emissiveMap = portraitTex; portraitPic.material.emissiveIntensity = 0.15; }
      faceM.map = blank;
      if (tex) { tex.dispose(); tex = null; }
      cv = null; dims = '';
    }
    return {
      set(canvas, c) {
        if (!canvas) { target = 0; if (portraitPic) drop(); return null; }
        if (canvas !== cv) {
          drop(); cv = canvas;
          tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
          if (portraitPic) { portraitPic.material.map = tex; portraitPic.material.emissiveMap = tex; portraitPic.material.emissiveIntensity = 0.35; }
          else faceM.map = tex;
        }
        if (Array.isArray(c) && c.length === 3 && c.every(n => Number.isFinite(n) && n >= 0 && n <= 1.5)) crop = c;
        dims = ''; fit(); tex.needsUpdate = true;
        target = portraitPic ? 0 : 1;
        return { refresh() { if (tex && cv === canvas) { fit(); tex.needsUpdate = true; } } };
      },
      update(dt, pulse) {
        show += ((figureIn ? 0 : target) - show) * Math.min(1, dt * 3);      // a living figure has her own face: no medallion
        if (target === 0 && show < 0.01 && cv && !portraitPic) drop();
        const vis = show > 0.01; grp.visible = vis; rim.visible = vis;
        faceM.opacity = Math.min(1, show * 1.05);
        back.material.color.copy(primary).lerp(new THREE.Color(1, 0.9, 0.7), 0.5).multiplyScalar(show * (0.35 + 0.5 * pulse));
        if (nameLabel && !figureIn) {
          const lift = vis ? 0.62 + FH * 0.5 + 0.18 : 0.55, y = headY + lift;
          if (Math.abs(nameLabel.pos[1] - y) > 1e-3) { nameLabel.pos = [figX, y, figZ]; nameLabel.h.move(nameLabel.pos); }
        }
      },
      dispose() { drop(); maskTex.dispose(); blank.dispose(); faceM.dispose(); disc.geometry.dispose(); rimG.dispose(); },
    };
  })();
  const avatar = {
    persona, speaking: false, level: 0, pulse: 0,
    portrait: avatarInfo.portrait ? '/' + String(avatarInfo.portrait).replace(/^\/+/, '') : '',
    greeting: avatarInfo.greeting || '',
    setSpeaking(b) { avatar.speaking = !!b; },
    setLevel(l) { avatar.level = Math.max(0, Math.min(1, Number(l) || 0)); },
    /** Give the figure a face: a canvas (live or face kit) and its square face crop [cx, cy, side] (fractions of
     *  width / height / width), or null to take it away. Returns { refresh() } to call when the canvas changed. */
    setFace(canvas, crop) { return faceRig.set(canvas || null, crop); },
  };

  // banners in the persona's colour, flanking the figure from the colonnade
  {
    const bcol = primary.clone().multiplyScalar(0.42);
    for (const sx of [-1, 1]) {
      const a = -Math.PI / 2 + sx * Math.PI / N, r = colR - 0.75;
      const b = banner(K, M, { w: 1.05, h: colH * 0.5, color: bcol });
      placePart(inside, b, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: FL + colH * 0.86, rot: Math.atan2(-Math.cos(a), -Math.sin(a)) });
    }
  }

  // ------------------------------------------------------------------ chapels
  const chapelLights = Math.min(defs.length, tier.name === 'low' || tier.name === 'still' ? 0 : 8);
  const giltBits = [], bronzeBits = [];
  const chapelUpd = [];
  const nicheAngles = [Math.PI + 0.3, Math.PI + 0.62, Math.PI + 0.94, Math.PI + 1.2, TAU - 1.2, TAU - 0.94, TAU - 0.62, TAU - 0.3];
  defs.forEach((d, ci) => {
    const a = d.angle, d0 = info.chord(a, chW), rot = Math.atan2(-Math.cos(a), -Math.sin(a));
    const ap = chapelApse(K, M, { width: chW, height: chH, depth: chD, wallStone: M.get('travertine', { tint: 0xb4a898, ashlar: { radial: true, course: 1.1, block: 2.4, joint: 0.003, strength: 0.35 } }) });
    const tr = { x: Math.cos(a) * d0, z: Math.sin(a) * d0, y: FL, rot };
    const apP = placePart(inside, ap, tr);
    colliders.push(...apP.colliders); grounds.push(apP.ground);
    const A = ap.info, cg = new THREE.Group();
    cg.position.set(tr.x, FL, tr.z); cg.rotation.y = rot; inside.add(cg); cg.updateMatrixWorld(true);
    const W = (lx, ly, lz) => cg.localToWorld(new THREE.Vector3(lx, ly, lz));
    const zAlt = A.centre - A.hw * 0.22;
    const motif = d.kind === 'room' ? (d.room.motif || 'columns') : d.kind === 'quarry' ? 'cavern' : 'reliquary';
    // dressing
    if (motif !== 'reliquary') {
      const md = motifDressing(K, M, motif, A, { seed: hashStr(d.id) % 9973, shadows });
      cg.add(md.object);
      for (const c of md.colliders) {
        if (c.type === 'circle') { const [x, z] = toWorld(c.x, c.z, tr); colliders.push({ ...c, x, z }); }
        else { const [x1, z1] = toWorld(c.x1, c.z1, tr), [x2, z2] = toWorld(c.x2, c.z2, tr); colliders.push({ ...c, x1, z1, x2, z2 }); }
      }
      if (md.update) chapelUpd.push(md.update);
      d.armillary = md.object.userData.armillary || null;
      d.perches = (md.perches || []).slice().sort((p, q) => Math.abs(p.a - Math.PI * 1.5) - Math.abs(q.a - Math.PI * 1.5));
    }
    // altar plinth
    const plH = 1.0;
    const pl = K.plinth({ w: 0.72, h: plH, round: true, stone: 'alabaster' });
    pl.object.position.set(0, A.rise, zAlt); pl.object.updateMatrix(); cg.add(pl.object);
    { const wpos = W(0, 0, zAlt); colliders.push({ type: 'circle', x: wpos.x, z: wpos.z, r: 0.55 }); }
    const crad = lathe(new Profile(0.0, 0, 3).to(0.26, 0).cyma(0.08, 0.05, true).up(0.02).to(0.16, 0.15).to(0, 0.12), 32);
    crad.translate(0, A.rise + plH, zAlt); giltBits.push(crad.applyMatrix4(cg.matrixWorld));
    const plaque = box(0.34, 0.18, 0.02); plaque.translate(0, A.rise + 0.42, zAlt + 0.415); bronzeBits.push(plaque.applyMatrix4(cg.matrixWorld));
    // the view into the chapel: from the ambulatory, on axis
    const mouth = W(0, 0, 0);
    const standR = colR - 1.7;
    const altarW = W(0, A.rise + plH + 0.6, zAlt);
    const chapelFocus = { pos: [Math.cos(a) * standR, FL + EYE, Math.sin(a) * standR], look: [altarW.x, altarW.y + 1.1, altarW.z], fov: 58 };
    d.focus = chapelFocus;
    const inner = W(0, 0, 1.3);
    const stoneFocusFor = (wp) => ({ pos: [inner.x, FL + EYE, inner.z], look: [wp.x, wp.y, wp.z], fov: 50 });
    // light
    if (ci < chapelLights) {
      const lc = new THREE.Color(0xffd2a0).lerp(primary, d.kind === 'room' ? 0.18 : 0.08);
      if (motif === 'forge') lc.lerp(new THREE.Color(1, 0.6, 0.35), 0.4); else if (motif === 'cavern' || motif === 'observatory') lc.lerp(new THREE.Color(0.7, 0.8, 1), 0.3);
      const L = new THREE.PointLight(lc, 4.0, chD * 2.6, 1.6);
      const lp = W(0, A.hv * 0.82, A.centre * 0.35); L.position.copy(lp); scene.add(L);
    }
    const glow = FX.glow({ color: new THREE.Color(0xffd8b0).lerp(primary, 0.2), size: 3.2, intensity: 0.07 }); glow.position.copy(W(0, A.rise + plH + 1.4, zAlt - 0.3)); inside.add(glow);
    // label over the mouth
    inLabel({ pos: [mouth.x, FL + chH + 0.75, mouth.z], text: d.title, sub: d.sub, kind: 'title', far: 20 });
    // contents
    const stoneY = A.rise + plH + 0.12;
    let filled = false;
    if (d.kind === 'room') {
      const room = d.room;
      if (room.altar_stone && room.altar_stone.value) {
        const s = makeStone(ctx, room.altar_stone, { hue, scale: 1.4 });
        const lp = new THREE.Vector3(0, stoneY + s.radius * 1.3, zAlt);
        const wp = W(lp.x, lp.y, lp.z);
        addStone(s, cg, lp, stoneFocusFor(wp));
        if (d.armillary) { d.armillary.position.copy(lp); d.armillary.scale.setScalar(Math.max(0.9, s.radius * 1.6)); }
        filled = true;
      }
      const niche = (Array.isArray(room.niche_stones) ? room.niche_stones : []).filter(s => s && s.value).slice(0, 8);
      niche.forEach((ns, k) => {
        const na = nicheAngles[k], rr = A.hw - 0.32, y = A.rise + 2.45 + (k % 2) * 0.55;
        const lx = Math.cos(na) * rr, lz = A.centre + Math.sin(na) * rr;
        // gilt console on the wall
        const cons = lathe(new Profile(0.0, -0.22, 3).to(0.05, -0.22).cyma(0.18, 0.12).up(0.02).to(0.0, -0.02), 24);
        cons.translate(lx, y - 0.02, lz); giltBits.push(cons.applyMatrix4(cg.matrixWorld));
        const s = makeStone(ctx, ns, { scale: 0.62, hue, sigil: false });
        const lp = new THREE.Vector3(lx, y + s.radius * 1.25, lz);
        addStone(s, cg, lp, stoneFocusFor(W(lp.x, lp.y, lp.z)));
      });
      if (room.art) {
        const fw = Math.min(2.2, A.hw * 0.95), fh = 1.45;
        const fr = K.frame({ w: fw, h: fh, frame: 0.12 });
        const tex = new THREE.TextureLoader().load('/' + String(room.art).replace(/^\/+/, ''), t => { t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }, undefined, () => {});
        fr.picture.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 });
        fr.object.position.set(0, A.hv - 0.95, A.back + 0.1); fr.object.updateMatrix(); fr.object.updateMatrixWorld(true); cg.add(fr.object);
      }
    } else if (d.kind === 'reliquary') {
      const sh = reliquary.slice(0, 5);
      // a velvet cushion on the altar
      const cush = new THREE.SphereGeometry(0.3, 24, 12); cush.scale(1, 0.32, 1); prep(cush); cush.translate(0, A.rise + plH + 0.08, zAlt);
      cg.add(K.mesh(cush, M.get('velvet', { color: primary.clone().multiplyScalar(0.35).getHex() })));
      sh.forEach((rec2, k) => {
        const s = makeShards(ctx, rec2, { hue, scale: k === 0 ? 1 : 0.75 });
        let lp;
        if (k === 0) lp = new THREE.Vector3(0, A.rise + plH + 0.14, zAlt);
        else { const na = [Math.PI + 0.5, TAU - 0.5, Math.PI + 1.0, TAU - 1.0][k - 1]; const rr = A.hw - 0.75; lp = new THREE.Vector3(Math.cos(na) * rr, A.rise + 0.02, A.centre + Math.sin(na) * rr); }
        addStone(s, cg, lp, stoneFocusFor(W(lp.x, lp.y + 0.3, lp.z)));
      });
      filled = sh.length > 0;
      // smoky obsidian slabs where shards lie
      const slabs = [];
      for (const na of [Math.PI + 0.5, TAU - 0.5, Math.PI + 1.0, TAU - 1.0]) { const rr = A.hw - 0.75; const b = box(0.9, 0.04, 0.6); place(b, [Math.cos(na) * rr, A.rise, A.centre + Math.sin(na) * rr], -na); slabs.push(b); }
      cg.add(K.mesh(merge(slabs), M.get('obsidian'), { cast: false }));
    } else if (d.kind === 'quarry') {
      const sp = quarry.slice(0, 8);
      const peds = [];
      sp.forEach((spark, k) => {
        const s = makeSpark(ctx, spark, { hue, scale: 0.9 });
        let lp;
        if (k === 0) lp = new THREE.Vector3(0, stoneY + s.radius * 1.2, zAlt);
        else if (d.perches && d.perches[k - 1]) {
          // resting on a peak of the raw rock heaped round the chapel
          const pc = d.perches[k - 1];
          lp = new THREE.Vector3(pc.x, pc.y + s.radius * 0.8, pc.z);
        } else {
          const na = nicheAngles[(k - 1) % 8], rr = A.hw * 0.62;
          const x = Math.cos(na) * rr, z = A.centre + Math.sin(na) * rr, h = 0.55 + (k % 3) * 0.18;
          // a block of raw quarry stone, its top dressed flat for the spark to rest on
          const g = rockGeo(mulberry32(97 + k * 13), { squash: 1, rough: 0.3 }); g.scale(0.32, 1, 0.32);
          { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.min(0.62, p.getY(i)) / 1.42 * h + h * 0.56); }
          g.computeVertexNormals(); g.rotateY(k * 1.3); g.translate(x, A.rise, z); peds.push(g);
          lp = new THREE.Vector3(x, A.rise + h + s.radius * 0.9, z);
        }
        addStone(s, cg, lp, stoneFocusFor(W(lp.x, lp.y, lp.z)));
      });
      if (peds.length) cg.add(K.mesh(merge(peds), M.get('travertine', { tint: 0x8a8076, roughness: 0.92, bump: 1.6 })));
      filled = sp.length > 0;
    }
    // what the chapel is waiting for, said plainly
    const sealed = (d.kind === 'reliquary' || d.kind === 'quarry') && kept(d.kind);
    const waiting = sealed ? 'for the owner only' : d.kind === 'reliquary' ? (filled ? reliquary.length + ' shattered' : 'no stone has shattered here')
      : d.kind === 'quarry' ? (filled ? quarry.length + (quarry.length === 1 ? ' spark' : ' sparks') + ' waiting to be cut' : 'the quarry is quiet: no sparks yet')
      : (filled ? (d.sub || 'chapel') : 'its altar awaits a stone');
    const pw = W(0, A.rise + 0.55, zAlt + 0.45);
    inLabel({ pos: [pw.x, pw.y, pw.z], text: d.title, sub: waiting, kind: 'plaque', far: 9 });
    if (!filled) {
      const proxy = hitProxy({ kind: 'chapel', id: d.id, title: d.title, sub: waiting, focus: chapelFocus,
        data: d.kind === 'room' ? { discipline: d.room.discipline || '', motif: d.room.motif || '', note: d.room.description || 'Its altar awaits a stone of this discipline.' } : { note: !sealed ? waiting : d.kind === 'quarry' ? 'Here lies what was struck in talk and is not yet cut. How much there is, and what it says, is for the owner only.' : 'Here lies what did not hold. Whether anything does, and why it broke, is for the owner only.' } },
        { w: 1.0, h: 1.4, d: 1.0, pos: [W(0, 0, zAlt).x, FL + A.rise + 0.7, W(0, 0, zAlt).z], round: true });
      scene.add(proxy); interactables.push(proxy);
    }
    pois.push({ id: d.kind === 'room' ? 'room/' + d.id : d.id, title: d.title, kind: 'chapel', pos: [mouth.x, mouth.z], focus: chapelFocus });
  });
  if (giltBits.length) inside.add(K.mesh(merge(giltBits), 'gold', { cast: false }));
  if (bronzeBits.length) inside.add(K.mesh(merge(bronzeBits), 'bronze', { cast: false }));
  updaters.push((t, dt) => { for (const f of chapelUpd) f(t, dt); });

  // ------------------------------------------------------------------ threads of light between stones
  const threadMesh = buildThreads(links, proposals, stoneAt);
  if (threadMesh) { inside.add(threadMesh.mesh); disposers.push(() => threadMesh.dispose()); }

  // ------------------------------------------------------------------ outside: forecourt, braziers, gonfalons, plinths
  const out = new THREE.Group(); out.name = 'forecourt'; scene.add(out);
  for (const sx of [-1, 1]) {
    const b = K.brazier({ scale: 1.2, light: tier.name === 'low' || tier.name === 'still' ? 0 : 8, distance: 15 });
    const bp = placePart(out, b, { x: sx * (porW * 0.3 + 0.8), z: stepsEnd + 0.7 }); colliders.push(...bp.colliders);
  }
  {
    const bcol = primary.clone().multiplyScalar(0.45);
    for (const sx of [-1, 1]) {
      const x = sx * 9.2, z = stepsEnd + 3.2, H = 9.5;
      const pole = merge([prep(new THREE.CylinderGeometry(0.07, 0.09, H, 12).translate(0, H / 2, 0)), prep(new THREE.SphereGeometry(0.16, 16, 10).translate(0, H + 0.1, 0)),
        prep(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8).rotateZ(Math.PI / 2).translate(-sx * 0.75, H - 0.5, 0))]);
      const base = K.plinth({ w: 0.7, h: 0.5, stone: 'travertine' });
      placePart(out, base, { x, z }); colliders.push({ type: 'circle', x, z, r: 0.5 });
      const pm = K.mesh(pole, 'gold'); pm.position.set(x, 0.5, z); pm.updateMatrix(); out.add(pm);
      const b = banner(K, M, { w: 1.3, h: 4.4, color: bcol });
      placePart(out, b, { x: x - sx * 0.75, z: z + 0.02, y: H - 0.05 });
    }
  }
  for (const sx of [-1, 1]) for (const dz of [0.8, 5.6]) {
    const p = K.plinth({ w: 1.0, h: 1.15, stone: 'travertine' });
    const z = stepsEnd + dz, x = sx * 12.2;
    const pP = placePart(out, p, { x, z }); colliders.push(...pP.colliders); plinthSlots.push(...pP.slots);
  }

  // ------------------------------------------------------------------ the dream cloister: colonnade + wall ringing the precinct
  const clo = buildCloister(K, M, { r: 33.4, wallR: 37.2, height: 5.2, count: 56, gaps: [[Math.PI / 2, 0.48], [-Math.PI / 2, 0.1], [0, 0.1], [Math.PI, 0.1]], shadows });
  scene.add(clo.object); colliders.push(...clo.colliders); occluders.push(...clo.occluders);

  // ------------------------------------------------------------------ the return gate
  {
    const g = K.gate({ width: 5.2, height: 8.6, hue });
    const gp = placePart(scene, g, { z: gateZ }); colliders.push(...gp.colliders);
    triggers.push({ x: 0, z: gateZ + 0.3, r: 2.0, go: '#/hall' });
    const focus = { pos: [0, EYE, gateZ - 6.5], look: [0, 4.2, gateZ], fov: 58 };
    const interact = { kind: 'gate', id: 'hall', title: 'Return to the Hall of Temples', sub: 'gate', go: '#/hall', focus };
    const proxy = hitProxy(interact, { w: 5.4, h: 8.0, d: 0.8, pos: [0, 4.0, gateZ] }); scene.add(proxy); interactables.push(proxy);
    pois.push({ id: 'gate', title: 'Return to the Hall of Temples', kind: 'gate', pos: [0, gateZ], focus, go: '#/hall' });
    ctx.labels.add({ pos: [0, 9.6, gateZ], text: 'Return to the Hall of Temples', kind: 'hint', far: 40 });
  }

  // ------------------------------------------------------------------ dreams (overlay scope) and grounds, both optional
  const slotList = [...wallSlots, ...portSlots, ...clo.slots];
  // lots for dream structures, outside the cloister wall, clear of the four passages; nearest the forecourt first
  const lots = [58, 122, 30, 150, -30, -150, -60, -120].map(deg => { const a = deg * Math.PI / 180; return { pos: [Math.cos(a) * 42, Math.sin(a) * 42], r: 3.6, rot: Math.atan2(Math.cos(a), Math.sin(a)) }; });
  let dreams = null, groundsB = null;
  try {
    const m = await import('./builder.js');
    if (m && m.buildScope) dreams = await m.buildScope(ctx, 'temple:' + persona, { slots: [...slotList, ...plinthSlots], lots, ground: groundOf(grounds, 0) });
  } catch (e) { dreams = null; }
  if (dreams) {
    if (dreams.object) scene.add(dreams.object);
    colliders.push(...(dreams.colliders || [])); interactables.push(...(dreams.interactables || [])); pois.push(...(dreams.pois || []));
    occluders.push(...(dreams.occluders || []));
    if (dreams.ground) grounds.push(dreams.ground);
  }
  try {
    const m = await import('./grounds.js');
    if (m && m.buildGrounds) groundsB = await m.buildGrounds(ctx, persona, { clear: 46 });
  } catch (e) { groundsB = null; }
  if (groundsB) {
    if (groundsB.object) scene.add(groundsB.object);
    colliders.push(...(groundsB.colliders || [])); interactables.push(...(groundsB.interactables || [])); pois.push(...(groundsB.pois || []));
    occluders.push(...(groundsB.occluders || []));
    if (groundsB.ground) grounds.push(groundsB.ground);
    // for a visitor the server tells where the talks stand and how large they are, not what kind or how often: the
    // grounds then build a plain garden, and here the names and noughts they fell back on are taken off again
    for (const { proxy, label } of groundsB.places ? groundsB.places.values() : []) {
      const it = proxy && proxy.userData.interact, q = it && it.data && it.data.place;
      if (!q || q.form !== null) continue;
      it.title = 'A place of talk'; it.sub = 'for the owner only';
      it.data = { id: q.id, persona, place: q, sealed: true };
      if (label) label.set(it.title, it.sub);
      const poi = pois.find(o => o.id === q.id); if (poi) poi.title = it.title;
    }
  }
  // grass and horizon: the grounds bring a meadow (from r = clear - 1.5) and their own ridges; without them, ours
  {
    const gR = groundsB ? precinctR + 0.5 : 1600;
    const ground = new THREE.Mesh(prep(new THREE.CircleGeometry(gR, groundsB ? 64 : 96).rotateX(-Math.PI / 2)), M.get('grass'));
    ground.position.y = -0.05; ground.receiveShadow = shadows; ground.matrixAutoUpdate = false; ground.updateMatrix(); scene.add(ground);
    if (!groundsB) scene.add(K.range({ radius: 1380, height: 300, seed: 5 + (hashStr(persona) % 7) }).object, K.range({ radius: 820, height: 120, seed: 11 + (hashStr(persona) % 5) }).object);
  }

  // ------------------------------------------------------------------ mirror floor, inside / outside balance
  // The mirror reflects only the hall (lights stay out of its pass), so its programs are their own variants:
  // afterPlace compiles them for every reflected object before the visitor can walk up to the door.
  const mirrorOnly = [sky.object, hall.object, inside];
  const mirror = hiq && floorMesh ? createMirror(engine, M, { y: FL + 0.002, scale: tier.name === 'high' ? 0.5 : 0.33, hide: [floorMesh], only: mirrorOnly }) : null;
  // Inside / outside balance. Only uniforms change (light intensities, fog, environment intensity) and the
  // environment swaps between two PMREMs of the same size, so no program is ever recompiled. The change is
  // blended over half a second, with hysteresis at the door so standing on the line never toggles it; the
  // environment texture and the labels switch at the midpoint of the blend.
  const outside = { hemi: 0.35, fogD: 0.0036, env: 1.0, col: sky.colors.fog.clone(), key: 2.4, rim: 0.45 };
  const insideS = { hemi: 0.07, fogD: 0.00045, env: 1.0, col: new THREE.Color(0x1c1620), key: shadows ? 2.4 : 0, rim: shadows ? 0.45 : 0 };
  const IN_ENTER = info.Ro - 0.8, IN_LEAVE = info.Ro - 0.2, BLEND_S = 0.5;
  let interiorEnv = null, lastInside = null, inK = -1, wantIn = false;
  const lerp = (a, b, k) => a + (b - a) * k;
  function applyInside(k) {
    const e = k * k * (3 - 2 * k);
    hemi.intensity = lerp(outside.hemi, insideS.hemi, e);
    fog.density = lerp(outside.fogD, insideS.fogD, e);
    fog.color.copy(outside.col).lerp(insideS.col, e);
    key.intensity = lerp(outside.key, insideS.key, e); rim.intensity = lerp(outside.rim, insideS.rim, e);
    scene.environmentIntensity = lerp(outside.env, insideS.env, e);
    const isIn = e >= 0.5;
    if (isIn !== lastInside) {
      lastInside = isIn;
      scene.environment = isIn && interiorEnv ? interiorEnv : sky.env;
      if (!mirror && floorMesh) floorMesh.material.envMap = scene.environment;     // same PMREM size either way
    }
    if (!mirror && floorMesh) floorMesh.material.envMapIntensity = scene.environmentIntensity * 0.3;
  }
  /** isIn: where the visitor is; snap: jump straight to that state (build time, warm-up) instead of blending. */
  function setInside(isIn, dt = 0, snap = false) {
    wantIn = isIn;
    const goal = isIn ? 1 : 0;
    if (snap) { inK = goal; lastInside = null; applyInside(inK); return; }
    if (inK === goal) return;
    inK = inK < 0 ? goal : goal > inK ? Math.min(1, inK + dt / BLEND_S) : Math.max(0, inK - dt / BLEND_S);
    applyInside(inK);
  }
  const insideAt = (p) => { const r = Math.hypot(p.x, p.z); return p.y < FL + 40 && r < (wantIn ? IN_LEAVE : IN_ENTER); };
  disposers.push(() => { if (interiorEnv) interiorEnv.dispose(); if (mirror && mirror.dispose) mirror.dispose(); });

  const look = {
    exposure: 1.0,
    bloom: { strength: 0.26, radius: 0.42, threshold: 0.88 },
    ao: { radius: 1.2, intensity: 0.9, thickness: 1.0, scale: 1.0 },
    grade: { contrast: 1.07, saturation: 1.03, vignette: 0.32, grain: 0.03, shadows: [-0.004, 0.0, 0.018], highlights: [0.015, 0.006, -0.01] },
  };

  const groundFn = groundOf(grounds, 0);
  const title = tp.title || ('Temple of ' + name);
  const subtitle = demo ? 'stone fixture (?demo=stones): every stage and modifier' : tp.epithet || (gt.name + (sanctumStone ? '' : ' · awaiting its first stone'));

  function focusById(id) {
    const s = stoneAt.get(String(id));
    if (s) { ctx.nav.focus(s.focus, s.interact); return true; }
    return false;
  }
  // what a living figure is handed (web/js/figure/host.js): the room, the statue she replaces, and what follows her
  const figureHost = () => {
    const hv = new THREE.Vector3();
    return {
      persona, engine, scene, nav: ctx.nav, avatar, colliders, shot: !!ctx.shot, ground: groundFn, statue: fig.object, statueCollider,
      mirror, mirrorOnly, mirrorFigure: tier.name === 'high', bakedShadows: shadows, chatOpen: () => !!(ctx.chat && ctx.chat.isOpen),
      layout: { figX, figZ, figYaw, colR, Ri, N, defs: defs.map(d => ({ kind: d.kind, angle: d.angle })), altarR: 2.3, standR: colR - 1.7 },
      onIn() { figureIn = true; engine.poke(); },
      // open: the veil has begun to lift (afterPlace also calls update once, still under the veil)
      opened: () => typeof document === 'undefined' || !document.body.classList.contains('veiled'),
      follow(f, cam) {
        const st = f.state, s = Math.sin(st.yaw), c = Math.cos(st.yaw), hy = f.head(hv).y;
        // the statue's glows sit behind her: seen from behind they stand between the visitor and her and wash her
        // out, so they fade as the visitor goes round her (1 in front, 0.15 behind)
        if (cam) {
          const vx = cam.position.x - st.x, vz = cam.position.z - st.z, vd = Math.hypot(vx, vz) || 1, front = (vx * s + vz * c) / vd;
          const k = 0.15 + 0.85 * Math.min(1, Math.max(0, (front + 0.25) / 0.85));
          halo.material.color.multiplyScalar(k); nimbus.material.color.multiplyScalar(k);
        }
        if (personaProxy) { personaProxy.position.set(st.x, st.y + 1.25, st.z); personaProxy.updateMatrix(); personaProxy.updateMatrixWorld(true); }
        if (nameLabel && (Math.abs(nameLabel.pos[0] - st.x) > 0.01 || Math.abs(nameLabel.pos[2] - st.z) > 0.01 || Math.abs(nameLabel.pos[1] - hy - 0.55) > 0.01)) {
          nameLabel.pos = [st.x, hy + 0.55, st.z]; nameLabel.h.move(nameLabel.pos);
        }
        const fy = groundFn(st.x + s * 2.9, st.z + c * 2.9);
        personaFocus.pos[0] = st.x + s * 2.9; personaFocus.pos[1] = fy + EYE; personaFocus.pos[2] = st.z + c * 2.9;
        personaFocus.look[0] = st.x; personaFocus.look[1] = hy - 0.3; personaFocus.look[2] = st.z;
        if (speakPoi) { speakPoi.pos[0] = st.x; speakPoi.pos[1] = st.z; }
        if (persona === 'celina') {                           // hers stay where they have always been
          nimbus.position.set(st.x - s * 0.22, hy + 0.05, st.z - c * 0.22);
          halo.position.set(st.x - s * 0.35, st.y + 1.25, st.z - c * 0.35);
        } else {                                              // behind the head as the visitor sees it: from the side they veiled hair and back
          const gx = cam ? cam.position.x - hv.x : s, gz = cam ? cam.position.z - hv.z : c, gd = Math.hypot(gx, gz) || 1;
          nimbus.position.set(hv.x - gx / gd * 0.5, hy + 0.05, hv.z - gz / gd * 0.5);
          halo.position.set(hv.x - gx / gd * 0.6, st.y + 1.25, hv.z - gz / gd * 0.6);
        }
        figLight.position.set(st.x + s * 1.9, FL + 3.1, st.z + c * 1.9);
      },
    };
  };
  {
    // the temple is built: she is made and prepared out of sight, now (in this task) when her module is here
    // (her graphics work waits for the realm to open)
    if (figureHostMod && figurePreNow) living = figureHostMod.startFigure({ ...figureHost(), pre: figurePreNow });
    else {
      // (or the answer, her code or the first of her files is not here yet: as soon as it is, if she comes at all)
      figurePre.then(pre => { if (pre && !left) living = figureHostMod.startFigure({ ...figureHost(), pre }); }, () => {});
    }
  }
  const realm = {
    id: 'sanctum:' + persona, title, subtitle, scene, look,
    colliders, occluders, ground: groundFn, bounds: groundsB && groundsB.bounds ? groundsB.bounds : { r: groundsB ? 220 : 62 }, oracle: { dist: groundsB ? 170 : 95 },
    spawn: { pos: [0, spawnZ], yaw: 0, pitch: spawnPitch },
    arrival: { from: { pos: [0, 9, spawnZ + 24], look: [0, 10, 0], fov: 52 }, secs: 3.2 },
    interactables, triggers, pois,
    veil: [0.03, 0.03, 0.07],
    avatar,
    info: { Ri, N, chapels: defs.length, spawnZ, gateZ, stepsEnd },
    get living() { return living; },     // the living figure's host, for whoever meets her
    async afterPlace(c) {
      const eng = c.engine;
      const R = eng.renderer, cam = eng.camera;
      const hide = [motes];
      hide.forEach(o => { o.visible = false; });
      setInside(false, 0, true);
      R.shadowMap.needsUpdate = true;
      const at = new THREE.Vector3(0, FL + 3.5, Ri * 0.3);
      interiorEnv = eng.captureEnv(at, 256);
      scene.environment = interiorEnv;
      const second = eng.captureEnv(at, 256);
      interiorEnv.dispose(); interiorEnv = second;
      hide.forEach(o => { o.visible = true; });
      // Warm-up, still under the veil: compile every variant the visitor can meet, so the first step through
      // the door or up to the mirror floor costs nothing. engine.ready() then compiles the resting state.
      const compiling = [];
      const prevRT = R.getRenderTarget();
      try {
        // 1. the interior lighting state, for the target the world is really drawn into
        setInside(true, 0, true);
        if (eng.composer) { R.setRenderTarget(eng.composer.readBuffer); compiling.push(R.compileAsync(scene, cam)); }
        // 2. the mirror pass: its first render sizes its target; then every reflected object, compiled for the
        //    mirror's own light rig (the pass shows only `mirrorOnly`, so the scene-root lights are out of it)
        if (mirror) {
          mirror.render(cam, scene);
          const top = scene.children.map(c => [c, c.visible]);
          for (const [c] of top) c.visible = c.visible && mirrorOnly.includes(c);
          try { R.setRenderTarget(mirror.rt); for (const o of mirrorOnly) compiling.push(R.compileAsync(o, cam, scene)); }
          finally { for (const [c, v] of top) c.visible = v; }
        }
      } catch (e) { /* fall through: compile on first draw */ }
      finally { R.setRenderTarget(prevRT); }
      setInside(insideAt(cam.position), 0, true);
      await Promise.all(compiling.map(p => p.catch(() => {})));
      setInside(insideAt(cam.position), 0, true);
      realm.update(0, 0, cam);
      if (shadows) { R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; }
    },
    onRoute(sub) {
      sub = String(sub || '');
      if (!sub) return;
      const [head, ...rest] = sub.split('/'); const arg = rest.join('/');
      if (head === 'stone' && arg) { focusById(arg); return; }
      if (head === 'speak') { ctx.nav.focus(personaFocus, { kind: 'persona', id: persona, title: name, data: { persona } }); speakAct(); return; }
      if (head === 'room' && arg) { const d = defs.find(x => x.kind === 'room' && x.id === arg); if (d) ctx.nav.focus(d.focus, { kind: 'chapel', id: d.id, title: d.title, sub: d.sub }); return; }
      if (head === 'reliquary' || head === 'quarry') { const d = defs.find(x => x.kind === head); if (d) ctx.nav.focus(d.focus, { kind: 'chapel', id: d.id, title: d.title, sub: d.sub }); return; }
      if (head === 'altar') { ctx.nav.focus(altarFocus); return; }
      if (head === 'place' && groundsB && groundsB.onRoute) { try { groundsB.onRoute(sub); } catch (e) { /* grounds failed */ } }
    },
    update(t, dt, camera) {
      sky.update(t, dt, camera);
      const r = Math.hypot(camera.position.x, camera.position.z);
      const isIn = insideAt(camera.position);
      setInside(isIn, dt);
      for (const s of stones) s.update(t, dt);
      for (const f of updaters) f(t, dt);
      if (threadMesh) threadMesh.update(t);
      // the persona breathes; speech lights it
      avatar.pulse += ((avatar.speaking ? 0.45 + avatar.level * 0.6 : 0) - avatar.pulse) * Math.min(1, dt * 6);
      const breath = 0.5 + 0.5 * Math.sin(t * 0.9);
      nimbus.material.color.copy(primary).lerp(new THREE.Color(1, 0.9, 0.7), 0.4).multiplyScalar(0.32 + 0.12 * breath + 0.6 * avatar.pulse);
      nimbus.scale.setScalar(1.4 + 0.08 * breath + 0.5 * avatar.pulse);
      halo.material.color.copy(primary).multiplyScalar(0.12 + 0.05 * breath + 0.3 * avatar.pulse);
      figLight.intensity = 2.6 + 0.8 * breath + 6 * avatar.pulse;
      faceRig.update(dt, avatar.pulse);
      if (living) living.update(t, dt, camera);       // (it asks h.opened() whether the veil has begun to lift)
      if (dreams && dreams.update) dreams.update(t, dt, camera);
      if (groundsB && groundsB.update) groundsB.update(t, dt, camera);
      if (mirror) { if (isIn || r < info.Ro + 16) mirror.render(camera, scene); else M.uniforms.uMirrorOn.value = 0; }
    },
    dispose() {
      for (const s of stones) { try { s.dispose(); } catch (e) { /* freed */ } }
      for (const f of disposers) { try { f(); } catch (e) { /* freed */ } }
      try { dreams && dreams.dispose && dreams.dispose(); } catch (e) { /* builder */ }
      try { groundsB && groundsB.dispose && groundsB.dispose(); } catch (e) { /* grounds */ }
      try { faceRig.dispose(); } catch (e) { /* freed */ }
      if (living) { try { living.dispose(); } catch (e) { /* freed */ } }
      living = null; left = true;
      figurePre.then(p => p && p.release(), () => {});
      if (portraitTex) portraitTex.dispose();
      M.uniforms.uMirrorOn.value = 0;
    },
  };
  return realm;
}

// ====================================================================== threads
export function buildThreads(links, proposals, stoneAt) {
  const T = designTokens() || {};
  const kinds = T.threads || {};
  const view = T.threadView || { nearDist: 10, farDist: 48, maxGrow: 3.2, maxBright: 1.8, proposedAlpha: 0.55 };
  const geos = [];
  const one = (l, dashed) => {
    const a = stoneAt.get(String(l.from)), b = stoneAt.get(String(l.to));
    if (!a || !b || a === b) return;
    const k = kinds[l.kind] || kinds.supports || { color: '#ffd27a', width: 0.05, flow: 0.6, arc: 0.35 };
    const A = a.pos, B = b.pos, dist = A.distanceTo(B);
    const mid = A.clone().add(B).multiplyScalar(0.5); mid.y += Math.max(1.2, dist * (k.arc ?? 0.35));
    const curve = new THREE.QuadraticBezierCurve3(A.clone(), mid, B.clone());
    const segs = Math.max(24, Math.round(dist * 4));
    const g = new THREE.TubeGeometry(curve, segs, 1, 5, false);
    const n = g.attributes.position.count, col = new THREE.Color(k.color || '#ffd27a');
    const aCol = new Float32Array(n * 3), aInfo = new Float32Array(n * 4);
    const w = (k.width ?? 0.05) * 0.32;
    // TubeGeometry is built around the curve with unit radius: shrink the offset from the centreline per vertex
    const p = g.attributes.position, nr = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      p.setXYZ(i, p.getX(i) - nr.getX(i) * (1 - w), p.getY(i) - nr.getY(i) * (1 - w), p.getZ(i) - nr.getZ(i) * (1 - w));
      aCol[i * 3] = col.r; aCol[i * 3 + 1] = col.g; aCol[i * 3 + 2] = col.b;
      aInfo[i * 4] = k.flow ?? 0.5; aInfo[i * 4 + 1] = dashed ? 1 : 0; aInfo[i * 4 + 2] = dist; aInfo[i * 4 + 3] = w;
    }
    g.setAttribute('aCol', new THREE.BufferAttribute(aCol, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(aInfo, 4));
    g.deleteAttribute('uv2');
    geos.push(g);
  };
  for (const l of links) one(l, false);
  for (const l of proposals) one(l, true);
  if (!geos.length) return null;
  const geo = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uNear: { value: view.nearDist ?? 10 }, uFar: { value: view.farDist ?? 48 }, uGrow: { value: view.maxGrow ?? 3.2 }, uBright: { value: view.maxBright ?? 1.8 }, uProp: { value: view.proposedAlpha ?? 0.55 } },
    vertexShader: /* glsl */`
      attribute vec3 aCol; attribute vec4 aInfo;
      uniform float uNear, uFar, uGrow, uBright;
      varying vec3 vCol; varying vec4 vInfo; varying float vU; varying float vB;
      void main(){
        vCol = aCol; vInfo = aInfo; vU = uv.x;
        vec4 w = modelMatrix * vec4( position, 1.0 );
        float d = distance( w.xyz, cameraPosition );
        float k = smoothstep( uNear, uFar, d );
        // keep a near-constant screen width: thicker with distance, so lineage still reads from the Oracle view
        w.xyz += normalize( mat3( modelMatrix ) * normal ) * aInfo.w * ( mix( 1.0, uGrow, k ) - 1.0 );
        vB = mix( uBright, 0.55, k );
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uProp;
      varying vec3 vCol; varying vec4 vInfo; varying float vU; varying float vB;
      void main(){
        float len = vInfo.z;
        float s = vU * len;
        if ( vInfo.y > 0.5 && fract( s * 1.4 ) > 0.5 ) discard;
        float bead = pow( 0.5 + 0.5 * sin( ( s * 0.9 - uTime * vInfo.x * 1.6 ) * 3.14159 ), 6.0 );
        float ends = smoothstep( 0.0, 0.04, vU ) * smoothstep( 1.0, 0.96, vU );
        float a = ( 0.32 + 0.9 * bead ) * ends * vB * ( vInfo.y > 0.5 ? uProp * 0.6 : 1.0 );
        gl_FragColor = vec4( vCol * a, 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.raycast = () => {};
  mesh.userData.noAO = true;
  return { mesh, update(t) { time.value = t; }, dispose() { geo.dispose(); mat.dispose(); } };
}

// ====================================================================== the dream cloister
/** Covered colonnade on the inner ring and a screen wall behind it, with gaps; wall slots face inward. */
function buildCloister(K, M, { r = 33.4, wallR = 37.2, height = 5.2, count = 56, gaps = [], shadows = false } = {}) {
  const grp = new THREE.Group(); grp.name = 'cloister';
  const colliders = [], slots = [];
  const wrapD = (a, c) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c)));
  const colA = i => Math.PI / count + i * TAU / count;
  // snap every passage to the columns: the arms end just past their last column, never in mid-air
  gaps = gaps.map(([c, h]) => { let dmin = Infinity; for (let i = 0; i < count; i++) { const d = wrapD(colA(i), c); if (d > h + 0.02 && d < dmin) dmin = d; } return [c, dmin - 0.045]; });
  const inGap = (a, pad = 0) => gaps.some(([c, h]) => wrapD(a, c) < h + pad);
  const skip = [];
  for (let i = 0; i < count; i++) if (inGap(colA(i), 0)) skip.push(i);
  const col = K.colonnadeRing({ radius: r, count, height, order: 'ionic', phase: Math.PI / count, skip, entablature: false, detail: 0 });
  grp.add(col.object); colliders.push(...col.colliders);
  // arcs between gaps
  const sorted = gaps.map(([c, h]) => [c - h, c + h]).sort((a, b) => a[0] - b[0]);
  const arcs = [];
  for (let k = 0; k < sorted.length; k++) { const a0 = sorted[k][1], a1 = sorted[(k + 1) % sorted.length][0] + (k === sorted.length - 1 ? TAU : 0); arcs.push([a0, a1]); }
  const entH = height * 0.2;
  const D = height / 9;
  const stone = [], roof = [];
  for (const [a0, a1] of arcs) {
    const e = K.entablature({ radius: r, height: entH, width: D * 0.92, a0, a1, detail: 1 });
    e.object.position.y = height; e.object.updateMatrix(); grp.add(e.object);
    // screen wall behind (both faces, coped)
    const wp = new Profile(wallR + 0.45, 0, 2); wp.up(0.35, 0.3).out(-0.08).up(height + entH + 0.2).out(0.12).up(0.25).to(wallR - 0.55, wp.y).up(-0.25).out(0.12).to(wallR - 0.43, 0.35).out(-0.08).to(wallR - 0.35, 0);
    const segs = Math.max(8, Math.round((a1 - a0) / TAU * 256));
    stone.push(lathe(wp, segs, { a0, a1, wea: 0.3 }));
    // the outer face, seen from the grounds: a pilaster on every other column axis and a string course
    {
      const ro = wallR + 0.37, hh = height + entH + 0.2, margin = 1.4 / wallR;
      const ri = wallR - 0.43;
      for (let i = 0; i < count; i++) {
        const a = colA(i), rel = ((a - a0) % TAU + TAU) % TAU;
        if (rel < margin || rel > (a1 - a0) - margin) continue;
        if (i % 2 === 0) {   // outside: a broad pilaster on every other axis
          const pil = merge([box(0.95, hh - 0.75, 0.26, { occBottom: 0.3, wea: 0.3 }), place(box(1.12, 0.3, 0.34, { occBottom: 0.4 }), [0, 0, 0]), place(box(1.1, 0.2, 0.32), [0, hh - 0.75, 0])]);
          place(pil, [Math.cos(a) * (ro + 0.13), 0.35, Math.sin(a) * (ro + 0.13)], -a + Math.PI / 2); stone.push(pil);
        }
        // inside, facing the colonnade: a pilaster answering each column, framing the dream bays between them
        const pin = merge([box(0.58, height - 0.65, 0.14, { occBottom: 0.3 }), place(box(0.72, 0.28, 0.2, { occBottom: 0.4 }), [0, 0, 0]), place(box(0.72, 0.22, 0.2), [0, height - 0.65, 0])]);
        place(pin, [Math.cos(a) * (ri - 0.07), 0.35, Math.sin(a) * (ri - 0.07)], -a + Math.PI / 2); stone.push(pin);
      }
      const sc = new Profile(ro, height * 0.62, 2); sc.out(0.07).up(0.16).out(0.03).up(0.06).to(ro, sc.y);
      stone.push(lathe(sc, segs, { a0, a1, wea: 0.3 }));
    }
    // roof slab from the entablature to the wall
    const rp = new Profile(wallR - 0.4, height + entH - 0.05, 2); rp.up(0.32).to(r - D * 0.5, rp.y).up(-0.32).to(wallR - 0.4, height + entH - 0.05);
    roof.push(lathe(rp, segs, { a0, a1 }));
    // terminate each arm: a pier at the wall end and a cap closing the roof and entablature ends
    for (const ae of [a0, a1]) {
      const inward = ae === a0 ? 1 : -1, hh = height + entH + 0.3;
      const at = (rad, off) => [Math.cos(ae + off / rad * inward) * rad, Math.sin(ae + off / rad * inward) * rad];
      const [px, pz] = at(wallR, 0.55);
      const pier = merge([box(1.5, hh, 1.1, { occBottom: 0.3, wea: 0.8 }), place(box(1.75, 0.4, 1.35, { occBottom: 0.4 }), [0, 0, 0]), place(box(1.8, 0.34, 1.4), [0, hh - 0.04, 0])]);
      place(pier, [px, 0, pz], -(ae + 0.55 / wallR * inward)); stone.push(pier);
      const rc = (r - D * 0.6 + wallR - 0.4) / 2, len = wallR - 0.4 - (r - D * 0.6);
      const [cx, cz] = at(rc, 0.12);
      const capb = box(len, entH + 0.36, 0.26); place(capb, [cx, height - 0.02, cz], -(ae + 0.12 / rc * inward)); stone.push(capb);
      colliders.push({ type: 'circle', x: px, z: pz, r: 0.85 });
    }
    colliders.push({ type: 'ring', x: 0, z: 0, r: wallR, t: 0.6, gaps: gaps.map(([c, h]) => [c - h + 0.01, c + h - 0.01]) });
    // wall slots: one per bay, centred between columns
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count + TAU / count;
      const rel = Math.atan2(Math.sin(a - a0), Math.cos(a - a0)); const span = a1 - a0;
      const relA = ((a - a0) % TAU + TAU) % TAU;
      if (relA < 0.04 || relA > span - 0.04 || inGap(a, 0.04)) continue;
      const rr = wallR - 0.38;
      slots.push({ kind: 'wall', pos: [Math.cos(a) * rr, 2.75, Math.sin(a) * rr], normal: [-Math.cos(a), 0, -Math.sin(a)], w: 2.3, h: 2.5, angle: a });
      void rel;
    }
  }
  grp.add(K.mesh(merge(stone), M.get('travertine', { ashlar: { radial: true, course: 0.9, block: 2.2, joint: 0.005, strength: 0.5 } }), { name: 'cloister-wall' }));
  grp.add(K.mesh(merge(roof), 'travertine', { name: 'cloister-roof' }));
  // the colliders list got one ring per arc: keep one
  const ringC = colliders.filter(c => c.type === 'ring');
  const rest = colliders.filter(c => c.type !== 'ring');
  // order slots: nearest the forecourt first (most seen)
  slots.sort((p, q) => Math.abs(Math.atan2(Math.sin(p.angle - Math.PI / 2), Math.cos(p.angle - Math.PI / 2))) - Math.abs(Math.atan2(Math.sin(q.angle - Math.PI / 2), Math.cos(q.angle - Math.PI / 2))));
  slots.forEach(s => { delete s.angle; });
  grp.traverse(m => { if (m.isMesh) { m.castShadow = m.castShadow && shadows; } });
  // sight: the screen wall between the passages, and the roof slab from the colonnade to it
  const open = gaps.map(([c, h]) => [c - h, c + h]);
  const occluders = [{ type: 'ring', x: 0, z: 0, r: wallR, t: 0.45, y0: 0, y1: height + entH + 0.8, gaps: open },
    { type: 'ring', x: 0, z: 0, r: (r + wallR) / 2, t: (wallR - r) / 2, y0: height + entH - 0.05, y1: height + entH + 0.27, gaps: open }];
  return { object: grp, colliders: [...rest, ...(ringC.length ? [ringC[0]] : [])], slots, occluders };
}

// ====================================================================== ?demo=stones fixture
/** A temple that shows every stone stage and modifier, shards, sparks, threads and proposals, with ten rooms
 *  (so the 16-bay layout is exercised).  Only used when the URL carries ?demo=stones. */
export function stoneFixture() {
  const st = (id, value, mods = {}) => {
    const stage = value >= 0.84 ? 'transcendent' : value >= 0.66 ? 'radiant' : value >= 0.48 ? 'crystal' : value >= 0.3 ? 'cut' : 'ore';
    const tags = Object.keys(mods).filter(k => mods[k]).map(k => (k === 'held' ? 'held ' + mods.held : k));
    return { id, claim: 'Fixture ' + stage + ' stone at ' + value.toFixed(2) + (tags.length ? ' (' + tags.join(', ') + ')' : ''), value: { value, stage, held: 0, ...mods } };
  };
  const motifs = ['columns', 'arches', 'cavern', 'observatory', 'library', 'garden', 'forge', 'mirror-hall', 'columns', 'library'];
  const altars = [st('fx-ore', 0.12), st('fx-cut', 0.38), st('fx-crystal', 0.56, { held: 1 }), st('fx-radiant', 0.74, { held: 2 }), st('fx-trans', 0.9, { held: 3 }),
    st('fx-unres', 0.44, { unresolved: true }), st('fx-down', 0.6, { downshifted: true }), st('fx-mod', 0.7, { modified: true }), st('fx-ore2', 0.22, { unresolved: true }), null];
  const rooms = motifs.map((motif, k) => ({
    id: 'fixture-' + motif + '-' + k, name: 'Chapel of ' + motif.replace('-', ' '), discipline: motif, motif, description: 'Fixture chapel (' + motif + ').',
    altar_stone: altars[k], niche_stones: k % 3 === 0 ? [0.08, 0.33, 0.51, 0.68, 0.86, 0.27].map((v, j) => st('fx-n' + k + '-' + j, v, { held: j % 4 })) : k % 3 === 1 ? [st('fx-n' + k + '-a', 0.4), st('fx-n' + k + '-b', 0.58)] : [],
  }));
  return {
    sanctum: { name: 'Central Sanctum (fixture)', stone: st('fx-sanctum', 0.93, { held: 3 }) },
    rooms,
    links: [{ from: 'fx-sanctum', to: 'fx-radiant', kind: 'supports' }, { from: 'fx-sanctum', to: 'fx-unres', kind: 'contradicts' }, { from: 'fx-crystal', to: 'fx-cut', kind: 'refines' },
      { from: 'fx-trans', to: 'fx-mod', kind: 'supports' }, { from: 'fx-down', to: 'fx-ore', kind: 'refines' }],
    link_proposals: [{ from: 'fx-sanctum', to: 'fx-down', kind: 'supports' }, { from: 'fx-ore2', to: 'fx-crystal', kind: 'contradicts' }],
    reliquary: [st('fx-sh1', 0.52), st('fx-sh2', 0.31), st('fx-sh3', 0.7)],
    quarry: [0.15, 0.35, 0.55, 0.75, 0.9].map((v, k) => ({ id: 'fx-spark-' + k, claim: 'Fixture spark ' + k, assay: { novelty: v, usefulness: v, hard_to_refute: v } })),
  };
}
