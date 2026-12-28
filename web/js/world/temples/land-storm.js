// THE LAND "storm-plateau": a table of bare rock high over a dark plain, at night, under a storm that stands still and turns round one clear eye.  Through the eye
// one sees the stars and the moon's light comes down on the house; far off, under the edge of the cloud, a last thread of the day.
import { THREE, V, at, many, mesh, mulberry32, TAU, clamp, lerp, smooth, makeNoise, ringLand, box, place, prep, merge } from './lib.js';
import { createStage } from '../places/common.js';
import { bolt, bolts } from '../places/tesla-parts.js';
import { mist } from '../places/terraces-lib.js';

const N = makeNoise(303); let EDGE = 128; const MOON = V(0.30, 0.86, 0.36).normalize();
const MESAS = [[-420, -560, 150, 0.9], [120, -760, 190, 1.0], [560, -430, 120, 0.8], [-760, -80, 170, 1.05], [820, 160, 150, 0.95], [-520, 520, 130, 0.8], [330, 640, 160, 0.9], [-90, -1150, 260, 1.15]];
/** The places of talk need level ground: as far out as the furthest of them. */
export const reach = r => { EDGE = Math.max(128, r + 22); };
export function height(x, z) {
  const a = Math.atan2(z, x), r = Math.hypot(x, z), e = EDGE + 13 * N.fbm(Math.cos(a) * 2.2, 1, Math.sin(a) * 2.2, 3) * 2; if (r < e - 9) return 0;
  let y = -104 + 7 * N.fbm(x * 0.006, 4, z * 0.006, 3); for (const [mx, mz, R, k] of MESAS) { const w = R * (1 + 0.45 * N.fbm(x * 0.009 + mx, 2, z * 0.009, 3)), d = Math.hypot(x - mx, z - mz); y = Math.max(y, -104 + 104 * k * (0.62 * smooth(w * 1.02, w * 0.94, d) + 0.38 * smooth(w * 1.5, w * 0.98, d))); }
  const own = 0.75 * smooth(e + 5, e - 3, r) + 0.25 * smooth(e + 60, e, r); return Math.max(y, lerp(-104, 0, own)) - 0.0;
}
const SKY = /* glsl */`uniform vec3 uLine, uDeep, uLit, uMoonC, uFlashC, uMoon, uFlashD; uniform float uTime, uFlash, uEnv; uniform sampler2D uNoiseA; varying vec3 vDir;
  float h31( vec3 p ){ p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  vec3 h33( vec3 p ){ p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
  float stars( vec3 d, float sc, float thr, float px ){ vec3 p = d * sc, id = floor( p ), o = h33( id ); float r = h31( id + 7.7 ); if ( r < thr ) return 0.0; float l = length( fract( p ) - ( 0.25 + 0.5 * o ) ), m = pow( max( ( r - thr ) / ( 1.0 - thr ), 0.0 ), 3.0 ), w = max( px * sc * 0.62, 0.014 ) * ( 0.8 + 0.9 * m ); return exp( - l * l / ( w * w ) ) * ( 0.3 + 2.0 * m ) * ( 0.85 + 0.15 * sin( uTime * ( 1.0 + 3.0 * o.x ) + o.y * 40.0 ) ); }
  void main(){
    vec3 d = normalize( vDir ); float h = d.y, px = length( fwidth( d ) ); vec2 q = d.xz / ( max( h, 0.0 ) + 0.20 ), e0 = uMoon.xz / ( uMoon.y + 0.20 ) * 0.62; float rho = length( q - e0 ), an = atan( q.y - e0.y, q.x - e0.x );
    // the cloud turns: a slow spiral round the eye, thinner towards it
    float sw = an + 1.9 * log( rho + 0.12 ) + uTime * 0.0035; vec2 s = vec2( cos( sw ), sin( sw ) ) * ( 0.10 + 0.30 * pow( rho, 0.85 ) );
    float n = texture2D( uNoiseA, s + 0.31 ).r * 0.56 + texture2D( uNoiseA, s * 2.3 + 0.11 ).r * 0.30 + texture2D( uNoiseA, s * 5.3 + uTime * 0.0004 ).g * 0.16;
    float rim = 0.46 + 0.34 * ( n - 0.5 ), eye = 1.0 - smoothstep( rim - 0.05, rim + 0.15, rho ), body = smoothstep( 0.30, 0.74, n + 0.12 * smoothstep( 0.5, 3.0, rho ) );
    float wall = exp( - pow( max( rho - rim, 0.0 ) * 2.3, 1.15 ) );
    vec3 c = mix( uDeep, uLit, body * body * ( 0.16 + 0.62 * exp( - rho * 0.55 ) ) ); c += uMoonC * wall * ( 0.16 + 1.05 * pow( body, 1.8 ) );
    float lo = smoothstep( 0.20, 0.015, h ); c = mix( c, uDeep * 1.1, lo * 0.65 );
    c += uLine * ( exp( - pow( abs( h - 0.022 ) * 46.0, 2.0 ) ) * 0.95 + exp( - max( h, 0.0 ) * 19.0 ) * 0.14 ) * ( 0.42 + 0.58 * pow( 0.5 + 0.5 * dot( normalize( d.xz ), normalize( vec2( -0.45, -1.0 ) ) ), 3.0 ) ) * ( 0.35 + 1.1 * smoothstep( 0.3, 0.7, texture2D( uNoiseA, normalize( d.xz ) * 0.45 + vec2( 0.2, h * 2.6 ) ).r ) );
    float fd = max( dot( d, uFlashD ), 0.0 ); c += uFlashC * uFlash * ( pow( fd, 5.0 ) * ( 0.25 + 1.6 * body ) + 0.05 * body );
    vec3 night = vec3( 0.012, 0.024, 0.085 ) + vec3( 0.03, 0.035, 0.09 ) * pow( texture2D( uNoiseA, d.xz * 0.6 + 0.2 ).r, 3.0 ) * 3.0; if ( uEnv < 0.5 ) night += vec3( 0.86, 0.92, 1.0 ) * ( stars( d, 80.0, 0.9945, px ) * 2.6 + stars( d, 190.0, 0.988, px ) * 1.2 );
    float ms = dot( d, uMoon ); night += uMoonC * ( smoothstep( 0.99962, 0.99968, ms ) * 3.4 * ( 1.0 - uEnv ) + pow( max( ms, 0.0 ), 900.0 ) * 0.6 + pow( max( ms, 0.0 ), 40.0 ) * 0.10 );
    c = mix( c, night, eye ); c = mix( c, uDeep * 0.9 + uLine * 0.07, smoothstep( 0.012, -0.03, h ) );
    c += ( h31( vec3( gl_FragCoord.xy, 1.0 ) ) - 0.5 ) * 0.004; gl_FragColor = vec4( max( c, 0.0 ), 1.0 ); }`;
