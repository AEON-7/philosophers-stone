// THE SPHINX.  Its form is a formula (tools/lion-form.mjs), its skin is drawn once and lies in web/assets/thoth/; here it is read, painted and set down.  The paint is reckoned for every
// point of the picture from the figure's own measures, so an eye stays sharp however near one stands: warm white stone, a head-cloth of lapis and gold, a broad collar of five rows.
//   const L = await readLion('near');  -> [geometry of the body, of the head, of the face]      1 unit = the height of the head, looks to +z, its plinth's foot at y = FOOT
import { THREE } from '../common.js';
import { dressed, giveLocal } from './parts.js';
import { EYE, TAIL, BROW, LIP, BAND, PLEAT } from './lion-lines.js';

export const FOOT = -0.38, TOP = 0.12;                                                  // the plinth: where it stands, and where the paws lie
const files = new Map(), here = new URL('../../../../assets/thoth/', import.meta.url).href;
export function readLion(name) {
  // The full-detail body, head and face are independently loadable meshes.
  if (name === 'near') return Promise.all(['body', 'head', 'face'].map(readLion)).then(parts => parts.flat());
  if (!files.has(name)) files.set(name, fetch(here + `lion-${name}.bin`).then(r => { if (!r.ok) throw new Error('the Sphinx did not come: ' + r.status); return r.arrayBuffer(); }).catch(e => { files.delete(name); throw e; }));
  return files.get(name).then(unpack);
}
/** The bytes of tools/bake-lion.mjs as geometries: position, normal, aOcc (how closed, 0), aK (cloth, face, serpent and beard: as signed distances). */
export function unpack(b) {
  const D = new DataView(b), n = D.getUint32(4, true), H = [], out = []; if (D.getUint32(0, true) !== 0x4e4f494c) throw new Error('not a lion'); let at = 8; for (let i = 0; i < n; i++, at += 32) H.push({ c: D.getUint32(at, true), t: D.getUint32(at + 4, true), box: [0, 1, 2, 3, 4, 5].map(k => D.getFloat32(at + 8 + k * 4, true)) });
  for (const { c, t, box } of H) {
    const P = new Uint16Array(b, at, c * 3); at += (c * 3 + (c * 3) % 2) * 2; const Q = new Int8Array(b, at, c * 8); at += c * 8; const I = new Uint16Array(b.slice(at, at + t * 2)); at += (t + t % 2) * 2;
    const p = new Float32Array(c * 3), nn = new Int8Array(c * 4), o = new Float32Array(c * 2), k = new Int8Array(c * 4); for (let i = 0; i < c * 3; i++) p[i] = box[i % 3] + (box[3 + i % 3] - box[i % 3]) * P[i] / 65535;
    for (let i = 0; i < c; i++) { nn.set(Q.subarray(i * 8, i * 8 + 3), i * 4); o[i * 2] = 1 - Q[i * 8 + 3] / 127; k[i * 4] = Q[i * 8 + 4]; k[i * 4 + 1] = Q[i * 8 + 5]; k[i * 4 + 2] = Q[i * 8 + 6]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('aOcc', new THREE.BufferAttribute(o, 2)); g.setAttribute('aK', new THREE.BufferAttribute(k, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); out.push(g);
  }
  return out;
}
const n = v => { const t = String(+v.toFixed(5)); return /[.e]/.test(t) ? t : t + '.0'; };
/** lionPaint( q, k, c, gold ): what is painted at q; c comes in as the bare stone.  gold 0..1. */
export const LION_GLSL = /* glsl */`
  float edgeL( float d, float w ){ return 1.0 - smoothstep( -w, w, d ); }
  void lionPaint( vec3 q, vec3 k, inout vec3 c, inout float gold ){
    vec3 H = vec3( q.x, q.y - 1.74, q.z - 0.46 ) / 0.94 + vec3( 0.0, 1.86, 0.46 ); float ax = abs( H.x ), fy = max( length( fwidth( H.xy ) ), 1e-5 ), bx = abs( q.x );
    vec3 lapis = vec3( 0.012, 0.042, 0.25 ), or_ = vec3( 0.80, 0.50, 0.14 ), turq = vec3( 0.03, 0.27, 0.27 ), white = vec3( 0.80, 0.75, 0.64 ), ink = vec3( 0.006, 0.012, 0.052 );
    // the broad collar on the breast: five rows of petals between two fillets
    float r = sqrt( bx * bx + ( q.y - 1.98 ) * ( q.y - 1.98 ) * 0.92 + ( q.z - 0.50 ) * ( q.z - 0.50 ) * 0.30 ), wr = max( fwidth( r ), 1e-5 ), on = smoothstep( 0.49 - wr, 0.49, r ) * ( 1.0 - smoothstep( 0.93, 0.93 + wr, r ) ) * step( 0.22, q.z ) * step( q.y, 2.12 ) * step( 0.5, q.y );
    if ( on > 0.0 ) { float row = ( r - 0.50 ) / 0.08, i = floor( row ), f = fract( row ), a = atan( q.x, 1.98 - q.y ) * ( 9.0 + i * 1.6 ) + i * 0.5, e = abs( fract( a ) - 0.5 ) * 2.0, wa = clamp( fwidth( a ) * 2.0, 0.0, 1.0 ), petal = smoothstep( -0.10 - wa, 0.10 + wa, 1.0 - e - pow( f, 2.2 ) * 0.95 );
      vec3 p = i < 0.5 ? lapis : i < 1.5 ? turq : i < 2.5 ? white : i < 3.5 ? vec3( 0.42, 0.055, 0.03 ) : lapis, g = or_; float gd = 1.0 - petal; if ( f < 0.10 || row < 0.0 || row > 4.9 ) gd = 1.0; c = mix( c, mix( p, g, gd ), on ); gold = mix( gold, gd, on ); }
    // face and neck, a warm ochre; the lines of eye, brow and mouth from lion-lines.js, where the chisel had them too
    c = mix( c, c * vec3( 0.98, 0.74, 0.53 ), smoothstep( 0.50, 0.49, r ) * step( 0.30, q.z ) * step( 1.3, q.y ) * step( 0.0, k.y ) );                    // the skin goes down to the collar
    float isT = edgeL( k.z * 0.1, max( fwidth( k.z ) * 0.1, 0.001 ) ), isF = edgeL( k.y * 0.1, max( fwidth( k.y ) * 0.1, 0.002 ) ), isC = edgeL( k.x * 0.1, max( fwidth( k.x ) * 0.1, 0.001 ) );
    if ( isF > 0.0 && isC < 1.0 ) { vec3 s = mix( c, c * vec3( 0.98, 0.74, 0.53 ), step( 1.4, H.y ) );
      if ( H.z > 0.70 && ax < 0.42 ) { float ye = H.y - ${n(EYE.rise)} * ( ax - ${n(EYE.x)} ) - ${n(EYE.y)}, e = ( ax - ${n(EYE.x)} ) / ${n(EYE.w)}, a = 1.0 - e * e, up = ${n(EYE.up)} * a * ( 1.0 - 0.16 * e ), lo = - ${n(EYE.lo)} * a * ( 1.0 + 0.10 * e ), out_ = max( max( ye - up, lo - ye ), abs( ax - ${n(EYE.x)} ) - ${n(EYE.w)} ), ir = length( vec2( ax - ${n(EYE.x + EYE.look)}, ye - ${n(EYE.gaze)} ) );
        vec3 eye = mix( vec3( 0.58, 0.52, 0.42 ), mix( vec3( 0.003 ), vec3( 0.026, 0.011, 0.005 ), smoothstep( ${n(EYE.iris * 0.42)} - fy, ${n(EYE.iris * 0.42)} + fy, ir ) ), smoothstep( ${n(EYE.iris)} + fy, ${n(EYE.iris)} - fy, ir ) ); s = mix( s, eye, smoothstep( fy, -fy, out_ ) );
        float t2 = clamp( ( ax - ${n(TAIL.from)} ) / ${n(TAIL.to - TAIL.from)}, 0.0, 1.0 ), tail = step( ${n(TAIL.from - 0.012)}, ax ) * smoothstep( ${n(TAIL.to)} + fy, ${n(TAIL.to)} - fy, ax ) * smoothstep( fy, -fy, abs( ye - ${n(TAIL.y)} ) - mix( ${n(TAIL.h)}, ${n(TAIL.h1)}, t2 ) ), rim = smoothstep( fy, -fy, abs( out_ - 0.0115 ) - 0.0120 );
        float b2 = ( ax - ${n(BROW.from)} ) / ${n(BROW.to - BROW.from)}, by = ${n(BROW.y)} + ${n(BROW.arch)} * ( 1.0 - ( 1.6 * b2 - 0.75 ) * ( 1.6 * b2 - 0.75 ) ) + ${n(BROW.rise)} * ( ax - ${n(EYE.x)} ), br = smoothstep( ${n(BROW.from)} - fy, ${n(BROW.from)} + fy, ax ) * smoothstep( ${n(BROW.to)} + fy, ${n(BROW.to)} - fy, ax ) * smoothstep( fy, -fy, abs( H.y - by ) - mix( ${n(BROW.h)}, ${n(BROW.h1)}, clamp( b2, 0.0, 1.0 ) ) ); s = mix( s, ink, max( max( tail, rim ), br ) );
        float t = ax / ${n(LIP.w)}, r2 = max( 0.0, 1.0 - t * t ), m = ${n(LIP.y)} + ${n(LIP.rise)} * ax * ax, sr = sqrt( r2 ), lu = m + ${n(LIP.up)} * pow( r2, 0.8 ) * ( 0.86 + 0.14 * sr ) - ${n(LIP.bow)} * exp( - ax * ax / 0.000484 ), ld = m - ${n(LIP.lo)} * pow( sr, 1.15 ), in_ = step( t, 1.0 ); s = mix( s, s * vec3( 0.80, 0.44, 0.36 ), in_ * smoothstep( ld - fy, ld + fy, H.y ) * smoothstep( lu + fy, lu - fy, H.y ) * 0.80 );
        s *= 1.0 - 0.62 * in_ * smoothstep( fy, -fy, abs( H.y - m ) - 0.0045 * sqrt( sr ) ); }
      { float d = H.y - 2.583; s *= 1.0 - 0.96 * step( abs( H.y - 2.615 ), 0.054 ) * step( 0.98, H.z ) * smoothstep( fy, -fy, length( vec2( ax - 0.0327 - 0.128 * d, H.z - 1.067 + 0.82 * d ) ) - 0.0190 ); }
      c = mix( c, s, isF * ( 1.0 - on ) ); }
    // the cloth: gold fold and blue fold, a cut between them; the band over the brow is gold
    if ( isC > 0.0 ) { float ph = ( H.y + ${n(PLEAT.lean)} * ax ) * ${n(PLEAT.n)}, w = clamp( fwidth( ph ) * 1.2, 0.01, 0.5 ), kk = abs( fract( ph ) - 0.5 ) * 2.0, st = smoothstep( 0.5 - w, 0.5 + w, kk ), bz = sqrt( max( 0.0, 1.0 - ax * ax * 4.0 ) ), band = smoothstep( fy, -fy, abs( H.y - ${n(BAND.y)} - ${n(BAND.lift)} * bz ) - ${n(BAND.h + 0.004)} ) * step( 0.10, H.z ), cutt = ( 1.0 - smoothstep( 0.035, 0.035 + w, abs( kk - 0.52 ) ) ) * min( 1.0, 0.09 / w ) * ( 1.0 - band );
      st = mix( st, 0.0, band ); c = mix( c, mix( or_, lapis, st ) * ( 1.0 - 0.72 * cutt ), isC ); gold = mix( gold, ( 1.0 - st ) * ( 1.0 - 0.6 * cutt ), isC ); }
    // the serpent: gold, its hood a lotus of lapis and turquoise between gold lines; the beard: lapis plaits, tied with gold
    if ( isT > 0.0 ) { vec3 t = or_; float g = 1.0;
      if ( H.y > 2.9 ) { if ( H.z > 0.98 && H.y < 3.345 ) { float a = atan( ax, H.y - 2.93 ) * 9.0, i = floor( a ), f = abs( fract( a ) - 0.5 ) * 2.0, wa = clamp( fwidth( a ) * 2.0, 0.02, 1.0 ), in_ = smoothstep( 0.024, 0.030, ax ) * smoothstep( 3.10, 3.112, H.y ) * smoothstep( 0.80 + wa, 0.80 - wa, f ); vec3 p = mod( i, 2.0 ) < 0.5 ? lapis : turq; t = mix( t, p, in_ ); g = 1.0 - in_; } }
      else { float b = H.y * 26.0, wb = clamp( fwidth( b ) * 1.5, 0.02, 1.0 ), f = abs( fract( b ) - 0.5 ) * 2.0, tie = step( 0.5, fract( floor( b ) * 0.25 + 0.01 ) * 0.66 ); g = tie; t = mix( lapis * 1.15, or_, tie ) * ( 1.0 - 0.55 * smoothstep( 0.78 - wb, 0.78 + wb, f ) ); }
      c = mix( c, t, isT ); gold = mix( gold, g, isT ); }
  }`;
/** Painted stone for the lion one walks up to. */
export function lionStone(S) {
  const m = giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0.10, lustre: 0.10, color: 0xe2d2b4, roughness: 0.52 }, 'thoth-lion', /* glsl */`
    vec3 q = vLan; vec3 stone = diffuseColor.rgb; float n1 = texture( uNoiseA, q.zy * 0.33 + q.x * 0.21 ).r, n2 = texture( uNoiseA, q.xz * 1.7 + q.y * 0.9 ).g, gold = 0.0; stone *= 0.80 + 0.34 * n1 + 0.10 * n2;
    float cs = q.y * 7.6, jw = fwidth( cs ), jo = ( 1.0 - smoothstep( 0.012, 0.012 + jw, abs( fract( cs ) - 0.5 ) * -1.0 + 0.5 ) ) * clamp( 0.05 / ( jw + 1e-4 ), 0.0, 1.0 ); stone *= 1.0 - 0.16 * jo * step( q.y, 2.2 );
    lionPaint( q, vK.xyz, stone, gold );
    diffuseColor.rgb = stone * mix( 1.0, 0.92 + 0.16 * n2, 0.7 ); roughnessFactor = mix( roughnessFactor + 0.18 * n1, 0.30, gold ); metalnessFactor = gold * 0.72; s.film = vec3( 1.0 ); s.f0 = mix( 0.035, s.f0, gold ); totalEmissiveRadiance += vec3( 0.004, 0.018, 0.13 ) * clamp( -vK.x * 4.0, 0.0, 1.0 ) * ( 1.0 - gold );`, { pars: 'varying vec3 vLan; varying vec4 vK;\n' + LION_GLSL }));
  const b = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { b(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; varying vec4 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK;'); }; return m;
}
/** The same lion far off, in the haze of the far shore (vista.js): one drawing, its own small arithmetic of light. */
export function farLion(geos, far, { size, at, turn }) {
  const u = far.material.uniforms, m = new THREE.ShaderMaterial({ fog: false, uniforms: { ...u }, vertexShader: 'attribute vec2 aOcc; attribute vec4 aK; varying vec3 vN, vW, vQ; varying float vO; varying vec4 vK; void main(){ vK = aK; vO = aOcc.x; vQ = position; vN = normalize( mat3( modelMatrix ) * normal ); vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uL, uLit, uShade, uHaze, uGold, uFill; uniform float uBase, uN; varying vec3 vN, vW, vQ; varying float vO; varying vec4 vK; ${LION_GLSL}
      void main(){ vec3 n = normalize( vN ), v = normalize( cameraPosition - vW ); float d = distance( cameraPosition, vW ), y = vW.y - uBase, w = dot( n, uL ), k = mix( clamp( ( w + 0.75 ) / 1.75, 0.0, 1.0 ), clamp( w, 0.0, 1.0 ), uN ), gold = 0.0; vec3 c = vec3( 0.80, 0.72, 0.58 ); if ( vQ.y > 0.125 ) lionPaint( vQ, vK.xyz, c, gold ); c = c / 0.72;
        k = k * k * 0.95 + 0.10 * max( n.y, 0.0 ); vec3 l = mix( uShade, uLit, k ) + uFill * ( 0.75 * max( dot( n, normalize( vec3( -0.62, 0.45, uN > 0.5 ? -0.55 : 0.62 ) ) ), 0.0 ) + 0.25 * max( n.y, 0.0 ) ); vec3 o = c * l * ( 1.0 - 0.75 * vO ) + gold * uGold * pow( max( dot( reflect( - v, n ), uL ), 0.0 ), 6.0 ) * 0.8;
        float h = 1.0 - exp( - d * 0.00042 ); h = clamp( h + 0.42 * exp( - y / 26.0 ) * smoothstep( 200.0, 900.0, d ), 0.0, 0.92 ); gl_FragColor = vec4( mix( o, uHaze, h ), 1.0 );
        #include <tonemapping_fragment>
      }` });
  const g = new THREE.Group(); for (const q of geos) g.add(new THREE.Mesh(q, m)); g.position.set(at[0], at[1] - FOOT * size, at[2]); g.rotation.y = turn; g.scale.setScalar(size); g.updateMatrixWorld(true); return g;
}
