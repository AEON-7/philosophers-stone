// A PLACE as the router knows it (the Realm contract of docs/ARCHITECTURE.md), made from what a builder writes: one half or
// several.  A half is one scene with its own sky, fog, lights and shadows; when a place has an outside and an inside they are two
// halves, and walking through the door between them is a short veil (a third of a second to dark), never a change of light in a
// scene that is on view.  The second half is built when it is first entered and then kept until the visitor leaves the place, so that
// going back is quick.  docs/PLACES.md tells a builder all he needs; this file is the machinery behind it.
import { THREE, disposeTree } from '../../core/engine.js';
import { fogSunUniform } from '../../core/glsl.js';
import { hitProxy } from '../place.js';
import { buildScope } from '../builder.js';
import { ownedBy } from './own.js';
import { EYE } from './walk.js';
import { useOf, poseOf, upOf, taken, gettingUp, WORDS, VERBS } from './use.js';
import { placeById, mayOpen, scopeOf } from './index.js';
import { meetsFigure } from '../../core/local.js';
import { mouthOf, share } from '../../core/doors.js';

export const HOME = '#/hall';
const DARK = 0.32, LIGHT = 0.5, ARM = 1.2;
const yawPitch = (from, at) => { const dx = at[0] - from[0], dy = at[1] - from[1], dz = at[2] - from[2]; return [Math.atan2(-dx, -dz), Math.max(-1.35, Math.min(1.35, Math.atan2(dy, Math.hypot(dx, dz))))]; };

/** def: { id, build(engine, kit) } for a place of one half, or { id, first, halves: { court: { title, build }, hall: { title, build } } }.
 *  lives: { persona, spots: { <half>: spots }, light: { <half>: 0..1 } }: who lives here as a living figure, and where she stands (docs/PLACES.md, "Who lives here");
 *  she is there for whoever may meet her (core/local.js), and for nobody else is anything of hers asked for.  Several live here: a list of the same rows; they come in one after the other: whoever has a voice first (at most one: she or he is `realm.living`, who can be called, spoken with and walked with), then whoever stands nearest to the visitor.
 *  others(add, speaks): calls add(rows) for more of them, of whom the page's own code says nothing (homes.js).  Nobody waits for them, and they come in after those of `lives`.  They have no voice until speaks(id) says so:
 *  then one can speak with them where they stand (realm.person(id)), and still `realm.living` is somebody else: they are not called and do not come along.
 *  comes: { <place>: <half> }: whoever comes from that neighbour, by the plain address, is let in at this half (its door is there), not at the first.
 *  moved: { <stop or view>: <half> }: names that once belonged to the first half and still open by their old, short address.
 *  keep: how many halves stay built at once (the one longest left is freed first, never the first half); without it all of them, as ever.
 *  vessel: something in which one travels from half to half (places/thoth/vessel.js): it says what can be touched, where one stands on arriving, and is told of every frame.
 *  build returns the half (docs/PLACES.md, "What a half returns").  kit: { ctx, tier, q (0 low, 1 medium, 2 high), half, from }. */
