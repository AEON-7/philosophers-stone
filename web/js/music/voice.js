// One voice of the synthesizer, and one drum.  Plain numbers in, samples out; no Web Audio.
//
// Sound is made in blocks of 16 samples (0.33 ms at 48 kHz).  Envelopes, LFOs, the matrix and pitch are worked out once
// a block; whatever would click if it jumped (gains, the filter's cutoff) is drawn as a straight line across the block.
import { FRAME, OFFSETS, SIZES, mipFor, sin1, rng } from './tables.js';
const BITS = SIZES.map(s => Math.log2(s));
import { Halfband } from './effects.js';
import { SOURCES, TARGETS, VIAS, SYNC_BEATS } from './patch.js';

export const BLOCK = 16;
const FADE = 0.006;                                                    // a stolen voice leaves in 6 ms
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const T = Object.fromEntries(TARGETS.map((t, i) => [t, i])), S = Object.fromEntries(SOURCES.map((s, i) => [s, i]));

const tmpL = new Float64Array(BLOCK), tmpR = new Float64Array(BLOCK), over = new Float64Array(BLOCK * 2), fmOut = new Float64Array(BLOCK);

/** Add one oscillator to the left (and right) sum. The phase is a 32-bit whole number that wraps by itself; gains are
 *  drawn as lines. Four plain loops, because this is where nearly all the time goes. */
function addWave(t, o1, o2, mix, bits, ph, inc, gL, dL, gR, dR, stereo) {
  const sh = 32 - bits, mask = (1 << sh) - 1, k = 1 / (1 << sh), L = tmpL, R = tmpR;
  if (mix > 0) {
    if (stereo) for (let i = 0; i < BLOCK; i++) { const p = ph >>> sh, f = (ph & mask) * k, a = o1 + p, b = o2 + p, x = t[a], y = t[b], u = x + (t[a + 1] - x) * f, w = u + (y + (t[b + 1] - y) * f - u) * mix; L[i] += w * gL; R[i] += w * gR; gL += dL; gR += dR; ph = (ph + inc) | 0; }
    else for (let i = 0; i < BLOCK; i++) { const p = ph >>> sh, f = (ph & mask) * k, a = o1 + p, b = o2 + p, x = t[a], y = t[b], u = x + (t[a + 1] - x) * f; L[i] += (u + (y + (t[b + 1] - y) * f - u) * mix) * gL; gL += dL; ph = (ph + inc) | 0; }
  } else if (stereo) for (let i = 0; i < BLOCK; i++) { const a = o1 + (ph >>> sh), x = t[a], w = x + (t[a + 1] - x) * ((ph & mask) * k); L[i] += w * gL; R[i] += w * gR; gL += dL; gR += dR; ph = (ph + inc) | 0; }
  else for (let i = 0; i < BLOCK; i++) { const a = o1 + (ph >>> sh), x = t[a]; L[i] += (x + (t[a + 1] - x) * ((ph & mask) * k)) * gL; gL += dL; ph = (ph + inc) | 0; }
  return ph;
}

