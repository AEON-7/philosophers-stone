// Wavetables without harsh aliasing.  Pure maths, no Web Audio: runs in the audio thread, in a page and in node.
//
// A wave is described by its harmonics.  For every half octave of pitch there is a separate copy of the wave that holds
// only the harmonics that fit: the highest one kept is at most `fs - 20 kHz`, so whatever folds back lands above 20 kHz,
// where nobody hears it, and at least about 19.8 kHz of brightness is left at 48 kHz.  A copy has at least 32 points for
// each cycle of its highest harmonic (128 and more in the copies with few), so a straight line between two points is
// enough: what it adds is at least 85 dB under the loudest partial (tests/js/music-engine.test.mjs).
//
// Because each half octave has its own copy, a wave may also be shaped by the pitch it will be played at: the vowels of
// the choir, the body of the strings and the reeds keep their resonances at fixed frequencies, as a real throat or box
// does, instead of sliding up with the note.

export const MIPS = 19;                                              // half octaves: 512, 362, 256 … 1 harmonics
export const HARMONICS = Array.from({ length: MIPS }, (_, m) => Math.max(1, Math.floor(512 / Math.pow(2, m / 2))));
export const SIZES = HARMONICS.map(h => Math.max(h > 16 ? 4096 : h > 8 ? 2048 : 1024, 1 << Math.ceil(Math.log2(h * 32))));
/** Where each copy starts inside one frame (each has one more point at its end, equal to its first). */
export const OFFSETS = []; let total = 0;
for (const s of SIZES) { OFFSETS.push(total); total += s + 1; }
export const FRAME = total;
const RMS = 0.2;

/** In-place complex FFT (radix 2); only used to turn harmonics into a wave. */
const TW = new Map();
function twiddles(n) {
  let t = TW.get(n);
  if (!t) { t = { c: new Float64Array(n / 2), s: new Float64Array(n / 2), rev: new Uint32Array(n) }; for (let k = 0; k < n / 2; k++) { t.c[k] = Math.cos(2 * Math.PI * k / n); t.s[k] = Math.sin(2 * Math.PI * k / n); } for (let i = 1; i < n; i++) t.rev[i] = (t.rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0); TW.set(n, t); }
  return t;
}
function fft(re, im, n) {
  const { c, s, rev } = twiddles(n);
  for (let i = 1; i < n; i++) { const j = rev[i]; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let b = 0; b < n; b += len) for (let k = 0, w = 0; k < half; k++, w += step) {
      const i = b + k, j = i + half, wr = c[w], wi = s[w], x = re[j], y = im[j], xr = x * wr - y * wi, xi = x * wi + y * wr;
      re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
    }
  }
}

/** The copy to read for a pitch: the brightest whose top harmonic stays under the limit. */
export function mipFor(freq, limit) {
  const m = Math.ceil(2 * Math.log2(512 * Math.max(freq, 1e-3) / limit));
  return m < 0 ? 0 : m >= MIPS ? MIPS - 1 : m;
}
export const limitFor = fs => Math.min(30000, Math.max(fs / 2, fs - 20000));

const peak = (f, c, w, g) => g * Math.exp(-0.5 * ((f - c) / w) ** 2);
const formants = list => f => list.reduce((s, [c, w, g]) => s + peak(f, c, w, g), 0.006);
const VOWELS = [                                                      // oo, oh, ah, eh, ee: centre Hz, width Hz, level
  [[320, 90, 1], [800, 110, 0.32], [2400, 250, 0.03], [3300, 300, 0.02]],
  [[450, 100, 1], [830, 120, 0.55], [2600, 260, 0.06], [3400, 300, 0.03]],
  [[760, 130, 1], [1180, 150, 0.7], [2750, 280, 0.16], [3500, 320, 0.09]],
  [[540, 110, 1], [1780, 180, 0.42], [2550, 260, 0.2], [3500, 320, 0.1]],
  [[290, 80, 1], [2200, 220, 0.3], [2950, 280, 0.24], [3700, 330, 0.12]],
].map(formants);
const BODY = f => 0.22 + peak(f, 290, 70, 1) + peak(f, 470, 90, 0.9) + peak(f, 1150, 350, 0.55) + peak(f, 2700, 800, 0.8);
const partials = o => k => o[k] || 0;
const drawbars = (...d) => partials(Object.fromEntries(d.map((v, i) => [[1, 2, 3, 4, 6, 8, 10, 12, 16][i], v])));

/** Each wave: frames to morph through, as amp(k, f0) for harmonic k at pitch f0, and a phase shared by all its frames
 *  (so that morphing never cancels a harmonic). */
