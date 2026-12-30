// node tests/js/music-engine.test.mjs  -- the synthesizer's core (web/js/music/synth.js), measured sample by sample:
// pitch, aliasing, silence after release, stealing without a click, the limiter, sameness, and broken input.
// The audio thread runs this same code (tests/music.browser.cjs proves that it gives the same samples there).
import assert from 'node:assert/strict';
import { Synth, CEILING, cleanPattern } from '../../web/js/music/synth.js';
import { spectrum, pitchNear, cents, render } from '../../web/js/music/measure.js';
import { mtof } from '../../web/js/music/voice.js';
import { WAVE_NAMES } from '../../web/js/music/tables.js';
import { FACTORY } from '../../web/js/music/patches.js';

let n = 0; const only = process.argv[2];
const t = (name, fn) => { if (only && !name.includes(only)) return; try { const r = fn(); n++; console.log('ok  ', name, r ? '-- ' + r : ''); } catch (e) { console.error('FAIL', name, '\n', e.stack || e.message); process.exitCode = 1; } };
const dB = v => 20 * Math.log10(v + 1e-30), top = (x, a = 0, b = x.length) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(x[i])); return m; };
const synths = {}; const fresh = (fs = 48000) => { const s = synths[fs] ||= new Synth(fs); s.by.keys.c = s.by.keys.c; s.max = 24; s.uni = 7; s.arp = { on: false, mode: 'up', rate: '1/16', octaves: 1, gate: 0.6 }; s.bpm = 96; s.swing = 0; s.clicking = false; s.pattern = cleanPattern({}); s.reset(); return s; };
const dry = { chorus: { mix: 0 }, delay: { mix: 0 }, reverb: { mix: 0 }, drive: { amount: 0 }, play: { drift: 0, touch: 0 } };
const load = (s, patch, part = 'keys') => { s.handle({ t: 'patch', part, patch }); s.reset(); };
const pure = { ...dry, level: 0.7, a: { level: 1, morph: 0 }, filter: { mode: 'off' }, amp: { a: 0.005, d: 1, s: 1, r: 0.05 } };

t('pitch: every octave, three sample rates, within a twentieth of a cent', () => {
  let worst = 0;
  for (const fs of [44100, 48000, 96000]) for (const note of [21, 33, 45, 57, 69, 81, 93, 105]) {
    const s = fresh(fs); load(s, { ...pure, a: { level: 1, morph: 0.667 } });
    const { L } = render(s, note < 40 ? 4.3 : 2.6, [[0, { t: 'on', n: note, v: 1 }]]); const c = Math.abs(cents(pitchNear(L, fs, mtof(note), fs * 0.2 | 0, note < 40 ? 131072 : 65536), mtof(note))); worst = Math.max(worst, c);
  }
  assert.ok(worst < 0.05, 'worst ' + worst); return `worst ${worst.toFixed(4)} cents`;
});
t('pitch: octave, semitone and fine knobs, bend range, and FM carry the same tuning', () => {
  const at = (patch, note, ev = []) => { const s = fresh(); load(s, patch); return pitchNear(render(s, 2.6, [[0, { t: 'on', n: note, v: 1 }], ...ev]).L, 48000, at.want, 24000); };
  at.want = mtof(69 + 12 - 5) * 2 ** (30 / 1200); assert.ok(Math.abs(cents(at({ ...pure, a: { level: 1, morph: 0, oct: 1, semi: -5, cents: 30 } }, 69), at.want)) < 0.05);
  at.want = mtof(74); assert.ok(Math.abs(cents(at({ ...pure, play: { ...pure.play, bend: 5 } }, 69, [[0, { t: 'bend', v: 1 }]]), at.want)) < 0.05);
  at.want = mtof(69); assert.ok(Math.abs(cents(at({ ...pure, a: { level: 0 }, fm: { level: 1, index: 0.2, s1: 1, s2: 0.2 } }, 69), at.want)) < 0.05);
});

