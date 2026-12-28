// PASSAGES THROUGH ROCK.  A passage is a list of pieces, each a stretch of floor from a to b with a half width and a height; the rock round them is drawn as
// one skin (surface nets over the distance to all of them, roughened outwards only, so that nothing ever hangs into the way).  Where a passage opens into
// another cave its skin is left out inside that cave, and the other cave's stone is cut away inside the passage: to the pixel, by the same arithmetic (punch).
//   pieces: [{ a: [x, y, z], b: [x, y, z], w, h, flat }]    pipes: [{ a, b, r }] round shafts      y is the floor
import { THREE } from '../common.js';
import { prep, fixWinding } from '../../../core/geo.js';
const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);                       // (Math.hypot is many times slower)

const sat = x => Math.min(1, Math.max(0, x)), mix = (a, b, t) => a + (b - a) * t;
export function createPassage({ pieces, pipes = [], noise, rough = 0.85, drop = null, calm = () => 1 }) {
  const P = pieces.map(p => { const dx = p.b[0] - p.a[0], dz = p.b[2] - p.a[2]; return { ...p, dx, dz, l2: dx * dx + dz * dz || 1e-9 }; }), at = { fy: 0, d: 0, flat: true }; let on = P;                              // on: the pieces that matter where one is working
  /** which piece's floor lies here: the one one walks on; past the end of a piece its neighbour takes over */
  const claim = (p, x, z) => { const X = x - p.a[0], Z = z - p.a[2], L = Math.sqrt(p.l2), u = L > 0.01 ? (X * p.dx + Z * p.dz) / L : 0, o = L > 0.01 ? Math.max(0, -u, u - L) : 0, l = L > 0.01 ? Math.abs(X * p.dz - Z * p.dx) / L : hyp(X, Z); return Math.max(hyp(l, o) - p.w, -0.3) + o + (p.flat ? -0.01 : 0); };
  /** distance to the smooth passage (no roughness); leaves the floor there in at.fy */
  function core(x, y, z) {
    let best = 1e9, near = 1e9;
    for (const p of on) {
      const t = sat(((x - p.a[0]) * p.dx + (z - p.a[2]) * p.dz) / p.l2), s = hyp(x - p.a[0] - p.dx * t, z - p.a[2] - p.dz * t), fy = mix(p.a[1], p.b[1], t), v = y - fy, d = hyp(s, Math.max(0, v - (p.h - p.w))) - p.w;
      const k = 0.5, h = Math.max(k - Math.abs(best - d), 0) / k; best = Math.min(best, d) - h * h * k * 0.25; const q = claim(p, x, z); if (q < near) { near = q; at.fy = fy; at.flat = !!p.flat; }
    }
    for (const p of pipes) { const X = p.b[0] - p.a[0], Y = p.b[1] - p.a[1], Z = p.b[2] - p.a[2], t = sat(((x - p.a[0]) * X + (y - p.a[1]) * Y + (z - p.a[2]) * Z) / (X * X + Y * Y + Z * Z)); best = Math.min(best, hyp(x - p.a[0] - X * t, y - p.a[1] - Y * t, z - p.a[2] - Z * t) - p.r); }
    return best;
  }
  const reachOf = (p, x, z) => { const t = sat(((x - p.a[0]) * p.dx + (z - p.a[2]) * p.dz) / p.l2); return hyp(x - p.a[0] - p.dx * t, z - p.a[2] - p.dz * t) - p.w; };
  const floorAt = (x, z, y = 0) => { let f, near = 1e9; for (const p of P) { const t = sat(((x - p.a[0]) * p.dx + (z - p.a[2]) * p.dz) / p.l2), q = claim(p, x, z); if (q < near) { near = q; f = mix(p.a[1], p.b[1], t); } } return f; };
  function field(x, y, z) {
    let d = core(x, y, z); const fy = (drop && drop(x, z)) ?? (at.fy - (at.flat ? 0 : 0.30));
    if (d < rough + 0.75 && d > -0.45 && fy - y < 0.45) { const lay = y * 0.9 + 0.25 * x, n = noise.fbm(x * 0.30, lay * 0.8, z * 0.30, 4), c = calm(x, y, z); d -= rough * sat(0.42 + 1.25 * n) * c; if (d > -0.4 && d < 0.75) d -= 0.34 * Math.abs(noise.fbm(x * 0.75 + 5, lay * 1.5, z * 0.75, 3)) * c; }
    return Math.max(d, fy - y);
  }
  /** The skin.  cell: metres; keep(x, y, z): false where it is left out */
  function skin({ cell = 0.2, keep = () => true, pad = 1.7 }) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], grow = (p, r, up) => { for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - (i === 1 ? 0.8 : r)); hi[i] = Math.max(hi[i], p[i] + (i === 1 ? up : r)); } };
    for (const p of P) for (const e of [p.a, p.b]) grow(e, p.w + pad, p.h + pad); for (const p of pipes) for (const e of [p.a, p.b]) grow(e, p.r + pad, p.r + pad);
    const [A, B, C] = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 2), F = new Float32Array(A * B * C).fill(1), id = new Int32Array(A * B * C).fill(-1), ix = (i, j, k) => i + A * (j + B * k), S = 6, BA = Math.ceil(A / S), BB = Math.ceil(B / S), BC = Math.ceil(C / S), live = new Uint8Array(BA * BB * BC);
    const X = i => lo[0] + i * cell, Y = j => lo[1] + j * cell, Z = k => lo[2] + k * cell, half = S * cell / 2, reach = half * 1.75;
    for (let k = 0; k < C; k += S) for (let j = 0; j < B; j += S) for (let i = 0; i < A; i += S) {
      on = P.filter(p => reachOf(p, X(i) + half, Z(k) + half) < reach + 2.6); if (!on.length) { on = P; if (pipes.every(p => hyp(X(i) + half - p.a[0], Z(k) + half - p.a[2]) > p.r + 5)) continue; }
      const d = core(X(i) + half, Y(j) + half, Z(k) + half), inside = d < -reach - 0.05, k1 = Math.min(C, k + S), j1 = Math.min(B, j + S), i1 = Math.min(A, i + S); if (d > reach + 1.1) continue;
      if (inside) { const below = at.fy - Y(j) + 0.6; if (below < 0) { for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) F[ix(a, b, c)] = -1; continue; } }
      { const a = i / S, b = j / S, c = k / S; for (let q = 0; q < 8; q++) { const u = a - (q & 1), v = b - (q >> 1 & 1), w = c - (q >> 2); if (u >= 0 && v >= 0 && w >= 0) live[u + BA * (v + BB * w)] = 1; } } for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) F[ix(a, b, c)] = field(X(a), Y(b), Z(c));
    }
    on = P; const Q = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
    const each = fn => { for (let k = 0; k < C - 1; k++) for (let j = 0; j < B - 1; j++) for (let i = 0; i < A - 1; i++) { if (i % S === 0 && !live[i / S + BA * ((j / S | 0) + BB * (k / S | 0))]) { i += S - 1; continue; } fn(i, j, k); } };                  // only the blocks the skin can run through
    each((i, j, k) => { let m = 0; const o = ix(i, j, k); for (let q = 0; q < 8; q++) { v[q] = F[o + (q & 1) + A * ((q >> 1 & 1) + B * (q >> 2))]; if (v[q] < 0) m++; } if (!m || m === 8) return;
      let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); c++; } id[o] = Q.length / 3; Q.push(X(i + x / c), Y(j + y / c), Z(k + z / c)); });
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const x = (Q[a * 3] + Q[c * 3]) / 2, y = (Q[a * 3 + 1] + Q[c * 3 + 1]) / 2, z = (Q[a * 3 + 2] + Q[c * 3 + 2]) / 2; if (!keep(x, y, z)) return; flip ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };      // wound to be seen from inside
    each((i, j, k) => { if (!i || !j || !k) return; const p = F[ix(i, j, k)] < 0;
      if (p !== F[ix(i + 1, j, k)] < 0) quad(id[ix(i, j - 1, k - 1)], id[ix(i, j, k - 1)], id[ix(i, j, k)], id[ix(i, j - 1, k)], !p);
      if (p !== F[ix(i, j + 1, k)] < 0) quad(id[ix(i - 1, j, k - 1)], id[ix(i - 1, j, k)], id[ix(i, j, k)], id[ix(i, j, k - 1)], !p);
      if (p !== F[ix(i, j, k + 1)] < 0) quad(id[ix(i - 1, j - 1, k)], id[ix(i, j - 1, k)], id[ix(i, j, k)], id[ix(i - 1, j, k)], !p); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeVertexNormals(); return prep(g, 0.1);
  }
  /** GLSL: throws the fragment away when vWPos lies inside the passage (without its roughness).  only: a GLSL condition, tested first */
  function punch(only, inset = 0.0) {
    const f = n => { const s = (+n).toFixed(3); return s; }, c = P.map(p => `{ vec2 e = vec2( ${f(p.dx)}, ${f(p.dz)} ), q = vWPos.xz - vec2( ${f(p.a[0])}, ${f(p.a[2])} ); float t = clamp( dot( q, e ) / ${f(Math.max(p.l2, 0.001))}, 0.0, 1.0 ), v = vWPos.y - mix( ${f(p.a[1])}, ${f(p.b[1])}, t ); cutD = min( cutD, max( length( vec2( length( q - e * t ), max( 0.0, v - ${f(p.h - p.w)} ) ) ) - ${f(p.w - inset)}, - v - 0.4 ) ); }`)
      .concat(pipes.map(p => `{ vec3 e = vec3( ${f(p.b[0] - p.a[0])}, ${f(p.b[1] - p.a[1])}, ${f(p.b[2] - p.a[2])} ), q = vWPos - vec3( ${p.a.map(f).join(', ')} ); float t = clamp( dot( q, e ) / dot( e, e ), 0.0, 1.0 ); cutD = min( cutD, length( q - e * t ) - ${f(p.r - inset)} ); }`));
    return `if ( ${only} ) { float cutD = 1e3; ${c.join(' ')} if ( cutD < 0.0 ) discard; }`;
  }
  /** Cuts the passage out of a geometry, so that the stone ends where the eye sees it end. */
  const all = [...P.flatMap(p => [p.a, p.b].map(e => [e, p.w, p.h])), ...pipes.flatMap(p => [p.a, p.b].map(e => [e, p.r, p.r]))], least = [0, 2].map(i => Math.min(...all.map(e => e[0][i] - e[1])) - 2), most = [0, 2].map(i => Math.max(...all.map(e => e[0][i] + e[1])) + 2);
  function clear(g, inset = 0.0) { return carve(g, (x, y, z) => { if (x < least[0] || x > most[0] || z < least[1] || z > most[1]) return 1e3; const d = core(x, y, z) + inset; return y > at.fy - 0.4 ? d : Math.max(d, at.fy - 0.4 - y + 0.001); }); }
  return { core, floorAt, skin, punch, clear, pieces: P };
}

