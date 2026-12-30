// Measuring sound with numbers: loudness, spectrum, pitch.  Used by the tests and by the page's own proof; nothing that
// plays depends on it.

/** Magnitude spectrum of a real signal (Blackman-Harris window), in dB relative to a full-scale sine. n: power of two. */
export function spectrum(x, from = 0, n = 32768) {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) { const t = 2 * Math.PI * i / n; re[i] = (x[from + i] || 0) * (0.35875 - 0.48829 * Math.cos(t) + 0.14128 * Math.cos(2 * t) - 0.01168 * Math.cos(3 * t)); }
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1; for (let k = 0; k < h; k++) { const wr = Math.cos(2 * Math.PI * k / len), wi = -Math.sin(2 * Math.PI * k / len); for (let i = k; i < n; i += len) { const j = i + h, a = re[j] * wr - im[j] * wi, b = re[j] * wi + im[j] * wr; re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b; } }
  }
  const out = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) out[i] = 20 * Math.log10(Math.hypot(re[i], im[i]) * 2 / n / 0.35875 + 1e-12);
  return out;
}
/** The strongest frequency near `about` (Hz), exact to a thousandth of a cent: found in the spectrum, then measured by
 *  how far its phase runs between two windows. Needs from + 1.25 n samples. */
export function pitchNear(x, fs, about, from = 0, n = 65536) {
  const s = spectrum(x, from, n), b = fs / n; let k = 0, best = -Infinity;
  for (let i = Math.max(2, Math.floor(about * 0.94 / b)); i <= Math.ceil(about * 1.06 / b); i++) if (s[i] > best) { best = s[i]; k = i; }
  const f = (k + 0.5 * (s[k - 1] - s[k + 1]) / (s[k - 1] - 2 * s[k] + s[k + 1])) * b, hop = n >> 2;
  const phase = at => { let c = 0, d = 0; for (let i = 0; i < n; i++) { const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / n) + 0.08 * Math.cos(4 * Math.PI * i / n), p = 2 * Math.PI * f * (at + i) / fs, v = x[from + at + i] * w; c += v * Math.cos(p); d -= v * Math.sin(p); } return Math.atan2(d, c); };
  let d = phase(hop) - phase(0); d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); return f + d / (2 * Math.PI * hop / fs);
}
export const cents = (a, b) => 1200 * Math.log2(a / b);

/** Loudness as broadcasters measure it (ITU-R BS.1770: weighted for the ear, quiet moments left out), in LUFS. */
export function loudness(L, R, fs) {
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const weigh = x => {
    let K = Math.tan(Math.PI * 1681.974450955533 / fs), Q = 0.7071752369554196, Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416), a0 = 1 + K / Q + K * K;
    const y = biquad(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
    K = Math.tan(Math.PI * 38.13547087602444 / fs); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K; return biquad(y, 1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  };
  const a = weigh(L), b = weigh(R), n = Math.round(fs * 0.4), hop = Math.round(fs * 0.1), z = [];
  for (let i = 0; i + n <= a.length; i += hop) { let s = 0; for (let k = i; k < i + n; k++) s += a[k] * a[k] + b[k] * b[k]; z.push(s / n); }
  const db = v => -0.691 + 10 * Math.log10(v + 1e-15), mean = q => q.reduce((s, v) => s + v, 0) / (q.length || 1);
  let g = z.filter(v => db(v) > -70); const rel = db(mean(g)) - 10; g = g.filter(v => db(v) > rel); return db(mean(g));
}

/** Play a list of [seconds, message] into a core and return the samples. */
export function render(synth, secs, events = [], quantum = 128) {
  const n = Math.ceil(secs * synth.fs / quantum) * quantum, L = new Float32Array(n), R = new Float32Array(n), q = [...events].sort((a, b) => a[0] - b[0]); let k = 0;
  for (let i = 0; i < n; i += quantum) { while (k < q.length && q[k][0] * synth.fs <= i) synth.handle(q[k++][1]); synth.process(L.subarray(i, i + quantum), R.subarray(i, i + quantum)); }
  return { L, R, fs: synth.fs };
}
/** The phrase every patch is judged by: a chord and a few single notes in the family's own register, or a bar of drums. */
export function phrase(patch) {
  const on = (t, n, v, d) => [[t, { t: 'on', n, v }], [t + d, { t: 'off', n }]];
  if (patch.kind === 'drums') return [0, 0.5, 1, 1.5, 2, 2.5].flatMap((t, i) => [on(t, i % 2 ? 38 : 36, 0.9, 0.1), on(t, 42, 0.6, 0.1), on(t + 0.25, 42, 0.5, 0.1)].flat());
  const base = patch.family === 'basses' || patch.family === 'drones' ? 48 : 60;
  if (patch.family === 'basses') return [0, 0.5, 1, 1.5, 2, 2.5].flatMap((t, i) => on(t, base + [0, 0, 7, 5, 3, -5][i], 0.8, 0.45));
  if (patch.play.mode !== 'poly') return [0, 1, 2].flatMap((t, i) => on(t, base + [7, 10, 12][i], 0.8, 0.95));
  return [0, 4, 7, 12].flatMap(d => on(0, base + d, 0.8, 3)).concat(patch.family === 'drones' ? [] : on(1.5, base + 16, 0.9, 1.5));
}
export function phraseFor(synth, patch) {
  synth.reset(); synth.handle({ t: 'patch', part: 'keys', patch }); synth.reset();
  const t0 = performance.now(), { L, R, fs } = render(synth, 5, phrase(patch)), load = (performance.now() - t0) / 50;
  let peak = 0; for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const s = spectrum(L, Math.round(fs * 0.4), 32768); let p = 0, m = 0; for (let i = 1; i < s.length; i++) { const e = Math.pow(10, s[i] / 10); p += e; m += e * i * fs / 32768; }
  return { lufs: loudness(L, R, fs), peak, load, centroid: m / p, L, R, squeeze: synth.limiter.lowest };
}
