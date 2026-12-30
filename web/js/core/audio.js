// Sound: a quiet generative ambient bed per realm, chimes for the music eggs, and positional playback for
// music exhibits.  No audio files: every bed is oscillators and filtered noise through a long feedback-delay
// reverb.  `createAudio(ctx)` -> ctx.audio
//
//   unlocked, enabled, volume         state (WebAudio starts on the first user gesture; browsers block it before)
//   setEnabled(bool), setVolume(0..1) the HUD calls these; start values come from localStorage
//                                     ('empyrean-sound' 'on'|'off', 'empyrean-volume' 0..1; default on, 0.6)
//   enter(realm) / leave()            crossfade the bed (realms.js calls them)
//   update(t, dt, camera)             listener + panners + event scheduling (main.js calls it every frame)
//   duck(bool)                        lower the bed while a persona speaks
//   strike({ cold })                  the Forge: a hammer's ring on the anvil (its bed follows realm.soundLevel())
//   chime({ mode, tempo, seed })      a short generative phrase (dorian, lydian, pentatonic, aeolian, mixolydian, ionian)
//   bell()                            one stroke of a small bell: somebody is called (ui/bell.js)
//   playAt(url, object3D, { loop })   positional file playback -> { stop(), level(), playing }; only the nearest is audible
//   unlock()                          start the context from inside a gesture handler (exhibits call it on click)
//   renderBed(id, secs)               dev: render a realm bed offline and measure it -> { rms, peak, dbfs }
// Silent and inert under ?shot=1 or when the browser has no WebAudio.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const FORGE_TRIM = 1.4;                                // the Forge bed's trim (measured with renderBed('forge'), as the others)

export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], pentatonic: [0, 2, 4, 7, 9],
};

/** Which bed a realm gets, from its id (and title, for the key). */
export function profileFor(realm) {
  const id = String((realm && (realm.id || realm.name)) || 'plaza').toLowerCase();
  const kind = /war|dojo/.test(id) ? 'warroom' : /theat/.test(id) ? 'theatre' : /network/.test(id) ? 'network'
    : /sanct|temple|persona/.test(id) ? 'sanctum' : /forge/.test(id) ? 'forge' : 'plaza';
  const h = hash(id + '|' + ((realm && realm.title) || ''));
  // key: a root inside a comfortable register per bed, moved by the realm's own hash
  const base = { plaza: 50, sanctum: 45, warroom: 38, theatre: 40, network: 35, forge: 31 }[kind];
  const mode = { plaza: 'pentatonic', sanctum: 'dorian', warroom: 'aeolian', theatre: 'aeolian', network: 'lydian', forge: 'aeolian' }[kind];
  const prof = { kind, root: base + [0, 2, 5, 7, -2, 3][h % 6], mode, seed: h };
  // the Forge's bed is as loud as its fire: the realm says how lit it is (0 sealed: nothing at all)
  if (kind === 'forge' && realm && typeof realm.soundLevel === 'function') prof.level = realm.soundLevel;
  return prof;
}

// ------------------------------------------------------------------------------------------ graph pieces
function noiseBuffer(ac, kind = 'pink', secs = 4) {
  const n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); const r = rng(1234 + c * 77);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = r() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    }
    // crossfade the loop seam
    const f = Math.min(2048, n >> 3); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
  }
  return b;
}

/** Long feedback-delay reverb: four damped delay lines in a circulant matrix (stable: loop gain < 1). */
function makeReverb(ac, { size = 1, fb = 0.56, cross = 0.22, damp = 2600, wet = 1 } = {}) {
  const input = ac.createGain(), out = ac.createGain(); out.gain.value = wet;
  const pre = ac.createBiquadFilter(); pre.type = 'lowpass'; pre.frequency.value = 5200;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120;
  input.connect(hp); hp.connect(pre);
  const times = [0.1213, 0.1687, 0.2229, 0.2861].map(t => t * size);
  const merger = ac.createChannelMerger(2);
  const lines = times.map(t => {
    const d = ac.createDelay(2); d.delayTime.value = t;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = damp; lp.Q.value = 0.3;
    const self = ac.createGain(); self.gain.value = fb;
    const next = ac.createGain(); next.gain.value = cross;
    d.connect(lp); lp.connect(self); self.connect(d);
    return { d, lp, next };
  });
  lines.forEach((l, i) => { pre.connect(l.d); l.lp.connect(l.next); l.next.connect(lines[(i + 1) % lines.length].d); l.lp.connect(merger, 0, i % 2); });
  merger.connect(out);
  return { input, out };
}

