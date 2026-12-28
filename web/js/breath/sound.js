// THE SOUND OF THE CIRCLE, made in the browser: no file is fetched.  It works on any audio context, so that a round can be reckoned ahead and measured (tests/breath.browser.cjs) or put
// under a film: what is measured is what is heard.
//
//   const s = createSound(ac, out)            out: where it goes (default: the loudspeakers).  Everything passes one limiter; nothing can clip
//   s.strike(i, { at, force, pan })           one of the five: 0 fire, 1 earth, 2 air, 3 the cosmos, 4 water
//   s.volume(v)   s.hush(on)                  the page's own volume; all of it to silence and back, softly
//   s.begin(plan, t0, kinds) -> round         the sea and whatever else was chosen, written onto the context's own time for the round that begins at t0
//   round.upTo(t)   round.choose(kinds)   round.end(secs)
//   s.say(samples, rate, at) -> seconds       a guide's sentence; sea and all step back while it lasts
//
// The five are tuned together, so that no order of them is wrong: the sounds of a pentatonic row laid wide, in whole-number steps (1, 3/2, 9/4, 5/2, 10/3) over the G of this place.
import { parts, fullness } from './score.js';

export const ROOT = 196, NOTES = [10 / 3, 1, 5 / 2, 9 / 4, 3 / 2].map(k => ROOT * k), MAKERS = [fire, earth, air, cosmos, water];
export const KINDS = [['sea', 'Ocean'], ['drone', 'Deep drone'], ['bowls', 'Singing bowls'], ['rain', 'Rain'], ['wind', 'Wind']];
const TINY = 1e-4;
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------------------------------------------------------------- pieces
const gain = (ac, v = 1) => { const g = ac.createGain(); g.gain.value = v; return g; };
const filter = (ac, type, f, q = 0.7) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const chain = (...n) => { for (let i = 0; i + 1 < n.length; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
/** Two channels of noise that knows no seam: its end is laid over its beginning. */
function noise(ac, secs, seed, make) {
  const n = Math.floor(ac.sampleRate * secs), lap = Math.floor(ac.sampleRate * 0.35), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const r = rng(seed + c * 101), x = make(r, n + lap, ac.sampleRate), d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = x[i]; for (let i = 0; i < lap; i++) { const k = i / lap; d[i] = x[i] * Math.sqrt(k) + x[n + i] * Math.sqrt(1 - k); } } return b;
}
const pink = (r, n) => { const d = new Float32Array(n); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = 0.99765 * a + w * 0.0990460; b = 0.96300 * b + w * 0.2965164; c = 0.57000 * c + w * 1.0526913; d[i] = (a + b + c + w * 0.1848) * 0.16; } return d; };
/** Rain on stone and on water: many small drops, each its own tone, over a fine hiss. */
const drops = (r, n, sr) => { const d = pink(r, n); for (let i = 0; i < n; i++) d[i] *= 0.16; const many = Math.floor(n / sr * 90); for (let k = 0; k < many; k++) { const at = Math.floor(r() * (n - sr * 0.05)), f = 900 + 4200 * r() * r(), a = 0.03 + 0.20 * r() ** 4, l = Math.floor(sr * (0.006 + 0.022 * r())), w = 2 * Math.PI * f / sr; for (let i = 0; i < l; i++) { const e = 1 - i / l; d[at + i] += a * e * e * Math.min(1, i / 12) * Math.sin(w * i * (1 + 0.0006 * i / 4)); } } return d; };
/** A long room: four damped echoes that feed one another (as in core/audio.js). */
function room(ac, out) {
  const input = gain(ac), hp = filter(ac, 'highpass', 150), lp = filter(ac, 'lowpass', 5200), sum = ac.createChannelMerger(2); chain(input, hp, lp); const lines = [0.1093, 0.1571, 0.2137, 0.2713].map(t => { const d = ac.createDelay(1), f = filter(ac, 'lowpass', 2800, 0.3), self = gain(ac, 0.56), next = gain(ac, 0.22); d.delayTime.value = t; chain(d, f, self, d); return { d, f, next }; });
  lines.forEach((l, i) => { lp.connect(l.d); chain(l.f, l.next, lines[(i + 1) % 4].d); l.f.connect(sum, 0, i % 2); }); chain(sum, gain(ac, 0.42), out); return input;
}

