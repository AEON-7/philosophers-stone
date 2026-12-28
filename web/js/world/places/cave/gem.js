// THE FIVE SOLIDS AND WHAT THEY ARE MADE OF.  Geometry and shaders only: no scene, no sound, no clock of its own (solids.js moves them, web/js/breath/ gives them breath).
// Every one has a heart: its DUAL, the solid one gets by setting a corner in the middle of every face (the tetrahedron's is a tetrahedron, the cube's an octahedron, the
// dodecahedron's an icosahedron, and back again).  Three are cut from crystal, and the ray that enters is followed through them from face to face, past the heart and out again;
// two are hollow, as Pacioli had them drawn, with frames of lapis and of pearl.  Edges of gold, a pearl at every corner.
import { THREE } from '../common.js';
import { V, prep, merge } from '../dojo-lib.js';

const F = (1 + Math.sqrt(5)) / 2, cyc = (a, b) => [[0, a, b], [0, a, -b], [0, -a, b], [0, -a, -b]].flatMap(([x, y, z]) => [[x, y, z], [y, z, x], [z, x, y]]);
const T4 = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], C8 = [1, -1].flatMap(x => [1, -1].flatMap(y => [1, -1].map(z => [x, y, z]))), O6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], D20 = [...C8, ...cyc(1 / F, F)], I12 = cyc(1, F);
const CORNERS = { tetra: T4, cube: C8, octa: O6, dodeca: D20, icosa: I12 }, FACES = { tetra: T4.map(p => p.map(c => -c)), cube: O6, octa: C8, dodeca: I12.map(([x, y, z]) => [z, y, x]), icosa: D20.map(([x, y, z]) => [z, y, x]) };
const UP = { tetra: [1, 1, 1], cube: [0, 1, 0], octa: [0, 1, 0], dodeca: [0, F, 1], icosa: [0, 1, F] };                       // what looks up while it turns

/** A solid of circumradius 1: corners, faces as rings of corners (outside seen counter-clockwise), edges, the planes of its faces (which look at the corners of its dual). */
export function solid(kind) { const q = new THREE.Quaternion().setFromUnitVectors(V(...UP[kind]).normalize(), V(0, 1, 0)), turn = p => V(...p).normalize().applyQuaternion(q); return whole(kind, CORNERS[kind].map(turn), FACES[kind].map(turn)); }
/** Its dual, standing as it stands: a corner behind the middle of every face. */
export const dual = s => whole('dual of ' + s.kind, s.normals.map(n => n.clone()), s.corners.map(c => c.clone()));
function whole(kind, corners, normals) {
  let inner = 0; const faces = normals.map(n => {
    const far = Math.max(...corners.map(c => c.dot(n))), ring = corners.map((c, i) => [i, c]).filter(([, c]) => c.dot(n) > far - 1e-4); inner = far;
    const a = ring[0][1].clone().addScaledVector(n, -far).normalize(), b = n.clone().cross(a); return ring.map(([i, c]) => [Math.atan2(c.dot(b), c.dot(a)), i]).sort((p, r) => p[0] - r[0]).map(p => p[1]);
  });
  const edges = []; for (const f of faces) f.forEach((a, i) => { const b = f[(i + 1) % f.length]; if (a < b) edges.push([a, b]); });
  return { kind, corners, normals, faces, edges, inner };
}

