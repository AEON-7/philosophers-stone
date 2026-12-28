// WHO LIVES HERE: where the server lets a visitor meet the persona as a living figure (core/local.js, meetsFigure), it takes the free dais in a temple of its own
// just as in the rotunda.  This file only hands the figure's own host (web/js/figure/host.js) what it asks for: the room, its place on the dais, and what goes with it.
import { THREE } from '../../core/engine.js';
import { meetsFigure } from '../../core/local.js';
import { nearGlow } from './light.js';

const EYE = 1.65;
/** Ask early, while the temple is being raised.  T.statue is the free place setPersona left (nobody stands there); P.hall says how the hall is laid out (a round one speaks the rotunda's own language). */
export function expect(ctx, engine, persona) {
  const me = { left: false, host: null, now: null, living: null };
  me.comes = meetsFigure(ctx, persona).then(yes => !!yes, () => false); me.pre = me.comes.then(yes => (yes && !me.left ? Promise.all([import('../../figure/host.js'), import('../../figure/places.js')]).then(([m, p]) => { me.rooms = p; return (me.host = m); }) : null)).then(m => (m && !me.left ? (me.now = m.prefetchFigure(persona, engine.tier.name, engine.renderer, !!ctx.shot)) : null));
  me.pre.catch(e => console.info('figure: the dais stays free (' + (e && e.message ? e.message : e) + ')')); return me;
}
const AT = { reliquary: ['at the Reliquary', 'to look at what is kept'], quarry: ['at the Quarry', 'there is still stone to cut'], room: ['at a chapel', 'to see what grows there'] };
/** Where somebody who lives in a freely shaped hall goes: the dais, what the plan names (P.haunts), and the mouths of three chapels, looking in; with points round the altar and the dais, so that there is always a way about them. */
export function roomOf(T, P, createPlanner) {
  const s = T.statue, home = { id: 'home', home: true, title: 'the dais', why: 'where visitors are received', pos: [s.x, s.z], yaw: s.yaw }, places = [home, ...(P.haunts || [])], bounds = P.within || null, nogo = P.nogo || [], ring = (x, z, r, n) => Array.from({ length: n }, (_, k) => [x + Math.cos(k / n * 2 * Math.PI) * r, z + Math.sin(k / n * 2 * Math.PI) * r]);
  const make = (extra) => createPlanner({ colliders: T.colliders, self: s.collider, nogo, radius: 0.45, bounds, extra }), bare = make([]);
  for (const kind of Object.keys(AT)) {                       // before the mouth, a step or more off: as near as there is room
    const d = T.chapels.find(d => d.kind === kind && d.mouth); if (!d) continue; const m = d.mouth, sn = Math.sin(m.rot), cs = Math.cos(m.rot); let far = 1.7; while (far < 5 && bare.clearance([m.x + sn * far, m.z + cs * far]) < 0.12) far += 0.3;
    if (far < 5) places.push({ id: kind === 'room' ? 'chapel' : kind, title: AT[kind][0], why: AT[kind][1], pos: [m.x + sn * far, m.z + cs * far], yaw: m.rot + Math.PI });
  }
  const planner = make([...places.map(p => p.pos), ...nogo.flatMap(c => ring(c.x, c.z, c.r + 0.75, 10)), ...ring(s.x, s.z, 2.15, 8), ...(bounds ? ring(bounds[0], bounds[1], bounds[2] - 1.6, 14) : []), ...(P.steps || [])]);
  return { places: places.filter(p => p === home || planner.plan(home.pos, p.pos)), all: places, planner };      // (a spot without a way to it is none)
}
/** What somebody does at a spot of his own (look.json, `manner.house`), a while, now and again.  `does`: a gesture, turned to his work and his eyes on his hand; whoever stands by sees him turn to
 *  them, and back to it.  `looks`: [x, y, z], a point his eyes go to.  Whoever steps up to him, speaks or calls has him at once.  c: { busy, off, wait }, kept from frame to frame. */
