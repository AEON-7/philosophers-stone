// WHAT SEVERAL LANDS SHARE: a sky set in place of the stage's own, a moon, still water with light in it, flowers of the water, flagstones, the terrace a house stands on.
// Everything is geometry, noise and shaders; no picture is loaded.  A land knows nothing of the building that stands in it.
import { THREE, V, at, many, mesh, mulberry32, TAU, lerp, box, place, prep, merge, limb, makeNoise } from './lib.js';
import { createStage } from '../places/common.js';
import { fogSunUniform } from '../../core/glsl.js';
import { duskSky, sheetMirror } from '../places/terraces-lib.js';

/** How far the building reaches from the middle; a plan that does not say so gets the widest there is. */
export const footOf = P => P.foot ?? 33;
/** Where the road ends in the south: just under the gate. */
export const ROAD_END = 57;

/** The stage of a land: its one clear light, and a sky of our own.  light: where it comes from; sky: see duskSky; the rest as in createStage. */
export function landStage(engine, { light, sky, fogColor, half = 46, ...o }) {
  const L = light.clone().normalize(), st = createStage(engine, { sky: 'abyss', rim: 0.4, lobe: 0, moon: [-L.x, 0.5, -L.z], shadow: { half, near: 10, far: 250, at: [0, 0, 2], bias: 0.06 }, fogColor, ...o });
  st.key.position.copy(L).multiplyScalar(130).add(st.key.target.position); const old = st.sky, s = duskSky(engine, st.S, { sun: L.toArray(), ...sky }); st.scene.remove(old.object); old.env.dispose(); old.object.geometry.dispose(); old.object.material.dispose();
  st.sky = s; st.scene.add(s.object); st.scene.environment = s.env; st.scene.environmentIntensity = o.env ?? 1; st.scene.fog.color.set(fogColor); st.update = (t, dt, cam) => { s.update(t, cam); st.S.update(t); }; st.sun = L; st.haze = o.haze ?? 0.0004; return st;
}
/** A moon: a disc with its seas, and a wide soft light round it.  size: its half width in radians; phase: 1 is full. */
export function moon(st, dir, { size = 0.028, color = 0xfff0d8, k = 2.6, halo = 0.5, haloColor = 0x86a8ff, seed = 0.37, phase = 1 } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uD: { value: dir.clone().normalize() }, uS: { value: size }, uC: { value: new THREE.Color(color).multiplyScalar(k) }, uH: { value: new THREE.Color(haloColor).multiplyScalar(halo) }, uP: { value: new THREE.Vector2(seed, phase) }, uNoiseA: { value: st.S.noise.A } },
    vertexShader: 'uniform vec3 uD; uniform float uS; varying vec2 vU; void main(){ vU = position.xy * 9.0; vec3 up = abs( uD.y ) > 0.95 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 ), x = normalize( cross( uD, up ) ), y = cross( x, uD ); vec3 p = uD + ( x * position.x + y * position.y ) * uS * 9.0; vec4 c = projectionMatrix * vec4( mat3( viewMatrix ) * p * 1000.0, 1.0 ); gl_Position = vec4( c.xy, c.w * 0.999999, c.w ); }',
    fragmentShader: `uniform vec3 uC, uH; uniform vec2 uP; uniform sampler2D uNoiseA; varying vec2 vU; void main(){ float rr = dot( vU, vU ), r = sqrt( rr ), e = fwidth( r ) + 1e-4, disc = 1.0 - smoothstep( 1.0 - e, 1.0 + e, r ), z = sqrt( max( 0.0, 1.0 - rr ) ); vec2 q = vU / ( 0.75 + 0.45 * z );
      float sea = texture2D( uNoiseA, q * 0.115 + uP.x ).r * 0.7 + texture2D( uNoiseA, q * 0.31 + uP.x * 2.0 ).r * 0.3, fine = texture2D( uNoiseA, q * 1.1 + 0.2 ).g, b = mix( 0.52, 1.0, smoothstep( 0.40, 0.60, sea ) ) * ( 0.90 + 0.2 * ( fine - 0.5 ) ) * ( 0.62 + 0.38 * z );
      float sh = uP.y >= 1.0 ? 1.0 : smoothstep( -0.10, 0.16, vU.x + ( 1.0 - 2.0 * uP.y ) * sqrt( max( 0.0, 1.0 - vU.y * vU.y ) ) ), g = max( 0.0, 1.0 - r / 9.0 ); vec3 h = uH * ( 0.55 * exp( - max( r - 1.0, 0.0 ) * 1.1 ) + 0.22 * g * g * g ); gl_FragColor = vec4( uC * b * sh * disc + h * ( 1.0 - disc * 0.6 ), disc * mix( 0.85, 1.0, sh ) ); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; o.renderOrder = -999; o.name = 'moon'; o.userData.noAO = true; st.scene.add(o); return o;
}

/** The rising sun: a small disc and a wide quiet fan of thin rays round it.  k: how strong the rays are. */
export function sunrise(st, dir, { size = 0.024, color = 0xffdf9c, disc = 2.2, k = 0.22, wide = 16 } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { uD: { value: dir.clone().normalize() }, uS: { value: size * wide }, uC: { value: new THREE.Color(color) }, uK: { value: new THREE.Vector3(disc, k, wide) }, uTime: st.S.uniforms.uTime, uNoiseA: { value: st.S.noise.A } },
    vertexShader: 'uniform vec3 uD; uniform float uS; varying vec2 vU; void main(){ vU = position.xy; vec3 x = normalize( cross( uD, vec3( 0.0, 1.0, 0.0 ) ) ), y = cross( x, uD ); vec4 c = projectionMatrix * vec4( mat3( viewMatrix ) * ( uD + ( x * position.x + y * position.y ) * uS ) * 1000.0, 1.0 ); gl_Position = vec4( c.xy, c.w * 0.999999, c.w ); }',
    fragmentShader: `uniform vec3 uC, uK; uniform float uTime; uniform sampler2D uNoiseA; varying vec2 vU; void main(){ float r = length( vU ) * uK.z, a = atan( vU.y, vU.x ), far = max( 0.0, 1.0 - r / uK.z ); float d = 1.0 - smoothstep( 0.92, 1.06, r );
      float long_ = smoothstep( 0.80, 1.0, cos( a * 24.0 ) ), short_ = smoothstep( 0.86, 1.0, cos( a * 24.0 + 3.14159 ) ), veil = 0.55 + 0.9 * texture2D( uNoiseA, vec2( cos( a ), sin( a ) ) * 0.35 + uTime * 0.0008 ).r; float ray = ( long_ * far * far + 0.6 * short_ * max( 0.0, far - 0.35 ) ) * smoothstep( 1.3, 3.2, r ) * veil; gl_FragColor = vec4( uC * ( d * uK.x + ray * uK.y + 0.30 * uK.y * far * far * far ), 1.0 ); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; o.renderOrder = -999; o.name = 'sunrise'; o.userData.noAO = true; st.scene.add(o); return o;
}

