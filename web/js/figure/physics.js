// Spring physics for a living figure, our own: it reads THE PHYSICS DESCRIPTION a figure file carries
// (scene.extras.ct_physics, version 0, docs/FIGURE.md; version 1 adds sheets, docs/FIGURE.md, "Cloth and hair as particles", solved by
// sheets.js) and moves the joints its chains name.
//
//   const phys = createPhysics(desc, { nodes, rate: 60 });     // nodes: Map of node key -> Object3D (rig.js keyOf)
//   each frame, after the animation has posed the skeleton and matrixWorld is current:
//     phys.restPose();             // chain joints back to their animated (rest-local) pose, before anything reads them
//     ... figure.updateMatrixWorld(true) ...
//     phys.update(dt);             // fixed steps (catch-up limited), then writes joint rotations / soft offsets
//   phys.reset()        settle at once on the animated pose (after a jump, a teleport, a new clip at a cut)
//   phys.setWind([x, y, z])        air velocity in m/s, world space (the realm sets it)
//   phys.check()        { finite, worstAngle (share of limit_deg), worstOffset (share of max_offset), steps }
//
// hair / cloth: bones in a row. Each joint after the first is a particle (and a tip beyond the last joint);
//   Verlet with gravity, drag toward the wind and damping, a pull toward the animated pose (stiffness), lengths
//   kept, pushed out of the named collider groups (spheres and capsules on bones), and every segment kept within
//   limit_deg of its animated direction. Written back as joint rotations, root to tip.
// soft: one joint whose tissue lags its animated place on a damped spring (implicit, so stable at any rate),
//   at most max_offset metres and limit_deg of tilt; written back as the joint's offset and a small turn.
// Stability: fixed step, at most `maxSteps` per frame (the rest of a long frame is dropped), a jump of the anchor
// or a long frame resets the chain, speeds are capped, and any non-finite value resets that chain.
import * as THREE from '../../vendor/three/three.module.js';
import { keyOf, rotateWorld } from './rig.js';
import { validateSheets } from './sheets.js';

const G = 9.81;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const clamp01 = (v) => (v > 1 ? 1 : v < 0 ? 0 : +v || 0);

export const PHYSICS_LIMITS = { chains: 64, jointsPerChain: 24, colliders: 64 };

/** Check a physics description; returns { ok, errors[] } (unknown fields are ignored). */
export function validatePhysics(desc) {
  const errors = [];
  if (!desc || typeof desc !== 'object') return { ok: false, errors: ['no physics description'] };
  if (desc.version !== 0 && desc.version !== 1) errors.push('version must be 0 or 1');
  if (desc.version === 0 && desc.sheets !== undefined) errors.push('sheets need version 1');
  if (desc.version === 1) errors.push(...validateSheets(desc));
  const cols = Array.isArray(desc.colliders) ? desc.colliders : [], chains = Array.isArray(desc.chains) ? desc.chains : [];
  if (cols.length > PHYSICS_LIMITS.colliders) errors.push('too many colliders');
  if (chains.length > PHYSICS_LIMITS.chains) errors.push('too many chains');
  const vec = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  cols.forEach((c, i) => {
    if (!c || typeof c.bone !== 'string') errors.push(`collider ${i}: no bone`);
    else if (c.shape !== 'sphere' && c.shape !== 'capsule') errors.push(`collider ${i}: shape`);
    else if (!(c.radius > 0 && c.radius < 2)) errors.push(`collider ${i}: radius`);
    else if (c.offset !== undefined && !vec(c.offset)) errors.push(`collider ${i}: offset`);
    else if (c.shape === 'capsule' && !vec(c.tail)) errors.push(`collider ${i}: tail`);
  });
  chains.forEach((c, i) => {
    if (!c || !['hair', 'cloth', 'soft'].includes(c.kind)) { errors.push(`chain ${i}: kind`); return; }
    if (!Array.isArray(c.joints) || !c.joints.length || c.joints.some(j => typeof j !== 'string')) errors.push(`chain ${i}: joints`);
    else if (c.joints.length > PHYSICS_LIMITS.jointsPerChain) errors.push(`chain ${i}: too many joints`);
    else if (c.kind === 'soft' && c.joints.length !== 1) errors.push(`chain ${i}: a soft chain has one joint`);
    else if (c.kind !== 'soft' && c.joints.length < 2) errors.push(`chain ${i}: a ${c.kind} chain needs two joints or more`);
    for (const k of ['stiffness', 'damping', 'gravity', 'drag']) if (c[k] !== undefined && !(c[k] >= 0 && c[k] <= 1)) errors.push(`chain ${i}: ${k}`);
    if (!(c.limit_deg > 0 && c.limit_deg <= 180)) errors.push(`chain ${i}: limit_deg`);
    if (c.kind === 'soft' && !(c.max_offset > 0 && c.max_offset < 0.2)) errors.push(`chain ${i}: max_offset`);
  });
  return { ok: !errors.length, errors };
}