function stormSky(engine, S) {
  const C = (h, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) }), u = { uLine: C(0xffa25c, 1.0), uDeep: C(0x090c26), uLit: C(0x4a4688), uMoonC: C(0xffdca8, 0.95), uFlashC: C(0xb49cff, 1.25), uMoon: { value: MOON }, uFlashD: { value: V(0, 0.2, -1).normalize() }, uTime: S.uniforms.uTime, uFlash: { value: 0 }, uEnv: { value: 1 }, uNoiseA: { value: S.noise.A } };
  const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = p.xyww; }', fragmentShader: SKY, uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false }), g = new THREE.SphereGeometry(1400, 64, 32), o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.renderOrder = -1000;
  const s = new THREE.Scene(), e = new THREE.Mesh(g, mat); s.add(e); const env = engine.envFromScene(s, 0.03); s.remove(e); u.uEnv.value = 0; o.userData.onDispose = () => env.dispose(); return { object: o, env, uniforms: u, update(t, cam) { o.position.copy(cam.position); o.updateMatrix(); o.updateMatrixWorld(true); } };
}
export function stage(engine) {
  const st = createStage(engine, { sky: 'abyss', key: 1.9, keyColor: 0xffd49a, rim: 0.55, rimColor: 0x8a78ff, hemi: 0.22, hemiSky: 0x7470d8, hemiGround: 0x2a2030, env: 0.9, fog: [0.0011, 0.02], fogColor: 0x12132e, haze: 0.0004, lobe: 0, moon: [-0.6, 0.35, -0.6], shadow: { half: 40, near: 5, far: 200, at: [0, 0, 2], bias: 0.06 } }); st.haze = 0.0004;
  st.key.position.copy(MOON).multiplyScalar(110).add(st.key.target.position); const old = st.sky, sky = stormSky(engine, st.S); st.scene.remove(old.object); old.env.dispose(); old.object.geometry.dispose(); old.object.material.dispose(); st.sky = sky; st.scene.add(sky.object); st.scene.environment = sky.env; st.update = (t, dt, cam) => { sky.update(t, cam); st.S.update(t); }; st.sun = MOON; return st;
}
export const look = { exposure: 1.06, bloom: { strength: 0.34, radius: 0.55, threshold: 0.86 }, grade: { contrast: 1.10, saturation: 1.08, vignette: 0.32, grain: 0.03, shadows: [-0.002, 0.0, 0.020], highlights: [0.014, 0.004, -0.008] } };