function osc(ac, type, freq, detune = 0) { const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune; return o; }
function lfo(ac, rate, depth, target) { const o = osc(ac, 'sine', rate), g = ac.createGain(); g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; }

/**
 * One realm bed on any BaseAudioContext.  Returns { out (GainNode), tick(now), stop(at), nodes }.
 * `dry` goes straight out, `send` feeds the reverb.
 */
function makeBed(ac, prof, dry, send, noise) {
  const out = ac.createGain(); out.gain.value = 0;
  // per-bed trim, measured with renderBed so every realm lands near -24 dBFS RMS at volume 0.6 (theatre stays near silent)
  const trim = ac.createGain(); trim.gain.value = { plaza: 0.32, sanctum: 1.9, warroom: 0.9, theatre: 1.6, network: 0.85, forge: FORGE_TRIM }[prof.kind] ?? 1;
  out.connect(trim); trim.connect(dry);
  const wet = ac.createGain(); wet.gain.value = 1; trim.connect(wet); wet.connect(send);
  const nodes = [];                                   // sources to stop
  const r = rng(prof.seed);
  const scale = MODES[prof.mode] || MODES.pentatonic;
  const f0 = mtof(prof.root);
  const start = (n) => { n.start(); nodes.push(n); return n; };
  const voice = (freq, type, level, detune = 6, filt = 2400) => {
    const g = ac.createGain(); g.gain.value = level;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filt; lp.Q.value = 0.4;
    for (const d of [-detune, detune]) { const o = osc(ac, type, freq, d); o.connect(lp); start(o); nodes.push(lfo(ac, 0.05 + r() * 0.07, detune * 0.6, o.detune)); }
    lp.connect(g); g.connect(out);
    nodes.push(lfo(ac, 0.017 + r() * 0.03, level * 0.35, g.gain));
    return g;
  };
  const noiseBand = (type, freq, q, level, buf = noise.pink) => {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = r() * 2;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.value = level;
    s.connect(f); f.connect(g); g.connect(out); start(s);
    return { f, g };
  };
  let next = 0;
  const events = [];
  // ---- event voices (scheduled ahead by tick)
  const bell = (t, freq, level = 0.05, len = 4) => {
    const g = ac.createGain(); g.gain.value = 0; g.connect(out);
    [[1, 1], [2.0, 0.42], [2.76, 0.3], [5.4, 0.12], [8.93, 0.05]].forEach(([k, a]) => {
      const o = osc(ac, 'sine', freq * k); const e = ac.createGain(); e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(level * a, t + 0.006); e.gain.exponentialRampToValueAtTime(1e-4, t + len / Math.sqrt(k));
      o.connect(e); e.connect(g); o.start(t); o.stop(t + len + 0.1);
    });
    g.gain.setValueAtTime(1, t);
  };
  const drum = (t, level = 0.3) => {
    const o = osc(ac, 'sine', 64); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(41, t + 0.35);
    const e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(level, t + 0.008); e.gain.exponentialRampToValueAtTime(1e-4, t + 1.6);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    o.connect(e); e.connect(lp); lp.connect(out); o.start(t); o.stop(t + 1.7);
    const s = ac.createBufferSource(); s.buffer = noise.brown; const ne = ac.createGain(); ne.gain.setValueAtTime(level * 0.5, t); ne.gain.exponentialRampToValueAtTime(1e-4, t + 0.22);
    s.connect(ne); ne.connect(lp); s.start(t, r() * 2); s.stop(t + 0.3);
  };
  const drip = (t, freq, level = 0.03) => {
    const o = osc(ac, 'sine', freq); o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.45, t + 0.05);
    const e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(level, t + 0.004); e.gain.exponentialRampToValueAtTime(1e-4, t + 0.35);
    o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.4);
  };
  const note = (deg, oct = 0) => { const n = scale.length; const o2 = Math.floor(deg / n); return f0 * Math.pow(2, (scale[((deg % n) + n) % n] + 12 * (o2 + oct)) / 12); };

  switch (prof.kind) {
    case 'plaza': {                                    // open fifths, a soft air, distant bells
      voice(f0 / 2, 'sine', 0.16, 5, 900); voice(f0 * 0.75, 'triangle', 0.07, 7, 1200); voice(f0, 'sine', 0.07, 4, 1600); voice(f0 * 1.5, 'sine', 0.025, 9, 2000);
      noiseBand('bandpass', 700, 0.5, 0.018);
      events.push({ every: [5, 12], fire: t => { const k = Math.floor(r() * 8); bell(t, note(k, 1), 0.022 + r() * 0.012, 5); if (r() < 0.4) bell(t + 0.45, note(k + 2, 1), 0.014, 4); } });
      break;
    }
    case 'sanctum': {                                  // a low choir-like pad: saws through vowel formants
      const formants = [[700, 8, 1], [1220, 10, 0.5], [2600, 12, 0.25]];
      for (const [ratio, lvl] of [[1, 0.06], [1.5, 0.04], [2, 0.03], [2.4, 0.015]]) {
        const g = ac.createGain(); g.gain.value = lvl; g.connect(out);
        const bank = formants.map(([f, q, a]) => { const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const ga = ac.createGain(); ga.gain.value = a; bp.connect(ga); ga.connect(g); nodes.push(lfo(ac, 0.031 + r() * 0.02, f * 0.18, bp.frequency)); return bp; });
        for (const d of [-9, 0, 8]) { const o = osc(ac, 'sawtooth', f0 / 2 * ratio, d + (r() - 0.5) * 4); bank.forEach(b => o.connect(b)); start(o); nodes.push(lfo(ac, 0.07 + r() * 0.05, 5, o.detune)); }
        nodes.push(lfo(ac, 0.021 + r() * 0.02, lvl * 0.5, g.gain));
      }
      voice(f0 / 4, 'sine', 0.09, 3, 400);
      events.push({ every: [14, 24], fire: t => bell(t, note(Math.floor(r() * 5), 1), 0.012, 7) });
      break;
    }
    case 'warroom': {                                  // taiko-like distant pulses and wind
      voice(f0 / 2, 'sine', 0.11, 4, 300); voice(f0 * 0.75, 'triangle', 0.03, 8, 500);
      const w = noiseBand('bandpass', 500, 0.9, 0.05);
      nodes.push(lfo(ac, 0.06, 260, w.f.frequency)); nodes.push(lfo(ac, 0.045, 0.03, w.g.gain));
      events.push({ every: [4, 9], fire: t => { const n = 1 + Math.floor(r() * 3); for (let k = 0; k < n; k++) drum(t + k * (0.42 + r() * 0.12), (k === n - 1 ? 0.28 : 0.18) * (0.7 + r() * 0.3)); } });
      break;
    }
    case 'theatre': {                                  // near silence: room tone
      noiseBand('lowpass', 180, 0.5, 0.06, noise.brown);
      noiseBand('bandpass', 1100, 0.7, 0.004);
      voice(f0 / 4, 'sine', 0.025, 2, 200);
      break;
    }
    case 'network': {                                  // glassy drips and a sub hum
      voice(46, 'sine', 0.16, 1.5, 200); voice(92, 'sine', 0.025, 3, 300);
      noiseBand('highpass', 5200, 0.4, 0.006);
      events.push({ every: [0.7, 3.2], fire: t => drip(t, note(Math.floor(r() * 10), 3), 0.02 + r() * 0.02) });
      break;
    }
    case 'pad': {                                  // a shimmering high pad
      for (const [k, lvl] of [[1, 0.045], [1.25, 0.03], [1.5, 0.035], [2, 0.022], [3, 0.008]]) {
        const g = voice(f0 * k, k > 1.6 ? 'sine' : 'triangle', lvl, 11, 3800);
        nodes.push(lfo(ac, 4.5 + r() * 2.5, lvl * 0.25, g.gain));
      }
      voice(f0 / 2, 'sine', 0.05, 3, 800);
      noiseBand('bandpass', 7200, 2.0, 0.006);
      events.push({ every: [3, 8], fire: t => bell(t, note(Math.floor(r() * 7), 2), 0.012 + r() * 0.008, 3) });
      break;
    }
    case 'forge': {                                    // the furnace's low roar, the bellows' slow breath, coals ticking
      // everything passes one gain that follows how lit the hall is; the coal ticks re-read it, so a hall that lights or
      // goes cold while the visitor stands in it is heard to change within a second or two
      const want = () => { const v = prof.level ? Number(prof.level()) : 1; return Number.isFinite(v) ? clamp(v, 0, 1) : 0; };
      const lvl = ac.createGain(); lvl.gain.value = want(); lvl.connect(out);
      const band = (buf, type, freq, q, level) => {
        const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = r() * 2;
        const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        const g = ac.createGain(); g.gain.value = level; s.connect(f); f.connect(g); g.connect(lvl); start(s);
        return { f, g };
      };
      const roar = band(noise.brown, 'lowpass', 170, 0.7, 0.5);
      nodes.push(lfo(ac, 0.07, 40, roar.f.frequency), lfo(ac, 0.05, 0.1, roar.g.gain));
      const body = band(noise.pink, 'bandpass', 380, 0.6, 0.03);
      nodes.push(lfo(ac, 0.11, 90, body.f.frequency));
      // the bellows: a breath of air every six seconds or so, and the fire swelling with it (one rate, so they move together)
      const breath = band(noise.pink, 'bandpass', 760, 1.1, 0.028);
      const rate = 0.15 + r() * 0.03;
      nodes.push(lfo(ac, rate, 0.028, breath.g.gain), lfo(ac, rate, 0.14, roar.g.gain));
      const hum = osc(ac, 'sine', f0 / 2), hg = ac.createGain(); hg.gain.value = 0.05; hum.connect(hg); hg.connect(lvl); start(hum);
      events.push({ every: [0.5, 2.6], fire: t => {
        const v = want(); lvl.gain.setTargetAtTime(v, t, 0.8);
        if (v <= 0) return;
        const s = ac.createBufferSource(); s.buffer = noise.pink; const hp = ac.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2400 + r() * 2600; hp.Q.value = 2;
        const e = ac.createGain(); e.gain.setValueAtTime(0.05 * v * (0.4 + r() * 0.6), t); e.gain.exponentialRampToValueAtTime(1e-4, t + 0.05);
        s.connect(hp); hp.connect(e); e.connect(out); s.start(t, r() * 3); s.stop(t + 0.07);
      } });
      break;
    }
  }
  return {
    out,
    tick(now) {
      if (!events.length) return;
      if (!next) next = now + 1.5 + r() * 2;
      while (next < now + 0.3) { for (const e of events) e.fire(Math.max(next, now + 0.02)); const ev = events[0].every; next += ev[0] + r() * (ev[1] - ev[0]); }
    },
    stop(at) { for (const n of nodes) { try { n.stop(at); } catch (e) { /* already stopped */ } } },
    disconnect() { try { out.disconnect(); trim.disconnect(); wet.disconnect(); } catch (e) { /* gone */ } },
  };
}

