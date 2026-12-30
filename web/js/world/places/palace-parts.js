// The hands of Celina's palace: cut tile, plaster carved like lace, honeycomb vaults, lobed arches, silk, pierced lamps.
// Learned from the craftsmen of Morocco (zellij, gebs, muqarnas); every pattern here is worked out from its own geometry, none is a copy.
import { THREE } from '../../core/engine.js';
import { MeshBuilder, mulberry32, prep, merge, place, fixWinding, box, cyl, lathe, Profile, TAU } from '../../core/geo.js';
export { MeshBuilder, mulberry32, prep, merge, place, fixWinding, box, cyl, lathe, Profile, TAU };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ patterns, as distances
export const STARS_GLSL = /* glsl */`
// eight-pointed stars and the crosses between them, drawn from the middle of every side of a paving of octagons and squares.
// Returns the distance to the nearest line (in cells); id: 0 heart, 1 star, 2 kite, 3 small heart, 4 small arms
float zel( vec2 q, out float id ){
  vec2 p = abs( fract( q ) - 0.5 ); const float S2 = 0.70710678, CS = 0.8387, SN = 0.5446;
  if ( ( p.x + p.y ) * S2 > 0.5 ) { vec2 r = 0.5 - p; float a = ( r.x + r.y ) * S2, b = abs( r.x - r.y ) * S2, dl = ( a - 0.20711 ) * SN + b * CS; id = dl < 0.0 ? 3.0 : 4.0; return abs( dl ); }
  vec2 k = p.y > p.x ? p.yx : p; float sd = dot( k, vec2( -0.38268, 0.92388 ) ); if ( sd > 0.0 ) k -= 2.0 * sd * vec2( -0.38268, 0.92388 );
  float dl = ( k.x - 0.5 ) * SN + k.y * CS, d2 = ( k.x - 0.20 ) * S2 + k.y * S2;
  id = d2 < 0.0 ? 0.0 : dl < 0.0 ? 1.0 : 2.0; return min( abs( dl ), abs( d2 ) );
}
// the holes of a pierced thing: 1 where light passes
float pierced( vec2 q, float soft ){ float id, d = zel( q, id ); return smoothstep( 0.045 - soft, 0.045 + soft, d ) * ( id == 1.0 || id == 4.0 ? 1.0 : id == 0.0 || id == 3.0 ? 1.0 : 0.35 ); }
float hsh( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
// carved plaster: straps in front, a vine behind them, shadow at the back
float gebs( vec2 q ){
  float id, d = zel( q, id ), strap = 1.0 - smoothstep( 0.030, 0.052, d ); vec2 c = q * 6.0; vec2 g = fract( c ) - 0.5; float w = mod( floor( c.x ) + floor( c.y ), 2.0 );
  float leaf = abs( length( g - vec2( 0.5 ) ) - 0.5 ), leaf2 = abs( length( g + vec2( 0.5 ) ) - 0.5 ), bud = length( g * ( w > 0.5 ? vec2( 1.0, 1.7 ) : vec2( 1.7, 1.0 ) ) );
  float vine = max( 1.0 - smoothstep( 0.05, 0.13, min( leaf, leaf2 ) ), 1.0 - smoothstep( 0.16, 0.30, bud ) );
  return max( strap, vine * 0.62 );
}
`;
/** A Pleroma stone with more said to it: `code` runs after its body (s, vWPos, normal, diffuseColor, roughnessFactor ... in scope).  `kind`: stones whose code is the same
 *  to the letter and differs only in the values of `uniforms` give the same kind, and share one shader; a number written into `code` costs a shader of its own, a second of the first visit. */
