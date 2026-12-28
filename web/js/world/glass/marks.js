// THE MARKS: every bar, point, ring, rule and card of a hall in one instanced mesh; the shape is chosen in the shader.
import { THREE } from '../../core/engine.js';
import { MARK } from './pen.js';
import { PANES, instanced } from './ink.js';

export function createMarks(frames, max) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { ...frames.uniforms, uPx: { value: 500 } },
    vertexShader: `${PANES(frames.n)} uniform float uPx; attribute vec4 aA, aB, aC; attribute vec3 aP; varying vec2 vL; varying vec4 vB, vC; varying vec3 vH;
      void main(){ vec2 q = position.xy * 2.0 - 1.0, h = aA.zw; vec4 c4 = projectionMatrix * viewMatrix * vec4( onPane( aP.x, aA.xy, 0.0 ), 1.0 ); float px = uPx * projectionMatrix[1][1] / max( c4.w, 0.05 );
        h.y = aP.z > 0.5 ? max( h.y, 0.55 / px ) : h.y;                                       // a rule is never thinner than a point of the picture: it fades instead
        float thin = aP.z > 0.5 ? clamp( aA.w * px / 0.55, 0.25, 1.0 ) : 1.0; vec2 e = h + 1.5 / px; vL = q * e; float c = cos( aB.w ), s = sin( aB.w ); vec2 p = aA.xy + vec2( c * vL.x - s * vL.y, s * vL.x + c * vL.y );
        vB = aB; vC = aC; vC.a *= thin; vH = vec3( h, aP.y ); gl_Position = projectionMatrix * viewMatrix * vec4( onPane( aP.x, p, 0.005 ), 1.0 ); if ( max( h.x, h.y ) * px < 0.22 || behind( aP.x ) ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
    fragmentShader: `varying vec2 vL; varying vec4 vB, vC; varying vec3 vH;
      void main(){ float d, a; vec4 c = vC;
        if ( vB.x < 0.5 ) { vec2 q = abs( vL ) - vH.xy + vB.y; d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - vB.y; if ( vB.z > 0.0 ) d = abs( d + vB.z * 0.5 ) - vB.z * 0.5; }
        else if ( vB.x < 1.5 ) { float r = length( vL ); d = abs( r - vH.x + vB.z * 0.5 ) - vB.z * 0.5; if ( vH.z < 0.999 ) { float t = fract( atan( vL.x, - vL.y ) / 6.2831853 + 1.0 ); if ( vH.z < 0.0 ) c.a *= smoothstep( 0.15, 0.30, abs( fract( t * - vH.z ) - 0.5 ) ); else c.a *= t < vH.z ? 1.0 : 0.16; } }
        else if ( vB.x < 2.5 ) d = length( vL ) - vH.x;
        else { float r = clamp( 1.0 - length( vL ) / max( vH.x, 1e-4 ), 0.0, 1.0 ); gl_FragColor = vec4( c.rgb, c.a * r * r ); if ( c.a * r < 0.003 ) discard;
          #include <tonemapping_fragment>
          return; }
        float w = max( fwidth( d ), 1e-5 ); a = clamp( 0.5 - d / w, 0.0, 1.0 ) * c.a; if ( a < 0.004 ) discard; gl_FragColor = vec4( c.rgb, a );
        #include <tonemapping_fragment>
      }` });
  return instanced(max, MARK, [['aA', 4], ['aB', 4], ['aC', 4], ['aP', 3]], m, 7.5, 'glass-marks');
}