// ------------------------------------------------------------------ still water with light in it
/** One sheet of quiet water.  It mirrors where the machine can, and where it cannot it holds the sky's own colours, the moon's road and the glow of the house.
 *  o: { color, ripple, base, scale, max, low, mid, high (the sky as the water holds it), moon (direction), moonColor, moonK, house, houseK (the building's warm light), under: glsl that adds light from below to `vec3 U` } */
export function brightWater(S, o = {}) {
  const C = (h, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) });
  return new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), fogSunP: fogSunUniform, uNoiseN: { value: S.noise.N }, uNoiseA: { value: S.noise.A }, uTime: S.uniforms.uTime, uMirrorTex: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
      uCol: C(o.color ?? 0x0a2a4a), uW: { value: new THREE.Vector4(o.ripple ?? 0.012, o.base ?? 0.10, o.scale ?? 0.07, o.max ?? 0.96) }, uLowC: C(o.low ?? 0x3a5a90), uMidC: C(o.mid ?? 0x16295c), uHighC: C(o.high ?? 0x060d30), uMoonD: { value: (o.moon || V(0, 1, 0)).clone().normalize() }, uMoonC: C(o.moonColor ?? 0xfff0d8, o.moonK ?? 1), uHouse: C(o.house ?? 0xffb060, o.houseK ?? 0.5), uFoot: { value: new THREE.Vector4(0, 0, 0, 0) }, ...(o.uniforms || {}) },
    vertexShader: 'varying vec3 vP;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: /* glsl */`uniform sampler2D uNoiseN, uNoiseA, uMirrorTex; uniform mat4 uMirrorMat; uniform float uMirrorOn, uTime; uniform vec3 uCol, uLowC, uMidC, uHighC, uMoonD, uMoonC, uHouse; uniform vec4 uW, uFoot; varying vec3 vP;
      ${o.pars || ''}
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec3 v = cameraPosition - vP; float dist = length( v ); v /= dist; vec2 q = vP.xz * uW.z;
        vec2 g = ( texture2D( uNoiseN, q + uTime * vec2( 0.0013, 0.0008 ) ).ba * 2.0 - 1.0 ) + 0.55 * ( texture2D( uNoiseN, q * 3.7 - uTime * vec2( 0.0034, 0.0022 ) ).ba * 2.0 - 1.0 );
        float calm = 0.35 + 1.1 * smoothstep( 0.35, 0.7, texture2D( uNoiseA, vP.xz * 0.006 + 0.2 ).r );
        // rings that go out from where somebody walks
        vec2 fd = vP.xz - uFoot.xy; float fl = length( fd ); g += fd / ( fl + 0.05 ) * sin( fl * 6.5 - uTime * 7.0 ) * exp( - fl * 0.55 ) * smoothstep( 0.25, 0.9, fl ) * uFoot.z * 7.0;
        vec3 n = normalize( vec3( - g.x * uW.x * calm, 1.0, - g.y * uW.x * calm ) ); float nv = clamp( dot( n, v ), 0.0, 1.0 ), F = uW.y + ( uW.w - uW.y ) * pow( 1.0 - nv, 4.0 );
        vec3 rr = reflect( - v, n ), r; rr.y = abs( rr.y );
        if ( uMirrorOn > 0.5 ) { vec4 mp = uMirrorMat * vec4( vP, 1.0 ); vec2 uv = clamp( mp.xy / mp.w + n.xz * vec2( 1.0, 1.4 ) / ( 1.0 + dist * 0.004 ), 0.002, 0.998 ); r = textureLod( uMirrorTex, uv, 0.0 ).rgb; }
        else { r = mix( mix( uLowC, uMidC, smoothstep( 0.0, 0.26, rr.y ) ), uHighC, smoothstep( 0.12, 0.72, rr.y ) ); vec2 h = normalize( rr.xz + 1e-4 ); float along = dot( - vP.xz, h ); vec2 o = - vP.xz - h * along; r += uHouse * exp( - dot( o, o ) * 0.006 ) * step( 0.0, along ) * exp( - max( rr.y * along, 0.0 ) * 0.10 ); }
        float gl = clamp( dot( rr, uMoonD ), 0.0, 1.0 ); r += uMoonC * ( pow( gl, 700.0 ) * 2.2 + pow( gl, 60.0 ) * 0.10 );
        // what shines from below: the look bends as it goes in
        vec3 dn = refract( - v, normalize( vec3( n.x * 3.0, n.y, n.z * 3.0 ) ), 0.75 ), U = vec3( 0.0 ); vec2 bend = dn.xz / max( - dn.y, 0.25 );
        ${o.under || ''}
        gl_FragColor = vec4( ( uCol + U ) * ( 1.0 - F ) + r * F, 1.0 );
        #include <fog_fragment>
      }` });
}
/** Lay a sheet of water, with its mirror where the machine has one, and tell the house where things may float. */
export function layWater(T, geo, mat, y, { scale = [0, 0.33, 0.5], hide = [], name = 'water', has = null } = {}) {
  const w = mesh(geo, mat, { cast: false, receive: false, name }); w.position.y = y; w.updateMatrixWorld(true); T.out.add(w); if (has) T.water = { y, has };
  const foot = mat.uniforms.uFoot, last = V(); let first = true; const mirror = T.q ? sheetMirror(T.engine, w, y, { scale: scale[T.q], lights: 'dark', hide }) : null; if (mirror) T.warm.push((c, s) => mirror.warm(c, s));
  T.updaters.push((t, dt, cam) => { if (foot) { const v = first ? 0 : Math.hypot(cam.position.x - last.x, cam.position.z - last.z) / Math.max(dt, 0.008); first = false; last.copy(cam.position); const k = Math.min(1, v / 3) * (cam.position.y < y + 2.2 ? 1 : 0); foot.value.set(cam.position.x, cam.position.z, foot.value.z + (k - foot.value.z) * Math.min(1, dt * (k > foot.value.z ? 5 : 0.9)), 0); } mirror?.render(cam, T.scene); });
  return w;
}

// ------------------------------------------------------------------ flowers of the water
/** Petals in a ring: curved blades with a hollow, wide in the middle and pointed.  Adds to P (points), C (colours), I. */
function petals(P, C, I, { n, r0, len, wide, open, curl, turn = 0, inner, outer, nu = 2, nv = 4 }) {
  for (let k = 0; k < n; k++) { const a = turn + k / n * TAU, ca = Math.cos(a), sa = Math.sin(a), b = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = j / nv, u = i / nu * 2 - 1, w = j === nv ? 0 : wide * Math.sin(Math.PI * (0.12 + 0.88 * t) ** 0.72), an = open + curl * t * 0.5, x = r0 + len * t * Math.cos(an), up = len * t * Math.sin(an) + 0.34 * w * u * u, z = w * u; P.push(x * ca - z * sa, up, x * sa + z * ca); C.push(...inner.map((v, q) => lerp(v, outer[q], t * t * 0.6 + 0.4 * t))); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = b + j * (nu + 1) + i; I.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); } }
}
const shape = (P, I, C) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
/** A lotus one metre across; open: 0 a closed bud, 1 wide open. */
export function lotus({ open = 0.8, inner = [1.0, 0.86, 0.62], outer = [0.92, 0.55, 0.70], fine = true } = {}) {
  const P = [], C = [], I = [], up = lerp(1.35, 0.22, open), o = fine ? { nu: 2, nv: 4 } : { nu: 1, nv: 2 }, ring = (n, r0, len, wide, a, curl, turn) => petals(P, C, I, { n, r0, len, wide, open: a, curl, turn, inner, outer, ...o });
  ring(fine ? 9 : 7, 0.05, 0.46, 0.135, up, 0.45, 0); ring(fine ? 8 : 6, 0.045, 0.40, 0.125, up + 0.38, 0.42, 0.35); if (fine) ring(6, 0.03, 0.31, 0.11, Math.min(1.45, up + 0.75), 0.30, 0.1); return shape(P, I, C);
}
/** Petals that hold a little light of their own.  k: how much. */
export function petalStuff(k = 0.35) { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uOwn = { value: k }; s.fragmentShader = 'uniform float uOwn;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * diffuseColor.rgb * uOwn;\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'land-petals'; return m; }
/** A leaf that lies on the water, one metre across, with its slit and a rim that turns up. */
export function lilyPad(seg = 14) { const P = [0, 0.004, 0], I = []; for (let i = 0; i <= seg; i++) { const a = 0.16 + i / seg * (TAU - 0.32); for (const [r, y] of [[0.42, 0.006], [0.5, 0.030]]) P.push(Math.cos(a) * r, y, Math.sin(a) * r); if (i) { const b = 1 + i * 2; I.push(0, b, b - 2, b - 2, b, b + 1, b - 2, b + 1, b - 1); } } return shape(P, I); }

// ------------------------------------------------------------------ the way and the terrace
/** Flagstones, each a little its own, in a warm stone.  from, to: z; w: how wide; row: how deep a row is; deep: how thick, for a causeway that is seen from the side. */
export function flags(T, { from, to = ROAD_END, w = 4.4, row = 1.4, seed = 5, color = 0xd9c6a4, cols = 3, gap = 0.045, deep = 0.12, roughness, mat = null }) {
  const r = mulberry32(seed), g = []; for (let z = from; z < to - 0.2; z += row) { const xs = [0, ...Array.from({ length: cols - 1 }, (_, i) => (i + 1) / cols + (r() - 0.5) * 0.18), 1]; for (let i = 0; i < cols; i++) { const x0 = (xs[i] - 0.5) * w + gap / 2, x1 = (xs[i + 1] - 0.5) * w - gap / 2, b = box(x1 - x0, deep, row - gap); b.rotateY((r() - 0.5) * 0.02); g.push(place(b, [(x0 + x1) / 2, 0.012 - deep - 0.014 * r(), z + row / 2])); } }
  const m = mesh(merge(g), mat || T.S.get('paving', { slab: false, color, ...(roughness ? { roughness } : {}) }), { cast: false, name: 'way' }); T.out.add(m); return m;
}
/** A round stone whose upper face lies at y = 0, with a soft edge. */
export const disk = (r, deep, n = 48) => { const p = [[0, 0], [r - 0.05, 0], [r - 0.012, -0.014], [r, -0.05], [r - 0.03, -deep]].reverse().map(q => new THREE.Vector2(...q)); return new THREE.LatheGeometry(p, n); };
/** The flat round terrace a house stands on where the land itself lies lower, with steps all round it.  Nothing where the house brings its own (P.overWater).  Returns the radius, 0 for none. */
export function terrace(T, P, { y = -0.6, steps = 3, color = 0xe6ddcc, mat = null, rim = true } = {}) {
  if (P.overWater) return 0; const R = footOf(P) + 4, stone = mat || T.S.get('paving', { slab: false, color }), g = [], n = T.q ? 96 : 56; for (let i = 0; i < steps; i++) { const top = y * i / steps; g.push(prep(disk(R + i * 0.42, 0.5, n).translate(0, top, 0))); }
  T.out.add(mesh(merge(g), stone, { cast: false, name: 'terrace' })); if (rim) { const t = new THREE.TorusGeometry(R - 0.5, 0.035, 4, n * 2); t.rotateX(Math.PI / 2); t.translate(0, 0.004, 0); T.out.add(mesh(prep(t), T.S.get('gold', {}), { cast: false })); }
  T.grounds.push((x, z) => { const d = Math.hypot(x, z); for (let i = 0; i < steps; i++) if (d < R + i * 0.42) return y * i / steps; return undefined; }); return R;
}

// ------------------------------------------------------------------ dry stone
/** One rough stone about two units across, a block that weather has rounded. */
export function rubble(detail = 2) { const N = makeNoise(9), g = prep(new THREE.IcosahedronGeometry(1, detail)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)), f = lerp(1, 0.80 / m, 0.72) * (1 + 0.10 * N.fbm(v.x * 2, v.y * 2, v.z * 2, 2)); p.setXYZ(i, v.x * f, v.y * f, v.z * f); } g.computeVertexNormals(); return g; }
/** A broken block for a dry wall: flat faces, corners knocked off, no two sides alike.  48 triangles. */
export function block() { const N = makeNoise(15), g = new THREE.BoxGeometry(1.8, 1.7, 1.8, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), e = (Math.abs(x) > 0.8) + (Math.abs(y) > 0.8) + (Math.abs(z) > 0.8), f = [1, 1.04, 0.97, 0.86][e], n = N.n3(x * 1.7 + 3, y * 1.7, z * 1.7) * 0.10; p.setXYZ(i, x * (f + n), y * (f - n * 0.6), z * (f + n * 0.7)); } const f = g.toNonIndexed(); f.computeVertexNormals(); return prep(f); }
/** Low walls of dry stone along lines of points [[x, z], ...].  h: how high; size: half the length of a stone; y(x, z): the ground. */
export function dryWalls(T, lines, { h = 0.62, size = 0.24, seed = 7, y = () => 0, color = 0xb9ab92, hue = 0.09 } = {}) {
  const r = mulberry32(seed), M = [], C = [], big = T.q ? 1 : 1.5, s = size * big, rise = 0.17 * big, rows = Math.max(1, Math.round(h / rise)); for (const L of lines) for (let c = 0; c < rows; c++) { let left = (c & 1) * s; for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], len = Math.hypot(bx - ax, bz - az), a = -Math.atan2(bz - az, bx - ax); let d = left; for (; d < len; d += s * 1.72) { const t = d / len, x = lerp(ax, bx, t) + (r() - 0.5) * 0.07, z = lerp(az, bz, t) + (r() - 0.5) * 0.07; M.push(at(x, y(x, z) + 0.05 + (c + 0.5) * rise * 0.96, z, a + (r() - 0.5) * 0.2, [s * (0.88 + 0.3 * r()), rise * (0.60 + 0.12 * r()), (c === rows - 1 ? 0.27 : 0.21 + 0.05 * r()) * (big > 1 ? 1.15 : 1)])); C.push(new THREE.Color().setHSL(hue, 0.14, 0.58 + 0.36 * r())); } left = d - len; } }
  const o = many(T.q ? block() : prep(box(1.7, 1.6, 1.7).translate(0, -0.8, 0)), T.S.get('pearl', { color, lustre: 0, glow: 0, roughness: 0.88, bump: 2 }), M, { colors: C }); o.name = 'dry walls'; T.out.add(o); return o;
}

// ------------------------------------------------------------------ where there is room
/** The places of talk and the plots of the house, as circles, where the house has told them (T.data.places). */
export const taken = T => [...(T.data?.places || []).map(p => ({ x: p.x, z: p.z, r: (p.r || 8) + 3 })), ...(T.lots || []).map(l => ({ x: l.pos[0], z: l.pos[1], r: (l.r || 3.6) + 1.2 }))];
/** The first of several spots that has r metres of room, or else the one with the most. */
export function roomFor(T, spots, r) { const t = taken(T), room = ([x, z]) => Math.min(1e3, ...t.map(c => Math.hypot(c.x - x, c.z - z) - c.r)); return spots.find(s => room(s) >= r) || [...spots].sort((a, b) => room(b) - room(a))[0]; }
// ------------------------------------------------------------------ small lights, small boats, small islands
/** Fireflies: each goes its own slow way and lights up now and then.  half: how far from the middle; from: how near. */
export function fireflies(T, { count = 90, from = 12, half = 46, low = 0.3, high = 2.6, color = 0xd8ff7a, seed = 5, size = 26, where = null } = {}) {
  const r = mulberry32(seed), P = [], R = []; for (let i = 0; i < count * 6 && P.length < count * 3; i++) { const a = r() * TAU, d = lerp(from, half, Math.sqrt(r())), x = Math.cos(a) * d, z = Math.sin(a) * d; if (where && !where(x, z)) continue; P.push(x, lerp(low, high, r() * r()), z); R.push(r(), r()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 2)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { uTime: T.S.uniforms.uTime, uC: { value: new THREE.Color(color) }, uS: { value: size } },
    vertexShader: 'attribute vec2 aR; uniform float uTime, uS; varying float vA; void main(){ float t = uTime * ( 0.25 + 0.3 * aR.x ) + aR.y * 60.0; vec3 p = position + vec3( sin( t ) + 0.6 * sin( t * 2.3 ), 0.35 * sin( t * 1.7 ), cos( t * 0.8 ) ) * 0.9; float b = sin( uTime * ( 0.7 + 0.8 * aR.y ) + aR.x * 40.0 ); vA = smoothstep( 0.35, 0.95, b ); vec4 q = modelViewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * q; gl_PointSize = clamp( uS * 3.0 / max( - q.z, 0.5 ), 1.5, 26.0 ); }', fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot( q, q ); if ( d > 1.0 ) discard; gl_FragColor = vec4( uC * vA * ( exp( - d * 14.0 ) * 2.2 + exp( - d * 3.0 ) * 0.30 ), 1.0 ); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.name = 'fireflies'; o.userData.noAO = true; T.out.add(o); return o;
}
/** A small open boat, 4.4 m long, both ends drawn up; made of bundles laid along it. */
export function boat({ L = 4.4, W = 0.62, rise = 0.95, bundles = 9 } = {}) {
  const g = []; for (let i = 0; i < bundles; i++) { const u = i / (bundles - 1) * 2 - 1, pts = [], R = []; for (let j = 0; j <= 14; j++) { const t = j / 14 * 2 - 1, w = Math.pow(1 - Math.abs(t) ** 2.6, 0.7); pts.push(V(t * L / 2 * (1 - 0.05 * u * u), 0.02 + rise * Math.abs(t) ** 3.4 + 0.34 * u * u * w, u * W * w)); R.push(0.085 * (0.45 + 0.55 * w)); } g.push(prep(limb(pts, R, 6))); } return merge(g);
}
/** A low round island: earth with a soft edge whose top lies at y = 0, going down under the water.  -> geometry about its own middle */
export function islet(r, { deep = 1.2, seed = 3, tone = [0.2, 0.25, 0.1], n = 36 } = {}) {
  const N = makeNoise(seed), pos = [0, 0, 0], col = [...tone], I = [], R = [0.5, 0.86, 1, 1.12, 1.32], Y = [0, -0.005, -0.05, -0.5, -deep]; for (let k = 0; k < R.length; k++) for (let j = 0; j < n; j++) { const a = j / n * TAU, w = 1 + 0.07 * N.n3(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, k > 1 ? 1 : 0), m = 0.8 + 0.35 * r / 9 * N.n3(a, k, seed); pos.push(Math.cos(a) * r * R[k] * w, Y[k], Math.sin(a) * r * R[k] * w); col.push(...tone.map(c => c * m)); if (k) { const p = 1 + (k - 1) * n + j, q = 1 + (k - 1) * n + (j + 1) % n; I.push(p, q, p + n, q, q + n, p + n); } else I.push(0, 1 + (j + 1) % n, 1 + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aOcc', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g;      // (not through prep(): that would take the colours away)
}
/** A walk of planks on posts along a line of points; its ground goes into T.grounds.  w: how wide; y: its upper face; foot: how far down the posts go. */
export function planks(T, line, { w = 2.0, y = 0, foot = 1.4, color = 0x9a7a58, seed = 4, rail = 0 } = {}) {
  const r = mulberry32(seed), c = new THREE.CatmullRomCurve3(line.map(p => V(p[0], 0, p[1]))), len = c.getLength(), n = Math.round(len / 0.36), M = [], C = [], posts = [], pts = c.getSpacedPoints(n); for (let i = 0; i <= n; i++) { const p = pts[i], d = c.getTangentAt(i / n), a = Math.atan2(d.x, d.z); M.push(at(p.x, y - 0.035, p.z, a + (r() - 0.5) * 0.02, [w * (0.98 + 0.05 * r()), 0.06, 0.325])); C.push(new THREE.Color().setHSL(0.08, 0.10, 0.60 + 0.32 * r())); if (i % 7 === 3) for (const s of [-1, 1]) posts.push(at(p.x + Math.cos(a) * s * (w / 2 - 0.10), y - foot, p.z - Math.sin(a) * s * (w / 2 - 0.10), 0, [1, foot + (rail || 0.02), 1])); }
  const wood = T.S.get('bark', { color, bump: 1.0 }); T.out.add(many(prep(box(1, 1, 1).translate(0, -0.5, 0)), wood, M, { colors: C }), many(prep(new THREE.CylinderGeometry(0.075, 0.085, 1, 8).translate(0, 0.5, 0)), wood, posts, { cast: false }));
  const near = pts.filter((_, i) => i % 2 === 0); T.grounds.push((x, z) => (near.some(p => Math.hypot(p.x - x, p.z - z) < w / 2 + 0.1) ? y : undefined)); return pts;
}
