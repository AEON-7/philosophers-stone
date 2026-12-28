// Shared GLSL: height fog (installed into three's fog chunks once), noise helpers and
// triplanar sampling of the baked noise atlas (see textures.js).
import { THREE } from './engine.js';

// ---------------------------------------------------------------------------------------------
// Height fog.  Use `new HeightFog(color, density, falloff)` as scene.fog.  It rides on three's
// THREE.Fog uniforms (fogNear = density at y=0, fogFar = height falloff per metre), so every
// built-in material and every ShaderMaterial with `fog:true` gets exponential height fog with
// an analytic ray integral: dense in the mist layer near the ground, clear above.
// A warm in-scatter lobe toward the sun, the fog floor and a distance haze are set per realm (setFogSun).
// ---------------------------------------------------------------------------------------------
export class HeightFog extends THREE.Fog {
  constructor(color, density = 0.006, falloff = 0.08) { super(color, density, falloff); this.isHeightFog = true; }
  get density() { return this.near; } set density(v) { this.near = v; }
  get falloff() { return this.far; } set falloff(v) { this.far = v; }
}

// The in-scatter lobe, fog floor and distance haze are ONE shared uniform array, so each realm can set
// its own (setFogSun) and every material follows at once, including materials cached across realms.
// (three copies typed-array uniform values by reference when it clones ShaderLib uniforms, which is
// what makes a single Float32Array reach every built-in material.)
//   fogSunP = [ dir.x, dir.y, dir.z, floorY, col.r, col.g, col.b, haze ]
const fogSunP = new Float32Array([0, 0.287, -0.958, 0, 0, 0, 0, 0]);
function writeFogChunks() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogWorld;\n#endif`;
  // world position from mvPosition works for meshes, instances, points and sprites alike.
  C.fog_vertex = `#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogWorld = ( mvPosition.xyz - viewMatrix[3].xyz ) * mat3( viewMatrix );\n#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;
  uniform float fogNear; uniform float fogFar;
  uniform float fogSunP[8];
  float heightFogAmount( vec3 wp ) {
    vec3 ro = cameraPosition; vec3 rd = wp - ro; float L = length( rd );
    float dy = rd.y; float k = max( fogFar, 1e-4 );
    float h0 = max( ro.y - fogSunP[3], 0.0 );
    float e = k * dy;
    float integ = fogNear * L * exp( - k * h0 ) * ( abs( e ) > 1e-3 ? ( 1.0 - exp( - e ) ) / e : 1.0 - 0.5 * e );
    return 1.0 - exp( - max( integ, 0.0 ) - fogSunP[7] * L );
  }
  vec3 heightFogColor( vec3 wp ) {
    vec3 v = normalize( wp - cameraPosition );
    vec2 sd = vec2( fogSunP[0], fogSunP[2] );
    float s = clamp( dot( normalize( v.xz + 1e-5 ), normalize( sd + 1e-5 ) ) * 0.5 + 0.5, 0.0, 1.0 );
    return fogColor + vec3( fogSunP[4], fogSunP[5], fogSunP[6] ) * pow( s, 4.0 ) * ( 1.0 - smoothstep( 0.0, 0.5, v.y ) );
  }
#endif`;
  C.fog_fragment = `#ifdef USE_FOG
  float fogFactor = heightFogAmount( vFogWorld );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, heightFogColor( vFogWorld ), fogFactor );
#endif`;
  THREE.UniformsLib.fog.fogSunP = { value: fogSunP };
  for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) u.fogSunP = { value: fogSunP }; }
}
writeFogChunks();
/** Set the warm in-scatter lobe toward the sun, the fog floor height and a distance haze. Takes effect at once. */
export function setFogSun(dir, color, floorY = 0, haze = 0) {
  const d = dir.clone().normalize();
  fogSunP[0] = d.x; fogSunP[1] = d.y; fogSunP[2] = d.z; fogSunP[3] = floorY;
  fogSunP[4] = color.r; fogSunP[5] = color.g; fogSunP[6] = color.b; fogSunP[7] = haze;
}
/** The shared uniform, for ShaderMaterials with `fog: true` that list their uniforms by hand: `fogSunP: fogSunUniform`. */
export const fogSunUniform = { value: fogSunP };

