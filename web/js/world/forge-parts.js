// The Forge: parametric builders (geometry, kit Parts and a few shader materials).
// Pure of realm logic: forge.js composes these.  Everything is deterministic (seeded).
//   anvil / swordGeo / billet   the Great Anvil on its block, the sword stood point-down in it, and what lies on it
//   crucible                    a 3 m vessel on a trunnion frame: eight ticks inside, eight ports outside, a melt that rises
//   mould                       a casting flask with one of three patterns cut in its sand
//   troughGeo / basinGeo        the casting channel's pieces (raised runners: nothing lies in the floor's own plane)
//   rackRow / rackSlot / ingotGeo / brickGeo / barGeo    the racks' row of tall stands and what is stacked on them (instanced by the realm)
//   hearth / bellows / oreHeap  the furnace filling its bay (arched mouth, hood, chimney breast, shutter), bellows, ore
//   mapRing                     the refusal map: an upright ring of dark cells
//   coronaGeo                   the bronze corona over the anvil: pierced band, twelve bowls, chains to the dome
//   pierGeo / collarGeo / cressetGeo / archBay / doorFrame / roundelGeo / apseGeo / vestibuleGeo / rockGeo   the masonry
//   inlayGeo / meanderTexture / bandGeo     the floor's bronze rings and spokes, the entablature's gilt meander
//   moltenMaterial / riseMaterial / sparkMaterial / flameMaterial / plumeMaterial / emberMaterial / softDisc
//                               shader materials (one program each, many instances)
import { THREE } from '../core/engine.js';
import { toCreasedNormals } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { Profile, lathe, sweepLine, merge, place, prep, extrudeY, groundOcc, fixWinding, MeshBuilder, TAU } from '../core/geo.js';
import { mulberry32 } from './place.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HALF = Math.PI / 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ------------------------------------------------------------------------------------------------ small geometry helpers
/** A block with every edge eased (w x h x d, bottom at y = 0, centred in XZ): nothing in a forge has a knife edge. */
export function slab(w, h, d, b = 0.03, wea = 0) {
  b = Math.min(b, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const s = new THREE.Shape(), x = w / 2 - b, z = d / 2 - b;
  s.moveTo(-x, -z); s.lineTo(x, -z); s.lineTo(x, z); s.lineTo(-x, z); s.closePath();
  const g = extrudeY(s, h - 2 * b, { bevel: b, wea });
  g.translate(0, b, 0);
  return g;
}
/** A flat silhouette (a Shape in X-Y) given thickness along Z and eased edges; the outline keeps its size. */
function plate(shape, depth, bevel = 0.02, curveSegments = 10) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return prep(g);
}
/** A round bar from a to b (three's cylinder, turned to lie along the line). */
function bar(a, b, r = 0.04, segs = 10, r2 = r) {
  const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length();
  const g = new THREE.CylinderGeometry(r2, r, L, segs, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return prep(g);
}
/** Normals that keep the creases sharper than `angle` and smooth the rest.  Zero-area triangles (a point where a section
 *  closes, a shape whose last point repeats its first) are dropped first: their normal would be 0 and turn to NaN on the GPU. */
function creased(g, angle = 0.6) {
  const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, keep = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < p.count; t += 3) {
    a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2);
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-14) keep.push(t);
  }
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'aOcc']) {
    const src = n.attributes[name]; if (!src) continue;
    const k = src.itemSize, arr = new Float32Array(keep.length * 3 * k);
    keep.forEach((t, i) => { for (let j = 0; j < 3 * k; j++) arr[i * 3 * k + j] = src.array[t * k + j]; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, k));
  }
  return prep(toCreasedNormals(out, angle));
}
/** Flat shading for cut metal and broken rock: every face keeps its own normal. */
function faceted(g) { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('normal'); n.computeVertexNormals(); return prep(n); }
/** A steady pseudo-random number for a grid point (a seam must get the same value from both sides). */
const hash2 = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };
const torus = (R, r, pos, rot = [0, 0, 0], arc = TAU, segs = 40) => { const g = new THREE.TorusGeometry(R, r, 8, segs, arc); g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); g.translate(pos[0], pos[1], pos[2]); return prep(g); };

// ------------------------------------------------------------------------------------------------ the Great Anvil
export const ANVIL = { face: 1.225, blockH: 0.3, length: 2.7, bladeX: 0.12 };       // face height above the dais, in metres
/**
 * The anvil on its banded stone block.  Long axis on X, horn to -X; the face is at y = ANVIL.face.
 * mats: { iron, stone }
 */
export function anvil(K, mats) {
  const y0 = ANVIL.blockH, grp = new THREE.Group();
  // side silhouette: feet, waist, the body under the face, the step down to the table where the horn begins
  const s = new THREE.Shape();
  s.moveTo(-0.75, 0); s.lineTo(0.75, 0); s.lineTo(0.75, 0.14);
  s.quadraticCurveTo(0.40, 0.16, 0.36, 0.40); s.lineTo(0.36, 0.52);
  s.quadraticCurveTo(0.42, 0.66, 0.95, 0.66); s.lineTo(0.95, 0.9);
  s.lineTo(-0.62, 0.9); s.lineTo(-0.62, 0.84); s.lineTo(-0.80, 0.84); s.lineTo(-0.80, 0.66);
  s.quadraticCurveTo(-0.42, 0.66, -0.36, 0.52); s.lineTo(-0.36, 0.40);
  s.quadraticCurveTo(-0.40, 0.16, -0.75, 0.14); s.closePath();
  const body = plate(s, 0.56, 0.03, 12); body.translate(0, y0, 0);
  // the horn: a cone laid along -X, flattened, its top line kept level with the table
  const hL = 0.95, hr = 0.26, hy = 0.15;
  const horn = new THREE.CylinderGeometry(0.018, hr, hL, 22, 6); horn.rotateZ(HALF); horn.scale(1, hy / hr, 1);
  { const p = horn.attributes.position; for (let i = 0; i < p.count; i++) { const t = clamp((-p.getX(i) + hL / 2) / hL, 0, 1); p.setY(i, p.getY(i) + hy * t); } horn.computeVertexNormals(); }
  horn.translate(-0.80 - hL / 2, y0 + 0.84 - hy, 0);
  const geos = [body, prep(horn),
    place(slab(1.62, 0.05, 0.6, 0.016), [0.165, y0 + 0.875, 0]),               // the hardened face plate, proud of the body
    place(slab(1.66, 0.12, 0.82, 0.03), [0, y0, 0]),                           // feet
    place(slab(2.06, 0.1, 1.26, 0.02), [0, 0.1, 0]),                           // the band that holds the block
    // a sledge left leaning on the block
    bar([1.22, 0.02, 0.5], [1.06, 1.02, 0.34], 0.026, 8), place(slab(0.36, 0.15, 0.15, 0.02), [0, 0, 0], [0, 0.2, -0.16]).translate(1.22, 0.0, 0.5)];
  const iron = K.mesh(merge(geos), mats.iron, { name: 'anvil' });
  const block = slab(2.0, y0, 1.2, 0.04); groundOcc(block, 0, 0.3, 0.5);
  grp.add(iron, K.mesh(block, mats.stone, { name: 'anvil-block' }));
  return K.part(grp, [{ type: 'circle', x: 0, z: 0, r: 1.05 }, { type: 'circle', x: -1.1, z: 0, r: 0.6 }, { type: 'circle', x: 0.75, z: 0, r: 0.6 }]);
}

/** The Blade: a sword standing point-down in the anvil, 1.9 m from point to pommel.  Origin at the point, hilt up.
 *  `blade` is the steel (edges, bevels and a fuller down each flat), `hilt` the crossguard, grip and wheel pommel. */
export const SWORD = { blade: 1.34, guard: 0.3, grip: 0.36, total: 1.9 };
export function swordGeo() {
  const S = SWORD, mb = new MeshBuilder(), N = 28, ring = [];
  // the section at height t (0 the point, 1 the guard): two edges, two bevels, a fuller groove that fades out before the point
  for (let k = 0; k <= N; k++) {
    const t = k / N, y = t * S.blade;
    const w = 0.07 * Math.pow(Math.min(1, t / 0.16), 0.7) * (0.8 + 0.2 * t), th = 0.015 * Math.pow(Math.min(1, t / 0.12), 0.6) * (0.75 + 0.25 * t);
    const fk = clamp((t - 0.28) / 0.14, 0, 1), f = 0.021 * fk, dp = 0.008 * fk;
    const sec = [[w, 0], [0.48 * w, 0.86 * th], [f + 0.006, th], [0, th - dp], [-f - 0.006, th], [-0.48 * w, 0.86 * th], [-w, 0],
      [-0.48 * w, -0.86 * th], [-f - 0.006, -th], [0, -th + dp], [f + 0.006, -th], [0.48 * w, -0.86 * th]];
    ring.push(sec.map(([x, z]) => mb.v(x, y, z, x, 0, z * 3)));
  }
  for (let k = 0; k < N; k++) for (let i = 0; i < 12; i++) { const j = (i + 1) % 12; mb.quad(ring[k][i], ring[k + 1][i], ring[k + 1][j], ring[k][j]); }
  const blade = creased(fixWinding(mb.build()), 0.5);
  // the hilt: a crossguard with drooping, knobbed quillons, a wire-bound grip, a wheel pommel
  const y0 = S.blade, hilt = [];
  hilt.push(place(slab(0.13, 0.06, 0.07, 0.015), [0, y0 - 0.005, 0]));                                  // the guard's block over the blade
  for (const sx of [-1, 1]) {
    hilt.push(bar([sx * 0.05, y0 + 0.025, 0], [sx * 0.2, y0 + 0.012, 0], 0.024, 10, 0.02), bar([sx * 0.2, y0 + 0.012, 0], [sx * S.guard, y0 - 0.035, 0], 0.02, 10, 0.017));
    const k = new THREE.SphereGeometry(0.034, 12, 8); k.translate(sx * S.guard, y0 - 0.04, 0); hilt.push(prep(k));
  }
  const gp = [[0, 0], [0.028, 0]];
  for (let k = 0; k <= 12; k++) gp.push([0.027 + 0.004 * Math.sin(k / 12 * Math.PI) + (k % 2 ? 0.003 : 0), 0.02 + k / 12 * (S.grip - 0.04)]);
  gp.push([0.026, S.grip], [0, S.grip]);
  hilt.push(lathe(gp.map(p => [p[0], p[1], 0, false]), 14).translate(0, y0 + 0.04, 0));
  const pm = lathe([[0, -0.03, 0, true], [0.05, -0.03, 0, false], [0.075, -0.012, 0, false], [0.08, 0, 0, true], [0.075, 0.012, 0, false], [0.05, 0.03, 0, false], [0, 0.03, 0, true]], 24);
  pm.rotateX(HALF); pm.translate(0, S.total - 0.08, 0); hilt.push(pm);
  { const b = new THREE.CylinderGeometry(0.02, 0.026, 0.05, 10); b.translate(0, S.total - 0.005, 0); hilt.push(prep(b)); }
  return { blade, hilt: merge(hilt) };
}
/** The billet: a dark unworked bar, drawn square with one end roughly tapered.  Lies along X, bottom at y = 0. */
export function billetGeo() {
  const g = slab(1.25, 0.21, 0.21, 0.028);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x > 0.3) { const k = 1 - 0.28 * (x - 0.3) / 0.325; p.setY(i, 0.105 + (p.getY(i) - 0.105) * k); p.setZ(i, p.getZ(i) * k); } }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------------------------------------ crucibles
