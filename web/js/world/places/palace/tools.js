// The small tools both halves of the palace are built with: setting a mesh down, joining what stands still, one lath or leaf many times over.
import { THREE } from '../common.js';
import { V, clamp, STARS_GLSL, PIERCED_LAMP, MeshBuilder, mulberry32, prep, merge, place, box, fixWinding, trim } from '../palace-parts.js';

export const M = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));

/** { mesh, many } that put things into `root`. */
export function hands(S, root) {
  const mat_ = m => typeof m === 'string' ? S.get(m) : m;
  const mesh = (geo, mat, { cast = true, receive = true, parent = root, m, soft, noAir, noBeam } = {}) => { const o = new THREE.Mesh(prep(geo), mat_(mat)); if (m) o.applyMatrix4(m); o.castShadow = cast; o.receiveShadow = receive; if (soft) o.userData.soft = true; if (noAir) o.userData.noAir = true; if (noBeam) o.userData.noBeam = true; parent.add(o); o.updateMatrixWorld(true); return o; };
  const many = (geo, mat, list, { cast = true, parent = root, soft, noAir } = {}) => { const im = new THREE.InstancedMesh(prep(geo), mat_(mat), list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); if (soft) im.userData.soft = true; if (noAir) im.userData.noAir = true; parent.add(im); return im; };
  return { mesh, many };
}

/** Everything under `root` that stands still, is solid and shares a stone becomes one mesh.  Silk, instances, lamps (their skin knows its own middle) and what has `keep` stay. */
export function bake(root) {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), sets = new Map(), gone = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.keep || o.children.length || Array.isArray(o.material) || !o.material.isMeshStandardMaterial || o.material.transparent || o.material.name === 'lantern' || !o.geometry.attributes.aOcc) return;
    const u = o.userData, k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, !!u.soft, !!u.noAir, !!u.noBeam, !!u.noLamps].join(); let s = sets.get(k); if (!s) sets.set(k, s = { like: o, list: [] }); s.list.push(o);
  });
  for (const { like, list } of sets.values()) {
    if (list.length < 2) continue;
    const geos = list.map(o => { const g = o.geometry.clone().applyMatrix4(back.clone().multiply(o.matrixWorld)); if (o.matrixWorld.determinant() < 0) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 2]; i[k + 2] = t; } } return g; });
    const m = new THREE.Mesh(merge(geos), like.material); m.castShadow = like.castShadow; m.receiveShadow = like.receiveShadow; m.renderOrder = like.renderOrder; Object.assign(m.userData, like.userData); root.add(m); gone.push(...list);
  }
  const g = new Set(gone.map(o => o.geometry)); gone.forEach(o => o.removeFromParent()); g.forEach(x => x.dispose()); root.updateMatrixWorld(true);
}

