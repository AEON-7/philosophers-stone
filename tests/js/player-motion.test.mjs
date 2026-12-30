import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../web/vendor/three/three.module.js';
import { makeSpace, CLEARANCE } from '../../web/js/figure/spacing.js';
import { Living, softRegion } from '../../web/js/figure/living/living.js';
import { createPlayer, readHand, touchable } from '../../web/js/core/player.js';
import { lessonIntent, lessonLines } from '../../web/js/lib/board-talk.js';

test('two moving bodies pass on opposite sides even at low frame rates', () => {
  for (const fps of [10, 30, 60, 120]) {
    const a = { state: { x: -2, y: 0, z: 0 } }, b = { state: { x: 2, y: 0, z: 0 } };
    for (let i = 0; i < fps * 4; i++) for (const f of [a, b]) {
      const s = f.state;
      Object.assign(s, { timer: i / fps, lx: s.x, lz: s.z });
      s.x += (f === a ? 1 : -1) / fps;
      makeSpace(s, [f === a ? b : a], null, 1 / fps);
      assert.ok(Math.hypot(a.state.x - b.state.x, a.state.z - b.state.z) >= CLEARANCE - 1e-6);
    }
    assert.ok(a.state.x > 1 && b.state.x < -1 && a.state.z * b.state.z < 0);
  }
});

test('narrow crossing stops, asks for room and acknowledges contact only once; floors are separate', () => {
  let looked = 0, yielded = 0;
  const other = { state: { x: .83, y: 0, z: 0, mode: 'idle' }, lookAt() { looked++; }, sidestep() { yielded++; } };
  const s = { lx: 0, lz: 0, x: .06, y: 0, z: 0, timer: 2 };
  const wall = { free: () => false };
  makeSpace(s, [other], wall, .05);
  assert.equal(s.x, 0); assert.equal(s.z, 0);
  assert.ok(s.bump.until > 2 && yielded > 0);
  s.x = .06; s.timer += .05;
  makeSpace(s, [other], wall, .05);
  assert.equal(looked, 1);
  other.state.y = 3; s.x = .06;
  makeSpace(s, [other], wall, .05);
  assert.equal(s.x, .06);
});

test('secondary motion responds to acceleration, settles and respects tighter mesh limits', () => {
  const soft = ['chest.L', 'seat.R', 'thigh_i.L', 'arm.R', 'calf.L', 'belly'].map(name =>
    softRegion({ name, bone: 0, at: [0, 0, 0], most_mm: 10, hz: 6, damp: .44 }));
  assert.deepEqual(soft.map(s => s.most_mm), [7, 6, 4, 3, 3, 4]);
  assert.equal(softRegion({ name: 'chest', most_mm: .01 }).most_mm, .01);
  const rig = { soft, joints() {}, on: { soft: 1, contact: 1, breath: 1 }, j: { breath: { per_min: 12, per_min_busy: 20, deeper_busy: 1 } },
    busy: 0, phase: 0, time: 0, cost: 0, uniforms: { bpSoft: { value: soft.map(() => new T.Vector3()) }, bpBreath: { value: new T.Vector2() }, bpContact: {} } };
  const m = new T.Matrix4().elements;
  function step(x) { m[12] = x; Living.prototype.step.call(rig, 1 / 60, m); }
  step(0); step(0); step(.05);
  assert.ok(soft.every(s => s.peak > 0 && s.peak <= s.most_mm / 1000));
  for (let i = 0; i < 40; i++) step(.05);
  assert.ok(soft.every(s => Math.hypot(...s.moved) < .00001));
  step(8);
  assert.ok(soft.every(s => Math.hypot(...s.moved) === 0));
});

test('lesson fallback preserves expressions and respects ordinary speech and opt-out', () => {
  assert.equal(lessonIntent('Explain the derivative of x²'), 'new');
  assert.equal(lessonIntent('Explain gravity in words only'), 'off');
  assert.equal(lessonIntent('How are you?'), '');
  assert.deepEqual(lessonLines('Thus y = 2 x + 3.'), ['math y = 2 x + 3']);
  assert.deepEqual(lessonLines('We have x = 2 + 3 = 5.'), ['math x = 2 + 3 = 5']);
});