/** Keeps of a geometry what lies where dist(x, y, z) > 0; the triangles on the edge are split first, so that the edge is a line and no row of teeth. */
export function carve(g, dist, levels = 2) {
  const p = g.attributes.position, P3 = Array.from(p.array), N3 = Array.from(g.attributes.normal.array), O2 = Array.from(g.attributes.aOcc.array), I = g.index.array, keep = [], D = [], mids = new Map(), far = i => dist(P3[i * 3], P3[i * 3 + 1], P3[i * 3 + 2]);
  for (let i = 0; i < p.count; i++) D.push(far(i));
  const mid = (a, b) => { const k = a < b ? a * 1e7 + b : b * 1e7 + a; let m = mids.get(k); if (m === undefined) { m = D.length; mids.set(k, m); for (let c = 0; c < 3; c++) { P3.push((P3[a * 3 + c] + P3[b * 3 + c]) / 2); N3.push((N3[a * 3 + c] + N3[b * 3 + c]) / 2); } O2.push((O2[a * 2] + O2[b * 2]) / 2, (O2[a * 2 + 1] + O2[b * 2 + 1]) / 2); D.push(far(m)); } return m; };
  const len = (a, b) => hyp(P3[a * 3] - P3[b * 3], P3[a * 3 + 1] - P3[b * 3 + 1], P3[a * 3 + 2] - P3[b * 3 + 2]);
  const cut = (a, b, c, k) => { const lo = Math.min(D[a], D[b], D[c]), hi = Math.max(D[a], D[b], D[c]); if (hi < 0) return; const L = Math.max(len(a, b), len(b, c), len(c, a)); if (lo > L * 0.6) { keep.push(a, b, c); return; }
    if (k === 0 || L < 0.06) { if (D[a] + D[b] + D[c] > 0) keep.push(a, b, c); return; } const x = mid(a, b), y = mid(b, c), z = mid(c, a); cut(a, x, z, k - 1); cut(x, b, y, k - 1); cut(z, y, c, k - 1); cut(x, y, z, k - 1); };
  for (let i = 0; i < I.length; i += 3) cut(I[i], I[i + 1], I[i + 2], levels);
  if (keep.length === I.length && D.length === p.count) return g;
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); h.setAttribute('aOcc', new THREE.Float32BufferAttribute(O2, 2)); h.setIndex(keep); g.copy(h); return g;
}

