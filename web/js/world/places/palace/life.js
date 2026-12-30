// Small things that move, drawn by the shader alone: the bell of water on a fountain, and fireflies over the gardens.
import { THREE } from '../common.js';

/** Water that rises a hand's breadth and falls back over itself: a bell of radius r, height h.  Stands at its own origin. */
export function waterBell(S, { r = 0.3, h = 0.26, seg = 40 } = {}) {
  const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(0.012 + r * Math.pow(t, 0.9), h * (1 - Math.pow(1 - t * 1.28, 2) * 0.9) * (1 - Math.pow(t, 5)) + 0.004)); }
  const g = new THREE.LatheGeometry(pts, seg), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uC: { value: new THREE.Color(0xffd2a0) } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vE; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vE = - p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uC; varying vec2 vU; varying vec3 vN, vE; void main(){ float a = texture2D( uNoiseA, vec2( vU.x * 3.0, vU.y * 0.35 - uTime * 0.55 ) ).g, b = texture2D( uNoiseA, vec2( vU.x * 7.0, vU.y * 0.8 - uTime * 0.9 ) ).r, e = 1.0 - abs( dot( normalize( vN ), normalize( vE ) ) ); float k = 0.05 + 0.34 * smoothstep( 0.45, 0.75, a * 0.6 + b * 0.4 ) + 0.35 * e * e; gl_FragColor = vec4( uC * k * ( 1.0 - 0.5 * vU.y ) * 0.55, 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.renderOrder = 8; o.userData.soft = o.userData.noAir = true; return o;
}

/** Fireflies: `at` = [[x, y, z], ...], each wandering about its place and glowing in its own time.  One draw call. */
export function fireflies(engine, S, at, { size = 0.10, color = 0xd8ff8a, k = 1.6 } = {}) {
  const n = at.length, p = new Float32Array(n * 3), s = new Float32Array(n); at.forEach((a, i) => { p.set(a, i * 3); s[i] = (i * 0.61803) % 1; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); const u = { uTime: S.uniforms.uTime, uPx: { value: 400 }, uC: { value: new THREE.Color(color).multiplyScalar(k) }, uSize: { value: size } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: u,
    vertexShader: 'attribute float aS; uniform float uTime, uPx, uSize; varying float vK; void main(){ float w = aS * 6.2831853, t = uTime; vec3 q = position + vec3( sin( t * 0.23 + w * 5.0 ) * 0.9 + sin( t * 0.61 + w * 3.0 ) * 0.25, sin( t * 0.37 + w * 7.0 ) * 0.35, cos( t * 0.19 + w * 2.0 ) * 0.9 + cos( t * 0.53 + w * 9.0 ) * 0.25 ); vec4 v = modelViewMatrix * vec4( q, 1.0 ); vK = pow( max( 0.0, sin( t * ( 0.5 + 0.4 * aS ) + w * 4.0 ) ), 3.0 ); gl_PointSize = clamp( uSize * uPx * projectionMatrix[1][1] / - v.z, 2.0, 60.0 ); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 uC; varying float vK; void main(){ float r = length( gl_PointCoord - 0.5 ) * 2.0; if ( r > 1.0 ) discard; float e = 1.0 - r; gl_FragColor = vec4( uC * vK * ( e * e * e * 0.5 + 2.2 * ( 1.0 - smoothstep( 0.05, 0.22, r ) ) ), 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 12; o.onBeforeRender = r => { u.uPx.value = r.getRenderTarget() ? r.getRenderTarget().height * 0.5 : engine.renderHeight * 0.5; m.uniformsNeedUpdate = true; }; return o;
}

/** The light that stands in a doorway and lies on its sill: soft long folds, brighter toward the floor, nothing hard at its edges.
 *  Stands on its own origin, facing +z; `reach`: how far it lies on the floor before and behind.  One draw call. */
export function doorLight(S, { w = 2.3, h = 4.1, color = 0xffb060, k = 1, reach = 0.9 } = {}) {
  const g = new THREE.BufferGeometry(), x = w / 2; g.setAttribute('position', new THREE.Float32BufferAttribute([-x, 0, 0, x, 0, 0, x, h, 0, -x, h, 0, -x, 0.012, reach, x, 0.012, reach, x, 0.012, -reach, -x, 0.012, -reach], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([-1, 0, 1, 0, 1, h, -1, h, -1, 1, 1, 1, 1, -1, -1, -1], 2)); g.setAttribute('aFlat', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uH: { value: h }, uC: { value: new THREE.Color(color).multiplyScalar(k) } },
    vertexShader: 'attribute float aFlat; varying vec2 vU; varying float vF; void main(){ vU = uv; vF = aFlat; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime, uH; uniform vec3 uC; varying vec2 vU; varying float vF; void main(){
      float e = max( 0.0, 1.0 - vU.x * vU.x ), a; if ( vF > 0.5 ) a = 0.42 * e * pow( max( 0.0, 1.0 - vU.y * vU.y ), 2.0 );
      else { float y = vU.y, n = texture2D( uNoiseA, vec2( vU.x * 0.055 + 0.3, y * 0.006 + uTime * 0.0025 ) ).g, f = texture2D( uNoiseA, vec2( vU.x * 0.21 - uTime * 0.0018, y * 0.010 + 0.6 ) ).r;
        a = pow( e, 1.1 ) * ( 0.13 + 0.95 * exp( - y * 0.80 ) ) * ( 0.62 + 0.9 * smoothstep( 0.3, 0.75, n ) * ( 0.55 + 0.7 * f ) ) * smoothstep( 0.0, 0.30, y + 0.06 ) * smoothstep( uH, uH * 0.55, y ); }
      gl_FragColor = vec4( uC * a, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 8; o.userData.soft = o.userData.noAir = true; return o;
}
