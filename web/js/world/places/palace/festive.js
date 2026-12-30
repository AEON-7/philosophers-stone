// THE FEAST: one number for the Hall of the Moon and the Banquet Room.  Touching the pearl turns it from 0 (the quiet hour) to 1 (the ball) and back, in four seconds; it stays when one walks from room to room.
// Nothing is built, compiled or lit anew when it turns: what belongs to the feast stands there from the beginning, grown to nothing, and only reads uFeast.
import { THREE } from '../common.js';
import { MeshBuilder, V, clamp, mulberry32 } from '../palace-parts.js';

export const feast = { v: 0, target: 0 };
export const uFeast = { value: 0 };
const SECS = 4, ease = x => x * x * (3 - 2 * x);
/** Opens the ball, or ends it.  -> true when it opens */
export function turnFeast(on = !feast.target) { feast.target = on ? 1 : 0; return !!on; }
/** Once a frame, by the half one stands in.  -> 0 .. 1, eased */
export function stepFeast(dt) { const d = feast.target - feast.v; if (d) feast.v = Math.abs(d) <= dt / SECS ? feast.target : feast.v + Math.sign(d) * dt / SECS; return (uFeast.value = ease(feast.v)); }

const G = 'fract( sin( dot( gO.xz + gO.y * 0.37, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 )';
/** A material for things of the feast that are set down many times: each grows out of its own origin, in its own moment.  Give it a material nobody else wears. */
export function grows(m, { spread = 0.6 } = {}) {
  const b = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m), old = k(); m.onBeforeCompile = (sh, r) => { b.call(m, sh, r); sh.uniforms.uFeast = uFeast; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFeast;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      { vec3 gO = instanceMatrix[3].xyz; float gD = ${G} * ${spread.toFixed(2)}; transformed *= smoothstep( gD, gD + ${(1 - spread).toFixed(2)}, uFeast ); }
    #endif`); };
  m.customProgramCacheKey = () => 'grows' + spread + '|' + old; return m;
}
/** Marks what belongs to the feast alone: kept out of the contact shadows, and not drawn at all while it is grown to nothing.  -> { show() } once a frame */
export function feastOnly(list) { let n = 0; for (const o of list) { o.userData.noAO = o.userData.soft = o.userData.noAir = o.userData.keep = true; o.castShadow = false; } return { show() { const on = n++ < 4 || uFeast.value > 0.002; for (const o of list) o.visible = on; } }; }

