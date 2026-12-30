// Asking somebody to come to where the visitor stands (docs/SUMMON.md).  Loaded when the bell is first rung (ui/bell.js), never before.
//
//   const S = createSummon(ctx);  ctx.summon = S;
//   await S.summon('celina', { by })   -> { ok, state, say } | { ok: false, why, say }   say: one honest sentence for the visitor
//                                     { invited: { name } }  into a talk of several (figure/circle.js): also whoever stays at home for the bell; never as a form of light: who cannot come in person does not come
//   S.dismiss('celina' | null)         they walk out of his sight and are at home again (null: whoever stands nearest)
//   S.follow('celina' | null, on)      through doors too ("come with me"), or not
//   S.stateOf('celina')                null | 'asked' (not here yet) | 'coming' | 'here' | 'waits' (no room beside him) | 'leaving'
//   S.list()                           [{ persona, name, state, say, follow, form, at }]
//   S.on(what, fn) -> off              what: asked coming here waits leaving gone follow, or '*'; fn({ type, persona, name, state, say, realm, line })
//   S.setForm('light' | 'veiled')      how whoever has no body is shown
//   S.avatarOf(persona)                what the talk panel drives (speaking, level)      S.nearest()  the one T speaks with
//   S.take(persona, { name, color, follow, talk })   she who is here already belongs to his company from now on (figure/together.js)
//                     { band: true }                  one of a talk of several (figure/circle.js): with him through every door until he sends them home; there is room for more of them than of those who are called one by one
//   S.room(persona)                    is there room for one more of a talk of several?
//   S.update(t, dt)                    main.js, every frame      S.leave(realm)  realms.js, before a realm is freed
//
// She who has a living figure comes as herself (resident.js, or the figure who lives where he stands: never a second one);
// everybody else as a form of light (lightform.js). Where they come in and where they stop is spots.js, by plain rules.
import { STAYS } from './stays.js';
import { THREE } from '../core/engine.js';
import { createSight } from '../core/sight.js';
import { meetsFigure, demoSwitch } from '../core/local.js';
import { hitProxy } from '../world/place.js';
import { createWalkPlanner, walkGround } from './places.js';
import { inDoor as atDoor, RULES, ownSide, comesAfter, hiddenBy, pitchFor, twoSpots, standsWell, roomOf, besideSpot, nearerOnWay, entrance, exit, sees, seesFace, outside, viewOf, doorsOf, minding } from './spots.js';
import { createRig, yawTo } from './lead-rules.js';
import { makeForm, FORMS } from './lightform.js';
import { letsBy } from './letby.js';