/** The strongest thing between 20 Hz and 20 kHz that is not a harmonic of f, in dB below the strongest partial. */
function foreign(x, fs, f, from = 24000) {
  const N = 65536, s = spectrum(x, from, N), b = fs / N; let best = -Infinity, bad = -Infinity, at = 0;
  for (let i = 5; i < 20000 / b; i++) { best = Math.max(best, s[i]); const k = Math.round(i * b / f), d = Math.abs(i * b - k * f); if (k >= 1 && d < 7 * b) continue; if (i * b < f * 0.5 && i < 12) continue; if (s[i] > bad) { bad = s[i]; at = i * b; } }
  return { rel: bad - best, at };
}
t('aliasing: every wave at five high pitches stays 85 dB under its loudest partial', () => {
  let worst = -Infinity, who = '', naive = 0;
  for (const wave of WAVE_NAMES) for (const morph of [0, 0.5, 1]) for (const note of [64, 78, 91, 99, 107]) {
    const s = fresh(); load(s, { ...pure, a: { level: 1, wave, morph } });
    const f = foreign(render(s, 1.9, [[0, { t: 'on', n: note, v: 1 }]]).L, 48000, mtof(note)); if (f.rel > worst) { worst = f.rel; who = `${wave} ${morph} note ${note} at ${f.at.toFixed(0)} Hz`; }
  }
  const x = new Float32Array(92000), f0 = mtof(91); for (let i = 0; i < x.length; i++) x[i] = ((i * f0 / 48000) % 1) * 0.5 - 0.25; naive = foreign(x, 48000, f0).rel;     // the control: a saw drawn without care
  assert.ok(naive > -40, 'the measure sees a careless saw: ' + naive); assert.ok(worst < -85, `${worst} ${who}`); return `worst ${worst.toFixed(1)} dB (${who}); a careless saw measures ${naive.toFixed(1)} dB`;
});
t('aliasing: FM at full depth and drive at full stay under their stated levels', () => {
  let fm = -Infinity, dr = -Infinity, a = '', b = '';
  for (const algo of [1, 2, 3, 4, 5]) for (const note of [48, 60, 72, 84, 96]) { const s = fresh(); load(s, { ...pure, a: { level: 0 }, fm: { level: 1, algo, index: 1, feedback: 0.6, l1: 1, l2: 1, l3: 0.7, l4: 0.5, s1: 1, s2: 1, s3: 1, s4: 1, r2: 2, r3: 3, r4: 5 } }); const f = foreign(render(s, 1.9, [[0, { t: 'on', n: note, v: 1 }]]).L, 48000, mtof(note)); if (f.rel > fm) { fm = f.rel; a = `algorithm ${algo} note ${note} at ${f.at.toFixed(0)} Hz`; } }
  for (const note of [48, 60, 72, 84, 96]) { const s = fresh(); load(s, { ...pure, a: { level: 1, morph: 0.667 }, drive: { amount: 1, mix: 1 } }); const f = foreign(render(s, 1.9, [[0, { t: 'on', n: note, v: 1 }]]).L, 48000, mtof(note)); if (f.rel > dr) { dr = f.rel; b = `note ${note} at ${f.at.toFixed(0)} Hz`; } }
  assert.ok(fm < -60, `fm ${fm} ${a}`); assert.ok(dr < -60, `drive ${dr} ${b}`); return `FM ${fm.toFixed(1)} dB (${a}); full drive ${dr.toFixed(1)} dB (${b})`;
});

t('silence: every factory patch is silent after release, and then costs nothing', () => {
  let slow = 0, who = '';
  for (const p of FACTORY) {
    const s = fresh(); load(s, p); const notes = p.kind === 'drums' ? p.pads.map(d => d.note) : [48, 55, 60, 64];
    render(s, 1, notes.map(k => [0, { t: 'on', n: k, v: 1 }])); for (const k of notes) s.handle({ t: 'off', n: k });
    let secs = 0; while (secs < 60 && !(s.live === 0 && s.by.keys.chain.idle)) { render(s, 0.5); secs += 0.5; }
    const { L, R } = render(s, 0.2); assert.equal(Math.max(top(L), top(R)) < 1e-6, true, p.name + ' ' + top(L)); assert.ok(secs < 60, p.name + ' never rests'); if (secs > slow) { slow = secs; who = p.name; }
  }
  return `the longest tail is ${who}, ${slow} s`;
});
t('release: a voice with a 50 ms release is gone in 120 ms, with no step at its end', () => {
  const s = fresh(); load(s, pure); const { L } = render(s, 1, [[0, { t: 'on', n: 69, v: 1 }], [0.5, { t: 'off', n: 69 }]]);
  assert.ok(dB(top(L, 48000 * 0.62 | 0)) < -90, 'left: ' + dB(top(L, 48000 * 0.62 | 0))); assert.equal(s.live, 0);
});

/** What is left above 7 kHz: a pure low chord has nothing there, a click does. The meter itself needs 300 samples to
 *  settle when the sound is already under way at the first one, so those are left out. */