// ---------------------------------------------------------------------------------------------
// Noise atlas sampling.  uNoiseA: R broad fbm, G fine fbm, B pores (1 = pit), A marble veins.
// uNoiseN: RG = gradient of fine stone height (grain + pits), BA = gradient of broad height.
// Both tile every 1 unit of texture space and carry mipmaps + anisotropic filtering.
// ---------------------------------------------------------------------------------------------
export const NOISE_PARS = /* glsl */`
uniform sampler2D uNoiseA; uniform sampler2D uNoiseN;
float hash12( vec2 p ){ vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float hash13( vec3 p3 ){ p3 = fract( p3 * 0.1031 ); p3 += dot( p3, p3.zyx + 31.32 ); return fract( ( p3.x + p3.y ) * p3.z ); }
// Triplanar weights with a dead zone: projections under ~2% are dropped, so flat walls and floors
// fetch one projection and curved surfaces two (the branches are coherent per surface).
vec3 triW( vec3 n, float k ){ vec3 w = pow( abs( n ), vec3( k ) ); w /= ( w.x + w.y + w.z ); w = max( w - 0.02, 0.0 ); return w / ( w.x + w.y + w.z ); }
// triplanar fetch; aniso scales the horizontal texture axis of the two vertical projections.
// Gradients are taken from the un-branched coordinates so mip selection stays correct.
vec4 triA( vec3 p, vec3 w, float aniso ){
  vec4 r = vec4( 0.0 );
  vec2 ux = vec2( p.z * aniso, p.y ), uy = p.xz, uz = vec2( p.x * aniso, p.y );
  vec2 dxx = dFdx( ux ), dyx = dFdy( ux ), dxy = dFdx( uy ), dyy = dFdy( uy ), dxz = dFdx( uz ), dyz = dFdy( uz );
  if ( w.x > 0.0 ) r += textureGrad( uNoiseA, ux, dxx, dyx ) * w.x;
  if ( w.y > 0.0 ) r += textureGrad( uNoiseA, uy, dxy, dyy ) * w.y;
  if ( w.z > 0.0 ) r += textureGrad( uNoiseA, uz, dxz, dyz ) * w.z;
  return r;
}
// triplanar gradient of the fine (sel=0) or broad (sel=1) height, returned in world space
vec3 triG( vec3 p, vec3 w, float aniso, float sel ){
  vec3 g = vec3( 0.0 );
  vec2 ux = vec2( p.z * aniso, p.y ), uy = p.xz, uz = vec2( p.x * aniso, p.y );
  vec2 dxx = dFdx( ux ), dyx = dFdy( ux ), dxy = dFdx( uy ), dyy = dFdy( uy ), dxz = dFdx( uz ), dyz = dFdy( uz );
  if ( w.x > 0.0 ) { vec4 t = textureGrad( uNoiseN, ux, dxx, dyx ) * 2.0 - 1.0; vec2 a = mix( t.rg, t.ba, sel ); g += vec3( 0.0, a.y, a.x * aniso ) * w.x; }
  if ( w.y > 0.0 ) { vec4 t = textureGrad( uNoiseN, uy, dxy, dyy ) * 2.0 - 1.0; vec2 a = mix( t.rg, t.ba, sel ); g += vec3( a.x, 0.0, a.y ) * w.y; }
  if ( w.z > 0.0 ) { vec4 t = textureGrad( uNoiseN, uz, dxz, dyz ) * 2.0 - 1.0; vec2 a = mix( t.rg, t.ba, sel ); g += vec3( a.x * aniso, a.y, 0.0 ) * w.z; }
  return g;
}
vec3 perturbW( vec3 nW, vec3 g, float s ){ return normalize( nW - s * ( g - nW * dot( g, nW ) ) ); }
`;
