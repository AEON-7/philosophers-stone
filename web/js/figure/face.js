// The face of a living figure: blinks and small eye movements (life), speech curves played on the audio clock, and
// weights set from outside, applied to every morphing mesh by the head contract's rules. Ported from the character
// tool's head player (lab/stage1a/player: life.js, player.js, curve.js; our own code), with two changes for a body in a
// world: the gaze adds to where attention points the eyes, and the event lists are pruned so a long visit stays small.
//
//   const face = createFace({ meshes, eyes: { L, R }, seed, low, calm, jaw });  calm: { shape: weight }, this one's own face at rest; jaw: [widest, gain], a beak or a quiet mouth: the jaw opens that far and no further, softly reached; the lips are not touched
//   face.setFace({ mouthSmileLeft: 0.3, ... })   weights by name (unlisted names keep their value; {} clears)
//   face.speak(curve, audio)                     curve: { fps, names[52], frames[n][52] } (or makeCurve()), audio: a media
//                                                element (or anything with currentTime) whose clock drives the curve;
//                                                returns { stop() }; it ends by itself when the audio ends or pauses
//   face.level = 0..1                            how loud she is now (the talk panel's meter), when there is no curve:
//                                                the mouth opens with it, another shape at each syllable
//   face.update(t, dt, gaze)                     gaze: [yawDeg, pitchDeg] from attention (+ yaw toward her left, + down)
//
// Rules (celina_head_v3.manifest.json, the head contract):
//  * one influence array for every morphing mesh, the same names in the same order;
//  * blink: eyeBlinkX = w and eyeBlinkX_half = 1 - |2w - 1|; the _half targets are never set directly;
//  * gaze: eye_L / eye_R turn about their own origin by Ry(yaw) * Rx(pitch), yaw_L = 20 (eyeLookOutLeft - eyeLookInLeft),
//    yaw_R = 20 (eyeLookInRight - eyeLookOutRight), pitch = 15 (eyeLookDownX - eyeLookUpX); eyeball and lids from the
//    same summed weights, so they never disagree;
//  * browInnerUp / cheekPuff are the merged targets; the split extras are not driven while the merged one is set;
//  * the speech model's eye channels are dropped (life owns blinks and gaze).
import * as THREE from '../../vendor/three/three.module.js';

export const ARKIT52 = ['eyeBlinkLeft', 'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft',
  'eyeSquintLeft', 'eyeWideLeft', 'eyeBlinkRight', 'eyeLookDownRight', 'eyeLookInRight', 'eyeLookOutRight',
  'eyeLookUpRight', 'eyeSquintRight', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawRight', 'jawOpen', 'mouthClose',
  'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft',
  'mouthFrownRight', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthRollLower',
  'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthPressLeft', 'mouthPressRight', 'mouthLowerDownLeft',
  'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'browDownLeft', 'browDownRight', 'browInnerUp',
  'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'noseSneerLeft',
  'noseSneerRight', 'tongueOut'];
