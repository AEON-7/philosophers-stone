// WHAT THE GUEST WING IS MADE OF: walls and floors in the hues of each suite, leaves and blossom, the plate beside a door, falling water, a tent, small things.
// Court and suites take their stones from here, so that four worlds stay one house.
import { THREE, createField, own } from '../common.js';
import { V, lerp, clamp, TAU, MeshBuilder, mulberry32, prep, merge, place, box, cyl, lathe, Profile, dressed, archLine, cloth, TILE } from '../palace-parts.js';
import { M, scatter } from './tools.js';

/** A hue (sRGB) as the shader wants it. */
export const rgb = (hex, k = 1) => `vec3( ${new THREE.Color(hex).toArray().map(x => (x * k).toFixed(4)).join(', ')} )`;
const f2 = x => x.toFixed(3);

// ------------------------------------------------------------------ patterns
export const PATTERNS = TILE + /* glsl */`
  // fish scales, a cell wide: distance to the edge, and which scale
  float scales( vec2 q, out vec2 id ){ float k = floor( q.y * 2.0 ), o = mod( k, 2.0 ) * 0.5, i = floor( q.x - o ); vec2 d = vec2( q.x - o - i - 0.5, q.y - k * 0.5 ); float e = length( d ) - 0.5; if ( e < 0.0 ) id = vec2( i + o, k ); else { k += 1.0; o = mod( k, 2.0 ) * 0.5; id = vec2( floor( q.x - o ) + o, k ); } return abs( e ); }
  // great leaves standing side by side, each row between those of the row below: midrib, side veins, a hem
  float leafOf( vec2 d, out float edge ){ float y = clamp( d.y + 0.5, 0.0, 1.0 ), w = 0.50 * pow( max( 0.0, sin( 3.14159 * pow( y, 0.80 ) ) ), 0.85 ); edge = w - abs( d.x ); float v = abs( fract( ( d.y - abs( d.x ) * 0.85 ) * 8.0 ) - 0.5 ) * 2.0; return smoothstep( 0.0, 0.035, edge ) * ( 0.50 + 0.28 * smoothstep( 0.0, 0.75, v ) + 0.22 * smoothstep( 0.0, 0.16, edge ) ) * ( 0.45 + 0.55 * smoothstep( 0.0, 0.035, abs( d.x ) ) ); }
  float leafy( vec2 q ){ vec2 c = vec2( q.x * 1.25, q.y * 0.62 ); float e, k = floor( c.y * 2.0 ), h = 0.0; for ( int i = 0; i < 2; i++ ) { float r = k + float( i ) - 1.0, o = mod( r, 2.0 ) * 0.5; vec2 d = vec2( fract( c.x - o ) - 0.5, c.y - r * 0.5 - 0.5 ); float l = leafOf( d, e ); h = e > 0.0 ? l : h; } return h; }
  // the wind's hand in sand
  float ripples( vec2 q ){ float y = q.y + 0.16 * sin( q.x * 2.1 ) + 0.07 * sin( q.x * 5.3 + q.y * 1.3 ), t = fract( y * 3.0 ), k = 0.45 + 0.55 * smoothstep( 0.3, 0.7, 0.5 + 0.5 * sin( q.x * 0.9 + q.y * 1.7 ) ); return 0.5 + ( smoothstep( 0.0, 0.70, t ) * smoothstep( 1.0, 0.70, t ) - 0.5 ) * k; }
  float starnet( vec2 q ){ float id, d = zel( q, id ); return 1.0 - smoothstep( 0.008, 0.030, d ); }
  // cut tile in any five hues: 0 heart, 1 star, 2 kite, 3 small heart, 4 small arms
  void tile5( vec2 q, float w, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, vec3 line, inout vec3 col, inout float rough, inout float metal ){
    float id, k = zel( q, id ), px = max( length( fwidth( q ) ), 1e-5 ), lod = smoothstep( 0.18, 0.5, px ), t = hsh( floor( q ) + id * 7.1 ), u = hsh( floor( q * 7.0 ) + id ); vec3 h = id < 0.5 ? a : id < 1.5 ? b : id < 2.5 ? c : id < 3.5 ? d : e;
    h *= 0.80 + 0.30 * t + 0.10 * u; float ln = ( 1.0 - smoothstep( w, w + px, k ) ) * min( 1.0, w * 2.5 / px + 0.25 ); h = mix( h, ( b + c + c ) * 0.30, lod ); col = mix( h, line, ln * ( 1.0 - lod * 0.5 ) ); rough = mix( 0.22 + 0.10 * u, 0.42, ln ); metal = ln * 0.45; }
  void scale5( vec2 q, vec3 a, vec3 b, vec3 line, inout vec3 col, inout float rough, inout float metal ){ vec2 id; float k = scales( q, id ), px = max( length( fwidth( q ) ), 1e-5 ), t = hsh( id ), ln = ( 1.0 - smoothstep( 0.022, 0.022 + px, k ) ) * min( 1.0, 0.05 / px + 0.2 ); col = mix( mix( a, b, t * t ) * ( 0.75 + 0.5 * hsh( id + 3.3 ) ), line, ln * 0.85 ); rough = 0.10 + 0.10 * t; metal = ln * 0.5; }
`;
/** Carving, read three times for its slope: fn( vec2 ) is the height, `front` and `back` its two hues; `lit`: light that stands behind the holes. */
export const carved = ({ fn = 'gebs', cell = 0.62, depth = 0.085, front = 'vec3( 0.93, 0.86, 0.75 )', back = 'vec3( 0.22, 0.20, 0.18 )', rough = 0.6, metal = 0 }) => /* glsl */`{
      float cs = ${f2(cell)}, pq = px / cs, e1 = max( 0.012, pq * 0.7 ), keep = 1.0 - smoothstep( 0.05, 0.16, pq ); vec2 g = q / cs; float h = ${fn}( g ), hx = ${fn}( g + vec2( e1, 0.0 ) ), hy = ${fn}( g + vec2( 0.0, e1 ) );
      vec3 n = normalize( wN - ( T * ( hx - h ) + vec3( 0.0, hy - h, 0.0 ) ) / e1 * ${f2(depth)} * keep ); normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz );
      float hh = smoothstep( 0.0, 0.9, h ); c = mix( ( ${front} ) * 0.45 + ( ${back} ) * 0.55, mix( ${back}, ${front}, hh ), keep ) * ( 0.80 + 0.25 * base ); s.cav = max( s.cav, ( 1.0 - h ) * 0.45 * keep ); r = ${f2(rough)}; m = ${metal ? `${f2(metal)} * hh` : '0.0'}; }`;

