// Air for Tesla's hall and Einstein's country: the dusk sky, leaning light and still water, taken over from the terraces' own library (terraces-lib.js).
// world; light that leans down through an opening; still water at any height; falling water; leaves, trees, palms.
// Everything is geometry, noise and shaders: no picture is loaded.  The leaf painter follows the one of the scale trial (web/lab/scale).
import { THREE } from '../../core/engine.js';
import { fogSunUniform } from '../../core/glsl.js';
import { createMirror } from './common.js';
import { mulberry32, TAU } from '../../core/geo.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const M4 = (p, rot = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
export const many = (geo, mat, mats, { cast = true, receive = true, colors = null } = {}) => { const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); if (colors) colors.forEach((c, i) => im.setColorAt(i, c)); im.castShadow = cast; im.receiveShadow = receive; im.frustumCulled = false; return im; };

// ------------------------------------------------------------------ noise on the processor
export function makeNoise(seed) {
  const r = mulberry32(seed), P = new Uint8Array(512), G = new Float32Array(256), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]; for (let i = 0; i < 256; i++) G[i] = r() * 2 - 1;
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  const n3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z), a = X & 255, b = Y & 255, c = Z & 255, h = (i, j, k) => G[P[P[P[(a + i) & 255] + ((b + j) & 255)] + ((c + k) & 255)]];
    return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w); };
  const fbm = (x, y, z, o = 5) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * n3(x, y, z); a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s; };
  const ridge = (x, y, z, o = 5) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(n3(x, y, z)) * 2); a *= 0.5; x = x * 2.07 + 5.3; y = y * 2.07 + 1.9; z = z * 2.07 + 11.9; } return s; };
  return { n3, fbm, ridge };
}

