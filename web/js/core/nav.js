// Pilgrim navigation: you are a person in the world, not a camera circling a model.
//
//   drag            look around               click / tap ground   walk there
//   W A S D, arrows walk (Shift: run)         click / tap a thing  step up to it and face it
//   Q / E           turn                      wheel, pinch         stroll forward / back
//   Space or M      rise to the Oracle view   Esc                  step back / come down
//
// One controller covers mouse, trackpad and touch.  The world hands it colliders, a ground
// height function and a list of things that can be clicked; it never knows what they are.
import { THREE } from './engine.js';
import { meant } from './doors.js';

const EYE = 1.65, RADIUS = 0.38, WALK = 5.2, RUN = 12.5;
const PITCH_MIN = -1.2, PITCH_MAX = 1.47;
const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
// Coming down from a held pose (focus with hold: true): a soft start and a soft landing over 0.5 s plus 0.12 s a metre
// (0.5 to 1 s), never faster than SETTLE_MAX metres a second (0.12 m in a 60 Hz frame); then the ordinary rule takes over
const SETTLE = { base: 0.5, perM: 0.12, min: 0.5, max: 1.0 }, SETTLE_MAX = 7.0;
// a stop fitted anew under the visitor (refocus): its glide never faster than this, metres a second (0.25 m in a 60 Hz frame)
const REFIT_MAX = 15;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

function inGap(a, gaps) {
  for (const [a0, a1] of gaps || []) {
    if (Math.abs(a1 - a0) >= Math.PI * 2 - 1e-3) return true;          // an opening all the way round
    const span = wrap(a1 - a0), rel = wrap(a - a0);
    if (span >= 0 ? (rel >= 0 && rel <= span) : (rel <= 0 && rel >= span)) return true;
  }
  return false;
}

/** Push a point out of every collider. Returns true when something was touched. */
export function resolve(p, colliders, radius = RADIUS) {
  let hit = false;
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      if (c.type === 'circle') {
        const dx = p.x - c.x, dz = p.z - c.z, min = c.r + radius, d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 1e-4;
          p.x = c.x + dx / d * min; p.z = c.z + dz / d * min; hit = true;
        }
      } else if (c.type === 'seg') {
        const ex = c.x2 - c.x1, ez = c.z2 - c.z1, len2 = ex * ex + ez * ez || 1e-6;
        const k = clamp(((p.x - c.x1) * ex + (p.z - c.z1) * ez) / len2, 0, 1);
        const qx = c.x1 + ex * k, qz = c.z1 + ez * k, dx = p.x - qx, dz = p.z - qz;
        const min = radius + (c.t ?? 0.25), d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 1e-4;
          p.x = qx + dx / d * min; p.z = qz + dz / d * min; hit = true;
        }
      } else if (c.type === 'ring') {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.sqrt(dx * dx + dz * dz) || 1e-4;
        const half = (c.t ?? 0.6) + radius;
        if (Math.abs(d - c.r) < half && !inGap(Math.atan2(dz, dx), c.gaps)) {
          const to = d < c.r ? c.r - half : c.r + half;
          p.x = c.x + dx / d * to; p.z = c.z + dz / d * to; hit = true;
        }
      }
    }
  }
  return hit;
}

/** Inside a door opening with room to spare on both jambs (routes should not clip a door frame). */
function inDoor(a, c) {
  for (const [a0, a1] of c.gaps) {
    const span = wrap(a1 - a0), m = Math.min(0.75 / c.r, Math.abs(span) * 0.3) * Math.sign(span || 1), rel = wrap(a - a0);
    if (span >= 0 ? (rel >= m && rel <= span - m) : (rel <= m && rel >= span - m)) return true;
  }
  return false;
}

/** Does the straight walk a→b pass through a wall (a circular wall away from its doors, or a straight wall)? */
function blocked(a, b, rings, segs) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz;
  if (len2 < 1e-8) return false;
  for (const c of rings) {
    const fx = a[0] - c.x, fz = a[1] - c.z, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - c.r * c.r;
    const disc = B * B - 4 * len2 * C;
    if (disc <= 0) continue;
    const sq = Math.sqrt(disc);
    for (const k of [(-B - sq) / (2 * len2), (-B + sq) / (2 * len2)]) {
      if (k <= 0.0005 || k >= 0.9995) continue;
      if (!inDoor(Math.atan2(a[1] + dz * k - c.z, a[0] + dx * k - c.x), c)) return true;
    }
  }
  for (const w of segs) {
    const ex = w.x2 - w.x1, ez = w.z2 - w.z1, den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const u = ((w.x1 - a[0]) * ez - (w.z1 - a[1]) * ex) / den, v = ((w.x1 - a[0]) * dz - (w.z1 - a[1]) * dx) / den;
    if (u > 0.0005 && u < 0.9995 && v > 0 && v < 1) return true;
  }
  return false;
}

