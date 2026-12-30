// WHAT THE FOUR WORLDS ARE MADE OF (wing "vistas"): one sky with its own horizon, one air, one stone, one kind of leaf, water that falls, mist, lamps,
// birds.  Every world is lit by its own few numbers and NOT by the stage: no light, no shadow map, no fog of the scene; so it looks the same behind a
// gallery, a bed or a banquet, and costs no more than what one sees of it.  The palace's lamps never fall on it.
// Own metres of a world: 0, 0, 0 the middle of the outer edge it is seen from, +z OUT into the world, +y up, +x to the LEFT of whoever looks out.
import { THREE, own } from '../common.js';
import { mulberry32, merge, prep, place, TAU } from '../../../core/geo.js';
import { V, lerp, smooth, makeNoise, paintLeaves, forestTree, palm, clump, Leafy, TILE } from '../terraces-lib.js';
export { THREE, own, V, lerp, smooth, makeNoise, mulberry32, merge, prep, place, TAU, forestTree, palm, clump, Leafy, TILE };

export const at = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
const lin = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

export const STARNET = /* glsl */`
// a net of eight-pointed stars; 1 in the open star, 0 on the strap
float starNet( vec2 q, float w ){ vec2 g = abs( fract( q ) - 0.5 ); float s = min( max( g.x, g.y ), ( g.x + g.y ) * 0.7071 ), k = 1.0 - smoothstep( 0.27 - w, 0.27 + w, s ); vec2 h = 0.5 - g; float c = min( max( h.x, h.y ), ( h.x + h.y ) * 0.7071 ); return max( k, 0.8 * ( 1.0 - smoothstep( 0.13 - w, 0.13 + w, c ) ) ); }
float horseshoe( vec2 p, float a, float h ){ float r = length( p - vec2( 0.0, h ) ) - a * 1.12, b = max( abs( p.x ) - a, max( p.y - h, - p.y ) ); return min( r, b ); }`;

