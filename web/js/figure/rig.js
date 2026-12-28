// Small rig helpers shared by the living-figure runtime and the stand-in generator (tests/figure/standin.mjs):
// world-space rotation of one bone, a two-bone leg solver, yaw of a quaternion, and node names as three.js keeps them.
// Pure three.js math (no DOM): node tests import it.
import * as THREE from '../../vendor/three/three.module.js';

const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** A node name as GLTFLoader keeps it (PropertyBinding.sanitizeNodeName): 'upperarm01.L' -> 'upperarm01L'. */
export const keyOf = (name) => THREE.PropertyBinding.sanitizeNodeName(String(name || ''));

/** World position of an object (its matrixWorld must be current). */
export function worldPos(o, out = new THREE.Vector3()) { return out.setFromMatrixPosition(o.matrixWorld); }

/** World quaternion of an object from its (current) matrixWorld. */
export function worldQuat(o, out = new THREE.Quaternion()) {
  o.matrixWorld.decompose(_v, out, _w);
  return out;
}

/** Turn `bone` by the world-space rotation `dq` about its own origin, then bring its subtree's matrices up to date. */
const _rp = new THREE.Quaternion(), _rq = new THREE.Quaternion();
export function rotateWorld(bone, dq, update = true) {
  const parent = bone.parent;
  if (parent) worldQuat(parent, _rp); else _rp.identity();
  _rq.copy(_rp).multiply(bone.quaternion);        // the bone's world rotation (own scratch: dq may be any caller's)
  _rq.premultiply(dq);
  bone.quaternion.copy(_rp.invert().multiply(_rq)).normalize();
  if (update) bone.updateMatrixWorld(true);
}

/** Give `bone` the world rotation `q` (its parent's matrixWorld must be current). */
export function setWorldQuat(bone, q, update = true) {
  if (bone.parent) worldQuat(bone.parent, _p); else _p.identity();
  bone.quaternion.copy(_p.invert().multiply(q)).normalize();
  if (update) bone.updateMatrixWorld(true);
}

/** Rotate `bone` so the world direction `from` (from its origin) points along `to`; `k` (0..1) of the way. */
export function aimWorld(bone, from, to, k = 1) {
  _q.setFromUnitVectors(_a.copy(from).normalize(), _b.copy(to).normalize());
  if (k < 1) _q.slerp(_p.identity(), 1 - k);
  rotateWorld(bone, _q);
}

/**
 * Two-bone solver: hip (upper bone), knee (lower bone) and ankle (end bone) are bones whose world origins are the
 * joints; twist bones between them ride along. Places the ankle at `target` (world), bending toward `pole` (a world
 * direction, e.g. her forward for a knee). `weight` 0..1 blends from the current pose. Returns the reach error (m).
 */
export function solveTwoBone(hip, knee, ankle, target, pole, weight = 1) {
  if (weight <= 0) return 0;
  const H = worldPos(hip, new THREE.Vector3()), K = worldPos(knee, new THREE.Vector3()), A = worldPos(ankle, new THREE.Vector3());
  const a = H.distanceTo(K), b = K.distanceTo(A);
  if (!(a > 1e-5 && b > 1e-5)) return 0;
  _d.copy(target).sub(H);
  let c = _d.length();
  if (!(c > 1e-6)) return 0;
  _d.multiplyScalar(1 / c);
  c = Math.min(Math.max(c, Math.abs(a - b) + 1e-4), (a + b) * 0.9995);
  const cosA = Math.min(1, Math.max(-1, (a * a + c * c - b * b) / (2 * a * c))), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _u.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_u.lengthSq() < 1e-10) _u.copy(K).sub(H).addScaledVector(_d, -_c.copy(K).sub(H).dot(_d));
  _u.normalize();
  const Kt = new THREE.Vector3().copy(H).addScaledVector(_d, a * cosA).addScaledVector(_u, a * sinA);
  aimWorld(hip, _a.copy(K).sub(H), _b.copy(Kt).sub(H), weight);
  worldPos(knee, K); worldPos(ankle, A);
  const T = new THREE.Vector3().copy(H).addScaledVector(_d, c);
  if (weight < 1) T.lerp(A, 1 - weight);
  aimWorld(knee, _a.copy(A).sub(K), _b.copy(T).sub(K), 1);
  worldPos(ankle, A);
  return A.distanceTo(target);
}

/** Yaw (radians about +Y; 0 faces +Z, + turns toward +X) of a world quaternion's forward axis. */
export function yawOf(q) {
  _v.set(0, 0, 1).applyQuaternion(q);
  return Math.atan2(_v.x, _v.z);
}

/** Split `q` into a turn about +Y (returned, radians) and the rest; writes the rest (q without the turn) to `rest`. */
export function splitYaw(q, rest) {
  const yaw = yawOf(q);
  if (rest) { _q.setFromAxisAngle(_v.set(0, 1, 0), -yaw); rest.copy(_q).multiply(q); }
  return yaw;
}

export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Exponential approach of `cur` to `goal` with a time constant of `tau` seconds. */
export const approach = (cur, goal, tau, dt) => (tau <= 0 ? goal : cur + (goal - cur) * (1 - Math.exp(-dt / tau)));
export { _m as scratchMatrix };
