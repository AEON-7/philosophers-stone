import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../../web/vendor/three/three.module.js';
import { createPlayer } from '../../web/js/core/player.js';
import { manuals } from '../../web/js/world/places/musichall/manuals.js';
import { createPianist } from '../../web/js/world/places/musichall/pianist.js';

function context() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  const renderer = {
    debug: {}, shadowMap: {}, properties: { get: () => ({}) }, state: { pixelStorei() {} },
    getContext: () => ({ getExtension: () => true, getParameter: () => 8192 }),
    getRenderTarget() {}, setRenderTarget() {}, render() {}, initTexture() {}, compileAsync: async () => {},
  };
  const engine = { renderer, camera, scene, poke() {}, tier: { name: 'low' } };
  const listeners = {};
  const nav = { mode: 'pilgrim', on(type, fn) { listeners[type] = fn; },
    state: { mode: 'pilgrim', moving: true, x: 6, z: 4, y: 2.65, foot: 1, yaw: .3 } };
  return { engine, nav, listeners, hud: { ui: { ls: new Map() } }, query: new URLSearchParams(),
    once: async () => ({ figures: { thoth: { open: 'public' }, celina: { open: 'public' }, einstein: { open: 'public' } } }) };
}

test('changing the selection discards stale rigs and never displays a temporary mannequin', async () => {
  const ctx = context();
  let finish, freed = 0;
  const player = createPlayer(ctx, () => new Promise(done => { finish = done; }));
  const pending = player.wear('thoth');
  player.beforeDraw(ctx.engine.scene, 0, .03);
  assert.equal(ctx.engine.scene.getObjectByName('First-person walker'), undefined);
  player.afterDraw();
  await player.wear('off');
  finish({ dispose: () => freed++ });
  await pending;
  assert.equal(freed, 1);
  assert.equal(player.avatar, null);
  assert.equal(player.loading, false);
});

// Sample the actual skin on the terminal bone; the last joint in these files
// is a knuckle, not the end of the finger. Average across the tip's surface.
function fingertip(skin, bone, con) {
  const { skinIndex } = skin.geometry.attributes, vertices = [];
  const end = con.worldToLocal(bone.getWorldPosition(new T.Vector3()));
  for (let i = 0; i < skinIndex.count; i++) {
    if (skin.skeleton.bones[skinIndex.getX(i)] !== bone) continue;
    vertices.push(con.worldToLocal(skin.localToWorld(skin.getVertexPosition(i, new T.Vector3()))));
  }
  assert.ok(vertices.length >= 6);
  return vertices.sort((a, b) => b.distanceToSquared(end) - a.distanceToSquared(end)).slice(0, 6)
    .reduce((sum, p) => sum.add(p), new T.Vector3()).multiplyScalar(1 / 6);
}

