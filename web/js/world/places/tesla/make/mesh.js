// THE MESH: what a modeller gave us, measured.  Millimetres, z up.  A part is { name, look, p: Float64Array of points, t: Uint32Array of
// triangles } with every point once.  Pure functions, used by the maker's check (node), the benches (browser) and the tests.
const EPS = 1e-4;                                                       // points nearer than this are the same point (1/10,000 mm)

// ---- reading and writing GLB
const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function local(n) {
  if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [a, b, c] = n.scale || [1, 1, 1], [p, q, r] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, p, q, r, 1];
}
const SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** The parts of a GLB as triangle soup.  `frame`: 'yup' (as the format says) or 'zup'.  Our own files say so themselves. */
export function readGLB(bytes, { frame = 'yup', maxTriangles = 400000 } = {}) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), d = new DataView(u.buffer, u.byteOffset, u.byteLength), bad = w => { throw new Error('the shape cannot be read: ' + w); };
  if (u.length < 20 || d.getUint32(0, true) !== 0x46546c67 || d.getUint32(4, true) !== 2) bad('it is no GLB'); let json = null, bin = null;
  for (let o = 12; o + 8 <= u.length;) { const n = d.getUint32(o, true), k = d.getUint32(o + 4, true); if (o + 8 + n > u.length) bad('it is cut off'); if (k === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(u.subarray(o + 8, o + 8 + n))); else if (k === 0x004e4942 && !bin) bin = u.subarray(o + 8, o + 8 + n); o += 8 + n; }
  if (!json) bad('it says nothing about itself'); const own = json.asset?.extras?.frame === 'mm-zup';
  const list = i => { const a = json.accessors?.[i], v = json.bufferViews?.[a?.bufferView]; if (!a || !v || !bin || a.sparse) bad('a table is missing'); const s = SIZES[a.componentType], w = WIDE[a.type], st = v.byteStride || s * w, from = (v.byteOffset || 0) + (a.byteOffset || 0); if (!s || !w || a.count < 0 || from + (a.count ? (a.count - 1) * st + s * w : 0) > bin.length) bad('a table is longer than the file');
    const o = new Float64Array(a.count * w), dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength), get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType]; for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) o[k * w + c] = dv[get](from + k * st + c * s, true); return o; };
  const parts = []; let total = 0;
  const walk = (i, m, deep) => {
    const n = json.nodes?.[i]; if (!n || deep > 32) bad('its parts hang in a circle'); const here = own ? m : mul(m, local(n));
    if (n.mesh !== undefined) for (const [k, p] of (json.meshes?.[n.mesh]?.primitives || []).entries()) {
      if ((p.mode ?? 4) !== 4 || p.attributes?.POSITION === undefined) continue; const pos = list(p.attributes.POSITION), ix = p.indices === undefined ? null : list(p.indices), count = ix ? ix.length : pos.length / 3; if (count % 3) bad('a triangle lacks a corner'); if ((total += count / 3) > maxTriangles) bad('it has more than ' + maxTriangles + ' triangles');
      const soup = new Float64Array(count * 3); for (let j = 0; j < count; j++) { const v = (ix ? ix[j] : j) * 3; if (v + 2 >= pos.length) bad('a triangle names a point that is not there'); const [x, y, z] = [pos[v], pos[v + 1], pos[v + 2]]; let a = x, b = y, c = z; if (!own) { a = here[0] * x + here[4] * y + here[8] * z + here[12]; b = here[1] * x + here[5] * y + here[9] * z + here[13]; c = here[2] * x + here[6] * y + here[10] * z + here[14]; } if (!Number.isFinite(a + b + c)) bad('a point lies nowhere'); if (own || frame === 'zup') soup.set([a, b, c], j * 3); else soup.set([a, -c, b], j * 3); }
      const mat = json.materials?.[p.material], name = String(n.name || json.meshes[n.mesh].name || 'part').replace(/[^A-Za-z0-9_ -]/g, '_').slice(0, 40) + (k ? '_' + k : ''); parts.push({ name, look: mat?.name || '', soup });
    }
    for (const c of n.children || []) walk(c, here, deep + 1);
  };
  const roots = json.scenes?.[json.scene || 0]?.nodes || (json.nodes || []).map((_, i) => i); for (const r of roots) walk(r, identity(), 0); return parts;
}