export function dressed(S, name, opts, tag, code, { pars = '', uniforms = {}, base = null, kind = tag } = {}) {
  const from = base || S.get(name, opts), first = from.onBeforeCompile, m = from.clone(), k = from.customProgramCacheKey(); m.name = tag; m.defines = { ...from.defines };
  m.onBeforeCompile = (sh, r) => { first.call(from, sh, r); Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', STARS_GLSL + pars + '\nvoid main() {').replace('#include <lights_physical_fragment>', `{ vec3 wN = inverseTransformDirection( normal, viewMatrix ); ${code} }\n#include <lights_physical_fragment>`); };
  m.customProgramCacheKey = () => kind + '|' + k; return m;
}
export const TILE = /* glsl */`
  void tile( vec2 q, float w, inout vec3 col, inout float rough, inout float metal, inout vec3 emis, float dark ){
    float id, d = zel( q, id ); vec2 fw = fwidth( q ); float px = max( length( fw ), 1e-5 ), lod = smoothstep( 0.18, 0.5, px ), t = hsh( floor( q ) + id * 7.1 ), u = hsh( floor( q * 7.0 ) + id );
    vec3 c = id < 0.5 ? vec3( 0.80, 0.76, 0.66 ) : id < 1.5 ? vec3( 0.016, 0.055, 0.40 ) : id < 2.5 ? vec3( 0.74, 0.71, 0.64 ) : id < 3.5 ? vec3( 0.72, 0.42, 0.10 ) : vec3( 0.02, 0.26, 0.36 );
    c *= 0.80 + 0.30 * t + 0.10 * u; float ln = ( 1.0 - smoothstep( w, w + px, d ) ) * min( 1.0, w * 2.5 / px + 0.25 );
    c = mix( c, vec3( 0.18, 0.20, 0.30 ), lod ); col = mix( mix( c, c * 0.12, dark ), vec3( 0.86, 0.55, 0.16 ), ln * ( 1.0 - lod * 0.5 ) ); rough = mix( 0.13 + 0.08 * u, 0.30, ln ); metal = ln * 0.55; emis = vec3( 0.86, 0.50, 0.12 ) * ln * 0.012;
  }`;

/** The wall: tile to 1.55 m, a gilt band, then plaster like lace, a lapis frieze under the vault.  `top` is where the wall ends. */
export function wallMaterial(S, top = 5.3) {
  const y = d => +(top - d).toFixed(2);
  return dressed(S, 'pearl', { glow: 0, vein: 0.2, lustre: 0.1, roughness: 0.55 }, 'palace-wall-' + top, /* glsl */`
    float side = step( abs( wN.z ), abs( wN.x ) ); vec2 q = vec2( mix( vWPos.x, vWPos.z, side ), vWPos.y ); vec3 T = side > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 ); float up = step( 0.6, abs( wN.y ) );
    if ( up < 0.5 ) {
      float y = q.y;
      if ( y < 1.50 ) { tile( vec2( q.x, y - 0.14 ) / 0.34, 0.022, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 ); if ( y < 0.14 ) { diffuseColor.rgb = vec3( 0.02, 0.05, 0.28 ); metalnessFactor = 0.0; roughnessFactor = 0.2; } }
      else if ( y > uWallY.y && y < uWallY.z ) tile( vec2( q.x, y - uWallY.y ) / 0.36, 0.028, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance, 0.0 );
      else if ( ( y < 1.62 ) || y > uWallY.x ) { diffuseColor.rgb = vec3( 0.80, 0.50, 0.15 ); metalnessFactor = 0.6; roughnessFactor = 0.32; }
      else {
        float cell = 0.62, px = max( length( fwidth( q ) ) / cell, 1e-4 ), e = max( 0.012, px * 0.7 ); vec2 g = q / cell; float h = gebs( g ), hx = gebs( g + vec2( e, 0.0 ) ), hy = gebs( g + vec2( 0.0, e ) ), keep = 1.0 - smoothstep( 0.05, 0.16, px );
        vec3 n = normalize( wN - ( T * ( hx - h ) + vec3( 0.0, hy - h, 0.0 ) ) / e * 0.085 * keep ); normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz );
        diffuseColor.rgb *= vec3( 0.93, 0.86, 0.75 ) * mix( 0.62, mix( 0.24, 1.0, smoothstep( 0.0, 0.9, h ) ), keep ); s.cav = max( s.cav, ( 1.0 - h ) * 0.55 * keep ); roughnessFactor = 0.6; s.f0 = 0.04; s.film = vec3( 1.0 );
      }
    }`, { pars: TILE + '\nuniform vec3 uWallY;', uniforms: { uWallY: { value: new THREE.Vector3(y(0.50), y(0.42), y(0.06)) } }, kind: 'palace-wall' });
}
export const plasterMaterial = (S, o = {}) => S.get('pearl', { glow: 0, vein: 0.15, lustre: 0.1, roughness: 0.55, color: 0xece4d8, ...o });
/** Cedar: long grain, dark, waxed. */
export const cedar = (S, color = 0x5a2f17) => dressed(S, 'pearl', { glow: 0, vein: 0, lustre: 0, color, roughness: 0.42 }, 'cedar-' + color, /* glsl */`
    vec4 a = texture( uNoiseA, vec2( vWPos.x + vWPos.z, vWPos.y * 0.16 ) * 1.7 ), b = texture( uNoiseA, vec2( vWPos.y * 0.9, ( vWPos.x - vWPos.z ) * 0.12 ) * 1.3 ); float g = mix( a.g, b.g, 0.5 );
    diffuseColor.rgb = uCedar * mix( 0.5, 1.6, g ); roughnessFactor = 0.36 + 0.2 * g; s.f0 = 0.04; s.film = vec3( 1.0 );`, { pars: 'uniform vec3 uCedar;', uniforms: { uCedar: { value: new THREE.Vector3(...new THREE.Color(color).toArray().map(x => +x.toFixed(4))) } }, kind: 'cedar' });

// ------------------------------------------------------------------ arches
/** The line of an arch, from the right foot over the top to the left foot: [x, y].  a: half the opening; h: where the curve begins to lean out;
 *  horse: how far it closes again below its middle (0..0.3); point: how pointed; lobes: 0 = smooth. */
export function archLine({ a = 1, h = 2, horse = 0.16, point = 0.10, lobes = 0, amp = 0.10, n = 96 }) {
  const R = a * (1 + horse), a0 = -Math.acos(clamp(a / R, -1, 1)), cy = h - Math.sin(a0) * R, pts = [[a, 0], [a, h]];
  for (let i = 1; i < n; i++) {
    const u = i / n, t = a0 + (Math.PI - 2 * a0) * u, x = Math.cos(t) * R, y = Math.sin(t) * R; let p = [x * (1 - point * 0.55 * Math.max(0, Math.sin(t))), y * (1 + point * (1 - Math.abs(Math.cos(t))) * 1.6)];
    if (lobes) { const w = Math.pow(Math.abs(Math.sin(u * lobes * Math.PI)), 0.62) * amp; const l = Math.hypot(p[0], p[1]) || 1; p = [p[0] * (1 + (w - amp * 0.55) / l), p[1] * (1 + (w - amp * 0.55) / l)]; }
    pts.push([p[0], cy + p[1]]);
  }
  pts.push([-a, h], [-a, 0]); return pts;
}
const holePath = (pts, x = 0, y = 0) => { const p = new THREE.Path(); pts.forEach(([X, Y], i) => i ? p.lineTo(x + X, y + Y) : p.moveTo(x + X, y + Y)); p.closePath(); return p; };
/** A wall along x, centred, its face at z = 0 looking to +z, `t` thick, with arched holes [{ x, y, line }].  -> { face, jamb } */
export function archWall({ w, h, t = 0.8, holes = [], back = true }) {
  const sh = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(p => new THREE.Vector2(...p)));
  // a door goes to the floor: the hole starts a hair above it, and a sill closes the gap
  for (const o of holes) sh.holes.push(holePath(o.line, o.x, Math.max(0.002, o.y || 0)));
  const f = prep(new THREE.ShapeGeometry(sh)), list = [f]; if (back) { const b = f.clone(); b.rotateY(Math.PI); b.scale(1, 1, 1); b.translate(0, 0, -t); if (holes.every(o => o.x === 0)) list.push(b); else { const c = f.clone(); c.translate(0, 0, -t); const N = c.attributes.normal; for (let i = 0; i < N.count; i++) N.setZ(i, -1); list.push(fixWinding(c)); } }
  const mb = new MeshBuilder(); for (const o of holes) strip(mb, o.line.map(([x, y]) => [x + o.x, y + (o.y || 0)]), 0, -t);
  return { face: merge(list), jamb: holes.length ? fixWinding(mb.build()) : null };
}
/** The inside of an opening: a ribbon along a line from z0 to z1, looking inward. */
export function strip(mb, line, z0, z1, occ = 0.1) {
  const cx = 0, n = line.length, mid = line.reduce((s, p) => s + p[0], 0) / n + cx; let my = Math.max(...line.map(p => p[1])) * 0.55;
  for (let i = 0; i < n - 1; i++) { const A = line[i], B = line[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); if (l < 1e-6) continue; let nx = -dy / l, ny = dx / l; if (nx * (mid - (A[0] + B[0]) / 2) + ny * (my - (A[1] + B[1]) / 2) < 0) { nx = -nx; ny = -ny; } if (i === 0 || i === n - 2) { nx = Math.sign(mid - A[0]); ny = 0; }
    const N = V(nx, ny, 0), a = mb.vv(V(A[0], A[1], z0), N, occ), b = mb.vv(V(B[0], B[1], z0), N, occ), c = mb.vv(V(B[0], B[1], z1), N, occ), d = mb.vv(V(A[0], A[1], z1), N, occ); mb.quad(a, b, c, d); }
}
/** A moulding that follows a line: `prof` = [[outward, forward] ...]. */
export function trim(line, prof, z = 0, closed = false) {
  const mb = new MeshBuilder(), n = line.length, nor = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  for (let k = 0; k < prof.length - 1; k++) { const [u0, w0] = prof[k], [u1, w1] = prof[k + 1], l = Math.hypot(u1 - u0, w1 - w0) || 1, no = -(w1 - w0) / l, nf = (u1 - u0) / l;
    for (let i = 0; i < n - 1; i++) { const q = [[i, u0, w0], [i + 1, u0, w0], [i + 1, u1, w1], [i, u1, w1]].map(([j, u, w]) => mb.v(line[j][0] + nor[j][0] * u, line[j][1] + nor[j][1] * u, z + w, nor[j][0] * no, nor[j][1] * no, nf, 0.05)); mb.quad(...q); } }
  return fixWinding(mb.build());
}
export const ROPE = [[0.0, 0.0], [0.0, 0.05], [0.02, 0.075], [0.055, 0.085], [0.09, 0.075], [0.11, 0.05], [0.11, 0.0]];

// ------------------------------------------------------------------ the honeycomb
/** One small niche, 1 wide, 1 high, 1 deep: open in front (+z), its hood leaning forward.  -> { shell, rim } */
export function niche({ nu = 8, nv = 7 } = {}) {
  const mb = new MeshBuilder(), half = v => 0.455 * (v < 0.36 ? 1 : Math.pow(Math.max(0, Math.cos((v - 0.36) / 0.60 * Math.PI / 2)), 0.72)), top = 0.96, P = (u, v) => { const f = u * Math.PI, a = half(v * top), d = 0.94 * (v < 0.3 ? 1 : Math.pow(Math.max(0, 1 - Math.pow((v - 0.3) / 0.7, 2)), 0.6)); return V(Math.cos(f) * a, v * top, -Math.sin(f) * d); };
  const e = 2e-3; mb.grid(nu, nv, (u, v) => { const uu = clamp(u, e, 1 - e), vv = clamp(v, e, 1 - e), n = P(uu + e, vv).sub(P(uu - e, vv)).cross(P(uu, vv + e).sub(P(uu, vv - e))); if (n.lengthSq() < 1e-16) n.set(0, -1, 1); n.normalize(); if (n.z < 0 && Math.abs(n.z) > 0.02 || (Math.abs(n.z) <= 0.02 && n.x * (u < 0.5 ? 1 : -1) > 0)) n.negate(); return { p: P(u, v), n, occ: 0.62 * Math.sin(u * Math.PI) * (0.55 + 0.45 * v) }; });
  const N = 14, f = V(0, 0, 1), L = []; for (let i = 0; i <= N; i++) { const v = i / N * top; L.push([half(v), v]); }
  for (let i = 0; i < N; i++) for (const s of [1, -1]) { const [a, y] = L[i], [b, Y] = L[i + 1]; mb.flat(V(s * a, y, 0), V(s * 0.5, y, 0), V(s * 0.5, Y, 0), V(s * b, Y, 0), [0, 0, 0, 0], 0, f); }
  mb.flat(V(-0.5, top, 0), V(0.5, top, 0), V(0.5, 1, 0), V(-0.5, 1, 0), [0, 0, 0, 0], 0, f);
  const line = [...L.map(([a, y]) => [a, y]), ...L.slice(0, -1).reverse().map(([a, y]) => [-a, y])];
  return { shell: fixWinding(mb.build()), rim: trim(line, [[-0.012, 0.0], [-0.012, 0.03], [0.03, 0.03], [0.03, 0.0]], 0.005) };
}
/** Rows of niches stepping inward and up.  path(k, u) -> [x, z] for row k (0 = the wall), u in 0..1 round the room; ys: heights of the rows.
 *  -> { cells: Matrix4[], back: geometry }.  width: how wide a niche is, about. */
export function honeycomb({ path, ys, width = 0.42, skip = () => false }) {
  const cells = [], mb = new MeshBuilder(), K = ys.length - 1;
  for (let k = 0; k < K; k++) {
    const M = 480, P = []; for (let i = 0; i <= M; i++) P.push(path(k + 1, i / M)); const len = [0]; for (let i = 0; i < M; i++) len.push(len[i] + Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]));
    const L = len[M], n = Math.max(8, Math.round(L / width / 8) * 8), w = L / n, h = ys[k + 1] - ys[k], at = s => { s = ((s % L) + L) % L; let i = 0, j = M; while (j - i > 1) { const m = (i + j) >> 1; if (len[m] <= s) i = m; else j = m; } return (i + (s - len[i]) / Math.max(1e-9, len[i + 1] - len[i])) / M; };
    for (let c = 0; c < n; c++) {
      const s = (c + (k % 2) * 0.5) * w, u = at(s), p = path(k + 1, u), a = path(k + 1, at(s - w * 0.45)), b = path(k + 1, at(s + w * 0.45)), t = V(b[0] - a[0], 0, b[1] - a[1]).normalize(), inn = V(t.z, 0, -t.x); if (inn.x * p[0] + inn.z * p[1] > 0) { inn.negate(); }
      if (skip(k, p)) continue; const q = path(k, u), d = Math.max(0.16, Math.abs((q[0] - p[0]) * inn.x + (q[1] - p[1]) * inn.z) + 0.05), X = V(0, 1, 0).cross(inn);
      cells.push(new THREE.Matrix4().makeBasis(X.multiplyScalar(w * 1.004), V(0, h, 0), inn.clone().multiplyScalar(d)).setPosition(p[0], ys[k], p[1]));
    }
    const S = 160; for (let i = 0; i < S; i++) { const u0 = i / S, u1 = (i + 1) / S, a = path(k, u0), b = path(k, u1), c = path(k + 1, u0), d = path(k + 1, u1), out = 0.17, g = ([x, z], o) => { const l = Math.hypot(x, z); return [x * (1 + o / l), z * (1 + o / l)]; }, A = g(a, out), B = g(b, out);
      mb.flat(V(A[0], ys[k], A[1]), V(B[0], ys[k], B[1]), V(B[0], ys[k + 1], B[1]), V(A[0], ys[k + 1], A[1]), [0.6, 0.6, 0.6, 0.6], 0, V(-A[0], 0, -A[1])); mb.flat(V(A[0], ys[k + 1], A[1]), V(B[0], ys[k + 1], B[1]), V(d[0], ys[k + 1], d[1]), V(c[0], ys[k + 1], c[1]), [0.6, 0.6, 0.3, 0.3], 0, V(0, -1, 0)); }
  }
  return { cells, back: mb.build() };
}
export const rectRound = (hw, hd, r, K) => (k, u) => { const a = u * TAU, c = Math.cos(a), s = Math.sin(a), R = Math.min(hw / Math.max(1e-6, Math.abs(c)), hd / Math.max(1e-6, Math.abs(s))), t = Math.pow(k / K, 0.8), q = lerp(R, r, t); return [c * q, s * q]; };