/** One geometry set down many times and joined: for leaves and petals, thousands of them, quickly.  c (optional): keeps every nth, `grow` larger. */
export function scatter(geo, mats, { every = 1, grow = 1 } = {}) {
  const p = geo.attributes.position.array, n = geo.attributes.normal.array, ix = geo.index.array, vc = p.length / 3, list = every === 1 ? mats : mats.filter((_, i) => i % every === 0), N = list.length, P = new Float32Array(N * vc * 3), Q = new Float32Array(N * vc * 3), O = new Float32Array(N * vc * 2), I = new Uint32Array(N * ix.length);
  list.forEach((m, k) => { const e = m.elements, b = k * vc, w = (k * 0.6180339) % 1;
    for (let i = 0; i < vc; i++) { const x = p[i * 3] * grow, y = p[i * 3 + 1] * grow, z = p[i * 3 + 2] * grow, a = n[i * 3], c = n[i * 3 + 1], d = n[i * 3 + 2], j = (b + i) * 3; P[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const u = e[0] * a + e[4] * c + e[8] * d, v = e[1] * a + e[5] * c + e[9] * d, q = e[2] * a + e[6] * c + e[10] * d, l = Math.hypot(u, v, q) || 1; Q[j] = u / l; Q[j + 1] = v / l; Q[j + 2] = q / l; O[(b + i) * 2 + 1] = w; }
    for (let i = 0; i < ix.length; i++) I[k * ix.length + i] = ix[i] + b; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('aOcc', new THREE.BufferAttribute(O, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}

/** starLamp of celina-parts.js, asked only where its light arrives: most points of a room lie out of reach of most lamps, or face away. */
const STAR_NEAR = `
  #ifdef SILK
    #define FACES( d ) true // silk also shines from behind
    #define wide( toward, col ) beam( toward, col )
  #else
    #define FACES( d ) ( dot( geometryNormal, ( viewMatrix * vec4( d, 0.0 ) ).xyz ) > 0.0 )
    // a broad, soft light (a glow off a whole wall, not a lamp): on stone it only brightens; on gold it must also shine
    #define wide( toward, col ) { if ( metalnessFactor > 0.5 ) beam( toward, col ) else reflectedLight.directDiffuse += max( 0.0, dot( geometryNormal, normalize( ( viewMatrix * vec4( toward, 0.0 ) ).xyz ) ) ) * ( col ) * BRDF_Lambert( material.diffuseColor ); }
  #endif
  #define starNear( at, col, reach, turn ) { vec3 dw = ( at ) - P; if ( dot( dw, dw ) < ( reach ) * ( reach ) * 0.92 && FACES( dw ) ) starLamp( at, col, reach, turn ) }`;
const PLAIN_STARS = `
  // the stars of a pierced lamp only where they are large, near it; beyond, and on silk, the same light without the pattern
  #undef starNear
  #ifdef SILK
    #define starNear( at, col, reach, turn ) lamp( at, ( col ) * 0.62, reach )
  #else
    #define starNear( at, col, reach, turn ) { vec3 dw = ( at ) - P; float w2 = dot( dw, dw ); if ( w2 < ( reach ) * ( reach ) * 0.92 && FACES( dw ) ) { float hol = 0.55; if ( w2 < 12.0 ) { vec3 dn = - dw / sqrt( w2 ); hol = pierced( vec2( ( atan( dn.z, dn.x ) + turn ) / 6.2831853 * 14.0, asin( clamp( dn.y, -1.0, 1.0 ) ) * 14.0 / 6.2831853 ), 0.05 ); hol = mix( hol, 0.4, smoothstep( 0.72, 0.95, abs( dn.y ) ) ); hol = mix( hol, 0.55, smoothstep( 6.0, 12.0, w2 ) ); } lamp( at, ( col ) * ( 0.05 + 1.9 * hol * hol ), reach ) } }
  #endif`;
/** The lighter lamp (plain 1: her room; 2: low tier, with PLAIN_STARS): a lamp on stone and gold in a handful of steps (one highlight, no second bounce between the grains), instead of three's full reckoning. */
const PLAIN_LAMP = `
  #ifndef SILK
    void RE_Direct_Plain( const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial mt, inout ReflectedLight rl ) {
      float nl = dot( gn, L.direction ); if ( nl <= 0.0 ) return; vec3 h = normalize( L.direction + gv ), irr = nl * L.color; float nh = saturate( dot( gn, h ) ), lh = saturate( dot( L.direction, h ) ), a = mt.roughness * mt.roughness, a2 = a * a, d = nh * nh * ( a2 - 1.0 ) + 1.00001;
      rl.directDiffuse += irr * BRDF_Lambert( mt.diffuseColor ); rl.directSpecular += irr * mt.specularColorBlended * ( RECIPROCAL_PI * a2 / ( d * d * max( 0.1, lh * lh ) * ( a * 4.0 + 2.0 ) ) ); }
    #undef RE_Direct
    #define RE_Direct RE_Direct_Plain
  #endif`;
/** The pattern functions the pierced lamps need, in every stone under `root` that does not have them yet.  Call it once, right after lampLight. */
export function teachPattern(root, plain = 0, seen = new Set()) {
  root.traverse(o => { for (const m of [].concat(o.material || [])) { if (!m.isMeshStandardMaterial || seen.has(m) || m.userData.taught) continue; seen.add(m); m.userData.taught = true;            // once for good: a stone that stands in two groups would not compile otherwise
      const b = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { b.call(m, sh, r); if (!sh.fragmentShader.includes('float pierced(')) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + STARS_GLSL); sh.fragmentShader = sh.fragmentShader.replace('void main() {', PIERCED_LAMP + STAR_NEAR + '\nvoid main() {'); if (plain) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + PLAIN_LAMP); if (plain > 1) sh.fragmentShader = sh.fragmentShader.replace('\nvoid main() {', PLAIN_STARS + '\nvoid main() {'); }; } });
}
/** The lamps of the table as uniforms. */
export const lampUniforms = t => Object.fromEntries(Object.entries(t).map(([k, [c, s]]) => [k, { value: new THREE.Color(c).multiplyScalar(s) }]));

/** One small niche of the honeycomb, as in celina-parts.js, in any fineness: nu, nv the shell, N the edge.  -> { shell, rim } */
export function nicheOf(nu, nv, N, rimProfile) {
  const mb = new MeshBuilder(), half = v => 0.455 * (v < 0.36 ? 1 : Math.pow(Math.max(0, Math.cos((v - 0.36) / 0.60 * Math.PI / 2)), 0.72)), top = 0.96, P = (u, v) => { const f = u * Math.PI, a = half(v * top), d = 0.94 * (v < 0.3 ? 1 : Math.pow(Math.max(0, 1 - Math.pow((v - 0.3) / 0.7, 2)), 0.6)); return V(Math.cos(f) * a, v * top, -Math.sin(f) * d); };
  const e = 2e-3; mb.grid(nu, nv, (u, v) => { const uu = clamp(u, e, 1 - e), vv = clamp(v, e, 1 - e), n = P(uu + e, vv).sub(P(uu - e, vv)).cross(P(uu, vv + e).sub(P(uu, vv - e))); if (n.lengthSq() < 1e-16) n.set(0, -1, 1); n.normalize(); if (n.z < 0 && Math.abs(n.z) > 0.02 || (Math.abs(n.z) <= 0.02 && n.x * (u < 0.5 ? 1 : -1) > 0)) n.negate(); return { p: P(u, v), n, occ: 0.62 * Math.sin(u * Math.PI) * (0.55 + 0.45 * v) }; });
  const f = V(0, 0, 1), L = []; for (let i = 0; i <= N; i++) { const v = (N < 8 ? 1 - Math.pow(1 - i / N, 1.6) : i / N) * top; L.push([half(v), v]); }
  for (let i = 0; i < N; i++) for (const s of [1, -1]) { const [a, y] = L[i], [b, Y] = L[i + 1]; mb.flat(V(s * a, y, 0), V(s * 0.5, y, 0), V(s * 0.5, Y, 0), V(s * b, Y, 0), [0, 0, 0, 0], 0, f); }
  mb.flat(V(-0.5, top, 0), V(0.5, top, 0), V(0.5, 1, 0), V(-0.5, 1, 0), [0, 0, 0, 0], 0, f);
  const line = [...L.map(([a, y]) => [a, y]), ...L.slice(0, -1).reverse().map(([a, y]) => [-a, y])];
  return { shell: fixWinding(mb.build()), rim: trim(line, rimProfile || [[-0.012, 0.0], [-0.012, 0.03], [0.03, 0.03], [0.03, 0.0]], 0.005) };
}
export const FLAT_RIM = [[-0.014, 0.022], [0.034, 0.022]];

/** A cushion with fewer triangles than the one of celina-parts.js, the same shape. */
export function pillow(w = 0.7, h = 0.24, d = 0.5, seed = 1, nu = 24, nv = 14) {
  const g = prep(new THREE.SphereGeometry(1, nu, nv)), p = g.attributes.position, r = mulberry32(Math.round(seed * 97)), ph = r() * 6, sg = (x, k) => Math.sign(x) * Math.pow(Math.abs(x), k);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), X = sg(x, 0.62), Z = sg(z, 0.62), c = Math.abs(X * Z), edge = Math.pow(Math.max(Math.abs(X), Math.abs(Z)), 6), cr = 0.035 * Math.sin(X * 9 + ph) * edge + 0.03 * Math.sin(Z * 8 + ph * 2) * edge; p.setXYZ(i, X * w / 2 * (1 + 0.10 * c), y * h / 2 * (1 - 0.55 * edge) * (1 + cr * 6), Z * d / 2 * (1 + 0.10 * c)); }
  g.computeVertexNormals(); { const n = g.attributes.normal, at = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e4)).join(); const a = at.get(k) || at.set(k, [0, 0, 0, []]).get(k); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); a[3].push(i); } for (const a of at.values()) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); } }      // the seam of the sphere is not a seam of the cloth
  return g;
}