/** A binary STL as one part (it knows no names); another modeller may give nothing better. */
export function readSTL(bytes, { name = 'part', maxTriangles = 400000 } = {}) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), d = new DataView(u.buffer, u.byteOffset, u.byteLength), n = u.length >= 84 ? d.getUint32(80, true) : -1; if (n < 0 || u.length !== 84 + n * 50) throw new Error('the shape cannot be read: it is no binary STL'); if (n > maxTriangles) throw new Error('the shape cannot be read: it has more than ' + maxTriangles + ' triangles');
  const soup = new Float64Array(n * 9); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) { const v = d.getFloat32(84 + i * 50 + 12 + k * 4, true); if (!Number.isFinite(v)) throw new Error('the shape cannot be read: a point lies nowhere'); soup[i * 9 + k] = v; } return [{ name, look: '', soup }];
}

/** Triangle soup -> every point once.  Triangles without area (two corners the same) fall away. */
export function weld({ name, look, soup }) {
  const n = soup.length / 3, h = EPS * 4, id = new Uint32Array(n), p = []; let size = 1024; while (size < n * 2) size *= 2; const table = new Int32Array(size).fill(-1), next = [], mask = size - 1;
  const hash = (a, b, c) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & mask;
  const find = (x, y, z) => {                                           // a point near the side of its cell may have its twin in the next cell
    const c = [x, y, z].map(v => { const f = Math.floor(v / h), r = v / h - f; return r < 0.25 ? [f, f - 1] : r > 0.75 ? [f, f + 1] : [f]; });
    for (const a of c[0]) for (const b of c[1]) for (const e of c[2]) for (let k = table[hash(a, b, e)]; k >= 0; k = next[k]) if (Math.abs(p[k * 3] - x) <= EPS && Math.abs(p[k * 3 + 1] - y) <= EPS && Math.abs(p[k * 3 + 2] - z) <= EPS) return k;
    const k = p.length / 3, s = hash(c[0][0], c[1][0], c[2][0]); p.push(x, y, z); next.push(table[s]); table[s] = k; return k;
  };
  for (let i = 0; i < n; i++) id[i] = find(soup[i * 3], soup[i * 3 + 1], soup[i * 3 + 2]);
  const t = []; for (let i = 0; i < n; i += 3) if (id[i] !== id[i + 1] && id[i + 1] !== id[i + 2] && id[i] !== id[i + 2]) t.push(id[i], id[i + 1], id[i + 2]);
  return { name, look, p: Float64Array.from(p), t: Uint32Array.from(t) };
}
/** Is every edge used once each way?  `open`: the places where not, as pairs of points; `closed` is their absence. */
export function edges(m) {
  const n = m.p.length / 3, seen = new Map(), open = []; for (let i = 0; i < m.t.length; i += 3) for (let k = 0; k < 3; k++) { const a = m.t[i + k], b = m.t[i + (k + 1) % 3], key = a * n + b; seen.set(key, (seen.get(key) || 0) + 1); }
  for (const [key, c] of seen) { const a = Math.floor(key / n), b = key % n, back = seen.get(b * n + a) || 0; if (c !== back && c > back) open.push([a, b]); }
  return { closed: open.length === 0 && m.t.length > 0, open };
}
/** The open edges strung together: how many holes it has. */
export function holes(m, open = edges(m).open) { const up = new Map(), root = a => { while (up.has(a) && up.get(a) !== a) a = up.get(a); return a; }; for (const [a, b] of open) { if (!up.has(a)) up.set(a, a); if (!up.has(b)) up.set(b, b); up.set(root(a), root(b)); } return new Set([...up.keys()].map(root)).size; }
export function box(m) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < m.p.length; i++) { const k = i % 3; if (m.p[i] < lo[k]) lo[k] = m.p[i]; if (m.p[i] > hi[k]) hi[k] = m.p[i]; } return { lo, hi, size: hi.map((v, i) => v - lo[i]) }; }
export const boxOf = parts => { const b = parts.map(box), lo = [0, 1, 2].map(i => Math.min(...b.map(x => x.lo[i]))), hi = [0, 1, 2].map(i => Math.max(...b.map(x => x.hi[i]))); return { lo, hi, size: hi.map((v, i) => v - lo[i]) }; };
/** Signed volume and surface.  Reckoned from the middle of its box, so that a small thing far out loses nothing. */
export function measure(m) {
  const b = box(m), [ox, oy, oz] = b.lo.map((v, i) => (v + b.hi[i]) / 2), { p, t } = m; let volume = 0, area = 0;
  for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, e = t[i + 1] * 3, f = t[i + 2] * 3, ax = p[a] - ox, ay = p[a + 1] - oy, az = p[a + 2] - oz, bx = p[e] - ox, by = p[e + 1] - oy, bz = p[e + 2] - oz, cx = p[f] - ox, cy = p[f + 1] - oy, cz = p[f + 2] - oz;
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6; area += Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2; }
  return { volume, area, ...b };
}
/** The normal of every triangle (nx, ny, nz) and its area. */
export function faces(m) {
  const { p, t } = m, n = t.length / 3, out = new Float64Array(n * 4); for (let i = 0; i < n; i++) { const a = t[i * 3] * 3, b = t[i * 3 + 1] * 3, c = t[i * 3 + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l > 0) out.set([x / l, y / l, z / l, l / 2], i * 4); }
  return out;
}
/** Points and normals for drawing: sharp where two faces meet at more than `crease` degrees, round elsewhere.  { position, normal } as Float32Array, three points a triangle. */
export function shaded(m, crease = 32) {
  const { p, t } = m, f = faces(m), n = t.length, cos = Math.cos(crease * Math.PI / 180), start = new Uint32Array(p.length / 3 + 1), position = new Float32Array(n * 3), normal = new Float32Array(n * 3), angle = new Float64Array(n);
  for (let i = 0; i < n; i++) start[t[i] + 1]++; for (let i = 1; i < start.length; i++) start[i] += start[i - 1]; const at = start.slice(), use = new Uint32Array(n); for (let i = 0; i < n; i++) use[at[t[i]]++] = i;
  const corner = i => { const b = i - i % 3, a = t[i] * 3, u = t[b + (i + 1) % 3] * 3, v = t[b + (i + 2) % 3] * 3, ux = p[u] - p[a], uy = p[u + 1] - p[a + 1], uz = p[u + 2] - p[a + 2], vx = p[v] - p[a], vy = p[v + 1] - p[a + 1], vz = p[v + 2] - p[a + 2]; return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / (Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1)))); };
  for (let i = 0; i < n; i++) angle[i] = corner(i);
  for (let i = 0; i < n; i++) {
    const v = t[i], g = Math.floor(i / 3) * 4; let x = 0, y = 0, z = 0; for (let k = start[v]; k < start[v + 1]; k++) { const j = use[k], h = Math.floor(j / 3) * 4; if (f[g] * f[h] + f[g + 1] * f[h + 1] + f[g + 2] * f[h + 2] >= cos) { x += f[h] * angle[j]; y += f[h + 1] * angle[j]; z += f[h + 2] * angle[j]; } }
    const l = Math.hypot(x, y, z); if (l > 0) { x /= l; y /= l; z /= l; } else { x = f[g]; y = f[g + 1]; z = f[g + 2] || (f[g] || f[g + 1] ? 0 : 1); } position.set([p[v * 3], p[v * 3 + 1], p[v * 3 + 2]], i * 3); normal.set([x, y, z], i * 3);
  }
  return { position, normal };
}