// ------------------------------------------------------------------ a dome of crossing ribs with a star in every kite
/** radius, height, springY, eye (radius of the opening), m kites round.  -> { shell, ribs, stars: Matrix4[] } */
export function kiteDome({ radius = 5.5, height = 4.6, y = 7, eye = 0.85, m = 24, rib = 0.075, depth = 0.10 }) {
  const P = (ph, th, o = 0) => { const n = V(Math.cos(ph) * Math.cos(th) / radius, Math.sin(ph) / height, Math.cos(ph) * Math.sin(th) / radius).normalize(), p = V(radius * Math.cos(ph) * Math.cos(th), y + height * Math.sin(ph), radius * Math.cos(ph) * Math.sin(th)); return { p: p.addScaledVector(n, -o), n: n.clone().negate() }; };
  const top = Math.acos(eye / radius), dv = TAU / m / 2, rows = [0]; { let ph = 0; while (ph < top) { const ds = dv * Math.cos(ph) * radius, l = Math.hypot(radius * Math.sin(ph), height * Math.cos(ph)); ph += ds / l * 1.12; rows.push(ph); } const f = top / rows[rows.length - 1]; for (let i = 0; i < rows.length; i++) rows[i] *= f; }
  const shell = new MeshBuilder(); shell.grid(96, 24, (u, v) => { const q = P(v * top, u * TAU, 0); return { p: q.p, n: q.n, occ: 0.25 }; });
  const ribs = new MeshBuilder(), J = rows.length - 1, seg = (A, B, w0, w1) => { const t = B.p.clone().sub(A.p).normalize(), s0 = A.n.clone().cross(t).normalize(), s1 = B.n.clone().cross(t).normalize(), q = (X, s, w, d) => X.p.clone().addScaledVector(s, w).addScaledVector(X.n, d);
    for (const s of [1, -1]) ribs.flat(q(A, s0, s * w0, 0), q(B, s1, s * w1, 0), q(B, s1, s * w1 * 0.6, depth), q(A, s0, s * w0 * 0.6, depth), [0.5, 0.5, 0, 0], 0, s0.clone().multiplyScalar(s)); ribs.flat(q(A, s0, -w0 * 0.6, depth), q(A, s0, w0 * 0.6, depth), q(B, s1, w1 * 0.6, depth), q(B, s1, -w1 * 0.6, depth), [0, 0, 0, 0], 0, A.n); };
  const stars = [], wide = ph => rib * (0.35 + 0.65 * Math.cos(ph));
  for (let j = 0; j < J; j++) for (let i = 0; i < m; i++) for (const s of [1, -1]) { const t0 = (i + (j % 2) * 0.5) * TAU / m, t1 = t0 + s * TAU / m / 2; seg(P(rows[j], t0), P(rows[j + 1], t1), wide(rows[j]), wide(rows[j + 1])); }
  for (let j = 1; j < J; j++) for (let i = 0; i < m; i++) { const th = (i + ((j + 1) % 2) * 0.5) * TAU / m, q = P(rows[j], th, 0.03), r = radius * Math.cos(rows[j]) * TAU / m * 0.20, z = q.n, X = V(-Math.sin(th), 0, Math.cos(th)), Y = z.clone().cross(X); stars.push(new THREE.Matrix4().makeBasis(X.multiplyScalar(r), Y.multiplyScalar(r), z.clone().multiplyScalar(r)).setPosition(q.p)); }
  return { shell: fixWinding(shell.build()), ribs: fixWinding(ribs.build()), stars };
}
export function starGeometry(points = 8, inner = 0.42, depth = 0.10) { const sh = new THREE.Shape(); for (let k = 0; k <= points * 2; k++) { const a = k / points * Math.PI, r = k % 2 ? inner : 1; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(1, 0); } return prep(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.10, bevelSegments: 1 })); }