// The melt stands between MELT.y0 (empty) and MELT.y0 + 8 * MELT.step (full, just under the lip).
export const MELT = { y0: 1.05, step: 0.225, r: 0.945, rim: 3.0, axis: 1.95, portZ: 1.262 };
/**
 * A crucible on its trunnion frame, 3 m to the lip.  Trunnion axis on X; the gauge (eight ports, one per eighth) faces +Z.
 * mats: { pot, iron, gold }.  Returns a Part with `extra`: { ticks (inside), ports [[x,y,z]...] in the Part's frame }.
 */
export function crucible(K, mats) {
  const grp = new THREE.Group();
  // the vessel: round-bottomed outside, straight-walled inside so each eighth of the melt is the same depth
  const prof = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8 * HALF; prof.push([1.0 * Math.sin(t), 0.70 + 0.45 * (1 - Math.cos(t)), 0.25 * (1 - k / 8), false]); }
  prof.push([1.12, 1.7, 0, false], [1.13, 2.2, 0, false], [1.08, 2.72, 0, true], [1.2, 2.86, 0, true], [1.2, 2.98, 0, true], [1.14, MELT.rim, 0, true], [1.0, MELT.rim, 0, true],
    [0.95, 2.9, 0.1, true], [0.95, MELT.y0, 0.45, false]);
  for (let k = 1; k <= 6; k++) { const t = k / 6 * HALF; prof.push([0.95 * Math.cos(t), MELT.y0 - 0.1 * Math.sin(t), 0.5, false]); }
  const pot = [lathe(prof, 56),
    lathe([[1.125, 1.78, 0, true], [1.19, 1.8, 0, true], [1.19, 2.1, 0, true], [1.125, 2.12, 0, true]], 56),       // the belt the trunnions are forged to
    lathe([[1.085, 2.5, 0, true], [1.14, 2.52, 0, true], [1.14, 2.62, 0, true], [1.08, 2.64, 0, true]], 56)];
  for (const sx of [-1, 1]) pot.push(bar([sx * 1.1, MELT.axis, 0], [sx * 1.8, MELT.axis, 0], 0.12, 16));
  pot.push(place(slab(0.34, 1.72, 0.1, 0.02), [0, 1.12, 1.2]));                                                    // the gauge strip
  grp.add(K.mesh(merge(pot), mats.pot, { name: 'crucible' }));
  // the frame: two A-shaped cheeks, bearing blocks, foot plates, tie bars, and the wheel that tips the vessel
  const cheek = () => {
    const s = new THREE.Shape(); s.moveTo(-1.0, 0); s.lineTo(1.0, 0); s.lineTo(0.24, 2.2); s.lineTo(-0.24, 2.2); s.closePath();
    const h = new THREE.Path(); h.moveTo(-0.6, 0.3); h.lineTo(-0.1, 1.5); h.lineTo(0.1, 1.5); h.lineTo(0.6, 0.3); h.closePath(); s.holes.push(h);
    const g = plate(s, 0.18, 0.025); g.rotateY(HALF); return g;
  };
  const frame = [];
  for (const sx of [-1, 1]) {
    frame.push(cheek().translate(sx * 1.62, 0, 0), place(slab(0.34, 0.34, 0.52, 0.03), [sx * 1.62, MELT.axis - 0.17, 0]), place(slab(0.5, 0.1, 2.3, 0.02), [sx * 1.62, 0, 0]));
  }
  for (const sz of [-1, 1]) frame.push(bar([-1.62, 0.2, sz * 0.82], [1.62, 0.2, sz * 0.82], 0.045, 10));
  frame.push(torus(0.52, 0.035, [1.92, MELT.axis, 0], [0, HALF, 0]), bar([1.8, MELT.axis, 0], [1.98, MELT.axis, 0], 0.09, 12));
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI; frame.push(bar([1.92, MELT.axis - Math.sin(a) * 0.52, -Math.cos(a) * 0.52], [1.92, MELT.axis + Math.sin(a) * 0.52, Math.cos(a) * 0.52], 0.02, 6)); }
  const fg = merge(frame); groundOcc(fg, 0, 0.5, 0.4);
  grp.add(K.mesh(fg, mats.iron, { name: 'crucible-frame' }));
  // eight ticks inside (one ridge per eighth), and the rings of the eight ports outside
  const gold = [], ports = [];
  for (let k = 1; k <= 8; k++) { const y = MELT.y0 + k * MELT.step; gold.push(lathe([[0.951, y + 0.022, 0, true], [0.915, y, 0, true], [0.951, y - 0.022, 0, true]], 48)); }
  for (let k = 0; k < 8; k++) { const y = MELT.y0 + (k + 0.5) * MELT.step; ports.push([0, y, MELT.portZ]); gold.push(torus(0.082, 0.02, [0, y, MELT.portZ - 0.004], [0, 0, 0], TAU, 20)); }
  grp.add(K.mesh(merge(gold), mats.gold, { name: 'crucible-ticks', cast: false }));
  const p = K.part(grp, [{ type: 'circle', x: 0, z: 0, r: 1.45 }, { type: 'circle', x: -1.62, z: 0, r: 0.7 }, { type: 'circle', x: 1.62, z: 0, r: 0.7 }]);
  p.extra = { ports };
  return p;
}

// ------------------------------------------------------------------------------------------------ moulds
export const MOULD = { w: 1.7, d: 1.25, h: 0.32, fillY: 0.215 };
/** The three patterns with their pouring stem, as points in the flask's own plane (x east, y north; the stem runs to -y).
 *  `island` is sand left standing inside the pattern. */
function pattern(kind) {
  const pts = [], cy = 0.04, stem = 0.06, foot = -0.44, D = Math.PI / 180;
  let island = null;
  const polar = (a, r) => pts.push([Math.cos(a) * r, cy + Math.sin(a) * r]);
  if (kind === 'hunt') {                                  // a spearhead; its socket is the stem
    pts.push([0.065, foot], [0.065, 0.05], [0.2, 0.02], [0, 0.44], [-0.2, 0.02], [-0.065, 0.05], [-0.065, foot]);
  } else {
    if (kind === 'refresh_map') {                         // a ring: the map itself
      const R = 0.36, d = Math.asin(stem / R);
      for (let k = 0; k <= 48; k++) polar(-HALF + d + k / 48 * (TAU - 2 * d), R);
      island = 0.22;
    } else {                                              // a toothed wheel: the cycle.  The stem enters through the lowest tooth.
      const R = 0.38, r = 0.3, d = Math.asin(stem / R), a0 = -101.25 * D, step = 11.25 * D;
      polar(-HALF + d, R);
      for (let k = 2; k < 32; k++) { const rk = k % 4 < 2 ? R : r; polar(a0 + k * step, rk); polar(a0 + (k + 1) * step, rk); }
      polar(a0 + TAU, R); polar(-HALF - d + TAU, R);
      island = 0.12;
    }
    pts.push([-stem, foot], [stem, foot]);
  }
  const shape = () => new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  const hole = () => { const h = new THREE.Path(); h.absarc(0, cy, island, 0, TAU, true); return h; };
  return { shape, island, hole, cy };
}
/**
 * A casting flask: an iron-bound frame and a bed of dark sand with the pattern cut into it; the pattern's stem points to +Z
 * (towards the dais), where the runner arrives.  mats: { iron, sand }.  `extra.fill` is the flat geometry of the pattern, for the realm's
 * bright metal.
 */
export function mould(K, mats, kind) {
  const { w, d, h } = MOULD, iw = w - 0.24, id = d - 0.24, grp = new THREE.Group();
  const rect = (a, b) => { const s = new THREE.Shape(); s.moveTo(-a / 2, -b / 2); s.lineTo(a / 2, -b / 2); s.lineTo(a / 2, b / 2); s.lineTo(-a / 2, b / 2); s.closePath(); return s; };
  // frame (the shape's -y is the flask's +Z)
  const fr = rect(w - 0.04, d - 0.04), open = new THREE.Path();
  open.moveTo(-iw / 2, -id / 2); open.lineTo(iw / 2, -id / 2); open.lineTo(iw / 2, id / 2); open.lineTo(-iw / 2, id / 2); open.closePath();
  fr.holes.push(open);
  const frame = [extrudeY(fr, h - 0.04, { bevel: 0.02 }).translate(0, 0.02, 0)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) frame.push(place(slab(0.1, h + 0.05, 0.1, 0.015), [sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03)]));      // corner straps
  for (const sx of [-1, 1]) frame.push(bar([sx * (w / 2 + 0.02), h * 0.55, -0.2], [sx * (w / 2 + 0.02), h * 0.55, 0.2], 0.028, 8));                            // lifting handles
  const fg = merge(frame); groundOcc(fg, 0, 0.3, 0.4);
  grp.add(K.mesh(fg, mats.iron, { name: 'mould-frame' }));
  // sand: a floor under the cavity, then the bed with the pattern cut out of it
  const pat = pattern(kind), bed = rect(iw + 0.02, id + 0.02);
  bed.holes.push(new THREE.Path(pat.shape().getPoints()));
  const sand = [slab(iw + 0.02, 0.1, id + 0.02, 0.01), extrudeY(bed, 0.16, {}).translate(0, 0.1, 0)];
  if (pat.island) { const s2 = new THREE.Shape(); s2.absarc(0, pat.cy, pat.island, 0, TAU, false); sand.push(extrudeY(s2, 0.16, {}).translate(0, 0.1, 0)); }
  grp.add(K.mesh(merge(sand), mats.sand, { name: 'mould-sand', cast: false }));
  // the pattern as a flat sheet a little under the sand's top: the realm lays its molten material on it
  const fs = pat.shape(); if (pat.island) fs.holes.push(pat.hole());
  const p = K.part(grp, [{ type: 'circle', x: 0, z: 0, r: 0.72 }]);
  p.extra = { fill: prep(new THREE.ShapeGeometry(fs, 10).rotateX(-HALF).translate(0, MOULD.fillY, 0)) };
  return p;
}

// ------------------------------------------------------------------------------------------------ the casting channel
export const TROUGH = { top: 0.13, bed: 0.05, metal: 0.088, half: 0.3, inner: 0.12 };
/** A straight runner of the channel, `len` long on X: two kerbs and a bed between them, sitting ON the floor. */
export function troughGeo(len) {
  const T = TROUGH;
  // right to left, so every face of the open profile looks outward and up
  const prof = [[T.half, 0, 0.5, true], [T.half - 0.035, T.top, 0, true], [T.inner + 0.03, T.top, 0, true], [T.inner, T.bed, 0.4, true],
    [-T.inner, T.bed, 0.4, true], [-T.inner - 0.03, T.top, 0, true], [-T.half + 0.035, T.top, 0, true], [-T.half, 0, 0.5, true]];
  return sweepLine(prof, len, { caps: true });
}
/** A round basin where runners meet: its wall stands a little above the kerbs, so the joints hide inside it. */
export function basinGeo(r = 0.62) {
  const T = TROUGH, top = T.top + 0.05;
  return lathe([[r + 0.05, 0, 0.5, true], [r, top, 0, true], [r - 0.16, top, 0, true], [r - 0.2, T.bed, 0.4, true], [0, T.bed - 0.01, 0.5, false]], 40);
}
/** The metal lying in a runner: a strip `len` long on X at the metal's height. */
export const stripGeo = (len, w = TROUGH.inner * 2 - 0.012) => prep(new THREE.PlaneGeometry(len, w).rotateX(-HALF).translate(0, TROUGH.metal, 0));
export const poolGeo = (r) => prep(new THREE.CircleGeometry(r, 32).rotateX(-HALF).translate(0, TROUGH.metal + 0.004, 0));

