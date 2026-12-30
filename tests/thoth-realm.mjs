// Real geometry, camera, movement, sailing and room lifecycle. No GPU, live data or model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { setImmediate as tick } from 'node:timers/promises';
import { THREE, TIERS, disposeTree } from '../web/js/core/engine.js';
import { createNav, resolve } from '../web/js/core/nav.js';
import { groundOf, toWorld } from '../web/js/world/place.js';
import { createAudio } from '../web/js/core/audio.js';
import { createFx } from '../web/js/core/fx.js';
import { createKit } from '../web/js/core/kit.js';
import { createMaterials } from '../web/js/core/materials.js';
import { placeById, placeRoute, listed, roomsListed } from '../web/js/world/places/index.js';
import { readCard } from '../web/js/world/temples/words.js';

const halves = ['river', 'hall', 'shore', 'stars', 'twelve', 'union'];
test('the temple card, codex and all six chamber routes agree', () => {
  const card = readCard(JSON.parse(readFileSync(new URL('../packs/companions/personas/thoth/temple.json', import.meta.url))));
  const route = '#/' + card.doors[0].to;
  assert.equal(listed({ local: false }).find(p => p.id === 'thoth').route, route);
  assert.deepEqual(roomsListed({ local: false }).filter(r => r.house === 'place:thoth').map(r => placeRoute(r.route).sub), halves);
});

let JSDOM;
try { ({ JSDOM } = createRequire(import.meta.url)('jsdom')); } catch { /* optional */ }
function fixture(t, tier) {
  const { window } = new JSDOM('<body><main id="hud"></main><canvas></canvas>', { url: 'http://localhost/#/house/thoth' });
  t.after(() => window.close());
  const { document, localStorage, location, Node, history } = window;
  const writes = [], chats = [];
  Object.assign(globalThis, {
    window, document, localStorage, location, Node, history, innerWidth: 1200, innerHeight: 800,
    requestAnimationFrame: fn => setImmediate(fn), cancelAnimationFrame: clearImmediate,
    matchMedia: () => ({ matches: false }), ResizeObserver: class { observe() {} disconnect() {} },
    fetch: async (path, options) => {
      if (path === '/x/promises') return Response.json({ columns: Array(12).fill(null), past: [] });
      if (path === '/x/stones') {
        if (!options?.body) return Response.json({ stones: [] });
        const made = JSON.parse(options.body);
        writes.push(made);
        return Response.json({ ...made, id: 1, stage: 'ore' });
      }
      assert.match(path, /assets\/thoth\/[\w.-]+$/);
      return new Response(readFileSync(new URL(path, new URL('../web/', import.meta.url))));
    },
  });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
  const image = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({
    createImageData: image, getImageData: (x, y, w, h) => image(w, h),
    measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (o, k) => o[k] ?? (() => {}) });
  const canvas = document.querySelector('canvas');
  const engine = {
    tier, renderWidth: 1200, renderHeight: 800, camera: new THREE.PerspectiveCamera(60, 1, 0.1, 1000),
    renderer: {
      domElement: canvas, shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 },
      getRenderTarget() {}, setRenderTarget() {}, render() {}, clear() {}, setClearColor() {},
      getClearAlpha: () => 1, getClearColor: c => c.set(0), getDrawingBufferSize: v => v.set(1200, 800),
    },
    envFromScene: () => new THREE.Texture(), captureEnv: () => new THREE.Texture(),
    prepare() {}, fadeTo() {}, ready() {}, setScene() {}, poke() {},
  };
  const M = createMaterials(engine, { noise: { A: new THREE.Texture(), N: new THREE.Texture() } });
  const nav = createNav(engine, canvas);
  const ctx = {
    engine, nav, audio: createAudio({ shot: true }), F: createFx(engine, M), M, tier: engine.tier,
    labels: { add: () => ({ set() {}, show() {} }), setSight() {}, clear() {} },
    hud: { veil() {}, setRealm() {}, title() {}, toast() {} }, once: (_, fn) => fn(),
    api: { x: { meta: async () => ({ figures: {} }), overlay: async () => ({ scopes: {} }) },
      events: async () => [], personas: async () => [{ persona: 'thoth', display_name: 'Thoth' }], temple: async () => null },
    chat: { open: id => chats.push(id) },
  };
  ctx.K = createKit(engine, M, ctx.F);
  return { ctx, chats, writes };
}

