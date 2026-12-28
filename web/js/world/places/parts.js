// Parametric parts the kit does not have yet, written the way its own builders are: metres, y = 0 the ground, baked
// occlusion in `aOcc`, nothing random without a seed.  Each takes its stones by name from the library it is given, so it can
// stand in either look.  A part that proves itself here can move into web/js/core/kit-*.js as it is.
import { THREE } from '../../core/engine.js';
import { MeshBuilder, Profile, lathe, merge, place, prep, box, cyl, fixWinding, mulberry32, TAU } from '../../core/geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpAt = (pts, t, k) => { let i = 1; while (i < pts.length - 1 && pts[i][0] < t) i++; const a = pts[i - 1], b = pts[i]; let u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); u = u * u * (3 - 2 * u); return a[k] + (b[k] - a[k]) * u; };
/** A grid whose normals come from the surface itself: f(u, v) -> Vector3. */
function surface(mb, nu, nv, f, { occ = () => 0, flip = false } = {}) {
  const e = 1e-3;
  mb.grid(nu, nv, (u, v) => {
    const n = f(u, Math.min(1, v + e)).sub(f(u, Math.max(0, v - e))).cross(f(u + e, v).sub(f(u - e, v))); if (n.lengthSq() < 1e-16) n.set(0, 1, 0); n.normalize(); if (flip) n.negate();
    return { p: f(u, v), n, occ: occ(u, v) };
  });
}

/** Copies of a merged geometry in one draw call. */
export function instances(geo, mat, matrices, { cast = true, receive = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = receive; im.computeBoundingSphere(); return im;
}
export const at = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), Array.isArray(s) ? V(...s) : V(s, s, s));

/** The measure of a person: a veiled statue, 1.75 m, no face.  It stands wherever something is giant. */
export function veiledFigure({ height = 1.75, segs = 72, rows = 64 } = {}) {
  //            height  side   depth
  const pts = [[0.00, 0.315, 0.275], [0.03, 0.300, 0.262], [0.25, 0.245, 0.215], [0.45, 0.228, 0.196], [0.55, 0.232, 0.186], [0.645, 0.205, 0.165], [0.74, 0.236, 0.170], [0.795, 0.243, 0.150],
    [0.832, 0.190, 0.132], [0.865, 0.112, 0.118], [0.895, 0.098, 0.116], [0.935, 0.099, 0.120], [0.972, 0.076, 0.094], [0.992, 0.036, 0.045], [1.00, 0.001, 0.001]];
  const f = (u, v) => {
    const a = u * TAU - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), low = Math.pow(1 - v, 1.15);
    const fold = (0.052 * low + 0.006) * (0.55 * Math.cos(a * 9 + 1.3 * Math.sin(v * 5)) + 0.3 * Math.cos(a * 15 + 2.1 + v * 4) + 0.25 * Math.cos(a * 5 - v * 3)) * Math.min(1, (1 - v) * 14);
    const hands = 0.055 * Math.exp(-Math.pow((v - 0.61) / 0.045, 2)) * Math.pow(Math.max(0, s), 3), face = 0.010 * Math.exp(-Math.pow((v - 0.925) / 0.02, 2)) * Math.pow(Math.max(0, s), 8);
    return V(c * (lerpAt(pts, v, 1) * (1 + fold * 2.4)), v * height, s * (lerpAt(pts, v, 2) * (1 + fold * 2.4) + hands + face)).multiply(V(height / 1.75, 1, height / 1.75));
  };
  const mb = new MeshBuilder();
  surface(mb, segs, rows, f, { occ: (u, v) => 0.30 * Math.exp(-v * 16) + 0.34 * Math.max(0, -Math.cos((u * TAU - Math.PI / 2) * 9 + 1.3 * Math.sin(v * 5))) * (1 - v) });
  return fixWinding(mb.build());
}

/** The human order: slender columns 3.2 m high with a beam, and a parapet at 1.1 m.  Runs along x, centred; faces +z. */
export function humanScreen({ width = 6, columns = 5, height = 3.2, rail = 1.1 } = {}) {
  const g = [], r = height / 22;
  for (let i = 0; i < columns; i++) {
    const x = -width / 2 + width * i / (columns - 1), p = new Profile(r * 1.45, 0, 2);
    p.up(0.09).torus(0.09, 0.02).to(r, p.y).to(r * 0.86, height - 0.26).torus(0.06, 0.03).to(r * 0.9, p.y).ovolo(0.12, r * 0.55).up(0.08).to(0, p.y);
    g.push(place(lathe(p, 14), [x, 0, 0]));
  }
  g.push(place(box(width + r * 3, 0.20, r * 2.4), [0, height, 0]), place(box(width + r * 3.6, 0.12, r * 3.4), [0, height + 0.20, 0]));
  g.push(box(width, rail - 0.12, 0.16, { occBottom: 0.3 }), place(box(width, 0.12, 0.34), [0, rail - 0.12, 0]));
  return merge(g);
}

/** Balustrade along x: plinth, turned balusters, rail at 1.1 m, posts.  Returns { solid, baluster, places }. */
export function balustrade({ length = 20, height = 1.1, step = 0.34, post = 4 } = {}) {
  const solid = [box(length, 0.16, 0.42, { occBottom: 0.3 }), place(box(length, 0.05, 0.36), [0, 0.16, 0]), place(box(length, 0.07, 0.36), [0, height - 0.17, 0]), place(box(length, 0.10, 0.46), [0, height - 0.10, 0])];
  const n = Math.round(length / post), places = [];
  for (let i = 0; i <= n; i++) { const x = -length / 2 + length * i / n; solid.push(place(box(0.52, height + 0.02, 0.50, { occBottom: 0.2 }), [x, 0, 0]), place(box(0.62, 0.08, 0.60), [x, height + 0.02, 0])); }
  for (let i = 0; i < n; i++) { const x0 = -length / 2 + length * i / n + 0.36, w = length / n - 0.72, k = Math.floor(w / step); for (let j = 0; j <= k; j++) places.push(at(x0 + w * j / k, 0.21, 0)); }
  const h = height - 0.38, p = new Profile(0.075, 0, 3); p.up(0.04).to(0.045, 0.06).cavetto(0.05, 0.05).torus(h * 0.34, 0.02).cyma(h * 0.30, -0.055).torus(0.05, 0.02).to(0.05, p.y).ovolo(0.06, 0.03).to(0.075, h);
  return { solid: merge(solid), baluster: lathe(p, 12), places };
}
