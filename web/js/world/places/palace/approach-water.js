// THE STILL WATER ROUND THE HOUSE (wing "approach"): one sheet that holds the palace, the stars and the moon; the lights that float on it, the lantern boats,
// the far hills, the sea under the roofs.
import { THREE, createMirror } from '../common.js';
import { V, TAU, lerp, MeshBuilder, mulberry32, prep, merge, place, box, lathe, fixWinding } from '../palace-parts.js';
import { fogSunUniform } from '../../../core/glsl.js';
import { M } from './tools.js';

const WATER = /* glsl */`uniform sampler2D uNoiseN, uNoiseA, uMirrorTex; uniform mat4 uMirrorMat; uniform float uMirrorOn, uTime; uniform vec3 uCol, uMoonD, uMoonC, uSky0, uSky1; uniform vec4 uW; uniform float uRoad; varying vec3 vP;
  #include <common>
  #include <fog_pars_fragment>
  void main(){ vec3 v = cameraPosition - vP; float dist = length( v ); v /= max( dist, 1e-3 ); vec2 q = vP.xz * uW.z; float far = 1.0 / ( 1.0 + dist * uW.w );
    vec2 g = ( texture2D( uNoiseN, q + uTime * vec2( 0.0011, 0.0007 ) ).ba * 2.0 - 1.0 ) + 0.55 * ( texture2D( uNoiseN, q * 3.7 - uTime * vec2( 0.003, 0.002 ) ).ba * 2.0 - 1.0 );
    float calm = 0.30 + 1.2 * smoothstep( 0.35, 0.72, texture2D( uNoiseA, vP.xz * 0.0045 + 0.2 + uTime * 0.0002 ).r );
    vec3 n = normalize( vec3( - g.x * uW.x * calm, 1.0, - g.y * uW.x * calm ) ); float F = uW.y + ( 1.0 - uW.y ) * pow( clamp( 1.0 - dot( n, v ), 0.0, 1.0 ), 4.0 );
    // the moon: a road of broken light
    vec2 g2 = texture2D( uNoiseN, vP.xz * 0.11 + uTime * vec2( 0.012, 0.009 ) ).ba * 2.0 - 1.0 + 0.8 * ( texture2D( uNoiseN, vP.xz * 0.43 - uTime * vec2( 0.021, 0.013 ) ).ba * 2.0 - 1.0 );
    vec3 m = normalize( vec3( - g2.x * 0.16, 1.0, - g2.y * 0.16 ) ); float h = max( dot( m, normalize( v + uMoonD ) ), 0.0 ), road = pow( h, 420.0 ) * 1.6 + pow( h, 60.0 ) * 0.035;
    { vec2 to = normalize( - v.xz + vec2( 1e-4, 0.0 ) ), mo = normalize( uMoonD.xz + vec2( 1e-4, 0.0 ) ); float az = max( dot( to, mo ), 0.0 ), k = pow( az, 26.0 + dist * 0.10 ), sp = texture2D( uNoiseA, vP.xz * vec2( 0.031, 0.031 ) + uTime * vec2( 0.004, 0.003 ) ).g * 0.55 + texture2D( uNoiseA, vP.zx * 0.083 - uTime * vec2( 0.006, 0.004 ) ).r * 0.5; road += uRoad * k * smoothstep( 4.0, 40.0, dist ) * ( 0.05 + 0.75 * smoothstep( 0.45, 0.64, sp ) ); }`;