test('Thoth’s temple loads his actual figure, moving beak, headdress and linen', { skip: !JSDOM }, async t => {
  const { ctx } = fixture(t, TIERS.low);
  const { expect } = await import('../web/js/world/temples/living.js');
  const { whoComes } = await import('../web/js/core/local.js');
  ctx.api.x.meta = async () => ({ figures: { thoth: { open: 'public' }, celina: { open: 'public' } } });
  assert.deepEqual(await whoComes(ctx), ['celina']);
  const gl = { getExtension: () => ({}), getParameter: () => 8192 };
  ctx.engine.renderer.getContext = () => gl;
  const received = new Set();
  Object.assign(globalThis, {
    self: window, ProgressEvent: window.ProgressEvent,
    createImageBitmap: async () => ({ width: 512, height: 512, close() {} }),
    fetch: async url => {
      const name = /^\/x\/figures\/thoth\/([\w.-]+)$/.exec(url)?.[1];
      assert.ok(name, url);
      received.add(name);
      return new Response(readFileSync(new URL('../packs/companions/personas/thoth/figure/' + name, import.meta.url)));
    },
  });
  t.after(() => { delete globalThis.createImageBitmap; delete globalThis.self; });
  const arrival = expect(ctx, ctx.engine, 'thoth');
  const pre = await arrival.pre;
  assert.ok(pre);
  t.after(() => pre.release());
  pre.opened();
  const { figure, motion, alive } = await pre.parsed;
  assert.equal(received.size, 10);
  assert.ok(motion.animations.length);
  assert.ok(figure.scene.getObjectByName('ornament_nemes_lapis'));
  assert.ok(figure.scene.getObjectByName('ornament_moon_gold'));
  assert.ok(alive.manner.jaw);
  assert.equal(alive.wears, 'linen');
});

for (const tier of [TIERS.low, TIERS.high]) test(`${tier.name}: Celina’s temple leads to all eighteen palace rooms`, { skip: !JSDOM }, async t => {
  const { ctx } = fixture(t, tier), { engine, nav } = ctx;
  const card = readCard(JSON.parse(readFileSync(new URL('../packs/companions/personas/celina/temple.json', import.meta.url))));
  const p = listed({ local: false }).find(p => p.route === '#/' + card.doors[0].to);
  assert.equal(p.id, 'celina');
  const { build } = await p.load();
  const room = await build(ctx, {});
  t.after(() => { room.dispose(); disposeTree(room.scene); });
  const { place, spawn } = room;
  assert.equal(place.half, 'approach');
  assert.equal(place.halves.length, 18);
  assert.deepEqual(roomsListed({ local: false }).filter(r => r.house === 'place:celina').map(r => placeRoute(r.route).sub), place.halves);
  nav.setWorld({ walk: room.walk, interactables: room.touchable });
  nav.place(spawn.pos, spawn.yaw, spawn.pitch, spawn.y);
  await room.afterPlace();
  for (const half of place.halves) {
    if (place.half !== half) await room.onRoute(half);
    assert.equal(place.half, half);
    assert.equal(room.lives, 'celina');
    assert.ok(place.built().length <= 3);
    room.update(1, 1 / 60, engine.camera);
    for (const view of room.scene.userData.views || []) {
      assert.ok(readFileSync(new URL('../web/assets/palace/' + view.name + '.webp', import.meta.url)).length);
    }
  }
});