// ------------------------------------------------------------------ the air and the sky, the same words for both
const AIR = /* glsl */`
uniform vec3 uKeyD, uKeyC, uSkyC, uGroC, uLow, uGlow, uSunD; uniform vec4 uAir; uniform float uTime; uniform sampler2D uNoiseA;
vec3 horizonAt( vec2 h ){ float s = clamp( dot( normalize( h + 1e-5 ), normalize( uSunD.xz + 1e-5 ) ) * 0.5 + 0.5, 0.0, 1.0 ); float a = s * s; a *= a; return uLow + uGlow * ( 0.06 + 0.94 * a * a ); }
float airK( vec3 e, vec3 p ){ vec3 v = p - e; float L = length( v ), k = uAir.y, h0 = max( e.y - uAir.z, 0.0 ), q = clamp( k * v.y, -30.0, 30.0 ), g = uAir.x * L * exp( - k * h0 ) * ( abs( q ) > 1e-3 ? ( 1.0 - exp( - q ) ) / q : 1.0 ); return 1.0 - exp( - max( g, 0.0 ) - uAir.w * L ); }
// what lies in the air between: the horizon's own colour, and down in the deep, where the last light does not come, only the cool part of it
vec3 airOn( vec3 c, vec3 e, vec3 p ){ vec3 v = p - e, h = horizonAt( v.xz ); float k = clamp( 1.0 + 5.0 * v.y / max( length( v ), 1e-3 ), 0.0, 1.0 ); return mix( c, mix( uLow * 0.62, h, k * k ), airK( e, p ) ); }`;
const SKY = /* glsl */`
uniform vec3 uZen, uMid, uGalN, uPlanet, uRingN, uPlanetC, uCloudC; uniform vec4 uStar, uSkyK; uniform vec2 uPR;
float h31( vec3 p ){ p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 h33( vec3 p ){ p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
vec3 starsOf( vec3 d, float sc, float thr, float size, float px ){ vec3 p = d * sc, id = floor( p ), o = h33( id ); float r = h31( id + 7.7 ); if ( r < thr ) return vec3( 0.0 );
  float dist = length( fract( p ) - ( 0.25 + 0.5 * o ) ), m = ( r - thr ) / ( 1.0 - thr ), w = max( px * sc * 0.62, 0.014 ) * size; m = m * m * m; w *= 0.75 + 0.9 * m;
  return mix( vec3( 0.68, 0.80, 1.0 ), vec3( 1.0, 0.80, 0.58 ), smoothstep( 0.35, 1.0, o.z ) ) * exp( - dist * dist / ( w * w ) ) * ( 0.30 + 2.2 * m ) * ( 0.8 + 0.2 * sin( uTime * ( 1.0 + 3.0 * o.x ) + o.y * 40.0 ) ); }
/** The sky toward d (own metres).  px: how large a point of the picture is; full: 0 in water that ripples, 1 in the sky itself. */
vec3 skyAt( vec3 d, float px, float full ){
  float h = max( d.y, 0.0 ); vec3 lo = horizonAt( d.xz ), c = mix( lo, uMid, smoothstep( 0.0, uSkyK.x, h ) ); c = mix( c, uZen, smoothstep( uSkyK.x * 0.45, uSkyK.y, h ) );
  float vis = smoothstep( uStar.y, uStar.z, h ), body = 0.0; vec3 ringed = vec3( 0.0 );
  float g = dot( d, uGalN ), band = exp( - g * g * 22.0 ); vec3 t = normalize( cross( uGalN, vec3( 0.3, 0.1, 0.9 ) ) ), b = cross( uGalN, t ); vec3 tu = normalize( vec3( 0.0, 1.0, 0.0 ) - uGalN * uGalN.y + t * 1e-4 );      // the angle along the band is counted from its highest point, so that the seam lies under the horizon
  vec2 gq = vec2( ( atan( dot( d, cross( uGalN, tu ) ), dot( d, tu ) + 1e-5 ) + atan( dot( tu, b ), dot( tu, t ) + 1e-5 ) ) * 0.95, g * 1.3 );
  float gn = texture2D( uNoiseA, gq * 0.45 ).r * 0.7 + texture2D( uNoiseA, gq * 1.1 + 0.3 ).r * 0.3, dust = smoothstep( 0.40, 0.66, texture2D( uNoiseA, gq * vec2( 0.5, 1.1 ) + 0.61 ).r ) * exp( - g * g * 130.0 );
  vec3 gal = mix( vec3( 0.34, 0.42, 0.86 ), vec3( 0.98, 0.72, 0.60 ), smoothstep( 0.25, 1.0, band * gn * 1.5 ) ) * band * smoothstep( 0.24, 0.78, gn ) * ( 1.0 - 0.82 * dust ) * uStar.w;
  vec3 st = starsOf( d, 80.0, 0.9945, 1.15, px ) * 1.4; if ( full > 0.5 ) st += starsOf( d, 170.0, 0.9915, 0.9, px ) * 0.8 + starsOf( d, 300.0, 0.985 - 0.05 * band, 0.8, px ) * ( 0.22 + 0.40 * band );
  #ifdef PLANET
  { vec3 tx = normalize( cross( uPlanet, vec3( 0.0, 1.0, 0.0 ) ) ), ty = cross( tx, uPlanet ); float fwd = step( 0.0, dot( d, uPlanet ) ); vec2 q = vec2( dot( d, tx ), dot( d, ty ) ) / uPR.x; float r2 = dot( q, q ), e = max( px / uPR.x * 1.6, 1e-3 );
    body = ( 1.0 - smoothstep( 1.0 - e, 1.0 + e, r2 ) ) * fwd; vec3 n = vec3( q, sqrt( max( 0.0, 1.0 - r2 ) ) ), L = normalize( vec3( dot( uKeyD, tx ), dot( uKeyD, ty ) + 0.1, 0.35 ) ), R = normalize( uRingN );
    float lat = dot( n, R ), bn = texture2D( uNoiseA, vec2( 0.31 + 0.02 * n.x, lat * 0.55 ) ).r * 0.65 + texture2D( uNoiseA, vec2( 0.7 + 0.04 * n.x, lat * 1.9 ) ).g * 0.35, lit = smoothstep( -0.15, 0.7, dot( n, L ) );
    ringed = body * uPlanetC * ( 0.55 + 0.9 * smoothstep( 0.30, 0.70, bn ) ) * ( lit + 0.03 );
    if ( uPR.y > 0.5 ) { float pz = - ( q.x * R.x + q.y * R.y ) / R.z, rr = length( vec3( q, pz ) ); float dens = smoothstep( 1.34, 1.40, rr ) * ( 1.0 - smoothstep( 2.28, 2.33, rr ) ) * ( 1.0 - 0.8 * smoothstep( 1.86, 1.89, rr ) * ( 1.0 - smoothstep( 1.95, 1.98, rr ) ) ) * ( 0.45 + 0.8 * texture2D( uNoiseA, vec2( rr * 0.75, 0.2 ) ).r ) * fwd * mix( 1.0 - body, 1.0, step( 0.0, pz ) ); ringed = mix( ringed, ringed * 0.4, dens * 0.7 ) + dens * vec3( 1.0, 0.88, 0.76 ) * uPlanetC * 0.55; body = max( body, dens * 0.8 ); }
    vec2 far = vec2( dot( d, tx ), dot( d, ty ) ); c += uPlanetC * 0.05 * exp( - dot( far, far ) / ( uPR.x * uPR.x * 5.0 ) ) * fwd; }
  #endif
  c += ( st * 1.5 * uStar.x + gal * 0.30 ) * vis * ( 1.0 - body ) + ringed * smoothstep( -0.02, 0.10, d.y );
  vec2 q = d.xz / ( h + 0.10 ) * 0.055; float n = texture2D( uNoiseA, q * vec2( 1.1, 3.1 ) + 0.13 + uTime * 0.0002 ).r * 0.6 + texture2D( uNoiseA, q * vec2( 3.3, 9.7 ) + 0.4 ).g * 0.4, cl = smoothstep( 0.48, 0.78, n ) * smoothstep( 0.005, 0.05, h ) * smoothstep( uSkyK.w, 0.10, h ) * uSkyK.z;
  c = mix( c, uCloudC + lo * 0.5, cl * 0.8 ); return mix( c, lo, smoothstep( 0.05, 0.0, d.y ) );
}`;

