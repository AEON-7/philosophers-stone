// What the two hot countries share (the Rainforest Terraces and the Red Desert Coast): a dusk sky with stars, a storm deck and a ringed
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
    vec3 night = ( st * 1.5 + gal * uGal * 0.26 ) * vis, ringed = vec3( 0.0 );
    #ifdef PLANET
    {   // the ringed world: lit from where the sun went, its night side only a breath; the ring casts its line on it, it casts its shade on the ring
      vec3 tx = normalize( cross( uPlanet, vec3( 0.0, 1.0, 0.0 ) ) ), ty = cross( tx, uPlanet ); float fwd = step( 0.0, dot( d, uPlanet ) );
      vec2 q = vec2( dot( d, tx ), dot( d, ty ) ) / uPR; float r2 = dot( q, q ), e = max( fwidth( r2 ), 1e-4 ); body = ( 1.0 - smoothstep( 1.0 - e, 1.0 + e, r2 ) ) * fwd;
      vec3 n = vec3( q, sqrt( max( 0.0, 1.0 - r2 ) ) ), L = normalize( vec3( dot( uSun, tx ), dot( uSun, ty ) + 0.10, 0.16 ) ), R = normalize( uRingN );
      float lat = dot( n, R ), bn = texture( uNoiseA, vec2( 0.31 + 0.02 * n.x, lat * 0.62 + 0.05 * texture( uNoiseA, q * 0.35 ).r ) ).r * 0.65 + texture( uNoiseA, vec2( 0.7 + 0.04 * n.x, lat * 2.1 ) ).g * 0.35;
      vec3 bc = mix( vec3( 0.90, 0.66, 0.50 ), vec3( 0.72, 0.74, 0.95 ), smoothstep( 0.36, 0.64, bn ) ); bc = mix( bc, vec3( 1.0, 0.86, 0.70 ), smoothstep( 0.55, 0.8, bn ) * 0.5 ); bc *= 0.62 + 0.62 * smoothstep( 0.30, 0.66, texture( uNoiseA, vec2( 0.13, lat * 1.05 + 0.2 ) ).r );
      float lit = smoothstep( -0.12, 0.62, dot( n, L ) ), rim = pow( 1.0 - n.z, 3.0 );
      // where the ring's plane cuts the line from this point of the ball to the sun
      float k = clamp( - lat / ( dot( L, R ) + 1e-3 ), -50.0, 50.0 ), rs = length( n + L * k ), sh = step( 0.0, k ) * smoothstep( 1.36, 1.42, rs ) * ( 1.0 - smoothstep( 2.1, 2.3, rs ) ) * 0.6;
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
  const g = new THREE.CylinderGeometry(big, big, L, 48, 1, false).translate(0, L / 2, 0), mesh = new THREE.Mesh(g, m);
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
export function sheetMirror(engine, water, y, { scale = 0.5, hide = [], only = null, lights = '' } = {}) {
  const u = water.material.uniforms, m = createMirror(engine, { uniforms: u }, { y, scale, hide: [water, ...hide], only, lights }), box = new THREE.Box3().setFromObject(water), p = V(), v4 = new THREE.Vector4();
  return { rt: m.rt, warm: (c, s) => { const w = u.uMirrorMat; void w; m.warm(c, s); u.uMirrorOn.value = 1; },
    render(cam, scene) {
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0, near = false; cam.updateMatrixWorld();
      for (let i = 0; i < 8; i++) { p.set(i & 1 ? box.max.x : box.min.x, y, i & 4 ? box.max.z : box.min.z); v4.set(p.x, p.y, p.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); if (v4.w <= 0.1) { near = true; break; } const X = v4.x / v4.w * 0.5 + 0.5, Y = v4.y / v4.w * 0.5 + 0.5; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      if (near) { x0 = y0 = 0; x1 = y1 = 1; } else if (x1 < 0 || x0 > 1 || y1 < 0 || y0 > 1) return false;
      const W = m.rt.width, H = m.rt.height, a = 0.05, c = v => Math.min(1, Math.max(0, v)), l = c(1 - x1 - a), r = c(1 - x0 + a), b = c(y0 - a), t = c(y1 + a);   // the mirrored camera sees left and right exchanged
      m.rt.scissorTest = W > 4 && !near; m.rt.scissor.set(Math.floor(l * W), Math.floor(b * H), Math.ceil((r - l) * W), Math.ceil((t - b) * H));
      m.render(cam, scene); return true; } };
}

// ------------------------------------------------------------------ falling water
/** A sheet of falling water over a grid f(u, v) -> Vector3 (u across, v down).  o: { color, k, streak, soft, speed, seed, top } */
export function fallingWater(M, f, nu, nv, o = {}) {
  const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); if (i && j) { const k = j * (nu + 1) + i; idx.push(k, k - 1, k - nu - 2, k, k - nu - 2, k - nu - 1); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), fogSunP: fogSunUniform, uNoiseA: { value: M.noise.A }, uTime: M.uniforms.uTime, uC: { value: new THREE.Color(o.color ?? 0x9aa8d8).multiplyScalar(o.k ?? 0.5) }, uC2: { value: new THREE.Color(o.warm ?? 0xffb878).multiplyScalar(o.warmK ?? 0) }, uS: { value: new THREE.Vector4(o.streak ?? 1, o.long ?? 0.35, o.speed ?? 0.25, o.seed ?? 0) }, uA: { value: new THREE.Vector4(o.alpha ?? 0.9, o.soft ?? 0.12, o.thin ?? 0.5, o.foot ?? 0) } },
    vertexShader: 'varying vec2 vU;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vU = uv; vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uC, uC2; uniform vec4 uS, uA; varying vec2 vU;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ float x = vU.x * uS.x + uS.w, fall = sqrt( vU.y + 0.02 ) * uS.y - uTime * uS.z * 0.2; float wob = ( texture2D( uNoiseA, vec2( x * 0.4, vU.y * 0.5 ) ).r - 0.5 ) * 0.10 * vU.y;
        float a1 = texture2D( uNoiseA, vec2( x * 0.9 + wob, fall ) ).r, a2 = texture2D( uNoiseA, vec2( x * 3.3 + wob, fall * 1.7 + 0.3 ) ).g, a3 = texture2D( uNoiseA, vec2( x * 7.0, fall * 2.4 ) ).r, broad = texture2D( uNoiseA, vec2( x * 0.33 + 0.1, 0.5 + vU.y * 0.05 ) ).r;
        float n = a1 * 0.45 + a2 * 0.35 + a3 * 0.20, e = smoothstep( 0.0, uA.y, vU.x ) * smoothstep( 1.0, 1.0 - uA.y, vU.x );
        float a = smoothstep( uA.z - 0.22, uA.z + 0.18, n + ( broad - 0.5 ) * 0.7 + ( e - 1.0 ) * 0.5 ) * e; a = mix( a, max( a, 0.75 * e ), exp( - vU.y * 9.0 ) );
        a *= 1.0 - uA.w * smoothstep( 0.75, 1.0, vU.y ); float br = 0.45 + 1.1 * smoothstep( 0.35, 0.75, n );
        gl_FragColor = vec4( ( uC + uC2 * exp( - vU.y * 2.6 ) ) * br, a * uA.x );
        #include <fog_fragment>
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; return mesh;
}
/** A card of mist that faces the eye.  Soft on every side; its light is its colour. */
export function mist(M, { at, w, h, color = 0x5a64a0, k = 1, opacity = 0.5, seed = 0, soft = 1 }) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uNoiseA: { value: M.noise.A }, uC: { value: new THREE.Color(color).multiplyScalar(k) }, uP: { value: new THREE.Vector4(opacity, seed, w / h, soft) }, uTime: M.uniforms.uTime },
    vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 c = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), rt = normalize( cross( up, vec3( 0.0, 0.0, 1.0 ) ) ); c.xyz += rt * position.x + up * position.y; vD = - c.z; gl_Position = projectionMatrix * c; }',
    fragmentShader: 'uniform sampler2D uNoiseA; uniform vec3 uC; uniform vec4 uP; uniform float uTime; varying vec2 vU; varying float vD; void main(){ vec2 e = vU * 2.0 - 1.0, q = vec2( vU.x * uP.z, vU.y ) * 0.30 + uP.y + vec2( uTime * 0.0006, 0.0 ); float n = texture2D( uNoiseA, q ).r * 0.6 + texture2D( uNoiseA, q * 2.7 + 0.2 ).r * 0.28 + texture2D( uNoiseA, q * 6.1 ).g * 0.12; float r = max( 0.0, 1.0 - dot( e, e ) ); float a = smoothstep( 0.30 * uP.w, 0.95, n * 0.95 + r * 0.55 - 0.18 ) * smoothstep( 0.0, 0.6, r ) * smoothstep( 3.0, 24.0, vD ); gl_FragColor = vec4( uC * ( 0.75 + 0.6 * n ), a * uP.x ); }' });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.position.set(...at); mesh.renderOrder = 5; mesh.frustumCulled = false; return mesh;
}

