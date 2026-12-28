// THE WAY FROM ANYWHERE TO ANYWHERE in a hall this large.  walk.plan() looks for a way over half-metre squares and gives up after some
// thousands of them, which is right for a room and too little for five terraces and a stair of 200 steps.  roads() keeps its answer for short ways
// and joins long ones over a net of points whose legs are known to be open.
/** nets: [[ [x, z, y], ... ], ...]: chains; two chains that share a point (within 10 cm) are joined there.  Returns the walk, with the better plan(). */
export function roads(walk, nets) {
  const pts = [], links = [], near = walk.plan, find = p => pts.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1 && Math.abs(q[2] - p[2]) < 0.3), lost = [];
  const node = p => { let i = find(p); if (i < 0) { i = pts.push(p) - 1; links.push([]); } return i; };
  for (const net of nets) for (let i = 0; i + 1 < net.length; i++) {
    const a = node(net[i]), b = node(net[i + 1]), d = Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
    if (walk.clear(pts[a], pts[b]) === undefined || walk.clear(pts[b], pts[a]) === undefined) { lost.push([pts[a], pts[b]]); continue; }
    links[a].push([b, d]); links[b].push([a, d]);
  }
  /** The nodes one can step to from p, with the little way there. */
  function join(p) {
    const l = pts.map((q, i) => [Math.hypot(q[0] - p[0], q[1] - p[1]) + Math.abs(q[2] - p[2]) * 4, i]).sort((a, b) => a[0] - b[0]).slice(0, 7), out = [];
    for (const [d, i] of l) if (walk.clear(p, pts[i]) !== undefined) { out.push([i, d, [[pts[i][0], pts[i][1]]]]); if (out.length > 2) return out; }
    if (!out.length) for (const [d, i] of l) { const w = near(p, pts[i], 1600); if (w) { out.push([i, d * 1.2, w]); break; } }
    return out;
  }
  walk.plan = (from, to, cap, shut) => {
    const a = [from[0], from[1], from[2] ?? walk.ground(from[0], from[1])]; let g = [to[0], to[1], to[2]];
    if (g[2] === undefined) { const h = walk.heights(g[0], g[1]); g[2] = h.length ? h.reduce((m, v) => Math.abs(v - a[2]) < Math.abs(m - a[2]) ? v : m) : a[2]; }
    const far = Math.hypot(a[0] - g[0], a[1] - g[1]) + Math.abs(a[2] - g[2]) * 3;
    if (far < 24) { const w = near(a, g, 2500, shut); if (w) return w; }            // (shut: what the way keeps clear of, honoured on the short ways; the net of roads does not know it)
    if (!walk.stand(g[0], g[1], g[2])) { const f = walk.free(g[0], g[1], g[2], 2.5); if (!f) return null; g = f; }
    if (walk.clear(a, g) !== undefined) return [[g[0], g[1]]];
    const A = join(a), B = join(g); if (!A.length || !B.length) return near(a, g, cap);
    const cost = pts.map(() => Infinity), came = pts.map(() => -1), done = pts.map(() => false); for (const [i, d] of A) cost[i] = Math.min(cost[i], d);
    for (;;) { let u = -1; for (let i = 0; i < pts.length; i++) if (!done[i] && cost[i] < Infinity && (u < 0 || cost[i] < cost[u])) u = i; if (u < 0) break; done[u] = true; for (const [v, d] of links[u]) if (cost[u] + d < cost[v]) { cost[v] = cost[u] + d; came[v] = u; } }
    let end = null, best = Infinity; for (const b of B) if (cost[b[0]] + b[1] < best) { best = cost[b[0]] + b[1]; end = b; } if (!end) return near(a, g, cap);
    const chain = []; for (let i = end[0]; i >= 0; i = came[i]) chain.unshift(i); const first = A.find(x => x[0] === chain[0]);
    const line = [...(first ? first[2].slice(0, -1).map(p => [p[0], p[1]]) : []), ...chain.map(i => [pts[i][0], pts[i][1]])];
    const back = near(pts[end[0]], g, 1600); if (!back) return near(a, g, cap); line.push(...back);
    const path = []; let at = a, i = 0;                                                      // pull the string tight
    while (i < line.length) { let j = Math.min(line.length - 1, i + 5), y; while (j > i && (y = walk.clear(at, line[j])) === undefined) j--; if (j === i) y = walk.clear(at, line[i], 0.12) ?? walk.ground(line[i][0], line[i][1], at[2]) ?? at[2]; path.push([line[j][0], line[j][1]]); at = [line[j][0], line[j][1], y]; i = j + 1; }
    return path;
  };
  walk.net = { points: pts, links, lost };
  return walk;
}
