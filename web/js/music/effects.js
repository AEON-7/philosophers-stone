// The effects, each made by code: drive, chorus, delay, a marble hall, and the limiter that guards ears and speakers.
// Plain samples in place (blocks of 16), no Web Audio, no recordings of rooms.
import { sin1, rng } from './tables.js';

// ---- half-band filter: twice the rate and back, for everything that makes new overtones (FM, drive)
const TAPS = 47, MID = 23, HB = new Float64Array(12);                 // only every other tap is not zero
{
  const i0 = x => { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= (x / 2 / k) ** 2; s += t; } return s; };
  let sum = 0;
  for (let j = 0; j < 12; j++) { const d = 2 * j + 1; HB[j] = Math.sin(Math.PI * d / 2) / (Math.PI * d) * i0(7 * Math.sqrt(1 - (d / 24) ** 2)) / i0(7); sum += 2 * HB[j]; }
  for (let j = 0; j < 12; j++) HB[j] *= 0.5 / sum;
}
export class Halfband {
  constructor(n = 16) { this.n = n; this.b = new Float64Array(TAPS - 1 + 2 * n); }
  reset() { this.b.fill(0); }
  /** x: 2n samples at twice the rate -> out: n. */
  down(x, out) {
    const b = this.b, h = TAPS - 1, n = this.n;
    for (let i = 0; i < 2 * n; i++) b[h + i] = x[i];
    for (let i = 0; i < n; i++) {
      const c = i * 2 + 1 + MID; let y = 0.5 * b[c];
      for (let j = 0; j < 12; j++) y += HB[j] * (b[c - 2 * j - 1] + b[c + 2 * j + 1]);
      out[i] = y;
    }
    b.copyWithin(0, 2 * n, 2 * n + h);
  }
  /** x: n samples -> out: 2n at twice the rate. */
  up(x, out) {
    const b = this.b, h = 24, n = this.n;                              // 24 samples of the past
    for (let i = 0; i < n; i++) b[h + i] = x[i];
    for (let i = 0; i < n; i++) {
      const c = i + 12; out[i * 2] = b[c]; let y = 0;
      for (let j = 0; j < 12; j++) y += HB[j] * (b[c - j] + b[c + j + 1]);
      out[i * 2 + 1] = 2 * y;
    }
    b.copyWithin(0, n, n + h);
  }
}

/** Soft saturation at four times the rate, with the curve's exact average between samples, so that even full drive on a
 *  high note keeps what does not belong 60 dB down. */
const LATE = 35;                                                       // samples the two pairs of filters take
class Drive {
  constructor() {
    this.ch = [0, 1].map(() => ({ u: new Halfband(16), u2: new Halfband(32), d2: new Halfband(32), d: new Halfband(16), x: 0, F: 0, odd: 0, dry: new Float32Array(16 + LATE) }));
    this.t = new Float64Array(32); this.t4 = new Float64Array(64); this.w = new Float64Array(16); this.g = 1; this.m = 0; this.since = 0;
  }
  reset() { this.since = 0; for (const c of this.ch) { for (const f of [c.u, c.u2, c.d2, c.d]) f.reset(); c.x = 0; c.F = 0; c.odd = 0; c.dry.fill(0); } }
  run(L, R, amount, mix) {
    const g1 = Math.pow(10, amount * 2), g0 = this.g, m0 = this.m, t = this.t, t4 = this.t4, w = this.w;
    for (let c = 0; c < 2; c++) {
      const s = c ? R : L, q = this.ch[c], D = q.dry; let x0 = q.x, F0 = q.F;
      q.u.up(s, t); q.u2.up(t, t4);
      for (let i = 0; i < 64; i++) {
        const g = g0 + (g1 - g0) * (i + 1) / 64, x = t4[i] * g * 1.6, a = Math.abs(x), F = a + Math.log1p(Math.exp(-2 * a)) - 0.6931471805599453, d = x - x0;
        t4[i] = (Math.abs(d) > 1e-4 ? (F - F0) / d : Math.tanh((x + x0) / 2)) / (1.6 * Math.pow(g, 0.62)); x0 = x; F0 = F;
      }
      q.x = x0; q.F = F0; q.d2.down(t4, t);
      const last = t[31]; for (let i = 31; i > 0; i--) t[i] = t[i - 1]; t[0] = q.odd; q.odd = last;                          // half a sample more, to land on a whole one
      q.d.down(t, w);
      for (let i = 0; i < 16; i++) D[LATE + i] = s[i];
      for (let i = 0; i < 16; i++) {
        const m = m0 + (mix - m0) * (i + 1) / 16, y = w[i] * m + D[i] * (1 - m);                                              // the dry way waits as long as the wet one
        const f = Math.max(0, Math.min(1, (this.since + i - 48) / 48)); s[i] += (y - s[i]) * f;                               // turned on while sounding: blended in, not cut in
      }
      D.copyWithin(0, 16, 16 + LATE);
    }
    this.g = g1; this.m = mix; if (this.since < 1000) this.since += 16;
  }
}

