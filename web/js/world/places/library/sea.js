// THE SEA AT DUSK, painted: what the water would mirror is computed, not drawn a second time.  For the sea seen from the rim, 43 m above it, and for the
// harbour at the lowest quality, where no mirror is drawn: then the hall, its ring of light and the burning gate are in it too, as plain bodies.
import { THREE } from '../common.js';
import { Q } from './plan.js';

/** The lamps along the quay as broken streaks on the water, for an eye out on the water (coordinates of the quay). */
export const ROW = `
  vec3 streak( vec3 P, vec3 C, vec2 g, float xl, float yl, float zl, float w ){ float t = ( zl - C.z ) / ( P.z - C.z ), xh = C.x + ( P.x - C.x ) * t + g.x * 34.0, dx = ( xh - xl ) / w, off = 1.0 / t - C.y / ( C.y + yl );
    return vec3( 1.0, 0.44, 0.10 ) * exp( - dx * dx ) * exp( - pow( abs( off ) / ( off < 0.0 ? 0.13 : 0.06 ), 1.4 ) ) * smoothstep( -0.01, 0.06, g.y + 0.6 * g.x ) * ( 0.45 + 0.55 * fract( abs( xl ) * 0.377 ) ); }
  vec3 rowOf( vec3 P, vec3 C, vec2 g ){ if ( P.z < 205.5 || C.z < P.z + 0.5 ) return vec3( 0.0 );
    float t = ( 199.4 - C.z ) / ( P.z - C.z ), i = clamp( floor( ( C.x + ( P.x - C.x ) * t ) / 17.0 + 0.5 ), -7.0, 7.0 ); vec3 c = abs( i ) < 0.5 ? vec3( 0.0 ) : streak( P, C, g, i * 17.0, 5.6, 199.4, 0.9 );
    return c + streak( P, C, g, 38.0, 5.6, 203.0, 1.7 ) * 1.6 + streak( P, C, g, -38.0, 5.6, 203.0, 1.7 ) * 1.6; }`;