/** What a voice needs from a patch, as flat numbers (worked out when the patch or a knob changes, not per block). */
export function compile(patch, fs, tables) {
  const per = BLOCK / fs, c = { patch, kind: patch.kind };
  const env = e => ({ a: 1 - Math.exp(-per * Math.log(5) / Math.max(0.001, e.a)), d: Math.exp(-per * 6.908 / e.d), s: e.s, r: Math.exp(-per * 6.908 / e.r) });
  c.envs = [env(patch.amp), env(patch.env2), env(patch.env3)];
  const osc = o => {
    const U = o.unison, ratio = new Float64Array(7), left = new Float64Array(7), right = new Float64Array(7);
    for (let u = 0; u < U; u++) { const s = U > 1 ? u / (U - 1) * 2 - 1 : 0, pan = s * o.spread * (u & 1 ? -1 : 1); ratio[u] = Math.pow(2, o.detune * s * (0.9 + 0.1 * s * s) / 1200); left[u] = Math.sqrt((1 - pan) / U); right[u] = Math.sqrt((1 + pan) / U); }
    return { data: tables[o.wave].data, frames: tables[o.wave].frames, formant: o.wave === 'choir' || o.wave === 'strings' || o.wave === 'reed', semis: o.oct * 12 + o.semi + o.cents / 100, unison: U, spread: o.spread, top: ratio[U - 1], ratio, left, right };
  };
  c.a = osc(patch.a); c.b = osc(patch.b);
  c.lfos = [patch.lfo1, patch.lfo2].map(l => ({ shape: l.shape, rate: l.rate, beats: SYNC_BEATS[l.sync], fade: l.fade, free: l.restart === 'free' }));
  c.mods = patch.mods.filter(m => m.src !== 'none' && m.dst !== 'none' && m.amt !== 0).map(m => ({ src: S[m.src], dst: T[m.dst], amt: m.amt, via: VIAS.indexOf(m.via) }));
  const f = patch.fm;
  c.fm = { algo: f.algo, semis: f.oct * 12, r: [f.r1, f.r2, f.r3, f.r4], l: [f.l1, f.l2, f.l3, f.l4], env: [1, 2, 3, 4].map(i => env({ a: f['a' + i], d: f['d' + i], s: f['s' + i], r: patch.amp.r })) };
  c.mode = patch.filter.mode; c.fenv = patch.filter.env; c.fkey = patch.filter.key;
  c.poly = patch.play.mode === 'poly'; c.legato = patch.play.mode === 'legato'; c.voices = patch.play.voices;
  c.glide = patch.play.glide > 0.001 ? Math.exp(-per * 4 / patch.play.glide) : 0;
  c.bend = patch.play.bend; c.touch = patch.play.touch; c.drift = patch.play.drift;
  return c;
}
/** The knobs that are eased (about 15 ms) so that turning them never zips: the order is shared with synth.js. */
export const EASED = ['a.level', 'b.level', 'fm.level', 'noise.level', 'a.morph', 'b.morph', 'fm.index', 'fm.feedback', 'filter.cutoff', 'filter.res', 'noise.color'];

// how the four FM operators are wired: for each, who bends 1, 2 and 3 (bit masks), and which are heard
const ALGOS = [
  { m: [2, 4, 8, 0], out: 1 }, { m: [2, 0, 8, 0], out: 1 | 4 }, { m: [2 | 4 | 8, 0, 0, 0], out: 1 },
  { m: [8, 8, 8, 0], out: 1 | 2 | 4 }, { m: [2, 0, 0, 0], out: 1 | 4 | 8 }, { m: [0, 0, 0, 0], out: 15 },
];

export class Voice {
  constructor(fs) {
    this.fs = fs; this.on = false; this.part = null;
    this.phA = new Int32Array(7); this.phB = new Int32Array(7); this.gA = new Float64Array(14); this.gB = new Float64Array(14);
    this.ev = new Float64Array(3); this.es = new Uint8Array(3); this.oe = new Float64Array(4); this.os = new Uint8Array(4); this.op = new Float64Array(4);
    this.lp = new Float64Array(2); this.lv = new Float64Array(2); this.mod = new Float64Array(TARGETS.length); this.src = new Float64Array(SOURCES.length); this.via = new Float64Array(VIAS.length);
    this.z = new Float64Array(8); this.half = new Halfband();
    this.mipA = 0; this.mipB = 0; this.fadeStep = 1 / Math.ceil(FADE * fs / BLOCK);
  }

