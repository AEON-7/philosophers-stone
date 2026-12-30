// Exercise the real room, lesson and chat stream without a GPU, microphone or model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import { THREE, TIERS } from '../../web/js/core/engine.js';
import { createAudio } from '../../web/js/core/audio.js';
import { createFx } from '../../web/js/core/fx.js';
import { createMaterials } from '../../web/js/core/materials.js';
import { ownedBy } from '../../web/js/world/places/own.js';
import { createBoard } from '../../web/js/ui/board.js';
import { createChat } from '../../web/js/ui/chat.js';
import { buildRoom } from '../../web/js/world/places/einstein/room.js';
import { parseChart, parseForm } from '../../web/js/world/places/einstein/display-lines.js';

test('supported forms and charts are bounded, and unsupported shapes are not substituted', () => {
  for (const kind of ['bulb', 'julia', 'menger', 'plant']) assert.equal(parseForm([kind]).form.kind, kind);
  assert.equal(parseForm(['bulb n 999']).form.set.n, 12);
  assert.equal(parseForm(['attractor']).form, null);
  assert.equal(parseChart(['line Empty', 'columns x | y']).chart, null);
});

let JSDOM;
try { ({ JSDOM } = createRequire(import.meta.url)('jsdom')); } catch { /* optional */ }
test('office chat → chalk strokes, adjustable 3D form and data frame → leave the study', { skip: !JSDOM }, async t => {
  const { window } = new JSDOM('<main id="hud"></main><canvas></canvas>', {
    url: 'http://localhost/#/house/einstein/room', pretendToBeVisual: true,
  });
  t.after(() => window.close());
  const { document, location, localStorage, sessionStorage, Node } = window;
  Object.assign(globalThis, {
    window, document, location, localStorage, sessionStorage, Node, innerWidth: 1200, innerHeight: 800,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}, matchMedia: () => ({ matches: false }),
    ResizeObserver: class { observe() {} disconnect() {} },
  });
  const image = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({
    createImageData: image, getImageData: (x, y, w, h) => image(w, h), measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (o, k) => o[k] ?? (() => {}) });
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 1000);
  const engine = {
    camera, tier: TIERS.low, renderWidth: 1200, renderHeight: 800,
    renderer: {
      domElement: document.querySelector('canvas'), shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 },
      getRenderTarget() {}, setRenderTarget() {}, render() {}, clear() {}, setClearColor() {},
      getClearAlpha: () => 1, getClearColor: c => c.set(0), getDrawingBufferSize: v => v.set(1200, 800),
    },
    envFromScene: () => new THREE.Texture(), captureEnv: () => new THREE.Texture(),
  };
  const answer = [
    'Watch how the square grows.', '```board', 'title Squares', 'math y = x^2', 'plot x^2 from -2 to 2', '```',
    '```form', 'menger step 3 cut 0.4', '```', '```chart', 'line Squares', 'source Calculated',
    'columns x | y', 'row 1 | 1', 'row 2 | 4', '```',
  ].join('\n');
  let sent, saved;
  const api = {
    x: {
      meta: async () => ({ can_chat: true, switches: { study: true } }),
      study: async () => ({ rev: '0', pages: [] }),
      studyDo: async body => { saved = body; return { page: { id: 'sample', rev: 1 } }; },
    },
    personas: async () => [{ persona: 'einstein', display_name: 'Einstein' }],
    chatStatus: async () => ({ enabled: true }), voicePersona: async () => ({}),
    chat: {
      create: async () => ({ session_id: 'demo' }),
      async send(p, sid, text, { onEvent }) {
        sent = text;
        onEvent('typing', {});
        for (let i = 0; i < answer.length; i += 3) onEvent('delta', { text: answer.slice(i, i + 3) });
        onEvent('done', { content: answer, outcome: 'completed', streamed: true });
      },
    },
  };
  const ctx = { engine, api, once: (_, fn) => fn(), audio: createAudio({ shot: true }), nav: { state: {}, on() {} } };
  ctx.M = createMaterials(engine, { noise: { A: new THREE.Texture(), N: new THREE.Texture() } });
  ctx.F = createFx(engine, ctx.M);
  ownedBy(engine, ctx, new Set());
  ctx.chat = createChat(ctx);
  ctx.board = createBoard(ctx);
  const room = await buildRoom(engine, { q: 0, ctx });
  t.after(() => ctx.chat.close());
  for (const id of ['board', 'forms', 'picture']) assert.equal(typeof room.stops.find(s => s.id === id)?.data.card, 'function', id);
  const { forms, study } = room.shows;
  await study.first;
  const place = { id: 'einstein', half: 'room' };
  window.__empyrean = { realms: { current: { place } } };
  camera.position.set(...room.spawn.at);
  room.update(0, 0.05, camera);
  await ctx.chat.open('einstein');
  await tick();
  assert.equal(ctx.board.state.pages.length, 0);
  assert.equal(ctx.chat.noteFor('plato'), '');
  await ctx.chat.say('Graph a square, show a Menger sponge and chart the results.');
  assert.match(sent, /A blackboard stands/);
  assert.match(sent, /```form/);
  assert.match(sent, /```chart/);
  for (let i = 1; i <= 8; i++) room.update(i / 10, 0.1, camera);
  await tick();
  ctx.board.finish();
  const page = ctx.board.state.pages[ctx.board.state.open];
  assert.ok(page.lines.includes('math y = x^2'));
  assert.ok(page.done.some(a => a.strokes.length));
  assert.equal(forms.form.kind, 'menger');
  assert.equal(forms.form.set.cut, 0.4);
  const focus = room.stops.find(s => s.id === 'forms').focus;
  camera.position.set(...focus.pos);
  camera.lookAt(...focus.look);
  camera.updateMatrixWorld();
  forms.set('cut', 0.65);
  forms.spin(0.3, 0.1);
  room.update(1, 0.1, camera);
  assert.equal(forms.now.cut, 0.65);
  assert.ok(forms.stats.made > 0);
  assert.equal(study.state.pieces[study.state.open].chart.source, 'Calculated');
  assert.equal(study.state.pieces[study.state.open].chart.rows.length, 2);
  assert.equal(saved, undefined);
  await ctx.board.keep();
  assert.equal(saved.do, 'page.put');
  assert.deepEqual(saved.lines, page.lines);
  assert.ok(!JSON.stringify(saved).includes('Watch how'));
  place.half = 'square';
  assert.equal(ctx.chat.noteFor('einstein'), '');
  assert.equal(ctx.board.writes('einstein'), false);
  place.half = 'room';
  assert.match(ctx.chat.noteFor('einstein'), /menger/i);
  room.dispose();
  assert.equal(ctx.chat.noteFor('einstein'), '');
  assert.equal(ctx.chat.listens('einstein'), false);
});