/** The stone at the foot and at the head of a flight, where it meets the floor of the rock: [x, y, z, ry] of a box whose top lies there. */
export function sills(a, b, deep = 0.8) { const L = hyp(b[0] - a[0], b[2] - a[2]), x = (b[0] - a[0]) / L, z = (b[2] - a[2]) / L, ry = -Math.atan2(z, x), k = deep / 2 - 0.05; return [[a[0] - x * k, a[1] + 0.006, a[2] - z * k, ry], [b[0] + x * k, b[1] + 0.006, b[2] + z * k, ry]]; }

/** Steps of worked stone from a to b (the middle of the lowest and of the highest edge): list of [x, y, z, ry, depth, rise] for boxes one lays down oneself. */
export function flight(a, b, riser = 0.17) { const rise = b[1] - a[1], run = hyp(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(rise / riser)), ry = -Math.atan2(b[2] - a[2], b[0] - a[0]); return Array.from({ length: n }, (_, i) => { const s = (i + 0.5) / n; return { at: [mix(a[0], b[0], s), a[1] + rise * (i + 1) / n, mix(a[2], b[2], s)], ry, d: run / n, r: rise / n }; }); }

/** GROUND ONE CAN WALK ON, WORKED OUT FROM THE STONE ITSELF.  Every triangle of `geos` that a body standing on `foot(x, z)` would touch blocks the spots round it;
 *  what can be reached from `seed` without crossing one is the floor.  So rock of any shape is a wall exactly where one sees it.
 *  Returns a shape for walk.floor: { in, box }.  foot returns undefined where there is no ground; steep: the greatest slope one walks up. */