function clicks(x, fs) { const y = new Float64Array(x.length); let a = 0, b = 0, c = 0, d = 0; const k = 1 - Math.exp(-2 * Math.PI * 7000 / fs); for (let i = 0; i < x.length; i++) { a += (x[i] - a) * k; let v = x[i] - a; b += (v - b) * k; v -= b; c += (v - c) * k; v -= c; d += (v - d) * k; y[i] = i < 300 ? 0 : v - d; } return y; }
t('stealing: 16 held, 40 more played at once and in runs, and nothing clicks', () => {
  const s = fresh(), soft = { ...pure, level: 0.45, amp: { a: 0.03, d: 1, s: 1, r: 0.2 } }; load(s, soft);
  const hold = Array.from({ length: 16 }, (_, i) => [0, { t: 'on', n: 36 + i, v: 1 }]), more = Array.from({ length: 40 }, (_, i) => [0.5 + (i < 12 ? 0 : (i - 12) * 0.02), { t: 'on', n: 52 + i, v: 1 }]);
  const { L } = render(s, 1.6, [...hold, ...more]), y = clicks(L, 48000), quiet = top(y, 48000 * 0.3 | 0, 48000 * 0.48 | 0), busy = top(y, 48000 * 0.5 | 0, 48000 * 1.5 | 0), level = top(L);
  // the control: the very same playing, but a stolen voice is cut dead
  const s2 = fresh(); load(s2, soft); for (const v of s2.voices) v.leave = () => { v.on = false; }; const cut = top(clicks(render(s2, 1.6, [...hold, ...more]).L, 48000), 23000, 72000); for (const v of s2.voices) delete v.leave;
  assert.ok(dB(busy / level) < -60, 'stealing ' + dB(busy / level)); assert.ok(dB(cut / busy) > 25, 'the measure hears cut voices: ' + dB(cut / busy)); assert.equal(s.voices.filter(v => v.on && !v.leaving).length, 16);
  return `loudest click ${dB(busy / level).toFixed(0)} dB under the music (held chord ${dB(quiet / level).toFixed(0)}, the same with stolen voices cut dead ${dB(cut / level).toFixed(0)})`;
});

t('limiter: 16 voices of everything at full, drums on top: never over the ceiling', () => {
  const s = fresh(), all = { level: 2, a: { level: 1, unison: 7, detune: 40 }, b: { level: 1, unison: 7, morph: 1 }, fm: { level: 1, algo: 6, l1: 1, l2: 1, l3: 1, l4: 1 }, noise: { level: 1 }, filter: { cutoff: 900, res: 1 }, lfo1: { shape: 'square', rate: 8 }, mods: [{ src: 'lfo1', dst: 'cutoff', amt: 0.5 }], drive: { amount: 0.8 }, delay: { mix: 1, feedback: 0.9 }, reverb: { mix: 1, time: 20 }, chorus: { mix: 1 } };
  load(s, all); s.handle({ t: 'patch', part: 'drums', patch: { ...FACTORY.find(p => p.kind === 'drums'), level: 2 } });
  const ev = Array.from({ length: 16 }, (_, i) => [i < 8 ? 0.01 : 0.6, { t: 'on', n: 30 + i * 4, v: 1 }]).concat(Array.from({ length: 30 }, (_, i) => [i * 0.1, { t: 'on', part: 'drums', n: 36 + (i % 3) * 2, v: 1 }]));
  const { L, R } = render(s, 4, ev), p = Math.max(top(L), top(R)); assert.ok(p <= CEILING + 1e-7, 'peak ' + p); assert.ok(p > 0.6, 'and it is loud: ' + p); assert.ok(L.every(Number.isFinite) && R.every(Number.isFinite));
  // what a loudspeaker sees between the samples (four times finer, a windowed sinc)
  let tp = 0; for (let i = 60000; i < 100000; i++) for (const f of [0.25, 0.5, 0.75]) { let y = 0; for (let k = -11; k <= 12; k++) { const d = f - k; y += L[i + k] * Math.sin(Math.PI * d) / (Math.PI * d) * (0.5 + 0.5 * Math.cos(Math.PI * d / 12.5)); } tp = Math.max(tp, Math.abs(y)); }
  assert.ok(tp < 1, 'between samples ' + tp); return `peak ${dB(p).toFixed(2)} dBFS, between samples ${dB(tp).toFixed(2)} dBFS, turned down by up to ${(-dB(s.limiter.lowest)).toFixed(0)} dB`;
});
t('limiter: under the ceiling it changes nothing, and a sudden full-scale burst is caught at its first sample', () => {
  const s = fresh(), l = s.limiter, L = new Float32Array(4800), R = new Float32Array(4800); for (let i = 0; i < 4800; i++) { L[i] = 0.5 * Math.sin(i * 0.1); R[i] = -L[i]; } const c = L.slice(); l.run(L, R, 0, 4800);
  let e = 0; for (let i = 1000; i < 4800; i++) e = Math.max(e, Math.abs(L[i] - c[i - l.n])); assert.ok(e < 0.006, 'changed by ' + e);
  L.fill(0); R.fill(0); for (let i = 1000; i < 4800; i++) L[i] = i % 100 < 50 ? 30 : -30; l.run(L, R, 0, 4800); assert.ok(top(L) <= CEILING + 1e-7);
  L.fill(0.1); L[5] = NaN; L[9] = Infinity; l.run(L, R, 0, 4800); assert.ok(L.every(Number.isFinite), 'a broken number does not get out');
});

