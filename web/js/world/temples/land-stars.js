// THE LAND "far-stars": an island of silver dust and dark stone, adrift in open space.  Round the house lies a floor of black glass, so that the stars are underfoot as well as overhead.
// Three golden orbits are let into the glass, and a small light runs on each: the inner one is quicker than the outer one, in the measure in which worlds go round a sun.  No wind, no water, no tree.
import { THREE, V, at, many, mesh, mulberry32, TAU, clamp, lerp, smooth, makeNoise, ringLand, prep, merge } from './lib.js';
import { landStage, brightWater, layWater, flags, taken, footOf, ROAD_END } from './land-parts.js';

const N = makeNoise(83), GLASS = 46.4, SUN = V(0.66, 0.40, 0.46), WORLD = V(-0.52, 0.35, -0.78); let FLAT = 104;
/** The places of talk stand on the dust: the island reaches well beyond the furthest of them. */
export const reach = r => { FLAT = Math.max(106, r + 14); };
const brink = a => FLAT + 74 + 12 * Math.sin(a * 3 + 1.1) + 7 * Math.sin(a * 7 + 0.4) + 3 * Math.sin(a * 17);
/** Old round hollows with soft rims, beyond the places of talk. */
const HOLES = [[0.5, 34, 15], [1.25, 40, 11], [2.35, 32, 17], [3.3, 42, 13], [4.05, 30, 12], [4.9, 40, 18], [5.7, 36, 12]];
export function height(x, z) {
  const r = Math.hypot(x, z); if (r < FLAT) return 0; const a = Math.atan2(z, x), k = smooth(FLAT, FLAT + 24, r); let y = k * (1.6 + 1.6 * N.fbm(x * 0.02, 1, z * 0.02, 3));
  for (const [b, d, s] of HOLES) { const u = Math.hypot(x - Math.cos(b) * (FLAT + d), z - Math.sin(b) * (FLAT + d)) / s; if (u < 1.8) y += k * s * 0.15 * (u < 1 ? u * u * 1.5 - 1.0 : 0.5 * (1 - smooth(1, 1.8, u))); }
  const e = brink(a); return y + 3.2 * smooth(e - 26, e - 4, r) * (0.6 + 0.4 * Math.sin(a * 11)) - 46 * smooth(e, e + 22, r);
}

