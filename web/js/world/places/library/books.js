// WALLS OF BOOKS.  One material draws a hundred thousand closed, blank books on flat panels, and they hold at arm's length: the shader looks INTO the
// shelf.  A ray from the eye goes in over the edge of the board, meets a rounded spine, or the top of a book, or the dark behind it, so the
// shelf has depth when one walks past, without one triangle more.  From afar only the sets keep their colour.
// The panels carry aBook = ( metres along the shelf, metres above its foot, seed ), as in library-parts.js.  The seed is a whole number for most of
// them: it is rounded once a corner and handed over flat (vShelf).  Interpolated and rounded in the picture, some graphics cards end a hair below
// it, and every shelf flickers between two sets of books.
import { THREE } from '../common.js';
import { NOISE_PARS } from '../../../core/glsl.js';
import { BINDINGS } from '../library-parts.js';

/** What the shelves read the printed spines from (vault.js fills it in): for the `n` nearest cases a picture of their titles, where the case is, and where its shelf begins.  `cols` and `rows` of a picture come from there, too. */
export const titleUniforms = (n = 4) => ({ cols: 0, rows: 0, uSpines: Array.from({ length: n }, () => ({ value: null })), uCase: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uCaseU: { value: new Array(n).fill(0) }, uMark: { value: new THREE.Vector4(-1, 0, 0, 0) } });
const printed = ({ uSpines: { length: n }, cols, rows }) => `
        // a title of the vault: which case is this, which spine of it (shelf-rules.js counts the same way), and the picture of that spine
        { int at = -1; for ( int k = 0; k < ${n}; k ++ ) if ( uCase[ k ].w > 0.0 && distance( vBw.xz, uCase[ k ].xz ) < uCase[ k ].w && abs( vBw.y - uCase[ k ].y - 1.6 ) < 1.6 ) at = k;
          if ( at >= 0 && fine > 0.0 && h > 0.0 && h < 1.0 && gapless > 0.5 ) {
            float start = 0.0; ${Array.from({ length: n }, (_, k) => `if ( at == ${k} ) start = uCaseU[ ${k} ];`).join(' ')}
            float col = i - floor( start + hash12( vec2( seed, 2.0 ) ) * 9.0 ); vec2 where = vec2( ( col + clamp( x, 0.02, 0.98 ) ) / ${cols}.0, ( row + clamp( h, 0.01, 0.99 ) ) / ${rows}.0 ), ink = vec2( 0.0 ); float ld = max( 0.0, log2( max( px * 64.0, py / tall * 320.0 ) ) - 0.35 );
            ${Array.from({ length: n }, (_, k) => `if ( at == ${k} ) ink = textureLod( uSpines${k}, where, ld ).rg;`).join(' ')}
            float told = smoothstep( 0.3, 0.7, ink.g ), pale = smoothstep( 0.35, 0.55, dot( c, vec3( 0.3, 0.6, 0.1 ) ) ), word = smoothstep( 0.22, 0.62, ink.r ) * fine;
            float inner = max( 1.0 - smoothstep( 0.006, 0.006 + py, d.y ), 1.0 - smoothstep( 0.006, 0.006 + py, d.z ) ); band *= 1.0 - told * inner; cc = mix( cc, c * mix( 0.30, 1.0, side ), told * inner ); metalnessFactor *= 1.0 - told * inner;      // the two inner bands give way to the words
            cc = mix( cc, mix( vec3( 1.0, 0.74, 0.30 ), vec3( 0.10, 0.04, 0.02 ), pale ), word ); metalnessFactor = mix( metalnessFactor, 0.15 * ( 1.0 - pale ), word ); totalEmissiveRadiance += vec3( 0.95, 0.62, 0.22 ) * word * ( 1.0 - pale ) * 0.16;
            if ( float( at ) == uMark.x && row == uMark.y && i == uMark.z ) { totalEmissiveRadiance += uMark.w * ( c * 0.18 + vec3( 1.0, 0.62, 0.20 ) * ( 0.015 + 0.42 * ( 1.0 - side ) ) ); cc *= 1.0 + 0.6 * uMark.w; }
          } }`;