/** o: { dusk: the table of lastLight, zenith, mid, body (sRGB hex), level (height of the water), harbour: draw the hall in it, lighthouse: [x, y, z] } */
export function duskSea(st, o) {
  const D = o.dusk, c = (x, k = 1) => ({ value: new THREE.Color(x).multiplyScalar(k) }), rad = Math.PI / 180;
  const m = new THREE.ShaderMaterial({ fog: false, name: 'dusk sea', defines: o.harbour ? { HARBOUR: '' } : {},
    uniforms: { uL: c(D.line), uM: c(D.mid), uH: c(D.high), uB: c(D.base), uZ: c(o.zenith), uN: c(o.mid), uBody: c(o.body ?? 0x0a1230), uT: { value: new THREE.Vector2(...D.toward).normalize() }, uE: { value: new THREE.Vector3(...D.heights).multiplyScalar(rad) }, uK: { value: new THREE.Vector3(D.k ?? 1, D.away ?? 0.15, D.cloud ?? 0.5) },
      uPh: { value: new THREE.Vector3(...o.lighthouse) }, uNoiseA: st.S.uniforms.uNoiseA, uNoiseN: st.S.uniforms.uNoiseN, uTime: st.S.uniforms.uTime },
    vertexShader: 'varying vec3 vP; void main(){ vec4 p = modelMatrix * vec4( position, 1.0 ); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform vec3 uL, uM, uH, uB, uZ, uN, uBody, uE, uK, uPh; uniform vec2 uT; uniform sampler2D uNoiseA, uNoiseN; uniform float uTime; varying vec3 vP;
      ${ROW}
      vec3 sky( vec3 d ){ float e = asin( clamp( d.y, 0.0, 1.0 ) ), s = dot( normalize( d.xz ), uT ) * 0.5 + 0.5, side = mix( uK.y, 1.0, pow( s, 5.0 ) );
        vec3 c = uL * exp( - e / uE.x ) * side * side * 1.3 + uM * exp( - e / uE.y ) * side + uH * ( 1.0 - 0.8 * exp( - e / uE.y ) * side ) * exp( - e / uE.z ) * mix( 0.6, 1.0, side ) + uB * 0.8;
        return mix( mix( uN, uZ, smoothstep( 0.05, 0.6, d.y ) ), c * uK.x, exp( - e / ( uE.z * 1.3 ) ) ); }
      #ifdef HARBOUR
      // the hall as the water sees it: a drum with its foot in lamplight, the gate, the ring of gold, the dome, the thread of light above
      vec4 hall( vec3 o, vec3 d ){
        float a = dot( d.xz, d.xz ), b = dot( o.xz, d.xz ), q = b * b - a * ( dot( o.xz, o.xz ) - 96.0 * 96.0 ); vec4 c = vec4( 0.0 ); if ( b > 0.0 ) return c;
        float miss = abs( o.x * d.z - o.z * d.x ) / sqrt( a ), y0 = o.y - d.y * b / a; c.rgb += vec3( 1.0, 0.46, 0.13 ) * 0.42 * ( exp( - miss * miss / 90.0 ) + 0.20 * exp( - miss * miss / 1400.0 ) ) * smoothstep( 108.0, 116.0, y0 );
        if ( q > 0.0 ) { float t = ( - b - sqrt( q ) ) / a; vec3 h = o + d * t; float rib = 0.75 + 0.25 * smoothstep( 0.25, 0.5, abs( fract( atan( h.x, h.z ) * 7.0028 ) - 0.5 ) );
          if ( h.y < 41.6 ) { c = vec4( ( vec3( 0.060, 0.046, 0.075 ) + vec3( 1.0, 0.40, 0.12 ) * 0.42 * exp( - h.y / 7.0 ) ) * rib, 1.0 ); c.rgb = mix( c.rgb, vec3( 2.1, 0.95, 0.26 ), ( 1.0 - smoothstep( 3.8, 5.0, abs( h.x ) ) ) * step( 0.0, h.z ) ); }
          else if ( h.y < 50.0 ) c = vec4( vec3( 1.7, 0.72, 0.17 ) * ( 0.55 + 0.45 * rib ), 1.0 ); }
        { vec3 O = ( o - vec3( 0.0, 49.5, 0.0 ) ) / vec3( 91.0, 62.0, 91.0 ), E = d / vec3( 91.0, 62.0, 91.0 ); float A = dot( E, E ), B = dot( O, E ), C2 = B * B - A * ( dot( O, O ) - 1.0 ); if ( C2 > 0.0 ) { vec3 h = O + E * ( - B - sqrt( C2 ) ) / A; if ( h.y > 0.0 ) c = vec4( vec3( 0.026, 0.030, 0.072 ) * ( 0.7 + 0.5 * h.y ) + vec3( 0.09, 0.03, 0.03 ) * max( dot( normalize( h.xz ), uT ), 0.0 ) * ( 1.0 - h.y ), 1.0 ); } }
        return c; }
      #endif
      void main(){
        vec3 V = vP - cameraPosition; float D = length( V ); V /= D; float t = uTime;
        vec2 a = texture( uNoiseN, vP.xz * 0.021 + vec2( t * 0.004, t * 0.0026 ) ).ba * 2.0 - 1.0, b = texture( uNoiseN, vP.xz * 0.115 - vec2( t * 0.010, - t * 0.012 ) ).rg * 2.0 - 1.0, k = texture( uNoiseN, vP.xz * 0.43 + vec2( t * 0.03, 0.0 ) ).rg * 2.0 - 1.0;
        vec2 g = ( a * 0.45 + b * 0.38 + k * 0.17 ) * ${o.harbour ? '0.060' : '0.13'}; vec3 n = normalize( vec3( - g.x, 1.0, - g.y ) ), r = reflect( V, n ); r.y = abs( r.y );
        float F = 0.02 + 0.98 * pow( 1.0 - clamp( dot( - V, n ), 0.0, 1.0 ), 5.0 ); vec3 up = r; up.y += 0.014 + 0.03 * smoothstep( 60.0, 700.0, D ) * ( 1.0 - smoothstep( 1300.0, 2700.0, D ) );
        vec3 c = sky( normalize( up ) ); float gust = texture( uNoiseA, vP.xz * 0.0016 + t * 0.0004 ).r; c *= 0.80 + 0.40 * gust;
        #ifdef HARBOUR
          vec3 P = vP; vec3 rh = normalize( vec3( r.x, r.y, r.z ) ); vec4 h = hall( P, rh ); c = mix( c * 0.62, h.rgb, h.a ) + h.rgb * ( 1.0 - h.a ); F = min( 1.0, F * 1.20 + 0.03 );
        #endif
        c = c * F + uBody * ( 1.0 - F ) * ( 0.8 + 0.5 * gust );
        // toward the place where the sun went the backs of all the small waves catch the last red: a broad path of it
        { float w = pow( max( dot( normalize( V.xz ), uT ) * 0.5 + 0.5, 0.0 ), 14.0 ); c += mix( uL, uM, 0.35 ) * w * ${o.harbour ? '0.05' : '0.17'} * exp( V.y / 0.15 ) * ( 0.35 + 1.5 * smoothstep( -0.015, 0.05, g.x + 0.5 * g.y ) ); }
        { vec3 l = normalize( uPh - vP ); float s = max( dot( reflect( V, n ), l ), 0.0 ); c += vec3( 1.0, 0.55, 0.20 ) * ( pow( s, 900.0 ) * 1.4 + pow( s, 90.0 ) * 0.10 ) * F; }
        #ifdef HARBOUR
          c += rowOf( vP, cameraPosition, g ) * 0.9 * min( 1.0, F * 1.6 );
        #else
          // along the quay the lamps lie on the ripples
          { float dx = ( fract( vP.x / 17.0 + 0.5 ) - 0.5 ) * 17.0, dz = max( vP.z - 201.0, 0.0 ); if ( vP.z > 200.0 && abs( vP.x ) < 128.0 ) c += vec3( 1.0, 0.45, 0.13 ) * 0.16 * exp( - ( dx * dx ) / ( 5.0 + dz * 1.5 ) - dz / 11.0 ) * ( 0.4 + 6.0 * max( g.y, 0.0 ) * 3.0 ); }
        #endif
        vec3 hz = sky( normalize( vec3( V.x, 0.004, V.z ) ) ); c = mix( c, hz, 0.75 * smoothstep( 900.0, 2800.0, D ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
      }` });
  return m;
}