// ------------------------------------------------------------------------------------------------ ingots and their racks
// Each rack is a tall narrow stand: six across and ten shelves high (sixty), filled from the bottom shelf up, with a bronze
// crest on top so an empty rack still reads as one.  The training pairs have a stand of the same footprint in wood.  `top` is
// the crest's top; `gap` the space between two stands in their row.
export const RACK = { w: 1.6, d: 0.62, h: 4.0, cols: 6, shelves: 10, pitch: 0.24, first: 0.3, rise: 0.37, crest: 0.44, top: 4.48, gap: 0.3 };
/** An ingot: a trapezoid bar with eased edges, long axis on Z (its end faces the visitor), bottom at y = 0. */
export function ingotGeo() {
  const s = new THREE.Shape(); s.moveTo(-0.1, 0); s.lineTo(0.1, 0); s.lineTo(0.066, 0.088); s.lineTo(-0.066, 0.088); s.closePath();
  return plate(s, 0.46, 0.01, 4);
}
/** A slag brick: squarer, rougher, a corner knocked off. */
export function brickGeo() {
  const g = slab(0.2, 0.1, 0.44, 0.014), p = g.attributes.position, rnd = mulberry32(41);
  const j = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join();
    if (!j.has(key)) j.set(key, [(rnd() - 0.5) * 0.014, p.getY(i) > 0.05 ? (rnd() - 0.5) * 0.016 : 0, (rnd() - 0.5) * 0.014]);
    const o = j.get(key); p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  g.computeVertexNormals();
  return g;
}
/** One bar of a training pair (two lie side by side: `side` -1 and +1); the +1 bar carries the band that binds them. */
export function barGeo(side) {
  const g = [place(slab(0.1, 0.07, 0.34, 0.012), [side * 0.056, 0, 0])];
  if (side > 0) g.push(place(slab(0.226, 0.082, 0.05, 0.008), [0, -0.002, 0]));
  return merge(g);
}
/** Where ingot (or pair) `i` (0..59) lies on a stand, in the stand's frame: bottom shelf first, left to right.  `pairs`: on the
 *  wooden stand, whose shelves are a little thicker. */
export function rackSlot(i, pairs = false) {
  const R = RACK, shelf = Math.floor(i / R.cols), col = i % R.cols;
  return [-(R.cols - 1) / 2 * R.pitch + col * R.pitch, R.first + shelf * R.rise + (pairs ? 0.045 : 0.036), 0.03];
}
/** The crest that tops a stand: a segmental bronze plate pierced with a ring, standing on the cap at the front.  Bottom at y = 0. */
function crestGeo(w) {
  const R = RACK, h = R.crest - 0.08, s = new THREE.Shape(), half = w / 2;
  const rise = h - 0.1, rad = (half * half + rise * rise) / (2 * rise);       // the arc through both shoulders and the crown
  s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(half, 0.1);
  s.absarc(0, h - rad, rad, Math.atan2(0.1 - (h - rad), half), Math.atan2(0.1 - (h - rad), -half), false);
  s.closePath();
  const ring = new THREE.Path(); ring.absarc(0, 0.17, 0.085, 0, TAU, true); s.holes.push(ring);
  const g = [plate(s, 0.04, 0.012, 24)];
  g.push(place(slab(0.05, 0.05, 0.05, 0.012), [0, h - 0.015, 0]));              // a knop at the crown
  return merge(g);
}
/**
 * The racks' row: stands of RACK's footprint side by side along X (`xs`: each one's centre), their fronts on +Z, and the
 * crests over them.  `pairs` is the index of the wooden stand for the training pairs (or -1).  Iron, wood, bronze and the dark
 * backs are one mesh each for the whole row.  mats: { iron, wood, bronze, back }
 */
export function rackRow(K, mats, xs, pairs = -1) {
  const R = RACK, iron = [], wood = [], bronze = [], back = [];
  xs.forEach((cx, k) => {
    const w = k === pairs, out = w ? wood : iron, post = w ? 0.09 : 0.075, shelf = w ? 0.045 : 0.036;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(place(slab(post, R.h, post, 0.012), [cx + sx * (R.w / 2 - post / 2 - 0.005), 0, sz * (R.d / 2 - post / 2 - 0.005)]));
    for (let i = 0; i < R.shelves; i++) out.push(place(slab(R.w - 0.02, shelf, R.d - 0.04, 0.01), [cx, R.first + i * R.rise, 0]));
    out.push(place(slab(R.w + 0.1, 0.16, R.d + 0.06, 0.02), [cx, 0, 0]));                       // the foot
    out.push(place(slab(R.w + 0.12, 0.08, R.d + 0.08, 0.02), [cx, R.h, 0]));                    // the cap
    back.push(place(slab(R.w - 0.06, R.h - 0.24, 0.018, 0.006), [cx, 0.16, -R.d / 2 + 0.03]));   // a dark back the metal reads against
    if (w) for (let i = 0; i < R.shelves; i++) iron.push(place(slab(R.w - 0.02, 0.028, 0.012, 0.004), [cx, R.first + i * R.rise + 0.008, R.d / 2 - 0.016]));   // iron straps on the shelves' fronts
    else for (const s of [-1, 1]) iron.push(bar([cx - s * (R.w / 2 - 0.06), 0.3, -R.d / 2 + 0.05], [cx + s * (R.w / 2 - 0.06), R.h - 0.12, -R.d / 2 + 0.05], 0.018, 6));   // the back braced with two flat bars crossing
    bronze.push(place(crestGeo(R.w - 0.06), [cx, R.h + 0.08, R.d / 2 - 0.05]));
  });
  const grp = new THREE.Group();
  const ig = merge(iron); groundOcc(ig, 0, 0.4, 0.4);
  grp.add(K.mesh(ig, mats.iron, { name: 'racks' }));
  if (wood.length) { const wg = merge(wood); groundOcc(wg, 0, 0.4, 0.4); grp.add(K.mesh(wg, mats.wood, { name: 'pair-stand' })); }
  grp.add(K.mesh(merge(bronze), mats.bronze, { name: 'rack-crests' }));
  const bg = merge(back); groundOcc(bg, 0, 0.6, 0.5); grp.add(K.mesh(bg, mats.back || mats.iron, { name: 'rack-backs', cast: false }));
  const x0 = Math.min(...xs) - R.w / 2, x1 = Math.max(...xs) + R.w / 2;
  return K.part(grp, [{ type: 'seg', x1: x0, z1: 0, x2: x1, z2: 0, t: R.d / 2 }]);
}

// ------------------------------------------------------------------------------------------------ the hearth
// The furnace fills the bay between two piers: a 6.4 m body with an arched mouth 4.25 m high over its sill, a hood and a
// chimney breast that rises to the cornice, and a roundel on the breast.  The shutter is hoisted on rails when the fire burns.
export const HEARTH = { w: 6.4, h: 5.6, d: 3.4, sill: 0.55, mouthR: 1.6, spring: 3.2, breast: [3.8, 1.7], doorY: 0.42, doorW: 3.7, doorH: 4.6, lift: 4.0 };
/**
 * The furnace: its back to the wall (-Z), its arched mouth on +Z, a hood and a chimney breast rising to `top`.
 * mats: { stone, trim, iron, bronze }.  `extra.door` is the iron shutter (a Group at its shut position; raise it by HEARTH.lift);
 * `extra.roundel` is where the breast's roundel hangs ({ pos, r }) in the Part's frame.
 */