/** How far the point t lies from the stretch a -> b, on the ground. */
const nearLine = (a, b, t) => { const ex = b[0] - a[0], ez = b[1] - a[1], k = clamp(((t[0] - a[0]) * ex + (t[1] - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1); return Math.hypot(t[0] - a[0] - ex * k, t[1] - a[1] - ez * k); };

const local = new THREE.Vector3();
/** Does this point lie in the box one clicks for `o` (a hand's breadth round it counts)? */
function within(o, point) {
  const g = o.geometry; if (!g) return false; if (!g.boundingBox) g.computeBoundingBox();
  local.copy(point); o.worldToLocal(local); const b = g.boundingBox, m = 0.12;
  return local.x > b.min.x - m && local.x < b.max.x + m && local.y > b.min.y - m && local.y < b.max.y + m && local.z > b.min.z - m && local.z < b.max.z + m;
}
/** What a click along this ray means: the nearest thing; but a piece one can use (a seat, a bed) that stands inside the space of a mere view goes before that view. */
export function chosen(ray, list) {
  const found = [];
  for (const h of ray.intersectObjects(list, true)) {
    let o = h.object;
    while (o && !o.userData.interact) o = o.parent;
    if (o && o.visible !== false) found.push({ thing: o.userData.interact, object: o, point: h.point, distance: h.distance });
  }
  const first = meant(found); if (!first || first !== found[0]) return first;                     // a door goes before the house that encloses it (doors.js)
  const t = first.thing; if (t.use || t.act || t.go || t.kind !== 'place') return first;
  return found.find(f => f.thing.use && within(first.object, f.point)) || first;
}

/**
 * Waypoints from `from` to `to` that go through doorways instead of into walls. Circular walls (rotundas,
 * drums, chapels in a wall's thickness) have door gaps; each gap gives a pair of stepping points, inside and
 * outside, and the shortest chain of clear legs is found over them. Straight line when nothing is in the way
 * or no way through exists (the walker then slides along what it meets and stops politely).
 */
export function route(from, to, colliders) {
  const straight = [[to[0], to[1]]];
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), mx = (from[0] + to[0]) / 2, mz = (from[1] + to[1]) / 2;
  const near = (x, z, r) => Math.hypot(x - mx, z - mz) < len / 2 + r + 30;
  const rings = colliders.filter(c => c.type === 'ring' && c.gaps && c.gaps.length && near(c.x, c.z, c.r)
    && !c.gaps.some(([a0, a1]) => Math.abs(a1 - a0) >= Math.PI * 2 - 1e-3));
  const segs = colliders.filter(c => c.type === 'seg' && near((c.x1 + c.x2) / 2, (c.z1 + c.z2) / 2, Math.hypot(c.x2 - c.x1, c.z2 - c.z1) / 2));
  if (!blocked(from, to, rings, segs)) return straight;
  if (rings.length > 14) return straight;
  const nodes = [[from[0], from[1]], [to[0], to[1]]], twin = new Map();
  for (const c of rings) {
    const pad = (c.t ?? 0.6) + 1.1;
    for (const [a0, a1] of c.gaps) {
      const span = wrap(a1 - a0);
      for (const f of Math.abs(span) > 0.9 ? [0.15, 0.5, 0.85] : [0.5]) {
        const a = a0 + span * f, ca = Math.cos(a), sa = Math.sin(a), i = nodes.length;
        nodes.push([c.x + ca * (c.r - pad), c.z + sa * (c.r - pad)], [c.x + ca * (c.r + pad), c.z + sa * (c.r + pad)]);
        twin.set(i, i + 1); twin.set(i + 1, i);
      }
    }
  }
  for (const c of segs) {
    const dx = c.x2 - c.x1, dz = c.z2 - c.z1, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, pad = (c.t ?? 0.3) + 0.9;
    for (const [x, z, s] of [[c.x1, c.z1, -1], [c.x2, c.z2, 1]]) for (const side of [-1, 1])
      nodes.push([x + ux * pad * s - uz * pad * side, z + uz * pad * s + ux * pad * side]);
  }
  const n = nodes.length;
  if (n > 220) return straight;
  const dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || dist[u] === Infinity) return straight;
    if (u === 1) break;
    done[u] = 1;
    for (let v = 0; v < n; v++) {
      if (done[v] || v === u) continue;
      const d = dist[u] + Math.hypot(nodes[v][0] - nodes[u][0], nodes[v][1] - nodes[u][1]);
      if (d >= dist[v]) continue;
      if (twin.get(u) !== v && blocked(nodes[u], nodes[v], rings, segs)) continue;
      dist[v] = d; prev[v] = u;
    }
  }
  const path = [];
  for (let i = 1; i > 0; i = prev[i]) path.unshift(nodes[i]);
  return path;
}

