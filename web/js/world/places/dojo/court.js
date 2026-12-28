// What both halves of the Dojo share: the stuffs it is made of, the lanterns and their light, the raked garden with its eight stones, the
// lantern road, the walls.  The garden's half walks through it; the hall's half sees it from the threshold, in fewer triangles.
import { THREE } from '../common.js';
import { box } from '../../../core/geo.js';
import { toroGeometry, wallGeometry } from '../../warroom-parts.js';
import { V, M4, smooth, makeNoise, patched, snowy, mulberry32, prep, merge, place, TAU } from '../dojo-lib.js';
import { mergeVertices } from '../../../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { leafMaterial } from './leaves.js';

export const HALL = [0, 0, -18];                        // the middle of the hall
export const GRAVEL = { x: 32, z0: -6, z1: 40, y: 0.06 }, ROAD = { x: 2.1, y: 0.16, z0: -4.4, z1: 61 };
export const STONES = [[10, 5, 1.5], [-10, 2, 1.7], [-21, -2, 1.3], [21, 1, 1.35], [-12, 16, 1.25], [12, 20, 1.15], [-23, 14, 1.6], [23, 15, 1.25]];
const PAIRS = { x: 3.25, z: 57.7, step: 5.8, n: 11, gap: 2 };                  // the pairs of the road, from the forecourt to the steps; the gate stands where the third would

export function stuffs(engine, M, { inside = false } = {}) {
  const wood = (c, o = {}) => M.get('bark', { color: c, roughness: 0.6, scale: 0.6, bump: 0.35, ...o });
  const m = {
    timber: wood(0x6b4a30), dark: wood(0x3a2618), under: wood(0x4a3120, { side: 'double' }), bark: snowy(M, 'bark', { color: 0x4a3a30, roughness: 0.9, scale: 1.4, bump: 0.8 }, 0.86, 0.50), edge: wood(0x55402f, { scale: 2 }), trunk: M.get('bark', { color: 0x5a4034, scale: 1.2 }),
    plaster: M.get('alabaster', { color: 0xc9bfae, roughness: 0.9, scale: 0.9, bump: 0.3 }), paper: M.get('alabaster', { color: 0xffb870, glow: inside ? 0.05 : 0.34, roughness: 0.95 }),
    back: M.get('alabaster', { color: 0xffac5c, glow: 0.17, roughness: 0.95 }), skin: M.get('alabaster', { color: 0x9c7c54, roughness: 0.7, scale: 1.6 }),
    stone: snowy(M, 'travertine', { color: 0x77767c, roughness: 0.9, scale: 1.6 }, 0.5), slab: snowy(M, 'travertine', { color: 0x6f6f78, roughness: 0.75, scale: 1.8 }, 0.40), lantern: snowy(M, 'travertine', { color: 0x7a7678, roughness: 0.9, scale: 2.4 }, 0.92, 0.62),
    lamp: M.get('alabaster', { color: 0xff8a3a, glow: 1.15, roughness: 0.95 }), flame: M.get('alabaster', { color: 0xffa24a, glow: 2.2, roughness: 0.9 }), floor: M.get('nero', { color: 0x1c0f09, roughness: 0.13, mirror: inside }), gold: M.get('gold'), moss: snowy(M, 'grass', { color: 0x1e2a1a, scale: 0.9 }, 0.44, 0.6), moss2: snowy(M, 'grass', { color: 0x3c5030, scale: 1.6 }, 0.40, 0.6),
    lane: snowy(M, 'grass', { color: 0x57503c, scale: 1.3 }, 0.60, 0.6), cane: M.get('bark', { color: 0x7d6a3e, roughness: 0.55, scale: 1.3, bump: 0.2 }), cloth: M.get('velvet', { color: 0x27325c }), sand: M.get('grass', { color: 0x6a5a44, scale: 2 }), lapis: M.get('lapis', { color: 0x2a48b8, roughness: 0.12 }), figure: M.get('alabaster', { color: 0x8a86a0, roughness: 0.85 }), cushion: M.get('velvet', { color: 0x26306a }),
  };
  m.snow = m.stone; return m;
}