t('sameness: the same patch and notes give the same samples, in any size of helping', () => {
  for (const name of ['Glass Choir', 'Ivory Tines', 'Aurora Vault', 'Marble Kit', 'Sun Chariot']) {
    const p = FACTORY.find(q => q.name === name), ev = (p.kind === 'drums' ? [36, 38, 42] : [48, 60, 67]).map((k, i) => [i * 0.128, { t: 'on', n: k, v: 0.8 }]);
    const a = new Synth(48000), b = fresh(); a.handle({ t: 'patch', part: 'keys', patch: p }); a.reset(); load(b, p);
    const x = render(a, 1, ev, 128), y = render(b, 1, ev, 128); assert.deepEqual(x.L, y.L); assert.deepEqual(x.R, y.R); assert.ok(top(x.L) > 0.01, name + ' sounds');
    load(b, p); const z = render(b, 1, ev, 48); let d = 0; for (let i = 0; i < x.L.length; i++) d = Math.max(d, Math.abs(x.L[i] - z.L[i])); assert.ok(d === 0, `${name}: helpings of 48 instead of 128 differ by ${d}`);
  }
});

t('changing sound while playing: the old one leaves, the new one is in, nothing clicks, the held key is not stuck', () => {
  const s = fresh(); load(s, { ...pure, amp: { a: 0.02, d: 1, s: 1, r: 0.05 } }); render(s, 0.3, [[0, { t: 'on', n: 48, v: 1 }]]); s.handle({ t: 'patch', part: 'keys', patch: { ...pure, name: 'Other', amp: { a: 0.02, d: 1, s: 1, r: 0.05 } } }); s.handle({ t: 'on', n: 52, v: 1 });
  const { L } = render(s, 0.3); assert.ok(dB(top(clicks(L, 48000)) / 0.4) < -80, 'click ' + dB(top(clicks(L, 48000)) / 0.4)); assert.equal(s.by.keys.patch.name, 'Other'); assert.deepEqual(s.voices.filter(v => v.on).map(v => v.note), [52]);
  s.handle({ t: 'off', n: 48 }); s.handle({ t: 'off', n: 52 }); render(s, 0.4); assert.equal(s.live, 0);
});
t('turning a knob does not zip: cutoff and level swept in sixty jumps', () => {
  const s = fresh(); load(s, { ...pure, filter: { mode: 'lp24', cutoff: 300 } }); s.handle({ t: 'on', n: 45, v: 1 }); render(s, 0.3); let y = [];
  for (let i = 0; i < 60; i++) { s.handle({ t: 'set', part: 'keys', path: 'filter.cutoff', v: 300 + i * 80 }); s.handle({ t: 'set', part: 'keys', path: 'a.level', v: i % 2 ? 1 : 0.6 }); s.handle({ t: 'set', part: 'keys', path: 'level', v: i % 3 ? 0.7 : 0.5 }); y.push(...render(s, 0.02).L); }
  const c = dB(top(clicks(Float32Array.from(y), 48000)) / 0.4); assert.ok(c < -80, 'zip ' + c); return c.toFixed(0) + ' dB';
});

