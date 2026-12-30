// Node with optional jsdom. Build a real low-tier hall, without a GPU, speakers or a live model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import { THREE, TIERS, disposeTree } from '../../web/js/core/engine.js';
import { createNav } from '../../web/js/core/nav.js';
import { createAudio } from '../../web/js/core/audio.js';
import { createFx } from '../../web/js/core/fx.js';
import { createMaterials } from '../../web/js/core/materials.js';
import { placeRoute, placeById, listed } from '../../web/js/world/places/index.js';
import { KEYS } from '../../web/js/world/places/musichall/plan.js';
import { toWav } from '../../web/js/music/recorder.js';
import { createPianist } from '../../web/js/world/places/musichall/pianist.js';
import { manuals } from '../../web/js/world/places/musichall/manuals.js';

test('the Music Hall is a built realm with a routed console and 88 keys', async () => {
  assert.equal(KEYS.length, 88);
  assert.equal(placeRoute('#/musichall/console').key, 'place:musichall');
  assert.ok(listed().some(p => p.id === 'musichall'));
  assert.equal(typeof (await placeById('musichall').load()).build, 'function');
});

const require = createRequire(import.meta.url);
test('seated performer reaches both rows, keeps arm lengths, and prepares recorded attacks', t => {
  const con = new THREE.Group(), engine = { player: { id: 'visitor' } };
  const man = manuals({ L: { get: () => new THREE.MeshStandardMaterial() } }, con, 0);
  const player = createPianist(engine, con, man);
  t.after(() => { player.dispose(); disposeTree(con); });
  const dt = 1 / 60;
  const settle = () => {
    for (let i = 0; i < 22; i++) { man.update(dt); player.live(dt, 'shoulder'); }
    for (const h of player.hands) {
      assert.ok(Math.abs(h.elbow.distanceTo(h.shoulder) - .328) < 1e-5);
      assert.ok(Math.abs(h.elbow.distanceTo(h.wrist) - .31) < 1e-5);
      for (const c of h.contacts) assert.ok(c.gap < .001, `${c.row} ${c.k}: missed by ${c.gap}`);
    }
    const mesh = con.getObjectByName('Console performer');
    assert.ok(mesh.count > 90 && mesh.count <= mesh.instanceMatrix.count);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  };
  for (const row of ['lower', 'upper']) {
    for (const k of [0, 1, 39, 40, 64, 87]) {
      man.still();
      const up = man.tip(row, k).y;
      man.press(row, k, true, .85);
      settle();
      assert.equal(player.hands.flatMap(h => h.contacts).length, 1);
      assert.ok(up - man.tip(row, k).y > .004);
    }
    for (const chord of [[39, 43, 46], [40, 44, 47], [39, 43, 46, 51]]) {
      man.still();
      for (const k of chord) man.press(row, k, true);
      settle();
      assert.equal(player.hands.flatMap(h => h.contacts).length, chord.length);
    }
  }
  man.still();
  player.start({ notes: [{ note: 21, part: 'drums', at: 0 }, { note: 44, row: 'ring', at: 0 }, { note: 108, at: .4 }] }, 0);
  for (let i = 0; i < 24; i++) player.step(i * dt, dt);
  assert.equal(man.pressed.size, 0, 'preparation does not sound notes');
  assert.ok(player.hands[1].wrist.x < -.38);
  man.press('upper', 87, true);
  player.step(.4, dt);
  assert.ok(player.hands[1].contacts[0].gap < .002);
  assert.ok(player.where().head.every(Number.isFinite));
  man.letAll(); player.step(.5, dt);
  assert.equal(player.hands.flatMap(h => h.contacts).length, 0);
  player.stop();
  assert.equal(player.where(), null);
  engine.player.id = 'off';
  player.live(dt, 'eyes');
  assert.equal(player.visible, false);
});

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch { /* no DOM installed */ }
test('console → studio → console → standing, without changing a saved patch', { skip: !JSDOM }, async t => {
  const { window } = new JSDOM('<body><main id="hud"></main><canvas></canvas>', { url: 'http://localhost/#/musichall' });
  t.after(() => window.close());
  const { document, localStorage, location, Node } = window;
  Object.assign(globalThis, {
    window, document, localStorage, location, Node, innerWidth: 1200, innerHeight: 800,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    matchMedia: () => ({ matches: true }), ResizeObserver: class { observe() {} disconnect() {} },
  });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.HTMLCanvasElement.prototype.toDataURL = () => 'data:,';
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (o, k) => o[k] ?? (() => {}) });
  const canvas = document.querySelector('canvas');
  const engine = {
    tier: TIERS.low, camera: new THREE.PerspectiveCamera(60, 1, 0.1, 1000),
    renderer: { domElement: canvas, shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 }, getRenderTarget() {}, setRenderTarget() {}, render() {} },
    envFromScene: () => new THREE.Texture(), captureEnv: () => new THREE.Texture(),
  };
  const M = createMaterials(engine, { noise: { A: new THREE.Texture(), N: new THREE.Texture() } });
  const ctx = {
    engine, nav: createNav(engine, canvas), audio: createAudio({ shot: true }), F: createFx(engine, M), M,
    labels: { add() {}, setSight() {} }, hud: {}, api: { x: { stage: {} } },
    songs: { discs: { on: () => () => {}, load: async () => {}, records: [] } },
  };
  const { build } = await placeById('musichall').load();
  const room = await build(ctx, {});
  t.after(() => { room.dispose(); disposeTree(room.scene); });
  await room.afterPlace();
  ctx.realms = { update: (t, dt) => room.update(t, dt, engine.camera) };
  let frames = 0;
  engine.player = { id: 'visitor' };
  engine.film = () => ({ draw() {
    assert.ok(play.player.visible && play.player.playback);
    frames++;
  }, end() {} });
  const { inst } = room.place.free('main');
  const angle = KEYS[0].th;
  const feet = [3.3 * Math.cos(angle), 3.3 * Math.sin(angle), 0.45];
  inst.update(1 / 30, feet);
  assert.equal(inst.under, 0);
  assert.equal(inst.played, 1);
  inst.update(1 / 30, feet);
  assert.equal(inst.played, 1, 'a held floor key should not retrigger');
  const seat = room.interactables.find(o => o.userData.interact.id === 'console');
  assert.ok(seat);
  await seat.userData.interact.open();
  const play = ctx.songs.console;
  assert.ok(play.sitting);
  assert.equal(engine.player.seated, true);
  play.update(1 / 60);
  assert.ok(play.player.visible);
  assert.ok(document.body.classList.contains('at-the-keys'));
  const button = name => [...document.querySelectorAll('button')].find(b => b.textContent === name);
  button('Synth').click();
  for (let i = 0; i < 100 && play.busy && !document.querySelector('dialog'); i++) await tick();
  assert.ok(document.querySelector('dialog .mi'), document.querySelector('.mb-line')?.textContent);
  for (const name of ['Pattern', 'Controllers', 'Takes', 'Shape']) {
    button(name).click();
    assert.equal(document.querySelector('.mi-tab[aria-selected="true"]').textContent, name);
  }
  button('Step away').click();
  await tick();
  assert.equal(play.busy, null);
  assert.equal(document.querySelector('dialog'), null);
  const samples = new Int16Array(4800);
  await play.show({
    title: 'Test', bpm: 100, seconds: 0.1, wav: toWav(samples, samples, 48000),
    sounds: { keys: 'Test piano' }, id: 'take', made: new Date().toISOString(),
    notes: [{ note: 60, at: 0, dur: 0.1, vel: 0.8, part: 'keys' }],
  });
  assert.ok(play.card.el.textContent.includes('Test piano'));
  assert.ok(button('Keep it as a golden disc'));
  assert.ok(play.card.el.querySelector('a[download$=".mid"]'));
  await play.card.stage.still(play.card.take);
  assert.ok(frames > 0);
  assert.equal(play.player.playback, false);
  play.card.close();
  play.stand();
  assert.equal(engine.player.seated, false);
  assert.equal(play.player.visible, false);
  assert.equal(ctx.audio.floor.silent, false);
  assert.equal(document.querySelector('.music-keybed'), null);
  assert.equal(localStorage.getItem('stone-instrument'), null);
});
