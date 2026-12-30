// The river's sound (web/js/world/places/thoth/sound.js) without a loudspeaker: it goes through the realm's own path, steps back for voices, is silent in the hall of the morning, and stops when he leaves.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createVoices, createRiverSound, shareOf, chordOf, REEDS } from '../../web/js/world/places/thoth/sound.js';

/** An audio context that only keeps account. */
function fake() {
  const made = [], ac = { currentTime: 1, sampleRate: 800, state: 'running', made, destination: { forbidden: true } };
  const param = () => ({ value: 0, set: [], setTargetAtTime(v, t, s) { assert.ok(Number.isFinite(v) && Number.isFinite(t) && s > 0); this.goal = v; }, setValueAtTime(v) { assert.ok(Number.isFinite(v)); }, exponentialRampToValueAtTime(v, t) { assert.ok(v > 0 && Number.isFinite(t)); this.top = Math.max(this.top || 0, v); }, linearRampToValueAtTime() {} });
  const node = kind => { const n = { kind, to: [], connect(o) { assert.ok(!o.forbidden, 'nothing goes past the realm\'s own path'); n.to.push(o); return o; }, disconnect() { n.off = true; }, start(t) { n.started = t ?? 0; }, stop(t) { n.stopped = t ?? 0; } }; for (const p of ['gain', 'frequency', 'Q', 'detune', 'pan']) n[p] = param(); made.push(n); return n; };
  for (const k of ['Gain', 'StereoPanner', 'BiquadFilter', 'Oscillator', 'BufferSource', 'Convolver']) ac['create' + k] = () => node(k); ac.createBuffer = (c, n) => { const d = Array.from({ length: c }, () => new Float32Array(n)); return { numberOfChannels: c, getChannelData: i => d[i] }; }; return ac;
}
const still = { half: 'river', share: 1, v: 0, bend: 0, open: 0, strokes: 0, near: 1, reeds: 0.1, angle: 0, cols: [], roof: 0, drop: -1 };

test('beside a voice it is a tenth, beside an open talk a quarter', () => { assert.equal(shareOf(), 1); assert.ok(shareOf({ talk: true }) <= 0.3); assert.ok(shareOf({ talk: true, speaking: true }) <= 0.1); });
test('any two of the twelve chords go together: five tones of one scale', () => { const all = new Set(); for (let i = 0; i < 12; i++) { const c = chordOf(i); assert.equal(c.length, 4); assert.equal(new Set(c).size, 4); assert.ok(Math.min(...c) >= 50 && Math.max(...c) <= 86, c.join()); c.forEach(n => all.add(((n % 12) + 12) % 12)); } assert.equal(all.size, 5); });
test('the hull is louder the faster she goes; an oar is heard once a stroke; the hall of the morning is silent', () => {
  const ac = fake(), out = ac.createGain(), V = createVoices(ac, out); const gains = () => ac.made.filter(n => n.kind === 'Gain' && n.gain.goal !== undefined).map(n => n.gain.goal), sum = () => gains().reduce((a, b) => a + b, 0) - 1;
  V.drive(still, 1); const lies = sum(); V.drive({ ...still, v: 7, open: 1 }, 1.1); const goes = sum(); assert.ok(goes > lies * 3, lies + ' ' + goes);
  const count = () => ac.made.filter(n => n.kind === 'BufferSource' && n.stopped).length; let a = count(); V.drive({ ...still, v: 7, strokes: 0 }, 1.2); assert.equal(count(), a); V.drive({ ...still, v: 7, strokes: 1 }, 1.3); assert.equal(count(), a + 2); a = count(); V.drive({ ...still, v: 7, strokes: 1 }, 1.4); assert.equal(count(), a);
  V.drive({ ...still, half: 'hall', near: 0, reeds: 0 }, 2); assert.equal(sum(), 0); V.close(); assert.ok(ac.made.filter(n => n.kind === 'BufferSource' && !n.stopped && n.started !== undefined && n.stopped === undefined).length === 0);
});
test('a column that opens sounds once, a column that stood open already does not', () => {
  const ac = fake(), V = createVoices(ac, ac.createGain()), notes = () => ac.made.filter(n => n.kind === 'Oscillator' && n.stopped).length, w = c => ({ ...still, half: 'twelve', near: 0, cols: c }); V.drive(w([1, 0, 0]), 1); const a = notes(); V.drive(w([1, 0.02, 0]), 1.1); const b = notes(); assert.ok(b >= a + 16); V.drive(w([1, 0.04, 0]), 1.2); assert.equal(notes(), b);
});
test('the deep tone rises with the wheel and rests with it', () => {
  const ac = fake(), V = createVoices(ac, ac.createGain()); let t = 1; const at = (a) => V.drive({ ...still, half: 'stars', near: 0, angle: a }, t += 0.1), low = () => ac.made.find(n => n.kind === 'BiquadFilter' && n.frequency.value === 260).frequency.goal; at(0.3); at(0.3); const rest = low(); for (let i = 1; i < 10; i++) at(0.3 + i * 0.06); assert.ok(low() > rest * 2); for (let i = 0; i < 60; i++) at(0.84); assert.ok(low() < rest * 1.2);
  const seam = () => { at(Math.PI - 0.001); at(-Math.PI + 0.001); return low(); }; for (let i = 0; i < 40; i++) at(Math.PI - 0.001); assert.ok(seam() < rest * 1.3, 'over the seam of the circle it does not jump');
});
test('it asks the realm for its path, says nothing while his sound is off, and ends with the visit', () => {
  const ac = fake(), through = [], audio = { context: ac, unlocked: false, through: n => through.push(n) }, chat = { isOpen: false, speaking: false }, V = { sea: { v: 6, bend: 0, open: 1, strokes: 2, riding: true }, pose: { x: 0, z: 70 } }, S = createRiverSound({ audio, chat, engine: { tier: { detail: 2 } } }, V), eye = { position: { x: 0, y: 2, z: 70 } }, half = { scene: {} };
  S.update(1, 0.02, 'river', eye, half); assert.equal(through.length, 0); audio.unlocked = true; audio.enabled = false; S.update(1.5, 0.02, 'river', eye, half); assert.equal(through.length, 0); audio.enabled = true; S.update(2, 0.02, 'river', eye, half); assert.equal(through.length, 1); assert.equal(S.what.near, 1); assert.equal(S.what.share, 1); chat.speaking = true; S.update(3, 0.02, 'river', eye, half); assert.equal(S.what.share, 0.1); chat.speaking = false; chat.isOpen = true; S.update(4, 0.02, 'river', eye, half); assert.ok(S.what.share < 0.3);
  const n = ac.made.length; S.close(); S.update(5, 0.02, 'river', eye, half); assert.equal(ac.made.length, n); assert.equal(REEDS.river.length > 0 && REEDS.shore.length > 0, true);
});
test('no file, no chance: nothing is fetched and nothing is left to Math.random', () => { const s = fs.readFileSync(new URL('../../web/js/world/places/thoth/sound.js', import.meta.url), 'utf8'); assert.ok(!/fetch\(|new Audio|Math\.random|\.destination/.test(s)); });
