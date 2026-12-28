// Geometry toolkit for the kit: an indexed mesh builder that carries `aOcc` (x = baked occlusion,
// y = weathering), molding profiles with automatic creases + concavity occlusion, lathe/sweep,
// and merge/transform helpers.  Everything here is pure geometry (no materials, no scene).
import { THREE } from './engine.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class MeshBuilder {
  constructor() { this.p = []; this.n = []; this.o = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, occ = 0, wea = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.o.push(occ, wea); return this.count - 1; }
  vv(P, N, occ = 0, wea = 0) { return this.v(P.x, P.y, P.z, N.x, N.y, N.z, occ, wea); }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** Flat quad from 4 points (CCW seen from the front); normal from the points, optionally forced toward `toward`. */
  flat(A, B, C, D, occ = [0, 0, 0, 0], wea = 0, toward = null) {
    const n = new THREE.Vector3().subVectors(C, A).cross(new THREE.Vector3().subVectors(D, B)).normalize();
    let a = A, b = B, c = C, d = D;
    if (toward && n.dot(toward) < 0) { n.negate(); [a, b, c, d] = [A, D, C, B]; occ = [occ[0], occ[3], occ[2], occ[1]]; }
    const i0 = this.vv(a, n, occ[0], wea), i1 = this.vv(b, n, occ[1], wea), i2 = this.vv(c, n, occ[2], wea), i3 = this.vv(d, n, occ[3], wea);
    this.quad(i0, i1, i2, i3);
  }
  /** Grid surface f(u,v) -> {p, n, occ?} over [0,1]^2 with nu x nv cells. */
  grid(nu, nv, f, wea = 0, flip = false) {
    const base = this.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = f(i / nu, j / nv); this.vv(s.p, s.n, s.occ || 0, s.wea ?? wea); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1;
      if (flip) this.quad(a, d, c, b); else this.quad(a, b, c, d);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aOcc', new THREE.Float32BufferAttribute(this.o, 2));
    g.setIndex(this.i);
    return g;
  }
}

/** Normalise any geometry for merging: indexed, position+normal+aOcc only. */
export function prep(geo, occ = 0, wea = 0) {
  let g = geo;
  if (!g.index) { const n = g.attributes.position.count; const idx = new Array(n); for (let k = 0; k < n; k++) idx[k] = k; g.setIndex(idx); }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'aOcc'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.aOcc) {
    const n = g.attributes.position.count, a = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) { a[k * 2] = occ; a[k * 2 + 1] = wea; }
    g.setAttribute('aOcc', new THREE.BufferAttribute(a, 2));
  }
  g.morphAttributes = {};
  return g;
}