export function groundOf({ rect, foot, geos, seeds, cell = 0.125, body = 0.46, low = 0.32, high = 1.95, steep = 0.95, bar = null, open = 0.3 }) {
  const [x0, z0, x1, z1] = rect, A = Math.ceil((x1 - x0) / cell) + 1, B = Math.ceil((z1 - z0) / cell) + 1, H = new Float32Array(A * B).fill(NaN), hit = new Uint8Array(A * B), shut = new Uint8Array(A * B), ok = new Uint8Array(A * B);
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const x = x0 + i * cell, z = z0 + j * cell, y = foot(x, z); if (y === undefined || (bar && bar(x, z, y))) { shut[j * A + i] = 1; if (y !== undefined) H[j * A + i] = y; } else H[j * A + i] = y; }
  for (let j = 1; j < B - 1; j++) for (let i = 1; i < A - 1; i++) { const k = j * A + i; if (hyp(H[k + 1] - H[k - 1], H[k + A] - H[k - A]) / (2 * cell) > steep) shut[k] = 1; }
  let H0 = Infinity, H1 = -Infinity; for (const h of H) if (h === h) { if (h < H0) H0 = h; if (h > H1) H1 = h; }
  for (const g of geos) { const p = g.attributes.position.array, I = g.index.array;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ay = p[a + 1]; if (ay > H1 + high + 4 || ay < H0 + low - 4) continue; const ax = p[a], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2], cx = p[c], cy = p[c + 1], cz = p[c + 2];
      if (Math.abs(ax - bx) + Math.abs(ay - by) + Math.abs(az - bz) + Math.abs(ax - cx) + Math.abs(ay - cy) + Math.abs(az - cz) < cell * 0.6) {      // a crumb of a figure: one of its corners will do, its neighbours have the others
        const i = Math.round((ax - x0) / cell), j = Math.round((az - z0) / cell); if (i >= 0 && j >= 0 && i < A && j < B) { const y = ay - H[j * A + i]; if (y > low && y < high) hit[j * A + i] = 1; } continue; }
      if (Math.max(ax, bx, cx) < x0 || Math.min(ax, bx, cx) > x1 || Math.max(az, bz, cz) < z0 || Math.min(az, bz, cz) > z1 || Math.min(ay, by, cy) > H1 + high || Math.max(ay, by, cy) < H0 + low) continue;
      const n = Math.max(1, Math.ceil(Math.max(hyp(ax - bx, ay - by, az - bz), hyp(ax - cx, ay - cy, az - cz), hyp(cx - bx, cy - by, cz - bz)) / (cell * 0.9)));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, r = v / n, q = 1 - s - r, i = Math.round((ax * q + bx * s + cx * r - x0) / cell), j = Math.round((az * q + bz * s + cz * r - z0) / cell); if (i < 0 || j < 0 || i >= A || j >= B) continue; const y = ay * q + by * s + cy * r - H[j * A + i]; if (y > low && y < high) hit[j * A + i] = 1; }
    } }
  const R = Math.ceil(body / cell), disc = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) if (hyp(a, b) * cell <= body) disc.push([a, b]);
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) if (hit[j * A + i] && !(i && j && i < A - 1 && j < B - 1 && hit[j * A + i - 1] && hit[j * A + i + 1] && hit[j * A + i - A] && hit[j * A + i + A] && (shut[j * A + i] = 1))) for (const [a, b] of disc) { const m = i + a, n = j + b; if (m >= 0 && n >= 0 && m < A && n < B) shut[n * A + m] = 1; }
  const q = []; for (const [x, z] of seeds) { const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell), k = j * A + i; if (!shut[k] && !ok[k]) { ok[k] = 1; q.push(k); } else if (shut[k]) console.warn('cave: no ground at the seed ' + x + ', ' + z); }
  for (let h = 0; h < q.length; h++) { const k = q[h], i = k % A; for (const n of [i ? k - 1 : -1, i < A - 1 ? k + 1 : -1, k - A, k + A]) if (n >= 0 && n < A * B && !ok[n] && !shut[n]) { ok[n] = 1; q.push(n); } }
  // no spurs and no necks: only what a disc of radius `open` can sweep stays floor
  { const D = [], Q = Math.floor(open / cell); for (let a = -Q; a <= Q; a++) for (let b = -Q; b <= Q; b++) if (hyp(a, b) <= Q + 0.3) D.push(b * A + a);
    const core = []; for (let j = Q; j < B - Q; j++) for (let i = Q; i < A - Q; i++) { const k = j * A + i; if (ok[k] && D.every(d => ok[k + d])) core.push(k); } ok.fill(0); for (const k of core) for (const d of D) ok[k + d] = 1; }
  const has = (x, z) => { const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell); return i >= 0 && j >= 0 && i < A && j < B && ok[j * A + i] === 1; };
  return { in: has, box: [x0, z0, x1, z1], area: q.length * cell * cell };
}