  start(part, note, vel, seed, from) {
    const c = part.c, r = rng(seed);
    this.part = part; this.note = note; this.vel = vel; this.held = true; this.on = true; this.age = 0; this.fade = 1; this.leaving = false; this.seed = seed;
    this.pitch = from ?? note; this.target = note;
    for (let i = 0; i < 7; i++) { this.phA[i] = c.poly || c.a.unison > 1 ? r() * 4294967296 : 0; this.phB[i] = c.poly || c.b.unison > 1 ? r() * 4294967296 : 0; }
    this.uA = c.a.unison; this.uB = c.b.unison;
    this.stereo = (this.uA > 1 && c.a.spread > 0) || (this.uB > 1 && c.b.spread > 0);
    this.gA.fill(0); this.gB.fill(0); this.gF = 0; this.gN = 0; this.gOut = 0; this.gOutR = 0;
    this.ev.fill(0); this.es.fill(0); this.oe.fill(0); this.os.fill(0); this.op.fill(0); this.fb1 = 0; this.fb2 = 0;
    this.lp.fill(0); this.lv.fill(0); this.mod.fill(0); this.z.fill(0); this.half.reset(); this.pink = 0; this.g = -1; this.k = 2;
    this.rand = r() * 2 - 1; this.driftA = r() * 6.28; this.driftB = r() * 6.28; this.ns = (seed ^ 0x9E3779B9) | 1; this.mipA = -1; this.mipB = -1;
    this.first = true;
  }
  /** Mono and legato playing: the same voice moves to another note. */
  move(note, vel, again) { this.target = note; this.note = note; this.held = true; if (again) { this.vel = vel; this.es.fill(0); this.os.fill(0); } }
  release() { this.held = false; }
  leave() { this.leaving = true; }

