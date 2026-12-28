// fine.js: the solved net is coarse (about 1,800 points); it is DRAWN as a surface four times as fine, smoothed by Loop's rule, so that a fold bends and does not break, and a hem is a line and not a row of corners.
//   const f = fine(index, uv, weld, keep, uv2)      index: Uint array of the drawn triangles; uv: Float32Array (2 a point) or null; weld: Int array, point -> particle;
//                                        uv2: a second place in the picture (a lining), or null
//   f.index, f.uv, f.n                   the finer mesh;   f.write(P, outP, outN)   P: places of the coarse drawn points, once a frame (about 0.3 ms)
// Only for what is drawn: the solver, her hands and the seat go on working with the net itself. keep: how much of a point's own place stays (1: it is not moved, .625: Loop's own rule).
export function fine(index, uv, weld, keep = .74, uv2 = null) {
  const nV = weld.length, T = index.length / 3, K = 1 << 20, edges = new Map(), wk = (a, b) => a < b ? a * K + b : b * K + a; let nP = 0; for (let i = 0; i < nV; i++) nP = Math.max(nP, weld[i] + 1);
  const rep = new Int32Array(nP).fill(-1); for (let i = 0; i < nV; i++) if (rep[weld[i]] < 0) rep[weld[i]] = i;
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const a = weld[index[t * 3 + k]], b = weld[index[t * 3 + (k + 1) % 3]], c = weld[index[t * 3 + (k + 2) % 3]]; if (a === b) continue; const q = wk(a, b); let e = edges.get(q); if (!e) edges.set(q, e = { a: Math.min(a, b), b: Math.max(a, b), o: [], id: -1 }); if (c !== a && c !== b) e.o.push(c); }
  const near = Array.from({ length: nP }, () => []), rim = Array.from({ length: nP }, () => []); for (const e of edges.values()) { near[e.a].push(e.b); near[e.b].push(e.a); if (e.o.length === 1) { rim[e.a].push(e.b); rim[e.b].push(e.a); } }
  const at = [0], ix = [], w = []; const row = (l) => { for (const [i, k] of l) { ix.push(rep[i] * 3); w.push(k); } at.push(ix.length); };          // every welded point of the finer net as a mixture of net points
  for (let p = 0; p < nP; p++) { const r = rim[p], n = near[p]; if (r.length === 2) row([[p, .5 + .5 * keep], [r[0], .25 - .25 * keep], [r[1], .25 - .25 * keep]]); else if (r.length || n.length < 3) row([[p, 1]]); else row([[p, keep], ...n.map(q => [q, (1 - keep) / n.length])]); }
  let id = nP; for (const e of edges.values()) { e.id = id++; row(e.o.length === 2 ? [[e.a, .375], [e.b, .375], [e.o[0], .125], [e.o[1], .125]] : [[e.a, .5], [e.b, .5]]); }
  const F = new Uint32Array(T * 12), UV = uv ? Array.from(uv) : null, U2 = uv2 ? Array.from(uv2) : null, W = Array.from(weld), mid = new Map(); let n = nV, m = 0;
  const half = (i, j) => { const q = wk(i, j); let r = mid.get(q); if (r === undefined) { mid.set(q, r = n++); const a = weld[i], b = weld[j]; W.push(a === b ? a : edges.get(wk(a, b)).id); if (UV) UV.push((uv[i * 2] + uv[j * 2]) / 2, (uv[i * 2 + 1] + uv[j * 2 + 1]) / 2); if (U2) U2.push((uv2[i * 2] + uv2[j * 2]) / 2, (uv2[i * 2 + 1] + uv2[j * 2 + 1]) / 2); } return r; };
  for (let t = 0; t < T; t++) { const a = index[t * 3], b = index[t * 3 + 1], c = index[t * 3 + 2], ab = half(a, b), bc = half(b, c), ca = half(c, a); for (const q of [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca]) F[m++] = q; }
  const At = Int32Array.from(at), Ix = Int32Array.from(ix), Wt = Float32Array.from(w), Wd = Int32Array.from(W), G = Uint32Array.from(F, i => Wd[i] * 3), X = new Float32Array(id * 3), N = new Float32Array(id * 3);
  return { index: F, uv: UV ? Float32Array.from(UV) : null, uv2: U2 ? Float32Array.from(U2) : null, n, weld: Wd, write(P, outP, outN) {
    for (let p = 0, o = 0; p < id; p++, o += 3) { let x = 0, y = 0, z = 0; for (let k = At[p]; k < At[p + 1]; k++) { const i = Ix[k], g = Wt[k]; x += P[i] * g; y += P[i + 1] * g; z += P[i + 2] * g; } X[o] = x; X[o + 1] = y; X[o + 2] = z; }
    N.fill(0); for (let t = 0; t < G.length; t += 3) { const a = G[t], b = G[t + 1], c = G[t + 2], ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz; }
    for (let i = 0, o = 0; i < n; i++, o += 3) { const q = Wd[i] * 3, a = N[q], b = N[q + 1], c = N[q + 2], l = Math.sqrt(a * a + b * b + c * c) || 1; outP[o] = X[q]; outP[o + 1] = X[q + 1]; outP[o + 2] = X[q + 2]; if (outN) { outN[o] = a / l; outN[o + 1] = b / l; outN[o + 2] = c / l; } }
  } };
}
