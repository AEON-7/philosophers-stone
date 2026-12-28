// Places a living figure goes to, and the paths between them.
//
// Places are written as functions of a realm's layout, so they move with it (a bigger temple, other chapels). Each has
// a reason, said plainly, because a place without one makes her wander. A folder may override them with places.json
// (docs/FIGURE.md); every place, whoever wrote it, is checked against the room's colliders and dropped if she could not
// stand there.
//
//   const places = sanctumPlaces(layout)                 [{ id, title, why, pos:[x,z], yaw, home? }]
//   const nav = createPlanner({ colliders, nogo, radius, self, places, extra })
//   nav.plan(from:[x,z], to:[x,z], { avoid: [{x,z,r}] })  -> [[x,z], ...] (from .. to) or null
//   nav.clearance([x,z])                                   metres to the nearest collider edge (minus her radius)
//   nav.escape([x,z])                                      the nearest point she fits at (plan() starts there when `from` is not free)
//   createWalkPlanner(walk), spotPlaces(spots)              the same for a place (web/js/world/places): its walk, its list of spots
//   nav.blocked(path, i0, upto, avoid)                     does a dynamic circle sit on the path ahead?
const TAU = Math.PI * 2;
const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]);

/**
 * The places in a persona's temple (web/js/world/sanctum.js layout). l: { figX, figZ, figYaw, colR, Ri, N, defs:
 * [{kind, angle}] (chapels), altarR (the altar's steps), standR (where the visitor stands to see a chapel) }.
 */
export function sanctumPlaces(l, he = false) {
  const out = [];
  out.push({ id: 'home', home: true, title: 'her dais', why: 'where she receives visitors, turned toward the door they come in by', pos: [l.figX, l.figZ], yaw: l.figYaw });
  // before the altar, on the door's side of it, looking at the cradle under the oculus
  {
    // 0.95 rad round from her dais, on whichever hand comes toward the door (+Z). (Once it was always
    // +0.95, which with her dais at (-3.6, -1.7) put her on the far side of the altar, hidden by it from the door.)
    const a0 = Math.atan2(l.figZ, l.figX), a = a0 + (Math.sin(a0 + 0.95) >= Math.sin(a0 - 0.95) ? 0.95 : -0.95);
    const r = l.altarR + 0.55, p = [Math.cos(a) * r, Math.sin(a) * r];
    out.push({ id: 'altar', title: 'before the altar', why: 'the altar holds the stone she values most; she goes to stand before it', pos: p, yaw: yawTo(p, [0, 0]) });
  }
  // the mouth of each of the two chapels beside the door, looking in
  for (const d of l.defs || []) {
    if (d.kind !== 'reliquary' && d.kind !== 'quarry') continue;
    const r = l.standR, p = [Math.cos(d.angle) * r, Math.sin(d.angle) * r];
    out.push({ id: d.kind, title: d.kind === 'reliquary' ? 'at the Reliquary' : 'at the Quarry',
      why: d.kind === 'reliquary' ? 'the Reliquary keeps her shattered stones; she looks in on what was broken' : 'the Quarry holds her sparks and ore, what may yet become stones; she looks in on it',
      pos: p, yaw: Math.atan2(Math.cos(d.angle), Math.sin(d.angle)) });
  }
  // under her banners at the back of the hall, facing them
  {
    const r = l.colR - 2.2, p = [0, -r];
    out.push({ id: 'banners', title: 'beneath her banners', why: 'her colours hang at the back of the hall, across from the door; she walks there and looks up at them', pos: p, yaw: Math.PI });
  }
  if (he) for (const p of out) for (const k of ['title', 'why']) p[k] = p[k].replace(/\bher\b/g, 'his').replace(/\bshe\b/g, 'he');
  return out;
}