/** The candles' flames, taller than wide, in a halo: one draw call.  list: { at, size, k, color, wait: 0 .. 1 when it is lit }. */
export function feastLights(engine, S, list, { halo = 0.34, heart = 0.17 } = {}) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n * 2), col = new THREE.Color(); list.forEach((l, i) => { p.set(l.at, i * 3); col.set(l.color ?? 0xffa24a).multiplyScalar(l.k ?? 1); c.set([col.r, col.g, col.b], i * 3); s[i * 2] = l.size ?? 0.4; s[i * 2 + 1] = clamp(l.wait ?? (i * 0.61803) % 1, 0, 1); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); const u = { uPx: { value: 1 }, uFeast, uTime: S.uniforms.uTime };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'attribute vec3 aC; attribute vec2 aS; uniform float uPx, uFeast, uTime; varying vec3 vC; void main(){ float on = smoothstep( aS.y * 0.75, aS.y * 0.75 + 0.25, uFeast ); vec4 v = modelViewMatrix * vec4( position, 1.0 ); float want = aS.x * uPx * projectionMatrix[1][1] / max( - v.z, 0.05 ), z = clamp( want, 1.5, 300.0 ); vC = aC * on * ( 1.0 + 0.13 * sin( uTime * 6.1 + aS.y * 91.0 ) + 0.07 * sin( uTime * 11.3 + aS.y * 57.0 ) ) * min( 1.0, want * want / ( z * z ) + 0.15 ); gl_PointSize = z; gl_Position = on > 0.001 ? projectionMatrix * v : vec4( 0.0, 0.0, 2.0, 1.0 ); }',
    fragmentShader: `varying vec3 vC; void main(){ float r = length( gl_PointCoord - 0.5 ) * 2.0; if ( r > 1.0 ) discard; float e = 1.0 - r; vec2 q = ( gl_PointCoord - 0.5 ) * 2.0; q.x *= 1.5; q.y *= q.y < 0.0 ? 0.62 : 1.5; float k = 1.0 - smoothstep( ${(heart * 0.35).toFixed(3)}, ${heart.toFixed(3)}, length( q ) ); gl_FragColor = vec4( vC * ( e * e * e * ${halo.toFixed(3)} + 7.0 * k ), 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 12; o.userData.soft = o.userData.noAir = true; o.onBeforeRender = r => { u.uPx.value = r.getRenderTarget() ? r.getRenderTarget().height * 0.5 : engine.renderHeight * 0.5; m.uniformsNeedUpdate = true; }; return o;
}

/** Petals that sink through the air (none right before the eye, where it would be as large as a hand): n of them, over a round of radius `r` (or a box [x0, z0, x1, z1]), from height y1 to the floor.  One draw call. */
export function petals(S, { n = 400, r = 12, box = null, y1 = 12, size = 0.040, color = 0xf2a096, seed = 7 } = {}) {
  const rnd = mulberry32(seed), g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4), tone = new Float32Array(n); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.7, 0.18, 1, -0.7, 0.18, 1, 0.7, 0.18, -1, 0.7, 0.18, 0, 0, -0.12], 3)); g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
  for (let i = 0; i < n; i++) { const a = rnd() * 6.2832, q = Math.sqrt(rnd()) * r; at.set(box ? [box[0] + rnd() * (box[2] - box[0]), rnd(), box[1] + rnd() * (box[3] - box[1]), rnd()] : [Math.cos(a) * q, rnd(), Math.sin(a) * q, rnd()], i * 4); tone[i] = rnd(); } g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 1)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ uniforms: { uFeast, uTime: S.uniforms.uTime, uC: { value: new THREE.Color(color) } }, side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute vec4 aAt; attribute float aTone; uniform float uFeast, uTime; varying vec2 vQ; varying float vL, vT; void main(){ float w = aAt.w * 6.2831853, t = uTime, f = fract( aAt.y - t * ( 0.030 + 0.022 * aAt.w ) ), y = f * ${y1.toFixed(1)}; vec3 c = vec3( aAt.x + 0.55 * sin( t * 0.7 + w * 3.0 + y ), y + 0.02, aAt.z + 0.55 * cos( t * 0.6 + w * 5.0 + y * 0.8 ) );
      float a = t * ( 0.9 + aAt.w ) + w, b = w * 2.0 + t * 0.7, ca = cos( a ), sa = sin( a ), cb = cos( b ), sb = sin( b ); vec3 p = position * ${size.toFixed(3)} * smoothstep( aTone * 0.8, aTone * 0.8 + 0.2, uFeast ) * smoothstep( 0.0, 0.03, f ) * smoothstep( 1.0, 0.94, f ) * smoothstep( 0.9, 3.2, length( ( modelViewMatrix * vec4( c, 1.0 ) ).xyz ) ); p = vec3( p.x * cb + p.z * sb, p.y, - p.x * sb + p.z * cb ); p = vec3( p.x, p.y * ca - p.z * sa, p.y * sa + p.z * ca );
      vQ = position.xy; vL = 0.45 + 0.55 * abs( sin( a ) ); vT = aTone; gl_Position = projectionMatrix * modelViewMatrix * vec4( c + p, 1.0 ); }`,
    fragmentShader: 'uniform vec3 uC; varying vec2 vQ; varying float vL, vT; void main(){ if ( abs( vQ.y ) > ( 0.50 + 0.22 * vQ.x ) * sqrt( max( 0.0, 1.0 - vQ.x * vQ.x ) ) ) discard; gl_FragColor = vec4( mix( uC, vec3( 0.86, 0.34, 0.30 ), step( 0.72, vT ) ) * vL * 0.46, 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.soft = o.userData.noAir = o.userData.noAO = true; return o;
}

/** A cloth that unrolls with the feast: like cloth() of celina-parts.js, and v runs from where it is held (0) to its end (1).  Its silk: unrolls(silkMaterial(...)). */
export function longCloth(nu, nv, f, sway = () => 0) { const mb = new MeshBuilder(), e = 1.5e-3; mb.grid(nu, nv, (u, v) => { const a = clamp(u - e, 0, 1), b = clamp(u + e, 0, 1), c = clamp(v - e, 0, 1), d = clamp(v + e, 0, 1), n = f(b, v).sub(f(a, v)).cross(f(u, d).sub(f(u, c))); if (n.lengthSq() < 1e-18) n.copy(V(0, 1, 0)); return { p: f(u, v), n: n.normalize(), occ: v, wea: sway(u, v) }; }); return mb.build(); }
export function unrolls(m) {
  const b = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m), old = k(); m.onBeforeCompile = (sh, r) => { b.call(m, sh, r); sh.uniforms.uFeast = uFeast; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = aOcc.x;'); sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uFeast; varying float vRun;\nvoid main() {\n  if ( vRun > uFeast * 1.03 - 0.015 ) discard;'); };
  m.customProgramCacheKey = () => 'unrolls|' + old; return m;
}
