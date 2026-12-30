// Thoth's building kit: papyrus columns painted from foot to flower, walls that lean, hollow cornices, ceilings of five-pointed stars, rolls on their shelves.
// Learned from the temples of the Nile; no monument is copied and no sign that could be read is drawn.
import { THREE } from '../common.js';
import { MeshBuilder, mulberry32, prep, merge, place, fixWinding, box, cyl, lathe, Profile, TAU } from '../../../core/geo.js';
export { MeshBuilder, mulberry32, prep, merge, place, fixWinding, box, cyl, lathe, Profile, TAU };

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function dressed(S, name, opts, tag, code, { pars = '', uniforms = {}, base = null, kind = tag } = {}) {
  const from = base || S.get(name, opts), first = from.onBeforeCompile, m = from.clone(), k = from.customProgramCacheKey(); m.name = tag; m.defines = { ...from.defines };
  m.onBeforeCompile = (sh, r) => { first.call(from, sh, r); Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', pars + '\nvoid main() {').replace('#include <lights_physical_fragment>', `{ vec3 wN = inverseTransformDirection( normal, viewMatrix ); ${code} }\n#include <lights_physical_fragment>`); };
  m.customProgramCacheKey = () => kind + '|' + k; return m;
}

export const cedar = (S, color = 0x5a2f17) => dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, color, roughness: 0.42 }, 'cedar-' + color, /* glsl */`
    vec4 a = texture( uNoiseA, vec2( vWPos.x + vWPos.z, vWPos.y * 0.16 ) * 1.7 ), b = texture( uNoiseA, vec2( vWPos.y * 0.9, ( vWPos.x - vWPos.z ) * 0.12 ) * 1.3 ); float g = mix( a.g, b.g, 0.5 );
    diffuseColor.rgb = uCedar * mix( 0.5, 1.6, g ); roughnessFactor = 0.36 + 0.2 * g; s.f0 = 0.04; s.film = vec3( 1.0 );`, { pars: 'uniform vec3 uCedar;', uniforms: { uCedar: { value: new THREE.Vector3(...new THREE.Color(color).toArray().map(x => +x.toFixed(4))) } }, kind: 'cedar' });

export function starGeometry(points = 8, inner = 0.42, depth = 0.10) { const sh = new THREE.Shape(); for (let k = 0; k <= points * 2; k++) { const a = k / points * Math.PI, r = k % 2 ? inner : 1; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(1, 0); } return prep(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.10, bevelSegments: 1 })); }

export function cushion(w = 0.7, h = 0.24, d = 0.5, seed = 1) {
  const g = prep(new THREE.SphereGeometry(1, 40, 28)), p = g.attributes.position, r = mulberry32(seed), ph = r() * 6; const sg = (x, k) => Math.sign(x) * Math.pow(Math.abs(x), k);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), X = sg(x, 0.62), Z = sg(z, 0.62), c = Math.abs(X * Z), edge = Math.pow(Math.max(Math.abs(X), Math.abs(Z)), 6); const cr = 0.035 * Math.sin(X * 9 + ph) * edge + 0.03 * Math.sin(Z * 8 + ph * 2) * edge; p.setXYZ(i, X * w / 2 * (1 + 0.10 * c), y * h / 2 * (1 - 0.55 * edge) * (1 + cr * 6), Z * d / 2 * (1 + 0.10 * c)); }
  g.computeVertexNormals(); return g;
}

