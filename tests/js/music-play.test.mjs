// node tests/js/music-play.test.mjs  -- hands and files: who holds which note, MIDI messages and devices (a made-up
// controller), patches (checking, sharing), takes (WAV, MIDI file, key).  No browser, no sound.
import assert from 'node:assert/strict';
import { createPerformer } from '../../web/js/music/performer.js';
import { parse, createMidi } from '../../web/js/music/midi.js';
import { cleanPatch, encodePatch, decodePatch, slimPatch, PARAMS, toKnob, fromKnob, getPath, PATCH_SPEC } from '../../web/js/music/patch.js';
import { FACTORY, RAW } from '../../web/js/music/patches.js';
import { toWav, toMidiFile, notesFrom, findKey, handoff, toShorts } from '../../web/js/music/recorder.js';
import { KEYS } from '../../web/js/music/keyboard.js';

let n = 0; const tests = []; const t = (name, fn) => tests.push([name, fn]);
/** What the core would be holding after these messages. */
function rig() { const sent = [], on = new Set(); const p = createPerformer({ send: m => { sent.push(m); if (m.t === 'on') on.add(m.n); else if (m.t === 'off') on.delete(m.n); else if (m.t === 'release' || m.t === 'panic') on.clear(); } }); return { p, sent, on }; }

t('a note sounds while any hand holds it, and the same key always lifts the note it began', () => {
  const { p, on } = rig(); p.press('typed', 'KeyZ', 48); p.press('midi:a', '1.48', 48); p.release('typed', 'KeyZ'); assert.ok(on.has(48)); p.release('midi:a', '1.48'); assert.equal(on.size, 0);
  p.press('typed', 'KeyZ', 48); p.setOctave(2); p.release('typed', 'KeyZ'); assert.equal(on.size, 0, 'the octave moved in between'); p.press('typed', 'KeyZ', 48); p.press('typed', 'KeyZ', 60); assert.deepEqual([...on], [60]); p.release('typed', 'KeyZ'); assert.equal(on.size, 0);
});
t('pedal, hold, and both at once; two pedals from two devices', () => {
  const { p, on } = rig(); p.pedal('m1', true); p.press('m1', 'a', 60); p.release('m1', 'a'); assert.ok(on.has(60)); p.pedal('m2', true); p.pedal('m1', false); assert.ok(on.has(60)); p.pedal('m2', false); assert.equal(on.size, 0);
  p.setHold(true); for (const k of [60, 64]) p.press('t', k, k); for (const k of [60, 64]) p.release('t', k); assert.deepEqual([...on], [60, 64]); p.press('t', 1, 65); assert.deepEqual([...on], [65], 'a new chord takes its place'); p.release('t', 1); p.setHold(false); assert.equal(on.size, 0);
  p.pedal('m', true); p.setHold(true); p.press('t', 1, 70); p.release('t', 1); p.setHold(false); assert.ok(on.has(70), 'the pedal still has it'); p.pedal('m', false); assert.equal(on.size, 0);
});
t('a source that vanishes takes its notes, its pedal, its bend and its wheel with it', () => {
  const { p, on, sent } = rig(); p.press('midi:a', 'x', 60); p.press('typed', 'KeyZ', 48); p.pedal('midi:a', true); p.press('midi:a', 'y', 62); p.release('midi:a', 'y'); p.bend('midi:a', 1); p.wheel('midi:a', 1); p.drop('midi:a'); assert.deepEqual([...on], [48]); assert.equal(p.pedalDown, false); assert.equal(sent.filter(m => m.t === 'bend').pop().v, 0); assert.equal(sent.filter(m => m.t === 'wheel').pop().v, 0); p.drop('typed'); assert.equal(on.size, 0);
});
t('ten thousand random things, then everything let go: nothing is left, whatever the order', () => {
  let a = 99; const r = k => { a = Math.imul(a, 1664525) + 1013904223 >>> 0; return a % k; }; const { p, on } = rig(), src = ['typed', 'touch', 'midi:1', 'midi:2'];
  for (let round = 0; round < 40; round++) { for (let i = 0; i < 250; i++) { const s = src[r(4)], k = r(12); [() => p.press(s, k, 40 + r(30)), () => p.press(s, k, 40 + r(30)), () => p.release(s, k), () => p.release(s, k), () => p.pedal(s, r(2) === 1), () => p.setHold(r(2) === 1), () => p.drop(s)][r(7)](); assert.deepEqual([...on].sort((x, y) => x - y), p.notes); } if (round % 2) p.allOff(); else { for (const s of src) { for (let k = 0; k < 12; k++) p.release(s, k); p.pedal(s, false); } p.setHold(false); } assert.equal(on.size, 0, 'round ' + round); }
});

