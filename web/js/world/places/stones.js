// The stones of the new places: pearl, mother-of-pearl, lapis with gold in its veins, burnished gold, inlay, and the
// ground of a landscape (sand, rock, snow, water).  They stand beside the world's own library, not in it.
// Every place has its own set (common.js, createStones), freed with it.  The function here returns an object with the same `get(name, opts)` as `createMaterials`, so the
// kit builds with either: that is how one bay can be drawn in both looks.
//
// Every stone samples the noise the world already bakes (web/js/core/textures.js), in world space, so kit geometry needs no UVs.
import { THREE } from '../../core/engine.js';
import { NOISE_PARS } from '../../core/glsl.js';
import { createMaterials } from '../../core/materials.js';
import { FIG, FIGURE_GLSL } from './figures.js';

// ---- the bodies.  In scope: P world position, N world normal, w triplanar weights, V to the eye, occ baked occlusion.
const SURF = /* glsl */`
struct Surf { vec3 albedo; float rough; float metal; vec3 emis; vec3 grad; float bump; float cav; float mirror; vec3 film; float f0; };
uniform float uScale, uBump, uGlow, uLustre, uVein, uTime, uMirrorOn, uFloorEnv; uniform vec3 uHueC;
uniform sampler2D uMirrorTex; uniform mat4 uMirrorMat;

// The orient of pearl: a thin film whose colour turns with the angle of view.  Three cosines; brightness 1, only a hue.
vec3 filmHue( float ph ){ vec3 f = 0.62 + 0.38 * cos( 6.2831853 * ( ph + vec3( 0.02, 0.36, 0.66 ) ) ); return f / max( dot( f, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.25 ); }

void pearl( vec3 P, vec3 N, vec3 w, vec3 V, float occ, inout Surf s ){
  vec3 p = P * uScale; p = vec3( p.x * 0.86 + p.y * 0.5, ( p.y * 0.86 - p.x * 0.5 ) * 0.42 + p.z * 0.22, p.z * 0.9 );   // veins lean and run long
  vec4 a = triA( p, w, 1.0 );                                             // fine: 2.9 m
  vec4 b = triA( p * 0.26 + 0.37 + ( a.rgr - 0.5 ) * 0.035, w, 1.0 );     // broad: 11 m, its edges broken up by the fine one
  float cloud = smoothstep( 0.3, 0.75, b.r * 0.7 + a.r * 0.3 );
  // the baked vein is a soft ridge.  Its crest alone is the vein; its flanks are only a breath of grey beside it
  float gate = smoothstep( 0.36, 0.62, b.g * 0.6 + a.g * 0.4 );
  float halo = b.a * b.a * gate, heart = smoothstep( 0.80, 0.98, b.a + ( a.g - 0.5 ) * 0.22 ) * gate, hair = smoothstep( 0.72, 0.98, a.a ) * smoothstep( 0.50, 0.66, b.r );
  s.albedo *= mix( vec3( 0.93, 0.955, 1.0 ), vec3( 1.0, 0.985, 0.955 ), cloud ) * mix( 0.96, 1.02, a.g );
  s.albedo = mix( s.albedo, vec3( 0.60, 0.62, 0.68 ), halo * 0.26 * uVein );
  s.albedo = mix( s.albedo, mix( vec3( 0.27, 0.29, 0.36 ), vec3( 0.52, 0.38, 0.20 ), smoothstep( 0.46, 0.60, b.r ) ), max( heart * 0.62, hair * 0.30 ) * uVein );   // some run grey, some the colour of old gold
  s.rough = clamp( s.rough + ( a.g - 0.5 ) * 0.08 + halo * 0.05, 0.08, 1.0 );
  float gr = 1.0 - clamp( abs( dot( N, V ) ), 0.0, 1.0 );
  s.film = mix( vec3( 1.0 ), filmHue( gr * 0.95 + b.r * 0.8 + a.r * 0.25 * uLustre ), 0.7 );
  float orient = uLustre * ( 0.16 + 0.84 * gr ) * ( 1.0 - w.y * 0.6 );
  s.albedo *= mix( vec3( 1.0 ), s.film, orient * 0.45 );
  s.f0 = mix( 0.04, 0.13, uLustre );                                      // the orient sits in the reflection first, in the stone second
  s.emis += s.albedo * uHueC * uGlow * ( 0.6 + 0.4 * cloud ) * ( 1.0 - 0.6 * occ );
  s.grad = triG( p * 0.5, w, 1.0, 1.0 ); s.bump = 0.03 * uBump;
}
// Mother-of-pearl: the same shell seen close.  Growth lines bend the film into bands; no veins.
void shell( vec3 P, vec3 N, vec3 w, vec3 V, float occ, inout Surf s ){
  vec3 p = P * uScale; vec4 b = triA( p * 0.45 + 0.21, w, 1.0 );
  vec4 a = triA( p * vec3( 1.0, 2.6, 1.0 ) + b.rgb * 0.5, w, 1.0 );
  float gr = 1.0 - clamp( abs( dot( N, V ) ), 0.0, 1.0 ), ph = gr * 1.5 + b.r * 1.6 + a.r * 0.9;
  s.film = mix( vec3( 1.0 ), filmHue( ph ), 0.95 );
  float lp = ( a.r * 1.3 + b.r ) * 90.0, lam = mix( 0.5, 0.5 + 0.5 * sin( lp ), 1.0 - smoothstep( 0.4, 1.8, fwidth( lp ) ) );                  // the edges of the layers
  s.albedo *= mix( vec3( 1.0 ), s.film, uLustre * ( 0.15 + 0.20 * gr ) ) * mix( 0.90, 1.03, a.g ) * mix( 0.965, 1.02, lam );
  s.rough = clamp( s.rough + ( a.g - 0.5 ) * 0.10 + lam * 0.05, 0.08, 1.0 );
  s.f0 = 0.24 * uLustre + 0.04;                                           // the colour lives in the reflection: silver first, then rose and green
  s.emis += s.albedo * uHueC * uGlow * ( 1.0 - 0.6 * occ );
  s.grad = triG( p * vec3( 1.0, 2.6, 1.0 ), w, 1.0, 1.0 ); s.bump = 0.09 * uBump;
}
void lapis( vec3 P, vec3 w, inout Surf s ){
  vec3 p = P * uScale;
  vec4 a = triA( p, w, 1.0 ), b = triA( p * 0.31 + 0.7 + ( a.grg - 0.5 ) * 0.04, w, 1.0 );
  s.albedo *= mix( 0.42, 1.35, smoothstep( 0.28, 0.78, a.r * 0.55 + b.g * 0.45 ) );
  s.albedo = mix( s.albedo, vec3( 0.12, 0.24, 0.60 ), smoothstep( 0.58, 0.86, b.r ) * 0.35 );
  vec3 fw = fwidth( p ); float lodv = max( max( fw.x, fw.y ), fw.z ) * 512.0, keep = 1.0 - smoothstep( 1.5, 7.0, lodv );   // gold leaves by screen size
  float vein = smoothstep( 0.5, 0.9, max( b.a * smoothstep( 0.3, 0.6, a.g + 0.1 ), a.a * 0.62 * smoothstep( 0.45, 0.7, b.g ) ) + ( a.b - 0.2 ) * 0.12 ) * mix( 0.3, 1.0, keep );
  float fleck = smoothstep( 0.55, 0.85, a.b ) * step( 0.55, hash13( floor( p * 30.0 ) ) ) * keep;
  float g = clamp( vein + fleck * 0.8, 0.0, 1.0 );
  s.albedo = mix( s.albedo, vec3( 0.90, 0.61, 0.20 ), g ); s.metal = g * 0.55; s.emis += vec3( 0.90, 0.58, 0.16 ) * g * 0.07;   // half metal: a pure one mirrors the dark zenith and looks like lead
  s.rough = clamp( mix( s.rough + ( a.g - 0.5 ) * 0.06, 0.26, g ), 0.08, 1.0 );
  s.grad = triG( p, w, 1.0, 1.0 ); s.bump = 0.03 * uBump;
}
void gilt( float g, inout Surf s ){
  s.albedo = mix( s.albedo, vec3( 0.88, 0.56, 0.14 ), g ); s.metal = mix( s.metal, 0.4, g ); s.rough = mix( s.rough, 0.28, g );
  s.emis = mix( s.emis, vec3( 0.88, 0.56, 0.14 ) * 0.10, g ); s.film = mix( s.film, vec3( 1.0 ), g ); s.f0 = mix( s.f0, 0.04, g ); s.mirror *= 1.0 - 0.7 * g;
}
`;
const BODY = {
  pearl: 'pearl( Q, N, w, V, occ, s );',
  shell: 'shell( Q, N, w, V, occ, s );',
  lapis: 'lapis( Q, w, s );',
  gold: /* glsl */`
    vec3 p = Q * uScale; vec4 a = triA( p, w, 1.0 ), b = triA( p * 0.17, w, 1.0 );
    s.rough = clamp( s.rough + ( a.g - 0.5 ) * 0.2 + ( b.r - 0.5 ) * 0.14 + occ * 0.2, 0.1, 0.6 );
    s.albedo *= mix( 0.88, 1.06, b.g ); s.albedo = mix( s.albedo, s.albedo * vec3( 0.66, 0.44, 0.26 ), clamp( occ * 0.85 + a.b * 0.2, 0.0, 1.0 ) );
    s.metal = 0.82; s.emis += s.albedo * 0.05; s.grad = triG( p * 0.4, w, 1.0, 1.0 ); s.bump = 0.05 * uBump;
    // leaf by leaf: each sheet of gold leaf lies a hair out of true, so a flat face is not a painted card
    { vec3 c = Q / 0.17, id = floor( c + 0.013 ); float far = smoothstep( 0.12, 0.7, max( max( fwidth( c.x ), fwidth( c.y ) ), fwidth( c.z ) ) );
      s.grad += ( vec3( hash13( id ), hash13( id + 3.7 ), hash13( id + 8.1 ) ) - 0.5 ) * 1.4 * ( 1.0 - far ); s.albedo *= 1.0 + ( hash13( id + 5.3 ) - 0.5 ) * 0.10 * ( 1.0 - far ); }`,
  // pearl paving: slabs, each its own piece of the quarry, with a fine joint
  paving: /* glsl */`
    pearl( Q, N, w, V, occ, s ); s.f0 = 0.04;
    float pore = smoothstep( 0.3, 0.95, triA( P * 0.45 + 0.3, w, 0.5 ).b ); s.albedo *= 1.0 - pore * 0.12; s.rough += pore * 0.12;`,
  plain: /* glsl */`
    vec3 p = Q * uScale; vec4 a = triA( p, w, 1.0 ), b = triA( p * 0.2, w, 1.0 );
    s.albedo *= mix( 0.62, 1.22, a.g * 0.6 + b.r * 0.4 ); s.albedo = mix( s.albedo, s.albedo * vec3( 1.25, 1.12, 0.7 ), smoothstep( 0.6, 0.9, b.g ) * 0.5 );
    s.grad = triG( p, w, 1.0, 0.0 ); s.bump = 0.7 * uBump; s.cav = a.b * 0.3;`,
};

