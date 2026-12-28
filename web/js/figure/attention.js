// Attention: she turns her eyes, then her head, then her shoulders toward what she attends to (the visitor), inside
// natural limits, easing in and out, and holds eye contact with small breaks (a look aside now and then).
//
//   const att = createAttention({ bones, seed });     // bones: Map key -> bone (rig.js keyOf names)
//   each frame, after the animation and before physics:
//     const g = att.update(dt, targetWorld | null, frame);   // frame: the figure's wrapper (her place and turn)
//     (options: engage 0..1, contact (breaks in eye contact), rise: the time constant her attention comes in with, s,
//      lead: a turn's lead, a target behind her looked toward as far as she can;
//      own: degrees her clip already turns her head off her front, not to be added to again;
//      hold: 0..1, in a talk close by: looks aside are rarer, shorter and smaller;
//      aside: degrees his head stays turned past whom he looks at, eased by the caller: a long beak is not pointed at anybody)
//     g = { eyes: [yawDeg, pitchDeg], head: [yaw, pitch], spine: yaw, weight, wanted: [yaw, pitch] }   (degrees)
//   + yaw is toward her left (+X), + pitch is down (the head contract's convention).
import * as THREE from '../../vendor/three/three.module.js';
import { keyOf, rotateWorld, worldPos, clamp, approach } from './rig.js';
import { follow } from './soft.js';

export const ATTENTION_LIMITS = {
  eyesYaw: 20, eyesPitch: 15,          // the head contract: 20 degrees of yaw and 15 of pitch at full weight
  headYaw: 62, headUp: 25, headDown: 32,   // neck and head together
  spineYaw: 24,                        // the chest, shoulders with it
};
// shares of the head turn over the neck (the seam proof's split) and of the body turn over the spine
const HEAD = [['neck01', 0.15], ['neck02', 0.25], ['neck03', 0.25], ['head', 0.35]];
const SPINE = [['spine03', 0.3], ['spine02', 0.35], ['spine01', 0.35]];
// how quickly each joint of the neck answers (a second, critically damped): her head first, then her neck from above down, her chest last; so that a look runs through her
// and no part of it begins or ends with a jerk. The chest always takes a little of a wide look with it (CHEST of what is over 12 degrees).
const PACE = [5.4, 6.4, 7.6, 9.2], QUICK = 16, CHEST = 0.2, CHEST_PACE = 3.6;