export function hearth(K, mats, top = 12.6) {
  const H = HEARTH, grp = new THREE.Group(), stone = [], trim = [], iron = [], bronze = [], r = H.mouthR, crown = H.spring + r;
  // front wall with the arched mouth
  const f = new THREE.Shape(); f.moveTo(-H.w / 2, 0); f.lineTo(H.w / 2, 0); f.lineTo(H.w / 2, H.h); f.lineTo(-H.w / 2, H.h); f.closePath();
  const m = new THREE.Path(); m.moveTo(-r, H.sill); m.lineTo(-r, H.spring); m.absarc(0, H.spring, r, Math.PI, 0, true); m.lineTo(r, H.sill); m.closePath();
  f.holes.push(m);
  stone.push(plate(f, 0.6, 0.03, 24).translate(0, 0, H.d - 0.3));
  // the chamber behind it: cheeks, a deep bed, the crown and a back wall black with soot (the coal bed lights it)
  const cz = (H.d - 0.6) / 2, cd = H.d - 0.6;
  for (const sx of [-1, 1]) stone.push(place(slab(1.2, H.h, cd, 0.03), [sx * (H.w / 2 - 0.6), 0, cz]));
  stone.push(place(slab(H.w - 2.4, H.sill, cd, 0.02), [0, 0, cz]), place(slab(H.w - 2.4, H.h - crown - 0.2, cd, 0.02), [0, crown + 0.2, cz]),
    place(slab(H.w - 2.4, crown + 0.2 - H.sill, 0.3, 0.02), [0, H.sill, 0.15]));
  // the hood tapers into the chimney breast
  const mb = new MeshBuilder(), y1 = H.h + 0.3, y2 = y1 + 2.6, a = [H.w / 2 + 0.12, H.d + 0.12], b = [H.breast[0] / 2, H.breast[1]];
  const q = (y, s, x, z) => V(x * s[0], y, z ? s[1] : 0.0);
  mb.flat(q(y1, a, -1, 1), q(y1, a, 1, 1), q(y2, b, 1, 1), q(y2, b, -1, 1), [0.2, 0.2, 0, 0], 0, V(0, 0.3, 1));
  mb.flat(q(y1, a, 1, 1), q(y1, a, 1, 0), q(y2, b, 1, 0), q(y2, b, 1, 1), [0.2, 0.2, 0, 0], 0, V(1, 0.3, 0));
  mb.flat(q(y1, a, -1, 0), q(y1, a, -1, 1), q(y2, b, -1, 1), q(y2, b, -1, 0), [0.2, 0.2, 0, 0], 0, V(-1, 0.3, 0));
  stone.push(fixWinding(mb.build()), place(slab(H.breast[0], top - y2, H.breast[1], 0.03), [0, y2, H.breast[1] / 2]));
  const sg = merge(stone); groundOcc(sg, 0, 0.6, 0.4);
  grp.add(K.mesh(sg, mats.stone, { name: 'hearth' }));
  // trim: thirteen voussoirs and a keystone round the mouth, imposts, the sill, the cornice under the hood, the breast's mouldings
  const vous = 13, gap = 0.012;
  for (let k = 0; k < vous; k++) {
    const a0 = Math.PI * (1 - k / vous) - gap, a1 = Math.PI * (1 - (k + 1) / vous) + gap, key = k === (vous - 1) / 2, ro = r + (key ? 0.95 : 0.7), ri = r - 0.02;
    const s = new THREE.Shape(); s.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
    for (let i = 1; i <= 3; i++) { const t = a0 + (a1 - a0) * i / 3; s.lineTo(Math.cos(t) * ri, Math.sin(t) * ri); }
    s.lineTo(Math.cos(a1) * ro, Math.sin(a1) * ro); s.lineTo(Math.cos(a0) * ro, Math.sin(a0) * ro); s.closePath();
    trim.push(plate(s, key ? 0.28 : 0.2, 0.02, 4).translate(0, H.spring, H.d + (key ? 0.1 : 0.06)));
  }
  for (const sx of [-1, 1]) trim.push(place(slab(0.9, 0.26, 0.32, 0.03), [sx * (r + 0.32), H.spring - 0.26, H.d + 0.08]), place(slab(0.62, H.spring - 0.26 - H.sill, 0.16, 0.02), [sx * (r + 0.32), H.sill, H.d + 0.04]));
  trim.push(place(slab(2 * r + 1.6, 0.16, 0.9, 0.03), [0, H.sill - 0.16, H.d - 0.1]),
    place(slab(H.w + 0.4, 0.32, H.d + 0.4, 0.06), [0, H.h - 0.02, H.d / 2]), place(slab(H.w + 0.16, 0.14, H.d + 0.18, 0.03), [0, H.h - 0.16, H.d / 2]),
    place(slab(H.breast[0] + 0.4, 0.34, H.breast[1] + 0.25, 0.05), [0, y2 - 0.1, H.breast[1] / 2]), place(slab(H.breast[0] + 0.5, 0.3, H.breast[1] + 0.3, 0.05), [0, top - 0.32, H.breast[1] / 2]));
  grp.add(K.mesh(merge(trim), mats.trim, { name: 'hearth-trim' }));
  // bronze: the band where the hood leaves the body
  bronze.push(place(slab(H.w + 0.3, 0.12, H.d + 0.32, 0.03), [0, H.h + 0.3, H.d / 2]));
  grp.add(K.mesh(merge(bronze), mats.bronze, { name: 'hearth-bronze' }));
  // iron: the rails the shutter is hoisted on, with finials, and the hooks it hangs from
  const railTop = H.doorY + H.doorH + H.lift + 0.15;
  for (const sx of [-1, 1]) {
    iron.push(place(slab(0.14, railTop, 0.16, 0.02), [sx * (H.doorW / 2 + 0.12), 0, H.d + 0.36]));
    const fin = new THREE.SphereGeometry(0.12, 12, 8); fin.translate(sx * (H.doorW / 2 + 0.12), railTop + 0.08, H.d + 0.36); iron.push(prep(fin));
  }
  grp.add(K.mesh(merge(iron), mats.iron, { name: 'hearth-iron' }));
  // the shutter: a riveted plate with four straps and two lifting rings
  const door = new THREE.Group(), dg = [place(slab(H.doorW, H.doorH, 0.08, 0.02), [0, 0, 0])];
  for (let k = 0; k < 4; k++) dg.push(place(slab(H.doorW + 0.04, 0.13, 0.12, 0.02), [0, 0.3 + k * 1.3, 0]));
  for (let k = 0; k < 4; k++) for (let i = 0; i < 10; i++) { const s = new THREE.SphereGeometry(0.035, 8, 6); s.translate(-1.62 + i * 0.36, 0.365 + k * 1.3, 0.065); dg.push(prep(s)); }
  for (const sx of [-1, 1]) dg.push(torus(0.12, 0.025, [sx * 1.1, H.doorH + 0.08, 0], [0, 0, 0], TAU, 16));
  const dm = K.mesh(merge(dg), mats.iron, { name: 'hearth-door' });
  door.add(dm); door.position.set(0, H.doorY, H.d + 0.36);            // proud of the cornice, so it can be hoisted past it
  grp.add(door);
  const p = K.part(grp, [{ type: 'seg', x1: -H.w / 2, z1: H.d / 2, x2: H.w / 2, z2: H.d / 2, t: H.d / 2 + 0.1 }]);
  p.extra = { door, mouth: [0, H.sill, cz], roundel: { pos: [0, (y2 + top) / 2 + 0.1, H.breast[1]], r: 1.2 } };
  return p;
}
/** The bed of coals in the hearth: a low heap (the realm gives it the ember material). */
export function coalGeo(rx = 1.7, rz = 0.8, h = 0.34) {
  const mb = new MeshBuilder();
  mb.grid(18, 8, (u, v) => {
    const i = Math.round(u * 18) % 18, j = Math.round(v * 8), a = u * TAU, t = 1 - v, k = Math.sin(t * HALF), lump = 1 + (hash2(i, j) - 0.5) * 0.16;
    return { p: V(Math.cos(a) * rx * t * lump, h * (1 - t * t) * (0.8 + hash2(j, i + 7) * 0.4), Math.sin(a) * rz * t * lump), n: V(Math.cos(a) * k, 1.2 - k, Math.sin(a) * k).normalize(), occ: 0 };
  });
  return faceted(fixWinding(mb.build()));
}

const BELLOWS = { L: 2.5, W: 1.3, open: 0.34 };
const pear = (phi, L = BELLOWS.L, W = BELLOWS.W) => [L / 2 * (1 + Math.cos(phi)), W / 2 * Math.sin(phi) * (0.62 + 0.38 * Math.cos(phi))];
/**
 * The great bellows on its trestle, nozzle to -X.  mats: { wood, leather, iron }.
 * `extra.breathe(k)`: k = 0 shut .. 1 full; only the upper board's angle and the leather's height change.
 */
export function bellows(K, mats) {
  const B = BELLOWS, grp = new THREE.Group(), y0 = 1.05;
  const outline = () => { const s = new THREE.Shape(); for (let k = 0; k < 40; k++) { const [x, z] = pear(k / 40 * TAU); if (k) s.lineTo(x, z); else s.moveTo(x, z); } s.closePath(); return s; };
  const board = () => extrudeY(outline(), 0.05, { bevel: 0.012 }).translate(0, 0.012, 0);
  // trestle, the lower board and the nozzle
  const wood = [board().translate(0, y0 - 0.074, 0)], iron = [];
  for (const x of [0.5, 2.0]) {
    for (const sz of [-1, 1]) wood.push(bar([x, 0, sz * 0.62], [x, y0 - 0.07, sz * 0.3], 0.06, 6));
    wood.push(place(slab(0.14, 0.1, 1.0, 0.02), [x, y0 - 0.17, 0]), place(slab(0.1, 0.08, 1.3, 0.02), [x, 0.22, 0]));
  }
  wood.push(bar([0.5, 0.26, 0], [2.0, 0.26, 0], 0.045, 6));
  { const n = new THREE.CylinderGeometry(0.05, 0.14, 1.0, 14, 1); n.rotateZ(HALF); n.translate(-0.42, y0 + 0.02, 0); iron.push(prep(n)); iron.push(torus(0.15, 0.03, [0.06, y0 + 0.02, 0], [0, HALF, 0], TAU, 16)); }
  const wg = merge(wood); groundOcc(wg, 0, 0.4, 0.4);
  grp.add(K.mesh(wg, mats.wood, { name: 'bellows' }), K.mesh(merge(iron), mats.iron));
  // the upper board turns about the nozzle end; the leather between is a pleated wedge whose height follows it
  const hinge = new THREE.Group(); hinge.position.set(0, y0, 0); grp.add(hinge);
  const top = [board(), bar([B.L - 0.1, 0.06, -0.3], [B.L - 0.1, 0.06, 0.3], 0.03, 8), bar([B.L - 0.1, 0.06, 0], [B.L + 0.55, 0.1, 0], 0.035, 8)];
  const topM = K.mesh(merge(top), mats.wood, { name: 'bellows-top' }); hinge.add(topM);
  const mb = new MeshBuilder(), t0 = Math.tan(B.open);
  mb.grid(48, 6, (u, v) => {
    const [x, z] = pear(u * TAU), [xa, za] = pear(u * TAU + 0.01), tx = xa - x, tz = za - z, l = Math.hypot(tx, tz) || 1;
    const nx = tz / l, nz = -tx / l, h = Math.max(0, x) * t0, fold = -0.075 * Math.abs(Math.sin(v * 3 * Math.PI)) * Math.min(1, h / 0.3);
    return { p: V(x + nx * (fold - 0.03), v * h, z + nz * (fold - 0.03)), n: V(nx, 0.25 * Math.cos(v * 3 * Math.PI), nz).normalize(), occ: 0.5 * Math.abs(Math.sin(v * 3 * Math.PI)) };
  });
  const leather = K.mesh(fixWinding(mb.build()), mats.leather, { name: 'bellows-leather' }); hinge.add(leather);
  const p = K.part(grp, [{ type: 'seg', x1: 0, z1: 0, x2: B.L, z2: 0, t: 0.7 }]);
  p.extra = { breathe(k) {
    const ang = 0.07 + clamp(k, 0, 1) * (B.open - 0.07);
    topM.rotation.z = ang; topM.updateMatrix();
    leather.scale.y = Math.tan(ang) / t0; leather.updateMatrix();
  } };
  p.extra.breathe(0);
  return p;
}
/** The ore heap: a pile of broken rock about the origin, 1.6 m across and 0.9 m high at scale 1 (the realm scales it). */
export function oreGeo(seed = 5) {
  const rnd = mulberry32(seed), geos = [];
  for (let k = 0; k < 64; k++) {
    const t = Math.sqrt(rnd()), a = rnd() * TAU, r = t * 0.8, top = 0.9 * (1 - t) ** 1.2, s = 0.12 + rnd() * 0.16 * (1 - t * 0.4);
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.scale(s * (0.8 + rnd() * 0.5), s * (0.6 + rnd() * 0.4), s * (0.8 + rnd() * 0.5)); g.rotateY(rnd() * 6); g.rotateX((rnd() - 0.5) * 0.8);
    g.translate(Math.cos(a) * r, Math.max(s * 0.35, top * (0.35 + rnd() * 0.65)), Math.sin(a) * r);
    geos.push(faceted(g));
  }
  const g = merge(geos); groundOcc(g, 0, 0.3, 0.5);
  return g;
}

// ------------------------------------------------------------------------------------------------ the Map
export const MAP = { rows: [2.9, 3.6, 4.3], sectors: 36, rim: 4.95, cell: 0.6 };
/**
 * The refusal map's armature: an upright ring in the X-Y plane facing +Z, centred on the origin, on two cradle blocks.
 * mats: { bronze, stone }.  `extra.cells`: the matrix of every cell (the realm instances one dark tile onto them).
 */