/** The room a world is made in.  hour: { zenith, mid, low, glow (sRGB hex, or [hex, strength]), sun: [x, y, z] where the last light lies, key: [direction, hex, strength], sky, ground: [hex, strength] the light from above and below,
 *  air: [density, fall-off, foot, haze per metre], stars: [k, from, to, galaxy], bands: [mid until, zenith from, clouds, clouds until], galaxy: normal, planet: { dir, r, color, k, ring: normal or null }, cloud } */
export function createWorld({ engine, st, q, lite, round = !lite }, hour) {
  const C = c => Array.isArray(c) ? lin(...c) : lin(c ?? 0), p = hour.planet, group = new THREE.Group(), parts = [], M = st.S;
  const air = { uKeyD: { value: V(...hour.key[0]).normalize() }, uKeyC: { value: lin(hour.key[1], hour.key[2]) }, uSkyC: { value: C(hour.sky) }, uGroC: { value: C(hour.ground) }, uLow: { value: C(hour.low) }, uGlow: { value: C(hour.glow) }, uSunD: { value: V(...hour.sun).normalize() }, uAir: { value: new THREE.Vector4(...hour.air) }, uTime: M.uniforms.uTime, uNoiseA: M.uniforms.uNoiseA };
  const sky = { uZen: { value: C(hour.zenith) }, uMid: { value: C(hour.mid) }, uGalN: { value: V(...(hour.galaxy || [0.7, 0.35, 0.6])).normalize() }, uStar: { value: new THREE.Vector4(...hour.stars) }, uSkyK: { value: new THREE.Vector4(...hour.bands) }, uCloudC: { value: C(hour.cloud) },
    uPlanet: { value: p ? V(...p.dir).normalize() : V(0, 1, 0) }, uRingN: { value: p?.ring ? V(...p.ring) : V(0, 0, 1) }, uPlanetC: { value: p ? lin(p.color, p.k ?? 1) : lin(0) }, uPR: { value: new THREE.Vector2(p?.r ?? 0.1, p?.ring ? 1 : 0) } };
  const low = lite || q === 0, W = { engine, st, M, q, lite, round, low, group, parts, air, sky, planet: !!p, add(o, order = 0) { o.userData.soft = o.userData.noAir = o.userData.noAO = true; o.renderOrder = order; group.add(o); return o; } };
  return W;
}
/** The sky itself.  Behind a window of the house (lite) all of it that lies before the edge and a little behind, where it melts into the sky of the house; round a terrace one walks on (round), all of it. */
export function skyDome(W, { extra = '', uniforms = {} } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, defines: W.planet ? { PLANET: '' } : {}, uniforms: { ...W.air, ...W.sky, ...uniforms },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = ( projectionMatrix * vec4( mat3( viewMatrix ) * mat3( modelMatrix ) * position, 1.0 ) ).xyww; }',
    fragmentShader: AIR + SKY + `varying vec3 vD; void main(){ vec3 d = normalize( vD ); float px = length( fwidth( d ) ); vec3 c = skyAt( d, px, 1.0 ); ${extra} gl_FragColor = vec4( c, ${W.round ? '1.0' : 'smoothstep( -0.34, -0.10, d.z )'} );\n#include <tonemapping_fragment>\n}` });
  const g = new THREE.SphereGeometry(50, W.low ? 32 : 48, W.low ? 20 : 32, 0, TAU), o = new THREE.Mesh(g, m); o.frustumCulled = false; o.name = 'vista-sky'; return W.add(o, -60);
}