export function giveLocal(m) { const b = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { b(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLan = position;'); }; return m; }

/** The open papyrus: H metres to the top of its block, D across its body. */
export function openColumn(H = 19, D = 3.2, segs = 48) {
  const R = D / 2, cap = H * 0.755, rim = H * 0.945, p = [[R * 1.32, 0, 0.4, true], [R * 1.36, 0.10, 0, true], [R * 1.36, 0.42, 0, false], [R * 1.28, 0.56, 0, true], [R * 0.84, 0.57, 0.5, true]];
  for (let i = 1; i <= 7; i++) { const t = i / 7; p.push([R * (0.84 + 0.17 * Math.sin(t * Math.PI / 2)), 0.57 + t * H * 0.055, 0, false]); }
  for (let i = 1; i <= 8; i++) { const t = i / 8; p.push([R * (1.01 - 0.17 * t), 0.57 + H * 0.055 + t * (cap - 0.57 - H * 0.055), 0, i === 8]); }
  for (let i = 0; i < 5; i++) { const y = cap + i * H * 0.006; p.push([R * 0.875, y + 0.02, 0, true], [R * 0.875, y + H * 0.0048, 0, true], [R * 0.845, y + H * 0.0052, 0.3, true]); }
  const c0 = cap + 5 * H * 0.006; for (let i = 1; i <= 14; i++) { const t = i / 14; p.push([R * (0.845 + 0.10 * Math.sin(t * Math.PI * 0.5) + 0.98 * Math.pow(t, 3.2)), lerp(c0, rim, Math.pow(t, 0.92)), 0.15 * t, i === 14]); }
  p.push([R * 1.90, rim + 0.10, 0, true], [R * 0.72, rim + 0.16, 0.4, true]);
  return merge([lathe(p, segs), place(box(R * 1.36, H - rim - 0.1, R * 1.36), [0, rim + 0.1, 0])]);
}
/** The closed bud: for the forest at the sides. */
export function budColumn(H = 13, D = 2.2, segs = 28) {
  const R = D / 2, cap = H * 0.76, top = H * 0.945, p = [[R * 1.30, 0, 0.4, true], [R * 1.33, 0.10, 0, true], [R * 1.33, 0.32, 0, false], [R * 1.25, 0.42, 0, true], [R * 0.86, 0.43, 0.5, true]];
  for (let i = 1; i <= 5; i++) { const t = i / 5; p.push([R * (0.86 + 0.15 * Math.sin(t * Math.PI / 2)), 0.43 + t * H * 0.055, 0, false]); }
  p.push([R * 0.93, H * 0.42, 0, false], [R * 0.84, cap, 0, true]); for (let i = 0; i < 5; i++) { const y = cap + i * H * 0.006; p.push([R * 0.875, y + 0.01, 0, true], [R * 0.875, y + H * 0.0048, 0, true], [R * 0.84, y + H * 0.0052, 0.3, true]); }
  const c0 = cap + 5 * H * 0.006; for (let i = 1; i <= 9; i++) { const t = i / 9; p.push([R * (0.84 + 0.22 * Math.sin(Math.min(1, t * 2.6) * Math.PI / 2) - 0.34 * smooth(0.25, 1, t)), lerp(c0, top, t), 0, i === 9]); } p.push([R * 0.4, top + 0.01, 0.4, true]);
  return merge([lathe(p, segs), place(box(R * 1.5, H - top, R * 1.5), [0, top, 0])]);
}
export const PAINT_GLSL = /* glsl */`
  // pigments ground from stone: blue, green, red ochre, yellow, white
  vec3 pig( float k ){ k = mod( k, 5.0 ); return k < 0.5 ? vec3( 0.016, 0.085, 0.42 ) : k < 1.5 ? vec3( 0.52, 0.10, 0.040 ) : k < 2.5 ? vec3( 0.030, 0.30, 0.22 ) : k < 3.5 ? vec3( 0.78, 0.46, 0.12 ) : vec3( 0.74, 0.68, 0.56 ); }
  float lineAt( float d, float w, float px ){ return ( 1.0 - smoothstep( w, w + px, abs( d ) ) ) * min( 1.0, w * 2.2 / px + 0.1 ); }
  // one lotus, standing in x -0.5..0.5, y 0..1: five pointed petals; returns the petal's number, or -1, and the distance to its edge
  float lotus( vec2 p, out float edge ){ edge = 1.0; float hit = -1.0; for ( float i = 0.0; i < 5.0; i++ ) { float k = i < 0.5 ? -2.0 : i < 1.5 ? 2.0 : i < 2.5 ? -1.0 : i < 3.5 ? 1.0 : 0.0; float a = k * 0.40; vec2 q = vec2( cos( a ) * p.x - sin( a ) * p.y, sin( a ) * p.x + cos( a ) * p.y ); float L = 0.94 - abs( k ) * 0.10, t = q.y / L, w = t > 0.0 && t < 1.0 ? 0.17 * sin( 3.14159 * pow( t, 0.62 ) ) * ( 1.0 - 0.35 * t ) + 0.012 : 0.0, d = w - abs( q.x ); if ( t > 0.0 && t < 1.0 && d > 0.0 ) { hit = abs( k ); edge = d; } } return hit; }
  // a frieze of lotus and bud between two lines, h high; x runs along, y from its foot
  vec3 frieze( vec2 p, float h, vec3 ground, float px, inout float ink ){ float w = h * 0.86; float i = floor( p.x / w ); vec2 c = vec2( fract( p.x / w ) - 0.5, p.y / h ); float e, k = lotus( vec2( c.x * 0.92, ( c.y - 0.10 ) / 0.86 ), e ); vec3 o = ground; if ( k >= 0.0 ) { o = k < 0.5 ? pig( 1.0 ) : k < 1.5 ? pig( 0.0 ) : pig( 2.0 ); float g = 1.0 - smoothstep( 0.012, 0.012 + px / h, e ); ink = max( ink, g ); }
    vec2 s = vec2( abs( fract( p.x / w + 0.5 ) - 0.5 ), c.y ); float r = length( ( s - vec2( 0.0, 0.42 ) ) * vec2( 3.0, 1.2 ) ); if ( r < 0.26 ) o = pig( 3.0 ); float st = lineAt( s.x, 0.012, px / w ) * step( s.y, 0.35 ); o = mix( o, pig( 2.0 ), st ); ink = max( ink, lineAt( length( vec2( c.x, c.y + 0.32 ) ) - 0.56, 0.010, px / h ) * step( c.y, 0.22 ) ); return o; }
`;
const PAPYRUS = /* glsl */`
  float a = atan( vLan.z, vLan.x ) / 6.2831853 + 0.5, R = length( vLan.xz ), y = vLan.y, t = y / uCH.x, u = a * 6.2831853 * uCH.y * 0.5; float px = length( vec2( dFdx( vLan.y ), dFdy( vLan.y ) ) ) + length( fwidth( vLan.xz ) ) * 0.35 + 1e-4, ink = 0.0; vec3 c = vec3( 0.56, 0.46, 0.32 ) * ( 0.85 + 0.3 * texture( uNoiseA, vec2( a * 3.0, y * 0.11 ) ).r ); float N = uCH.z, painted = 1.0;
  if ( t < 0.125 && y > uCH.w ) { // sheaths of leaves at the foot, one in another
    float f = abs( fract( a * N ) - 0.5 ) * 2.0, h = ( y - uCH.w ) / ( 0.125 * uCH.x - uCH.w ), k = pow( f, 1.7 ) * 0.92 + h; float g = abs( fract( a * N + 0.5 ) - 0.5 ) * 2.0, k2 = pow( g, 1.7 ) * 0.92 + h;
    if ( k < 1.0 ) { float s = floor( ( 1.0 - k ) * 5.0 ); c = pig( s < 0.5 ? 3.0 : s < 1.5 ? 0.0 : s < 2.5 ? 4.0 : s < 3.5 ? 2.0 : 0.0 ); ink = lineAt( fract( ( 1.0 - k ) * 5.0 ) - 0.02, 0.05, px * 8.0 / ( 0.1 * uCH.x ) ); } else if ( k2 < 1.0 ) c = pig( 2.0 ) * 0.8; }
  else if ( t > 0.30 && t < 0.375 ) { float h = 0.075 * uCH.x; c = frieze( vec2( u, y - 0.30 * uCH.x ), h, pig( 4.0 ), px, ink ); }
  else if ( t > 0.52 && t < 0.755 ) { float b = ( t - 0.52 ) / 0.235 * 9.0, i = floor( b ); if ( i < 1.0 || i == 4.0 || i == 8.0 ) { c = pig( i < 1.0 ? 3.0 : i == 4.0 ? 4.0 : 0.0 ); } else if ( i < 4.0 ) c = i == 1.0 ? pig( 0.0 ) : i == 2.0 ? pig( 4.0 ) : pig( 1.0 ); else { c = i == 5.0 ? pig( 2.0 ) : i == 6.0 ? pig( 3.0 ) : pig( 1.0 ); } if ( i == 2.0 || i == 7.0 ) { float d = abs( fract( u / ( 0.026 * uCH.x ) ) - 0.5 ) + abs( fract( b ) - 0.5 ); if ( d < 0.42 ) c = pig( 0.0 ); if ( d < 0.2 ) c = pig( 3.0 ); } ink = lineAt( abs( fract( b + 0.5 ) - 0.5 ) , 0.045, px * 9.0 / ( 0.235 * uCH.x ) ); }
  else if ( t > 0.755 && t < 0.787 ) { c = vec3( 0.86, 0.55, 0.16 ); ink = 1.0; }
  else if ( t >= 0.787 && t < 0.95 ) { float h = ( t - 0.787 ) / 0.16, f = abs( fract( a * N ) - 0.5 ) * 2.0, g = abs( fract( a * N * 2.0 ) - 0.5 ) * 2.0, k = f * 0.75 + h * 0.78, k2 = pow( g, 1.5 ) * 0.8 + h * 1.5;
    if ( k2 < 1.0 ) { float s = floor( ( 1.0 - k2 ) * 4.0 ); c = s < 0.5 ? pig( 3.0 ) : s < 1.5 ? pig( 1.0 ) : s < 2.5 ? pig( 4.0 ) : pig( 0.0 ); ink = lineAt( fract( ( 1.0 - k2 ) * 4.0 ), 0.06, px * 3.0 ); } else { float s = floor( clamp( 1.0 - k, 0.0, 0.999 ) * 7.0 ); c = k < 1.0 ? ( mod( s, 2.0 ) < 0.5 ? pig( 0.0 ) : pig( 2.0 ) ) : pig( 0.0 ) * 0.7; ink = lineAt( fract( clamp( 1.0 - k, 0.0, 0.999 ) * 7.0 ), 0.06, px * 4.0 ); if ( h > 0.94 ) { c = vec3( 0.86, 0.55, 0.16 ); ink = 1.0; } } }
  else { painted = 0.0; float rib = abs( fract( a * N ) - 0.5 ); ink = lineAt( rib - 0.5, 0.012, px * N / ( 6.28 * R ) ) * 0.0; if ( t > 0.125 && t < 0.52 ) { float g = abs( fract( a * N ) - 0.5 ) * 6.2831853 * R / N; float st = lineAt( g, 0.018, px ); c = mix( c, pig( 3.0 ) * 0.8, st * 0.8 ); if ( t < 0.133 || t > 0.288 && t < 0.30 || t > 0.375 && t < 0.385 || t > 0.508 ) { c = pig( 0.0 ); } } }
  float wear = smoothstep( 0.62, 0.82, texture( uNoiseA, vec2( a * 2.0, y * 0.09 ) ).r * 0.6 + texture( uNoiseA, vec2( a * 9.0, y * 0.5 ) ).g * 0.4 ); c = mix( c, vec3( 0.50, 0.42, 0.31 ), wear * 0.55 * painted );
  diffuseColor.rgb = mix( c, vec3( 0.88, 0.56, 0.17 ), ink * ( 1.0 - wear ) ); metalnessFactor = ink * 0.55; roughnessFactor = mix( 0.55, 0.30, ink ); s.f0 = 0.04; s.film = vec3( 1.0 );`;
export function papyrusMaterial(S, H, D, leaves, foot) { return giveLocal(dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.55 }, 'papyrus-' + H, PAPYRUS, { pars: 'varying vec3 vLan; uniform vec4 uCH;\n' + PAINT_GLSL, uniforms: { uCH: { value: new THREE.Vector4(H, D, leaves, foot) } } })); }

/** Painted walls: a dado of reeds, a frieze of lotus, then warm stone in courses with bands above.  `h` is the wall's height. */
export const paintedWall = (S, h, { bands = true, color = 0xcbb692, base = 0, more = '', tag = '' } = {}) => dressed(S, 'pearl', { glow: 0, vein: 0.1, lustre: 0, roughness: 0.6, color, ashlar: { course: 0.95, block: 2.3, joint: 0.006, strength: 0.7 } }, 'painted-wall-' + h + bands + color + base + tag, /* glsl */`
    if ( abs( wN.y ) < 0.5 && ${bands ? 'true' : 'false'} ) { float y = vWPos.y - ${base.toFixed(2)}, x = abs( wN.x ) > abs( wN.z ) ? vWPos.z : vWPos.x, px = length( fwidth( vec2( x, y ) ) ) + 1e-4, ink = 0.0, H = ${h.toFixed(2)}; vec3 c = diffuseColor.rgb;
      if ( y < 0.9 ) c = pig( 0.0 ) * 0.5; else if ( y < 2.1 ) c = frieze( vec2( x, y - 0.9 ), 1.2, pig( 4.0 ), px, ink ); else if ( y < 2.45 ) { c = pig( floor( ( y - 2.1 ) / 0.0875 ) + 1.0 ); } else if ( y > H - 2.6 && y < H - 1.2 ) c = frieze( vec2( x, y - H + 2.6 ), 1.4, pig( 4.0 ), px, ink ); else if ( y > H - 3.0 && y < H - 2.6 ) c = pig( floor( ( y - H + 3.0 ) / 0.1 ) + 2.0 ); else if ( y > H - 1.2 ) c = pig( 0.0 );
      ${more}
      diffuseColor.rgb = mix( c, vec3( 0.88, 0.56, 0.17 ), ink ); metalnessFactor = ink * 0.5; }`, { pars: PAINT_GLSL });
/** Beams: a blue ground with gold borders and a row of rosettes. */
export const beamMaterial = S => dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.5 }, 'beam', /* glsl */`
    vec2 q = abs( wN.x ) > 0.5 ? vWPos.zy : abs( wN.z ) > 0.5 ? vWPos.xy : vWPos.zx; float px = length( fwidth( q ) ) + 1e-4; vec3 c = vec3( 0.50, 0.42, 0.30 ); float ink = 0.0;
    if ( abs( wN.y ) < 0.5 ) { float y = fract( ( q.y - 0.0 ) / 1.0 ); float cx = q.x / 0.9, d = length( vec2( ( fract( cx ) - 0.5 ) * 0.9, y - 0.5 ) ), an = atan( y - 0.5, ( fract( cx ) - 0.5 ) * 0.9 ); c = pig( 0.0 ); float ro = 0.24 + 0.05 * cos( an * 8.0 ); if ( d < ro ) c = pig( 4.0 ); if ( d < 0.11 ) c = pig( 1.0 ); ink = max( lineAt( d - ro, 0.012, px ), lineAt( abs( y - 0.5 ) - 0.42, 0.03, px ) ); if ( abs( y - 0.5 ) > 0.46 ) c = pig( 1.0 ); } else c = pig( 0.0 );
    diffuseColor.rgb = mix( c, vec3( 0.88, 0.56, 0.17 ), ink ); metalnessFactor = ink * 0.5;`, { pars: PAINT_GLSL });

