// Line of sight: can the visitor's eye see a point in the world, or is a wall in the way?
//
// The labels are HTML over the canvas, so the depth buffer never hides them. Instead a realm declares the
// few solids that block sight (walls, building masses, domes) and this module answers with plain arithmetic:
// no GPU, no depth texture, no three.js. A few dozen solids cost a few microseconds per question.
//
// Occluders are world-space, in metres, and look like the walking colliders with a height added:
//
//   { type:'seg',    x1, z1, x2, z2, t = 0.25, y0 = 0, y1 }      a straight wall or block: a box around the segment, half-thickness t
//   { type:'ring',   x, z, r, t = 0.6, y0 = 0, y1, gaps?, doors? } a round wall between the radii r - t and r + t
//        gaps:  [[a0, a1, top?], …]            openings by angle (atan2(z, x), as in the colliders)
//        doors: [{ angle, width, top? }, …]    openings with parallel jambs (a doorway through a thick wall)
//        `top` is the height of the opening's head (same frame as y0 / y1); above it the wall is solid again
//   { type:'circle', x, z, r, y0 = 0, y1 }                        a solid drum, pier or round roof slab
//   { type:'dome',   x, z, r, h, y = 0, oculus = 0 }              the shell of half an ellipsoid springing at height y
//                                                                 (radius r, rise h), open within `oculus` of its axis
//
// Declare walls and masses, not columns, posts, trees or furniture: a label that winks out behind every
// column of a colonnade reads as flicker, and a visitor reads a name beside a half-hidden thing without trouble.

const TAU = Math.PI * 2;
const EPS = 1e-6;
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

/** The last metres before the point are never tested, so a plaque is not hidden by the wall it hangs on. */
export const SLACK = 0.6;
/** Half the width of the dead band at an edge: the eye must move this far past it before a label changes. */
export const MARGIN = 0.3;

/** A walking collider that is as tall as a wall also blocks sight: `blocker(collider, top, base)`. */
export const blocker = (c, y1, y0 = 0) => ({ ...c, y0, y1 });

/**
 * Move occluders from a Part's local frame into the world. `t` is the transform placePart takes:
 * { x, y, z, rot (radians about Y, the sense of Object3D.rotation.y), scale }.
 */
export function placeOccluders(list, t = {}) {
  const rot = t.rot || 0, k = t.scale || 1, c = Math.cos(rot), s = Math.sin(rot), ox = t.x || 0, oy = t.y || 0, oz = t.z || 0;
  const X = (x, z) => ox + (x * c + z * s) * k, Z = (x, z) => oz + (-x * s + z * c) * k, Y = y => oy + y * k;
  return (list || []).map(o => {
    const y = { y0: Y(o.y0 ?? 0), y1: Y(o.y1 ?? 0) };
    if (o.type === 'seg') return { ...o, ...y, x1: X(o.x1, o.z1), z1: Z(o.x1, o.z1), x2: X(o.x2, o.z2), z2: Z(o.x2, o.z2), t: (o.t ?? 0.25) * k };
    if (o.type === 'circle') return { ...o, ...y, x: X(o.x || 0, o.z || 0), z: Z(o.x || 0, o.z || 0), r: o.r * k };
    if (o.type === 'ring') return { ...o, ...y, x: X(o.x || 0, o.z || 0), z: Z(o.x || 0, o.z || 0), r: o.r * k, t: (o.t ?? 0.6) * k,
      gaps: (o.gaps || []).map(g => g.length > 2 && g[2] != null ? [g[0] - rot, g[1] - rot, Y(g[2])] : [g[0] - rot, g[1] - rot]),
      doors: (o.doors || []).map(d => ({ ...d, angle: d.angle - rot, width: d.width * k, top: d.top != null ? Y(d.top) : undefined })) };
    if (o.type === 'dome') return { ...o, x: X(o.x || 0, o.z || 0), z: Z(o.x || 0, o.z || 0), r: o.r * k, h: o.h * k, y: Y(o.y || 0), oculus: (o.oculus || 0) * k };
    return o;
  });
}