// ------------------------------------------------------------------ stone, sand, plaster: whatever stands still
const VERT = pars => /* glsl */`attribute vec2 aOcc; varying vec3 vP, vN, vE, vL; varying vec2 vO; varying float vS; uniform float uTime; ${pars}
void main(){ vO = aOcc; vS = 0.0; vec3 p = position, n = normal, l = position;
  #ifdef USE_INSTANCING
    vec3 sc = vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) ); l = position * sc; vS = fract( dot( instanceMatrix[3].xyz, vec3( 0.1731, 0.0917, 0.2313 ) ) );
    #ifdef MOVE
      MOVE
    #endif
    p = ( instanceMatrix * vec4( p, 1.0 ) ).xyz; n = normalize( mat3( instanceMatrix ) * ( n / max( sc * sc, 1e-6 ) ) );
  #endif
  vL = l; vP = p; vN = n; vec4 w = modelMatrix * vec4( p, 1.0 ); vE = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ); gl_Position = projectionMatrix * viewMatrix * w; }`;
/** body: glsl that sets  c (its colour), e (what it shines of itself), n (its face), occ (0 open to the sky, 1 closed), sh (0 in the shade of the key light, 1 in it), sp (a gleam)
 *  from  vP the point, vL the point in metres of the thing itself (instances), vO the two baked numbers, vS a number of its own (instances), d the distance, T( vec2 ) the noise. */
export function stone(W, body, { pars = '', move = '', vpars = '', uniforms = {}, side = THREE.FrontSide, defines = {}, transparent = false, ...o } = {}) {
  return new THREE.ShaderMaterial({ side, fog: false, transparent, defines: { ...(move ? { MOVE: move.replace(/\s*\n\s*/g, ' ') } : {}), ...defines }, uniforms: { ...W.air, ...uniforms }, vertexShader: VERT(vpars), ...o,
    fragmentShader: AIR + `varying vec3 vP, vN, vE, vL; varying vec2 vO; varying float vS;\n#define T( q ) texture2D( uNoiseA, q )\nfloat h1( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }\n${pars}
    void main(){ vec3 n = normalize( vN ), c = vec3( 0.5 ), e = vec3( 0.0 ), v = vE - vP; float d = length( v ), occ = vO.x, sh = 1.0, sp = 0.0, al = 1.0; v /= max( d, 1e-4 );
      ${body}
      float nl = max( dot( n, uKeyD ), 0.0 ) * sh; vec3 L = uKeyC * nl + mix( uGroC, uSkyC, n.y * 0.5 + 0.5 ) * ( 1.0 - 0.88 * occ ); c = c * L + e; if ( sp > 0.0 ) { float hh = max( dot( n, normalize( uKeyD + v ) ), 0.0 ); hh *= hh; hh *= hh; hh *= hh; c += uKeyC * sp * hh * hh * sh; }
      gl_FragColor = vec4( airOn( c, vE, vP ), al );\n#include <tonemapping_fragment>\n}` });
}
export const mesh = (W, geo, mat, order = 0) => { const o = new THREE.Mesh(geo, mat); return W.add(o, order); };
export const many = (W, geo, mat, list, order = 0, dyn = false) => { const o = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => o.setMatrixAt(i, m)); if (dyn) { o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; } else o.computeBoundingSphere(); return W.add(o, order); };

/** A net of points f(u, v) -> [x, y, z], nu x nv, with faces turned toward `toward` ( +1 / -1 ).  baked(i, j, P, N) -> [occ, second] */
export function net(nu, nv, f, { flip = false, baked = null } = {}) {
  const P = new Float32Array((nu + 1) * (nv + 1) * 3), O = new Float32Array((nu + 1) * (nv + 1) * 2), I = new Uint32Array(nu * nv * 6); let k = 0, w = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); P[k++] = p[0]; P[k++] = p[1]; P[k++] = p[2]; if (p[3] !== undefined) O[(k / 3 - 1) * 2] = p[3]; if (p[4] !== undefined) O[(k / 3 - 1) * 2 + 1] = p[4]; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1; const l = flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d]; for (const x of l) I[w++] = x; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aOcc', new THREE.BufferAttribute(O, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals();
  if (baked) { const N = g.attributes.normal.array; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = j * (nu + 1) + i, r = baked(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], N[a * 3], N[a * 3 + 1], N[a * 3 + 2]); O[a * 2] = r[0]; O[a * 2 + 1] = r[1]; } }
  return g;
}
/** The two baked numbers of a whole geometry: [occlusion, second] from a point. */
export const tint = (geo, a, b) => { const g = prep(geo), o = g.attributes.aOcc, p = g.attributes.position; for (let i = 0; i < p.count; i++) { o.setX(i, typeof a === 'function' ? a(p.getX(i), p.getY(i), p.getZ(i)) : a); o.setY(i, typeof b === 'function' ? b(p.getX(i), p.getY(i), p.getZ(i)) : b); } return g; };