  env(v, s, i, e) {                                                    // one envelope, one block on
    if (!this.held) { v[i] *= e.r; if (v[i] < 1e-5) v[i] = 0; s[i] = 3; return v[i]; }
    if (s[i] === 3) s[i] = 0;
    if (s[i] === 0) { v[i] += (1.25 - v[i]) * e.a; if (v[i] >= 1) { v[i] = 1; s[i] = 1; } } else v[i] = e.s + (v[i] - e.s) * e.d;
    return v[i];
  }
  lfo(i, l, bpm, add) {
    const secs = this.age * BLOCK / this.fs, rate = (l.beats ? bpm / 60 / l.beats : l.rate) * Math.pow(2, add * 4);
    let p;
    if (l.free) p = this.part.freePhase[i]; else { p = this.lp[i]; this.lp[i] += rate * BLOCK / this.fs; }
    const cyc = Math.floor(p), x = p - cyc; let y;
    if (l.shape === 'sine') y = sin1(x); else if (l.shape === 'triangle') y = x < 0.25 ? 4 * x : x < 0.75 ? 2 - 4 * x : 4 * x - 4;
    else if (l.shape === 'saw') y = 1 - 2 * x; else if (l.shape === 'square') y = x < 0.5 ? 1 : -1;
    else { let h = Math.imul(cyc + 1, 0x45D9F3B) ^ this.part.seed ^ (i * 977); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); y = ((h ^ (h >>> 13)) >>> 0) / 2147483648 - 1; }
    if (l.fade > 0 && secs < l.fade) y *= secs / l.fade;
    this.lv[i] += (y - this.lv[i]) * (this.first ? 1 : l.shape === 'sine' || l.shape === 'triangle' ? 1 : 0.2);   // corners rounded over a millisecond or two
    return this.lv[i];
  }

  /** Render one block into L, R. Returns false when the voice has ended. */
  render(L, R) {
    const part = this.part, c = part.c, e = part.eased, src = this.src, mod = this.mod, fs = this.fs;
    // ---- movement: envelopes, LFOs, the matrix
    const amp0 = this.ev[0], amp = this.env(this.ev, this.es, 0, c.envs[0]);
    src[1] = this.env(this.ev, this.es, 1, c.envs[1]); src[2] = this.env(this.ev, this.es, 2, c.envs[2]);
    src[3] = this.lfo(0, c.lfos[0], part.bpm, mod[15]); src[4] = this.lfo(1, c.lfos[1], part.bpm, mod[16]);
    src[5] = this.vel; src[6] = (this.note - 60) / 48; src[7] = part.wheel; src[8] = part.pressure; src[9] = this.rand;
    this.via[0] = 1; this.via[1] = part.wheel; this.via[2] = part.pressure; this.via[3] = this.vel; this.via[4] = src[2];
    mod.fill(0);
    for (let i = 0; i < c.mods.length; i++) { const m = c.mods[i]; mod[m.dst] += src[m.src] * this.via[m.via] * (m.dst <= 3 ? m.amt * Math.abs(m.amt) * 24 : m.amt); }
    // ---- pitch
    this.pitch = c.glide ? this.target + (this.pitch - this.target) * c.glide : this.target;
    const t = this.age * BLOCK / fs, dr = c.drift * 0.05;
    const pitch = this.pitch + part.bendNow * c.bend + mod[1];
    // ---- the sources
    tmpL.fill(0); if (this.stereo) tmpR.fill(0);
    this.osc(c.a, this.phA, this.gA, this.uA, pitch + c.a.semis + mod[2] + dr * Math.sin(t * 0.9 + this.driftA), clamp1(e[0] + mod[6]), clamp1(e[4] + mod[4]), 0);
    this.osc(c.b, this.phB, this.gB, this.uB, pitch + c.b.semis + mod[3] + dr * Math.sin(t * 0.7 + this.driftB), clamp1(e[1] + mod[7]), clamp1(e[5] + mod[5]), 1);
    const gf = clamp1(e[2] + mod[8]);
    if (gf > 0 || this.gF > 0) this.fm(c.fm, mtof(pitch + c.fm.semis), gf, Math.max(0, e[6] + mod[10]), e[7]);
    const gn = clamp1(e[3] + mod[9]);
    if (gn > 0 || this.gN > 0) {
      const d = (gn - this.gN) / BLOCK, col = 0.02 + 0.98 * e[10] * e[10], up = 0.32 / Math.sqrt(col); let g = this.gN, s = this.ns, p = this.pink;
      for (let i = 0; i < BLOCK; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; p += (s / 2147483648 - p) * col; const y = p * g * up; g += d; tmpL[i] += y; if (this.stereo) tmpR[i] += y; }
      this.ns = s; this.pink = p; this.gN = gn;
    }
    // ---- filter
    if (c.mode !== 'off') {
      const oct = e[8] + src[1] * c.fenv * 8 + mod[11] * 8 + (this.pitch - 60) / 12 * c.fkey;
      const g1 = Math.tan(Math.PI * Math.min(0.45 * fs, Math.max(16, Math.pow(2, oct))) / fs), k1 = 2 - 1.9 * clamp1(e[9] + mod[12]);
      const g0 = this.g < 0 ? g1 : this.g, k0 = this.first ? k1 : this.k;
      this.filter(tmpL, 0, c.mode, g0, g1, k0, k1); if (this.stereo) this.filter(tmpR, 4, c.mode, g0, g1, k0, k1);
      this.g = g1; this.k = k1;
    }
    // ---- loudness, place and a clean way out
    if (this.leaving) this.fade = Math.max(0, this.fade - this.fadeStep);
    const v = (1 - c.touch + c.touch * this.vel * this.vel) * Math.max(0, Math.min(2, 1 + mod[14])) * this.fade * this.fade * (3 - 2 * this.fade);
    const pan = Math.max(-1, Math.min(1, mod[13])), gL = amp * v * Math.min(1, 1 - pan), gR = amp * v * Math.min(1, 1 + pan);
    let l = this.gOut, r = this.gOutR; const dl = (gL - l) / BLOCK, dR = (gR - r) / BLOCK, B = this.stereo ? tmpR : tmpL;
    for (let i = 0; i < BLOCK; i++) { l += dl; r += dR; L[i] += tmpL[i] * l; R[i] += B[i] * r; }
    this.gOut = gL; this.gOutR = gR; this.level = Math.max(amp, amp0) * v;
    this.age++; this.first = false;
    if ((!this.held && amp === 0) || (this.leaving && this.fade === 0)) { this.on = false; return false; }
    return true;
  }

  osc(o, ph, gains, U, pitch, level, morph, which) {
    let silent = level === 0; if (silent) for (let u = 0; u < U * 2; u++) if (gains[u] !== 0) silent = false;
    if (silent) return;
    let x = morph * (o.frames - 1); const near = Math.round(x); if (Math.abs(x - near) < 0.002) x = near;                // on a stored frame: half the work
    const f0 = mtof(pitch), fr = Math.min(o.frames - 1, x | 0), mix = fr < o.frames - 1 ? x - fr : 0;
    let m = mipFor(f0 * o.top, this.part.limit); const was = which ? this.mipB : this.mipA;
    if (o.formant && was >= 0 && m < was && mipFor(f0 * 1.07, this.part.limit) === was) m = was;    // no fluttering at an edge
    if (which) this.mipB = m; else this.mipA = m;
    const o1 = FRAME * fr + OFFSETS[m], o2 = o1 + (mix > 0 ? FRAME : 0), step = f0 / this.fs * 4294967296;
    for (let u = 0; u < U; u++) {
      const gL = level * o.left[u], gR = level * o.right[u];
      if (this.first) { gains[u * 2] = gL; gains[u * 2 + 1] = gR; }
      const a = gains[u * 2], b = gains[u * 2 + 1];
      ph[u] = addWave(o.data, o1, o2, mix, BITS[m], ph[u], Math.min(2.1e9, step * o.ratio[u]) | 0, a, (gL - a) / BLOCK, b, (gR - b) / BLOCK, this.stereo);
      gains[u * 2] = gL; gains[u * 2 + 1] = gR;
    }
  }

  /** Four sine operators at twice the sample rate. Their depth is held back on high notes so that the outermost side
   *  tones stay inside what twice the rate can carry; the half-band filter then removes all above hearing. */
  fm(q, f0, gain, index, fb) {
    const A = ALGOS[q.algo - 1], op = this.op, oe = this.oe, fs2 = this.fs * 2, inc = this.inc || (this.inc = new Float64Array(4)), g0 = this.fg || (this.fg = new Float64Array(4)), dg = this.fd || (this.fd = new Float64Array(4));
    let heard = 0, top = 0; for (let i = 0; i < 4; i++) { const f = f0 * q.r[i]; inc[i] = Math.min(0.45, f / fs2); if (A.out & (1 << i)) { heard++; if (f > top) top = f; } }
    // how far the tones reach: each operator adds its own pitch and, times its depth, everything the one behind it has
    const lim = this.fs * 0.92, room = Math.max(0, lim - top), D = this.dep || (this.dep = new Float64Array(4)), W = this.wid || (this.wid = new Float64Array(4));
    for (let i = 0; i < 4; i++) D[i] = A.out & (1 << i) ? 0 : q.l[i] * index * 8 * Math.max(oe[i], this.first ? 1 : 0);
    const reach = s => { let far = 0; for (let i = 3; i >= 0; i--) { let w = f0 * q.r[i] * (i === 3 ? 1 + 6 * fb * s : 1); for (let j = i + 1; j < 4; j++) if (A.m[i] & (1 << j) && D[j] > 0) w += (D[j] * s + (D[j] * s > 0.02 ? 1 : 0)) * W[j]; W[i] = w; if (A.out & (1 << i) && w > far) far = w; } return far; };
    let s = 1; if (reach(1) > lim) { let a = 0, b = 1; for (let k = 0; k < 7; k++) { s = (a + b) / 2; if (reach(s) > lim) b = s; else a = s; } s = a; }
    for (let i = 0; i < 4; i++) {
      const was = oe[i], now = this.env(oe, this.os, i, q.env[i]), car = A.out & (1 << i);
      const k = car ? q.l[i] * 0.283 / Math.sqrt(heard) : q.l[i] * index * 8 / 6.2832 * s;
      g0[i] = this.first ? was * k : this.fk?.[i] ?? was * k; dg[i] = (now * k - g0[i]) / over.length; (this.fk ||= new Float64Array(4))[i] = now * k;
    }
    const m0 = A.m[0], m1 = A.m[1], m2 = A.m[2], O = A.out, fbk = fb * 0.16 * s * Math.min(1, room / (this.fs * 0.5)); let b1 = this.fb1, b2 = this.fb2, o1, o2, o3, o4, a = g0[0], b = g0[1], c = g0[2], d = g0[3];
    let p0 = op[0], p1 = op[1], p2 = op[2], p3 = op[3];
    for (let i = 0; i < over.length; i++) {
      const s4 = sin1(p3 + (b1 + b2) * fbk); b2 = b1; b1 = s4; o4 = s4 * d;
      o3 = sin1(p2 + (m2 & 8 ? o4 : 0)) * c;
      o2 = sin1(p1 + (m1 & 4 ? o3 : 0) + (m1 & 8 ? o4 : 0)) * b;
      o1 = sin1(p0 + (m0 & 2 ? o2 : 0) + (m0 & 4 ? o3 : 0) + (m0 & 8 ? o4 : 0)) * a;
      over[i] = (O & 1 ? o1 : 0) + (O & 2 ? o2 : 0) + (O & 4 ? o3 : 0) + (O & 8 ? o4 : 0);
      a += dg[0]; b += dg[1]; c += dg[2]; d += dg[3];
      p0 += inc[0]; p1 += inc[1]; p2 += inc[2]; p3 += inc[3];
    }
    op[0] = p0 - Math.floor(p0); op[1] = p1 - Math.floor(p1); op[2] = p2 - Math.floor(p2); op[3] = p3 - Math.floor(p3); this.fb1 = b1; this.fb2 = b2;
    this.half.down(over, fmOut);
    let g = this.first ? gain : this.gF; const dG = (gain - g) / BLOCK;
    for (let i = 0; i < BLOCK; i++) { const y = fmOut[i] * g; g += dG; tmpL[i] += y; if (this.stereo) tmpR[i] += y; }
    this.gF = gain;
  }

  /** A state-variable filter that stays stable however fast its cutoff moves; the 24 dB kind is two in a row. */
  filter(x, at, mode, g0, g1, k0, k1) {
    const z = this.z, two = mode === 'lp24'; let s1 = z[at], s2 = z[at + 1], s3 = z[at + 2], s4 = z[at + 3], g = g0, k = k0; const dg = (g1 - g0) / BLOCK, dk = (k1 - k0) / BLOCK;
    for (let i = 0; i < BLOCK; i++) {
      g += dg; k += dk;
      let v = x[i] + 1e-18;
      if (two) { const a1 = 1 / (1 + g * (g + 1.5)), a2 = g * a1, v3 = v - s4, v1 = a1 * s3 + a2 * v3, v2 = s4 + a2 * s3 + g * a2 * v3; s3 = 2 * v1 - s3; s4 = 2 * v2 - s4; v = v2; }
      const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, v3 = v - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + g * a2 * v3;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      x[i] = two || mode === 'lp12' ? v2 : mode === 'bp' ? v1 * k : mode === 'hp' ? v - k * v1 - v2 : v - k * v1;
    }
    z[at] = s1; z[at + 1] = s2; z[at + 2] = s3; z[at + 3] = s4;
  }
}
const clamp1 = v => v < 0 ? 0 : v > 1 ? 1 : v;