for (const tier of [TIERS.low, TIERS.high]) test(`${tier.name}: Court of Measures and temple access`, { skip: !JSDOM }, async t => {
  const { ctx } = fixture(t, tier), { engine } = ctx;
  const { ownedBy } = await import('../web/js/world/places/own.js');
  const { stage } = await import('../web/js/world/temples/land-moon.js');
  const { raise, M } = await import('../web/js/world/temples/plan-court.js');
  const { chapelList } = await import('../web/js/world/temples/keep.js');
  const card = readCard(JSON.parse(readFileSync(new URL('../packs/companions/personas/thoth/temple.json', import.meta.url))));
  const resources = new Set();
  ownedBy(engine, ctx, resources);
  const st = stage(engine), rooms = ['library', 'observatory', 'arches'].map(motif => ({ id: motif, motif }));
  if (tier.detail) rooms[1].altar_stone = { id: 1, value: { stage: 'ore', value: 0.15 } };
  const data = { rooms, avatar: {}, quarry: [], reliquary: [], kept: () => false };
  const T = {
    ctx, engine, card, data, defs: chapelList(data), st, S: st.S, K: st.K, FX: st.F, q: tier.detail,
    name: 'Thoth', persona: 'thoth', hue: 0.49, primary: new THREE.Color(), light: new THREE.Color(),
    scene: st.scene, building: new THREE.Group(), kept: new THREE.Group(), label() {}, touch() {},
    colliders: [], grounds: [], occluders: [], pois: [], triggers: [], chapels: [], stones: [], stoneAt: new Map(),
    updaters: [], disposers: [], warm: [], wallSlots: [], plinthSlots: [],
  };
  st.scene.add(T.building, T.kept);
  t.after(() => {
    T.disposers.forEach(f => f());
    resources.forEach(o => o.dispose());
    ownedBy(engine, ctx, null);
    disposeTree(st.scene);
  });
  const plan = raise(T), ground = groundOf(T.grounds);
  st.scene.updateMatrixWorld(true);
  await t.test('rings surround the altar, not the doorway', () => {
    const rings = T.building.getObjectsByProperty('type', 'Group').find(g => g.userData.armillary === true);
    const centre = rings.getWorldPosition(new THREE.Vector3());
    const altar = T.chapels.find(c => c.id === 'observatory').focus.look;
    assert.ok(Math.hypot(centre.x - altar[0], centre.z - altar[2]) < 1e-5);
    assert.ok(centre.y - 0.95 * rings.scale.y > M.FL + 0.16 + 1.15);
    if (rooms[1].altar_stone) assert.ok(centre.distanceTo(T.stoneAt.get('1').pos) < 1e-5);
  });
  await t.test('rear corners and partitions keep walkers on the floor', () => {
    for (const sign of [-1, 1]) {
      for (const z of [M.NORTH + 0.65, -M.IZ - 2, -M.IZ - 0.2, 0]) {
        const p = { x: sign * (M.WALL - 1.5), z };
        for (let i = 0; i < 30; i++) {
          p.x += sign * 0.1;
          resolve(p, T.colliders);
          assert.ok(Math.abs(p.x) < M.WALL && ground(p.x, p.z) >= M.FL, JSON.stringify(p));
        }
      }
    }
    for (const { mouth } of T.chapels) {
      for (const dz of [0.5, 0, -0.5]) {
        const [x, z] = toWorld(0, dz, mouth);
        assert.equal(resolve({ x, z }, T.colliders), false);
        assert.ok(ground(x, z) >= M.FL);
      }
    }
  });
  await t.test('each visible stair and the landing match the walking height', () => {
    const ray = new THREE.Raycaster(), meshes = T.building.getObjectsByProperty('isMesh', true);
    for (let z = plan.stepsEnd + 0.075; z > M.FRONT; z -= 0.05) {
      ray.set(new THREE.Vector3(0, M.FL + 0.5, z), new THREE.Vector3(0, -1, 0));
      const y = ray.intersectObjects(meshes, false)[0]?.point.y ?? 0;
      assert.ok(Math.abs(y - ground(0, z)) < 0.001, `z=${z}: drew ${y}, walked at ${ground(0, z)}`);
    }
  });
});

