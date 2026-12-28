// THE GLASS: all panes of a hall in one mesh.  Very dark blue, thinner at its edges so that the light of the room shimmers round the writing, a line of
// light along its upper edge, one slow streak that goes with the eye.  Not connected: frosted, etched in thin gold with the pattern of the old screens.
// One pane may carry the earth (its coasts and lights come from one small picture that is made when the hall is built).
import { THREE } from '../../core/engine.js';
import { signedDistance } from './far.js';
import { LAND, SEA, VIEW, toMap } from './land.js';
import { PANES, instanced } from './ink.js';

export const KIND = { glass: 0, solid: 1, world: 2 };
/** The earth as one picture of two channels: how far a point is from the coast, and the lights of the towns. */
function earth(towns, W = 1024, H = 384) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), at = (lon, lat) => [(lon - VIEW.west) / 360 * W, (VIEW.north - lat) / (VIEW.north - VIEW.south) * H];
  const draw = p => { for (const s of [0, 360, -360]) { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(...at(p[i] + s, p[i + 1])); g.closePath(); g.fill(); } };
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; LAND.forEach(draw); g.fillStyle = '#000'; SEA.forEach(draw);
  const im = g.getImageData(0, 0, W, H).data, a = new Float32Array(W * H), d0 = new Uint8Array(W * H * 2); for (let i = 0; i < a.length; i++) a[i] = im[i * 4] / 255;
  const d = signedDistance(a, W, H); for (let i = 0; i < a.length; i++) d0[i * 2] = Math.max(0, Math.min(255, 128 + d[i] * 8));
  for (const [lat, lon, k = 1] of towns) { const [u, v] = toMap(lat, lon), x = u * W, y = v * H; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const X = ((Math.round(x) + i) % W + W) % W, Y = Math.round(y) + j; if (Y < 0 || Y >= H) continue; const r = Math.hypot(Math.round(x) + i - x, Y - y), o = (Y * W + X) * 2 + 1; d0[o] = Math.min(255, d0[o] + 235 * k * Math.exp(-r * r * 0.9) + 30 * k * Math.exp(-r * r * 0.12)); } }
  const t = new THREE.DataTexture(d0, W, H, THREE.RGFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** panes: [{ w, h, kind, map?: [x, y, w, h] }]; state(k, v): 0 frosted ... 1 clear. */
export function createSheets(frames, panes, { solid = false, towns = [], time }) {
  const world = panes.find(p => p.map), n = frames.n, st = new Float32Array(n).fill(0);
  const m = new THREE.ShaderMaterial({ transparent: !solid, depthWrite: solid, fog: false, side: THREE.DoubleSide, uniforms: { ...frames.uniforms, uState: { value: st }, uEarth: { value: world ? earth(towns) : null }, uMap: { value: new THREE.Vector4(...(world ? world.map : [0, 0, 1, 1])) }, uTime: time },
    vertexShader: `${PANES(n)} uniform float uState[${n}]; attribute vec4 aA; attribute float aK; varying vec2 vP, vS; varying vec3 vK, vE; void main(){ vS = aA.xy; vP = position.xy * aA.xy; int i = int( aA.w + 0.5 ); vK = vec3( aA.z, uState[i], aK );
      vec3 e = cameraPosition - uO[i]; vE = vec3( dot( e, uR[i] ), - dot( e, uU[i] ), dot( e, cross( uR[i], uU[i] ) ) ); gl_Position = projectionMatrix * viewMatrix * vec4( onPane( aA.w, vP, 0.0 ), 1.0 ); }`,
    fragmentShader: `uniform sampler2D uEarth; uniform vec4 uMap; uniform float uTime; varying vec2 vP, vS; varying vec3 vK, vE;
      float hash( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
      float noise( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      float seg( vec2 p, vec2 a, vec2 b ){ vec2 q = p - a, c = b - a; return length( q - c * clamp( dot( q, c ) / dot( c, c ), 0.0, 1.0 ) ); }
      float hemp( vec2 p ){ vec2 s = vec2( 1.0, 1.7320508 ), a = mod( p, s ) - s * 0.5, b = mod( p + s * 0.5, s ) - s * 0.5, q = dot( a, a ) < dot( b, b ) ? a : b; q = abs( q );                     // the hemp leaf of the old screens
        float k = min( dot( q, vec2( 0.5, - 0.8660254 ) ), 0.0 ); q -= 2.0 * k * vec2( 0.5, - 0.8660254 ); q = abs( q );
        float d = seg( q, vec2( 0.0 ), vec2( 0.5, 0.2886751 ) ); d = min( d, seg( q, vec2( 0.0 ), vec2( 0.3333, 0.0 ) ) ); d = min( d, seg( q, vec2( 0.3333, 0.0 ), vec2( 0.5, 0.2886751 ) ) ); d = min( d, seg( q, vec2( 0.3333, 0.0 ), vec2( 0.5, 0.0 ) ) ); return min( d, abs( q.x - 0.5 ) ); }
      void main(){
        vec2 e = min( vP, vS - vP ); float edge = min( e.x, e.y ), top = vP.y / vS.y, on = vK.y, solid = step( 0.5, vK.x ) * step( vK.x, 1.5 ); bool front = vE.z > 0.0;
        vec3 night = vec3( 0.0021, 0.0037, 0.0130 ), c = mix( night * 1.7, night, smoothstep( 0.0, 0.9, top ) );
        float a = mix( 0.60, 0.93, smoothstep( 0.0, 0.12, edge ) ); a = mix( a, 1.0, solid );
        vec2 v = normalize( vec2( vE.x - vP.x, max( abs( vE.z ), 0.3 ) ) ); float s = vP.x * 0.55 + vP.y * 0.32 - v.x * 0.9 - vS.x * 0.32 + sin( uTime * 0.05 + vK.z * 7.0 ) * 0.12;                                   // the streak goes with the eye
        c += vec3( 0.020, 0.024, 0.036 ) * ( exp( - s * s * 26.0 ) + 0.5 * exp( - ( s - 0.34 ) * ( s - 0.34 ) * 190.0 ) ) * ( 1.0 - 0.6 * solid );
        if ( on < 0.99 ) {
          float w = max( fwidth( vP.x ) + fwidth( vP.y ), 1e-4 ), h = hemp( ( vP - vS * vec2( 0.5, 0.5 ) ) / 0.44 ) * 0.44, l = ( 1.0 - smoothstep( 0.0014, 0.0014 + w, h ) ) * clamp( 0.0042 / w, 0.05, 1.0 );
          float n = noise( vP * 170.0 ) * 0.5 + noise( vP * 41.0 ) * 0.5, m = smoothstep( 0.02, 0.22, edge ); vec3 frost = vec3( 0.0085, 0.0125, 0.0260 ) * ( 0.72 + 0.56 * n ) + vec3( 0.60, 0.34, 0.075 ) * l * 0.34 * m; c = mix( frost, c, on ); a = mix( 0.965, a, on );
        }
        if ( vK.x > 1.5 && on > 0.01 ) {
          vec2 q = ( vP - uMap.xy ) / uMap.zw; vec2 in_ = step( vec2( 0.0 ), q ) * step( q, vec2( 1.0 ) ); float k = in_.x * in_.y * on * smoothstep( 0.0, 0.03, q.x ) * smoothstep( 1.0, 0.97, q.x ) * smoothstep( 0.0, 0.05, q.y ) * smoothstep( 1.0, 0.9, q.y );
          if ( k > 0.0 ) { vec2 t = texture2D( uEarth, q + ( vec2( noise( q * 260.0 ), noise( q * 260.0 + 9.0 ) ) - 0.5 ) * 0.0032 ).rg; float d = ( t.r - 0.5 ) * 32.0, w = max( fwidth( d ), 0.02 ), land = smoothstep( - 0.3, 0.3, d );
            vec2 g = vec2( q.x * 180.0, q.y * 67.0 ), j = fract( g ) - 0.5; float dots = 1.0 - smoothstep( 0.13, 0.13 + fwidth( g.x ) * 1.2, length( j ) ); dots = mix( dots, 0.055, smoothstep( 0.28, 0.6, fwidth( g.x ) ) );
            c += k * ( land * vec3( 0.006, 0.011, 0.027 ) + land * dots * vec3( 0.045, 0.085, 0.190 ) + vec3( 0.060, 0.120, 0.270 ) * exp( - max( - d, 0.0 ) * 0.55 ) * ( 1.0 - land ) * 0.40 + vec3( 0.16, 0.27, 0.50 ) * ( 1.0 - smoothstep( 0.10, 0.10 + w, abs( d ) ) ) * 0.85 );
            c += k * vec3( 1.0, 0.56, 0.16 ) * t.g * 0.55; vec2 mer = abs( fract( q * vec2( 12.0, 134.0 / 30.0 ) + vec2( 0.0, 0.4 ) ) - 0.5 ); vec2 mw = fwidth( q * vec2( 12.0, 134.0 / 30.0 ) ); c += k * vec3( 0.012, 0.017, 0.032 ) * max( smoothstep( mw.x * 1.4, 0.0, 0.5 - mer.x ), smoothstep( mw.y * 1.4, 0.0, 0.5 - mer.y ) ); }
        }
        c += vec3( 0.50, 0.36, 0.16 ) * ( smoothstep( 0.018, 0.0, vP.y ) * 0.30 + exp( - vP.y * 9.0 ) * 0.012 ); c += vec3( 0.05, 0.06, 0.09 ) * smoothstep( 0.012, 0.0, edge );
        if ( ! front ) { c = vec3( 0.0030, 0.0040, 0.0100 ) + vec3( 0.02 ) * exp( - s * s * 26.0 ); a = max( a, 0.96 ); }
        gl_FragColor = vec4( c, a );
        #include <tonemapping_fragment>
      }` });
  const mesh = instanced(n, 5, [['aA', 4], ['aK', 1]], m, 6.5, 'glass'); mesh.write([panes.flatMap((p, i) => [p.w, p.h, p.kind || 0, i, (i * 0.37) % 1])]); return { mesh, state: st };
}
/** The frames of all panes as numbers every glass shader shares.  A pane: { at: its upper left corner, right, up }. */
export function createFrames(panes) { const V = a => new THREE.Vector3(...a); return { n: panes.length, uniforms: { uO: { value: panes.map(p => V(p.at)) }, uR: { value: panes.map(p => V(p.right)) }, uU: { value: panes.map(p => V(p.up)) } } }; }