test('walker changes appearance locally, reaches for things but not travel, and releases each scene', () => {
  const events = {}, saved = new Map(), scene = new T.Scene();
  const engine = { renderer: {}, scene, poke() {}, tier: { name: 'high' }, camera: new T.PerspectiveCamera() };
  const nav = { mode: 'pilgrim', state: { mode: 'pilgrim', x: 0, z: 0, foot: 0, yaw: 0, y: 1.65 }, on(k, fn) { events[k] = fn; } };
  const player = createPlayer({ engine, nav, hud: { ui: { ls: saved } } });
  const draw = (dt = .01, frame) => {
    player.beforeDraw(scene, 0, dt, frame);
    const mesh = scene.getObjectByName('First-person walker');
    assert.ok(mesh.count <= mesh.instanceMatrix.count);
    const result = [...mesh.instanceMatrix.array.slice(0, mesh.count * 16)];
    assert.ok(result.every(Number.isFinite));
    player.afterDraw(); assert.equal(scene.children.length, 0);
    return result;
  };
  player.wear('custom');
  assert.deepEqual([...saved.values()], ['custom']);
  const rest = draw(), point = new T.Vector3(.2, 1.4, -.67);
  for (const thing of [{ kind: 'gate' }, { go: '#/hall' }, { kind: 'place' }, { kind: 'portal' }]) {
    assert.equal(touchable(thing), false);
    events.interact({ thing, point }); assert.deepEqual(draw(), rest);
  }
  for (const kind of ['persona', 'sculpture']) {
    events.interact({ thing: { kind }, point });
    const reached = draw(.34);
    assert.notDeepEqual(reached, rest);
    events.ground(); assert.deepEqual(draw(), rest);
  }
  player.wear('off'); player.beforeDraw(scene, 0, .1);
  assert.equal(scene.children.length, 0);
});

test('WebXR hands use all 25 current joint poses, dropping incomplete frames', () => {
  const source = { hand: { get: name => name } }, points = new Set();
  const frame = { getJointPose(name) { points.add(name); return { transform: { position: { x: points.size, y: 1, z: 2 } } }; } };
  const hand = readHand(frame, source, {});
  assert.equal(points.size, 25);
  assert.equal(hand.wrist.x, 1);
  assert.equal(hand.fingers[4].at(-1).x, 25);
  source.hand.get = name => name !== 'index-finger-tip' ? name : null;
  assert.equal(readHand(frame, source, {}), null);
});

test('VR select follows the walker’s world transform and session end releases input', async t => {
  const session = new EventTarget(), space = {}, rays = [];
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'navigator', before);
    else delete globalThis.navigator;
  });
  const requestSession = async (type, options) => {
    assert.equal(type, 'immersive-vr');
    assert.ok(options.optionalFeatures.includes('hand-tracking'));
    return session;
  };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { xr: { requestSession } } });
  const xr = { setReferenceSpaceType: type => assert.equal(type, 'local-floor'), setSession: s => assert.equal(s, session), getReferenceSpace: () => space };
  const engine = { renderer: { xr }, tier: { name: 'med' }, camera: new T.PerspectiveCamera() };
  const nav = { on() {}, state: { x: 3, z: 4, foot: 2, y: 3.65, yaw: Math.PI / 2, mode: 'pilgrim' },
    selectRay: (...args) => rays.push(args) };
  const player = createPlayer({ engine, nav });
  await player.enterVR();
  assert.ok(player.presenting);
  const source = { handedness: 'left', targetRaySpace: {}, hand: { get: name => name } };
  session.inputSources = [source];
  const frame = { session, getPose: () => ({ transform: { matrix: new T.Matrix4().makeTranslation(0, 1, -1).elements } }),
    getViewerPose: () => ({ transform: { position: new T.Vector3(0, 1.65, 0), orientation: new T.Quaternion() } }),
    getJointPose: () => ({ transform: { position: new T.Vector3(-.2, 1.2, -.45) } }) };
  player.beforeDraw(new T.Scene(), 0, .01, frame);
  player.afterDraw();
  const event = Object.assign(new Event('select'), { inputSource: source, frame });
  session.dispatchEvent(event);
  const [[origin, dir, hand]] = rays;
  assert.ok(origin.distanceTo(new T.Vector3(2, 3, 4)) < 1e-6);
  assert.ok(dir.distanceTo(new T.Vector3(-1, 0, 0)) < 1e-6);
  assert.equal(hand, 'left');
  session.dispatchEvent(new Event('end'));
  assert.equal(player.presenting, false);
  session.dispatchEvent(event);
  assert.equal(rays.length, 1);
});
