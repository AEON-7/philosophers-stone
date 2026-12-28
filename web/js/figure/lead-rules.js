// A walk together, as plain arithmetic (docs/TOGETHER.md): how his view goes after the one who leads, and what she chooses to show him.
// No three.js, no page: tests/js/together-walk.test.mjs.
//
//   const rig = createRig({ walk, persons })            walk: roomOf(realm) or a place's own; persons(): everybody he must not walk into
//   rig.begin(him, her)                                 he falls in step: the way from him to her, then her own trail
//   rig.step(dt, him, her, o) -> { x, z, y, yaw?, pitch?, fov?, off? (radians his view has still to turn) }     o: { stand: { x, z, y } | null, look: [x, y, z] | null, halt, slow, half, up, fov, cover, pace,
//                                                       (half, up: half the width and height of his picture; fov: the lens for this stop; cover: see pitchOver() in spots.js)
//                                                       room: [[x, z], ...] her way, when she stands and waits for him to clear it: he makes room for her }
//   order({ stops, doors, from, seen, done, last, rng }) -> [candidate, ...]    best first; unseen before seen, near before far, varied
//
// The numbers of comfort are docs/harness/WALKS.md 4.2.  Angles are radians; yaw as in core/nav.js (0 looks to -Z).
import { pitchOver } from './spots.js';
const D = Math.PI / 180;
export const COMFORT = {
  speed: 1.75, accel: 1.3, brake: 1.6,          // m/s, m/s2
  turn: 24 * D, turnSlow: 10 * D, turnAccel: 30 * D,      // a second; slow: the talk is open, or the view comes back by itself
  tilt: 8 * D, tiltAccel: 16 * D,
  back: 4,                                      // s after he turned his own head before the view comes back
  pass: 1.85,                                   // m he stands off her way when she waits for him to let her by (figure.js: her personal space, and air)
  behind: 3.3, side: 0.75, apart: 1.1,          // m behind her along her trail, m to the side, and never nearer than this (middle to middle)
  // round: several walk along (figure/walk-along.js): held up by one of them, he goes round that one
};
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lengthOf = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]); return s; };
/** The yaw that looks from (x, z) to (tx, tz). */
export const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));

/** A turn toward `err` radians further on, never faster than max, never changing faster than acc.  r: { v } its speed, kept. */
function swing(r, err, max, acc, dt) {
  const want = Math.sign(err) * Math.min(max, Math.sqrt(2 * acc * 0.8 * Math.abs(err)), Math.abs(err) / Math.max(dt, 0.12));
  r.v += clamp(want - r.v, -acc * dt, acc * dt); r.v = clamp(r.v, -max, max);
  return r.v * dt;
}