export async function createPlace(ctx, params, def) {
  const { engine, nav, labels, hud } = ctx, me = placeById(def.id), halves = def.halves || { main: { build: def.build } }, names = Object.keys(halves), first = def.first || names[0], home = me.route;
  const V = def.vessel || null, touch = h => (V ? V.touchable(h) : h.interactables), used = [];
  const built = {}, addr = (half, more = '') => home + (half === first && !more ? '' : half === first ? '/' + more : '/' + half + (more ? '/' + more : ''));
  let name = '', active = null, crossing = false, wanted = null, gone = false, arm = 0;
  const rows = [].concat(def.lives || []); let here = [], coming = [], folk = [], her = null, resident = null;      // here: the rows this visitor meets; folk: who is in this half, `her` the first of them
  const figure = rows.length ? Promise.all(rows.map(r => meetsFigure(ctx, r.persona))).then(yes => { here = rows.filter((r, i) => yes[i]); return here.length && !gone ? import('../../figure/resident.js') : null; }).catch(e => { console.info('figure: not here (' + (e && e.message || e) + ')'); return null; }) : null;
  figure?.then(m => { if (m && !gone) { resident = m; if (active && active.settled && !crossing && !her) moveIn(); } });
  def.others?.(async more => { try { await figure; if (gone) return; resident ||= await import('../../figure/resident.js'); more = more.filter(r => r.silent && !here.some(h => h.persona === r.persona)); if (!more.length || gone) return; here = here.concat(more); if (!active || !active.settled || crossing) return; if (folk.length) coming.push(...more.filter(r => r.spots[name])); else moveIn(); } catch (e) { console.info('figure: nobody else is here (' + (e && e.message || e) + ')'); } }, p => { if (gone) return false; folk.find(f => f.persona === p)?.speak?.(); return true; });
  const part = () => { for (const p of folk) p.dispose(); folk = []; coming = []; her = null; };
  /** She is in the half the visitor is in, and in no other. */
  function moveIn() { part(); if (resident && !gone) { coming = here.filter(r => r.spots[name]); comeIn(); } }
  function comeIn() {
    const s = nav.state, off = r => { const h = Object.values(r.spots[name]).find(p => p.home); return h ? Math.hypot(h.at[0] - s.x, h.at[1] - s.z) : 1e9; }, r = coming.sort((a, b) => !!a.silent - !!b.silent || off(a) - off(b)).shift(); if (!r) return;
    folk.push(resident.moveIn({ ctx, persona: r.persona, silent: r.silent || null, own: !!r.own, half: active, spots: r.spots[name], light: (r.light && r.light[name]) || 0, walk: active.walk, opened: () => !crossing && (typeof document === 'undefined' || !document.body.classList.contains('veiled')) })); her = folk[0];
  }

  // "hall/lectern" -> the half and the rest; "lectern" -> the first half
  const split = sub => { const [a, ...rest] = String(sub || '').split('/'); return names.includes(a) ? [a, rest.join('/')] : [def.moved?.[a] || first, sub || '']; };
  const say = (h, msg) => { throw new Error(`places/${def.id}${names.length > 1 ? ' (' + h + ')' : ''}: ${msg}`); };
  const spot = (h, half, s, what) => {
    const y = half.walk.ground(s.at[0], s.at[1], s.at[2]); if (y === undefined || !half.walk.stand(s.at[0], s.at[1], y)) say(h, `nobody can stand at the ${what} (${s.at})`);
    const [yaw, pitch] = s.look ? yawPitch([s.at[0], y + EYE, s.at[1]], s.look) : [s.yaw || 0, s.pitch || 0]; return { pos: [s.at[0], s.at[1]], y, yaw, pitch };
  };

  async function raise(h) {
    const things = new Set(), t0 = performance.now(); ownedBy(engine, ctx, things); let raw;
    try { raw = await halves[h].build(engine, { ctx, tier: engine.tier, q: engine.tier.detail, half: h, from: params.from }); }
    catch (e) { for (const x of things) x.dispose(); throw e; }
    const half = { name: h, things, title: halves[h].title, look: {}, occluders: [], stops: [], furniture: [], doors: [], views: {}, ways: {}, parts: [], arrivals: {}, ...raw, scene: raw.scene || raw.stage?.scene, buildMs: Math.round(performance.now() - t0) };
    if (!half.scene || !half.walk || !half.spawn) say(h, 'a half returns at least { stage or scene, walk, spawn }');
    half.interactables = []; half.pois = []; half.triggers = []; half.tags = [];
    const group = new THREE.Group(); group.name = 'touch'; half.scene.add(group);
    const hit = (it, size, at, turn = 0, tilt = 0) => { const p = hitProxy(it, { w: size[0], h: size[1], d: size[2], pos: [at[0], at[1], at[2]] }); p.rotation.y = turn; p.rotation.z = tilt; p.updateMatrixWorld(true); group.add(p); half.interactables.push(p); };
    for (const s of half.stops) {
      if (!s.id || !s.title || !s.focus) say(h, `a stop needs id, title and focus (${s.id || s.title})`);
      const focus = poseOf(s, half.walk);                                                             // a seat, a bed or a rail: use.js says where the eye rests
      const it = { kind: s.kind || 'place', id: s.id, title: s.title, sub: s.sub || WORDS[useOf(s)] || '', ...(useOf(s) ? { use: useOf(s), verb: VERBS[useOf(s)] } : {}), focus, data: s.note ? { ...(s.data || {}), note: s.note } : s.data || {}, ...(s.act ? { act: s.act } : {}), ...(s.open ? { open: s.open } : {}) };
      if (s.now) for (const k of ['title', 'verb', 'note']) Object.defineProperty(k === 'note' ? it.data : it, k, { get: () => s.now()[k] ?? s[k], enumerable: true });      // a thing that turns says what it is now
      s.pose = focus; const at = s.at || focus.look; hit(it, s.size || [1.6, 1.6, 1.6], at, s.turn, s.tilt); if (s.listed !== false) half.pois.push({ id: s.id, get title() { return it.title; }, kind: it.kind, pos: [at[0], at[2]], focus });      // a thing may take another name while one is here (a desk: who sits there)
      if (s.label !== false) half.tags.push({ pos: [at[0], at[1] + (s.lift ?? (s.size ? s.size[1] / 2 + 0.3 : 1.1)), at[2]], text: s.title, sub: s.sub || '', kind: 'plaque', far: s.far ?? 22, priority: s.priority ?? 1, of: s.id, now: s.now });
    }
    for (const o of raw.touch || []) { half.scene.add(o); half.interactables.push(o); }                 // boxes that wander: whoever made them moves them (library/vault.js)
    for (const s of half.furniture) {                                                                 // every piece one can use: clicked itself, no label in the air, not in the lists
      if (!s.id || !s.focus || !useOf(s)) say(h, `a piece of furniture needs id, use and focus (${s.id || s.title})`); s.pose = poseOf(s, half.walk);
      const it = { kind: 'place', id: s.id, title: s.title || 'A seat', sub: s.sub || WORDS[useOf(s)], use: useOf(s), verb: VERBS[useOf(s)], data: s.note ? { note: s.note } : {}, get focus() { const o = s.with && taken(s.pose, half.walk.movers) && half.furniture.find(q => q.id === s.with); return o ? o.pose : s.pose; } };      // she sits there already: one sits down beside her
      hit(it, s.size || [0.8, 0.9, 0.8], s.at || s.pose.look, s.turn);
    }
    const uses = [...half.stops, ...half.furniture].filter(useOf); try { for (const s of uses) s.up = upOf(s, half.walk); } catch (e) { say(h, e.message); } gettingUp(half.walk, uses);
    for (const d of half.doors) {
      const to = d.to === HOME ? null : typeof d.to === 'string' ? placeById(d.to) : null, inner = d.to && d.to.half; if (!inner && !to && d.to !== HOME) say(h, `a door leads to HOME, to a place of the register, or to { half }: ${JSON.stringify(d.to)}`);
      if (inner && !names.includes(inner)) say(h, 'no half is called ' + inner);
      d.go = inner ? addr(inner) : to ? to.route : HOME; d.id ||= 'door-' + (inner || to?.id || 'home'); d.title ||= inner ? halves[inner].title || inner : to ? to.title : 'The Hall of Temples'; d.r ||= 1.1;
      const l = Math.hypot(...d.out), ox = d.out[0] / l, oz = d.out[1] / l, y = d.at[1], shut = to && !mayOpen(to, { local: false }), sub = d.sub || (inner ? '' : shut ? 'not open yet' : to ? 'the way to a neighbour' : 'the way back');
      const k = d.stand ?? 3.4, [fx, fz] = d.before || [d.at[0] + ox * k, d.at[2] + oz * k], focus = { pos: [fx, y + EYE, fz], look: [d.at[0], y + 1.9, d.at[2]], fov: 60 }; d.pose = focus;
      const mouth = mouthOf(d.at, d.out, d.r, d.w); half.triggers.push({ x: d.at[0], z: d.at[2], y, r: d.r, go: d.go, in: mouth }); half.pois.push({ id: d.id, title: d.title, kind: 'gate', pos: [d.at[0], d.at[2]], focus, go: d.go });
      const box = { at: [d.at[0], y + (d.h || 3.2) / 2, d.at[2]], size: [d.w || 2.2, d.h || 3.2, d.w || 2.2].map((v, i) => i === 1 ? v : Math.max(0.6, Math.abs(i ? ox : oz) * (d.w || 2.2))) };
      const over = half.stops.filter(s => !s.seat && share(box, { at: s.at || s.focus.look, size: s.size || [1.6, 1.6, 1.6] })).map(s => s.id);      // the house a door belongs to: a click on the door is meant for the door
      hit({ kind: 'gate', id: d.id, title: d.title, sub, focus, go: d.go, data: {}, ...(over.length ? { over } : {}) }, box.size, box.at);
      half.tags.push({ pos: [d.at[0], y + (d.h || 3.2) + 0.7, d.at[2]], text: d.title, sub, kind: 'name', far: d.far ?? 40, priority: 2, of: d.id });
    }
    half.start = spot(h, half, half.spawn, 'spawn'); half.starts = Object.fromEntries(Object.entries(half.arrivals).map(([k, s]) => [k, spot(h, half, s, 'arrival from ' + k)]));
    for (const [k, s] of [['spawn', half.start], ...Object.entries(half.starts)]) for (const t of half.triggers) if (t.in(s.pos[0], s.pos[1], 0.4) && Math.abs(s.y - t.y) < 1.6) say(h, `the ${k} lies in the door to ${t.go}: one would be sent back at once`);
    if (half.overlay) {                                                                              // what the personas hang here (docs/ARCHITECTURE.md, buildScope)
      const o = await buildScope(ctx, scopeOf(me), half.overlay); half.scene.add(o.object); half.walk.parts(o.colliders || []); half.interactables.push(...(o.interactables || [])); half.pois.push(...(o.pois || [])); half.occluders.push(...(o.occluders || [])); half.built = o;
    }
    V?.raised(half); return half;
  }
  const lens = l => { const c = engine.camera, n = l?.near ?? 0.2, f = l?.far ?? 3000; if (c.near !== n || c.far !== f) { c.near = n; c.far = f; c.updateProjectionMatrix(); } };      // a wide land sees further than the plaza
  const rename = t => { const n = t.now && t.now().title; if (n && n !== t.text) { t.text = n; t.label?.set?.(n); } };
  const views = h => Promise.race([Promise.all((h.scene.userData.views || []).map(v => v.load())), new Promise(r => setTimeout(r, 2500))]);
  const useFog = h => { if (h.fog) fogSunUniform.value.set(h.fog); };
  const hang = h => { for (const t of h.tags) { t.label = labels.add(t); rename(t); } labels.setSight(h.occluders.length ? h.occluders : null); };
  async function settle(h) {                                                                         // once, with the scene live and veiled
    lens(h.lens); for (const p of h.parts) p.all?.(); if (h.afterPlace) await h.afterPlace(engine); h.fog = Float32Array.from(fogSunUniform.value); h.auto = engine.renderer.shadowMap.autoUpdate; h.settled = true;
  }
  function free(h) {
    for (const v of h.scene.userData.views || []) v.free();
    ownedBy(engine, ctx, h.things); try { h.built?.dispose?.(); h.dispose?.(); } catch (e) { console.error(e); }
    h.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.uniforms && !m.userData.shared) for (const u of Object.values(m.uniforms)) for (const v of [].concat(u.value)) if (v && v.isTexture && !v.userData.shared) { if (v.renderTarget) v.renderTarget.dispose(); else v.dispose(); } });
    for (const x of h.things) { try { x.dispose(); } catch (e) { /* already freed */ } } h.things.clear();
  }
  const world = h => ({ walk: h.walk, interactables: () => touch(h), oracle: h.oracle || false });
  /** Under the veil, before another half is raised: what has been left longest makes room. */
  function makeRoom(next) {
    if (!def.keep || built[next]) return; const old = used.filter(n => built[n] && n !== name && n !== first && n !== next);
    while (Object.keys(built).length >= def.keep && old.length) { const n = old.shift(), h = built[n]; delete built[n]; V?.freed(n); free(h); ctx.F.forget?.(h.scene); disposeTree(h.scene); }
  }

  async function cross(next, rest) {
    if (crossing) { wanted = [next, rest]; return; }
    crossing = true; const riding = !!V?.away, veil = riding ? V.veil : me.veil; active.leave?.(); const before = active, was = name, route = { name: 'place', place: def.id, key: 'place:' + def.id, sub: next };
    try {
      nav.enable(false); await engine.fadeTo(1, { color: veil, seconds: riding ? V.dark : DARK }); if (gone) return; makeRoom(next);
      const fresh = !built[next]; if (fresh) { hud.veil(true, route); if (riding) V.waiting(); const h = await raise(next); if (gone) { free(h); ctx.F.forget?.(h.scene); disposeTree(h.scene); return; } built[next] = h; await engine.prepare(h.scene); if (gone) return; }      // its shaders are made while the old half still stands: once it is on view every frame would wait for them
      const h = built[next]; ownedBy(engine, ctx, h.things); part(); before.scene.remove(nav.marker); labels.clear(); labels.setSight(null); window.__templeReady = false;
      active = h; name = next; h.scene.add(nav.marker); useFog(h); lens(h.lens); const sm = engine.renderer.shadowMap; if (fresh) { sm.autoUpdate = true; sm.needsUpdate = true; } else { sm.autoUpdate = h.auto; sm.needsUpdate = false; }
      for (const v of before.scene.userData.views || []) v.free(); const seen = views(h);      // the pictures behind the doors (a house may paint them): only those of the half one is in
      engine.setScene(h.scene, h.look); const s = V?.startIn(next, was) || h.starts[was] || h.start; nav.setWorld(world(h)); nav.place(s.pos, s.yaw, s.pitch, s.y); V?.entered(next, h);
      if (!h.settled) await settle(h); await seen; if (gone) return; hang(h); moveIn(); await engine.ready(4); if (her) await engine.quiet(); if (riding) await V.gathered(); if (gone) return; { const i = used.indexOf(next); if (i >= 0) used.splice(i, 1); used.push(next); }
      hud.setRealm(realm, route); hud.veil(false); V?.goesOn(); engine.fadeTo(0, { color: veil, seconds: riding ? V.light : LIGHT }); if (h.title && !ctx.shot) hud.title(h.title, me.title);
    } catch (e) {
      console.error(e); if (gone) return; hud.veil(false); hud.toast('That part could not be raised: ' + (e && e.message ? e.message : e)); engine.fadeTo(0, { seconds: 0.3 }); history.replaceState(null, '', addr(name)); V?.goesOn(true);
    } finally { crossing = false; arm = ARM; if (!gone) nav.enable(true); }
    if (gone) return; if (wanted) { const w = wanted; wanted = null; return enter(...w); } if (rest) show(rest);
  }
  function show(id) {                                                                                // a stop, a view or a named spot of this half, by address
    const i = String(id).replace(/^(view|stop)\//, ''), s = active.stops.find(x => x.id === i) || active.doors.find(x => x.id === i); if (s) { nav.focus(s.pose, active.interactables.map(o => o.userData.interact).find(t => t.id === i) || null); return; }
    const v = active.views[i]; if (v) nav.focus({ ...v, hold: true }, null, 0.8); else active.show?.(i);
  }
  const enter = (h, rest) => (h === name && !crossing ? (rest ? show(rest) : undefined) : cross(h, rest));

  V?.bind({ go: (half, rest) => { history.replaceState(null, '', addr(half, rest)); return enter(half, rest); }, get half() { return name; }, get crossing() { return crossing; }, active: () => active, title: () => me.title, addr });
  const src = String(params.from || '').replace(/^place:/, ''), start = (!params.sub && def.comes?.[src]) || split(params.sub)[0]; if (!params.sub && start !== first) history.replaceState(null, '', addr(start)); active = built[start] = await raise(start); name = start; used.push(start);
  const at0 = active.starts[src] || active.start;
  const realm = {
    // another half than the first has a name of its own, for the title of the page and for whoever arrives there by its address
    id: 'place:' + def.id, get title() { return name !== first && active?.title || me.title; }, get subtitle() { return name !== first && active?.title ? me.title : me.subtitle; }, veil: me.veil, bounds: null, colliders: [], spawn: at0,
    get scene() { return active.scene; }, get look() { return active.look; }, get walk() { return active.walk; }, get interactables() { return active.interactables; }, get occluders() { return active.occluders; },
    get pois() { return active.pois; }, get oracle() { return active.oracle || false; }, get arrival() { return active.arrival; }, get union() { return active.union || null; }, get triggers() { return crossing || arm > 0 || V?.aboard ? [] : active.triggers; }, vessel: V, ...(V ? { touchable: () => touch(active) } : {}),
    async afterPlace() { const seen = views(active); V?.entered(name, active); await settle(active); await seen; hang(active); arm = 0; if (!her) moveIn(); },
    get lives() { const r = rows.find(r => !r.silent); return (r && r.spots[name] && r.persona) || null; },                          // (known before she is here: summon.js never makes a second one.  In a half without a spot of hers she comes along like everybody else)
    get living() { return her ? her.live : null; }, get folk() { return folk.map(p => p.live); }, get avatar() { return her && !her.silent ? her.avatar : null; },     // the living figure who lives here, for whoever meets her (no avatar: nobody to speak with)
    /** Somebody who stands here and can be spoken with, by name: { live, avatar } (figure/resident.js), or null; and all who are in, whether they speak or not. */
    person(p) { const f = folk.find(f => f.persona === p); return f && f.speaks ? f : null; }, get people() { return folk.filter(f => f.live.state === 'in').map(f => f.persona); },
    onRoute(sub) { const w = V?.route(sub, name); if (w === true) return; const [h, rest] = w || split(sub); return enter(h, rest); },
    update(t, dt, camera) {
      if (arm > 0) { arm -= dt; if (arm <= 0 && active.triggers.some(g => g.in(nav.state.x, nav.state.z))) arm = 0.1; }      // still in the doorway: wait until he steps out of it
      if (!active.settled) return; const h = active; if (V) { V.update(t, dt, h); V.begin(); } for (const g of h.tags) if (g.now) rename(g); for (const p of h.parts) p.update(t, dt, camera); h.update ? h.update(t, dt, camera) : h.stage?.update(t, dt, camera); h.built?.update?.(t, dt, camera); V?.end(); for (const p of folk) p.update(t, dt, camera); if (coming.length && /^(in|failed|gone)$/.test(folk[folk.length - 1].live.state)) comeIn();
    },
    dispose() { gone = true; V?.dispose(); part(); lens(null); for (const h of Object.values(built)) { free(h); if (h !== active) { ctx.F.forget?.(h.scene); disposeTree(h.scene); } } ownedBy(engine, ctx, null); },
    /** For the tests, the photographs and the curious (window.__empyrean.realms.current.place). */
    place: {
      id: def.id, near: me.near, halves: names, first, address: addr, get half() { return name; }, get crossing() { return crossing; }, get walk() { return active.walk; }, get ways() { return active.ways; }, get stops() { return active.stops; }, get furniture() { return active.furniture; }, get doors() { return active.doors; }, get views() { return active.views; },
      get spawn() { return active.start; }, get folk() { return folk; }, get buildMs() { return active.buildMs; }, built: () => Object.keys(built), scene: h => built[h]?.scene, free: h => built[h],
    },
  };
  return realm;
}