// ------------------------------------------------------------------ geometry
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
function inGap(a, gaps) {
  for (const [a0, a1] of gaps || []) {
    if (Math.abs(a1 - a0) >= TAU - 1e-3) return true;
    const span = wrap(a1 - a0), rel = wrap(a - a0);
    if (span >= 0 ? (rel >= 0 && rel <= span) : (rel <= 0 && rel >= span)) return true;
  }
  return false;
}
/** Distance from point (x, z) to the surface of collider c (negative inside); the same shapes as core/nav.js. */
export function distTo(c, x, z) {
  if (c.type === 'circle') return Math.hypot(x - c.x, z - c.z) - c.r;
  if (c.type === 'seg') {
    const ex = c.x2 - c.x1, ez = c.z2 - c.z1, L2 = ex * ex + ez * ez || 1e-9;
    const k = clamp(((x - c.x1) * ex + (z - c.z1) * ez) / L2, 0, 1);
    return Math.hypot(x - c.x1 - ex * k, z - c.z1 - ez * k) - (c.t ?? 0.25);
  }
  if (c.type === 'ring') {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (inGap(Math.atan2(dz, dx), c.gaps)) return Infinity;
    return Math.abs(d - c.r) - (c.t ?? 0.6);
  }
  return Infinity;
}
export function segCircle(ax, az, bx, bz, cx, cz) {
  const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9;
  const k = clamp(((cx - ax) * ex + (cz - az) * ez) / L2, 0, 1);
  return Math.hypot(ax + ex * k - cx, az + ez * k - cz);
}

/** Does any avoid-circle sit on the path within `ahead` metres of point `at` (on segment i0)? */
const blockedBy = (hitsAvoid) => (path, i0, at, ahead, avoid) => {
  let left = ahead, a = at;
  for (let i = i0; i < path.length - 1 && left > 0; i++) {
    const b = path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(1, left / (L || 1e-9));
    const e = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    if (hitsAvoid(a, e, avoid)) return true;
    left -= L; a = b;
  }
  return false;
};

/**
 * colliders: the realm's (the array nav uses); self: her own collider (left out); nogo: extra circles she keeps out of
 * (steps she does not climb); radius: her clearance; bounds: [x,z,r] she stays inside.
 */