t('MIDI: every message a controller sends, and what is not for us', () => {
  assert.deepEqual(parse([0x90, 60, 127]), { type: 'on', ch: 1, n: 60, v: 1 }); assert.deepEqual(parse([0x93, 60, 0]), { type: 'off', ch: 4, n: 60 }); assert.deepEqual(parse([0x80, 60, 64]), { type: 'off', ch: 1, n: 60 });
  assert.equal(parse([0xE0, 0, 64]).v, 0); assert.equal(parse([0xE0, 127, 127]).v, 1); assert.equal(parse([0xE0, 0, 0]).v, -1); assert.deepEqual(parse([0xD2, 127]), { type: 'pressure', ch: 3, v: 1 }); assert.equal(parse([0xA0, 60, 127]).type, 'pressure');
  assert.deepEqual(parse([0xB0, 1, 127]), { type: 'cc', ch: 1, cc: 1, v: 1 }); assert.equal(parse([0xB0, 120, 0]).type, 'panic'); assert.equal(parse([0xB0, 121, 0]).type, 'center'); for (const c of [123, 124, 125, 126, 127]) assert.equal(parse([0xB0, c, 0]).type, 'release');
  for (const d of [null, [], [0xF8], [0xFE], [0xF0, 1, 2, 0xF7], [60, 100], [0x90], [0x90, 60], [0x90, 200, 100], [0xC0, 5], [0x90, 60, 300]]) assert.equal(parse(d), null, JSON.stringify(d));
});
function port(id, name) { return { id, name, state: 'connected', onmidimessage: null, open: async () => {}, close: async () => {}, say(...d) { this.onmidimessage?.({ data: Uint8Array.from(d) }); } }; }
t('MIDI: two devices, plugged in and out with keys down, pedal, wheel, learn, drums on channel 10', async () => {
  const { p, on, sent } = rig(), a = port('a', 'Left hand'), b = port('b', 'Right hand'), access = { inputs: new Map([['a', a]]), onstatechange: null }, turned = [], mem = new Map(); const store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }; let asked = null;
  const m = createMidi({ performer: p, send: x => sent.push(x), request: async o => { asked = o; return access; }, onControl: (path, v) => turned.push([path, v]), store }); assert.equal(m.state, 'off'); assert.equal(asked, null, 'nothing is asked by itself'); await m.enable(); assert.deepEqual(asked, { sysex: false }); assert.deepEqual(m.devices.map(d => d.name), ['Left hand']);
  a.say(0x90, 60, 100); access.inputs.set('b', b); access.onstatechange(); b.say(0x90, 72, 64); assert.deepEqual([...on], [60, 72]); assert.equal(sent.filter(x => x.t === 'on').pop().v, 64 / 127); a.say(0xB0, 64, 127); a.say(0x80, 60, 0); assert.ok(on.has(60)); a.say(0xB0, 64, 0); assert.ok(!on.has(60));
  a.say(0x90, 61, 90); a.say(0xB0, 64, 127); a.say(0xE0, 127, 127); a.state = 'disconnected'; access.onstatechange(); assert.deepEqual([...on], [72], 'unplugged: only the other device sounds'); assert.equal(p.pedalDown, false); assert.equal(m.devices.length, 1); a.say(0x90, 65, 90); assert.deepEqual([...on], [72], 'a ghost is not heard'); a.state = 'connected'; access.onstatechange(); a.say(0x90, 65, 90); assert.ok(on.has(65), 'plugged in again'); a.say(0xB0, 123, 0); assert.ok(!on.has(65));
  b.say(0xB0, 1, 127); assert.equal(sent.filter(x => x.t === 'wheel').pop().v, 1); m.learn('filter.cutoff'); b.say(0xB0, 74, 0); b.say(0xB0, 74, 127); assert.deepEqual(turned, [['filter.cutoff', 0], ['filter.cutoff', 1]]); assert.equal(m.ccFor('filter.cutoff'), 74); const again = createMidi({ performer: p, send() {}, request: async () => access, store }); assert.equal(again.ccFor('filter.cutoff'), 74, 'remembered'); m.forget('filter.cutoff'); assert.equal(m.ccFor('filter.cutoff'), null);
  const k = sent.length; b.say(0x99, 36, 100); assert.deepEqual(sent[k], { t: 'on', part: 'drums', n: 36, v: 100 / 127 }); b.say(0x90, 200, 1); b.say(0xF8); m.dispose(); assert.equal(on.size, 0, 'closed: nothing left');
});
t('MIDI: no browser support and a refusal are said plainly', async () => { const { p } = rig(); const none = createMidi({ performer: p, send() {}, request: null, store: null }); assert.equal(none.state, 'missing'); assert.ok(none.why); assert.equal(await none.enable(), false); const no = createMidi({ performer: p, send() {}, store: null, request: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } }); assert.equal(await no.enable(), false); assert.equal(no.state, 'refused'); assert.match(no.why, /allow/); });
t('computer keys: thirty-seven places for thirty-two notes, in piano order, C to G', () => { const v = Object.values(KEYS); assert.equal(new Set(Object.keys(KEYS)).size, v.length); assert.equal(KEYS.KeyZ, 0); assert.equal(KEYS.KeyQ, 12); assert.equal(KEYS.KeyI, 24); assert.equal(Math.max(...v), 31); for (let i = 0; i <= 31; i++) assert.ok(v.includes(i), 'note ' + i); });