// Real public files, including look, outfit, hair and motions. Only the GPU
// calls, bitmap decoding and the transport are stand-ins.
test('same clothed figure walks, plays and appears in film; only eyes view hides the head', async t => {
  const ctx = context(), { engine } = ctx, dt = 1 / 60;
  const replace = (key, value) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
  };
  replace('self', globalThis);
  replace('requestAnimationFrame', fn => setImmediate(fn));
  replace('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  replace('fetch', async url => {
    const match = /^\/x\/figures\/(thoth|celina|einstein)\/([\w.-]+)$/.exec(url);
    if (!match) return new Response(null, { status: 404 });
    const file = new URL(`../../packs/companions/personas/${match[1]}/figure/${match[2]}`, import.meta.url);
    return new Response(await readFile(file));
  });
  const player = engine.player = createPlayer(ctx);
  const con = new T.Group();
  con.rotation.y = 1.2; con.position.set(2, .65, -1); engine.scene.add(con);
  const man = manuals({ L: { get: () => new T.MeshStandardMaterial() } }, con, 0);
  const piano = createPianist(engine, con, man);
  t.after(() => { piano.dispose(); player.wear('off'); });
  for (const id of ['einstein', 'thoth', 'celina']) {
    await player.wear(id);
    const rig = player.avatar?.object;
    assert.ok(rig, `missing ${id} model`);
    const skin = rig.getObjectByName('skin_body');
    const base = new Map();
    rig.traverse(o => { if (o.isBone && /^(wrist|finger)/.test(o.name)) base.set(o, o.quaternion.clone()); });
    function checkJoints() {
      for (const [bone, rest] of base) {
        const max = bone.name.startsWith('wrist') ? 50 : 90;
        const angle = T.MathUtils.radToDeg(rest.angleTo(bone.quaternion));
        assert.ok(angle < max, `${id} ${bone.name} bent ${angle} degrees`);
      }
    }
    function checkHands(relaxed = false) {
      // The near meshes have ~2 triangles per vertex, far meshes fewer than one.
      // Compare counts, never ask the test runner to diff whole geometry buffers.
      assert.ok(skin.geometry.index.count > 3 * skin.geometry.attributes.position.count,
        'close-ups keep full geometry on low quality');
      checkJoints();
      for (const side of ['L', 'R']) {
        const tips = [1, 2, 3, 4, 5].map(f => fingertip(skin, rig.getObjectByName(`finger${f}-3${side}`), con));
        for (let i = 1; i < tips.length; i++) {
          assert.ok(tips[i].distanceTo(tips[i - 1]) > .013, `${id} overlapping ${side} tips ${i} and ${i + 1}`);
        }
        if (relaxed) {
          const gap = (tips[1].x - tips[0].x) * (side === 'L' ? 1 : -1);
          assert.ok(gap > .018, `${id} ${side} thumb folded under index`);
        }
      }
    }
    const face = rig.getObjectByName('skin_face');
    assert.ok(face.isSkinnedMesh);
    assert.ok(rig.getObjectByName('gown_near'));
    assert.equal(!!rig.getObjectByName('ornament_nemes_gold'), id === 'thoth');
    player.seated = false;
    ctx.listeners.interact({ thing: { kind: 'person' }, point: new T.Vector3(6, 2.4, 3.6) });
    player.beforeDraw(engine.scene, 0, dt);
    assert.ok(engine.scene.getObjectByName('Player figure') === rig);
    assert.ok(!engine.scene.getObjectByName('First-person walker'));
    assert.equal(face.layers.mask, 0);
    player.afterDraw();
    player.seated = true;
    piano.live(dt, 'eyes');
    checkHands(true);
    assert.equal(face.layers.mask, 0);
    assert.ok(con.getObjectByName('Player figure') === rig);
    assert.equal(con.getObjectByName('Console performer').count, 3, 'stool only');
    man.press('lower', 34, true, .8); man.press('upper', 51, true, .8);
    for (let i = 0; i < 24; i++) { man.update(dt); piano.live(dt, 'shoulder'); }
    checkHands();
    assert.ok(face.layers.mask);
    assert.ok(rig.getObjectByName('gown_near').visible || rig.getObjectByName('gown_far')?.visible);
    for (const h of piano.hands) {
      const side = h.side === 1 ? 'L' : 'R';
      const wrist = rig.getObjectByName(`wrist${side}`);
      const actual = con.worldToLocal(wrist.getWorldPosition(new T.Vector3()));
      assert.ok(actual.distanceTo(h.wrist) < .05, `${id} wrist ${actual.distanceTo(h.wrist)} m from target`);
      for (const key of h.contacts) {
        const finger = rig.getObjectByName(`finger${key.digit + 1}-3${side}`);
        const distal = con.worldToLocal(finger.getWorldPosition(new T.Vector3()));
        const gap = fingertip(skin, finger, con).distanceTo(key.tip);
        assert.ok(gap < .01, `${id} ${side} fingertip ${gap} m from the key pad`);
        const middle = con.worldToLocal(finger.parent.getWorldPosition(new T.Vector3()));
        assert.ok(middle.z < distal.z && middle.y > distal.y, 'the finger bends toward the key');
      }
    }
    rig.traverse(o => { if (o.isBone) assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name); });
    man.letAll();
    for (const n of [29, 31, 33, 35, 36, 43, 45, 47, 48, 50]) man.press('lower', n, true, .82);
    for (let i = 0; i < 24; i++) { man.update(dt); piano.live(dt, 'eyes'); }
    assert.deepEqual(piano.hands.map(h => h.contacts.length), [5, 5]);
    checkHands();
    man.letAll();
    man.press('lower', 0, true, .8); man.press('upper', 87, true, .8);
    for (let i = 0; i < 15; i++) { man.update(dt); piano.live(dt, 'eyes'); checkJoints(); }
    man.letAll();
    for (let i = 0; i < 36; i++) { man.update(dt); piano.live(dt, 'eyes'); }
    checkHands(true);
    piano.start({ notes: [] }, .8); piano.step(.1, dt);
    assert.ok(con.getObjectByName('Player figure') === rig);
    assert.ok(face.layers.mask);
    assert.ok(piano.where().head.every(Number.isFinite));
    piano.stop();
    assert.ok(rig.parent === null);
    player.seated = false;
    player.beforeDraw(engine.scene, 2, dt);
    assert.ok(engine.scene.getObjectByName('Player figure') === rig);
    assert.equal(face.layers.mask, 0);
    player.afterDraw();
    man.letAll();
  }
});