// ------------------------------------------------------------------ silk
/** Silk: sheer, brighter where it folds; light comes through it as well as off it.  aOcc.y: how much a point sways. */
export function silkMaterial(S, { color = 0xf4ecdf, sheer = 0.55, tag = 'silk', glow = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: false }); m.name = tag;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uNoiseA: S.uniforms.uNoiseA, uTime: S.uniforms.uTime, uSheer: { value: sheer }, uThru: { value: glow } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOcc; uniform float uTime; varying vec3 vSP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = position; transformed += normal * aOcc.y * 0.10 * sin( uTime * 0.9 + position.y * 1.7 + position.x * 1.3 );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoiseA; uniform float uSheer, uThru; varying vec3 vSP;\n#define SILK')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void RE_Direct_Silk( const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial mt, inout ReflectedLight rl ) {
          float c = dot( gn, L.direction ); vec3 h = normalize( L.direction + gv ); float nh = abs( dot( gn, h ) );
          rl.directDiffuse += L.color * mt.diffuseColor * RECIPROCAL_PI * ( 0.42 * abs( c ) + 0.30 + uThru * 0.35 * pow( max( dot( - gv, L.direction ), 0.0 ), 3.0 ) );
          rl.directSpecular += L.color * 0.05 * pow( nh, 26.0 ) * ( 0.4 + 0.6 * abs( c ) ); }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Silk`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { float g = abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); diffuseColor.a = 1.0 - pow( 1.0 - uSheer, 1.0 / max( g, 0.16 ) ); float w = texture( uNoiseA, vSP.xy * 1.6 + vSP.z ).g; diffuseColor.rgb *= 0.92 + 0.16 * w; }`); };
  m.customProgramCacheKey = () => 'silk-' + tag; return m;
}
/** A cloth from a function: f(u, v) -> Vector3; its normals are its own.  sway(u, v): how much it moves. */
export function cloth(nu, nv, f, sway = () => 0) {
  const mb = new MeshBuilder(), e = 1.5e-3;
  mb.grid(nu, nv, (u, v) => { const a = clamp(u - e, 0, 1), b = clamp(u + e, 0, 1), c = clamp(v - e, 0, 1), d = clamp(v + e, 0, 1), n = f(b, v).sub(f(a, v)).cross(f(u, d).sub(f(u, c))); if (n.lengthSq() < 1e-18) n.set(0, 1, 0); return { p: f(u, v), n: n.normalize(), occ: 0, wea: sway(u, v) }; });
  return mb.build();
}
/** A cushion: a soft box, its corners drawn out. */
export function cushion(w = 0.7, h = 0.24, d = 0.5, seed = 1) {
  const g = prep(new THREE.SphereGeometry(1, 40, 28)), p = g.attributes.position, r = mulberry32(seed), ph = r() * 6; const sg = (x, k) => Math.sign(x) * Math.pow(Math.abs(x), k);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), X = sg(x, 0.62), Z = sg(z, 0.62), c = Math.abs(X * Z), edge = Math.pow(Math.max(Math.abs(X), Math.abs(Z)), 6); const cr = 0.035 * Math.sin(X * 9 + ph) * edge + 0.03 * Math.sin(Z * 8 + ph * 2) * edge; p.setXYZ(i, X * w / 2 * (1 + 0.10 * c), y * h / 2 * (1 - 0.55 * edge) * (1 + cr * 6), Z * d / 2 * (1 + 0.10 * c)); }
  g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ lamps
