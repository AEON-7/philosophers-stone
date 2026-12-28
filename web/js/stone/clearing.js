// THE CLEARING: the clean framework.  Open ground under the evening sky, a light for every persona, their stones around them, the
// strongest stone in the middle and a gate for every realm that is open.  Behind each light the ground grows by itself: every talk
// raises a standing stone there, taller each time it is taken up again.  Nothing else is built, so that you can build.
//
// It is also the example to copy when you write a realm of your own (docs/REALMS.md): a realm is one file that exports
// `build(ctx, params)` and returns the record described at the head of world/realms.js.
import { THREE } from '../core/engine.js';
import { HeightFog, setFogSun } from '../core/glsl.js';
import { hitProxy, placePart, hsl } from '../world/place.js';
import { makeStone } from '../world/stones.js';
import { GATES, WORLD } from './world.js';

const GROUND = 70, FLOOR = 48, RING = 15, GATE_R = 44, TAU = Math.PI * 2;

export async function build(ctx, params = {}) {
  const { K, F, api, labels, nav, engine } = ctx, scene = new THREE.Scene(), interactables = [], pois = [], triggers = [], colliders = [], updates = [];

  // ---- the sky and its light
  const sky = ctx.createSky('bluehour'); scene.add(sky.object); scene.environment = sky.env;
  setFogSun(sky.sunDir, sky.colors.horizon.clone().multiplyScalar(0.22), 0, 0.0004); scene.fog = new HeightFog(sky.colors.fog, 0.006, 0.06);
  const key = new THREE.DirectionalLight(sky.colors.key, 2.2); key.position.copy(sky.sunDir).multiplyScalar(120);
  scene.add(new THREE.HemisphereLight(sky.colors.fill, 0x0c0a14, 0.45), key);

  // ---- the ground: one disc of paving, dark earth beyond it
  const flat = (g, stone) => { g.rotateX(-Math.PI / 2); scene.add(K.mesh(g, stone, { cast: false })); };
  flat(new THREE.CircleGeometry(FLOOR, 96), 'paving'); flat(new THREE.RingGeometry(FLOOR, GROUND * 6, 96, 1), 'grass');

  /** Something to walk up to: a box nobody sees, a stop on the compass, a label. */
  function thing(interact, box, label) {
    const p = hitProxy(interact, box); scene.add(p); interactables.push(p);
    pois.push({ id: interact.id, title: interact.title, kind: interact.kind, pos: [box.pos[0], box.pos[2]], focus: interact.focus, go: interact.go, data: interact.data });
    if (label) labels.add({ of: interact.id, pos: label.pos, text: interact.title, sub: label.sub || '', kind: label.kind || 'name', far: label.far || 60, priority: label.priority || 0 });
  }
  function setStone(stone, at, scale, hue) {
    const s = makeStone(ctx, stone, { scale, hue }); s.object.position.set(...at); scene.add(s.object); updates.push((t, dt) => s.update?.(t, dt));
    const d = Math.hypot(at[0], at[2]) || 1, out = [at[0] + (at[0] / d) * 2.6, 1.65, at[2] + (at[2] / d) * 2.6 || 2.6];
    thing({ ...s.interact, focus: { pos: out, look: at, fov: 48 } }, { w: 1.2 * scale, h: 1.8 * scale, d: 1.2 * scale, pos: at });
  }

  const commons = await api.temple('commons').catch(() => null), best = commons && commons.sanctum && commons.sanctum.stone;   // the strongest stone stands in the middle

  // ---- the personas: a plinth, a slow light, the name; and their stones in a small arc behind them
  const people = (await ctx.once('personas', () => api.personas()).catch(() => [])).filter(p => p && p.persona), folk = people.filter(p => p.persona !== 'commons').slice(0, 24);
  const [temples, grounds] = await Promise.all([Promise.all(folk.map(p => api.temple(p.persona).catch(() => null))), Promise.all(folk.map(p => api.world(p.persona).catch(() => null)))]);
  const places = new Map();
  folk.forEach((p, i) => {
    const a = Math.PI / 2 + TAU * (i + 0.5) / folk.length, x = Math.cos(a) * RING, z = Math.sin(a) * RING, col = hsl(p.hue ?? 0.6, 0.6, 0.62);
    colliders.push(...placePart(scene, K.plinth({ w: 1.1, h: 0.7, round: true, stone: 'alabaster' }), { x, z }).colliders);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 20).scale(1, 3.4, 1), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.5) })); body.position.set(x, 1.62, z); scene.add(body);
    const halo = F.glow({ color: col, size: 2.6, intensity: 0.5 }); halo.position.set(x, 1.65, z); scene.add(halo);
    const light = new THREE.PointLight(col, 7, 11, 2); light.position.set(x * 0.93, 2.1, z * 0.93); if (i < 6) scene.add(light);
    updates.push(t => { const b = 1 + 0.05 * Math.sin(t * 0.8 + i * 1.7); body.scale.setScalar(b); body.position.y = 1.62 + 0.04 * Math.sin(t * 0.6 + i); });
    const focus = { pos: [x * (1 - 3.6 / RING), 1.65, z * (1 - 3.6 / RING)], look: [x, 1.6, z], fov: 50 }, speak = () => ctx.chat?.open?.(p.persona);
    places.set(p.persona, { focus, speak, title: p.display_name });
    thing({ kind: 'persona', id: p.persona, title: p.display_name, sub: p.title || 'speak', focus, act: speak, data: { persona: p.persona } }, { w: 1.6, h: 2.8, d: 1.6, pos: [x, 1.4, z] }, { pos: [x, 2.75, z], sub: p.title || '', priority: 1 });
    const t = temples[i] || {}, stones = [t.sanctum && t.sanctum.stone, ...(t.rooms || []).flatMap(r => [r.altar_stone, ...(r.niche_stones || [])]), ...(t.quarry || [])].filter(s => s && !(best && s.id === best.id)).slice(0, 7);
    stones.forEach((s, k) => { const b = a + (k - (stones.length - 1) / 2) * 0.13; setStone(s, [Math.cos(b) * (RING + 3.4), 1.15, Math.sin(b) * (RING + 3.4)], 0.7, p.hue); });
  });

  // ---- the talks: standing stones in rows behind each light, the oldest nearest; a place once taken never moves
  const paths = GATES.filter(g => !g.dormant).map(g => g.a), onPath = (a, r) => paths.some(g => Math.cos(a - g) > 0 && Math.abs(Math.sin(a - g)) * r < 3);
  folk.forEach((p, i) => {
    const mid = Math.PI / 2 + TAU * (i + 0.5) / folk.length, wide = Math.min(1.3, TAU / folk.length * 0.8), spots = [];
    for (let r = RING + 8; r <= GATE_R - 5; r += 4) { const n = Math.max(1, Math.floor(wide * r / 4)); for (let k = 0; k < n; k++) { const a = mid + ((k % 2 ? 1 : -1) * Math.ceil(k / 2)) * 4 / r; if (!onPath(a, r)) spots.push([a, r]); } }
    ((grounds[i] && grounds[i].places) || []).slice(0, spots.length).forEach((t, k) => {
      const [a, r] = spots[k], x = Math.cos(a) * r, z = Math.sin(a) * r, tall = Math.min(5, 1.1 + 0.8 * Math.log2(1 + (t.visits || 1))), turn = ((t.seed || 0) % 628) / 100, col = hsl(p.hue ?? 0.6, 0.6, 0.55);
      const g = new THREE.CylinderGeometry(0.26, 0.46, tall, 5, 1); g.translate(0, tall / 2, 0);
      const stone = K.mesh(g, 'travertine'); stone.position.set(x, 0, z); stone.rotation.set(0.03 * Math.sin(turn * 3), turn, 0.03 * Math.cos(turn * 5)); stone.updateMatrix(); scene.add(stone);   // meshes of the kit stand still: say so after moving one
      const lamp = F.glow({ color: col, size: 0.9 + 0.2 * tall, intensity: t.crown ? 0.75 : 0.35 }); lamp.position.set(x, tall + 0.05, z); scene.add(lamp);
      colliders.push({ type: 'circle', x, z, r: 0.6 });
      const sub = `${t.visits} ${t.visits === 1 ? 'turn' : 'turns'}`;
      thing({ kind: 'place', id: t.id, title: t.title, sub, focus: { pos: [x * (1 - 4.2 / r), 1.65, z * (1 - 4.2 / r)], look: [x, tall * 0.55, z], fov: 50 }, data: { id: t.id, persona: p.persona, title: t.title, visits: t.visits, conversations: t.conversations, summary: t.summary, place: t } },
        { w: 1.2, h: tall + 0.4, d: 1.2, pos: [x, tall / 2, z] }, { pos: [x, tall + 0.6, z], sub, far: 9 });
    });
  });

  // ---- the middle: the strongest stone of this world, or the place where it will stand
  colliders.push(...placePart(scene, K.plinth({ w: 1.5, h: 0.95, round: true, stone: 'alabaster' }), { x: 0, z: 0 }).colliders);
  if (best) setStone(best, [0, 2.0, 0], 1.1, null);
  else thing({ kind: 'altar', id: 'altar', title: 'The first stone', sub: 'still to be found', focus: { pos: [0, 1.65, 5], look: [0, 1.4, 0], fov: 50 }, data: { note: 'Speak with somebody here. When a talk has brought something worth keeping, press “Keep a stone” and it will stand in this place.' } },
    { w: 1.8, h: 2.4, d: 1.8, pos: [0, 1.2, 0] }, { pos: [0, 2.0, 0], sub: 'still to be found' });
  const shaft = F.shaft({ radius: 1.2, height: 26, color: 0xffd9a0, intensity: best ? 0.55 : 0.28 }); shaft.position.set(0, 0.9, 0); scene.add(shaft);
  scene.add(F.motes({ count: 220, box: [26, 9, 26] }));

  // ---- the gates: only realms that are open
  for (const g of GATES.filter(x => !x.dormant)) {
    const x = Math.cos(g.a) * GATE_R, z = Math.sin(g.a) * GATE_R, rot = Math.atan2(-x, -z), focus = { pos: [x * 0.7, 1.65, z * 0.7], look: [x, 4, z], fov: 56 };
    colliders.push(...placePart(scene, K.gate({ width: 4.6, height: 8.4, hue: g.hue }), { x, z, rot }).colliders);
    triggers.push({ x, z, r: 1.7, go: g.go });
    thing({ kind: 'gate', id: g.id, title: g.title, sub: g.blurb, focus, go: g.go }, { w: 6, h: 9, d: 2, pos: [x, 4.5, z] }, { pos: [x, 9.6, z], kind: 'title', far: 120, priority: 1 });
  }

  const at = params.persona && places.get(params.persona), start = at ? at.focus.pos : [0, 1.65, 30];
  return {
    id: 'clearing', title: at ? at.title : WORLD, subtitle: at ? 'at their light' : 'the clearing', scene, interactables, pois, triggers, colliders,
    look: { exposure: 1.0 }, bounds: { r: GROUND }, veil: [0.03, 0.03, 0.07],
    spawn: { pos: [start[0], start[2]], yaw: at ? Math.atan2(at.focus.pos[0] - at.focus.look[0], at.focus.pos[2] - at.focus.look[2]) : 0 },
    onRoute(sub) { const at = /^stone\/(\d+)$/.exec(sub), st = at && pois.find(x => x.kind === 'stone' && String(x.id) === at[1]); if (st) { nav.focus(st.focus, st); return; } const p = places.get(params.persona) || places.get(sub); if (p) { nav.focus(p.focus); if (sub === 'speak') p.speak(); } else if (sub === 'altar' || sub === 'commons') nav.focus({ pos: [0, 1.65, 5], look: [0, 1.7, 0], fov: 50 }); },
    update(t, dt, camera) { sky.update(t, dt, camera); for (const f of updates) f(t, dt); },
  };
}