const tri = () => { const P = [], N = []; return { put(a, b, c, n) { for (const p of [a, b, c]) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); } }, quad(a, b, c, d, n) { this.put(a, b, c, n); this.put(a, c, d, n); }, done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return prep(g); } }; };
/** The closed body, flat faces. */
export function hull(s, k = 1) { const g = tri(); s.faces.forEach((f, i) => { const p = f.map(j => s.corners[j].clone().multiplyScalar(k)); for (let j = 1; j < p.length - 1; j++) g.put(p[0], p[j], p[j + 1], s.normals[i]); }); return g.done(); }
/** The hollow body: in every face a frame with a bevelled opening (`open`: its share), `deep` thick. */
export function openHull(s, { k = 1, open = 0.62, deep = 0.10 } = {}) {
  const g = tri(); s.faces.forEach((f, i) => {
    const n = s.normals[i], mid = n.clone().multiplyScalar(s.inner * k), at = (j, share, down) => s.corners[f[j]].clone().multiplyScalar(k).sub(mid).multiplyScalar(share).add(mid).addScaledVector(n, -down);
    for (let j = 0; j < f.length; j++) {
      const h = (j + 1) % f.length, side = (a, b, c) => b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const A = at(j, 1, 0), B = at(h, 1, 0), C = at(h, open + 0.10, 0), D = at(j, open + 0.10, 0), E = at(h, open + 0.05, deep * 0.35), H = at(j, open + 0.05, deep * 0.35), L = at(h, open, deep), M = at(j, open, deep), Y = at(h, 1 - deep, deep), X = at(j, 1 - deep, deep);
      g.quad(A, B, C, D, n); g.quad(D, C, E, H, side(D, C, E)); g.quad(H, E, L, M, side(H, E, L)); g.quad(M, L, Y, X, n.clone().negate());
    }
  }); return g.done();
}
/** The thin gold line round every opening of the hollow bodies. */
export function rims(s, { k = 1, open = 0.62, deep = 0.10, w = 0.016 } = {}) {
  const g = tri(); s.faces.forEach((f, i) => { const n = s.normals[i], mid = n.clone().multiplyScalar(s.inner * k), at = (j, share, up) => s.corners[f[j]].clone().multiplyScalar(k).sub(mid).multiplyScalar(share).add(mid).addScaledVector(n, up);
    for (let j = 0; j < f.length; j++) { const h = (j + 1) % f.length, o = open + 0.105; g.quad(at(j, o + w * 2, 0.0), at(h, o + w * 2, 0.0), at(h, o + w, w * 0.8), at(j, o + w, w * 0.8), n); g.quad(at(j, o + w, w * 0.8), at(h, o + w, w * 0.8), at(h, o - w * 0.6, 0), at(j, o - w * 0.6, 0), n); } }); return g.done();
}
/** Edges as bars, round enough to hold a light; k: at what share of the corners. */
export function bars(s, r, sides = 8, k = 1) { return merge(s.edges.map(([a, b]) => { const p = s.corners[a].clone().multiplyScalar(k), q = s.corners[b].clone().multiplyScalar(k), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), sides, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); return prep(g); })); }
/** A bead at every corner. */
export function beads(s, r, seg = 12, k = 1) { return merge(s.corners.map(c => { const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.66 | 0)); g.translate(c.x * k, c.y * k, c.z * k); return prep(g); })); }

