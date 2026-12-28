// Material library: cached PBR materials with world-space procedural surface detail.
// Every material is a MeshStandard/MeshPhysical material patched (onBeforeCompile) with a
// surface body that samples the baked noise atlas triplanar in WORLD space, so kit geometry
// needs no UVs.  Geometry may carry `aOcc` (vec2: x = baked occlusion 0..1, y = weathering 0..1);
// missing attributes read as 0 (clean, unoccluded).
import { THREE } from './engine.js';
import { NOISE_PARS } from './glsl.js';
import { bakeNoise } from './textures.js';

// --- surface bodies (GLSL).  In scope: nW (world normal), w (triplanar weights), albedo, rough,
// metal, emis, grad, bump, cav, occ (= vOcc.x), wea (= vOcc.y), and the uniforms below. ---------
const BODY = {
  travertine: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 0.5 );
    vec4 big = triA( p * 0.21 + 0.31, w, 0.5 );
    // bedding: irregular horizontal layers, warped a little by the broad noise
    float bc = vWPos.y * 0.55 + big.r * 0.6;
    float band = texture( uNoiseA, vec2( 0.613, bc ) ).r;
    float band2 = texture( uNoiseA, vec2( 0.231, bc * 3.7 ) ).g;
    float layers = smoothstep( 0.32, 0.78, band ) * 0.65 + band2 * 0.35;
    vec3 warm = albedo * vec3( 1.04, 0.975, 0.87 ), cool = albedo * vec3( 0.95, 0.965, 1.0 );
    albedo = mix( cool, warm, layers ) * mix( 0.84, 1.05, a.g * 0.55 + big.g * 0.45 ) * mix( 0.93, 1.03, band2 );
    // thin darker seams between beds (vein-cut travertine), irregular in spacing and strength
    float seam = 1.0 - smoothstep( 0.0, 0.07, abs( fract( bc * 6.0 + band * 0.7 ) - 0.5 ) );
    float seam2 = 1.0 - smoothstep( 0.0, 0.04, abs( fract( bc * 17.0 + band2 * 1.3 ) - 0.5 ) );
    albedo *= 1.0 - ( seam * 0.15 + seam2 * 0.06 * band ) * ( 1.0 - w.y );
    vec4 pz = triA( p * 2.6 + 0.17, w, 0.38 );
    float pore = smoothstep( 0.3, 0.9, pz.b ) * smoothstep( 0.3, 0.65, a.g + big.r * 0.3 ) * ( 0.55 + 0.45 * seam );
    albedo *= 1.0 - pore * 0.3;
    albedo = mix( albedo, albedo * vec3( 0.93, 0.86, 0.76 ), pore * 0.5 );
    rough = clamp( rough + ( a.g - 0.5 ) * 0.16 + pore * 0.3 - layers * 0.05, 0.25, 1.0 );
    grad = triG( p, w, 0.5, 0.0 ); bump = 0.45 * uBump;
    cav = pore * 0.55;
    // rain streaks on weathered (exterior) faces, never on floors
    if ( wea > 0.01 ) {
      float streak = triA( vec3( vWPos.x * 0.9, vWPos.y * 0.05, vWPos.z * 0.9 ), w, 1.0 ).g;
      albedo *= 1.0 - wea * smoothstep( 0.48, 0.75, streak ) * 0.32 * ( 1.0 - w.y );
      albedo *= 1.0 - wea * 0.08 * ( 1.0 - big.r );
    }
    #if defined( ASHLAR ) || defined( ASHLAR_RADIAL )
    {
      // dressed-stone coursing: staggered blocks, per-block tone, fine recessed joints (vertical faces only)
      #ifdef ASHLAR_RADIAL
        vec2 aq = vWPos.xz - uFloorC; float au = atan( aq.y, aq.x ) * length( aq );
      #else
        float au = abs( nW.x ) > abs( nW.z ) ? vWPos.z : vWPos.x;
      #endif
      float row = floor( vWPos.y / uAsh.x );
      float uu = au / uAsh.y + hash12( vec2( row, 1.7 ) ) * 0.35 + mod( row, 2.0 ) * 0.5;
      vec2 cellA = vec2( floor( uu ), row );
      float fy = fract( vWPos.y / uAsh.x ) * uAsh.x, fu = fract( uu ) * uAsh.y;
      float e = min( min( fy, uAsh.x - fy ), min( fu, uAsh.y - fu ) );
      float apx = max( fwidth( vWPos.y ), 1e-4 ) * 1.2;
      float vert = 1.0 - w.y;
      float jt = ( 1.0 - smoothstep( uAsh.z, uAsh.z + apx, e ) ) * vert;
      albedo *= mix( 1.0, mix( 1.0 - 0.1 * uAshK, 1.0 + 0.07 * uAshK, hash12( cellA + 7.0 ) ), vert );
      albedo *= 1.0 - ( 1.0 - smoothstep( 0.0, 0.05, e ) ) * 0.08 * vert * uAshK;
      albedo *= 1.0 - jt * 0.5 * uAshK; rough = mix( rough, 0.95, jt * uAshK ); cav = max( cav, jt * 0.5 * uAshK );
    }
    #endif
  `,
  alabaster: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 0.37 + 0.5, w, 1.0 );
    float cloud = smoothstep( 0.25, 0.85, a.r * 0.6 + b.r * 0.4 );
    albedo *= mix( 0.86, 1.04, cloud );
    albedo = mix( albedo, albedo * vec3( 1.0, 0.86, 0.66 ), b.a * 0.5 + a.a * 0.25 );
    rough = clamp( rough + ( a.g - 0.5 ) * 0.1, 0.12, 1.0 );
    grad = triG( p * 0.5, w, 1.0, 1.0 ); bump = 0.06 * uBump;
    emis += albedo * uGlow * ( 0.5 + 0.5 * cloud );
  `,
  nero: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 2.7 + 0.13, w, 1.0 );
    float vein = max( a.a, b.a * 0.55 );
    albedo *= mix( 0.8, 1.2, a.r );
    albedo = mix( albedo, vec3( 0.075, 0.068, 0.072 ), vein * 0.75 );
    rough = clamp( rough + ( b.g - 0.5 ) * 0.06 + vein * 0.08, 0.05, 1.0 );
    grad = triG( p * 3.0, w, 1.0, 1.0 ); bump = 0.015 * uBump;
    #ifdef FLOOR_PATTERN
      floorInlay( vWPos.xz - uFloorC, albedo, rough, metal, mirrorMask, bump );
    #endif
  `,
  paving: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 0.5 ); vec4 big = triA( p * 0.13, w, 1.0 );
    vec2 q = vWPos.xz - uFloorC; vec2 cell, f, sz;
    #ifdef PAVE_RADIAL
      float r = length( q ), ang = atan( q.y, q.x );
      float ring = floor( r / uSlab.y ); float n = max( 6.0, floor( 6.2831853 * ( ring + 0.5 ) * uSlab.y / uSlab.x ) );
      float u = ( ang / 6.2831853 + 0.5 ) * n + hash12( vec2( ring, 3.0 ) ) * 7.0;
      cell = vec2( floor( u ), ring ); f = vec2( fract( u ) * ( 6.2831853 * r / n ), fract( r / uSlab.y ) * uSlab.y );
      sz = vec2( 6.2831853 * r / n, uSlab.y );
    #else
      vec2 g = q / uSlab; g.x += step( 1.0, mod( floor( g.y ), 2.0 ) ) * 0.5;
      cell = floor( g ); f = fract( g ) * uSlab; sz = uSlab;
    #endif
    float h = hash12( cell + 17.0 );
    vec2 e = min( f, sz - f ); float edge = min( e.x, e.y );
    float px = max( fwidth( vWPos.x ), fwidth( vWPos.z ) ) * 1.2;
    float joint = ( 1.0 - smoothstep( 0.004, 0.012 + px, edge ) ) * ( 1.0 - 0.7 * smoothstep( 0.015, 0.08, px ) );
    albedo *= mix( 0.84, 1.08, h ) * mix( 0.88, 1.06, a.g * 0.6 + big.r * 0.4 );
    albedo = mix( albedo, albedo * vec3( 1.05, 0.96, 0.86 ), hash12( cell + 3.0 ) * 0.5 );
    float pore = smoothstep( 0.3, 0.95, triA( p * 2.1 + 0.3, w, 0.5 ).b ); albedo *= 1.0 - pore * 0.28;
    // worn, slightly polished centre of each slab; dirty joints
    float wear = smoothstep( 0.0, 0.5, edge );
    rough = clamp( rough + pore * 0.25 + ( a.g - 0.5 ) * 0.14 - wear * 0.08, 0.3, 1.0 );
    albedo *= 1.0 - joint * 0.38; rough = mix( rough, 1.0, joint );
    albedo *= 1.0 - ( 1.0 - smoothstep( 0.0, 0.1, edge ) ) * 0.07;
    grad = triG( p, w, 0.5, 0.0 ); bump = 0.5 * uBump;
    // slab tilt and joint groove
    vec2 tilt = vec2( hash12( cell + 5.1 ), hash12( cell + 9.7 ) ) - 0.5;
    grad += vec3( tilt.x, 0.0, tilt.y ) * 0.09;
    cav = pore * 0.5 + joint * 0.5;
  `,
  gold: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 0.17, w, 1.0 );
    rough = clamp( rough + ( a.g - 0.5 ) * 0.22 + ( b.r - 0.5 ) * 0.14 + occ * 0.2, 0.1, 0.6 );
    albedo *= mix( 0.86, 1.07, b.g );
    albedo = mix( albedo, albedo * vec3( 0.62, 0.42, 0.26 ), clamp( occ * 0.8 + a.b * 0.25, 0.0, 1.0 ) );
    grad = triG( p * 0.4, w, 1.0, 1.0 ); bump = 0.05 * uBump;
    metal = 1.0;
  `,
  bronze: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 0.21, w, 1.0 );
    float pat = smoothstep( 0.45, 0.85, b.r * 0.6 + occ * 0.7 + a.b * 0.3 );
    albedo = mix( albedo * mix( 0.8, 1.1, a.g ), vec3( 0.06, 0.11, 0.09 ), pat * 0.85 );
    metal = mix( 1.0, 0.2, pat ); rough = clamp( mix( rough + ( a.g - 0.5 ) * 0.2, 0.75, pat ), 0.15, 1.0 );
    grad = triG( p, w, 1.0, 0.0 ); bump = 0.12 * uBump;
  `,
  verdigris: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 0.25, w, 1.0 );
    float bare = smoothstep( 0.62, 0.8, b.r ) * ( 1.0 - occ );
    vec3 pat = albedo * mix( 0.75, 1.2, a.r ) * mix( vec3( 1.0 ), vec3( 0.75, 1.1, 1.0 ), a.g );
    albedo = mix( pat, vec3( 0.42, 0.26, 0.13 ), bare );
    metal = mix( 0.15, 1.0, bare ); rough = clamp( mix( 0.7 + ( a.g - 0.5 ) * 0.2, 0.35, bare ), 0.2, 1.0 );
    // streaks of run-off below
    float streak = triA( vec3( vWPos.x * 1.5, vWPos.y * 0.08, vWPos.z * 1.5 ), w, 1.0 ).g;
    albedo *= mix( 1.0, 1.25, smoothstep( 0.5, 0.8, streak ) * ( 1.0 - w.y ) );
    grad = triG( p, w, 1.0, 0.0 ); bump = 0.3 * uBump; cav = a.b * 0.4;
  `,
  lapis: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 3.3 + 0.7, w, 1.0 );
    albedo *= mix( 0.72, 1.22, a.r * 0.7 + b.g * 0.3 );
    albedo = mix( albedo, vec3( 0.33, 0.36, 0.42 ), smoothstep( 0.3, 0.9, a.a ) * 0.35 );
    float fleck = smoothstep( 0.55, 0.9, b.b ) * step( 0.5, hash13( floor( p * 40.0 ) ) );
    albedo = mix( albedo, vec3( 0.78, 0.6, 0.3 ), fleck ); metal = fleck;
    rough = clamp( mix( rough + ( a.g - 0.5 ) * 0.1, 0.22, fleck ), 0.1, 1.0 );
    grad = triG( p, w, 1.0, 1.0 ); bump = 0.05 * uBump;
  `,
  obsidian: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 );
    albedo *= mix( 0.7, 1.3, a.r );
    rough = clamp( rough + ( a.g - 0.5 ) * 0.05, 0.03, 1.0 );
    grad = triG( p * 0.3, w, 1.0, 1.0 ); bump = 0.08 * uBump;
  `,
  velvet: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 );
    albedo *= mix( 0.8, 1.1, a.r );
    grad = triG( p * 2.0, w, 1.0, 0.0 ); bump = 0.06 * uBump;
  `,
  crystal: /* glsl */`
    // selenite: satin, fibrous along the object's local y; glow from within (fresnel + core)
    vec3 vV = normalize( cameraPosition - vWPos );
    float fres = pow( 1.0 - clamp( abs( dot( nW, vV ) ), 0.0, 1.0 ), 3.0 );
    float fib = texture( uNoiseA, vec2( vOPos.x * 2.1 + vOPos.z * 1.7, vOPos.y * 0.08 ) ).g;
    float fib2 = texture( uNoiseA, vec2( vOPos.z * 5.3 - vOPos.x * 2.9, vOPos.y * 0.05 + 0.3 ) ).g;
    float streak = smoothstep( 0.35, 0.8, fib * 0.6 + fib2 * 0.4 );
    float core = exp( - length( vOPos.xz ) * 3.0 ) * smoothstep( 0.55, 0.0, abs( vOPos.y - 0.05 ) );
    albedo = mix( albedo, vec3( 1.0 ), streak * 0.4 );
    rough = clamp( 0.06 + streak * 0.18, 0.04, 1.0 );
    emis += uHueC * uGlow * ( 0.25 + fres * 1.6 + streak * 0.6 + core * 1.6 );
    grad = vec3( 0.0 ); bump = 0.0;
  `,
  water: /* glsl */`
    vec3 p = vWPos * uScale;
    vec3 g1 = triG( p + vec3( uTime * 0.02, 0.0, uTime * 0.013 ), vec3( 0.0, 1.0, 0.0 ), 1.0, 1.0 );
    vec3 g2 = triG( p * 2.3 - vec3( uTime * 0.017, 0.0, - uTime * 0.021 ), vec3( 0.0, 1.0, 0.0 ), 1.0, 0.0 );
    grad = g1 * 0.7 + g2 * 0.3; bump = 0.22 * uBump;
  `,
  foliage: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 0.2, w, 1.0 );
    albedo *= mix( 0.55, 1.25, a.g * 0.6 + b.r * 0.4 );
    albedo = mix( albedo, albedo * vec3( 1.3, 1.15, 0.7 ), smoothstep( 0.6, 0.9, b.g ) * 0.5 );
    rough = 0.8; grad = triG( p, w, 1.0, 0.0 ); bump = 1.4 * uBump; cav = a.b * 0.6 + ( 1.0 - a.g ) * 0.3;
  `,
  bark: /* glsl */`
    vec3 p = vec3( vWPos.x * uScale * 3.0, vWPos.y * uScale * 0.4, vWPos.z * uScale * 3.0 );
    vec4 a = triA( p, w, 1.0 );
    albedo *= mix( 0.6, 1.2, a.g );
    rough = 0.9; grad = triG( p, w, 1.0, 0.0 ); bump = 0.9 * uBump; cav = ( 1.0 - a.g ) * 0.5;
  `,
  grass: /* glsl */`
    vec3 p = vWPos * uScale;
    vec4 a = triA( p, w, 1.0 ); vec4 b = triA( p * 0.07, w, 1.0 );
    vec4 c = triA( p * 0.011, w, 1.0 );
    albedo *= mix( 0.6, 1.3, b.r ) * mix( 0.85, 1.1, a.g ) * mix( 0.7, 1.25, c.r );
    albedo = mix( albedo, albedo * vec3( 1.25, 1.0, 0.65 ), smoothstep( 0.55, 0.8, b.g ) * 0.6 );
    rough = 0.95; grad = triG( p, w, 1.0, 0.0 ); bump = 0.6 * uBump;
  `,
};

// Sacred-geometry inlay for nero floors: gold lines (seed of life), a pale stone ring, a band of
// opus-sectile panels, a stylobate band for the column ring and radial ambulatory slabs.
// Pattern radii live in uPatA = (seedR, sectileIn, sectileOut, cells), uPatB = (styIn, styOut, slabsAround, ringStep).
const FLOOR_FN = /* glsl */`
uniform vec4 uPatA; uniform vec4 uPatB; uniform float uInlay;
float lineAA( float d, float hw, float px ){ return 1.0 - smoothstep( hw - px, hw + px, d ); }
void floorInlay( vec2 q, inout vec3 albedo, inout float rough, inout float metal, inout float mirrorMask, inout float bump ){
  float px = max( length( fwidth( q ) ), 1e-4 ) * 0.75;
  float r = length( q ), ang = atan( q.y, q.x );
  float a = uPatA.x;
  float gold = 0.0, pale = 0.0, dark = 0.0, joint = 0.0;
  // seed of life: 7 circles + two bounding circles
  float d = abs( r - a );
  for ( int i = 0; i < 6; i++ ){ float t = float( i ) * 1.0471976; d = min( d, abs( length( q - a * vec2( cos( t ), sin( t ) ) ) - a ) ); }
  d = min( d, abs( r - 2.0 * a ) ); d = min( d, abs( r - 2.0 * a - 0.16 ) );
  float inSeed = 1.0 - step( 2.0 * a + 0.2, r );
  gold = max( gold, lineAA( d, 0.016, px ) * inSeed );
  // pale ring band
  float rb0 = 2.0 * a + 0.38, rb1 = rb0 + 0.42;
  pale = max( pale, step( rb0, r ) * step( r, rb1 ) );
  gold = max( gold, lineAA( abs( r - rb0 ) , 0.012, px ) ); gold = max( gold, lineAA( abs( r - rb1 ), 0.012, px ) );
  // opus sectile: square panels with inscribed discs, darker field between
  if ( r > uPatA.y && r < uPatA.z ){
    float n = uPatA.w; float cw = 6.2831853 / n;
    float ca = mod( ang + 3.14159265, cw ) - cw * 0.5;           // angular offset within cell
    float mid = 0.5 * ( uPatA.y + uPatA.z ), half_ = 0.5 * ( uPatA.z - uPatA.y ) - 0.25;
    vec2 lc = vec2( ca * mid, r - mid );                          // local cell coords (m)
    float s = min( half_, cw * mid * 0.5 - 0.25 );
    vec2 bx = abs( lc ) - vec2( s );
    float box = max( bx.x, bx.y );
    float inBox = 1.0 - smoothstep( -px, px, box );
    float disc = length( lc ) - s * 0.72;
    float inDisc = 1.0 - smoothstep( -px, px, disc );
    dark = max( dark, inBox * ( 1.0 - inDisc ) );
    pale = max( pale, inDisc * 0.55 );
    joint = max( joint, lineAA( abs( box ), 0.006, px ) );
    gold = max( gold, lineAA( abs( disc ), 0.008, px ) * 0.7 );
    joint = max( joint, lineAA( abs( r - uPatA.y ), 0.006, px ) ); joint = max( joint, lineAA( abs( r - uPatA.z ), 0.006, px ) );
  }
  // stylobate band under the column ring
  if ( r > uPatB.x && r < uPatB.y ) pale = max( pale, 0.6 );
  joint = max( joint, lineAA( abs( r - uPatB.x ), 0.006, px ) ); joint = max( joint, lineAA( abs( r - uPatB.y ), 0.006, px ) );
  // ambulatory: radial slabs
  if ( r > uPatB.y ){
    float n = uPatB.z; float cw = 6.2831853 / n;
    float ca = abs( mod( ang + 3.14159265 + cw * 0.5, cw ) - cw * 0.5 ) * r;
    float rr = abs( fract( ( r - uPatB.y ) / uPatB.w + 0.5 ) - 0.5 ) * uPatB.w;
    joint = max( joint, lineAA( min( ca, rr ), 0.006, px ) );
    dark = max( dark, 0.35 * step( 0.5, fract( floor( ( ang + 3.14159265 ) / cw ) * 0.5 ) ) );
  }
  vec3 paleC = vec3( 0.13, 0.115, 0.1 ), darkC = vec3( 0.016, 0.017, 0.024 ), goldC = vec3( 0.78, 0.56, 0.24 ) * uInlay;
  albedo = mix( albedo, darkC, dark * 0.8 );
  albedo = mix( albedo, paleC, pale );
  rough = mix( rough, rough + 0.05, pale );
  albedo *= 1.0 - joint * 0.6; rough = mix( rough, 0.6, joint ); mirrorMask *= 1.0 - joint * 0.8;
  albedo = mix( albedo, goldC, gold ); metal = mix( metal, 1.0, gold ); rough = mix( rough, 0.3, gold );
}
`;

// name: [base colour (sRGB hex), roughness, metalness, texture scale (repeats per metre), bump, physical?]
const DEFS = {
  travertine: [0xe6d9c2, 0.66, 0, 0.23, 1.0],
  alabaster:  [0xf1e9dc, 0.32, 0, 0.35, 1.0],
  nero:       [0x14111e, 0.15, 0, 0.09, 1.0],
  paving:     [0xb9ad98, 0.72, 0, 0.21, 1.0],
  gold:       [0xc9a24a, 0.27, 1, 1.6, 1.0],
  bronze:     [0x7a5532, 0.38, 1, 1.1, 1.0],
  verdigris:  [0x3f6b5e, 0.5, 0.8, 0.9, 1.0],
  lapis:      [0x213282, 0.42, 0, 0.9, 1.0],
  obsidian:   [0x0b0a10, 0.06, 0, 0.4, 1.0],
  velvet:     [0x4a0f18, 0.85, 0, 1.0, 1.0, 'physical'],
  crystal:    [0xf4f0ff, 0.06, 0, 1.0, 0.0, 'physical'],
  water:      [0x05080b, 0.04, 0, 0.35, 1.0],
  foliage:    [0x1b2a14, 0.8, 0, 0.9, 1.0],
  bark:       [0x241a14, 0.9, 0, 1.0, 1.0],
  grass:      [0x1c2416, 0.95, 0, 0.35, 1.0],
};

/** o: { noise: another library's baked noise, used again instead of baking one more; own: true: the materials belong to whoever
 *  asked, and are freed with his scene (disposeTree) instead of living for the session }.  Every place has a library of its own. */
export function createMaterials(engine, { noise: given = null, own = false } = {}) {
  const noise = given || bakeNoise(engine.renderer);
  noise.A.userData.shared = noise.N.userData.shared = true;
  const shared = {
    uNoiseA: { value: noise.A }, uNoiseN: { value: noise.N }, uTime: { value: 0 },
    uMirrorTex: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
  };
  const cache = new Map();

  function make(name, opts) {
    const def = DEFS[name];
    if (!def) throw new Error('materials: unknown material ' + name);
    const [hex, rough, metal, scale, bumpK, kind] = def;
    const color = new THREE.Color(opts.color ?? hex);
    if (opts.hue !== undefined) { const hsl = {}; color.getHSL(hsl); color.setHSL(((opts.hue % 1) + 1) % 1, Math.max(hsl.s, 0.35), hsl.l); }
    if (opts.tint) color.multiply(new THREE.Color(opts.tint));
    const params = { color, roughness: opts.roughness ?? rough, metalness: metal };
    if (opts.emissive !== undefined) { params.emissive = new THREE.Color(opts.emissive); params.emissiveIntensity = opts.emissiveIntensity ?? 1; }
    let m;
    if (kind === 'physical') {
      m = new THREE.MeshPhysicalMaterial(params);
      if (name === 'velvet') { m.sheen = 1; m.sheenRoughness = 0.45; m.sheenColor = color.clone().lerp(new THREE.Color(1, 0.85, 0.8), 0.45); }
      if (name === 'crystal') { m.clearcoat = 1; m.clearcoatRoughness = 0.04; m.iridescence = 0.25; m.iridescenceIOR = 1.45; m.ior = 1.52; m.specularIntensity = 1; }
    } else m = new THREE.MeshStandardMaterial(params);
    m.name = name;
    if (opts.side === 'double') m.side = THREE.DoubleSide;
    const hueC = new THREE.Color(opts.glowColor ?? (opts.hue !== undefined ? new THREE.Color().setHSL(opts.hue, 0.6, 0.6) : 0xd8c8ff));
    const u = {
      uScale: { value: (opts.scale ?? 1) * scale }, uBump: { value: (opts.bump ?? 1) * bumpK },
      uGlow: { value: opts.glow ?? (name === 'crystal' ? 1.0 : 0.0) }, uHueC: { value: hueC },
    };
    const defines = {};
    const pat = opts.pattern;
    if (name === 'nero' && pat) {
      defines.FLOOR_PATTERN = '';
      u.uFloorC = { value: new THREE.Vector2(pat.cx || 0, pat.cz || 0) };
      u.uPatA = { value: new THREE.Vector4(pat.seed ?? 3.2, pat.sectileIn ?? 7.6, pat.sectileOut ?? 11.6, pat.cells ?? 24) };
      u.uPatB = { value: new THREE.Vector4(pat.styIn ?? 12.2, pat.styOut ?? 13.8, pat.slabs ?? 32, pat.ringStep ?? 1.6) };
      u.uInlay = { value: pat.inlay ?? 0.8 };
    }
    if (name === 'paving') {
      if ((pat && pat.kind) === 'radial') defines.PAVE_RADIAL = '';
      u.uFloorC = { value: new THREE.Vector2(pat?.cx || 0, pat?.cz || 0) };
      u.uSlab = { value: new THREE.Vector2(pat?.w ?? 1.6, pat?.d ?? 1.1) };
    }
    if (opts.mirror) defines.MIRROR = '';
    if (opts.ashlar) {
      defines[opts.ashlar.radial ? 'ASHLAR_RADIAL' : 'ASHLAR'] = '';
      u.uAsh = { value: new THREE.Vector3(opts.ashlar.course ?? 0.6, opts.ashlar.block ?? 1.5, opts.ashlar.joint ?? 0.006) };
      u.uAshK = { value: opts.ashlar.strength ?? 1 };
      u.uFloorC = { value: new THREE.Vector2(opts.ashlar.cx || 0, opts.ashlar.cz || 0) };
    }
    m.defines = Object.assign(m.defines || {}, defines);
    const key = 'ld-' + name + '-' + Object.keys(defines).sort().join(',');
    m.customProgramCacheKey = () => key;
    m.userData.ld = u; m.userData.shared = !own;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aOcc; varying vec3 vWPos; varying vec3 vOPos; varying vec2 vOcc;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 ldW = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            ldW = instanceMatrix * ldW;
          #endif
          ldW = modelMatrix * ldW; vWPos = ldW.xyz; vOPos = position; vOcc = aOcc;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos; varying vec3 vOPos; varying vec2 vOcc;
          uniform float uScale, uBump, uGlow, uTime, uMirrorOn; uniform vec3 uHueC; uniform vec2 uSlab; uniform vec2 uFloorC; uniform vec3 uAsh; uniform float uAshK;
          uniform sampler2D uMirrorTex; uniform mat4 uMirrorMat;
          ${NOISE_PARS}
          ${defines.FLOOR_PATTERN !== undefined ? FLOOR_FN : ''}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float mirrorMask = 1.0; float ldCav = 0.0;
          {
            vec3 nW = inverseTransformDirection( normal, viewMatrix );
            vec3 w = triW( nW, 6.0 );
            vec3 albedo = diffuseColor.rgb; float rough = roughnessFactor, metal = metalnessFactor;
            vec3 emis = vec3( 0.0 ), grad = vec3( 0.0 ); float bump = 0.0, cav = 0.0;
            float occ = clamp( vOcc.x, 0.0, 1.0 ), wea = clamp( vOcc.y, 0.0, 1.0 );
            ${BODY[name]}
            // lost normal variance at distance becomes roughness (keeps grazing floors from glittering)
            vec3 dp = fwidth( vWPos * uScale ); float lod = log2( max( max( dp.x, dp.y ), dp.z ) * 512.0 + 1e-4 );
            rough = sqrt( rough * rough + bump * bump * 0.25 * clamp( lod / 7.0, 0.0, 1.0 ) );
            diffuseColor.rgb = albedo * ( 1.0 - occ * 0.35 );
            roughnessFactor = clamp( rough, 0.0, 1.0 ); metalnessFactor = metal;
            totalEmissiveRadiance += emis;
            ldCav = cav;
            if ( bump > 0.0 ) normal = normalize( ( viewMatrix * vec4( perturbW( nW, grad, bump ), 0.0 ) ).xyz );
          }`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          #ifdef MIRROR
          if ( uMirrorOn > 0.5 ) {
            vec3 nWp = inverseTransformDirection( normal, viewMatrix );
            vec4 mp = uMirrorMat * vec4( vWPos, 1.0 );
            vec2 muv = mp.xy / mp.w + nWp.xz * 0.06;
            float lod = clamp( material.roughness * 9.0, 0.0, 5.0 );
            vec3 mc = textureLod( uMirrorTex, muv, lod ).rgb;
            vec2 eb = smoothstep( vec2( 0.0 ), vec2( 0.06 ), muv ) * smoothstep( vec2( 1.0 ), vec2( 0.94 ), muv );
            radiance = mix( radiance, mc, mirrorMask * eb.x * eb.y );
          }
          #endif`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          {
            float ldAO = ( 1.0 - clamp( vOcc.x, 0.0, 1.0 ) * 0.85 ) * ( 1.0 - ldCav );
            reflectedLight.indirectDiffuse *= ldAO; reflectedLight.indirectSpecular *= mix( 1.0, ldAO, 0.8 );
            reflectedLight.directDiffuse *= mix( 1.0, ldAO, 0.35 );
          }`);
    };
    return m;
  }

  return {
    noise, uniforms: shared,
    /** Cached material.  opts: { hue, tint, color, emissive, emissiveIntensity, scale, bump, glow, roughness, pattern, mirror, side } */
    get(name, opts = {}) {
      const key = name + JSON.stringify(opts);
      let m = cache.get(key);
      if (!m) { m = make(name, opts); cache.set(key, m); }
      return m;
    },
    names: Object.keys(DEFS),
    update(t) { shared.uTime.value = t; },
    /** Set envMapIntensity on every material made so far.  Note: three applies it only to materials
     *  with an explicit envMap; with scene.environment use scene.environmentIntensity instead. */
    setEnvIntensity(k) { for (const m of cache.values()) m.envMapIntensity = k; },
    all() { return [...cache.values()]; },
  };
}
