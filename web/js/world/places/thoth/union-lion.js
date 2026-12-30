// THE LION OF THE BRIDAL BED (union-parts.js): a calm lion of gilded wood, long as the bed, its back the rail, its paws on four small drums.  Our own design.
// The body is one formula, a soft union of rounded forms (form), and the mesh is that formula felt from within: from a point in the skull in every direction, and from a line through each leg and through
// the back in every direction square to it.  What is too fine for a mesh (strokes of the mane, eyes, mouth, whiskers) is carved by the material (CARVED), which knows where on the lion it is.
import { THREE } from '../common.js';

const { sqrt, abs, max, min } = Math, hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c), clamp = (x, a, b) => max(a, min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const egg = (x, y, z, a, b, c) => { const k = hypot(x / a, y / b, z / c), l = hypot(x / (a * a), y / (b * b), z / (c * c)); return l < 1e-6 ? -min(a, b, c) : k * (k - 1) / l; };
const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, carve = (a, b, k) => { const h = max(k - abs(a + b), 0) / k; return max(a, -b) + h * h * k * 0.25; };
/** A limb from (y0, z0) to (y1, z1), x = 0, thick r0 and r1, a little flatter from side to side. */
const limb = (x, y, z, y0, z0, r0, y1, z1, r1) => { const dy = y1 - y0, dz = z1 - z0, t = clamp(((y - y0) * dy + (z - z0) * dz) / (dy * dy + dz * dz), 0, 1); return hypot(x * 1.08, y - y0 - dy * t, z - z0 - dz * t) - mix(r0, r1, t); };

/** half: half the length of the bed; back: the height of the rail.  Heights over the floor, z toward the foot of the bed, where the head is. */
export const lionAt = (half, back) => ({ head: [0, back + 0.215, half + 0.075], front: half - 0.06, hind: -half + 0.05, drum: 0.045 });
export function form(half, back) {
  const { head: [, hy, hz], front: f, hind: b, drum: g } = lionAt(half, back), top = back - 0.035;
  const paw = (x, y, z, c) => { let d = egg(x, y - g - 0.034, z - c - 0.030, 0.054, 0.044, 0.078); d = melt(d, egg(abs(x) - 0.0165, y - g - 0.024, z - c - 0.098, 0.0165, 0.027, 0.034), 0.010); return melt(d, egg(abs(x) - 0.0455, y - g - 0.022, z - c - 0.082, 0.0155, 0.025, 0.032), 0.010); };
  const legs = (x, y, z) => { let d;
    if (z > 0) { d = melt(egg(x, y - top + 0.02, z - f + 0.02, 0.084, 0.130, 0.125), limb(x, y, z, top - 0.10, f - 0.015, 0.060, g + 0.135, f + 0.002, 0.041), 0.05); d = melt(d, limb(x, y, z, g + 0.135, f + 0.002, 0.041, g + 0.045, f + 0.006, 0.040), 0.02); return melt(d, paw(x, y, z, f), 0.035); }
    d = melt(egg(x, y - top + 0.035, z - b - 0.045, 0.086, 0.125, 0.165), limb(x, y, z, top - 0.10, b + 0.065, 0.070, g + 0.185, b + 0.075, 0.046), 0.05); d = melt(d, limb(x, y, z, g + 0.185, b + 0.070, 0.045, g + 0.105, b - 0.022, 0.034), 0.03); d = melt(d, limb(x, y, z, g + 0.105, b - 0.022, 0.034, g + 0.04, b - 0.004, 0.037), 0.02); return melt(d, paw(x, y, z, b), 0.035); };
  const body = (x, y, z) => { const e = max(abs(z) - half + 0.10, 0); return hypot(max(abs(x) - 0.030, 0), max(abs(y - top) - 0.018, 0), e) - 0.044; };
  const skull = (x0, y, z) => { const x = abs(x0); y -= hy; z -= hz; let d = egg(x, y - 0.002, z + 0.012, 0.092, 0.070, 0.092);
    d = melt(d, egg(x - 0.040, y - 0.034, z - 0.052, 0.040, 0.020, 0.036), 0.026);                                 // the brow, a flat shelf over each eye
    d = melt(d, limb(x * 0.80, y, z, 0.030, 0.062, 0.027, -0.006, 0.132, 0.0240), 0.022);                           // the long broad nose
    d = melt(d, egg(x - 0.060, y + 0.022, z - 0.036, 0.036, 0.044, 0.046), 0.036);                                  // cheek
    d = melt(d, egg(x - 0.0290, y + 0.036, z - 0.106, 0.0410, 0.0320, 0.047), 0.016);                               // muzzle
    d = melt(d, egg(x, y + 0.064, z - 0.092, 0.037, 0.023, 0.042), 0.022);                                         // chin
    d = melt(d, egg(x, y + 0.002, z - 0.152, 0.0245, 0.0120, 0.012), 0.008);                                       // the tip of the nose
    d = carve(d, egg(x - 0.046, y - 0.011, z - 0.092, 0.023, 0.0115, 0.017), 0.012); return melt(d, egg(x - 0.0445, y - 0.0105, z - 0.0640, 0.0215, 0.0150, 0.0205), 0.004); };      // the eye in its hollow
  const mane = (x0, y, z) => { const x = abs(x0); y -= hy; z -= hz; const R = hypot(x, y * 0.95 + 0.004), ring = hypot(R - 0.112, (z + 0.030) * 1.05) - 0.036; let d = melt(egg(x, y + 0.004, z + 0.070, 0.148, 0.156, 0.066), ring, 0.040);      // the ruff
    d = melt(d, egg(x, y + 0.115, z + 0.135, 0.092, 0.135, 0.150), 0.060); d = melt(d, egg(x, y + 0.165, z + 0.040, 0.084, 0.125, 0.074), 0.050);                                      // nape; and the bib on the chest
    const ex = (x - 0.092) * 0.84 + (y - 0.093) * 0.54, ey = (y - 0.093) * 0.84 - (x - 0.092) * 0.54, ez = z - 0.010; let ear = egg(ex, ey, ez, 0.0330, 0.0370, 0.0230); ear = carve(ear, egg(ex, ey + 0.002, ez - 0.022, 0.0215, 0.0250, 0.0190), 0.006); return melt(d, ear, 0.010); };
  return (x, y, z) => { let d = melt(body(x, y, z), legs(x, y, z), 0.05); if (z > f - 0.32) d = melt(d, melt(skull(x, y, z), mane(x, y, z), 0.010), 0.035); return max(d, g - 0.001 - y); };
}

/** The lion as a mesh, its position its place on the lion (for CARVED).  fine: 1 as one sees it from beside the bed, less for a weaker machine. */
export function lion(half, back, fine = 1) {
  const D = form(half, back), at = lionAt(half, back), [, hy, hz] = at.head, P = [], N = [], I = [], n3 = [0, 0, 0], top = back - 0.035;
  /** Along a ray from inside to where the form ends, at most `far`. */
  const reach = (ox, oy, oz, dx, dy, dz, far) => { let r = 0, a = 0, da = -1; for (let i = 0; i < 40; i++) { const d = D(ox + dx * r, oy + dy * r, oz + dz * r); if (d > -3e-4) { if (d < 3e-4 || !i) return r; let lo = a, hi = r; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (D(ox + dx * m, oy + dy * m, oz + dz * m) > 0) hi = m; else lo = m; } return lo; } a = r; da = d; r += max(-da * 0.95, 6e-4); if (r > far) return far; } return r; };
  const put = (x, y, z) => { const e = 0.0016, a = D(x + e, y - e, z - e), b = D(x - e, y - e, z + e), c = D(x - e, y + e, z - e), d = D(x + e, y + e, z + e); n3[0] = a - b - c + d; n3[1] = -a - b + c + d; n3[2] = -a + b - c + d; const m = hypot(...n3) || 1; P.push(x, y, z); N.push(n3[0] / m, n3[1] / m, n3[2] / m); };
  /** nu round, nv along; f(u, v) -> origin, direction, how far at most.  Closed round u. */
  const skin = (nu, nv, f) => { const o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [ox, oy, oz, dx, dy, dz, far] = f((i % nu) / nu, j / nv), r = reach(ox, oy, oz, dx, dy, dz, far); put(ox + dx * r, oy + dy * r, oz + dz * r); if (i < nu && j < nv) { const a = o + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, d, a, d, c); } } };
  const k = x => max(6, Math.round(x * fine)), T = Math.PI * 2;
  // the head: poles before the nose and behind the nape, rings closest where the face is
  skin(k(108), k(84), (u, v) => { const t = Math.PI * (v < 0.55 ? 0.5 * (v / 0.55) ** 0.94 : 0.5 + 0.5 * (v - 0.55) / 0.45), a = -u * T, s = Math.sin(t); return [0, hy - 0.004, hz + 0.004, Math.cos(a) * s, Math.sin(a) * s, Math.cos(t), 0.26]; });
  const line = (pts, y) => { for (let i = 1; i < pts.length; i++) if (y <= pts[i][0] || i === pts.length - 1) return mix(pts[i - 1][1], pts[i][1], clamp((y - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]), 0, 1)); };
  for (const [z, l] of [[at.front, [[at.drum, 0.040], [at.drum + 0.05, 0.022], [at.drum + 0.11, 0.004], [top, 0]]], [at.hind, [[at.drum, 0.036], [at.drum + 0.05, 0.016], [at.drum + 0.105, -0.018], [at.drum + 0.185, 0.068], [top, 0.05]]]]) skin(k(48), k(40), (u, v) => { const y = mix(at.drum + 0.001, top + 0.02, v ** 1.15), a = -u * T; return [0, y, z + line(l, y), Math.cos(a), 0, Math.sin(a), 0.16]; });
  skin(k(26), k(24), (u, v) => { const a = -u * T; return [0, top, mix(half - 0.06, -half + 0.06, v), Math.cos(a), Math.sin(a), 0, 0.2]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}

/** What the chisel and the brush add, in the axes of the lion (vLan).  Needs relief() and beaten() of union-parts.js. */
export const CARVED = (half, back) => { const { head: [, hy, hz] } = lionAt(half, back), f = v => (+v).toFixed(4); return `{
  vec3 q = vec3( abs( vLan.x ), vLan.y - ${f(hy)}, vLan.z - ${f(hz)} ); float px = length( fwidth( vLan ) ) * 0.7 + 1e-5, n = texture( uNoiseA, vLan.zy * 1.3 + vLan.xx ).r, h = 0.0, cut = 0.0, dark = 0.0, paint = 0.0; vec3 tint = vec3( 0.0 );
  float R = length( q.xy ), a = atan( q.x, q.y ), fine = smoothstep( 0.006, 0.0015, px );
  // the mane: long fine strokes that run outward round the face, and down over breast and nape in pointed locks
  float ruff = smoothstep( 0.010, -0.004, q.z ) * smoothstep( 0.074, 0.088, R + 0.03 * smoothstep( 0.0, 0.05, q.x ) * step( q.y, 0.0 ) ) * ( 1.0 - smoothstep( 0.040, 0.034, length( ( q.xy - vec2( 0.092, 0.093 ) ) ) ) * step( -0.012, q.z ) ) * smoothstep( -0.30, -0.20, q.y ), locks = smoothstep( -0.050, -0.075, q.z ) * step( 0.0, 1.0 ) * smoothstep( -0.34, -0.26, q.z ) + smoothstep( -0.120, -0.150, q.y ) * smoothstep( -0.10, -0.02, q.z ); locks = clamp( locks, 0.0, 1.0 ) * smoothstep( -0.275, -0.255, q.y ) * smoothstep( -0.33, -0.27, q.z );
  { float s = a * 8.6 + 0.30 * sin( R * 46.0 - 2.0 ), w = clamp( px * 8.6 / max( R, 0.02 ), 0.0, 0.5 ), e = 0.5 - abs( fract( s ) - 0.5 ), g1 = 1.0 - smoothstep( 0.05, 0.13 + w, e ), g2 = ( 1.0 - smoothstep( 0.02, 0.07 + w, abs( e - 0.27 ) ) ) * 0.45 * smoothstep( 0.30, 0.10, w ); cut = max( cut, ruff * ( 1.0 - locks ) * max( g1, g2 ) * smoothstep( 0.5, 0.25, w ) ); }
  { vec2 p = q.z < -0.055 ? vec2( q.z * 1.0 + 0.4 * q.x, q.y - 0.5 * abs( q.x ) ) : vec2( vLan.x, q.y ); vec2 g = p / vec2( 0.030, 0.052 ); float row = floor( g.y ); g.x += mod( row, 2.0 ) * 0.5; vec2 c = vec2( abs( fract( g.x ) - 0.5 ), fract( g.y ) ); float edge = c.x - 0.5 * sqrt( clamp( c.y, 0.0, 1.0 ) ); cut = max( cut, locks * max( smoothstep( 0.075, 0.0, abs( edge ) ), 0.40 * smoothstep( 0.10, 0.0, c.x ) * smoothstep( 0.1, 0.5, c.y ) ) ); }
  // the face, only where the face is
  float face = smoothstep( 0.012, 0.022, q.z ); if ( face > 0.0 ) {
    vec2 e = q.xy - vec2( 0.0460, 0.0105 ); e = vec2( e.x * 0.951 + e.y * 0.309, - e.x * 0.309 + e.y * 0.951 ); float al = abs( e.y ) - 0.0082 * ( 1.0 - pow( abs( e.x ) / 0.0190, 2.0 ) ), w = 1.0 - smoothstep( -px, px, al ), rim = ( 1.0 - smoothstep( 0.0024, 0.0024 + px, abs( al - 0.0012 ) ) ) * step( abs( e.x ), 0.024 ), tail = ( 1.0 - smoothstep( 0.0016, 0.0016 + px, abs( e.y + 0.0006 ) ) ) * step( e.x, -0.016 ) * step( -0.030, e.x ), pup = 1.0 - smoothstep( 0.0046 - px, 0.0046 + px, length( e - vec2( -0.0010, 0.0010 ) ) );
    tint = mix( vec3( 0.52, 0.20, 0.022 ) * ( 0.45 + 0.75 * smoothstep( 0.012, 0.0, length( e - vec2( -0.001, -0.003 ) ) ) ), vec3( 0.006, 0.006, 0.010 ), max( pup, max( rim, tail ) ) ); paint = max( w, max( rim, tail ) ) * step( 0.03, q.z );
    float brow = ( 1.0 - smoothstep( 0.0022, 0.0022 + px, abs( q.y - 0.0290 - 0.30 * ( q.x - 0.040 ) + 5.0 * ( q.x - 0.052 ) * ( q.x - 0.052 ) ) ) ) * step( 0.020, q.x ) * step( q.x, 0.078 ); cut = max( cut, brow * 0.8 );
    float lip = -0.0490 - 0.0085 * sin( clamp( q.x / 0.058, 0.0, 1.0 ) * 3.14159 ) + 0.10 * max( q.x - 0.050, 0.0 ), mouth = ( 1.0 - smoothstep( 0.0014, 0.0014 + px, abs( q.y - lip ) ) ) * step( q.x, 0.066 ) * step( 0.055, q.z ), split = ( 1.0 - smoothstep( 0.0011, 0.0011 + px, q.x ) ) * step( lip, q.y ) * step( q.y, -0.019 ) * step( 0.10, q.z ); cut = max( cut, max( mouth, split ) ); dark = max( dark, max( mouth, split ) );
    float nose = smoothstep( 0.0, 1.0, ( 0.0235 * smoothstep( -0.0220, 0.0040, q.y ) + 0.0015 - q.x ) / ( px + 0.001 ) ) * step( 0.130, q.z ) * smoothstep( -0.0220, -0.0200, q.y ) * smoothstep( 0.0100, 0.0080, q.y ); tint = mix( tint, vec3( 0.008, 0.007, 0.010 ), nose ); paint = max( paint, nose );
    for ( float i = 0.0; i < 3.0; i++ ) { float y = -0.0225 - i * 0.0078, l = q.x - 0.019 - 0.003 * i; vec2 d = vec2( ( fract( l / 0.0085 ) - 0.5 ) * 0.0085, q.y - y ); cut = max( cut, ( 1.0 - smoothstep( 0.0009, 0.0009 + px, length( d ) ) ) * step( 0.0, l ) * step( l, 0.026 ) * step( 0.085, q.z ) ); } }
  cut *= mix( 0.35, 1.0, fine ); h = - 0.0026 * cut; vec3 gold = vec3( 0.93, 0.59, 0.19 ) * ( 0.80 + 0.32 * n );
  diffuseColor.rgb = mix( gold * ( 1.0 - 0.72 * cut ) * ( 1.0 - 0.5 * dark ), tint, paint ); metalnessFactor = 0.92 * ( 1.0 - paint ) * ( 1.0 - 0.25 * cut ); roughnessFactor = mix( 0.27 + 0.12 * n + 0.16 * cut, 0.10, paint ); normal = relief( normal, ( h + 0.0010 * n ) * fine ); s.film = vec3( 1.0 ); s.f0 = 0.05; }`; };
