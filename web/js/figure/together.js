// Together through the realm (docs/TOGETHER.md): she comes along when their talk moves him, she follows him, and she leads the way.
// Loaded by ui/together.js when one of these is first wanted.  How she walks and where she stands is summon.js; this says where to.
//
//   const T = createTogether(ctx, S, { say, changed, rng })          S: figure/summon.js
//   T.along(persona, { name, color })     the talk is about to move him: she belongs with him from now on, wherever it leads
//   T.follow(persona, on)                 "Follow me"
//   T.again(persona, who)                 the page was loaded anew, and she follows him: she is with him again, in his picture    -> Promise
//   T.lead({ persona, to, route })        "Lead the way".  to: a stop's id or title, a place ('court', 'place:court', '#/court'), [x, z, y], or a spot of hers (its id, or itself:
//                                         { id, title, pos, yaw }); route: several of them, one after another; neither: she chooses
//                                         -> { ok, say, there: Promise<{ ok, why? }> } | { ok: false, why, say }.  there: settled when the last of them is reached, or is not.
//                                         She leads already: the walk goes there next, without a stop, and on from there as before
//   T.walkOn()  T.stayHere()  T.elsewhere()  T.end()
//   T.leg                                 null | { c, stage, goal, spot, his, look, halted, gathers }: a talk of several is led by one of them (docs/CIRCLE.md): what walk-along.js needs to know to bring the others along
//   T.state                               null | { persona, name, stage, title, note, inStep, paused, targeted, near (his view has gone over to the stop) }
//   T.update(t, dt)                       every frame, before summon.js's own
import { createRig, order, isStop, today, yawTo, COMFORT } from './lead-rules.js';
import { besideSpot, twoSpots, roomy, RULES, pairAt } from './spots.js';
import { placeRoute, placeById, mayOpen } from '../world/places/index.js';
import { BEHIND } from './walk-rules.js';

const SEEN = 'empyrean-seen-together';
const LENS = [60, 78];                                                             // degrees: how far his picture opens at a stop that asks for more (a dome)
const TIMES = { linger: [9, 14], hold: 4.5, lagStop: 6.4, lagGo: 4.4, late: 2.5, glance: [8, 14], after: 45, afterSeen: 150, own: 14, blink: 0.4 };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const figYaw = (from, at) => Math.atan2(at[0] - from.x, at[1] - from.z);          // hers: 0 looks to +Z
const keyOf = (realm, id) => realm.id + (realm.place ? '/' + realm.place.half : '') + '#' + id;