export function createPhysics(desc, { nodes, rate = 60, maxSteps = 4, maxSpeed = 18, jump = 0.6, onWarn = null } = {}) {
  const v = validatePhysics(desc);
  if (!v.ok) throw new Error('physics description: ' + v.errors.slice(0, 3).join('; '));
  const node = (n) => nodes.get(keyOf(n)) || null;
  const warn = (m) => { if (onWarn) onWarn(m); };
  let h = 1 / rate;
  const wind = new THREE.Vector3();
  // colliders, by group
  const colliders = [];
  for (const c of desc.colliders || []) {
    const b = node(c.bone);
    if (!b) { warn('collider ' + (c.name || c.bone) + ': no bone ' + c.bone); continue; }
    colliders.push({ group: String(c.group || ''), bone: b, cap: c.shape === 'capsule', o: new THREE.Vector3().fromArray(c.offset || [0, 0, 0]),
      t: c.shape === 'capsule' ? new THREE.Vector3().fromArray(c.tail) : null, r: +c.radius, a: new THREE.Vector3(), b: new THREE.Vector3() });
  }
  const chains = [], softs = [];
  for (const c of desc.chains || []) {
    const joints = c.joints.map(node);
    if (joints.some(j => !j)) { warn('chain ' + (c.name || c.joints[0]) + ': a joint is missing'); continue; }
    const P = {
      name: String(c.name || c.joints[0]), kind: c.kind, joints,
      restQ: joints.map(j => j.quaternion.clone()), restP: joints.map(j => j.position.clone()),
      stiffness: clamp01(c.stiffness ?? 0.1), damping: clamp01(c.damping ?? 0.2), gravity: clamp01(c.gravity ?? 1), drag: clamp01(c.drag ?? 0.1),
      radius: Math.max(0, +c.radius || 0), limit: Math.max(0.5, Math.min(180, +c.limit_deg)) * Math.PI / 180,
      cols: colliders.filter(k => (c.colliders || []).includes(k.group)),
      worstAngle: 0, worstOffset: 0, resets: 0,
    };
    if (c.kind === 'soft') {
      P.max = +c.max_offset;
      P.o = new THREE.Vector3(); P.u = new THREE.Vector3(); P.t = new THREE.Vector3(); P.t1 = new THREE.Vector3(); P.t2 = new THREE.Vector3(); P.fresh = true;
      const f = 1.2 + 7 * P.stiffness, w = 2 * Math.PI * f;
      P.k = w * w; P.c = 2 * (0.1 + 0.9 * P.damping) * w;
      P.axis = new THREE.Vector3(0, -1, 0);           // tilt reference: down, in world (the tissue hangs)
      softs.push(P);
    } else {
      // tip: beyond the last joint, along the last segment, as long as it (in the last joint's own space)
      const n = joints.length;
      joints[0].updateWorldMatrix(true, true);
      const wp = joints.map(j => new THREE.Vector3().setFromMatrixPosition(j.matrixWorld));
      const lastDir = wp[n - 1].clone().sub(wp[n - 2]);
      const tipW = wp[n - 1].clone().add(lastDir);
      P.tipLocal = tipW.applyMatrix4(_m.copy(joints[n - 1].matrixWorld).invert());
      P.len = [];
      for (let i = 1; i < n; i++) P.len.push(wp[i].distanceTo(wp[i - 1]));
      P.len.push(lastDir.length());
      P.count = n;                                   // particles 1..n-1 are joints, particle n is the tip
      P.x = new Float64Array((n + 1) * 3); P.p = new Float64Array((n + 1) * 3); P.tg = new Float64Array((n + 1) * 3);
      P.fresh = true; P.anchor = new THREE.Vector3();
      chains.push(P);
    }
  }
  let acc = 0, steps = 0, enabled = true, floor = null;

  /** Chain joints back to their rest-local pose (the animation has no tracks for them). */
  function restPose() {
    for (const P of chains) for (let i = 0; i < P.joints.length; i++) P.joints[i].quaternion.copy(P.restQ[i]);
    for (const P of softs) { P.joints[0].position.copy(P.restP[0]); P.joints[0].quaternion.copy(P.restQ[0]); }
  }
  function targets(P) {
    const n = P.count, j = P.joints, T = P.tg;
    for (let i = 0; i < n; i++) { _v.setFromMatrixPosition(j[i].matrixWorld); T[i * 3] = _v.x; T[i * 3 + 1] = _v.y; T[i * 3 + 2] = _v.z; }
    _v.copy(P.tipLocal).applyMatrix4(j[n - 1].matrixWorld); T[n * 3] = _v.x; T[n * 3 + 1] = _v.y; T[n * 3 + 2] = _v.z;
  }
  function settle(P) { P.x.set(P.tg); P.p.set(P.tg); P.fresh = false; }
  function placeColliders() {
    for (const c of colliders) {
      c.a.copy(c.o).applyMatrix4(c.bone.matrixWorld);
      if (c.cap) c.b.copy(c.t).applyMatrix4(c.bone.matrixWorld);
    }
  }
  function collide(P, x, i) {
    let px = x[i], py = x[i + 1], pz = x[i + 2];
    for (const c of P.cols) {
      let cx = c.a.x, cy = c.a.y, cz = c.a.z;
      if (c.cap) {
        const ex = c.b.x - cx, ey = c.b.y - cy, ez = c.b.z - cz, L2 = ex * ex + ey * ey + ez * ez || 1e-9;
        let k = ((px - cx) * ex + (py - cy) * ey + (pz - cz) * ez) / L2; k = k < 0 ? 0 : k > 1 ? 1 : k;
        cx += ex * k; cy += ey * k; cz += ez * k;
      }
      const dx = px - cx, dy = py - cy, dz = pz - cz, R = c.r + P.radius, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < R * R) {
        const d = Math.sqrt(d2);
        if (d > 1e-7) { px = cx + dx / d * R; py = cy + dy / d * R; pz = cz + dz / d * R; }
        else { pz = cz + R; }                       // dead centre: out along +Z (in front)
      }
    }
    x[i] = px; x[i + 1] = py; x[i + 2] = pz;
  }
  /** The middle of segment (i-1, i) out of the colliders too: a joint every 20 cm lets a knee pass between two of them.
   *  The parent end is held, so the child end moves twice the middle's push. */
  const _s = new Float64Array(3);
  function collideSeg(P, i) {
    const x = P.x, a = (i - 1) * 3, b = i * 3;
    _s[0] = (x[a] + x[b]) / 2; _s[1] = (x[a + 1] + x[b + 1]) / 2; _s[2] = (x[a + 2] + x[b + 2]) / 2;
    const mx = _s[0], my = _s[1], mz = _s[2];
    collide(P, _s, 0);
    const dx = _s[0] - mx, dy = _s[1] - my, dz = _s[2] - mz;
    if (dx || dy || dz) { x[b] += 2 * dx; x[b + 1] += 2 * dy; x[b + 2] += 2 * dz; }
  }
  /** Keep particle i at length len from its parent point, within `limit` of the animated direction. */
  function constrain(P, i, limitOnly = false) {
    const x = P.x, T = P.tg, a = (i - 1) * 3, b = i * 3, L = P.len[i - 1];
    const px = x[a], py = x[a + 1], pz = x[a + 2];
    let dx = x[b] - px, dy = x[b + 1] - py, dz = x[b + 2] - pz, d = Math.hypot(dx, dy, dz);
    // the animated direction of this segment
    let ax = T[b] - T[a], ay = T[b + 1] - T[a + 1], az = T[b + 2] - T[a + 2]; const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    if (!(d > 1e-9)) { dx = ax; dy = ay; dz = az; d = 1; }
    dx /= d; dy /= d; dz /= d;
    const cos = dx * ax + dy * ay + dz * az, lim = P.limit;
    if (cos < Math.cos(lim)) {
      // rotate the direction toward the animated one until it sits on the limit
      let ox = dx - ax * cos, oy = dy - ay * cos, oz = dz - az * cos; const ol = Math.hypot(ox, oy, oz);
      if (ol > 1e-9) { ox /= ol; oy /= ol; oz /= ol; } else { ox = 0; oy = 0; oz = 0; }
      const c = Math.cos(lim * 0.999), s = Math.sin(lim * 0.999);
      dx = ax * c + ox * s; dy = ay * c + oy * s; dz = az * c + oz * s;
    } else if (limitOnly) return;
    x[b] = px + dx * L; x[b + 1] = py + dy * L; x[b + 2] = pz + dz * L;
  }
  function stepChain(P) {
    const n = P.count, x = P.x, p = P.p, T = P.tg;
    const keep = Math.pow(1 - P.damping * 0.5, h * 60), pull = 1 - Math.pow(1 - P.stiffness, h * 60), drag = 1 - Math.pow(1 - P.drag, h * 60);
    const gy = -G * P.gravity * h * h;
    // the first joint rides its parent
    x[0] = T[0]; x[1] = T[1]; x[2] = T[2]; p[0] = T[0]; p[1] = T[1]; p[2] = T[2];
    const vmax = maxSpeed * h;
    for (let i = 1; i <= n; i++) {
      const k = i * 3;
      for (let c = 0; c < 3; c++) {
        let vel = (x[k + c] - p[k + c]) * keep;
        const air = (c === 0 ? wind.x : c === 1 ? wind.y : wind.z) * h;
        vel += (air - vel) * drag;
        if (vel > vmax) vel = vmax; else if (vel < -vmax) vel = -vmax;
        p[k + c] = x[k + c];
        x[k + c] += vel + (c === 1 ? gy : 0);
        x[k + c] += (T[k + c] - x[k + c]) * pull;
      }
    }
    for (let it = 0; it < 2; it++) for (let i = 1; i <= n; i++) { constrain(P, i); if (P.cols.length) { collideSeg(P, i); collide(P, x, i * 3); } }
    // the floor: a train or a hem lies on it, never under it (a chain tip under the floor pulled the train into spikes);
    // before the last pass, so lengths and limits still have the last word
    let onFloor = 0;
    if (floor !== null) { const fy = floor + P.radius * 0.5; for (let i = 1; i <= n; i++) if (x[i * 3 + 1] < fy) { x[i * 3 + 1] = fy; onFloor |= 1 << i; } }
    for (let i = 1; i <= n; i++) constrain(P, i, false);          // lengths and limits have the last word
    // what lies on the floor keeps no speed into or out of it (else the last pass would bounce it every step)
    if (onFloor) for (let i = 1; i <= n; i++) if (onFloor & (1 << i)) p[i * 3 + 1] = x[i * 3 + 1];
  }
  function writeChain(P) {
    const n = P.count, j = P.joints, x = P.x;
    for (let i = 0; i < n; i++) {
      const b = j[i];
      // where the next point is in the animated pose of this joint, and where the solver has it
      const next = i + 1 < n ? _v.copy(j[i + 1].position).applyMatrix4(b.matrixWorld) : _v.copy(P.tipLocal).applyMatrix4(b.matrixWorld);
      _x.setFromMatrixPosition(b.matrixWorld);
      const from = next.sub(_x), to = _w.set(x[(i + 1) * 3] - _x.x, x[(i + 1) * 3 + 1] - _x.y, x[(i + 1) * 3 + 2] - _x.z);
      const fl = from.length(), tl = to.length();
      if (!(fl > 1e-7 && tl > 1e-7)) continue;
      _q.setFromUnitVectors(from.multiplyScalar(1 / fl), to.multiplyScalar(1 / tl));
      rotateWorld(b, _q, true);
    }
  }
  function measureChain(P) {
    const n = P.count, x = P.x, T = P.tg;
    let worst = 0;
    for (let i = 1; i <= n; i++) {
      const a = (i - 1) * 3, b = i * 3;
      const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], ex = T[b] - T[a], ey = T[b + 1] - T[a + 1], ez = T[b + 2] - T[a + 2];
      const c = (dx * ex + dy * ey + dz * ez) / ((Math.hypot(dx, dy, dz) * Math.hypot(ex, ey, ez)) || 1);
      worst = Math.max(worst, Math.acos(Math.max(-1, Math.min(1, c))) / P.limit);
    }
    P.worstAngle = Math.max(P.worstAngle, worst);
  }
  const finite = (a) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };

  /** Once a frame: the anchor's acceleration over the time simulated since the last sample (a smoothed estimate). */
  function senseSoft(P, span) {
    const b = P.joints[0];
    _v.setFromMatrixPosition(b.matrixWorld);
    if (P.fresh) { P.t.copy(_v); P.t1.set(0, 0, 0); P.t2.set(0, 0, 0); P.o.set(0, 0, 0); P.u.set(0, 0, 0); P.fresh = false; return false; }
    if (!(span > 0)) return true;
    // P.t: last position, P.t1: last velocity, P.t2: acceleration (low-passed, capped: a jerk is not a kick)
    _w.copy(_v).sub(P.t).multiplyScalar(1 / span);
    _x.copy(_w).sub(P.t1).multiplyScalar(1 / span);
    const am = _x.length(); if (am > 40) _x.multiplyScalar(40 / am);
    P.t2.lerp(_x, 1 - Math.exp(-span / 0.03));
    P.t1.copy(_w); P.t.copy(_v);
    return true;
  }
  /** One fixed step of the tissue: o'' = -k o - c o' - a_anchor + g (implicit Euler: stable at any rate). */
  function stepSoft(P) {
    _w.copy(P.t2).multiplyScalar(-1); _w.y -= G * P.gravity;
    P.u.addScaledVector(P.o, -h * P.k).addScaledVector(_w, h).multiplyScalar(1 / (1 + h * P.c + h * h * P.k));
    P.o.addScaledVector(P.u, h);
    const m = P.o.length();
    if (m > P.max) { P.o.multiplyScalar(P.max / m); const along = P.u.dot(P.o) / (P.max * P.max); if (along > 0) P.u.addScaledVector(P.o, -along); }
  }
  function writeSoft(P) {
    const b = P.joints[0];
    if (!b.parent) return;
    // offset into the parent's space (rotation only; skeletons carry no scale), then a small tilt toward the lag
    _q.setFromRotationMatrix(_m.extractRotation(b.parent.matrixWorld)).invert();
    _v.copy(P.o).applyQuaternion(_q);
    b.position.copy(P.restP[0]).add(_v);
    const tilt = Math.min(P.limit, Math.atan2(Math.hypot(P.o.x, P.o.z), 0.12));
    if (tilt > 1e-5) {
      _w.set(P.o.z, 0, -P.o.x).normalize();        // axis: horizontal, across the lag
      _q.setFromAxisAngle(_w, -tilt);
      b.updateMatrixWorld(true); rotateWorld(b, _q, true);
    } else b.updateMatrixWorld(true);
    P.worstOffset = Math.max(P.worstOffset, P.o.length() / P.max);
    P.worstAngle = Math.max(P.worstAngle, tilt / P.limit);
  }

  const api = {
    get chains() { return chains; }, get softs() { return softs; }, get colliders() { return colliders; }, steps: 0,
    get rate() { return 1 / h; },
    /** Steps a second (60; 30 at the "low" tier). */
    setRate(r) { const v = Math.max(15, Math.min(240, +r || 60)); if (Math.abs(1 / v - h) > 1e-9) { h = 1 / v; acc = 0; } },
    set enabled(v) { enabled = !!v; }, get enabled() { return enabled; },
    restPose,
    /** The floor's height under her (world y), or null for none: chains are kept above it. */
    setFloor(y) { floor = Number.isFinite(y) ? +y : null; },
    setWind(a) { if (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) wind.fromArray(a); else if (a && a.isVector3) wind.copy(a); },
    reset() { for (const P of chains) P.fresh = true; for (const P of softs) P.fresh = true; acc = 0; },
    /** dt: seconds since the last call. The skeleton's matrixWorld must be current (rest-posed chains). */
    update(dt) {
      if (!enabled) return 0;
      if (!(dt >= 0)) dt = 0;
      if (dt > 0.25) { api.reset(); dt = h; }                    // a long stall: settle rather than catch up
      acc += dt;
      let n = Math.floor(acc / h);
      if (n > maxSteps) { n = maxSteps; acc = 0; } else acc -= n * h;
      placeColliders();
      for (const P of chains) {
        targets(P);
        const T = P.tg;
        if (!P.fresh && Math.hypot(T[0] - P.anchor.x, T[1] - P.anchor.y, T[2] - P.anchor.z) > jump * Math.max(1, n)) { P.fresh = true; P.resets++; }
        P.anchor.set(T[0], T[1], T[2]);
        if (P.fresh) settle(P);
        for (let s = 0; s < n; s++) stepChain(P);
        if (n === 0) {                              // no step this frame, but the pose moved: lengths and limits still hold
          P.x[0] = T[0]; P.x[1] = T[1]; P.x[2] = T[2];
          for (let i = 1; i <= P.count; i++) constrain(P, i);
        }
        if (!finite(P.x) || !finite(P.p)) { settle(P); P.resets++; }
        measureChain(P);
        writeChain(P);
      }
      for (const P of softs) {
        if (senseSoft(P, n * h)) for (let s = 0; s < n; s++) stepSoft(P);
        if (![P.o.x, P.o.y, P.o.z, P.u.x, P.u.y, P.u.z, P.t2.x].every(Number.isFinite)) { P.fresh = true; senseSoft(P, 0); P.resets++; }
        writeSoft(P);
      }
      steps += n; api.steps = steps;
      return n;
    },
    check() {
      let ok = true, worstAngle = 0, worstOffset = 0, resets = 0;
      for (const P of chains) { ok = ok && finite(P.x) && finite(P.p); worstAngle = Math.max(worstAngle, P.worstAngle); resets += P.resets; }
      for (const P of softs) { ok = ok && [P.o.x, P.o.y, P.o.z].every(Number.isFinite); worstAngle = Math.max(worstAngle, P.worstAngle); worstOffset = Math.max(worstOffset, P.worstOffset); resets += P.resets; }
      return { finite: ok, worstAngle, worstOffset, resets, steps, chains: chains.length, softs: softs.length };
    },
    /** Forget the worst values seen so far (tests read check() over a span). */
    clearWorst() { for (const P of chains) P.worstAngle = 0; for (const P of softs) { P.worstAngle = 0; P.worstOffset = 0; } },
  };
  return api;
}
