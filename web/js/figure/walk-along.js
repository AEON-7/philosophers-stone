// The others walk along (docs/CIRCLE.md, "They walk with you").  One of a talk of several leads him somewhere (figure/together.js): here is what the rest of them do meanwhile.
//
//   const W = createWalkAlong(ctx, { S: () => summon, free: () => ({ left, right }), stays });   W.update(dt)  once a frame      W.on    are they on such a walk?      stays(p, { x, z, y }): that is where p stands now
//
// Each has a lane beside her way (walk-rules.js): two at her sides a step behind her, two more abreast of her where it is wide, the others behind him.  They set out one after the other, when she has got so far that they
// come into their places, and at a stop each goes to a spot of his own where nobody stands between him and what he looks at.  Whoever stands in somebody's way is waited for, never walked through.
// Nobody's steps are touched: this says only where to and by which way (body.go in summon.js); how somebody walks is his own.
import { lineOf, laneOf, slotsOf, share, gatherSpots, whoWhere } from './walk-rules.js';
import { roomy } from './spots.js';

const PACE = 0.95, SPACE = 0.66, SOON = 1.7, FAR = 13;       // m/s; m between two of them, middle to middle, when they pass; s: so far ahead he sees that he would come nearer; m: so far behind he comes as whoever has lost them
const HIM = 'him', flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const segD = (p, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], l = ex * ex + ez * ez || 1e-9, k = Math.min(1, Math.max(0, ((p.x - a[0]) * ex + (p.z - a[1]) * ez) / l)); return Math.hypot(p.x - a[0] - ex * k, p.z - a[1] - ez * k); };

