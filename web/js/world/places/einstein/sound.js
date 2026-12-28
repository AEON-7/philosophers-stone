// WHAT ONE HEARS HERE, made in the browser, no files: the fountain, the lake at the wall, the stove, the tall clock.  Everything is noise through a filter, as
// loud as its thing is near.  It plays through the audio context of the app (core/audio.js) and only while that is awake; its switch and its volume are followed.
/** list: [{ at: [x, y, z], kind: 'water' | 'lap' | 'fire' | 'tick' | 'chalk', reach: metres at which half of it is left, level, drive }] (chalk: drive = { speed, taps, sweep }, told by the hand that writes) -> { update(t, camera), close() } */
export function createSounds(ctx, list) {
  let ac = null, bus = null, voices = [], beat = 0;
  const want = () => (ctx?.audio && ctx.audio.enabled && ctx.audio.unlocked ? ctx.audio.volume : 0);
  function noise(secs, brown) { const n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let s = 2463534242, low = 0; for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const w = (s >>> 0) / 2147483648 - 1; low = brown ? (low + 0.02 * w) / 1.02 : w; d[i] = brown ? low * 3.2 : w * 0.5; } const f = 3000; for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); } return b; }
  function open() {
    const c = ctx?.audio?.context; if (!c || c.state !== 'running') return false; if (c === ac) return true; close(); ac = c; bus = ac.createGain(); bus.gain.value = 0; bus.connect(ac.destination); const white = noise(5.3), brown = noise(7.1, true);
    voices = list.map(o => {
      const g = ac.createGain(); g.gain.value = 0; g.connect(bus); if (o.kind === 'tick') return { o, g };
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(); src.buffer = o.kind === 'lap' ? brown : white; src.loop = true; f.type = o.kind === 'fire' || o.kind === 'lap' ? 'lowpass' : 'bandpass'; f.frequency.value = { water: 1900, lap: 420, fire: 260, chalk: 2700 }[o.kind]; f.Q.value = o.kind === 'water' ? 0.5 : 0.7; src.connect(f); f.connect(g); src.start(); const own = [src, f];
      if (o.kind === 'lap') { const l = ac.createOscillator(), d = ac.createGain(), m = ac.createGain(); f.disconnect(); f.connect(m); m.connect(g); m.gain.value = 0.55; l.frequency.value = 0.17; d.gain.value = 0.42; l.connect(d); d.connect(m.gain); l.start(); own.push(l, d, m); }
      return { o, g, own };
    }); return true;
  }
  function close() { for (const v of voices) { for (const n of v.own || []) { try { n.stop?.(); } catch (e) { /* never started */ } n.disconnect(); } v.g.disconnect(); } bus?.disconnect(); ac = bus = null; voices = []; }
  const click = (g, k, high) => { const t = ac.currentTime + 0.01, o = ac.createOscillator(), e = ac.createGain(); o.type = 'triangle'; o.frequency.value = high; e.gain.setValueAtTime(k, t); e.gain.exponentialRampToValueAtTime(1e-4, t + 0.045); o.connect(e); e.connect(g); o.start(t); o.stop(t + 0.06); o.onended = () => e.disconnect(); };
  return {
    update(t, camera) {
      const w = want(); if (w <= 0 && !bus) return; if (ctx.shot || !open()) return; const p = camera.position, now = ac.currentTime; bus.gain.setTargetAtTime(w, now, 0.2);
      for (const v of voices) { const [x, y, z] = v.o.at, d = v.o.kind === 'lap' ? Math.max(0, p.z - z) : Math.hypot(p.x - x, p.y - y, p.z - z); v.near = 1 / (1 + (d / v.o.reach) ** 2); const D = v.o.drive; if (!D) { v.g.gain.setTargetAtTime(v.o.level * v.near, now, 0.15); continue; } v.g.gain.setTargetAtTime(v.o.level * v.near * Math.min(1, 0.55 * Math.min(1, D.speed / 80) + 0.8 * D.sweep), now, 0.012); if (D.taps > 0) { D.taps = 0; click(bus, v.o.level * v.near * 0.8, 1150); } }
      const b = Math.floor(t / 0.92); if (b !== beat) { beat = b; for (const v of voices) if (v.o.kind === 'tick') click(v.g, 0.5, b % 2 ? 1900 : 1500); else if (v.o.kind === 'fire' && (b * 7919) % 5 < 2) click(v.g, 1.4, 700 + (b * 7919) % 900); }
    }, close,
  };
}