export function createRig({ walk, persons = () => [], rules = COMFORT, check = true }) {
  const v = { x: 0, z: 0 }, turn = { v: 0 }, tilt = { v: 0 }; let trail = [], stand = null, stuck = 0, side = 1, away = false, blockedT = 0, shore = null, room = null, roomT = 0, waited = 0, holds = false;
  const at3 = (p) => [p.x, p.z, p.y];
  /** by: who stands (or will stand) on the way, and is walked round: with `apart` between, if there is room. */
  function wayTo(from, to, by = null) {
    const near = (o, p, q) => { const ex = q[0] - p[0], ez = q[1] - p[1], l = ex * ex + ez * ez || 1e-9, k = clamp(((o.x - p[0]) * ex + (o.z - p[1]) * ez) / l, 0, 1); return Math.hypot(p[0] + ex * k - o.x, p[1] + ez * k - o.z); };
    const round = (by || []).map(o => ({ x: o.x, z: o.z, lim: Math.min(Math.max(rules.apart, (o.r || 0) + 0.6) + 0.1, Math.hypot(o.x - from[0], o.z - from[1]) - 0.02, Math.hypot(o.x - to[0], o.z - to[1]) - 0.02) })).filter(o => o.lim > 0.3);
    const bare = walk.plan(from, to, 5000), past = bare && round.length ? walk.plan(from, to, 5000, (a, b) => round.some(o => near(o, a, b) < o.lim)) : null, p = past && lengthOf([from, ...past]) < lengthOf([from, ...bare]) * 1.5 + 3 ? past : bare; if (!p) return null; const out = [from.slice()]; let y = from[2];
    // the way as points a step apart, each with its floor
    for (const q of p) { const a = out[out.length - 1], n = Math.max(1, Math.ceil(dist(a, q) / 0.4)); for (let i = 1; i <= n; i++) { const x = a[0] + (q[0] - a[0]) * i / n, z = a[1] + (q[1] - a[1]) * i / n; y = walk.ground(x, z, y) ?? y; out.push([x, z, y]); } }
    return out;
  }
  function begin(him, her) { v.x = v.z = 0; turn.v = tilt.v = 0; stand = shore = room = null; stuck = waited = 0; holds = false; trail = wayTo(at3(him), at3(her)) || [at3(him), at3(her)]; }
  /** May he be at (x, z)?  He never comes nearer to anybody than `apart`; who is near already may only be left. */
  function free(x, z, y, from) {
    for (const p of persons()) { if (Math.abs((p.y || 0) - y) > 1.6) continue; const d = Math.hypot(p.x - x, p.z - z), lim = Math.max(rules.apart, (p.r || 0) + 0.6); if (d < lim && d < Math.hypot(p.x - from.x, p.z - from.z) - 1e-6) return false; }
    return true;
  }
  /** How far (x, z) is from the first metres of her way. */
  function offWay(way, x, z) { let m = Infinity, s = 0; for (let i = 1; i < way.length && s < 9; i++) { const a = way[i - 1], b = way[i], ex = b[0] - a[0], ez = b[1] - a[1], l = ex * ex + ez * ez || 1e-9, k = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / l, 0, 1); m = Math.min(m, Math.hypot(x - a[0] - ex * k, z - a[1] - ez * k)); s += Math.sqrt(l); } return way.length < 2 ? Math.hypot(way[0][0] - x, way[0][1] - z) : m; }
  /** Would he meet somebody on this way?  (A place behind her back is no place to make room: she stands before it.) */
  const meets = (pts) => persons().some(p => { if (Math.abs((p.y || 0) - pts[0][2]) > 2.2) return false; const lim = Math.min(rules.apart + 0.05, Math.hypot(p.x - pts[0][0], p.z - pts[0][1]) - 0.05); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], ex = b[0] - a[0], ez = b[1] - a[1], l = ex * ex + ez * ez || 1e-9, k = clamp(((p.x - a[0]) * ex + (p.z - a[1]) * ez) / l, 0, 1); if (Math.hypot(p.x - a[0] - ex * k, p.z - a[1] - ez * k) < lim) return true; } return false; });
  /** The nearest place where he is out of her way: { x, z, y }, or null when there is none. */
  function aside(way, here) {
    let tried = 0; const groundNear = (x, z, y) => { if (!walk.heights) return walk.ground(x, z, y); let b; for (const h of walk.heights(x, z)) if (Math.abs(h - y) < 3.5 && (b === undefined || Math.abs(h - y) < Math.abs(b - y))) b = h; return b; };
    for (const wide of [rules.pass, rules.pass - 0.3]) {
      if (offWay(way, here[0], here[1]) >= wide) return { x: here[0], z: here[1], y: here[2], off: wide };
      for (let r = 0.4; r <= 10; r += r < 3 ? 0.4 : 0.8) { let best = null, bw = 0; for (let k = 0; k < 24; k++) {
        const a = k * 15 * D, x = here[0] + Math.sin(a) * r, z = here[1] + Math.cos(a) * r, w = offWay(way, x, z); if (w < wide || w <= bw) continue;
        const y = walk.clear(here, [x, z]) ?? (r > 1.5 ? groundNear(x, z, here[2]) : undefined); if (y === undefined || !walk.stand(x, z, y, 0.03) || persons().some(p => Math.abs((p.y || 0) - y) < 1.6 && Math.hypot(p.x - x, p.z - z) < Math.max(rules.apart, (p.r || 0) + 0.6) + 0.1)) continue;
        let there = [here, [x, z]]; if (walk.clear(here, [x, z]) === undefined) { if (tried++ > 40) continue; const p = walk.plan(here, [x, z, y], 900); if (!p || lengthOf([here, ...p]) > r * 1.8) continue; there = [here, ...p]; } if (meets(there)) continue;
        best = { x, z, y, off: wide }; bw = w; }
        if (best) return best; }
    }
    return null;
  }
  function step(dt, him, her, o = {}) {
    const here = at3(him); dt = Math.min(dt, 0.1); if (!(dt > 0)) return { x: him.x, z: him.z, y: him.y };
    // ---- he stands where nobody walks who leads or follows (he had stepped onto the shallow mirror): first over to the nearest edge, softly
    if (check && !o.halt && !walk.stand(him.x, him.z, him.y, 0.05)) {
      // (she is just there, on the edge he would come over: he lets her by first, a step back if need be, and comes after her)
      { let p = null, pd = 9; for (const q of persons()) { const d = Math.hypot(q.x - him.x, q.z - him.z); if (Math.abs((q.y || 0) - him.y) < 1.6 && d < pd) { p = q; pd = d; } }
        const room = (x, z) => Math.min(p ? Math.hypot(p.x - x, p.z - z) - 2.1 : 9, o.room ? offWay(o.room, x, z) - rules.pass : 9), r0 = room(him.x, him.z), passes = shore && p && (her.v || 0) > 0.15 && pd < 3.2 && Math.hypot(shore.x - p.x, shore.z - p.z) < 2.1;
        if ((r0 < 0 || passes) && waited < 14) {
          waited += dt; let gx = 0, gz = 0, best = r0 + 0.02; if (r0 < 0) for (let k = 0; k < 16; k++) { const q = k / 16 * Math.PI * 2, x = him.x + Math.cos(q) * 0.35, z = him.z + Math.sin(q) * 0.35, y = walk.ground(x, z, him.y); if (y === undefined || Math.abs(y - him.y) > 0.4) continue; const m = room(x, z); if (m > best) { best = m; gx = Math.cos(q); gz = Math.sin(q); } }
          const sp = 0.8 * Math.min(1, 0.3 - r0), l = rules.accel * dt; v.x += clamp(gx * sp - v.x, -l, l); v.z += clamp(gz * sp - v.z, -l, l); const x = him.x + v.x * dt, z = him.z + v.z * dt, y = walk.ground(x, z, him.y), ok = y !== undefined && Math.abs(y - him.y) < 0.4 && free(x, z, him.y, him); if (!ok) v.x = v.z = 0;
          holds = true; return turned({ x: ok ? x : him.x, z: ok ? z : him.z, y: ok ? y : him.y, rest: 1, arrived: false, ashore: true }, dt, him, her, o);
        } if (holds) { holds = false; shore = null; } }
      if (!shore || Math.hypot(shore.x - him.x, shore.z - him.z) > shore.d + 0.5) { let f = null; for (let r = 0.2; r <= 16 && !f; r += 0.2) for (let k = 0, n = Math.max(8, Math.round(r * 10)); k < n && !f; k++) { const q = k / n * Math.PI * 2, x = him.x + Math.cos(q) * r, z = him.z + Math.sin(q) * r, y = walk.ground(x, z, him.y); if (y !== undefined && Math.abs(y - him.y) < 1.2 && walk.stand(x, z, y) && !persons().some(p => { const ex = x - him.x, ez = z - him.z, l = ex * ex + ez * ez || 1e-9, i = clamp(((p.x - him.x) * ex + (p.z - him.z) * ez) / l, 0, 1); return Math.hypot(him.x + ex * i - p.x, him.z + ez * i - p.z) < rules.apart + 0.15; })) f = [x, z, y]; }
        f ||= walk.free(him.x, him.z, him.y, 16); shore = f ? { x: f[0], z: f[1], y: f[2], d: Math.hypot(f[0] - him.x, f[1] - him.z) } : null; }
      if (shore) {
        const dx = shore.x - him.x, dz = shore.z - him.z, d = Math.hypot(dx, dz) || 1e-6, sp = Math.min(1.2, 0.15 + d * 1.2, Math.hypot(v.x, v.z) + rules.accel * dt); v.x = dx / d * sp; v.z = dz / d * sp; const m = Math.min(1, sp * dt / d), x = him.x + dx * m, z = him.z + dz * m;
        if (free(x, z, him.y, him)) { const near = d * (1 - m) < 0.02; if (near) trail = []; return turned({ x: near ? shore.x : x, z: near ? shore.z : z, y: him.y + (shore.y - him.y) * m, rest: d, arrived: false, ashore: true }, dt, him, her, o); }
      }
    } else if (shore) { shore = null; waited = 0; trail = wayTo(here, at3(o.stand || her)) || [here]; }
    // ---- she stands and waits for him to let her by: he steps out of her way, and stays there until she goes
    if (o.room && !o.halt) { roomT -= dt; if (!room || roomT <= 0) { roomT = 1.5; room = aside(o.room, here) || false; } if (room) o = { ...o, stand: room, look: null, pace: 0.95 }; } else room = null;
    // ---- where he goes: along her trail, or to the spot from which one sees the stop
    const by = o.stand ? persons().filter(p => Math.abs((p.y || 0) - him.y) < 1.8 && !((her.v || 0) > 0.2 && Math.hypot(p.x - her.x, p.z - her.z) < 0.1)).concat(o.hers || []) : null;
    if (o.stand) { if (!stand || Math.hypot(stand.x - o.stand.x, stand.z - o.stand.z) > 0.3) { stand = o.stand; trail = wayTo(here, at3(o.stand), by) || [here]; stuck = 0; } }
    else {
      if (stand) { stand = null; trail = wayTo(here, at3(her)) || [here, at3(her)]; }
      const l = trail[trail.length - 1]; if (!l || Math.hypot(l[0] - her.x, l[1] - her.z) > 0.25) trail.push(at3(her)); if (trail.length > 600) trail.shift();
    }
    // (what lies behind him is done with; he aims at the furthest point of the next two metres he can walk to in a straight line)
    let aim = 0; { let s = dist(here, trail[0]); for (let i = 0; i < trail.length && s < 2.4; i++) { if (i) s += dist(trail[i - 1], trail[i]); if (dist(here, trail[i]) < 0.35 || walk.clear(here, trail[i]) !== undefined) aim = i; } }
    if (aim > 0) { const drop = Math.max(0, aim - 1); if (drop) trail.splice(0, drop); aim -= drop; if (trail.length > 1 && aim > 0 && dist(here, trail[aim]) < 0.5 && trail.length > aim + 1) { trail.splice(0, aim); aim = 0; } }
    const goal = trail[aim] || here, rest = dist(here, goal) + lengthOf(trail.slice(aim));
    let ux = goal[0] - him.x, uz = goal[1] - him.z, ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    let speed;
    if (o.halt) speed = 0;
    else if (o.stand) speed = rest < 0.12 ? 0 : Math.min(o.pace || 1.25, Math.sqrt(2 * 0.8 * rest));
    else { const straight = Math.hypot(her.x - him.x, her.z - him.z), gap = Math.max(straight, rest) - rules.behind; speed = straight < 1.9 ? 0 : clamp((her.v || 0) + gap * 0.75, 0, rules.speed); if (speed < 0.12 && gap < 0.4) speed = 0; }
    let tx = goal[0], tz = goal[1];
    if (!o.stand && speed > 0.2 && rest > 1.2) {                       // a little to the side of her trail, where there is room for it
      for (const s of [side, -side]) { const px = goal[0] - uz * rules.side * s, pz = goal[1] + ux * rules.side * s; if (walk.clear(here, [px, pz]) !== undefined && walk.stand(px - uz * 0.2 * s, pz + ux * 0.2 * s, him.y, 0.05)) { tx = px; tz = pz; side = s; break; } }
      ux = tx - him.x; uz = tz - him.z; ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    }
    let wx = ux * speed, wz = uz * speed;
    if (check) for (const p of persons()) {                             // past somebody, not at them: the part of his way that leads to them is taken out
      if (Math.abs((p.y || 0) - him.y) > 1.6) continue; const nx = p.x - him.x, nz = p.z - him.z, d = Math.hypot(nx, nz) || 1e-6, lim = Math.max(rules.apart, (p.r || 0) + 0.6), k = (wx * nx + wz * nz) / d;
      if (k > 0 && d < lim + 0.5) { const f = clamp((lim + 0.5 - d) / 0.45, 0, 1); wx -= nx / d * k * f; wz -= nz / d * k * f; if (o.stand && f > 0.6 && Math.hypot(wx, wz) < 0.2 && rest > d) { wx += -nz / d * 0.5; wz += nx / d * 0.5; } }
    }
    // (she comes by where he stands, and there is no room for two: he gives way, a step back or aside)
    if (check && !o.halt && (her.v || 0) > 0.15 && Math.abs((her.y || 0) - him.y) < 1.6) { const nx = him.x - her.x, nz = him.z - her.z, d = Math.hypot(nx, nz) || 1e-6; if (d < rules.apart + 0.35) { const k = nx * Math.cos(her.yaw || 0) - nz * Math.sin(her.yaw || 0) < 0 ? 1 : -1; let gx = 0, gz = 0; for (const q of [0.7, 0, -0.7, 1.3, -1.3, 1.57, -1.57]) { const c = Math.cos(q * k), n = Math.sin(q * k), ax = (nx * c - nz * n) / d, az = (nx * n + nz * c) / d; if (walk.clear(here, [him.x + ax * 0.5, him.z + az * 0.5]) !== undefined) { gx = ax; gz = az; break; } } wx = gx * 0.8; wz = gz * 0.8; } }
    { const dx = wx - v.x, dz = wz - v.z, l = Math.hypot(dx, dz), a = (Math.hypot(wx, wz) < Math.hypot(v.x, v.z) ? rules.brake : rules.accel) * dt, k = l > a ? a / l : 1; v.x += dx * k; v.z += dz * k; }
    let x = him.x, z = him.z, y = him.y; const l = Math.hypot(v.x, v.z);
    if (l > 1e-3) {
      const m = walk.move(him.x, him.z, him.y, v.x * dt, v.z * dt), gone = Math.hypot(m.x - him.x, m.z - him.z);
      if (gone <= l * dt * 1.6 + 1e-3 && (!check || free(m.x, m.z, m.y, him))) { x = m.x; z = m.z; y = m.y; if (m.touched) { v.x = (x - him.x) / dt; v.z = (z - him.z) / dt; } } else v.x = v.z = 0;
      if (check && !free(x, z, y, him)) { x = him.x; z = him.z; y = him.y; v.x = v.z = 0; }
    } else if (!walk.stand(him.x, him.z, him.y, 0.03)) { const m = walk.move(him.x, him.z, him.y, 0, 0); if (free(m.x, m.z, m.y, him)) { x = m.x; z = m.z; y = m.y; } }     // (set down in a wall: softly out of it)
    // (held fast by something the way did not know of: the way is looked for anew)
    stuck = speed > 0.3 && Math.hypot(x - him.x, z - him.z) < 0.12 * dt ? stuck + dt : 0; blockedT = stuck;
    if (stuck > 1.2) { stuck = 0; trail = wayTo([x, z, y], o.stand ? at3(o.stand) : at3(her), by || (rules.round ? persons().filter(p => Math.abs((p.y || 0) - y) < 1.8 && Math.hypot(p.x - her.x, p.z - her.z) > 0.1) : null)) || trail; }
    return turned({ x, z, y, rest, arrived: !!o.stand && rest < 0.4 && Math.hypot(v.x, v.z) < 0.25, noRoom: !!o.room && room === false }, dt, him, her, o);
  }
  function turned(out, dt, him, her, o) {
    const { x, z, y } = out; if (o.fov) out.fov = o.fov;
    // ---- where he looks: at her and past her, or at what there is to see with her at the edge of the picture; his own hand comes first
    if (him.idle !== undefined && him.idle < rules.back) { turn.v = tilt.v = 0; away = true; return out; }
    let yaw, pitch, ey = y + 1.65;
    if (o.look) {
      const [lx, ly, lz] = o.look, d = Math.hypot(lx - x, lz - z); yaw = d > 0.4 ? yawTo(x, z, lx, lz) : him.yaw; pitch = Math.atan2(ly - ey, Math.max(1, d));
      const hd = Math.hypot(her.x - x, her.z - z); if (hd > 0.6) { const off = wrap(yawTo(x, z, her.x, her.z) - yaw), half = o.half || 0.75, room = Math.max(0.04, Math.min(half * 0.74, half - Math.atan(0.32 / hd))), seen = Math.abs(off) < room + 0.9; if (Math.abs(off) > room && seen) yaw += Math.sign(off) * (Math.abs(off) - room);
        // (whatever there is to see up there: never so high that she drops out of the picture)
        if (seen) pitch = Math.min(pitch, pitchOver(o.up || 30 * D, ey, her, hd * Math.cos(Math.min(room, Math.abs(off))), o.cover)); }
    } else {
      const f = Math.min(1, (her.v || 0) / 0.6) * 0.9, lx = her.x + Math.sin(her.yaw || 0) * f, lz = her.z + Math.cos(her.yaw || 0) * f, d = Math.hypot(lx - x, lz - z);
      yaw = d > 0.8 ? yawTo(x, z, lx, lz) : Math.hypot(her.x - x, her.z - z) > 0.4 ? yawTo(x, z, her.x, her.z) : him.yaw; pitch = clamp(Math.atan2(her.y + 1.42 - ey, Math.max(1.5, d)), -0.35, 0.35);
      if (o.cover) pitch = Math.min(pitch, pitchOver(o.up || 30 * D, ey, her, Math.hypot(her.x - x, her.z - z), o.cover));      // (on a phone with the talk open: above its sheet)
    }
    const ey_ = wrap(yaw - him.yaw), ep = pitch - him.pitch; if (away && Math.abs(ey_) < 6 * D) away = false;
    // (he reads while they walk: a slow turn.  But not for a quarter of a circle and more, at a stop where he came round her: eleven seconds with neither her nor the dome in his picture)
    const fast = away ? rules.turnSlow : o.slow ? rules.turnSlow + (rules.turn - rules.turnSlow) * clamp((Math.abs(ey_) - 25 * D) / (35 * D), 0, 1) : rules.turn; out.off = Math.abs(ey_);
    out.yaw = him.yaw + swing(turn, Math.abs(ey_) < 0.6 * D ? 0 : ey_, fast, rules.turnAccel, dt);
    out.pitch = him.pitch + swing(tilt, Math.abs(ep) < 0.4 * D ? 0 : ep, rules.tilt, rules.tiltAccel, dt);
    return out;
  }
  return { begin, step, get trail() { return trail; }, get speed() { return Math.hypot(v.x, v.z); }, get turning() { return turn.v; }, get held() { return blockedT; } };
}