/** A wall in a suite's own hues.  dado, field, frieze: glsl that sets c (colour), r (roughness), m (metal), em (own light) from q (metres along the wall and up); px is the width of a pixel in metres. */
export function wallOf(S, tag, { top = 6.4, rise = 1.5, dado, field, frieze = dado, line = 0xcf9a45, skirt = 0x0a1236, bands = 0.36 }) {
  return dressed(S, 'pearl', { glow: 0, vein: 0.2, lustre: 0.1, roughness: 0.55 }, 'guest-wall-' + tag, /* glsl */`
    float side = step( abs( wN.z ), abs( wN.x ) ); vec2 q = vec2( mix( vWPos.x, vWPos.z, side ), vWPos.y ); vec3 T = side > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
    if ( abs( wN.y ) < 0.6 ) { float y = q.y, px = max( length( fwidth( q ) ), 1e-4 ), r = 0.5, m = 0.0, base = dot( diffuseColor.rgb, vec3( 0.333 ) ); vec3 c = diffuseColor.rgb, em = vec3( 0.0 );
      if ( y < 0.16 ) { c = ${rgb(skirt)}; r = 0.18; } else if ( y < ${f2(rise)} ) { q.y -= 0.16; ${dado} }
      else if ( y < ${f2(rise + 0.10)} || ( y > ${f2(top - bands - 0.14)} && y < ${f2(top - bands - 0.06)} ) || y > ${f2(top - 0.06)} ) { c = ${rgb(line)}; m = 0.5; r = 0.55; }
      else if ( y > ${f2(top - bands - 0.14)} ) { q.y -= ${f2(top - bands - 0.06)}; ${frieze} } else { ${field} }
      diffuseColor.rgb = c; roughnessFactor = r; metalnessFactor = m; totalEmissiveRadiance += em; s.f0 = 0.04; s.film = vec3( 1.0 ); }`, { pars: PATTERNS });
}
/** A floor: `code` sets c, r, m, em from p = vWPos.xz; px as above. */
export function floorOf(S, tag, { code, color = 0xd8cfc4, slab = { w: 1.4, d: 1.4, joint: 0.4 }, roughness = 0.3, mirror = false, vein = 0.5 }) {
  return dressed(S, mirror ? 'pearlfloor' : 'pearl', { glow: 0, vein, lustre: 0, roughness, color, mirror, slab }, 'guest-floor-' + tag, /* glsl */`
    { vec2 p = vWPos.xz; float px = max( length( fwidth( p ) ), 1e-4 ), r = roughnessFactor, m = 0.0; vec3 c = diffuseColor.rgb, em = vec3( 0.0 ); ${code} diffuseColor.rgb = c; roughnessFactor = r; metalnessFactor = m; totalEmissiveRadiance += em; }`, { pars: PATTERNS });
}
/** Woven wool: stripes of lozenges in four hues.  at, half: where it lies; long: which way the stripes run (0 x, 1 z). */
export const rugOf = (S, tag, at, half, h = [0x6a1f1c, 0xd8a24a, 0xe8d8bc, 0x1f2a55]) => dressed(S, 'cloth', { color: 0xffffff, roughness: 0.92 }, 'guest-rug-' + tag, /* glsl */`
    { vec2 p = vWPos.xz - vec2( ${f2(at[0])}, ${f2(at[1])} ), e = vec2( ${f2(half[0])}, ${f2(half[1])} ) - abs( p ); float b = min( e.x, e.y ), px = length( fwidth( p ) ); vec2 g = ${half[0] > half[1] ? 'p.xy' : 'p.yx'} / 0.46; float row = floor( g.x ), u = abs( fract( g.x ) - 0.5 ) * 2.0, v = abs( fract( g.y * 1.0 + 0.5 * mod( row, 2.0 ) ) - 0.5 ) * 2.0, d = u + v, st = max( abs( u * 1.4 ), v ); float w = px * 5.0;
      vec3 A = ${rgb(h[0])}, B = ${rgb(h[1])}, C = ${rgb(h[2])}, D = ${rgb(h[3])}, c = mix( mod( row, 3.0 ) < 1.5 ? A : D, B, smoothstep( 0.86 + w, 0.86, d ) ); c = mix( c, A, smoothstep( 0.62 + w, 0.62, d ) ); c = mix( c, C, smoothstep( 0.34 + w, 0.34, d ) ); c = mix( c, D, smoothstep( 0.14 + w, 0.14, d ) );
      if ( b < 0.34 ) { float t = ( e.x < e.y ? p.y : p.x ) * 5.5, z = abs( fract( t ) - 0.5 ) * 2.0; c = mix( D, C, smoothstep( -0.1, 0.1, z - b / 0.34 * 1.2 + 0.1 ) ); } if ( abs( b - 0.36 ) < 0.018 || b < 0.03 ) c = B;
      diffuseColor.rgb = c * ( 0.72 + 0.45 * texture( uNoiseA, vWPos.xz * 3.1 ).g ) * ( 0.90 + 0.10 * sin( ( e.x < e.y ? p.x : p.y ) * 190.0 ) * ( 1.0 - smoothstep( 0.004, 0.012, px ) ) ); }`);

