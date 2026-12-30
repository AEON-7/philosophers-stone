// Exercise the real room, lesson and chat stream without a GPU, microphone or model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import { THREE, TIERS } from '../../web/js/core/engine.js';
import { createNav } from '../../web/js/core/nav.js';
import { collect, createSense, readView } from '../../web/js/alive/sense.js';
import { formLesson } from '../../web/js/lib/board-talk.js';
import { createAudio } from '../../web/js/core/audio.js';
import { createFx } from '../../web/js/core/fx.js';
import { createMaterials } from '../../web/js/core/materials.js';
import { ownedBy } from '../../web/js/world/places/own.js';
import { createBoard } from '../../web/js/ui/board.js';
import { createChat } from '../../web/js/ui/chat.js';
import { buildRoom } from '../../web/js/world/places/einstein/room.js';
import { SPOTS } from '../../web/js/world/places/einstein/spots.js';
import { atTheBoard, PATIENCE } from '../../web/js/world/places/einstein/writing.js';
import { besideSpot, inDoor } from '../../web/js/figure/spots.js';
import { createWalkPlanner, feetGround, spotPlaces } from '../../web/js/figure/places.js';
import { createFigure, parseFigure } from '../../web/js/figure/figure.js';
import { parseChart, parseForm } from '../../web/js/world/places/einstein/display-lines.js';

test('supported forms and charts are bounded, and unsupported shapes are not substituted', () => {
  for (const kind of ['bulb', 'julia', 'menger', 'plant']) assert.equal(parseForm([kind]).form.kind, kind);
  assert.equal(parseForm(['bulb n 999']).form.set.n, 12);
  assert.equal(parseForm(['attractor']).form, null);
  assert.equal(parseChart(['line Empty', 'columns x | y']).chart, null);
});

test('corner table lessons reflect the displayed family, not a nearby violin or a generic table', () => {
  for (const kind of ['bulb', 'julia', 'menger', 'plant']) {
    const { form } = parseForm([kind]);
    for (const q of ['What’s on the table in the corner?', 'Explain the Table of Forms.', 'Tell me about that corner table.']) {
      const chalk = formLesson(q, form);
      assert.ok(chalk.some(l => l.startsWith('math ')));
      assert.doesNotMatch(chalk.join(' '), /undefined|NaN/);
    }
    assert.ok(formLesson('What is this?', form, 'forms'));
    assert.equal(formLesson('What is this?', form, 'violin'), null);
    assert.equal(formLesson('What’s on the table?', form, 'violin'), null);
    assert.equal(formLesson('What’s on the table in the corner? Words only.', form), null);
    assert.equal(formLesson('What is on the desk?', form), null);
    assert.equal(formLesson('Describe the periodic table.', form), null);
  }
});

