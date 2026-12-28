// Motion for a living figure: named clips on the figure's skeleton, cross-faded, with the root's travel taken out
// of the pose and handed back as root motion (so the figure's own place moves exactly as far as the clip's feet).
//
//   const mo = createMotion({ root, bones, clips, motionRest, figureRest });
//   mo.play('walk', { fade: 0.25 });            // cross-fade to a clip (loops loop, the rest play once and hold)
//   const d = mo.update(dt);                    // advance; d = { dx, dz, dyaw, dy } in her own frame (+Z ahead, +X her left)
//   mo.speedOf('walk')  m/s of a looping clip's travel;  mo.travelOf('walk_stop')  m;  mo.yawOf('turn_left_90')  rad
//   mo.riseOf('step_up')  m the clip lifts her (its root's height change, handed back as d.dy like the travel)
//   mo.marks('turn_180')  the clip's own marks from the motion file (glTF animation extras: planted_frames, contacts,
//                         gaze, steps, edge_z_m, rise_m, ...), or {}
//   mo.layer('gesture_offer', { fade: 0.2 })    an upper-body one-shot laid over whatever plays (marks.layer "upper")
//
// Retargeting (docs/FIGURE.md): a clip is rotations of the main bones by name plus the root's translation. Each
// rotation is played as its change from the motion file's own rest pose, applied on the figure's rest pose
// (q_figure = rest_figure * rest_motion^-1 * q_motion), and the root's travel is scaled by the ratio of hip heights.
// So a clip made on the base skeleton plays on a figure whose bones rest a little differently; re-fitting the motion
// to the final figure (the motion tool's job) only makes that change smaller.
//
// Flight clips (motion version 2: stairs_up / stairs_down, their _in and _out; any clip whose marks carry rise_m and
// tread_m): the root's whole height curve is root motion (d.dy), and their pose holds the root at one height, the
// walk's at its first frame, so that a chain walk -> _in -> loop ... -> _out -> walk is continuous in her body's height
// (the runtime adds the dy up from the floor the flight starts on; a stair loop's cycle rise is handed over at its wrap).
import * as THREE from '../../vendor/three/three.module.js';
import { keyOf, splitYaw, wrapAngle } from './rig.js';
import { smoothKeys, newFade, fadeStart, fadeAt } from './soft.js';

export const CLIP_NAMES = ['idle_breathe', 'idle_look', 'idle_hair', 'walk', 'walk_start', 'walk_stop', 'turn_left_90', 'turn_right_90', 'turn_180', 'greet', 'talk_a', 'talk_b',
  'idle_shift', 'idle_lookaround', 'step_up', 'step_down',
  // motion version 2
  'walk_b', 'walk_turn_left_45', 'walk_turn_right_45', 'stairs_up', 'stairs_down', 'stairs_up_in', 'stairs_up_out', 'stairs_down_in', 'stairs_down_out'];
export const LOOPS = new Set(['idle_breathe', 'walk', 'talk_a', 'talk_b', 'walk_b', 'stairs_up', 'stairs_down']);

const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _y = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _qi = new THREE.Quaternion();

/** Is a clip a flight clip (its marks say so: a rise and a tread, motion version 2's stairs)? */
export const isFlight = (name, marks) => !!(marks && Number.isFinite(+marks.rise_m) && Number.isFinite(+marks.tread_m) && (/^stairs_/.test(name) || marks.transition || marks.cycle_rise_m !== undefined));

/**
 * root: the Object3D the mixer animates (the figure's scene); bones: Map key -> bone; clips: AnimationClip[];
 * motionRest / figureRest: Map key -> { q: Quaternion, p: Vector3 } (rest local pose of each file).
 */