export function mapRing(K, mats, drop = 5.4) {
  const grp = new THREE.Group(), br = [], cells = [];
  for (const r of [2.52, 3.25, 3.95, 4.66]) br.push(torus(r, 0.055, [0, 0, 0], [0, 0, 0], TAU, 96));
  // the heavy rim: a moulded hoop
  { const g = lathe([[4.7, -0.16, 0, true], [4.95, -0.16, 0, true], [5.0, -0.1, 0, true], [5.0, 0.1, 0, true], [4.95, 0.16, 0, true], [4.7, 0.16, 0, true], [4.7, -0.16, 0, true]], 96); g.rotateX(HALF); br.push(g); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let s = 0; s < MAP.sectors; s++) {
    const a = (s + 0.5) / MAP.sectors * TAU, c = Math.cos(a), si = Math.sin(a);
    const edge = s / MAP.sectors * TAU;                    // a thin bar on every sector line
    br.push(bar([Math.cos(edge) * 2.52, Math.sin(edge) * 2.52, 0], [Math.cos(edge) * 4.7, Math.sin(edge) * 4.7, 0], 0.03, 6));
    q.setFromAxisAngle(V(0, 0, 1), a - HALF);
    for (const r of MAP.rows) cells.push(m4.compose(V(c * r, si * r, 0.02), q, V(TAU * r / MAP.sectors * 0.86, MAP.cell, 1)).clone());
  }
  grp.add(K.mesh(merge(br), mats.bronze, { name: 'map-ring' }));
  const st = [];
  for (const sx of [-1, 1]) st.push(place(slab(1.3, drop - 4.3, 1.2, 0.05), [sx * 2.25, -drop, 0]));
  st.push(place(slab(1.9, drop - 4.9, 1.3, 0.05), [0, -drop, 0]));
  const sg = merge(st); groundOcc(sg, -drop, 0.5, 0.4);
  grp.add(K.mesh(sg, mats.stone, { name: 'map-cradle' }));
  const p = K.part(grp, [{ type: 'seg', x1: -4.6, z1: 0, x2: 4.6, z2: 0, t: 0.7 }]);
  p.extra = { cells };
  return p;
}
/** One cell of the map: a unit tile (1 x 1 in X-Y, 0.1 thick) with eased edges, scaled per row by the realm. */
export function cellGeo() { const g = slab(1, 0.1, 1, 0.045); g.rotateX(HALF); g.translate(0, 0, 0.0); return g; }

// ------------------------------------------------------------------------------------------------ the hall's own masonry
// A pier is an elongated octagon: 1.9 m deep on the hall's radius (X), 2.3 m wide (Z).  Its mouldings are turned on the octagon
// (eight segments of the kit's lathe, creased at the arrises), so base, collar and capital follow the shaft's faces.
export const PIER = { d: 1.9, w: 2.3, h: 10.2, collar: 4.05, cresset: 4.9, reach: 1.9 };
const OCT_R = PIER.w / 2 / Math.cos(Math.PI / 8), OCT_SX = PIER.d / PIER.w;
function octa(pts, sx = OCT_SX) {
  const g = lathe(pts, 8, { a0: Math.PI / 8, a1: Math.PI / 8 + TAU }); g.scale(sx, 1, 1);
  return creased(g, 0.7);
}
/** A pier: square plinth, an Attic base turned on the octagon, the shaft, a necked capital and an abacus that meets the entablature. */
export function pierGeo() {
  const P = PIER, r = OCT_R, abacus = P.h - 0.36, cap = abacus - 0.97;
  const p = new Profile(r + 0.32, 0.5, 4);
  p.up(0.06).torus(0.26, 0.11).to(r + 0.24, p.y).scotia(0.18, 0.09).up(0.03).torus(0.14, 0.06).to(r, p.y)
    .to(r, cap).torus(0.12, 0.06).up(0.05).to(r - 0.04, p.y).up(0.42).ovolo(0.3, 0.38).out(0.05).up(0.08).to(0, p.y);
  const geos = [slab(P.d + 0.84, 0.5, P.w + 0.84, 0.05), octa(p.pts), place(slab(P.d + 0.66, 0.36, P.w + 0.66, 0.04), [0, abacus, 0])];
  const g = merge(geos); groundOcc(g, 0, 1.0, 0.45);
  return g;
}
/** The bronze collar round the shaft, where the cresset's bracket is fixed. */
export function collarGeo() {
  const r = OCT_R, p = new Profile(r - 0.01, PIER.collar, 4);
  p.out(0.07).torus(0.1, 0.05).up(0.03).out(0.03).up(0.34).to(r + 0.07, p.y).up(0.03).torus(0.1, 0.05).to(r - 0.01, p.y);
  return octa(p.pts);
}
/** The iron cresset on a pier's inner face (-X): an arm and strut from the collar, a scroll, a footed bowl.
 *  `coals` is the heap the realm makes glow; the flame rises from [-PIER.reach, PIER.cresset + 0.3, 0]. */
export function cressetGeo() {
  const P = PIER, x0 = -P.d / 2 - 0.06, x = -P.reach, y = P.cresset;
  const bowl = lathe([[0, -0.4, 0, true], [0.17, -0.4, 0, true], [0.17, -0.35, 0, true], [0.06, -0.3, 0, false], [0.06, -0.16, 0, true], [0.16, -0.12, 0, false],
    [0.36, 0.0, 0, false], [0.46, 0.13, 0, false], [0.5, 0.18, 0, true], [0.46, 0.2, 0, true], [0.4, 0.15, 0.3, false], [0.24, 0.04, 0.4, false], [0, 0.02, 0.5, false]], 24);
  bowl.translate(x, y, 0);
  const iron = merge([bowl,
    bar([x0, P.collar + 0.32, 0], [x + 0.05, y - 0.32, 0], 0.045, 8), bar([x0, P.collar - 0.75, 0], [x + 0.18, y - 0.34, 0], 0.035, 8),
    torus(0.2, 0.028, [x0 - 0.26, P.collar - 0.2, 0], [0, 0, 0.3], Math.PI * 1.5, 20), torus(0.12, 0.024, [x + 0.2, y - 0.52, 0], [0, 0, 2.2], Math.PI * 1.4, 16),
    place(slab(0.06, 1.3, 0.26, 0.015), [x0 + 0.01, P.collar - 0.85, 0])]);
  const coals = new THREE.SphereGeometry(0.36, 12, 5, 0, TAU, 0, HALF); coals.scale(1, 0.75, 1); coals.translate(x, y + 0.08, 0);
  return { iron, coals: faceted(coals), flame: [x, y + 0.3, 0] };
}
/** A profile [[r, depth, occ?, crease?]...] turned about the Z axis from angle a0 to a1: arches and roundels that face +Z. */
function latheZ(pts, segs, a0 = 0, a1 = TAU) {
  const g = lathe(pts.map(p => [p[0], -p[1], p[2] || 0, p[3] ?? true]), segs, { a0, a1 });
  g.rotateX(-HALF);
  return g;
}

// ------------------------------------------------------------------------------------------------ the corona
// A bronze ring nine metres across hung under the smoke-hole: two moulded rails with a pierced web between them, twelve
// flame bowls on its top, pendants below, twelve chains up to the dome.  Every piece is in hall coordinates (centred on the anvil).
export const CORONA = { r: 4.45, y: 9.5, web: [9.8, 10.22], top: 10.52, n: 12 };
/** `domeY(r)`: the height of the dome's inner shell at radius r (where each chain ends).  `links`: false draws each chain as a plain rod. */
export function coronaGeo(domeY, { links = true } = {}) {
  const C = CORONA, R = C.r, bronze = [], coals = [], flames = [], linkM = [];
  const lower = new Profile(R - 0.21, C.y, 4);
  lower.to(R + 0.21, C.y).up(0.04).torus(0.2, 0.07).to(R + 0.17, lower.y).up(0.06).to(R - 0.17, lower.y).to(R - 0.17, lower.y - 0.06).torus(-0.12, -0.04).to(R - 0.21, lower.y).to(R - 0.21, C.y);
  const upper = new Profile(R - 0.18, C.web[1], 4);
  upper.to(R + 0.17, C.web[1]).up(0.04).cyma(0.16, 0.07).up(0.03).out(0.03).up(0.07).to(R - 0.25, upper.y).to(R - 0.25, upper.y - 0.12).to(R - 0.18, upper.y - 0.18).to(R - 0.18, C.web[1]);
  bronze.push(lathe(lower.pts, 192), lathe(upper.pts, 192));
  // the web: a strip 0.42 m high with a quatrefoil cut every 0.58 m, made flat and bent round the ring.  Each cell is its own
  // shape: one long shape triangulates into long triangles, and bent round a ring those would span its whole floor
  {
    const L = TAU * R, h0 = C.web[0] - 0.02, h1 = C.web[1] + 0.02, n = 48, cy = (C.web[0] + C.web[1]) / 2, cells = [];
    for (let k = 0; k < n; k++) {
      const s0 = k / n * L, s1 = (k + 1) / n * L, cx = (s0 + s1) / 2, s = new THREE.Shape();
      s.moveTo(s0, h0); for (let i = 1; i <= 4; i++) s.lineTo(s0 + (s1 - s0) * i / 4, h0);
      for (let i = 4; i >= 0; i--) s.lineTo(s0 + (s1 - s0) * i / 4, h1);
      const hole = new THREE.Path();
      for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, rr = 0.145 * (0.62 + 0.38 * Math.abs(Math.cos(2 * a))); hole[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      hole.closePath(); s.holes.push(hole);
      for (const dx of [s0 + 0.055, s1 - 0.055]) {                 // a small lozenge near each end: a pair stands between each two quatrefoils
        const dia = new THREE.Path(); dia.moveTo(dx, cy - 0.09); dia.lineTo(dx + 0.028, cy); dia.lineTo(dx, cy + 0.09); dia.lineTo(dx - 0.028, cy); dia.closePath(); s.holes.push(dia);
      }
      cells.push(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 4 }));
    }
    for (const g of cells) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R, rr = R - 0.035 + p.getZ(i); p.setXYZ(i, Math.cos(a) * rr, p.getY(i), Math.sin(a) * rr); }
      bronze.push(creased(g, 0.6));
    }
  }
  // twelve bowls on the top rail, pendants under the lower one
  const bowl = [[0, 0, 0, true], [0.2, 0, 0, true], [0.2, 0.05, 0, true], [0.08, 0.1, 0, false], [0.08, 0.26, 0, true], [0.17, 0.3, 0, false], [0.34, 0.4, 0, false],
    [0.43, 0.54, 0, false], [0.47, 0.6, 0, true], [0.43, 0.62, 0, true], [0.36, 0.52, 0.3, false], [0.2, 0.43, 0.4, false], [0, 0.42, 0.5, false]];
  for (let k = 0; k < C.n; k++) {
    const a = k / C.n * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R;
    bronze.push(lathe(bowl, 20).translate(x, C.top, z));
    const c = new THREE.SphereGeometry(0.37, 12, 5, 0, TAU, 0, HALF); c.scale(1, 0.62, 1); c.translate(x, C.top + 0.44, z); coals.push(faceted(c));
    flames.push([x, C.top + 0.6, z]);
  }
  const pend = [[0, 0.04, 0, true], [0.07, 0.04, 0, true], [0.07, 0, 0, false], [0.11, -0.12, 0, false], [0.1, -0.22, 0, false], [0.04, -0.32, 0, false], [0.016, -0.42, 0, false], [0, -0.48, 0, false]];
  for (let k = 0; k < 2 * C.n; k++) { const a = (k + 0.5) / (2 * C.n) * TAU; bronze.push(lathe(pend, 10).translate(Math.cos(a) * R, C.y, Math.sin(a) * R)); }
  // twelve chains, on the piers' axes, from a lug on the top rail to a boss on the dome
  const link = links ? prep(new THREE.TorusGeometry(0.07, 0.017, 5, 10).scale(1, 1.6, 1)) : null, pitch = 0.2;
  const up = V(0, 1, 0), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), one = V(1, 1, 1);
  for (let k = 0; k < C.n; k++) {
    const a = (k + 0.5) / C.n * TAU, c = Math.cos(a), s = Math.sin(a), r1 = R + 0.85;
    const B = V(c * R, C.top + 0.18, s * R), T = V(c * r1, domeY(r1) - 0.08, s * r1), d = T.clone().sub(B), len = d.length(); d.normalize();
    bronze.push(torus(0.1, 0.025, [c * R, C.top + 0.06, s * R], [0, -a + HALF, 0], TAU, 14));
    const boss = new THREE.SphereGeometry(0.2, 14, 8, 0, TAU, 0, HALF); boss.rotateX(Math.PI); boss.translate(T.x, T.y + 0.1, T.z); bronze.push(prep(boss));
    if (!link) { bronze.push(bar([B.x, B.y, B.z], [T.x, T.y, T.z], 0.03, 6)); continue; }
    q.setFromUnitVectors(up, d);
    for (let i = 0; i * pitch + 0.14 < len; i++) {
      qy.setFromAxisAngle(up, -a + (i % 2) * HALF);
      linkM.push(new THREE.Matrix4().compose(B.clone().addScaledVector(d, 0.1 + i * pitch), q.clone().multiply(qy), one));
    }
  }
  return { bronze: merge(bronze), coals: merge(coals), flames, link, links: linkM };
}