for (const tier of [TIERS.low, TIERS.high]) test(`${tier.name}: sail to the Sphinx, visit every chamber and keep a third idea`, { skip: !JSDOM }, async t => {
  const { ctx, chats, writes } = fixture(t, tier), { engine, nav } = ctx;
  const { build } = await placeById('thoth').load();
  const { readLion } = await import('../web/js/world/places/thoth/lion.js');
  const meshes = await readLion('near');
  assert.equal(meshes.length, 3);
  meshes.forEach(m => m.dispose());
  const room = await build(ctx, {});
  t.after(() => { room.dispose(); disposeTree(room.scene); });
  const { place, vessel, spawn } = room;
  assert.deepEqual(place.halves, halves);
  assert.equal(room.lives, 'thoth');
  assert.ok(room.walk.stand(-2.1, 90.4, 0.45));
  nav.setWorld({ walk: room.walk, interactables: room.touchable });
  nav.place(spawn.pos, spawn.yaw, spawn.pitch, spawn.y);
  await room.afterPlace();
  let time = 0;
  function advance() {
    time += 1 / 20;
    nav.update(time, 1 / 20);
    room.update(time, 1 / 20, engine.camera);
  }
  const open = id => room.touchable().find(o => o.userData.interact.id === id).userData.interact.open();
  open('scribe');
  assert.deepEqual(chats, ['thoth']);
  window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'b' }));
  const sphinx = [...document.querySelectorAll('.fy-card.on .fy-way')].find(b => /Sphinx/.test(b.textContent));
  assert.ok(sphinx);
  sphinx.click();
  let sailed = false;
  for (let i = 0; i < 3600; i++) {
    advance();
    sailed ||= vessel.away;
    if (place.crossing || i % 20 === 0) await tick();
    if (sailed && !vessel.away && !place.crossing) break;
  }
  assert.ok(sailed);
  assert.equal(place.half, 'shore');
  assert.equal(vessel.parked, 'sphinx');
  assert.equal(engine.around, null);
  for (const half of ['stars', 'twelve', 'hall', 'union']) {
    await room.onRoute(half);
    advance();
    assert.equal(place.half, half);
    assert.ok(place.built().length <= 3);
    if (half === 'hall') {
      assert.equal(room.lives, 'thoth');
      assert.ok(room.walk.stand(-1.65, 0.15, 0));
    }
    if (half === 'stars') {
      const { sky } = place.free(half);
      assert.equal(sky.list.all, 9096);
      assert.equal(sky.list.n, tier.detail ? 9096 : sky.list.five);
      open('wheel');
      assert.ok(sky.card.isOpen);
      sky.card.close();
    }
    if (half === 'twelve') {
      open('word');
      assert.ok(place.free(half).hall.card.isOpen);
      place.free(half).hall.card.close();
    }
  }
  // The narrow bridge beyond the basin must be clear in both directions.
  const y = place.spawn.y, bridge = [0, 10.6, y], centre = [0, 1.5, y];
  assert.equal(room.walk.clear(bridge, centre), y);
  assert.equal(room.walk.clear(centre, bridge), y);
  assert.ok(!room.touchable().some(o => o.userData.interact.id === 'union-seat'));
  for (const [x, z] of [centre, [0, 27.4]]) {
    nav.walkTo([x, z, y], { run: true });
    for (let i = 0; i < 300 && Math.hypot(nav.state.x - x, nav.state.z - z) > 0.4; i++) advance();
    assert.ok(Math.hypot(nav.state.x - x, nav.state.z - z) <= 0.4, `walk to ${z} stopped at ${nav.state.z}`);
  }
  await open('union-rite');
  document.querySelector('dialog').close();
  assert.equal(writes.length, 0);
  await open('union-rite');
  document.querySelectorAll('dialog textarea').forEach((field, i) => { field.value = ['Sound', 'Distance'][i]; });
  document.querySelector('dialog .st-nav .quiet').click();
  await tick();
  document.querySelector('dialog textarea').value = 'An echo measures distance.';
  document.querySelector('dialog [type=submit]').click();
  await tick();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].melt, []);
  document.querySelector('dialog').close();
  for (let i = 0; i < 120; i++) advance();
  assert.ok(room.union.now.one > 0.9);
  await room.onRoute('river');
  assert.equal(place.half, 'river');
});
