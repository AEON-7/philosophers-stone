// Where one can stand and go in a place: floors at any height (one above another too), stairs, height fields, walls, posts,
// and the way from here to there.  Pure arithmetic, no three.js: the walker (core/nav.js), the click on the ground and the
// test of every place (tests/places.browser.cjs) all ask this one object, so what is tested is what is walked.
//
//   const W = createWalk();
//   W.floor({ rect: [-8, -10, 8, 10] }, 0);                       a flat floor
//   W.floor({ ring: [0, 0, 14, 18] }, 5.2);                       a gallery over it: the walker stays on the floor he is on
//   W.floor({ rect: [-60, 10, 60, 90] }, (x, z) => land(x, z));   a height field (return undefined where there is no ground)
//   W.stair({ from: [0, 0, 6], to: [0, 3, 0.6], width: 3 });      feet follow the noses of the steps
//   W.wall([-8, -10], [8, -10], { t: 0.3 });                      t is HALF the thickness; y0, y1 limit it in height
//   W.box({ x, z, w, d, ry }), W.post({ x, z, r }), W.ring({ x, z, r, t, gaps })
//   W.deny({ disc: [0, 0, 3] })                                   nobody steps here (water, a hole), though no wall stands there
//   W.movers.push({ x, z, y, r })                                 someone else who walks here (its owner moves x, z, y): walkers are eased round them
//
// THE RULE THAT KEEPS EVERYONE IN THE WORLD: a step is taken only when there is floor under it, no more than STEP higher or
// lower.  Where the floors end the world ends, wall or no wall; still put a parapet there, so that the eye understands it.
export const EYE = 1.65, RADIUS = 0.38, STEP = 0.55, HEAD = 1.9;
const SUB = 0.15, CELL = 4, GRID = 0.5, INF = Infinity;

const inPoly = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
const inArc = (a, a0, a1) => { const span = a1 - a0; if (Math.abs(span) >= Math.PI * 2 - 1e-6) return true; let r = (a - a0) % (Math.PI * 2); if (r < 0) r += Math.PI * 2; return r <= span; };

/** { rect: [x0, z0, x1, z1], turn?, at? } | { disc: [x, z, r] } | { ring: [x, z, r0, r1], arc?: [a0, a1] } | { poly: [[x, z], ...] } | { in: (x, z) => bool, box: [x0, z0, x1, z1] }
 *  -> { box, has(x, z) }.  Angles are atan2(z, x), arcs run from a0 up to a1. */
export function shapeOf(s) {
  if (s.rect) {
    const [x0, z0, x1, z1] = s.rect;
    if (!s.turn) return { box: [x0, z0, x1, z1], has: (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1 };
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, c = Math.cos(s.turn), n = Math.sin(s.turn), hw = (x1 - x0) / 2, hd = (z1 - z0) / 2, R = Math.hypot(hw, hd);      // turned about its middle like Object3D.rotation.y
    return { box: [cx - R, cz - R, cx + R, cz + R], has: (x, z) => { const dx = x - cx, dz = z - cz; return Math.abs(dx * c - dz * n) <= hw && Math.abs(dx * n + dz * c) <= hd; } };
  }
  if (s.disc) { const [cx, cz, r] = s.disc; return { box: [cx - r, cz - r, cx + r, cz + r], has: (x, z) => (x - cx) ** 2 + (z - cz) ** 2 <= r * r }; }
  if (s.ring) { const [cx, cz, r0, r1] = s.ring, a = s.arc; return { box: [cx - r1, cz - r1, cx + r1, cz + r1], has: (x, z) => { const d = (x - cx) ** 2 + (z - cz) ** 2; return d >= r0 * r0 && d <= r1 * r1 && (!a || inArc(Math.atan2(z - cz, x - cx), a[0], a[1])); } }; }
  if (s.poly) { const xs = s.poly.map(p => p[0]), zs = s.poly.map(p => p[1]); return { box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], has: (x, z) => inPoly(s.poly, x, z) }; }
  if (s.in && s.box) return { box: s.box, has: s.in };
  throw new Error('walk: a shape is rect, disc, ring, poly, or in + box');
}