/** Everything that burns, as arithmetic (common.js lampLight; the needles run the same lines).  extra: [x, y, z, strength, reach][] */
export function lampLines(lamps, { extra = [], more = '', room = '', inside = 'false' } = {}) {
  const f = v => (+v).toFixed(3), P = PAIRS, C = 'vec3( 1.0, 0.300, 0.053 )';
  return { pars: 'uniform vec3 uFire;', uniforms: { uFire: lamps }, glsl: /* glsl */`
    if ( ${inside} ) { ${room} } else {
    { float k = clamp( floor( ( ${f(P.z)} - P.z ) / ${f(P.step)} + 0.5 ), 0.0, ${f(P.n - 1)} ), z = ${f(P.z)} - k * ${f(P.step)}, j = clamp( k + ( P.z < z ? 1.0 : -1.0 ), 0.0, ${f(P.n - 1)} ), x = P.x < 0.0 ? ${f(-P.x)} : ${f(P.x)};
      if ( abs( k - ${f(P.gap)} ) > 0.5 ) { lamp( vec3( x, 1.47, z ), ${C} * 4.4 * uFire.x, 8.6 ) }
      if ( j != k && abs( j - ${f(P.gap)} ) > 0.5 ) { lamp( vec3( x, 1.47, ${f(P.z)} - j * ${f(P.step)} ), ${C} * 4.4 * uFire.x, 8.6 ) } }
    ${extra.map(([x, y, z, k, r]) => `lamp( vec3( ${f(x)}, ${f(y)}, ${f(z)} ), ${C} * ${f(k)} * uFire.x, ${f(r)} )`).join('\n    ')}
    ${more} }` };
}
/** The light that falls out of the hall's open front onto the veranda and the gravel, with the shadows of its posts and its floor. */
export const SPILL = /* glsl */`
    if ( P.z > -9.8 ) { vec3 s = vec3( 0.0, 3.15, -18.0 ), dv = P - s; vec2 a = s.xy + dv.xy * ( 8.0 / dv.z ), b = s.xy + dv.xy * ( 12.2 / max( dv.z, 12.2 ) ); float d = length( dv ), w = 0.03 + 0.004 * d;
      float m = smoothstep( 7.55 + w, 7.55 - w, abs( a.x ) ) * smoothstep( 5.2 + w, 5.2 - w, a.y ) * smoothstep( 1.20, 1.20 + 2.0 * w, a.y ) * mix( 1.0, smoothstep( 0.22 - w, 0.22 + w, abs( abs( a.x ) - 2.6 ) ), 0.9 );
      if ( dv.z > 12.2 ) m *= smoothstep( 1.17, 1.17 + 2.0 * w, b.y ) * smoothstep( 4.3 + w, 4.3 - w, b.y ) * mix( 1.0, smoothstep( 0.14 - w, 0.14 + w, abs( abs( b.x ) - 2.6 ) ), 0.75 );
      if ( m > 0.0 ) { beam( normalize( - dv ), vec3( 1.0, 0.456, 0.138 ) * 78.0 * uFire.y * m * pow( d, -1.15 ) ) } }`;

/** A garden stone: a boulder split along a few planes, then weathered (dojo-lib's, with a choice of fineness). */
export function boulder(r, seed, tall, detail) {
  const N = makeNoise(seed + 300), q = mulberry32(seed), ico = new THREE.IcosahedronGeometry(1, detail); ico.deleteAttribute('normal'); ico.deleteAttribute('uv'); const g = prep(mergeVertices(ico, 1e-4)), p = g.attributes.position, cut = [], v = V();
  for (let k = 0; k < 9; k++) { const a = q() * TAU, y = -0.15 + q() * 1.0; cut.push([V(Math.cos(a) * Math.sqrt(Math.max(0, 1 - y * y)), y, Math.sin(a) * Math.sqrt(Math.max(0, 1 - y * y))).normalize(), 0.62 + 0.26 * q()]); }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cut) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * 0.9); } const k = 1 + 0.16 * N.fbm(v.x * 1.7, v.y * 1.7, v.z * 1.7, 5) + 0.05 * Math.abs(N.fbm(v.x * 6, v.y * 3, v.z * 6, 3)); p.setXYZ(i, v.x * k * r * 1.1, v.y * k * r * tall + r * 0.22, v.z * k * r); }
  g.computeVertexNormals(); const o = g.attributes.aOcc; for (let i = 0; i < p.count; i++) o.setX(i, 0.6 * Math.max(0, 1 - p.getY(i) / (0.4 * r))); return g;
}