// ------------------------------------------------------------------------------------------------ the arcade and its roundels
// Each bay of the wall is a round-headed arch: the kit's drum cuts a square-headed recess, the spandrels here fill its upper corners,
// a moulded archivolt rides on the face with imposts, jamb strips and a keystone, and a bronze roundel hangs in the head.
// Local frame: origin on the wall circle at the bay's centre, at the floor; +Z toward the hall's centre, X along the wall.
export const ARCH = { w: 4.8, spring: 7.2, sill: 0.42, depth: 0.6, roundel: 6.95, R: 1.2 };
/** The stone of one bay: `stone` (spandrels, the wall's own stone) and `trim` (archivolt, imposts, keystone, jamb strips, sill). */
export function archBay(Ri) {
  const A = ARCH, r = A.w / 2, crown = A.spring + r, zw = x => Ri - Math.sqrt(Ri * Ri - x * x);
  const bend = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + zw(p.getX(i))); return g; };
  const stone = [], trim = [];
  for (const sx of [-1, 1]) {
    const s = new THREE.Shape(); s.moveTo(sx * r, A.spring); s.lineTo(sx * r, crown + 0.02); s.lineTo(0, crown + 0.02); s.absarc(0, A.spring, r, HALF, sx > 0 ? 0 : Math.PI, sx > 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 24 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -A.depth - 0.01 + p.getZ(i) * (A.depth + 0.015 + zw(p.getX(i))));      // back in the recess, front on the wall's curve
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    stone.push(creased(g, 0.5));
  }
  // the archivolt: three fasciae and a crowning cyma, springing from the imposts
  const av = [[r - 0.02, 0], [r - 0.02, 0.06], [r + 0.2, 0.06], [r + 0.2, 0.1], [r + 0.42, 0.1], [r + 0.42, 0.12]];
  for (let k = 1; k <= 6; k++) { const t = k / 6; av.push([r + 0.42 + 0.16 * (t - Math.sin(t * TAU) / TAU), 0.12 + 0.07 * t, Math.max(0, Math.sin(t * TAU)) * 0.3, k === 6]); }
  av.push([r + 0.62, 0.19], [r + 0.66, 0.04], [r + 0.68, 0]);
  trim.push(bend(latheZ(av, 40, 0, Math.PI).translate(0, A.spring, 0)));
  const key = new THREE.Shape(); key.moveTo(-0.2, crown - 0.08); key.lineTo(0.2, crown - 0.08); key.lineTo(0.32, crown + 0.74); key.lineTo(-0.32, crown + 0.74); key.closePath();
  trim.push(plate(key, 0.3, 0.025, 2).translate(0, 0, 0.12));
  for (const sx of [-1, 1]) {
    const xi = sx * (r + 0.38), front = zw(r) + 0.16;
    trim.push(place(slab(0.92, 0.3, A.depth + front, 0.03), [xi, A.spring - 0.3, (front - A.depth) / 2]));          // the impost runs through the jamb
    trim.push(place(slab(0.52, A.spring - 0.3 - A.sill, 0.34, 0.02), [sx * (r + 0.34), A.sill, zw(r + 0.34) - 0.1]));
  }
  trim.push(place(slab(A.w + 1.3, 0.15, A.depth + zw(r) + 0.2, 0.03), [0, A.sill - 0.12, (zw(r) + 0.2 - A.depth) / 2]));
  return { stone: merge(stone), trim: merge(trim) };
}
/** The door's frame on the inside of the drum (the same frame of reference as archBay): jambs, a lintel with a cornice. */
export function doorFrame(Ri, w, h) {
  const zw = x => Ri - Math.sqrt(Ri * Ri - x * x), g = [];
  for (const sx of [-1, 1]) g.push(place(slab(0.6, h + 0.5, 0.36, 0.03), [sx * (w / 2 + 0.3), 0, zw(w / 2 + 0.3) - 0.08]));
  g.push(place(slab(w + 1.2, 0.5, 0.36, 0.03), [0, h, zw(w / 2) - 0.06]), place(slab(w + 1.7, 0.24, 0.6, 0.04), [0, h + 0.5, zw(w / 2) - 0.1]));
  return merge(g);
}

const R2 = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const turn = (pts, a, cx = 0, cy = 0) => pts.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]);
const poly = pts => new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
const disc = (cx, cy, r, hole = 0) => { const s = new THREE.Shape(); s.absarc(cx, cy, r, 0, TAU, false); if (hole) { const h = new THREE.Path(); h.absarc(cx, cy, hole, 0, TAU, true); s.holes.push(h); } return s; };
/** A smith's emblem as flat shapes, about 1.7 m across (x right, y up).  Twelve kinds; anything else is a star. */
export function emblemShapes(kind) {
  switch (kind) {
    case 'hammer': return [poly(turn(R2(-0.07, -0.78, 0.07, 0.3), -0.55)), poly(turn([[-0.46, 0.26], [0.34, 0.26], [0.46, 0.34], [0.46, 0.56], [0.34, 0.64], [-0.46, 0.64], [-0.52, 0.45]], -0.55))];
    case 'tongs': {
      const arm = sx => { const s = new THREE.Shape(); s.moveTo(sx * 0.3, -0.82); s.lineTo(sx * 0.4, -0.8); s.quadraticCurveTo(sx * 0.12, -0.1, -sx * 0.1, 0.25); s.quadraticCurveTo(-sx * 0.3, 0.55, -sx * 0.06, 0.8);
        s.lineTo(-sx * 0.0, 0.76); s.quadraticCurveTo(-sx * 0.18, 0.5, -sx * 0.02, 0.2); s.quadraticCurveTo(sx * 0.05, -0.1, sx * 0.3, -0.82); return s; };
      return [arm(1), arm(-1), disc(0, 0.06, 0.09)];
    }
    case 'anvil': return [poly([[-0.42, -0.6], [0.42, -0.6], [0.3, -0.5], [0.2, -0.18], [0.5, -0.02], [0.5, 0.22], [-0.4, 0.22], [-0.82, 0.12], [-0.4, 0.02], [-0.2, -0.18], [-0.3, -0.5]]), poly(R2(-0.5, -0.74, 0.5, -0.62))];
    case 'flame': {
      const s = new THREE.Shape(); s.moveTo(0, -0.7); s.bezierCurveTo(0.6, -0.66, 0.6, -0.05, 0.22, 0.28); s.quadraticCurveTo(0.26, 0.58, 0.02, 0.85); s.quadraticCurveTo(-0.06, 0.5, -0.24, 0.38); s.bezierCurveTo(-0.62, 0.05, -0.56, -0.66, 0, -0.7);
      const h = new THREE.Path(); h.moveTo(0, -0.5); h.bezierCurveTo(0.3, -0.48, 0.32, -0.12, 0.06, 0.16); h.quadraticCurveTo(-0.04, -0.05, -0.16, -0.06); h.bezierCurveTo(-0.3, -0.3, -0.22, -0.5, 0, -0.5); s.holes.push(h);
      return [s];
    }
    case 'crucible': {
      const s = new THREE.Shape(); s.moveTo(-0.46, 0.45); s.lineTo(0.5, 0.45); s.lineTo(0.62, 0.55); s.lineTo(0.42, 0.28); s.quadraticCurveTo(0.46, -0.48, 0, -0.52); s.quadraticCurveTo(-0.46, -0.48, -0.42, 0.28); s.closePath();
      return [s, poly(R2(-0.66, 0.0, -0.4, 0.12)), poly(R2(0.4, 0.0, 0.66, 0.12)), poly(R2(-0.6, -0.78, 0.6, -0.68))];
    }
    case 'wheel': { const out = [disc(0, 0, 0.74, 0.6), disc(0, 0, 0.16, 0.06)]; for (let k = 0; k < 6; k++) out.push(poly(turn(R2(0.12, -0.04, 0.64, 0.04), k * Math.PI / 3))); return out; }
    case 'spearhead': {
      const s = new THREE.Shape(); s.moveTo(0, 0.85); s.quadraticCurveTo(0.36, 0.1, 0.09, -0.2); s.lineTo(0.08, -0.62); s.lineTo(0.13, -0.8); s.lineTo(-0.13, -0.8); s.lineTo(-0.08, -0.62); s.lineTo(-0.09, -0.2); s.quadraticCurveTo(-0.36, 0.1, 0, 0.85);
      return [s, poly(R2(-0.17, -0.34, 0.17, -0.26))];
    }
    case 'ring': return [disc(0, -0.1, 0.6, 0.44), disc(0, 0.55, 0.17), poly([[-0.2, 0.4], [0.2, 0.4], [0.12, 0.5], [-0.12, 0.5]])];
    case 'bellows': {
      const s = new THREE.Shape(); for (let k = 0; k <= 40; k++) { const p = pear(k / 40 * TAU, 1.1, 0.9); s[k ? 'lineTo' : 'moveTo'](p[0] - 0.45, p[1]); }
      return [s, poly([[-0.48, -0.06], [-0.48, 0.06], [-0.86, 0.025], [-0.86, -0.025]]), poly(R2(0.62, -0.03, 0.85, 0.03))];
    }
    case 'ingot': { const t = (x, y) => poly([[x - 0.3, y], [x + 0.3, y], [x + 0.22, y + 0.26], [x - 0.22, y + 0.26]]); return [t(-0.32, -0.55), t(0.32, -0.55), t(0, -0.25), poly(R2(-0.7, -0.68, 0.7, -0.6))]; }
    case 'key': return [disc(0, 0.52, 0.28, 0.14), poly(R2(-0.055, -0.78, 0.055, 0.26)), poly(R2(0.055, -0.78, 0.3, -0.64)), poly(R2(0.055, -0.54, 0.24, -0.42)), poly(R2(-0.14, 0.18, 0.14, 0.26))];
    default: { const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = HALF + i * Math.PI / 8, rr = i % 2 ? 0.3 : 0.78; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } s.closePath(); return [s, disc(0, 0, 0.12)]; }
  }
}
/** A bronze roundel facing +Z, its back at z = 0: `field` (a shallow dish), `rim` (the moulded rim the realm lets glow), `relief` (the emblem). */
export function roundelGeo(kind, R = ARCH.R) {
  const field = [latheZ([[0, 0.075, 0, true], [R - 0.3, 0.06, 0, false], [R - 0.24, 0.0, 0, true]], 48), latheZ([[R - 0.3, 0.06], [R - 0.29, 0.1], [R - 0.26, 0.115], [R - 0.23, 0.1], [R - 0.22, 0.0]], 48)];
  const rim = latheZ([[R - 0.22, 0], [R - 0.22, 0.1], [R - 0.17, 0.16], [R - 0.1, 0.19], [R - 0.03, 0.16], [R, 0.09], [R, 0]], 64);
  const k = (R - 0.36) / 0.86, relief = emblemShapes(kind).map(s => {
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 12 });
    g.deleteAttribute('uv'); g.scale(k, k, 1); g.translate(0, 0, 0.085); return creased(g, 0.6);
  });
  return { field: merge(field), rim, relief: merge(relief) };
}