// ---------------------------------------------------------------------------------------------
// Each solid is prepared once (bounding circle, unit vectors) and answers: does the ray
// P(s) = E + s·D, 0 < s <= s1, enter it?  A ray that starts inside a solid is not blocked by that
// solid: the eye (or one of the eye positions tried around it) is then in the wall itself.
// ---------------------------------------------------------------------------------------------
function prepare(o) {
  if (!o || !(o.y1 > (o.y0 ?? 0)) && o.type !== 'dome') return null;
  const y0 = o.y0 ?? 0, y1 = o.y1;
  if (o.type === 'seg') {
    const ex = o.x2 - o.x1, ez = o.z2 - o.z1, L = Math.hypot(ex, ez), t = o.t ?? 0.25;
    if (!(L > 0) || !(t > 0)) return null;
    return { kind: 0, x1: o.x1, z1: o.z1, ux: ex / L, uz: ez / L, L, t, y0, y1, bx: (o.x1 + o.x2) / 2, bz: (o.z1 + o.z2) / 2, br: Math.hypot(L / 2, t), by0: y0, by1: y1 };
  }
  if (o.type === 'circle') {
    if (!(o.r > 0)) return null;
    return { kind: 1, x: o.x, z: o.z, r: o.r, y0, y1, bx: o.x, bz: o.z, br: o.r, by0: y0, by1: y1 };
  }
  if (o.type === 'ring') {
    const t = o.t ?? 0.6, r1 = o.r + t, r0 = Math.max(0, o.r - t);
    if (!(r1 > 0)) return null;
    const gaps = (o.gaps || []).map(g => ({ a0: g[0], span: Math.abs(g[1] - g[0]) >= TAU - 1e-3 ? TAU : wrap(g[1] - g[0]), top: g.length > 2 && g[2] != null ? g[2] : Infinity }));
    const doors = (o.doors || []).map(d => ({ ax: Math.cos(d.angle), az: Math.sin(d.angle), hw: d.width / 2, top: d.top != null ? d.top : Infinity }));
    return { kind: 2, x: o.x, z: o.z, r0, r1, y0, y1, gaps, doors, open: gaps.length + doors.length > 0, bx: o.x, bz: o.z, br: r1, by0: y0, by1: y1 };
  }
  if (o.type === 'dome') {
    if (!(o.r > 0) || !(o.h > 0)) return null;
    const y = o.y || 0;
    return { kind: 3, x: o.x, z: o.z, r: o.r, h: o.h, y, oc2: (o.oculus || 0) ** 2, bx: o.x, bz: o.z, br: o.r, by0: y, by1: y + o.h };
  }
  return null;
}

// the stretch of the ray inside a slab a..b along one axis: writes [lo, hi] into `iv`, false when it misses
const iv = [0, 0];
function slab(p, d, a, b) {
  if (Math.abs(d) < 1e-9) { if (p < a || p > b) return false; return true; }
  let s0 = (a - p) / d, s1 = (b - p) / d;
  if (s0 > s1) { const q = s0; s0 = s1; s1 = q; }
  if (s0 > iv[0]) iv[0] = s0;
  if (s1 < iv[1]) iv[1] = s1;
  return iv[0] <= iv[1];
}
// the stretch of the ray inside a vertical cylinder: writes [lo, hi] into `cy`, false when it misses
const cy = [0, 0];
function cylinder(fx, fz, dx, dz, r) {
  const a = dx * dx + dz * dz, c = fx * fx + fz * fz - r * r;
  if (a < 1e-12) { if (c > 0) return false; cy[0] = -Infinity; cy[1] = Infinity; return true; }
  const b = fx * dx + fz * dz, disc = b * b - a * c;
  if (disc <= 0) return false;
  const q = Math.sqrt(disc);
  cy[0] = (-b - q) / a; cy[1] = (-b + q) / a;
  return true;
}

