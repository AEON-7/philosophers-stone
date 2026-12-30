// WHAT ONE HEARS ON THOTH'S RIVER, made in the page, no files: water along the hull, the two oars in their stroke, a little wind in the sail, the reeds; under the Whole Sky a deep tone that turns
// with the wheel; in the Hall of Twelve Promises drops on the water, and a soft chord when a column opens; in the Chamber of the Sacred Union two thin falls of water, a chord when two lights become one
// and another when it is morning.  All of it goes through the realm's own sound (ctx.audio.through), so his switch,
// his volume and whoever has the floor hold for it too; and it steps far back while a talk is open, and further while somebody speaks.
//
//   const S = createRiverSound(ctx, vessel);   S.update(t, dt, 'shore', camera, half);   S.close()
//   createVoices(ac, out, { low })  -> { drive(what, now), close() }      on any context: tests and films let it sound without a loudspeaker
//   what = { half, share, v, bend, open, row strokes: strokes, near, reeds, angle, cols: [0..1 …], roof, drop }

/** Where papyrus stands: [x, z]. */
export const REEDS = { river: [[-16.4, 76], [-12.6, 82], [15.6, 73], [10.8, 81.5], [-14, 95.5], [-22, 95.5], [-30, 95.5], [-17, 88], [-25, 88]], shore: [[60.5, 326.5], [96.5, 326], [112, 327.5], [46, 327], [-20, 327], [-38, 326], [130, 327]] };
/** How much of it is left beside a talk: voices always stay clearly above it. */
export const shareOf = ({ speaking = false, talk = false } = {}) => (speaking ? 0.10 : talk ? 0.28 : 1);
/** The levels, set by measuring (tests/thoth.sound.browser.cjs): under way about -35 dBFS at the usual volume, ten below the music of the place. */
const LEVEL = { rush: 0.30, gurgle: 0.62, sail: 0.50, reeds: 0.34, stroke: 0.20, bubble: 0.030, lap: 0.24, deep: 0.030, drop: 0.080, chord: 0.056, fall: 0.055 };
/** The twelve chords, one a column: notes of one scale (D, five tones), so that any of them may follow or cover any other. */
const FIVE = [0, 2, 4, 7, 9], tone = d => 50 + FIVE[d % 5] + 12 * Math.floor(d / 5); export const chordOf = i => { const d = i >> 1, w = i % 2 ? [0, 3, 5, 8] : [0, 2, 5, 7]; return w.map(k => tone(d + k)); };
const ROOF = [38, 50, 57, 62, 66, 69, 74], ONE = [38, 50, 57, 62, 64, 69, 76], MORNING = [43, 50, 59, 62, 66, 71, 74], hz = m => 440 * 2 ** ((m - 69) / 12), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
const seeded = s => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function createVoices(ac, out, { low = false } = {}) {
  const r = seeded(4417), own = [], bus = ac.createGain(); bus.gain.value = 0; bus.connect(out);
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, side = (p, to) => { if (!ac.createStereoPanner) return to; const n = ac.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
  const noise = (secs, brown) => { const n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), q = seeded(brown ? 91 : 17); let l = 0; for (let i = 0; i < n; i++) { const w = q() * 2 - 1; if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.2; } else d[i] = w * 0.5; } const f = Math.min(4000, n >> 3); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); } return b; };
  const white = noise(5.3), brown = noise(7.1, true), filter = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const wave = (rate, depth, target) => { const o = ac.createOscillator(), g = gain(depth); o.frequency.value = rate; o.connect(g); g.connect(target); o.start(); own.push(o); };
  /** A stream that never stops: noise, its band, its own slow swelling, and a gain that says how much of it there is. */
  const stream = (buf, type, f, q, pan, swell, rate, from) => { const g = gain(0, side(pan, bus)), m = gain(1 - swell * 0.5, g), b = filter(type, f, q, m), s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(b); s.start(0, from); own.push(s); wave(rate, swell * 0.5, m.gain); wave(rate * 2.37, swell * 0.22, m.gain); return { g: g.gain, f: b.frequency, was: 0 }; };
  const V = {
    rushL: stream(white, 'bandpass', 760, 0.5, -0.45, 0.5, 0.23, 0), rushR: stream(white, 'bandpass', 940, 0.5, 0.45, 0.5, 0.19, 2.1), gurgle: stream(brown, 'bandpass', 230, 0.9, 0, 0.8, 0.41, 1.3),
    sail: stream(brown, 'bandpass', 360, 0.7, 0.12, 0.9, 0.073, 3.3), reedsL: stream(white, 'bandpass', 3300, 0.6, -0.6, 1.1, 0.061, 1.2), reedsR: stream(white, 'bandpass', 4100, 0.6, 0.6, 1.1, 0.083, 3.7),
  };
  wave(0.31, 60, V.gurgle.f); wave(0.11, 120, V.sail.f);
  // a room for the two chambers: an echo reckoned from seeded noise, made when one of them is first entered
  let room = null; const hall = () => { if (room) return room; const secs = low ? 1.6 : 3.4, n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(low ? 1 : 2, n, ac.sampleRate), q = seeded(733); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const k = i / n; l += (q() * 2 - 1 - l) * (0.55 - 0.42 * k); d[i] = l * (1 - k) ** 2.6 * Math.min(1, i / 900); } } const x = ac.createConvolver(); x.buffer = b; x.connect(gain(0.8, bus)); return (room = x); };
  // ---- single sounds
  const swell = (g, t, up, down, k) => { g.setValueAtTime(1e-4, t); g.exponentialRampToValueAtTime(k, t + up); g.exponentialRampToValueAtTime(1e-4, t + up + down); };
  function wash(t, buf, f0, f1, up, down, k, pan) { const g = gain(1e-4, side(pan, bus)), b = filter('bandpass', f0, 0.8, g), s = ac.createBufferSource(); s.buffer = buf; swell(g.gain, t, up, down, k); b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + up + down); s.connect(b); s.start(t, r() * 3); s.stop(t + up + down + 0.05); }
  function drip(t, f, k, len, pan, wet = 0) { const o = ac.createOscillator(), g = gain(1e-4, side(pan, bus)); if (wet) { const w = gain(wet, hall()); g.connect(w); } o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + len * 0.22); swell(g.gain, t, 0.006, len, k); o.connect(g); o.start(t); o.stop(t + len + 0.05); }
  function note(t, f, k, up, down, pan) { const g = gain(1e-4, side(pan, bus)), w = gain(0.7, hall()); g.connect(w); swell(g.gain, t, up, down, k); for (const [m, a, d] of [[1, 1, 0], [1, 0.5, 4], [2, 0.22, -3], [3, 0.07, 2]]) { const o = ac.createOscillator(), h = gain(a, g); o.frequency.value = f * m; o.detune.value = d; o.connect(h); o.start(t); o.stop(t + up + down + 0.1); } }
  const chord = (t, l, k, up, down) => l.forEach((m, i) => note(t + i * 0.32, hz(m), k * (1 - 0.09 * i), up, down, (i % 2 ? 1 : -1) * 0.12 * i));
  // ---- the deep tone: six partials of a low D whose weights turn with the wheel, so every hour has a colour of its own
  let deep = null; const tones = () => { if (deep) return deep; const g = gain(0, bus), w = gain(0.35, hall()), f = filter('lowpass', 260, 0.5, g); g.connect(w); return (deep = { g: g.gain, f: f.frequency, l: [1, 1.5, 2, 3, 4, 6].map((m, i) => { const h = gain(0, f), o = ac.createOscillator(), o2 = ac.createOscillator(); for (const [x, d] of [[o, -2.5], [o2, 3.5]]) { x.frequency.value = hz(38) * m * (i ? 1 : 1); x.detune.value = d; x.connect(h); x.start(); own.push(x); } return { h: h.gain, o, o2, d: [-2.5, 3.5], a: [1, 0.55, 0.8, 0.36, 0.26, 0.13][i], m: i }; }) }); };
  // ---- what is wanted now
  let strokes = null, cols = null, roofWas = 0, dropWas = -1, oneWas = 0, dawnWas = 0, last = 0, angle = null, rate = 0, nextBubble = 0, nextLap = 0, nextDrop = 0, home = '', opened = 0;
  const to = (p, v, now, slow) => p.setTargetAtTime(v, now, slow);
  function drive(w, now) {
    const dt = last ? clamp(now - last, 0, 0.5) : 0; last = now; const water = w.half === 'river' || w.half === 'shore', near = water ? w.near ?? 0 : 0, k = clamp((w.v || 0) / 8), go = near * k ** 1.15; if (w.half !== home) { home = w.half; cols = null; strokes = w.strokes; angle = null; nextDrop = now + 1.2; dropWas = w.drop ?? -1; roofWas = w.roof || 0; oneWas = w.one || 0; dawnWas = w.dawn || 0; }
    to(bus.gain, w.share ?? 1, now, (w.share ?? 1) < 1 ? 0.16 : 0.7);
    const fall = w.half === 'union' ? LEVEL.fall * (0.35 + 0.65 * (w.near ?? 0)) * (1 - 0.5 * (w.night || 0)) : 0; to(V.rushL.g, LEVEL.rush * go + fall, now, fall ? 1.2 : 0.5); to(V.rushR.g, LEVEL.rush * go + fall, now, fall ? 1.2 : 0.5); to(V.rushL.f, fall ? 1150 : 560 + 420 * k, now, 0.8); to(V.rushR.f, fall ? 1390 : 690 + 500 * k, now, 0.8); to(V.gurgle.g, LEVEL.gurgle * near * (0.16 + 0.84 * k + Math.min(0.3, Math.abs(w.bend || 0) * 2)), now, 0.5);
    to(V.sail.g, LEVEL.sail * near * (w.open || 0) * (0.35 + 0.65 * k), now, 0.9); { const reed = water ? LEVEL.reeds * clamp(w.reeds ?? 0) : 0; to(V.reedsL.g, reed, now, 0.6); to(V.reedsR.g, reed * 0.85, now, 0.6); }
    if (strokes === null) strokes = w.strokes; if (w.strokes !== strokes) { strokes = w.strokes; if (near > 0.05) { const p = strokes % 2 ? 0.35 : -0.35, a = LEVEL.stroke * near; wash(now + 0.02, white, 1300, 480, 0.05, 0.34, a * 0.8, p); wash(now + 0.16, brown, 420, 260, 0.55, 1.0, a * 3.2, p * 0.6); for (let i = 0; i < 4; i++) drip(now + 1.55 + i * 0.13 + r() * 0.1, 820 + r() * 760, a * 0.09 * (1 - i * 0.18), 0.13, p); } }
    if (near > 0.05 && now > nextBubble) { nextBubble = now + (0.12 + r() * 0.5) / (0.25 + k); if (nextBubble - now < 3) drip(now + 0.02, 240 + r() * 420, LEVEL.bubble * near * (0.35 + 0.65 * k) * (0.4 + 0.6 * r()), 0.05 + r() * 0.08, r() - 0.5); }
    if (near > 0.05 && k < 0.25 && now > nextLap) { nextLap = now + 2.4 + r() * 3.2; wash(now + 0.02, brown, 520, 300, 0.32, 1.1, LEVEL.lap * near * (0.5 + 0.5 * r()) * 2, r() * 1.2 - 0.6); }
    if (w.half === 'stars' || deep) {
      const D = tones(), on = w.half === 'stars' ? 1 : 0; if (on && angle !== null && dt > 0) { let d = (w.angle - angle) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; rate += (clamp(Math.abs(d) / dt / 0.6) - rate) * (1 - Math.exp(-dt * (Math.abs(d) / dt > rate * 0.6 ? 5 : 1.3))); } else if (!on) rate = 0; angle = on ? w.angle : null;
      to(D.g, on * LEVEL.deep * (1 + 1.1 * rate), now, on ? 1.1 : 0.7); to(D.f, 260 + 900 * rate, now, 0.4); if (on) for (const p of D.l) { to(p.h, p.a * (p.m ? 0.45 + 0.55 * Math.cos(w.angle * (p.m % 3 + 1) + p.m * 1.7) : 1), now, 0.25); to(p.o.detune, p.d[0] + 190 * rate, now, 0.35); to(p.o2.detune, p.d[1] + 190 * rate, now, 0.35); }
    }
    if (w.half === 'union') { const one = w.one || 0, dawn = w.dawn || 0; if (one > 0.70 && oneWas <= 0.70) chord(now + 0.1, ONE, LEVEL.chord * 0.95, 3.4, 9); if (dawn > 0.12 && dawnWas <= 0.12) chord(now + 0.1, MORNING, LEVEL.chord * 0.95, 4.2, 9); oneWas = one; dawnWas = dawn; }
    if (w.half === 'twelve') {
      if (now > nextDrop) { nextDrop = now + 1.7 + r() * 4.6; const f = 640 + r() * 760, p = r() * 1.4 - 0.7; drip(now + 0.02, f, LEVEL.drop * (0.4 + 0.6 * r()), 0.36, p, 1.1); if (r() < 0.4) drip(now + 0.24, f * 1.19, LEVEL.drop * 0.3, 0.26, p, 1.1); }
      if ((w.drop ?? -1) >= 0 && dropWas < 0) drip(now + 0.02, 520, LEVEL.drop * 1.5, 0.6, 0, 1.4); dropWas = w.drop ?? -1;
      const c = w.cols || []; if (cols) c.forEach((v, i) => { if (v > 0.004 && cols[i] <= 0.004) { chord(now + 0.05 + (now < opened ? 0.7 : 0), chordOf(i), LEVEL.chord, 1.5, 5.6); opened = now + 0.7; } }); cols = c.slice(); if ((w.roof || 0) > 0.004 && roofWas <= 0.004) chord(now + 0.1, ROOF, LEVEL.chord * 0.95, 4.2, 10); roofWas = w.roof || 0;
    }
  }
  return { drive, hush(now = ac.currentTime, slow = 0.4) { to(bus.gain, 0, now, slow); }, close() { for (const n of own) { try { n.stop(); } catch (e) { /* never started */ } n.disconnect(); } own.length = 0; bus.disconnect(); } };
}

