// node tests/js/music-clock.test.mjs  -- the one clock: sequencer, arpeggiator, looper, metronome and takes, in the core.
// Times are read from the core's own 'fired' messages and checked against arithmetic, to the block (16 samples).
import assert from 'node:assert/strict';
import { Synth, cleanPattern } from '../../web/js/music/synth.js';
import { render } from '../../web/js/music/measure.js';
import { patternOf, PATTERNS } from '../../web/js/music/patches.js';

let n = 0; const t = (name, fn) => { try { const r = fn(); n++; console.log('ok  ', name, r ? '-- ' + r : ''); } catch (e) { console.error('FAIL', name, '\n', e.stack || e.message); process.exitCode = 1; } };
const fs = 48000, quiet = { a: { morph: 0 }, filter: { mode: 'off' }, reverb: { mix: 0 }, amp: { a: 0.002, d: 1, s: 1, r: 0.02 } };
function core() { const s = new Synth(fs), log = []; s.onmessage = m => log.push({ ...m, f: s.frame }); for (const p of ['keys', 'seq']) s.handle({ t: 'patch', part: p, patch: quiet }); s.handle({ t: 'patch', part: 'drums', patch: { kind: 'drums', pads: [{ note: 36 }, { note: 42 }] } }); s.reset(); s.log2 = log; return s; }
const ons = (s, part, a = 0) => s.log2.filter(m => m.t === 'fired' && m.on && m.part === part && m.f >= a), offs = (s, part) => s.log2.filter(m => m.t === 'fired' && !m.on && m.part === part);
const row = (note, on) => ({ note, on });