// name: [colour, roughness, repeats a metre, bump, body, more]
const DEFS = {
  pearl:   [0xefebe4, 0.34, 0.35, 1.0, 'pearl', { lustre: 0.35, glow: 0.05 }],
  pearlfloor: [0xe9e6e2, 0.13, 0.35, 1.0, 'pearl', { lustre: 0.25, glow: 0.05 }],
  shell:   [0xf3eee8, 0.18, 0.60, 1.0, 'shell', { lustre: 1.0, glow: 0.05 }],
  lapis:   [0x1c3a9c, 0.24, 0.55, 1.0, 'lapis', {}],
  lapisfloor: [0x2a50cc, 0.26, 0.55, 1.0, 'lapis', {}],                    // 1.6 times brighter underfoot (PLEROMA 5), now tried
  gold:    [0xf0bd5c, 0.22, 1.60, 1.0, 'gold', {}],
  paving:  [0xe6e0d6, 0.50, 0.35, 0.6, 'paving', { lustre: 0, glow: 0.03, slab: [2.4, 1.6] }],
  foliage: [0x567a3c, 0.80, 0.90, 0.8, 'plain', {}],
  palmleaf: [0x5f8a35, 0.52, 0.60, 0.2, 'plain', {}],
  bark:    [0x9a7c5c, 0.90, 2.20, 0.8, 'plain', {}],
  cloth:   [0xf6f1e8, 0.62, 1.00, 0.15, 'plain', {}],
};
// what the kit asks for by its old names, under the Pleroma's light
const ALIAS = { travertine: 'pearl', alabaster: 'pearl', nero: 'pearlfloor', grass: 'foliage' };