export function createRiverSound(ctx, V) {
  let ac = null, voices = null, due = 0, gone = false; const what = { half: '', cols: [] };
  function open() { const a = ctx.audio, c = a?.context; if (!c || a.enabled === false || !a.unlocked || !a.through || c.state !== 'running') return false; if (c === ac) return true; voices?.close(); const g = c.createGain(); g.gain.value = 1; a.through(g); ac = c; voices = createVoices(c, g, { low: ctx.engine?.tier?.detail === 0 }); return true; }
  const speaks = () => !!(ctx.chat?.speaking || ctx.circle?.speaking), talks = () => !!(ctx.chat?.isOpen || ctx.circle?.isOpen);
  /** What there is to hear for an eye at `p` in this half: numbers only, kept for whoever asks (films, tests). */
  function gather(name, p, half) {
    const w = what, water = name === 'river' || name === 'shore', s = V.sea, o = V.pose; w.half = name; w.share = shareOf({ speaking: speaks(), talk: talks() }); w.v = s.v; w.bend = s.bend; w.open = s.open; w.strokes = s.strokes; const lies = water && half.scene && Math.hypot(o.x - p.x, o.z - p.z); w.near = !water ? 0 : s.riding ? 1 : 1 / (1 + (Math.max(0, lies - 4) / 9) ** 2);
    if (water) { let m = 1e9; for (const [x, z] of REEDS[name]) m = Math.min(m, Math.hypot(x - p.x, z - p.z)); w.reeds = 0.10 + 0.9 / (1 + (m / 11) ** 2); } w.angle = half.sky?.turned ?? 0; const H = half.hall; w.cols.length = 0; if (H) for (const c of H.cur) w.cols.push(c.open); w.roof = H ? H.roof : 0; w.drop = H ? H.drop : -1; const U = half.union?.now; w.one = U ? U.one : 0; w.dawn = U ? U.dawn : 0; w.night = U ? U.night : 0; if (name === 'union') w.near = 1 / (1 + (Math.max(0, Math.min(Math.hypot(p.x - 10.3, p.z + 18.8), Math.hypot(p.x + 10.3, p.z + 18.8)) - 4) / 9) ** 2); return w;
  }
  return {
    what, gather,
    update(t, dt, name, camera, half) { if (gone || t < due && t > due - 1) return; due = t + 0.08; gather(name, camera.position, half); if (!open()) return; voices.drive(what, ac.currentTime); },
    close() { gone = true; if (voices) { const v = voices; v.hush(); setTimeout(() => v.close(), 1800); voices = null; } },
  };
}