export function merge(list) {
  const geos = list.filter(Boolean).map(g => prep(g));
  if (!geos.length) return null;
  if (geos.length === 1) return geos[0];
  const m = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
/** Transform a geometry in place: position [x,y,z], rotation y (or [x,y,z] euler), scale (num or [x,y,z]). */
export function place(geo, pos = [0, 0, 0], rot = 0, scl = 1) {
  if (Array.isArray(rot)) _e.set(rot[0], rot[1], rot[2]); else _e.set(0, rot, 0);
  _q.setFromEuler(_e);
  if (Array.isArray(scl)) _s.set(scl[0], scl[1], scl[2]); else _s.set(scl, scl, scl);
  _m.compose(new THREE.Vector3(...pos), _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}

/** Add contact occlusion near a ground height (darkens the bottom `h` metres). */
export function groundOcc(geo, groundY = 0, h = 0.8, k = 0.55) {
  const p = geo.attributes.position, o = geo.attributes.aOcc;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((p.getY(i) - groundY) / h, 0, 1);
    const add = k * (1 - t) * (1 - t);
    o.setX(i, Math.min(1, o.getX(i) + add));
  }
  o.needsUpdate = true;
  return geo;
}
export function setWeather(geo, wea = 1) { const o = geo.attributes.aOcc; for (let i = 0; i < o.count; i++) o.setY(i, wea); o.needsUpdate = true; return geo; }

// ---------------------------------------------------------------------------------------------
// Profiles: a polyline in (r, y) built from classical moldings.  Junctions between moldings are
// creases (the point is duplicated), concave moldings write occlusion into their points.
// ---------------------------------------------------------------------------------------------
export class Profile {
  constructor(r = 0, y = 0, res = 6) { this.pts = [[r, y, 0, true]]; this.r = r; this.y = y; this.res = res; }
  _push(r, y, occ = 0, crease = false) { this.pts.push([r, y, occ, crease]); this.r = r; this.y = y; return this; }
  _corner() { const l = this.pts[this.pts.length - 1]; l[3] = true; return this; }
  to(r, y, occ = 0) { this._corner(); return this._push(r, y, occ, true); }
  up(h, occ = 0) { return this.to(this.r, this.y + h, occ); }
  out(dr, occ = 0) { return this.to(this.r + dr, this.y, occ); }
  /** curve helper: f(t) -> [dr, dy, occ] relative to the segment start, t in (0,1] */
  _curve(f, n) { this._corner(); const r0 = this.r, y0 = this.y; n = n || this.res; for (let k = 1; k <= n; k++) { const [dr, dy, oc] = f(k / n); this._push(r0 + dr, y0 + dy, oc || 0, k === n); } return this; }
  torus(h, bulge = h * 0.5, n) { return this._curve(t => [Math.sin(t * Math.PI) * bulge, h * (1 - Math.cos(t * Math.PI)) / 2, 0], n); }
  scotia(h, depth = h * 0.4, dr = 0, n) { return this._curve(t => [-Math.sin(t * Math.PI) * depth + dr * t, h * t, 0.55 * Math.sin(t * Math.PI)], n); }
  /** cavetto: concave quarter, moving dr outward over h (apophyge, cornice crown) */
  cavetto(h, dr, n) { return this._curve(t => [dr * (1 - Math.cos(t * Math.PI / 2)), h * Math.sin(t * Math.PI / 2), 0.35 * Math.sin(t * Math.PI)], n); }
  /** ovolo: convex quarter, moving dr outward over h */
  ovolo(h, dr, n) { return this._curve(t => [dr * Math.sin(t * Math.PI / 2), h * (1 - Math.cos(t * Math.PI / 2)), 0], n); }
  /** cyma recta (concave below, convex above) or reversa (convex below, concave above), moving dr outward over h */
  cyma(h, dr, reversa = false, n) {
    return this._curve(t => {
      const s = reversa ? t + Math.sin(t * TAU) / TAU : t - Math.sin(t * TAU) / TAU;
      const conc = reversa ? Math.max(0, -Math.sin(t * TAU)) : Math.max(0, Math.sin(t * TAU));
      return [dr * s, h * t, 0.3 * conc];
    }, n || this.res + 2);
  }
  chamfer(dr, dh) { return this.to(this.r + dr, this.y + dh); }
}

/** Revolve a profile (Profile or [[r,y,occ?,crease?]...]) around Y.  Crease points get split normals. */
export function lathe(profile, segs = 48, { a0 = 0, a1 = TAU, wea = 0, occ = 0, capTop = false, capBottom = false } = {}) {
  const pts = profile.pts || profile;
  // expand creases into duplicated points
  const P = [];
  for (let k = 0; k < pts.length; k++) {
    const [r, y, o = 0, cr = false] = pts[k];
    if (cr && k > 0 && k < pts.length - 1) { P.push({ r, y, o, side: -1 }); P.push({ r, y, o, side: 1 }); } else P.push({ r, y, o, side: 0 });
  }
  const en = (A, B) => { const dr = B.r - A.r, dy = B.y - A.y; const l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
  const N = P.map((p, k) => {
    const prev = k > 0 ? P[k - 1] : null, next = k < P.length - 1 ? P[k + 1] : null;
    let nA = prev && (prev.r !== p.r || prev.y !== p.y) ? en(prev, p) : null;
    let nB = next && (next.r !== p.r || next.y !== p.y) ? en(p, next) : null;
    if (p.side === -1) nB = null; if (p.side === 1) nA = null;
    const a = nA || nB || [1, 0], b = nB || nA || [1, 0]; const x = a[0] + b[0], y = a[1] + b[1]; const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  });
  const mb = new MeshBuilder();
  const full = Math.abs(a1 - a0 - TAU) < 1e-6;
  const cols = full ? segs : segs + 1;
  for (let s = 0; s < cols; s++) {
    const a = a0 + (a1 - a0) * s / segs, c = Math.cos(a), si = Math.sin(a);
    for (let k = 0; k < P.length; k++) mb.v(P[k].r * c, P[k].y, P[k].r * si, N[k][0] * c, N[k][1], N[k][0] * si, Math.max(occ, P[k].o), wea);
  }
  const L = P.length;
  for (let s = 0; s < segs; s++) {
    const s1 = full ? (s + 1) % segs : s + 1;
    for (let k = 0; k < L - 1; k++) {
      const A = P[k], B = P[k + 1];
      if (A.r === B.r && A.y === B.y) continue;
      const a = s * L + k, b = s * L + k + 1, c = s1 * L + k + 1, d = s1 * L + k;
      mb.quad(a, b, c, d);
    }
  }
  if (capTop || capBottom) {
    for (const top of [capTop, capBottom].map((v, i) => v ? i === 0 : null)) {
      if (top === null) continue;
      const p = top ? P[P.length - 1] : P[0]; if (p.r <= 1e-4) continue;
      const ny = top ? 1 : -1; const ctr = mb.v(0, p.y, 0, 0, ny, 0, occ, wea); const start = mb.count;
      for (let s = 0; s < cols; s++) { const a = a0 + (a1 - a0) * s / segs; mb.v(p.r * Math.cos(a), p.y, p.r * Math.sin(a), 0, ny, 0, occ, wea); }
      for (let s = 0; s < segs; s++) { const i0 = start + s, i1 = start + (full ? (s + 1) % segs : s + 1); if (top) mb.tri(ctr, i1, i0); else mb.tri(ctr, i0, i1); }
    }
  }
  // winding: lathe goes CCW seen from +y with r outward => faces point outward when profile rises.
  const g = mb.build();
  fixWinding(g);
  return g;
}

/** Ensure triangle winding agrees with the stored normals (so FrontSide culling works). */
export function fixWinding(g) {
  const p = g.attributes.position, n = g.attributes.normal, idx = g.index.array;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), F = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    A.fromBufferAttribute(p, idx[t]); B.fromBufferAttribute(p, idx[t + 1]); C.fromBufferAttribute(p, idx[t + 2]);
    F.subVectors(B, A).cross(C.sub(A));
    N.fromBufferAttribute(n, idx[t]).add(B.fromBufferAttribute(n, idx[t + 1])).add(A.fromBufferAttribute(n, idx[t + 2]));
    if (F.dot(N) < 0) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; }
  }
  g.index.needsUpdate = true;
  return g;
}