/** Cuts a geometry into pieces by where its triangles lie, so that what is behind one is not drawn.  key(x, y, z) -> a name */
export function chunks(g, key) {
  const p = g.attributes.position, nm = g.attributes.normal, oc = g.attributes.aOcc, I = g.index.array, sets = new Map();
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], k = key((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getY(a) + p.getY(b) + p.getY(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3); let s = sets.get(k); if (!s) sets.set(k, s = []); s.push(a, b, c); }
  const out = []; for (const s of sets.values()) { const map = new Map(), P = [], N = [], O = [], J = new Array(s.length); s.forEach((v, i) => { let n = map.get(v); if (n === undefined) { n = P.length / 3; map.set(v, n); P.push(p.getX(v), p.getY(v), p.getZ(v)); N.push(nm.getX(v), nm.getY(v), nm.getZ(v)); O.push(oc.getX(v), oc.getY(v)); } J[i] = n; });
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); h.setAttribute('aOcc', new THREE.Float32BufferAttribute(O, 2)); h.setIndex(J); out.push(h); }
  g.dispose(); return out;
}

/** What a cave of the shape "one radius for every direction round an axis along z" holds: inside(x, y, z, margin). */
export function radiusTable(g, { cy = 4, dz = 0.35, na = 200 } = {}) {
  const p = g.attributes.position, T = new Map(); for (let i = 0; i < p.count; i++) { const k = Math.round(p.getZ(i) / dz) * 1000 + Math.floor((Math.atan2(p.getY(i) - cy, p.getX(i)) / Math.PI * 0.5 + 0.5) * na), r = hyp(p.getX(i), p.getY(i) - cy); if (r > (T.get(k) ?? 0)) T.set(k, r); }
  const R = (a, j) => { const h = j * 1000; return T.get(h + ((a % na) + na) % na); };
  /** how far a point stands outside the cave (negative: within), smoothly from one direction to the next */
  const depth = (x, y, z) => { const A = (Math.atan2(y - cy, x) / Math.PI * 0.5 + 0.5) * na - 0.5, J = z / dz, a = Math.floor(A), j = Math.floor(J), u = A - a, v = J - j; let s = 0, w = 0; for (const [p, q, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) { const r = R(a + p, j + q); if (r !== undefined) { s += r * k; w += k; } } return w > 0.05 ? hyp(x, y - cy) - s / w : 1; };
  const inside = (x, y, z, margin = 0) => { const a = Math.floor((Math.atan2(y - cy, x) / Math.PI * 0.5 + 0.5) * na), j = Math.round(z / dz), r = hyp(x, y - cy); for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = T.get((j + v) * 1000 + ((a + u + na) % na)); if (q !== undefined) return r < q - margin; } return false; };
  inside.depth = depth; return inside;
}