// ------------------------------------------------------------------------------------------ the module
export function createAudio(ctx = {}) {
  const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  const ls = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  let enabled = ls('empyrean-sound') !== 'off';
  const v0 = Number(ls('empyrean-volume'));
  let volume = ls('empyrean-volume') !== null && Number.isFinite(v0) ? clamp(v0, 0, 1) : 0.6;
  const silent = !!ctx.shot || !AC;
  let ac = null, unlocked = false, master = null, world = null, bedBus = null, duckG = null, musicBus = null, fxBus = null, reverb = null, noise = null;
  let realm = null, bed = null, suspendTimer = 0, ducked = false;
  const handles = new Set();
  const OUT = 0.5;                                    // headroom: bed RMS lands near -24 dBFS at volume 0.6

  function build() {
    ac = new AC({ latencyHint: 'playback' });
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.knee.value = 10; comp.attack.value = 0.02; comp.release.value = 0.4;
    master = ac.createGain(); master.gain.value = 0; master.connect(comp); world = ac.createGain(); world.gain.value = hushed() ? 0 : 1; world.connect(master); comp.connect(ac.destination);
    reverb = makeReverb(ac, { size: 1, fb: 0.56, cross: 0.22, damp: 2600, wet: 0.55 }); reverb.out.connect(world);
    duckG = ac.createGain(); duckG.gain.value = 1; duckG.connect(world);
    bedBus = ac.createGain(); bedBus.gain.value = OUT; bedBus.connect(duckG);
    musicBus = ac.createGain(); musicBus.gain.value = 0.9; musicBus.connect(world);
    fxBus = ac.createGain(); fxBus.gain.value = 0.8; fxBus.connect(world); fxBus.connect(reverb.input);
    noise = { pink: noiseBuffer(ac, 'pink'), brown: noiseBuffer(ac, 'brown') };
  }
  function applyMaster() {
    if (!ac) return;
    const now = ac.currentTime;
    master.gain.cancelScheduledValues(now); master.gain.setTargetAtTime(enabled ? volume : 0, now, 0.35);
    clearTimeout(suspendTimer);
    if (!enabled) suspendTimer = setTimeout(() => { if (!enabled && ac && ac.state === 'running') ac.suspend().catch(() => {}); }, 1600);
    else if (ac.state === 'suspended' && unlocked) ac.resume().catch(() => {});
    for (const h of handles) { if (!h.el) continue; if (enabled) { if (h.el.paused && !h.stopped) h.el.play().catch(() => {}); } else h.el.pause(); }
  }
  // ---- who has the floor
  const holders = new Map(), hushed = () => [...holders.values()].some(r => r <= 4), given = () => [...holders.values()].some(r => r === 5);
  function settleFloor(wait = 0, over = 0) {
    if (!ac) return; const now = ac.currentTime, g = world.gain, to = hushed() ? 0 : 1; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); if (to) g.setTargetAtTime(1, now + wait, Math.max(0.05, over / 4)); else g.setTargetAtTime(0, now, 0.12);
  }
  const floor = {
    take(who, rank = 3) {
      const key = Symbol(who), was = given(); holders.set(key, rank); if (rank <= 4) settleFloor(); else if (!was) startBed(null);
      return { free({ wait = 0, over = 4 } = {}) { if (!holders.delete(key)) return; if (rank <= 4) settleFloor(wait, over); else if (!given() && realm) startBed(realm); } };
    },
    get silent() { return hushed(); }, get level() { return world ? world.gain.value : 1; }, get who() { return [...holders].map(([k, r]) => [k.description, r]); },
  };
  function startBed(rm) {
    if (rm && given()) return;
    if (!ac || !unlocked) return;
    const now = ac.currentTime;
    if (bed) { const old = bed; old.out.gain.cancelScheduledValues(now); old.out.gain.setTargetAtTime(0, now, 0.9); old.stop(now + 5); setTimeout(() => old.disconnect(), 5500); bed = null; }
    if (!rm) return;
    const prof = profileFor(rm);
    bed = makeBed(ac, prof, bedBus, reverb.input, noise);
    bed.kind = prof.kind;
    bed.out.gain.setValueAtTime(0, now); bed.out.gain.setTargetAtTime(1, now + 0.3, 1.4);
  }
  function unlock() {
    if (silent) return false;
    try {
      if (!ac) build();
      if (ac.state !== 'running' && enabled) ac.resume().catch(() => {});
      if (!unlocked) { unlocked = true; applyMaster(); if (realm) startBed(realm); for (const h of handles) if (!h.el && !h.stopped) startHandle(h); }
      removeGesture();
      return true;
    } catch (e) { return false; }
  }
  const GESTURES = ['pointerdown', 'keydown', 'touchend'];
  const onGesture = () => unlock();
  function removeGesture() { for (const g of GESTURES) window.removeEventListener(g, onGesture, true); }
  if (!silent) for (const g of GESTURES) window.addEventListener(g, onGesture, { capture: true, passive: true });

  // ---- positional file playback
  function startHandle(h) {
    if (!ac || h.stopped || h.el) return;
    const el = new Audio(); el.preload = 'auto'; el.loop = !!h.loop; el.src = h.url;
    const src = ac.createMediaElementSource(el);
    const an = ac.createAnalyser(); an.fftSize = 512;
    const g = ac.createGain(); g.gain.value = 0;
    const p = ac.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.5; p.maxDistance = 90; p.rolloffFactor = 1.25;
    src.connect(an); an.connect(g); g.connect(p); p.connect(musicBus);
    Object.assign(h, { el, src, an, g, p, buf: new Float32Array(an.fftSize) });
    el.addEventListener('ended', () => { if (!h.loop) h.stop(); });
    if (enabled) el.play().catch(() => {});
  }
  function playAt(url, object3D, { loop = true, title = '' } = {}) {
    const h = { url, object: object3D, loop, title, stopped: false, el: null, lvl: 0,
      get playing() { return !h.stopped && !!h.el && !h.el.paused; },
      level() {
        if (!h.an) return 0;
        h.an.getFloatTimeDomainData(h.buf); let s = 0; for (let i = 0; i < h.buf.length; i++) s += h.buf[i] * h.buf[i];
        return clamp(Math.sqrt(s / h.buf.length) * 4 * (h.audible ? 1 : 0.3), 0, 1);
      },
      stop() {
        if (h.stopped) return; h.stopped = true; handles.delete(h);
        if (!h.el) return;
        const now = ac.currentTime; h.g.gain.cancelScheduledValues(now); h.g.gain.setTargetAtTime(0, now, 0.15);
        const { el, src, an, g, p } = h;
        setTimeout(() => { try { el.pause(); el.removeAttribute('src'); el.load(); src.disconnect(); an.disconnect(); g.disconnect(); p.disconnect(); } catch (e) { /* gone */ } }, 600);
      },
    };
    if (silent || !url) { h.stopped = true; return h; }
    handles.add(h);
    if (unlocked) startHandle(h);
    return h;
  }

  // ---- chimes for the music eggs
  function chime({ mode = 'pentatonic', tempo = 1, seed = 1, root, level = 0.06 } = {}) {
    if (silent) return 0;
    if (!unlocked) unlock();
    if (!ac) return 0;
    const sc = MODES[mode] || MODES.pentatonic, r = rng((seed >>> 0) * 2654435761 + 7);
    const f0 = mtof(root ?? (62 + Math.floor(r() * 5)));
    const n = 5 + Math.floor(r() * 4), step = 0.26 / clamp(tempo, 0.3, 3);
    let deg = Math.floor(r() * sc.length), t = ac.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const o2 = Math.floor(deg / sc.length), f = f0 * Math.pow(2, (sc[((deg % sc.length) + sc.length) % sc.length] + 12 * o2) / 12);
      const len = i === n - 1 ? 3.2 : 1.6;
      [[1, 1], [2.0, 0.35], [3.0, 0.12], [4.2, 0.05]].forEach(([k, a]) => {
        const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * k;
        const e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(level * a, t + 0.005); e.gain.exponentialRampToValueAtTime(1e-4, t + len / k);
        o.connect(e); e.connect(fxBus); o.start(t); o.stop(t + len + 0.1);
      });
      deg += [-2, -1, 1, 1, 2, 3][Math.floor(r() * 6)];
      t += step * (r() < 0.25 ? 2 : 1);
    }
    return t - ac.currentTime + 3;
  }

  // ---- a small bronze bell, struck once: its five partials (hum, prime, tierce, quint, nominal), the high ones gone first
  function bell(level = 0.05) {
    if (silent) return false;
    if (!unlocked) unlock();
    if (!ac) return false;
    const t = ac.currentTime + 0.02, f0 = 587.3;
    for (const [k, a, len] of [[0.5, 0.45, 4.2], [1, 1, 3.4], [1.19, 0.5, 2.6], [1.5, 0.28, 2.0], [2, 0.6, 1.6], [2.98, 0.18, 0.8]]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * k;
      const e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(level * a, t + 0.004); e.gain.exponentialRampToValueAtTime(1e-4, t + len);
      o.connect(e); e.connect(fxBus); o.start(t); o.stop(t + len + 0.1);
    }
    return true;
  }

  // ---- per frame
  let pos = [0, 0, 0];
  function update(t, dt, camera) {
    if (!ac || !unlocked || ac.state !== 'running') return;
    const now = ac.currentTime;
    if (bed) bed.tick(now);
    if (camera) {
      const L = ac.listener, e = camera.matrixWorld.elements;
      pos = [e[12], e[13], e[14]];
      const fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
      if (L.positionX) { L.positionX.value = pos[0]; L.positionY.value = pos[1]; L.positionZ.value = pos[2]; L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz; L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz; }
      else { L.setPosition(pos[0], pos[1], pos[2]); L.setOrientation(fx, fy, fz, ux, uy, uz); }
    }
    // the nearest music source is audible; the rest fall silent
    let best = null, bd = Infinity;
    for (const h of handles) {
      if (!h.el || !h.object) continue;
      const w = h.object.matrixWorld.elements, x = w[12], y = w[13] + 1.3, z = w[14];
      if (h.p.positionX) { h.p.positionX.value = x; h.p.positionY.value = y; h.p.positionZ.value = z; } else h.p.setPosition(x, y, z);
      const d = Math.hypot(x - pos[0], y - pos[1], z - pos[2]);
      if (d < bd) { bd = d; best = h; }
    }
    for (const h of handles) { if (!h.g) continue; const on = h === best; if (on !== h.audible) { h.audible = on; h.g.gain.cancelScheduledValues(now); h.g.gain.setTargetAtTime(on ? (ducked ? 0.45 : 1) : 0, now, 0.6); } }
  }

  const api = {
    get unlocked() { return unlocked; },
    get enabled() { return enabled; },
    get volume() { return volume; },
    get context() { return ac; },
    get bed() { return bed ? bed.kind : null; },
    setEnabled(on) { enabled = !!on; if (enabled && !silent && !unlocked) { /* waits for a gesture */ } applyMaster(); },
    setVolume(v) { volume = clamp(Number(v) || 0, 0, 1); applyMaster(); },
    enter(rm) { realm = rm || null; startBed(realm); api.onEnter?.(realm); },
    /** Another music for the whole place (music/songs.js): it is heard as the bed is, and goes down with it while somebody speaks. */
    through(node) { if (duckG) node.connect(duckG); }, onEnter: null, get realm() { return realm; },
    leave() { realm = null; startBed(null); },
    duck(on) {
      ducked = !!on;
      if (!ac) return;
      const now = ac.currentTime; duckG.gain.cancelScheduledValues(now); duckG.gain.setTargetAtTime(ducked ? 0.3 : 1, now, ducked ? 0.12 : 0.8);
      for (const h of handles) if (h.g && h.audible) { h.g.gain.cancelScheduledValues(now); h.g.gain.setTargetAtTime(ducked ? 0.45 : 1, now, 0.3); }
    },
    /** The Forge: a hammer on the anvil.  An inharmonic ring (a struck bar's partials), brighter for a refusal. */
    strike({ cold = false, level = 0.05 } = {}) {
      if (silent || !ac || !unlocked) return;
      const t = ac.currentTime + 0.02, f = cold ? 1310 : 1046;
      [[1, 1, 2.6], [2.76, 0.5, 1.4], [5.4, 0.22, 0.8], [8.93, 0.1, 0.45], [13.3, 0.05, 0.25]].forEach(([k, a, len]) => {
        const o = osc(ac, 'sine', f * k); const e = ac.createGain(); e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(level * a, t + 0.002); e.gain.exponentialRampToValueAtTime(1e-4, t + len);
        o.connect(e); e.connect(fxBus); o.start(t); o.stop(t + len + 0.05);
      });
      const s = ac.createBufferSource(); s.buffer = noise.pink; const e = ac.createGain();       // the blow itself: a short dull knock
      e.gain.setValueAtTime(level * 1.6, t); e.gain.exponentialRampToValueAtTime(1e-4, t + 0.06);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      s.connect(lp); lp.connect(e); e.connect(fxBus); s.start(t); s.stop(t + 0.08);
    },
    chime, bell, playAt, unlock, update, floor,
    /** Dev: render `secs` of a realm's bed offline (no speakers) and measure it at the current volume. */
    async renderBed(id = 'plaza', secs = 12, vol = volume) {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC) return null;
      const oc = new OAC(2, Math.floor(44100 * secs), 44100);
      const m = oc.createGain(); m.gain.value = vol; m.connect(oc.destination);
      const rv = makeReverb(oc, { wet: 0.55 }); rv.out.connect(m);
      const bus = oc.createGain(); bus.gain.value = OUT; bus.connect(m);
      const b = makeBed(oc, profileFor({ id }), bus, rv.input, { pink: noiseBuffer(oc, 'pink'), brown: noiseBuffer(oc, 'brown') });
      b.out.gain.value = 1;
      for (let t = 0; t < secs; t += 0.25) b.tick(t);
      const buf = await oc.startRendering();
      let s = 0, peak = 0, n = 0; const skip = Math.floor(44100 * Math.min(4, secs / 3));
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = skip; i < d.length; i++) { s += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); n++; } }
      const rms = Math.sqrt(s / n);
      return { id, kind: profileFor({ id }).kind, rms: +rms.toFixed(4), peak: +peak.toFixed(3), dbfs: +(20 * Math.log10(rms + 1e-9)).toFixed(1), peakDb: +(20 * Math.log10(peak + 1e-9)).toFixed(1) };
    },
    dispose() {
      removeGesture(); clearTimeout(suspendTimer);
      for (const h of [...handles]) h.stop();
      if (ac) { try { ac.close(); } catch (e) { /* closed */ } }
      ac = null; unlocked = false; bed = null;
    },
  };
  return api;
}
