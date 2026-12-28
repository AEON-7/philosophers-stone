// WHAT ONE HEARS HERE, made in the browser, no files: the fire, a drop into the pool now and then, wind at the mouth, falling water.  Each is as loud as its
// thing is near.  It plays through the app's own audio context and only while that is awake; its switch and its volume are followed.
/** list: [{ at: [x, y, z], kind: 'fire' | 'wind' | 'water' | 'drop', reach: metres at which half of it is left, level }] -> { update(t, camera, share), close() }   share 0..1: how much of all of it is wanted just now */
export function createSounds(ctx, list) {
  let ac = null, bus = null, voices = [], beat = 0;
  const want = () => (ctx?.audio && ctx.audio.enabled && ctx.audio.unlocked ? ctx.audio.volume : 0);
  function noise(secs, brown) { const n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let s = 1463534242, low = 0; for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const w = (s >>> 0) / 2147483648 - 1; low = (low + 0.02 * w) / 1.02; d[i] = brown ? low * 3.2 : w * 0.5; } for (let i = 0; i < 3000; i++) { const k = i / 3000; d[i] = d[i] * k + d[n - 3000 + i] * (1 - k); } return b; }
  function open() {
    const c = ctx?.audio?.context; if (!c || c.state !== 'running') return false; if (c === ac) return true; close(); ac = c; bus = ac.createGain(); bus.gain.value = 0; bus.connect(ac.destination); const white = noise(5.3), brown = noise(7.1, true);
    voices = list.map(o => {
      const g = ac.createGain(); g.gain.value = 0; g.connect(bus); if (o.kind === 'drop') return { o, g }; const src = ac.createBufferSource(), f = ac.createBiquadFilter(), own = [src, f]; src.buffer = o.kind === 'water' ? white : brown; src.loop = true; f.type = o.kind === 'fire' ? 'lowpass' : 'bandpass'; f.frequency.value = { fire: 300, wind: 420, water: 1500 }[o.kind]; f.Q.value = 0.6; src.connect(f); f.connect(g); src.start();
      if (o.kind === 'wind') { const l = ac.createOscillator(), d = ac.createGain(); l.frequency.value = 0.07; d.gain.value = 170; l.connect(d); d.connect(f.frequency); l.start(); own.push(l, d); } return { o, g, own };
    }); return true;
  }
  function close() { for (const v of voices) { for (const n of v.own || []) { try { n.stop?.(); } catch (e) { /* never started */ } n.disconnect(); } v.g.disconnect(); } bus?.disconnect(); ac = bus = null; voices = []; }
  const tone = (g, k, f0, f1, len, type) => { const t = ac.currentTime + 0.01, o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.2); e.gain.setValueAtTime(1e-4, t); e.gain.exponentialRampToValueAtTime(k, t + 0.005); e.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(e); e.connect(g); o.start(t); o.stop(t + len + 0.05); o.onended = () => e.disconnect(); };
  return {
    update(t, camera, share = 1) {
      const w = want(); if (w <= 0 && !bus) return; if (ctx.shot || !open()) return; const p = camera.position, now = ac.currentTime; bus.gain.setTargetAtTime(w * share, now, share < 1 ? 0.7 : 0.2);
      for (const v of voices) { const [x, y, z] = v.o.at, d = Math.hypot(p.x - x, p.y - y, p.z - z); v.g.gain.setTargetAtTime(v.o.level / (1 + (d / v.o.reach) ** 2), now, 0.15); }
      const b = Math.floor(t / 0.31); if (b !== beat) { beat = b; const h = (b * 7919) % 97; for (const v of voices) if (v.o.kind === 'fire' && h < 26) tone(v.g, 0.5 + h / 60, 600 + h * 30, 240, 0.05, 'triangle'); else if (v.o.kind === 'drop' && h < 7) tone(v.g, 0.5, 900 + h * 90, 1500 + h * 60, 0.5, 'sine'); }
    }, close,
  };
}
