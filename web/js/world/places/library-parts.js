// Pieces of the Grand Library: a wall of closed blank books as one shader, real books for what is near, the alcove, the great
// figure (the shadow of the 120-cell), a reading desk.  Metres; nothing random without a seed; no writing anywhere.
import { THREE } from '../../core/engine.js';
import { MeshBuilder, Profile, lathe, merge, place, prep, box, cyl, fixWinding, mulberry32, TAU } from '../../core/geo.js';
import { NOISE_PARS } from '../../core/glsl.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const BINDINGS = [0x1b3aa0, 0x16307f, 0x7c1620, 0x5e0f18, 0xe8dcc4, 0xd6c6a6, 0x1d4a35, 0x8a5a22];      // lapis, oxblood, vellum, green, tan calf

/** Books as a surface.  Geometry carries aBook = ( metres along the shelf, metres above its foot, seed ).  One draw for a hundred thousand books:
 *  close by each has a round back, gold bands and a shadow over its head; far off only the sets keep their colour. */
export function bookWall(S, { pitch = 0.8, width = 0.17 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0 }); m.name = 'books';
  const pal = BINDINGS.map(c => { const k = new THREE.Color(c); return `vec3( ${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)} )`; });
  m.customProgramCacheKey = () => 'library-books';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNoiseA: S.uniforms.uNoiseA, uNoiseN: S.uniforms.uNoiseN, uShelf: { value: new THREE.Vector2(pitch, width) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBook; varying vec3 vB; varying vec3 vTan; flat varying float vShelf;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vB = aBook; vec3 tg = normalize( cross( vec3( 0.0, 1.0, 0.0 ), normal ) );
        #ifdef USE_INSTANCING
          vB.z += instanceMatrix[3][0] * 1.37 + instanceMatrix[3][2] * 0.71 + instanceMatrix[3][1]; tg = mat3( instanceMatrix ) * tg;
        #endif
        vShelf = floor( vB.z * 3.0 + 0.01 ); vTan = normalize( normalMatrix * tg );`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vB; varying vec3 vTan; flat varying float vShelf; uniform vec2 uShelf; ${NOISE_PARS}
      vec3 binding( float h ){ ${pal.map((p, i) => i < pal.length - 1 ? `if ( h < ${((i + 1) / pal.length).toFixed(4)} ) return ${p};` : `return ${p};`).join(' ')} }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float bAO = 1.0;
      {
        float row = floor( vB.y / uShelf.x ), fy = fract( vB.y / uShelf.x ) * uShelf.x, seed = vShelf + row * 17.0;       // flat, see library/books.js
       
        float u = vB.x / uShelf.y + hash12( vec2( seed, 2.0 ) ) * 9.0, px = fwidth( u ), far = smoothstep( 0.30, 0.85, px ), py = fwidth( vB.y );
        float i = floor( u ); float a = i + 0.55 * ( hash12( vec2( i, seed ) ) - 0.5 ); if ( u < a ) { i -= 1.0; a = i + 0.55 * ( hash12( vec2( i, seed ) ) - 0.5 ); }
        float b = i + 1.0 + 0.55 * ( hash12( vec2( i + 1.0, seed ) ) - 0.5 ), x = clamp( ( u - a ) / ( b - a ), 0.0, 1.0 );
        // sets of the same binding, six to fifteen in a row, and now and then a stranger among them
        float s1 = u / 11.0, si = floor( s1 + 0.4 * sin( s1 * 5.1 + seed ) ), hs = hash12( vec2( si, seed + 5.0 ) ), own = hash12( vec2( i + 31.0, seed ) );
        vec3 setC = binding( hs ), c = own > 0.88 ? binding( fract( own * 97.0 ) ) : setC * ( 0.78 + 0.44 * hash12( vec2( i, seed + 8.0 ) ) );
        float tall = uShelf.x * mix( 0.66, 0.84, hash12( vec2( si + 3.0, seed ) ) ) * ( own > 0.8 ? 0.90 : 1.0 ), none = step( 0.965, hash12( vec2( i + 7.0, seed + 1.0 ) ) );
        float h = ( fy - 0.05 ) / tall, over = smoothstep( 1.0 - py / tall, 1.0 + py / tall, h );
        float band = 0.0; vec4 at = vec4( 0.10, 0.27, 0.73, 0.90 ); vec4 d = abs( vec4( h ) - at ) * tall; band = max( max( 1.0 - smoothstep( 0.008, 0.008 + py, d.x ), 1.0 - smoothstep( 0.008, 0.008 + py, d.w ) ), max( 1.0 - smoothstep( 0.006, 0.006 + py, d.y ), 1.0 - smoothstep( 0.006, 0.006 + py, d.z ) ) ) * min( 1.0, 0.02 / py );
        band *= step( 0.35, hash12( vec2( si + 9.0, seed ) ) );
        float side = smoothstep( 0.0, 0.16, x ) * smoothstep( 1.0, 0.84, x );
        vec3 cc = mix( c * mix( 0.35, 1.0, side ), setC * 0.72, far ); cc = mix( cc, vec3( 0.80, 0.52, 0.16 ), band * 0.85 ); metalnessFactor = band * 0.7; roughnessFactor = mix( 0.52, 0.3, band );
        // the dark over the heads, the missing ones, the boards
        float gap = max( over, none * ( 1.0 - far ) ); cc = mix( cc, vec3( 0.012, 0.009, 0.008 ), gap ); metalnessFactor *= 1.0 - gap;
        float board = 1.0 - smoothstep( 0.05, 0.05 + py, fy ); cc = mix( cc, vec3( 0.30, 0.17, 0.075 ), board ); metalnessFactor = mix( metalnessFactor, 0.0, board );
        diffuseColor.rgb = cc; bAO = mix( 1.0, 0.55, smoothstep( 0.45, 1.0, fy / uShelf.x ) ) * mix( 1.0, 0.6, gap );
        float k = ( x - 0.5 ) * 1.5 * ( 1.0 - far ) * ( 1.0 - gap ) * ( 1.0 - board ); normal = normalize( normal + vTan * k );
      }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= bAO; reflectedLight.indirectSpecular *= bAO * 0.5; reflectedLight.directDiffuse *= mix( 1.0, bAO, 0.7 ); reflectedLight.directSpecular *= bAO;');
  };
  return m;
}
/** MeshBuilder for book surfaces: quads with ( along, height, seed ). */
export class BookPanels {
  constructor() { this.p = []; this.n = []; this.b = []; this.i = []; }
  quad(A, B, C, D, N, u0, u1, v0, v1, seed) { const k = this.p.length / 3; for (const [P, u, v] of [[A, u0, v0], [B, u1, v0], [C, u1, v1], [D, u0, v1]]) { this.p.push(P.x, P.y, P.z); this.n.push(N.x, N.y, N.z); this.b.push(u, v, seed); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  /** round a hall, facing its axis */
  arc(r, a0, a1, y0, y1, seed, segs = 2) { for (let s = 0; s < segs; s++) { const a = a0 + (a1 - a0) * s / segs, b = a0 + (a1 - a0) * (s + 1) / segs, m = (a + b) / 2, P = (t, y) => V(Math.cos(t) * r, y, Math.sin(t) * r); this.quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), V(-Math.cos(m), 0, -Math.sin(m)), a * r, b * r, 0, y1 - y0, seed); } }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aBook', new THREE.Float32BufferAttribute(this.b, 3)); g.setIndex(this.i);
    return fixWinding(g);
  }
}

/** One closed book standing: spine toward +z, 1 x 1 x 1 (width x, height y, depth z), to be scaled.  Boards and raised bands. */
export function bookGeometry() {
  const mb = new MeshBuilder(), N = 6, bands = [0, 0.10, 0.12, 0.27, 0.29, 0.71, 0.73, 0.88, 0.90, 1.0];
  for (let j = 0; j < bands.length - 1; j++) for (let i = 0; i < N; i++) {
    const f = s => { const a = -Math.PI / 2 + Math.PI * s / N, r = j % 2 ? 1.05 : 1; return { x: Math.sin(a) * 0.5, z: 0.5 + Math.cos(a) * 0.16 * r, n: V(Math.sin(a), 0, Math.cos(a) * 1.1).normalize() }; };
    const A = f(i), B = f(i + 1); const q = [mb.v(A.x, bands[j], A.z, A.n.x, 0, A.n.z), mb.v(B.x, bands[j], B.z, B.n.x, 0, B.n.z), mb.v(B.x, bands[j + 1], B.z, B.n.x, 0, B.n.z), mb.v(A.x, bands[j + 1], A.z, A.n.x, 0, A.n.z)]; mb.quad(...q);
  }
  for (const s of [-1, 1]) mb.flat(V(s * 0.5, 0, -0.5), V(s * 0.5, 0, 0.5), V(s * 0.5, 1, 0.5), V(s * 0.5, 1, -0.5), [0.3, 0.1, 0, 0.1], 0, V(s, 0, 0));
  mb.flat(V(-0.5, 1, -0.5), V(0.5, 1, -0.5), V(0.5, 1, 0.5), V(-0.5, 1, 0.5), [0, 0, 0, 0], 0, V(0, 1, 0));
  return fixWinding(mb.build());
}
/** Gold bands for the same book, a separate draw. */
export function bookBands() {
  const mb = new MeshBuilder(), N = 6;
  for (const [y0, y1] of [[0.10, 0.12], [0.27, 0.29], [0.71, 0.73], [0.88, 0.90]]) for (let i = 0; i < N; i++) {
    const f = s => { const a = -Math.PI / 2 + Math.PI * s / N; return { x: Math.sin(a) * 0.502, z: 0.5 + Math.cos(a) * 0.178, n: V(Math.sin(a), 0, Math.cos(a)).normalize() }; }, A = f(i), B = f(i + 1);
    mb.quad(mb.v(A.x, y0, A.z, A.n.x, 0, A.n.z), mb.v(B.x, y0, B.z, B.n.x, 0, B.n.z), mb.v(B.x, y1, B.z, B.n.x, 0, B.n.z), mb.v(A.x, y1, A.z, A.n.x, 0, A.n.z));
  }
  return fixWinding(mb.build());
}

/** The alcove: an arched opening in one bay of the wall, W wide in all, from y = 0 (its sill) to H; behind it a small room of books, `deep` metres.
 *  Local: the wall's face is z = 0, the hall lies toward +z, the room goes to -z.  Returns { stone, gold, books }. */
export function alcove({ W = 4, H = 5.35, open = 2.7, spring = 3.35, deep = 2.6, back = true } = {}) {
  const mb = new MeshBuilder(), r = open / 2, n = 14, toward = V(0, 0, 1), P = (x, y, z) => V(x, y, z), arc = k => [r * Math.cos(Math.PI * k / n), spring + r * Math.sin(Math.PI * k / n)];
  for (const s of [-1, 1]) mb.flat(P(s * r, 0, 0), P(s * W / 2, 0, 0), P(s * W / 2, spring, 0), P(s * r, spring, 0), [0.3, 0.3, 0, 0], 0, toward);
  for (let k = 0; k < n; k++) { const [x0, y0] = arc(k), [x1, y1] = arc(k + 1), t = u => W / 2 - W * u / n; mb.flat(P(x0, y0, 0), P(t(k), H, 0), P(t(k + 1), H, 0), P(x1, y1, 0), [0, 0, 0, 0], 0, toward); if (k === 0) mb.flat(P(r, spring, 0), P(W / 2, spring, 0), P(W / 2, H, 0), P(W / 2, H, 0), [0, 0, 0, 0], 0, toward); if (k === n - 1) mb.flat(P(-r, spring, 0), P(-W / 2, spring, 0), P(-W / 2, H, 0), P(-W / 2, H, 0), [0, 0, 0, 0], 0, toward); }
  for (let k = 0; k < n; k++) { const [x0, y0] = arc(k), [x1, y1] = arc(k + 1), c = V(0, spring, -deep / 2); const m = V((x0 + x1) / 2, (y0 + y1) / 2, -deep / 2); mb.flat(P(x0, y0, 0), P(x1, y1, 0), P(x1, y1, -deep), P(x0, y0, -deep), [0.1, 0.1, 0.5, 0.5], 0, c.sub(m)); }
  const jamb = back ? 0.5 : deep; for (const s of [-1, 1]) mb.flat(P(s * r, 0, 0), P(s * r, 0, -jamb), P(s * r, spring, -jamb), P(s * r, spring, 0), [0.4, 0.4, 0, 0], 0, V(-s, 0, 0));
  mb.flat(P(-r, 0.001, 0), P(r, 0.001, 0), P(r, 0.001, -deep), P(-r, 0.001, -deep), [0.1, 0.1, 0.5, 0.5], 0, V(0, 1, 0));
  if (back) { const c = mb.count; for (let k = 0; k <= n; k++) { const [x, y] = arc(k); mb.v(x, y, -deep, 0, 0, 1, 0.3); } const o = mb.v(0, spring, -deep, 0, 0, 1, 0.3); for (let k = 0; k < n; k++) mb.tri(o, c + k, c + k + 1); }
  const stone = fixWinding(mb.build()), bp = new BookPanels();
  bp.quad(P(-r, 0.1, -deep + 0.02), P(r, 0.1, -deep + 0.02), P(r, spring, -deep + 0.02), P(-r, spring, -deep + 0.02), V(0, 0, 1), 0, open, 0, spring - 0.1, 1.2);
  for (const s of [-1, 1]) bp.quad(P(s * (r - 0.02), 0.1, -0.5), P(s * (r - 0.02), 0.1, -deep), P(s * (r - 0.02), spring, -deep), P(s * (r - 0.02), spring, -0.5), V(-s, 0, 0), 0, deep - 0.5, 0, spring - 0.1, 3.3 + s);
  // the gilt line round the arch, and an impost.  `back` false: a window, open through the wall (and no books)
  const g = new MeshBuilder(), w = 0.13; const ring = (k, rr, z) => { const a = Math.PI * k / 20; return V(Math.cos(a) * rr, spring + Math.sin(a) * rr, z); };
  for (let k = 0; k < 20; k++) { g.flat(ring(k, r, 0.07), ring(k, r + w, 0.07), ring(k + 1, r + w, 0.07), ring(k + 1, r, 0.07), [0, 0, 0, 0], 0, toward); g.flat(ring(k, r + w, 0), ring(k, r + w, 0.07), ring(k + 1, r + w, 0.07), ring(k + 1, r + w, 0), [0, 0, 0, 0], 0, ring(k + 0.5, 1, 0).setY(Math.sin(Math.PI * k / 20))); g.flat(ring(k, r, 0), ring(k, r, 0.07), ring(k + 1, r, 0.07), ring(k + 1, r, 0), [0, 0, 0, 0], 0, V(0, -1, 0)); }
  const gold = merge([fixWinding(g.build()), ...[-1, 1].map(s => place(box(0.34, 0.16, 0.3), [s * (r + 0.05), spring - 0.16, 0]))]);
  return { stone, gold, books: bp.build() };
}

/** The shadow in our space of the 120-cell: 600 corners, 1,200 edges, drawn as the arcs they are.  `eye` just over 1 opens it like a flower. */
export function cell120({ radius = 20, eye = 1.12, tube = 0.10, arc = 4, sides = 5, turn = [0.35, 0.2, 0.0] } = {}) {
  const ph = (1 + Math.sqrt(5)) / 2, p2 = ph * ph, ip = 1 / ph, ip2 = ip * ip, s5 = Math.sqrt(5), set = new Map();
  const add = v => { const k = v.map(c => (Math.abs(c) < 1e-9 ? 0 : c).toFixed(4)).join(); if (!set.has(k)) set.set(k, v); };
  const perms = (all) => { const r = []; const go = (a, m) => { if (!a.length) r.push(m); a.forEach((x, i) => go([...a.slice(0, i), ...a.slice(i + 1)], [...m, x])); }; go([0, 1, 2, 3], []); if (all) return r; return r.filter(p => { let inv = 0; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (p[i] > p[j]) inv++; return inv % 2 === 0; }); };
  const P0 = perms(true), P1 = perms(false);
  for (const [v, all] of [[[0, 0, 2, 2], 1], [[1, 1, 1, s5], 1], [[ip2, ph, ph, ph], 1], [[ip, ip, ip, p2], 1], [[0, ip2, 1, p2], 0], [[0, ip, ph, s5], 0], [[ip, 1, ph, 2], 0]])
    for (const p of all ? P0 : P1) for (let s = 0; s < 16; s++) add(p.map((i, k) => v[i] * ((s >> k) & 1 ? -1 : 1)));
  const R = Math.sqrt(8), rot = (v, i, j, a) => { const c = Math.cos(a), s = Math.sin(a), x = v[i], y = v[j]; v[i] = x * c - y * s; v[j] = x * s + y * c; };
  const pts = [...set.values()].map(v => { const w = v.map(c => c / R); rot(w, 0, 3, turn[0]); rot(w, 1, 3, turn[1]); rot(w, 2, 3, turn[2]); return w; });
  const el = (3 - s5) / R, edges = []; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { let d = 0; for (let k = 0; k < 4; k++) d += (pts[i][k] - pts[j][k]) ** 2; if (Math.abs(Math.sqrt(d) - el) < 1e-3) edges.push([i, j]); }
  const shadow = w => { const l = Math.hypot(...w), k = 1 / (eye - w[3] / l); return { p: V(w[0] / l * k, w[1] / l * k, w[2] / l * k), k }; };
  let far = 0; for (const p of pts) far = Math.max(far, shadow(p).p.length()); const sc = radius / far;
  const mb = new MeshBuilder(), up = V(0.31, 0.9, 0.17).normalize();
  for (const [i, j] of edges) {
    const base = mb.count;
    for (let s = 0; s <= arc; s++) {
      const u = s / arc, at = t => shadow(pts[i].map((c, k) => c + (pts[j][k] - c) * t)), A = at(u), T = at(Math.min(1, u + 0.02)).p.sub(at(Math.max(0, u - 0.02)).p).normalize(), X = V(0, 0, 0).crossVectors(T, up).normalize(), Y = V(0, 0, 0).crossVectors(T, X), rr = tube * Math.min(2.4, 0.35 + A.k * 0.32);
      for (let q = 0; q < sides; q++) { const a = q / sides * TAU, n = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)), p = A.p.clone().multiplyScalar(sc).addScaledVector(n, rr); mb.vv(p, n); }
    }
    for (let s = 0; s < arc; s++) for (let q = 0; q < sides; q++) { const a = base + s * sides + q, b = base + s * sides + (q + 1) % sides; mb.quad(a, b, b + sides, a + sides); }
  }
  return { geometry: fixWinding(mb.build()), corners: pts.length, edges: edges.length };
}

/** An open book, blank: two leaves of pages that swell from the fold.  Lies on y = 0, 0.9 x 0.62 m, its foot toward +z.  { pages, cover } */
export function openBook({ w = 0.46, h = 0.62, t = 0.055 } = {}) {
  const mb = new MeshBuilder(), f = u => t * (0.35 + 0.95 * Math.pow(Math.sin(Math.min(1, u * 1.25 + 0.05) * Math.PI * 0.62), 1.2)) * (1 - 0.45 * u);
  for (const s of [-1, 1]) {
    mb.grid(12, 2, (u, v) => { const e = 0.01, d = (f(Math.min(1, u + e)) - f(Math.max(0, u - e))) / (2 * e * w); return { p: V(s * u * w, 0.015 + f(u), (v - 0.5) * h), n: V(-s * d, 1, 0).normalize(), occ: 0.7 * Math.exp(-u * 14) }; });
    for (const z of [-1, 1]) for (let i = 0; i < 12; i++) { const a = i / 12, b = (i + 1) / 12; mb.flat(V(s * a * w, 0.015, z * h / 2), V(s * b * w, 0.015, z * h / 2), V(s * b * w, 0.015 + f(b), z * h / 2), V(s * a * w, 0.015 + f(a), z * h / 2), [0.4, 0.4, 0.1, 0.1], 0, V(0, 0, z)); }
    mb.flat(V(s * w, 0.015, -h / 2), V(s * w, 0.015, h / 2), V(s * w, 0.015 + f(1), h / 2), V(s * w, 0.015 + f(1), -h / 2), [0.4, 0.4, 0.1, 0.1], 0, V(s, 0, 0));
  }
  return { pages: fixWinding(mb.build()), cover: box(w * 2 + 0.05, 0.015, h + 0.04) };
}
/** A desk to stand at: a marble foot, a slanted top with a ledge.  Reader toward +z. */
export function lectern({ h = 1.12, w = 1.25, d = 0.78, slope = 0.32 } = {}) {
  const p = new Profile(0.36, 0, 4); p.up(0.10).torus(0.10, 0.03).to(0.20, p.y).cavetto(0.10, -0.05).to(0.12, h * 0.55).to(0.14, h - 0.24).ovolo(0.14, 0.16).up(0.05).to(0, p.y);
  return { stone: merge([lathe(p, 28), place(box(0.86, 0.08, 0.86), [0, -0.0, 0])]), top: merge([place(box(w, 0.055, d), [0, h - 0.06, 0], [slope, 0, 0]), place(box(w, 0.05, 0.035), [0, h - 0.06 - Math.sin(slope) * d / 2 + 0.05, Math.cos(slope) * d / 2], [slope, 0, 0])]), slope, y: h - 0.005 };
}
/** An oil lamp on a tall slender stand, `h` to its flame.  Bronze. */
export function lampStand(h = 1.7) {
  const p = new Profile(0.17, 0, 3); p.up(0.03).ovolo(0.05, -0.04).cavetto(0.07, -0.10).to(0.016, 0.16).to(0.014, h * 0.5).torus(0.05, 0.014).to(0.012, h - 0.16).cavetto(0.06, 0.07).torus(0.035, 0.02).to(0.055, p.y).to(0, p.y - 0.01);
  return lathe(p, 14);
}
/** Real books, for the shelves one can touch: fills shelves along x (0 .. length), returns matrices and colours by seed.  `turn` maps a local point and yaw into the world. */
export function shelve({ length, y0, rows, pitch = 0.8, seed = 1, z = 0, frame }) {
  const rnd = mulberry32(seed), out = [], M = new THREE.Matrix4(), col = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    let x = 0.03, left = 0, c = 0, tall = 0.6, wide = 0.15;
    while (x < length - 0.08) {
      if (left <= 0) { left = 4 + Math.floor(rnd() * 11); c = Math.floor(rnd() * BINDINGS.length); tall = pitch * (0.66 + rnd() * 0.18); wide = 0.085 + rnd() * 0.11; if (rnd() < 0.10) { x += 0.15 + rnd() * 0.4; continue; } }
      left--; const w = wide * (0.8 + rnd() * 0.45), h = tall * (0.96 + rnd() * 0.05), d = h * 0.72; if (x + w > length - 0.02) break;
      const stranger = rnd() < 0.1, lean = rnd() < 0.05 ? (rnd() - 0.5) * 0.16 : 0; col.set(BINDINGS[stranger ? Math.floor(rnd() * BINDINGS.length) : c]).multiplyScalar(0.75 + rnd() * 0.45);
      M.compose(V(x + w / 2, y0 + r * pitch + 0.05, z - d * 0.66 - rnd() * 0.05), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), lean), V(w * 0.96, h, d));
      out.push({ m: frame.clone().multiply(M), c: col.clone() }); x += w + Math.abs(lean) * 0.4;
    }
  }
  return out;
}
export { mulberry32, TAU, merge, place, prep, box, cyl, lathe, Profile, MeshBuilder, fixWinding };