// ------------------------------------------------------------------ leaves
/** The one leaf material of a world: cards of the painted leaves, lit as if they lay on balls, darker below and within, a little of the last light through them. */
export function leaves(W, { color = [1, 1, 1], through = 0.5, sheen = 0.5 } = {}) {
  const tex = own(paintLeaves(W.engine));
  const soft = W.engine.tier.msaa > 0;                                                              // the edge of a leaf is a share of the point it covers, and far crowns are closed: a cut edge sparkles when one walks
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, alphaToCoverage: soft, uniforms: { ...W.air, uMap: { value: tex }, uTint: { value: new THREE.Vector3(...color) }, uLeaf: { value: new THREE.Vector2(through, sheen) } },
    vertexShader: /* glsl */`attribute float aO; varying vec3 vP, vN, vE, vT; varying vec2 vU; varying float vA; uniform float uTime;
      void main(){ vU = uv; vA = aO; vec4 p = vec4( position, 1.0 ); vec3 n = normal; float s = 0.5; vT = vec3( 1.0 );
        #ifdef USE_INSTANCING
          s = fract( dot( instanceMatrix[3].xyz, vec3( 0.1731, 0.0917, 0.2313 ) ) ); p = instanceMatrix * p; n = normalize( mat3( instanceMatrix ) * n );
        #endif
        p.x += 0.05 * sin( uTime * 0.9 + position.y * 0.8 + s * 40.0 ) * smoothstep( 0.0, 8.0, position.y ); vT = mix( vec3( 0.62, 0.86, 0.66 ), vec3( 1.28, 1.10, 0.62 ), s ) * ( 0.72 + 0.56 * fract( s * 7.3 ) ); vP = p.xyz; vN = n; vE = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ); gl_Position = projectionMatrix * viewMatrix * modelMatrix * p; }`,
    fragmentShader: AIR + /* glsl */`uniform sampler2D uMap; uniform vec3 uTint; uniform vec2 uLeaf; varying vec3 vP, vN, vE, vT; varying vec2 vU; varying float vA;
      void main(){ vec4 t = texture2D( uMap, vU ); vec2 fu = fwidth( vU ) * vec2( textureSize( uMap, 0 ) ); float far = smoothstep( 2.0, 8.0, max( fu.x, fu.y ) ), cutA = mix( 0.38, 0.20, far ), cov = ${soft ? 'clamp( ( t.a - cutA ) / max( fwidth( t.a ), 0.02 ) + 0.5, 0.0, 1.0 )' : 'step( cutA, t.a )'}; if ( cov < 0.02 ) discard; vec3 n = normalize( vN ), v = normalize( vE - vP ), c = mix( t.rgb, vec3( dot( t.rgb, vec3( 0.3333 ) ) ) * vec3( 0.80, 1.30, 0.70 ), 0.5 * far ); c = c * c * uTint * vT * 1.25; float o = 1.0 - 0.86 * vA, k = max( dot( n, uKeyD ) * 0.8 + 0.2, 0.0 ), th = max( dot( - v, uSunD ), 0.0 ); th *= th; th *= th;
        vec3 L = uKeyC * k * o + mix( uGroC, uSkyC, n.y * 0.5 + 0.5 ) * o, r = c * L + c * vec3( 1.1, 1.0, 0.45 ) * uGlow * uLeaf.x * ( th + 0.10 ) * o * o; float f = 1.0 - max( dot( n, v ), 0.0 ); r += uSkyC * 0.10 * uLeaf.y * f * f * o * smoothstep( -0.2, 0.9, n.y ) * smoothstep( 0.02, 0.2, t.g );
        gl_FragColor = vec4( airOn( r, vE, vP ), cov );\n#include <tonemapping_fragment>\n}` });
}