/** The light behind a pierced screen: a sheet that glows through eight-pointed stars. */
export const screenOf = (S, { color = 0xffa24a, k = 1.3, wood = 0x4a2814, cell = 0.36, tag = 'amber' } = {}) => dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, roughness: 0.6, color: wood }, 'guest-screen-' + tag, /* glsl */`
    float side = step( abs( wN.z ), abs( wN.x ) ); vec2 q = vec2( mix( vWPos.x, vWPos.z, side ), vWPos.y ) / ${f2(cell)}; float id, d = zel( q, id ), px = max( length( fwidth( q ) ), 1e-4 ), hole = mix( smoothstep( 0.050 - px * 0.5, 0.050 + px * 0.5, d ), 0.62, smoothstep( 0.25, 0.8, px ) ); vec3 v = normalize( cameraPosition - vWPos ); float face = abs( dot( v, wN ) );
    totalEmissiveRadiance += ${rgb(color, k)} * hole * ( 0.30 + 0.70 * face ) * ( id == 1.0 || id == 4.0 ? 0.55 : 1.0 ) * ( 0.75 + 0.5 * texture( uNoiseA, q * 0.05 ).r ); diffuseColor.rgb *= 1.0 - hole * 0.85;`);

// ------------------------------------------------------------------ the plate beside a door
/** The four plates in one picture: the text stands in one function, so that a guest's name can come from the harness later.  Today every guest is null and the plate says the suite's name, nothing else.
 *  -> { plate(m, { suite, guest }), mesh() }: plate() once for every door; it returns set({ guest }), which writes the plate anew. */
export function plates(S, root, mesh, gold) {
  const canvas = document.createElement('canvas'), W = 1024, H = 384, N = 4; canvas.width = W; canvas.height = H * N; const x = canvas.getContext('2d'), tex = own(new THREE.CanvasTexture(canvas)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.32, metalness: 0.1 }); mat.name = 'plate'; let n = 0;
  const star = (cx, cy, r) => { x.beginPath(); for (let i = 0; i <= 16; i++) { const a = i / 8 * Math.PI, k = i % 2 ? r * 0.62 : r; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + Math.sin(a) * k); } x.closePath(); };
  /** The words on a plate.  guest: null while nobody stays there. */
  const words = ({ suite, guest = null }) => guest ? { big: guest, small: suite } : { big: suite, small: '' };
  const said = [], write = (row, who) => { said[row] = who; const y0 = row * H, t = words(who), g = x.createLinearGradient(0, y0, 0, y0 + H); g.addColorStop(0, '#101c52'); g.addColorStop(1, '#0a1138'); x.fillStyle = g; x.fillRect(0, y0, W, H); x.strokeStyle = '#d9a850'; x.lineWidth = 7; x.strokeRect(26, y0 + 26, W - 52, H - 52); x.lineWidth = 2.5; x.strokeRect(42, y0 + 42, W - 84, H - 84);
    x.fillStyle = '#e8bc68'; for (const s of [0, 1]) { star(s ? W - 92 : 92, y0 + H / 2, 24); x.fill(); } x.textAlign = 'center'; x.textBaseline = 'middle'; const lines = t.big.length > 22 ? (w => { const m = w.indexOf(' of '); return m > 0 ? [w.slice(0, m), w.slice(m + 1)] : [w]; })(t.big) : [t.big]; const all = t.small ? [...lines, t.small] : lines;
    all.forEach((l, i) => { let size = t.small && i === all.length - 1 ? 64 : lines.length > 1 ? 112 : 128; const font = () => { x.font = `600 ${size}px "Cormorant Garamond", "Palatino Linotype", Palatino, Georgia, serif`; }; font(); while (x.measureText(l).width > W - 270 && size > 28) { size -= 4; font(); } x.fillStyle = '#f2d594'; x.fillText(l, W / 2, y0 + H / 2 + (i - (all.length - 1) / 2) * (all.length > 2 ? 92 : 112)); }); tex.needsUpdate = true; };
  document.fonts?.load?.('600 128px "Cormorant Garamond"')?.then?.(() => said.forEach((who, row) => write(row, who)), () => 0);   // written again once the letters are there
  return {
    /** m: the middle of the plate on the wall, +z looking to the reader. */
    plate(m, who, { w = 0.80 } = {}) { const row = n++, h = w * H / W, g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / N); const o = new THREE.Mesh(g, mat); o.applyMatrix4(m.clone().multiply(M(0, 0, 0.034))); o.userData.keep = true; o.receiveShadow = true; o.updateMatrixWorld(true); root.add(o);
      mesh(merge([place(box(w + 0.10, h + 0.10, 0.030), [0, -h / 2 - 0.05, 0.016])]), gold, { m, cast: false }); write(row, who); return guest => write(row, { ...who, guest }); },
  };
}

