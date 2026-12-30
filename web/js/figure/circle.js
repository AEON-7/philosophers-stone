// The figures in a talk of several (docs/CIRCLE.md, ui/circle.js): who is there in person, where they come to stand, and who looks at whom.
//
//   const G = createGathering(ctx, { ids: () => [persona], name: p => 'Tesla', moved: p => {} })      moved: he has come to another place, and p is asked again
//   G.come(p) -> 'with' (nothing new: he is with him already) | 'here' | 'comes' | 'voice'      G.back(p)   after a page is loaded anew
//   G.go(p)      G.end()      G.inPerson(p)      G.whereIs(p)  G.how(p)   for the list
//   G.frame({ dt, speaking, sound, level, to })  once a frame: the mouth and the hands of whoever speaks, and everybody's eyes
//   G.act(p, mark)      a gesture, a look, a mood of theirs      G.notes(text) -> { p: note }   where each of them stands and what is near (alive/sense.js)
//
// Whoever lives here is there already; whoever has a living figure is asked to come (summon.js, `invited`: also those who otherwise stay at home), as many as there is room for (BAND in summon.js).  All of them belong to his company:
// they go with him through every door and on every flight, until he sends them home.  Everybody else
// is a voice and a drawn sign in the panel: nobody is ever shown as something he is not.  Nobody's walk, body or dress is touched: only watch(), the talk panel's own avatar and the places they stop at.
import { THREE } from '../core/engine.js';
import { meetsFigure } from '../core/local.js';
import { RULES, roomy, inDoor } from './spots.js';
import { freePart, groupView, farthest, seesAll, besideIn, eyes } from './circle-rules.js';
import { createBody } from '../alive/body.js';
import { collect, createSense, openPlaces, things, readView } from '../alive/sense.js';
import { isStop } from './lead-rules.js';
import { pickName } from '../alive/acts.js';
import { placeById, listed as placesListed } from '../world/places/index.js';
import { createWalkAlong } from './walk-along.js';