export const WAVES = {
  classic: { label: 'Classic', hint: 'sine, triangle, saw, square', frames: [k => k === 1 ? 1 : 0, k => k & 1 ? 1 / (k * k) : 0, k => 1 / k, k => k & 1 ? 1 / k : 0], phase: () => 0 },
  pulse: { label: 'Pulse', hint: 'a square that narrows', frames: [0.5, 0.4, 0.3, 0.2, 0.12, 0.06].map(w => k => Math.sin(Math.PI * k * w) / k), phase: () => Math.PI / 2 },
  choir: { label: 'Choir', hint: 'oo, oh, ah, eh, ee', frames: VOWELS.map(v => (k, f) => v(k * f) / Math.pow(k, 0.35)), phase: k => (k * k * 1.7) % (2 * Math.PI) },
  strings: { label: 'Strings', hint: 'a bowed box, darker to brighter', frames: [1.7, 1.2, 0.85].map(p => (k, f) => BODY(k * f) / Math.pow(k, p)), phase: k => (k * k * 0.9) % (2 * Math.PI) },
  reed: { label: 'Reed', hint: 'hollow to nasal', frames: [
    (k, f) => (k & 1 ? 1 : 0.06) / Math.pow(k, 1.15) * (0.3 + peak(k * f, 1500, 500, 1)),
    (k, f) => (k & 1 ? 1 : 0.5) / Math.pow(k, 0.8) * (0.25 + peak(k * f, 1100, 300, 1.2)),
    (k, f) => 1 / Math.pow(k, 0.5) * (0.12 + peak(k * f, 1050, 260, 1.4) + peak(k * f, 2900, 500, 0.7))], phase: k => (k * k * 0.6) % (2 * Math.PI) },
  organ: { label: 'Organ', hint: 'drawbars, few to many', frames: [drawbars(1, 0.5), drawbars(1, 0.8, 0.6), drawbars(1, 0.7, 0.5, 0.6, 0, 0.4), drawbars(1, 0.8, 0.7, 0.7, 0.5, 0.6, 0.3, 0.35, 0.45)], phase: k => k * 2.4 % (2 * Math.PI) },
  glass: { label: 'Glass', hint: 'few, wide harmonics', frames: [partials({ 1: 1, 4: 0.18 }), partials({ 1: 1, 3: 0.3, 7: 0.2 }), partials({ 1: 0.8, 4: 0.5, 9: 0.3, 14: 0.12 }), partials({ 1: 0.7, 5: 0.4, 11: 0.35, 17: 0.25, 23: 0.15 })], phase: k => k * 1.1 % (2 * Math.PI) },
  bronze: { label: 'Bronze', hint: 'primes, dull to struck', frames: [0.9, 0.45, 0.1].map(p => k => [1, 2, 3, 5, 7, 11, 13, 17, 19, 23, 29].includes(k) ? Math.pow(k, -p) * (k === 1 ? 1 : 0.55) : 0), phase: k => (k * k * 2.1) % (2 * Math.PI) },
};
export const WAVE_NAMES = Object.keys(WAVES);

/** Build every wave for one sample rate: { classic: { frames, data: Float32Array }, … }. About a tenth of a second, once, before any sound. */
export function buildTables(fs) {
  const limit = limitFor(fs), out = {}, re = new Float64Array(SIZES[0]), im = new Float64Array(SIZES[0]);
  for (const name of WAVE_NAMES) {
    const w = WAVES[name], data = new Float32Array(FRAME * w.frames.length);
    for (let m = 0; m < MIPS; m++) {
      const H = HARMONICS[m], N = SIZES[m], f0 = limit / H / Math.pow(2, 0.25);             // the middle of the half octave this copy serves
      const sn = new Float64Array(H + 1), cs = new Float64Array(H + 1); for (let k = 1; k <= H; k++) { const p = w.phase(k); sn[k] = Math.sin(p); cs[k] = Math.cos(p); }
      for (let fi = 0; fi < w.frames.length; fi += 2) {                                      // two frames in one transform: the real part and the imaginary part
        re.fill(0, 0, N); im.fill(0, 0, N); const A = w.frames[fi], B = w.frames[fi + 1]; let ea = 0, eb = 0;
        for (let k = 1; k <= H; k++) {
          const a = A(k, f0), b = B ? B(k, f0) : 0; ea += a * a / 2; eb += b * b / 2;
          re[k] = (a * sn[k] + b * cs[k]) / 2; im[k] = (b * sn[k] - a * cs[k]) / 2; re[N - k] = (a * sn[k] - b * cs[k]) / 2; im[N - k] = (b * sn[k] + a * cs[k]) / 2;
        }
        fft(re, im, N);
        const ga = RMS / Math.sqrt(ea || 1), gb = RMS / Math.sqrt(eb || 1), oa = FRAME * fi + OFFSETS[m], ob = oa + FRAME;
        for (let i = 0; i < N; i++) data[oa + i] = re[i] * ga; data[oa + N] = data[oa];
        if (B) { for (let i = 0; i < N; i++) data[ob + i] = im[i] * gb; data[ob + N] = data[ob]; }
      }
    }
    out[name] = { frames: w.frames.length, data };
  }
  return out;
}

const SINE = 4096;
export const sineTable = new Float64Array(SINE + 1);
for (let i = 0; i <= SINE; i++) sineTable[i] = Math.sin(2 * Math.PI * i / SINE);
/** sin(2 pi x) for x from -64 to 100000 (turns, not radians); wrong by less than 3e-7. */
export function sin1(x) {
  const p = (x + 64) * SINE, k = p | 0, i = k & (SINE - 1), a = sineTable[i];
  return a + (sineTable[i + 1] - a) * (p - k);
}

/** Seeded random numbers: the same seed gives the same sound, always. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
