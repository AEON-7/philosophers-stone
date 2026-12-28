// What the dojo and the cave share: a sky for the first hour of the day, a mountain worn by water, a sea of cloud, banks of
// mist, snow laid on any stone of the kit, pines.  Nothing here is a picture: noise, geometry and shaders only.
import { THREE } from '../../core/engine.js';
import { fogSunUniform } from '../../core/glsl.js';
import { MeshBuilder, mulberry32, prep, merge, place, fixWinding, TAU } from '../../core/geo.js';
import { mergeVertices } from '../../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { taperedTube } from '../warroom-parts.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const M4 = (p, rot = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Array.isArray(s) ? V(...s) : V(s, s, s));

// ------------------------------------------------------------------ noise on the processor
export function makeNoise(seed) {
  const r = mulberry32(seed), P = new Uint16Array(512), G = new Float32Array(256); const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]; for (let i = 0; i < 256; i++) G[i] = r() * 2 - 1;
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  const n3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z), a = X & 255, b = Y & 255, c = Z & 255;
    const h = (i, j, k) => G[P[P[P[(a + i) & 255] + ((b + j) & 255)] + ((c + k) & 255)] & 255];
    return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w); };
  const fbm = (x, y, z, o = 5) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * n3(x, y, z); a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s; };
  const ridge = (x, z, o = 6) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(n3(x, i * 7.3, z)) * 1.6; n = Math.max(0, n) ** 2 * w; w = Math.min(1, n * 1.6); s += a * n; a *= 0.5; x = x * 2.07 + 5.3; z = z * 2.07 + 11.9; } return s; };
  return { n3, fbm, ridge };
}