// ------------------------------------------------------------------ leaves: 4 x 2 tiles, painted here
const T = 256; export const TILE = { crown: 0, fine: 1, broad: 2, fern: 3, orchid: 4, vine: 5, frond: 6, moss: 7 };
export function paintLeaves(engine) {
  const c = document.createElement('canvas'); c.width = T * 4; c.height = T * 2; const g = c.getContext('2d', { willReadFrequently: true }), r = mulberry32(17);
  const at = (n, f) => { g.save(); g.beginPath(); g.rect((n % 4) * T, (n >> 2) * T, T, T); g.clip(); g.translate((n % 4) * T + T / 2, (n >> 2) * T + T / 2); f(); g.restore(); };
  const leaf = (x, y, a, l, w, col, rib = 0.25) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -l * 0.25, w * 0.8, -l * 0.7, 0, -l); g.bezierCurveTo(-w * 0.8, -l * 0.7, -w, -l * 0.25, 0, 0); g.fill(); if (rib) { g.strokeStyle = `rgba(235,245,190,${rib})`; g.lineWidth = Math.max(1, w * 0.09); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 0.92); g.stroke(); } g.restore(); };
  const green = (h0, h1, s, l0, l1) => `hsl(${h0 + (h1 - h0) * r()},${s}%,${l0 + (l1 - l0) * r()}%)`;
  const cluster = (n, l, w, R, ...cl) => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R; leaf(Math.cos(a) * d, Math.sin(a) * d, a + Math.PI / 2 + (r() - 0.5) * 1.7, l * (0.7 + 0.6 * r()), w * (0.7 + 0.6 * r()), green(...cl)); } };
  at(0, () => cluster(74, 36, 9, 92, 92, 140, 34, 20, 44)); at(1, () => cluster(190, 19, 5, 104, 84, 128, 36, 20, 46));
  at(2, () => { const col = green(105, 125, 40, 26, 32); leaf(0, 122, 0, 244, 66, col, 0.5); g.strokeStyle = 'rgba(10,30,10,.35)'; g.lineWidth = 2; for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const y = 100 - i * 15; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * 30, y - 10, s * 62, y - 34); g.stroke(); } });
  at(3, () => { g.strokeStyle = '#3c4a1e'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 127); g.lineTo(0, -122); g.stroke(); for (let i = 0; i < 40; i++) { const y = 116 - i * 5.9, w = 74 * Math.sin(Math.min(1, (i + 3) / 13) * Math.PI / 2) * (1 - i / 43); for (const s of [-1, 1]) leaf(0, y, s * 1.2, w + 5, 4.2, green(88, 120, 42, 24, 44), 0); } });
  at(4, () => { g.strokeStyle = '#51602c'; g.lineWidth = 3; g.beginPath(); g.moveTo(-40, 124); g.quadraticCurveTo(-30, -30, 70, -100); g.stroke(); for (let i = 0; i < 9; i++) { const t = 0.22 + i * 0.092, x = -40 * (1 - t) ** 2 - 60 * t * (1 - t) + 70 * t * t, y = 124 * (1 - t) ** 2 - 60 * t * (1 - t) - 100 * t * t, s = 30 * (1.1 - t * 0.55), ox = x + (i % 2 ? 16 : -16), oy = y + 8; const hue = 300 + 24 * r(); for (let k = 0; k < 5; k++) leaf(ox, oy, k / 5 * TAU + 0.3 * r(), s, s * 0.52, `hsl(${hue},${34 + 20 * r()}%,${76 + 14 * r()}%)`, 0.12); leaf(ox, oy, Math.PI, s * 0.6, s * 0.3, `hsl(${hue + 14},70%,48%)`, 0); g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(ox, oy, s * 0.13, 0, TAU); g.fill(); } });
  at(5, () => { g.strokeStyle = '#2e3418'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -128); g.lineTo(0, 128); g.stroke(); for (let i = 0; i < 44; i++) { const y = -124 + i * 5.7; leaf((r() - 0.5) * 6, y, (i % 2 ? 1 : -1) * (2.0 + 0.5 * r()), 26 + 14 * r(), 9, green(90, 125, 36, 20, 40)); } });
  at(6, () => { g.fillStyle = '#3a4c22'; g.fillRect(-128, -128, 256, 256); }); at(7, () => { g.fillStyle = '#26361a'; g.fillRect(-128, -128, 256, 256); });
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data;                                     // see-through pixels carry the tile's own mean colour: no pale edge when small
  for (let n = 0; n < 8; n++) { let R = 0, G = 0, B = 0, k = 0; const X = (n % 4) * T, Y = (n >> 2) * T; for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const i = ((Y + y) * c.width + X + x) * 4; if (d[i + 3] > 200) { R += d[i]; G += d[i + 1]; B += d[i + 2]; k++; } } for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const i = ((Y + y) * c.width + X + x) * 4; if (d[i + 3] < 120) { d[i] = R / k; d[i + 1] = G / k; d[i + 2] = B / k; } } }
  const out = new Uint8Array(d.length), W = c.width * 4; for (let y = 0; y < c.height; y++) out.set(d.subarray(y * W, y * W + W), (c.height - 1 - y) * W);
  const t = new THREE.DataTexture(out, c.width, c.height); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const uvOf = (n, u, v, e = 0.012) => [((n % 4) + e + u * (1 - 2 * e)) / 4, (1 - (n >> 2) + e + v * (1 - 2 * e)) / 2];