class Line {                                                           // a delay line of a power of two
  constructor(n) { this.n = 1 << Math.ceil(Math.log2(n + 4)); this.b = new Float32Array(this.n); this.m = this.n - 1; this.w = 0; }
  clear() { this.b.fill(0); this.w = 0; }
  put(x) { this.b[this.w] = x; this.w = (this.w + 1) & this.m; }
  at(d) { const p = this.w - 1 - d + this.n * 2, i = Math.floor(p), f = p - i, a = this.b[i & this.m]; return a + (this.b[(i + 1) & this.m] - a) * f; }
  whole(d) { return this.b[(this.w - 1 - d + this.n) & this.m]; }
}

class Chorus {
  constructor(fs) { this.fs = fs; this.l = new Line(fs * 0.04); this.r = new Line(fs * 0.04); this.p = 0; }
  reset() { this.l.clear(); this.r.clear(); this.p = 0; }
  run(L, R, rate, depth, mix) {
    const fs = this.fs, D = 0.006 * depth * fs, C = 0.012 * fs, inc = rate / fs, dry = 1 - 0.35 * mix, wet = 0.62 * mix;
    for (let i = 0; i < L.length; i++) {
      const p = this.p; this.p += inc; if (this.p >= 1) this.p -= 1;
      const a = sin1(p), b = sin1(p + 0.25);
      const w1 = this.l.at(C + D * a), w2 = this.l.at(C * 1.4 - D * b * 0.8), w3 = this.r.at(C - D * a), w4 = this.r.at(C * 1.4 + D * b * 0.8);
      this.l.put(L[i]); this.r.put(R[i]);
      L[i] = L[i] * dry + (w1 + w4) * wet; R[i] = R[i] * dry + (w3 + w2) * wet;
    }
  }
}

class Delay {
  constructor(fs) { this.fs = fs; this.l = new Line(fs * 2); this.r = new Line(fs * 2); this.d = 0; this.a = 0; this.b = 0; }
  reset() { this.l.clear(); this.r.clear(); this.d = 0; this.a = 0; this.b = 0; }
  run(L, R, secs, fb, damp, cross, mix) {
    const want = Math.min(1.95, Math.max(0.01, secs)) * this.fs; if (!this.d) this.d = want;
    const k = 1 - 0.85 * damp, ease = 1 - Math.exp(-1 / (0.08 * this.fs)), s = cross, q = 1 - cross;
    for (let i = 0; i < L.length; i++) {
      this.d += (want - this.d) * ease;
      const l = this.l.at(this.d), r = this.r.at(this.d);
      this.a += (l - this.a) * k; this.b += (r - this.b) * k;
      const m = (L[i] + R[i]) * 0.5;
      this.l.put(L[i] * q + m * s + (this.a * q + this.b * s) * fb + 1e-18); this.r.put(R[i] * q + (this.b * q + this.a * s) * fb + 1e-18);
      L[i] += l * mix; R[i] += r * mix;
    }
  }
}

/** The marble hall: four small diffusers a side, then eight long lines that feed one another through a mixing matrix
 *  that neither adds nor loses energy.  Each line loses exactly what makes the whole fall by 60 dB in `time`. */