t('patches: thirty-six of ours, four a family, no slip in how they are written, all different', () => {
  assert.equal(FACTORY.length, 36); const f = {}; for (const p of FACTORY) f[p.family] = (f[p.family] || 0) + 1; assert.deepEqual(Object.values(f), Array(9).fill(4)); assert.equal(new Set(FACTORY.map(p => p.name)).size, 36);
  for (const p of RAW) assert.deepEqual(cleanPatch(p).problems, [], p.name); assert.equal(new Set(FACTORY.map(p => JSON.stringify({ ...p, name: '', about: '' }))).size, 36); for (const p of FACTORY) assert.ok(p.about, p.name);
});
t('patches: a shared one comes back the same; knobs and values agree both ways', () => {
  for (const p of FACTORY) { const q = decodePatch(encodePatch(p)); assert.deepEqual(q.problems, []); assert.deepEqual(slimPatch(q.patch), slimPatch(p), p.name); assert.ok(encodePatch(p).length < 6000, p.name + ' ' + encodePatch(p).length); }
  for (const [path, r] of Object.entries(PARAMS)) if (!r.options) for (const v of [r.min, r.def, r.max]) assert.ok(Math.abs(fromKnob(r, toKnob(r, v)) - v) <= 1e-9 * Math.max(1, Math.abs(v)) + (r.step ? 0 : 1e-9), `${path} ${v} ${fromKnob(r, toKnob(r, v))}`);
});
t('patches: anything at all becomes something safe', () => {
  for (const x of [null, 5, 'x', [], {}, { spec: 'other' }, { a: 7 }, { filter: { cutoff: 'loud', res: NaN } }, { level: 1e9, amp: { r: Infinity } }, { mods: Array(500).fill({ src: 'lfo1', dst: 'pitch', amt: 99 }) }, { kind: 'drums', pads: Array(99).fill({ note: 36 }) }, JSON.parse('{"__proto__":{"evil":1},"a":{"__proto__":{"evil":1}}}'), { name: '<img src=x onerror=alert(1)>' + 'x'.repeat(500) }]) {
    const { patch } = cleanPatch(x); assert.equal(patch.spec, PATCH_SPEC); for (const [path, r] of Object.entries(PARAMS)) { const v = getPath(patch, path); if (r.options) assert.ok(r.options.includes(v)); else assert.ok(Number.isFinite(v) && v >= r.min && v <= r.max, path); } assert.ok(patch.mods.length <= 8); assert.ok(patch.name.length <= 40 && !/[<>]/.test(patch.name)); assert.equal({}.evil, undefined); }
  for (const x of ['', '!!!', 'AAAA', null, 'x'.repeat(30000), btoa('[1]')]) assert.equal(decodePatch(x), null);
});