const NEAR = 3.4, WITH = 6.5, D = Math.PI / 180;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createGathering(ctx, { ids, name, moved = null }) {
  const { engine, nav } = ctx; let S = null, figures = {}, homes = {}, meets = new Set(), was = null, begun = false, line = null, lineT = 0, next = null, realm0 = null, came = 0, tried = 0; const invited = new Set(), bodies = new Map(), senses = new Map(), looking = new Map(), heads = new Map(), loud = new Set();
  const known = ctx.once('meta', () => ctx.api.x.meta()).then(async m => { figures = (m && m.figures) || {}; homes = (m && m.homes) || {}; for (const p of Object.keys(figures)) if (await meetsFigure(ctx, p)) meets.add(p); for (const p of Object.keys(homes)) meets.add(p); }, () => {});
  const him = () => { const s = nav.state; return { x: s.x, y: s.y, z: s.z, yaw: s.yaw }; };
  /** Whoever stands here in person: { live, avatar }, or null. */
  function person(p) {
    const r = ctx.realm; if (!r) return null; const c = S && S._of(p); if (c && c.body && c.body.live && c.body.live.figure && c.state !== 'leaving') return { live: c.body.live, avatar: c.body.avatar, guest: !!c.body.own };
    const f = r.person && r.person(p); if (f && f.live && f.live.state === 'in') return f; const l = r.living; return l && l.state === 'in' && l.figure && r.avatar && r.avatar.persona === p ? { live: l, avatar: r.avatar } : null;
  }
  const stands = p => { const f = person(p), s = f && f.live.figure && f.live.figure.state; return s ? { x: s.x, z: s.z, y: s.y } : null; };
  const headOf = p => { const f = person(p), b = f && f.live.figure && f.live.figure.bones && f.live.figure.bones.get && f.live.figure.bones.get('head'); if (!b) return null; let v = heads.get(p); if (!v) heads.set(p, v = new THREE.Vector3()); const e = b.matrixWorld.elements; return v.set(e[12], e[13] + 0.09, e[14]); };
  const leaf = () => { const e = document.querySelector('.ch.ci.shown:not(.mini)') || document.querySelector('.ch.shown:not(.mini)'); return e ? e.getBoundingClientRect() : null; };
  const free = (fov = 55) => freePart({ w: window.innerWidth, leaf: leaf(), half: Math.tan(fov * D / 2) * engine.camera.aspect });

  /** One of them leads him somewhere on foot (figure/together.js): the others walk along. */
  const W = createWalkAlong(ctx, { S: () => S, free, stays: (p, o) => { const h = him(); picks.set(p, { key: '', at: performance.now(), h, kept: true, spot: { ...o, deg: wrap(Math.atan2(-(o.x - h.x), -(o.z - h.z)) - h.yaw) / D, waits: false, own: true } }); } });      // (and there they stay, until he walks on)

  /* ---------------------------------------------------------------- coming and going */
  /** Where somebody who is invited stops: beside whoever stands there already, in the free part of his picture (circle-rules.js); where that is not to be had, beside him as anybody who is called (spots.js). */
  const picks = new Map(), STEP = 4;
  /** The spot that is his: where he stands, or, while he is on his way, where he will.  Else two who come at the same time choose the same one. */
  const claimed = p => { const c = S && S._of(p), g = c && (c.state === 'asked' || c.state === 'coming') && c.goal; return g && Number.isFinite(g.x) ? { x: g.x, z: g.z, y: g.y } : stands(p); };
  function rules(p) {
    // (while he is being carried in: where he will stand, not where he passes just now)
    const b = nav.bound, f = free(engine.camera.fov), h = b ? { x: b.x, y: (b.y || 0) + 1.65, z: b.z, yaw: b.yaw } : him(), several = ids().length > 2, near = ids().filter(q => q !== p).map(claimed).filter(o => o && Math.hypot(o.x - h.x, o.z - h.z) < 5 && Math.abs(o.y - (h.y - 1.65)) < 1), s = 11 * D, l = f.left - s, r = f.right + s, now = performance.now(), key = [h.x, h.z, h.yaw, f.left, f.right, ...near.flatMap(o => [o.x, o.z])].map(v => v.toFixed(1)).join();
    let k = picks.get(p); const c0 = S && S._of(p), apart = s => near.every(o => Math.hypot(o.x - s.x, o.z - s.z) > 0.9);
    // of several each keeps the spot that is his, from the moment he has chosen it, until the owner walks on: they do not change places because he steps back to see them all
    if (several && k && Math.hypot(h.x - k.h.x, h.z - k.h.z) < STEP) { const o = k.spot || claimed(p); if (o && Math.hypot(o.x - h.x, o.z - h.z) < WITH + 1 && apart(o)) { if (!k.spot && c0 && c0.goal && !c0.goal.waits) k.spot = { ...o, deg: wrap(Math.atan2(-(o.x - h.x), -(o.z - h.z)) - h.yaw) / D, waits: false, own: true }; k.kept = !!k.spot; } else k.kept = false; } else if (k) k.kept = false;
    const stays = k && k.kept || k && k.spot && c0 && c0.state === 'here' && Math.hypot(k.spot.x - h.x, k.spot.z - h.z) < WITH && apart(k.spot);      // (he has come: he stays where he stands while the owner steps back or walks round them)
    if (!stays && (!k || k.key !== key || now - k.at > 4000)) {
      const w = S && S.kit.walkOf(ctx.realm), y = w && w.ground(h.x, h.z, h.y - 1.65), doors = S && w ? S.kit.doorsHere(ctx.realm, h) : [], sight = S && w ? S.kit.walls(ctx.realm) : null;
      const spot = near.length && w && y !== undefined ? besideIn({ him: h, others: near, free: f, stand: (x, z) => { const g = w.ground(x, z, y); return g !== undefined && Math.abs(g - y) < 0.6 && roomy(w, x, z, g) && !inDoor(doors, x, z, g) && !(sight && sight.blocked(h.x, h.y, h.z, x, g + 1.5, z)) && !!w.plan([x, z, g], [h.x, h.z, y], 1500); } }) : null;
      picks.set(p, k = { key, at: now, h, spot: spot && { x: spot.x, z: spot.z, y: w.ground(spot.x, spot.z, y), deg: spot.deg, waits: false, own: true } });
    }
    const c = k.spot, at = Math.round((l + r) / 2 / D), give = Math.max(4, Math.round((l - r) / 2 / D)), m = c ? Math.abs(c.deg) : Math.abs(at); return { ...RULES, spot: c, near: ids().length > 3 ? 2.9 : 2.35, side: Math.sign(at) || 1, at, give: c ? Math.max(give, Math.abs(c.deg - at) + 1) : give, narrow: [m, ...RULES.narrow], sides: [m, ...RULES.sides] };
  }
  const wants = p => { const a = stands(p); if (!a) return true; const h = him(); return Math.hypot(a.x - h.x, a.z - h.z) > NEAR || Math.abs(a.y - (h.y - 1.65)) > 1.2; };
  const room = p => !!ctx.bell && (S ? S.room(p) : true);
  const joins = p => { const c = S && S._of(p); if (!c) return; c.rules = () => rules(p); c.talk = c.byTalk = false; if (!invited.has(p)) { invited.add(p); came = tried = 0; } };
  let asked = Promise.resolve(); const come = p => (asked = asked.then(() => (ids().includes(p) ? come1(p) : 'voice')));          // (one after the other: there is room for so many, and whoever was here first comes first)
  /** What walks with him (figure/together.js): a flight takes them along as well. */
  const walks = () => ctx.together?.load?.().catch(() => {});
  async function come1(p) {
    await known; const lives = !!person(p); if ((!lives && !meets.has(p)) || !ctx.realm || nav.mode === 'oracle') return lives ? 'here' : 'voice';
    try {
      S ||= await ctx.bell.load(); walks(); const c0 = S._of(p), h = him();
      if (c0 && c0.state !== 'leaving') { const was = c0.band; c0.invited = c0.band = true; joins(p); if (!c0.body || was) return 'with'; const a = c0.body.at(); return Math.hypot(a.x - h.x, a.z - h.z) < WITH ? 'here' : 'comes'; }      // (he came along on the way here: from now on he is one of this talk)
      if (!room(p)) return lives ? 'here' : 'voice';
      // whoever lives here and stands with him already does not come in anew: from now on he goes where the others go
      if (lives && !wants(p)) { if (!S.take(p, { name: name(p), invited: true, band: true })) return 'here'; joins(p); return 'here'; }
      const r = await S.summon(p, { invited: { name: name(p), band: true } }); if (!r.ok) return lives ? 'here' : 'voice'; joins(p); return 'comes';
    } catch (e) { console.warn('circle:', e && e.message); return lives ? 'here' : 'voice'; }
  }
  /** The page was loaded anew: he is with him when the veil lifts, as after a door. */
  async function back(p) {
    await known; if (!meets.has(p) || nav.mode === 'oracle') return 'voice';
    try { S ||= await ctx.bell.load(); walks(); if (S._of(p)) return come(p); if (!room(p) || !S.take(p, { name: name(p), invited: true, band: true, after: true })) return 'voice'; joins(p); return 'with'; } catch (e) { console.warn('circle:', e && e.message); return 'voice'; }
  }
  function go(p) { letGo(p); if (invited.delete(p) && S && S._of(p)) S.dismiss(p); bodies.delete(p); senses.delete(p); picks.delete(p); }
  function letGo(p) { if (looking.has(p)) { looking.delete(p); person(p)?.live.figure?.watch?.(null); } if (loud.delete(p)) { const a = person(p)?.avatar; a?.setSpeaking(false); a?.setLevel(0); } }

  /* ---------------------------------------------------------------- once a frame */
  function mouths(p, on, level) { for (const q of [...loud]) if (q !== p || !on) { loud.delete(q); const a = person(q)?.avatar; a?.setSpeaking(false); a?.setLevel(0); } if (!p || !on) return; const a = person(p)?.avatar; if (!a) return; if (!loud.has(p)) { loud.add(p); a.setSpeaking(true); } a.setLevel(clamp(level * 5.2, 0, 1)); }
  function look(p, at) {
    const f = person(p)?.live.figure; if (!f || !f.watch) return; const st = f.state;
    if (st.work || st.errand || st.holds || !/^(idle|wait)$/.test(st.mode)) { looking.delete(p); return; }                      // (he writes at his board, or is under way: his eyes are where they have to be)
    if (!at) { if (looking.has(p)) { looking.delete(p); f.watch(null); } return; } looking.set(p, at); f.watch(at);
  }
  /** No better place to stand is to be had, and they are all behind him: he turns round to them where he is. */
  const around = (near, h, f) => { const x = near.reduce((s, a) => s + a.x, 0) / near.length, z = near.reduce((s, a) => s + a.z, 0) / near.length, to = a => wrap(Math.atan2(-(a.x - h.x), -(a.z - h.z)) - h.yaw); return near.every(a => Math.abs(to(a)) > 60 * D) ? { x: h.x, z: h.z, yaw: wrap(h.yaw + to({ x, z }) - (f.left + f.right) / 2) } : null; };
  /** They have come, and he does not see them all: he steps back, once, unless he moves himself. */
  function seeAll(dt) {
    if (ctx.shot || nav.mode !== 'pilgrim' || nav.carried || W.on || nav.state.mode === 'glide') return; const all = ids().map(stands).filter(Boolean); if (all.length < 2) return;
    const way = S && S.list().some(c => invited.has(c.persona) && (c.state === 'asked' || c.state === 'coming')); came = way ? 0 : came + dt; if (way || came < 0.5 || tried) return; tried = 1; if (nav.state.idle < 0.8) return;
    const h = him(), near = all.filter(a => Math.hypot(a.x - h.x, a.z - h.z) < WITH && Math.abs(a.y - (h.y - 1.65)) < 1); if (near.length < 2) return; const f = free(); if (seesAll({ people: near, him: h, free: f })) return;
    const w = S ? S.kit.walkOf(ctx.realm) : ctx.realm.walk, y = h.y - 1.65, gates = S && w ? S.kit.doorsHere(ctx.realm, h) : [], v = groupView({ people: near, him: h, free: f, most: farthest(near.length, f), stand: (x, z) => !w || (w.stand(x, z, y, 0.1) && !inDoor(gates, x, z, y) && w.clear([x, z, y], [h.x, h.z]) !== undefined) }) || around(near, h, f); if (!v) return;
    const g = w && w.ground(v.x, v.z, y) !== undefined ? w.ground(v.x, v.z, y) : y, cover = window.innerWidth <= 700 && leaf() ? clamp(1 - leaf().top / window.innerHeight, 0, 0.6) : 0, r = 3, drop = 0.22 + cover * 1.15;
    const pose = { pos: [v.x, g + 1.65, v.z], look: [v.x - Math.sin(v.yaw) * r, g + 1.65 - drop, v.z - Math.cos(v.yaw) * r], fov: 55 }; if (!(nav.focused && nav.refocus(pose, 1.4))) nav.focus(pose, nav.focused || null, 1.4);
  }
  /** Somebody comes into the room: the others look up. */
  const comer = () => { if (!S) return null; for (const p of invited) { const c = S._of(p), a = c && c.state === 'coming' && stands(p), h = him(); if (a && Math.hypot(a.x - h.x, a.z - h.z) < 5) return p; } return null; };
  /** away: the page of the talk is put away, and they only walk with him. */
  function frame({ dt = 0.016, speaking = null, sound = false, level = 0, to = null, away = false } = {}) {
    if (ctx.realm !== realm0) { const first = !begun; if (ctx.realm) begun = true; realm0 = ctx.realm; bodies.clear(); senses.clear(); looking.clear(); loud.clear(); picks.clear(); tried = 0; came = 0; if (!first && realm0) setTimeout(() => { if (ctx.realm === realm0) for (const p of ids()) if (!(S && S._of(p))) { if (moved) moved(p); else come(p); } }, 1500); }      // (who walks with him comes through the door with him: only the others are asked anew)
    W.update(dt); if (away) { for (const p of [...looking.keys(), ...loud]) letGo(p); if (S) for (const p of invited) if (!S._of(p)) invited.delete(p); return; }
    if (speaking !== line) { if (line) was = line; line = speaking; lineT = 0; if (speaking) next = null; } else lineT += dt;
    const all = ids().filter(p => person(p)), e = eyes({ speaking, next: next || (speaking ? null : comer()), to, all, t: lineT, was }); mouths(speaking, sound, level);
    for (const p of all) { look(p, e[p] ? headOf(e[p]) : null); bodies.get(p)?.step(); } if (S) for (const p of invited) if (!S._of(p)) invited.delete(p); seeAll(dt);
  }

  /* ---------------------------------------------------------------- what they do and what they know */
  const body = p => { let b = bodies.get(p); if (!b) bodies.set(p, b = createBody({ host: () => person(p)?.live || null, him: () => him(), find: n => pickName(n, things(ctx.realm)), dev: () => {} })); return b; };
  function act(p, a) { if (!person(p) || !['feel', 'gesture', 'look', 'show'].includes(a.do)) return; if (a.do === 'look' && (a.target === 'around' || a.target === 'him')) return; body(p).act(a.do === 'feel' ? { do: 'feel', feel: a.feel } : a.do === 'gesture' ? { do: 'gesture', name: a.name } : { do: a.do, target: a.target }).catch(() => {}); }
  /** What each of them can lead him to in this realm: { id, title } of its stops.  What somebody hung here is not named: its number says nothing to anybody. */
  const stops = r => (r.pois || []).filter(isStop).filter(p => !p.go && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(p.id) && !/^(ex|st|th)-/.test(p.id)).map(p => ({ id: p.id, title: p.title })).slice(0, 24);
  function notes(text) {
    const out = {}, r = ctx.realm; if (!r) return out; const go = stops(r), T = ctx.together, l = T && T.core && T.core.leg, lead = l && l.c && !!(T.state && T.state.walk) ? { who: l.c.persona, ...(l.goal && l.goal.title ? { to: { id: String(l.goal.id || ''), title: String(l.goal.title).slice(0, 80) } } : {}) } : null;
    let view = null;
    try { view = readView(nav, text); } catch { /* the room still has a map */ }
    for (const p of ids()) { try { let s = senses.get(p); if (!s) senses.set(p, s = createSense()); const w = collect({ realm: r, nav, view, inspected: ctx.hud?.inspected || null, persona: p, host: person(p)?.live || null, body: body(p), may: openPlaces(p, { owner: true }), feel: {}, look: false, board: ctx.board?.writes?.(p), others: [] }); w.can = { ...(w.can || {}), spots: go.map(x => x.id) }; w.spots = go; if (lead) w.lead = lead; out[p] = s.note(w, text, []); } catch (e) { console.warn('circle: where ' + p + ' is:', e && e.message); } }
    return out;
  }
  /** Where somebody is at home, as he would say it. */
  function whereIs(p) { if (person(p)) return 'here'; const at = placeById(p) || (homes[p] && placeById(homes[p].place)); return at && placesListed({ owner: true }).includes(at) ? 'in ' + at.title.replace(/^The /, 'the ') : 'at home in the temple'; }
  return {
    come, back, go, frame, act, notes, inPerson: p => !!person(p),
    /** Can he go ahead on foot: is he there with a body of his own, as one of his company? */
    leads: p => { const c = S && S._of(p); return !!c && !!c.band && c.state !== 'leaving' && (c.state !== 'asked' || !!c.body) && !!person(p); }, get walking() { return W.on; }, whereIs, how: p => (person(p) ? 'in person' : meets.has(p) && room(p) ? 'comes in person' : 'joins by voice'), knows: () => () => false,
    /** Somebody is about to answer: they look there already.  undefined: it stays as it is. */
    meant(p) { if (p !== undefined) next = p; }, quiet() { next = null; mouths(null, false, 0); },
    onWay() { const c = S && S.list().find(c => invited.has(c.persona) && (c.state === 'asked' || c.state === 'coming')); return c ? c.say : ''; },
    end() { for (const p of [...looking.keys(), ...loud]) letGo(p); for (const p of [...invited]) go(p); bodies.clear(); senses.clear(); line = next = was = null; realm0 = null; begun = false; tried = came = 0; },
    /** For the tests. */
    _: { person, rules, free, stands, get S() { return S; }, invited, walk: W },
  };
}