/** o: as createMaterials: a place asks for { noise, own: true } (common.js does it for you). */
export function createStones(engine, o = {}) {
  const own = !!o.own, M = createMaterials(engine, o), cache = new Map(), shared = M.uniforms;
  const vec = a => ({ value: new THREE.Vector3(...a) });

  function make(name, o) {
    const [hex, rough, scale, bump, body, more] = DEFS[name];
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.color ?? hex), roughness: o.roughness ?? rough, metalness: 0 });
    m.name = name; if (o.side === 'double') m.side = THREE.DoubleSide;
    const u = {
      uScale: { value: scale * (o.scale ?? 1) }, uBump: { value: bump * (o.bump ?? 1) }, uGlow: { value: o.glow ?? more.glow ?? 0 }, uLustre: { value: o.lustre ?? more.lustre ?? 0 },
      uVein: { value: o.vein ?? 1 }, uHueC: { value: new THREE.Color(o.glowColor ?? 0xfff0dc) }, uFloorEnv: { value: 1 },
    };
    const def = {};
    if (o.mirror) def.MIRROR = '';
    const ash = o.ashlar;
    if (ash) { def[ash.radial ? 'ASHLAR_RADIAL' : 'ASHLAR'] = ''; u.uAsh = { value: new THREE.Vector4(ash.course ?? 0.6, ash.block ?? 1.5, ash.joint ?? 0.006, ash.strength ?? 1) }; u.uAshC = { value: new THREE.Vector2(ash.cx || 0, ash.cz || 0) }; }
    const slab = o.slab === undefined ? more.slab : o.slab;                // [w, d] slabs in rows; { radial } rings of slabs; { book: w } leaves opened like a book
    if (slab) {
      def[slab.radial ? 'SLAB_RADIAL' : slab.book ? 'SLAB_BOOK' : 'SLAB'] = '';
      u.uSlab = { value: new THREE.Vector4(slab.w ?? slab.book ?? slab[0], slab.d ?? slab.book ?? slab[1], slab.cx || 0, slab.cz || 0) }; u.uJoint = { value: slab.joint ?? 0.35 };
    }
    const f = o.figure;                                                     // { kind, size, line, fill, ink, origin, u, v | ring: { count, r0, depth } }
    if (f) {
      def.FIGURE = ''; const s = f.size ?? 1, U = f.u || [1, 0, 0], W = f.v || [0, 0, 1];
      Object.assign(u, {
        uFigK: { value: FIG[f.kind] }, uFigHW: { value: (f.line ?? 0.044) / 2 }, uFigFill: { value: f.fill ?? 0 }, uFigInk: { value: f.ink === 'pearl' ? 1 : 0 },
        uFigO: vec(f.origin || [0, 0, 0]), uFigU: vec(U.map(c => f.ring ? c : c / s)), uFigV: vec(W.map(c => f.ring ? c : c / s)),
        uFigR: { value: f.ring ? new THREE.Vector4(f.ring.count, f.ring.r0 ?? 0, 1 / (f.ring.depth ?? s), 0) : new THREE.Vector4() },
      });
    }
    m.defines = { ...m.defines, ...def };
    const key = 'pleroma-' + body + '-' + Object.keys(def).sort().join();
    m.customProgramCacheKey = () => key; m.userData.shared = !own; m.userData.ld = u;
    m.onBeforeCompile = sh => patch(sh, u, body);
    return m;
  }

  function patch(sh, u, body) {
    Object.assign(sh.uniforms, shared, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aOcc; varying vec3 vWPos; varying vec2 vOcc;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 ldW = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          ldW = instanceMatrix * ldW;
        #endif
        vWPos = ( modelMatrix * ldW ).xyz; vOcc = aOcc;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec2 vOcc; ${NOISE_PARS} ${SURF}
        uniform vec4 uAsh; uniform vec2 uAshC; uniform vec4 uSlab; uniform float uJoint;
        #ifdef FIGURE
          ${FIGURE_GLSL}
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        Surf s;
        {
          vec3 N = inverseTransformDirection( normal, viewMatrix ), V = normalize( cameraPosition - vWPos ), w = triW( N, 6.0 ), P = vWPos, Q = vWPos;
          float occ = clamp( vOcc.x, 0.0, 1.0 ), joint = 0.0, tone = 1.0;
          s = Surf( diffuseColor.rgb, roughnessFactor, 0.0, vec3( 0.0 ), vec3( 0.0 ), 0.0, 0.0, 1.0, vec3( 1.0 ), 0.04 );
          #if defined( ASHLAR ) || defined( ASHLAR_RADIAL )
          {   // dressed blocks: each is its own piece of the quarry, so no vein runs through a joint
            #ifdef ASHLAR_RADIAL
              vec2 aq = P.xz - uAshC; float au = atan( aq.y, aq.x ) * length( aq );
            #else
              float au = abs( N.x ) > abs( N.z ) ? P.z : P.x;
            #endif
            float row = floor( P.y / uAsh.x ), uu = au / uAsh.y + hash12( vec2( row, 1.7 ) ) * 0.35 + mod( row, 2.0 ) * 0.5; vec2 id = vec2( floor( uu ), row );
            float fy = fract( P.y / uAsh.x ) * uAsh.x, fu = fract( uu ) * uAsh.y, e = min( min( fy, uAsh.x - fy ), min( fu, uAsh.y - fu ) );
            float px = max( fwidth( P.y ), 1e-4 ) * 1.2, up = 1.0 - w.y;
            joint = ( 1.0 - smoothstep( uAsh.z, uAsh.z + px, e ) ) * up * min( 1.0, uAsh.z * 3.0 / px ) * uAsh.w;
            Q += vec3( hash12( id + 3.1 ), hash12( id + 5.3 ), hash12( id + 9.2 ) ) * 7.0 * up;
            tone = mix( 1.0, 1.0 + ( hash12( id + 7.0 ) - 0.55 ) * 0.12 * uAsh.w, up );
          }
          #endif
          #if defined( SLAB ) || defined( SLAB_RADIAL ) || defined( SLAB_BOOK )
          {
            vec2 q = P.xz - uSlab.zw, id, f, sz; float flat_ = step( 0.5, N.y );
            #ifdef SLAB_RADIAL
              float r = length( q ), ring = floor( r / uSlab.y ), n = max( 6.0, floor( 6.2831853 * ( ring + 0.5 ) * uSlab.y / uSlab.x / 8.0 + 0.5 ) * 8.0 );
              float uu = ( atan( q.y, q.x ) / 6.2831853 + 0.5 ) * n + mod( ring, 2.0 ) * 0.5; id = vec2( mod( floor( uu ), n ), ring ); f = vec2( fract( uu ) * 6.2831853 * r / n, fract( r / uSlab.y ) * uSlab.y ); sz = vec2( 6.2831853 * r / n, uSlab.y );
            #else
              vec2 g = q / uSlab.xy;
              #ifndef SLAB_BOOK
                g.x += step( 1.0, mod( floor( g.y ), 2.0 ) ) * 0.5;
              #endif
              id = floor( g ); f = fract( g ) * uSlab.xy; sz = uSlab.xy;
            #endif
            #ifdef SLAB_BOOK
              // slabs opened like the leaves of a book: the veins of each mirror its neighbour's
              vec2 mq = abs( mod( q, 2.0 * uSlab.xy ) - uSlab.xy ); Q = mix( Q, vec3( mq.x, Q.y, mq.y ), flat_ );
            #else
              Q += vec3( hash12( id + 3.1 ), 0.0, hash12( id + 9.2 ) ) * 23.0 * flat_; tone = mix( 1.0, 0.93 + 0.11 * hash12( id + 17.0 ), flat_ );
            #endif
            vec2 e = min( f, sz - f ); vec2 pq = max( fwidth( q ), vec2( 1e-4 ) ); float px = max( pq.x, pq.y );
            joint = max( joint, ( 1.0 - smoothstep( 0.004, 0.004 + px, min( e.x, e.y ) ) ) * min( 1.0, 0.012 / px ) * flat_ * uJoint * 2.0 );
          }
          #endif
          ${BODY[body]}
          s.albedo *= tone * ( 1.0 - joint * 0.5 ); s.rough = mix( s.rough, 0.9, min( joint, 1.0 ) ); s.cav = max( s.cav, joint * 0.35 ); s.mirror *= 1.0 - min( joint, 1.0 ) * 0.7;
          #ifdef FIGURE
          {
            vec2 q, gX, gY; float hw; vec3 dX = dFdx( P ), dY = dFdy( P ); figFrame( P, dX, dY, q, gX, gY, hw );
            vec2 g = figure( q, gX, gY, uFigK, hw );
            // the second field is cut from the other stone: lapis in pearl, or pearl in lapis
            float cut = uFigFill > 0.5 ? g.y : uFigFill < -0.5 ? 1.0 - g.y : 0.0;
            Surf o = Surf( ${body === 'lapis' ? 'vec3( 0.86, 0.84, 0.80 )' : 'vec3( 0.020, 0.072, 0.52 )'}, ${body === 'lapis' ? '0.2' : '0.3'}, 0.0, vec3( 0.0 ), vec3( 0.0 ), 0.0, 0.0, ${body === 'lapis' ? '1.0' : '0.12'}, vec3( 1.0 ), 0.04 );
            ${body === 'lapis' ? 'pearl( Q, N, w, V, occ, o );' : 'lapis( Q * 1.6, w, o );'}
            s.albedo = mix( s.albedo, o.albedo, cut ); s.rough = mix( s.rough, o.rough, cut ); s.metal = mix( s.metal, o.metal, cut ); s.emis = mix( s.emis, o.emis, cut ); s.film = mix( s.film, o.film, cut ); s.f0 = mix( s.f0, o.f0, cut ); s.mirror = mix( s.mirror, o.mirror, cut );
            if ( uFigInk > 0.5 ) { s.albedo = mix( s.albedo, vec3( 0.86, 0.84, 0.80 ), g.x ); s.metal *= 1.0 - g.x; s.emis = mix( s.emis, vec3( 0.045 ), g.x ); } else gilt( g.x, s );
          }
          #endif
          vec3 dp = fwidth( vWPos * uScale ); float lod = log2( max( max( dp.x, dp.y ), dp.z ) * 512.0 + 1e-4 );    // lost relief becomes roughness: nothing glitters
          float rough = sqrt( s.rough * s.rough + s.bump * s.bump * 0.25 * clamp( lod / 7.0, 0.0, 1.0 ) );
          diffuseColor.rgb = s.albedo * ( 1.0 - occ * 0.35 ); roughnessFactor = clamp( rough, 0.0, 1.0 ); metalnessFactor = s.metal; totalEmissiveRadiance += s.emis;
          if ( s.bump > 0.0 ) normal = normalize( ( viewMatrix * vec4( perturbW( N, s.grad, s.bump ), 0.0 ) ).xyz );
        }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        // nacre reflects a little more than marble, and in colour
        material.specularColor = s.f0 * s.film; material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #ifdef MIRROR
        if ( uMirrorOn > 0.5 ) {
          vec3 nWp = inverseTransformDirection( normal, viewMatrix ); vec4 mp = uMirrorMat * vec4( vWPos, 1.0 ); vec2 muv = mp.xy / mp.w + nWp.xz * 0.06;
          vec3 mc = textureLod( uMirrorTex, muv, clamp( material.roughness * 9.0, 0.0, 5.0 ) ).rgb;
          vec2 eb = smoothstep( vec2( 0.0 ), vec2( 0.06 ), muv ) * smoothstep( vec2( 1.0 ), vec2( 0.94 ), muv );
          radiance = mix( radiance, mc, s.mirror * eb.x * eb.y );
        }
        #endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float ao = ( 1.0 - clamp( vOcc.x, 0.0, 1.0 ) * 0.85 ) * ( 1.0 - s.cav );
          reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= mix( 1.0, ao, 0.8 ); reflectedLight.directDiffuse *= mix( 1.0, ao, 0.35 ); }`);
  }

  return {
    core: M, noise: M.noise, uniforms: shared,
    names: [...new Set([...Object.keys(DEFS), ...M.names])],
    /** A stone by name.  Unknown here: the world's own library answers.  `tint` belongs to the old look and is dropped. */
    get(name, opts = {}) {
      const n = DEFS[name] ? name : ALIAS[name];
      if (!n) return M.get(name, opts);
      const { tint, pattern, ...o } = opts;
      if (name === 'alabaster' && o.vein === undefined) o.vein = 0.35;      // ribs and mouldings: quieter than walls
      const key = n + JSON.stringify(o);
      let m = cache.get(key); if (!m) { m = make(n, o); cache.set(key, m); }
      return m;
    },
    update(t) { M.update(t); },
  };
}