/** The lake: `rect` [x0, z0, x1, z1] at height y.  only: what it mirrors.  At the low tier it has no mirror: it is glass, and under it stands the house's double (doubled()).  -> { mesh, mirror, update } */
export function lake(engine, st, { y = -0.35, rect = [-900, -400, 900, 900], only = [], color = 0x061226, ripple = 0.022, base = 0.10, moon, moonColor = 0x9ab4ff, scale = 0.5, glass = false, mirrored = true, sky = [0x2a2456, 0x070c30], opacity = 1, road = 0.9 } = {}) {
  const N = st.S.core.noise || st.S.noise, u = st.S.core.uniforms, on = engine.tier.detail > 0 && !glass && mirrored, mat = new THREE.ShaderMaterial({ fog: true, transparent: glass, depthWrite: !glass, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), fogSunP: fogSunUniform, uNoiseN: { value: N.N }, uNoiseA: { value: N.A }, uTime: u.uTime, uMirrorTex: u.uMirrorTex, uMirrorMat: u.uMirrorMat, uMirrorOn: u.uMirrorOn, uCol: { value: new THREE.Color(color) }, uW: { value: new THREE.Vector4(ripple, base, 0.05, 0.004) }, uMoonD: { value: V(...moon).normalize() }, uMoonC: { value: new THREE.Color(moonColor) }, uRoad: { value: road }, uSky0: { value: new THREE.Color(sky[0]) }, uSky1: { value: new THREE.Color(sky[1]) } },
    vertexShader: 'varying vec3 vP;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: WATER + (glass ? `
    vec3 R = reflect( - v, n ); vec3 sky = mix( uSky0, uSky1, smoothstep( 0.0, 0.35, R.y ) ); vec3 c = uCol * ( 1.0 - F ) + uMoonC * road; float band = texture2D( uNoiseA, vec2( vP.x * 0.021, vP.z * 0.13 ) + uTime * vec2( 0.002, 0.004 ) ).g - 0.5, a = clamp( 1.0 - F * 0.86 + band * 0.55, 0.10, 1.0 ) * ${opacity.toFixed(2)}; gl_FragColor = vec4( c + sky * F * 0.10, a );` : `
    vec4 mp = uMirrorMat * vec4( vP, 1.0 ); vec2 uv = clamp( mp.xy / max( mp.w, 1e-3 ) + n.xz * vec2( 0.9, 2.2 ) * ( 0.35 + far * 0.65 ), 0.002, 0.998 ); vec3 R = reflect( - v, n ), sky = mix( uSky0, uSky1, smoothstep( 0.0, 0.35, R.y ) );
    vec3 r = uMirrorOn > 0.5 ? ( textureLod( uMirrorTex, uv, 0.6 ).rgb * 0.5 + textureLod( uMirrorTex, clamp( uv + vec2( 0.0, 0.006 ), 0.002, 0.998 ), 1.5 ).rgb * 0.3 + textureLod( uMirrorTex, clamp( uv - vec2( 0.0, 0.009 ), 0.002, 0.998 ), 2.0 ).rgb * 0.2 ) : sky;
    gl_FragColor = vec4( uCol * ( 1.0 - F ) + r * F + uMoonC * road, 1.0 );`) + `
    #include <tonemapping_fragment>
    #include <fog_fragment>
  }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(rect[2] - rect[0], rect[3] - rect[1]).rotateX(-Math.PI / 2).translate((rect[0] + rect[2]) / 2, y, (rect[1] + rect[3]) / 2), mat); mesh.name = 'water'; mesh.userData.soft = mesh.userData.noAir = mesh.userData.keep = mesh.userData.noLamps = true; mesh.renderOrder = glass ? 3 : 2;
  const mirror = on ? createMirror(engine, st.S.core, { y, scale, only: only.filter(o => o !== mesh) }) : null; return { mesh, mirror, warm: scene => { if (mirror) { u.uMirrorOn.value = 0; mirror.warm(engine.camera, scene); } }, render: (cam, scene) => mirror?.render(cam, scene) };
}
/** The double of a thing under the glass (low tier): the same geometry and stone, on its head. */
export function doubled(object, y) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.makeTranslation(0, 2 * y, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1)); object.updateMatrixWorld(true); object.traverse(o => { if (!o.isMesh) return; const c = new THREE.Mesh(o.geometry, o.material); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.userData.soft = c.userData.noAir = true; c.renderOrder = -2; g.add(c); }); g.userData.soft = true; g.updateMatrixWorld(true); return g; }

/** The sky as the water holds it, for the low tier: a bowl under the horizon, before which the double of the house stands on its head.  Give it to the scene; it follows the eye. */
export function underSky(S, { r = 1300, y = -0.35, horizon = 0x4a2a5e, deep = 0x080f34 } = {}) {
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uA: { value: new THREE.Color(horizon) }, uB: { value: new THREE.Color(deep) }, uNoiseA: S.uniforms.uNoiseA }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4( position + vec3( cameraPosition.x, 0.0, cameraPosition.z ), 1.0 ); }', fragmentShader: `uniform vec3 uA, uB; uniform sampler2D uNoiseA; varying vec3 vP; void main(){ float e = clamp( - vP.y / ${r.toFixed(1)}, 0.0, 1.0 ); vec2 q = vP.xz / ${(r * 0.045).toFixed(1)}; vec2 c = fract( q ) - 0.5; float h = fract( sin( dot( floor( q ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), st = ( 1.0 - smoothstep( 0.02, 0.09, length( c - 0.5 * vec2( h - 0.5, fract( h * 7.0 ) - 0.5 ) ) ) ) * step( 0.80, h ) * smoothstep( 0.10, 0.3, e ); gl_FragColor = vec4( mix( uA, uB, smoothstep( 0.0, 0.42, e ) ) + vec3( 0.16, 0.18, 0.26 ) * st, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 10, 0, TAU, Math.PI / 2, Math.PI / 2).translate(0, y + 0.02, 0), m); o.frustumCulled = false; o.renderOrder = 5; o.name = 'under-sky'; o.userData.soft = o.userData.noAir = true; return o;
}