/** A stem of dry steppe grass, in a tuft; it bends with the wind in its own shader. */
function grass(T, mats, tints) {
  const r = mulberry32(8), p = [], n = [], ix = []; for (let k = 0; k < 16; k++) { const a = r() * TAU, d = 0.11 * r(), h = 0.30 + 0.34 * r(), o = 0.05 + 0.20 * r(), b = p.length / 3; for (const [t, w] of [[0, 0.005], [0.55, 0.004], [1, 0.0006]]) for (const s of [-1, 1]) { p.push(Math.cos(a) * (d + o * t * t) - Math.sin(a) * s * w, h * t, Math.sin(a) * (d + o * t * t) + Math.cos(a) * s * w); n.push(0, 1, 0); } for (const q of [0, 2]) ix.push(b + q, b + q + 1, b + q + 3, b + q, b + q + 3, b + q + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), time = T.S.uniforms.uTime;
  m.onBeforeCompile = sh => { sh.uniforms.uTime = time; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec4 w0 = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); float g = 0.55 + 0.45 * sin( uTime * 1.7 - w0.x * 0.20 + w0.z * 0.13 ) + 0.18 * sin( uTime * 5.3 + w0.x * 1.7 + w0.z ); transformed.xz += vec2( 0.9, 0.35 ) * g * position.y * position.y * 0.75; }'); }; m.customProgramCacheKey = () => 'steppe'; return many(g, m, mats, { cast: false, receive: true, colors: tints });
}
export function lay(T, P) {
  const { S, out, q, st, FX } = T, r = mulberry32(19), rock = [0.15, 0.135, 0.17], pale = [0.27, 0.235, 0.24], moss = [0.13, 0.145, 0.10], deep = [0.06, 0.06, 0.11];
  const tone = (x, z, up, y) => { const d = Math.hypot(x, z), n = N.fbm(x * 0.05, 1, z * 0.05, 3) * 0.5 + 0.5, m = N.n3(x * 0.33, 7, z * 0.33) * 0.5 + 0.5, bed = 0.5 + 0.5 * Math.sin(y * 0.42 + n * 3), s = smooth(0.95, 0.6, up); return [0, 1, 2].map(i => { let c = lerp(rock[i], pale[i], clamp(n * 1.6 - 0.4)); c = lerp(c, moss[i], clamp(1.3 - n * 2.2) * 0.8); c = lerp(c, lerp(rock[i], pale[i], bed), s); return lerp(c, deep[i], smooth(250, 900, d) * 0.6) * (0.7 + 0.55 * m); }); };
  const gm = S.core.get('grass', { color: 0xffffff, bump: 2.4, scale: 0.7, roughness: 0.86 }); gm.vertexColors = true; const land = mesh(ringLand(height, tone, { r0: 0, na: q > 1 ? 256 : q ? 192 : 144, first: 1.4, grow: q ? 0.036 : 0.05 }), gm, { cast: false, name: 'plateau' }); land.position.y = -0.04; out.add(land);
  // slabs and boulders the wind has laid bare
  { const g = [0, 1, 2].map(k => { const b = prep(new THREE.IcosahedronGeometry(1, 2)), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), f = 1 + 0.42 * N.fbm(v.x * 1.3 + k * 7, v.y * 1.3, v.z * 1.3, 3); p.setXYZ(i, Math.round(v.x * f * 5) / 5 * 0.5 + v.x * f * 0.5, v.y * f * 0.55, v.z * f); } b.computeVertexNormals(); return b; }), l = [[], [], []]; for (let i = 0; i < (q ? 260 : 120); i++) { const a = r() * TAU, d = 24 + 96 * r(), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 7.5 && z > 0 || T.lots.some(o => Math.hypot(x - o.pos[0], z - o.pos[1]) < 5)) continue; const s = 0.18 + 1.25 * r() ** 4; l[i % 3].push(at(x, s * 0.12 - 0.05, z, r() * TAU, [s * 1.2, s, s])); if (s > 0.7) T.colliders.push({ type: 'circle', x, z, r: s * 1.05 }); } const m = S.get('pearl', { color: 0x8a7f80, lustre: 0, glow: 0, vein: 0, roughness: 0.8, bump: 2.6 }); g.forEach((b, k) => { if (l[k].length) out.add(many(b, m, l[k])); }); }
  { const l = [], c = []; for (let i = 0; i < (q > 1 ? 15000 : q ? 7000 : 2200); i++) { const a = r() * TAU, d = 21 + 78 * r() ** 1.25, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 3.2 && z > 0 || N.n3(x * 0.09, 3, z * 0.09) < -0.18) continue; l.push(at(x, -0.04, z, r() * TAU, 0.75 + 0.85 * r())); c.push(new THREE.Color().setHSL(0.10 + 0.05 * r(), 0.26 + 0.1 * r(), 0.26 + 0.20 * r())); } out.add(grass(T, l, c)); }
  // the way: broad flags of dark stone with a copper thread on each side, which feeds nothing: it only leads
  { const f = [], c = []; for (let k = 0; k < 24; k++) for (const s of [-1, 1]) { const g = box(1.9, 0.1, 1.5); g.rotateY((r() - 0.5) * 0.05); f.push(place(g, [s * 0.98, -0.055, P.stepsEnd + 0.9 + k * 1.6])); } for (const s of [-1, 1]) c.push(place(box(0.05, 0.03, 38), [s * 2.12, 0.02, P.stepsEnd + 19.5])); out.add(mesh(merge(f), S.get('paving', { slab: false, color: 0xa9a0a4 }), { cast: false }), mesh(merge(c), T.copper, { cast: false })); }
  // the light that comes down through the eye, mist on the plain, and rain far away
  for (const [x, y, z, w, h, k] of [[-300, -62, -420, 620, 90, 1], [260, -58, -560, 760, 100, 1], [520, -60, -60, 640, 90, 0.8], [-560, -60, 60, 640, 90, 0.8], [0, -70, -260, 520, 60, 0.7]]) out.add(mist(S, { at: [x, y, z], w, h, color: 0x3a3a72, k: 0.75 * k, opacity: 0.62, seed: x * 0.01, soft: 1 }));
  const motes = FX.motes({ radius: 12, height: 20, y0: 0, count: 900, beamRadius: 5.5, size: 0.026, intensity: 1.0 }); motes.position.y = 1.5; T.kept.add(motes); T.still = [motes];

  // ---- the storm speaks now and then: never fast, and not at all for whoever asked his machine for quiet
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, su = st.sky.uniforms, base = st.hemi.intensity, trees = [];
  const marks = [[120, -760], [-420, -560], [560, -430], [-760, -80], [-90, -1150]]; for (let i = 0; i < marks.length; i++) { const [x, z] = marks[i], list = [], top = V(x * 0.86 + 40, 420, z * 0.86), foot = V(x, height(x, z), z); bolt(list, top, foot, { seed: 31 + i * 7, rough: 0.2, w: 1, k: 1, branches: 7 }); const b = bolts(T.engine, list, { color: 0xe9e0ff, halo: 0x7a58ff, width: 9, k: 1 }); b.material.uniforms.uK.value = 0; b.visible = false; T.kept.add(b); trees.push({ b, dir: foot.clone().setY(90).normalize(), far: Math.hypot(x, z) }); }
  let f = 0, tree = null, next = 7, age = 0; const strike = (i, k = 1) => { tree = trees[i % trees.length]; age = 0; f = k; su.uFlashD.value.copy(tree.dir); tree.b.visible = true; const secs = tree.far / 343; T.sounds.bell?.thunder(0.55 + 0.45 * k, secs); return { far: tree.far, secs }; };
  T.sky = { strike: k => strike(Math.floor(r() * trees.length), k), calm }; T.updaters.push((t, dt) => {
    if (!calm && t > next) { next = t + 11 + 16 * r(); if (!T.ctx.shot) strike(Math.floor(r() * trees.length), 0.6 + 0.4 * r()); }
    if (!tree) return; age += dt; const a = Math.min(1, age / 0.05) * Math.exp(-age * 3.4) + 0.42 * Math.exp(-((age - 0.42) ** 2) * 90), v = f * a; su.uFlash.value = calm ? 0 : v; st.hemi.intensity = base * (1 + (calm ? 0 : 0.7 * v)); for (const o of trees) { const on = o === tree ? v : 0; o.b.material.uniforms.uK.value = on * 1.5; o.b.visible = on > 0.004; } if (age > 2.4) { tree = null; su.uFlash.value = 0; st.hemi.intensity = base; for (const o of trees) o.b.visible = false; }
  });
  T.sounds.push({ kind: 'wind', level: 0.11 }, { kind: 'hum', level: 0.018, at: [0, 18, 0], reach: 16 });
}
