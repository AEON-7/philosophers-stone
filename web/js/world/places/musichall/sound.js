// THE VOICE OF THE STRINGS: 88 soft notes made in the browser, no files.  It plays through the audio context of the app (core/audio.js), and only when that is
// awake; the app's switch and its volume are followed at every frame, so muted is muted.  A string is a few sines that die away, the high ones first, in a
// room made of two and a half seconds of fading noise.
const LEVEL = 0.15, MOST = 22;
export const freq = midi => 440 * Math.pow(2, (midi - 69) / 12);

/** One plucked string on any BaseAudioContext, into `out`.  Returns when it has died away (seconds of that context). */
export function pluck(ac, out, midi, t, level = 1) {
  const f = freq(midi), low = Math.min(1, Math.max(0, (72 - midi) / 51)), len = 1.3 + 3.6 * low + 0.6, g = ac.createGain(); g.gain.value = LEVEL * level * (1 - 0.25 * low); g.connect(out);
  // a deep string is heard by its overtones, a high one is nearly pure; a hair sharp each, as a stiff string is
  const parts = [[1, 1], [2, 0.42 + 0.35 * low], [3, 0.16 + 0.34 * low], [4, 0.06 + 0.20 * low], [5, 0.10 * low], [6, 0.06 * low]];
  for (const [k, a] of parts) {
    const h = f * k * Math.sqrt(1 + 0.00025 * k * k); if (a < 0.02 || h > 9000) continue;
    const o = ac.createOscillator(), e = ac.createGain(), l = len / Math.pow(k, 0.7); o.frequency.value = h;
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.012 + 0.01 * low); e.gain.setTargetAtTime(0, t + 0.014 + 0.01 * low, l / 4.2); o.connect(e); e.connect(g); o.start(t); o.stop(t + l + 0.4);
    if (k === 1) o.onended = () => { try { g.disconnect(); } catch (x) { /* gone */ } };
  }
  return t + len + 0.4;
}
/** The room: noise that fades, darker as it fades. */
export function room(ac, secs = 2.5) {
  const n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(2, n, ac.sampleRate); let s = 88172645;
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0, e = 0; for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const u = i / n, w = (s >>> 0) / 2147483648 - 1, k = 0.42 - 0.36 * u; low += (w - low) * k; d[i] = low * Math.pow(1 - u, 2.6) * Math.min(1, i / 300); e += d[i] * d[i]; } const z = 0.5 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= z; }
  const v = ac.createConvolver(); v.normalize = false; v.buffer = b; return v;
}

export function createVoice(ctx) {
  let ac = null, bus = null, wet = null, conv = null, comp = null, voices = [], last = -1;
  function open() {
    const c = ctx.audio && ctx.audio.context; if (!c) return false; if (c === ac) return true; close(); ac = c;
    bus = ac.createGain(); bus.gain.value = 0; comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.3;
    conv = room(ac); wet = ac.createGain(); wet.gain.value = 0.55; bus.connect(comp); bus.connect(conv); conv.connect(wet); wet.connect(comp); comp.connect(ac.destination); return true;
  }
  function close() { for (const n of [bus, conv, wet, comp]) try { n && n.disconnect(); } catch (e) { /* gone */ } ac = bus = conv = wet = comp = null; voices = []; }
  const want = () => (ctx.audio && ctx.audio.enabled ? ctx.audio.volume : 0);
  return {
    /** Sound a note now (or `later` seconds from now).  True when it was heard. */
    play(midi, level = 1, later = 0) {
      if (ctx.shot || !ctx.audio || !ctx.audio.enabled || ctx.audio.volume <= 0 || !ctx.audio.unlocked || !open() || ac.state !== 'running') return false;
      const now = ac.currentTime + 0.01 + later; voices = voices.filter(v => v > now); if (voices.length >= MOST || (!later && now - last < 0.028)) return false; if (!later) last = now;
      bus.gain.setTargetAtTime(want(), ac.currentTime, 0.02); voices.push(pluck(ac, bus, midi, now, level * (1 - 0.5 * voices.length / MOST))); return true;
    },
    update() { if (bus) { const v = want(); if (Math.abs(bus.gain.value - v) > 0.002) bus.gain.setTargetAtTime(v, ac.currentTime, 0.06); } },
    get open() { return !!bus; }, close,
  };
}