t('sequencer: ten minutes at 97 bpm without drifting by one block', () => {
  const s = core(); s.block = (b => function () { if (this.taking || this.full) return b.call(this); this.tick(); this.frame += 16; })(s.block);          // the clock alone, so that ten minutes take a moment
  s.handle({ t: 'pattern', pattern: { steps: 16, tracks: [{ part: 'drums', rows: [row(36, Array(16).fill(1))] }] } }); s.handle({ t: 'tempo', bpm: 97 }); s.handle({ t: 'play', on: true }); for (let i = 0; i < fs * 600 / 16; i++) s.block();
  const e = ons(s, 'drums'); let worst = 0; e.forEach((m, i) => { worst = Math.max(worst, Math.abs(m.f - i * 60 / 97 / 4 * fs)); }); assert.equal(e.length, Math.ceil(600 * 97 / 60 * 4)); assert.ok(worst <= 16, 'worst ' + worst); return `${e.length} steps, never more than ${worst.toFixed(1)} samples off`;
});
t('sequencer: swing moves every second step only; velocities, lengths and a change of tempo are kept', () => {
  const s = core(); s.handle({ t: 'pattern', pattern: { steps: 4, tracks: [{ part: 'seq', gate: 2, rows: [row(60, [1, 0.5, 0, 0]), row(64, [0, 0, 0.25, 0])] }] } }); s.handle({ t: 'tempo', bpm: 120, swing: 0.5 }); s.handle({ t: 'play', on: true }); render(s, 2);
  const e = ons(s, 'seq'), st = 60 / 120 / 4 * fs; assert.ok(Math.abs(e[0].f - 0) <= 16); assert.ok(Math.abs(e[1].f - st * 1.25) <= 16, 'swung'); assert.ok(Math.abs(e[2].f - st * 2) <= 16); assert.deepEqual(e.slice(0, 3).map(m => m.v), [1, 0.5, 0.25]);
  const o = offs(s, 'seq').find(m => m.n === 64); assert.ok(Math.abs(o.f - st * 4) <= 16, 'gate of two steps'); const a = s.frame; s.handle({ t: 'tempo', bpm: 60, swing: 0 }); render(s, 4); const k = ons(s, 'seq', a).filter(m => m.n === 60 && m.v === 1); assert.ok(Math.abs(k[1].f - k[0].f - fs) <= 16, 'a bar of four steps lasts one second at 60'); s.handle({ t: 'play', on: false }); render(s, 0.2); assert.equal(s.live, 0, 'stop lets go');
});
t('arpeggiator: orders, octaves, starts with the key, ends with it, and never leaves a note', () => {
  const run = (o, secs = 1) => { const s = core(); s.handle({ t: 'tempo', bpm: 120 }); s.handle({ t: 'arp', on: true, rate: '1/16', ...o }); render(s, 0.21); const a = s.frame; for (const k of [64, 60, 67]) s.handle({ t: 'on', n: k, v: 0.8 }); render(s, secs); const e = ons(s, 'keys', a); assert.ok(e[0].f - a <= 16, 'at once'); for (const k of [60, 64, 67]) s.handle({ t: 'off', n: k }); render(s, 0.3); assert.equal(s.live, 0); assert.equal(s.arpEnds.length, 0); assert.ok(e.every((m, i) => o.mode === 'chord' || Math.abs(m.f - e[0].f - i * 6000) <= 16)); return e.map(m => m.n); };
  assert.deepEqual(run({ mode: 'up' }).slice(0, 6), [60, 64, 67, 60, 64, 67]); assert.deepEqual(run({ mode: 'down' }).slice(0, 4), [67, 64, 60, 67]); assert.deepEqual(run({ mode: 'updown' }).slice(0, 6), [60, 64, 67, 64, 60, 64]); assert.deepEqual(run({ mode: 'played' }).slice(0, 4), [64, 60, 67, 64]); assert.deepEqual(run({ mode: 'up', octaves: 2 }).slice(0, 7), [60, 64, 67, 72, 76, 79, 60]);
  assert.deepEqual(run({ mode: 'random' }), run({ mode: 'random' }), 'chance is seeded'); assert.deepEqual(run({ mode: 'chord' }).slice(0, 6).sort(), [60, 60, 64, 64, 67, 67]);
});
t('arpeggiator: turned on and off under held keys, and joined to a running sequencer on its grid', () => {
  const s = core(); s.handle({ t: 'tempo', bpm: 120 }); s.handle({ t: 'on', n: 60, v: 1 }); render(s, 0.3); s.handle({ t: 'arp', on: true, mode: 'up' }); render(s, 0.5); assert.ok(ons(s, 'keys').length >= 4); s.handle({ t: 'arp', on: false }); render(s, 0.2); assert.equal(s.live, 0); s.handle({ t: 'off', n: 60 });
  s.handle({ t: 'arp', on: true }); s.handle({ t: 'play', on: true }); const from = s.frame; render(s, 0.33); s.handle({ t: 'on', n: 60, v: 1 }); const a = s.frame; render(s, 0.5); const e = ons(s, 'keys', a); for (const m of e) { const x = (m.f - from) / 6000; assert.ok(Math.abs(x - Math.round(x)) * 6000 <= 32, 'on the grid: ' + x); }
});
t('looper: one bar counted in, two bars kept, then they come round exactly, layers stack and undo', () => {
  const s = core(); s.handle({ t: 'tempo', bpm: 120 }); const bar = 2 * fs; s.handle({ t: 'loop', do: 'record', bars: 2 }); assert.equal(s.loop.state, 'waiting'); render(s, 2.25); assert.equal(s.loop.state, 'record');
  s.handle({ t: 'on', n: 60, v: 0.9 }); const at = s.frame - bar; render(s, 0.5); s.handle({ t: 'off', n: 60 }); render(s, 1); s.handle({ t: 'on', n: 67, v: 0.7 }); render(s, 2.75); s.handle({ t: 'off', n: 67 }); assert.equal(s.loop.state, 'play'); assert.equal(s.loop.layers.length, 1);
  render(s, 8); const e = ons(s, 'loop').filter(m => m.n === 60); assert.ok(e.length >= 2); for (let i = 0; i < e.length; i++) assert.ok(Math.abs(e[i].f - bar - (i + 1) * 2 * bar - at) <= 32, `round ${i + 1}: ${e[i].f - bar - (i + 1) * 2 * bar - at}`);
  assert.ok(offs(s, 'loop').filter(m => m.n === 67).length >= 1, 'a note held over the end is closed'); s.handle({ t: 'loop', do: 'record' }); render(s, 4.1); assert.equal(s.loop.state, 'record', 'a round in which nothing is added does not end the adding'); s.handle({ t: 'on', n: 72, v: 1 }); render(s, 0.2); s.handle({ t: 'off', n: 72 }); render(s, 4.2); assert.equal(s.loop.layers.length, 2); s.handle({ t: 'loop', do: 'record' }); const a = s.frame; render(s, 4.2); assert.ok(ons(s, 'loop', a).some(m => m.n === 72)); s.handle({ t: 'loop', do: 'undo' }); const b = s.frame; render(s, 4.2); assert.ok(!ons(s, 'loop', b).some(m => m.n === 72)); assert.ok(ons(s, 'loop', b).some(m => m.n === 60));
  s.handle({ t: 'play', on: false }); render(s, 0.2); assert.equal(s.live, 0); assert.equal(s.loop.state, 'stopped'); s.handle({ t: 'play', on: true }); const c = s.frame; render(s, 1); assert.ok(ons(s, 'loop', c).length, 'play brings it back'); s.handle({ t: 'loop', do: 'clear' }); render(s, 0.3); assert.equal(s.live, 0); assert.equal(s.loop.state, 'empty');
});
t('looper: keeps its own sound when the hands change theirs, and snaps when asked', () => {
  const s = core(); s.handle({ t: 'tempo', bpm: 120 }); s.handle({ t: 'patch', part: 'keys', patch: { ...quiet, name: 'First' } }); s.handle({ t: 'loop', do: 'record', bars: 1, countIn: false, snap: true }); render(s, 0.27); s.handle({ t: 'on', n: 60, v: 1 }); render(s, 0.1); s.handle({ t: 'off', n: 60 }); s.handle({ t: 'patch', part: 'keys', patch: { ...quiet, name: 'Second' } }); render(s, 4); assert.equal(s.by.loop.patch.name, 'First'); assert.equal(s.loop.layers[0][0].at, 0.5);
});
t('a take: events carry the frame, a replay repeats them, the metronome is heard but not kept', () => {
  const s = core(); s.handle({ t: 'take', on: true }); s.handle({ t: 'on', n: 60, v: 0.5 }); render(s, 0.5); s.handle({ t: 'off', n: 60 }); render(s, 0.1); s.handle({ t: 'take', on: false }); const m = s.log2.find(x => x.t === 'notes'); assert.deepEqual(m.events.map(e => [e[1], e[2], e[3], e[4]]), [[0, 1, 60, 0.5], [0, 0, 60, 0]]); assert.ok(Math.abs((m.events[1][0] - m.events[0][0]) / fs - 0.5) < 0.004);
  s.handle({ t: 'on', n: 55, v: 0.6 }); render(s, 0.1); s.handle({ t: 'take', on: true }); render(s, 0.1); s.handle({ t: 'off', n: 55 }); s.handle({ t: 'take', on: false }); const h = s.log2.filter(x => x.t === 'notes').pop(); assert.deepEqual(h.events.map(e => e.slice(1)), [[0, 1, 55, 0.6], [0, 0, 55, 0]], 'a chord held from before belongs to the take'); render(s, 0.2);
  const a = s.frame; s.handle({ t: 'replay', events: [[0.1, 'keys', 1, 62, 0.7], [0.3, 'keys', 0, 62, 0], [0.2, 'drums', 1, 36, 1], [0.35, 'keys', 1, 65, 1], 'junk', [1, 'nobody', 1, 60, 1]] }); render(s, 0.6); const e = ons(s, 'keys', a); assert.deepEqual(e.map(x => x.n), [62, 65]); assert.ok(Math.abs(e[0].f - a - 4800) <= 16); assert.ok(s.log2.some(x => x.t === 'replayed')); assert.equal(s.live, 0, 'a note without an end is ended');
  s.reset(); s.handle({ t: 'pattern', pattern: { steps: 16, tracks: [] } }); s.handle({ t: 'click', on: true }); s.handle({ t: 'play', on: true }); const L = new Float32Array(4800), R = new Float32Array(4800); let kept = 1; s.process(L, R, l => { kept = Math.max(...l.map(Math.abs)); }); assert.equal(kept, 0); assert.ok(Math.max(...L.map(Math.abs)) > 0.02);
});
t('patterns: the three we ship are clean, and a broken one becomes an empty one', () => {
  for (const p of PATTERNS) { const c = cleanPattern(patternOf(p)); assert.equal(c.tracks.length, 2); assert.ok(c.tracks.every(x => x.rows.length && x.rows.every(r => r.on.length === 16 && r.on.some(Boolean))), p.name); } assert.deepEqual(cleanPattern(null), { steps: 16, tracks: [] }); assert.equal(cleanPattern({ steps: 1e9 }).steps, 64);
});
console.log(`${n} passed`);