// ---------------------------------------------------------------- the five voices.  Every one begins from silence and ends in it: that is why nothing clicks
/** One partial: a sine that comes in `up` seconds and dies away in `down`. */
function partial(V, f, level, up, down, { from = 0, glide = 0, wobble = 0 } = {}) {
  const { ac, t, to } = V, o = ac.createOscillator(), e = gain(ac, 0);             // (0 before its first event too: a source may begin a hair earlier than its curve, and that one sample is a click)
  o.frequency.setValueAtTime(from ? f * from : f, t); if (from) o.frequency.exponentialRampToValueAtTime(f, t + glide);
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(level, t + up); e.gain.exponentialRampToValueAtTime(TINY, t + up + down); e.gain.linearRampToValueAtTime(0, t + up + down + 0.03); o.connect(e); e.connect(to);
  if (wobble) { const l = ac.createOscillator(), d = ac.createGain(); l.frequency.value = 4.7; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(f * wobble, t + 0.8); l.connect(d); d.connect(o.frequency); l.start(t); l.stop(t + up + down + 0.05); }
  o.start(t); o.stop(t + up + down + 0.05); V.last = Math.max(V.last, t + up + down + 0.05);
}
function breathOf(V, type, f, q, level, up, down, after = 0) { const { ac, t, to } = V, s = ac.createBufferSource(), b = filter(ac, type, f, q), e = gain(ac, 0), at = t + after; s.buffer = V.hiss; s.loop = true; e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(level, at + up); e.gain.exponentialRampToValueAtTime(TINY, at + up + down); e.gain.linearRampToValueAtTime(0, at + up + down + 0.02); chain(s, b, e, to); s.start(at, (V.n * 0.37) % 5); s.stop(at + up + down + 0.03); V.last = Math.max(V.last, at + up + down + 0.03); }
function fire(V, f) { partial(V, f, 0.34, 0.004, 1.7); partial(V, f * 2, 0.16, 0.003, 0.95); partial(V, f * 3, 0.12, 0.003, 0.55); partial(V, f * 5.02, 0.05, 0.003, 0.28); partial(V, f * 8.06, 0.022, 0.003, 0.14); for (const [d, k] of [[0.02, 1], [0.09, 0.6], [0.13, 0.8], [0.24, 0.4], [0.37, 0.25]]) breathOf(V, 'bandpass', 3800 + 900 * k, 3, 0.16 * k, 0.003, 0.028, d); }
function earth(V, f) { partial(V, f, 0.46, 0.007, 3.4); partial(V, f / 2, 0.30, 0.012, 2.8); partial(V, f * 2, 0.17, 0.005, 1.5); partial(V, f * 4, 0.10, 0.004, 0.5); partial(V, f * 9.9, 0.018, 0.003, 0.07); breathOf(V, 'lowpass', 190, 0.7, 0.55, 0.006, 0.12); }
function air(V, f) { partial(V, f, 0.36, 0.085, 2.7, { wobble: 0.0035 }); partial(V, f * 2, 0.07, 0.07, 1.6, { wobble: 0.007 }); partial(V, f * 3, 0.022, 0.05, 0.9); breathOf(V, 'bandpass', f * 2, 5, 0.20, 0.05, 1.3); breathOf(V, 'highpass', 4200, 0.5, 0.022, 0.04, 0.7); }
function cosmos(V, f) { for (const [k, a, d] of [[1, 0.22, 5.6], [2, 0.09, 4.2], [3, 0.06, 3.0]]) { partial(V, f * k, a, 0.014, d); partial(V, f * k * 1.0031, a * 0.9, 0.014, d); } partial(V, f / 2, 0.11, 0.03, 5.0); partial(V, f * 4.5, 0.025, 0.01, 2.2); partial(V, f * 6.0, 0.014, 0.008, 1.5); }
function water(V, f) { const t = V.t; for (const [d, k] of [[0, 1], [0.21, 0.36], [0.42, 0.15]]) { V.t = t + d; partial(V, f, 0.40 * k, 0.005, 2.0 - d * 1.6, { from: 1.42, glide: 0.05 }); partial(V, f * 2, 0.13 * k, 0.005, 0.9, { from: 1.42, glide: 0.04 }); partial(V, f * 3, 0.05 * k, 0.004, 0.4, { from: 1.42, glide: 0.03 }); } V.t = t; breathOf(V, 'bandpass', 1900, 2.5, 0.06, 0.004, 0.09); }

