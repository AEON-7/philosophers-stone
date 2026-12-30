// ROADS FOR A WIDE LAND.  The way finder of a place (walk.js) searches half metre by half metre; along a quay of six hundred metres it gives up.  Here a few long straight
// stretches are laid out by hand, and a far way goes: to the nearest road on foot, along the roads, and on foot again to the goal.  Near ways stay as they were.
//   roads(walk, [[[x, z, y], [x, z, y], ...], ...])      lines of points; points that are the same join two lines
export function roads(walk, lines, far = 70) {
  const near = walk.plan, nodes = [], links = [], idx = new Map(), node = p => { const k = p.map(v => Math.round(v * 4)).join(','); if (!idx.has(k)) { idx.set(k, nodes.length); nodes.push(p); links.push([]); } return idx.get(k); };
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) + Math.abs((a[2] ?? 0) - (b[2] ?? a[2] ?? 0));
  for (const l of lines) for (let i = 1; i < l.length; i++) { const p = l[i - 1], q = l[i], n = Math.max(1, Math.round(d(p, q) / 40)); let a = node(p); for (let k = 1; k <= n; k++) { const e = k === n ? q : p.map((v, j) => v + (q[j] - v) * k / n), b = node(e), w = d(p, q) / n; links[a].push([b, w]); links[b].push([a, w]); a = b; } }      // (a point every forty metres)
  /** The nearest point of a road that can be reached on foot: { i, path } */
  function onto(p, back, shut) { const l = nodes.map((n, i) => [d(p, n), i]).sort((a, b) => a[0] - b[0]).slice(0, 5); for (const [, i] of l) { const path = back ? near(nodes[i], p, 9000, shut) : near(p, nodes[i], 9000, shut); if (path) return { i, path }; } return null; }
  walk.plan = (from, to, cap = 16000, shut = null) => {
    if (Math.hypot(from[0] - to[0], from[1] - to[1]) < far) { const p = near(from, to, cap, shut); if (p) return p; }
    const a = onto([from[0], from[1], from[2] ?? walk.ground(from[0], from[1])], false, shut), b = a && onto(to, true, shut); if (!b) return near(from, to, cap, shut);
    const cost = nodes.map(() => Infinity), came = [], open = new Set([a.i]); cost[a.i] = 0;
    while (open.size) { let m = -1; for (const i of open) if (m < 0 || cost[i] < cost[m]) m = i; open.delete(m); if (m === b.i) break; for (const [n, w] of links[m]) if (cost[m] + w < cost[n]) { cost[n] = cost[m] + w; came[n] = m; open.add(n); } }
    if (!Number.isFinite(cost[b.i])) return near(from, to, cap, shut);
    const mid = []; for (let i = b.i; i !== a.i; i = came[i]) mid.unshift(nodes[i]);
    // corners that a straight line saves
    const pts = [...a.path, ...mid.map(n => [n[0], n[1], n[2]]), ...b.path], out = []; let at = [from[0], from[1], from[2] ?? walk.ground(from[0], from[1])];
    for (let i = 0; i < pts.length;) { let j = Math.min(pts.length - 1, i + 8); while (j > i && (pts[j].length < 3 || Math.hypot(pts[j][0] - at[0], pts[j][1] - at[1]) > 260 || walk.clear(at, pts[j]) === undefined)) j--; out.push([pts[j][0], pts[j][1]]); at = [pts[j][0], pts[j][1], pts[j][2] ?? walk.ground(pts[j][0], pts[j][1], at[2]) ?? at[2]]; i = j + 1; }
    return out;
  };
  return (walk.__roads = { nodes, links });
}