/** A divan against a wall: a tiled plinth, a mattress, a roll at each end, cushions along the back.  Its back at z = 0, looking to +z, `len` long. */
export function divan({ mesh, m, len = 2.6, deep = 0.82, tile, wood, cloth, colours, gold, seed = 1 }) {
  const at = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, s, rx, rz)), r = mulberry32(seed);
  mesh(place(box(len, 0.24, deep), [0, 0, deep / 2]), tile, { m }); mesh(place(box(len + 0.06, 0.05, deep + 0.05), [0, 0.24, deep / 2]), wood, { m }); mesh(place(box(len + 0.07, 0.014, 0.014), [0, 0.262, deep + 0.03]), gold, { m });
  const g = prep(new THREE.BoxGeometry(len - 0.06, 0.17, deep - 0.05, 20, 3, 8)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (len - 0.06) * 2, y = p.getY(i) / 0.17 * 2, z = p.getZ(i) / (deep - 0.05) * 2, k = Math.pow(Math.max(Math.abs(x), Math.abs(z)), 10) * Math.abs(y); p.setY(i, p.getY(i) * (1 - 0.35 * k) + (y > 0 ? 0.008 * Math.sin(x * 14 + z * 3) : 0)); p.setX(i, p.getX(i) * (1 - 0.012 * y * y)); } g.computeVertexNormals(); mesh(g, cloth, { m: at(0, 0.375, deep / 2) });
  const n = Math.max(2, Math.round(len / 0.72)); for (let i = 0; i < n; i++) mesh(pillow(0.62, 0.22, 0.52, seed + i * 3), colours[i % colours.length], { m: at(-len / 2 + (i + 0.5) * len / n, 0.70, 0.17 + 0.03 * r(), (r() - 0.5) * 0.16, 1, 1.22 + 0.08 * r()) });
  for (const s of [-1, 1]) mesh(prep(new THREE.CapsuleGeometry(0.10, deep - 0.34, 5, 14)), colours[(s + 3) % colours.length], { m: at(s * (len / 2 - 0.13), 0.555, deep / 2, 0, 1, Math.PI / 2) });
}