t('takes: a WAV file other programs read', async () => {
  const l = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 10) * 0.5), r = l.map(v => -v), b = await toWav([toShorts(l.slice(0, 600)), toShorts(l.slice(600))], [toShorts(r.slice(0, 600)), toShorts(r.slice(600))], 48000).arrayBuffer(), d = new DataView(b), s = (a, k) => String.fromCharCode(...new Uint8Array(b, a, k));
  assert.equal(b.byteLength, 44 + 4000); assert.equal(s(0, 4) + s(8, 8), 'RIFFWAVEfmt '); assert.equal(d.getUint32(4, true), b.byteLength - 8); assert.equal(d.getUint16(20, true), 1); assert.equal(d.getUint16(22, true), 2); assert.equal(d.getUint32(24, true), 48000); assert.equal(d.getUint16(34, true), 16); assert.equal(d.getUint32(40, true), 4000); for (const i of [5, 599, 600, 999]) { assert.ok(Math.abs(d.getInt16(44 + i * 4, true) / 32767 - l[i]) < 1e-4); assert.ok(Math.abs(d.getInt16(46 + i * 4, true) / 32767 + l[i]) < 1e-4); }
});
const melody = (root, steps) => steps.map((x, i) => ({ at: i * 0.5, dur: 0.5, note: root + x, vel: 0.8, part: 'keys' }));
t('takes: events become notes, a MIDI file, a key and a plain hand-over', async () => {
  const q = notesFrom([[4800, 0, 1, 60, 0.8], [9600, 3, 1, 36, 1], [28800, 0, 0, 60, 0], [48000, 0, 1, 64, 0.5], [52800, 0, 1, 64, 0.6]], 48000, 0, 96000); assert.deepEqual(q, [{ at: 0.1, dur: 0.5, note: 60, vel: 0.8, part: 'keys' }, { at: 0.2, dur: 0.1, note: 36, vel: 1, part: 'drums' }, { at: 1, dur: 0.1, note: 64, vel: 0.5, part: 'keys' }, { at: 1.1, dur: 0.9, note: 64, vel: 0.6, part: 'keys' }]);
  assert.equal(findKey(melody(60, [0, 2, 4, 5, 7, 9, 11, 12, 7, 4, 0])).name, 'C major'); assert.equal(findKey(melody(57, [0, 2, 3, 5, 7, 8, 7, 3, 0, 0])).name, 'A minor'); assert.equal(findKey(melody(66, [0, 4, 7, 12, 11, 9, 7, 5, 4, 2, 0])).name, 'F# major'); assert.equal(findKey([]), null);
  const take = { title: 'Test', made: 'x', seconds: 2, bpm: 120, rate: 48000, key: findKey(q), sounds: {}, notes: q }, b = new Uint8Array(await toMidiFile(take).arrayBuffer()); let at = 14, tracks = 0, on = 0, off = 0; assert.equal(String.fromCharCode(...b.slice(0, 4)), 'MThd'); assert.equal(b[13] | b[12] << 8, 480);
  while (at < b.length) { assert.equal(String.fromCharCode(...b.slice(at, at + 4)), 'MTrk'); const end = at + 8 + (b[at + 4] << 24 | b[at + 5] << 16 | b[at + 6] << 8 | b[at + 7]); at += 8; tracks++; while (at < end) { while (b[at] & 128) at++; at++; const s = b[at++]; if (s === 0xFF) { at++; at += 1 + b[at]; } else { if ((s & 0xF0) === 0x90) on++; else if ((s & 0xF0) === 0x80) off++; else assert.fail('unknown ' + s); at += 2; } } assert.equal(at, end); } assert.deepEqual([tracks, on, off], [3, 4, 4]);
  const o = JSON.parse(JSON.stringify(handoff(take))); assert.equal(o.beats, 4); assert.equal(o.bpm, 120); assert.equal(o.notes.length, 4); assert.ok(!('wav' in o));
});
for (const [name, fn] of tests) { try { await fn(); n++; console.log('ok  ', name); } catch (e) { console.error('FAIL', name, '\n', e.stack || e.message); process.exitCode = 1; } }
console.log(`${n} passed`);
