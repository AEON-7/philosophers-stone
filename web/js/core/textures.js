// Procedural texture bake: renders tileable noise fields into render targets once at start-up.
// No asset files.  Everything here is periodic (tiles every 1 texture unit).
import { THREE } from './engine.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

// periodic gradient noise + worley, all with an integer period P so the result tiles.
const NOISE_LIB = /* glsl */`
vec2 hash22( vec2 p ){ vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.xx + p3.yz ) * p3.zy ); }
float pnoise( vec2 p, float P ){
  vec2 i = floor( p ), f = fract( p );
  vec2 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  vec2 a = mod( i, P ), b = mod( i + vec2( 1.0, 0.0 ), P ), c = mod( i + vec2( 0.0, 1.0 ), P ), d = mod( i + 1.0, P );
  float va = dot( hash22( a ) * 2.0 - 1.0, f ), vb = dot( hash22( b ) * 2.0 - 1.0, f - vec2( 1.0, 0.0 ) );
  float vc = dot( hash22( c ) * 2.0 - 1.0, f - vec2( 0.0, 1.0 ) ), vd = dot( hash22( d ) * 2.0 - 1.0, f - 1.0 );
  return mix( mix( va, vb, u.x ), mix( vc, vd, u.x ), u.y ) * 1.4 + 0.5;
}
float fbm( vec2 uv, float P, int oct ){
  float s = 0.0, a = 0.5, n = 0.0;
  for ( int i = 0; i < 7; i++ ){ if ( i >= oct ) break; s += a * pnoise( uv * P, P ); n += a; a *= 0.5; P *= 2.0; uv = uv; }
  return s / n;
}
// worley F1 with per-cell radius; returns (dist, cellRand)
vec2 worley( vec2 p, float P ){
  vec2 i = floor( p ), f = fract( p ); float best = 9.0, id = 0.0;
  for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ){
    vec2 g = vec2( float( x ), float( y ) ); vec2 h = hash22( mod( i + g, P ) );
    float d = length( g + h - f ); if ( d < best ){ best = d; id = h.x; }
  }
  return vec2( best, id );
}
`;

const BAKE_A = /* glsl */`
precision highp float; varying vec2 vUv;
${NOISE_LIB}
void main(){
  vec2 uv = vUv;
  float broad = fbm( uv, 4.0, 6 );
  float fine = fbm( uv + 0.37, 16.0, 4 );
  // pores: sparse pits of varied size, some clustered; two scales
  vec2 w1 = worley( uv * 28.0, 28.0 ), w2 = worley( uv * 64.0 + 3.1, 64.0 );
  float r1 = mix( 0.04, 0.2, pow( hash22( vec2( w1.y * 91.0, 7.0 ) ).x, 2.0 ) ) * step( 0.55, w1.y );
  float r2 = mix( 0.05, 0.18, w2.y ) * step( 0.62, w2.y );
  float clump = smoothstep( 0.45, 0.7, fbm( uv + 1.7, 8.0, 3 ) );
  float pore = max( 1.0 - smoothstep( r1 * 0.55, r1, w1.x ), ( 1.0 - smoothstep( r2 * 0.5, r2, w2.x ) ) * ( 0.4 + 0.6 * clump ) );
  // veins: domain-warped ridges, thin and branching
  vec2 q = vec2( fbm( uv + 5.2, 3.0, 5 ), fbm( uv + 1.3, 3.0, 5 ) );
  float v = fbm( uv + q * 0.45, 2.0, 6 );
  float vein = 1.0 - smoothstep( 0.0, 0.035, abs( v - 0.5 ) );
  float v2 = fbm( uv * 1.0 + q * 0.8 + 9.0, 5.0, 5 );
  vein = max( vein, 0.45 * ( 1.0 - smoothstep( 0.0, 0.02, abs( v2 - 0.5 ) ) ) );
  gl_FragColor = vec4( broad, fine, pore, vein );
}`;

const BAKE_N = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform float uTexel;
float hFine( vec2 uv ){ vec4 a = texture2D( tA, uv ); return a.g * 0.6 - a.b * 0.9 + a.r * 0.15; }
float hBroad( vec2 uv ){ vec4 a = texture2D( tA, uv ); return a.r * 0.7 + a.g * 0.3; }
void main(){
  vec2 e = vec2( uTexel, 0.0 );
  vec2 gF = vec2( hFine( vUv + e.xy ) - hFine( vUv - e.xy ), hFine( vUv + e.yx ) - hFine( vUv - e.yx ) ) * 6.0;
  vec2 gB = vec2( hBroad( vUv + e.xy * 2.0 ) - hBroad( vUv - e.xy * 2.0 ), hBroad( vUv + e.yx * 2.0 ) - hBroad( vUv - e.yx * 2.0 ) ) * 6.0;
  gl_FragColor = vec4( clamp( gF * 0.5 + 0.5, 0.0, 1.0 ), clamp( gB * 0.5 + 0.5, 0.0, 1.0 ) );
}`;

function rt(size, renderer) {
  const t = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false,
  });
  t.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.texture.userData.shared = true;
  return t;
}

function quadPass(renderer, material, target) {
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const cam = new THREE.Camera();
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, cam);
  renderer.setRenderTarget(prev);
  mesh.geometry.dispose(); material.dispose();
}

/** Bake the shared noise atlas.  Returns { A, N } textures (call once per engine). */
export function bakeNoise(renderer, size = 512) {
  const A = rt(size, renderer), N = rt(size, renderer);
  quadPass(renderer, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BAKE_A, depthTest: false, depthWrite: false }), A);
  quadPass(renderer, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BAKE_N, uniforms: { tA: { value: A.texture }, uTexel: { value: 1 / size } }, depthTest: false, depthWrite: false }), N);
  return { A: A.texture, N: N.texture, targets: [A, N] };
}

/** Soft round sprite (for motes, embers, glows). */
export function softDisc(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1;
    const r = Math.sqrt(dx * dx + dy * dy);
    const a = Math.max(0, 1 - r); const v = Math.round(255 * a * a * (3 - 2 * a));
    const i = (y * size + x) * 4; data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = v;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.userData.shared = true;
  return t;
}
