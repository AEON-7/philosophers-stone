// THE COLUMN OF GOLD, one can stand in it.  The pour of common.js is drawn on an open pipe; here the pipe is closed at both ends and only its far side is
// drawn, so there is light on every ray, from without and from within, and nothing for the near plane to cut.  From without it lies as deep as the place where
// a ray enters it, so that columns and strings before it stand before it; from within, as deep as its far side, so that whoever stands near stays clear.
// The lit air right before an eye that stands
// in it is thinned, so that one still sees the hall.  Very long ways through the light (straight up, from the middle) are held back softly: the opening glows and is not burnt out.
import { THREE } from '../common.js';

export function column(st, { radius: R, top: R1 = R, height: H, color, strength, edge, comb, rays = 9, head, headLength, foot, fadeTop = 0.02, steps }) {
  const B = Math.max(R, R1), g = new THREE.CylinderGeometry(B, B, H, 64, 1, false).translate(0, H / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uR: { value: new THREE.Vector3(R, R1, H) }, uK: { value: new THREE.Vector4(strength, edge, comb, rays) }, uE: { value: new THREE.Vector4(head, headLength, foot, fadeTop) },
      uNoiseA: st.S.uniforms.uNoiseA, uTime: st.S.uniforms.uTime },
    vertexShader: 'varying vec3 vO, vC; varying mat4 vM; void main(){ vO = position; vC = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; vM = projectionMatrix * modelViewMatrix; gl_Position = vM * vec4( position, 1.0 ); }',
    fragmentShader: `uniform vec3 uC, uR; uniform vec4 uK, uE; uniform sampler2D uNoiseA; uniform float uTime; varying vec3 vO, vC; varying mat4 vM;
      void main(){
        vec3 ro = vC, rd = normalize( vO - vC ); const float B = ${B.toFixed(3)}; float out_ = length( ro.xz ) - B;
        float a = max( dot( rd.xz, rd.xz ), 1e-6 ), b = dot( ro.xz, rd.xz ), q = max( b * b - a * ( dot( ro.xz, ro.xz ) - B * B ), 0.0 ); q = sqrt( q );
        float ry = abs( rd.y ) < 1e-5 ? 1e-5 : rd.y, ya = - ro.y / ry, yb = ( uR.z - ro.y ) / ry, t0 = max( max( ( - b - q ) / a, min( ya, yb ) ), 0.0 ), t1 = min( ( - b + q ) / a, max( ya, yb ) ); if ( t1 <= t0 ) discard;
        float into = ( ro.y > 0.0 && ro.y < uR.z ) ? 1.0 - smoothstep( 0.05, 0.75, out_ ) : 0.0;
        vec4 cp = vM * vec4( ro + rd * max( mix( t0, t1, into ), 0.25 ), 1.0 ); gl_FragDepth = clamp( cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0 );
        float dt = ( t1 - t0 ) / float( ${steps} ), j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), acc = 0.0;
        for ( int i = 0; i < ${steps}; i++ ) {
          vec3 p = ro + rd * ( t0 + ( float( i ) + j ) * dt ); float h = p.y / uR.z, rr = length( p.xz ) / mix( uR.x, uR.y, h ); if ( rr > 1.0 ) continue;
          vec2 e = p.xz / mix( uR.x, uR.y, h );
          float ray = texture( uNoiseA, e * 0.055 * uK.w + vec2( 0.17, 0.43 ) + uTime * 0.0006 ).r * 0.6 + texture( uNoiseA, e * 0.15 * uK.w + 0.7 ).g * 0.4;
          float dust = texture( uNoiseA, vec2( p.x + p.z * 0.6, p.y * 0.55 - uTime * 0.05 ) * 0.9 / B ).r;
          float d = max( 1.0 - smoothstep( uK.y, 1.0, rr ), 0.0 ) * mix( 1.0, 0.25 + 2.1 * smoothstep( 0.38, 0.68, ray ), uK.z ) * ( 0.78 + 0.44 * dust );
          d *= 1.0 + uE.x * exp( ( p.y - uR.z ) / uE.y ) + uE.z * exp( - p.y * 5.0 / uR.z );
          acc += d * smoothstep( 1.0, 1.0 - uE.w, h ) * dt * ( 1.0 - into * ( 1.0 - smoothstep( 0.3, 5.0, t0 + ( float( i ) + j ) * dt ) ) * 0.75 );
        }
        float x = acc / ( 1.5 * B ); if ( x > 1.1 ) x = 1.1 + 2.6 * ( 1.0 - exp( ( 1.1 - x ) / 2.6 ) );
        float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
        gl_FragColor = vec4( max( uC * mix( vec3( 1.0 ), vec3( 1.22, 0.90, 0.55 ), into * smoothstep( 0.9, 2.8, x ) ) * x * uK.x + n * 0.0015, 0.0 ), 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 10; mesh.frustumCulled = false; return mesh;
}
/** The mouth the light comes from: a bright round of haze high in the crown, so that whoever looks up sees gold in the whole opening and no hole beside the light. */
export function mouth(radius, y, color, k) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 48).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform vec3 uC; varying vec2 vU; void main(){ float r = length( vU ) * 2.0; gl_FragColor = vec4( uC * mix( 1.0, 0.42, smoothstep( 0.2, 1.0, r ) ), 0.94 );\n#include <tonemapping_fragment>\n}' }));
  m.position.y = y; m.renderOrder = 4; m.name = 'mouth'; m.matrixAutoUpdate = false; m.updateMatrix(); return m;
}