export const look = { exposure: 1.06, bloom: { strength: 0.30, radius: 0.6, threshold: 0.88 }, grade: { contrast: 1.13, saturation: 1.12, vignette: 0.26, grain: 0.024, shadows: [-0.002, 0.0, 0.012], highlights: [0.010, 0.004, -0.004] } };
export function stage(engine) {
  const st = landStage(engine, { light: SUN, key: 2.9, keyColor: 0xfff0da, rim: 0.85, rimColor: 0x8fb0ff, hemi: 0.30, hemiSky: 0x7f90dc, hemiGround: 0x4a4868, env: 0.62, fog: [0.00005, 0.02], fogColor: 0x0c1030, haze: 0.00004,
    sky: { zenith: 0x02031a, mid: 0x060a2c, low: 0x0c1238, glow: 0x1c2458, fog: 0x0a0e2e, fogSun: 0x141a40, sunColor: 0xfff4e0, sunK: 0.10, starLow: -0.20, starHigh: 0.12, galaxy: 1.75, galaxyNormal: [0.86, 0.15, 0.47], cloud: 0, belt: 0 } }); st.rim.position.set(-50, 46, -60); world(st); return st;
}
/** A great pale world with a ring, low beyond the house: half in its own night.  Drawn on one card in the sky. */
function world(st) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uD: { value: WORLD.clone().normalize() }, uS: { value: 0.135 }, uNoiseA: { value: st.S.noise.A }, uTime: st.S.uniforms.uTime },
    vertexShader: 'uniform vec3 uD; uniform float uS; varying vec2 vU; void main(){ vU = position.xy * 2.5; vec3 x = normalize( cross( uD, vec3( 0.0, 1.0, 0.0 ) ) ), y = cross( x, uD ); vec3 p = uD + ( x * vU.x + y * vU.y ) * uS; vec4 c = projectionMatrix * vec4( mat3( viewMatrix ) * p * 1000.0, 1.0 ); gl_Position = vec4( c.xy, c.w * 0.999999, c.w ); }',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseA; uniform float uTime; varying vec2 vU; void main(){ float r = length( vU ), e = fwidth( r ) + 1e-4, disc = 1.0 - smoothstep( 1.0 - e, 1.0 + e, r ), z = sqrt( max( 0.0, 1.0 - r * r ) ); vec3 n = vec3( vU, z ), L = normalize( vec3( 0.80, 0.36, 0.42 ) );
      // turned by a quarter of a right angle; bands along its own equator
      vec2 q = vec2( vU.x * 0.927 + vU.y * 0.375, - vU.x * 0.375 + vU.y * 0.927 ); float lat = q.y * 0.94 + z * 0.33, lon = atan( q.x, z * 0.94 - q.y * 0.33 ); float w = texture2D( uNoiseA, vec2( lon * 0.10 + uTime * 0.0004, lat * 0.55 ) ).r, b = texture2D( uNoiseA, vec2( 0.31, lat * 0.42 + 0.05 * w ) ).r, f = texture2D( uNoiseA, vec2( lon * 0.35 + uTime * 0.0004, lat * 1.9 ) ).r;
      vec3 c = mix( vec3( 0.16, 0.26, 0.56 ), vec3( 0.62, 0.72, 0.92 ), smoothstep( 0.34, 0.66, b ) ); c = mix( c, vec3( 0.94, 0.84, 0.72 ), 0.55 * smoothstep( 0.52, 0.72, f * 0.6 + b * 0.4 ) ); float day = smoothstep( -0.12, 0.55, dot( n, L ) ), edge = pow( clamp( 1.0 - z, 0.0, 1.0 ), 3.0 );
      vec2 k = vec2( q.x, q.y / 0.30 ); float rl = length( k ), re = fwidth( rl ) + 1e-4, ring = smoothstep( 1.38 - re, 1.38 + re, rl ) * ( 1.0 - smoothstep( 2.28 - re, 2.28 + re, rl ) ); float g = texture2D( uNoiseA, vec2( rl * 0.62, 0.13 ) ).r; ring *= ( 0.30 + 0.70 * smoothstep( 0.32, 0.62, g ) ) * ( 1.0 - 0.85 * smoothstep( 0.035, 0.0, abs( rl - 1.93 ) ) ); float front = step( q.y, 0.0 );
      // the ring's shadow on the world, and the world's shadow on the ring
      float sh = 1.0 - 0.45 * smoothstep( 0.10, 0.02, abs( lat - 0.20 ) ), dark = 1.0 - 0.88 * ( 1.0 - front ) * smoothstep( -0.10, -0.45, q.x ) * smoothstep( 1.25, 0.80, abs( q.y * 2.0 + 0.2 * q.x ) );
      vec3 body = c * ( day * 0.95 * sh + 0.012 ) + vec3( 0.30, 0.50, 1.0 ) * edge * day * 0.55; float aR = ring * 0.86 * ( front + ( 1.0 - front ) * ( 1.0 - disc ) ); vec3 cR = mix( vec3( 0.56, 0.60, 0.78 ), vec3( 0.98, 0.90, 0.78 ), g ) * 0.72 * dark; vec3 air = vec3( 0.22, 0.38, 0.85 ) * 0.42 * exp( - max( r - 1.0, 0.0 ) * 9.0 ) * smoothstep( -0.5, 0.8, dot( vU / max( r, 0.001 ), L.xy ) ) * ( 1.0 - disc );
      vec3 o = mix( body * disc + air, cR, aR ); gl_FragColor = vec4( o, max( disc, aR ) ); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; o.renderOrder = -999; o.name = 'far world'; o.userData.noAO = true; st.scene.add(o);
}

/** A broken stone that drifts: long, with flat faces. */
function shard(seed, detail) { const M = makeNoise(seed), g = prep(new THREE.IcosahedronGeometry(1, detail)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), k = 1 - Math.abs(M.fbm(v.x * 1.3 + 7, v.y * 1.3, v.z * 1.3, 3)), f = 0.55 + 0.55 * k * k; p.setXYZ(i, v.x * f, v.y * f * (v.y > 0 ? 0.62 : 1.25), v.z * f); } g.computeVertexNormals(); return g; }
const posts = () => Array.from({ length: 14 }, (_, i) => (i + 0.5) / 14 * TAU), POST_R = 48.2;