// ------------------------------------------------------------------ the sky of the first hour: stars above, the coming sun below
const SKY_F = /* glsl */`
uniform vec3 uZenith, uMid, uLow, uGlow, uFog, uFogSun, uSun, uSunC, uStar; uniform float uTime, uStarLow, uStarHigh, uGal, uDisc, uEnv, uCloud, uK; uniform sampler2D uNoiseA; uniform vec3 uGalN;
varying vec3 vDir;
float h31( vec3 p ){ p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 h33( vec3 p ){ p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float sPx;                                                                 // taken once, outside every branch: a derivative inside one is undefined
vec3 stars( vec3 d, float sc, float thr, float size ){
  vec3 p = d * sc, id = floor( p ), o = h33( id ); float r = h31( id + 7.7 ); if ( r < thr ) return vec3( 0.0 );
  float dist = length( fract( p ) - ( 0.25 + 0.5 * o ) ), px = sPx * sc;
  float m = pow( max( r - thr, 0.0 ) / ( 1.0 - thr ), 3.0 ), w = max( px * 0.62, 0.014 ) * size * ( 0.75 + 0.9 * m );
  vec3 c = mix( vec3( 0.68, 0.80, 1.0 ), vec3( 1.0, 0.80, 0.58 ), smoothstep( 0.35, 1.0, o.z ) );
  return c * exp( - dist * dist / ( w * w ) ) * ( 0.30 + 2.2 * m ) * ( 0.8 + 0.2 * sin( uTime * ( 1.0 + 3.0 * o.x ) + o.y * 40.0 ) );
}
void main(){
  vec3 d = normalize( vDir ); sPx = length( fwidth( d ) ); float h = d.y, hp = max( h, 0.0 );
  float s = dot( d, uSun ), ts = clamp( dot( normalize( d.xz + 1e-5 ), normalize( uSun.xz + 1e-5 ) ) * 0.5 + 0.5, 0.0, 1.0 );
  vec3 c = mix( uLow, uMid, smoothstep( 0.0, 0.30, hp ) ); c = mix( c, uZenith, smoothstep( 0.16, 0.80, hp ) );
  c += uGlow * exp( - hp * mix( 16.0, 5.5, pow( ts, 3.0 ) ) ) * ( 0.04 + 0.96 * pow( ts, 5.0 ) );
  c += uSunC * ( pow( max( s, 0.0 ), 48.0 ) * 0.22 + pow( max( s, 0.0 ), 900.0 ) * 0.9 ) * ( 1.0 - uEnv * 0.6 );
  // long thin clouds, lit from below on the sun's side
  vec2 q = d.xz / ( hp + 0.10 ) * 0.055; float n = texture( uNoiseA, q * vec2( 1.1, 3.1 ) + 0.13 ).r * 0.6 + texture( uNoiseA, q * vec2( 3.3, 9.7 ) + 0.4 ).g * 0.4;
  float cl = smoothstep( 0.50, 0.78, n ) * smoothstep( 0.005, 0.05, h ) * smoothstep( 0.40, 0.10, h ) * uCloud;
  c = mix( c, mix( uMid * 0.8, uGlow * 1.1 + uMid * 0.4, pow( ts, 3.0 ) ), cl * 0.8 );
  if ( uEnv < 0.5 ) {
    float vis = smoothstep( uStarLow, uStarHigh, h ) * ( 1.0 - cl ) * ( 1.0 - 0.85 * pow( max( s, 0.0 ), 6.0 ) );
    float g = dot( d, uGalN ), band = exp( - g * g * 26.0 ); vec3 t = normalize( cross( uGalN, vec3( 0.3, 0.1, 0.9 ) ) ), b = cross( uGalN, t ); vec2 gq = vec2( atan( dot( d, b ), dot( d, t ) ) * 0.95, g * 1.3 );
    float gn = texture( uNoiseA, gq * 0.45 ).r * 0.7 + texture( uNoiseA, gq * 1.1 + 0.3 ).r * 0.3, dust = smoothstep( 0.40, 0.66, texture( uNoiseA, gq * vec2( 0.5, 1.1 ) + 0.61 ).r ) * exp( - g * g * 130.0 );
    vec3 gal = mix( vec3( 0.34, 0.42, 0.86 ), vec3( 0.95, 0.74, 0.62 ), smoothstep( 0.25, 1.0, band * gn * 1.5 ) ) * band * smoothstep( 0.24, 0.78, gn ) * ( 1.0 - 0.82 * dust );
    vec3 st = stars( d, 80.0, 0.9955, 1.1 ) * 1.2 + stars( d, 170.0, 0.9925, 0.9 ) * 0.7 + stars( d, 300.0, 0.986 - 0.045 * band, 0.8 ) * ( 0.22 + 0.36 * band );
    c += ( st * 1.5 + gal * uGal * 0.26 ) * vis;
    float ms = acos( clamp( dot( d, uStar ), -1.0, 1.0 ) );                                            // the morning star
    c += vec3( 1.0, 0.95, 0.86 ) * ( exp( - ms * ms * 260000.0 ) * 16.0 + exp( - ms * 210.0 ) * 0.34 + exp( - ms * 34.0 ) * 0.05 ) * step( 0.001, uStar.y );
    c += uSunC * smoothstep( 0.99990, 0.99994, s ) * uDisc;
  }
  c = mix( c, uFog + uFogSun * pow( ts, 4.0 ), smoothstep( 0.045, -0.01, h ) );
  gl_FragColor = vec4( c * uK, 1.0 );
}`;
export function dawnSky(engine, M, o = {}) {
  const C = h => ({ value: new THREE.Color(h) }), D = a => ({ value: V(...a).normalize() });
  const u = { uZenith: C(o.zenith ?? 0x070b24), uMid: C(o.mid ?? 0x24305f), uLow: C(o.low ?? 0x6a6a9a), uGlow: C(o.glow ?? 0xffa070), uFog: C(o.fog ?? 0x3a4468), uFogSun: { value: new THREE.Color(o.fogSun ?? 0x000000) },
    uSun: D(o.sun ?? [1, 0.05, -0.2]), uSunC: { value: new THREE.Color(o.sunColor ?? 0xffc890).multiplyScalar(o.sunK ?? 1) }, uStar: { value: o.star ? V(...o.star).normalize() : V(0, -1, 0) }, uTime: { value: 0 },
    uStarLow: { value: o.starLow ?? 0.08 }, uStarHigh: { value: o.starHigh ?? 0.45 }, uGal: { value: o.galaxy ?? 0.5 }, uGalN: D(o.galaxyNormal ?? [0.7, 0.35, 0.6]), uDisc: { value: o.disc ?? 0 }, uEnv: { value: 0 }, uCloud: { value: o.cloud ?? 1 }, uK: { value: 1 }, uNoiseA: { value: M.noise.A } };
  const vert = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = p.xyww; }';
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: SKY_F, uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1400, 64, 32), mat); mesh.frustumCulled = false; mesh.renderOrder = -1000;
  u.uEnv.value = 1; const s = new THREE.Scene(), e = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat); s.add(e); const env = engine.envFromScene(s, 0.03); u.uEnv.value = 0; s.remove(e); e.geometry.dispose(); mesh.userData.onDispose = () => env.dispose();
  return { object: mesh, env, uniforms: u, sunDir: u.uSun.value, update(t, cam) { u.uTime.value = t; mesh.position.copy(cam.position); mesh.updateMatrix(); } };
}

