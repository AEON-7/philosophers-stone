// Small shared helpers for realm builders: put kit Parts in the world, seeded randomness, colour.
import { THREE } from '../core/engine.js';
import { placeOccluders } from '../core/sight.js';

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Rotate a local XZ point by `rot` (radians about Y, same sense as Object3D.rotation.y) and translate. */
export function toWorld(lx, lz, t) {
  const c = Math.cos(t.rot || 0), s = Math.sin(t.rot || 0), k = t.scale || 1;
  return [(t.x || 0) + (lx * c + lz * s) * k, (t.z || 0) + (-lx * s + lz * c) * k];
}

/**
 * Add a kit Part to a parent at a transform and return its colliders, slots, ground and occluders in WORLD space.
 *   const p = placePart(scene, K.tholos({...}), { x: 40, z: -12, rot: Math.PI / 2 });
 *   colliders.push(...p.colliders); slots.push(...p.slots); occluders.push(...p.occluders);
 */
export function placePart(parent, part, t = {}) {
  const rot = t.rot || 0, k = t.scale || 1;
  part.object.position.set(t.x || 0, t.y || 0, t.z || 0);
  part.object.rotation.y = rot;
  if (k !== 1) part.object.scale.setScalar(k);
  part.object.updateMatrix();
  parent.add(part.object);
  part.object.updateMatrixWorld(true);                    // kit meshes are static (matrixAutoUpdate false)
  const colliders = (part.colliders || []).map(c => {
    if (c.type === 'circle') { const [x, z] = toWorld(c.x, c.z, t); return { type: 'circle', x, z, r: c.r * k }; }
    if (c.type === 'seg') { const [x1, z1] = toWorld(c.x1, c.z1, t), [x2, z2] = toWorld(c.x2, c.z2, t); return { type: 'seg', x1, z1, x2, z2, t: c.t }; }
    if (c.type === 'ring') { const [x, z] = toWorld(c.x || 0, c.z || 0, t); return { type: 'ring', x, z, r: c.r * k, t: c.t, gaps: (c.gaps || []).map(([a0, a1]) => [a0 - rot, a1 - rot]) }; }
    return c;
  });
  const slots = (part.slots || []).map(s => {
    const [x, z] = toWorld(s.pos[0], s.pos[2], t), n = s.normal || [0, 0, 1];
    const c = Math.cos(rot), sn = Math.sin(rot);
    return { ...s, pos: [x, (t.y || 0) + s.pos[1] * k, z], normal: [n[0] * c + n[2] * sn, n[1], -n[0] * sn + n[2] * c], w: (s.w || 1) * k, h: (s.h || 1) * k };
  });
  const ground = part.ground ? (x, z) => {
    const dx = (x - (t.x || 0)) / k, dz = (z - (t.z || 0)) / k, c = Math.cos(-rot), s = Math.sin(-rot);
    const g = part.ground(dx * c + dz * s, -dx * s + dz * c);
    return g === undefined || g === null ? undefined : (t.y || 0) + g * k;
  } : null;
  return { object: part.object, colliders, slots, ground, occluders: placeOccluders(part.occluders, t), part };
}

/** Combine several ground functions: the highest defined floor wins, else `base`. */
export function groundOf(fns, base = 0) {
  const list = fns.filter(Boolean);
  return (x, z) => { let y = base; for (const f of list) { const g = f(x, z); if (g !== undefined && g !== null && g > y) y = g; } return y; };
}

/** A viewing pose in front of a wall slot (or any point with a normal): stand `dist` back at eye height. */
export function poseFacing(pos, normal, dist = 3.2, floor = 0) {
  return { pos: [pos[0] + normal[0] * dist, floor + 1.65, pos[2] + normal[2] * dist], look: [pos[0], pos[1], pos[2]] };
}

/** Invisible, cheap ray target carrying `userData.interact`. */
export function hitProxy(interact, { w = 1, h = 2, d = 1, pos = [0, 1, 0], round = false } = {}) {
  const geo = round ? new THREE.CylinderGeometry(w / 2, w / 2, h, 10) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, hitProxy.mat ||= new THREE.MeshBasicMaterial({ visible: false }));
  m.position.set(pos[0], pos[1], pos[2]);
  m.userData.interact = interact;
  return m;
}

export function hsl(h, s, l) { return new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l); }
export const yawTo = (from, to) => Math.atan2(-(to[0] - from[0]), -(to[1] - from[1]));
