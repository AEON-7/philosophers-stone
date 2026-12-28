// Needles, near and far.  Thousands of small blades are lit at their corners, not at every pixel, with the same moon, sky, snow and
// lamps as the stones; that is what lets a garden full of pines stand in front of a forest of three thousand cedars.
import { THREE } from '../common.js';
import { fogSunUniform } from '../../../core/glsl.js';
import { HOUR } from './hour.js';

/** o: { color, scale, snow: how much snow lies on it, lo: how level it must lie, sway: metres at the tip, up, upK, under: how light the underside is (left out: like the top), lamps: GLSL as in lampLight, pars, uniforms } */
export function leafMaterial(M, o = {}) {
  const C = (h, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) }), L = HOUR;
  return new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), fogSunP: fogSunUniform, uNoiseA: { value: M.noise.A }, uLeafC: C(o.color), uLeafS: { value: new THREE.Vector4(o.scale ?? 1, o.snow ?? 0.5, o.lo ?? 0.5, o.sway ?? 0) },
      uMoonD: { value: new THREE.Vector3(...L.moon.at).sub(new THREE.Vector3(4, 0, -4)).normalize() }, uMoonC: C(L.moon.color, L.moon.k), uEastD: { value: new THREE.Vector3(...L.east.at).normalize() }, uEastC: C(L.east.color, L.east.k), uUp: C(o.up ?? 0x33447e, o.upK ?? 0.9), uDown: C(0x0a0a14, 0.7), uT: M.uniforms.uTime, ...(o.uniforms || {}) },
    vertexShader: /* glsl */`
      #include <common>
      uniform sampler2D uNoiseA; uniform vec3 uLeafC, uMoonD, uMoonC, uEastD, uEastC, uUp, uDown; uniform vec4 uLeafS; uniform float uT; attribute vec2 aOcc; varying vec3 vC, vW; ${o.pars || ''}
      vec3 gL, gN; void lampAdd( vec3 dv, vec3 col, float reach ){ float d2 = dot( dv, dv ), k2 = d2 / ( reach * reach ), fo = clamp( 1.0 - k2 * k2, 0.0, 1.0 ); if ( fo > 0.0 ) gL += col * fo * fo / max( d2, 0.05 ) * ( 0.35 + 0.65 * max( dot( gN, normalize( dv ) ), 0.0 ) ); }
      #define lamp( at, col, reach ) lampAdd( ( at ) - P, col, reach );
      #define beam( toward, col ) gL += ( col ) * max( dot( gN, toward ), 0.0 );
      void main(){
        vec4 q = vec4( position, 1.0 ); vec3 n = normal;
        #ifdef USE_INSTANCING
          q = instanceMatrix * q; n = mat3( instanceMatrix ) * n;
        #endif
        q = modelMatrix * q; n = normalize( mat3( modelMatrix ) * n );
        q.xz += uLeafS.w * aOcc.y * vec2( sin( uT * 0.9 + q.x * 0.35 + q.y * 0.2 ), cos( uT * 0.7 + q.z * 0.3 ) );
        vec3 P = q.xyz; gN = n; gL = uMoonC * max( dot( n, uMoonD ), 0.0 ) + uEastC * max( dot( n, uEastD ), 0.0 );
        ${o.glsl || ''}
        vec4 a = textureLod( uNoiseA, P.xz * uLeafS.x * 0.9 + P.y * 0.31, 2.0 ), s1 = textureLod( uNoiseA, P.xz * 0.11, 1.0 );
        float sn = smoothstep( 0.5, 0.62, s1.r * 0.75 + a.r * 0.25 + ( uLeafS.y - 0.5 ) * 0.9 - aOcc.y * 0.5 ) * smoothstep( uLeafS.z, uLeafS.z + 0.2, n.y );
        vec3 alb = mix( uLeafC * mix( 0.45, 1.3, a.g ), vec3( 0.72, 0.77, 0.86 ), sn );
        vC = alb * ( gL + mix( uDown, uUp, 0.5 + 0.5 * n.y ) ) * RECIPROCAL_PI * ( 1.0 - 0.6 * aOcc.x );
        vW = P; gl_Position = projectionMatrix * viewMatrix * q;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC, vW;
      #include <common>
      ${THREE.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth; varying vec3 vFogWorld;', '')}
      void main(){ gl_FragColor = vec4( mix( vC${o.under ? ` * ( gl_FrontFacing ? 1.0 : ${o.under.toFixed(2)} )` : ''}, heightFogColor( vW ), heightFogAmount( vW ) ), 1.0 ); }` });
}
