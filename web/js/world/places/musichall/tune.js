// SMALL CHANGES TO THE STONES of this house: each takes a material that is the house's own, before it is first drawn, and gives it back.
import { THREE } from '../common.js';

function after(m, key, f) {
  const before = m.onBeforeCompile, was = m.customProgramCacheKey.bind(m), old = was(); m.customProgramCacheKey = () => key + '-' + old;
  m.onBeforeCompile = (sh, r) => { before.call(m, sh, r); f(sh); }; return m;
}
const HERE = '#include <lights_fragment_begin>';
/** Polished stone still mirrors the hall, but a lamp lies on it as a soft sheen, not as a white-hot point. */
export const sheen = (m, rough = 0.36, k = 0.3) => after(m, 'sheen' + rough + k, sh => { sh.fragmentShader = sh.fragmentShader.replace(HERE, `float sheenWas = material.roughness; material.roughness = max( sheenWas, ${rough.toFixed(3)} );\n${HERE}\nmaterial.roughness = sheenWas; reflectedLight.directSpecular *= ${k.toFixed(2)};`); });
/** The stones of the vault: under a closed roof the moon has no business (its shadow lets thin lines through along the ribs). */
export const noMoon = m => after(m, 'nomoon', sh => { sh.fragmentShader = sh.fragmentShader.replace(HERE, THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0')); });
/** Cloth in a strong light keeps its folds: what is over `from` is held back softly. */
export const held = (m, from, k) => after(m, 'held' + from + k, sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `{ float l = max( max( reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g ), reflectedLight.directDiffuse.b ); reflectedLight.directDiffuse /= 1.0 + ${k.toFixed(2)} * max( l - ${from.toFixed(2)}, 0.0 ); }\n#include <aomap_fragment>`); });
/** Gold in the lapis, for a near eye: the broad leaves are broken by the finer grain of the stone into threads and flakes, and lie a little proud of it. */
export const veins = m => after(m, 'veins', sh => { const f = sh.fragmentShader;
  sh.fragmentShader = f.replace('float g = clamp( vein + fleck * 0.8, 0.0, 1.0 );', `
    vec4 d1 = triA( p * 3.7 + 0.31, w, 1.0 ), d2 = triA( p * 11.0 + 0.77, w, 1.0 ); float nearEye = 1.0 - smoothstep( 0.5, 5.0, lodv ), grain = d1.r * 0.62 + d2.g * 0.38;
    float thread = smoothstep( 0.50, 0.60, grain + ( vein - 0.88 ) * 0.34 ) * smoothstep( 0.05, 0.30, vein ), hair = smoothstep( 0.62, 0.95, d1.a ) * smoothstep( 0.52, 0.66, b.g ) * 0.55;
    vein = mix( vein, max( thread * ( 0.55 + 0.75 * d2.r ), hair ), nearEye * 0.92 );
    float g = clamp( vein + fleck * 0.8, 0.0, 1.0 );`).replace('s.grad = triG( p, w, 1.0, 1.0 ); s.bump = 0.03 * uBump;', 's.grad = triG( p, w, 1.0, 1.0 ) + triG( p * 7.0, w, 1.0, 1.0 ) * g * nearEye * 2.5; s.bump = 0.03 * uBump;');
  if (sh.fragmentShader === f) console.warn('musichall: the lapis has changed, its veins are left as they are'); });
/** A far rock: dark beds and wet cracks in the stone, a rough skin, so that the moon does not lie on it as on wax. */
export const rocky = m => after(m, 'rocky', sh => { sh.fragmentShader = sh.fragmentShader.replace('s.albedo *= tone * ( 1.0 - joint * 0.5 );', `s.albedo *= tone * ( 1.0 - joint * 0.5 );
  { vec3 q = P * vec3( 0.010, 0.0042, 0.010 ); vec4 k1 = triA( q, w, 1.0 ), k2 = triA( P * vec3( 0.034, 0.055, 0.034 ), w, 1.0 ); float bed = k1.r * 0.6 + k2.g * 0.4;
    s.albedo *= mix( 0.30, 1.15, smoothstep( 0.32, 0.62, bed ) ) * ( 1.0 - 0.55 * smoothstep( 0.35, 0.8, k1.a ) ) * mix( 0.45, 1.0, smoothstep( -9.0, -2.0, P.y ) );
    s.grad += triG( q * 2.2, w, 1.0, 1.0 ) + triG( P * vec3( 0.034, 0.055, 0.034 ), w, 1.0, 1.0 ) * 0.8; s.bump = 0.55; }`); });