test('a blocked approach releases the chalk after the original timeout', () => {
  const scene = new THREE.Scene(), surface = { nib() {}, stick: { visible: true } };
  const figure = {
    state: { x: 0, z: 0, yaw: 0 }, errand: () => ({ state: 'going' }),
    hold() {}, work() {}, watch() {},
  };
  const writer = atTheBoard({ scene, surface, live: { figure } });
  for (let i = 0; i < PATIENCE * 10; i++) {
    assert.equal(surface.hold(), true);
    writer.update(0.1);
  }
  writer.update(0.01);
  assert.equal(surface.hold(), false);
  writer.dispose();
  assert.equal(surface.hold, null);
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
  let sent, saved, initial;
  const api = {
    x: {
      meta: async () => ({ can_chat: true, caller: 'here', switches: { study: true, companions: true }, alive: { line: ['einstein'] } }),
      study: async () => ({ rev: '0', pages: [] }),
      studyDo: async body => { saved = body; return { page: { id: 'sample', rev: 1 } }; },
    },
    personas: async () => [{ persona: 'einstein', display_name: 'Einstein' }],
    chatStatus: async () => ({ enabled: true }), voicePersona: async () => ({}),
    chat: {
      create: async () => ({ session_id: 'demo' }),
      async send(p, sid, text, { onEvent, here }) {
        assert.equal(here.place, 'house:einstein');
        assert.equal(here.half, 'room');
        assert.equal(here.can.board, true);
        initial = here.form;
        sent = text;
        onEvent('here', { text: 'WHERE YOU ARE: Einstein’s office' });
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
  // A companion joining the visitor must have a clear route from the board,
  // without standing in the doorway or cutting through furniture.
  const [x, z] = room.spawn.at, [lx, , lz] = room.spawn.look;
  const doors = room.doors.map(d => ({ x: d.at[0], y: d.at[1], z: d.at[2], r: d.r }));
  const spot = besideSpot({ walk: room.walk, him: { x, z, y: 0, yaw: Math.atan2(x - lx, z - lz) }, doors });
  assert.ok(spot && !inDoor(doors, spot.x, spot.z, spot.y));
  const planner = createWalkPlanner(room.walk);
  const path = planner.plan(SPOTS.room.board.at, [spot.x, spot.z, spot.y]);
  assert.ok(path?.length > 1);
  for (let i = 1; i < path.length; i++) assert.ok(planner.free(path[i - 1], path[i]));
  for (const id of ['board', 'forms', 'picture']) assert.equal(typeof room.stops.find(s => s.id === id)?.data.card, 'function', id);
  const { forms, study } = room.shows;
  await study.first;
  const place = { id: 'einstein', half: 'room', halves: ['square', 'room'], stops: room.stops };
  window.__empyrean = { realms: { current: { id: 'place:einstein', place } } };
  camera.position.set(...room.spawn.at);
  room.update(0, 0.05, camera);
  await ctx.chat.open('einstein');
  await tick();
  assert.equal(ctx.board.state.pages.length, 0);
  assert.match(ctx.chat.noteFor('plato'), /You may write here yourself/);
  assert.doesNotMatch(ctx.chat.noteFor('plato'), /```form/);
  await ctx.chat.say('Graph a square, show a Menger sponge and chart the results.');
  assert.deepEqual(initial, { kind: 'bulb', set: { n: 8, twist: 0, cut: 0 }, varying: '' });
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
  const nav = createNav(engine, document.querySelector('canvas'));
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4));
  proxy.position.fromArray(focus.look);
  proxy.userData.interact = { id: 'forms', kind: 'form' };
  proxy.updateMatrixWorld();
  nav.setWorld({ interactables: () => [proxy] });
  assert.equal(readView(nav, 'Hello'), null);
  const view = readView(nav, 'What am I looking at?');
  assert.equal(view.center, 'forms');
  assert.equal(nav.focused, null);
  const sense = createSense(), realm = window.__empyrean.realms.current;
  const senseNow = (persona = 'einstein') => sense.note(collect({ realm, nav, persona, board: true, view }), 'What is that?');
  const seen = senseNow();
  assert.equal(seen.him.looks.id, 'forms');
  assert.equal(seen.form.kind, 'menger');
  assert.equal(seen.form.set.cut, 0.65);
  forms.set('cut', 0.35);
  assert.equal(senseNow().form.set.cut, 0.35);
  assert.equal(seen.form.set.cut, 0.65);
  assert.equal(senseNow('plato').form, undefined);
  assert.equal(senseNow('plato').view.center, 'forms');
  proxy.geometry.dispose();
  proxy.material.dispose();
  assert.ok(forms.stats.made > 0);
  assert.equal(study.state.pieces[study.state.open].chart.source, 'Calculated');
  assert.equal(study.state.pieces[study.state.open].chart.rows.length, 2);
  assert.equal(saved, undefined);
  await ctx.board.keep();
  assert.equal(saved.do, 'page.put');
  assert.deepEqual(saved.lines, page.lines);
  assert.ok(!JSON.stringify(saved).includes('Watch how'));

  // Exercise the group-chat path with the shipped figure, not just the page.
  Object.assign(globalThis, { self: window, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }) });
  const assets = new URL('../../packs/companions/personas/einstein/figure/', import.meta.url);
  const asset = async name => {
    const buf = await readFile(new URL(`${name}.glb`, assets));
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  };
  const { manner } = JSON.parse(await readFile(new URL('look.json', assets), 'utf8'));
  const { figure: gltf, motion } = await parseFigure({ figure: await asset('figure'), motion: await asset('motion') });
  const figure = createFigure({ gltf, motion, manner, tier: 'low', planner, ground: feetGround(room.walk),
    places: spotPlaces({ ...SPOTS.room, ...room.spots }), seed: 11 });
  await figure.prepare();
  t.after(() => figure.dispose());
  figure.stay(true);
  const resident = { figure, state: 'in', scene: room.scene };
  Object.assign(realm, { living: resident, avatar: { persona: 'einstein' } });
  room.met(resident);
  const writer = room.chalk();
  assert.ok(writer);
  const dt = 1 / 30;
  let time = 1;
  function step() {
    time += dt;
    room.update(time, dt, camera);
    figure.step(time, dt, camera, { chat: ctx.chat.isOpen });
  }
  camera.position.set(x, 1.65, z);
  Object.assign(figure.state, { x: spot.x, z: spot.z, y: spot.y });
  figure.settle();
  for (let i = 0; i < 30; i++) step();
  const before = ctx.board.state.pages.length;
  assert.equal(ctx.board.prepare('plato', 'Explain relativity'), null);
  const silent = ctx.board.prepare('einstein', 'Explain relativity without using the board');
  ctx.chat.lay('einstein', ['math a = 1']);
  silent('a = 1', true);
  step();
  assert.equal(ctx.board.state.pages.length, before);
  assert.equal(writer.state, 'off');
  const finishLesson = ctx.board.prepare('einstein', 'Explain special relativity.');
  step();
  assert.equal(writer.state, 'going', 'approach begins before the first word arrives');
  finishLesson('Mass and energy are related by \\(E = m c^2\\).');
  step();
  assert.equal(ctx.board.state.pages.length, before + 1);
  assert.ok(ctx.board.state.pages.includes(page));
  assert.deepEqual(page.lines, saved.lines);
  assert.deepEqual(ctx.board.state.pages.at(-1).lines, ['math E = m c^2']);
  const { pen, surface } = ctx.board.state;
  for (let i = 0; i < 90 && writer.state === 'off'; i++) step();
  assert.equal(writer.state, 'going');
  // A second exhibit can arrive while the teacher is crossing the room.
  study.state.queue.push({ k: 'form', persona: 'einstein', lines: ['menger step 3 cut 0.2'], after: 0 });
  step();
  await tick();
  assert.equal(forms.form.set.cut, 0.2);
  assert.equal(figure.state.errand?.id, 'slate');
  ctx.chat.close();
  assert.equal(figure.state.errand?.id, 'slate', 'closing the conversation must not cancel a room-owned lesson');
  for (let i = 0; i < 1080 && !pen.speed; i++) step();
  assert.ok(pen.speed > 0);
  const wrist = () => new THREE.Vector3().setFromMatrixPosition(figure.bones.get('wristR').matrixWorld);
  const start = wrist();
  let moved = 0;
  for (let i = 0; i < 120 && !pen.idle; i++) {
    if (pen.down) {
      assert.equal(writer.state, 'writing');
      assert.ok(figure.state.holds);
      assert.equal(surface.stick.visible, false);
      assert.ok(writer.tip.distanceTo(surface.stick.position) < 0.03);
      moved = Math.max(moved, wrist().distanceTo(start));
    }
    step();
  }
  assert.ok(moved > 0.05, 'right wrist follows the equation');
  assert.ok(pen.idle, 'the equation finishes');
  const explicit = ctx.board.prepare('einstein', 'Explain the equation');
  ctx.chat.lay('einstein', ['math F = m a']);
  explicit('Force is \\(F = m a\\).');
  step();
  assert.equal(ctx.board.state.pages.length, before + 2, 'only one page per lesson');
  ctx.board.finish();
  const guest = { state: { x: 1, z: 1, yaw: 0 }, places: [], watch() {}, hold() {}, work() {},
    errand(id) { return this.state.errand = { id, state: 'going' }; }, dropErrand() { this.state.errand = null; } };
  ctx.summon = { _of: p => p === 'celina' ? { body: { live: { figure: guest } } } : null };
  const guestLesson = ctx.board.prepare('celina', 'Please write on the board.');
  step();
  assert.equal(guest.state.errand.id, 'slate');
  guestLesson('A line is given by \\(y = 2 x + 3\\).');
  step();
  assert.equal(ctx.board.state.pages.at(-1).from.persona, 'celina');
  ctx.board.finish();
  ctx.chat.lay('plato', ['write A thought']);
  step();
  assert.equal(room.chalk(), null, 'a voice-only speaker does not borrow someone else’s hand');
  assert.equal(guest.places.length, 0);
  assert.equal(ctx.board.state.pages.at(-1).from.persona, 'plato');
  ctx.board.finish();
  room.met(null);
  resident.state = 'preparing';
  const table = ctx.board.prepare('einstein', 'What’s on the table in the corner?');
  table('A sponge made of smaller sponges.');
  const taps = pen.taps;
  for (let i = 0; i < 90; i++) step();
  assert.equal(pen.taps, taps, 'while the speaker loads, no chalk runs ahead');
  assert.equal(pen.idle, false);
  resident.state = 'in';
  room.met(resident);
  let strokes = 0;
  for (let i = 0; i < 1800 && !pen.idle; i++) {
    step();
    if (!pen.down) continue;
    strokes++;
    assert.equal(surface.stick.visible, false, `unattended chalk in ${room.chalk()?.state}`);
    assert.ok(figure.state.holds);
  }
  assert.ok(strokes > 0 && pen.idle, 'multi-line table lesson completed with the resident after a guest');
  assert.ok(ctx.board.state.pages.at(-1).lines.includes('math N_k = 20^k'));
  assert.ok(ctx.board.state.pages.at(-1).done.some(a => a.strokes.length));
  room.met(null);
  place.half = 'square';
  assert.equal(senseNow().form, undefined);
  assert.equal(ctx.board.prepare('einstein', 'Explain relativity'), null);
  assert.equal(ctx.chat.noteFor('einstein'), '');
  assert.equal(ctx.board.writes('einstein'), false);
  place.half = 'room';
  assert.match(ctx.chat.noteFor('einstein'), /menger/i);
  room.dispose();
  assert.equal(ctx.chat.noteFor('einstein'), '');
  assert.equal(ctx.chat.listens('einstein'), false);
});