/** `titles` (titleUniforms): the shelves of whoever has the vault; without it not a word of all this is in the program. */
export function bookWall(S, { pitch = 0.8, width = 0.17, titles = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0 }); m.name = 'books';
  const pal = BINDINGS.map(c => { const k = new THREE.Color(c); return `vec3( ${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)} )`; });
  m.customProgramCacheKey = () => 'library-books-deep-2' + (titles ? '-told-' + titles.uSpines.length : '');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNoiseA: S.uniforms.uNoiseA, uNoiseN: S.uniforms.uNoiseN, uShelf: { value: new THREE.Vector2(pitch, width) } }, titles ? { uCase: titles.uCase, uCaseU: titles.uCaseU, uMark: titles.uMark, ...Object.fromEntries(titles.uSpines.map((u, k) => ['uSpines' + k, u])) } : {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBook; varying vec3 vB; varying vec3 vBw; varying vec3 vBn; flat varying float vShelf;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vB = aBook; vec4 q = vec4( transformed, 1.0 ); vec3 n = normal;
        #ifdef USE_INSTANCING
          vB.z += instanceMatrix[3][0] * 1.37 + instanceMatrix[3][2] * 0.71 + instanceMatrix[3][1]; n = mat3( instanceMatrix ) * n; q = instanceMatrix * q;
        #endif
        vShelf = floor( vB.z * 3.0 + 0.01 );
        vBw = ( modelMatrix * q ).xyz; vBn = mat3( modelMatrix ) * n; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vB, vBw, vBn; flat varying float vShelf; uniform vec2 uShelf; ${titles ? `uniform vec4 uCase[ ${titles.uSpines.length} ]; uniform float uCaseU[ ${titles.uSpines.length} ]; uniform vec4 uMark; ${titles.uSpines.map((_, k) => `uniform sampler2D uSpines${k};`).join(' ')}` : ''} ${NOISE_PARS}
      vec3 binding( float h ){ ${pal.map((p, i) => i < pal.length - 1 ? `if ( h < ${((i + 1) / pal.length).toFixed(4)} ) return ${p};` : `return ${p};`).join(' ')} }
      // the book at u: its left and right edge and its number
      vec3 bookAt( float u, float seed ){ float i = floor( u ), a = i + 0.55 * ( hash12( vec2( i, seed ) ) - 0.5 ); if ( u < a ) { i -= 1.0; a = i + 0.55 * ( hash12( vec2( i, seed ) ) - 0.5 ); } return vec3( a, i + 1.0 + 0.55 * ( hash12( vec2( i + 1.0, seed ) ) - 0.5 ), i ); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float bAO = 1.0;
      {
        float row = floor( vB.y / uShelf.x ), fy = vB.y - row * uShelf.x, seed = vShelf + row * 17.0;
        float u0 = vB.x / uShelf.y + hash12( vec2( seed, 2.0 ) ) * 9.0, px = fwidth( u0 ), far = smoothstep( 0.30, 0.85, px ), py = fwidth( vB.y );
        // the ray in the shelf's own frame: x along it, y up, z into it
        vec3 Nw = normalize( vBn ), Tw = normalize( cross( vec3( 0.0, 1.0, 0.0 ), Nw ) ), dX = dFdx( vBw ), dY = dFdy( vBw ), E = vBw - cameraPosition; float sg = sign( dot( dX, Tw ) * dFdx( vB.x ) + dot( dY, Tw ) * dFdy( vB.x ) + 1e-9 );
        float into = max( - dot( E, Nw ), 0.06 * length( E ) ); vec2 slide = vec2( dot( E, Tw ) * sg, E.y ) / into; slide = clamp( slide, vec2( - 6.0 ), vec2( 6.0 ) ) * ( 1.0 - far );
        float d0 = 0.07, u = u0 + slide.x * d0 / uShelf.y, y = fy + slide.y * d0; vec3 bk = bookAt( u, seed );
        float deep = d0 + 0.07 * hash12( vec2( bk.z + 3.0, seed + 4.0 ) ); u = u0 + slide.x * deep / uShelf.y; bk = bookAt( u, seed ); y = fy + slide.y * deep;
        float i = bk.z, x = clamp( ( u - bk.x ) / ( bk.y - bk.x ), 0.0, 1.0 );
        // sets of the same binding, six to fifteen in a row, and now and then a stranger among them
        float s1 = u / 11.0, si = floor( s1 + 0.4 * sin( s1 * 5.1 + seed ) ), hs = hash12( vec2( si, seed + 5.0 ) ), own = hash12( vec2( i + 31.0, seed ) );
        vec3 setC = binding( hs ), c = own > 0.88 ? binding( fract( own * 97.0 ) ) : setC * ( 0.78 + 0.44 * hash12( vec2( i, seed + 8.0 ) ) );
        float tall = uShelf.x * mix( 0.66, 0.84, hash12( vec2( si + 3.0, seed ) ) ) * ( own > 0.8 ? 0.90 : 1.0 ), none = step( 0.965, hash12( vec2( i + 7.0, seed + 1.0 ) ) );
        float h = ( y - 0.05 ) / tall, over = smoothstep( 1.0 - py / tall, 1.0 + py / tall, h ), fine = 1.0 - smoothstep( 0.02, 0.10, px );
        vec4 at = vec4( 0.10, 0.27, 0.73, 0.90 ), d = abs( vec4( h ) - at ) * tall; float band = max( max( 1.0 - smoothstep( 0.008, 0.008 + py, d.x ), 1.0 - smoothstep( 0.008, 0.008 + py, d.w ) ), max( 1.0 - smoothstep( 0.006, 0.006 + py, d.y ), 1.0 - smoothstep( 0.006, 0.006 + py, d.z ) ) ) * min( 1.0, 0.02 / py );
        band *= step( 0.35, hash12( vec2( si + 9.0, seed ) ) );
        float side = smoothstep( 0.0, 0.16, x ) * smoothstep( 1.0, 0.84, x );
        // leather: a grain, wear along the joints and the head, seen from close by only
        vec4 g1 = vec4( 0.5 ), g2 = vec4( 0.5 ); if ( fine > 0.0 ) { float ld = max( 0.0, log2( max( px * uShelf.y, py ) * 512.0 ) ); g1 = textureLod( uNoiseA, vec2( u * uShelf.y, y ) * 2.3 + seed * 0.37, ld + 1.2 ); g2 = textureLod( uNoiseA, vec2( u * uShelf.y, y ) * 7.0 + 0.3, ld + 2.8 ); }
        c *= mix( 1.0, 0.80 + 0.42 * g2.g, fine ); c = mix( c, c * 1.5 + 0.03, fine * 0.5 * smoothstep( 0.55, 0.8, g1.r ) * ( 1.0 - side * 0.7 + smoothstep( 0.93, 1.0, h ) ) );
        vec3 cc = mix( c * mix( 0.30, 1.0, side ), setC * 0.72, far ); cc = mix( cc, vec3( 0.80, 0.52, 0.16 ) * mix( 1.0, 0.75 + 0.5 * g2.r, fine ), band * 0.85 ); metalnessFactor = band * 0.7; roughnessFactor = mix( 0.52, 0.3, band ) + fine * ( g2.g - 0.5 ) * 0.2;
${titles ? 'float gapless = 1.0 - none;' + printed(titles) : ''}
        // over the heads: the tops of the books if one looks down on them, else the dark behind
        float gap = max( over, none * ( 1.0 - far ) ), top = 0.0; vec3 back = vec3( 0.012, 0.009, 0.008 );
        if ( over > 0.0 && slide.y < -0.05 ) { float td = ( 0.05 + tall - fy ) / slide.y; if ( td > 0.0 && td < 0.52 ) { top = 1.0 - smoothstep( 0.16, 0.52, td ); vec3 tb = bookAt( u0 + slide.x * td / uShelf.y, seed ); float tx = clamp( ( u0 + slide.x * td / uShelf.y - tb.x ) / ( tb.y - tb.x ), 0.0, 1.0 ); back = mix( c * 0.6, vec3( 0.62, 0.52, 0.36 ) * ( 0.8 + 0.2 * sin( tx * 90.0 ) * fine ), smoothstep( 0.06, 0.12, tx ) * smoothstep( 0.94, 0.88, tx ) ) * top * 0.6; } }
        cc = mix( cc, back, gap ); metalnessFactor *= 1.0 - gap;
        // the boards: their front edge, what one sees of their top, and their underside
        float edge = 1.0 - smoothstep( 0.05, 0.05 + py, fy ), lie = ( 1.0 - smoothstep( 0.05, 0.05 + py, y ) ) * ( 1.0 - edge ), under = smoothstep( uShelf.x - py, uShelf.x + py, y ) * ( 1.0 - edge );
        vec3 wood = vec3( 0.30, 0.17, 0.075 ) * ( fine > 0.0 ? mix( 1.0, 0.7 + 0.6 * textureLod( uNoiseA, vec2( vB.x * 0.35, fy * 5.0 + row ), 1.0 ).g, fine ) : 1.0 );
        cc = mix( cc, wood, edge ); cc = mix( cc, wood * 0.55, lie ); cc = mix( cc, wood * 0.10, under ); metalnessFactor *= 1.0 - max( edge, max( lie, under ) );
        diffuseColor.rgb = cc; bAO = mix( 1.0, 0.55, smoothstep( 0.45, 1.0, fy / uShelf.x ) ) * mix( 1.0, 0.6, gap * ( 1.0 - top ) ) * ( 1.0 - 0.4 * lie );
        float k = ( x - 0.5 ) * 1.5 * ( 1.0 - far ) * ( 1.0 - gap ) * ( 1.0 - max( edge, max( lie, under ) ) );
        normal = normalize( normal + normalize( ( viewMatrix * vec4( Tw * sg, 0.0 ) ).xyz ) * k );
      }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= bAO; reflectedLight.indirectSpecular *= bAO * 0.5; reflectedLight.directDiffuse *= mix( 1.0, bAO, 0.7 ); reflectedLight.directSpecular *= bAO;');
  };
  return m;
}
