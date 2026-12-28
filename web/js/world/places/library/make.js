// Small helpers of this place: geometry collected by stone and region and merged into few meshes, straight and round mouldings, caps for cut ends.
import { THREE } from '../common.js';
import { MeshBuilder, prep, merge, lathe, sweepLine, fixWinding } from '../../../core/geo.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const UP = new THREE.Vector3(0, 1, 0);
export const at = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), Array.isArray(s) ? V(...s) : V(s, s, s));

/** Everything that stands still: add(geometry, material, region) and one mesh per material and region at the end. */
export function bins(parent, { shadows = false } = {}) {
  const map = new Map();
  return {
    add(geo, mat, region = '', o = {}) { if (!geo) return; const k = mat.uuid + region + (o.cast === false ? '-' : ''); let b = map.get(k); if (!b) map.set(k, b = { mat, region, list: [], o }); b.list.push(geo); },
    flush() { const out = []; for (const b of map.values()) { const book = b.list[0].attributes.aBook; const g = book ? joinBooks(b.list) : merge(b.list), m = new THREE.Mesh(g, b.mat); m.name = b.region + ' ' + b.mat.name; m.castShadow = shadows && b.o.cast !== false; m.receiveShadow = shadows; m.matrixAutoUpdate = false; parent.add(m); out.push(m); } map.clear(); return out; },
    many(geo, mat, list, colors, o = {}) { if (!list.length) return null; const im = new THREE.InstancedMesh(geo.attributes.aBook ? geo : prep(geo), mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); if (colors) colors.forEach((c, i) => im.setColorAt(i, c)); im.castShadow = shadows && o.cast !== false; im.receiveShadow = shadows; if (o.whole) im.frustumCulled = false; else im.computeBoundingSphere(); im.name = o.name || 'many ' + mat.name; parent.add(im); return im; },
  };
}
function joinBooks(list) {
  if (list.length === 1) return list[0]; const out = new THREE.BufferGeometry(); let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index.count; }
  const ix = new Uint32Array(m); let v0 = 0, i0 = 0; const at = {}; for (const [k, s] of [['position', 3], ['normal', 3], ['aBook', 3]]) at[k] = new Float32Array(n * s);
  for (const g of list) { for (const k in at) at[k].set(g.attributes[k].array, v0 * 3); const a = g.index.array; for (let i = 0; i < a.length; i++) ix[i0 + i] = a[i] + v0; v0 += g.attributes.position.count; i0 += a.length; g.dispose(); }
  for (const k in at) out.setAttribute(k, new THREE.BufferAttribute(at[k], 3)); out.setIndex(new THREE.BufferAttribute(ix, 1)); return out;
}

/** The cut end of a round moulding: the outline [[r, y], ...] closed as a flat face in the half plane at angle a, looking toward +angle (dir 1) or -angle (-1). */
export function capAt(outline, a, dir) {
  const p = outline.map(q => new THREE.Vector2(q[0], q[1])), tri = THREE.ShapeUtils.triangulateShape(THREE.ShapeUtils.isClockWise(p) ? p.reverse() : p, []), mb = new MeshBuilder(), c = Math.cos(a), s = Math.sin(a), n = [-s * dir, 0, c * dir];
  for (const q of p) mb.v(q.x * c, q.y, q.x * s, ...n, 0.1); for (const t of tri) mb.tri(...t); return fixWinding(mb.build());
}
/** A round moulding from a0 to a1 with closed ends. */
export const arcOf = (outline, a0, a1, segs, ends = true) => { const g = [lathe(outline, Math.max(1, segs), { a0, a1 })]; if (ends) g.push(capAt(outline, a0, -1), capAt(outline, a1, 1)); return merge(g); };
/** A straight moulding: outline [[out, y], ...] run from the point A to the point B ([x, z]); `out` is the way it faces ([x, z], unit). */
export function runOf(outline, A, B, out, o) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), g = sweepLine(outline, L, o); g.rotateY(Math.atan2(out[0], out[1])); g.translate((A[0] + B[0]) / 2, 0, (A[1] + B[1]) / 2); return g;
}
/** A flat ring sector whose ends are cut parallel to the ways (half width w): the floor of a terrace. */
export function terraceFloor(r0, r1, y, a, b, w, segs, rows = 4) {
  const mb = new MeshBuilder(), g = r => w ? Math.asin(w / r) : 0;
  mb.grid(segs, rows, (u, v) => { const r = r0 + (r1 - r0) * v, lo = a + g(r), hi = b - g(r), t = lo + (hi - lo) * u; return { p: V(Math.cos(t) * r, y, Math.sin(t) * r), n: V(0, 1, 0), occ: v > 0.99 ? 0.35 : 0 }; }); return fixWinding(mb.build());
}
export const flatRing = (r0, r1, y, segs = 160) => prep((r0 ? new THREE.RingGeometry(r0, r1, segs, 1) : new THREE.CircleGeometry(r1, segs)).rotateX(-Math.PI / 2).translate(0, y, 0));
/** Which piece is drawn first.  three.js sorts what is solid by its material, not by its distance, and here a few large meshes lie one behind the other:
 *  so the near things come first and the sky last, and nothing is painted that something else then covers.  rules: [[order, pattern of names], ...]; the rest is 0. */
export function drawOrder(root, rules) { root.traverse(o => { if (!o.isMesh || !o.material || o.material.transparent) return; const n = (o.name || o.parent?.name || '') + ' ' + (o.material.name || ''); for (const [k, re] of rules) if (re.test(n)) { o.renderOrder = k; break; } }); }
/** The same lamps for the lowest quality: summed once in the world's own axes and laid on as soft light, with a share for metal, instead of a full reflection
 *  for every one of them.  `glsl` is what lampLight() takes. */
export const softLamps = glsl => `
      #undef lamp
      #undef beam
      vec3 nW = inverseTransformDirection( geometryNormal, viewMatrix ), sumL = vec3( 0.0 );
      #define lamp( at, col, reach ) { vec3 dv = ( at ) - P; float d2 = dot( dv, dv ), k2 = d2 / ( ( reach ) * ( reach ) ), fo = clamp( 1.0 - k2 * k2, 0.0, 1.0 ); sumL += ( col ) * ( fo * fo * max( dot( nW, dv ), 0.0 ) / ( max( d2, 0.05 ) * sqrt( d2 + 1e-4 ) ) ); }
      #define beam( toward, col ) { sumL += ( col ) * max( dot( nW, normalize( toward ) ), 0.0 ); }
      ${glsl}
      reflectedLight.directDiffuse += sumL * RECIPROCAL_PI * ( material.diffuseContribution + 0.55 * material.specularColorBlended );`;
/** Stone or metal for the lowest quality: one colour, and the shade in its corners. */
export function plainStone(color, roughness, metalness = 0, name = 'plain') {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); m.name = name; m.customProgramCacheKey = () => 'library-plain';
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOcc; varying float vShade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = 1.0 - clamp( aOcc.x, 0.0, 1.0 ) * 0.85;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vShade; reflectedLight.indirectSpecular *= vShade; reflectedLight.directDiffuse *= mix( 1.0, vShade, 0.55 );');
  }; return m;
}