// ------------------------------------------------------------------ a mountain: ridged noise, then worn by falling water
/** o: { n, size, height(x, z, N) , sun, drops, seed }  ->  { H, at(x,z), n, size }   x, z from -size/2 to size/2 */
export function wornLand({ n = 420, size = 3000, height, drops = 90000, seed = 5 }) {
  const N = makeNoise(seed), H = new Float32Array(n * n), c = size / (n - 1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = height(-size / 2 + i * c, -size / 2 + j * c, N);
  const r = mulberry32(seed + 1), K = 1 / c;
  for (let k = 0; k < drops; k++) {                                              // each drop runs down, takes a little and lays it down again
    let x = 2 + r() * (n - 5), y = 2 + r() * (n - 5), dx = 0, dy = 0, v = 1, w = 1, sed = 0;
    for (let s = 0; s < 46; s++) {
      const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, i = Y * n + X, a = H[i], b = H[i + 1], e = H[i + n], f = H[i + n + 1];
      const gx = ((b - a) * (1 - fy) + (f - e) * fy) * K, gy = ((e - a) * (1 - fx) + (f - b) * fx) * K, h = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + e * (1 - fx) * fy + f * fx * fy;
      dx = dx * 0.25 - gx * 0.75; dy = dy * 0.25 - gy * 0.75; const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l;
      const nx = x + dx, ny = y + dy; if (nx < 2 || ny < 2 || nx > n - 3 || ny > n - 3) break;
      const X2 = Math.floor(nx), Y2 = Math.floor(ny), gX = nx - X2, gY = ny - Y2, i2 = Y2 * n + X2, h2 = H[i2] * (1 - gX) * (1 - gY) + H[i2 + 1] * gX * (1 - gY) + H[i2 + n] * (1 - gX) * gY + H[i2 + n + 1] * gX * gY, dh = (h2 - h) * K;
      const cap = Math.max(-dh, 0.02) * v * w * 5;
      let m; if (sed > cap || dh > 0) m = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.25; else m = -Math.min((cap - sed) * 0.28, -dh);
      sed -= m; m *= c; H[i] += m * (1 - fx) * (1 - fy); H[i + 1] += m * fx * (1 - fy); H[i + n] += m * (1 - fx) * fy; H[i + n + 1] += m * fx * fy;
      v = Math.sqrt(Math.max(0.05, v * v - dh * 3)); w *= 0.975; x = nx; y = ny;
    }
  }
  const at = (x, z) => { const X = Math.min(n - 2, Math.max(0, (x + size / 2) / c)), Y = Math.min(n - 2, Math.max(0, (z + size / 2) / c)), i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, k = j * n + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v; };
  return { H, n, size, cell: c, at };
}
/** The mesh of a worn land, with the sun's own shadow over it worked out once (aSun).  keep(x,z): what is ever seen. */
export function landMesh(land, { sun, keep = () => true, step = 1, soft = 0.03 }) {
  const { H, n, cell, size } = land, m = Math.floor((n - 1) / step) + 1, pos = new Float32Array(m * m * 3), lit = new Float32Array(m * m), nor = new Float32Array(m * m * 3), idx = [], hs = Math.hypot(sun.x, sun.z), sx = sun.x / hs, sz = sun.z / hs, tan = sun.y / hs;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const a = i * step, b = j * step, k = j * m + i, h = H[b * n + a], x = -size / 2 + a * cell, z = -size / 2 + b * cell; pos.set([x, h, z], k * 3);
    const L = H[b * n + Math.max(0, a - 1)], R = H[b * n + Math.min(n - 1, a + 1)], U = H[Math.max(0, b - 1) * n + a], D = H[Math.min(n - 1, b + 1) * n + a]; nor.set(V(L - R, 2 * cell, U - D).normalize().toArray(), k * 3);
    let g = 1; if (keep(x, z)) for (let s = 1; s < 260; s++) { const px = a + sx * s, pz = b + sz * s; if (px < 0 || pz < 0 || px >= n - 1 || pz >= n - 1) break; const hh = H[Math.round(pz) * n + Math.round(px)], over = (h + tan * s * cell - hh) / (s * cell); g = Math.min(g, smooth(-soft * 0.4, soft, over)); if (g <= 0) break; }
    lit[k] = g;
  }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const k = j * m + i; if (keep(pos[k * 3], pos[k * 3 + 2])) idx.push(k, k + m, k + 1, k + 1, k + m, k + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aSun', new THREE.BufferAttribute(lit, 1)); g.setIndex(idx); return g;
}
/** Rock and snow under a low sun: warm where the sun strikes, blue in its own shade.  Its light is its own; the realm's lamps do not reach it. */
export function mountainMaterial(M, o = {}) {
  const C = (h, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) });
  return new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), fogSunP: fogSunUniform, uNoiseA: { value: M.noise.A }, uNoiseN: { value: M.noise.N }, uSun: { value: o.sun.clone().normalize() }, uSunC: C(o.sunColor ?? 0xff9a78, o.sunK ?? 2), uSky: C(o.sky ?? 0x3a4c8c, o.skyK ?? 0.5), uRock: C(o.rock ?? 0x3a3438), uSnow: C(o.snow ?? 0xe8ecf6), uLine: { value: o.snowLine ?? 120 }, uMist: C(o.mist ?? 0x3a4468), uMistY: { value: new THREE.Vector2(o.mistLow ?? 0, o.mistHigh ?? 0) } },
    vertexShader: `attribute float aSun; varying float vS; varying vec3 vP, vN;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vS = aSun; vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uSunC, uSky, uRock, uSnow, uMist; uniform vec2 uMistY; uniform float uLine; uniform sampler2D uNoiseA, uNoiseN; varying float vS; varying vec3 vP, vN;
      #include <common>
      #include <fog_pars_fragment>
      void main(){
        vec3 n = normalize( vN ); vec2 q = vP.xz; vec4 a = texture2D( uNoiseA, q * 0.0031 ), b = texture2D( uNoiseA, q * 0.013 + vP.y * 0.004 ), e = texture2D( uNoiseA, vec2( q.x + q.y, vP.y * 1.6 ) * 0.012 );
        vec2 g1 = texture2D( uNoiseN, q * 0.0062 ).ba * 2.0 - 1.0, g2 = texture2D( uNoiseN, q * 0.021 + vP.y * 0.006 ).ba * 2.0 - 1.0;
        n = normalize( n - vec3( g1.x + g2.x * 0.7, 0.0, g1.y + g2.y * 0.7 ) * 0.30 );
        float sn = smoothstep( 0.32, 0.52, n.y + ( b.g - 0.5 ) * 0.45 + ( a.r - 0.5 ) * 0.25 + 0.10 ) * smoothstep( uLine - 60.0, uLine + 90.0, vP.y + ( a.g - 0.5 ) * 160.0 );
        vec3 alb = mix( uRock * mix( 0.55, 1.25, e.g ) , uSnow * mix( 0.88, 1.0, b.r ), sn );
        float nl = max( dot( n, uSun ), 0.0 ); nl = mix( nl, max( ( dot( n, uSun ) + 0.25 ) / 1.25, 0.0 ), sn * 0.5 );
        vec3 c = alb * ( uSunC * nl * vS + uSky * ( 0.35 + 0.65 * n.y ) + uSunC * 0.035 * ( 0.5 + 0.5 * dot( n, vec3( uSun.x, 0.0, uSun.z ) ) ) );
        c = mix( c, uMist, ( 1.0 - smoothstep( uMistY.x, uMistY.y + 1e-3, vP.y + ( a.r - 0.5 ) * 60.0 ) ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }` });
}