// ------------------------------------------------------------------ what grows
/** Leaves that stir, each in its own time (aOcc.y).  back: how much light comes through them. */
export function greens(S, { color = 0x4f8f4a, tag = 'green', k = 0.012, rough = 0.38, back = 0.10, vary = 0.5 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide }); m.name = 'guest-' + tag;
  m.onBeforeCompile = sh => { sh.uniforms.uTime = S.uniforms.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOcc; uniform float uTime; varying float vW;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vW = aOcc.y; float w = aOcc.y * 6.2831853, g = 0.5 + 0.5 * sin( uTime * 0.31 + position.x * 0.6 + position.z * 0.4 ); transformed += vec3( sin( uTime * 1.3 + w ), 0.6 * sin( uTime * 1.7 + w * 3.0 ), cos( uTime * 1.1 + w * 2.0 ) ) * ${k.toFixed(4)} * ( 0.35 + 0.65 * g ); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vW;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n diffuseColor.rgb *= ${f2(1 - vary / 2)} + ${f2(vary)} * fract( vW * 7.31 ); totalEmissiveRadiance += diffuseColor.rgb * ${f2(back)};`); };
  m.customProgramCacheKey = () => 'guest-stir-' + tag; return m;
}
/** One great leaf from the origin along +z: a midrib that rises and bends over, two halves folded along it.  cut: slit to the rib. */
export function greatLeaf({ L = 1, W = 0.3, up = 1.1, fall = 1.9, fold = 0.35, cut = 0, cuts = 9, stem = 0.2, nu = 4, nv = 14 } = {}) {
  const c = [V()], N = 40; for (let j = 0; j < N; j++) { const t = j / N, a = up - fall * t * t; c.push(c[j].clone().add(V(0, Math.sin(a), Math.cos(a)).multiplyScalar(L / N))); }
  const w = t => t < stem ? 0.010 : W * (0.03 + Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow((t - stem) / (1 - stem), 0.72))), 0.8));
  return cloth(nu, nv, (u, v) => { const x = u * 2 - 1, k = Math.min(N - 1, Math.floor(v * N)), o = c[k].clone().lerp(c[k + 1], v * N - k), a = up - fall * v * v; let ww = w(v); if (cut && Math.abs(x) > 0.3 && v > stem) ww *= lerp(1, Math.pow(Math.abs(Math.sin((v + 0.03 * Math.sign(x)) * cuts * Math.PI)), 0.5), cut); const b = Math.abs(x) * ww; return o.add(V(x * ww, b * fold * Math.cos(a), -b * fold * Math.sin(a))); }, (u, v) => 0);
}
/** A plant of great leaves standing on the floor.  kind: banana | fan | fern */
export function plant(kind, seed, size = 1, q = 2) {
  const r = mulberry32(seed), g = [], n = { banana: 9, fan: 11, fern: 17 }[kind];
  for (let i = 0; i < n; i++) { const t = i / n, L = size * (0.8 + 0.4 * r()), o = kind === 'banana' ? { L, W: L * 0.15, up: 1.45 - 0.75 * t, fall: 1.5 + 0.9 * t, fold: 0.5, stem: 0.16, nv: q ? 14 : 8, nu: q ? 4 : 2 } : kind === 'fan' ? { L: L * 0.95, W: L * 0.30, up: 1.35 - 0.8 * t, fall: 1.5 + 0.8 * r(), fold: 0.25, cut: 0.7, cuts: 6, stem: 0.36, nv: q ? 36 : 18, nu: q ? 4 : 2 } : { L, W: L * 0.12, up: 1.25 - 0.6 * t, fall: 1.7 + 0.5 * r(), fold: 0.1, cut: 0.9, cuts: 14, stem: 0.08, nv: q ? 56 : 28, nu: 2 };
    const l = greatLeaf(o), a = l.attributes.aOcc, w = r(); for (let k = 0; k < a.count; k++) a.setY(k, w); l.applyMatrix4(new THREE.Matrix4().makeRotationY(i * 2.39996 + 0.5 * r())); g.push(l); }
  return merge(g);
}
const small = (w = 0.032, l = 0.13) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, w, 0.004, l * 0.42, 0, -l * 0.2, l, -w, 0.004, l * 0.42], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, -0.25, 0.97, 0, 0, 1, 0.1, 0.25, 0.97, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); return prep(g); };
export const leafSmall = small;
/** A hanging vine, 1 m long, from its own origin down: a stem and leaves in pairs. */
export function vine(seed, n = 34, size = 1) {
  const r = mulberry32(seed), l = []; for (let i = 0; i < n; i++) { const y = -(i + 0.5) / n, a = i * 2.4 + r(), e = 0.02 + 0.03 * r(); l.push(M(Math.cos(a) * e, y, Math.sin(a) * e, -a + Math.PI / 2, (0.75 + 0.6 * r()) * size * (1 - 0.4 * -y), 0.5 + 0.7 * r())); } const g = scatter(small(0.042, 0.13), l), s = prep(new THREE.CylinderGeometry(0.004, 0.006, 1, 3, 1, true).translate(0, -0.5, 0)); return merge([g, s]);
}
/** An orchid flower a unit across, looking along +z: three narrow petals, two broad ones, a lip. */
export function orchid() {
  const pet = (L, W, a, z) => { const g = cloth(2, 3, (u, v) => { const x = (u * 2 - 1) * W * Math.pow(Math.sin(Math.PI * Math.pow(0.08 + 0.90 * v, 0.75)), 0.65), y = v * L, c = Math.cos(a), s = Math.sin(a); return V(x * c - y * s, x * s + y * c, z - 0.10 * v * v - 0.5 * x * x / W); }); return g; };
  return { petals: merge([pet(0.46, 0.17, 0, 0), pet(0.46, 0.17, 2.25, 0), pet(0.46, 0.17, -2.25, 0), pet(0.50, 0.30, 1.32, 0.02), pet(0.50, 0.30, -1.32, 0.02)]), lip: merge([pet(0.28, 0.12, Math.PI, 0.09), pet(0.12, 0.08, 1.2, 0.08), pet(0.12, 0.08, -1.2, 0.08)]) };
}
/** Sprays of orchids: arching stems from [x, y, z] toward `a`, flowers along them.  -> { stems, petals, lips } matrices for scatter */
export function sprays(list, seed = 1) {
  const r = mulberry32(seed), st = [], fl = []; for (const [x, y, z, a, L = 0.7, k = 1] of list) { const P = t => V(x + Math.cos(a) * L * 0.8 * t, y + L * (0.9 * t - 1.05 * t * t), z + Math.sin(a) * L * 0.8 * t); for (let i = 0; i < 7; i++) { const A = P(i / 7), B = P((i + 1) / 7), d = B.clone().sub(A); st.push(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), V(1, d.length(), 1))); }
    for (let i = 0; i < 9; i++) { const t = 0.34 + 0.66 * i / 8, p = P(t), s = i % 2 ? 1 : -1, yaw = Math.PI / 2 - a + s * 0.7 + (r() - 0.5) * 0.5; fl.push(M(p.x - Math.sin(a) * 0.035 * s, p.y - 0.02, p.z + Math.cos(a) * 0.035 * s, yaw, (0.155 - 0.06 * t * t) * k, 0.1 + 0.3 * r())); } } return { stems: st, flowers: fl };
}
/** A tree in blossom: a short trunk that forks, clouds of small flowers at its ends, a few under it. */
export function blossomTree(seed, H = 4.4) {
  const r = mulberry32(seed), wood = [], fl = [], ends = [], limb = (a, b, ra, rb) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(rb, ra, d.length(), 6, 1, true); g.translate(0, d.length() / 2, 0); g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); wood.push(prep(g)); };
  const grow = (p, d, l, w, n) => { const m = p.clone().addScaledVector(d, l * 0.5).add(V((r() - 0.5) * 0.12 * l, 0, (r() - 0.5) * 0.12 * l)), e = p.clone().addScaledVector(d, l); limb(p, m, w, w * 0.86); limb(m, e, w * 0.86, w * 0.70);
    if (n <= 1) { const c = n ? 60 : 150, R0 = n ? 0.42 : 0.74; for (let i = 0; i < c; i++) { const a = r() * TAU, y = r() * 2 - 1, s = Math.sqrt(1 - y * y), R = R0 * Math.cbrt(r()) + 0.04, o = V(Math.cos(a) * s, y * 0.75, Math.sin(a) * s); fl.push(new THREE.Matrix4().compose(e.clone().addScaledVector(o, R), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), o.clone().lerp(V(r() - 0.5, 0.4, r() - 0.5), 0.4).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r() * TAU)), V(1, 1, 1).multiplyScalar(1.15 + 0.75 * r()))); } if (!n) ends.push(e); }
    if (n) { const k = n > 2 ? 3 : 2 + (r() < 0.6 ? 1 : 0); let a = r() * TAU; for (let i = 0; i < k; i++) { a += TAU / k + (r() - 0.5) * 0.5; const t = 0.48 + 0.42 * r(); grow(e, V(Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)).lerp(d, 0.32).normalize(), l * (0.66 + 0.16 * r()), w * 0.66, n - 1); } } };
  grow(V(), V((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2).normalize(), H * 0.31, 0.13, 3); return { wood: merge(wood), flowers: fl, ends };
}
/** A blossom of five petals, 7 cm across; `far`: two folded leaves of the same hue. */
export const blossom = (far = false) => { const g = new THREE.BufferGeometry(), P = [0, 0, 0], N = [0, 1, 0], I = []; const n = far ? 4 : 10; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = far ? 0.036 : i % 2 ? 0.040 : 0.017; P.push(Math.cos(a) * k, far ? 0.006 * (i % 2 ? 1 : -1) : 0.010, Math.sin(a) * k); N.push(Math.cos(a) * -0.3, 0.95, Math.sin(a) * -0.3); I.push(0, 1 + (i + 1) % n, 1 + i); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return prep(g); };

// ------------------------------------------------------------------ water
/** The still water of a pool: dark, glossy, rings that run out from `at`; `glow`: light that lies in it. */
export const poolWater = (S, tag, { at = [0, 0], color = 0x03141c, glow = 0x0a4a5a, k = 0.05, mirror = false, rings = 0.10, stars = 0 } = {}) => dressed(S, 'pearlfloor', { mirror, color, vein: 0, glow: 0, lustre: 0, slab: null, roughness: 0.05 }, 'guest-water-' + tag, /* glsl */`
    vec2 q = vWPos.xz - vec2( ${f2(at[0])}, ${f2(at[1])} ); float r = length( q ), w = exp( - r * 1.5 ) * cos( r * 34.0 - uTime * 3.0 ); vec2 g = q / max( r, 0.02 ) * w * ${f2(rings)} + ( texture( uNoiseA, vWPos.xz * 0.45 + uTime * 0.012 ).rg - 0.5 ) * 0.05; normal = normalize( ( viewMatrix * vec4( normalize( vec3( g.x, 1.0, g.y ) ), 0.0 ) ).xyz ); s.f0 = 0.06;
    float ca = texture( uNoiseA, vWPos.xz * 0.30 + g * 0.05 + uTime * 0.010, 2.0 ).g, cb = texture( uNoiseA, vWPos.xz * 0.36 - uTime * 0.008, 2.0 ).r; totalEmissiveRadiance += ${rgb(glow, k)} * ( 0.6 + 2.2 * pow( clamp( 1.0 - abs( ca - cb ) * 3.4, 0.0, 1.0 ), 4.0 ) );${stars ? `
    { vec2 c = vWPos.xz * 9.0 + g * 6.0, i = floor( c ); float h = hsh( i ), d = length( fract( c ) - 0.3 - 0.4 * vec2( hsh( i + 3.1 ), hsh( i + 5.7 ) ) ); totalEmissiveRadiance += vec3( 0.75, 0.85, 1.0 ) * step( 0.72, h ) * smoothstep( 0.11, 0.02, d ) * ${f2(stars)} * ( 0.6 + 0.4 * sin( uTime * 1.3 + h * 40.0 ) ); }` : ''}`);
/** A veil of falling water, w wide, h high, standing at its own origin and looking to +z: threads that run together, white at the foot. */
export function veil(S, { w = 1.4, h = 3, color = 0xcfeee6, k = 1, bow = 0.25, round = 0, flare = 0.2 } = {}) {   // round: the radius of a ring it falls from, all the way about
  const g = round ? new THREE.CylinderGeometry(round, round, h, 48, 10, true).translate(0, h / 2, 0) : new THREE.PlaneGeometry(w, h, 24, 12).translate(0, h / 2, 0), p = g.attributes.position; if (round) { w = Math.PI * 2 * round; for (let i = 0; i < p.count; i++) { const t = 1 - p.getY(i) / h, r = 1 + flare * Math.sqrt(Math.max(0, t)) / round; p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); } } else for (let i = 0; i < p.count; i++) { const t = 1 - p.getY(i) / h; p.setZ(i, bow * Math.sqrt(Math.max(0, t)) + 0.03 * Math.sin(p.getX(i) * 9)); }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uC: { value: new THREE.Color(color).multiplyScalar(k) }, uS: { value: new THREE.Vector2(w, h) } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uC; uniform vec2 uS; varying vec2 vU; void main(){ float x = vU.x * uS.x, d = 1.0 - vU.y, a = texture2D( uNoiseA, vec2( x * 0.55, d * 0.10 * uS.y - uTime * 0.34 ) ).r, b = texture2D( uNoiseA, vec2( x * 1.7 + 0.3, d * 0.16 * uS.y - uTime * 0.55 ) ).g, t = smoothstep( 0.36, 0.70, a * 0.55 + b * 0.45 ); float e = ${round ? '1.0' : 'smoothstep( 0.0, 0.10, vU.x ) * smoothstep( 1.0, 0.90, vU.x )'}; float k = ( 0.05 + 0.75 * t ) * e * ( 0.55 + 0.45 * d ) + 0.35 * exp( - vU.y * uS.y * 5.0 ) * e; gl_FragColor = vec4( uC * k * 0.34, 1.0 );\n#include <tonemapping_fragment>\n}` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 8; o.userData.soft = o.userData.noAir = true; return o;
}
/** Slow vapour over a pool or among leaves: a few soft sheets that always face the eye.  at: [[x, y, z, w, h], ...] */
export function vapour(S, at, { color = 0x9fd8c0, k = 0.10 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at.flatMap(a => a.slice(0, 3))), 3)); g.setAttribute('aSz', new THREE.InstancedBufferAttribute(new Float32Array(at.flatMap((a, i) => [a[3], a[4], (i * 0.618) % 1])), 3)); g.instanceCount = at.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uC: { value: new THREE.Color(color).multiplyScalar(k) } }, vertexShader: 'attribute vec3 aAt, aSz; varying vec2 vU; varying float vS, vN; void main(){ vU = uv; vS = aSz.z; vec4 p = viewMatrix * modelMatrix * vec4( aAt, 1.0 ); p.xy += position.xy * aSz.xy; vN = smoothstep( 0.6, 2.2, - p.z ); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform sampler2D uNoiseA; uniform float uTime; uniform vec3 uC; varying vec2 vU; varying float vS, vN; void main(){ vec2 q = vU * 2.0 - 1.0; float r = max( 0.0, 1.0 - dot( q, q ) ), n = texture2D( uNoiseA, vU * vec2( 0.30, 0.16 ) + vec2( uTime * 0.008 + vS, vS * 3.0 - uTime * 0.012 ) ).r, m = texture2D( uNoiseA, vU * vec2( 0.7, 0.4 ) + vec2( - uTime * 0.010, vS ) ).g; gl_FragColor = vec4( uC * r * r * vN * smoothstep( 0.32, 0.75, n * 0.65 + m * 0.35 ), 1.0 );\n#include <tonemapping_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 9; o.userData.soft = o.userData.noAir = true; return o;
}