/** The floor's bronze inlay: `rings` (radii, each a double line), spokes on `angles` from r0 to r1, an eight-point star at each crossing. */
export function inlayGeo(rings, angles, r0, r1, y = 0.006) {
  const g = [], flat = geo => { geo.rotateX(-HALF); geo.translate(0, y, 0); return prep(geo); };
  for (const r of rings) for (const d of [-0.11, 0.11]) g.push(flat(new THREE.RingGeometry(r + d - 0.03, r + d + 0.03, 256)));
  for (const a of angles) {
    const sp = new THREE.PlaneGeometry(r1 - r0, 0.1); sp.rotateX(-HALF); sp.rotateY(-a); sp.translate(Math.cos(a) * (r0 + r1) / 2, y, Math.sin(a) * (r0 + r1) / 2); g.push(prep(sp));
    for (const r of rings) {
      const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const t = i * Math.PI / 8, rr = i % 2 ? 0.17 : 0.46; s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * rr, Math.sin(t) * rr); } s.closePath();
      const st = new THREE.ShapeGeometry(s); st.rotateX(-HALF); st.rotateY(-a); st.translate(Math.cos(a) * r, y + 0.002, Math.sin(a) * r); g.push(prep(st));
    }
  }
  return merge(g);
}

/** A running Greek key in gilt on a dark ground, eight keys across, for the ring entablature's frieze (one shared texture). */
export function meanderTexture() {
  const W = 512, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#2c2523'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#e0aa55'; g.lineWidth = 5; g.lineCap = 'square'; g.lineJoin = 'miter';
  g.beginPath(); g.moveTo(0, 4); g.lineTo(W, 4); g.moveTo(0, H - 4); g.lineTo(W, H - 4); g.stroke();
  const u = 64 / 9, y0 = 10;                              // a key in a nine-unit cell, drawn between the two border lines
  for (let k = 0; k < 8; k++) {
    const x = k * 64, P = (a, b) => [x + a * u, y0 + b * u];
    const pts = [P(0, 6), P(0, 0), P(6, 0), P(6, 4.5), P(2, 4.5), P(2, 2), P(4, 2), P(4, 3), P(3, 3)];
    g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.stroke();
    g.beginPath(); g.moveTo(...P(0, 6)); g.lineTo(...P(9, 6)); g.lineTo(...P(9, 0)); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/** A band for a round frieze: an open cylinder of radius r from y0 to y1, its texture repeated `n` times round (uv kept). */
export function bandGeo(r, y0, y1, n) {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, 256, 1, true); g.translate(0, (y0 + y1) / 2, 0);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * n);
  return g;
}

/** The apse: half a cylinder and the quarter-sphere over it, seen from inside.  Its mouth is the X axis; it opens to +Z. */
export function apseGeo(r, wall) {
  const prof = [];
  for (let k = 0; k <= 10; k++) { const t = k / 10 * HALF; prof.push([Math.max(1e-3, r * Math.sin(t)), wall + r * Math.cos(t), k < 3 ? 0.3 : 0, false]); }
  prof.push([r, 0, 0.5, true]);
  // the opening it stands behind is square-headed: wall up the two corners between that lintel and the arch
  const spandrel = sx => { const sh = new THREE.Shape(); sh.moveTo(sx * r, wall); sh.lineTo(sx * r, wall + r); sh.lineTo(0, wall + r); sh.absarc(0, wall, r, HALF, sx > 0 ? 0 : Math.PI, sx > 0); return prep(new THREE.ShapeGeometry(sh, 16)); };
  return merge([lathe(prof, 40, { a0: Math.PI, a1: TAU }), spandrel(-1), spandrel(1)]);
}
/** The entrance passage, seen from inside: two walls, a flat ceiling on beams and the end wall, from z0 (north, open) to z1. */
export function vestibuleGeo(w, h, z0, z1) {
  const mb = new MeshBuilder(), x = w / 2;
  mb.flat(V(-x, 0, z1), V(-x, 0, z0), V(-x, h, z0), V(-x, h, z1), [0.5, 0.5, 0, 0], 0, V(1, 0, 0));
  mb.flat(V(x, 0, z0), V(x, 0, z1), V(x, h, z1), V(x, h, z0), [0.5, 0.5, 0, 0], 0, V(-1, 0, 0));
  mb.flat(V(x, 0, z1), V(-x, 0, z1), V(-x, h, z1), V(x, h, z1), [0.5, 0.5, 0, 0], 0, V(0, 0, -1));
  mb.flat(V(-x, h, z0), V(x, h, z0), V(x, h, z1), V(-x, h, z1), [0.2, 0.2, 0.2, 0.2], 0, V(0, -1, 0));
  const geos = [fixWinding(mb.build())];
  const n = Math.max(2, Math.round((z1 - z0) / 2.6));
  for (let k = 0; k < n; k++) geos.push(place(slab(w, 0.5, 0.6, 0.04), [0, h - 0.5, z0 + (k + 0.5) * (z1 - z0) / n]));          // ceiling beams of stone
  for (const sx of [-1, 1]) geos.push(place(slab(0.3, 0.5, z1 - z0, 0.05), [sx * (x - 0.15), 0, (z0 + z1) / 2]));                 // a plain skirting course
  return merge(geos);
}
/** The mountain the hall is cut into, for the eye above: a rough table of rock level with the wall's top, out to `r1`. */
export function rockGeo(r0, r1, y) {
  const mb = new MeshBuilder();
  mb.grid(72, 12, (u, v) => {
    const i = Math.round(u * 72) % 72, j = Math.round(v * 12), a = u * TAU, r = r0 + (r1 - r0) * v * v;
    const h = j === 0 ? 0 : (hash2(i, j) - 0.4) * Math.min(1, j / 3) * (1.2 + r * 0.045);              // flat at the wall, rougher and higher farther out
    return { p: V(Math.cos(a) * r, y + h, Math.sin(a) * r), n: V(0, 1, 0), occ: 0 };
  });
  return faceted(fixWinding(mb.build()));
}

// ------------------------------------------------------------------------------------------------ shader materials
/**
 * Molten metal: an opaque, unlit, slowly flowing surface.  Two layers of the shared noise drift along `flow` (metres a second,
 * world X-Z), a skin of cooler crust floats on top.  One program serves every melt; each vessel has its own instance so its
 * brightness (uI) can flare alone.  `bias` starves the heat: 0 is a full melt, 0.5 a bed where only a few embers still glow.
 */
