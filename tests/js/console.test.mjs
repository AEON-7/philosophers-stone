// The console of the Music Hall, without a browser (docs/MUSIC-HALL.md): the notes of a recording, the sounds, the letters, the discs, the name of a place.   node --test tests/js/console.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pair, createTaker, TAIL } from '../../web/js/music/take.js';
import { STRINGS, FIRST, REST, RAW, soundOf, about, loud } from '../../web/js/music/hall-sounds.js';
import { cleanPatch } from '../../web/js/music/patch.js';
import { createLetters } from '../../web/js/music/letters.js';
import { rowOf, KEYS } from '../../web/js/music/keyboard.js';
import { toMidiFile } from '../../web/js/music/recorder.js';
import { placeOf } from '../../web/js/music/songs.js';
import { discsOf } from '../../web/js/music/discs.js';
const R = 48000;

test('notes: what was struck a breath before the first beat belongs to it, what still sounds ends with the recording', () => {
  const l = pair([[R - 2000, 1, 60, 0.5, 'keys', 'upper'], [R + 24000, 0, 60, 0, 'keys'], [R + 24000, 1, 62, 0.7, 'keys', 'lower'], [R + 30000, 1, 62, 0.9, 'keys', 'lower'], [R - 20000, 1, 40, 0.5, 'keys', 'upper'], [R * 3, 1, 70, 0.5, 'keys', 'upper'], [R + 100, 1, 36, 1, 'drums', null]], R, R * 3);
  assert.deepEqual(l.map(n => [n.note, n.at, n.dur]), [[60, 0, 0.5], [36, 0.0021, 0.1], [62, 0.5, 0.125], [62, 0.625, 1.375]]); assert.equal(l[2].row, 'lower');
});
test('a recording: counts in, records, rings out, and is a WAV as long as its samples', async () => {
  const ears = {}, desk = { running: true, frame: 0, context: { currentTime: 0 }, on: (t, f) => { ears[t] = f; }, tape(on, from) { desk.from = on ? from : desk.from; desk.taping = on; if (!on) queueMicrotask(() => ears.end()); }, tick() { desk.ticks = (desk.ticks || 0) + 1; } };
  const t = createTaker({ desk, sounds: () => [STRINGS], bpm: () => 120 }); const step = (frames, peak = 0.3) => { const at = desk.frame; desk.frame += frames; desk.context.currentTime = desk.frame / R; const n = desk.taping ? Math.min(frames, Math.max(0, desk.frame - Math.max(at, desk.from))) : 0; if (n) ears.tape({ l: new Float32Array(n).fill(0.1), r: new Float32Array(n).fill(0.1) }); ears.level({ peak }); t.update(); };
  assert.equal(t.start({}), true); assert.equal(t.state, 'count'); assert.equal(desk.ticks, 4); assert.equal(t.beats, 4); for (let i = 0; i < 300 && t.state !== 'on'; i++) step(1200); assert.equal(t.state, 'on');
  t.note(desk.frame, 1, 64, 0.6, 'keys', 'upper'); for (let i = 0; i < 80; i++) step(1200); t.note(desk.frame, 0, 64, 0); const done = t.stop(); assert.equal(t.state, 'tail'); for (let i = 0; i < 20; i++) step(1200, 0.2); assert.equal(t.state, 'tail'); for (let i = 0; i < 40 && t.state !== 'idle'; i++) { step(1200, 0); await 0; }
  const take = await done; assert.ok(take.seconds > 2 && take.seconds < 2.1 + TAIL); assert.equal(take.wav.size, 44 + Math.round(take.seconds * R) * 4); assert.equal(take.notes.length, 1); assert.equal(take.notes[0].dur, 2); assert.deepEqual(take.sounds, [STRINGS]); assert.equal(t.state, 'idle');
  const d = new DataView(await take.wav.arrayBuffer()); assert.equal(d.getInt16(take.wav.size - 4, true), 0); assert.ok(Math.abs(d.getInt16(44 + 4000, true) - 3277) < 4); const mid = new Uint8Array(await toMidiFile({ ...take }).arrayBuffer()); assert.equal(String.fromCharCode(...mid.slice(0, 4)), 'MThd');
  assert.equal(t.start({}), true); t.cancel(); assert.equal(t.state, 'idle'); assert.equal(await t.stop(), null);
});
test('the sounds: his own first, every other a clean recipe with a sentence', () => {
  assert.equal(FIRST[0], STRINGS); assert.equal(soundOf(STRINGS), null); assert.equal(new Set([...FIRST, ...REST]).size, FIRST.length + REST.length);
  for (const n of [...FIRST.slice(1), ...REST]) { assert.ok(soundOf(n), n); assert.ok(about(n).length > 8, n); assert.ok(loud(n) > 0.5 && loud(n) < 3, n); } for (const p of RAW) assert.deepEqual(cleanPatch(p).problems || [], [], p.name);
});
test('letters: the place of a key decides, the picture shows what is printed there', () => {
  const de = createLetters({ nav: { language: 'de-DE' } }); assert.equal(de.of('KeyY'), 'Z'); assert.equal(de.of('KeyZ'), 'Y'); assert.equal(createLetters({ nav: { language: 'en-US' } }).of('Semicolon'), ';'); let n = 0; const l = createLetters({ nav: { language: 'en-US' }, onChange: () => n++ }); l.learn({ code: 'KeyQ', key: 'a' }); assert.equal(l.of('KeyQ'), 'A'); l.learn({ code: 'KeyQ', key: 'a' }); assert.equal(n, 1);
  assert.equal(rowOf('KeyZ'), 'lower'); assert.equal(rowOf('KeyQ'), 'upper'); assert.equal(rowOf('KeyA'), null); assert.equal(Object.keys(KEYS).length, 37);
});
test('the name of a place is one the server takes', () => { for (const [h, p] of [['#/hall', 'plaza'], ['', 'plaza'], ['#/musichall', 'musichall'], ['#/musichall/console', 'musichall'], ['#/temple/plato', 'sanctum-plato']]) assert.equal(placeOf(h), p, h); assert.match(placeOf('#/temple/plato'), /^[a-z0-9-]{1,40}$/); });
test('the discs: a file that does not arrive leaves nothing behind', async () => {
  const did = [], ctx = { hud: {}, api: { x: { stage: { all: async () => ({ records: [{ id: 'rc-1', title: 'A' }], albums: [{ id: 'al-1', songs: ['rc-1', 'rc-gone'] }], themes: {}, room: { used: 1, most: 2 } }), act: async b => { did.push(b.do); return { id: 'rc-2' }; }, put: async (id, t) => { did.push(t); if (t === 'sound.wav') throw new Error('no road'); }, url: (a, b) => a + b } } } }, D = discsOf(ctx);
  await D.load(); assert.deepEqual(D.songs('album', 'al-1').map(r => r.id), ['rc-1']); assert.equal(discsOf(ctx), D); await assert.rejects(D.keep({ take: { title: 'x', seconds: 1, sounds: [], wav: new Blob(['x']) }, cover: new Blob(['y']) }), /no road/); assert.deepEqual(did, ['lay', 'cover.jpg', 'notes.json', 'sound.wav', 'drop']);
});