/** A net of points f(u, v) -> Vector3 with normals taken from its own neighbours: five times quicker than asking f for them. toward(p, n): true when n must be turned. */
export function net(nu, nv, f, { occ = () => 0, turn = () => false } = {}) {
  let votes = 0; const W = nu + 1, P = new Float32Array(W * (nv + 1) * 3), N = new Float32Array(P.length), O = new Float32Array(W * (nv + 1) * 2), I = [], a = new THREE.Vector3(), b = new THREE.Vector3(), at = (i, j, v) => { const k = (j * W + i) * 3; return v.set(P[k], P[k + 1], P[k + 2]); }, c = new THREE.Vector3(), p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * W + i, q = f(i / nu, j / nv); P[k * 3] = q.x; P[k * 3 + 1] = q.y; P[k * 3 + 2] = q.z; O[k * 2] = occ(q); }
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = (j * W + i) * 3; at(Math.min(nu, i + 1), j, a).sub(at(Math.max(0, i - 1), j, c)); at(i, Math.min(nv, j + 1), b).sub(at(i, Math.max(0, j - 1), c)); a.cross(b).normalize(); votes += turn(at(i, j, p), a) ? 1 : -1; N[k] = a.x; N[k + 1] = a.y; N[k + 2] = a.z; if (i && j) { const m = j * W + i; I.push(m - W - 1, m - W, m, m - W - 1, m, m - 1); } }
  if (votes > 0) for (let i = 0; i < N.length; i++) N[i] = -N[i];                                       // one sheet has one outer side: the greater number decides for all of it
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aOcc', new THREE.BufferAttribute(O, 2)); g.setIndex(I); return fixWinding(g);
}