const HALL = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0797], DIFF = [0.0043, 0.0071, 0.0113, 0.0167];
class Hall {
  constructor(fs) {
    this.fs = fs; this.pre = new Line(fs * 0.13); this.preR = new Line(fs * 0.13);
    this.df = [0, 1].map(c => DIFF.map(t => new Line(Math.round(t * fs * (c ? 1.07 : 1)))));
    this.dl = [0, 1].map(c => DIFF.map(t => Math.round(t * fs * (c ? 1.07 : 1))));
    this.lines = HALL.map(t => new Line(t * 2.05 * fs)); this.lp = new Float64Array(8); this.o = new Float64Array(8); this.g = new Float64Array(8); this.size = 0; this.p = 0; this.hl = 0; this.hr = 0;
  }
  reset() { this.pre.clear(); this.preR.clear(); for (const d of this.df) for (const l of d) l.clear(); for (const l of this.lines) l.clear(); this.lp.fill(0); this.size = 0; this.p = 0; this.hl = 0; this.hr = 0; }
  run(L, R, time, size, damp, pre, mix) {
    const fs = this.fs, o = this.o, lp = this.lp, g = this.g, k = 1 - 0.9 * damp; if (!this.size) this.size = size;
    this.size += (size - this.size) * 0.002;
    for (let j = 0; j < 8; j++) g[j] = Math.pow(10, -3 * HALL[j] * this.size / time);
    const pd = Math.round(pre * fs), hpk = 2 * Math.PI * 90 / fs, wobble = 0.00022 * fs;
    for (let i = 0; i < L.length; i++) {
      this.pre.put(L[i]); this.preR.put(R[i]);
      let x = this.pre.whole(pd), y = this.preR.whole(pd);
      this.hl += (x - this.hl) * hpk; this.hr += (y - this.hr) * hpk; x -= this.hl; y -= this.hr;      // no mud under the marble
      for (let c = 0; c < 2; c++) { let v = c ? y : x; for (let n = 0; n < 4; n++) { const l = this.df[c][n], z = l.whole(this.dl[c][n] - 1), u = v + 0.62 * z; l.put(u + 1e-18); v = z - 0.62 * u; } if (c) y = v; else x = v; }
      this.p += 0.31 / fs; if (this.p >= 1) this.p -= 1;
      const w = sin1(this.p) * wobble, w2 = sin1(this.p + 0.37) * wobble; let sum = 0;
      for (let j = 0; j < 8; j++) { const d = HALL[j] * this.size * fs + (j === 1 ? w : j === 4 ? -w : j === 6 ? w2 : j === 3 ? -w2 : 0); lp[j] += (this.lines[j].at(d) * g[j] - lp[j]) * k; o[j] = lp[j]; sum += o[j]; }
      sum *= 0.25;
      for (let j = 0; j < 8; j++) this.lines[j].put(o[j] - sum + (j & 1 ? y : x) * 0.45);
      const wl = o[0] - o[2] + o[4] - o[6] + 0.4 * (o[1] - o[5]), wr = o[1] - o[3] + o[5] - o[7] + 0.4 * (o[2] - o[4]);
      L[i] = L[i] * (1 - 0.4 * mix) + wl * mix * 0.9; R[i] = R[i] * (1 - 0.4 * mix) + wr * mix * 0.9;
    }
  }
}