// ---- the crystal.  Everything is reckoned in the solid's own space, so that what lies in it turns with it
const GLSL = /* glsl */`
uniform int uN, uM; uniform vec3 uFace[20], uHeart[20]; uniform float uR, uHr, uLight, uHit, uT, uKind, uGain, uHeld; uniform vec3 uTint, uGlow, uSun; uniform mat3 uRot; uniform sampler2D uNoiseA;
varying vec3 vL, vE, vN;
// the dawn outside, as the crystal sees it: the dark top of the sky, the band of light where the sun comes up, the cloud below
vec3 dawn( vec3 d ){
  float up = d.y, s = max( dot( d, uSun ), 0.0 ), az = 0.5 + 0.5 * dot( normalize( d.xz + vec2( 1e-4 ) ), normalize( uSun.xz ) );
  vec3 c = mix( vec3( 0.10, 0.13, 0.30 ), vec3( 0.012, 0.022, 0.10 ), smoothstep( 0.0, 0.75, up ) );
  c += vec3( 0.85, 0.40, 0.20 ) * exp( -abs( up - 0.02 ) * 6.5 ) * ( 0.10 + 0.90 * az * az * az );
  c = mix( c, vec3( 0.13, 0.10, 0.19 ) + vec3( 0.30, 0.15, 0.10 ) * az * az, smoothstep( 0.02, -0.12, up ) );
  return c + vec3( 1.0, 0.70, 0.40 ) * ( pow( s, 24.0 ) * 0.55 + pow( s, 500.0 ) * 5.0 );
}
float through( vec3 ro, vec3 rd, out vec3 n, out float edge ){
  float t = 1e5; edge = 1e5; n = -rd;
  for ( int i = 0; i < 20; i++ ) { if ( i >= uN ) break; float d = dot( uFace[i], rd ); if ( d > 1e-4 ) { float x = ( uR - dot( uFace[i], ro ) ) / d; if ( x < t ) { edge = t; t = x; n = uFace[i]; } else edge = min( edge, x ); } }
  edge -= t; return max( t, 0.0 );
}
// the dual in the middle: how long the ray is in it, and which face it met first
float heart( vec3 ro, vec3 rd, float most, out vec3 n, out float rim ){
  float a = 0.0, b = most, a2 = 0.0; n = rd; rim = 1.0;
  for ( int i = 0; i < 20; i++ ) { if ( i >= uM ) break; float f = uHr - dot( uHeart[i], ro ), d = dot( uHeart[i], rd ); if ( abs( d ) < 1e-5 ) { if ( f < 0.0 ) return 0.0; } else { float x = f / d; if ( d < 0.0 ) { if ( x > a ) { a2 = a; a = x; n = uHeart[i]; } else a2 = max( a2, x ); } else b = min( b, x ); } }
  rim = a - a2; return max( b - a, 0.0 );
}
vec3 gem( vec3 p, vec3 v, vec3 n ){
  float f = 0.045 + 0.955 * pow( 1.0 - clamp( -dot( v, n ), 0.0, 1.0 ), 5.0 ); vec3 col = dawn( uRot * reflect( v, n ) ) * f * 1.6, thr = ( 1.0 - f ) * mix( vec3( 1.0 ), uTint, 0.7 ), ro = p, rd = refract( v, n, 0.69 );
  for ( int k = 0; k < BOUNCES; k++ ) {
    vec3 m, hn; float edge, rim, t = through( ro, rd, m, edge ), h = heart( ro, rd, t, hn, rim );
    if ( h > 0.0 ) { float fac = 0.35 + 0.65 * abs( dot( hn, rd ) ), line = 1.0 - smoothstep( 0.0, 0.05, rim ); col += thr * uGlow * uLight * ( ( 1.0 - exp( -h * 2.6 ) ) * fac * 1.5 + line * 0.55 ); thr *= exp( -h * 1.4 ); }
    // light held in the stone, thickest where the ray passes the middle; each has its element's own movement in it
    float c = clamp( -dot( ro, rd ), 0.0, t ); vec3 q = ro + rd * c; float near = exp( -dot( q, q ) * 7.0 );
    vec2 w = uKind < 0.5 ? vec2( q.x * 0.55 + q.z * 0.35, q.y * 0.33 - uT * 0.055 ) : uKind < 1.5 ? vec2( q.x * 0.30 + uT * 0.012, q.y * 0.30 + q.z * 0.2 ) : vec2( q.x * 0.42 + uT * 0.010, q.z * 0.42 + q.y * 0.15 - uT * 0.008 );
    vec3 hot = uKind < 0.5 ? mix( uGlow, vec3( 1.0, 0.70, 0.22 ), near * near ) : uGlow; float z = texture2D( uNoiseA, w ).r, y = texture2D( uNoiseA, w * 1.9 + 0.37 ).g, tex = uKind < 0.5 ? pow( smoothstep( 0.34, 0.80, z * 0.7 + y * 0.5 ), 1.6 ) * 1.6 : uKind < 1.5 ? 0.55 + 0.5 * z : pow( clamp( 1.0 - abs( z + y - 1.0 ) * 2.6, 0.0, 1.0 ), 2.0 ) + 0.35;
    col += thr * hot * ( 0.10 + uLight ) * near * tex * min( t, 1.2 ) * uHeld;
    thr *= exp( -( 1.0 - uTint ) * t * 1.15 );
    col += thr * vec3( 1.0, 0.72, 0.34 ) * ( 1.0 - smoothstep( 0.0, 0.045, edge ) ) * ( 0.16 + 0.5 * uLight );                    // the gold edges of the far side, seen through the stone
    vec3 o = refract( rd, -m, 1.45 ); float g = 1.0; if ( dot( o, o ) > 0.0 ) { g = 0.045 + 0.955 * pow( 1.0 - clamp( dot( o, m ), 0.0, 1.0 ), 5.0 ); col += thr * ( 1.0 - g ) * dawn( uRot * o ); }
    thr *= g; if ( max( thr.r, max( thr.g, thr.b ) ) < 0.025 ) return col * uGain + uGlow * uHit * ( 0.10 + 0.55 * pow( 1.0 - clamp( -dot( v, n ), 0.0, 1.0 ), 2.0 ) );      // nothing worth following is left
    ro += rd * t; rd = reflect( rd, m ); ro -= m * 1e-3;
  }
  col += thr * dawn( uRot * rd ) * 0.6;
  return col * uGain + uGlow * uHit * ( 0.10 + 0.55 * pow( 1.0 - clamp( -dot( v, n ), 0.0, 1.0 ), 2.0 ) );
}`;
const planes = list => { const a = list.map(n => n.clone()); while (a.length < 20) a.push(V(0, 1, 0)); return a; };
/** The crystal of a solid.  of: solid(); k: the size of its geometry; heart: the heart's size; kind: 0 fire, 1 air, 2 water; bounces: how far the ray is followed. */
export function crystal(M, of, { k = 1, heart = 0.42, kind = 1, tint, glow, sun, gain = 1, held = 0.42, bounces = 3 }) {
  const u = { uN: { value: of.normals.length }, uM: { value: of.corners.length }, uFace: { value: planes(of.normals) }, uHeart: { value: planes(of.corners) }, uR: { value: of.inner * k }, uHr: { value: of.inner * heart }, uLight: { value: 0.5 }, uHit: { value: 0 }, uT: { value: 0 }, uKind: { value: kind }, uGain: { value: gain }, uHeld: { value: held },
    uTint: { value: new THREE.Color(...tint) }, uGlow: { value: new THREE.Color(...glow) }, uSun: { value: sun.clone() }, uRot: { value: new THREE.Matrix3() }, uNoiseA: { value: M.noise.A } };
  const m = new THREE.ShaderMaterial({ defines: { BOUNCES: bounces }, uniforms: u, vertexShader: 'varying vec3 vL, vE, vN; void main(){ vL = position; vN = normal; vE = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: GLSL + 'void main(){ gl_FragColor = vec4( min( gem( vL, normalize( vL - vE ), normalize( vN ) ), vec3( 6.0 ) ), 1.0 ); }' }); m.name = 'crystal'; return m;
}

/** A stone of the place for a thing that moves: the stones take their grain from where they stand in the world, and it would swim over a thing that turns; here it is taken from the thing.
 *  parts: { value: [Matrix4…] }  many things in one mesh, drawn at one stroke: the attribute `part` says which of them moves a corner. */
export function carried(S, name, opts, parts = null) {
  const m = S.get(name, opts), before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), was = key(); m.customProgramCacheKey = () => (parts ? 'carried' + parts.value.length + '-' : 'carried-') + was;
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r); const old = 'w = triW( N, 6.0 ), P = vWPos, Q = vWPos;'; if (!sh.fragmentShader.includes(old)) { console.warn('carried: the stones are written another way now; ' + name + ' keeps its grain in the world'); return; }
    if (parts) { sh.uniforms.uPart = parts; sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float part; uniform mat4 uPart[${parts.value.length}];`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize( mat3( uPart[ int( part + 0.5 ) ] ) * objectNormal );').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = ( uPart[ int( part + 0.5 ) ] * vec4( transformed, 1.0 ) ).xyz;'); }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwnP, vOwnN;').replace('#include <project_vertex>', '#include <project_vertex>\nvOwnP = position; vOwnN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwnP, vOwnN;').replace(old, 'w = triW( normalize( vOwnN ), 6.0 ), P = vOwnP, Q = vOwnP;');
  };
  return m;
}