/** The painted sun of the pylons, r wide, at |x| = cx, cy over the foot: for `more` of paintedWall. */
export const sunOnWall = (cx, cy, r) => `{ vec2 q = vec2( abs( x ) - ${cx.toFixed(2)}, y - ${cy.toFixed(2)} ); float d = length( q ), a = atan( q.y, q.x ) / 6.2831853 * 24.0, f = abs( fract( a ) - 0.5 ) * 2.0, R = ${r.toFixed(2)}, E = R * ( 1.0 - 0.16 * f ); if ( d < R * 0.32 ) { c = vec3( 0.88, 0.56, 0.17 ); ink = 1.0; } else if ( d < E ) { c = mod( floor( a ), 2.0 ) < 0.5 ? pig( 0.0 ) : pig( 1.0 ); ink = max( lineAt( f - 0.97, 0.03, px ), lineAt( d - E, 0.05, px ) ); } if ( d < R ) ink = max( ink, lineAt( d - R * 0.39, 0.05, px ) ); }`;
/** A hollow cornice all round a block, its lower edge at y: h high, leaning out by o.  -> { reeds, stone: the slab that closes it, and the roll under it } */
export function crownOf(x0, x1, z0, z1, y, h = 1.9, o = 1.1) {
  const mb = new MeshBuilder(), M = 8, f = u => [o * Math.pow(u, 2.3), y + 0.3 + h * u], C = a => [[x0 - a, z1 + a], [x1 + a, z1 + a], [x1 + a, z0 - a], [x0 - a, z0 - a]], N = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  for (let i = 0; i < M; i++) { const [a, ya] = f(i / M), [b, yb] = f((i + 1) / M), p = C(a), q = C(b), d = 0.3 * (1 - i / M); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; mb.flat(V(p[k][0], ya, p[k][1]), V(p[n][0], ya, p[n][1]), V(q[n][0], yb, q[n][1]), V(q[k][0], yb, q[k][1]), [d, d, 0, 0], 0, V(N[k][0], -0.4, N[k][1])); } }
  const X = x1 - x0, Z = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, roll = (L, at, r) => place(cyl(0.2, 0.2, L, 10), at, r), g = [place(box(X + 2 * o, 0.42, Z + 2 * o), [mx, y + 0.3 + h, mz]), place(box(X - 0.1, h + 0.3, Z - 0.1), [mx, y, mz])];
  for (const z of [z0, z1]) g.push(roll(X + 0.4, [x1 + 0.2, y + 0.12, z], [0, 0, Math.PI / 2])); for (const x of [x0, x1]) g.push(roll(Z + 0.4, [x, y + 0.12, z0 - 0.2], [Math.PI / 2, 0, 0])); return { reeds: mb.build(), stone: merge(g) };
}
/** Hollow cornice with its roll, along x, w long, from y = 0: h high, leaning out by o. */
export function cornice(w, h = 1.6, o = 0.9, roll = 0.16) { const p = [[0, 0, 0, true]]; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI; p.push([Math.cos(a) * roll * 1.1, roll + Math.sin(a) * roll, 0, i === 0 || i === 8]); } for (let i = 1; i <= 8; i++) { const t = i / 8; p.push([o * Math.pow(t, 2.3), roll * 2 + (h * 0.80 - roll * 2) * t, 0.3 * (1 - t), i === 8]); } p.push([o, h, 0, true], [-0.6, h, 0, true]); const mb = lathe ? null : null; return p; }