// ------------------------------------------------------------------ mist: soft upright banks
export function mistBank(M, { w, h, color = 0x6a78a8, opacity = 0.5, seed = 0, stretch = 1, low = 0.0 }) {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { uNoiseA: { value: M.noise.A }, uC: { value: new THREE.Color(color) }, uO: { value: opacity }, uS: { value: seed }, uR: { value: w / h * 0.22 * stretch }, uL: { value: low } },
    vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vD = - mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uNoiseA; uniform vec3 uC; uniform float uO, uS, uR, uL; varying vec2 vU; varying float vD; void main(){ vec2 q = vec2( vU.x * uR, vU.y * 0.25 ) + uS; float n = texture2D( uNoiseA, q ).r * 0.62 + texture2D( uNoiseA, q * 3.1 + 0.2 ).g * 0.38; float top = 0.30 + 0.75 * ( n - 0.25 ); float a = smoothstep( top + 0.24, top - 0.30, vU.y ) * smoothstep( 0.0, 0.16 + uL, vU.y ) * smoothstep( 0.0, 0.2, vU.x ) * smoothstep( 1.0, 0.8, vU.x ) * smoothstep( 4.0, 30.0, vD ); gl_FragColor = vec4( uC, a * uO * ( 0.6 + 0.7 * n ) ); }' });
  const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, mat); m.renderOrder = 4; return m;
}