export function lay(T, P) {
  const { S, q, out } = T, r = mulberry32(211), foot = footOf(P), gone = taken(T);
  // the island: silver dust, darker where the stone comes through at the brink
  const dust = [0.25, 0.265, 0.36], stone = [0.12, 0.12, 0.18], tone = (x, z, ny) => { const d = Math.hypot(x, z), e = brink(Math.atan2(z, x)), m = N.n3(x * 0.11, 5, z * 0.11) * 0.5 + 0.5, f = clamp(smooth(e - 18, e + 2, d) + smooth(0.90, 0.66, ny), 0, 1); return [0, 1, 2].map(i => lerp(dust[i] * (0.70 + 0.5 * m), stone[i], f)); }; const gm = S.core.get('grass', { color: 0xffffff, bump: 0.7, scale: 0.7 }); gm.vertexColors = true;
  out.add(mesh(ringLand((x, z) => (Math.hypot(x, z) < GLASS - 0.4 ? -0.3 : height(x, z) - 0.004), tone, { r0: 0, r1: FLAT + 126, na: q > 1 ? 224 : q ? 160 : 104, first: q ? 3 : 4.6, grow: q ? 0.03 : 0.045 }), gm, { cast: false, name: 'island' }));

  // the floor of black glass: it holds the sky, and stars of its own lie deep in it
  layWater(T, new THREE.CircleGeometry(GLASS, q ? 128 : 72).rotateX(-Math.PI / 2), brightWater(S, { color: 0x01020a, ripple: 0.0010, base: 0.13, scale: 0.05, max: 0.95, low: 0x18205a, mid: 0x0a1040, high: 0x040620, moon: SUN, moonColor: 0xfff0da, moonK: 0.5, house: 0xffc890, houseK: 0.30,
    under: /* glsl */`for ( int i = 0; i < 2; i++ ) { float d = 3.0 + 7.0 * float( i ); vec2 Q = vP.xz + bend * d, c = floor( Q * ( 1.9 - 0.7 * float( i ) ) ), f = fract( Q * ( 1.9 - 0.7 * float( i ) ) ) - 0.5; float h = fract( sin( dot( c, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ), h2 = fract( h * 57.31 ), h3 = fract( h * 913.7 ); vec2 o = ( vec2( h2, h3 ) - 0.5 ) * 0.7; float s = exp( - dot( f - o, f - o ) * 420.0 ) * step( 0.62, h ); U += mix( vec3( 0.62, 0.74, 1.0 ), vec3( 1.0, 0.86, 0.66 ), h3 ) * s * ( 0.35 + 1.1 * h2 ) * ( 0.75 + 0.25 * sin( uTime * ( 0.5 + h3 ) + h * 40.0 ) ) * exp( - dist * 0.035 ); }
      float veil = texture2D( uNoiseA, ( vP.xz + bend * 14.0 ) * 0.012 ).r; U += vec3( 0.05, 0.07, 0.20 ) * smoothstep( 0.46, 0.74, veil ) * exp( - dist * 0.02 );` }), -0.014, { name: 'black glass', scale: [0, 0.33, 0.5] });
  const gold = S.get('gold', { roughness: 0.34 }), orbits = [0, 1, 2].map(i => lerp(foot + 5.6, 44.4, i / 2)); { const g = [...orbits.map(R => prep(new THREE.RingGeometry(R - (q ? 0.05 : 0.10), R + (q ? 0.05 : 0.10), q ? 160 : 96, 1).rotateX(-Math.PI / 2))), prep(new THREE.RingGeometry(GLASS - 0.22, GLASS + 0.22, q ? 160 : 96, 1).rotateX(-Math.PI / 2).translate(0, 0.006, 0))]; out.add(mesh(merge(g), gold, { cast: false, name: 'orbits' })); }
  flags(T, { from: P.stepsEnd + 0.2, to: ROAD_END + 2, w: 4.4, row: 1.5, cols: 2, gap: 0.05, seed: 83, color: 0xe6e2dc, roughness: 0.6 });

  // a light on each orbit; its time goes as the distance to the power of three halves
  { const C = [0xffd08a, 0x9cc4ff, 0xffa890], ball = new THREE.SphereGeometry(1, 20, 14); orbits.forEach((R, i) => { const g = new THREE.Group(), s = [0.13, 0.17, 0.21][i], b = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: new THREE.Color(C[i]).multiplyScalar(2.0) })), l = T.FX.glow({ color: C[i], size: 2.4, intensity: 0.55 }); b.scale.setScalar(s); g.add(b, l); g.name = 'light on an orbit'; out.add(g); const time = 46 * Math.pow(R / orbits[0], 1.5), a0 = [1.0, 2.6, 0.2][i]; T.updaters.push(t => { const a = a0 - t / time * TAU; g.position.set(Math.cos(a) * R, 0.42, Math.sin(a) * R); }); }); T.disposers.push(() => ball.dispose()); }

  // clusters of clear crystal round the glass, lit from within
  { const M = [], tint = [], spike = prep(new THREE.CylinderGeometry(0.0, 0.5, 0.42, 6, 1).translate(0, 1.21, 0)), stem = prep(new THREE.CylinderGeometry(0.5, 0.36, 1, 6, 1).translate(0, 0.5, 0)), gem = merge([spike, stem]).toNonIndexed(); gem.computeVertexNormals(); const base = []; for (const a of posts()) { const x = Math.cos(a) * POST_R, z = Math.sin(a) * POST_R; if (Math.abs(x) < 5 && z > 0 || gone.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 0.5)) continue; const n = 5 + 3 * r() | 0; for (let i = 0; i < n; i++) { const b = i / n * TAU + r(), d = i ? 0.26 + 0.26 * r() : 0, h = i ? 0.35 + 0.65 * r() : 1.35 + 0.35 * r(), o = new THREE.Object3D(); o.position.set(x + Math.cos(b) * d, -0.06, z + Math.sin(b) * d); o.rotation.set(Math.sin(b) * d * 0.9, b, -Math.cos(b) * d * 0.9); o.scale.set(0.24 + 0.10 * r(), h, 0.24 + 0.10 * r()); o.updateMatrix(); M.push(o.matrix.clone()); tint.push(new THREE.Color().setHSL(0.60 + 0.06 * r(), 0.55, 0.62 + 0.18 * r())); } base.push([x, z]); T.colliders.push({ type: 'circle', x, z, r: 0.7 }); }
    out.add(many(gem, new THREE.MeshPhysicalMaterial({ color: 0xa8bcf4, emissive: 0x3458e0, emissiveIntensity: 0.34, roughness: 0.10, metalness: 0.0, clearcoat: q ? 0.6 : 0, flatShading: true }), M, { cast: false, colors: tint })); for (const [x, z] of base) { const g = T.FX.glow({ color: 0x86a4ff, size: 3.4, intensity: 0.30 }); g.position.set(x, 0.8, z); out.add(g); } }

  // stones in the dust, and beyond the brink the ones that broke away: they go round the island, very slowly
  { const M = [], g = shard(5, q ? 2 : 1); for (let i = 0; i < (q ? 260 : 110); i++) { const a = r() * TAU, d = 50 + (FLAT + 40 - 50) * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d, s = d > FLAT ? 0.4 + 1.8 * r() ** 3 : 0.10 + 0.30 * r() ** 2; if (Math.abs(x) < 6 && z > 0 || gone.some(c => Math.hypot(c.x - x, c.z - z) < c.r + s + 1)) continue; M.push(at(x, height(x, z) + 0.05 * s, z, a * 9, [s * 1.2, s * 0.8, s])); } out.add(many(g, S.get('travertine', { color: 0x74748c, roughness: 0.95 }), M, { cast: false }));
    const D = [[], []], far = shard(9, q > 1 ? 3 : 2); for (let i = 0; i < (q ? 120 : 64); i++) { const a = r() * TAU, d = FLAT + 130 + 420 * r() ** 1.4, s = (2 + 11 * r() ** 3) * (0.7 + d / 700), y = (r() - 0.42) * 0.42 * d; const o = new THREE.Object3D(); o.position.set(Math.cos(a) * d, y, Math.sin(a) * d); o.rotation.set((r() - 0.5) * 0.7, r() * TAU, (r() - 0.5) * 0.7); o.scale.set(s * (1 + 0.6 * r()), s, s); o.updateMatrix(); D[i % 2].push(o.matrix.clone()); } const dark = new THREE.MeshStandardMaterial({ color: 0x5c5c74, roughness: 0.95 }); D.forEach((m, i) => { const o = many(far, dark, m, { cast: false, receive: false }), h = new THREE.Group(); h.name = 'drifting stones'; h.add(o); out.add(h); T.updaters.push(t => { h.rotation.y = t * (i ? 0.0011 : -0.0007); }); }); }
}
/** The light of the crystals on the dust near them. */
export const lamps = () => ({ glsl: `float cA = ( floor( atan( P.z, P.x ) / 0.44879895 ) + 0.5 ) * 0.44879895, cR = length( P.xz ); if ( cR > 41.0 && cR < 56.0 && P.y < 5.0 ) lamp( vec3( cos( cA ) * ${POST_R.toFixed(1)}, 0.9, sin( cA ) * ${POST_R.toFixed(1)} ), vec3( 0.42, 0.56, 1.0 ) * 1.8, 6.5 );` });