// ------------------------------------------------------------------ the sky
const SKY_F = /* glsl */`
uniform vec3 uZenith, uMid, uLow, uGlow, uFog, uFogSun, uSun, uSunC, uGalN, uPlanet, uPlanetC, uRingN; uniform vec4 uDeck, uDeckS; uniform vec3 uDeckC, uDeckL, uDeckE;
uniform float uTime, uStarLow, uStarHigh, uGal, uEnv, uCloud, uPR, uPK, uBelt; uniform sampler2D uNoiseA; varying vec3 vDir;
float h31( vec3 p ){ p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 h33( vec3 p ){ p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float sPx;
vec3 stars( vec3 d, float sc, float thr, float size ){
  vec3 p = d * sc, id = floor( p ), o = h33( id ); float r = h31( id + 7.7 ); if ( r < thr ) return vec3( 0.0 );
  float dist = length( fract( p ) - ( 0.25 + 0.5 * o ) ), px = sPx * sc, m = pow( max( r - thr, 0.0 ) / ( 1.0 - thr ), 3.0 ), w = max( px * 0.62, 0.014 ) * size * ( 0.75 + 0.9 * m );
  return mix( vec3( 0.68, 0.80, 1.0 ), vec3( 1.0, 0.80, 0.58 ), smoothstep( 0.35, 1.0, o.z ) ) * exp( - dist * dist / ( w * w ) ) * ( 0.30 + 2.2 * m ) * ( 0.8 + 0.2 * sin( uTime * ( 1.0 + 3.0 * o.x ) + o.y * 40.0 ) );
}
float deckN( vec2 q ){ vec2 w = ( texture( uNoiseA, q * 0.23 + 0.31 ).rg - 0.5 ) * 0.10; return texture( uNoiseA, q * 0.40 + w ).r * 0.74 + texture( uNoiseA, q * 1.03 + w * 2.0 ).r * 0.20 + texture( uNoiseA, q * 2.3 ).r * 0.06; }
void main(){
  vec3 d = normalize( vDir ); sPx = length( fwidth( d ) ); float h = d.y, hp = max( h, 0.0 );
  vec2 hz = normalize( d.xz + 1e-5 ), sz = normalize( uSun.xz + 1e-5 ); float s = dot( d, uSun ), ts = clamp( dot( hz, sz ) * 0.5 + 0.5, 0.0, 1.0 );
  vec3 c = mix( uLow, uMid, smoothstep( 0.0, 0.26, hp ) ); c = mix( c, uZenith, smoothstep( 0.12, 0.72, hp ) );
  c += uGlow * exp( - hp * mix( 17.0, 5.5, pow( ts, 3.0 ) ) ) * ( 0.03 + 0.97 * pow( ts, 6.0 ) );
  c = mix( c, uZenith * 1.5 + uMid * 0.2, uBelt * exp( - hp * 13.0 ) * pow( 1.0 - ts, 1.5 ) );                      // the world's own shadow, opposite the sun
  c += uSunC * ( pow( max( s, 0.0 ), 40.0 ) * 0.18 + pow( max( s, 0.0 ), 700.0 ) * 0.8 ) * ( 1.0 - uEnv * 0.7 );
  float body = 0.0;
  if ( uEnv < 0.5 ) {
    float vis = smoothstep( uStarLow, uStarHigh, h ) * ( 1.0 - 0.9 * pow( max( s, 0.0 ), 5.0 ) );
    float g = dot( d, uGalN ), band = exp( - g * g * 24.0 ); vec3 t = normalize( cross( uGalN, vec3( 0.3, 0.1, 0.9 ) ) ), b = cross( uGalN, t ); vec2 gq = vec2( atan( dot( d, b ), dot( d, t ) ) * 0.95, g * 1.3 );
    float gn = texture( uNoiseA, gq * 0.45 ).r * 0.7 + texture( uNoiseA, gq * 1.1 + 0.3 ).r * 0.3, dust = smoothstep( 0.40, 0.66, texture( uNoiseA, gq * vec2( 0.5, 1.1 ) + 0.61 ).r ) * exp( - g * g * 130.0 );
    vec3 gal = mix( vec3( 0.34, 0.42, 0.86 ), vec3( 0.95, 0.74, 0.62 ), smoothstep( 0.25, 1.0, band * gn * 1.5 ) ) * band * smoothstep( 0.24, 0.78, gn ) * ( 1.0 - 0.82 * dust );
    vec3 st = stars( d, 80.0, 0.9955, 1.1 ) * 1.25 + stars( d, 170.0, 0.9925, 0.9 ) * 0.75 + stars( d, 300.0, 0.985 - 0.045 * band, 0.8 ) * ( 0.24 + 0.36 * band );
    vec3 night = ( st * 2.3 + gal * uGal * 0.26 ) * vis, ringed = vec3( 0.0 );
    #ifdef PLANET
    {   // the ringed world: lit from where the sun went, its night side only a breath; the ring casts its line on it, it casts its shade on the ring
      vec3 tx = normalize( cross( uPlanet, vec3( 0.0, 1.0, 0.0 ) ) ), ty = cross( tx, uPlanet ); float fwd = step( 0.0, dot( d, uPlanet ) );
      vec2 q = vec2( dot( d, tx ), dot( d, ty ) ) / uPR; float r2 = dot( q, q ), e = max( fwidth( r2 ), 1e-4 ); body = ( 1.0 - smoothstep( 1.0 - e, 1.0 + e, r2 ) ) * fwd;
      vec3 n = vec3( q, sqrt( max( 0.0, 1.0 - r2 ) ) ), L = normalize( vec3( dot( uSun, tx ), dot( uSun, ty ) + 0.10, - dot( uSun, uPlanet ) * 0.9 + 0.35 ) ), R = normalize( uRingN );
      float lat = dot( n, R ), bn = texture( uNoiseA, vec2( 0.31 + 0.02 * n.x, lat * 0.62 + 0.05 * texture( uNoiseA, q * 0.35 ).r ) ).r * 0.65 + texture( uNoiseA, vec2( 0.7 + 0.04 * n.x, lat * 2.1 ) ).g * 0.35;
      vec3 bc = mix( vec3( 0.90, 0.66, 0.50 ), vec3( 0.72, 0.74, 0.95 ), smoothstep( 0.36, 0.64, bn ) ); bc = mix( bc, vec3( 1.0, 0.86, 0.70 ), smoothstep( 0.55, 0.8, bn ) * 0.5 );
      float lit = smoothstep( -0.10, 0.75, dot( n, L ) ), rim = pow( 1.0 - n.z, 3.0 );
      // where the ring's plane cuts the line from this point of the ball to the sun
      float k = - lat / ( dot( L, R ) + 1e-4 ), rs = length( n + L * k ), sh = step( 0.0, k ) * smoothstep( 1.36, 1.42, rs ) * ( 1.0 - smoothstep( 2.1, 2.3, rs ) ) * 0.6;
      ringed += body * bc * uPlanetC * ( lit * ( 1.0 - sh ) + 0.035 + rim * lit * 0.35 );
      // the ring: q as seen, the plane's own z
      float pz = - ( q.x * R.x + q.y * R.y ) / R.z; vec3 rp = vec3( q, pz ); float rr = length( rp ), rw = fwidth( rr ) + 1e-4;
      float dens = smoothstep( 1.34, 1.34 + 0.05 + rw, rr ) * ( 1.0 - smoothstep( 2.32 - rw, 2.32 + 0.03, rr ) ); dens *= 1.0 - 0.85 * smoothstep( 1.88 - rw, 1.90, rr ) * ( 1.0 - smoothstep( 1.96, 1.98 + rw, rr ) );
      dens *= 0.45 + 0.75 * texture( uNoiseA, vec2( rr * 0.75, 0.2 ) ).r + 0.35 * ( texture( uNoiseA, vec2( rr * 3.1, 0.6 ) ).g - 0.5 );
      float ax = dot( rp, L ), off = length( rp - L * ax ), shade = ( 1.0 - smoothstep( 0.94, 1.03, off ) ) * step( ax, 0.0 ), front = step( 0.0, pz );
      float vr = dens * fwd * mix( 1.0 - body, 1.0, front ); ringed = mix( ringed, ringed * 0.35, vr * 0.8 ) + vr * vec3( 1.0, 0.86, 0.72 ) * uPlanetC * ( 0.62 * ( 1.0 - shade ) + 0.02 );
      body = max( body, vr * 0.7 );
    }
    #endif
    float air = 1.0 - smoothstep( 0.0, 0.34, h ); c += night * ( 1.0 - body ); c += ringed * uPK * ( 1.0 - 0.55 * air );
  }
  // long thin clouds, lit from beneath on the sun's side
  vec2 q = d.xz / ( hp + 0.10 ) * 0.055; float n = texture( uNoiseA, q * vec2( 1.1, 3.1 ) + 0.13 ).r * 0.6 + texture( uNoiseA, q * vec2( 3.3, 9.7 ) + 0.4 ).g * 0.4;
  float cl = smoothstep( 0.50, 0.78, n ) * smoothstep( 0.005, 0.05, h ) * smoothstep( 0.40, 0.10, h ) * uCloud;
  c = mix( c, mix( uMid * 0.8, uGlow * 1.1 + uMid * 0.4, pow( ts, 3.0 ) ), cl * 0.8 );
  #ifdef DECK
  {   // the storm that has just passed: uDeck = ( side x, side z, how much, how sharply it ends ), uDeckS = ( scale, drift x, drift z, height )
    vec2 dq = d.xz / ( hp + 0.16 ) * uDeckS.x + uDeckS.yz; float n0 = deckN( dq ), n1 = deckN( dq + sz * 0.055 ), side = dot( d.xz / ( 0.35 + hp ), uDeck.xy );
    float thr = 0.60 - uDeck.z - side * uDeck.w, a = smoothstep( thr, thr + 0.17, n0 ), thick = smoothstep( thr + 0.02, thr + 0.30, n0 ), lit = clamp( ( n0 - n1 ) * 7.0 + 0.30, 0.0, 1.0 );
    a *= smoothstep( 0.02, 0.10, h ); vec3 dk = mix( uDeckC * 1.5, uDeckC * 0.55, thick ) + uDeckL * ( lit * lit * ( 0.25 + 0.75 * pow( ts, 3.0 ) ) * ( 1.0 - 0.6 * thick ) ) * exp( - hp * 1.1 );
    dk += uDeckE * smoothstep( 0.0, 0.35, a ) * ( 1.0 - smoothstep( 0.35, 0.95, a ) ) * ( 0.25 + 0.75 * pow( ts, 2.0 ) );
    c = mix( c, dk, a * 0.97 );
  }
  #endif
  c = mix( c, uFog + uFogSun * pow( ts, 4.0 ), smoothstep( 0.035, -0.01, h ) );
  gl_FragColor = vec4( c, 1.0 );
}`;
/** o: colours (sRGB hex) zenith, mid, low, glow, fog, fogSun; sun [x,y,z]; sunColor, sunK; starLow, starHigh; galaxy, galaxyNormal; cloud; belt;
 *  planet: { dir, radius (radians), color, k, ring: [x, y, z] normal seen from here }; deck: { side: [x, z], cover, slope, scale, drift, dark, lit, edge } */