// ------------------------------------------------------------------ rolls
/** Shelves of rolls: a case along x, `w` long, `h` high, facing +z, its pigeonholes standing on their corners.  -> { frame, laths, rolls: Matrix4[], tones } */
export function rollCase({ w = 5.6, h = 5.4, d = 0.7, cell = 0.66, seed = 1, y0 = 0.6, fat = false }) {      // fat: a quarter as many rolls, each thick enough to lie on its neighbour
  const r = mulberry32(seed), s2 = Math.SQRT1_2, laths = [], rolls = [], tones = [], H = h - y0, clip = (ax, ay, dx, dy) => { let t0 = -1e9, t1 = 1e9; for (const [p, q, lo, hi] of [[ax, dx, 0, w], [ay, dy, 0, H]]) { const a = (lo - p) / q, b = (hi - p) / q; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } return [t0, t1]; };
  const D = cell / s2; for (const s of [1, -1]) for (let k = -20; k < 40; k++) { const ax = k * D, [t0, t1] = clip(ax, 0, s * s2, s2); if (t1 - t0 < 0.15) continue; const g = box(t1 - t0, 0.035, d); laths.push(place(g, [ax + s * s2 * (t0 + t1) / 2 - w / 2, y0 + s2 * (t0 + t1) / 2, -d / 2], [0, 0, s * Math.PI / 4])); }
  // corners of the lattice: lines x - y = k D and x + y = m D meet at ((k + m) D / 2, (m - k) D / 2)
  for (let k = -12; k < 12; k++) for (let m = 0; m < 26; m++) { const x = (k + m) * D / 2, y = (m - k) * D / 2; if (y < -D || y > H || x < -D / 2 || x > w + D / 2) continue; const full = 0.45 + 0.6 * r(); let n = 0; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const q = fat ? 0.064 + 0.006 * r() : 0.034 + 0.007 * r(), st = fat ? 0.137 : 0.079, u = (fat ? 0.092 : 0.060) + i * st, v = (fat ? 0.092 : 0.060) + j * st; if (u > cell - 0.05 || v > cell - 0.05) continue; const X = x + (u - v) * s2, Y = y + (u + v) * s2; if ((i + j) / (fat ? 6 : 14) > full || X < 0.07 || X > w - 0.07 || Y < 0.06 || Y > H - 0.08) continue; const out = 0.05 + 0.16 * r() * r();
    rolls.push(new THREE.Matrix4().compose(V(X - w / 2, y0 + Y, -0.12 - out * 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + (r() - 0.5) * 0.05, (r() - 0.5) * 0.06, 0)), V(q / 0.05, 1, q / 0.05))); tones.push(new THREE.Color([0xe4d2a4, 0xd2b67c, 0xefe4c4, 0xc7a66c, 0xdcc798, 0xb8935c][Math.floor(r() * 6)]).multiplyScalar(0.75 + 0.35 * r())); n++; } }
  const f = [place(box(w + 0.36, y0 - 0.06, d + 0.24, { occBottom: 0.3 }), [0, 0, -d / 2]), place(box(w + 0.20, 0.06, d + 0.12), [0, y0 - 0.06, -d / 2]), place(box(0.16, H, d + 0.06), [-w / 2 - 0.06, y0, -d / 2]), place(box(0.16, H, d + 0.06), [w / 2 + 0.06, y0, -d / 2]), place(box(w + 0.28, 0.12, d + 0.08), [0, h, -d / 2]), place(box(w, H, 0.05), [0, y0, -d])];
  return { frame: merge(f), laths: merge(laths), rolls, tones };
}
export const rollGeometry = (seg = 14) => merge([place(prep(new THREE.CylinderGeometry(0.05, 0.05, 0.5, seg, 1, true)), [0, 0, 0]), place(prep(new THREE.RingGeometry(0.012, 0.05, seg, 1).rotateX(-Math.PI / 2)), [0, 0.247, 0]), place(prep(new THREE.CylinderGeometry(0.011, 0.011, 0.54, 6)), [0, 0, 0])]);
export function rollMaterial(S) { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLan = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { float r = length( vLan.xz ) / 0.05, a = atan( vLan.z, vLan.x ) / 6.2831853; if ( vLan.y > 0.24 && r < 0.99 ) { float f = r * 5.0 + a, px = fwidth( r ) * 5.0; diffuseColor.rgb *= mix( mix( 0.35, 1.0, smoothstep( 0.0, 0.35, abs( fract( f ) - 0.5 ) * 2.0 ) ), 0.72, smoothstep( 0.3, 0.8, px ) ) * ( 0.6 + 0.4 * r ); if ( r < 0.26 ) diffuseColor.rgb = vec3( 0.08, 0.035, 0.015 ); } else if ( abs( vLan.y - 0.06 ) < 0.018 ) diffuseColor.rgb = vec3( 0.36, 0.05, 0.03 ); }`); }; m.customProgramCacheKey = () => 'roll'; return m; }

/** A pylon: two leaning towers with a gate between, on the line z = 0, facing +z.  -> { stone, trimGold, cornice } (three geometries) */
export function pylons({ W = 60, H = 32, D = 8, gate = 9, gh = 16, lean = 0.085 }) {
  const mb = new MeshBuilder(), roll = [], corn = new MeshBuilder();
  const tower = s => { const x0 = s * (gate / 2 + 2.2), x1 = s * W / 2, L = (x, y) => x - Math.sign(x) * 0 , A = y => { const i = x0 + s * y * lean * 0.55, o = x1 - s * y * lean, f = D / 2 - y * lean * 0.6; return [[i, f], [o, f], [o, -f], [i, -f]]; }; const b = A(0), t = A(H);
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4, mx = (b[0][0] + b[1][0]) / 2; for (let j = 0; j < 8; j++) { const y = H * j / 8, y1 = H * (j + 1) / 8, p = A(y), q = A(y1); mb.flat(V(p[k][0], y, p[k][1]), V(p[n][0], y, p[n][1]), V(q[n][0], y1, q[n][1]), V(q[k][0], y1, q[k][1]), [j ? 0 : 0.3, j ? 0 : 0.3, 0, 0], 0, V((p[k][0] + p[n][0]) / 2 - mx, 0.05, (p[k][1] + p[n][1]) / 2)); }
      const a = V(b[k][0], 0, b[k][1]), c = V(t[k][0], H, t[k][1]), g = cyl(0.26, 0.30, a.distanceTo(c), 10); g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), c.clone().sub(a).normalize()), V(1, 1, 1))); roll.push(g); const e = V(t[n][0], H, t[n][1]), h = cyl(0.28, 0.28, c.distanceTo(e), 10); h.applyMatrix4(new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), e.clone().sub(c).normalize()), V(1, 1, 1))); roll.push(h);
      const M = 8, cx = (t[0][0] + t[1][0]) / 2, prof = i => { const u = i / M; return [1.5 * Math.pow(u, 2.3), H + 0.2 + 2.3 * u]; }; const at = (P, o) => [P[0] + Math.sign(P[0] - cx) * o, P[1] + Math.sign(P[1]) * o]; for (let i = 0; i < M; i++) { const [o0, y0] = prof(i), [o1, y1] = prof(i + 1), p0 = at(t[k], o0), p1 = at(t[n], o0), p2 = at(t[n], o1), p3 = at(t[k], o1); corn.flat(V(p0[0], y0, p0[1]), V(p1[0], y0, p1[1]), V(p2[0], y1, p2[1]), V(p3[0], y1, p3[1]), [0.3 * (1 - i / M), 0.3 * (1 - i / M), 0, 0], 0, V((p0[0] + p1[0]) / 2 - cx, -0.4, (p0[1] + p1[1]) / 2)); } const T0 = at(t[k], 1.5), T1 = at(t[n], 1.5); corn.flat(V(T0[0], H + 2.5, T0[1]), V(T1[0], H + 2.5, T1[1]), V(T1[0], H + 2.95, T1[1]), V(T0[0], H + 2.95, T0[1]), [0, 0, 0, 0], 0, V((T0[0] + T1[0]) / 2 - cx, 0, (T0[1] + T1[1]) / 2)); }
    const c = A(H), top = [c[0], c[1], c[2], c[3]].map(p => { const cx = (c[0][0] + c[1][0]) / 2; return V(p[0] + Math.sign(p[0] - cx) * 1.5, H + 2.95, p[1] + Math.sign(p[1]) * 1.5); }); corn.flat(...top, [0, 0, 0, 0], 0, V(0, 1, 0)); };
  tower(1); tower(-1);
  const gw = gate / 2, J = 2.6, gd = D * 0.62; const jamb = [place(box(J, gh, gd * 2), [gw + J / 2, 0, 0]), place(box(J, gh, gd * 2), [-gw - J / 2, 0, 0]), place(box(gate + J * 2, 4.2, gd * 2), [0, gh, 0]), ...[-1, 1].map(s => place(box(2.6, gh + 4.2, D * 0.66), [s * (gw + J + 0.7), 0, 0]))];      // the towers lean away from the gate: solid stone fills the cleft between, set back
  for (const z of [1, -1]) { const M = 8; for (let i = 0; i < M; i++) { const f = u => [1.2 * Math.pow(u, 2.3), gh + 4.4 + 1.9 * u], [o0, y0] = f(i / M), [o1, y1] = f((i + 1) / M), X = gw + J; corn.flat(V(-X - o0, y0, z * (gd + o0)), V(X + o0, y0, z * (gd + o0)), V(X + o1, y1, z * (gd + o1)), V(-X - o1, y1, z * (gd + o1)), [0.2, 0.2, 0, 0], 0, V(0, -0.4, z)); } corn.flat(V(-gw - J - 1.2, gh + 6.3, z * (gd + 1.2)), V(gw + J + 1.2, gh + 6.3, z * (gd + 1.2)), V(gw + J + 1.2, gh + 6.7, z * (gd + 1.2)), V(-gw - J - 1.2, gh + 6.7, z * (gd + 1.2)), [0, 0, 0, 0], 0, V(0, 0, z)); const g = cyl(0.24, 0.24, gate + J * 2, 10); g.rotateZ(Math.PI / 2); g.translate(gw + J, gh + 4.25, z * gd); roll.push(g); }
  return { stone: mb.build(), gate: merge(jamb), roll: merge(roll), cornice: corn.build() };
}
/** The hollow of a cornice, painted with upright reeds. */
export const reedMaterial = (S, w = 0.30, fine = false) => dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.6 }, 'reeds-' + w + fine, /* glsl */`
    float x = ( abs( wN.x ) > abs( wN.z ) ? vWPos.z : vWPos.x ) * ${(0.30 / w).toFixed(3)}, px = fwidth( x ) / 0.30, k = mod( floor( x / 0.30 ), 4.0 ), e = abs( fract( x / 0.30 ) - 0.5 ); vec3 c = k < 0.5 ? pig( 0.0 ) : k < 1.5 ? pig( ${fine ? '3.0' : '4.0'} ) * ${fine ? '0.5' : '1.0'} : k < 2.5 ? pig( ${fine ? '0.0' : '2.0'} ) : pig( 1.0 ) * ${fine ? '0.6' : '1.0'}; diffuseColor.rgb = mix( mix( c, vec3( 0.7, 0.45, 0.14 ), smoothstep( 0.44, 0.46, e ) * ( 1.0 - smoothstep( 0.2, 0.6, px ) ) ), vec3( 0.32, 0.26, 0.18 ), smoothstep( 0.3, 0.9, px ) );`, { pars: PAINT_GLSL });
