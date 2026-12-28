// WHAT IS PAINTED ON THE STONE OF THIS PLACE, beyond what the stones bring themselves: beds and cracks in the red cliffs, bands of dark stone in the
// paving, a warm edge on cloth.  Each is a few lines put into a material's own shader once, while the place is built.
import { THREE } from '../common.js';

/** Put GLSL into a lit material.  `color` runs when diffuseColor, normal and roughnessFactor are known, `light` after all lamps; both see W, the point in the world. */
export function patch(m, key, { pars = '', color = '', light = '', uniforms = {} }) {
  const before = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m), old = k(); m.customProgramCacheKey = () => key + '-' + old;
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaintW;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 pq = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        pq = instanceMatrix * pq;
      #endif
      vPaintW = ( modelMatrix * pq ).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaintW;\n' + pars)
      .replace('#include <lights_physical_fragment>', `{ vec3 W = vPaintW; ${color} }\n#include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 W = vPaintW; ${light} }`);
  };
  return m;
}

/** Red rock in beds: hard ledges that stand out, soft ones that have weathered back, upright cracks, rubble at the foot.  k: how strongly it shows. */
export const strata = (m, k = 1) => patch(m, 'strata' + k.toFixed(2), { color: `
  vec3 n = inverseTransformDirection( normal, viewMatrix ); float steep = 1.0 - smoothstep( 0.62, 0.93, n.y );
  vec4 w1 = textureLod( uNoiseA, W.xz * 0.0013, 4.0 ), w2 = texture( uNoiseA, W.xz * 0.0105 + 0.3 ), w3 = textureLod( uNoiseA, W.xz * 0.006 + 0.6, 3.0 ); float h = W.y + ( w1.r - 0.5 ) * 30.0 + ( w3.g - 0.5 ) * 5.0, along = W.x * 0.72 + W.z * 0.69 + W.y * 0.05;
  // the beds: thick ones of some eight metres, thin ones of one or two; e is how far each stands out, and its slope turns the light
  #define bedA( y ) texture( uNoiseA, vec2( 0.37 + along * 0.0004, ( y ) * 0.0125 ) ).r
  #define bedB( y ) texture( uNoiseA, vec2( 0.71 + along * 0.0011, ( y ) * 0.061 ) ).g
  float a0 = smoothstep( 0.40, 0.60, bedA( h ) ), a1 = smoothstep( 0.40, 0.60, bedA( h + 1.1 ) ), b0 = smoothstep( 0.35, 0.65, bedB( h ) ), b1 = smoothstep( 0.35, 0.65, bedB( h + 0.45 ) );
  // cracks run down through the hard beds, and gullies through all of them
  float cv = floor( h * 0.055 ), cr = texture( uNoiseA, vec2( along * 0.013 + cv * 0.37 + w3.r * 0.06, W.y * 0.0042 + 0.13 ), 1.5 ).r, crack = ( 1.0 - smoothstep( 0.0, 0.028, abs( cr - 0.5 ) ) ) * a0 * ( 0.4 + 0.6 * b0 ), gu = texture( uNoiseA, vec2( along * 0.0052, W.y * 0.0009 + 0.7 ) ).g, gully = 1.0 - smoothstep( 0.0, 0.07, abs( gu - 0.48 ) );
  float g2 = texture( uNoiseA, vec2( along * 0.013 + cv * 0.37 + 0.004 + w3.r * 0.06, W.y * 0.0042 + 0.13 ), 1.5 ).r - cr;
  vec3 t = normalize( vec3( - n.z, 0.001, n.x ) ); n = normalize( n + steep * ${k.toFixed(2)} * ( vec3( 0.0, 1.0, 0.0 ) * ( ( a0 - a1 ) * 1.9 + ( b0 - b1 ) * 0.9 ) + t * g2 * 5.0 ) );
  vec3 sand = vec3( 1.70, 1.85, 1.80 ), rust = vec3( 0.95, 0.74, 0.62 ), dark = vec3( 0.40, 0.34, 0.36 ), c = mix( rust, sand, a0 * ( 0.35 + 0.65 * b0 ) ); c = mix( c, dark, ( 1.0 - a0 ) * ( 1.0 - b0 ) * 0.7 ); c *= 0.80 + 0.45 * w2.g;
  // flats and foot: sand and broken stone
  vec4 ru = texture( uNoiseA, W.xz * 0.055 ), ru2 = texture( uNoiseA, W.xz * 0.21 + 0.4 ); vec3 flat_ = vec3( 1.20, 1.12, 1.05 ) * ( 0.62 + 0.55 * ru.g ) * ( 1.0 - 0.45 * smoothstep( 0.52, 0.62, ru2.r ) * smoothstep( 0.40, 0.60, ru.r ) );
  c = mix( flat_, c * ( 1.0 - 0.50 * crack ) * ( 1.0 - 0.30 * gully ), steep ); diffuseColor.rgb *= mix( vec3( 1.0 ), c, ${Math.min(1, k).toFixed(2)} );
  normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz ); roughnessFactor = 0.95;` });