export function duskSky(engine, M, o = {}) {
  const C = (h, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) }), D = a => ({ value: V(...a).normalize() }), p = o.planet, k = o.deck, sd = k ? new THREE.Vector2(...k.side).normalize() : null;
  const u = { uZenith: C(o.zenith ?? 0x070b24), uMid: C(o.mid ?? 0x24305f), uLow: C(o.low ?? 0x6a6a9a), uGlow: C(o.glow ?? 0xffa070), uFog: C(o.fog ?? 0x3a4468), uFogSun: C(o.fogSun ?? 0), uSun: D(o.sun), uSunC: C(o.sunColor ?? 0xffc890, o.sunK ?? 1), uTime: { value: 0 }, uBelt: { value: o.belt ?? 0 },
    uStarLow: { value: o.starLow ?? 0.08 }, uStarHigh: { value: o.starHigh ?? 0.45 }, uGal: { value: o.galaxy ?? 0.5 }, uGalN: D(o.galaxyNormal ?? [0.7, 0.35, 0.6]), uEnv: { value: 0 }, uCloud: { value: o.cloud ?? 1 }, uNoiseA: { value: M.noise.A },
    uPlanet: p ? D(p.dir) : { value: V() }, uPlanetC: C(p?.color ?? 0xffffff), uRingN: p ? D(p.ring) : { value: V(0, 0, 1) }, uPR: { value: p?.radius ?? 0.1 }, uPK: { value: p?.k ?? 1 },
    uDeck: { value: new THREE.Vector4(sd?.x ?? 0, sd?.y ?? 0, k?.cover ?? 0, k?.slope ?? 0) }, uDeckS: { value: new THREE.Vector4(k?.scale ?? 1, ...(k?.drift || [0, 0]), 0) }, uDeckC: C(k?.dark ?? 0x1a1c38), uDeckL: C(k?.lit ?? 0xc87850), uDeckE: C(k?.edge ?? 0xffb070, k?.edgeK ?? 1) };
  const mat = new THREE.ShaderMaterial({ defines: { ...(p ? { PLANET: '' } : {}), ...(k ? { DECK: '' } : {}) }, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = p.xyww; }', fragmentShader: SKY_F, uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1400, 64, 32), mat); mesh.frustumCulled = false; mesh.renderOrder = -1000;
  u.uEnv.value = 1; const s = new THREE.Scene(), e = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat); s.add(e); const env = engine.envFromScene(s, 0.03); u.uEnv.value = 0; s.remove(e); e.geometry.dispose(); mesh.userData.onDispose = () => env.dispose();
  return { object: mesh, env, uniforms: u, update(t, cam) { u.uTime.value = t; mesh.position.copy(cam.position); mesh.updateMatrix(); mesh.updateMatrixWorld(true); } };
}