// ---- how thick it is: from points spread over the surface a ray goes inward to the other side
function tree(m) {                                                      // boxes in boxes over the triangles
  const { p, t } = m, n = t.length / 3, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float64Array(n * 3), lo = new Float64Array(n * 3), hi = new Float64Array(n * 3), nodes = [];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const a = p[t[i * 3] * 3 + c], b = p[t[i * 3 + 1] * 3 + c], d = p[t[i * 3 + 2] * 3 + c]; lo[i * 3 + c] = Math.min(a, b, d); hi[i * 3 + c] = Math.max(a, b, d); mid[i * 3 + c] = (a + b + d) / 3; }
  const build = (a, b) => { const o = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], a, b, l: null, r: null }, k = nodes.push(o) - 1; for (let i = a; i < b; i++) for (let c = 0; c < 3; c++) { o.lo[c] = Math.min(o.lo[c], lo[order[i] * 3 + c]); o.hi[c] = Math.max(o.hi[c], hi[order[i] * 3 + c]); }
    if (b - a > 6) { const s = o.hi.map((v, c) => v - o.lo[c]), c = s.indexOf(Math.max(...s)); order.subarray(a, b).sort((x, y) => mid[x * 3 + c] - mid[y * 3 + c]); const h = (a + b) >> 1; o.l = build(a, h); o.r = build(h, b); } return k; };
  if (n) build(0, n); return { nodes, order };
}
/** The way from o along d to the nearest triangle that is not `skip` and is met from inside; Infinity when there is none. */
function shoot(m, f, { nodes, order }, o, d, skip) {
  const { p, t } = m, inv = d.map(v => 1 / (v || 1e-300)), stack = [0]; let best = Infinity;
  while (stack.length) {
    const b = nodes[stack.pop()]; let t0 = 0, t1 = best; for (let c = 0; c < 3; c++) { let a = (b.lo[c] - o[c]) * inv[c], e = (b.hi[c] - o[c]) * inv[c]; if (a > e) [a, e] = [e, a]; if (a > t0) t0 = a; if (e < t1) t1 = e; } if (t0 > t1 + 1e-9) continue; if (b.l !== null) { stack.push(b.l, b.r); continue; }
    for (let i = b.a; i < b.b; i++) { const k = order[i]; if (k === skip) continue; const nd = f[k * 4] * d[0] + f[k * 4 + 1] * d[1] + f[k * 4 + 2] * d[2]; if (nd <= 1e-6) continue; const A = t[k * 3] * 3, B = t[k * 3 + 1] * 3, C = t[k * 3 + 2] * 3, s = ((p[A] - o[0]) * f[k * 4] + (p[A + 1] - o[1]) * f[k * 4 + 1] + (p[A + 2] - o[2]) * f[k * 4 + 2]) / nd; if (s < 1e-6 || s >= best) continue;
      const q = [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s]; let ok = true; for (const [u, v] of [[A, B], [B, C], [C, A]]) { const ex = p[v] - p[u], ey = p[v + 1] - p[u + 1], ez = p[v + 2] - p[u + 2], wx = q[0] - p[u], wy = q[1] - p[u + 1], wz = q[2] - p[u + 2]; if ((ey * wz - ez * wy) * f[k * 4] + (ez * wx - ex * wz) * f[k * 4 + 1] + (ex * wy - ey * wx) * f[k * 4 + 2] < -1e-9) { ok = false; break; } } if (ok) best = s; }
  }
  return best;
}
/** { least, five, points: [{ at, mm }] of the thinnest }: the thinnest of `n` places, and the thickness that 5 % of the surface stays under. */
export function thickness(m, n = 2000, under = 0.8) {
  const f = faces(m), k = f.length / 4, sum = new Float64Array(k); let total = 0; for (let i = 0; i < k; i++) sum[i] = (total += f[i * 4 + 3]); if (!total) return { least: 0, five: 0, points: [] };
  const tr = tree(m), { p, t } = m, got = []; let s = 0x9e3779b9; const rnd = () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d); s = Math.imul(s ^ (s >>> 12), 0x297a2d39); s ^= s >>> 15; return (s >>> 0) / 4294967296; };
  for (let i = 0; i < n; i++) { const want = (i + rnd()) / n * total; let a = 0, b = k - 1; while (a < b) { const h = (a + b) >> 1; if (sum[h] < want) a = h + 1; else b = h; } let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const A = t[a * 3] * 3, B = t[a * 3 + 1] * 3, C = t[a * 3 + 2] * 3, at = [0, 1, 2].map(c => p[A + c] + (p[B + c] - p[A + c]) * u + (p[C + c] - p[A + c]) * v), mm = shoot(m, f, tr, at, [-f[a * 4], -f[a * 4 + 1], -f[a * 4 + 2]], a); if (Number.isFinite(mm)) got.push({ at, mm }); }
  if (!got.length) return { least: 0, five: 0, points: [] }; got.sort((a, b) => a.mm - b.mm); return { least: got[0].mm, five: got[Math.floor(got.length * 0.05)].mm, points: got.filter(g => g.mm < under).slice(0, 200) };
}
/** Faces that lean over by more than 45 degrees and do not lie on the plate: their area, and which triangles. */
export function overhangs(m, deg = 45) { const f = faces(m), b = box(m), lim = -Math.sin(deg * Math.PI / 180) - 1e-4, { p, t } = m, which = []; let area = 0; for (let i = 0; i < f.length / 4; i++) if (f[i * 4 + 2] < lim) { const z = Math.max(p[t[i * 3] * 3 + 2], p[t[i * 3 + 1] * 3 + 2], p[t[i * 3 + 2] * 3 + 2]); if (z > b.lo[2] + 0.05) { which.push(i); area += f[i * 4 + 3]; } } return { area, which }; }