export function atSpot(f, house, c, dt) {
  const st = f.state, free = st.place && st.tier !== 'still' && st.mode === 'idle' && !st.goal && !st.errand && !(st.attending || st.speaking || st.chat || st.focused), s = free && Array.isArray(house) ? house.find(p => p && p.id === st.place && (p.does || p.looks)) : null;
  if (!s) { if (c.busy) { f.watch(null); f.work(false); } c.busy = c.off = 0; c.wait = 2; return; }
  if (c.busy) { c.busy += dt; if (c.busy > 1 && !f.motion.layerState.name) { f.watch(null); f.work(false); c.busy = 0; c.wait = 9 + 8 * Math.random(); } return; }
  const away = Math.abs(Math.atan2(Math.sin(st.yaw - s.yaw), Math.cos(st.yaw - s.yaw))) > 0.35; if (st.rs?.leg || f.motion.current === 'greet') return;
  if (s.does && away) { c.off = (c.off || 0) + dt; if (c.off > 7) { c.off = 0; c.wait = 0.6; f.lookAt([s.pos[0] + Math.sin(s.yaw) * 4, st.y + 1.4, s.pos[1] + Math.cos(s.yaw) * 4], 6); } return; }      // (he had turned to somebody who does not need him now)
  c.off = 0; if ((c.wait -= dt) > 0) return;
  if (s.looks) { f.lookAt(s.looks, 8); c.wait = 14 + 8 * Math.random(); return; }
  const a = Math.sin(st.yaw), b = Math.cos(st.yaw), dx = s.pos[0] - st.x, dz = s.pos[1] - st.z; if (Math.hypot(dx, dz) > 0.12 && f.sidestep(dx, dz)) { c.wait = 0.4; return; }      // (turning takes him a little off)
  f.work(true); if (!f.gesture(s.does)) { f.work(false); c.wait = 3; return; } c.busy = 0.001; f.watch({ x: st.x + a * 0.62 + b * 0.15, y: st.y + 1.6, z: st.z + b * 0.62 - a * 0.15 });
}
/** Is somebody at his work (a spot with `does`): 'to' it, or turned 'from' it to somebody; else ''. */
export function atWork(st, house) { const s = !st.goal && Array.isArray(house) && house.find(p => p && p.does && p.id === st.place); return s ? (Math.abs(Math.atan2(Math.sin(st.yaw - s.yaw), Math.cos(st.yaw - s.yaw))) > 0.9 ? 'from' : 'to') : ''; }
/** The temple stands: the figure is made ready out of sight, and comes in when the veil lifts. */
export function moveIn(T, P, me) {
  const s = T.statue; if (!s) return; const { engine, ctx, persona, avatar } = T, hv = new THREE.Vector3(), L = P.hall;
  const hand = () => {
    const h = { persona, engine, scene: T.scene, nav: ctx.nav, avatar, colliders: T.colliders, shot: !!ctx.shot, ground: T.ground, statue: s.object, statueCollider: s.collider, mirror: T.mirror || null, mirrorOnly: T.mirrorOnly || [], mirrorFigure: engine.tier.name === 'high', bakedShadows: T.shadows,
      chatOpen: () => !!(ctx.chat && ctx.chat.isOpen), onIn() { s.figureIn = true; engine.poke(); }, opened: () => typeof document === 'undefined' || !document.body.classList.contains('veiled'),
      follow(f, cam) {
        const t = performance.now(), dt = Math.min(0.1, (t - (me.at || t)) / 1000); me.at = t; const st = f.state, own = me.living?.alive?.manner?.house; atSpot(f, own, me.spot ||= {}, dt); const work = atWork(st, own), a = Math.sin(st.yaw), c = Math.cos(st.yaw), hy = f.head(hv).y; me.lamp?.follow(work === 'from' ? { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pose: 'sit' } : st, dt, hv, cam);      // (his work stands close behind him then, and takes the weaker light, as the wall behind a seat does)
        if (cam) { const vx = cam.position.x - st.x, vz = cam.position.z - st.z, d = Math.hypot(vx, vz) || 1, k = Math.min(1, Math.max(0, ((vx * a + vz * c) / d + 0.25) / 0.85)) * nearGlow(d) * (P.light?.halo ?? 1) * (P.light?.abroad && Math.hypot(st.x, st.z) > P.light.abroad ? 0 : 1); s.halo.material.color.multiplyScalar(k); s.nimbus.material.color.multiplyScalar(k); }
        s.proxy.position.set(st.x, st.y + 1.25, st.z); s.proxy.updateMatrix(); s.proxy.updateMatrixWorld(true); const l = s.tag.pos; if (l && (Math.abs(l[0] - st.x) > 0.01 || Math.abs(l[2] - st.z) > 0.01 || Math.abs(l[1] - hy - 0.55) > 0.01)) { s.tag.pos = [st.x, hy + 0.55, st.z]; s.tag.h.move(s.tag.pos); }
        const F = T.personaFocus, v = work === 'to' ? st.yaw + 2.6 : st.yaw, fx = st.x + Math.sin(v) * 2.9, fz = st.z + Math.cos(v) * 2.9; F.pos[0] = fx; F.pos[1] = T.ground(fx, fz) + EYE; F.pos[2] = fz;      // (one steps up to him from the room, not from behind his easel)
        F.look[0] = st.x; F.look[1] = hy - 0.3; F.look[2] = st.z; s.poi.pos[0] = st.x; s.poi.pos[1] = st.z;
        // behind him as the visitor sees him, not behind his back: from the side the glow stood at the depth of his own middle and veiled the far arm.  From the head, not from the feet: who sits has his body half a metre behind them
        const gx = cam ? cam.position.x - hv.x : a, gz = cam ? cam.position.z - hv.z : c, gd = Math.hypot(gx, gz) || 1; s.nimbus.position.set(hv.x - gx / gd * 0.5, hy + 0.05, hv.z - gz / gd * 0.5); s.halo.position.set(hv.x - gx / gd * 0.6, hy - 0.45, hv.z - gz / gd * 0.6);
      } };
    if (L) { h.layout = { figX: s.x, figZ: s.z, figYaw: s.yaw, colR: L.colR, Ri: L.Ri, N: L.N, defs: T.defs.filter(d => d.spot).map(d => ({ kind: d.kind, angle: d.spot.a })), altarR: 2.3, standR: L.colR - 1.7 }; }
    else {                                                     // any other hall: its own dais, the altar's front, and what the plan names
      const { places, planner } = roomOf(T, P, me.rooms.createPlanner); h.layout = { defs: [] }; h.room = { places, planner };
    } return h;
  };
  if (me.host && me.now) me.living = me.host.startFigure({ ...hand(), pre: me.now }); else me.pre.then(pre => { if (pre && !me.left) me.living = me.host.startFigure({ ...hand(), pre }); }, () => {});
}
export function moveOut(me) { if (me.living) { try { me.living.dispose(); } catch (e) { /* freed */ } } me.living = null; me.left = true; me.pre.then(p => p && p.release(), () => {}); }