export function createNav(engine, dom) {
  const cam = engine.camera;
  const listeners = {};
  const emit = (name, arg) => { for (const fn of listeners[name] || []) fn(arg); };
  let world = { colliders: [], ground: () => 0, bounds: null, interactables: () => [], oracle: null };

  const s = { x: 0, z: 8, y: EYE, yaw: 0, pitch: 0, fov: 60 };       // where the pilgrim is
  const look = { yaw: 0, pitch: 0 };                                  // where they are turning to
  const vel = { x: 0, z: 0 };
  const keys = new Set();
  const stick = { x: 0, y: 0, active: false };
  let mode = 'pilgrim';                 // pilgrim | oracle | glide
  let glide = null;                     // {from, to, t, secs, then, skippable, nextMode}
  let auto = null;                      // click-to-walk {x, z, run, stuck, total}
  let focused = null;                   // the thing we stepped up to
  let scroll = 0, lastDrag = -10, lastInput = 0, enabled = true, now = 0, focusFov = 60;
  let focusHold = null;                 // a focus pose with hold: true keeps its own eye height (y) while that focus lasts
  let foot = 0, safe = null, moored = true;   // only in a world with `walk`: feet height, the last place stood on, and whether a stop has just been left
  let carrier = null, looked = -10;     // somebody who leads him (carry(), figure/lead.js), and when he last turned his own head
  let settle = null;                    // the ease down after a hold ends: { t, secs, y0 } (y0 is taken at its first frame)
  const orc = { x: 0, z: 0, dist: 120, az: 0.6, polar: 0.95 };        // oracle orbit
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const tmp = new THREE.Vector3();

  // destination ring shown where you clicked
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.5, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  marker.rotation.x = -Math.PI / 2; marker.renderOrder = 5; marker.visible = false; marker.userData.noDispose = true;

  function groundAt(x, z) { const g = world.ground ? world.ground(x, z) : 0; return Number.isFinite(g) ? g : 0; }

  // A world may bring its own floors and walls, one above another (web/js/world/places/walk.js): { move, ground(x,z,y), plan, hit, free, stand }.
  // Then the feet have a height of their own.  Worlds without `walk` are walked exactly as before.
  const floorAt = (x, z, eye) => { const w = world.walk, g = w.ground(x, z, eye - 0.9); return g === undefined ? foot : g; };
  const eyeOn = () => (world.walk ? foot : groundAt(s.x, s.z)) + EYE;

  function applyCamera() {
    if (mode === 'oracle') {
      const sp = Math.sin(orc.polar), cp = Math.cos(orc.polar);
      cam.position.set(orc.x + orc.dist * sp * Math.sin(orc.az), orc.dist * cp + 2, orc.z + orc.dist * sp * Math.cos(orc.az));
      cam.lookAt(orc.x, 2, orc.z);
    } else {
      cam.position.set(s.x, s.y, s.z);
      cam.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
    }
    if (Math.abs(cam.fov - s.fov) > 0.01) { cam.fov = s.fov; cam.updateProjectionMatrix(); }
  }

  function poseOfCamera() {
    const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    return { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: e.y, pitch: e.x, fov: cam.fov };
  }

  /** Led no more: on his own feet from this frame on.  why: 'key' | 'walk' | 'focus' | 'place' | 'world' | 'above' */
  function ownFeet(why) { const c = carrier; if (!c) return; carrier = null; vel.x = vel.z = 0; look.yaw = s.yaw; look.pitch = s.pitch; try { c.left?.(why); } catch (e) { console.error(e); } }

  function startGlide(to, secs, opts = {}) {
    ownFeet(opts.nextMode === 'oracle' ? 'above' : 'focus');
    const from = mode === 'oracle' ? poseOfCamera() : { ...s };
    to = { fov: 60, ...to };
    to.yaw = from.yaw + wrap(to.yaw - from.yaw);
    glide = { from, to, t: 0, secs: Math.max(0.01, secs), then: opts.then, skippable: opts.skippable !== false, nextMode: opts.nextMode || 'pilgrim' };
    mode = 'glide'; auto = null; vel.x = vel.z = 0; settle = null;     // a glide carries the eye's height itself
    emit('mode', mode);
  }

  function endGlide() {
    const g = glide; glide = null;
    Object.assign(s, g.to); if (world.walk) { foot = floorAt(s.x, s.z, s.y); moored = false; }
    look.yaw = s.yaw; look.pitch = s.pitch;
    mode = g.nextMode;
    emit('mode', mode);
    if (g.then) g.then();
  }

  // A held focus ends (a step, click-to-walk, the wheel, Escape, release()): the eye comes down by the ease in settleStep(),
  // not by the ordinary rule, which would drop it most of a metre in the first frame.  Nothing else starts the ease.
  function letGo() { if (focusHold !== null && focused) settle = { t: 0, secs: 0, y0: null }; focusHold = null; }
  function settleStep(want, dt) {
    const e = settle;
    if (e.y0 === null) { e.y0 = s.y; e.secs = clamp(SETTLE.base + SETTLE.perM * Math.abs(s.y - want), SETTLE.min, SETTLE.max); }
    e.t += dt;
    const k = Math.min(1, e.t / e.secs), sm = k * k * (3 - 2 * k), lim = SETTLE_MAX * dt;
    if (k >= 1) settle = null;                                          // from the next frame the ordinary rule (stairs, slopes)
    return clamp(e.y0 + (want - e.y0) * sm, s.y - lim, s.y + lim);    // the floor under a walk begun meanwhile is followed
  }

  function yawPitchTo(from, at) {
    const dx = at[0] - from[0], dy = at[1] - from[1], dz = at[2] - from[2];
    return { yaw: Math.atan2(-dx, -dz), pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)), PITCH_MIN, PITCH_MAX) };
  }

  // -- public -------------------------------------------------------------
  const nav = {
    marker,
    /** A WebXR select uses the same object priority and walkable ground as a tap. */
    selectRay(origin, direction, hand) {
      if (!enabled || mode === 'glide') return;
      ray.set(origin, direction);
      activate(false, hand);
    },
    get mode() { return mode; },
    get state() { return { ...s, foot: world.walk ? foot : groundAt(s.x, s.z), mode, moving: Math.hypot(vel.x, vel.z) > 0.2 || !!auto, focused }; },
    get heading() { return s.yaw; },
    /** The thing (or bare pose) the visitor has stepped up to, from the click on; null when walking free. */
    get focused() { return focused; },
    /** Sample interactive targets, not pixels. Never move the camera or
     * disturb the pointer/VR ray. Proxies describe aim, not wall occlusion. */
    viewTargets() {
      const list = world.interactables?.() || [], targets = {};
      if (!list.length || mode === 'glide') return targets;
      const probe = new THREE.Raycaster(), used = new Set();
      for (const [side, x, y] of [['center', 0, 0], ['left', -0.55, 0], ['right', 0.55, 0], ['above', 0, 0.45], ['below', 0, -0.45]]) {
        probe.setFromCamera({ x, y }, cam);
        const id = chosen(probe, list)?.thing?.id;
        if (id && !used.has(id)) { targets[side] = id; used.add(id); }
      }
      return targets;
    },
    /** Where a glide under way will set him down: { x, z, y (his feet), yaw, pitch }; null when there is none. */
    get bound() {
      if (mode !== 'glide' || glide.nextMode !== 'pilgrim') return null; const t = glide.to, y = world.walk ? world.walk.ground(t.x, t.z, t.y - 0.9) : groundAt(t.x, t.z);
      return { x: t.x, z: t.z, y: y === undefined ? t.y - EYE : y, yaw: wrap(t.yaw), pitch: t.pitch };
    },
    /** Let somebody lead him (figure/lead.js).  c.step(dt, { x, z, y: feet, yaw, pitch, idle: s since he turned his own head }) gives
     *  { x, z, y?, yaw?, pitch?, fov? } for this frame; whoever gives it keeps to the walls.  A walking key, the wheel, the stick, a click on
     *  the ground or a step up to something puts him on his own feet in that very frame, and c.left(why) is told.  carry(null) lets go. */
    carry(c) { if (!c) { if (carrier) { carrier = null; vel.x = vel.z = 0; look.yaw = s.yaw; look.pitch = s.pitch; } return true; } if (mode !== 'pilgrim') return false; letGo(); if (focused) { focused = null; emit('focus', null); } auto = null; scroll = 0; vel.x = vel.z = 0; carrier = c; return true; },
    get carried() { return !!carrier; },
    on(name, fn) { (listeners[name] ||= []).push(fn); return () => { listeners[name] = listeners[name].filter(f => f !== fn); }; },
    enable(v) { enabled = v; if (!v) { keys.clear(); stick.active = false; } },
    /** Where the glide under way ends he looks no higher than this (a leaf of the page covers the lower half of a phone: what he came to see lies above it). */
    lower(pitch) { if (mode !== 'glide' || glide.nextMode !== 'pilgrim' || !(glide.to.pitch > pitch)) return false; glide.to.pitch = pitch; return true; },
    /** The glide under way sets him down somewhere else: { x, z, y (the floor), yaw?, pitch? }. */
    land(o) { if (mode !== 'glide' || glide.nextMode !== 'pilgrim') return false; Object.assign(glide.to, { x: o.x, z: o.z, y: o.y + EYE }, o.yaw === undefined ? null : { yaw: o.yaw }, o.pitch === undefined ? null : { pitch: o.pitch }); return true; },
    /** Give the controller a world: { colliders, ground(x,z), bounds:{r,x?,z?}, interactables():Object3D[], oracle:{dist,x,z} | false, walk? } */
    setWorld(w) { ownFeet('world'); world = { colliders: [], ground: () => 0, bounds: null, interactables: () => [], oracle: null, ...w }; safe = null; moored = true; auto = null; focused = null; focusHold = null; settle = null; },
    /** Stand somewhere at once.  y: the height of the floor, in a world where floors lie one above another. */
    place(pos, yaw = 0, pitch = 0, y) {
      ownFeet('place');
      s.x = pos[0]; s.z = pos[1];
      if (world.walk) { foot = world.walk.ground(s.x, s.z, y) ?? y ?? 0; safe = [s.x, s.z, foot]; moored = true; }
      s.y = eyeOn(); s.yaw = look.yaw = yaw; s.pitch = look.pitch = pitch; s.fov = 60;
      vel.x = vel.z = 0; auto = null; glide = null; mode = 'pilgrim'; focused = null; focusHold = null; settle = null;
      applyCamera(); emit('mode', mode);
    },
    /** Cinematic arrival: start at a camera pose, settle to a standing pose. Any input skips it. */
    arrive(from, to, secs = 2.6) {
      const a = yawPitchTo(from.pos, from.look);
      Object.assign(s, { x: from.pos[0], y: from.pos[1], z: from.pos[2], yaw: a.yaw, pitch: a.pitch, fov: from.fov || 50 });
      look.yaw = s.yaw; look.pitch = s.pitch; mode = 'pilgrim'; focusHold = null; applyCamera();
      startGlide({ x: to.pos[0], z: to.pos[1], y: (world.walk ? world.walk.ground(to.pos[0], to.pos[1], to.y) ?? to.y ?? 0 : groundAt(to.pos[0], to.pos[1])) + EYE, yaw: to.yaw || 0, pitch: to.pitch || 0 }, secs);
    },
    /** The ground he stands on is somewhere else from this frame on, and he with it (a boat that has come in): turned by `turn` round `from` and set down with it at `to` ([x, z]).
     *  Nothing he sees changes, for whatever he stands on moves by the same. */
    shift(from, to, turn = 0, dy = 0) {
      const c = Math.cos(turn), n = Math.sin(turn), go = (x, z) => { const dx = x - from[0], dz = z - from[1]; return [to[0] + dx * c + dz * n, to[1] - dx * n + dz * c]; };
      if (mode === 'glide') { glide.t = 1; endGlide(); } auto = null; marker.visible = false; [s.x, s.z] = go(s.x, s.z); s.y += dy; foot += dy; s.yaw += turn; look.yaw += turn; [vel.x, vel.z] = [vel.x * c + vel.z * n, -vel.x * n + vel.z * c];
      safe = [s.x, s.z, foot]; if (focusHold !== null) focusHold += dy; if (settle && settle.y0 !== null) settle.y0 += dy; applyCamera();
    },
    /** Walk to a point (click-to-walk, the compass).  Walking away ends a focus the way a step does: the card is told
     *  ('focus', null) and a held eye eases down. */
    walkTo(xz, { run = false } = {}) {
      if (mode !== 'pilgrim') return;
      ownFeet('walk'); const was = focused;
      letGo(); focused = null;
      const path = world.walk ? world.walk.plan([s.x, s.z, foot], xz) || [[xz[0], xz[1]]] : route([s.x, s.z], xz, world.colliders);
      let total = 0, px = s.x, pz = s.z;
      for (const q of path) { total += Math.hypot(q[0] - px, q[1] - pz); px = q[0]; pz = q[1]; }
      const first = path.shift();
      auto = { x: first[0], z: first[1], path, run, stuck: 0, total, goal: xz, again: 0, traps: [] };
      marker.position.set(xz[0], (world.walk ? world.walk.ground(xz[0], xz[1], xz[2] ?? foot) ?? foot : groundAt(xz[0], xz[1])) + 0.04, xz[1]); marker.visible = true; marker.material.opacity = 0.9; marker.scale.setScalar(1);
      if (was) emit('focus', null);
    },
    /** Step up to something: glide to a viewing pose { pos:[x,y,z], look:[x,y,z], fov?, hold? }.  The eye then eases back to
     *  ground + 1.65 m, keeping the pose's pitch; with hold: true it keeps pos[1] until the focus ends (any walk, the wheel,
     *  Escape, release(), the Oracle, place, arrive, a new world or a new focus without hold), and then comes down softly
     *  (settleStep: 0.5 to 1 s, at most 7 m/s). */
    focus(pose, thing = null, secs) {
      const a = yawPitchTo(pose.pos, pose.look);
      const from = mode === 'oracle' ? poseOfCamera() : s;
      const d = Math.hypot(pose.pos[0] - from.x, pose.pos[2] - from.z);
      // out of a held pose the glide may have far to come down: never faster than the settle's limit (the glide's ease peaks
      // at three times its mean speed).  Only a held pose has such a drop: without one the time is as it always was
      const held = focusHold !== null && focused && mode !== 'oracle';
      let t = secs ?? clamp(0.7 + d / 28, 0.8, 2.6);
      if (held) t = Math.max(t, 3 * Math.abs(pose.pos[1] - from.y) / (SETTLE_MAX * 0.95));
      focused = thing || pose;
      focusFov = pose.fov || 60;
      focusHold = pose.hold === true && Number.isFinite(pose.pos[1]) ? pose.pos[1] : null;
      startGlide({ x: pose.pos[0], y: pose.pos[1], z: pose.pos[2], yaw: a.yaw, pitch: a.pitch, fov: pose.fov || 60 },
        t, { then: () => emit('focus', focused) });
    },
    /** The frame changed under a stop (a resize, a phone turned): glide to `pose`, fitted anew for the same thing, without
     *  ending the focus or telling the card again; the eye's height is carried by the glide, so nothing drops in between.
     *  False (nothing done) when nothing is focused or a glide is under way. */
    refocus(pose, secs = 0.6) {
      if (!focused || mode !== 'pilgrim') return false;
      const a = yawPitchTo(pose.pos, pose.look), dist = Math.hypot(pose.pos[0] - s.x, pose.pos[1] - s.y, pose.pos[2] - s.z);
      // gentle at its fastest (the ease peaks at three times the mean): at most 0.25 m, 2.5 degrees of turn and 0.12 m of
      // height in a 60 Hz frame (half what a glide from stop to stop may move); so a long way takes longer than `secs`
      const turn = Math.max(Math.abs(wrap(a.yaw - s.yaw)), Math.abs(a.pitch - s.pitch));
      const t = Math.max(secs, 3 * dist / (REFIT_MAX * 0.95), 3 * turn / 2.6, 3 * Math.abs(pose.pos[1] - s.y) / (SETTLE_MAX * 0.95));
      focusFov = pose.fov || 60;
      focusHold = pose.hold === true && Number.isFinite(pose.pos[1]) ? pose.pos[1] : null;
      startGlide({ x: pose.pos[0], y: pose.pos[1], z: pose.pos[2], yaw: a.yaw, pitch: a.pitch, fov: pose.fov || 60 }, t);
      return true;
    },
    release() { letGo(); if (focused) { focused = null; emit('focus', null); } },   // the lens and the eye ease back in update()
    setMode(next) {
      if (next === mode || mode === 'glide') return;
      if (next === 'oracle' && world.oracle === false) { emit('grounded'); return; }      // a place that is seen on foot only
      if (next === 'oracle') {
        const o = world.oracle || {};
        orc.x = s.x; orc.z = s.z; orc.az = s.yaw; orc.polar = 0.95;
        orc.dist = clamp(o.dist || 110, 20, 900);
        const sp = Math.sin(orc.polar), cp = Math.cos(orc.polar);
        const pos = [orc.x + orc.dist * sp * Math.sin(orc.az), orc.dist * cp + 2, orc.z + orc.dist * sp * Math.cos(orc.az)];
        const a = yawPitchTo(pos, [orc.x, 2, orc.z]);
        focused = null; focusHold = null;
        startGlide({ x: pos[0], y: pos[1], z: pos[2], yaw: a.yaw, pitch: a.pitch, fov: 50 }, 1.4, { nextMode: 'oracle', skippable: false });
      } else if (next === 'pilgrim') {
        nav.descend([orc.x, orc.z]);
      }
    },
    descend(xz) {
      const p = { x: xz[0], z: xz[1] };
      let g;
      if (world.walk) { const f = world.walk.free(p.x, p.z, xz[2]) || safe; p.x = f[0]; p.z = f[1]; g = f[2]; } else { resolve(p, world.colliders); g = groundAt(p.x, p.z); }
      startGlide({ x: p.x, z: p.z, y: g + EYE, yaw: orc.az, pitch: -0.04 }, 1.5, { skippable: false });
    },
    update(t, dt) {
      now = t;
      if (mode === 'glide') {
        glide.t += dt / glide.secs;
        const k = ease(clamp(glide.t, 0, 1)), a = glide.from, b = glide.to;
        s.x = a.x + (b.x - a.x) * k; s.y = a.y + (b.y - a.y) * k; s.z = a.z + (b.z - a.z) * k;
        s.yaw = a.yaw + (b.yaw - a.yaw) * k; s.pitch = a.pitch + (b.pitch - a.pitch) * k; s.fov = a.fov + (b.fov - a.fov) * k;
        cam.position.set(s.x, s.y, s.z); cam.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
        if (Math.abs(cam.fov - s.fov) > 0.01) { cam.fov = s.fov; cam.updateProjectionMatrix(); }
        if (glide.t >= 1) endGlide();
        return;
      }
      if (mode === 'oracle') { applyCamera(); return; }

      // turning
      if (enabled) {
        const turn = (keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0);
        if (turn) { look.yaw += turn * 1.9 * dt; looked = now; }
      }
      s.yaw = damp(s.yaw, look.yaw, 20, dt);
      s.pitch = damp(s.pitch, look.pitch, 20, dt);

      // wanted velocity
      let fwd = 0, right = 0, run = keys.has('shift');
      if (enabled) {
        fwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
        right = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        if (stick.active) { fwd += -stick.y; right += stick.x; if (Math.hypot(stick.x, stick.y) > 0.92) run = true; }
      }
      let wx = 0, wz = 0;
      const manual = fwd !== 0 || right !== 0;
      if (carrier && (manual || Math.abs(scroll) > 0.01)) ownFeet('key');
      if (carrier) {
        const p = carrier.step(dt, { x: s.x, z: s.z, y: world.walk ? foot : groundAt(s.x, s.z), yaw: look.yaw, pitch: look.pitch, idle: now - looked });
        if (carrier && p && dt > 0) {
          vel.x = (p.x - s.x) / dt; vel.z = (p.z - s.z) / dt; s.x = p.x; s.z = p.z; if (world.walk && p.y !== undefined) { foot = p.y; safe = [s.x, s.z, foot]; }
          if (p.yaw !== undefined) look.yaw = s.yaw + wrap(p.yaw - s.yaw); if (p.pitch !== undefined) look.pitch = clamp(p.pitch, PITCH_MIN, PITCH_MAX);
          s.y = damp(s.y, eyeOn(), 12, dt); s.fov = damp(s.fov, p.fov || 60, 1.2, dt); applyCamera(); if (Math.hypot(vel.x, vel.z) > 0.05) emit('move', s); return;
        }
      }
      if (manual) {
        if (auto) { auto = null; }
        if (focused) nav.release();
        const m = Math.min(1, Math.hypot(fwd, right)), n = Math.hypot(fwd, right) || 1, sp = (run ? RUN : WALK) * m;
        const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
        wx = (-sy * fwd + cy * right) / n * sp; wz = (-cy * fwd - sy * right) / n * sp;
      } else if (auto) {
        let dx = auto.x - s.x, dz = auto.z - s.z, d = Math.hypot(dx, dz);
        if (d < (auto.path.length && !world.walk ? 0.9 : 0.35)) {
          if (auto.path.length) { const q = auto.path.shift(); auto.x = q[0]; auto.z = q[1]; auto.stuck = 0; dx = auto.x - s.x; dz = auto.z - s.z; d = Math.hypot(dx, dz); }
          else auto = null;
        }
        if (auto) {
          const vr = engine.player?.presenting;
          const top = vr ? 1.5 : clamp(auto.total / 3.0, auto.run ? RUN : WALK + 1.5, world.walk ? 15 : 36);
          let rest = d; for (let i = 0, qx = auto.x, qz = auto.z; i < auto.path.length; i++) { rest += Math.hypot(auto.path[i][0] - qx, auto.path[i][1] - qz); qx = auto.path[i][0]; qz = auto.path[i][1]; }
          const sp = Math.min(top, 2.2 + rest * 2.4, auto.path.length ? (world.walk ? 1.8 + d * 5 : 2.6 + d * 5.5 + 5) : Infinity);
          wx = dx / d * sp; wz = dz / d * sp;
          if (!vr && now - lastDrag > 1.2) look.yaw += wrap(Math.atan2(-dx, -dz) - look.yaw) * (1 - Math.exp(-3.2 * dt));
        }
      }
      if (Math.abs(scroll) > 0.01) {                          // wheel / pinch stroll
        const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = clamp(scroll, -1, 1) * 15;
        wx += -sy * sp; wz += -cy * sp;
        scroll = damp(scroll, 0, 5.5, dt);
        if (focused) nav.release();
        auto = null;
      }
      vel.x = damp(vel.x, wx, manual || auto ? 9 : 7, dt); vel.z = damp(vel.z, wz, manual || auto ? 9 : 7, dt);

      const px = s.x, pz = s.z;
      let touched = false;
      if (world.walk) {
        if (!focused) {                                        // at a stop or in a seat the pose holds, whatever stands there
          if (!moored) { moored = true; if (!world.walk.stand(s.x, s.z, foot) && !world.walk.free(s.x, s.z, foot) && safe) { startGlide({ x: safe[0], z: safe[1], y: safe[2] + EYE, yaw: s.yaw, pitch: s.pitch }, 1.4, { skippable: false }); return; } }
          const m = world.walk.move(s.x, s.z, foot, vel.x * dt, vel.z * dt);
          s.x = m.x; s.z = m.z; foot = m.y; touched = m.touched;
          if (!touched) { (safe ||= [0, 0, 0])[0] = s.x; safe[1] = s.z; safe[2] = foot; }
        }
      } else { s.x += vel.x * dt; s.z += vel.z * dt; touched = resolve(s, world.colliders); }
      if (world.bounds) {
        const b = world.bounds, dx = s.x - (b.x || 0), dz = s.z - (b.z || 0), d = Math.hypot(dx, dz);
        if (d > b.r) { s.x = (b.x || 0) + dx / d * b.r; s.z = (b.z || 0) + dz / d * b.r; }
      }
      if (auto) {
        const moved = Math.hypot(s.x - px, s.z - pz);
        auto.stuck = (touched && moved < Math.hypot(vel.x, vel.z) * dt * 0.35) ? auto.stuck + dt : 0;
        if (auto.stuck > 0.45) {                               // something is in the way: look for a way that does not pass the spot he stands against, then once more for any, then stop politely
          let p = null; if (world.walk && auto.again < 3) {
            const at = [s.x, s.z, foot], h = Math.hypot(auto.x - s.x, auto.z - s.z) || 1; auto.traps.push([s.x + (auto.x - s.x) / h * 0.35, s.z + (auto.z - s.z) / h * 0.35]);
            p = world.walk.plan(at, auto.goal, undefined, (a, b) => auto.traps.some(t => nearLine(a, b, t) < 0.2)) || (auto.again ? null : world.walk.plan(at, auto.goal));
          }
          if (p) { const q = p.shift(); Object.assign(auto, { x: q[0], z: q[1], path: p, stuck: 0, again: auto.again + 1 }); } else auto = null;
        }
      }
      if (focused && focusHold !== null) s.y = damp(s.y, focusHold, 12, dt);
      else if (settle) s.y = settleStep(eyeOn(), dt);
      else s.y = damp(s.y, eyeOn(), 12, dt);
      const speed = Math.hypot(vel.x, vel.z);
      s.fov = damp(s.fov, (focused && focusFov) || (60 + clamp((speed - WALK) / (RUN - WALK), 0, 1.6) * 5), 4, dt);

      if (marker.visible) {
        marker.material.opacity = damp(marker.material.opacity, auto ? 0.75 : 0, auto ? 2 : 6, dt);
        marker.scale.setScalar(1 + 0.12 * Math.sin(t * 5));
        if (marker.material.opacity < 0.02) marker.visible = false;
      }
      applyCamera();
      if (speed > 0.05) emit('move', s);
    },
  };

  // -- input ---------------------------------------------------------------
  const pointers = new Map();
  let down = null, pinch = 0, hoverAt = 0, hovered = null;

  function setRay(ev) {
    const r = dom.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
  }
  const pick = () => { const list = world.interactables ? world.interactables() : []; return list.length ? chosen(ray, list) : null; };
  function groundPoint() {
    if (ray.ray.direction.y > -0.02) return null;
    if (world.walk) return world.walk.hit(ray.ray.origin, ray.ray.direction);
    // march to the ground height under the ray (terraces and podiums are low and broad)
    let y = 0;
    for (let i = 0; i < 3; i++) {
      plane.constant = -y;
      if (!ray.ray.intersectPlane(plane, tmp)) return null;
      y = groundAt(tmp.x, tmp.z);
    }
    if (tmp.distanceTo(cam.position) > 420) return null;
    return [tmp.x, tmp.z];
  }
  function click(ev, dbl) {
    setRay(ev);
    activate(dbl);
  }
  function activate(dbl, hand) {
    const hit = pick();
    if (hit) {
      if (hand) hit.hand = hand;
      emit('interact', hit);
      if (hit.thing.focus && !hit.thing.noFocus) nav.focus(hit.thing.focus, hit.thing);
      return;
    }
    const g = groundPoint();
    if (!g) return;
    emit('ground', g);
    if (mode === 'oracle') nav.descend(g);
    else nav.walkTo(g, { run: dbl });
  }

  dom.addEventListener('pointerdown', ev => {
    if (!enabled) return;
    if (mode === 'glide' && glide.skippable) { glide.t = 1; }
    dom.setPointerCapture?.(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    lastInput = now;
    if (pointers.size === 1) down = { x: ev.clientX, y: ev.clientY, t: performance.now(), moved: 0, touch: ev.pointerType === 'touch' };
    else if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); down = null; }
  });
  dom.addEventListener('pointermove', ev => {
    const p = pointers.get(ev.pointerId);
    if (!p) {                                                   // hover
      if (!enabled || ev.pointerType === 'touch' || performance.now() - hoverAt < 90) return;
      hoverAt = performance.now();
      setRay(ev);
      const hit = mode === 'glide' ? null : pick();
      const thing = hit ? hit.thing : null;
      if (thing !== hovered) { hovered = thing; dom.style.cursor = thing ? 'pointer' : ''; emit('hover', hit); }
      return;
    }
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (mode === 'oracle') orc.dist = clamp(orc.dist * (pinch / Math.max(1, d)), 16, 900);
      else scroll += (d - pinch) * 0.012;
      pinch = d;
      return;
    }
    if (down) down.moved += Math.abs(dx) + Math.abs(dy);
    if (!down || down.moved < 5) return;
    lastDrag = now;
    const k = (ev.pointerType === 'touch' ? 0.0052 : 0.0034) * (cam.fov / 60);
    if (mode === 'oracle') {
      orc.az -= dx * 0.005; orc.polar = clamp(orc.polar - dy * 0.004, 0.25, 1.38);
    } else if (mode === 'pilgrim') {
      looked = now; look.yaw -= dx * k; look.pitch = clamp(look.pitch - dy * k, PITCH_MIN, PITCH_MAX);
    }
  });
  let lastClick = 0;
  const up = ev => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.delete(ev.pointerId);
    if (down && pointers.size === 0 && down.moved < 7 && performance.now() - down.t < 420 && enabled && mode !== 'glide') {
      const dbl = performance.now() - lastClick < 320;
      lastClick = performance.now();
      click(ev, dbl);
    }
    if (pointers.size === 0) down = null;
  };
  dom.addEventListener('pointerup', up);
  dom.addEventListener('pointercancel', ev => { pointers.delete(ev.pointerId); down = null; });
  dom.addEventListener('contextmenu', ev => ev.preventDefault());
  dom.addEventListener('wheel', ev => {
    if (!enabled) return;
    ev.preventDefault();
    const dy = ev.deltaMode === 1 ? ev.deltaY * 32 : ev.deltaY;
    if (mode === 'glide') { if (glide.skippable) glide.t = 1; return; }
    if (mode === 'oracle') { orc.dist = clamp(orc.dist * Math.exp(dy * 0.0012), 16, 900); return; }
    if (ev.ctrlKey) { s.fov = clamp(s.fov + dy * 0.05, 32, 78); return; }              // trackpad pinch: zoom the lens
    if (Math.abs(ev.deltaX) > Math.abs(dy) * 1.4) { looked = now; look.yaw += ev.deltaX * 0.0016; return; }  // two-finger sideways: turn
    scroll = clamp(scroll - dy * 0.0035, -1.4, 1.4);
  }, { passive: false });

  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  window.addEventListener('keydown', ev => {
    if (!enabled || typing() || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (mode === 'glide' && glide.skippable && k !== 'shift') glide.t = 1;
    if (k === ' ' || k === 'm') { ev.preventDefault(); if (!ev.repeat) nav.setMode(mode === 'oracle' ? 'pilgrim' : 'oracle'); return; }
    if (k === 'escape') { if (mode === 'oracle') nav.setMode('pilgrim'); else if (focused) nav.release(); else emit('escape'); return; }
    if (['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k); if (k.startsWith('arrow')) ev.preventDefault();
    }
  });
  window.addEventListener('keyup', ev => keys.delete(ev.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); pointers.clear(); down = null; stick.active = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); });

  /** Thumb-stick for touch screens. Give it an element; it reports into the same walk code. */
  nav.attachStick = el => {
    let id = null, cx = 0, cy = 0;
    const knob = el.firstElementChild;
    const set = (x, y) => { stick.x = x; stick.y = y; if (knob) knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`; };
    el.addEventListener('pointerdown', ev => {
      id = ev.pointerId; el.setPointerCapture(id);
      const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      stick.active = true; ev.stopPropagation(); ev.preventDefault();
    });
    el.addEventListener('pointermove', ev => {
      if (ev.pointerId !== id) return;
      let x = (ev.clientX - cx) / 46, y = (ev.clientY - cy) / 46; const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      set(x, y); ev.stopPropagation();
    });
    const end = ev => { if (ev.pointerId !== id) return; id = null; stick.active = false; set(0, 0); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };

  return nav;
}