export function createPlanner({ colliders, self = null, nogo = [], radius = 0.45, bounds = null, extra = [] }) {
  const near = (c) => !bounds || (c.type === 'circle' ? Math.hypot(c.x - bounds[0], c.z - bounds[1]) < bounds[2] + c.r + 2
    : c.type === 'seg' ? segCircle(c.x1, c.z1, c.x2, c.z2, bounds[0], bounds[1]) < bounds[2] + 2
    : c.type === 'ring' ? Math.abs(Math.hypot(c.x - bounds[0], c.z - bounds[1]) - c.r) < bounds[2] + 2 + (c.t ?? 0.6) || c.r < bounds[2] + 4 : false);
  const solid = colliders.filter(c => c !== self && near(c)).concat(nogo.map(n => ({ type: 'circle', x: n.x, z: n.z, r: n.r })));
  const clearance = (p) => { let m = Infinity; for (const c of solid) { const d = distTo(c, p[0], p[1]); if (d < m) m = d; } if (bounds) m = Math.min(m, bounds[2] - Math.hypot(p[0] - bounds[0], p[1] - bounds[1])); return m - radius; };
  const free = (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.12));
    for (let i = 0; i <= n; i++) { const k = i / n; if (clearance([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]) < 0) return false; }
    return true;
  };
  // waypoints: rings around the middle of the room, every place, and whatever the realm adds; only those she fits at
  const pts = [];
  const add = (p) => { if (clearance(p) >= 0.02) pts.push(p); };
  for (const p of extra) add(p);
  const edges = [];                      // adjacency lists of [j, length]
  function link() {
    edges.length = 0;
    for (let i = 0; i < pts.length; i++) edges.push([]);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const L = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
      if (L > 9) continue;
      if (free(pts[i], pts[j])) { edges[i].push([j, L]); edges[j].push([i, L]); }
    }
  }
  link();
  const hitsAvoid = (a, b, avoid) => avoid.some(o => segCircle(a[0], a[1], b[0], b[1], o.x, o.z) < o.r + radius);
  /** The nearest point she fits at, within 2.5 m of p (a figure set down inside a collider or a no-go circle walks out
   *  of it the shortest way), or null. */
  function escape(p) {
    for (let r = 0.05; r <= 2.5; r += 0.05) {
      let best = null, bc = -Infinity;
      for (let k = 0; k < 32; k++) {
        const a = k / 32 * Math.PI * 2, q = [p[0] + Math.sin(a) * r, p[1] + Math.cos(a) * r], c = clearance(q);
        if (c >= 0.02 && c > bc) { bc = c; best = q; }
      }
      if (best) return best;
    }
    return null;
  }
  function plan(from, to, { avoid = [] } = {}) {
    if (clearance(to) < 0) return null;
    // set down where she does not fit (inside a collider, a step she does not climb): out the shortest way first
    if (clearance(from) < 0) {
      const e = escape(from); if (!e) return null;
      const rest = plan(e, to, { avoid });
      if (!rest) return null;
      // only just out of room (a turn on the spot moved her a few cm over the line): no hop back over it first, which
      // would set her off on a heading of its own; straight to the farthest point she reaches without going deeper in
      const c0 = clearance(from);
      if (c0 > -0.25) for (let j = rest.length - 1; j > 0; j--) {
        const b = rest[j], L = Math.hypot(b[0] - from[0], b[1] - from[1]), n = Math.max(1, Math.ceil(L / 0.06)); let ok = !hitsAvoid(from, b, avoid);
        for (let i = 1; ok && i <= n; i++) if (clearance([from[0] + (b[0] - from[0]) * i / n, from[1] + (b[1] - from[1]) * i / n]) < c0 - 0.01) ok = false;
        if (ok) return [from.slice(), ...rest.slice(j)];
      }
      return [from.slice(), ...rest];
    }
    if (free(from, to) && !hitsAvoid(from, to, avoid)) return [from.slice(), to.slice()];
    // Dijkstra over the waypoints, joined to the two ends
    const n = pts.length, S = n, T = n + 1, P = (i) => (i === S ? from : i === T ? to : pts[i]);
    const nb = (i) => {
      const out = [];
      if (i === S || i === T) { for (let j = 0; j < n; j++) { const L = Math.hypot(pts[j][0] - P(i)[0], pts[j][1] - P(i)[1]); if (L < 9 && free(P(i), pts[j]) && !hitsAvoid(P(i), pts[j], avoid)) out.push([j, L]); } return out; }
      for (const [j, L] of edges[i]) if (!hitsAvoid(pts[i], pts[j], avoid)) out.push([j, L]);
      const Lt = Math.hypot(to[0] - pts[i][0], to[1] - pts[i][1]);
      if (Lt < 9 && free(pts[i], to) && !hitsAvoid(pts[i], to, avoid)) out.push([T, Lt]);
      return out;
    };
    const dist = new Float64Array(n + 2).fill(Infinity), prev = new Int32Array(n + 2).fill(-1), done = new Uint8Array(n + 2);
    dist[S] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n + 2; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === T) break;
      done[u] = 1;
      for (const [v, L] of nb(u)) if (dist[u] + L < dist[v]) { dist[v] = dist[u] + L; prev[v] = u; }
    }
    if (!Number.isFinite(dist[T])) return null;
    const out = []; for (let u = T; u >= 0; u = prev[u]) out.push(P(u).slice());
    out.reverse();
    // shortcut: drop a waypoint when its neighbours see each other
    for (let i = 0; i + 2 < out.length;) { if (free(out[i], out[i + 2]) && !hitsAvoid(out[i], out[i + 2], avoid)) out.splice(i + 1, 1); else i++; }
    return out;
  }
  const blocked = blockedBy(hitsAvoid);
  /** More points to go by, for a way nobody needed until now. */
  const more = (list) => { for (const p of list) add(p); link(); };
  return { plan, more, escape, clearance, free, blocked, points: pts, solid, edges, get edgeCount() { return edges.reduce((s, e) => s + e.length, 0) / 2; } };
}

/**
 * The same planner over a place's walk (web/js/world/places/walk.js): floors over floors, stairs, water nobody steps into.
 * The way is found on the walk's own half-metre grid, so where she goes is where a visitor could go; the figure tells it
 * the floor she is on (`heed`). Points are [x, z] or [x, z, y].
 */