/** Hills far away, a paper-thin ring: list of { r, h, seed, from, to (degrees, atan2(z, x)), color }.  One draw call. */
export function hills(S, list, { air = 0x2b2a5e, base = -2 } = {}) {
  const mb = new MeshBuilder(), k = [], add = (x, y, z, c) => { mb.v(x, y, z, 0, 1, 0, 0, 0); k.push(...c); };
  for (const { r, h, seed = 1, from = 0, to = 360, color = 0x0c1030, n = 220 } of list) { const q = mulberry32(seed), ph = Array.from({ length: 6 }, () => q() * TAU), c = new THREE.Color(color), a0 = from * Math.PI / 180, a1 = to * Math.PI / 180, b0 = mb.count;
    for (let i = 0; i <= n; i++) { const t = i / n, a = lerp(a0, a1, t), e = Math.min(1, Math.min(t, 1 - t) * 7), f = 0.42 + 0.26 * Math.sin(a * 5 + ph[0]) + 0.17 * Math.sin(a * 11 + ph[1]) + 0.10 * Math.sin(a * 23 + ph[2]) + 0.05 * Math.sin(a * 47 + ph[3]) + 0.03 * Math.sin(a * 91 + ph[4]), y = Math.max(0, f) * h * e * e * (3 - 2 * e); add(Math.cos(a) * r, base, Math.sin(a) * r, [c.r, c.g, c.b, 0]); add(Math.cos(a) * r, base + y, Math.sin(a) * r, [c.r, c.g, c.b, 1]); if (i) { const b = b0 + (i - 1) * 2; mb.quad(b, b + 2, b + 3, b + 1); } } }
  const g = mb.build(); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 4)); const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uAir: { value: new THREE.Color(air) } }, vertexShader: 'attribute vec4 aK; varying vec4 vK; void main(){ vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'uniform vec3 uAir; varying vec4 vK; void main(){ gl_FragColor = vec4( mix( uAir, vK.rgb, smoothstep( 0.0, 0.85, vK.a ) ), 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.soft = o.userData.noAir = true; o.name = 'hills'; return o;
}
/** A little boat with a lantern at its prow, 4.4 m long, along z; its middle at 0, its water line at y 0.  -> { hull, gilt, cloth } */
export function boat(k = 1) {
  const mb = new MeshBuilder(), L = 2.2, W = 0.62, sec = (t, s, inn) => { const w = W * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.8) + 0.02, lift = 0.34 + 0.55 * Math.pow(Math.abs(t), 3.2), a = s * Math.PI / 2; return V(Math.sin(a) * w * (inn ? 0.90 : 1), lerp(-0.16 + 0.30 * Math.pow(Math.abs(t), 3), lift, 1 - Math.cos(a)) + (inn ? 0.05 : 0), t * L); };
  for (const inn of [false, true]) mb.grid(10, 24, (u, v) => { const t = v * 2 - 1, s = u * 2 - 1, e = 0.01, A = sec(t, Math.min(1, s + e), inn).sub(sec(t, Math.max(-1, s - e), inn)), B = sec(Math.min(0.999, t + e), s, inn).sub(sec(Math.max(-0.999, t - e), s, inn)), n = A.cross(B); if (n.lengthSq() < 1e-14) n.set(0, -1, 0); n.normalize(); if ((n.y > 0) !== inn) n.negate(); return { p: sec(t, s, inn), n }; });
  const hull = merge([fixWinding(mb.build()), place(box(W * 1.7, 0.05, 0.34), [0, 0.20, 0.55]), place(box(W * 1.7, 0.05, 0.34), [0, 0.20, -0.75])]), post = lathe([[0.03, 0, 0, true], [0.022, 1.45, 0, true], [0.001, 1.5, 0, true]], 8); const gilt = merge([place(post, [0, 0.55, -L + 0.16], [0.10, 0, 0]), place(lathe([[0.05, 0, 0, true], [0.02, 0.34, 0, false], [0.10, 0.52, 0, false], [0.001, 0.7, 0, true]], 10), [0, 0.80, L - 0.08]), place(box(0.03, 0.03, 0.5), [0, 1.98, -L + 0.22])]);
  if (k !== 1) for (const g of [hull, gilt]) g.scale(k, k, k); return { hull, gilt, lamp: [0, 1.80 * k, (-L + 0.44) * k] };
}
/** Places on the water for the floating lights: a band on either side of the way, thinning out. */
export function floating(n, { x0 = 7, x1 = 80, z0 = 58, z1 = 172, y = -0.27, seed = 3, free = () => true } = {}) { const r = mulberry32(seed), l = []; for (let i = 0; l.length < n && i < n * 12; i++) { const x = (r() < 0.5 ? -1 : 1) * (x0 + (x1 - x0) * Math.pow(r(), 2.1)), z = lerp(z0, z1, r()); if (free(x, z) && l.every(p => Math.hypot(p[0] - x, p[2] - z) > 1.6)) l.push([x, y, z]); } return l; }
/** The lotus the light sits in. */
export const lotus = () => { const g = []; for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const a = (i + k * 0.5) / 6 * TAU, o = prep(new THREE.OctahedronGeometry(1, 0)); o.scale(0.055, 0.012, 0.12); o.rotateX(-0.5 - 0.35 * k); o.translate(0, 0.05 + 0.03 * k, 0.12 - 0.03 * k); o.rotateY(a); g.push(o); } return merge(g); };
export { M };