function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** eyes: she or he looks from between the eyes, not from the joint of the head (a figure's own manner: docs/FIGURE.md, "More than one person"). */
export function createAttention({ bones, seed = 11, limits = {}, eyes = false } = {}) {
  const L = { ...ATTENTION_LIMITS, ...limits };
  const get = (n) => bones.get(keyOf(n)) || null;
  const head = HEAD.map(([n, k]) => [get(n), k]).filter(([b]) => b), spine = SPINE.map(([n, k]) => [get(n), k]).filter(([b]) => b);
  const headBone = get('head'), eyeBones = eyes ? [get('eye_L'), get('eye_R')].filter(Boolean) : [], _m = new THREE.Vector3();
  const rnd = mulberry32(seed);
  const cur = { eyesY: 0, eyesP: 0, headY: 0, headP: 0, spineY: 0, w: 0 }, sp = () => ({ x: 0, v: 0 }), W = sp(), SY = sp(), OY = sp(), OP = sp(), NY = head.map(sp), NP = head.map(sp), pace = head.map((h, i) => PACE[i + PACE.length - head.length] || 7);
  // eye-contact breaks: every 4 to 9 s she looks aside for 0.7 to 1.6 s (eyes and a little head), then back
  let breakAt = 3 + rnd() * 4, breakEnd = 0, breakYaw = 0, breakPitch = 0, clock = 0;
  const off = { y: 0, p: 0 };
  const _t = new THREE.Vector3(), _h = new THREE.Vector3(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _ax = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  let last = { eyes: [0, 0], head: [0, 0], spine: 0, weight: 0, wanted: [0, 0], out: false };

  /** Turn one bone by yaw about the world up and pitch about her (turned) left axis, in degrees. */
  function turn(b, yawDeg, pitchDeg, frameYaw) {
    if (yawDeg) { _q.setFromAxisAngle(_up, yawDeg * Math.PI / 180); rotateWorld(b, _q, false); }
    if (pitchDeg) { _ax.set(Math.cos(frameYaw), 0, -Math.sin(frameYaw)); _q.setFromAxisAngle(_ax, pitchDeg * Math.PI / 180); rotateWorld(b, _q, false); }
    b.updateMatrixWorld(true);
  }

  return {
    limits: L,
    get state() { return last; },
    /** target: world point (the visitor's eye) or null; frame: the Object3D that places and turns her. */
    update(dt, target, frame, { engage = 1, contact = true, rise = 0.45, lead = false, own = 0, hold = 0, aside: past = 0 } = {}) {
      clock += dt;
      let wantY = 0, wantP = 0, want = 0, out = false;
      if (target && headBone && engage > 0) {
        frame.updateMatrixWorld();
        _inv.copy(frame.matrixWorld).invert();
        _t.copy(target).applyMatrix4(_inv);
        if (eyeBones.length) { _h.set(0, 0, 0); for (const b of eyeBones) _h.addScaledVector(worldPos(b, _m), 1 / eyeBones.length); } else worldPos(headBone, _h);
        _h.applyMatrix4(_inv);
        const dx = _t.x - _h.x, dy = _t.y - _h.y, dz = _t.z - _h.z, hz = Math.hypot(dx, dz);
        wantY = Math.atan2(dx, dz) * 180 / Math.PI; wantP = -Math.atan2(dy, Math.max(0.05, hz)) * 180 / Math.PI;
        const reach = L.eyesYaw + L.headYaw + L.spineYaw;
        out = Math.abs(wantY) > reach;
        if (!out) want = engage;
        // behind her: she does not see them (the mind turns her when she notices); leading a turn, she looks as far
        // round as she can
        // (not leading, the parts come back to the front as they fade, so that her attention never returns with a jump)
        else if (lead) { wantY = clamp(wantY, -reach, reach); want = engage; }
        else { wantY = 0; wantP = 0; want = 0; }
      }
      // breaks in eye contact while attending
      if (want > 0 && contact) {
        if (clock > breakAt && clock < breakAt + 0.01 + dt) { breakEnd = clock + 0.7 + rnd() * 0.9; breakYaw = (rnd() < 0.5 ? -1 : 1) * (9 + rnd() * 10); breakPitch = 4 + rnd() * 8; if (hold) { breakEnd = clock + (breakEnd - clock) * (1 - 0.35 * hold); breakYaw *= 1 - 0.35 * hold; } }
        if (clock > breakEnd && breakEnd > 0 && clock > breakAt) { breakAt = clock + 4 + rnd() * 5; if (hold) breakAt += (breakAt - clock) * 0.8 * hold; breakEnd = 0; }
      }
      const aside = breakEnd > clock;
      off.y = follow(OY, aside ? breakYaw : 0, aside ? 13 : 9, dt); off.p = follow(OP, aside ? breakPitch : 0, aside ? 13 : 9, dt);
      cur.w = clamp(follow(W, want, want > W.x ? 2.1 / rise : 2.6, dt), 0, 1);
      const Y = wantY + off.y * (want > 0 ? 1 : 0), P = wantP + off.p * (want > 0 ? 1 : 0);
      // the body takes what the neck cannot, the neck what the eyes need not; each eases at its own pace
      // (in a turn the clip turns her head too: what it does is taken off; and a part that has less far to look as her
      // body comes round comes back quickly, or it would swing past whom she turns to)
      const over = Math.abs(Y), sg = Math.sign(Y);
      const spineT = clamp(sg * (Math.max(0, over - 40) * (0.7 - CHEST) + Math.max(0, over - 12) * CHEST), -L.spineYaw, L.spineYaw);
      const headT = clamp(Y - own - spineT - (aside ? off.y * 0.7 : 0) + (want > 0 ? past : 0), -L.headYaw, L.headYaw);
      const headPT = clamp(P * 0.75 - (aside ? off.p * 0.6 : 0), -L.headUp, L.headDown);
      cur.spineY = follow(SY, spineT, lead && Math.abs(spineT) < Math.abs(SY.x) ? QUICK * 0.8 : CHEST_PACE, dt);
      const quick = lead && Math.abs(headT) < Math.abs(cur.headY);
      cur.headY = cur.headP = 0;
      for (let i = 0; i < head.length; i++) { const k = head[i][1]; cur.headY += k * follow(NY[i], headT, quick ? QUICK : pace[i], dt); cur.headP += k * follow(NP[i], headPT, pace[i], dt); }
      cur.eyesY = approach(cur.eyesY, clamp(Y - own - cur.headY - cur.spineY, -L.eyesYaw, L.eyesYaw), 0.045, dt);
      cur.eyesP = approach(cur.eyesP, clamp(P - cur.headP, -L.eyesPitch, L.eyesPitch), 0.045, dt);
      const w = cur.w;
      const fy = frame ? new THREE.Euler().setFromQuaternion(frame.getWorldQuaternion(_q), 'YXZ').y : 0;
      if (w > 1e-3) {
        let acc = 0;
        for (const [b, k] of spine) { acc += cur.spineY * k * w; turn(b, cur.spineY * k * w, 0, fy + acc * Math.PI / 180); }
        for (let i = 0; i < head.length; i++) { const b = head[i][0], k = head[i][1]; acc += NY[i].x * k * w; turn(b, NY[i].x * k * w, NP[i].x * k * w, fy + acc * Math.PI / 180); }
      }
      last = { eyes: [cur.eyesY * w, cur.eyesP * w], head: [cur.headY * w, cur.headP * w], spine: cur.spineY * w, weight: w, wanted: [wantY, wantP], off: [off.y, off.p], out };
      return last;
    },
  };
}