export function createWalkPlanner(walk, { radius = 0.45, steps = false } = {}) {
  let floor = () => undefined;
  const at = (p) => [p[0], p[1], p[2] ?? floor() ?? walk.ground(p[0], p[1]) ?? 0];
  const hitsAvoid = (a, b, avoid) => avoid.some(o => segCircle(a[0], a[1], b[0], b[1], o.x, o.z) < o.r + radius);
  const fits = (p) => { const q = at(p); return walk.stand(q[0], q[1], q[2], 0.05); };
  const clearance = (p) => (fits(p) ? 0.1 : -0.1);
  // (the place's walls do not move; what a persona hangs there does, now and then: forgotten when the list is long)
  const known = new Map(), SIDE = 0.32;
  function roomy(p) {
    const k = Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10) + ',' + Math.round(p[2] * 2); let r = known.get(k);
    if (r === undefined) { r = true; for (const [x, z] of [[SIDE, 0], [-SIDE, 0], [0, SIDE], [0, -SIDE]]) if (!walk.stand(p[0] + x, p[1] + z, p[2], 0.05)) { r = false; break; } if (known.size > 40000) known.clear(); known.set(k, r); }
    return r;
  }
  const free = (a, b) => walk.clear(at(a), b) !== undefined;
  const escape = (p) => { const q = at(p), f = walk.free(q[0], q[1], q[2], 2.5); return f ? [f[0], f[1]] : null; };
  /** level: only over floor as high as where she starts (round a low step, not up and down it again); null where that goes nowhere near. */
  function plan(from, to, { avoid = [], level = false } = {}) {
    if (!fits(to)) return null;
    const f = at(from), out = [[from[0], from[1]]]; let a = f;
    if (!fits(from)) { const e = walk.free(f[0], f[1], f[2], 2.5); if (!e) return null; a = e; if (Math.hypot(e[0] - f[0], e[1] - f[1]) > 0.25) out.push([e[0], e[1]]); }
    // room to spare on both sides first (her walk swings up to 0.3 m off the line she planned); where there is none, the bare way
    const lee = (p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 0.8 || Math.hypot(p[0] - to[0], p[1] - to[1]) < 0.8 || roomy(p);
    const tight = (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.3)); let y = p[2]; for (let i = 1; i <= n; i++) { const x = p[0] + (q[0] - p[0]) * i / n, z = p[1] + (q[1] - p[1]) * i / n; y = walk.ground(x, z, y) ?? y; if (!lee([x, z, y])) return true; } return false; };
    // (standing inside someone's circle already: the way out of it is open, the way deeper in is not)
    const shut = avoid.length ? (p, q) => avoid.some(o => { const d = segCircle(p[0], p[1], q[0], q[1], o.x, o.z); return d < o.r + radius && !(Math.hypot(p[0] - o.x, p[1] - o.z) < o.r + radius && Math.hypot(q[0] - o.x, q[1] - o.z) > Math.hypot(p[0] - o.x, p[1] - o.z) && d > Math.hypot(p[0] - o.x, p[1] - o.z) - 0.02); }) : null;
    const rises = (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25)); for (let i = 1; i <= n; i++) { const g = walk.ground(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n, a[2]); if (g === undefined || Math.abs(g - a[2]) > 0.06) return true; } return false; };
    if (level) { const way = walk.plan(a, to, 3000, (p, q) => rises(p, q) || (shut && shut(p, q)) || tight(p, q)); return way ? out.concat(way.map(p => [p[0], p[1]])) : null; }
    let way = walk.plan(a, to, undefined, shut ? (p, q) => shut(p, q) || tight(p, q) : tight);
    // (and rather a hand's breadth less on one side than a long way round: thirty metres about a garden, for a column stood near his elbow)
    const straight = Math.hypot(to[0] - a[0], to[1] - a[1]), long = (w) => w.reduce((s, p, i) => s + Math.hypot(p[0] - (i ? w[i - 1] : a)[0], p[1] - (i ? w[i - 1] : a)[1]), 0);
    if (!way) way = walk.plan(a, to, undefined, shut); else if (long(way) > straight * 1.6 + 3) { const bare = walk.plan(a, to, undefined, shut); if (bare && long(bare) * 1.5 + 2 < long(way)) way = bare; }
    const all = way && out.concat(way.map(p => [p[0], p[1]]));
    return all && steps && walk.steps ? straightOnStairs(walk, all, f[2], { way: (p, q) => walk.plan(p, q, undefined, tight) || walk.plan(p, q, undefined, shut), blocked: shut || undefined }) : all;
  }
  return { plan, levels: true, escape, clearance, free, blocked: blockedBy(hitsAvoid), heed(fn) { floor = fn; } };
}

/** The ground under her in a place: the floor she could step onto from height y; past an edge (the storey below) there is none.  A stair is a slope to whoever walks it so; .sole: what the
 *  soles stand on where a stair says how many steps it has (walk.js, `treads`), else none. */
const within = (floor) => (x, z, y) => { const g = floor(x, z, y); return g !== undefined && y !== undefined && g < y - 0.9 ? undefined : g; };
export const walkGround = (walk) => { const g = within((x, z, y) => walk.ground(x, z, y)); if (walk.steps) g.sole = within(walk.tread); return g; };
/** The same for somebody who lives there and has the clips for it: such a stair is there step by step.  .steps: the most a stair of this place has.  Where none says so it is walkGround. */
export const feetGround = (walk) => { if (!walk.steps) return walkGround(walk); const g = within(walk.tread); g.steps = walk.steps; return g; };