// ---------------------------------------------------------------- what she shows him
const NOT_A_STOP = new Set(['persona', 'gate']);
/** Is this point of interest something to stand before together? */
export const isStop = (p) => !!(p && p.id && p.title && !NOT_A_STOP.has(p.kind) && p.focus && Array.isArray(p.focus.pos) && Array.isArray(p.focus.look));
/** The order in which she would take him: what they have not seen together today first, not where they stand already and not too far (in the great hall everything is far: then the nearer of it), another kind than
 *  the last one; after a few stops on through a door to a neighbour they have not been in today.  A little chance in it, never a corner of no meaning:
 *  only the real stops and doors she is handed are in the list.
 *  back: the door they came in by, taken again only when there is nothing new left. */
export function order({ stops = [], doors = [], from, seen = new Set(), done = 0, last = null, rng = Math.random, enough = 3, reach = 60 }) {
  const w = [], d = (p) => Math.hypot(p.at[0] - from.x, p.at[1] - from.z);
  let fresh = 0;
  for (const s of stops) { const m = d(s); if (last && s.id === last.id) continue; const old = seen.has(s.key); if (!old) fresh++; w.push({ ...s, what: 'stop', tier: old ? 2 : m < 5 ? 0.6 : m > reach ? 0.25 : 0, w: (m > reach ? Math.exp(-m / 30) : Math.exp(-(((m - 14) / 20) ** 2))) * (last && s.kind === last.kind ? 0.7 : 1) + 1e-4 }); }
  const on = done >= enough || !fresh;
  for (const s of doors) { const m = d(s), old = seen.has(s.key); w.push({ ...s, what: 'door', tier: s.back ? 1.8 : on ? (old ? 1.5 : done >= enough ? -1 : 0.5) : 1, w: Math.exp(-m / 40) + 1e-4 }); }
  for (const c of w) c.k = Math.pow(Math.max(1e-9, rng()), 1 / c.w);
  return w.sort((a, b) => a.tier - b.tier || b.k - a.k);
}
/** What they have seen together today, in his own browser: { day, keys }. */
export const today = (t = new Date()) => t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate();