/** A hanging lamp of pierced brass, 1 unit from neck to foot.  -> { body, solid } (body carries the holes) */
export function lantern() {
  const b = new Profile(0.10, 0, 6); b.to(0.13, 0.06).ovolo(0.22, 0.24).cyma(0.26, -0.10).to(0.24, 0.60).to(0.15, 0.80); const body = lathe([[0.10, 0.10, 0, true], [0.26, 0.17, 0, false], [0.37, 0.29, 0, false], [0.41, 0.42, 0, false], [0.37, 0.55, 0, false], [0.27, 0.66, 0, false], [0.18, 0.73, 0, false], [0.13, 0.82, 0, true]], 48);
  const s = [lathe([[0.001, -0.12, 0, true], [0.03, -0.08, 0, false], [0.012, -0.02, 0, true], [0.05, 0.02, 0, false], [0.09, 0.05, 0, true], [0.11, 0.10, 0, true]], 24), lathe([[0.42, 0.40, 0, true], [0.435, 0.42, 0, false], [0.42, 0.44, 0, true]], 48), lathe([[0.14, 0.81, 0, true], [0.16, 0.84, 0, true], [0.10, 0.90, 0, false], [0.05, 0.96, 0, false], [0.012, 1.0, 0, true]], 24)];
  return { body, solid: merge(s) };
}
/** Its skin: brass, and light behind the holes. */
export const lanternMaterial = (S, colour = 0xffa040, k = 2.2) => dressed(S, 'gold', { roughness: 0.3 }, 'lantern', /* glsl */`
    vec2 q = vec2( atan( vLan.z, vLan.x ) / 6.2831853 * 14.0, vLan.y * 5.4 ); float px = length( vec2( dFdx( vLan.y ), dFdy( vLan.y ) ) ) * 5.4; float hole = mix( pierced( q, clamp( px, 0.01, 0.2 ) ), 0.5, smoothstep( 0.2, 0.6, px ) ) * smoothstep( 0.10, 0.14, vLan.y ) * smoothstep( 0.80, 0.72, vLan.y );
    float hot = exp( - pow( abs( vLan.y - 0.38 ) * 4.0, 2.0 ) ); totalEmissiveRadiance += uLanC * hole * ( 0.35 + hot ); diffuseColor.rgb *= 1.0 - hole * 0.9; metalnessFactor *= 1.0 - hole;`, { pars: 'varying vec3 vLan; uniform vec3 uLanC;', uniforms: { uLanC: { value: new THREE.Color(colour).multiplyScalar(k) } } });
export function giveLocal(m) { const b = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { b(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLan = position;'); }; return m; }
/** In a lampLight body: a lamp whose light falls through its holes. */
export const PIERCED_LAMP = /* glsl */`
  #define starLamp( at, col, reach, turn ) { vec3 dq = P - ( at ); float dl = length( dq ); vec3 dn = dq / dl; vec2 sq = vec2( ( atan( dn.z, dn.x ) + turn ) / 6.2831853 * 14.0, asin( clamp( dn.y, -1.0, 1.0 ) ) * 14.0 / 6.2831853 ); float hol = pierced( sq, 0.05 ); hol = mix( hol, 0.4, smoothstep( 0.72, 0.95, abs( dn.y ) ) ); lamp( at, ( col ) * ( 0.05 + 1.9 * hol * hol ), reach ); }`;