/** A way that goes over a stair with real steps goes straight up or down it: in a lane across the steps, begun a stride or two before the first of them and left a little after the last.  (The
 *  shortest way cuts across them.)  A way that begins on the stair, where somebody was stopped, goes on in the lane he stands in.  Where no lane is free the way stays as it was.
 *  way(from, to): the shortest way between two points [x, z, y], or null; blocked(a, b): somebody stands between them. */
export function straightOnStairs(walk, path, y, { way, blocked = () => false, before = [2.4, 1.3], after = 0.7 }) {
  for (const f of walk.stepped) {
    const { x, z, ux, uz, run, half } = f.lane, S = (p) => (p[0] - x) * ux + (p[1] - z) * uz, K = (p) => -(p[0] - x) * uz + (p[1] - z) * ux, P = (s, k) => [x + ux * s - uz * k, z + uz * s + ux * k];
    let first = null, last = null, n = 0;
    for (let i = 0; i < path.length; i++) { const a = path[Math.max(0, i - 1)], b = path[i], m = i ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1)) : 1; for (let j = 1; j <= m; j++, n++) { const p = [a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m], s = S(p), k = K(p); if (s >= 0 && s <= run && Math.abs(k) <= half) { last = { s, k, n }; first ??= last; } } }
    if (!first || Math.abs(last.s - first.s) < 0.6 || last.n === n - 1) continue;          // (not over it; or a place on the steps, where nobody goes to stand)
    const up = last.s > first.s, on = first.n === 0, room = half - 0.36, clamp = (k) => Math.max(-room, Math.min(room, k)), want = clamp(on ? first.k : (first.k + last.k) / 2), end = up ? run : 0, begin = up ? 0 : run - run / f.steps, sg = up ? 1 : -1, y0 = f.y(...P(begin, 0)), y1 = f.y(...P(end, 0));
    const from = [path[0][0], path[0][1], y], goal = path[path.length - 1];
    // (first a lane whose beginning he sees from where he stands, not far beside the one he would have come to; then the one he would have come to, begun as far off as there is room for, and those beside it)
    const tries = on ? [[0, 0]] : [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4].flatMap((d) => before.map((far) => [d, far, Math.abs(d) + (before[0] - far) * 0.7])).sort((p, q) => p[2] - q[2]);
    if (!on) for (const t of tries.slice()) if (Math.abs(t[0]) <= 1) { const k = clamp(want + t[0]); if (Math.abs(k) > room - 0.01 || t[0] === 0) tries.unshift([...t, true]); }
    for (const [d, far, , seen] of tries) {
      const k = clamp(want + d), a = on ? from : [...P(begin - sg * far, k), y0], b = [...P(end + sg * after, k), y1]; if (!walk.stand(b[0], b[1], y1) || !on && !walk.stand(a[0], a[1], y0) || blocked(a, b) || walk.clear(a, b) === undefined) continue;
      if (seen && (blocked(from, a) || walk.clear(from, a) === undefined)) continue;
      const head = on ? [] : seen ? [a] : way(from, a); if (!head) continue;
      // (never past the lane and back into it; and the long run-up only where he comes along it: out of a bend he stops at the lane's mouth and turns, figure.js mouthOf)
      if (!on) { const all = [from, ...head]; let i = all.length - 2; while (i > 0 && Math.hypot(a[0] - all[i][0], a[1] - all[i][1]) < 0.8) i--; const l = all[i]; if (((a[0] - l[0]) * ux + (a[1] - l[1]) * uz) * sg < (far > 2 ? 0.8 : -0.3) * Math.hypot(a[0] - l[0], a[1] - l[1])) continue; }
      const tail = way(b, goal); if (!tail) continue;
      path = [path[0], ...head, b, ...tail]; break;
    }
  }
  return path.map((p) => [p[0], p[1]]);
}

/** A place's list of spots ({ id: { at: [x, z], y, look: [x, z], pose, title, why, home } }) as places to go to; a spot where
 *  she rests on something (a seat, a bed: `use`) is left out while she has no way to: beside her bed she would be said to lie on it. */