/** So many of a talk of several can be there in person: each figure costs the picture something (docs/CIRCLE.md, "Limits to know"). */
export const BAND = { high: 6, med: 6, low: 4, still: 3 };
const EYE = 1.65, MOST = 2, FADE = 1.6, KEY = 'empyrean-summon-form';
const KEEP = 300;                                 // s she is kept ready, out of sight, after she has gone home (the same place, the next call: no wait)
const OUT = { again: 0.6, most: 45 };             // s between two tries to set off for home; after so long she dissolves even where he sees it
const LOOK = { every: 0.4, away: 4.2, patience: 0.9, lost: 14, lostS: 2, rise: 1.6, longWay: 15, far: 22, behind: 5.5, ahead: 9, moved: 1.4, turned: 65 * Math.PI / 180, retry: 2.5, calm: 2.4, again: 5 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const NOBODY = 'Nobody by that name can be asked.';

export function createSummon(ctx) {
  const { engine, nav } = ctx, company = new Map(), ears = new Map(), kept = new Map();
  let clock = 0, here = null, scene = null, sight = null, sightOf = null, form = demoSwitch('form', ctx.query);
  if (!FORMS.includes(form)) { try { form = localStorage.getItem(KEY); } catch (e) { form = null; } if (!FORMS.includes(form)) form = FORMS[0]; }

  // ---------------------------------------------------------------- who, where, what he sees
  // (carried through the air by a glide he is where it will set him down: there they go, not where he passes)
  const him = () => { const b = nav.bound; if (b) return b; const s = nav.state; return { x: s.x, z: s.z, y: s.foot || 0, yaw: s.yaw }; };
  function eye() {
    const c = engine.camera, e = c.matrixWorld.elements, t = Math.tan(c.fov * Math.PI / 360);
    return { x: e[12], y: e[13], z: e[14], dir: [-e[8], -e[9], -e[10]], half: Math.atan(t * c.aspect), up: Math.atan(t) };
  }
  const walls = (realm) => { const l = realm.occluders || []; if (sightOf !== l || (sight && sight.n !== l.length)) { sightOf = l; sight = l.length ? createSight(l) : null; if (sight) sight.n = l.length; } return sight; };
  const isPerson = (realm) => { const b = realm.living && realm.living.body; return (c) => c === b; };
  const walkOf = (realm) => roomOf(realm, isPerson(realm));
  const spotIn = (b) => ({ x: b.x, z: b.z, y: b.y, r: 0.42 });
  /** Everybody else who stands in this realm: the others who were called, and who lives here. */
  function others(c, realm) {
    const l = []; for (const o of company.values()) if (o !== c && o.body && o.realm === realm) { const p = o.body.at(); l.push(spotIn(p)); if (o.goal && o.state !== 'leaving') l.push(spotIn(o.goal)); }
    for (const lives of realm.folk || [realm.living]) if (lives && lives.figure && lives.state === 'in' && !(c && c.body && c.body.live === lives)) l.push(spotIn(lives.figure.state));      // (folk: where several live together, all of them)
    return l;
  }
  const doorsHere = (realm, h) => doorsOf(realm, h);
  const viewer = (h) => ({ ...eye(), y: h.y + EYE, dir: [0, 0, -1] });                // (his picture where he does not stand yet)
  const quiet = () => engine.tier.name === 'still' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const goalFor = (c, realm, at = null) => { const h = at || him(), own = c.rules && c.rules(); if (own && own.spot && !at) return { ...own.spot }; const p = !own && !at && c.body && (c.been || c.state === 'coming' || c.state === 'leaving') ? c.body.at() : null; return besideSpot({ walk: walkOf(realm), him: h, doors: doorsHere(realm, h), others: others(c, realm), rules: own || RULES, side: own ? own.side || 1 : nav.focused && globalThis.innerWidth > 700 ? -1 : c.side || 1, eye: at ? viewer(h) : eye(), from: p && dist(p, h) < 12 ? p : null, ...(c.rangAt && dist(c.rangAt, h) < 1 && !quiet() ? { level: 25 } : {}) }); };      // (called, and he waits there: his view turns to them, so level floor beside him counts for more than the middle of his picture)
  /** The same for somebody who is under way to him, or stands with him: not by a long way round whatever he fills the way past (a garden, a basin), but on their own side of him then. */
  const goalNear = (c, realm) => { const g = goalFor(c, realm), h = him(), p = c.body && c.body.at(); return !g || g.own || !p || dist(p, h) > 20 || Math.abs(p.y - h.y) > 3 ? g : ownSide({ walk: walkOf(realm), him: h, from: p, spot: g, doors: doorsHere(realm, h), others: others(c, realm), rules: (c.rules && c.rules()) || RULES, eye: eye() }); };
  const wellHere = (c, realm, p, h = him()) => standsWell({ walk: walkOf(realm), him: h, p, eye: eye(), rules: (c.rules && c.rules()) || RULES });
  const offHis = (c, h, p) => hiddenBy((c.rules && c.rules()) || RULES, viewOf(eye()), h, p.x, p.z, p.y);
  const wayIn = (c, realm, goal, rules = RULES) => { const h = him(); return entrance({ rules, walk: walkOf(realm), him: h, goal, eye: eye(), sight: walls(realm), doors: doorsHere(realm, h), others: others(c, realm) }); };
  const inSight = (realm, p) => sees(eye(), walls(realm), p.x, p.y, p.z);
  /** He stands on the ground and looks out of his own eyes (seen from above he is nowhere, and nobody can come to him). */
  const down = () => nav.mode !== 'oracle';
  const titleOf = (realm) => (realm && realm.title) || 'this place';

  function emit(c, type, more = {}) {
    if (type !== 'follow') c.state = type; const ev = { type, persona: c.persona, name: c.name, state: c.state, say: sayOf(c), realm: here && here.id, ...more };
    // one plain line for the persona's own session, for whoever tells it (the crew of "alive" listens to 'here' and 'gone')
    if (type === 'here' || type === 'waits') ev.line = `${c.after || !c.rang ? 'You came along with him.' : 'He asked you to come to him.'} You stand beside him in ${titleOf(here)}.`;
    if (type === 'gone') ev.line = 'You are at home again.';
    for (const k of [type, '*']) for (const fn of ears.get(k) || []) { try { fn(ev); } catch (e) { console.warn('summon: a listener failed:', e && e.message); } }
  }
  function sayOf(c) {
    const own = c.says && c.says(); if (own) return own;                   // (on a walk: figure/together.js knows better)
    if (c.none) return down() && !c.above ? `There is no room here for ${c.name}` : `${c.name} comes when you are on the ground again`;
    if (c.state === 'asked') return `${c.name} is on the way`;
    if (c.state === 'coming' && c.met && c.body && dist(c.body.at(), him()) < 4.6) return `${c.name} is with you`;      // (a few steps to a better place are no "coming")
    if (c.state === 'coming') return c.been ? `${c.name} is coming after you` : `${c.name} is coming to you`;
    if (c.state === 'waits') { const p = c.body && c.body.at(), h = him(); return p && dist(p, h) < 3.6 && Math.abs(p.y - h.y) < 0.8 && outside(viewOf(eye()), h, p.x, p.z, p.y) < 5 ? `${c.name} is with you` : `${c.name} waits close by: there is no room beside you`; }      // (in a narrow place she stands before him, where he sees her: that is with him)
    if (c.state === 'leaving') return `${c.name} is going home`;
    if (c.state === 'gone') return `${c.name} is at home`;
    const g = c.goal, h = him(); if (!g || outside(viewOf(eye()), h, g.x, g.z, g.y) < 5) return `${c.name} is with you`;
    const a = wrap(Math.atan2(-(g.x - h.x), -(g.z - h.z)) - h.yaw), up = g.y - h.y;
    if (Math.abs(a) > 2.2) return `${c.name} is with you, right behind you`;
    return Math.abs(a) > 0.62 || Math.abs(up) < 0.4 ? `${c.name} is with you, on your ${a > 0 ? 'left' : 'right'}` : `${c.name} is with you, a few steps ${up > 0 ? 'above' : 'below'} you`;
  }

  // ---------------------------------------------------------------- the gold light they come out of, when he may see it
  function gold(c, realm) {
    if (c.gold && c.gold.scene === realm.scene) return c.gold;
    const g = new THREE.Group(), a = ctx.F.glow({ color: 0xffcf86, size: 1, intensity: 0.9 }), b = ctx.F.glow({ color: 0xffb765, size: 1, intensity: 0.8 });
    a.position.y = 1.05; a.scale.set(1.7, 3.1, 1); b.position.y = 0.07; b.scale.set(2.9, 0.55, 1); g.add(a, b); g.visible = false; g.name = 'summon-light';
    const ca = a.material.color.clone(), cb = b.material.color.clone(); realm.scene.add(g); let t = 9;
    return (c.gold = { scene: realm.scene,
      at(p) { g.position.set(p.x, p.y, p.z); t = 0; g.visible = true; },
      update(dt) { if (!g.visible) return; t += dt; const up = clamp(t / 0.7, 0, 1), down = clamp((t - 1.7) / 1.9, 0, 1), k = up * up * (3 - 2 * up) * (1 - down * down * (3 - 2 * down)); a.material.color.copy(ca).multiplyScalar(k); b.material.color.copy(cb).multiplyScalar(k); if (t > 3.7) g.visible = false; },
      dispose() { ctx.F.forget?.(g); g.removeFromParent(); a.material.dispose(); b.material.dispose(); c.gold = null; } });
  }

  // ---------------------------------------------------------------- the two kinds of body: she who has a figure, and a form of light
  /** The living figure: her own (resident.js) or, where she lives, the one who is there already. Same few verbs as the form of light. */
  function figureBody(c, live, realm, own, again = false) {
    const fig = () => live.figure, walk = walkOf(realm); let n = 0, wasPlanner = null, fade = 1, wish = 1;
    const planner = minding(createWalkPlanner(walk), () => others(c, realm).map(o => ({ x: o.x, z: o.z, r: c.led && c.band ? 0.62 : 0.42 })), him);      // (whoever leads a group begins among them, and takes his first steps in a bow)
    if ((!own || again) && live.planner) { wasPlanner = { ...live.planner }; delete wasPlanner.edgeCount; planner.heed?.(() => fig()?.state.y); Object.assign(live.planner, planner); }
    // (between two halves of a place the figure is freed before the next frame here: whoever asks then is told where she last stood)
    // (one of a group that walks behind somebody keeps to a lane of its own: figure/walk-along.js says which.  From where she is, into it)
    let lane = null; const ways = live.planner || planner, plan0 = ways.plan;
    const inLane = (from) => { const l = lane.way; let i = -1, bd = 1.2; for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], ex = b[0] - a[0], ez = b[1] - a[1], m = ex * ex + ez * ez || 1e-9, q = clamp(((from[0] - a[0]) * ex + (from[1] - a[1]) * ez) / m, 0, 1), d = Math.hypot(a[0] + ex * q - from[0], a[1] + ez * q - from[1]); if (d < bd - 0.02) { bd = d; i = k; } } if (i < 0) return null; if (i < l.length - 1 && Math.hypot(l[i][0] - from[0], l[i][1] - from[1]) < 0.7) i++; return walk.clear([from[0], from[1], st().y], l[i]) === undefined ? null : [[from[0], from[1]], ...l.slice(i)]; };
    ways.plan = (from, to, q) => (lane && Math.hypot(to[0] - lane.to.x, to[1] - lane.to.z) < 0.02 && inLane(from)) || plan0.call(ways, from, to, q);
    let last = { ...fig().state }; const st = () => { const f = fig(); return f ? (last = f.state) : { x: last.x, z: last.z, y: last.y, yaw: last.yaw, mode: 'idle' }; }, places = () => fig().places, keep = (id) => { const l = places(); for (let i = l.length - 1; i >= 0; i--) if (l[i].id === 'beside' && l[i] !== id) l.splice(i, 1); };
    const home = own ? null : places().find(p => p.home);
    // (an older hall gives her spots no height: from the floor below, the way up to her dais was looked for under it, and there was none)
    if (home && home.pos[2] === undefined) { const y = walk.ground(home.pos[0], home.pos[1]); if (Number.isFinite(y)) home.pos = [home.pos[0], home.pos[1], y]; }
    fig().stay(true);
    const B = {
      live, own, kind: 'figure', planner,
      get avatar() { return own ? own.avatar : c.folk ? c.folk.avatar : realm.avatar; },
      at: () => st(), get yaw() { return st().yaw; },
      get mode() { return st().mode; },
      /** Her last trip ended at the place she was sent to. */
      get arrived() { const s = st(); return s.place === 'beside' && !s.goal; },
      moving: () => !!st().goal || !!st().pendingGo || !/^(idle|wait|shuffle)$/.test(st().mode),
      /** o.yaw: which way she stands there; o.view: she turns that way first, whoever is near (a thing to look at together). */
      /** now: at once, though it lies behind her (she stops and turns); without it she finishes the stretch she is on. */
      /** o.lane: [[x, z], ...] the way she is to take there. */
      go(p, look, o = {}) {
        lane = o.lane && o.lane.length > 1 ? { to: { x: p.x, z: p.z }, way: o.lane } : null;
        live.coming = true; live.heed = false; const e = { view: !!o.view, id: 'beside', title: 'beside you', why: 'you asked her to come', pos: [p.x, p.z, p.y], yaw: o.yaw ?? Math.atan2(look.x - p.x, look.z - p.z), home: false, near: o.along ? 0.72 : o.view ? 0 : 0.85, ...(o.along ? { along: true } : {}) };      // (called, she may pass him close where there is no other short way; leading, she waits and he makes room)
        keep(null); places().push(e); n++;
        if (engine.tier.name === 'still') { B.set(p, e.yaw); return true; }
        // (one of a group is still turning, to him or to the last stop: a way reckoned from here would begin a quarter turn off.  He ends the turn, and goes)
        if (o.now || (c.band && (c.led || c.march) && /^(turn|blendturn)$/.test(st().mode) && !st().goal)) return fig().redirect('beside');
        return fig().retarget('beside') || (/^(walk|start|flight|step|turn|lead)$/.test(st().mode) && !!st().goal ? false : fig().goTo('beside'));
      },
      set(p, yaw) {                                                        // set down: only where he does not see it, or before she is seen at all
        const s = st(); s.x = p.x; s.z = p.z; s.y = p.y; s.yaw = yaw; const o = fig().object; o.position.set(p.x, p.y, p.z); o.rotation.y = yaw; if (engine.tier.name !== 'still') fig().settle(); else { s.stillPosed = false; engine.poke(); }
      },
      rest() { live.coming = false; live.heed = false; },
      /** Wherever she is on her way: it is over, and she stands there and turns to him. */
      stand() { B.rest(); fig()?.standHere(); },
      /** She stands and waits for him to let her by: her way, from where she is; else null. */
      waitsFor() { const s = st(); if (s.mode !== 'wait' || !s.waitFor || live.heed) return null; return [[s.x, s.z], ...(s.path ? s.path.slice((s.seg || 0) + 1) : [s.waitFor.pos])].map(q => [q[0], q[1]]); },
      /** Keep following and group navigation from reclaiming the figure
       * between arrival at a workstation and release of its prop. */
      get errand() { const s = st(); return !!(s.errand || s.work || s.holds); },
      /** She stops where she is and turns to him, as if he had stepped up to her; go() sends her on. */
      halt(on = true) { live.coming = true; live.heed = !!on; },
      glance() { fig().glance?.(); }, show(p) { const g = fig().gestures(), k = ['offer', 'open'].find(x => g.includes(x)); if (k && p) fig().gesture(k, { at: 0.3 }); },
      hide(on) { fig().object.visible = fig().shadow.visible = !on; },
      /** Her greeting (figure.js, noticeVisitor) is kept until he can see it. */
      hold(on) { const s = st(); if (on) { s.noticed = true; s.greeted = false; } else { s.noticed = false; s.noticeT = 0; } },
      greet() { const s = st(); if (s.greeted) { const g = fig().gestures(); const k = ['welcome', 'open', 'yes', 'offer'].find(x => g.includes(x)); if (k) fig().gesture(k, { at: 0.5 }); } },
      setFade(k) { wish = k; }, get fade() { return fade; },
      update(t, dt) {
        if (own) own.update(t, dt, engine.camera);
        if (own && live.figure && fade !== wish) { fade += clamp(wish - fade, -dt / FADE, dt / FADE); const k = fade; fig().object.userData.noAO = k < 1; fig().setFade(k * k * (3 - 2 * k)); engine.poke(); }
      },
      /** Where she lives she only goes back to her own place; the figure stays. */
      home,
      goHome() { live.coming = true; const l = places(); if (!l.includes(home)) l.push(home); return engine.tier.name === 'still' ? fig().goTo(home.id) : fig().redirect(home.id); },
      dispose() {
        live.coming = live.heed = false;
        ways.plan = plan0; if (own) { own.dispose(); return; }
        if (live.figure) { keep(null); fig().stay(false); if (wasPlanner && live.planner) { Object.assign(live.planner, wasPlanner); live.planner.heed?.(() => fig()?.state.y); } }
      },
    };
    return B;
  }

  /** She has gone home from here: out of sight she is kept ready for some minutes, so that the next call finds her at once. */
  function keepReady(c) {
    const b = c.body; if (!b || !b.own || !b.live.figure || b.live.state !== 'in' || c.realm !== ctx.realm) return false;
    b.hide(true); b.rest(); b.own.away(true); if (engine.tier.name !== 'still') b.live.figure.settle(); unsolid(c);
    letGo(c.persona); kept.set(c.persona, { own: b.own, realm: c.realm, till: clock + KEEP }); return true;
  }
  function letGo(p = null) { for (const [k, r] of [...kept]) if (!p || k === p) { kept.delete(k); try { r.own.dispose(); } catch (e) { console.error(e); } } }
  function unsolid(c) { if (c.solid && c.realm) { const l = c.realm.colliders, i = l ? l.indexOf(c.solid) : -1; if (i >= 0) l.splice(i, 1); } c.solid = null; }
  const solid = (c, realm, b) => { if (!realm.walk && b && !realm.colliders.includes(b)) { realm.colliders.push(b); c.solid = b; } };
  /** She who was kept ready: here again, as fresh as the first time. */
  function figureAgain(c, realm) {
    const r = kept.get(c.persona); if (!r || r.realm !== realm || r.own.live.state !== 'in' || !r.own.live.figure) { letGo(c.persona); return null; }
    kept.delete(c.persona); const b = c.body = figureBody(c, r.own.live, realm, r.own, true); b.hold(false); { const f = r.own.live.figure; f.state.greeted = false; f.setFade(1); f.object.userData.noAO = false; }
    b.hide(false); place(c, realm); r.own.away(false); solid(c, realm, r.own.live.body); return b;
  }
  async function figureOwn(c, realm) {
    const { moveIn } = await import('./resident.js'); if (c.gen !== c.want || c.realm !== realm) return null;
    const pre = c.pre ? await c.pre : null; c.pre = null; if (c.gen !== c.want || c.realm !== realm) { pre?.release(); return null; }
    const walk = walkOf(realm), h = him(), g = goalFor(c, realm) || h, planner = minding(createWalkPlanner(walk), () => others(c, realm).map(o => ({ x: o.x, z: o.z, r: 0.42 })), him);
    return new Promise((done) => {
      const own = moveIn({ ctx, pre, persona: c.persona, name: c.band ? c.name : '', walk, light: 0.55, planner, half: { scene: realm.scene, interactables: realm.interactables, pois: realm.pois },
        spots: { beside: { at: [g.x, g.z], y: g.y, look: [h.x, h.z], pose: 'stand', home: true, title: 'beside you', why: 'you asked her to come' } },
        opened: () => !document.body.classList.contains('veiled'), enter: () => { c.body = figureBody(c, own.live, realm, own); place(c, realm); } });
      c.loading = { update: (t, dt) => { own.update(t, dt, engine.camera); if (own.live.state === 'in' && c.body) { c.loading = null; solid(c, realm, own.live.body); done(c.body); } else if (own.live.state === 'failed' || own.live.state === 'gone') { c.loading = null; own.dispose(); c.body = null; done(null); } },
        dispose: () => { own.dispose(); done(null); } };
    });
  }

  /** A form of light: it glides along the way, eased, upright, and bows its head a little when it has come. */
  async function formBody(c, realm) {
    const f = await makeForm(ctx, { name: c.name, color: c.color, portrait: await portraitOf(c.persona), form }); if (c.gen !== c.want || c.realm !== realm) { f.dispose(); return null; }
    // its programs are linked before it is shown (nothing half done is seen)
    f.object.position.set(0, -50, 0); f.set({ k: 0 }); realm.scene.add(f.object);
    try { await engine.renderer.compileAsync(f.object, engine.camera, realm.scene); } catch (e) { /* on its first draw, then */ }
    if (c.gen !== c.want || c.realm !== realm) { f.dispose(); return null; }
    const walk = walkOf(realm), planner = createWalkPlanner(walk), ground = walkGround(walk), S = { x: 0, z: 0, y: 0, yaw: 0, v: 0, path: null, seg: 0, turn: null, bow: 0, k: 0 };
    planner.heed(() => S.y); const avoid = minding(planner, () => others(c, realm).map(o => ({ x: o.x, z: o.z, r: 0.42 })), him);
    const avatar = { persona: c.persona, speaking: false, level: 0, setSpeaking(b) { avatar.speaking = !!b; }, setLevel(l) { avatar.level = clamp(Number(l) || 0, 0, 1); } };
    const body = { type: 'circle', x: 0, z: 0, y: 0, r: 0.36, person: true }, focus = { pos: [0, 0, 0], look: [0, 0, 0], fov: 55 };
    const act = () => { try { ctx.chat?.open?.(c.persona); } catch (e) { /* no talk here */ } }, interact = { kind: 'persona', id: c.persona, title: c.name, sub: 'a form of light · speak', focus, act, data: { persona: c.persona } };
    const proxy = hitProxy(interact, { w: 0.9, h: 2.1, d: 0.9, pos: [0, 1, 0] }), label = ctx.labels.add({ pos: [0, 2.2, 0], text: c.name, sub: 'a form of light', kind: 'name', far: 26, priority: 3 }), poi = { id: 'speak-' + c.persona, title: 'Speak with ' + c.name, kind: 'persona', pos: [0, 0], focus };
    const { interactables, pois } = realm; realm.scene.add(proxy); interactables.push(proxy); pois.push(poi); walk.movers.push(body); if (!realm.walk) { realm.colliders.push(body); c.solid = body; }
    let wish = 0, talk = 0, hidden = false, seen = [1e9, 0, 0], stood = 0, tried = 0; const letBy = letsBy(nav, body, body.r);
    const left = () => { if (!S.path) return 0; let s = 0, x = S.x, z = S.z; for (let i = S.seg; i < S.path.length; i++) { s += Math.hypot(S.path[i][0] - x, S.path[i][1] - z); x = S.path[i][0]; z = S.path[i][1]; } return s; };
    /** Two under way in a narrow passage: whoever would come too near the other stops, then goes round, first with room to spare, then
     *  with their silks almost touching; the later one lets the earlier one try first.  true: this step is not taken. */
    function yields(x, z, dt) {
      const list = [...company.values()], me = list.indexOf(c), room = stood > 6 ? 0.46 : stood > 2.6 ? 0.64 : 0.85; let who = null;
      for (const o of list) { if (o === c || !o.body || o.realm !== realm || o.body.fade < 0.02) continue; const p = o.body.at(), now = Math.hypot(S.x - p.x, S.z - p.z), next = Math.hypot(x - p.x, z - p.z); if (Math.abs(p.y - S.y) < 1.4 && next < room && next < now) who = o; }
      if (!who) { if (S.v > 0.3) stood = Math.max(0, stood - dt); return false; }
      stood += dt; tried -= dt; if (stood > 14) return false;               // (nobody stands for ever)
      if (stood > (list.indexOf(who) < me ? 1.3 : 0.4) && tried <= 0 && S.path) {
        tried = 0.7; const to = S.path[S.path.length - 1], h = him(), r = stood > 6 ? 0.02 : stood > 2.6 ? 0.2 : 0.42, way = planner.plan([S.x, S.z], [to[0], to[1], S.toY ?? S.y], { avoid: others(c, realm).filter(o => Math.hypot(o.x - to[0], o.z - to[1]) > r + 0.5).map(o => ({ x: o.x, z: o.z, r })).concat([{ x: h.x, z: h.z, r: 0.6 }]) });
        if (way && way.length > 1) { S.path = way; S.seg = 1; }
      }
      return true;
    }
    return {
      kind: 'light', form: f.form, avatar, planner: avoid, at: () => S, get yaw() { return S.yaw; }, moving: () => !!S.path, get fade() { return S.k; },
      go(p, look, o = {}) {
        S.halt = false; S.face = o.view ? o.yaw : null; S.stopped = null;
        if (engine.tier.name === 'still') { this.set(p, Math.atan2(look.x - p.x, look.z - p.z)); return true; }
        const h = him(), clear = Math.max(0.6, Math.min(1.1, Math.hypot(p.x - h.x, p.z - h.z) - 0.6)), way = avoid.plan([S.x, S.z], [p.x, p.z, p.y], { avoid: [{ x: h.x, z: h.z, r: clear }] }) || avoid.plan([S.x, S.z], [p.x, p.z, p.y]);
        if (!way || way.length < 2) return false; S.path = way; S.seg = 1; S.turn = null; S.look = look; S.toY = p.y; stood = tried = 0; return true;
      },
      set(p, yaw) { S.x = p.x; S.z = p.z; S.y = p.y; S.yaw = yaw; S.v = 0; S.path = null; engine.poke(); },
      rest() { S.halt = false; S.face = null; S.stopped = null; }, stand() { S.path = S.stopped = S.face = null; S.halt = false; }, hold() {}, waitsFor: () => (S.path ? null : S.stopped), errand: false, halt(on = true) { S.stopped = null; S.halt = !!on; S.face = null; if (on) { S.path = null; } }, glance() {}, show() {}, hide(on) { hidden = on; }, greet() { S.bow = 1.6; }, setFade(k) { wish = k; },
      update(t, dt) {
        if (engine.tier.name === 'still') S.k = wish; else S.k += clamp(wish - S.k, -dt / FADE, dt / FADE);
        const h = him();
        if (S.path) {
          const q = S.path[S.seg], L = left(), d = Math.hypot(q[0] - S.x, q[1] - S.z), to = Math.atan2(q[0] - S.x, q[1] - S.z), off = Math.abs(wrap(to - S.yaw));
          // up to a quick walk, slower into a turn and over the last two metres, never into the one it comes to
          const want = Math.min(1.75, 0.22 + L * 0.72) * clamp(1.25 - off * 0.7, 0.25, 1); S.v += clamp(want - S.v, -2.4 * dt, 1.1 * dt);
          const step = Math.min(S.v * dt, d), nx = d > 1e-4 ? S.x + (q[0] - S.x) / d * step : S.x, nz = d > 1e-4 ? S.z + (q[1] - S.z) / d * step : S.z;
          if (Math.hypot(nx - h.x, nz - h.z) < 1.0 && Math.hypot(nx - h.x, nz - h.z) < Math.hypot(S.x - h.x, S.z - h.z)) { S.v = 0; S.stopped = [[S.x, S.z], ...S.path.slice(S.seg)]; S.path = null; }      // (he stands in the way: waitsFor())
          else if (yields(nx, nz, dt)) S.v = 0;
          else { S.x = nx; S.z = nz; if (d > 0.05) S.yaw = wrap(S.yaw + clamp(wrap(to - S.yaw), -2.6 * dt, 2.6 * dt)); if (d - step < 0.06 && ++S.seg >= S.path.length) { S.path = null; S.v = 0; } }
        } else if (S.face != null || Math.hypot(h.x - S.x, h.z - S.z) < 6) { const w = wrap((S.face ?? Math.atan2(h.x - S.x, h.z - S.z)) - S.yaw); if (Math.abs(w) > 0.05) S.yaw = wrap(S.yaw + clamp(w * 2.2, -1.6, 1.6) * dt); }
        const g = ground(S.x, S.z, S.y); if (g !== undefined) S.y += (g - S.y) * (1 - Math.exp(-dt * 9));
        talk += ((avatar.speaking ? 0.35 + 0.65 * avatar.level : 0) - talk) * (1 - Math.exp(-dt * 7)); S.bow = Math.max(0, S.bow - dt);
        const o = f.object, b = Math.sin(Math.PI * clamp((1.6 - S.bow) / 1.6, 0, 1)) * (S.bow > 0 ? 1 : 0);
        o.position.set(S.x, S.y + 0.05 + Math.sin(t * 1.1) * 0.015, S.z); o.rotation.set(b * 0.12 + Math.min(0.07, S.v * 0.035), S.yaw, 0, 'YXZ'); o.visible = S.k > 0.004 && !hidden; o.updateMatrixWorld?.(); f.set({ k: S.k * S.k * (3 - 2 * S.k), talk, t, speed: S.v, greet: b, turn: wrap(Math.atan2(h.x - S.x, h.z - S.z) - S.yaw) });
        body.x = S.x; body.z = S.z; body.y = S.y; letBy(dt);
        if (Math.abs(seen[0] - S.x) + Math.abs(seen[1] - S.y) + Math.abs(seen[2] - S.z) > 0.01 || focus.yaw !== S.yaw) {
          seen = [S.x, S.y, S.z]; focus.yaw = S.yaw; proxy.position.set(S.x, S.y + 1, S.z); proxy.updateMatrix(); proxy.updateMatrixWorld(true); poi.pos[0] = S.x; poi.pos[1] = S.z; label.move([S.x, S.y + 2.12, S.z]);
          const s = Math.sin(S.yaw), q = Math.cos(S.yaw); let d = 2.2; while (d > 1.2 && walk.clear([S.x, S.z, S.y], [S.x + s * d, S.z + q * d]) === undefined) d -= 0.3; focus.pos = [S.x + s * d, S.y + EYE, S.z + q * d]; focus.look = [S.x, S.y + 1.4, S.z];
        }
      },
      dispose() { f.dispose(); label.remove(); realm.scene.remove(proxy); proxy.geometry.dispose(); for (const [l, o] of [[walk.movers, body], [interactables, proxy], [pois, poi]]) { const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); } },
    };
  }
  /** The still of a persona's own face, as the talk panel shows it: { url, face } or null. */
  async function portraitOf(p) {
    try { const v = await ctx.once('voice:' + p, () => ctx.api.voicePersona(p)), k = v && v.kit; if (k && typeof k.base === 'string' && /^\/facekits\//.test(k.base) && k.frames && typeof k.frames.sil === 'string') return { url: k.base + k.frames.sil, face: k.face }; } catch (e) { /* below */ }
    return null;                                              // the monogram
  }

  // ---------------------------------------------------------------- coming
  const CLOSE = { ...RULES, come: [2.7, 7], doorWithin: [2.6, 6.5], mid: 3.6, pass: 1.5 };      // (she came along: she is only a step behind him)
  /** Ready, not yet seen: chosen now, not when he rang, for he may have turned. */
  function place(c, realm) {
    const b = c.body, h = him(), goal = c.goal = down() ? goalFor(c, realm) : null; c.for = h; c.above = !down();
    if (!goal) { c.none = true; b.hide(true); emit(c, 'asked'); return; }                 // (nowhere at all to stand: not shown, and it is said)
    if (c.none) { c.none = false; b.hide(false); }
    // come along with him: she stands there already, if he has not seen the spot yet; else from just beside his picture
    if (c.along && engine.tier.name !== 'still' && ((typeof document !== 'undefined' && document.body.classList.contains('veiled')) || !inSight(realm, goal))) { b.set(goal, Math.atan2(h.x - goal.x, h.z - goal.z)); c.came = { kind: 'along', seen: false, x: goal.x, z: goal.z, y: goal.y }; c.wait = 0.05; return; }
    const e = engine.tier.name === 'still' ? null : wayIn(c, realm, goal, c.along ? CLOSE : RULES);
    if (e) { const q = e.path[0]; b.set(e, Math.atan2(q[0] - e.x, q[1] - e.z)); c.came = { kind: e.kind, seen: e.seen, x: e.x, z: e.z, y: e.y }; if (e.seen) gold(c, realm).at(e); }
    else { b.set(goal, Math.atan2(h.x - goal.x, h.z - goal.z)); c.came = { kind: 'beside', seen: true, x: goal.x, z: goal.z, y: goal.y }; if (engine.tier.name !== 'still') gold(c, realm).at(goal); }
    c.wait = 0.25;
  }
  // (only a persona the server names as having a figure: ?figure=live on this machine says nothing about the others)
  // (band: also who has one home and is not called from there: in a talk of several they go with him.  The server names those to the owner alone)
  async function figureOf(p, band = false) { try { const m = await ctx.once('meta', () => ctx.api.x.meta()); if (band && m && m.homes && m.homes[p]) return demoSwitch('figure', ctx.query) !== 'off'; if (!(m && m.figures && m.figures[p])) return false; } catch (e) { return false; } return meetsFigure(ctx, p); }
  async function bring(c, realm) {
    const gen = c.gen = ++c.want; c.realm = realm; c.state = 'asked'; c.since = clock; c.goal = null; c.none = false; c.lost = 0; c.off = 0; c.tries = 0; c.grace = c.owed = 0;
    const alive = () => c.gen === gen && c.want === gen && company.get(c.persona) === c;
    try {
      c.folk = c.invited && realm.person ? realm.person(c.persona) : null; const has = !!c.folk || await figureOf(c.persona, c.band); if (!alive()) return;      // (folk: one of several who live here)
      const lives = !!c.folk || has && (realm.id === 'sanctum:' + c.persona || realm.lives === c.persona || (realm.avatar && realm.avatar.persona === c.persona));
      if (lives) {                                                          // she lives here: she is called, no second one is made
        c.waiting = () => { const l = c.folk ? c.folk.live : realm.living; if (l && l.state === 'in' && l.figure && (c.after || l.figure.fade >= 1)) return 'in'; return l && l.state === 'failed' ? 'failed' : null; };
        const got = await new Promise(r => { c.answer = r; }); c.waiting = c.answer = null; if (!alive()) return;
        if (got === 'in') { const b = c.body = figureBody(c, c.folk ? c.folk.live : realm.living, realm, null), p = b.at(), h = him(); c.home = true;
          // she came with him, and nothing of her has been seen here yet: she comes in where he is, not at her own place across the hall
          if (c.after && realm.living.figure.fade < 0.2) { place(c, realm); if (c.task) c.state = 'coming'; return; } if (c.task) { c.came = { kind: 'home', seen: true, x: p.x, z: p.z, y: p.y }; c.goal = goalFor(c, realm); c.for = h; c.state = 'coming'; return; }
          c.goal = wellHere(c, realm, p, h) ? { x: p.x, z: p.z, y: p.y } : goalNear(c, realm); c.for = h;
          if (!c.goal) { c.came = { kind: 'home', seen: true, x: p.x, z: p.z, y: p.y }; c.goal = { x: p.x, z: p.z, y: p.y, waits: true }; c.wait = 0.05; return; }
          // a long way through her own house: she comes out of the door he looks at, and he need not wait for the rest of it
          const e = engine.tier.name !== 'still' && dist(p, h) > LOOK.longWay && (dist(p, h) > LOOK.far || !inSight(realm, p)) ? nearerOnWay({ walk: walkOf(realm), from: p, goal: c.goal, him: h, eye: eye(), sight: walls(realm), others: others(c, realm) }) : null;
          if (e) { const q = e.path[0]; b.set(e, Math.atan2(q[0] - e.x, q[1] - e.z)); c.came = { kind: 'door', seen: false, x: e.x, z: e.z, y: e.y }; c.wait = 0.25; return; }
          if ((dist(p, h) > LOOK.lost || Math.abs(p.y - h.y) > 2.5 || c.after) && !inSight(realm, p)) place(c, realm); else c.came = { kind: 'home', seen: true, x: p.x, z: p.z, y: p.y }; c.wait = 0.05; return; }
      } else if (has) { c.lively = true; if (figureAgain(c, realm)) return; const b = await figureOwn(c, realm); if (!alive()) return; if (b) return; }
      if (c.invited) { c.failed = true; return; }
      // nobody's figure (or it could not be made ready): the form of light
      const b = await formBody(c, realm); if (!b) return; if (!alive()) { b.dispose(); return; }
      c.body = b; place(c, realm); b.setFade(1);
    } catch (e) { console.warn('summon: ' + c.persona + ' could not come:', e && e.message); if (alive()) { c.failed = true; } }
  }
  function off(c) {
    c.want++; c.answer?.('left'); c.loading?.dispose(); c.loading = null; try { c.body?.dispose(); } catch (e) { console.error(e); } c.body = null; c.gold?.dispose();
    c.pre?.then?.(pre => pre?.release()); c.pre = null; unsolid(c);
  }
  function gone(c) { if (keepReady(c)) c.body = null; off(c); company.delete(c.persona); emit(c, 'gone'); engine.poke(); }

  // ---------------------------------------------------------------- each frame: small decisions, a few a second
  function think(c, realm) {
    const b = c.body; if (!b || c.task) return; const h = him(), p = b.at(), d = Math.hypot(p.x - h.x, p.z - h.z), tier = engine.tier.name;
    if (c.none) { if (clock - (c.asked || 0) > LOOK.retry) { c.asked = clock; const g = goalFor(c, realm); if (g) place(c, realm); } return; }
    // (in the middle of a turn or a stride she cannot take another way: she is asked again a moment later, and does not walk to the old place first)
    const go = (goal, now = false) => { c.goal = goal; c.for = h; c.gone = clock; const ok = b.go(goal, h, now ? { now } : {}); c.owed = !ok && b.moving() ? (c.owed || 0) + 1 : 0; return ok; };
    if (c.called && c.state !== 'asked') looksRound(c, realm, h, p);
    // her own words sent her to a spot here: she goes there and stays there, until he walks on
    if (b.errand) { c.sent = h; c.off = 0; return; } if (c.sent) { if (dist(c.sent, h) < 2.5) { c.goal = { x: p.x, z: p.z, y: p.y }; c.for = h; c.off = 0; if (c.state === 'coming' && !b.moving()) { b.rest(); c.been = c.met = true; emit(c, 'here'); } return; } c.sent = null; }
    // (how long he has stood still, looking the same way)
    if (c.was && Math.hypot(c.was.x - h.x, c.was.z - h.z) < 0.12 && Math.abs(wrap(c.was.yaw - h.yaw)) < 0.05) c.calm = (c.calm || 0) + LOOK.every; else { c.calm = 0; c.was = h; c.betters = 0; }
    if (c.state === 'asked') { if (c.wait > 0) return; b.setFade(1); emit(c, 'coming'); go(c.goal); return; }
    if (c.state === 'coming') {
      const g = c.goal, near = Math.hypot(p.x - g.x, p.z - g.z), off = Math.abs(wrap(h.yaw - c.for.yaw)), turned = (off > LOOK.turned && near > 3.5) || (off > 0.5 && near > 1 && c.calm >= LOOK.every), close = c.calm >= LOOK.every && dist(g, h) < 1.65;      // (close: he has come to stand where she was to stand)
      if (!b.moving() && near < (b.arrived ? 0.95 : 0.45) && Math.abs(p.y - g.y) < 0.8) { b.rest(); const first = !c.been && (!c.met || c.anew); c.been = c.met = true; c.anew = false; c.off = c.tries = 0; c.asked = clock; emit(c, g.waits ? 'waits' : 'here'); if (first) { if (greets(c, realm)) b.greet(); else { c.unseen = true; b.hold(true); } } return; }
      // he has turned and watches her come, and the place chosen before is out of his picture: she stops before him where he sees her, and does not walk on past him
      if (b.moving() && !c.led && !c.invited && c.calm >= LOOK.every && d < 3.1 && offHis(c, h, g) > 4 && wellHere(c, realm, p, h) && !atDoor(doorsHere(realm, h), p.x, p.z, p.y)) { c.goal = { x: p.x, z: p.z, y: p.y }; c.for = h; c.gone = clock; c.owed = c.tries = 0; b.stand(); return; }
      if (c.owed) { const n = goalNear(c, realm); if (n) go(n, c.owed > 1); }
      else if ((Math.hypot(h.x - c.for.x, h.z - c.for.z) > LOOK.moved || turned || close) && clock - c.gone > 0.8) { const n = goalNear(c, realm); if (n && Math.hypot(n.x - g.x, n.z - g.z) > (close ? 0.4 : 0.8)) { if (!go(n) && !b.moving()) c.tries++; } else c.for = h; }
      else if (!b.moving() && clock - c.gone > 1.4) {
        // (on a stair, where she stops a step short of it: near him and in his picture is good enough, and she does not go up and down for it)
        if (c.tries > 0 && d > 1.3 && d < 3.6 && Math.abs(p.y - h.y) < 1.2 && offHis(c, h, p) < 4) { c.tries = 0; c.goal = { x: p.x, z: p.z, y: p.y }; c.for = h; b.rest(); c.been = c.met = true; c.asked = clock; emit(c, 'here'); }
        else if (c.tries++ < 4) { const n = goalNear(c, realm); if (n) go(n); }
        else { c.tries = 0; c.goal = { x: p.x, z: p.z, y: p.y, waits: true }; b.rest(); c.been = c.met = true; c.asked = clock; emit(c, 'waits'); }
      }
    } else if (c.state === 'here' || c.state === 'waits') {
      if (c.unseen && greets(c, realm)) { c.unseen = false; b.hold(false); b.greet(); }                 // (kept until he looks at them)
      const away = Math.max(LOOK.away, c.invited ? 6.5 : 0, c.goal && !c.goal.waits && c.for ? Math.hypot(c.goal.x - c.for.x, c.goal.z - c.for.z) + 1 : 0);      // (where the room is narrow she stands further off, in his picture)
      c.off = !c.stays && (d > away || Math.abs(p.y - h.y) > LOOK.rise) ? c.off + LOOK.every : 0;
      const again = !c.stays && c.state === 'waits' && clock - c.asked > LOOK.retry;
      if (c.off > LOOK.patience || again) { c.asked = clock; const n = goalNear(c, realm); if (n && (!again || !n.waits || c.off > LOOK.patience) && Math.hypot(n.x - p.x, n.z - p.z) > 0.5) { c.off = 0; if (go(n)) emit(c, 'coming'); } }
      // he has stopped, and she is at the edge of his picture or behind him: a few steps, and he sees her
      else if (!c.stays && (c.follow || c.talk || c.band) && c.calm > LOOK.calm && clock - c.asked > LOOK.again && !(c.betters > 1) && !nav.focused && nav.mode === 'pilgrim' && !b.moving() && tier !== 'still') {
        if (offHis(c, h, p) > 4) { c.asked = clock; const n = goalNear(c, realm); if (n && !n.waits && offHis(c, h, n) < 3 && Math.hypot(n.x - p.x, n.z - p.z) > 0.6 && go(n)) { c.betters = (c.betters || 0) + 1; emit(c, 'coming'); } }      // (with the talk open: beside its leaf, not behind it)
      }
    }
    // far behind and out of his sight: set down again near him, unseen; never before his eyes.  Whoever goes with him is nearer sooner (he walks five metres a second, she one): a few steps behind him,
    // on the way he came by, as soon as he stands.  She has time to walk from there before she counts as lost again, unless he has gone on
    if (c.state === 'coming' && b.fade >= 1) {
      const with_ = c.follow || c.talk || c.led || c.band, stands = c.calm >= LOOK.every, far = !with_ ? LOOK.lost : stands ? LOOK.behind : LOOK.ahead, time = !c.grace || clock > c.grace || Math.hypot(h.x - c.setFor.x, h.z - c.setFor.z) > 4;
      const lost = time && (d > far || Math.abs(p.y - h.y) > 3 || (!b.moving() && c.tries > 2 && d > 6)); c.lost = lost && !inSight(realm, p) ? c.lost + LOOK.every : 0;
      if (c.lost > (!with_ ? LOOK.lostS : stands ? 0 : 0.8)) { c.lost = -1.2; const e = behindHim(c, realm, h, with_, d); if (e) { c.lost = c.tries = 0; const q = e.path[0]; b.set(e, Math.atan2(q[0] - e.x, q[1] - e.z)); c.wait = 0.3; c.goal = e.goal; c.for = c.setFor = h; c.gone = clock; c.owed = 0; c.grace = clock + e.length / 0.7 + 6; c.state = 'asked'; } }
    }
    if (tier === 'still') engine.poke();
  }
  /** Where she is set down unseen, near him, and where she goes from there: { x, z, y, goal, path, length }; null: she walks. */
  function behindHim(c, realm, h, with_, d) {
    const g = goalFor(c, realm), rules = (c.rules && c.rules()) || RULES, o = { walk: walkOf(realm), him: h, eye: eye(), sight: walls(realm), doors: doorsHere(realm, h), others: others(c, realm) }; if (!g) return null;
    if (with_) { const e = g.waits ? null : wayIn(c, realm, g, { ...CLOSE, way: 9 }); if (e && !e.seen && !e.squeeze && e.length < 7.5) return { ...e, goal: g }; const f = comesAfter({ ...o, trail, spot: g, rules }); if (f) return f; }
    const e = wayIn(c, realm, g); return e && !e.seen && e.length < d + 4 ? { ...e, goal: g } : null;
  }
  /** He rang, and has neither moved nor turned since: where there is room for them only at his side or behind him, his view turns to them once, gently, as they come up to him, and keeps to them until
   *  they stand.  Whatever he does himself ends it; asked for less motion, it stays as it is, and the line says on which side they are. */
  function looksRound(c, realm, h, p) {
    const q = c.called; if (quiet() || nav.mode !== 'pilgrim' || nav.focused || nav.carried || ctx.chat?.isOpen || clock - q.t > 120 || Math.hypot(h.x - q.x, h.z - q.z) > 0.4 || Math.abs(wrap(h.yaw - q.yaw)) > 0.2) { c.called = null; return; }
    const stands = c.state === 'here' || c.state === 'waits', g = stands ? p : c.goal || p; if (!stands && !(dist(p, g) < 2.6 && dist(p, h) < 5)) return; c.called = null; if (offHis(c, h, g) < 4) return;
    const rig = createRig({ walk: walkOf(realm), check: false }), side = Math.sign(wrap(yawTo(h.x, h.z, g.x, g.z) - h.yaw)) || 1; let t = 0, held = 0; rig.begin(h, p);
    const mine = { left() {}, step(dt, s) {
      t += dt; if (s.idle < 0.5 || t > 14 || !c.body || c.state === 'leaving' || ctx.realm !== realm) { nav.carry(null); return null; }
      const b = c.body.at(), v = eye(), a = yawTo(s.x, s.z, b.x, b.z) - side * Math.min(0.3, v.half * 0.4), d = Math.max(1, dist(b, s)), o = rig.step(dt, { ...s, idle: undefined }, { ...b, v: 0 }, { halt: true, look: [s.x - Math.sin(a) * d, b.y + 1.42, s.z - Math.cos(a) * d], half: v.half, up: v.up });
      held = Math.abs(wrap(o.yaw - a)) < 0.05 && !c.body.moving() ? held + dt : 0; if (held > 0.6) nav.carry(null); return { ...o, x: s.x, z: s.z, y: s.y };
    } }; nav.carry(mine);
  }
  const greets = (c, realm) => { const p = c.body.at(); return seesFace(eye(), walls(realm), p.x, p.y, p.z); };
  function goHome(c, realm) {
    const b = c.body; emit(c, 'leaving'); c.leftAt = clock; c.outs = 0; c.unseen = false; b.hold(true);
    if (engine.tier.name === 'still') { b.setFade(0); c.fading = true; return; }
    if (b.home) { c.set = b.goHome(); c.triedAt = clock; return; }
    setOut(c, realm);
  }
  /** Off to a place out of his sight, at once: under way to him they stop and turn round. In the middle of a step they are asked again a moment later. */
  function setOut(c, realm) {
    const h = him(), b = c.body, e = exit({ walk: walkOf(realm), him: h, goal: b.at(), eye: eye(), sight: walls(realm), doors: doorsHere(realm, h), others: others(c, realm) });
    c.triedAt = clock; c.out = e; c.set = !!e && b.go(e, { x: e.x * 2 - h.x, z: e.z * 2 - h.z }, { now: true });
  }
  function leaving(c, realm, dt) {
    const b = c.body, p = b.at(), t = clock - c.leftAt;
    if (b.home) {                                                           // at home here: only back to her own place
      const g = b.home.pos, far = Math.hypot(p.x - g[0], p.z - g[1]);
      if (far < 0.5 && !b.moving()) { gone(c); return; }
      if (t > 3 && !inSight(realm, p) && !inSight(realm, { x: g[0], y: g[2] ?? p.y, z: g[1] }) && (far > 6 || t > 20)) { const y = walkOf(realm).ground(g[0], g[1], g[2] ?? undefined); b.set({ x: g[0], z: g[1], y: y ?? p.y }, b.home.yaw); gone(c); return; }
      if ((!c.set || !b.moving()) && clock - c.triedAt > (c.set ? 3 : OUT.again)) { c.triedAt = clock; c.set = b.goHome(); }
      if (t > 90) gone(c);
      return;
    }
    if (c.fading) { if (b.fade <= 0.001) gone(c); return; }
    if (t > 0.3 && !inSight(realm, p)) { gone(c); return; }                    // out of his sight: gone
    // not under way (she could not turn just then, or he has turned and sees the place she went to): another way out. A form of light may go
    // out in its own light where he sees it, some way off; she who has a body never does, unless he will not let her out of his sight
    if ((!c.set || !b.moving()) && clock - c.triedAt > OUT.again) {
      if (b.kind === 'light' && (!c.out || c.outs > 0 || (c.set && dist(p, him()) > 4))) { dissolve(c, realm); return; }
      c.outs++; c.triedAt = clock + (c.outs > 3 ? 2 : 0); setOut(c, realm);
    }
    if (t > (b.kind === 'light' ? 25 : OUT.most)) dissolve(c, realm);
  }
  function dissolve(c, realm) { c.fading = true; gold(c, realm).at(c.body.at()); c.body.setFade(0); }

  let due = 0; const trail = [];
  function update(t, dt) {
    const realm = ctx.realm; dt = Math.min(dt, 0.1);
    if (kept.size) { if (!company.size) clock += dt; for (const [k, r] of [...kept]) if (r.realm !== realm || clock > r.till || r.own.live.state !== 'in') letGo(k); }
    if (!company.size || !realm || (realm.place && realm.place.crossing)) return;
    if (realm !== here || realm.scene !== scene) { if (here === realm) leave(realm, true); here = realm; scene = realm.scene; arrive(realm); }
    { const s = nav.state, p = trail[trail.length - 1], m = p ? Math.hypot(s.x - p.x, s.z - p.z) : 0; if (nav.mode !== 'pilgrim' || m > 3) trail.length = 0; else if (!p || m > 0.4) { trail.push({ x: s.x, z: s.z, y: s.foot || 0 }); if (trail.length > 50) trail.shift(); } }      // (the way he came by)
    clock += dt; due -= dt; { const c = ctx.chat?.persona && company.get(ctx.chat.persona); if (c) c.talked = clock; } const now = due <= 0; if (now) due = LOOK.every;
    for (const c of [...company.values()]) {
      if (c.waiting) { const a = c.waiting(); if (a) c.answer?.(a); else if (clock - c.since > 90) c.answer?.('failed'); }
      if (c.failed) { c.failed = false; c.state = 'gone'; off(c); company.delete(c.persona); emit(c, 'gone', { say: `${c.name} could not come just now` }); continue; }
      c.loading?.update(t, dt); if (!company.has(c.persona)) continue;
      if (c.body && !c.loading) { if (c.task && !c.body.errand && c.state !== 'leaving' && c.wait <= 0) c.task(t, dt, realm, c); if (!company.has(c.persona) || !c.body) continue; c.body.update(t, dt); } c.gold?.update(dt); if (c.wait > 0 && c.body && (c.body.kind === 'light' || c.body.live?.state === 'in')) c.wait -= dt;
      if (!down() && c.state !== 'leaving') continue;          // seen from above he is nowhere: they wait
      if (c.state === 'leaving') { if (c.body) leaving(c, realm, dt); else gone(c); } else if (now) think(c, realm);
    }
  }
  /** Before a realm is freed, or a place turns to its other half: nobody of ours stays in it. Who follows comes after him, and so does
   *  whoever he called and has not met yet (he went through a door while they were on their way); the others go home. */
  function leave(realm) {
    letGo();
    for (const c of [...company.values()]) {
      const goes = (c.follow || c.talk || c.led || c.band || !c.met) && c.state !== 'leaving', had = c.lively || (c.body && c.body.kind === 'figure'); off(c); c.realm = null; c.task = null; c.home = c.none = false;
      if (goes) {
        c.state = 'asked'; c.after = true; const at = had && typeof location !== 'undefined' ? location.hash : '';
        // her files are asked for now, under the veil (where she lives the place does that itself)
        if (had && !at.startsWith('#/temple/' + c.persona) && !at.startsWith('#/house/' + c.persona)) c.pre = import('./host.js').then(m => m.prefetchFigure(c.persona, engine.tier.name, engine.renderer, !!ctx.shot)).catch(() => null);
      } else { company.delete(c.persona); emit(c, 'gone'); }
    }
    here = scene = null; sight = sightOf = null; trail.length = 0;
  }
  /** The first frame of a new realm, the veil still dark, and she comes with him: where his spot has no room for her in his picture (a ledge over the valley), he stands a step or two further back, looking the same way. */
  function roomForTwo(realm) {
    if ((nav.mode !== 'pilgrim' && !nav.bound) || nav.focused || nav.carried || ctx.shot) return; const c = [...company.values()].find(c => c.after && c.state !== 'leaving'); if (!c) return;
    const h = him(), s = nav.state, walk = walkOf(realm), doors = doorsHere(realm, h), spot = twoSpots({ walk, him: h, doors, others: others(c, realm), rules: (c.rules && c.rules()) || RULES, eye: viewer(h) });
    const to = spot || h, was = nav.bound ? realm.spawn?.pitch || 0 : s.pitch, g = goalFor(c, realm, to), pitch = Math.min(was, (c.tilt && c.tilt()) || was, g ? pitchFor(viewOf(viewer(to)), to, g) : was);      // (she stands lower: her face in the frame; a phone with the talk open: her face above the sheet)
    if (!(spot && spot.moved) && !(pitch < was - 0.02)) return;
    if (nav.land({ x: to.x, z: to.z, y: to.y, yaw: to.yaw, pitch })) return; nav.place([to.x, to.z], to.yaw, pitch, to.y);
    // (a place that glides him in begins to do so a moment later, toward its own spot: this visit's is the one with room for two)
    const sp = realm.spawn; if (sp && Math.hypot(sp.pos[0] - h.x, sp.pos[1] - h.z) < 0.3) Object.assign(sp, { pos: [to.x, to.z], yaw: to.yaw, pitch });
  }
  function arrive(realm) { try { roomForTwo(realm); } catch (e) { console.warn('summon:', e && e.message); } for (const c of company.values()) if (!c.realm) { c.been = false; c.along = !!c.after; bring(c, realm); emit(c, 'asked'); } }

  // ---------------------------------------------------------------- the verbs
  const nameOf = (rec, p) => rec.display_name || rec.title || capital(p);
  const nearest = () => { const h = him(); let best = null, d = Infinity; for (const c of company.values()) if (c.body && c.state !== 'leaving') { const k = dist(c.body.at(), h); if (k < d) { d = k; best = c; } } return best; };
  const pick = (p) => (p ? company.get(String(p).toLowerCase()) : nearest()) || null;
  /** May they be asked at all?  Only names the door shows this visitor; one answer for hidden and unknown. */
  async function known(p) { if (p === 'commons' || STAYS.has(p) || (ctx.comes && !ctx.comes(p))) return null; const l = await ctx.once('personas', () => ctx.api.personas()).catch(() => []); return (Array.isArray(l) ? l : []).find(x => x && x.persona === p) || null; }
  async function summon(persona, { follow = null, invited = null } = {}) {
    const p = String(persona || '').toLowerCase().trim(), rec = invited ? { display_name: invited.name } : await known(p); if (!rec) return { ok: false, why: 'unknown', say: NOBODY };
    const name = nameOf(rec, p), has = company.get(p);
    if (has && has.state !== 'leaving') { has.rang = true; has.called = { ...him(), t: clock }; has.rangAt = him(); has.stays = false; if (follow !== null) { has.follow = !!follow; emit(has, 'follow'); } if (has.state === 'here' || has.state === 'waits') { has.off = 99; } return { ok: true, state: has.state, already: true, say: has.state === 'here' ? `${name} is with you already` : sayOf(has) }; }
    try { const s = await ctx.once('chatStatus', () => ctx.api.chatStatus()); if (s && s.available && s.available[p] === false) return { ok: false, why: 'away', say: `${name} does not answer just now` }; } catch (e) { /* unknown is not "away" */ }
    if (!ctx.realm) return { ok: false, why: 'crossing', say: 'Not between two places: ask again when you have arrived' };
    if (has && has.state === 'leaving' && has.body) { if (has.body.home) has.fading = false; has.fading = false; has.body.setFade(1); has.goal = goalFor(has, ctx.realm); has.for = him(); if (has.goal) { has.state = 'coming'; has.gone = clock; has.been = false; has.met = has.anew = true; has.body.hold(false); has.body.go(has.goal, has.for, { now: true }); emit(has, 'coming'); return { ok: true, state: 'coming', say: sayOf(has) }; } }
    const sent = makeRoom(!!(invited && invited.band)); if (sent === false) return { ok: false, why: 'full', say: `There is no room for ${name}: send somebody home first` };
    const c = { persona: p, name, color: (rec.palette && rec.palette.primary) || '#e7c97a', follow: !!follow, state: 'asked', want: 0, gen: 0, side: 1, been: false, rang: true, called: { ...him(), t: clock }, rangAt: him(), wait: 0, body: null, realm: null, ...(invited ? { invited: true, band: !!invited.band } : {}) };
    company.set(p, c); if (follow) emit(c, 'follow'); if (!here || here !== ctx.realm) { here = ctx.realm; scene = here.scene; }
    bring(c, here); emit(c, 'asked'); engine.poke();
    return { ok: true, state: 'asked', say: sayOf(c) + (sent ? `. ${sent.name} goes home: two at a time` : '') };
  }
  /** Who goes home when a third is called: not whom he speaks with, nor whom he has spoken with; a form of light before her who came herself;
   *  then whoever has been here longest. */
  const spare = (l) => { const w = (c) => (ctx.chat?.persona === c.persona ? 100 : 0) + (c.talked ? 10 : 0) + (c.lively || c.body?.kind === 'figure' ? 5 : 0); return l.reduce((a, b) => (w(b) < w(a) ? b : a)); };
  /** Room for one more.  Those of a talk of several are never sent home for somebody else.  -> whoever went home for it, null: nobody had to, false: there is none. */
  function makeRoom(band) {
    const on = [...company.values()].filter(c => c.state !== 'leaving'), free = on.filter(c => !c.band), most = BAND[engine.tier.name] || MOST; if (on.length < most && (band || free.length < MOST)) return null;
    if (!free.length) return false; const s = spare(free); dismiss(s.persona); return s;
  }
  const room = p => { const on = [...company.values()].filter(c => c.state !== 'leaving' && c.persona !== p && c.band); return on.length < (BAND[engine.tier.name] || MOST); };
  function dismiss(persona = null) {
    const c = pick(persona) || (persona ? null : [...company.values()].find(x => x.state !== 'leaving')); if (!c || c.state === 'leaving') return { ok: false, why: 'not here', say: 'Nobody is with you' };
    if (c.follow) { c.follow = false; emit(c, 'follow'); } c.talk = c.led = c.band = false; c.task = c.says = null; if (!c.body || c.state === 'asked' || !ctx.realm) { gone(c); return { ok: true, say: `${c.name} stays at home` }; }
    goHome(c, ctx.realm); return { ok: true, say: sayOf(c) };
  }
  function follow(persona, on = true) { const c = pick(persona); if (!c) return { ok: false, why: 'not here', say: 'Nobody is with you' }; c.follow = !!on; emit(c, 'follow'); return { ok: true, say: on ? `${c.name} comes with you through every door` : `${c.name} goes home when you leave this place` }; }

  /** Somebody who is here (or who should be) belongs to his company from now on, without a bell: she who lives where he stands stays where she is until
   *  she is told where to go.  after: she is with him as after a door (the page was loaded anew): there when the veil lifts, and he where there is room for both.  -> the companion */
  function take(persona, { name = null, color = null, follow = null, talk = null, task = null, after = false, invited = false, band = null } = {}) {
    const p = String(persona).toLowerCase(); let c = company.get(p);
    if (c && c.state === 'leaving') { if (c.body) { c.fading = false; c.body.setFade(1); c.body.hold(false); c.state = 'here'; } }
    if (c) { if (follow !== null) c.follow = !!follow; if (talk !== null) c.talk = !!talk; if (band !== null) c.band = !!band; if (task) c.task = task; return c; }
    if (makeRoom(!!band) === false && band) return null;
    c = { persona: p, name: name || capital(p), color: color || '#e7c97a', follow: !!follow, talk: !!talk, band: !!band, task, state: 'asked', want: 0, gen: 0, side: 1, been: false, met: true, along: true, after, wait: 0, body: null, realm: null, ...(invited ? { invited: true } : {}) };
    company.set(p, c); if (ctx.realm && !ctx.realm.place?.crossing) { if (!here || here !== ctx.realm) { here = ctx.realm; scene = here.scene; } if (after && document.body.classList.contains('veiled')) try { roomForTwo(here); } catch (e) { console.warn('summon:', e && e.message); } bring(c, here); }      // (between two places: arrive() brings them)
    engine.poke(); return c;
  }
  /** At home again, unseen: she who lives here is on her own spot, everybody else is simply not here any more. */
  function slip(c) {
    const b = c.body, realm = c.realm; if (!b || !realm) { gone(c); return true; } if (inSight(realm, b.at())) return false;
    if (b.home) { const g = b.home.pos, y = walkOf(realm).ground(g[0], g[1], g[2] ?? undefined) ?? b.at().y; if (inSight(realm, { x: g[0], y, z: g[1] })) return false; b.set({ x: g[0], z: g[1], y }, b.home.yaw); }
    gone(c); return true;
  }

  return {
    take, slip, kit: { him, eye, walkOf, walls, others, goalFor, goalNear, wayIn, inSight, doorsHere, emit, isPerson, stateNow: () => clock },
    summon, dismiss, follow, update, leave, known, letGo, room,
    stateOf: (p) => company.get(p)?.state || null,
    list: () => [...company.values()].map(c => ({ persona: c.persona, name: c.name, color: c.color, state: c.state, say: sayOf(c), follow: !!c.follow, talk: !!c.talk, led: !!c.led, band: !!c.band, form: c.body ? (c.body.kind === 'figure' ? 'figure' : c.body.form) : null, came: c.came || null, goal: c.goal || null, at: c.body ? (({ x, z, y }) => ({ x, z, y, yaw: c.body.yaw }))(c.body.at()) : null })),
    nearest: () => { const c = nearest(); return c && dist(c.body.at(), him()) < 7 && c.state !== 'asked' ? c.persona : null; },
    avatarOf: (p) => { const c = p && company.get(p); return c && c.body ? c.body.avatar || null : null; },
    portraitOf,
    get form() { return form; }, setForm(f) { if (!FORMS.includes(f)) return form; form = f; try { localStorage.setItem(KEY, f); } catch (e) { /* for this visit */ } return form; },
    on(type, fn) { if (!ears.has(type)) ears.set(type, new Set()); ears.get(type).add(fn); return () => ears.get(type).delete(fn); },
    /** For the tests: the one who was called, with everything. */
    _of: (p) => company.get(p) || null, _rules: RULES, _kept: kept,
  };
}