/** The gold star of a coffer seen only from the front: a plate with one bevel, 1 in radius, standing on z = 0. */
export function starShallow(points = 8, inner = 0.42) {
  const mb = new MeshBuilder(), n = points * 2, at = (i, k, z) => { const a = i / points * Math.PI, r = i % 2 ? inner : 1; return V(Math.cos(a) * (r * k + (k > 1 ? 0.03 : -0.02)), Math.sin(a) * (r * k + (k > 1 ? 0.03 : -0.02)), z); };
  for (let i = 0; i < n; i++) { const A = at(i, 1.05, 0), B = at(i + 1, 1.05, 0), C = at(i + 1, 0.96, 0.19), D = at(i, 0.96, 0.19), m = A.clone().add(B).multiplyScalar(0.5); m.z = 0; const e = B.clone().sub(A); mb.flat(A, B, C, D, [0.2, 0.2, 0, 0], 0, V(e.y, -e.x, 0.3)); }
  const c = mb.v(0, 0, 0.21, 0, 0, 1), rim = []; for (let i = 0; i < n; i++) { const p = at(i, 0.96, 0.19); rim.push(mb.v(p.x, p.y, p.z, 0, 0, 1)); } for (let i = 0; i < n; i++) mb.tri(c, rim[i], rim[(i + 1) % n]);
  return mb.build();
}

/** Large shells (floors, walls, vaults) are drawn after the small things before them, so that hidden stone is never lit.  Opaque things only: the picture stays the same. */
export function shellsLast(root, size = 5) {
  const b = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse(o => { if (!o.isMesh || o.renderOrder || [].concat(o.material).some(m => m.transparent)) return; if (o.isInstancedMesh) o.computeBoundingBox(); else o.geometry.computeBoundingBox(); b.copy(o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox).applyMatrix4(o.matrixWorld).getSize(v); const d = [v.x, v.y, v.z].sort((a, c) => c - a); if (d[1] > size) o.renderOrder = o.material.name && /wall/.test(o.material.name) ? 2 : 1; });
}