export function moltenMaterial(time, noiseA, { hot = 0xffc060, deep = 0xd8500c, intensity = 1.6, flow = [0, -0.2], crust = 0.6, bias = 0, scale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uNoiseA: noiseA, uHot: { value: new THREE.Color(hot) }, uDeep: { value: new THREE.Color(deep) }, uI: { value: intensity },
      uFlow: { value: new THREE.Vector2(flow[0], flow[1]) }, uCrust: { value: crust }, uBias: { value: bias }, uScale: { value: scale } },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){
        vec4 w = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        w = modelMatrix * w; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uNoiseA; uniform float uTime, uI, uCrust, uBias, uScale; uniform vec2 uFlow; uniform vec3 uHot, uDeep;
      varying vec3 vW;
      void main(){
        vec2 p = ( vW.xz + vW.y * 0.37 ) * uScale, f = uFlow * uTime * uScale;
        float a = texture2D( uNoiseA, p * 0.13 - f * 0.13 ).r;
        float b = texture2D( uNoiseA, p * 0.41 - f * 0.41 + a * 0.2 ).g;
        float c = texture2D( uNoiseA, p * 0.27 - f * 0.2 + vec2( uTime * 0.006, - uTime * 0.004 ) ).a;
        float heat = smoothstep( 0.22 + uBias, 0.78 + uBias, a * 0.55 + b * 0.55 );
        float skin = smoothstep( 0.45, 0.75, c ) * uCrust;
        vec3 col = mix( uDeep * 0.55, uHot, heat ) * ( 1.0 - 0.8 * skin ) * mix( 1.0, heat, min( 1.0, uBias * 3.0 ) );
        gl_FragColor = vec4( col * uI, 1.0 );
      }`,
    fog: false,
  });
}
/** Heat and embers rising off bright metal (Points, additive): soft discs that swell, drift and fade. */
export function riseMaterial(time, pxScale, { color = 0xff9a40, size = 0.5, height = 2.2, intensity = 0.5 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uScale: pxScale, uSize: { value: size }, uH: { value: height }, uI: { value: intensity }, uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uScale, uSize, uH; varying float vA;
      void main(){
        float life = fract( uTime * ( 0.11 + aSeed.x * 0.1 ) + aSeed.y );
        vec3 p = position; p.y += life * uH * ( 0.5 + aSeed.z );
        p.x += sin( life * 5.0 + aSeed.z * 30.0 ) * 0.08 * uH; p.z += cos( life * 4.0 + aSeed.w * 30.0 ) * 0.08 * uH;
        vA = smoothstep( 0.0, 0.15, life ) * pow( 1.0 - life, 1.6 );
        vec4 mvPosition = modelViewMatrix * vec4( p, 1.0 );
        gl_PointSize = clamp( uSize * ( 0.4 + life * 1.6 ) * ( 0.6 + aSeed.w * 0.8 ) * uScale / - mvPosition.z, 1.0, 120.0 );
        gl_Position = projectionMatrix * mvPosition; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uI; varying float vA;
      void main(){ float d = length( gl_PointCoord - 0.5 ); float a = 1.0 - smoothstep( 0.0, 0.5, d ); gl_FragColor = vec4( uColor * a * a * vA * uI, 1.0 ); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
}
/** Points for riseMaterial: `n` seeds scattered over a w x d patch at y = 0. */
export function riseGeo(n, w, d, seed = 1) {
  const rnd = mulberry32(seed), pos = new Float32Array(n * 3), sd = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) { pos.set([(rnd() - 0.5) * w, 0, (rnd() - 0.5) * d], k * 3); sd.set([rnd(), rnd(), rnd(), rnd()], k * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
  return g;
}
/**
 * A burst of sparks (Points, additive): round, soft, thrown up and out from uOrigin at uT0, slowed by the air, pulled down, dying on
 * the floor.  Fired by writing two uniforms: nothing is created when a strike lands.
 */
export function sparkMaterial(time, pxScale) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uScale: pxScale, uT0: { value: -1000 }, uOrigin: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(0xffb050) },
      uPower: { value: 1 }, uSize: { value: 0.11 }, uFloor: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uT0, uScale, uSize, uPower, uFloor; uniform vec3 uOrigin; varying float vA; varying float vK;
      void main(){
        float age = uTime - uT0, life = 0.7 + aSeed.w * 1.5, k = clamp( age / life, 0.0, 1.0 );
        float az = aSeed.x * 6.2831853, el = 0.2 + aSeed.y * 1.25;
        vec3 dir = vec3( cos( az ) * cos( el ), sin( el ), sin( az ) * cos( el ) );
        float sp = uPower * ( 1.6 + aSeed.z * 5.4 ), drag = 1.7;
        vec3 p = uOrigin + dir * sp * ( 1.0 - exp( - drag * age ) ) / drag + vec3( 0.0, - 2.4 * age * age, 0.0 );
        p.y = max( p.y, uFloor + 0.02 );
        vA = ( age >= 0.0 && age < life ) ? pow( 1.0 - k, 1.4 ) : 0.0; vK = k;
        vec4 mvPosition = modelViewMatrix * vec4( p, 1.0 );
        gl_PointSize = vA > 0.0 ? clamp( uSize * ( 0.5 + aSeed.w ) * uScale / - mvPosition.z, 1.5, 28.0 ) : 0.0;
        gl_Position = vA > 0.0 ? projectionMatrix * mvPosition : vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA; varying float vK;
      void main(){
        float d = length( gl_PointCoord - 0.5 ); float a = 1.0 - smoothstep( 0.0, 0.5, d ); a *= a;
        vec3 c = mix( vec3( 1.0, 0.96, 0.86 ), uColor, smoothstep( 0.0, 0.35, vK ) );
        gl_FragColor = vec4( c * a * vA * 2.6, 1.0 ); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
}
export function sparkGeo(n, seed = 3) {
  const rnd = mulberry32(seed), sd = new Float32Array(n * 4);
  for (let k = 0; k < n * 4; k++) sd[k] = rnd();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
  return g;
}
/**
 * Flames (Points, additive): a tongue of fire with a soft halo round it, one sprite each, flickering from the shared noise.
 * `aSeed.z` is the flame's group (0 the cressets, 1 the corona): `uI` holds one brightness per group.  A strike flares the
 * corona's flames, the nearest to `uFlareAt` most, toward `uFlareCol`.  Colours stay deep: the tone curve whitens a hot orange.
 */
export function flameMaterial(time, pxScale, noiseA, { size = 1.2, halo = 0.5 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uScale: pxScale, uNoiseA: noiseA, uSize: { value: size }, uI: { value: new THREE.Vector2(0, 0) }, uHalo: { value: halo },
      uFlare: { value: 0 }, uFlareAt: { value: new THREE.Vector3() }, uFlareCol: { value: new THREE.Color(0xffb44a) } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uScale, uSize, uFlare; uniform vec2 uI; uniform vec3 uFlareAt;
      varying float vI, vK; varying vec2 vSeed;
      void main(){
        float I = mix( uI.x, uI.y, aSeed.z );
        float k = aSeed.z * uFlare * ( 0.35 + 0.65 * smoothstep( 15.0, 5.0, distance( position, uFlareAt ) ) );
        float s = uSize * ( 0.85 + 0.3 * aSeed.w ) * ( 1.0 + 0.45 * k );
        vec4 mv = modelViewMatrix * vec4( position + vec3( 0.0, s * 0.3, 0.0 ), 1.0 );
        gl_PointSize = I > 0.0 ? clamp( s * uScale / - mv.z, 2.0, 480.0 ) : 0.0;
        gl_Position = I > 0.0 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 );
        vI = I * ( 1.0 + 1.4 * k ); vK = k; vSeed = aSeed.xy; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uNoiseA; uniform float uTime, uHalo; uniform vec3 uFlareCol; varying float vI, vK; varying vec2 vSeed;
      void main(){
        float x = gl_PointCoord.x * 2.0 - 1.0, y = 1.0 - gl_PointCoord.y;
        float fy = clamp( ( y - 0.2 ) / 0.75, 0.0, 1.0 );
        float n1 = texture2D( uNoiseA, vec2( x * 0.25 + vSeed.x, fy * 0.35 - uTime * 0.5 ) ).r;
        float n2 = texture2D( uNoiseA, vec2( x * 0.6 - vSeed.y, fy * 0.8 - uTime * 1.05 ) ).g;
        float w = mix( 0.34, 0.02, pow( fy, 0.85 ) );
        float shape = 1.0 - abs( x + ( n1 - 0.5 ) * 0.5 * fy ) / w;
        float f = clamp( shape * 1.3 + ( n2 - 0.5 ) * 1.1 - fy * 0.45, 0.0, 1.0 ) * smoothstep( 0.17, 0.24, y );
        vec3 col = mix( vec3( 0.85, 0.16, 0.02 ), vec3( 1.0, 0.42, 0.08 ), smoothstep( 0.2, 0.65, f ) );
        col = mix( col, vec3( 1.0, 0.6, 0.22 ), smoothstep( 0.85, 1.0, f ) );
        col = mix( col, uFlareCol, vK * 0.6 );
        float d = length( vec2( x, ( y - 0.32 ) * 1.25 ) ), halo = exp( - d * d * 6.0 ) * ( 1.0 - smoothstep( 0.7, 1.0, d ) ) * uHalo;
        gl_FragColor = vec4( ( col * f * f * 1.15 + mix( vec3( 0.8, 0.24, 0.05 ), uFlareCol * 0.6, vK ) * halo ) * vI, 1.0 ); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
}
/** Points for flameMaterial: one flame on each of `spots` ([{ at:[x, y, z], g, s? }]), g its group, s an optional size (0..3; a
 *  spot without one takes a random 0..1, so the flame is 0.85-1.15 of the material's size). */
export function flameGeo(spots, seed = 5) {
  const rnd = mulberry32(seed), pos = new Float32Array(spots.length * 3), sd = new Float32Array(spots.length * 4);
  spots.forEach((s, k) => { pos.set(s.at, k * 3); const r = rnd(); sd.set([rnd(), rnd(), s.g, s.s ?? r], k * 4); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
  return g;
}
/**
 * The plume over a crucible's mouth: a column of heat-light standing on the melt (a quad turned to the eye about Y, additive).
 * `uH` its height and `uI` its strength follow the level the gauge shows; nothing is drawn for an empty vessel.
 */
export function plumeMaterial(time, noiseA, { color = 0xff8a30 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uNoiseA: noiseA, uColor: { value: new THREE.Color(color) }, uI: { value: 0 }, uH: { value: 1 }, uW: { value: 2.2 } },
    vertexShader: /* glsl */`
      uniform float uH, uW; varying vec2 vUv;
      void main(){
        vUv = uv;
        vec3 c = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        vec3 toCam = normalize( vec3( cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z ) ), right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), toCam ) );
        vec3 w = c + right * position.x * uW * ( 0.75 + 0.5 * uv.y ) + vec3( 0.0, position.y * uH, 0.0 );
        gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uNoiseA; uniform float uTime, uI; uniform vec3 uColor; varying vec2 vUv;
      void main(){
        float x = vUv.x * 2.0 - 1.0, y = vUv.y;
        float n = texture2D( uNoiseA, vec2( x * 0.3 + 0.17, y * 0.45 - uTime * 0.11 ) ).r;
        float m = texture2D( uNoiseA, vec2( x * 0.8 + n * 0.4, y * 0.9 - uTime * 0.23 ) ).g;
        float xs = x + ( n - 0.5 ) * 0.35 * y;
        float a = exp( - xs * xs * 7.0 ) * pow( max( 1.0 - y, 0.0 ), 1.5 ) * smoothstep( 0.0, 0.1, y ) * ( 0.45 + 1.1 * smoothstep( 0.3, 0.8, m ) );
        vec3 col = mix( uColor, uColor * vec3( 1.0, 0.55, 0.35 ), y );
        gl_FragColor = vec4( col * a * uI, 1.0 ); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
}
/**
 * Embers adrift in the hall (Points, additive): each rises from where it was born, sways, glows and goes out, over and over,
 * moved entirely in the shader by the time uniform.  `aSeed.w` is its group (0 the hall, 1 the hearth): `uI` one brightness each.
 */
export function emberMaterial(time, pxScale, { size = 0.06, color = 0xff7a28 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uScale: pxScale, uSize: { value: size }, uI: { value: new THREE.Vector2(0, 0) }, uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uScale, uSize; uniform vec2 uI; varying float vA;
      void main(){
        float g = aSeed.w, I = mix( uI.x, uI.y, g );
        float life = fract( uTime * ( 0.03 + aSeed.x * 0.04 ) * ( 1.0 + g * 1.4 ) + aSeed.y );
        vec3 p = position;
        p.y += life * mix( 11.0, 4.5, g ) * ( 0.55 + 0.45 * aSeed.z );
        float sway = 0.3 + life * 1.4;
        p.x += sin( life * 6.0 + aSeed.z * 20.0 ) * sway; p.z += cos( life * 5.0 + aSeed.x * 20.0 ) * sway;
        vA = I * smoothstep( 0.0, 0.08, life ) * ( 1.0 - smoothstep( 0.55, 1.0, life ) ) * ( 0.55 + 0.45 * sin( uTime * ( 3.0 + aSeed.z * 5.0 ) + aSeed.y * 40.0 ) );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_PointSize = vA > 0.002 ? clamp( uSize * ( 0.6 + 0.8 * aSeed.z ) * uScale / - mv.z, 1.0, 9.0 ) : 0.0;
        gl_Position = vA > 0.002 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA;
      void main(){ float d = length( gl_PointCoord - 0.5 ); float a = 1.0 - smoothstep( 0.1, 0.5, d ); gl_FragColor = vec4( uColor * a * a * vA * 1.5, 1.0 ); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
}
/** Points for emberMaterial: `spots` [{ at:[x, y, z], r, h?, n, g }] each scatter n embers over a disc of radius r (and h metres up). */
export function emberGeo(spots, seed = 9) {
  const rnd = mulberry32(seed), n = spots.reduce((a, s) => a + s.n, 0), pos = new Float32Array(n * 3), sd = new Float32Array(n * 4);
  let k = 0;
  for (const s of spots) for (let i = 0; i < s.n; i++, k++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * s.r;
    pos.set([s.at[0] + Math.cos(a) * r, s.at[1] + rnd() * (s.h || 0), s.at[2] + Math.sin(a) * r], k * 3);
    sd.set([rnd(), rnd(), rnd(), s.g], k * 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
  return g;
}
/** A halo texture that is exactly zero at its rim (for the flare over a vessel). */
export function softDisc(N = 96) {
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, r = Math.hypot(x, y), t = clamp((r - 0.55) / 0.45, 0, 1);
    const a = Math.exp(-r * r * 4.5) * (1 - t * t * (3 - 2 * t)), k = (j * N + i) * 4;
    data[k] = data[k + 1] = data[k + 2] = 255; data[k + 3] = Math.round(clamp(a, 0, 1) * 255);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