/** The great paving of the quay: a frame of dark stone round every lamp's field, a broad band along the avenue and along the water; seen best from the rim.  y0: height of the floor in the half's own metres does not matter. */
export const inlay = m => patch(m, 'inlay', { color: `
  vec2 fw = max( fwidth( W.xz ), vec2( 1e-3 ) ), c = vec2( ( fract( W.x / 17.0 ) - 0.5 ) * 17.0, ( fract( ( W.z - 104.2 ) / 15.2 ) - 0.5 ) * 15.2 );
  #define band( d, h, f ) ( 1.0 - smoothstep( ( h ) - ( f ) * 0.5, ( h ) + ( f ) * 0.5, abs( d ) ) )
  float out_ = step( 23.5, abs( W.x ) ) * step( W.z, 194.0 ), lines = max( band( c.x, 0.34, fw.x ), band( c.y, 0.34, fw.y ) ) * out_;
  float dia = abs( c.x ) / 8.5 + abs( c.y ) / 7.6, fd = max( fw.x / 8.5, fw.y / 7.6 ); lines = max( lines, band( dia - 0.93, 0.030, fd ) * out_ );
  lines = max( lines, max( band( abs( W.x ) - 23.5, 0.55, fw.x ), band( abs( W.x ) - 9.1, 0.42, fw.x ) ) * step( W.z, 194.4 ) );
  lines = max( lines, max( band( W.z - 194.4, 0.5, fw.y ), band( W.z - 199.9, 0.22, fw.y ) ) );
  float av = step( abs( W.x ), 9.0 ) * step( W.z, 194.0 ), d2 = abs( W.x ) / 5.2 + abs( c.y ) / 5.2, f2 = max( fw.x, fw.y ) / 5.2; lines = max( lines, av * max( band( d2 - 0.95, 0.045, f2 ), band( c.y, 0.20, fw.y ) * step( 5.2, abs( W.x ) ) ) );
  float gild = av * ( 1.0 - smoothstep( 0.30 - f2, 0.30 + f2, d2 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.055, 0.075, 0.20 ), lines * 0.86 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.58, 0.36, 0.11 ), gild * 0.8 );
  { float tone = fract( sin( dot( floor( vec2( W.x / 17.0, ( W.z - 104.2 ) / 15.2 ) ), vec2( 12.9, 78.2 ) ) ) * 437.5 ); diffuseColor.rgb *= mix( 1.0, mix( 0.80, 1.04, smoothstep( 0.93 - fd, 0.93 + fd, dia ) ) * ( 0.95 + 0.08 * tone ), out_ ); }` });

/** Cloth that takes the light at its edge, more of it in the pour. */
export const lustre = (m, hex = 0xffb76a) => { const c = new THREE.Color(hex); return patch(m, 'lustre', { light: `
  float edge = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 3.0 ), r = length( W.xz );
  reflectedLight.directDiffuse += vec3( ${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)} ) * edge * ( 0.03 + 0.42 * ( 1.0 - smoothstep( 6.0, 16.0, r ) ) ) * ( diffuseColor.rgb * 0.6 + 0.12 ) * 2.2;` }); };

/** The dusk of common.js closes on itself: its bars of cloud were drawn from the angle round the horizon, which jumps by a whole turn at due west.
 *  Here the noise repeats a whole number of times in that turn, and lies where it lay in the north, where the pictures look.  low: the sea lies below the eye, so
 *  the burning line goes on a little under the horizon. */
export function closeDusk(mesh, { below = false } = {}) {
  const m = mesh.material, was = m.fragmentShader; let s = was
    .replace('az = atan( d.z, d.x );', 'az = atan( d.z, d.x ), az1 = ( az + 1.5708 ) * 0.954930 - 1.41372, az2 = ( az + 1.5708 ) * 3.023945 - 4.86948; vec2 tx = vec2( dFdx( az ), dFdx( e ) ), ty = vec2( dFdy( az ), dFdy( e ) ); tx.x -= 6.283185 * floor( tx.x / 6.283185 + 0.5 ); ty.x -= 6.283185 * floor( ty.x / 6.283185 + 0.5 );')
    .replace('texture( uNoiseA, vec2( az * 0.9, e * 7.0 ) )', 'textureGrad( uNoiseA, vec2( az1, e * 7.0 ), tx * vec2( 0.9549, 7.0 ), ty * vec2( 0.9549, 7.0 ) )')
    .replace('texture( uNoiseA, vec2( az * 3.1, e * 22.0 ) )', 'textureGrad( uNoiseA, vec2( az2, e * 22.0 ), tx * vec2( 3.0239, 22.0 ), ty * vec2( 3.0239, 22.0 ) )');
  if (below) s = s.replace('smoothstep( -0.02, 0.0, e )', 'smoothstep( -0.06, -0.03, e )');
  if (s === was) console.warn('library: the dusk of common.js reads differently now; closeDusk did nothing'); m.fragmentShader = s; m.needsUpdate = true; return mesh;
}

/** The great pour of the hall: closed above, so that it has no hole when one looks up through it, and thinner for the eye that stands in it and looks along
 *  it, so that the figure keeps its bars.  From outside nothing changes. */
export function closePour(mesh, radius, height) {
  const g = new THREE.CylinderGeometry(radius, radius, height, 64, 1, false); g.translate(0, height / 2, 0); g.setDrawRange(0, g.groups[2].start); mesh.geometry.dispose(); mesh.geometry = g;
  const m = mesh.material, was = m.fragmentShader; m.fragmentShader = was.replace('acc * uK.x / ( 1.5 * B )', 'thin( acc * uK.x / ( 1.5 * B ), rd.y, length( ro.xz ) )')
    .replace('void main(){', 'float thin( float x, float up, float r ){ float s = 0.36 * ( 1.0 - exp( - x / 0.36 ) ); return mix( x, s, smoothstep( 0.55, 0.92, up ) * ( 1.0 - smoothstep( 9.0, 17.0, r ) ) ); }\n      void main(){');
  if (m.fragmentShader === was) console.warn('library: the pour of common.js reads differently now; closePour did nothing'); m.needsUpdate = true; return mesh;
}
