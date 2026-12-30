// THE BANK OF MIST ON THE RIVER, where the night of one half ends and the morning of the other begins (ferry.js: MIST).  A few soft sheets low over the water: no march, no light of its own.
import { THREE } from '../common.js';
import { MIST } from './ferry.js';

export function mistBank(S, { color, glow = 0x000000, toward = [0, 0, 1], k = 0.62, sheets = 5, width = 460, height = 15, on = 0 }) {      // on: how far the bank goes on behind the middle, the way the boat leaves this half: there the veil is thickest when the halves change
  const n = sheets, g = new THREE.BufferGeometry(), P = [], U = [], I = []; for (let i = 0; i < n; i++) { const z = MIST.z - 13 + Math.min(0, on) + (26 + Math.abs(on)) * i / (n - 1), a = P.length / 3; P.push(-width / 2, -0.2, z, width / 2, -0.2, z, width / 2, height, z, -width / 2, height, z); U.push(0, 0, i, 1, 0, i, 1, 1, i, 0, 1, i); I.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { uTime: S.uniforms.uTime, uNoiseA: { value: S.core.noise.A }, uC: { value: new THREE.Color(color) }, uG: { value: new THREE.Color(glow) }, uT: { value: new THREE.Vector3(...toward).normalize() }, uK: { value: k } },
    vertexShader: 'attribute vec3 aU; varying vec3 vU, vW; void main(){ vU = aU; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime, uK; uniform vec3 uC, uG, uT; varying vec3 vU, vW;
      void main(){ float x = vW.x, y = vU.y; vec2 q = vec2( x * 0.0042 + vU.z * 0.37 + uTime * ( 0.0012 + 0.0004 * vU.z ), y * 0.16 + vU.z * 0.21 ); float a = texture2D( uNoiseA, q ).r, b = texture2D( uNoiseA, q * vec2( 3.1, 2.3 ) - uTime * 0.0015 ).g;
        float h = 0.34 + 0.62 * a, k = smoothstep( h, h * 0.18, y ) * ( 0.42 + 0.85 * b ), d = distance( cameraPosition, vW ); k *= smoothstep( 0.0, 0.16, vU.x ) * smoothstep( 1.0, 0.84, vU.x ) * smoothstep( 2.0, 15.0, d ) * smoothstep( 0.0, 0.25 + 2.1 * ( 1.0 - smoothstep( 25.0, 90.0, d ) ), vW.y ) * uK;   // near by a sheet thins out before it meets the water or the deck: no edge where it cuts them
        vec3 v = normalize( vW - cameraPosition ); gl_FragColor = vec4( uC * ( 0.75 + 0.5 * b ) + uG * pow( max( dot( v, uT ), 0.0 ), 5.0 ), clamp( k, 0.0, 0.92 ) );
        #include <tonemapping_fragment>
      }` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 20; o.userData.soft = true; o.frustumCulled = true; g.computeBoundingSphere(); return o;
}