/** Sweep a closed or open 2-D profile [[x(out), y]...] along a straight line of `length` on the X axis.
 *  The profile's x maps to local +Z (toward the viewer).  Ends capped flat when `caps`. */
export function sweepLine(profile, length, { wea = 0, caps = true } = {}) {
  const pts = profile.pts || profile;
  const shape = pts.map(p => [p[0], p[1], p[2] || 0, p[3] || false]);
  // reuse lathe's crease logic by treating x as r, then bending to a straight line
  const mb = new MeshBuilder();
  const P = [];
  for (let k = 0; k < shape.length; k++) { const s = shape[k]; if (s[3] && k > 0 && k < shape.length - 1) { P.push({ r: s[0], y: s[1], o: s[2], side: -1 }); P.push({ r: s[0], y: s[1], o: s[2], side: 1 }); } else P.push({ r: s[0], y: s[1], o: s[2], side: 0 }); }
  const en = (A, B) => { const dr = B.r - A.r, dy = B.y - A.y; const l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
  const N = P.map((p, k) => {
    const prev = k > 0 ? P[k - 1] : null, next = k < P.length - 1 ? P[k + 1] : null;
    let nA = prev && (prev.r !== p.r || prev.y !== p.y) ? en(prev, p) : null, nB = next && (next.r !== p.r || next.y !== p.y) ? en(p, next) : null;
    if (p.side === -1) nB = null; if (p.side === 1) nA = null;
    const a = nA || nB || [1, 0], b = nB || nA || [1, 0]; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
  });
  const L = P.length, h = length / 2;
  for (const x of [-h, h]) for (let k = 0; k < L; k++) mb.v(x, P[k].y, P[k].r, 0, N[k][1], N[k][0], P[k].o, wea);
  for (let k = 0; k < L - 1; k++) { if (P[k].r === P[k + 1].r && P[k].y === P[k + 1].y) continue; mb.quad(k, L + k, L + k + 1, k + 1); }
  if (caps) {
    // fan caps (profile assumed to be star-shaped around its centroid; fine for moldings closed to the wall)
    let cx = 0, cy = 0; for (const p of P) { cx += p.r; cy += p.y; } cx /= L; cy /= L;
    for (const [x, nx] of [[-h, -1], [h, 1]]) {
      const c = mb.v(x, cy, cx, nx, 0, 0, 0.2, wea), s = mb.count;
      for (let k = 0; k < L; k++) mb.v(x, P[k].y, P[k].r, nx, 0, 0, P[k].o, wea);
      for (let k = 0; k < L - 1; k++) mb.tri(c, s + k, s + k + 1);
      mb.tri(c, s + L - 1, s);
    }
  }
  const g = mb.build();
  fixWinding(g);
  return g;
}

/** Box with per-face normals and aOcc, bottom at y=0, centred in XZ. */
export function box(w, h, d, { occBottom = 0, wea = 0 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); prep(g, 0, wea);
  if (occBottom) groundOcc(g, 0, Math.min(h, 0.6), occBottom);
  return g;
}
/** Simple cylinder (bottom at y=0). */
export function cyl(rTop, rBot, h, segs = 24, { open = false, wea = 0 } = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1, open); g.translate(0, h / 2, 0); return prep(g, 0, wea);
}
/** Extruded 2-D shape (THREE.Shape) along +Y (height h), bottom at y=0. */
export function extrudeY(shape, h, { bevel = 0, wea = 0, curveSegments = 12 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments });
  g.rotateX(-Math.PI / 2); // shape XY -> XZ, extrude +Z -> +Y ... (shape y becomes -z)
  return prep(g, 0, wea);
}