// ------------------------------------------------------------------ small things
export const jar = (seg = 28) => lathe([[0.001, 0, 0, true], [0.12, 0, 0, true], [0.13, 0.03, 0, false], [0.24, 0.24, 0, false], [0.27, 0.40, 0, false], [0.20, 0.58, 0, false], [0.10, 0.68, 0, false], [0.09, 0.76, 0, false], [0.14, 0.84, 0, true], [0.12, 0.84, 0, true], [0.07, 0.76, 0.6, true]], seg);
export const teapot = () => merge([lathe([[0.001, 0, 0, true], [0.07, 0, 0, true], [0.10, 0.06, 0, false], [0.09, 0.14, 0, false], [0.05, 0.19, 0, true], [0.055, 0.20, 0, true], [0.03, 0.25, 0, false], [0.012, 0.27, 0, false], [0.001, 0.31, 0, true]], 20), place(prep(new THREE.CylinderGeometry(0.008, 0.018, 0.20, 7)), [0.14, 0.13, 0], [0, 0, -0.8]), place(prep(new THREE.TorusGeometry(0.06, 0.009, 6, 14, 3.6)), [-0.10, 0.11, 0], [0, 0, 1.2])]);
export const glassCup = () => lathe([[0.022, 0, 0, true], [0.028, 0.02, 0, false], [0.024, 0.04, 0, false], [0.034, 0.09, 0, true]], 12);
export const tray = (r = 0.5) => lathe([[0.001, 0, 0, true], [r, 0, 0, true], [r + 0.07, 0.035, 0, true], [r + 0.05, 0.04, 0, true], [r - 0.01, 0.012, 0, true], [0.001, 0.012, 0, true]], 48);
/** The eight-sided low table of the house, 0.42 m high, r half across. */
export const lowTable = (r = 0.5, h = 0.42) => merge([...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return place(box(0.05, h, r * 0.6), [Math.cos(a) * r * 0.72, 0, Math.sin(a) * r * 0.72], -a); }), place(cyl(r, r * 0.92, 0.05, 8), [0, h, 0])]);
/** Two pages lying open, 0.42 x 0.30, on a cover; origin under its middle.  -> { pages, cover } */
export function openBook(w = 0.42, d = 0.30) { const pages = cloth(16, 2, (u, v) => { const x = (u - 0.5) * w, a = Math.abs(x) / (w / 2); return V(x, 0.014 + 0.026 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(a, 0.55))), 0.9) - 0.006 * a, (v - 0.5) * d); }); return { pages, cover: place(box(w + 0.03, 0.010, d + 0.03), [0, 0, 0]) }; }
/** A flat star-shaped outline, n points, as [[x, y], ...] */
export const starLine = (r, n = 8, k = 0.765) => Array.from({ length: n * 2 }, (_, i) => { const a = (i + 0.0) / n * Math.PI, q = i % 2 ? r * k : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
/** A sunk basin with this outline ([x, z] round its middle): walls down to -d, a raised lip `lip` high and `b` wide.  -> { inside, lip, sheet(y) } geometries at the origin */
export function basin(line, { d = 0.45, lip = 0.07, b = 0.26 } = {}) {
  const n = line.length, mb = new MeshBuilder(), lb = new MeshBuilder(), out = line.map((p, i) => { const a = line[(i + n - 1) % n], c = line[(i + 1) % n], u = V(p[0] - a[0], 0, p[1] - a[1]).normalize(), v = V(c[0] - p[0], 0, c[1] - p[1]).normalize(), t = u.clone().add(v).normalize(), nn = V(t.z, 0, -t.x); if (nn.x * p[0] + nn.z * p[1] < 0) nn.negate(); const k = Math.min(2.2, 1 / Math.max(0.35, Math.abs(nn.dot(V(u.z, 0, -u.x))))); return [p[0] + nn.x * b * k, p[1] + nn.z * b * k]; });
  for (let i = 0; i < n; i++) { const A = line[i], B = line[(i + 1) % n], C = out[i], D = out[(i + 1) % n], m = V((A[0] + B[0]) / 2, 0, (A[1] + B[1]) / 2); mb.flat(V(A[0], -d, A[1]), V(B[0], -d, B[1]), V(B[0], lip, B[1]), V(A[0], lip, A[1]), [0.5, 0.5, 0, 0], 0, m.clone().negate()); lb.flat(V(A[0], lip, A[1]), V(B[0], lip, B[1]), V(D[0], lip, D[1]), V(C[0], lip, C[1]), [0, 0, 0, 0], 0, V(0, 1, 0)); lb.flat(V(C[0], 0, C[1]), V(D[0], 0, D[1]), V(D[0], lip, D[1]), V(C[0], lip, C[1]), [0.3, 0.3, 0, 0], 0, m); }
  const sh = () => new THREE.Shape(line.map(([x, z]) => new THREE.Vector2(x, -z))), sheet = y => prep(new THREE.ShapeGeometry(sh()).rotateX(-Math.PI / 2).translate(0, y, 0)); return { inside: merge([mb.build(), sheet(-d)]), lip: lb.build(), sheet, out };
}
/** Silk that falls from a crown on the wall over the head of a suite's bed, to both sides of it: nothing hangs between the pillows and the arch.  y: the crown's height */
export function headSilk(G, { silk, y = 4.7, x = -6.92, z = -1.5, wide = 1.45, deep = 1.35, lift = 0.35 }) {
  const n = G.high ? 44 : 22, sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (const s of [-1, 1]) { const o = G.mesh(cloth(n, G.high ? 34 : 18, (u, v) => { const k = Math.pow(sm(-0.05, 0.62, v), 0.75), f = Math.sin(u * TAU * 4.5 + s) * 0.05 * (0.25 + v), tie = Math.exp(-(((v - 0.60) / 0.10) ** 2)), d = lerp(0.42, deep, k) * (1 - 0.45 * tie); return V(x + 0.05 + u * d + f * 0.4, lerp(y, 0.05, v) + lift * Math.sin(u * 3) * 0.2 * (1 - v), z + s * (lerp(0.06 + 0.30 * u, wide + 0.06 * Math.sin(u * 5), k) + f)); }, (u, v) => 0.5 * v), silk, { cast: false, soft: true, noAir: true }); o.renderOrder = 5; }
  const b = G.mesh(cloth(n, 14, (u, v) => { const a = (u - 0.5) * 2, k = sm(0, 0.5, v); return V(x + 0.03 + 0.025 * Math.sin(u * TAU * 8), lerp(y, 1.3, v), z + a * lerp(0.25, wide, k)); }, () => 0), silk, { cast: false, soft: true, noAir: true }); b.renderOrder = 5;
}
/** A folded throw over the lower part of a suite's bed (furnish.js: head at -6.6, middle z -1.5), and what hangs of it at both sides. */
export function throwOver(G, mat, { from = 1.42, to = 1.98, w = 1.19 } = {}) { const y = 0.62 + 0.045; G.mesh(cloth(G.high ? 48 : 24, 8, (u, v) => { const a = (u - 0.5) * 2, s = Math.abs(a) * (w + 0.42), over = Math.max(0, s - w), z = lerp(from, to, v) + 0.03 * Math.sin(a * 3); return V(-6.6 + z, y + 0.014 * Math.sin(a * 9 + v * 5) - over, -1.5 - Math.sign(a) * (Math.min(s, w) + 0.07 * (1 - Math.exp(-over * 12)) + 0.015 * Math.sin(z * 14) * Math.min(1, over * 4))); }), Object.assign(mat, { side: THREE.DoubleSide }), { cast: false }); }
/** Many of one thing in two finenesses, as a field of the half. */
export function field(root, parts, items, levels, o = {}) { const f = createField(items, levels, { still: true, ...o }); root.add(f.object); parts.push(f); if (o.soft) f.object.userData.soft = true; return f; }
export { M, scatter, V, lerp, clamp, TAU, mulberry32, archLine, Profile };