// ------------------------------------------------------------------ additions to the kit's stones
/** Runs `code` at the end of a kit material's surface body (in scope: albedo's result diffuseColor, nW, w, grad, bump, cav, vWPos, wea). */
export function patched(M, name, opts, tag, code, uniforms = {}, pars = '', leaf = false) {
  const m = M.get(name, { ...opts, patch: tag }); if (m.userData.patchTag) return m; m.userData.patchTag = tag;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = sh => { prev(sh); Object.assign(sh.uniforms, uniforms); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + pars).replace('ldCav = cav;', code + '\nldCav = cav;'); if (leaf) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey = () => key + '|' + tag; return m;
}
/** Snow lying where a surface looks up.  k: how much of it is covered. */
export const snowy = (M, name, opts, k = 0.6, lo = 0.55, leaf = false) => patched(M, name, opts, 'snow' + k + '-' + lo, /* glsl */`
  { vec4 s1 = triA( vWPos * 0.11, vec3( 0.0, 1.0, 0.0 ), 1.0 ), s2 = triA( vWPos * 0.9, vec3( 0.0, 1.0, 0.0 ), 1.0 );
    float sn = smoothstep( 0.5, 0.62, ( s1.r * 0.75 + s2.r * 0.25 ) + ( ${k.toFixed(2)} - 0.5 ) * 0.9 - wea * 0.5 ) * smoothstep( ${lo.toFixed(2)}, ${(lo + 0.2).toFixed(2)}, nW.y );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.80, 0.85, 0.95 ) * mix( 0.9, 1.0, s2.r ), sn ); roughnessFactor = mix( roughnessFactor, 0.75, sn ); metalnessFactor *= 1.0 - sn; bump = mix( bump, 0.12, sn ); cav *= 1.0 - sn; }`, {}, '', leaf);