// At the "low" tier speech and life drive only these (the rest stay at 0, which the shader skips): blinks, gaze lids, the jaw,
// and the mouth shapes that carry most of speech.  What setFace() asks for, a feeling, is shown at every tier.
export const LOW_SHAPES = new Set(['eyeBlinkLeft', 'eyeBlinkRight', 'eyeBlinkLeft_half', 'eyeBlinkRight_half', 'jawOpen', 'mouthClose',
  'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight', 'mouthPressLeft', 'mouthPressRight', 'mouthLowerDownLeft',
  'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'browInnerUp']);
// A feeling may part or press her lips; while she speaks they belong to her words, and only this much of it stays.
const LIPS = ['jawOpen', 'mouthClose', 'mouthPressLeft', 'mouthPressRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower'], LIPS_STAY = 0.3;
const LIFE_OWNS = /^eye(Blink|Look)/;
const SPLIT = { browInnerUpLeft: 'browInnerUp', browInnerUpRight: 'browInnerUp', cheekPuffLeft: 'cheekPuff', cheekPuffRight: 'cheekPuff' };
const GY = 20, GP = 15, D2R = Math.PI / 180;

function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => (x > 1 ? 1 : x < 0 ? 0 : x || 0);

/** A speech curve ({fps, names, frames}) sampled at t seconds, linear between frames; outside it, the end frames. */
export function makeCurve(json) {
  if (json && typeof json.sample === 'function') return json;
  const fps = +json.fps, names = json.names, frames = json.frames;
  if (!(fps > 0 && fps <= 240) || !Array.isArray(names) || !Array.isArray(frames) || !frames.length || names.length > 64) throw new Error('face: not a curve');
  const n = frames.length, k = names.length, out = new Float32Array(k);
  return {
    fps, names, length: n, duration: n / fps,
    sample(t) {
      const x = Math.max(0, Math.min(n - 1, t * fps)), i = Math.floor(x), j = Math.min(n - 1, i + 1), f = x - i, a = frames[i], b = frames[j];
      for (let c = 0; c < k; c++) out[c] = (+a[c] || 0) + ((+b[c] || 0) - (+a[c] || 0)) * f;
      return out;
    },
  };
}

/** Blinks and glances (the character tool's life layer), with its event lists pruned behind the clock. */
export function createLife({ seed = 1 } = {}) {
  const rnd = mulberry32(seed);
  const between = (r) => lerp(r[0], r[1], rnd());
  const O = { blinkEvery: [2.5, 6.0], blinkLength: [0.12, 0.18], glanceEvery: [0.8, 2.5], glanceMaxDeg: 6, saccadeSecs: [0.035, 0.06], blinkWithGlance: 0.3 };
  const blinks = [], glances = [];
  let nextBlink = between([0.6, 2.0]), nextGlance = between([0.3, 1.0]), gazeNow = [0, 0], horizon = 0;
  const lastBlinkStart = () => (blinks.length ? blinks[blinks.length - 1].t0 : -1e9);
  function extend(t) {
    while (horizon < t + 1) {
      if (nextGlance <= nextBlink) {
        const t0 = nextGlance;
        let to;
        if (rnd() < 0.45) to = [lerp(-1.2, 1.2, rnd()), lerp(-0.8, 0.8, rnd())];
        else { const a = rnd() * 6.283, r = O.glanceMaxDeg * Math.sqrt(lerp(0.15, 1, rnd())); to = [r * Math.cos(a), 0.7 * r * Math.sin(a)]; }
        const amp = Math.hypot(to[0] - gazeNow[0], to[1] - gazeNow[1]);
        glances.push({ t0, dur: between(O.saccadeSecs) * (0.6 + 0.4 * Math.min(1, amp / O.glanceMaxDeg)), from: gazeNow, to });
        gazeNow = to;
        if (amp > 3 && rnd() < O.blinkWithGlance && t0 - lastBlinkStart() > 0.8) { blinks.push({ t0: t0 - 0.02, len: between(O.blinkLength) }); nextBlink = t0 + between(O.blinkEvery); }
        nextGlance = t0 + between(O.glanceEvery); horizon = t0;
      } else {
        const t0 = nextBlink; blinks.push({ t0, len: between(O.blinkLength) }); nextBlink = t0 + between(O.blinkEvery); horizon = t0;
      }
    }
    // prune: keep what can still matter (the last glance before t, and blinks not yet over)
    while (blinks.length > 2 && blinks[0].t0 + blinks[0].len < t - 1) blinks.shift();
    while (glances.length > 2 && glances[1].t0 <= t - 1) glances.shift();
  }
  function blinkAt(t) {
    let w = 0;
    for (let i = blinks.length - 1; i >= 0; i--) {
      const b = blinks[i];
      if (b.t0 > t) continue;
      if (t > b.t0 + b.len) break;
      const u = (t - b.t0) / b.len, peak = 0.4;
      w = Math.max(w, u < peak ? smooth(u / peak) : 1 - smooth((u - peak) / (1 - peak)));
    }
    return w;
  }
  function gazeAt(t) {
    for (let i = glances.length - 1; i >= 0; i--) {
      const e = glances[i];
      if (e.t0 > t) continue;
      const k = smooth((t - e.t0) / e.dur);
      return [lerp(e.from[0], e.to[0], k), lerp(e.from[1], e.to[1], k)];
    }
    return [0, 0];
  }
  let lastT = -1;
  return {
    get sizes() { return [blinks.length, glances.length]; },
    sample(t) {
      if (t < lastT) { blinks.length = 0; glances.length = 0; horizon = t; nextBlink = t + between([0.6, 2.0]); nextGlance = t + between([0.3, 1.0]); }
      lastT = t; extend(t);
      return { blink: blinkAt(t), glance: gazeAt(t) };
    },
  };
}

// The mouth when only the loudness of her voice is known: open with it, rounder, wider or plainer from one syllable to the
// next (a rise of the loudness after a dip), lips together on a pause. No substitute for a real curve; she is seen to speak.
const MOUTHS = [
  { jawOpen: 0.42, mouthLowerDownLeft: 0.22, mouthLowerDownRight: 0.22, mouthUpperUpLeft: 0.1, mouthUpperUpRight: 0.1 },
  { jawOpen: 0.26, mouthFunnel: 0.34, mouthPucker: 0.12 },
  { jawOpen: 0.24, mouthStretchLeft: 0.18, mouthStretchRight: 0.18, mouthSmileLeft: 0.1, mouthSmileRight: 0.1, mouthLowerDownLeft: 0.2, mouthLowerDownRight: 0.2 },
  { jawOpen: 0.34, mouthFunnel: 0.12, mouthUpperUpLeft: 0.12, mouthUpperUpRight: 0.12, mouthLowerDownLeft: 0.12, mouthLowerDownRight: 0.12 },
];
/** level by level, the shapes' weights: { step(level, dt) -> { open 0..1, weights: { name: 0..1 } } | null at rest } */
export function createLoudMouth({ seed = 5 } = {}) {
  const rnd = mulberry32(seed), names = [...new Set(MOUTHS.flatMap(m => Object.keys(m)))], w = Object.fromEntries(names.map(n => [n, 0]));
  let open = 0, dip = 0, shape = 0, since = 1, next = 0.16;
  return {
    step(level, dt) {
      const l = clamp01(level); since += dt;
      dip = Math.min(dip + dt * 0.4, l);
      if (since > next && l > dip + 0.12) { shape = (shape + 1 + Math.floor(rnd() * (MOUTHS.length - 1))) % MOUTHS.length; since = 0; next = 0.11 + 0.08 * rnd(); dip = l; }
      open += (Math.sqrt(l) - open) * (1 - Math.exp(-dt / (Math.sqrt(l) > open ? 0.035 : 0.08)));          // quick to open, slower to close
      let any = 0;
      for (const n of names) { w[n] += ((MOUTHS[shape][n] || 0) * open - w[n]) * (1 - Math.exp(-dt / 0.045)); any = Math.max(any, w[n]); }
      return any > 0.002 ? { open, weights: w } : null;
    },
  };
}

/** An opening held under `most`, softly: as it comes up to half of that, then less and less. */
export const jawTo = (v, most) => { const h = most / 2; return v <= h ? v : h + h * (1 - Math.exp(-(v - h) / h)); };

export function createFace({ meshes = [], eyes = {}, seed = 7, low = false, calm = null, jaw = null } = {}) {
  const morph = meshes.filter(m => m && m.morphTargetInfluences && m.morphTargetDictionary);
  const names = morph.length ? Object.keys(morph[0].morphTargetDictionary).sort((a, b) => morph[0].morphTargetDictionary[a] - morph[0].morphTargetDictionary[b]) : [];
  const index = Object.fromEntries(names.map((n, i) => [n, i]));
  const okOrder = morph.every(m => names.every((n, i) => m.morphTargetDictionary[n] === i));
  const has = (n) => n in index;
  const base = new Float32Array(names.length), out = new Float32Array(names.length);
  // calm: the look this one's face has while nothing is felt (a laugh in the eyes): it lies under everything, and gives way to a feeling by as much as is felt
  const own = calm && names.some(n => calm[n] > 0) ? Float32Array.from(names, n => clamp01(+calm[n])) : null, felt = own ? new Float32Array(names.length) : base;
  const feel = () => { if (!own) return; let k = 0; for (let i = 0; i < base.length; i++) k = Math.max(k, base[i]); for (let i = 0; i < base.length; i++) felt[i] = clamp01(base[i] + own[i] * (1 - k)); };
  const eyeRest = {}; for (const k of ['L', 'R']) if (eyes[k]) eyeRest[k] = eyes[k].quaternion.clone();
  let lowMask = null;
  const setLow = (on) => { lowMask = on ? Float32Array.from(names, n => (LOW_SHAPES.has(n) ? 1 : 0)) : null; };
  setLow(low);
  const life = createLife({ seed });
  let speech = null, alive = true, level = 0, talks = 0;
  const loud = createLoudMouth({ seed: seed + 5 });
  const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();
  const eyeAngles = { L: [0, 0], R: [0, 0] };
  const set1 = (n, v) => {
    if (!has(n) || n.endsWith('_half')) return;
    if (SPLIT[n] && base[index[SPLIT[n]]] > 0 && v > 0) return;
    base[index[n]] = clamp01(+v);
  };
  const api = {
    names, okOrder, get count() { return names.length; }, eyeAngles,
    get speaking() { return !!speech; },
    set level(v) { level = clamp01(+v); }, get level() { return level; },
    set low(v) { setLow(!!v); }, get low() { return !!lowMask; },
    /** Life on or off (off: eyes open and still; the "still" tier). */
    set alive(v) { alive = !!v; }, get alive() { return alive; },
    setFace(weights) {
      if (!weights || typeof weights !== 'object') return api;
      if (!Object.keys(weights).length) base.fill(0);
      for (const k in weights) set1(k, weights[k]);
      return api;
    },
    speak(curve, audio) {
      const c = makeCurve(curve);
      const idx = c.names.map(n => (LIFE_OWNS.test(n) || !has(n) ? -1 : index[n]));
      const t0 = performance.now() / 1000;
      const clock = audio && typeof audio.currentTime === 'number' ? () => audio.currentTime : () => performance.now() / 1000 - t0;
      const me = { c, idx, clock, audio, stop() { if (speech === me) speech = null; } };
      speech = me;
      return me;
    },
    /** t: seconds (any steady clock), dt: seconds, gaze: [yawDeg, pitchDeg] from attention, or a pair for each eye, { L, R }: close by the two come together on
     *  whom they see.  hold 0..1: in a talk close by the small glances stay within the other's face. */
    update(t, dt, gaze = [0, 0], hold = 0) {
      feel(); out.set(felt);
      talks += ((speech || level > 0.02 ? 1 : 0) - talks) * Math.min(1, (dt || 0) * 8);
      if (talks > 1e-3) for (const n of LIPS) if (has(n)) out[index[n]] *= 1 - (1 - LIPS_STAY) * talks;
      const gz = gaze.L ? gaze : { L: gaze, R: gaze }, G = { L: [gz.L[0] || 0, gz.L[1] || 0], R: [gz.R[0] || 0, gz.R[1] || 0] };
      if (alive) {
        const L = life.sample(t);
        const add = (n, v) => { if (has(n)) out[index[n]] = clamp01(out[index[n]] + v); };
        add('eyeBlinkLeft', L.blink); add('eyeBlinkRight', L.blink);
        const q = 1 - 0.8 * hold; for (const k of ['L', 'R']) { G[k][0] += L.glance[0] * q; G[k][1] += L.glance[1] * q; }
      }
      if (speech) {
        const a = speech.audio;
        if (a && (a.ended || (a.paused && speech.clock() > 0.05))) speech = null;
        else {
          const v = speech.c.sample(speech.clock());
          for (let i = 0; i < speech.idx.length; i++) { const j = speech.idx[i]; if (j >= 0) out[j] = clamp01(out[j] + v[i]); }
          if (!a && speech.clock() > speech.c.duration + 0.2) speech = null;
        }
      }
      const m0 = loud.step(speech ? 0 : level, dt || 0);
      if (m0) for (const n in m0.weights) if (has(n)) out[index[n]] = clamp01(out[index[n]] + m0.weights[n]);
      const add = (n, v) => { if (v > 0 && has(n)) out[index[n]] = clamp01(out[index[n]] + v); };
      for (const [k, side, away] of [['L', 'Left', 1], ['R', 'Right', -1]]) {
        const y = G[k][0] = Math.max(-GY, Math.min(GY, G[k][0])), p = G[k][1] = Math.max(-GP, Math.min(GP, G[k][1]));
        add('eyeLookOut' + side, y * away / GY); add('eyeLookIn' + side, -y * away / GY); add('eyeLookDown' + side, p / GP); add('eyeLookUp' + side, -p / GP);
      }
      for (const s of ['Left', 'Right']) { const b = 'eyeBlink' + s, h = b + '_half'; if (has(b) && has(h)) { const w = out[index[b]]; out[index[h]] = 1 - Math.abs(2 * w - 1); } }
      if (jaw && has('jawOpen')) out[index.jawOpen] = jawTo(out[index.jawOpen] * jaw[1], jaw[0]);
      if (lowMask) for (let i = 0; i < out.length; i++) if (!lowMask[i]) out[i] = felt[i] * (talks > 1e-3 && LIPS.includes(names[i]) ? 1 - (1 - LIPS_STAY) * talks : 1);             // speech and life do without them; what she feels is a few shapes, and is told by just these
      for (const m of morph) { const mi = m.morphTargetInfluences; for (let i = 0; i < out.length && i < mi.length; i++) mi[i] = out[i]; }
      const w = (n) => (has(n) ? out[index[n]] : 0);
      eyeAngles.L = [GY * (w('eyeLookOutLeft') - w('eyeLookInLeft')), GP * (w('eyeLookDownLeft') - w('eyeLookUpLeft'))];
      eyeAngles.R = [GY * (w('eyeLookInRight') - w('eyeLookOutRight')), GP * (w('eyeLookDownRight') - w('eyeLookUpRight'))];
      if (!names.length) { eyeAngles.L = [...G.L]; eyeAngles.R = [...G.R]; }       // no face shapes: the eyes still turn
      for (const k of ['L', 'R']) {
        if (!eyes[k]) continue;
        _e.set(eyeAngles[k][1] * D2R, eyeAngles[k][0] * D2R, 0, 'YXZ');
        eyes[k].quaternion.copy(eyeRest[k]).multiply(_q.setFromEuler(_e));
      }
      return out;
    },
    /** Rest: no weight but the calm look, eyes ahead (the "still" tier). */
    rest() { out.fill(0); for (const m of morph) m.morphTargetInfluences.fill(0); if (own) for (const m of morph) for (let i = 0; i < own.length; i++) m.morphTargetInfluences[i] = own[i]; for (const k of ['L', 'R']) if (eyes[k]) eyes[k].quaternion.copy(eyeRest[k]); },
    lifeSizes: () => life.sizes,
  };
  return api;
}