export function spotPlaces(spots, { sits = false } = {}) {
  const out = [];
  for (const [id, s] of Object.entries(spots || {})) {
    if (!s || !Array.isArray(s.at) || (!sits && !Array.isArray(s.sit) && (s.pose === 'sit' || (s.use && (s.use.bed !== undefined || s.use.seat))))) continue;
    const p = { id, title: s.title || id, why: s.why || '', pos: [s.at[0], s.at[1], s.y || 0], yaw: s.look ? yawTo(s.at, s.look) : s.yaw || 0, home: !!s.home };
    if (s.view) p.view = true; if (s.pose === 'sit' && Array.isArray(s.sit)) p.sit = s.sit.slice(0, 2);       // (view: that way first, whoever is near; sit: where he stands when he lets himself down, figure.js)
    out.push(p);
  }
  if (out.length && !out.some(p => p.home)) out[0].home = true;
  return out;
}

/** The waypoints of a sanctum: two rings round the altar and the ambulatory, inside the columns. */
export function sanctumWaypoints(l) {
  const out = [];
  for (let k = 0; k < 16; k++) { const a = k * TAU / 16; out.push([Math.cos(a) * (l.altarR + 0.9), Math.sin(a) * (l.altarR + 0.9)]); }
  for (let k = 0; k < 24; k++) { const a = (k + 0.5) * TAU / 24; const r = l.colR - 1.9; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return out;
}

/** Length of a path (metres). */
export const pathLength = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };

/** What somebody has for himself in his own house beside the spots every house gives him (look.json, `manner.house`; docs/FIGURE.md, "At home in a temple of his own"):
 *  [{ id, title, why, pos: [x, z], yaw, sit?: [x, z], steps?, via?, by?: { type, x, z, r }, is?: a collider }].  `by`: only where that very thing of the house stands (a bench is
 *  there or not, by how many chapels there are); `is`: its true shape, for a way that leads close up to it (a visitor's bench is one round thing to walk about).
 *  `via`: points to go by, where the house's own do not reach; `steps`: in how many small steps he feels his way back to the seat.
 *  Of several with one id the first that holds counts.  What he cannot get to is left out. */
export function houseSpots(places, own, { planner, colliders = [], sits = false } = {}) {
  const out = [...places], home = places.find(p => p.home) || places[0], same = (a, b) => typeof b !== 'number' || Math.abs(a - b) < 0.06;
  for (const s of Array.isArray(own) ? own.slice(0, 40) : []) {
    if (!s || !/^[a-z0-9_-]{1,40}$/.test(s.id || '') || !Array.isArray(s.pos) || !s.pos.every(Number.isFinite) || out.some(p => p.id === s.id) || (s.sit && !sits)) continue;
    const thing = s.by ? colliders.find(c => c.type === s.by.type && ['x', 'z', 'r'].every(k => same(c[k], s.by[k]))) : null; if (s.by && !thing) continue;
    const i = thing && s.is ? planner.solid.indexOf(thing) : -1; if (i >= 0) planner.solid[i] = { ...s.is };
    if (planner.more && Array.isArray(s.via)) planner.more(s.via.filter(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)).slice(0, 12));
    if (home && !planner.plan(home.pos, s.pos)) { if (i >= 0) planner.solid[i] = thing; continue; }
    out.push({ id: s.id, title: String(s.title || s.id), why: String(s.why || ''), pos: s.pos.slice(0, 2), yaw: +s.yaw || 0, ...(s.sit ? { sit: s.sit.slice(0, 2) } : {}), ...(s.sit && s.steps > 1 ? { steps: Math.min(4, s.steps | 0) } : {}) });
  }
  return out;
}
/** Validate places from a file: [{id, title, why, pos:[x,z], yaw_deg}] -> places (bad ones dropped, reasons listed). */
export function readPlaces(doc, clearance) {
  const out = [], dropped = [];
  const list = doc && Array.isArray(doc.places) ? doc.places.slice(0, 16) : [];
  for (const p of list) {
    const id = String((p && p.id) || '').slice(0, 40);
    if (!/^[a-z0-9_-]{1,40}$/.test(id)) { dropped.push('a place without a proper id'); continue; }
    if (!Array.isArray(p.pos) || p.pos.length !== 2 || !p.pos.every(Number.isFinite)) { dropped.push(id + ': pos'); continue; }
    if (!(typeof p.why === 'string' && p.why.trim())) { dropped.push(id + ': no reason given (why)'); continue; }
    if (clearance && clearance(p.pos) < 0) { dropped.push(id + ': she does not fit there'); continue; }
    out.push({ id, title: String(p.title || id).slice(0, 80), why: p.why.slice(0, 240), pos: p.pos.slice(), yaw: Number.isFinite(p.yaw_deg) ? p.yaw_deg * Math.PI / 180 : 0, home: id === 'home' });
  }
  return { places: out, dropped };
}
