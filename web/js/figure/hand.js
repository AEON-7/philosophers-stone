// ONE HAND THAT HOLDS SOMETHING (docs/FIGURE.md, "More than one person").  Over whatever the clips and the soft body do, one arm is brought where a thing
// is held: shoulder, elbow and wrist are solved, the hand is turned as the thing lies in it, the fingers close.  Nothing runs, and nothing changes, for
// a figure nobody gives a thing to hold: figure.js makes this at the first hold().
//
//   const hand = createHand({ bones, side: 'R' });        made in any pose; it measures the arm in the pose the file was bound in
//   hand.shoulder(out)                                    where that arm begins now (world)
//   hand.apply({ at, along, palm, w, grip, skew })        at: the middle of the closed hand (world); along: where the held thing points; palm: where the palm looks;
//                                                         skew: degrees between the thing and the hand's own length, the thing leaving on the thumb's side;
//                                                         w: how much of it (0..1: 0 is the figure's own arm); grip: 0 open .. 1 closed
//   hand.reach                                            metres from the shoulder to the middle of the hand, the arm nearly straight
// The caller brings `object`'s matrices up to date before and does nothing after: the arm's own are.
import * as THREE from '../../vendor/three/three.module.js';
import { worldPos, worldQuat, setWorldQuat, rotateWorld, solveTwoBone, clamp } from './rig.js';

const D2R = Math.PI / 180;
/** How far each joint of a finger closes at grip 1 (degrees), thumb first, over the loose curl the clips have. */
const CLOSE = { 1: [6, 16, 22], 2: [34, 38, 20], 3: [48, 52, 30], 4: [54, 56, 32], 5: [56, 58, 32] };
const THUMB = [12, -40];          // degrees: the thumb round under the palm, and in along the held thing
const PALM = 0.082, DEEP = 0.018;          // the middle of the closed hand: this far from the wrist along the hand, this far off the bones toward the palm

export function createHand({ bones, side = 'R' }) {
  const get = (n) => bones.get(n + side) || null, sh = get('upperarm01'), el = get('lowerarm01'), wr = get('wrist'), cl = get('clavicle'), mid = get('upperarm02'); if (!sh || !el || !wr) return null;
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), sg = side === 'L' ? 1 : -1;
  const fingers = []; for (let f = 1; f <= 5; f++) { const b = [1, 2, 3].map(i => get(`finger${f}-${i}`)); if (b.every(Boolean)) fingers.push({ f, b }); }
  // ---- the hand's own axes, told in the wrist's frame: along it, and out of its palm (from the way its fingers are bent)
  const w0 = worldPos(wr), inv = worldQuat(wr, Q()).invert(), mids = fingers.filter(x => x.f > 1), knuckle = V(); for (const x of mids) knuckle.add(worldPos(x.b[0])); knuckle.multiplyScalar(1 / Math.max(1, mids.length));
  const longW = knuckle.clone().sub(w0).normalize(), curlW = V(); for (const x of mids) { const a = worldPos(x.b[1]).sub(worldPos(x.b[0])).normalize(), b = worldPos(x.b[2]).sub(worldPos(x.b[1])).normalize(); curlW.add(a.cross(b)); }
  if (curlW.lengthSq() < 1e-6) curlW.set(0, 0, -sg); curlW.addScaledVector(longW, -curlW.dot(longW)).normalize();
  const palmW = curlW.clone().cross(longW).normalize(), axes = new THREE.Matrix4().makeBasis(longW.clone().applyQuaternion(inv), palmW.clone().applyQuaternion(inv), curlW.clone().applyQuaternion(inv)), back = Q().setFromRotationMatrix(axes).invert(), curl = curlW.clone().applyQuaternion(inv);
  const upper = worldPos(sh).distanceTo(worldPos(el)), lower = worldPos(el).distanceTo(w0);
  const all = [cl, sh, mid, el, wr, ...fingers.flatMap(x => x.b)].filter(Boolean), was = all.map(Q), S = V(), T = V(), L = V(), P = V(), C = V(), pole = V(), q = Q(), m = new THREE.Matrix4(), up = V();
  return {
    reach: (upper + lower) * 0.985 + PALM * 0.9, side, lengths: [upper, lower],
    shoulder: (out = V()) => worldPos(sh, out),
    /** The middle of the hand as it is now. */
    middle(out = V()) { worldPos(wr, out); worldQuat(wr, q); return out.add(L.copy(longW).applyQuaternion(inv).applyQuaternion(q).multiplyScalar(PALM)).add(P.copy(palmW).applyQuaternion(inv).applyQuaternion(q).multiplyScalar(DEEP)); },
    apply({ at, along, palm, w = 1, grip = 1, elbow = null, skew = 0, close = CLOSE, thumb = THUMB, deep = DEEP }, forward) {
      if (!(w > 0)) return; all.forEach((b, i) => was[i].copy(b.quaternion));
      L.copy(along).normalize(); P.copy(palm).addScaledVector(L, -palm.dot(L)); if (P.lengthSq() < 1e-6) P.set(0, -1, 0).addScaledVector(L, L.y); P.normalize();
      if (skew) L.applyQuaternion(q.setFromAxisAngle(P, sg * skew * D2R));          // (the thing lies across the fingers, not along them)
      m.makeBasis(L, P, C.copy(L).cross(P)); const hold = q.setFromRotationMatrix(m).multiply(back).clone();
      T.copy(at).addScaledVector(L, -PALM).addScaledVector(P, -deep);
      // a hand held high brings its shoulder up with it
      worldPos(sh, S); if (cl) { const k = clamp((T.y - S.y + 0.05) / 0.5, 0, 1); if (k > 0) { up.set(forward.x, 0, forward.z).normalize(); rotateWorld(cl, q.setFromAxisAngle(up, sg * k * 13 * D2R)); } }
      if (elbow) pole.copy(elbow); else pole.set(-forward.z * -sg * 0.55, -1, forward.x * -sg * 0.55);          // the elbow hangs, a little out from the side
      solveTwoBone(sh, el, wr, T, pole, 1); setWorldQuat(wr, hold);
      if (grip > 0) {
        // the thumb comes round under the palm first, then along the thing
        const t = fingers.find(x => x.f === 1); if (t) { rotateWorld(t.b[0], q.setFromAxisAngle(up.copy(L), sg * thumb[0] * D2R * grip), false); rotateWorld(t.b[0], q.setFromAxisAngle(up.copy(P), sg * thumb[1] * D2R * grip), false); }
        L.copy(curl).applyQuaternion(hold); for (const x of fingers) x.b.forEach((b, i) => rotateWorld(b, q.setFromAxisAngle(L, close[x.f][i] * D2R * grip), false)); }
      if (w < 1) all.forEach((b, i) => { b.quaternion.slerp(was[i], 1 - w); });
      (cl || sh).updateMatrixWorld(true);
    },
  };
}