function hitSeg(o, ex, ey, ez, dx, dy, dz, s1) {
  const px = ex - o.x1, pz = ez - o.z1;
  iv[0] = -Infinity; iv[1] = Infinity;
  if (!slab(px * o.ux + pz * o.uz, dx * o.ux + dz * o.uz, 0, o.L)) return false;
  if (!slab(-px * o.uz + pz * o.ux, -dx * o.uz + dz * o.ux, -o.t, o.t)) return false;
  if (!slab(ey, dy, o.y0, o.y1)) return false;
  return iv[0] > EPS && iv[0] <= s1;
}

function hitCircle(o, ex, ey, ez, dx, dy, dz, s1) {
  if (!cylinder(ex - o.x, ez - o.z, dx, dz, o.r)) return false;
  iv[0] = cy[0]; iv[1] = cy[1];
  if (!slab(ey, dy, o.y0, o.y1)) return false;
  return iv[0] > EPS && iv[0] <= s1;
}

function solidAt(o, x, y, z) {
  const rx = x - o.x, rz = z - o.z;
  if (o.gaps.length) {
    const a = Math.atan2(rz, rx);
    for (const g of o.gaps) {
      if (y >= g.top) continue;
      if (g.span === TAU) return false;
      const rel = wrap(a - g.a0);
      if (g.span >= 0 ? (rel >= 0 && rel <= g.span) : (rel <= 0 && rel >= g.span)) return false;
    }
  }
  for (const d of o.doors) {
    if (y >= d.top) continue;
    if (rx * d.ax + rz * d.az > 0 && Math.abs(-rx * d.az + rz * d.ax) < d.hw) return false;
  }
  return true;
}
// one stretch [a, b] of the ray inside the stone of a round wall: solid unless every sample falls in an opening
function ringRun(o, a, b, ex, ey, ez, dx, dy, dz, s1, len) {
  if (a > b || b <= EPS || a > s1) return false;
  if (!o.open) return a > EPS;
  const inside = a <= EPS;                       // the ray starts between the wall's two faces
  if (a < 0) a = 0;
  if (b > s1) b = s1;
  const n = Math.min(9, 2 + Math.floor((b - a) * len / 0.8));
  for (let k = 0; k < n; k++) {
    const s = a + (b - a) * k / (n - 1);
    if (solidAt(o, ex + dx * s, ey + dy * s, ez + dz * s)) return !(inside && k === 0);   // an eye in the stone itself is not blocked by it
  }
  return false;
}
function hitRing(o, ex, ey, ez, dx, dy, dz, s1, len) {
  const fx = ex - o.x, fz = ez - o.z;
  if (!cylinder(fx, fz, dx, dz, o.r1)) return false;
  iv[0] = cy[0]; iv[1] = cy[1];
  if (!slab(ey, dy, o.y0, o.y1)) return false;
  const lo = iv[0], hi = iv[1];
  if (o.r0 > 0 && cylinder(fx, fz, dx, dz, o.r0) && cy[0] < hi && cy[1] > lo) {
    const i0 = cy[0], i1 = cy[1];
    return ringRun(o, lo, Math.min(hi, i0), ex, ey, ez, dx, dy, dz, s1, len) || ringRun(o, Math.max(lo, i1), hi, ex, ey, ez, dx, dy, dz, s1, len);
  }
  return ringRun(o, lo, hi, ex, ey, ez, dx, dy, dz, s1, len);
}