// ------------------------------------------------------------------ light that leans down through an opening
/** From `head` (the opening) to `foot`, metres.  o: { r0 (radius at the foot), r1 (at the opening), flat (its other radius, as a share), color, strength, edge, comb, rays, floor (y below which there is no air), fadeFoot, fadeHead, head, foot, dust } */
export function leaningLight(M, { head, foot, r0 = 10, r1 = 8, flat = 1, color = 0xffc880, strength = 0.8, edge = 0.4, comb = 0.6, rays = 7, floor = -1e4, fadeHead = 0.03, fadeFoot = 0.02, headGlow = 0.8, footGlow = 0.0, dust = 0.6, steps = 30 }) {
  const A = V(...foot), B = V(...head), L = A.distanceTo(B), big = Math.max(r0, r1);
  const m = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uC: { value: new THREE.Color(color) }, uR: { value: new THREE.Vector4(r0, r1, L, flat) }, uK: { value: new THREE.Vector4(strength, edge, comb, rays) }, uE: { value: new THREE.Vector4(headGlow, footGlow, fadeHead, fadeFoot) }, uFl: { value: new THREE.Vector2(floor, dust) }, uNoiseA: { value: M.noise.A }, uTime: M.uniforms.uTime },
    vertexShader: 'varying vec3 vO, vC; void main(){ vO = position; vC = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform vec3 uC; uniform vec4 uR, uK, uE; uniform vec2 uFl; uniform sampler2D uNoiseA; uniform float uTime; uniform mat4 modelMatrix; varying vec3 vO, vC;
      void main(){ vec3 ro = vC, rd = normalize( vO - vC ); float B = ${big.toFixed(3)}, c = dot( ro.xz, ro.xz ) - B * B; bool inside = c < 0.0 && ro.y > 0.0 && ro.y < uR.z; if ( inside == gl_FrontFacing ) discard;
        float a = max( dot( rd.xz, rd.xz ), 1e-6 ), b = dot( ro.xz, rd.xz ), q = b * b - a * c; if ( q <= 0.0 ) discard; q = sqrt( q );
        float ya = - ro.y / rd.y, yb = ( uR.z - ro.y ) / rd.y, t0 = max( max( ( - b - q ) / a, min( ya, yb ) ), 0.0 ), t1 = min( ( - b + q ) / a, max( ya, yb ) );
        float wy0 = ( modelMatrix * vec4( ro, 1.0 ) ).y, wdy = ( modelMatrix * vec4( rd, 0.0 ) ).y; if ( wdy < -1e-4 ) t1 = min( t1, ( uFl.x - wy0 ) / wdy ); if ( t1 <= t0 ) discard;
        float dt = ( t1 - t0 ) / float( ${steps} ), j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), acc = 0.0;
        for ( int i = 0; i < ${steps}; i++ ) { vec3 p = ro + rd * ( t0 + ( float( i ) + j ) * dt ); float h = p.y / uR.z; vec2 e = p.xz / mix( uR.x, uR.y, h ); e.y /= uR.w; float rr = length( e ); if ( rr > 1.0 ) continue;
          float ray = texture( uNoiseA, e * 0.055 * uK.w + vec2( 0.17, 0.43 ) + uTime * 0.0004 ).r * 0.6 + texture( uNoiseA, e * 0.15 * uK.w + 0.7 ).g * 0.4;
          vec3 wp = ( modelMatrix * vec4( p, 1.0 ) ).xyz; float du = texture( uNoiseA, vec2( wp.x + wp.z * 0.7, wp.y * 1.7 - uTime * 0.3 ) * 0.011 ).r * 0.7 + texture( uNoiseA, vec2( wp.x - wp.z * 0.6, wp.y * 2.0 ) * 0.041 + uTime * 0.004 ).r * 0.3;
          float dd = ( 1.0 - smoothstep( uK.y, 1.0, rr ) ) * mix( 1.0, 0.18 + 2.2 * smoothstep( 0.38, 0.68, ray ), uK.z ) * mix( 1.0, 0.35 + 1.7 * smoothstep( 0.32, 0.72, du ), uFl.y );
          dd *= 1.0 + uE.x * exp( ( h - 1.0 ) * 5.0 ) + uE.y * exp( - h * 7.0 ); acc += dd * smoothstep( 1.0, 1.0 - uE.z, h ) * smoothstep( 0.0, uE.w, h ) * dt; }
        float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5; gl_FragColor = vec4( max( uC * acc * uK.x / ( 1.5 * B ) + n * 0.0015, 0.0 ), 1.0 );
      }`.replace('uniform mat4 modelMatrix;', 'uniform mat4 uMM;').replaceAll('modelMatrix *', 'uMM *') });
  const g = new THREE.CylinderGeometry(big, big, L, 48, 1, true).translate(0, L / 2, 0), mesh = new THREE.Mesh(g, m);
  mesh.position.copy(A); mesh.quaternion.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize()); mesh.updateMatrixWorld(true); m.uniforms.uMM = { value: mesh.matrixWorld }; mesh.renderOrder = 10; mesh.frustumCulled = false; return mesh;
}

// ------------------------------------------------------------------ still water at any height, each sheet with its own mirror
/** o: { color, deep, ripple, base (least reflection), scale } -> material with .uniforms uMirrorTex, uMirrorMat, uMirrorOn */
export function stillWater(M, o = {}) {
  return new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), fogSunP: fogSunUniform, uNoiseN: { value: M.noise.N }, uNoiseA: { value: M.noise.A }, uTime: M.uniforms.uTime, uMirrorTex: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
      uCol: { value: new THREE.Color(o.color ?? 0x0a2a34) }, uW: { value: new THREE.Vector4(o.ripple ?? 0.03, o.base ?? 0.25, o.scale ?? 0.05, o.max ?? 1) }, uTone: { value: new THREE.Color(o.tone ?? 0xffffff) } },
    vertexShader: 'varying vec3 vP;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseN, uNoiseA, uMirrorTex; uniform mat4 uMirrorMat; uniform float uMirrorOn, uTime; uniform vec3 uCol, uTone; uniform vec4 uW; varying vec3 vP;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec3 v = cameraPosition - vP; float dist = length( v ); v /= dist; vec2 q = vP.xz * uW.z;
        vec2 g = ( texture2D( uNoiseN, q + uTime * vec2( 0.0011, 0.0007 ) ).ba * 2.0 - 1.0 ) + 0.55 * ( texture2D( uNoiseN, q * 3.7 - uTime * vec2( 0.003, 0.002 ) ).ba * 2.0 - 1.0 );
        float calm = 0.35 + 1.1 * smoothstep( 0.35, 0.7, texture2D( uNoiseA, vP.xz * 0.006 + 0.2 ).r );
        vec3 n = normalize( vec3( - g.x * uW.x * calm, 1.0, - g.y * uW.x * calm ) ); float F = uW.y + ( uW.w - uW.y ) * pow( 1.0 - max( dot( n, v ), 0.0 ), 4.0 );
        vec4 mp = uMirrorMat * vec4( vP, 1.0 ); vec2 uv = clamp( mp.xy / mp.w + n.xz * vec2( 1.0, 1.4 ) / ( 1.0 + dist * 0.004 ), 0.002, 0.998 );
        vec3 r = uMirrorOn > 0.5 ? textureLod( uMirrorTex, uv, 0.0 ).rgb : vec3( 0.05, 0.06, 0.12 );
        gl_FragColor = vec4( uCol * ( 1.0 - F ) + r * uTone * F, 1.0 );
        #include <fog_fragment>
      }` });
}
/** A mirror for one sheet of water: only the part of the picture the sheet covers is ever drawn. */
export function sheetMirror(engine, water, y, { scale = 0.5, hide = [], only = null } = {}) {
  const u = water.material.uniforms, m = createMirror(engine, { uniforms: u }, { y, scale, hide: [water, ...hide], only }), box = new THREE.Box3().setFromObject(water), p = V(), v4 = new THREE.Vector4();
  return { rt: m.rt, warm: (c, s) => { const w = u.uMirrorMat; void w; m.warm(c, s); u.uMirrorOn.value = 1; },
    render(cam, scene) {
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0, near = false; cam.updateMatrixWorld();
      for (let i = 0; i < 8; i++) { p.set(i & 1 ? box.max.x : box.min.x, y, i & 4 ? box.max.z : box.min.z); v4.set(p.x, p.y, p.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); if (v4.w <= 0.1) { near = true; break; } const X = v4.x / v4.w * 0.5 + 0.5, Y = v4.y / v4.w * 0.5 + 0.5; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      if (near) { x0 = y0 = 0; x1 = y1 = 1; } else if (x1 < 0 || x0 > 1 || y1 < 0 || y0 > 1) return false;
      const W = m.rt.width, H = m.rt.height, a = 0.05, c = v => Math.min(1, Math.max(0, v)), l = c(1 - x1 - a), r = c(1 - x0 + a), b = c(y0 - a), t = c(y1 + a);   // the mirrored camera sees left and right exchanged
      m.rt.scissorTest = W > 4 && !near; m.rt.scissor.set(Math.floor(l * W), Math.floor(b * H), Math.ceil((r - l) * W), Math.ceil((t - b) * H));
      m.render(cam, scene); return true; } };
}

