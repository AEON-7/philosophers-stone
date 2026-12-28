// Tools shared by several realms.
// Everything is geometry from the kit's own builders and light from three.js; nothing here is loaded from a file.
import { THREE } from '../../core/engine.js';
import { MeshBuilder, prep, mulberry32, TAU } from '../../core/geo.js';
import { createKit } from '../../core/kit.js';
import { createStage } from './common.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export { TAU, mulberry32 };

/** The shared stage (common.js) with these places' own library: pearl that adds almost no light of its own, the gold of the Commons, cedar, dark stone. */
export function stage(engine, o) {
  const st = createStage(engine, o), S = st.S, M = S.core;
  const lib = {
    noise: M.noise, uniforms: M.uniforms, core: M,
    get(name, o = {}) {
      if (name === 'gold' || name === 'bronze') { const { tint, ...r } = o; return M.get(name, r); }
      if (name === 'cedar') return S.get('bark', { color: 0x6b3218, roughness: 0.42, scale: 1.1, bump: 0.16, ...o });
      if (name === 'ink') return S.get('pearlfloor', { color: 0x0f0c16, roughness: 0.12, lustre: 0, glow: 0, vein: 0.35, ...o });        // the dark polished stone
      if (['pearl', 'alabaster', 'travertine', 'pearlfloor', 'shell'].includes(name)) return S.get(name === 'travertine' ? 'pearl' : name, { glow: 0.012, ...o });
      return S.get(name, o);
    },
    update(t) { S.update(t); },
  };
  st.L = lib; st.K = createKit(engine, lib, st.F); return st;
}

export function mesh(geo, mat, { cast = true, receive = true, name } = {}) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; if (name) m.name = name; m.matrixAutoUpdate = false; m.updateMatrix(); return m;
}
export function instanced(geo, mat, mats, { cast = true, receive = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = receive; im.computeBoundingSphere(); im.computeBoundingBox?.(); return im;
}
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
export const at = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), Array.isArray(s) ? V(...s) : V(s, s, s));
/** Matrix from three axes, a place and a scale. */
export const basis = (x, y, z, p, s = 1) => { const m = new THREE.Matrix4().makeBasis(x, y, z); m.scale(typeof s === 'number' ? V(s, s, s) : s); m.setPosition(p); return m; };

/** A thing swept along points: section [[a, b, occ?]...] (closed, counter-clockwise seen along the path) in the frame
 *  side (a) and up (b), times a size at every point.  Flat faces: section corners get their own normals. */
export function sweep(mb, pts, side, up, section, size = null, { closed = true, occ = 0 } = {}) {
  const n = section.length, m = pts.length, P = (i, k) => { const s = size ? size[i] : 1, c = section[k % n]; return pts[i].clone().addScaledVector(side[i], c[0] * s).addScaledVector(up[i], c[1] * s); };
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const a = section[k], b = section[(k + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, na = dy / l, nb = -dx / l, base = mb.count;
    for (let i = 0; i < m; i++) { const N = side[i].clone().multiplyScalar(na).addScaledVector(up[i], nb).normalize(); mb.vv(P(i, k), N, a[2] ?? occ); mb.vv(P(i, k + 1), N, b[2] ?? occ); }
    for (let i = 0; i < m - 1; i++) mb.quad(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2);
  }
}
/** f(u, v) -> point, with normals from the surface itself. */
export function surface(mb, nu, nv, f, { occ = () => 0, toward = null, flip = false, e = 1e-3 } = {}) {
  mb.grid(nu, nv, (u, v) => {
    const n = f(u, Math.min(1, v + e)).sub(f(u, Math.max(0, v - e))).cross(f(Math.min(1, u + e), v).sub(f(Math.max(0, u - e), v)));
    if (n.lengthSq() < 1e-18) n.set(0, 1, 0); n.normalize(); if (flip) n.negate(); const p = f(u, v);
    if (toward && n.dot(toward.clone().sub(p)) < 0) n.negate();
    return { p, n, occ: occ(u, v) };
  });
}
export function starGeometry(points = 8, inner = 0.42, h = 0.12) {           // a little pyramid star, lying in xz, looking up
  const p = [], T = V(0, h, 0);
  for (let i = 0; i < points * 2; i++) { const a = i / points / 2 * TAU, b = (i + 1) / points / 2 * TAU, ra = i % 2 ? inner : 1, rb = i % 2 ? 1 : inner; p.push(T, V(Math.cos(b) * rb, 0, Math.sin(b) * rb), V(Math.cos(a) * ra, 0, Math.sin(a) * ra)); }
  const g = new THREE.BufferGeometry().setFromPoints(p); g.computeVertexNormals(); return prep(g);
}
/** Unlit light: lamps, lit windows.  Linear colour, may exceed 1. */
export const lit = (hex, k = 1, o = {}) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), fog: true, ...o }); return m; };