t('mono and legato: the last key wins, letting go returns to the one before, glide arrives', () => {
  for (const mode of ['mono', 'legato']) { const s = fresh(); load(s, { ...pure, play: { mode, glide: 0.05, drift: 0 } }); const heard = secs => pitchNear(render(s, secs).L, 48000, mtof(s.voices.find(v => v.on && !v.leaving).target), 9600, 32768);
    s.handle({ t: 'on', n: 60, v: 1 }); render(s, 0.3); s.handle({ t: 'on', n: 67, v: 1 }); render(s, 0.3); assert.ok(Math.abs(cents(heard(1.1), mtof(67))) < 0.3); s.handle({ t: 'off', n: 67 }); render(s, 0.3); assert.ok(Math.abs(cents(heard(1.1), mtof(60))) < 0.3); assert.equal(s.voices.filter(v => v.on && !v.leaving).length, 1); s.handle({ t: 'off', n: 60 }); render(s, 0.3); assert.equal(s.live, 0); }
});
t('stuck notes: off before the note began, the same key twice, a storm of 20,000 messages, and always silence', () => {
  const s = fresh(); load(s, { ...pure, amp: { a: 0.01, d: 1, s: 1, r: 0.05 } }); let a = 7; const r = () => (a = Math.imul(a, 1103515245) + 12345 >>> 0) / 4294967296, held = new Set();
  for (const k of [60, 60, 61]) s.handle({ t: 'on', n: k, v: 1 }); s.handle({ t: 'off', n: 60 }); s.handle({ t: 'off', n: 61 }); render(s, 0.3); assert.equal(s.live, 0, 'the same key twice, then off');
  for (let i = 0; i < 20000; i++) { const k = 30 + Math.floor(r() * 60); if (r() < 0.55) { s.handle({ t: 'on', n: k, v: r() }); held.add(k); } else { s.handle({ t: 'off', n: k }); held.delete(k); } if (i % 40 === 0) render(s, 0.003); if (i % 4000 === 0) s.handle({ t: 'patch', part: 'keys', patch: { ...pure, name: 'n' + i, play: { mode: ['poly', 'mono', 'legato'][i / 4000 % 3] } } }); }
  render(s, 0.05); assert.ok(s.voices.filter(v => v.on && v.held).every(v => held.has(v.note)), 'only keys that are down sound'); for (const k of held) s.handle({ t: 'off', n: k }); render(s, 0.5); assert.equal(s.live, 0); assert.equal(s.pending.length, 0);
  for (let k = 40; k < 60; k++) s.handle({ t: 'on', n: k, v: 1 }); render(s, 0.1); s.handle({ t: 'release' }); render(s, 0.5); assert.equal(s.live, 0, 'release lets all go');
});
t('panic: an endless echo and sixteen long voices are silent 60 ms later', () => {
  const s = fresh(); load(s, { ...FACTORY.find(p => p.name === 'Oculus'), delay: { mix: 1, feedback: 0.9, time: 0.3 } }); render(s, 4, Array.from({ length: 16 }, (_, i) => [0, { t: 'on', n: 36 + i, v: 1 }])); s.handle({ t: 'panic' }); render(s, 0.06); const { L, R } = render(s, 1); assert.ok(Math.max(top(L), top(R)) < 1e-6, 'left ' + top(L)); assert.equal(s.live, 0);
});
t('nobody there: a page that stops answering while a key is down is let go after four seconds', () => {
  const s = fresh(); load(s, pure); s.handle({ t: 'on', n: 60, v: 1, watch: true }); render(s, 3.8); assert.equal(s.live, 1); s.handle({ t: 'beat' }); render(s, 3.8); assert.equal(s.live, 1, 'a sign of life keeps it'); render(s, 0.6); assert.equal(s.live, 0);
});
t('nonsense in, silence or music out: never a crash, never a broken number', () => {
  const s = fresh(); const junk = [null, 5, 'x', {}, { t: 'on' }, { t: 'on', n: -1 }, { t: 'on', n: 60.5 }, { t: 'on', n: 60, v: NaN }, { t: 'off', n: 999 }, { t: 'bend', v: Infinity }, { t: 'patch' }, { t: 'patch', patch: { filter: { cutoff: 1e99, res: -5 }, a: { wave: '__proto__' }, mods: [{ src: 'lfo1', dst: 'constructor' }, null] } }, { t: 'set', path: '__proto__.x', v: 1 }, { t: 'set', path: 'filter.cutoff', v: NaN }, { t: 'pattern', pattern: { steps: 1e9, tracks: [{ part: 'seq', rows: [{ note: 60, on: 'zzz' }] }] } }, { t: 'arp', rate: 'x', mode: 'y', on: 1, octaves: 99 }, { t: 'loop', do: 'undo' }, { t: 'loop', do: 'play' }, { t: 'tempo', bpm: -1 }, { t: 'play', on: 1 }, { t: 'quality', voices: 1e9 }, { t: 'on', part: 'constructor', n: 60 }, { t: 'constructor' }];
  for (const m of junk) { s.handle(m); const { L } = render(s, 0.02); assert.ok(L.every(Number.isFinite), JSON.stringify(m)); } s.handle({ t: 'panic' }); render(s, 0.1); assert.equal(s.live, 0); assert.equal({}.x, undefined);
});
console.log(`${n} passed`);