/** Cards and tubes with one leaf picture. */
export class Leafy {
  constructor() { this.p = []; this.n = []; this.t = []; this.o = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, uv, occ = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(uv[0], uv[1]); this.o.push(occ); return this.count - 1; }
  /** a card centred at p facing f; its light as if it lay on a ball round c */
  card(p, f, up, w, h, tile, c = null, occ = 0, soft = 0.8) { const r = V().crossVectors(up, f).normalize(), u = V().crossVectors(f, r).normalize(), b = this.count; for (const [a, d] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const q = p.clone().addScaledVector(r, a * w / 2).addScaledVector(u, (d - 0.5) * h); this.vert(q, c ? q.clone().sub(c).normalize().lerp(f, 1 - soft).normalize() : f, uvOf(tile, (a + 1) / 2, d), occ); } this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  /** a blade along a line of points with a width */
  blade(pts, side, wid, tile, occ = 0) { let q = -1; pts.forEach((p, k) => { const t = k / (pts.length - 1), d = (pts[k + 1] || p).clone().sub(pts[k - 1] || p).normalize(), n = V().crossVectors(side, d).normalize(); if (n.y < 0) n.negate(); const b = this.count, w = Array.isArray(wid) ? wid[k] : wid; for (const s of [-1, 1]) this.vert(p.clone().addScaledVector(side, s * w), n, uvOf(tile, (s + 1) / 2, t), occ); if (q >= 0) this.i.push(q, q + 1, b + 1, q, b + 1, b); q = b; }); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('aO', new THREE.Float32BufferAttribute(this.o, 1)); g.setIndex(this.i); return g; }
}
/** Leaves: lit softly from both sides, and the low sun comes a little through them. */
export function leafMaterial(map, { through = 0.6, sun = V(0, 0.1, -1), sunColor = 0xffa050, wind = 0.002, color = 0xffffff, uTime, dark = 0.8 } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide, color }), u = { uThr: { value: new THREE.Color(sunColor).multiplyScalar(through) }, uSd: { value: sun.clone().normalize() }, uT: uTime || { value: 0 }, uWd: { value: new THREE.Vector2(wind, dark) } };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute float aO; varying float vO; varying vec3 vLw; uniform float uT; uniform vec2 uWd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vO = aO; { float w = uWd.x * transformed.y; transformed.x += w * sin( uT * 1.3 + position.y ); }').replace('#include <project_vertex>', '#include <project_vertex>\n vLw = ( mvPosition.xyz - viewMatrix[3].xyz ) * mat3( viewMatrix );');
    sh.fragmentShader = 'varying float vO; varying vec3 vLw; uniform vec3 uThr, uSd; uniform vec2 uWd;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', `{ float oc = 1.0 - uWd.y * vO; outgoingLight *= oc; vec3 lv = normalize( vLw - cameraPosition ), nw = inverseTransformDirection( normal, viewMatrix ); float th = pow( max( dot( lv, uSd ), 0.0 ), 5.0 ) * 0.8 + 0.12; outgoingLight += diffuseColor.rgb * vec3( 1.1, 1.0, 0.45 ) * uThr * th * oc * oc * smoothstep( -0.7, 0.6, dot( nw, uSd ) + 0.35 * nw.y ); }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'leafy2'; return m;
}
const ball = r => { const y = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - y * y); return V(Math.cos(a) * s, y, Math.sin(a) * s); };
/** A clump of crown: cards on a flattened ball, darker below and within. */
export function clump(B, r, c, R, flat, n, size, tile, C = null) { for (let i = 0; i < n; i++) { const d = ball(r); if (d.y < -0.35 && r() < 0.7) d.y *= -1; const k = 0.72 + 0.32 * r(), p = V(c.x + d.x * R * k, c.y + d.y * R * flat * k, c.z + d.z * R * k), f = d.clone().lerp(ball(r), 0.5).normalize(), z = size * (0.75 + 0.5 * r()); B.card(p, f, V(0, 1, 0.01), z, z, tile, C || V(c.x, c.y - R * flat * 0.5, c.z), Math.min(1, Math.max(0, 0.55 - d.y * 0.7))); } }
/** A great tree of the wet forest seen from afar: -> { leaves, wood }.  kind 0 umbrella above the rest, 1 broad dome, 2 tall and narrow.  About 40 m at scale 1. */
export function forestTree(seed, kind = 0, k = 1, z = 1) {
  const r = mulberry32(seed), B = new Leafy(), W = []; const H = [30, 22, 27][kind], add = (x, y, z, R, f, n, s) => clump(B, r, V(x, y, z), R, f, Math.round(n * k), s * z, r() < 0.3 ? TILE.fine : TILE.crown);
  if (kind === 0) for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), d = i ? 4.5 + 5.5 * r() : 0, y = H + 3 + 3.6 * r() - d * 0.28; add(Math.cos(a) * d, y, Math.sin(a) * d, 3.2 + 1.7 * r(), 0.42, 26, 2.7); W.push([V(0, H * 0.72, 0), V(Math.cos(a) * d * 0.5, H * 0.92, Math.sin(a) * d * 0.5), V(Math.cos(a) * d, y - 0.6, Math.sin(a) * d)]); }
  if (kind === 1) for (let i = 0; i < 11; i++) { const a = i * 2.4 + r(), d = i < 2 ? 1.5 : 3.6 + 3.4 * r(), y = H + 4 - d * 0.75 + 2 * r() - (i % 3) * 1.5; add(Math.cos(a) * d, y, Math.sin(a) * d, 3.4 + 1.6 * r(), 0.72, 24, 2.7); }
  if (kind === 2) for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), d = 0.8 + 2.4 * r(), y = 12 + i * 2.35; add(Math.cos(a) * d, y, Math.sin(a) * d, 2.4 + 1.3 * r(), 0.75, 20, 2.3); }
  return { leaves: B.build(), limbs: W, H };
}
/** A palm: a ringed, leaning trunk and long fronds of narrow leaves that hang.  -> { trunk: points and radii, fronds } */
export function palm(seed, { h = 12, fronds = 26, L = 4.4, leaflets = 26, lean = 1.6, width = 0.055, dead = 0 } = {}) {
  const r = mulberry32(seed), B = new Leafy(), bx = (r() - 0.5) * 2 * lean, bz = (r() - 0.5) * 1.4 * lean, at = t => V(bx * t * t, h * t, bz * t * t), pts = []; for (let i = 0; i <= 14; i++) pts.push(at(i / 14)); const top = at(1);
  for (let k = 0; k < fronds; k++) { const q = k / fronds, a = k * 2.39996 + r() * 0.25, up = 1.35 - 2.15 * Math.pow(q, 0.95), LL = L * (0.82 + 0.3 * r()), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), tw = (r() - 0.5) * 0.7;
    const P = t => top.clone().addScaledVector(d, LL * t * (1 - 0.22 * t) * Math.cos(Math.max(0, up) * 0.55)).add(V(0, LL * (up * t * 0.72 - (0.62 + 0.15 * r()) * t * t), 0)), rib = []; for (let j = 0; j <= 7; j++) rib.push(P(j / 7)); B.blade(rib, s, [0.07, 0.06, 0.05, 0.045, 0.04, 0.03, 0.02, 0.01], TILE.frond, 0.2);
    for (let j = 1; j < leaflets; j++) for (const sd of [-1, 1]) { const t = 0.10 + 0.88 * j / leaflets, p = rib[Math.min(6, Math.floor(t * 7))].clone().lerp(rib[Math.min(7, Math.floor(t * 7) + 1)], t * 7 - Math.floor(t * 7)), w = LL * 0.235 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.83 + 0.15)), 0.7) * (0.9 + 0.2 * r());
      const e = p.clone().addScaledVector(s, sd * w * 0.82).addScaledVector(d, w * 0.55).add(V(0, -w * (0.40 + 0.35 * t + sd * tw * 0.3), 0)), m = p.clone().lerp(e, 0.5).add(V(0, w * 0.12, 0)), b = B.count, N = V(s.x * sd * 0.35, 1, s.z * sd * 0.35).normalize(), al = d.clone().multiplyScalar(width * (0.8 + 0.4 * r())), oc = 0.45 * q + 0.1, uv = uvOf(TILE.frond, 0.5, 0.5);
      B.vert(p.clone().sub(al), N, uv, oc + 0.2); B.vert(p.clone().add(al), N, uv, oc + 0.2); B.vert(m.clone().add(al), N, uv, oc); B.vert(m.clone().sub(al), N, uv, oc); B.vert(e, N, uv, oc); B.i.push(b, b + 1, b + 2, b, b + 2, b + 3, b + 3, b + 2, b + 4); } }
  return { pts, fronds: B.build(), top };
}
/** Ferns, broad-leaved plants, orchids: small things near the eye. */
export function smallPlant(kind, seed) { const r = mulberry32(seed), B = new Leafy();
  if (kind === 'fern') for (let k = 0; k < 13; k++) { const a = k * 2.4 + r() * 0.4, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), L = 0.9 + 0.5 * r(), up = 1.1 - 0.7 * k / 13, P = []; for (let j = 0; j <= 7; j++) { const t = j / 7; P.push(d.clone().multiplyScalar(L * t).setY(L * (up * t - 0.95 * t * t))); } B.blade(P, s, 0.20, TILE.fern, 0.25 + 0.3 * k / 13); }
  if (kind === 'broad') for (let k = 0; k < 9; k++) { const a = k * 2.4 + r() * 0.4, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), L = 1.0 + 0.6 * r(), up = 1.5 - 0.9 * k / 9, P = []; for (let j = 0; j <= 7; j++) { const t = j / 7; P.push(d.clone().multiplyScalar(0.1 + L * t * 0.85).setY(L * (up * t - 0.8 * t * t))); } B.blade(P, s, 0.21, TILE.broad, 0.15 + 0.3 * k / 9); }
  if (kind === 'orchid') { for (let k = 0; k < 6; k++) { const a = k * 2.4 + r(), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), P = []; for (let j = 0; j <= 4; j++) { const t = j / 4; P.push(d.clone().multiplyScalar(0.34 * t).setY(0.2 * t - 0.25 * t * t)); } B.blade(P, s, 0.05, TILE.broad, 0.3); } for (let k = 0; k < 4; k++) { const a = k * 1.7 + r(), f = V(Math.cos(a), 0.2, Math.sin(a)).normalize(); B.card(V(Math.cos(a + 1.2) * 0.16, 0.14 - 0.05 * k, Math.sin(a + 1.2) * 0.16), f, V(0, 1, 0), 0.52, 0.52, TILE.orchid, null, 0); } }
  return B.build(); }
/** A curtain of hanging stems from a line of points. */
export function hanging(seed, list) { const r = mulberry32(seed), B = new Leafy(); for (const { at, len, w = 0.16, tile = TILE.vine } of list) { const a = r() * TAU, n = Math.max(1, Math.round(len / 1.1)); for (const q of [0, 1.57]) { const s = V(Math.cos(a + q), 0, Math.sin(a + q)); for (let k = 0; k < n; k++) { const y0 = at[1] - k * len / n, y1 = at[1] - (k + 1) * len / n, x = j => at[0] + Math.sin(j * 0.9 + a) * 0.05; B.blade([V(x(k + 1), y1, at[2]), V(x(k), y0, at[2])], s, w * (1 - 0.4 * k / n), tile, 0.35); } } } return B.build(); }