function hitDome(o, ex, ey, ez, dx, dy, dz, s1) {
  const px = (ex - o.x) / o.r, py = (ey - o.y) / o.h, pz = (ez - o.z) / o.r, qx = dx / o.r, qy = dy / o.h, qz = dz / o.r;
  const a = qx * qx + qy * qy + qz * qz, b = px * qx + py * qy + pz * qz, c = px * px + py * py + pz * pz - 1;
  if (a < 1e-12) return false;
  const disc = b * b - a * c;
  if (disc <= 0) return false;
  const q = Math.sqrt(disc);
  for (let k = 0; k < 2; k++) {
    const s = (k ? -b + q : -b - q) / a;
    if (s <= EPS || s > s1) continue;
    if (ey + dy * s <= o.y) continue;                                        // below the springing: that is the drum's business
    const hx = ex + dx * s - o.x, hz = ez + dz * s - o.z;
    if (hx * hx + hz * hz > o.oc2) return true;
  }
  return false;
}
const HIT = [hitSeg, hitCircle, hitRing, hitDome];

/**
 * Prepare a realm's occluders. Returns
 *   blocked(ex,ey,ez, ax,ay,az, slack?)          is the straight line from the eye to the point cut by a solid?
 *   verdict(ex,ey,ez, ax,ay,az, margin?, slack?)  the same asked from five eye positions `margin` apart, for hysteresis:
 *        2 seen from all of them, -2 hidden from all of them, 1 / -1 at an edge (the sign is the eye's own answer).
 */
export function createSight(list = []) {
  const occ = [];
  for (const o of list || []) { const p = prepare(o); if (p) occ.push(p); }
  const cand = [];

  // solids whose footprint comes within `pad` of the sight line (and whose height range it passes through)
  function gather(ex, ey, ez, ax, ay, az, pad) {
    cand.length = 0;
    const dx = ax - ex, dz = az - ez, l2 = dx * dx + dz * dz, yLo = Math.min(ey, ay) - pad, yHi = Math.max(ey, ay) + pad;
    for (let i = 0; i < occ.length; i++) {
      const o = occ[i];
      if (yLo > o.by1 || yHi < o.by0) continue;
      const fx = o.bx - ex, fz = o.bz - ez, R = o.br + pad;
      let k = l2 > 1e-12 ? (fx * dx + fz * dz) / l2 : 0;
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      const qx = fx - dx * k, qz = fz - dz * k;
      if (qx * qx + qz * qz <= R * R) cand.push(o);
    }
  }
  function ray(ex, ey, ez, ax, ay, az, slack) {
    const dx = ax - ex, dy = ay - ey, dz = az - ez, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len <= slack) return false;
    const s1 = 1 - slack / len;
    for (let i = 0; i < cand.length; i++) { const o = cand[i]; if (HIT[o.kind](o, ex, ey, ez, dx, dy, dz, s1, len)) return true; }
    return false;
  }

  return {
    count: occ.length,
    blocked(ex, ey, ez, ax, ay, az, slack = SLACK) {
      gather(ex, ey, ez, ax, ay, az, 0);
      return cand.length > 0 && ray(ex, ey, ez, ax, ay, az, slack);
    },
    verdict(ex, ey, ez, ax, ay, az, margin = MARGIN, slack = SLACK) {
      gather(ex, ey, ez, ax, ay, az, margin);
      if (!cand.length) return 2;
      const mid = ray(ex, ey, ez, ax, ay, az, slack);
      // sideways (level, across the sight line) and up / down
      let rx = -(az - ez), rz = ax - ex; const rl = Math.hypot(rx, rz);
      if (rl > 1e-6) { rx *= margin / rl; rz *= margin / rl; } else { rx = margin; rz = 0; }
      let n = mid ? 1 : 0;
      n += ray(ex + rx, ey, ez + rz, ax, ay, az, slack) ? 1 : 0;
      n += ray(ex - rx, ey, ez - rz, ax, ay, az, slack) ? 1 : 0;
      if (n === 1 || n === 2) return mid ? -1 : 1;             // already split: no need for the other two
      n += ray(ex, ey + margin, ez, ax, ay, az, slack) ? 1 : 0;
      n += ray(ex, ey - margin, ez, ax, ay, az, slack) ? 1 : 0;
      return n === 0 ? 2 : n === 5 ? -2 : mid ? -1 : 1;
    },
  };
}