export function createWalkAlong(ctx, { S: summon, free, stays = () => {} }) {
  let leg = null, line = null, path = null, prog = 0, goalOf = null, spots = [], last = 0, plans = [];
  const K = () => summon().kit;
  /** Whoever goes along: there in person, on his feet here, and not lost behind a wall. */
  const with_ = () => { const S = summon(), out = []; for (const { persona } of S.list()) { const c = S._of(persona); if (c && c.band && !c.led && c.state !== 'leaving' && c.body && c.body.kind === 'figure' && !c.loading && c.realm === ctx.realm) out.push(c); } return out; };
  function let_(c, how) {
    const m = c.march; c.march = null; c.task = null; if (!m || !c.body || c.realm !== ctx.realm) return; const b = c.body, p = b.at(), k = K();
    if (how === 'lost') { c.state = 'coming'; c.goal = k.goalFor(c, c.realm) || { x: p.x, z: p.z, y: p.y }; c.for = k.him(); c.gone = 0; c.tries = 0; return; }
    if (b.moving() && how === 'there' && m.spot && m.state !== 'there') { c.state = 'coming'; c.goal = m.spot; c.gone = k.stateNow(); c.tries = 0; } else { if (b.moving() && m.state !== 'there') b.stand(); else b.rest(); c.state = 'here'; c.been = c.met = true; c.goal = { x: p.x, z: p.z, y: p.y }; }
    c.off = 0; c.asked = k.stateNow(); c.for = k.him(); if (how !== 'lost') stays(c.persona, c.goal);
  }
  const shutBy = (l, from) => (a, b) => l.some(o => { const d = segD(o, a, b); return d < o.lim && !(Math.hypot(a[0] - o.x, a[1] - o.z) < o.lim && Math.hypot(b[0] - o.x, b[1] - o.z) > Math.hypot(a[0] - o.x, a[1] - o.z)); }) && !!from;

  /** She has set out, or taken another way: a lane and a spot for each. */
  function plan(all) {
    const k = K(), realm = ctx.realm, walk = k.walkOf(realm), st = leg.c.body.at(), h = k.him(), way = [[st.x, st.z], ...path.slice((st.seg || 0) + 1).map(q => [q[0], q[1]])]; line = lineOf(way); prog = 0;
    const clear = (a, b) => walk.clear(a, b), stand = (x, z, y) => walk.stand(x, z, y, 0.03), lanes = new Map(), laneAt = side => { let l = lanes.get(side); if (!l) lanes.set(side, l = laneOf({ line, side, y: st.y, clear, stand })); return l; };
    const slots = slotsOf(all.length, side => laneAt(side).wide), at = all.map(c => { const p = c.body.at(), s = line.of(p.x, p.z, 0, 8); return { s: s > 0 ? s : -Math.max(0, (st.x - p.x) * line.at(0).tx + (st.z - p.z) * line.at(0).tz), off: line.off(p.x, p.z, s) }; });
    // (on the way to the same stop everybody keeps the side he has: dealt out anew at every halt, two would cross each other's way)
    const had = goalOf === leg.goal ? all.map(c => (c.march && c.march.slot ? slots.findIndex(s => s.side === c.march.slot.side && s.back === c.march.slot.back) : -1)) : [], took = had.length && had.every((i, k) => i >= 0 && had.indexOf(i) === k) ? had : share(at, slots);
    if (goalOf !== leg.goal) { goalOf = leg.goal; spots = places(all.length + 3, walk, h); }
    const at_ = Math.max(0, line.len - 2.6), e = line.at(at_), out = took.map(i => { const v = slots[i] ? slots[i].side : 0; return { x: e.x + e.tz * v, z: e.z - e.tx * v }; }), whose = whoWhere(out, spots, [leg.his, leg.spot].filter(Boolean)); plans = [];
    all.forEach((c, i) => { const slot = slots[took[i]] || { back: 6 + i, side: 0 }, q = whose[i] >= 0 ? spots[whose[i]] : null; c.march ||= { state: 'stands', t: 0 }; Object.assign(c.march, { slot, lane: laneAt(slot.side), at: at[i], spot: q, state: 'plans', order: took[i] < 0 ? 9 : took[i], tries: 0, again: 0 }); c.goal = q || c.goal; plans.push(c); });
    plans.sort((a, b) => a.march.order - b.march.order);
  }
  /** Where they stand when they are there: round the place that is his, and at a door in the order they walk. */
  function places(n, walk, h) {
    const g = leg.goal, his = leg.his, hers = leg.spot; if (!g || g.what === 'door' || g.what === 'travel' || !hers) return [];
    const l = leg.look, him = his || { x: hers.x, z: hers.z, y: hers.y, yaw: 0 }, yaw = l && his ? Math.atan2(-(l[0] - him.x), -(l[1] - him.z)) : him.yaw || 0, y = him.y ?? h.y, doors = K().doorsHere(ctx.realm, h);
    const taken = []; for (const lives of ctx.realm.folk || [ctx.realm.living]) { const f = lives && lives.state === 'in' && lives.figure; if (f && !with_().some(c => c.body.live === lives) && leg.c.body.live !== lives) taken.push({ x: f.state.x, z: f.state.z }); }
    const l0 = gatherSpots({ him: { x: him.x, z: him.z, yaw }, hers, look: his ? l : null, n, free: free(60), taken, stand: (x, z) => { if (line && line.pts.some((q, i) => i && segD({ x, z }, line.pts[i - 1], q) < 0.95)) return false; const f = walk.clear([him.x, him.z, y], [x, z]); return f !== undefined && Math.abs(f - y) < 0.7 && roomy(walk, x, z, f) && !doors.some(d => Math.hypot(d.x - x, d.z - z) < (d.r || 1) + 0.4); } });
    return l0.map(q => ({ x: q.x, z: q.z, y: walk.clear([him.x, him.z, y], [q.x, q.z]) ?? y, seen: q.seen, cost: q.cost }));
  }
  /** One of them, one a frame: from where he stands into his lane, along it, and to his spot. */
  function wayOf(c) {
    const m = c.march, k = K(), walk = k.walkOf(ctx.realm), p = c.body.at(), here = [p.x, p.z, p.y], L = m.lane.pts, off = line.of(p.x, p.z, Math.max(0, m.at.s - 0.5), 8);
    const near = (q) => walk.clear(here, [q[0], q[1]]) !== undefined, stop = m.spot ? Math.max(0, line.len - 2.6) : Math.max(0, line.len - m.slot.back), to = (a, b, l, any) => { const w = walk.plan(a, b, Math.hypot(a[0] - b[0], a[1] - b[1]) < 6 ? 900 : 3000, shutBy(l, true)) || (any ? walk.plan(a, b, 3000) : null);      // (where there is no way it looks everywhere: near by not so far)
      return w ? w.map(q => [q[0], q[1]]) : null; };
    const on = s => { let i = 1; while (i < L.length - 1 && L[i][2] < s) i++; const a = L[i - 1], b = L[i], f = Math.min(1, Math.max(0, (s - a[2]) / (b[2] - a[2] || 1))); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, s]; };
    // whoever stands there now and will not be gone in a moment is walked round
    const still = others(c).filter(o => { const v = speed.get(o.id), q = o.c && o.c.march; return !(v && Math.hypot(v.vx, v.vz) > 0.15) && !(!m.keep && q && q.order < m.order && /^(plans|ready|stands)$/.test(q.state)); }).map(o => ({ x: o.x, z: o.z, lim: 0.8 }));
    const open = s => { let a = on(s); for (let v = s + 0.7; v < Math.min(stop, s + 6); v += 0.7) { const b = on(v); if (still.some(o => segD(o, a, b) < 0.72)) return false; a = b; } return true; };
    const way = [[p.x, p.z]]; let len = 0; const add = q => { const a = way[way.length - 1], d = Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > 0.12) { way.push([q[0], q[1]]); len += d; } };
    // he joins it a little ahead of where he stands, never by cutting across before the one who leads
    let join = -1; for (const ahead of [1.6, 2.6, 0.9, 4, 5.5, 7.5]) { const s = Math.min(off + ahead, stop), q = on(s); if (!open(s)) continue; const w = near(q) && !still.some(o => segD(o, here, q) < Math.min(o.lim, flat(o, p) - 0.02)) ? [q] : to(here, [q[0], q[1], p.y], still); if (!w) continue; w.forEach(add); join = s; break; }
    if (join < 0) return null; const d0 = len; for (const q of L) if (q[2] > join + 0.3 && q[2] < stop) add(q); if (stop > join + 0.3) add(on(stop));
    if (m.spot) { const a = way[way.length - 1], y = walk.ground(a[0], a[1], m.spot.y) ?? m.spot.y, rest = [leg.spot, leg.his, ...with_().filter(o => o !== c && o.march && o.march.spot).map(o => o.march.spot)].filter(Boolean).map(o => ({ x: o.x, z: o.z, lim: 0.9 })); const w = to([a[0], a[1], y], [m.spot.x, m.spot.z, m.spot.y], rest, true); if (!w) return null; w.forEach(add); }
    const e = way[way.length - 1], b = way[way.length - 2] || [p.x, p.z]; m.end = m.spot || { x: e[0], z: e[1], y: walk.ground(e[0], e[1], p.y) ?? p.y }; if (!m.spot) c.goal = m.end; m.yaw = m.spot ? (leg.look ? Math.atan2(leg.look[0] - m.spot.x, leg.look[1] - m.spot.z) : leg.his ? Math.atan2(leg.his.x - m.spot.x, leg.his.z - m.spot.z) : undefined) : Math.atan2(e[0] - b[0], e[1] - b[1]);
    // (he has to turn to it first and to take his first step: he begins so much earlier, but never before she is under way)
    const q1 = way[1], turn = Math.abs(wrap(Math.atan2(q1[0] - p.x, q1[1] - p.z) - c.body.yaw)); m.need = Math.max(0.02, join + m.slot.back - d0 - 0.95 * (0.5 + (turn > 0.6 ? 0.9 + turn * 0.28 : 0))); return way;
  }
  /** Everybody else who has a body here, as they stand, and he himself: [{ x, z, y, c, id }] */
  function others(c) { const h = K().him(), l = [{ x: h.x, z: h.z, y: h.y, c: null, id: HIM }]; const S = summon(); for (const { persona } of S.list()) { const o = S._of(persona); if (o && o !== c && o.body && o.realm === ctx.realm && o.body.fade !== 0) { const p = o.body.at(); l.push({ x: p.x, z: p.z, y: p.y, c: o, id: persona }); } } for (const lives of ctx.realm.folk || [ctx.realm.living]) if (lives && lives.state === 'in' && lives.figure && !(c && lives === c.body.live) && !l.some(o => o.c && o.c.body.live === lives)) { const p = lives.figure.state; l.push({ x: p.x, z: p.z, y: p.y, c: null, id: lives }); } return l; }

  /** He stands before him on the way to the one who leads: whoever waits there would keep them all waiting. */
  function inHisWay(p, h) { if (!line) return false; const a = line.at(line.of(h.x, h.z, 0) + 2.2), ex = a.x - h.x, ez = a.z - h.z, l = Math.hypot(ex, ez) || 1, dx = p.x - h.x, dz = p.z - h.z, on = (dx * ex + dz * ez) / l; return on > -0.2 && on < 2.6 && Math.abs(dx * ez - dz * ex) / l < 0.95; }

  /** The next metres of whoever leads, as he will go: from where he is, on as he goes now, and along his way.  -> how near that comes to a place; 9: he does not go now */
  let front = null; function inHerWay(x, z) {
    if (!line || leg.stage !== 'go') return 9; if (!front) { const p = leg.c.body.at(), v = speed.get(leg.c.persona), w = v ? Math.hypot(v.vx, v.vz) : 0; front = [[p.x, p.z]]; if (w > 0.25) front.push([p.x + v.vx / w * 0.9, p.z + v.vz / w * 0.9]); for (let s = prog + (w > 0.25 ? 1.7 : 0.6); s < Math.min(line.len, prog + 4.6); s += 0.7) { const q = line.at(s); front.push([q.x, q.z]); } }
    let d = 9; for (let i = 1; i < front.length; i++) d = Math.min(d, segD({ x, z }, front[i - 1], front[i])); return d;
  }
  /** He stands where the one who leads is about to walk: he makes room, a step to the side he is on, before the other one is there. */
  function room(c, p) {
    const m = c.march, l = leg.c.body.at(), walk = K().walkOf(ctx.realm), all = others(c), s = line.of(p.x, p.z, Math.max(0, prog - 0.3), 6), a = line.at(s), own = (p.x - a.x) * a.tz - (p.z - a.z) * a.tx < 0 ? -1 : 1;
    for (const side of flat(p, l) > 2.4 ? [own, -own] : [own]) for (const d of [1, 1.3, 0.85]) for (const on of [0, 0.5, -0.5, 1]) {
      const x = a.x + a.tz * side * d + a.tx * on, z = a.z - a.tx * side * d + a.tz * on, y = walk.clear([p.x, p.z, p.y], [x, z]); if (y === undefined || !walk.stand(x, z, y, 0.03) || inHerWay(x, z) < 0.72 || Math.hypot(x - p.x, z - p.z) < 0.25 || all.some(o => Math.hypot(o.x - x, o.z - z) < 0.85 || segD(o, [p.x, p.z], [x, z]) < Math.min(0.6, flat(o, p) - 0.02))) continue;
      if (c.body.moving()) c.body.halt(); if (c.body.go({ x, z, y }, l, { yaw: Math.atan2(l.x - x, l.z - z), view: true, along: true })) { m.state = 'room'; m.t = 0; return true; }
    } return false;
  }

  /** Long behind him where he cannot see it: there he is set down a few steps behind him in his lane, and walks on. */
  function nearer(c, h) {
    const m = c.march, k = K(), walk = k.walkOf(ctx.realm), L = m.lane && m.lane.pts, sh = line.of(h.x, h.z, 0); if (!L || L.length < 2) return false;
    for (const back of [3.6, 4.5, 5.4]) { const s = sh - back; if (s < 0.4) return false; let i = 1; while (i < L.length - 1 && L[i][2] < s) i++; const a = L[i - 1], b = L[i], f = Math.min(1, Math.max(0, (s - a[2]) / (b[2] - a[2] || 1))), x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, y = walk.ground(x, z, h.y);
      if (y === undefined || y === null || Math.abs(y - h.y) > 1.5 || !walk.stand(x, z, y, 0.03) || k.inSight(ctx.realm, { x, z, y }) || others(c).some(o => Math.hypot(o.x - x, o.z - z) < 1)) continue; c.body.set({ x, z, y }, Math.atan2(b[0] - a[0], b[1] - a[1])); speed.delete(c.persona); anew(c); return true; }
    return false;
  }

  /** How far behind his place he is, in metres along the way; who has not to set out yet, or is ahead of it, is not. */
  function lag(c) {
    const m = c.march, p = c.body.at(); if (!m || !m.slot || !line || (m.state === 'ready' && prog < m.need)) return 0; let s = line.of(p.x, p.z, Math.max(0, prog - 12), 14); if (s < 0.05) { const a = line.at(0); s = Math.min(0, (p.x - a.x) * a.tx + (p.z - a.z) * a.tz); } return prog - m.slot.back - s;
  }
  /** All of them walk at one pace, and who sets out later would stay behind for good: a few steps on the one who leads stops, looks round and lets the two at his sides come up; and once more if they fall behind again. */
  let gathered = 0, late = 0, waits = 0, lets = 0, let0 = 0; function gather(mine, dt) {
    const T = ctx.together.core; if (!T.gather || !line) return; gathered -= dt; let0 -= dt;
    // somebody stands on his next steps, an arm's length before him, and is still turning to make room: he lets that one step aside first
    const st = leg.c.body.at(), v = speed.get(leg.c.persona), by = r => mine.some(c => { const p = c.body.at(); return flat(p, st) < r && inHerWay(p.x, p.z) < 0.55; });
    if (lets) { if (leg.gathers && (lets += dt) < 4.5 && (lets < 0.7 || by(1.5))) return; lets = 0; let0 = 2.5; T.gather(false); return; }
    if (!leg.gathers && !leg.halted && let0 <= 0 && v && Math.hypot(v.vx, v.vz) > 0.12 && by(1.05) && T.gather(true)) { lets = 0.01; return; }
    const two = mine.filter(c => c.march.slot && c.march.slot.front).sort((a, b) => a.march.order - b.march.order).slice(0, 2), l = two.map(lag);
    if (leg.gathers) { waits += dt; if (l.every(v => v < 0.5) || (waits > 3 && l.some(v => v < 0.5) && l.every(v => v < 1.4)) || waits > 7) { waits = 0; gathered = 14; T.gather(false); } return; }
    waits = 0; const h = K().him(); late = !leg.halted && gathered <= 0 && prog > 1.8 && line.len - prog > 4.5 && two.some((c, i) => l[i] > 1.5 && flat(c.body.at(), h) < 7.5) ? late + dt : 0; if (late > 0.4) { late = 0; T.gather(true); }
  }

  function step(c, dt) {
    const m = c.march; if (!m || !leg || c.led) { if (c.task) c.task = null; return; } const b = c.body, p = b.at(), k = K(), h = k.him(), d = flat(p, h); m.t += dt; if (dt <= 0) return;
    if (leg.stage === 'go' && !leg.halted && d > 7.5 && /^(ready|walks|gives way|blocked)$/.test(m.state) && !k.inSight(ctx.realm, p)) { m.behind = (m.behind || 0) + dt; if (m.behind > 1) { m.behind = 0; if (nearer(c, h)) return; } } else m.behind = 0;
    { const v = speed.get(c.persona); m.v = v ? Math.hypot(v.vx, v.vz) : 0; }
    // so far behind that he has lost them: he comes as anybody does who has lost him, and falls in again when he is there (summon.js)
    if ((d > FAR || Math.abs(p.y - h.y) > 3.5) && !k.inSight(ctx.realm, p)) { m.lost = (m.lost || 0) + dt; if (m.lost > 1.5) { let_(c, 'lost'); return; } } else m.lost = 0;
    if (m.state === 'room') { if ((m.t > 0.6 && !b.moving()) || m.t > 5) { b.rest(); anew(c); } else if (m.v > 0.5 && meets(c, p, null, SPACE, true)) { b.halt(); anew(c); } return; }
    if (m.state !== 'walks' && m.v < 0.15 && (m.asks = (m.asks || 0) - dt) <= 0 && inHerWay(p.x, p.z) < 0.68) { m.asks = 0.3; if (room(c, p)) return; }
    if (m.v > 0.25 && /^(stands|plans|ready|blocked)$/.test(m.state) && !m.stop && meets(c, p)) { b.halt(); m.stop = true; }
    if (m.state === 'plans' || m.state === 'stands') return; if (m.state === 'blocked') { if (m.t > 1.1) { if (m.tries++ > 9) { let_(c, 'lost'); return; } anew(c); } return; }
    const go = () => { const ok = b.go(m.end, leg.look ? { x: leg.look[0], z: leg.look[1] } : h, { yaw: m.yaw, view: true, lane: m.way, along: true }); if (ok) { m.state = 'walks'; m.t = 0; m.stop = false; } else if (b.moving()) b.halt(); return ok; };      // (in the middle of a turn he cannot be sent: he stands until he can, and does not take up his old way again)
    if (m.state === 'ready') {
      const off = inHisWay(p, h); m.off = off ? (m.off || 0) + dt : 0; if (leg.halted && m.off < 0.8) return; const near = flat(p, m.end) < 0.7;
      if (near && leg.stage !== 'go') { m.state = 'there'; return; }
      if (!(prog >= m.need || leg.stage === 'at' || ((leg.halted || leg.gathers) && m.off > 0.8))) return; if (m.t < (m.again || 0)) return; if (meets(c, p, m.way[1], 0.6)) { m.again = m.t + 0.25; m.kept = (m.kept || 0) + 0.25; if (m.kept > 2) { m.kept = 0; m.state = 'blocked'; m.t = 0.8; } return; } m.kept = 0;
      if (!go()) { m.again = m.t + 0.4; if (m.tries++ > 12) { m.tries = 0; let_(c, 'lost'); } } return;
    }
    if (m.state === 'walks') {
      const arrived = flat(p, m.end) < (b.arrived ? 0.95 : 0.45);
      if (!b.moving() && m.t > 0.6) { if (arrived) { m.state = 'there'; m.t = 0; b.rest(); return; } if (m.t > 1.4) { m.tries++; if (m.tries > 5) { m.tries = 0; let_(c, 'lost'); return; } again(c); } return; }
      // the one who leads waits for him: they all do, and turn to him
      if (leg.gathers && b.moving() && lag(c) < 0.2 && (lag(c) < -2.5 || !inHisWay(p, h))) { b.halt(); m.state = 'halted'; m.t = 0; return; }
      if (leg.halted && !inHisWay(p, h)) { m.wait = (m.wait || 0) + dt; if (m.wait > 0.35) { b.halt(); m.state = 'halted'; m.t = m.wait = 0; } return; } m.wait = 0;
      const o = b.moving() && (m.v > 0.25 ? meets(c, p) : m.t < 3 && meets(c, p, m.way[1], 0.6)); if (o) { b.halt(); m.state = 'gives way'; m.t = 0; m.by = o.c; }
      return;
    }
    if (m.state === 'halted') { if (leg.gathers && lag(c) < 0.8 && !inHisWay(p, h)) return; if ((!leg.halted && m.t > 0.2) || (m.t > 1 && inHisWay(p, h)) || m.t > 9) again(c); return; }
    if (m.state === 'gives way') { if (leg.halted && !inHisWay(p, h)) { m.state = 'halted'; m.t = 0; return; } m.free = meets(c, p, m.way[1], 0.75) ? 0 : (m.free || 0) + dt; if (m.t > 0.6 && (m.free > 0.3 || m.t > 3)) again(c); }
  }
  /** On from where he stands now, by a way made anew. */
  const again = c => { if (leg.stage === 'at' && c.march.tries++ > 1 && wellHere(c)) { c.march.state = 'there'; c.march.spot = c.goal = { ...c.march.spot, x: c.body.at().x, z: c.body.at().z, y: c.body.at().y }; c.body.stand(); return; } anew(c); };
  /** It is no way to his place, or a long one, and he stands well enough where he is: near, with nobody at his elbow, and not before what they came for. */
  function wellHere(c) { const p = c.body.at(), h = K().him(), d = flat(p, h), a = leg.look ? Math.atan2(leg.look[0] - h.x, leg.look[1] - h.z) - Math.atan2(p.x - h.x, p.z - h.z) : 9; return !!c.march.spot && d > 1.2 && d < 4.4 && (Math.abs(wrap(a)) > 14 * Math.PI / 180) && others(c).every(o => o.id === HIM || flat(o, p) > 0.95); }
  function anew(c) { const m = c.march, p = c.body.at(); m.at = { s: line.of(p.x, p.z, Math.max(0, prog - 12)), off: 0 }; m.state = 'plans'; m.need = -1; m.keep = true; if (!plans.includes(c)) plans.push(c); }
  /** How fast everybody here goes, and where to: by where they stood a moment ago. */
  const speed = new Map(); function look(dt) { const k = Math.min(1, dt * 6), all = others(null), ids = new Set(); for (const o of all) { ids.add(o.id); const v = speed.get(o.id); if (!v || Math.hypot(o.x - v.x, o.z - v.z) > 1) { speed.set(o.id, { x: o.x, z: o.z, vx: 0, vz: 0 }); continue; } v.vx += ((o.x - v.x) / dt - v.vx) * k; v.vz += ((o.z - v.z) / dt - v.vz) * k; v.x = o.x; v.z = o.z; } for (const id of speed.keys()) if (!ids.has(id)) speed.delete(id); }
  const speedOf = o => { const v = speed.get(o.id), m = o.c && o.c.march; if (v && Math.hypot(v.vx, v.vz) >= 0.15) return [v.vx, v.vz]; if (m && m.state === 'walks' && m.t < 1.6 && m.way) { const q = m.way[1], l = Math.hypot(q[0] - o.x, q[1] - o.z) || 1; return [(q[0] - o.x) / l * 0.6, (q[1] - o.z) / l * 0.6]; } return [0, 0]; };      // (his first step is still to come: where he will go is known)
  /** Whom he would come too near in the next moments, going on as he goes (or, standing, if he set out along `to`).  Whoever leads never gives way, of two who walk the one behind him in the order does, and nobody to one who already lets him pass. */
  function meets(c, p, to = null, space = SPACE, out = false) {
    const yaw = to ? Math.atan2(to[0] - p.x, to[1] - p.z) : c.body.yaw, vx = Math.sin(yaw) * PACE, vz = Math.cos(yaw) * PACE;
    // before the way of whoever leads he stops, and not on it
    if (!out) { const now = inHerWay(p.x, p.z), l = leg.c.body.at(); if (now < 9 && flat(p, l) < 4.5) for (const t of [0.5, 0.9, 1.3]) { const d = inHerWay(p.x + vx * t, p.z + vz * t); if (d < 0.62 && d < now - 0.05 && now > 0.5) return { id: leg.c.persona, x: l.x, z: l.z, y: l.y, c: leg.c }; } }
    for (const o of others(c)) {
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (d > 3.4 || Math.abs(o.y - p.y) > 1.2 || dx * vx + dz * vz < 0) continue; const [ox, oz] = speedOf(o), rx = ox - vx, rz = oz - vz, rr = rx * rx + rz * rz, t = rr < 0.01 ? 0 : Math.min(SOON, Math.max(0, -(dx * rx + dz * rz) / rr)), now = speed.get(o.id), t0 = now && Math.hypot(now.vx, now.vz) < 0.15 ? Math.min(SOON, Math.max(0, (dx * vx + dz * vz) / (PACE * PACE))) : 0;
      const m = Math.min(Math.hypot(dx + rx * t, dz + rz * t), t0 ? Math.hypot(dx - vx * t0, dz - vz * t0) : 9);      // (he may still stand there when the other one comes by)
      if (m > (t0 ? Math.min(space, 0.56) : space) + (o.id === HIM ? 0.08 : 0) || m > d - (d < space ? 0.006 : 0.04)) continue;      // (round somebody who stands his way was planned, with a little to spare)
      const q = o.c && o.c.march; if (q && q.state === 'gives way' && q.by === c && m > 0.5) continue; if (!to && q && (ox || oz) && q.order > c.march.order && dx * ox + dz * oz < 0.2 * d) continue; return o;
    } return null;
  }

  function update(dt) { front = null;
    const S = summon(), T = ctx.together && ctx.together.core, l = S && ctx.realm && T ? T.leg : null, going = l && l.c.body && l.c.realm === ctx.realm && ctx.engine.tier.name !== 'still' && !['come', 'meet', 'cross', 'blink'].includes(l.stage);
    // she has shown him what they came for, and it is over: whoever is still on his last steps takes them in the same way
    if (!l && leg && leg.stage === 'at' && leg.c.why === 'there' && leg.scene === ctx.realm.scene && S && (last += dt) < 12 && flat(K().him(), leg.his || leg.spot) < 4 && with_().some(c => c.march && !/^(there|stands)$/.test(c.march.state))) { leg.halted = false; if (dt > 0) look(dt); for (const c of plans.splice(0, 1)) ready(c); return; }
    if (!going) { gathered = late = lets = let0 = 0; if (leg) { const how = leg.stage === 'at' ? 'there' : 'ended'; leg = null; for (const { persona } of S ? S.list() : []) { const c = S._of(persona); if (c && c.march) let_(c, how); } line = path = goalOf = null; plans = []; } return; }
    leg = l; last = 0; const all = with_(), st = leg.c.body.at(); if (dt > 0) look(dt); for (const c of all) { if (c.march && c.march.body !== c.body) c.march = null; if (!c.march && !c.task && c.wait <= 0 && c.body.fade >= 0.99 && /^(here|waits|coming)$/.test(c.state) && flat(c.body.at(), K().him()) < FAR - 3) { c.march = { body: c.body, state: 'stands', t: 0 }; if (c.state === 'coming') c.body.stand(); c.state = 'here'; c.been = c.met = true; c.task = (t, d) => step(c, d); path = null; } }
    const mine = all.filter(c => c.march); if (leg.stage !== 'go') { if (line) prog = line.len; if (leg.stage === 'at') for (const c of plans.splice(0, 1)) ready(c); return; }
    if (st.path && st.path !== path && st.goal) { path = st.path; if (mine.length) plan(mine); } if (!line) return;
    prog = Math.max(prog, line.of(st.x, st.z, Math.max(0, prog - 0.3), 3)); const c = plans.shift(); if (c) ready(c); if (dt > 0) gather(mine, dt);
  }
  function ready(c) { const m = c.march; if (!m || !c.body || c.realm !== ctx.realm || m.state !== 'plans') return; const need = m.keep ? -1 : null; let w = null; try { w = wayOf(c); } catch (e) { console.warn('walk along:', e && e.message); } if (!w || w.length < 2) { if (m.spot && flat(c.body.at(), m.spot) < 0.7) { m.state = 'there'; return; } if (m.spot && !w && leg.stage === 'at' && m.tries > 4) { let_(c, 'ended'); return; } m.keep = true; m.state = 'blocked'; m.t = 0; return; } m.way = w; m.keep = false; if (need !== null) m.need = need; if (c.body.moving() && !m.stop && m.need > prog + 0.6) c.body.stand(); m.state = 'ready'; m.t = 0; m.again = 0; }
  return { update, get on() { return !!leg; }, /** For the tests. */ get _() { return { leg, line, prog, spots, plans }; } };
}