/** A garden stone: a boulder split along a few planes, then weathered. */
export function boulder(r, seed, tall = 1) {
  const N = makeNoise(seed + 300), q = mulberry32(seed), g = prep(mergeVertices(strip(new THREE.IcosahedronGeometry(1, 28)), 1e-4)), p = g.attributes.position, cut = [], v = V();
  for (let k = 0; k < 9; k++) { const a = q() * TAU, y = -0.15 + q() * 1.0; cut.push([V(Math.cos(a) * Math.sqrt(Math.max(0, 1 - y * y)), y, Math.sin(a) * Math.sqrt(Math.max(0, 1 - y * y))).normalize(), 0.62 + 0.26 * q()]); }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cut) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * 0.9); } const k = 1 + 0.16 * N.fbm(v.x * 1.7, v.y * 1.7, v.z * 1.7, 5) + 0.05 * Math.abs(N.fbm(v.x * 6, v.y * 3, v.z * 6, 3)); p.setXYZ(i, v.x * k * r * 1.1, v.y * k * r * tall + r * 0.22, v.z * k * r); }
  g.computeVertexNormals(); const o = g.attributes.aOcc; for (let i = 0; i < p.count; i++) o.setX(i, 0.6 * Math.max(0, 1 - p.getY(i) / (0.4 * r))); return g;
}
const strip = g => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
export function instanced(geo, mat, mats, { cast = true, receive = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = receive; im.frustumCulled = false; return im;
}

// ------------------------------------------------------------------ pines, grown the way a garden keeps them: layered pads on a leaning trunk
/** One tuft of needles: blades in a half ball, lit as one soft thing.  aOcc.y = 1 (it can hold snow). */
export function tuftGeometry(seed = 1, blades = 26, len = 0.34) {
  const r = mulberry32(seed), mb = new MeshBuilder();
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996, up = 0.05 + 0.95 * (i + 0.5) / blades, s = Math.sqrt(1 - up * up), d = V(Math.cos(a) * s, up, Math.sin(a) * s), side = V(-Math.sin(a), 0, Math.cos(a)), L = len * (0.75 + 0.5 * r()), w = 0.011;
    const n = d.clone().lerp(V(0, 1, 0), 0.45).normalize(), b = d.clone().multiplyScalar(0.02), e = d.clone().multiplyScalar(L);
    const i0 = mb.v(b.x + side.x * w, b.y, b.z + side.z * w, n.x, n.y, n.z, 0.6, 0), i1 = mb.v(b.x - side.x * w, b.y, b.z - side.z * w, n.x, n.y, n.z, 0.6, 0), i2 = mb.v(e.x, e.y, e.z, n.x, n.y, n.z, 0, 1); mb.tri(i0, i1, i2);
  }
  return mb.build();
}
/** -> { bark: geometry, tufts: Matrix4[] }.  H height; lean: how far the crown stands beside the foot (x, z). */
export function pine({ seed = 1, H = 7, lean = [1.5, 0], pads = 9, density = 70, spread = 1, start = 0.32 }) {
  const r = mulberry32(seed * 97 + 11), bark = [], tufts = [], T = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, sw = Math.sin(t * 5.2 + seed) * 0.42 * (1 - t * 0.4) * H / 7; T.push(V(lean[0] * t * t + sw * 0.8, H * 0.94 * t, lean[1] * t * t + Math.cos(t * 4.4 + seed * 2) * 0.32 * H / 7 * t)); }
  T[0].y = -0.2; bark.push(taperedTube(T, 0.036 * H + 0.03, 0.05, 9, { rough: 0.16, occ: 0.15 }));
  const at = t => { const x = t * 14, i = Math.min(13, Math.floor(x)); return T[i].clone().lerp(T[i + 1], x - i); };
  const pad = (c, R) => {
    const n = Math.round(density * R * R);
    for (let k = 0; k < n; k++) {
      const a = r() * TAU, q = Math.sqrt(r()) * R * (0.82 + 0.18 * Math.sin(a * 5 + seed)), y = 0.36 * R * Math.sqrt(Math.max(0, 1 - (q / R) ** 2)) * (r() < 0.8 ? 1 : r()), tilt = 0.75 * q / R;
      tufts.push(M4([c.x + Math.cos(a) * q, c.y + y, c.z + Math.sin(a) * q], [Math.sin(a) * tilt + (r() - 0.5) * 0.4, r() * 6, -Math.cos(a) * tilt + (r() - 0.5) * 0.4], 0.75 + 0.6 * r()));
    }
  };
  for (let k = 0; k < pads; k++) {
    const t = lerp(start, 0.9, k / Math.max(1, pads - 1)), s = at(t), a = k * 2.3 + seed, L = H * lerp(0.44, 0.14, k / pads) * (0.85 + 0.3 * r()) * spread, e = V(s.x + Math.cos(a) * L, s.y + 0.03 * H + 0.12 * L * (r() - 0.3), s.z + Math.sin(a) * L), mid = s.clone().lerp(e, 0.5).add(V((r() - 0.5) * 0.3, 0.10 * L, (r() - 0.5) * 0.3));
    bark.push(taperedTube([s, s.clone().lerp(mid, 0.5).add(V(0, 0.05 * L, 0)), mid, mid.clone().lerp(e, 0.5).add(V(0, -0.02 * L, 0)), e], 0.014 * H + 0.02, 0.025, 6, { rough: 0.12, occ: 0.2 }));
    const R = H * lerp(0.20, 0.12, k / pads) * (0.85 + 0.35 * r()) * spread; pad(e, R); pad(e.clone().lerp(s, 0.36).add(V((r() - 0.5) * 0.5, 0.04 * H, (r() - 0.5) * 0.5)), R * 0.72); if (R > 0.9) for (const q of [-1, 1]) pad(e.clone().add(V(Math.cos(a + q * 1.4) * R * 0.95, -0.03 * H + r() * 0.1, Math.sin(a + q * 1.4) * R * 0.95)), R * 0.55);
  }
  pad(at(1).add(V(0, 0.02, 0)), H * 0.13 * spread); pad(at(0.93), H * 0.16 * spread);
  return { bark: merge(bark), tufts };
}
/** Someone sitting, veiled and draped: one cloth from crown to ground, no face.  Faces +z.  kind: 'floor' (on the heels) or 'bench' (seat 0.46). */
export function seated({ kind = 'floor', seed = 1, segs = 96, rows = 80, veil = 0.5 } = {}) {
  const R = mulberry32(seed * 31 + 7), ph = R() * 6, tw = (R() - 0.5) * 0.10, nod = 0.02 + 0.05 * R(), big = 0.95 + 0.1 * R();
  //            y     side  depth  z
  const S = kind === 'bench' ? [[0, 0.30, 0.23, 0.36], [0.04, 0.285, 0.21, 0.36], [0.24, 0.255, 0.18, 0.33], [0.42, 0.265, 0.24, 0.27], [0.50, 0.275, 0.38, 0.14], [0.58, 0.265, 0.36, 0.08], [0.66, 0.235, 0.21, 0.0], [0.80, 0.215, 0.165, -0.01], [0.96, 0.235, 0.165, -0.01], [1.05, 0.245, 0.155, -0.005], [1.10, 0.205, 0.14, 0.0], [1.14, 0.120, 0.112, 0.008], [1.175, 0.090, 0.098, 0.014], [1.225, 0.098, 0.116, 0.022], [1.275, 0.099, 0.122, 0.024], [1.32, 0.088, 0.110, 0.022], [1.355, 0.066, 0.084, 0.018], [1.38, 0.038, 0.050, 0.014], [1.39, 0.001, 0.001, 0.012]]
    : [[0, 0.46, 0.44, 0.10], [0.05, 0.45, 0.43, 0.10], [0.16, 0.41, 0.40, 0.08], [0.27, 0.32, 0.31, 0.03], [0.38, 0.245, 0.205, -0.01], [0.52, 0.222, 0.17, -0.02], [0.66, 0.238, 0.165, -0.01], [0.745, 0.245, 0.155, -0.005], [0.79, 0.205, 0.14, 0.0], [0.83, 0.120, 0.112, 0.008], [0.865, 0.090, 0.098, 0.014], [0.915, 0.098, 0.116, 0.022], [0.965, 0.099, 0.122, 0.024], [1.01, 0.088, 0.110, 0.022], [1.045, 0.066, 0.084, 0.018], [1.07, 0.038, 0.050, 0.014], [1.08, 0.001, 0.001, 0.012]];
  const H = S[S.length - 1][0], at = y => { let i = 1; while (i < S.length - 1 && S[i][0] < y) i++; const a = S[i - 1], b = S[i]; let t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); const p = S[Math.max(0, i - 2)], n = S[Math.min(S.length - 1, i + 1)], h = b[0] - a[0], t2 = t * t, t3 = t2 * t; return [1, 2, 3].map(k => { const m0 = (b[k] - p[k]) / (b[0] - p[0]) * h, m1 = (n[k] - a[k]) / (n[0] - a[0]) * h; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1; }); };
  const f = (u, v) => { const y = H * (1 - Math.pow(1 - v, 1.35)), [sx, sz, cz] = at(y), a = u * TAU + Math.PI / 2, c = Math.cos(a), s = Math.sin(a), q = y / H;
    const drape = Math.max(0, 1 - q * 1.02), fo = (0.022 + (kind === 'bench' ? 0.11 : 0.055) * Math.pow(drape, 1.1) * (0.35 + 0.65 * smooth(0.98, 0.7, q))) * (0.62 * (1 - 1.7 * Math.pow(Math.abs(Math.sin(a * 4.5 + ph + 1.8 * q + 0.5 * Math.sin(q * 7 + a * 2))), 0.6)) + 0.34 * Math.cos(a * 11 + ph * 2 - 5 * q + 1.2 * Math.sin(a * 2 + ph)) + 0.3 * Math.cos(a * 3 - ph + 6 * q)) * Math.min(1, (1 - q) * 9);
    const hood = veil * 0.05 * Math.exp(-(((y - (H - 0.24)) / 0.10) ** 2)) * Math.max(0, -s * 0.4 + 0.6), k = 1 + fo * 1.9;
    return V((c * (sx * k + hood) + tw * q * q) * big, y * big, (s * (sz * k + hood * 0.6) + cz + nod * Math.max(0, q - 0.8) * 3) * big); };
  const mb = new MeshBuilder(), e = 2e-3;
  mb.grid(segs, rows, (u, v) => { const n = f(u, Math.min(1, v + e)).sub(f(u, Math.max(0, v - e))).cross(f(u + e, v).sub(f(u - e, v))); if (n.lengthSq() < 1e-18) n.set(0, 1, 0); n.normalize(); const p = f(u, v), [, , cz] = at(p.y); if (n.x * p.x + n.z * (p.z - cz) + n.y * 0.02 < 0) n.negate(); return { p, n, occ: 0.45 * Math.exp(-v * 14) + 0.25 * Math.max(0, -Math.cos((u * TAU + Math.PI / 2) * 7 + ph)) * (1 - v) }; });
  return fixWinding(mb.build());
}
/** A straight forest cedar, for hillsides: few triangles, a ragged outline.  1 m high at scale 1. */
export function cedarGeometry(seed = 1, tiers = 9, seg = 7) {
  const r = mulberry32(seed), mb = new MeshBuilder();
  for (let t = 0; t < tiers; t++) {
    const y0 = 0.12 + 0.80 * t / tiers, y1 = Math.min(1, y0 + 0.17 + 0.05 * r()), R = 0.135 * Math.pow(1 - t / tiers, 0.75) + 0.012, ox = (r() - 0.5) * 0.02, oz = (r() - 0.5) * 0.02, c = [], tip = mb.v(ox * 0.5, t === tiers - 1 ? 1.04 : y1, oz * 0.5, 0, 1, 0, 0.1, 0);
    for (let k = 0; k < seg * 2; k++) { const a = k / seg / 2 * TAU + t * 0.7, q = R * (k % 2 ? 0.45 : 0.8 + 0.5 * r()); c.push(mb.v(ox + Math.cos(a) * q, y0 - (k % 2 ? 0 : 0.035 + 0.03 * r()), oz + Math.sin(a) * q, Math.cos(a) * 0.8, 0.55, Math.sin(a) * 0.8, k % 2 ? 0.8 : 0.35, k % 2 ? 1 : 0)); }
    for (let k = 0; k < seg * 2; k++) mb.tri(tip, c[(k + 1) % (seg * 2)], c[k]);
  }
  return fixWinding(mb.build());
}
export { MeshBuilder, mulberry32, prep, merge, place, fixWinding, TAU, taperedTube };