const METAL = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523];
/** One struck thing: a body that falls in pitch, a cluster of metal partials, noise. */
export class Drum {
  constructor(fs) { this.fs = fs; this.on = false; this.mp = new Float64Array(6); this.fadeStep = 1 / Math.ceil(FADE * fs / BLOCK); }
  start(part, d, vel, seed) {
    this.part = part; this.d = d; this.note = d.note; this.vel = vel; this.on = true; this.age = 0; this.fade = 1; this.leaving = false; this.ph = 0; this.mph = 0; this.ns = (seed ^ 0x51ED270B) | 1; this.s1 = 0; this.s2 = 0; this.mp.fill(0); this.g = 0; this.gm = 0; this.gn = 0; this.gt = 0; this.fmg = d.index;
    const r = rng(seed); this.tune = 1 + (r() - 0.5) * 0.006;
  }
  leave() { this.leaving = true; }
  render(L, R) {
    const d = this.d, fs = this.fs, t = (this.age + 1) * BLOCK / fs, v = 0.35 + 0.65 * this.vel;
    if (this.leaving) this.fade = Math.max(0, this.fade - this.fadeStep);
    const on = Math.min(1, t / 0.001);
    const gt = d.tone * on * Math.exp(-6.908 * t / d.decay) * 0.8, gm = d.metal * on * Math.exp(-6.908 * t / d.metalDecay) * 0.22;
    const nt = d.bursts > 1 ? t - Math.min(d.bursts - 1, Math.floor(t / 0.011)) * 0.011 : t;
    const gn = d.noise * on * Math.exp(-6.908 * nt / (d.bursts > 1 && t < (d.bursts - 1) * 0.011 ? 0.03 : d.noiseDecay)) * 0.9;
    const f = d.freq * this.tune * (1 + (d.sweep - 1) * Math.exp(-t / d.fall) * v), inc = Math.min(0.45, f / fs), minc = Math.min(0.45, f * d.ratio / fs), idx = d.index * Math.exp(-3 * t / d.decay) * Math.min(1, fs * 0.2 / (f * d.ratio * (d.index + 1))) / 6.2832;
    const g = Math.tan(Math.PI * Math.min(0.45 * fs, d.center) / fs), k = 0.15 + 1.85 * d.width, a1 = 1 / (1 + g * (g + k)), hp = d.center > 5500;
    const out = d.level * this.vel * (0.4 + 0.6 * this.vel) * this.fade * this.fade * (3 - 2 * this.fade), gL = Math.min(1, 1 - d.pan), gR = Math.min(1, 1 + d.pan);
    const dt = (gt - this.gt) / BLOCK, dm = (gm - this.gm) / BLOCK, dn = (gn - this.gn) / BLOCK, dgo = (out - this.g) / BLOCK; let s = this.ns;
    for (let i = 0; i < BLOCK; i++) {
      this.gt += dt; this.gm += dm; this.gn += dn; this.g += dgo; let y = 0;
      if (d.tone > 0) { y += sin1(this.ph + (idx > 0 ? sin1(this.mph) * idx : 0)) * this.gt; this.ph += inc; this.mph += minc; }
      if (d.metal > 0) for (let m = 0; m < 6; m++) { y += sin1(this.mp[m] + 0.12 * sin1(this.mp[(m + 1) % 6])) * this.gm; this.mp[m] += Math.min(0.42, inc * METAL[m]); }
      if (d.noise > 0) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const x = s / 2147483648 + 1e-18, v3 = x - this.s2, v1 = a1 * this.s1 + g * a1 * v3, v2 = this.s2 + g * a1 * this.s1 + g * g * a1 * v3; this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2; y += (hp ? x - k * v1 - v2 : v1 * k) * this.gn; }
      y *= this.g; L[i] += y * gL; R[i] += y * gR;
    }
    this.ns = s; this.age++; if (this.ph > 1e6) this.ph -= 1e6;
    if ((this.leaving && this.fade === 0) || (gt < 1e-5 && gm < 1e-5 && gn < 1e-5 && t > 0.06)) { this.on = false; return false; }
    return true;
  }
}