export function createTogether(ctx, S, { say = () => {}, changed = () => {}, rng = Math.random } = {}) {
  const { engine, nav } = ctx, K = S.kit;
  const still = () => engine.tier.name === 'still' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** Whichever talk is open, of two or of several: his page is there, and somebody speaks. */
  const reads = () => !!((ctx.chat && ctx.chat.isOpen) || (ctx.circle && ctx.circle.isOpen)), withYou = (c) => (c.band && crowd(c) ? 'They are with you' : `${c.name} is with you`);
  /** Those of a talk of several who walk along with whoever leads: how many are there in person. */
  const crowd = (c) => S.list().filter(o => o.band && o.persona !== c.persona && o.form === 'figure' && o.state !== 'leaving' && o.state !== 'asked').length;
  let clock = 1, L = null, boundWas = null;                                          // (not 0: c.hold keeps this time, and 0 there says that nothing was asked)

  // ---------------------------------------------------------------- what they have seen together today (his own browser)
  const seen = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(SEEN) || 'null'); } catch (e) { /* none */ } return new Set(d && d.day === today() && Array.isArray(d.keys) ? d.keys : []); })();
  function mark(key) { if (seen.has(key)) return; seen.add(key); try { localStorage.setItem(SEEN, JSON.stringify({ day: today(), keys: [...seen].slice(-300) })); } catch (e) { /* for this visit */ } }

  // ---------------------------------------------------------------- 1. she comes along
  const half = () => K.eye().half;
  /** What a glide brings him to: the point to look at, or simply ahead of him. */
  function lookOf(b) { const f = nav.focused, l = f && ((f.focus && f.focus.look) || f.look); return l ? [l[0], l[2]] : [b.x - Math.sin(b.yaw) * 6, b.z - Math.cos(b.yaw) * 6]; }
  /** A glide has begun that leaves her behind: she sets out too.  Whenever he sees neither her nor the spot beside where he will stand, she is
   *  there; as long as he sees her she walks.  Settled, he finds her beside him, turned to what they came for. */
  function comeAlong(c, b) {
    const realm = ctx.realm, look = lookOf(b); let goal = null, t = 0, tries = 0, there = 0, last = 0, came = -9;
    const view = () => ({ yaw: figYaw(goal, look), view: true });
    // far off she only sets out toward it, a few metres in plain sight; the long way nobody sees is not worked out
    const setOut = (body, p) => {
      const walk = K.walkOf(realm), dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz); if (d < 24) return body.go(goal, b, view());
      for (const m of [6, 4.5, 3, 2]) for (const a of [0, 0.5, -0.5, 1, -1]) { const ux = (dx * Math.cos(a) - dz * Math.sin(a)) / d, uz = (dx * Math.sin(a) + dz * Math.cos(a)) / d, x = p.x + ux * m, z = p.z + uz * m, y = walk.clear([p.x, p.z, p.y], [x, z]); if (y !== undefined && walk.stand(x, z, y)) return body.go({ x, z, y }, goal, { yaw: figYaw(p, [goal.x, goal.z]), view: true }); }
      return false;
    };
    c.for = b; c.state = 'coming'; c.lost = 0; c.hold = 0; c.shown = false; c.stays = false;
    c.task = (time, dt) => {
      t += dt; const body = c.body, p = body.at(), glide = nav.bound;
      if (!goal) { goal = K.goalFor(c, realm, b); if (!goal) { c.task = null; c.state = 'waits'; c.asked = K.stateNow(); return; } c.goal = goal; if (K.inSight(realm, p) || flat(p, goal) < 8) setOut(body, p); last = t; K.emit(c, 'coming'); }
      const near = flat(p, goal) < 0.5 && Math.abs(p.y - goal.y) < 0.8;
      if (!near && !K.inSight(realm, p)) {                                       // unseen: there, if the spot is unseen too
        if (!K.inSight(realm, goal)) { body.set(goal, figYaw(goal, look)); last = t; }
        else if (!glide && flat(p, goal) > 7 && t - came > 5) {                // he looks at the spot already: she comes from just beside his picture (and is set down once more only where it is nearer: on a long way in she would begin again and again)
          const first = came < 0; came = t; const e = K.wayIn(c, realm, goal, { ...S._rules, come: [2.7, 8], pass: 1.5 }); if (e && !e.seen && (first || flat(e, goal) < flat(p, goal) - 1)) { body.set(e, Math.atan2(e.path[0][0] - e.x, e.path[0][1] - e.z)); body.go(goal, b, view()); } last = t;
        }
      }
      if (near && !body.moving()) { there += dt; if (!c.shown && there > 0.4) { c.shown = true; body.show(look); } if (there > TIMES.hold || (there > 1.2 && glide === null && ctx.chat?.speaking)) finish(goal.waits ? 'waits' : 'here'); return; }
      if (!body.moving() && t - last > 1.6) { last = t; if (glide && flat(p, goal) > 24) setOut(body, p); else if (tries++ < 4) body.go(goal, b, view()); else finish('waits'); }
      // he has walked on meanwhile: the ordinary following takes over
      if (!glide && flat(K.him(), b) > 2.5) { c.task = null; c.shown = false; c.state = 'coming'; c.gone = K.stateNow(); c.tries = 0; c.goal = goal; }
      function finish(state) { c.task = null; c.shown = false; c.been = c.met = true; c.off = c.tries = 0; c.asked = K.stateNow(); c.for = K.him(); body.rest(); if (state === 'waits') c.goal = { ...p, waits: true }; K.emit(c, state); }
    };
  }
  function along(persona, who = {}, moved = false) {                                 // moved: he is on his way, or there, already
    if (L && L.c.persona === persona) { stop('the talk leads elsewhere'); }
    const has = S.stateOf(persona), c = S.take(persona, { ...who, talk: true, task: () => {}, invited: !!who.invited });       // (she stays as she is until it is clear where they go)
    c.byTalk = c.byTalk || !has; c.quiet = 0; c.hold = clock; c.moved = moved; c.rules = () => (ctx.chat && ctx.chat.persona === persona ? betweenLeaves() : undefined); c.tilt = () => (ctx.chat && ctx.chat.persona === persona ? aboveSheet() : 0); return c;
  }

  // ---------------------------------------------------------------- 2. follow me
  function follow(persona, on = true, who = {}) {
    if (!on) { const r = S.follow(persona, false); const c = S._of(persona); if (c) { c.stays = true; c.byTalk = !c.rang; c.talk = false; c.quiet = 0; } changed(); return r.ok ? { ...r, say: `${c.name} stays here` } : r; }
    const c = S.take(persona, { ...who, follow: true }); c.byTalk = c.stays = false; if (c.body && !c.task && c.state !== 'coming') c.off = 9; K.emit(c, 'follow'); changed();
    return { ok: true, say: `${c.name} comes with you, walking, never running: stop, and you are soon together` };      // (he walks five metres a second, they one)
  }

  /** The page was loaded anew.  As a rule the veil is still down: she comes as she does through a door (summon.js).  When it has lifted already, and he stands where there is no room for her in his
   *  picture (a ledge), he first steps back a step or two, softly; whatever he does himself ends that at once. */
  async function again(persona, who = {}) {
    const realm = ctx.realm, h = K.him(); let spot = null;
    if (realm && !document.body.classList.contains('veiled') && nav.mode === 'pilgrim' && !nav.focused && !nav.carried && !nav.state.moving && !still()) spot = twoSpots({ walk: K.walkOf(realm), him: h, eye: { ...K.eye(), y: h.y + 1.65, dir: [0, 0, -1] }, doors: K.doorsHere(realm, h), others: K.others(null, realm) });
    if (spot && spot.moved) await new Promise(done => {
      const rig = createRig({ walk: K.walkOf(realm), persons: () => K.others(null, realm) }), at = { x: spot.x, z: spot.z, y: spot.y }, look = [spot.x - Math.sin(spot.yaw) * 8, spot.y + 1.65, spot.z - Math.cos(spot.yaw) * 8], nobody = { x: spot.x, z: spot.z, y: spot.y, v: 0 }; let t = 0, over = false;
      const end = () => { if (!over) { over = true; done(); } }; rig.begin(h, at);
      nav.carry({ left: end, step(dt, s) { if (over) return null; t += dt; const o = rig.step(dt, s, nobody, { stand: at, look, pace: 0.9 }); if (t > 8 || (o.arrived && Math.abs(Math.sin((o.yaw ?? s.yaw) - spot.yaw)) < 0.03)) { end(); nav.carry(null); } return o; } }); setTimeout(end, 9000);
    });
    const c = S.take(persona, { ...who, follow: true, after: true }); c.byTalk = c.stays = false; K.emit(c, 'follow'); changed(); return { ok: true, say: `${c.name} comes with you` };
  }

  // ---------------------------------------------------------------- 3. she leads the way
  const doorsOf = (realm) => {
    const out = [], met = new Set();
    for (const p of realm.pois || []) if (p.go && p.go !== location.hash) {
      const t = (realm.place ? realm.place.doors.map(d => ({ x: d.at[0], z: d.at[2], y: d.at[1], r: d.r, go: d.go })) : realm.triggers || []).filter(x => x.go === p.go).sort((a, b) => Math.hypot(a.x - p.pos[0], a.z - p.pos[1]) - Math.hypot(b.x - p.pos[0], b.z - p.pos[1]))[0];
      if (!t || met.has(p.go)) continue; const r = placeRoute(p.go); if (r && !mayOpen(placeById(r.place), { local: false })) continue;
      met.add(p.go); out.push({ id: p.id, key: 'door:' + p.go, title: p.title, kind: p.kind, go: p.go, at: [t.x, t.z, t.y], r: t.r || 1.1 });
    }
    return out;
  };
  const noteOf = (realm, id) => { for (const o of realm.interactables || []) { const it = o.userData && o.userData.interact; if (it && it.id === id) return (it.data && typeof it.data.note === 'string' && it.data.note) || it.sub || ''; } return ''; };
  const stopsOf = (realm) => (realm.pois || []).filter(isStop).filter(p => !p.go || p.kind !== 'gate').map(p => ({ id: p.id, key: keyOf(realm, p.id), title: p.title, kind: p.kind, at: [p.focus.pos[0], p.focus.pos[2], p.focus.pos[1] - 1.65], look: p.focus.look, focus: p.focus }));
  const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(the|a|an) /, '').replace(/[^a-z0-9]+/g, ' ').trim();
  /** Her own spots here (where she lives): she stands on them, he beside her. */
  const spotsOf = (realm, who) => { const l = realm.living, f = l && l.state === 'in' && l.figure; return f && realm.avatar && realm.avatar.persona === who ? (f.places || []).filter(p => p.id !== 'beside' && Array.isArray(p.pos)) : []; };
  // (their titles say where she is there, "by the fountain": the strip has them when the two are there)
  const asGoal = (p) => ({ what: 'spot', id: p.id, key: null, title: '', where: /^(at|by|in|on|inside|before|beside|beneath|under|near) /i.test(p.title || '') ? p.title : '', at: [p.pos[0], p.pos[1], p.pos[2]], yaw: p.yaw || 0, look: null });
  /** What `to` means here: a stop, a door, a point, or an address further off; null when nothing here is called that. */
  function find(realm, to, who) {
    if (to && to.pos) return spotsOf(realm, who).includes(to) ? asGoal(to) : null;
    if (Array.isArray(to)) return { what: 'point', id: 'point', key: null, title: '', at: [to[0], to[1], to[2] ?? K.walkOf(realm).ground(to[0], to[1], K.him().y) ?? 0], look: null };
    const n = plain(to), id = String(to).replace(/^place:/, ''), hash = String(to).startsWith('#/') ? String(to) : placeById(id)?.route || null, doors = doorsOf(realm), stops = stopsOf(realm);
    const s = stops.find(x => x.id === to) || doors.find(x => x.go === hash || x.id === to) || stops.find(x => plain(x.title) === n) || doors.find(x => plain(x.title) === n) || (n.length > 3 && (stops.find(x => plain(x.title).includes(n)) || doors.find(x => plain(x.title).includes(n))));
    if (s) return { ...s, what: s.go && !s.look ? 'door' : 'stop' };
    const own = spotsOf(realm, who), q = own.find(x => x.id === to) || own.find(x => plain(x.title) === n); if (q) return asGoal(q);
    const far = hash || ctx.together?.addressOf?.(n); if (!far || far === location.hash) return null;
    const p = placeRoute(far); if (p && !mayOpen(placeById(p.place), { local: false })) return null;
    return { what: 'travel', id: far, key: 'door:' + far, title: p ? placeById(p.place).title : '', go: far, at: null };
  }
  const lead = (o = {}) => {
    const realm = ctx.realm; if (!realm) return { ok: false, why: 'crossing', say: 'Not between two places: ask again when you have arrived' };
    const persona = o.persona; if (!persona) return { ok: false, why: 'nobody', say: 'Nobody is with you' };
    const wants = (Array.isArray(o.route) ? o.route : o.to != null ? [o.to] : []).map(x => x); let first = null;
    if (wants.length) { first = find(realm, wants[0], persona); if (!first) return { ok: false, why: 'not_here', say: 'No way there is known from here' }; }
    // she leads him already, and he goes with her: that is where the walk goes next (her own words name a spot, `[[go basin]]`); nobody stops for it, and his view stays with her
    if (L && L.c.persona === persona && wants.length && L.c.body && L.inStep && !L.paused && !still()) {
      told(false, 'she_moved_on'); Object.assign(L, { wants, ends: false, closing: false, skip: null, turned: false, note: '', dull: 0, first: null, failed: [], reset: false }); if (L.stage === 'go' || L.stage === 'at') L.stage = 'pick'; note();
      return { ok: true, say: sayNow(), there: new Promise(r => { L.tell = r; }) };
    }
    if (L) stop('another way');
    // (she who stands near him already sets out from where she is; anybody else comes to him first)
    const l = realm.living, close = !S._of(persona) && l && l.state === 'in' && l.figure && realm.avatar && realm.avatar.persona === persona && flat(l.figure.state, K.him()) < 7;
    const c = S.take(persona, { ...(o.who || {}), task: close ? () => {} : null }); if (c.march) { c.march = null; c.task = null; } c.led = true; c.byTalk = c.stays = false; if (c.hold && c.body && !c.loading && !close) rest(c); c.hold = 0;
    L = { c, close, wants, chosen: wants.length > 0, realm: null, rig: null, inStep: true, paused: false, stage: 'come', t: 0, done: 0, last: null, goal: null, tries: 0, since: 0, glance: 6, her: { x: 0, z: 0, y: 0, yaw: 0, v: 0 }, group: !!c.band, rules: { ...COMFORT } };
    c.says = () => (L && L.c === c ? sayNow() : null); changed(); say(sayNow());
    return { ok: true, say: sayNow(), there: wants.length ? new Promise(r => { L.tell = r; }) : Promise.resolve({ ok: true }) };
  };
  /** Whoever asked for a goal (her own words: alive/talk.js) is told once how it went. */
  function told(ok, why) { const f = L && L.tell; if (f) { L.tell = null; f(ok ? { ok: true } : { ok: false, why }); } }
  const title = () => (L.goal && L.goal.title) || '';
  function sayNow() {
    const n = L.c.name; if (L.stage === 'come') return `${n} is on the way`; if (L.stage === 'meet') return `${n} comes to meet you`; if (L.paused) return `You stay here, and ${n} with you`; if (!L.inStep) return `${n} waits for you`;
    return L.stage === 'at' ? title() || `${n} is with you` : L.goal && L.goal.what === 'door' ? `Through to ${title()}` : title() ? `To ${title()}` : `${n} leads the way`;
  }
  function stop(why = '') {
    if (!L) return false; told(why === 'there', why === 'nowhere further' ? 'no_way' : 'stopped'); const { c } = L; nav.carry(null); L = null; c.led = false; c.says = null; c.why = why;
    if (c.task && c.body) { c.task = null; c.body.stand(); c.state = 'here'; c.been = true; c.off = 0; c.asked = K.stateNow(); c.for = K.him(); const p = c.body.at(); c.goal = { x: p.x, z: p.z, y: p.y }; } else c.task = null;
    c.byTalk = !c.follow && !c.rang; c.quiet = 0; changed(); return true;
  }

  /** The next thing, and the way there: the best of what is here that she can truly reach. */
  function choose(realm, avoid = null) {
    const walk = K.walkOf(realm), p = L.c.body.at(), h = K.him(); let list;
    if (L.wants.length) { const w = find(realm, L.wants[0], L.c.persona); list = w ? [w] : []; }
    else if (L.chosen) return false;
    else list = order({ stops: stopsOf(realm).filter(s => !(L.failed || []).includes(s.key) && s.key !== avoid), doors: doorsOf(realm).filter(s => !(L.failed || []).includes(s.key) && s.key !== avoid).map(s => ({ ...s, back: !!L.from && baseOf(s.go) === L.from })), from: p, seen, done: L.done, last: L.last, rng });
    let tried = 0; const later = [];
    for (const g of list) {
      if (g.what === 'travel') { L.goal = g; L.stage = 'door'; L.t = 0; L.spot = null; return true; }
      if (tried++ > 4) break;
      const y = walk.ground(g.at[0], g.at[1], (g.at[2] ?? h.y) + 0.3) ?? g.at[2] ?? h.y; let his = null, hers = null;
      if (g.what === 'door') { hers = walk.stand(g.at[0], g.at[1], y, 0.05) ? { x: g.at[0], z: g.at[1], y } : pt(walk.free(g.at[0], g.at[1], y, g.r)); if (!hers) { const q = L.wants.length && !g.round && stopsOf(realm).find(x => x.id === g.id); if (q) list.push({ ...q, what: 'stop' }); else fail(g); continue; } }      // (a doorway up on a podium, where she cannot stand: asked for, she leads to the front of that house, as by its name)
      else if (g.what === 'spot') {                                                    // her own spot: she stands on it as she likes to, he beside her, looking the same way
        hers = walk.stand(g.at[0], g.at[1], y, 0.02) ? { x: g.at[0], z: g.at[1], y } : pt(walk.free(g.at[0], g.at[1], y, 1.2)); if (!hers) { fail(g); continue; }
        his = hisBeside(walk, realm, hers, g.yaw); if (his) g.look = [hers.x + Math.sin(g.yaw) * 6, hers.y + 1.7, hers.z + Math.cos(g.yaw) * 6];
      } else {
        his = walk.stand(g.at[0], g.at[1], y, 0.02) ? { x: g.at[0], z: g.at[1], y } : pt(walk.free(g.at[0], g.at[1], y, 2.2)); if (!his) { fail(g); continue; }
        const l = g.look ? [g.look[0], g.look[2]] : null; his.yaw = l ? yawTo(his.x, his.z, l[0], l[1]) : yawTo(p.x, p.z, his.x, his.z);
        const o = { walk, doors: K.doorsHere(realm, his), others: K.others(L.c, realm), side: L.c.side || 1, rules: betweenLeaves(true, lens(g).fov) || RULES, eye: { ...lens(g), dir: [0, 0, -1] } };
        // his place and hers together: from it he looks at what they came for and has her in the same picture, and he does not have to pass through her to get there
        const two = pairAt({ ...o, his, look: l, from: { him: h, her: p } }); if (two) { his = two.his; hers = two.hers; } else hers = besideSpot({ ...o, him: his }); if (!hers) { fail(g); continue; }
      }
      // (he stands in the narrow way there, and she would have to go all the way round: something else first, if there is anything)
      if (!L.wants.length && !g.round && !still() && roundAbout(walk, p, hers, h)) { later.push(g); if (tried > 4 || g === list[list.length - 1]) { const q = later[0]; q.round = true; list.push(q); tried = 0; } continue; }
      const narrow = L.wants.length && !still() && L.inStep && roundAbout(walk, p, hers, h);
      const look = g.look ? [g.look[0], g.look[2]] : g.what === 'door' ? [hers.x + Math.sin(figYaw(p, [hers.x, hers.z])) * 4, hers.z + Math.cos(figYaw(p, [hers.x, hers.z])) * 4] : !his ? [hers.x + Math.sin(g.yaw) * 4, hers.z + Math.cos(g.yaw) * 4] : [his.x - Math.sin(his.yaw) * 5, his.z - Math.cos(his.yaw) * 5];
      L.goal = g; L.his = his; L.spot = hers; L.look = look;
      if (still()) { L.stage = 'go'; L.t = 0; return true; }
      if (narrow) { L.first = [[p.x, p.z], ...(walk.plan([p.x, p.z, p.y], [hers.x, hers.z, hers.y], 6000) || [[hers.x, hers.z]])]; L.firstT = 0; L.stage = 'go'; L.t = 0; L.tries = 0; L.again = false; L.halted = L.gather = false; L.c.goal = hers; note(); return true; }
      L.first = null;
      // (in the middle of a turn or a step she cannot set out yet: tried again as soon as she stands)
      const at = { yaw: g.what === 'spot' ? g.yaw : figYaw(hers, look), view: true }, off = L.c.body.go(hers, h, at) || (L.stage !== 'come' && L.c.body.moving() && !!L.tell && L.c.body.go(hers, h, { ...at, now: true })); if (!off && !L.c.body.moving()) {
        // (he stands where she would stand, or in the only way there: he steps aside first, and then she goes)
        if (L.inStep && !g.pressed && L.stage !== 'come' && flat(hers, h) < 6 && walk.plan([p.x, p.z, p.y], [hers.x, hers.z, hers.y], 6000)) { g.pressed = true; L.first = [[p.x, p.z], ...walk.plan([p.x, p.z, p.y], [hers.x, hers.z, hers.y], 6000)]; L.firstT = 0; L.stage = 'go'; L.t = 0; L.tries = 0; L.again = false; L.halted = L.gather = false; L.c.goal = hers; note(); return true; }
        fail(g); continue; }
      L.stage = 'go'; L.t = 0; L.tries = 0; L.again = !off; L.halted = L.gather = false; L.c.goal = hers; note(); return true;
    }
    return false;
  }
  /** Where he stands beside her when she stands on a spot of her own: as besideSpot() has it, from his side.  null: nowhere, then he stays behind her. */
  function hisBeside(walk, realm, hers, yaw) {
    const face = yaw + Math.PI, at = [hers.x, hers.z, hers.y], h = K.him(), all = K.others(L.c, realm), doors = K.doorsHere(realm, hers); let best = null;
    for (const d of [RULES.near, RULES.near + 0.35, RULES.farthest]) for (const deg of RULES.sides.slice(0, 6)) for (const s of [1, -1]) {
      const a = face + deg * s * Math.PI / 180, x = hers.x + Math.sin(a) * d, z = hers.z + Math.cos(a) * d, y = walk.clear(at, [x, z]); if (y === undefined || Math.abs(y - hers.y) > 0.6 || !roomy(walk, x, z, y, 0.12)) continue;
      if (all.some(o => Math.hypot(o.x - x, o.z - z) < 1.1) || doors.some(o => Math.hypot(o.x - x, o.z - z) < (o.r || 1) + 0.4)) continue;
      const cost = Math.abs(deg - RULES.sides[0]) * 0.03 + (d - RULES.near) * 1.5 + Math.hypot(x - h.x, z - h.z) * 0.12; if (!best || cost < best.cost) best = { x, z, y, yaw: face, cost };
    }
    return best;
  }
  /** Is her way to b much longer because of where he stands? */
  function roundAbout(walk, a, b, h) {
    const from = [a.x, a.z, a.y], to = [b.x, b.z, b.y], w = walk.plan(from, to, 6000); if (!w) return false; let x = a.x, z = a.z, s = 0, met = false;
    for (const q of w) { const ex = q[0] - x, ez = q[1] - z, l = Math.hypot(ex, ez) || 1e-6, k = Math.min(1, Math.max(0, ((h.x - x) * ex + (h.z - z) * ez) / (l * l))); if (Math.hypot(x + ex * k - h.x, z + ez * k - h.z) < 1.2 && Math.hypot(b.x - h.x, b.z - h.z) > 1.5) met = true; s += l; x = q[0]; z = q[1]; }
    if (!met) return false; const off = (p, q) => { const ex = q[0] - p[0], ez = q[1] - p[1], l = ex * ex + ez * ez || 1e-9, k = Math.min(1, Math.max(0, ((h.x - p[0]) * ex + (h.z - p[1]) * ez) / l)); return Math.hypot(p[0] + ex * k - h.x, p[1] + ez * k - h.z) < 1.2; };
    const r = walk.plan(from, to, 6000, off); if (!r) return true; let t = 0; x = a.x; z = a.z; for (const q of r) { t += Math.hypot(q[0] - x, q[1] - z); x = q[0]; z = q[1]; } return t > s * 1.5 + 3;
  }
  const offLine = (way, h) => { let m = Infinity; for (let i = 1; i < way.length; i++) { const a = way[i - 1], q = way[i], ex = q[0] - a[0], ez = q[1] - a[1], l = ex * ex + ez * ez || 1e-9, k = Math.min(1, Math.max(0, ((h.x - a[0]) * ex + (h.z - a[1]) * ez) / l)); m = Math.min(m, Math.hypot(h.x - a[0] - ex * k, h.z - a[1] - ez * k)); } return m; };
  /** An address without what is only a stop in it: '#/temple/celina', '#/house/celina/room'. */
  const baseOf = (hash) => { const q = placeRoute(hash); if (!q) return String(hash || '').split('/').slice(0, 3).join('/'); const h = q.sub.split('/')[0], here = ctx.realm && ctx.realm.place && ctx.realm.place.id === q.place ? ctx.realm.place : null; return here && here.halves.length > 1 ? q.key + '/' + (here.halves.includes(h) ? h : here.first) : q.key; };
  const pt = (f) => (f ? { x: f[0], z: f[1], y: f[2] } : null), fail = (g) => { (L.failed ||= []).push(g.key); };
  function note() { changed(); }

  const rigFor = (realm) => createRig({ rules: L.rules, walk: K.walkOf(realm), persons: () => { const p = L.c.body ? L.c.body.at() : null; return K.others(L.c, realm).concat(p ? [{ x: p.x, z: p.z, y: p.y, r: 0.42 }] : []); } });
  /** She is at the stop, or nearly: his view goes over from her to what there is to see. */
  const nearStop = () => !!L && (L.stage === 'at' || (L.stage === 'go' && !!L.spot && !!L.his && !L.halted && flat(L.her, L.spot) < 3.2));
  /** His picture there: the lens the stop asks for, never a longer one than he walks with (she has to be in it too); half its width and height. */
  function lens(g = null) { const f = g ? Math.max(LENS[0], Math.min(LENS[1], (g.focus && g.focus.fov) || LENS[0])) : LENS[0], up = f * Math.PI / 360; return { fov: f, up, half: Math.atan(Math.tan(up) * engine.camera.aspect) }; }
  /** How much of his picture a leaf of the page covers from below on a phone, where she would stand behind it: the strip of the walk, or the talk (0 to 0.62). */
  let cover = 0, coverT = 0;
  function covered() {
    if (clock < coverT) return cover; coverT = clock + 0.4; const w = window.innerWidth, h = window.innerHeight; cover = 0; if (w > 700) return 0; let top = h;
    for (const q of ['.ch.shown', '.tg-strip:not([hidden])']) { const el = document.querySelector(q), r = el && el.getBoundingClientRect(); if (r && r.width > w * 0.8 && r.bottom > h * 0.75) top = Math.min(top, r.top); }
    return (cover = top < h ? Math.max(0, Math.min(0.62, 1 - (top - 10) / h)) : 0);      // (and a finger's breadth of air)
  }
  const carrier = {
    step(dt, s) {
      if (!L || !L.rig) return null; const chat = reads(), at = nearStop();
      const o = { halt: L.paused || L.stage === 'come' || L.stage === 'cross', slow: chat, half: half() };
      o.cover = covered(); o.up = lens().up;
      if (L.stage === 'meet') { o.halt = !L.sent; o.stand = L.hisMeet; o.pace = COMFORT.speed; o.look = [L.her.x, L.her.y + 1.42, L.her.z]; return L.rig.step(dt, s, L.her, o); }
      if (L.room) o.room = L.room;
      if (at && L.his) { o.stand = L.his; if (L.spot) o.hers = [{ x: L.spot.x, z: L.spot.z, y: L.spot.y, r: 0.42 }]; const g = L.goal; o.look = g.look && !L.toHer ? [g.look[0], g.look[1], g.look[2]] : null; Object.assign(o, lens(L.closing ? null : g)); }      // (closing: the walk ends here, and his own lens comes back while she is still kept in the picture)
      const r = L.rig.step(dt, s, L.her, o); L.hisIn = !o.stand || (r.arrived && !(r.off > 0.2)); L.calm = r.off < 0.12; return r;      // (calm: his view has come to rest where it is to be)
    },
    // (they are several: his own step ends it, and they are with him where he stands.  With her alone she waits for him, and one key goes on)
    left(why) { if (L && L.group) { const c = L.c; stop('his own way'); say(withYou(c), 4); return; } if (L) { told(false, 'stopped'); L.inStep = false; L.free = clock; if (L.c.body && L.stage === 'go') { L.c.body.halt(); L.halted = true; } note(); void why; } },
  };
  /** In step again: from where he stands, on after her. */
  function fallIn() {
    if (!L) return false; L.paused = false; L.inStep = true; if (still()) return true; if (nav.focused) nav.release();
    if (L.rig && nav.mode === 'pilgrim') { L.rig.begin(K.him(), L.her); nav.carry(carrier); } if (L.stage === 'go' && L.halted) onHer(); note(); return true;
  }
  /** One of several, and those who walk at her sides set out later than she: a few steps on she stops, looks round and lets them come up to her (walk-along.js says when). */
  function gather(on) {
    if (!L || !L.group || !L.c.body) return false; if (!on) { if (!L.gather) return false; L.gather = false; if (L.stage === 'go' && L.halted && L.inStep && !L.paused) onHer(); return true; }
    if (L.stage !== 'go' || L.halted || L.first || L.paused || !L.inStep || still()) return false; L.c.body.halt(); L.halted = L.gather = true; L.gatherT = 0; return true;
  }
  function onHer(now = false) {
    L.halted = L.gather = false; L.late = 0; const h = K.him(), p = L.c.body.at();
    // (he has walked right up to her, and her way leads by him within an arm's length: first he lets her by)
    if (!now && L.spot && L.inStep && flat(p, h) < 2.4) { const w = K.walkOf(ctx.realm).plan([p.x, p.z, p.y], [L.spot.x, L.spot.z, L.spot.y], 6000), way = w && [[p.x, p.z], ...w]; if (way && offLine(way, h) < 1.25) { L.first = way; L.firstT = 0; return; } }
    if (L.spot) L.c.body.go(L.spot, K.him(), { yaw: figYaw(L.spot, L.look), view: true }); L.t = 0; }

  const cross = (realm) => { L.stage = 'cross'; L.crossT = clock; L.scene = realm.scene; L.from = baseOf(location.hash); };
  /** She is far off, and he sees her: neither stands and waits.  They walk to meet each other, and from there she leads. */
  function meet(realm) {
    const c = L.c, b = c.body, p = b.at(), h = K.him(), d = flat(p, h); if (d < 9 || !K.inSight(realm, p)) return false;
    L.met = true; const walk = K.walkOf(realm), at = walk.stand(h.x, h.z, h.y, 0.05) ? h : pt(walk.free(h.x, h.z, h.y, 16)); if (!at) return false;
    const way = walk.plan([p.x, p.z, p.y], [at.x, at.z, at.y], 9000); if (!way) return false; const pts = [[p.x, p.z, p.y]]; for (const q of way) pts.push([q[0], q[1], walk.ground(q[0], q[1], pts[pts.length - 1][2]) ?? pts[pts.length - 1][2]]);
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (len > 120) return false;
    const point = (s) => { let y = pts[0][2]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (s <= l || i === pts.length - 1) { const k = Math.min(1, s / (l || 1)), x = a[0] + (q[0] - a[0]) * k, z = a[1] + (q[1] - a[1]) * k; for (let j = 1, n = Math.max(1, Math.ceil(l * k / 0.4)); j <= n; j++) y = walk.ground(a[0] + (x - a[0]) * j / n, a[1] + (z - a[1]) * j / n, y) ?? y; return walk.stand(x, z, y, 0.05) ? { x, z, y } : pt(walk.free(x, z, y, 1.5)); } s -= l; y = q[2]; } return null; };
    // she walks a metre a second or a little more, he up to one and three quarters: where that brings them together
    const s = Math.max(2, (len - 2.8) * 0.4), hers = point(s), his = point(s + 2.8); if (!hers || !his) return false;
    L.stage = 'meet'; L.t = 0; L.spot = hers; L.quiet = 0; L.sent = false; L.rig = rigFor(realm); L.rig.begin(h, L.her = { x: p.x, z: p.z, y: p.y, yaw: b.yaw, v: 0 }); nav.carry(carrier); L.hisMeet = his; note();
    c.taskOf = null; c.task = (time, dt) => {
      if (!L || L.c !== c || L.stage !== 'meet') { c.task = null; return; } if (dt <= 0) return; const q = b.at(), m = K.him(), near = flat(q, m); track(dt, q, m, b); L.t += dt;
      const over = (how) => { c.task = null; L.hisMeet = null; b.halt(false); if (how) { c.state = 'here'; c.been = c.met = true; c.goal = { ...q }; c.for = m; c.asked = K.stateNow(); L.stage = 'come'; } else { L.stage = 'come'; nav.carry(null); c.state = 'coming'; c.goal = K.goalFor(c, realm) || c.goal || { ...q }; c.for = m; c.gone = 0; c.tries = 0; } note(); };
      if (!L.inStep || L.paused) { over(false); return; }
      // (she may be on her way round the other side of a basin: then she stops and turns.  He sets out only when she has taken the way, or the two changed sides instead of meeting)
      if (!L.sent) { L.sent = b.go(hers, m, { yaw: figYaw(hers, [his.x, his.z]), view: true, ...(L.t > 0.6 ? { now: true } : {}) }); if (!L.sent) { if (L.t > 4) over(false); return; } }
      if (near < 5 && L.hisV < 0.15 && L.her.v < 0.2 && !b.moving()) { over(true); return; }      // (both have come to a stand: nothing of his view jolts)
      if (L.quiet > 3 || L.t > 75) over(near < 5);
    };
    return true;
  }
  /** What she does, for his rig: and how long neither of them has moved. */
  function track(dt, p, h, b) {
    const v = Math.hypot(p.x - L.her.x, p.z - L.her.z) / dt; L.her = { x: p.x, z: p.z, y: p.y, yaw: b.yaw, v: L.her.v + (Math.min(v, 2) - L.her.v) * Math.min(1, dt * 4) };
    const m = L.was ? Math.hypot(h.x - L.was.x, h.z - L.was.z) / dt : 0; L.was = { x: h.x, z: h.z }; L.hisV = (L.hisV || 0) + (Math.min(m, 2) - (L.hisV || 0)) * Math.min(1, dt * 4); L.quiet = L.her.v < 0.1 && L.hisV < 0.1 && !/^(turn|lead|step|flight|blendturn|start|stop)$/.test(b.mode || '') ? (L.quiet || 0) + dt : 0;
  }
  function leading(dt, realm) {                                                      // the companion's own task, each frame of the walk
    const c = L.c, b = c.body, p = b.at(), h = K.him(); if (dt <= 0) return;
    track(dt, p, h, b); L.t += dt; if (L.group && (L.countT = (L.countT || 0) - dt) < 0) { L.countT = 1; L.rules.behind = crowd(c) ? BEHIND : COMFORT.behind; L.rules.round = !!crowd(c); }      // (others walk at her sides: he is a step further back, and sees them all)
    // she stands and waits for him to let her by: he makes room for her (lead-rules.js)
    L.room = L.stage === 'go' && !L.halted ? L.first || b.waitsFor?.() || null : null;
    if (L.stage === 'come') { L.rig = rigFor(realm); L.scene = realm.scene; L.stage = 'pick'; c.state = 'here'; c.been = c.met = true; if (L.inStep && !still()) { L.rig.begin(h, L.her); nav.carry(carrier); } }
    if (L.inStep && !still() && !nav.carried && !L.paused && nav.mode === 'pilgrim' && !nav.focused) { L.rig.begin(h, L.her); nav.carry(carrier); }
    if (L.paused) return;
    if (L.stage === 'pick') { if (nav.mode !== 'pilgrim') return; const went = L.goal && L.goal.key; if (!choose(realm, L.skip || null)) { L.skip = null; if (L.wants.length && !L.chosen) { told(false, 'no_way'); L.wants = []; L.failed = []; return; }      // (no way to the spot her words named: on as before)
 if (L.failed && L.failed.length && !L.reset) { L.reset = true; L.failed = []; return; } const n = c.name, all = withYou(c); void went; stop('nowhere further'); say(c.band ? all : `${n} stays with you`, 5); return; } L.skip = null; L.reset = false; note(); }
    if (L.goal && L.goal.what === 'travel') { const go = L.goal.go; L.wants.shift(); if (!L.wants.length) { told(true); L.ends = L.chosen; } mark(L.goal.key); cross(realm); nav.carry(null); ctx.go(go); return; }      // (his view is let go first, as at a door: held by the walk, the way there was taken for his own step, and it ended the walk)
    const d = flat(p, h);
    if (L.stage === 'go') {
      if (still()) { if (L.t > 0.05) { L.stage = 'blink'; blink(realm); } return; }
      // he lags: she stops, turns to him, waits; and goes on when he is near again
      if (!L.inStep) { if (!L.halted) { b.halt(); L.halted = true; } if (d > TIMES.own) { const n = c.name; stop('he went his own way'); say(`${n} is with you`, 4); } return; }
      const more = L.rules.behind - COMFORT.behind; if (d > TIMES.lagStop + more && !L.halted) { L.late = (L.late || 0) + dt; if (L.late > 0.5) { b.halt(); L.halted = true; L.lagT = 0; } } else if (!L.halted) L.late = 0;
      if (L.gather) { L.gatherT += dt; if (d > TIMES.lagStop + more) { L.gather = false; L.lagT = 0; } else if (L.gatherT > 9) gather(false); return; }                    // (she waits for those who walk at her sides, not for him)
      if (L.halted) { L.lagT = (L.lagT || 0) + dt; if (d < TIMES.lagGo + more || L.lagT > 20) onHer(); return; }
      // he stands in the narrow way she must take: first he lets her by, then she sets out
      if (L.first) { L.firstT += dt; if (offLine(L.first, h) > COMFORT.pass - 0.35 || L.firstT > 6) { L.first = null; onHer(true); } return; }
      // whatever it is: when neither has moved for three seconds she plans again, and the second time she goes somewhere else.  Nobody stands in anybody's face
      if (L.quiet > 3 && !(flat(p, L.spot) < 0.5)) { L.quiet = 0; L.dull = (L.dull || 0) + 1; if (L.dull % 2) { if (L.rig) L.rig.begin(h, L.her); if (!b.moving() || b.waitsFor?.()) onHer(true); } else { if (!L.wants.length || L.dull > 5) fail(L.goal); if (L.wants.length && L.dull > 5) { L.wants = []; L.chosen = false; } b.halt(); L.stage = 'pick'; return; } }
      if (L.her.v > 0.5) L.dull = 0;
      if ((L.glance -= dt) < 0 && L.her.v > 0.5) { L.glance = TIMES.glance[0] + rng() * (TIMES.glance[1] - TIMES.glance[0]); b.glance(); }
      // (arrived, the turn to what they came for may carry her a step aside: she is not sent back for that, round and round)
      const near = flat(p, L.spot) < (L.goal.what === 'door' ? Math.max(0.5, L.goal.r * 0.8) : b.arrived ? 0.9 : 0.5) && Math.abs(p.y - L.spot.y) < 0.8;
      if (L.goal.what === 'door') { if (near || (flat(p, L.spot) < 3 && d < 5)) { if (d < 4.6 || L.t > 60) { mark(L.goal.key); cross(realm); if (L.wants.length) { L.wants.shift(); if (!L.wants.length) { told(true); L.ends = L.chosen; } } nav.carry(null); ctx.go(L.goal.go); } return; } }
      else if (near && !b.moving()) { L.stage = 'at'; L.t = 0; L.awaited = 0; L.moved2 = L.toHer = false; L.left = 99; L.stuck = 0; L.linger = TIMES.linger[0] + rng() * (TIMES.linger[1] - TIMES.linger[0]); if (L.goal.key) mark(L.goal.key); L.done++; L.last = L.goal; L.wants.shift(); if (!L.wants.length) told(true); L.note = L.goal.what === 'stop' ? noteOf(realm, L.goal.id) : ''; L.shown = L.goal.what === 'spot'; note(); return; }
      if (!b.moving() && !near && L.t > (L.again ? 0.1 : TIMES.late)) { L.again = false; L.t = 0; if (L.tries++ < 3) b.go(L.spot, h, { yaw: figYaw(L.spot, L.look), view: true }); else { fail(L.goal); L.stage = 'pick'; } }
      return;
    }
    if (L.stage === 'at') {
      // (she is there before him where his place lies further on: the time at the stop begins when he stands too, or a walk to one stop alone was over while he was still passing her)
      if (L.inStep && !still() && nav.carried && L.hisIn === false && (L.awaited = (L.awaited || 0) + dt) < 9) L.t = Math.min(L.t, 0.9);
      // (he could not get to his place, or stands otherwise than was reckoned, and she is behind his back: she takes a place in the picture he has now)
      if (L.inStep && !still() && nav.carried && L.his && !L.moved2 && !L.toHer && L.quiet > 1.2 && !b.moving()) { const v = L.goal.look ? yawTo(h.x, h.z, L.goal.look[0], L.goal.look[2]) : h.yaw, a = Math.abs(Math.atan2(Math.sin(yawTo(h.x, h.z, p.x, p.z) - v), Math.cos(yawTo(h.x, h.z, p.x, p.z) - v)));
        if (a > lens(L.goal).half + 0.8) { L.moved2 = true; const n = besideSpot({ walk: K.walkOf(realm), him: { x: h.x, z: h.z, y: h.y, yaw: v }, doors: K.doorsHere(realm, h), others: K.others(c, realm), rules: betweenLeaves(true, lens(L.goal).fov) || RULES, eye: { ...lens(L.goal), dir: [0, 0, -1] }, from: p }); if (n && !n.waits && b.go(n, h, { yaw: figYaw(n, L.look), view: true })) { L.spot = n; L.his = { x: h.x, z: h.z, y: h.y, yaw: v }; L.t = Math.min(L.t, 0.5); L.shown = false; } } }
      { const left = L.his ? flat(h, L.his) : 0; if (left < L.left - 0.15) { L.left = left; L.stuck = 0; } else L.stuck += dt; }      // (how long he has come no nearer to his place: held by her he still treads from foot to foot)
      // (and where that does not help, on a narrow path with her between him and his place: he turns to her, whatever there is to see, and is an arm's length further back)
      if (L.inStep && !still() && nav.carried && !L.toHer && L.stuck > 1.6 && !b.moving()) { const a = yawTo(h.x, h.z, p.x, p.z) - h.yaw, d = flat(p, h);
        if ((L.calm && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > lens(L.goal).half) || (!L.hisIn && d < 1.5)) { const W = K.walkOf(realm); let to = null;
          if (d < 1.6) for (const far of [1.9, 1.7, 1.5]) for (const t of [0, 0.3, -0.3, 0.6, -0.6]) { if (to || far < d + 0.1) continue; const g = Math.atan2(h.x - p.x, h.z - p.z) + t, x = p.x + Math.sin(g) * far, z = p.z + Math.cos(g) * far, y = W.clear([h.x, h.z, h.y], [x, z]); if (y !== undefined && W.stand(x, z, y)) to = { x, z, y }; }
          L.toHer = true; L.turnT = 0; L.awaited = 9; L.t = Math.min(L.t, 1); L.his = { ...(to || { x: h.x, z: h.z, y: h.y }), yaw: yawTo(h.x, h.z, p.x, p.z) }; } }
      if (L.toHer && !L.calm && (L.turnT += dt) < 6) L.t = Math.min(L.t, 2);      // (not over before he has turned)
      if (!L.shown && L.t > 1.1) { L.shown = true; b.show(L.look); }
      if (!L.turned && L.t > 5 && L.t > L.linger * 0.5) { L.turned = true; b.halt(); }                // from the view to him
      const busy = !L.group && !!(ctx.chat && ctx.chat.speaking); if (busy) L.t = Math.min(L.t, L.linger - 2.5);   // (never in the middle of a sentence; several talk on while they walk)
      if (L.chosen && !L.wants.length) { L.closing = L.t > 4 && lens(L.goal).fov > LENS[0] + 1; if (L.t > (L.closing ? 6.5 : 4)) { stop('there'); say(withYou(c), 4); } return; }
      if (still()) return;
      if (L.t > L.linger && L.inStep) { L.turned = false; L.stage = 'pick'; L.note = ''; }
    }
  }
  /** Without motion (the still tier, or his system asks for less): from stop to stop by a slow blink, when he says so. */
  async function blink(realm) {
    const l = L, g = l.goal; try {
      await engine.fadeTo(0.92, { seconds: TIMES.blink }); if (L !== l || ctx.realm !== realm) return;
      if (g.what === 'door') { mark(g.key); cross(realm); if (l.wants.length) { l.wants.shift(); l.ends = !l.wants.length; if (l.ends) told(true); } ctx.go(g.go); return; }
      const f = g.look || [l.look[0], l.his.y + 1.5, l.look[1]], ey = l.his.y + 1.65; nav.place([l.his.x, l.his.z], l.his.yaw, Math.max(-0.5, Math.min(0.7, Math.atan2(f[1] - ey, Math.hypot(f[0] - l.his.x, f[2] - l.his.z)))), l.his.y);
      l.c.body.set(l.spot, figYaw(l.spot, l.look)); l.stage = 'at'; l.t = 0; l.linger = 1e9; l.done++; l.last = g; if (g.key) mark(g.key); l.wants.shift(); if (!l.wants.length) told(true); l.note = noteOf(realm, g.id); note();
    } finally { if (ctx.realm) engine.fadeTo(0, { seconds: 0.5 }); engine.poke(); }
  }
  // ---------------------------------------------------------------- what he may say to it
  const walkOn = () => { if (!L) return false; if (L.stage === 'at' && L.inStep && !L.paused) { L.turned = false; L.stage = 'pick'; L.note = ''; note(); return true; } const was = L.paused || !L.inStep; fallIn(); if (was && L.stage === 'at') { L.turned = false; L.stage = 'pick'; L.note = ''; note(); } say(sayNow(), 3); return true; };
  /** Both stop at once.  The second time the walk is over and she simply is with him. */
  const stayHere = () => { if (!L) return false; if (L.group) { const c = L.c; stop('he stays'); say(withYou(c), 4); return true; } if (L.paused) { stop('he stays'); return true; } told(false, 'stopped'); L.paused = true; if (L.c.body && L.stage !== 'come') { L.c.body.halt(); L.halted = L.stage === 'go'; } note(); return true; };
  const elsewhere = () => { if (!L) return false; told(false, 'stopped'); L.wants = []; L.chosen = false; L.ends = false; L.skip = L.goal && L.goal.key; if (L.stage === 'come' || L.stage === 'meet') return true; L.stage = 'pick'; L.turned = false; L.note = ''; if (L.c.body) L.goal = null; fallIn(); return true; };

  // ---------------------------------------------------------------- each frame
  function update(t, dt) {
    clock += dt; const realm = ctx.realm, b = nav.bound;
    if (L) {
      if (realm && !(realm.place && realm.place.crossing)) {
        const c = L.c, moved = L.scene && realm.scene !== L.scene;
        if (S._of(c.persona) !== c || c.state === 'leaving') { told(false, 'stopped'); nav.carry(null); L = null; c.led = false; c.says = null; changed(); }
        else if (moved || (L.stage === 'cross' && clock - L.crossT > 5) || (L.stage !== 'come' && L.stage !== 'cross' && L.stage !== 'meet' && !c.task)) {
          if (moved && L.stage !== 'cross') L.from = null; if (L.stage === 'cross' && !moved) L.ends = false;      // (that door did not open: another way)
          Object.assign(L, { stage: 'come', met: false, first: null, room: null, quiet: 0, dull: 0, scene: null, rig: null, goal: null, done: 0, last: null, failed: [], halted: false, turned: false, note: '' }); changed();
        }
        // here, and beside him: off they go
        if (L && L.stage === 'come' && c.body && !c.loading && (!c.task || c.taskOf !== L) && nav.mode === 'pilgrim' && c.state === 'coming' && !L.met && L.inStep && !L.paused && !still() && meet(realm)) { /* on their way to each other */ }
        // (only once she stands beside him: begun while she still came, her way led through him, and each waited for the other)
        else if (L && L.stage === 'come' && c.body && !c.loading && (!c.task || c.taskOf !== L) && nav.mode === 'pilgrim' && (c.state === 'here' || c.state === 'waits' || L.close)) { L.close = false; if (L.ends) { stop('there'); say(withYou(c), 4); } else { c.taskOf = L; c.task = (time, d) => { if (L && L.c === c && ctx.realm === realm) leading(d, realm); }; } }
      }
    }
    if (!realm) { boundWas = null; return; }
    // a glide that takes him away from her
    if (b && (!boundWas || Math.hypot(b.x - boundWas.x, b.z - boundWas.z) > 0.15 || Math.abs(Math.sin(b.yaw - boundWas.yaw)) > 0.1)) {
      for (const { persona } of S.list()) { const c = S._of(persona), a = c && c.talk && !c.led && c.state !== 'leaving' && c.tilt ? c.tilt() : 0; if (a) nav.lower(a); }
      for (const { persona } of S.list()) { const c = S._of(persona); if (!c || c.led || c.state === 'leaving' || !(c.follow || c.talk || c.band) || (c.realm && c.realm !== realm)) continue; const f = nav.focused; if (f && f.kind === 'persona') { if (c.hold) c.hold = -99; continue; }
        if (!c.body || c.loading) { later(c, b); continue; } const p = c.body.at(), d = Math.hypot(p.x - b.x, p.z - b.z); if (c.band && d >= 1.4 && d < 7.5 && Math.abs(p.y - b.y) <= 1.3) continue;      // (one of a talk of several: he only steps back to see them all, and they keep their places; figure/circle.js)
        if (d > 3.4 || d < 1.4 || Math.abs(p.y - b.y) > 1.3 || hidden(c, p, b)) comeAlong(c, b); else rest(c); }
    }
    boundWas = b;
    for (const { persona } of S.list()) {
      const c = S._of(persona); if (!c || c.led || c.state === 'leaving') continue;
      if (c.hold && c.task && c.body && !c.loading && nav.mode === 'pilgrim') {
        const p = c.body.at(), h = K.him(), d = flat(p, h);
        // (he was there before this code was, or before she was ready: she is brought all the same)
        if (c.moved && clock - c.hold > 0.6) { c.moved = false; if (d > (c.band ? 7.5 : 3.9) || Math.abs(p.y - h.y) > 1.3) comeAlong(c, h); else rest(c); }
        else if (clock - c.hold > 4) rest(c);                                                        // (the talk moved him nowhere after all)
      }
      // the talk is over, and he has not asked her to stay with him: after a while she is at home, unseen
      if (c.band) c.byTalk = false;                                                // (one of a talk of several: there until he sends them home)
      else if (c.talk || c.byTalk) {
        const talking = !!(ctx.chat && ctx.chat.isOpen && ctx.chat.persona === persona); if (!c.body || c.loading || c.state === 'asked') { c.beside = false; c.late = 0; } else if (c.state !== 'coming') c.beside = true; else if (!c.beside) c.late += dt;
        // (counted from when she stands with him, not from when he set out: on a slow machine she would be sent home before she had come)
        c.quiet = talking || c.follow || (!c.beside && !(c.late > 120)) ? 0 : (c.quiet || 0) + dt; if (c.follow) { c.talk = c.byTalk = false; continue; }
        if (!talking && c.quiet > TIMES.after && c.byTalk && c.body && !c.loading && (due -= dt) < 0) { due = 0.5; c.talk = false; if (!S.slip(c) && c.quiet > TIMES.afterSeen) S.dismiss(persona); }
        else if (!talking && !c.byTalk) c.talk = false;                              // (he had rung for her: she stays until he thanks her)
      }
    }
  }
  let due = 0;
  /** With the talk open on the right she stands where the picture is free: in the middle of its left part, or, when he has stepped up to a thing, between the talk and that thing's card. */
  function betweenLeaves(card = !!nav.focused, fov = engine.camera.fov) {
    const w = window.innerWidth, el = reads() && w > 700 && document.querySelector('.ch.shown:not(.mini)'); if (!el) return undefined; const r = el.getBoundingClientRect(); if (r.left < w * 0.3 || r.width < 60) return undefined;
    const from = card ? Math.min(360, r.left - 120) : 70, x = (from + (r.left - from) * (card ? 0.36 : 0.5)) / w, cam = engine.camera, half = Math.tan((fov * Math.PI) / 360) * cam.aspect, deg = (x) => (Math.atan((0.5 - x) * 2 * half) * 180) / Math.PI, a = Math.round(deg(x));
    const give = Math.max(3, Math.min(12, deg(from / w) - 5 - a, a - deg(r.left / w) - 5));      // (five degrees: half her width)
    return { ...RULES, near: 2.7, farthest: 3.4, at: a, give, sides: [...new Set([a, a + 4, a - 4, a + 9, a - 9, ...RULES.sides])].filter(d => d >= 5) };
  }
  /** On an upright phone the talk covers the lower half: how far down he looks (radians, below 0) so that her face is in the middle of what is left; 0: no need. */
  function aboveSheet() {
    const w = window.innerWidth, h = window.innerHeight, el = w <= 700 && ctx.chat && ctx.chat.isOpen && document.querySelector('.ch.shown:not(.mini)'); if (!el) return 0; const r = el.getBoundingClientRect(); if (r.width < w * 0.9 || r.top > h * 0.75 || r.top < h * 0.2) return 0;
    return -Math.min(0.45, Math.atan((1 - r.top / h) * Math.tan((engine.camera.fov * Math.PI) / 360)) * 0.95);
  }
  /** Would a leaf be in front of her, once he stands at b? */
  function hidden(c, p, b) { const r = c.rules && c.rules(); if (!r) return false; const a = yawTo(b.x, b.z, p.x, p.z) - b.yaw; return Math.abs((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI - r.sides[0]) > 7; }
  /** With him, where she stands. */
  function rest(c) { c.task = null; c.hold = 0; c.state = 'here'; c.been = c.met = true; c.off = 0; c.asked = K.stateNow(); c.for = K.him(); const p = c.body.at(); c.goal = { x: p.x, z: p.z, y: p.y }; c.body.rest(); }
  /** She is not ready yet (her files, her place at home): the same as soon as she is, unless he has walked on by then. */
  function later(c, b) { c.hold = 0; c.task = () => { if (nav.bound || flat(K.him(), b) < 2.5) comeAlong(c, b); else { c.task = null; c.state = 'coming'; c.gone = 0; c.tries = 0; c.goal = K.goalFor(c, ctx.realm) || c.body.at(); c.for = K.him(); } }; }
  return {
    get leg() { return L && L.group && ctx.realm ? { c: L.c, stage: L.stage, goal: L.goal, spot: L.spot, his: L.his, look: L.look, halted: (!!L.halted && !L.gather) || L.paused || !L.inStep || !!L.first, gathers: !!L.gather, scene: L.scene } : null; },
    gather,
    along, follow, again, lead, walkOn, stayHere, elsewhere, end: () => stop('ended'), update, seen,
    get state() { if (!L) return null; const g = L.his && L.spot && L.goal && L.goal.look, v = g ? yawTo(L.his.x, L.his.z, g[0], g[2]) - yawTo(L.his.x, L.his.z, L.spot.x, L.spot.z) : 0; return { side: !g ? null : Math.sin(v) < 0 ? 'left' : 'right', persona: L.c.persona, name: L.c.name, stage: L.stage, title: title() || (L.stage === 'at' && L.goal && L.goal.where) || '', note: L.stage === 'at' ? L.note || '' : '', inStep: L.inStep, paused: L.paused, targeted: L.chosen, say: sayNow(), door: !!(L.goal && L.goal.what === 'door'), near: nearStop() }; },
    /** For the tests. */
    _walk: () => L, _find: (to, who) => find(ctx.realm, to, who), _stops: () => stopsOf(ctx.realm), _doors: () => doorsOf(ctx.realm),
  };
}