export function createMotion({ root, bones, clips, motionRest, figureRest, rootName = 'root', extras = null, seats = false }) {
  const rootKey = keyOf(rootName);
  const scale = (() => {
    const a = figureRest.get(rootKey), b = motionRest.get(rootKey);
    return a && b && b.p.y > 0.1 ? a.p.y / b.p.y : 1;
  })();
  const table = new Map();                       // name -> { clip, loop, traj }
  const made = [];
  for (const src of clips) {
    if (!CLIP_NAMES.includes(src.name) && !/^[a-z0-9_]{1,40}$/.test(src.name)) continue;
    const clip = retarget(src);
    if (clip) made.push([src, clip]);
  }
  const rootY0 = (name) => {
    const m = made.find(([src]) => src.name === name), tr = m && m[1].tracks.find(t => t.name === rootKey + '.position');
    return tr ? tr.values[1] : null;
  };
  // her root's height standing, in the clips' space: the standing clip's first frame (else the figure's rest). A step
  // clip may be written with its lower floor at 0 (a step down then starts 18 cm up): its pose is held at whichever
  // end stands at this height
  const standY = (() => {
    const y = rootY0('idle_breathe');
    if (y !== null) return y;
    const a = figureRest.get(rootKey); return a ? a.p.y : null;
  })();
  // the height a flight clip's pose holds its root at: the walk's at its first frame (every flight clip joins the walk there)
  const flightY = rootY0('walk') ?? standY ?? 0;
  const markOf = (name) => (extras && extras.get(name) && typeof extras.get(name) === 'object' ? extras.get(name) : {});
  for (const [src, clip] of made) {
    const marks = markOf(src.name);
    const loop = typeof marks.loop === 'boolean' ? marks.loop : LOOPS.has(src.name);
    const upper = marks.layer === 'upper';
    const c = upper ? prepareLayer(clip, marks) : prepare(clip, loop, isFlight(src.name, marks), marks.keeps_height === true, seats && /^sit/.test(marks.posture || ''));
    for (const t of c.clip.tracks) smoothKeys(t, t.name.endsWith('.quaternion') ? 4 : 3, !upper && loop);
    c.marks = marks;
    table.set(src.name, c);
  }
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map(), layers = new Map();
  for (const [name, c] of table) {
    if (c.layer) { const a = mixer.clipAction(c.clip, undefined, THREE.AdditiveAnimationBlendMode); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; layers.set(name, a); continue; }
    const a = mixer.clipAction(c.clip);
    a.setLoop(c.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = true;
    actions.set(name, a);
  }
  let current = null, warp = 1;
  // the weights: each action's own fade (soft.js), begun from the weight and the speed it has when it is interrupted; they always add up to 1
  const fades = new Map(), fadeOf = (a) => { let f = fades.get(a); if (!f) fades.set(a, f = newFade()); return f; };
  const weigh = (a, w) => { a.stopFading(); a.weight = a._effectiveWeight = w; };
  function fadeAll(to, dur) { for (const [a, f] of fades) if (a !== to && (f.w > 0 || f.to > 0)) fadeStart(f, 0, dur); fadeStart(fadeOf(to), 1, dur); }
  function fadesUpdate(dt) { for (const [a, f] of fades) { if (f.t >= f.dur && f.to === f.w) continue; const w = fadeAt(f, dt); weigh(a, Math.max(0, w)); } }
  function fadesEnd() { for (const [a, f] of fades) if (f.to === 0 && f.t >= f.dur && a.enabled) a.enabled = false; }      // (after the travel is taken. Not stopped: the mixer would forget what stands in for a bone no clip moves)
  const layer = { name: null, w: 0, goal: 0, fadeIn: 0.2, fadeOut: 0.2, t: 0, pace: 1 };

  function retarget(src) {
    const tracks = [];
    for (const t of src.tracks) {
      const dot = t.name.lastIndexOf('.'), key = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
      if (!bones.has(key)) continue;                                  // a bone this figure does not have
      if (prop === 'quaternion') {
        const fr = figureRest.get(key), mr = motionRest.get(key);
        const v = t.values.slice();
        if (fr && mr && Math.abs(fr.q.dot(mr.q)) < 0.999999) {
          const pre = fr.q.clone().multiply(mr.q.clone().invert());
          for (let i = 0; i < v.length; i += 4) { _q.fromArray(v, i).premultiply(pre).normalize().toArray(v, i); }
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(t.name, t.times.slice(), v));
      } else if (prop === 'position' && key === rootKey) {
        const v = t.values.slice(); for (let i = 0; i < v.length; i++) v[i] *= scale;
        tracks.push(new THREE.VectorKeyframeTrack(t.name, t.times.slice(), v));
      }
      // other translations, scales and morph weights are not part of a motion (docs/FIGURE.md)
    }
    if (!tracks.length) return null;
    return new THREE.AnimationClip(src.name, src.duration, tracks);
  }

  /** Take the root's travel (and, for a turn, its yaw) out of the clip; keep them as a trajectory. */
  function prepare(clip, loop, flight, keeps = false, seated = false) {
    const pos = clip.tracks.find(t => t.name === rootKey + '.position'), rot = clip.tracks.find(t => t.name === rootKey + '.quaternion');
    const T = clip.duration || 1;
    const n = 61, times = new Float64Array(n), tx = new Float64Array(n), tz = new Float64Array(n), ty = new Float64Array(n), yaw = new Float64Array(n);
    const P = pos ? pos.createInterpolant() : null, R = rot ? rot.createInterpolant() : null;
    const p0 = P ? Array.from(P.evaluate(0)) : [0, 0, 0];
    let y0 = 0;
    if (R) { _q.fromArray(R.evaluate(0)); y0 = splitYaw(_q); }
    for (let i = 0; i < n; i++) {
      const t = T * i / (n - 1); times[i] = t;
      const p = P ? P.evaluate(t) : p0; tx[i] = p[0] - p0[0]; tz[i] = p[2] - p0[2]; ty[i] = p[1] - p0[1];
      if (R) { _q.fromArray(R.evaluate(t)); yaw[i] = (i ? yaw[i - 1] + wrapAngle(splitYaw(_q) - y0 - yaw[i - 1]) : 0); }
    }
    const turn = Math.abs(yaw[n - 1]) > 5 * Math.PI / 180;
    // a one-shot that ends higher or lower (a step up or down): its rise becomes root motion too, so the clip's last
    // pose is the standing pose and her place carries the height (the runtime sets her floor from it)
    // (a step is 8 cm or more; a clip that ends a little lower, a stop that settles, keeps its own height curve)
    // A flight clip hands over its whole height curve, from the walk's height (flightY), loops included.
    // (a clip marked keeps_height ends lower or higher in its pose, not on another floor: to sit down, to stand up)
    const rise = flight ? ty[n - 1] : !loop && !keeps && Math.abs(ty[n - 1]) >= 0.08 ? ty[n - 1] : 0;
    const vx = loop ? tx[n - 1] / T : 0, vz = loop ? tz[n - 1] / T : 0;
    // the height the pose is held at: the start's, or (a clip written from the lower floor) the end's if that stands
    const holdY = flight ? flightY : rise && standY !== null && Math.abs(p0[1] + rise - standY) < Math.abs(p0[1] - standY) ? p0[1] + rise : p0[1];
    // (a flight clip's height curve is kept from the walk's height: its first dy carries any difference at its start)
    const yOff = flight ? p0[1] - flightY : 0;
    // rewrite the root tracks in place: loops keep their sway and lose the average drift; one-shots stand still
    if (pos) {
      const v = pos.values;
      for (let i = 0; i < pos.times.length; i++) {
        const t = pos.times[i];
        if (loop) { v[i * 3] -= vx * t; v[i * 3 + 2] -= vz * t; if (flight) v[i * 3 + 1] = holdY; if (seated) { v[i * 3] -= p0[0]; v[i * 3 + 2] -= p0[2]; } }
        else if (seated) { v[i * 3] = v[i * 3 + 2] = 0; }      // (written from where he stood before he sat down: his place has gone back with him already)
        else { v[i * 3] = p0[0]; v[i * 3 + 2] = p0[2]; if (rise || flight) v[i * 3 + 1] = holdY; }      // the hips' whole height curve goes to her place (ty), dips included
      }
    }
    if (rot && turn) {
      const v = rot.values;
      for (let i = 0; i < rot.times.length; i++) {
        _q.fromArray(v, i * 4);
        splitYaw(_q, _r);
        _y.setFromAxisAngle(_up, y0); _y.multiply(_r).toArray(v, i * 4);       // keep the starting yaw, drop the turn
      }
    }
    if (flight) for (let i = 0; i < n; i++) ty[i] += yOff;
    // travel in her own frame at the clip's start: (tx, tz) is already that frame (the clip faces +Z at t = 0)
    const e = n - 1, vEx = loop ? 0 : (tx[e] - tx[e - 1]) / (T / e), vEz = loop ? 0 : (tz[e] - tz[e - 1]) / (T / e);        // how fast it still carries her at its end
    const traj = { vEx, vEz, vEnd: Math.hypot(vEx, vEz), times, tx, tz, ty: rise || flight ? ty : new Float64Array(n), yaw: turn ? yaw : new Float64Array(n), T, loop, vx, vz, flight, cycleRise: flight && loop ? ty[n - 1] - ty[0] : 0, yOff };
    return { clip, loop, traj, speed: Math.hypot(vx, vz), travel: Math.hypot(tx[n - 1], tz[n - 1]), turn: turn ? yaw[n - 1] : 0, rise: flight ? ty[n - 1] - ty[0] : rise, flight };
  }

  /** An upper-body layer (a gesture): its own bones only, each as its change from the clip's first frame (the standing
   *  pose it starts and ends in), played additively over whatever the legs do. */
  function prepareLayer(clip, marks) {
    const keep = Array.isArray(marks.bones) && marks.bones.length ? new Set(marks.bones.map(keyOf)) : null;
    const lower = /^(root|pelvis|upperleg|lowerleg|foot|toe)/;
    clip.tracks = clip.tracks.filter(t => { const key = t.name.slice(0, t.name.lastIndexOf('.')); return t.name.endsWith('.quaternion') && (keep ? keep.has(key) : !lower.test(key)); });
    for (const t of clip.tracks) {
      const v = t.values; _qi.fromArray(v, 0).invert();
      for (let i = 0; i < v.length; i += 4) { _q.fromArray(v, i); _r.copy(_qi).multiply(_q).normalize().toArray(v, i); }
    }
    clip.blendMode = THREE.AdditiveAnimationBlendMode;
    const n = 2, zero = new Float64Array(n);
    return { clip, loop: false, layer: true, traj: { times: zero, tx: zero, tz: zero, ty: zero, yaw: zero, T: clip.duration, loop: false, vx: 0, vz: 0 }, speed: 0, travel: 0, turn: 0, rise: 0 };
  }

  /** a table read along a curve through its points (its speed has no corners) */
  function through(a, i, f, n) { const p = a[i], q = a[i + 1], m0 = i > 0 ? (q - a[i - 1]) / 2 : q - p, m1 = i < n - 2 ? (a[i + 2] - p) / 2 : q - p, f2 = f * f, f3 = f2 * f; return p * (2 * f3 - 3 * f2 + 1) + m0 * (f3 - 2 * f2 + f) + q * (3 * f2 - 2 * f3) + m1 * (f3 - f2); }
  function sample(tr, t, out) {
    const { times, T } = tr, n = times.length;
    if (tr.loop && !tr.flight) { out.x = tr.vx * t; out.z = tr.vz * t; out.y = 0; out.yaw = 0; return out; }
    if (tr.loop) {               // a flight loop: travel at its average speed, height along its own curve, cycle rise added each wrap
      const k = Math.floor(t / T), u0 = (t - k * T) / T * (n - 1), i0 = Math.min(n - 2, Math.floor(u0)), f0 = u0 - i0;
      out.x = tr.vx * t; out.z = tr.vz * t; out.yaw = 0;
      out.y = tr.ty[i0] + (tr.ty[i0 + 1] - tr.ty[i0]) * f0 + k * tr.cycleRise;
      return out;
    }
    const u = Math.max(0, Math.min(1, t / T)) * (n - 1), i = Math.min(n - 2, Math.floor(u)), f = u - i;
    out.x = through(tr.tx, i, f, n); out.z = through(tr.tz, i, f, n); out.yaw = through(tr.yaw, i, f, n); out.y = through(tr.ty, i, f, n);
    return out;
  }
  const NONE = { yawScale: 1, travelScale: 1, riseScale: 1, over: 0 }, A = { x: 0, z: 0, y: 0, yaw: 0 }, B = { x: 0, z: 0, y: 0, yaw: 0 };
  // what plays at the beginning of a frame: { c, a, t, w }, a list kept and written over
  const before = []; let nb = 0;
  function note(name, c, a) { if (!a || !a.isScheduled() || !a.enabled) return; const b = before[nb] || (before[nb] = { c: null, a: null, t: 0, w: 0 }); nb++; b.c = c; b.a = a; b.t = a.time; b.w = a.getEffectiveWeight(); }
  // three.js writes a mixed value into the scene only when it differs from the last frame's (PropertyMixer.apply).
  // The runtime turns bones after the mixer (planted feet, attention, the hip drop), so a clip that holds a bone still
  // (a steadied head, standing legs) would leave last frame's turned pose in place and the turns would pile up frame
  // after frame (seen on her real clips: the head rolled over in a few seconds). So every active binding is written
  // again from the mixer's own result, after every bone is put back to the mixer's last pose (update()). (The fields are r187's:
  // _bindings, _nActiveBindings, _accuIndex.)
  // the mixer's own pose of every bone after the last update (rest until the first): see update()
  const mixed = [];
  for (const [k] of figureRest) { const b = bones.get(k); if (b) mixed.push({ b, q: b.quaternion.clone(), p: b.position.clone(), q0: b.quaternion.clone(), p0: b.position.clone(), q1: b.quaternion.clone(), p1: b.position.clone() }); }
  /** Begin an action with her bones in their rest pose, then back: what the mixer keeps as a bone's own state, and mixes in for a clip that does not move that bone, is her rest,
   *  never last frame's leaning, looking or trailing on top of a clip */
  function begin(a) { for (const m of mixed) { m.q1.copy(m.b.quaternion); m.p1.copy(m.b.position); m.b.quaternion.copy(m.q0); m.b.position.copy(m.p0); } a.play(); for (const m of mixed) { m.b.quaternion.copy(m.q1); m.b.position.copy(m.p1); } }
  function snap() { for (const m of mixed) { m.q.copy(m.b.quaternion); m.p.copy(m.b.position); } }
  function restore() { for (const m of mixed) { m.b.quaternion.copy(m.q); m.b.position.copy(m.p); } }
  function rewrite() {
    const pms = mixer._bindings, n = mixer._nActiveBindings, ai = mixer._accuIndex;
    if (!Array.isArray(pms) || !(n >= 0) || (ai !== 0 && ai !== 1)) return;
    for (let i = 0; i < n; i++) { const pm = pms[i]; if (pm && pm.binding && pm.buffer) pm.binding.setValue(pm.buffer, (ai + 1) * pm.valueSize); }
  }
  function layerUpdate(dt) {
    if (!layer.name) return;
    const a = layers.get(layer.name), dur = table.get(layer.name).clip.duration;
    layer.t += dt;
    // in over fadeIn; out over fadeOut before the clip's end (a gesture ends in the standing pose, but the legs' clip
    // need not be standing there: the layer's own change is zero at its ends, and the weight eases it in and out)
    const left = (dur - a.time) / layer.pace;
    layer.goal = layer.stop || left < layer.fadeOut ? 0 : 1;
    const rate = dt / Math.max(0.01, layer.goal > layer.w ? layer.fadeIn : layer.fadeOut);
    layer.w = layer.goal > layer.w ? Math.min(layer.goal, layer.w + rate) : Math.max(layer.goal, layer.w - rate);
    const k = layer.w * layer.w * (3 - 2 * layer.w);
    a.setEffectiveWeight(k);
    if ((layer.goal === 0 && layer.w <= 0) || a.time >= dur - 1e-4 && layer.w <= 0) { a.stop(); layer.name = null; layer.w = 0; layer.stop = false; }
  }

  const api = {
    mixer, actions, layers, table, scale, flightY,
    get current() { return current; },
    has: (name) => table.has(name) && !table.get(name).layer,
    isLayer: (name) => !!(table.get(name) && table.get(name).layer),
    speedOf: (name) => (table.get(name) || {}).speed || 0,
    travelOf: (name) => (table.get(name) || {}).travel || 0,
    yawOf: (name) => (table.get(name) || {}).turn || 0,
    riseOf: (name) => (table.get(name) || {}).rise || 0,
    isFlight: (name) => !!(table.get(name) || {}).flight,
    marks: (name) => (table.get(name) || {}).marks || {},
    durationOf: (name) => { const c = table.get(name); return c ? c.clip.duration : 0; },
    action: (name) => actions.get(name) || layers.get(name) || null,
    /** The root's travel and turn at clip time t, in the clip's starting frame: { x, z, yaw, y }. */
    trajAt: (name, t) => { const c = table.get(name); return c ? sample(c.traj, t, { x: 0, z: 0, y: 0, yaw: 0 }) : { x: 0, z: 0, y: 0, yaw: 0 }; },
    /** Stride warp for looping travel (1 = as authored): root motion only; the feet are held by the caller's planting. */
    set warp(k) { warp = Math.max(0.6, Math.min(1.5, +k || 1)); }, get warp() { return warp; },
    /** Cross-fade to `name`. opts: fade (s), timeScale, at (start time, s), yawScale (turns: share of the clip's turn),
     *  travelScale (share of the clip's travel; loops too), riseScale (share of a flight clip's height change). */
    play(name, { fade = 0.3, timeScale = 1, at = 0, yawScale = 1, travelScale = 1, riseScale = 1 } = {}) {
      let a = actions.get(name);
      if (!a) return false;
      const prev = current ? actions.get(current) : null, c = table.get(name), pu = prev && prev.userData;
      // a loop that plays already goes on (begun again it would come up from nothing, out of the bind pose)
      if (a === prev && c.loop && !at && a.isRunning() && fadeOf(a).to === 1) { a.timeScale = timeScale; Object.assign(a.userData, { yawScale, travelScale, riseScale }); return true; }
      if (fadeOf(a).w > 0.01) {
        // the same clip again while it is still on her (two curves in a row, a stand left and come back to): an action cannot fade into itself, so a clip has a twin and the two take turns
        if (!c.twin) { c.twin = mixer.clipAction(c.clip.clone()); c.twin.setLoop(c.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); c.twin.clampWhenFinished = true; }
        const b = c.twin; c.twin = a; actions.set(name, a = b);
      }
      // the clip before ended (or came round) inside the last frame: this one begins as far in as that frame went on past it, so that no part of a frame is stood still
      if (!at && pu && pu.over > 0) at = Math.min(pu.over, c.clip.duration / 4);
      a.reset(); a.time = at; a.timeScale = timeScale; a.userData = { yawScale, travelScale, riseScale, at, over: 0 }; a.enabled = true; begin(a);
      for (const [x, y] of fades) if (!x.isScheduled()) { y.w = y.v = y.to = 0; y.t = y.dur; }      // (stopped from outside: it weighs nothing)
      const f = fadeOf(a); f.w = f.v = 0; weigh(a, 0); let some = false; for (const x of fades.values()) if (x.w > 0) some = true;
      if (some) fadeAll(a, fade); else { f.w = f.to = 1; f.t = f.dur; weigh(a, 1); }
      current = name;
      return true;
    },
    /** An upper-body one-shot over whatever plays (a gesture): in over fadeIn, out over fadeOut before its end; one at
     *  a time (a new one replaces it, easing it out); pace: how quick this one's hands are. Returns false for a name that is not a layer clip. */
    layer(name, { fadeIn = 0.2, fadeOut = 0.2, at = 0, pace = 1 } = {}) {
      const a = layers.get(name);
      if (!a) return false;
      if (layer.name && layer.name !== name) { const o = layers.get(layer.name); o.stop(); }
      a.reset(); a.time = at; a.timeScale = pace; a.enabled = true; a.setEffectiveWeight(0); begin(a);
      Object.assign(layer, { name, w: 0, goal: 1, fadeIn, fadeOut, t: 0, stop: false, pace });
      return true;
    },
    /** Ease the layer out now (over `fade` seconds from full, or the layer's own time). */
    layerStop(fade = 0) { if (layer.name && !layer.stop) { layer.stop = true; if (fade) layer.fadeOut = fade; } },
    /** The layer now: { name, w, t, time } (name null when none). */
    get layerState() { const a = layer.name ? layers.get(layer.name) : null; return { name: layer.name, w: layer.w, t: layer.t, time: a ? a.time : 0 }; },
    /** Hold one pose, nothing running (the "still" tier): the clip at time t, full weight. */
    hold(name, t = 0) {
      mixer.stopAllAction(); for (const f of fades.values()) { f.w = f.v = f.to = 0; f.t = f.dur; }
      layer.name = null; layer.w = 0;
      const a = actions.get(name) || actions.values().next().value;
      if (!a) return;
      a.reset(); a.time = t; a.setEffectiveWeight(1); { const f = fadeOf(a); f.w = f.to = 1; } a.play(); mixer.update(0); a.paused = true; rewrite(); snap();
      current = name;
    },
    /** Advance by dt; returns this frame's root motion in her own frame at the frame's start (dx, dz), her turn (dyaw)
     *  and her rise (dy, metres; clips that end higher or lower, and flight clips). */
    update(dt) {
      nb = 0; for (const [name, c] of table) { if (c.layer) continue; note(name, c, actions.get(name)); if (c.twin) note(name, c, c.twin); }
      // every bone back to what the mixer last gave it: a bone the mixer does not write this frame (no clip moves it,
      // or its clip just faded out) would otherwise keep last frame's turns from attention, feet and solver too
      restore();
      layerUpdate(dt); fadesUpdate(dt);
      mixer.update(dt);
      rewrite();
      snap();
      let dx = 0, dz = 0, dyaw = 0, dy = 0;
      for (let i = 0; i < nb; i++) {
        const b0 = before[i], a = b0.a, tr = b0.c.traj, w = (b0.w + a.getEffectiveWeight()) / 2;
        if (a.userData) a.userData.over = 0;
        if (w <= 0) continue;
        let t0 = b0.t, t1 = a.time;
        let ex = 0, ez = 0, ey = 0, eh = 0;
        const ud = a.userData || NONE;
        if (tr.loop) {
          if (t1 < t0 - tr.T / 2) ud.over = t1;
          let dt1 = t1 - t0; if (dt1 < -tr.T / 2) dt1 += tr.T; else if (dt1 > tr.T / 2) dt1 -= tr.T;
          ex = tr.vx * dt1; ez = tr.vz * dt1;
          ex *= warp * (ud.travelScale ?? 1); ez *= warp * (ud.travelScale ?? 1);
          if (tr.flight) {
            // the height along the loop's own curve; across the wrap its cycle rise is handed over
            const u0 = ((t0 % tr.T) + tr.T) % tr.T, u1 = ((t1 % tr.T) + tr.T) % tr.T;
            sample(tr, u0, A); sample(tr, u1, B);
            eh = (B.y - A.y + (dt1 > 0 && u1 < u0 ? tr.cycleRise : dt1 < 0 && u1 > u0 ? -tr.cycleRise : 0)) * (ud.riseScale ?? 1);
          }
        } else {
          sample(tr, t0, A); sample(tr, t1, B);
          // it ended while it was still carrying her (a start, a curve, a stair): she goes on at its last speed for the rest of this frame (the next clip begins that far in) and for as long
          // as it fades into the next, or every such join would stop her for an instant
          if (t0 >= tr.T - 1e-6) { const f = fades.get(a); if (tr.vEnd > 0.2 && f && f.to === 0) { B.x += tr.vEx * dt * a.timeScale; B.z += tr.vEz * dt * a.timeScale; } }
          else if (t1 >= tr.T - 1e-6 && tr.vEnd > 0.2) { const o = Math.max(0, dt * a.timeScale - (tr.T - t0)); ud.over = o; B.x += tr.vEx * o; B.z += tr.vEz * o; }
          // the clip's travel is in its starting frame: turn this step into her frame at t0
          const c0 = Math.cos(-A.yaw), s0 = Math.sin(-A.yaw), gx = B.x - A.x, gz = B.z - A.z;
          const ts = ud.travelScale ?? 1;
          ex = (gx * c0 + gz * s0) * ts; ez = (-gx * s0 + gz * c0) * ts; ey = (B.yaw - A.yaw) * (ud.yawScale ?? 1);
          eh = (B.y - A.y) * (tr.flight ? (ud.riseScale ?? 1) : 1);
        }
        dx += ex * w; dz += ez * w; dyaw += ey * w; dy += eh * w;
      }
      fadesEnd();
      return { dx, dz, dyaw, dy };
    },
    /** 0..1 through a clip (its own time / duration). */
    phase(name) { const a = actions.get(name), c = table.get(name); return a && c ? (a.time % c.clip.duration) / c.clip.duration : 0; },
    finished(name) { const a = actions.get(name), c = table.get(name); return !a || !c || (!c.loop && a.time >= c.clip.duration - 1e-3); },
    weight(name) { const a = actions.get(name); return a && a.isScheduled() && a.enabled ? a.getEffectiveWeight() : 0; },
    /** The actions being applied now (scheduled in the mixer, enabled), with their weights (layers not included). */
    *live() { for (const [name, c] of table) { if (c.layer) continue; const a = actions.get(name); if (a.isScheduled() && a.enabled && a.getEffectiveWeight() > 1e-3) yield [name, a, a.getEffectiveWeight()]; const b = c.twin; if (b && b.isScheduled() && b.enabled && b.getEffectiveWeight() > 1e-3) yield [name, b, b.getEffectiveWeight()]; } },
    dispose() { mixer.stopAllAction(); for (const c of table.values()) { mixer.uncacheClip(c.clip); if (c.twin) mixer.uncacheClip(c.twin.getClip()); } mixer.uncacheRoot(root); },
  };
  return api;
}