// ---------------------------------------------------------------- the whole
export function createSound(ac, out = ac.destination) {
  // the way out: a compressor for the crowd, then a curve that bends before the edge.  A context's own compressor makes up for what it takes: the gain after it is measured, not guessed
  const master = gain(ac, 0), sum = gain(ac, 0.8), press = ac.createDynamicsCompressor(), bend = ac.createWaveShaper(), last = gain(ac, 1);
  press.threshold.value = -13; press.knee.value = 9; press.ratio.value = 9; press.attack.value = 0.004; press.release.value = 0.22;
  { const n = 2049, c = new Float32Array(n), K = 0.62; for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < K ? a : K + (0.93 - K) * Math.tanh((a - K) / (0.93 - K))); } bend.curve = c; }
  chain(sum, press, gain(ac, 0.5), bend, last, master, out);                              // (the curve is drawn for -2 .. 2: hence the half before it)
  const far = room(ac, sum), hall = gain(ac, 0.34), five = gain(ac, 0.8), duck = gain(ac, 1), voice = gain(ac, 1); five.connect(sum); chain(five, hall, far); duck.connect(sum); chain(duck, gain(ac, 0.10), far); voice.connect(sum); chain(voice, gain(ac, 0.07), far);
  const hiss = noise(ac, 7.3, 11, pink), alive = new Set(), ringing = [[], [], [], [], []]; let struck = 0, wanted = 0, hushed = false, rain = null;
  const now = () => ac.currentTime, glide = (p, v, tau, at = now()) => { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, tau); };
  const drop = (v, tau = 0.02) => { if (v.gone) return; v.gone = true; const t = now(); v.g.gain.setTargetAtTime(0, t, tau); setTimeout(() => { try { v.g.disconnect(); } catch (e) { /* gone */ } }, tau * 9000 + 60); };

  function strike(i, { at = 0, force = 0.8, pan = 0 } = {}) {
    const t = Math.max(at, now() + 0.002), g = gain(ac, 0.35 + 0.65 * Math.min(1, Math.max(0, force))), p = ac.createStereoPanner ? ac.createStereoPanner() : null; if (p) { p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); chain(g, p, five); } else g.connect(five);
    const V = { ac, t, to: g, hiss, n: struck++, last: t }; MAKERS[i](V, NOTES[i]); const mine = ringing[i], v = { g, until: V.last, gone: false }; while (mine.length && mine[0].until < now()) { const o = mine.shift(); if (!o.gone) { o.gone = true; o.g.disconnect(); } } mine.push(v);
    if (!ac.startRendering && mine.length > 4) drop(mine.shift(), 0.05); return V.last;                          // four of each may ring at once; an older one steps back softly
  }

  // ------------------------------------------------------------ what follows the breath
  /** Every kind: how it is built, and how loud and how bright it is at each fullness.  up: 1 while one breathes in, -1 out, 0 held. */
  const LAYERS = {
    sea(to) {
      // three bands of one long noise: the swell far out, the body of the wave, and the foam, which goes up with the crest and is drawn back over the stones after it
      const s = ac.createBufferSource(); s.buffer = hiss; s.loop = true; const s2 = ac.createBufferSource(); s2.buffer = hiss; s2.loop = true; s2.playbackRate.value = 0.71; const deep = gain(ac, 0), body = gain(ac, 0), foam = gain(ac, 0), f1 = filter(ac, 'lowpass', 130, 0.4), f2 = filter(ac, 'bandpass', 380, 0.45), f3 = filter(ac, 'highpass', 2600, 0.4);
      chain(s2, f1, deep, to); chain(s, f2, body, to); chain(s, f3, foam, to); const own = [s, s2]; for (const [p, rate, d] of [[body.gain, 0.31, 0.05], [body.gain, 0.83, 0.03], [foam.gain, 0.57, 0.012]]) { const l = ac.createOscillator(), g = gain(ac, d); l.frequency.value = rate; chain(l, g); g.connect(p); own.push(l); }
      return { own, set: [[deep.gain, L => 0.30 + 0.75 * L], [body.gain, (L, up) => 0.10 + 0.95 * L ** 1.35 * (up < 0 ? 0.92 : 1)], [f1.frequency, L => 110 + 190 * L], [f2.frequency, (L, up) => 300 + (up < 0 ? 760 : 1050) * L ** 1.2], [foam.gain, (L, up, x) => 0.016 + (up > 0 ? 0.24 * L ** 2.4 : up < 0 ? 0.24 * (1 - x) ** 1.15 : L > 0.5 ? 0.24 - 0.10 * Math.min(1, x * 1.6) : 0)], [f3.frequency, (L, up) => (up < 0 ? 1700 : 2300) + 900 * L]] };
    },
    drone(to) {
      const own = [], lp = filter(ac, 'lowpass', 260, 0.5), g = gain(ac, 0), all = gain(ac, 0.55); chain(all, lp, g, to); for (const [k, a, type] of [[0.25, 0.30, 'sine'], [0.5, 0.34, 'triangle'], [0.5017, 0.24, 'sawtooth'], [0.75, 0.20, 'triangle'], [1, 0.14, 'sawtooth'], [1.0031, 0.10, 'sawtooth'], [1.5, 0.06, 'triangle']]) { const o = ac.createOscillator(); o.type = type; o.frequency.value = ROOT * k; chain(o, gain(ac, a), all); own.push(o); }
      return { own, set: [[g.gain, L => 0.20 + 0.26 * L], [lp.frequency, L => 210 + 620 * L ** 1.3]] };
    },
    rain(to) { rain ||= noise(ac, 6.1, 77, drops); const s = ac.createBufferSource(), g = gain(ac, 0), hp = filter(ac, 'highpass', 500, 0.3), hs = filter(ac, 'highshelf', 3000); s.buffer = rain; s.loop = true; chain(s, hp, hs, g, to); return { own: [s], set: [[g.gain, L => 0.75 + 0.55 * L], [hs.gain, L => -9 + 7 * L]] }; },
    wind(to) {
      const s = ac.createBufferSource(), a = filter(ac, 'bandpass', 260, 1.6), b = filter(ac, 'bandpass', 620, 3.2), g = gain(ac, 0), h = gain(ac, 0), l = ac.createOscillator(), d = gain(ac, 60); s.buffer = hiss; s.loop = true; s.playbackRate.value = 0.83; chain(s, a, g, to); chain(s, b, h, to); l.frequency.value = 0.11; chain(l, d); d.connect(a.frequency); d.connect(b.frequency);
      return { own: [s, l], set: [[g.gain, L => 0.30 + 0.85 * L], [h.gain, L => 0.10 + 0.70 * L ** 1.5], [a.frequency, L => 220 + 260 * L], [b.frequency, L => 480 + 520 * L]] };
    },
    bowls(to) { const g = gain(ac, 1); g.connect(to); return { own: [], set: [], bowl(at, f, k) { const V = { ac, t: at, to: g, hiss, n: struck++, last: at }; for (const [r, a, d] of [[1, 0.20, 8.5], [1.0026, 0.16, 8.5], [2.71, 0.055, 4.6], [2.717, 0.045, 4.6], [5.15, 0.016, 2.2]]) partial(V, f * r, a * k, 0.16, d); } }; },
  };
  const LEVEL = { sea: 0.62, drone: 0.42, rain: 0.34, wind: 0.62, bowls: 0.7 }, STEPS = 10;
  function begin(plan, t0, kinds = ['sea']) {
    const bus = gain(ac, 0), layers = new Map(), list = [...parts(plan)]; bus.connect(duck); bus.gain.setValueAtTime(0, Math.max(0, t0 - plan.lead)); bus.gain.linearRampToValueAtTime(1, t0); bus.gain.setValueAtTime(1, t0 + plan.end); bus.gain.linearRampToValueAtTime(0, t0 + plan.end + plan.tail); let done = 0, over = false;
    const write = (l, q, since = -1) => { const up = q.act === 'in' ? 1 : q.act === 'out' ? -1 : 0; for (const [p, f] of l.set) for (let k = 1; k <= STEPS; k++) { const x = k / STEPS, t = t0 + q.from + x * q.secs; if (t > since) p.linearRampToValueAtTime(f(fullness(q.act, x), up, x), t); } if (l.bowl && (q.act === 'in' || q.act === 'out') && t0 + q.from > since) l.bowl(t0 + q.from, q.act === 'in' ? ROOT * 1.5 : ROOT, q.act === 'in' ? 1 : 0.8); };
    function add(kind) {
      const g = gain(ac, 0), l = LAYERS[kind](g), t = now(); g.connect(bus); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LEVEL[kind], t + 1.6); l.g = g; const q = list.find(q => t0 + q.from <= t && t < t0 + q.from + q.secs), x = q ? (t - t0 - q.from) / q.secs : 1; for (const [p, f] of l.set) { const v = f(q ? fullness(q.act, x) : 0, q ? (q.act === 'in' ? 1 : q.act === 'out' ? -1 : 0) : 0, x); p.setValueAtTime(v, t); if (t < t0) p.setValueAtTime(v, t0); }
      for (const o of l.own) { alive.add(o); o.onended = () => alive.delete(o); o.start(t); } layers.set(kind, l); for (let i = 0; i < done; i++) if (t0 + list[i].from + list[i].secs > t) write(l, list[i], t + 0.03);
    }
    const take = (l, secs) => { const t = now(); l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(0, t, secs / 4); for (const o of l.own) { try { o.stop(t + secs + 0.3); } catch (e) { /* stopped */ } } if (!ac.startRendering) setTimeout(() => { try { l.g.disconnect(); } catch (e) { /* gone */ } }, secs * 1000 + 400); };
    const R = {
      /** Write the parts that begin before t.  Called a little ahead, over and over: so the sea goes on evenly even when pictures are late. */
      upTo(t) { while (!over && done < list.length && t0 + list[done].from < t) { for (const l of layers.values()) write(l, list[done]); done++; } },
      choose(kinds) { if (over) return; for (const k of kinds) if (LAYERS[k] && !layers.has(k)) add(k); for (const [k, l] of layers) if (!kinds.includes(k)) { layers.delete(k); take(l, 1.4); } },
      end(secs = 2) { if (over) return; over = true; const t = now(); bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(0, t, secs / 4); for (const l of layers.values()) take(l, secs); layers.clear(); if (!ac.startRendering) setTimeout(() => { try { bus.disconnect(); } catch (e) { /* gone */ } }, secs * 1000 + 600); },
    };
    R.choose(kinds); return R;
  }

  // ------------------------------------------------------------ the guide
  let saying = [];
  /** One sentence, evened out to the loudness of a quiet voice.  samples: Float32Array; -> how long it lasts.  While it is said the sea steps back. */
  function say(samples, rate, at = 0) {
    const b = ac.createBuffer(1, Math.max(1, samples.length), rate); b.getChannelData(0).set(samples); let s = 0, n = 0; for (let i = 0; i < samples.length; i += 3) if (Math.abs(samples[i]) > 0.01) { s += samples[i] ** 2; n++; }
    const src = ac.createBufferSource(), t = Math.max(at, now() + 0.02), g = gain(ac, 0), loud = Math.min(4, Math.max(0.3, 0.17 / Math.max(0.02, Math.sqrt(s / Math.max(1, n))))), d = b.duration; src.buffer = b; chain(src, filter(ac, 'highpass', 80), g, voice); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.02); g.gain.setValueAtTime(loud, Math.max(t + 0.02, t + d - 0.03)); g.gain.linearRampToValueAtTime(0, t + d); src.start(t); src.stop(t + d + 0.02);
    const q = duck.gain; q.cancelScheduledValues(Math.max(0, t - 0.5)); q.setTargetAtTime(0.30, Math.max(0, t - 0.5), 0.18); q.setTargetAtTime(1, t + d + 0.25, 0.7); saying.push({ src, g }); src.onended = () => { saying = saying.filter(x => x.src !== src); }; return d;
  }
  function quiet() { const t = now(); for (const x of saying) { x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(0, t, 0.05); try { x.src.stop(t + 0.3); } catch (e) { /* stopped */ } } saying = []; glide(duck.gain, 1, 0.5); }

  const level = tau => glide(master.gain, hushed ? 0 : wanted, tau);
  return {
    ac, strike, begin, say, quiet, volume(v) { if (Math.abs(v - wanted) < 1e-3) return; wanted = v; level(0.08); }, hush(on, tau = 0.09) { if (on === hushed) return; hushed = on; level(tau); },
    get playing() { return alive.size; }, close() { for (const o of alive) { try { o.stop(); } catch (e) { /* stopped */ } } alive.clear(); try { last.disconnect(); master.disconnect(); } catch (e) { /* gone */ } },
  };
}

/** A whole piece reckoned ahead: play(sound, ac) is called before it starts.  -> AudioBuffer.  For the measurements and for films. */
export async function render(secs, play, rate = 44100) { const ac = new OfflineAudioContext(2, Math.ceil(secs * rate), rate), s = createSound(ac); s.volume(1); play(s, ac); return ac.startRendering(); }