// ------------------------------------------------------------------ water that falls, mist, light that leans, lamps, birds
/** Falls, all in one: list of { f(u, v) -> [x, y, z], nu, nv, streak, seed, thin (0.35 full, 0.6 thin), long } */
export function falls(W, list, { color = 0xbfd4ee, k = 0.9, warm = 0xffc890, warmK = 0, alpha = 0.95 } = {}) {
  const pos = [], uv = [], a = [], idx = []; for (const o of list) { const b = pos.length / 3, nu = o.nu ?? 6, nv = o.nv ?? 24; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = o.f(i / nu, j / nv); pos.push(...p); uv.push(i / nu, j / nv); a.push(o.streak ?? 1, o.seed ?? 0, o.thin ?? 0.45, o.long ?? 0.35); if (i && j) { const n = b + j * (nu + 1) + i; idx.push(n, n - 1, n - nu - 2, n, n - nu - 2, n - nu - 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(a, 4)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { ...W.air, uC: { value: lin(color, k) }, uW: { value: lin(warm, warmK) }, uAl: { value: alpha } },
    vertexShader: 'attribute vec4 aF; varying vec4 vF; varying vec2 vU; varying vec3 vP, vE; void main(){ vF = aF; vU = uv; vP = position; vE = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: AIR + /* glsl */`uniform vec3 uC, uW; uniform float uAl; varying vec4 vF; varying vec2 vU; varying vec3 vP, vE;
      void main(){ float x = vU.x * vF.x + vF.y, fall = sqrt( max( vU.y, 0.0 ) + 0.02 ) * vF.w - uTime * 0.05, wob = ( T_( vec2( x * 0.4, vU.y * 0.5 ) ).r - 0.5 ) * 0.10 * vU.y;
        float a1 = T_( vec2( x * 0.9 + wob, fall ) ).r, a2 = T_( vec2( x * 3.3 + wob, fall * 1.7 + 0.3 ) ).g, a3 = T_( vec2( x * 7.0, fall * 2.4 ) ).r, broad = T_( vec2( x * 0.33 + 0.1, 0.5 + vU.y * 0.05 ) ).r, n = a1 * 0.45 + a2 * 0.35 + a3 * 0.20, e = smoothstep( 0.0, 0.20, vU.x ) * smoothstep( 1.0, 0.80, vU.x );
        float a = smoothstep( vF.z - 0.22, vF.z + 0.18, n + ( broad - 0.5 ) * 0.7 + ( e - 1.0 ) * 0.5 ) * e; a = mix( a, max( a, 0.8 * e ), exp( - vU.y * 9.0 ) ); a *= 1.0 - 0.35 * smoothstep( 0.86, 1.0, vU.y );
        vec3 c = ( uC + uW * exp( - vU.y * 2.6 ) ) * ( 0.45 + 1.1 * smoothstep( 0.35, 0.75, n ) ); gl_FragColor = vec4( airOn( c, vE, vP ), a * uAl );\n#include <tonemapping_fragment>\n}`.replaceAll('T_(', 'texture2D( uNoiseA,') });
  return mesh(W, g, m, 3);
}
/** Mist, all in one: [x, y, z, width, height, opacity, seed]; each a soft card that faces the eye and drifts.  foot: [y, metres]: over water that lies at y it thins out toward it, so that the water never cuts it off in a line. */
export function mists(W, list, { color = 0x6a7ca8, k = 1, order = 5, foot = null } = {}) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); const A = [], B = []; for (const [x, y, z, w, h, o = 0.5, s = x * 0.13 + z * 0.07] of list) { A.push(x, y, z, o); B.push(w, h, s % 7); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 3)); g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { ...W.air, uC: { value: lin(color, k) } },
    vertexShader: 'attribute vec4 aA; attribute vec3 aB; varying vec2 vU; varying vec4 vI; varying vec3 vP, vE; varying float vD, vY; void main(){ vU = uv; vI = vec4( aA.w, aB.z, aB.x / aB.y, 1.0 ); vP = aA.xyz; vE = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ); vec4 c = modelViewMatrix * vec4( aA.xyz, 1.0 ); vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), rt = normalize( cross( up, vec3( 0.0, 0.0, 1.0 ) ) ); c.xyz += rt * position.x * aB.x + up * position.y * aB.y; vD = - c.z; vY = dot( c.xyz - ( viewMatrix * vec4( modelMatrix[3].xyz, 1.0 ) ).xyz, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); gl_Position = projectionMatrix * c; }',
    fragmentShader: AIR + `uniform vec3 uC; varying vec2 vU; varying vec4 vI; varying vec3 vP, vE; varying float vD, vY; void main(){ vec2 e = vU * 2.0 - 1.0, q = vec2( vU.x * vI.z, vU.y ) * 0.30 + vI.y + vec2( uTime * 0.0010, - uTime * 0.0004 ); float n = texture2D( uNoiseA, q ).r * 0.6 + texture2D( uNoiseA, q * 2.7 + 0.2 ).r * 0.28 + texture2D( uNoiseA, q * 6.1 ).g * 0.12, r = max( 0.0, 1.0 - dot( e, e ) ), a = smoothstep( 0.30, 0.95, n * 0.95 + r * 0.55 - 0.18 ) * smoothstep( 0.0, 0.6, r ) * smoothstep( 6.0, 40.0, vD )${foot ? ` * smoothstep( ${foot[0].toFixed(1)}, ${(foot[0] + foot[1]).toFixed(1)}, vY + ( n - 0.5 ) * ${(foot[1] * 0.5).toFixed(1)} )` : ''}; gl_FragColor = vec4( airOn( uC * ( 0.7 + 0.7 * n ), vE, vP ), a * vI.x );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return W.add(o, order);
}
/** Light that leans down through the air, all in one: [foot, head, radius at the foot, at the head, hex, strength]; a card turned to the eye about its own axis, combed into rays. */
export function shafts(W, list, order = 9) {
  const P = [], Q = [], U = [], C = [], I = []; for (const [a, b, ra, rb, c, k = 1] of list) { const n = P.length / 3, col = lin(c, k); for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(...a); Q.push(...b); U.push(s, t, ra, rb); C.push(col.r, col.g, col.b); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 4)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { ...W.air },
    vertexShader: 'attribute vec3 aB, aC; attribute vec4 aU; varying vec2 vU; varying vec3 vC; void main(){ vU = aU.xy; vC = aC; vec3 e = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ), ax = normalize( aB - position ), p = mix( position, aB, aU.y ), s = normalize( cross( ax, e - p ) ); p += s * aU.x * mix( aU.z, aU.w, aU.y ); gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 ); }',
    fragmentShader: 'uniform sampler2D uNoiseA; uniform float uTime; varying vec2 vU; varying vec3 vC; void main(){ float r = 1.0 - vU.x * vU.x, ray = texture2D( uNoiseA, vec2( vU.x * 0.33 + 0.17, 0.4 + uTime * 0.0012 ) ).r * 0.6 + texture2D( uNoiseA, vec2( vU.x * 0.9 + 0.7, vU.y * 0.08 + uTime * 0.0022 ) ).g * 0.4, k = r * r * ( 0.25 + 1.8 * smoothstep( 0.34, 0.68, ray ) ) * smoothstep( 0.0, 0.10, vU.y ) * smoothstep( 1.0, 0.36, vU.y ) * ( 0.55 + 0.8 * vU.y ); gl_FragColor = vec4( vC * k, 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return W.add(o, order);
}
/** Lamps, stars on the ground, all in one: [x, y, z, size (metres of the halo), hex, strength, twinkle 0..1]; move: glsl that may change p by uTime and aW. */
export function lamps(W, list, { halo = 0.30, heart = 0.12, min = 1.6, move = '', order = 8 } = {}) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n * 3); list.forEach(([x, y, z, r = 2, h = 0xffb060, k = 1, tw = 0.2], i) => { p.set([x, y, z], i * 3); const o = lin(h, k); c.set([o.r, o.g, o.b], i * 3); s.set([r, tw, (i * 0.618034) % 1], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aW', new THREE.BufferAttribute(s, 3)); const u = { ...W.air, uPx: { value: 400 }, uH: { value: new THREE.Vector3(halo, heart, min) } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: u,
    vertexShader: AIR + `attribute vec3 aC, aW; uniform float uPx; uniform vec3 uH; varying vec3 vC; void main(){ vec3 p = position, e = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ); ${move} vec4 v = modelViewMatrix * vec4( p, 1.0 ); float want = aW.x * uPx * projectionMatrix[1][1] / max( - v.z, 0.1 ), z = clamp( want, uH.z, 90.0 ); vC = aC * min( 1.0, want * want / ( z * z ) + 0.25 ) * ( 1.0 - 0.8 * airK( e, p ) ) * ( 1.0 - aW.y * ( 0.5 + 0.5 * sin( uTime * ( 1.0 + 3.0 * aW.z ) + aW.z * 50.0 ) ) ); gl_PointSize = z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'uniform vec3 uH; varying vec3 vC; void main(){ float r = length( gl_PointCoord - 0.5 ) * 2.0; if ( r > 1.0 ) discard; float e = 1.0 - r; gl_FragColor = vec4( vC * ( e * e * e * uH.x + 5.0 * ( 1.0 - smoothstep( uH.y * 0.4, uH.y, r ) ) ), 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.onBeforeRender = r => { u.uPx.value = r.getRenderTarget() ? r.getRenderTarget().height * 0.5 : W.engine.renderHeight * 0.5; m.uniformsNeedUpdate = true; }; return W.add(o, order);
}
/** Birds: each circles about a middle of its own and beats its wings.  o: { n, at: [x, y, z], r: how wide, size, color, k, speed } */
export function birds(W, { n = 18, at: c = [0, 0, 100], r = 40, size = 1.1, color = 0xe8eef8, k = 0.5, speed = 0.16, seed = 3 } = {}) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.42, 0, 0, -0.36, 0.55, 0, -0.10, 1.25, 0, -0.30, 0, 0, 0.42, 0, 0, -0.36, -0.55, 0, -0.10, -1.25, 0, -0.30, 0, 0.05, 0.60, 0, 0, -0.62], 3)); g.setIndex([0, 1, 2, 2, 1, 3, 4, 6, 5, 6, 7, 5, 8, 1, 0, 9, 0, 1]);
  const rnd = mulberry32(seed), A = [], B = []; for (let i = 0; i < n; i++) { A.push(c[0] + (rnd() - 0.5) * r * 0.8, c[1] + (rnd() - 0.5) * r * 0.30, c[2] + (rnd() - 0.5) * r * 0.8, r * (0.35 + 0.65 * rnd())); B.push(rnd() * TAU, 0.75 + 0.5 * rnd(), rnd()); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 3)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { ...W.air, uC: { value: lin(color, k) }, uB: { value: new THREE.Vector2(size, speed) } },
    vertexShader: 'attribute vec4 aA; attribute vec3 aB; uniform float uTime; uniform vec2 uB; varying vec3 vP, vE; varying float vK; void main(){ float a = aB.x + uTime * uB.y * aB.y * 14.0 / aA.w, w = sin( uTime * ( 5.0 + 3.0 * aB.z ) + aB.x * 9.0 ) * smoothstep( -0.3, 0.5, sin( uTime * 0.35 + aB.x * 5.0 ) ) * 0.7 + 0.12; vec3 q = position * uB.x; q.y += abs( q.x ) * w; vK = 0.7 + 0.5 * w * sign( position.x + 0.01 ); float s = sin( a ), c = cos( a ); vec3 o = aA.xyz + vec3( c * aA.w, sin( a * 2.0 + aB.x ) * 2.5, s * aA.w ); q = vec3( q.x * c - q.z * s, q.y + q.x * 0.25, q.x * s + q.z * c ); vP = o + q; vE = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ); gl_Position = projectionMatrix * modelViewMatrix * vec4( vP, 1.0 ); }',
    fragmentShader: AIR + 'uniform vec3 uC; varying vec3 vP, vE; varying float vK; void main(){ gl_FragColor = vec4( airOn( uC * vK, vE, vP ), 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return W.add(o, 1);
}
/** Water that lies: the sky in it, rippled, and the long lines of the lamps beyond it.  body may add to `r` (what it holds) or `c` (its depth); `foam` 0..1. */
export function water(W, geo, { deep = 0x06181c, ripple = 0.05, scale = 0.03, body = '', pars = '', uniforms = {}, min = 0.10, order = 0, stars = 0, glass = false } = {}) {
  const m = new THREE.ShaderMaterial({ fog: false, transparent: glass, depthWrite: !glass, side: THREE.DoubleSide, defines: W.planet ? { PLANET: '' } : {}, uniforms: { ...W.air, ...W.sky, uNoiseN: W.M.uniforms.uNoiseN, uDeep: { value: lin(deep) }, uRip: { value: new THREE.Vector3(ripple, scale, min) }, ...uniforms },
    vertexShader: 'varying vec3 vP, vE; void main(){ vP = position; vE = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: AIR + SKY + `uniform sampler2D uNoiseN; uniform vec3 uDeep, uRip; varying vec3 vP, vE; ${pars}
      void main(){ vec3 v = vP - vE; float d = length( v ); v /= max( d, 1e-4 ); vec2 q = vP.xz * uRip.y; vec2 g = ( texture2D( uNoiseN, q + uTime * vec2( 0.0021, 0.0013 ) ).ba * 2.0 - 1.0 ) + 0.55 * ( texture2D( uNoiseN, q * 3.7 - uTime * vec2( 0.005, 0.004 ) ).ba * 2.0 - 1.0 );
        vec3 n = normalize( vec3( - g.x * uRip.x, 1.0, - g.y * uRip.x ) ); float f = 1.0 - max( dot( n, - v ), 0.0 ), F = uRip.z + ( 1.0 - uRip.z ) * f * f * f * f, foam = 0.0; vec3 w = reflect( v, n ); w.y = abs( w.y ); vec3 r = skyAt( normalize( w ), 0.002, ${stars.toFixed(1)} ), c = uDeep; ${body}
        gl_FragColor = vec4( airOn( mix( c, r, F ) + ( uSkyC + uKeyC * 0.4 ) * foam, vE, vP ), ${glass && !W.round ? 'smoothstep( -0.34, -0.10, v.z )' : '1.0'} );\n#include <tonemapping_fragment>\n}` });      // behind a window of the house it melts into the night on either side, as the sky over it does
  return mesh(W, geo, m, order);
}