export function createWalk() {
  const floors = [], denied = [], solids = [], movers = [], stepped = [], hash = new Map();
  let edges = new Map(), room = new Map(), dirty = true, only = null;      // only: the floors that count just now (a deck under way), or null: all
  const key = (i, j) => i * 73856093 ^ j * 19349663;
  const changed = () => { dirty = true; edges = new Map(); room = new Map(); };

  function boxOf(c) {
    if (c.type === 'seg') return [Math.min(c.x1, c.x2) - c.t, Math.min(c.z1, c.z2) - c.t, Math.max(c.x1, c.x2) + c.t, Math.max(c.z1, c.z2) + c.t];
    if (c.type === 'box') { const R = Math.hypot(c.hw, c.hd); return [c.x - R, c.z - R, c.x + R, c.z + R]; }
    const R = c.r + (c.type === 'ring' ? c.t : 0); return [c.x - R, c.z - R, c.x + R, c.z + R];
  }
  function index() {
    hash.clear(); dirty = false;
    solids.forEach(c => {
      const b = boxOf(c), i0 = Math.floor((b[0] - RADIUS - 0.3) / CELL), i1 = Math.floor((b[2] + RADIUS + 0.3) / CELL), j0 = Math.floor((b[1] - RADIUS - 0.3) / CELL), j1 = Math.floor((b[3] + RADIUS + 0.3) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        if (c.type === 'ring' || c.type === 'seg') {                          // only the cells it really touches
          const mx = (i + 0.5) * CELL, mz = (j + 0.5) * CELL, half = CELL * 0.7072 + RADIUS + 0.3 + c.t;
          const d = c.type === 'ring' ? Math.abs(Math.hypot(mx - c.x, mz - c.z) - c.r) : segDist(c, mx, mz);
          if (d > half) continue;
        }
        const k = key(i, j); let l = hash.get(k); if (!l) hash.set(k, l = []); l.push(c);
      }
    });
  }
  const NONE = [];
  const near = (x, z) => { if (dirty) index(); return hash.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE; };
  const stands = (c, y) => c.on !== false && c.y0 < y + 1.6 && c.y1 > y + 0.12;                  // does it bar someone whose feet are at y?

  /** How far p must go to be clear of c: [dx, dz] or null. */
  const out = [0, 0];
  function push(c, x, z, rad) {
    if (c.type === 'circle') {
      const dx = x - c.x, dz = z - c.z, m = c.r + rad, d2 = dx * dx + dz * dz; if (d2 >= m * m) return null;
      const d = Math.sqrt(d2); if (d < 1e-5) { out[0] = m; out[1] = 0; } else { out[0] = dx / d * (m - d); out[1] = dz / d * (m - d); } return out;
    }
    if (c.type === 'seg') {
      const ex = c.x2 - c.x1, ez = c.z2 - c.z1, l2 = ex * ex + ez * ez || 1e-9, k = Math.min(1, Math.max(0, ((x - c.x1) * ex + (z - c.z1) * ez) / l2));
      let dx = x - c.x1 - ex * k, dz = z - c.z1 - ez * k; const m = c.t + rad, d2 = dx * dx + dz * dz; if (d2 >= m * m) return null;
      let d = Math.sqrt(d2); if (d < 1e-5) { const l = Math.sqrt(l2); dx = -ez / l; dz = ex / l; d = 1; out[0] = dx * m; out[1] = dz * m; return out; }
      out[0] = dx / d * (m - d); out[1] = dz / d * (m - d); return out;
    }
    if (c.type === 'ring') {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1e-5, half = c.t + rad; if (Math.abs(d - c.r) >= half) return null;
      const a = Math.atan2(dz, dx);
      for (const [a0, a1] of c.gaps) if (inArc(a, a0, a1)) {                                      // in a doorway: only its two jambs hold one back
        for (const e of [a0, a1]) for (const r of [c.r - c.t, c.r, c.r + c.t]) { const ex = x - c.x - Math.cos(e) * r, ez = z - c.z - Math.sin(e) * r, l = Math.hypot(ex, ez); if (l < rad && l > 1e-6) { out[0] = ex / l * (rad - l); out[1] = ez / l * (rad - l); return out; } }
        return null;
      }
      const to = d < c.r ? c.r - half : c.r + half; out[0] = dx / d * (to - d); out[1] = dz / d * (to - d); return out;
    }
    const cs = Math.cos(c.ry), sn = Math.sin(c.ry), wx = x - c.x, wz = z - c.z, lx = wx * cs - wz * sn, lz = wx * sn + wz * cs;      // into the box's own frame
    const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz)); let ox = lx - qx, oz = lz - qz; const d2 = ox * ox + oz * oz;
    if (d2 >= rad * rad) return null;
    if (d2 > 1e-10) { const d = Math.sqrt(d2); ox *= (rad - d) / d; oz *= (rad - d) / d; }
    else { const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz); if (px < pz) { ox = (lx < 0 ? -1 : 1) * (px + rad); oz = 0; } else { ox = 0; oz = (lz < 0 ? -1 : 1) * (pz + rad); } }
    out[0] = ox * cs + oz * sn; out[1] = -ox * sn + oz * cs; return out;
  }

  /** The height of the floor at (x, z) for someone whose feet are at y: the highest that is no more than STEP above them. No y: the first floor laid there. undefined: nothing to stand on. */
  function ground(x, z, y) {
    let best, low = INF;
    for (const f of floors) {
      if (f.on === false || (only && !only.has(f))) continue; const b = f.box; if (x < b[0] || x > b[2] || z < b[1] || z > b[3] || !f.has(x, z)) continue;
      const h = typeof f.y === 'number' ? f.y : f.y(x, z); if (h === undefined || h === null || !Number.isFinite(h)) continue;
      if (y === undefined) return h;
      if (h <= y + STEP) { if (best === undefined || h > best) best = h; } else if (f.solid !== undefined && y + HEAD > f.solid) return undefined; else if (f.head && h < low) low = h;
    }
    if (best !== undefined && low - best < HEAD) return undefined;                                // a stair or gallery too low to go under
    return best;
  }
  /** The same for a pair of feet that stand ON the steps: a stair that says how many steps it has (`treads`) is there as it is drawn, tread by tread; every other floor is what ground() says. */
  function tread(x, z, y) {
    const g = ground(x, z, y); if (!stepped.length || g === undefined) return g;
    for (const f of stepped) { const b = f.box; if (f.on !== false && x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && f.has(x, z) && Math.abs(f.y(x, z) - g) < 1e-9) return f.tread(x, z); }
    return g;
  }
  function barred(x, z, y) { for (const d of denied) if (y > d.y0 && y < d.y1) { const b = d.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && d.has(x, z)) return true; } return false; }
  /** May someone stand here, with feet at y (or within a step of it)?  slack: how deep into a wall is still forgiven. */
  function stand(x, z, y, slack = 0.02) {
    const g = ground(x, z, y); if (g === undefined || Math.abs(g - y) > STEP || barred(x, z, g)) return false;
    for (const c of near(x, z)) if (stands(c, g)) { const p = push(c, x, z, RADIUS); if (p && p[0] * p[0] + p[1] * p[1] > slack * slack) return false; }
    return true;
  }
  const R = { x: 0, z: 0, y: 0, touched: false };
  /** One small step: pushed out of walls, then only onto floor.  Writes R; false when it cannot be taken. */
  function tryStep(x, z, y, dx, dz) {
    let nx = x + dx, nz = z + dz, touched = false;
    for (let pass = 0; pass < 4; pass++) {
      let hit = false;
      for (const c of near(nx, nz)) if (stands(c, y)) { const p = push(c, nx, nz, RADIUS); if (p) { nx += p[0]; nz += p[1]; hit = touched = true; } }
      if (!hit) break;
    }
    for (const m of movers) if (Math.abs(m.y - y) < 1.6) {                                       // someone who walks here too: eased round, never held fast or thrown
      const ex = nx - m.x, ez = nz - m.z, l = Math.hypot(ex, ez), in_ = m.r + RADIUS - l; if (in_ > 0 && l > 1e-5) { const k = Math.min(in_, 0.1) / l; nx += ex * k; nz += ez * k; touched = true; }
    }
    if (Math.hypot(nx - x, nz - z) > Math.hypot(dx, dz) + 0.12) return false;                    // thrown aside: that is not a step
    if (!stand(nx, nz, y)) return false;
    R.x = nx; R.z = nz; R.y = ground(nx, nz, y); R.touched = touched; return true;
  }
  const FAN = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.35, -1.35];
  /** Walk from (x, z, feet y) by (dx, dz): slides along walls and along the edge of the floor, never over it. */
  function move(x, z, y, dx, dz) {
    const len = Math.hypot(dx, dz); let touched = false;
    if (!stand(x, z, y, 0.025)) {                                                                 // let go in a seat, or set down in a wall: come out of it, softly
      const f = free(x, z, y); if (!f) return { x, z, y, touched: true };
      const ex = f[0] - x, ez = f[1] - z, l = Math.hypot(ex, ez), k = l > 0.09 ? 0.09 / l : 1; return { x: x + ex * k, z: z + ez * k, y: f[2], touched: true };
    }
    if (len < 1e-7) return { x, z, y: ground(x, z, y), touched: false };
    const n = Math.max(1, Math.ceil(len / SUB)), sx = dx / n, sz = dz / n;
    for (let i = 0; i < n; i++) {
      let ok = tryStep(x, z, y, sx, sz);
      if (!ok) { touched = true; for (const a of FAN) { const c = Math.cos(a), s = Math.sin(a); if (tryStep(x, z, y, (sx * c - sz * s) * c, (sx * s + sz * c) * c)) { ok = true; break; } } }
      if (!ok) break;
      x = R.x; z = R.z; y = R.y; touched = touched || R.touched;
    }
    return { x, z, y, touched };
  }
  /** The nearest place to stand: [x, z, y] or null.  y: feet height wanted (the floor there may lie up to `reach` metres off). */
  function free(x, z, y, max = 4) {
    for (let r = 0; r <= max; r += 0.2) { const n = r ? Math.max(8, Math.round(r * 16)) : 1;
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, g = ground(px, pz, y ?? undefined); if (g !== undefined && (y === undefined || Math.abs(g - y) < 1.2) && stand(px, pz, g)) return [px, pz, g]; } }
    return null;
  }
  /** Is the straight walk from a to b open?  a, b: [x, z, y].  Returns the height one arrives at, or undefined. */
  function clear(a, b, step = 0.24, slack = 0.05) {
    let x = a[0], z = a[1], y = a[2]; const l = Math.hypot(b[0] - x, b[1] - z), n = Math.max(1, Math.ceil(l / step)), sx = (b[0] - x) / n, sz = (b[1] - z) / n;
    for (let i = 0; i < n; i++) { x += sx; z += sz; const g = ground(x, z, y); if (g === undefined || Math.abs(g - y) > STEP || !stand(x, z, y, slack)) return undefined; y = g; }
    return b[2] === undefined || Math.abs(y - b[2]) < 0.8 ? y : undefined;
  }
  /** The same, looked at as closely as the feet go (move(): steps of SUB, two centimetres forgiven).  A line that is open only to the coarser look leads him against the corner of a
   *  floor, or into a gap a hand too narrow, and there he stands. */
  const sure = (a, b) => clear(a, b) !== undefined && clear(a, b, 0.11, 0.02) !== undefined;

  // ---- the grid the paths are found on: points half a metre apart, joined where one can really walk
  const nodeKey = (i, j, y) => `${i},${j},${Math.round(y)}`;
  const EDGY = 1.7;                                                            // a point without a foot's breadth of floor on all sides counts as farther off: nobody walks along the very edge while there is room beside it
  function roomAt(k, x, z, y) { let r = room.get(k); if (r === undefined) { r = stand(x + 0.3, z, y, 0.05) && stand(x - 0.3, z, y, 0.05) && stand(x, z + 0.3, y, 0.05) && stand(x, z - 0.3, y, 0.05) ? 1 : EDGY; if (room.size > 60000) room.clear(); room.set(k, r); } return r; }
  function edgesOf(n) {
    const k = nodeKey(n.i, n.j, n.y); let l = edges.get(k); if (l) return l; l = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const x = (n.i + a) * GRID, z = (n.j + b) * GRID, y = clear([n.x, n.z, n.y], [x, z]); if (y !== undefined) l.push({ i: n.i + a, j: n.j + b, x, z, y, d: (a && b ? GRID * 1.4142 : GRID) * roomAt(nodeKey(n.i + a, n.j + b, y), x, z, y) }); }
    if (edges.size > 60000) edges.clear(); edges.set(k, l); return l;
  }
  function nodeAt(p) {                                                                            // the grid point one can walk to from p
    const i0 = Math.round(p[0] / GRID), j0 = Math.round(p[1] / GRID); let best = null, bd = INF;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const x = (i0 + a) * GRID, z = (j0 + b) * GRID, d = Math.hypot(x - p[0], z - p[1]); if (d >= bd) continue; const y = clear(p, [x, z]); if (y !== undefined) { best = { i: i0 + a, j: j0 + b, x, z, y }; bd = d; } }
    return best;
  }
  /** Where none lies in a straight line from p (behind a stand in a niche): a few short steps to where one does.  { n: the grid point, via: [[x, z, y], ...] } */
  function nodeBy(p) {
    const n = nodeAt(p); if (n) return { n, via: [] };
    const been = [p], from = [-1], S = 0.15; for (let h = 0; h < been.length && been.length < 240; h++) { const a = been[h];
      for (let k = 0; k < 8; k++) { const x = a[0] + Math.cos(k * Math.PI / 4) * S, z = a[1] + Math.sin(k * Math.PI / 4) * S; if (been.some(q => Math.hypot(q[0] - x, q[1] - z) < S * 0.6)) continue; const y = clear(a, [x, z], 0.1); if (y === undefined) continue; been.push([x, z, y]); from.push(h);
        const m = nodeAt([x, z, y]); if (m) { const via = []; for (let i = been.length - 1; i > 0; i = from[i]) via.unshift(been[i]); return { n: m, via }; } } }
    return null;
  }
  /** The way from [x, z, y] to [x, z, y?]: a list of points, the last one the goal.  null: there is none (or it is longer than `cap` grid points can find).
   *  shut(a, b): a stretch from a to b that this walker may not take now (a person standing there); it is not remembered. */
  function plan(from, to, cap = 16000, shut = null) {
    const a = [from[0], from[1], from[2] ?? ground(from[0], from[1])];
    const open = !(shut && shut(a, to)), near = open && clear(a, to) !== undefined; if (near && sure(a, to)) return [[to[0], to[1]]];
    const none = near ? [[to[0], to[1]]] : null;
    let goal = [to[0], to[1], to[2]]; if (goal[2] === undefined) { const g = heights(to[0], to[1]); goal[2] = g.length ? g.reduce((m, h) => Math.abs(h - a[2]) < Math.abs(m - a[2]) ? h : m) : a[2]; }
    if (!stand(goal[0], goal[1], goal[2])) { const f = free(goal[0], goal[1], goal[2], 2.5); if (!f) return none; goal = f; }
    const sv = nodeBy(a), gv = nodeBy(goal), s = sv?.n, g = gv?.n; if (!s || !g) return none;
    const G = nodeKey(g.i, g.j, g.y), cost = new Map(), came = new Map(), heap = [], H = n => Math.hypot(n.x - g.x, n.z - g.z) + Math.abs(n.y - g.y) * 0.5;
    const up = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i, c = 2 * i + 1; if (c < heap.length && heap[c].f < heap[m].f) m = c; if (c + 1 < heap.length && heap[c + 1].f < heap[m].f) m = c + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    const S = nodeKey(s.i, s.j, s.y); cost.set(S, 0); up({ f: H(s), n: s, k: S, c: 0 }); let seen = 0, found = S === G;
    while (heap.length && !found && seen < cap) {
      const e = pop(); if (e.c > cost.get(e.k)) continue; seen++; if (e.k === G) { found = true; break; }
      for (const q of edgesOf(e.n)) { const k = nodeKey(q.i, q.j, q.y), c = e.c + q.d; if (shut && shut([e.n.x, e.n.z, e.n.y], [q.x, q.z, q.y])) continue; if (c < (cost.get(k) ?? INF) - 1e-6) { cost.set(k, c); came.set(k, e); up({ f: c + H(q) * 1.05, n: q, k, c }); } }
    }
    if (!found) return none;
    const pts = [...gv.via.reverse(), goal]; for (let k = G, e; (e = came.get(k)); k = e.k) pts.unshift([e.n.x, e.n.z, e.n.y]);
    pts.splice(pts.length - 1 - gv.via.length, 0, [g.x, g.z, g.y]); pts.unshift(...sv.via);
    const path = []; let at = a, i = 0;                                                             // pull the string tight
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 60); while (j > i && (!sure(at, pts[j]) || (shut && shut(at, pts[j])))) j--; path.push([pts[j][0], pts[j][1]]); at = pts[j]; i = j + 1; }
    return path;
  }
  /** Every point one can walk to from [x, z, y], half a metre apart: [[x, z, y], ...]. */
  function reach(from, cap = 200000) {
    const s = nodeAt([from[0], from[1], from[2] ?? ground(from[0], from[1])]); if (!s) return [];
    const seen = new Map([[nodeKey(s.i, s.j, s.y), s]]), q = [s]; for (let h = 0; h < q.length && q.length < cap; h++) for (const e of edgesOf(q[h])) { const k = nodeKey(e.i, e.j, e.y); if (!seen.has(k)) { seen.set(k, e); q.push(e); } }
    return q.map(n => [n.x, n.z, n.y]);
  }
  /** Every floor height at (x, z). */
  function heights(x, z) { const l = []; for (const f of floors) if (f.on !== false && !(only && !only.has(f)) && x >= f.box[0] && x <= f.box[2] && z >= f.box[1] && z <= f.box[3] && f.has(x, z)) { const h = typeof f.y === 'number' ? f.y : f.y(x, z); if (Number.isFinite(h)) l.push(h); } return l; }
  /** Where a ray (a click) meets the ground: [x, z, y] or null. */
  function hit(o, d, max = 300) {
    let t = 0.5; const len = Math.hypot(d.x, d.y, d.z) || 1, dx = d.x / len, dy = d.y / len, dz = d.z / len, step = Math.min(0.6, 0.3 / Math.max(0.05, Math.abs(dy)));
    for (let i = 0; i < 1500 && t < max; i++, t += step) { const y = o.y + dy * t, x = o.x + dx * t, z = o.z + dz * t; for (const h of heights(x, z)) if (y <= h && y + Math.abs(dy) * step + 0.35 >= h) return [x, z, h]; }
    return null;
  }

  const lim = (o = {}) => ({ y0: o.y0 ?? -INF, y1: o.y1 ?? INF, name: o.name, on: o.on });
  const add = c => { solids.push(c); changed(); return c; };
  const W = {
    floors, solids, denied, movers, ground, tread, stepped, get steps() { return stepped.reduce((n, f) => Math.max(n, f.steps), 0); }, stand, move, free, clear, plan, reach, hit, heights,
    /** Lay a floor over a shape at a height (a number, or (x, z) => y).  o: { name, head: false: people may go
     *  under it however low it is; solid: a height: its body reaches down to there, and nobody stands inside it }. */
    floor(shape, y = 0, o = {}) { const f = { ...shapeOf(shape), y, name: o.name, head: o.head !== false, solid: o.solid, on: o.on }; floors.push(f); changed(); return f; },
    deny(shape, o = {}) { const d = { ...shapeOf(shape), y0: o.y0 ?? -INF, y1: o.y1 ?? INF, name: o.name }; denied.push(d); changed(); return d; },
    wall(a, b, o = {}) { return add({ type: 'seg', x1: a[0], z1: a[1], x2: b[0], z2: b[1], t: o.t ?? 0.15, ...lim(o) }); },
    /** A wall along many points: [[x, z], ...]; closed joins the ends. */
    walls(pts, o = {}) { const l = []; for (let i = 0; i < pts.length - (o.closed ? 0 : 1); i++) l.push(W.wall(pts[i], pts[(i + 1) % pts.length], o)); return l; },
    post(o) { return add({ type: 'circle', x: o.x, z: o.z, r: o.r, ...lim(o) }); },
    ring(o) { return add({ type: 'ring', x: o.x || 0, z: o.z || 0, r: o.r, t: o.t ?? 0.3, gaps: o.gaps || [], ...lim(o) }); },
    box(o) { return add({ type: 'box', x: o.x, z: o.z, hw: o.w / 2, hd: o.d / 2, ry: o.ry || 0, ...lim(o) }); },
    /** Colliders of kit Parts (placePart(...).colliders): circle, seg and ring, as they are.  o: { y0, y1 } */
    parts(list, o = {}) { for (const c of list) { if (c.type === 'circle') W.post({ ...c, ...o }); else if (c.type === 'seg') W.wall([c.x1, c.z1], [c.x2, c.z2], { t: c.t ?? 0.25, ...o }); else if (c.type === 'ring') W.ring({ ...c, t: c.t ?? 0.6, gaps: (c.gaps || []).map(([a, b]) => { const s = wrap(b - a); return s >= 0 ? [a, a + s] : [b, b - s]; }), ...o }); } },
    /** A straight stair (or ramp) between the middle of its lowest edge and the middle of its highest: feet follow the line of the noses.
     *  Its body is solid down to `base` (default: the lower end), so nobody walks into it from the side or from behind; open: true for a
     *  flight one can walk under.  sides: false when rails of your own bar its edges and there is nothing to walk into.
     *  treads: how many steps it is drawn with, an even number, the first riser at `from`: then a living figure sets its feet on them and walks it with the clips made for stairs
     *  (docs/FIGURE.md); a visitor's own way over it, which is a line at the height of an eye, stays what it was. */
    stair({ from, to, width, name, sides = true, t = 0.1, open = false, base = Math.min(from[1], to[1]), treads = 0 }) {
      const dx = to[0] - from[0], dz = to[2] - from[2], run = Math.hypot(dx, dz), ux = dx / run, uz = dz / run, px = -uz, pz = ux, h = width / 2, over = 0.06;
      const at = (s, k) => [from[0] + ux * s + px * k, from[2] + uz * s + pz * k];
      const f = W.floor({ poly: [at(-over, -h), at(run + over, -h), at(run + over, h), at(-over, h)] }, (x, z) => from[1] + (to[1] - from[1]) * Math.min(1, Math.max(0, ((x - from[0]) * ux + (z - from[2]) * uz) / run)), { name, solid: open ? undefined : base });
      if (treads) { stepped.push(f); f.steps = treads; f.lane = { x: from[0], z: from[2], ux, uz, run, half: h }; f.tread = (x, z) => { const s = ((x - from[0]) * ux + (z - from[2]) * uz) / run * treads; return s <= 0 ? from[1] : from[1] + (to[1] - from[1]) * Math.min(treads, Math.floor(s + 1e-6) + 1) / treads; }; }
      if (!open && Math.abs(to[1] - from[1]) > 1.4) { const top = Math.max(from[1], to[1]), s = to[1] > from[1] ? run : 0; W.wall(at(s, -h), at(s, h), { t: 0.05, y0: base, y1: top - 0.6 }); }        // the back of the flight
      if (sides) for (const s of [-1, 1]) W.wall(at(0, s * (h + t)), at(run, s * (h + t)), { t, y0: (open ? Math.min(from[1], to[1]) : base) - 0.2, y1: Math.max(from[1], to[1]) + 1.0 });
      return f;
    },
    /** A stair that winds: around (x, z) between the radii r0 and r1, from angle a0 at height y0 to a1 at y1 (atan2(z, x); a1 may be less than a0; more than one turn is fine). */
    spiral({ x = 0, z = 0, r0, r1, a0, a1, y0, y1, name }) {
      const turn = a1 - a0, T = Math.PI * 2, list = []; for (let k = -1; k <= Math.ceil(Math.abs(turn) / T); k++) list.push(k);
      return list.map(k => W.floor({ ring: [x, z, r0, r1] }, (px, pz) => { let a = Math.atan2(pz - z, px - x) - a0; a = turn > 0 ? ((a % T) + T) % T + k * T : -(((-a % T) + T) % T) - k * T; const s = a / turn; return s < -0.004 || s > 1.004 ? undefined : y0 + (y1 - y0) * Math.min(1, Math.max(0, s)); }, { name }));
    },
    /** Say after changing `on` of a floor or a wall during play (a door that opens). */
    changed,
    /** Only these floors carry anybody until only(null): on the deck of a boat under way nobody steps off it. */
    only(list) { only = list ? new Set([].concat(list)) : null; changed(); }, get bound() { return !!only; },
  };
  return W;
}

function segDist(c, x, z) { const ex = c.x2 - c.x1, ez = c.z2 - c.z1, l2 = ex * ex + ez * ez || 1e-9, k = Math.min(1, Math.max(0, ((x - c.x1) * ex + (z - c.z1) * ez) / l2)); return Math.hypot(x - c.x1 - ex * k, z - c.z1 - ez * k); }