// ---- turning it about, and a far form
/** The part with the side `up` ('x', '-x', 'y', '-y', 'z', '-z') pointing upward. */
export function stood(m, up = 'z') { const g = { z: (x, y, z) => [x, y, z], '-z': (x, y, z) => [x, -y, -z], x: (x, y, z) => [-z, y, x], '-x': (x, y, z) => [z, y, -x], y: (x, y, z) => [x, -z, y], '-y': (x, y, z) => [x, z, -y] }[up] || ((x, y, z) => [x, y, z]), p = new Float64Array(m.p.length); for (let i = 0; i < p.length; i += 3) p.set(g(m.p[i], m.p[i + 1], m.p[i + 2]), i); return { ...m, p }; }
export function moved(m, [x, y, z]) { const p = Float64Array.from(m.p); for (let i = 0; i < p.length; i += 3) { p[i] += x; p[i + 1] += y; p[i + 2] += z; } return { ...m, p }; }

/** The same part with at most `most` triangles: edges are taken together where the surface misses them least (its error is kept as a sum of planes). */
export function thinned(m, most) {
  if (m.t.length / 3 <= most) return m; const { t } = m, p = Float64Array.from(m.p), n = p.length / 3, tri = Uint32Array.from(t), f = faces(m), Q = new Float64Array(n * 10), of = Array.from({ length: n }, () => []), dead = new Uint8Array(t.length / 3), stamp = new Uint32Array(n), gone = new Uint8Array(n);
  const plane = (v, a, b, c, d, w) => { const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d]; for (let i = 0; i < 10; i++) Q[v * 10 + i] += q[i] * w; };
  for (let i = 0; i < dead.length; i++) { const [a, b, c, w] = f.subarray(i * 4, i * 4 + 4), v = tri[i * 3] * 3, d = -(a * p[v] + b * p[v + 1] + c * p[v + 2]); for (let k = 0; k < 3; k++) { of[tri[i * 3 + k]].push(i); plane(tri[i * 3 + k], a, b, c, d, w); } }
  // a sharp edge is held by two extra planes that stand on it, so that outlines stay where they are
  { const at = new Map(); for (let i = 0; i < dead.length; i++) for (let k = 0; k < 3; k++) { const a = tri[i * 3 + k], b = tri[i * 3 + (k + 1) % 3], key = Math.min(a, b) * n + Math.max(a, b), o = at.get(key); if (o === undefined) { at.set(key, i); continue; } if (f[i * 4] * f[o * 4] + f[i * 4 + 1] * f[o * 4 + 1] + f[i * 4 + 2] * f[o * 4 + 2] > 0.7) continue;
    const e = [0, 1, 2].map(c => p[b * 3 + c] - p[a * 3 + c]), l2 = e[0] ** 2 + e[1] ** 2 + e[2] ** 2; for (const j of [i, o]) { const g = f.subarray(j * 4, j * 4 + 3), x = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...x); if (l < 1e-12) continue; const u = x.map(v => v / l), d = -(u[0] * p[a * 3] + u[1] * p[a * 3 + 1] + u[2] * p[a * 3 + 2]); plane(a, ...u, d, l2 * 2); plane(b, ...u, d, l2 * 2); } } }
  const cost = (a, b, x, y, z) => { let s = 0; const q = i => Q[a * 10 + i] + Q[b * 10 + i]; s = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9); return Math.max(0, s); };
  const heap = [], less = (a, b) => heap[a][0] < heap[b][0], swap = (a, b) => { const x = heap[a]; heap[a] = heap[b]; heap[b] = x; };
  const push = e => { heap.push(e); for (let i = heap.length - 1; i > 0;) { const u = (i - 1) >> 1; if (!less(i, u)) break; swap(i, u); i = u; } };
  const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let i = 0; ;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && less(k + 1, k)) k++; if (!less(k, i)) break; swap(i, k); i = k; } } return top; };
  // the point that stays is one of the two or their middle; the length breaks ties between edges that cost nothing
  const offer = (a, b) => { let best = null; const l = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); for (const [x, y, z] of [[p[a * 3], p[a * 3 + 1], p[a * 3 + 2]], [p[b * 3], p[b * 3 + 1], p[b * 3 + 2]], [(p[a * 3] + p[b * 3]) / 2, (p[a * 3 + 1] + p[b * 3 + 1]) / 2, (p[a * 3 + 2] + p[b * 3 + 2]) / 2]]) { const c = cost(a, b, x, y, z) + l * l * 1e-9; if (!best || c < best[0]) best = [c, a, b, x, y, z, stamp[a], stamp[b]]; } push(best); };
  { const seen = new Set(); for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { const a = Math.min(tri[i + k], tri[i + (k + 1) % 3]), b = Math.max(tri[i + k], tri[i + (k + 1) % 3]), key = a * n + b; if (!seen.has(key)) { seen.add(key); offer(a, b); } } }
  const flips = (v, other, x, y, z) => { for (const i of of[v]) { if (dead[i]) continue; const c = [tri[i * 3], tri[i * 3 + 1], tri[i * 3 + 2]]; if (c.includes(other)) continue; const w = c.map(q => (q === v ? [x, y, z] : [p[q * 3], p[q * 3 + 1], p[q * 3 + 2]])), u = w[1].map((q, k) => q - w[0][k]), e = w[2].map((q, k) => q - w[0][k]), nn = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]], l = Math.hypot(...nn), o = c.map(q => [p[q * 3], p[q * 3 + 1], p[q * 3 + 2]]), ou = o[1].map((q, k) => q - o[0][k]), oe = o[2].map((q, k) => q - o[0][k]), on = [ou[1] * oe[2] - ou[2] * oe[1], ou[2] * oe[0] - ou[0] * oe[2], ou[0] * oe[1] - ou[1] * oe[0]], ol = Math.hypot(...on); if (l < 1e-9 || (ol > 1e-9 && (nn[0] * on[0] + nn[1] * on[1] + nn[2] * on[2]) / (l * ol) < 0.3)) return true; } return false; };
  const round = v => { const s = new Set(); for (const i of of[v]) if (!dead[i]) for (let k = 0; k < 3; k++) if (tri[i * 3 + k] !== v) s.add(tri[i * 3 + k]); return s; };
  let left = dead.length; while (left > most && heap.length) {
    const [, a, b, x, y, z, sa, sb] = pop(); if (gone[a] || gone[b] || stamp[a] !== sa || stamp[b] !== sb) continue; const ra = round(a), rb = round(b); let both = 0; for (const v of ra) if (rb.has(v)) both++; if (both > 2 || flips(a, b, x, y, z) || flips(b, a, x, y, z)) continue;
    p.set([x, y, z], a * 3); for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i]; gone[b] = 1; for (const i of of[b]) { if (dead[i]) continue; if (tri[i * 3] === a || tri[i * 3 + 1] === a || tri[i * 3 + 2] === a) { dead[i] = 1; left--; continue; } for (let k = 0; k < 3; k++) if (tri[i * 3 + k] === b) tri[i * 3 + k] = a; of[a].push(i); }
    of[a] = of[a].filter(i => !dead[i]); stamp[a]++; for (const v of round(a)) offer(a, v);
  }
  const map = new Map(), out = [], ix = []; for (let i = 0; i < dead.length; i++) if (!dead[i]) for (let k = 0; k < 3; k++) { const v = tri[i * 3 + k]; if (!map.has(v)) { map.set(v, out.length / 3); out.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); } ix.push(map.get(v)); }
  return { ...m, p: Float64Array.from(out), t: Uint32Array.from(ix) };
}
/** All parts together under `most` triangles, each by its share. */
export function farForm(parts, most = 3000) { const all = parts.reduce((s, m) => s + m.t.length / 3, 0); if (all <= most) return parts; return parts.map(m => thinned(m, Math.max(12, Math.floor(m.t.length / 3 / all * most)))); }