/** Gravel, stones, road and lanterns, into `parent`.  Returns where the lanterns stand: [x, z, height]. */
export function rakedCourt(K, M, mats, parent, { q = 2, walk = null, lanterns = [] } = {}) {
  const cs = STONES.map(([x, z, r]) => V(x, z, r * 1.25)), gravel = patched(M, 'travertine', { color: 0x95939a, scale: 7, roughness: 1, bump: 1.4 }, 'rake', /* glsl */`
    { vec2 q = vWPos.xz; float dm = 1e5; vec2 cd = vec2( 1.0, 0.0 ); for ( int i = 0; i < 8; i++ ){ vec2 dv = q - uRk[i].xy; float l2 = dot( dv, dv ); if ( l2 > 30.0 ) continue; float l = sqrt( l2 ), dd = l - uRk[i].z * ( 1.0 + 0.10 * sin( atan( dv.y, dv.x ) * 2.0 + float( i ) ) ); if ( dd < dm ) { dm = dd; cd = dv / max( l, 1e-3 ); } }
      float lam = 0.30, rg = 1.0 - smoothstep( 1.62, 1.78, dm ), wob = texture( uNoiseA, q * 0.02 ).r * 0.25, co = mix( q.x / lam + wob, dm / lam, rg ); vec2 gd = mix( vec2( 1.0, 0.0 ), cd, rg );
      float aa = 1.0 - smoothstep( 0.25, 0.7, fwidth( co ) * ( 1.0 - smoothstep( 0.0, 0.05, abs( rg - 0.5 ) * -1.0 + 0.45 ) ) ), k = smoothstep( 0.0, 0.2, dm ), s = sin( co * 6.2831853 ), c = cos( co * 6.2831853 );
      ${q ? `float near = 1.0 - smoothstep( 6.0, 16.0, distance( cameraPosition, vWPos ) ); vec2 gr = texture( uNoiseN, q * 9.0 ).rg * 2.0 - 1.0; grad += vec3( gr.x, 0.0, gr.y ) * 0.7 * near;` : 'float near = 0.0;'}
      grad += vec3( gd.x, 0.0, gd.y ) * c * 1.1 * k * aa; bump = max( bump, 0.5 ); diffuseColor.rgb *= ( 1.0 + ( s * 0.16 - 0.05 ) * k * aa )${q ? ' * mix( 1.0, 0.72 + 0.56 * texture( uNoiseA, q * 7.0 ).g, near )' : ''}; cav = max( cav, ( 0.5 - 0.5 * s ) * 0.35 * k * aa ); }`, { uRk: { value: cs } }, 'uniform vec3 uRk[8];');
  parent.add(K.mesh(prep(new THREE.PlaneGeometry(64, 46, 1, 1).rotateX(-Math.PI / 2).translate(0, GRAVEL.y, 17)), gravel, { cast: false, name: 'gravel' }));
  const rock = [], moss = []; STONES.forEach(([x, z, r], i) => { rock.push(place(boulder(r, 40 + i, [1.5, 1.0, 0.75, 1.25, 0.7, 0.8, 1.15, 0.9][i], [6, 12, 18][q]), [x, 0, z], i)); moss.push(place(boulder(r * 1.3, 90 + i, 0.22, [4, 6, 9][q]), [x, -0.16 * r, z], i * 2)); walk?.post({ x, z, r: r * 1.46 }); });
  parent.add(K.mesh(merge(rock), mats.stone, { name: 'eight-stones' }), K.mesh(merge(moss), mats.moss2, { name: 'eight-mosses' }));
  // edge of the garden: long stones
  { const g = [], r = mulberry32(3); for (const s of [-1, 1]) { for (let z = -6; z < 40; z += 2.2) g.push(place(box(0.5, 0.22 + 0.06 * r(), 2.12, { occBottom: 0.4 }), [s * 32.1 + (r() - 0.5) * 0.08, 0, z + 1.1])); for (let x = -32; x < 32; x += 2.2) if (Math.abs(x + 1.1) > 3) g.push(place(box(2.12, 0.22 + 0.06 * r(), 0.5, { occBottom: 0.4 }), [x + 1.1, 0, 17 + s * 23.2])); } parent.add(K.mesh(merge(g), mats.stone, { name: 'edge' })); }
  // the road: big worn slabs with dark joints of moss
  { const g = [], r = mulberry32(8), y = ROAD.y - 0.165; for (let z = -4.6 + 1.75; z < ROAD.z1; z += 1.75) { const c = r() * 0.9 - 0.45; g.push(place(box(2.0 + c, 0.15 + 0.03 * r(), 1.62, { occBottom: 0.3 }), [-1.05 + c / 2 - 0.02, y, z]), place(box(2.0 - c, 0.15 + 0.03 * r(), 1.62, { occBottom: 0.3 }), [1.05 + c / 2 + 0.02, y, z])); }
    parent.add(K.mesh(merge(g), mats.slab, { name: 'road' }), K.mesh(place(box(4.6, 0.08, 65.5), [0, 0, 28.9]), mats.moss, { cast: false, name: 'road-bed' })); }
  const all = []; for (let k = 0; k < PAIRS.n; k++) if (k !== PAIRS.gap) for (const s of [-1, 1]) all.push([s * PAIRS.x, PAIRS.z - k * PAIRS.step, 1.9]); all.push(...lanterns);
  toros(mats, parent, all, 0.08); if (walk) for (const [x, z, h] of all) walk.post({ x, z, r: 0.2 * h }); return all;
}
/** Stone lanterns, in one draw call and one more for their flames. */
export function toros(mats, parent, list, y = 0) {
  const t = toroGeometry(2.0), st = list.map(([x, z, h, yy], i) => M4([x, yy ?? y, z], [0, i * 0.7, 0], h / 2.0)), im = (g, m, cast) => { const o = new THREE.InstancedMesh(g, m, st.length); st.forEach((x, i) => o.setMatrixAt(i, x)); o.castShadow = o.receiveShadow = cast; o.computeBoundingSphere(); return o; };
  const a = im(t.stone, mats.lantern, true), b = im(t.glow, mats.flame, false); a.name = 'lanterns'; b.name = 'flames'; parent.add(a, b);
}
/** The walls of white plaster under their little roofs: [[length, x, z, turn], ...]. */
export function walls(K, mats, parent, walk, list) {
  const G = { stone: [], plaster: [], timber: [], tile: [] }; for (const [len, x, z, ry] of list) { const w = wallGeometry(len, { height: 3.0 }); for (const k of Object.keys(G)) G[k].push(place(w[k], [x, 0, z], ry)); const c = Math.cos(ry) * len / 2, s = Math.sin(ry) * len / 2; walk?.wall([x - c, z + s], [x + c, z - s], { t: 0.66 }); }
  parent.add(K.mesh(merge(G.stone), mats.stone, { name: 'wall-foot' }), K.mesh(merge(G.plaster), mats.plaster, { name: 'wall' }), K.mesh(merge(G.timber), mats.dark, { name: 'wall-posts' }), K.mesh(merge(G.tile), mats.bark, { name: 'wall-roof' }));
}
export const needles = (M, lines) => leafMaterial(M, { color: 0x2f4a2a, scale: 1.4, snow: 0.56, lo: 0.62, sway: 0.035, up: 0x3a4a86, upK: 1.0, ...lines });
/** Snow so fine that it only glitters: a few flakes that never seem to land. */
export function flakes(M, { n = 420, box: [w, h, d], at = [0, 0, 0], size = 0.016 }) {
  const r = mulberry32(5), p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set([r() * w, r() * h, r() * d], i * 3); s.set([r(), r()], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); const u = { uT: M.uniforms.uTime, uB: { value: V(w, h, d) }, uA: { value: V(...at) }, uPx: { value: 500 }, uS: { value: size } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: u, vertexShader: 'attribute vec2 aS; uniform float uT, uPx, uS; uniform vec3 uB, uA; varying float vA; void main(){ vec3 q = position; q.y -= uT * ( 0.10 + 0.12 * aS.x ); q.x += sin( uT * 0.3 + aS.y * 40.0 ) * 0.7 + uT * 0.09; q.z += cos( uT * 0.23 + aS.x * 30.0 ) * 0.6; q = mod( q, uB ) + uA; vec4 v = viewMatrix * vec4( q, 1.0 ); gl_Position = projectionMatrix * v; float z = uS * ( 0.6 + aS.y ) * uPx * projectionMatrix[1][1] / - v.z; gl_PointSize = clamp( z, 1.0, 9.0 ); vA = min( 1.0, z ) * ( 0.25 + 0.75 * pow( 0.5 + 0.5 * sin( uT * ( 0.7 + aS.x ) + aS.y * 50.0 ), 4.0 ) ) * smoothstep( 0.5, 2.0, - v.z ); }', fragmentShader: 'varying float vA; void main(){ float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( 0.62, 0.70, 0.95, vA * 0.75 * smoothstep( 1.0, 0.2, r ) ); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 7; o.userData.soft = true; o.name = 'flakes'; o.onBeforeRender = rr => { const t = rr.getRenderTarget(); if (t) u.uPx.value = t.height * 0.5; m.uniformsNeedUpdate = true; }; return o;
}
void smooth;