/** One part's whole chain. It costs nothing while nothing sounds in it. */
export class Chain {
  constructor(fs) { this.fs = fs; this.drive = new Drive(); this.chorus = new Chorus(fs); this.delay = new Delay(fs); this.hall = new Hall(fs); this.quiet = Infinity; this.s = null; this.dirty = false; }
  /** Nothing left ringing? */
  get idle() { return this.quiet > this.fs * 2.3; }                    // longer than the longest echo
  reset() { if (this.dirty) { this.drive.reset(); this.chorus.reset(); this.delay.reset(); this.hall.reset(); } this.dirty = false; this.quiet = Infinity; this.s = null; }
  run(L, R, patch, secs, sounding) {
    if (sounding) this.quiet = 0; else if (this.idle) return false;
    this.dirty = true;
    const p = this.p || (this.p = new Float64Array(10)); let q = patch.drive; p[0] = q.amount; p[1] = q.mix; q = patch.chorus; p[2] = q.mix; p[3] = q.depth; q = patch.delay; p[4] = q.mix; p[5] = q.feedback; p[6] = q.damp; p[7] = q.spread; q = patch.reverb; p[8] = q.mix; p[9] = q.damp;
    const s = this.s || (this.s = p.slice()); for (let i = 0; i < 10; i++) if (s[i] !== p[i]) { s[i] += (p[i] - s[i]) * 0.02; if (Math.abs(s[i] - p[i]) < 1e-5) s[i] = p[i]; }
    if (s[0] > 0) this.drive.run(L, R, s[0], s[1]); else this.drive.since = 0;
    if (s[2] > 0) this.chorus.run(L, R, patch.chorus.rate, s[3], s[2]);
    if (s[4] > 0) this.delay.run(L, R, secs, s[5], s[6], s[7], s[4]);
    if (s[8] > 0) this.hall.run(L, R, patch.reverb.time, patch.reverb.size, s[9], patch.reverb.pre, s[8]);
    if (!sounding) { let top = 0; for (let i = 0; i < L.length; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); if (top > 3e-6) this.quiet = 0; else { this.quiet += L.length; } }
    return true;
  }
}

/** Takes away a standing offset (under 6 Hz), which nobody hears and which eats a speaker's travel. */
export class Level {
  constructor(fs) { this.k = 1 - 2 * Math.PI * 6 / fs; this.z = new Float64Array(4); }
  run(L, R) {
    const z = this.z, k = this.k;
    for (let i = 0; i < L.length; i++) { let v = L[i] - z[0] + k * z[1]; z[0] = L[i]; z[1] = v; L[i] = v; v = R[i] - z[2] + k * z[3]; z[2] = R[i]; z[3] = v; R[i] = v; }
    if (!(Math.abs(z[1]) + Math.abs(z[3]) < 1e6)) z.fill(0);
  }
}

/** Looks 2 ms ahead: the gain is already down when a peak arrives, so nothing is over CEILING and nothing is clipped.
 *  (Smallest allowed gain over the window, let go slowly, then averaged over the same window.) */
export const CEILING = 0.84;                                           // -1.5 dBFS
export class Limiter {
  constructor(fs) {
    this.n = Math.round(fs * 0.002); const n = this.n; this.l = new Float64Array(n + 1); this.r = new Float64Array(n + 1); this.w = 0;
    this.qv = new Float64Array(n + 2); this.qt = new Float64Array(n + 2); this.h = 0; this.c = 0; this.t = 0;      // the falling queue of the window's minimum
    this.e = 1; this.box = new Float64Array(n).fill(1); this.sum = n; this.rel = 1 - Math.exp(-1 / (0.12 * fs)); this.gain = 1; this.lowest = 1;
  }
  run(L, R, from, n) {
    const N = this.n, cap = N + 2;
    for (let i = from; i < from + n; i++) {
      let x = L[i], y = R[i];
      if (!(Math.abs(x) < 1e6)) x = 0; if (!(Math.abs(y) < 1e6)) y = 0;                        // never pass a broken number on
      const p = Math.max(Math.abs(x), Math.abs(y)), need = p > CEILING ? CEILING / p : 1, t = this.t++;
      while (this.c > 0 && this.qv[(this.h + this.c - 1) % cap] >= need) this.c--;
      const at = (this.h + this.c) % cap; this.qv[at] = need; this.qt[at] = t; this.c++;
      while (this.qt[this.h] < t - N) { this.h = (this.h + 1) % cap; this.c--; }
      const low = this.qv[this.h]; this.e += (1 - this.e) * this.rel; if (low < this.e) this.e = low;
      const b = t % N; this.sum += this.e - this.box[b]; this.box[b] = this.e;
      if (b === 0) { let s = 0; for (let j = 0; j < N; j++) s += this.box[j]; this.sum = s; }
      const g = Math.min(1, this.sum / N); this.gain = g; if (g < this.lowest) this.lowest = g;
      this.l[this.w] = x; this.r[this.w] = y; this.w = (this.w + 1) % (N + 1);
      L[i] = Math.max(-CEILING, Math.min(CEILING, this.l[this.w] * g)); R[i] = Math.max(-CEILING, Math.min(CEILING, this.r[this.w] * g));
    }
  }
}
