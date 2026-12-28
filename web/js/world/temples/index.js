// A TEMPLE OF ITS OWN (docs/TEMPLES.md): raised from a persona's card.  The card names a building, a land, one thing really done there and one done for joy; each of
// them is a module that knows nothing of the others.  What every temple keeps (altar, chapels, dais, dreams, places of talk) is set down by keep.js where the
// building says.  The rotunda (sanctum.js) stays the temple of everybody without a card.
import { THREE } from '../../core/engine.js';
import { gloryTier } from '../../lib/design.js';
import { demoSwitch } from '../../core/local.js';
import { NIGHT_LOOK, lampLight, stillShadows } from '../places/common.js';
import { companion, nearest, shade, threshold, GLINT, SOFT } from './light.js';
import { ownedBy } from '../places/own.js';
import { groundOf, hitProxy, hashStr } from '../place.js';
import { ensureStoneTokens } from '../stones.js';
import { buildThreads, stoneFixture } from '../sanctum.js';
import { apart } from './apart.js';
import { filming } from './film.js';
import { chapelList } from './keep.js';
import { createSounds } from './sounds.js';
import { expect, moveIn, moveOut } from './living.js';

const PLANS = { court: () => import('./plan-court.js'), moon: () => import('./plan-moon.js'), curve: () => import('./plan-curve.js'), crown: () => import('./plan-crown.js') };
const LANDS = { 'olive-hills': () => import('./land-olive.js'), 'desert-moon': () => import('./land-moon.js'), 'far-stars': () => import('./land-stars.js'), 'storm-plateau': () => import('./land-storm.js') };
const REAL = { 'divided-line': () => import('./real-line.js'), moons: () => import('./real-moons.js'), clocks: () => import('./real-clocks.js'), 'lamp-field': () => import('./real-lamps.js') };
const PLAY = { 'true-circle': () => import('./play-circle.js'), 'moon-steps': () => import('./play-steps.js'), 'light-ride': () => import('./play-beam.js'), 'standing-egg': () => import('./play-egg.js') };
const cap = s => String(s || '').replace(/(^|[-_ ])(\w)/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase()).trim(), list = v => (Array.isArray(v) ? v : []);

/** What the house keeps for this persona, in one form, whatever is missing. */
async function gather(ctx, persona) {
  const [temple, world, people] = await Promise.all([ctx.api.temple(persona).catch(() => null), ctx.api.world(persona).catch(() => null), ctx.once('personas', () => ctx.api.personas()).catch(() => []), ensureStoneTokens(ctx)]);
  const rec = list(people).find(p => p.persona === persona) || {}, demo = demoSwitch('demo', ctx.query) === 'stones', tp = demo ? { ...(temple || {}), ...stoneFixture() } : temple || {}, hue = [tp.hue, rec.hue].find(Number.isFinite) ?? (hashStr(persona) % 1000) / 1000;
  let primary = new THREE.Color().setHSL(hue, 0.55, 0.55); const p = (tp.palette || rec.palette || {}).primary; if (/^#[0-9a-f]{6}$/i.test(String(p))) primary = new THREE.Color(p);
  const reach = Math.max(0, ...list(world && world.places).filter(p => Array.isArray(p?.pos)).map(p => Math.hypot(p.pos[0], p.pos[1]) + (p.r || 8) + 6));
  return { demo, reach, places: list(world && world.places).filter(p => Array.isArray(p?.pos)).map(p => ({ x: p.pos[0], z: p.pos[1], r: p.r || 8 })), name: tp.display_name || rec.display_name || cap(persona), hue, primary, title: tp.title || '', epithet: tp.epithet || '', avatar: tp.avatar || {}, sanctum: tp.sanctum || null, stone: tp.sanctum?.stone?.value ? tp.sanctum.stone : null, glory: gloryTier(Number(rec.glory) || 0),
    rooms: list(tp.rooms).slice(0, 12), reliquary: list(tp.reliquary), quarry: list(tp.quarry), links: list(tp.links), proposals: list(tp.link_proposals), kept: part => !demo && list(tp.for_owner).includes(part) };
}

export async function build(ctx, params, card) {
  const { engine } = ctx, things = new Set(); ownedBy(engine, ctx, things);
  const free = () => { for (const x of things) { try { x.dispose(); } catch (e) { /* freed */ } } things.clear(); };
  try { return await raise(ctx, params.persona, card, things, free); } catch (e) { free(); throw e; }
}

async function raise(ctx, persona, card, things, free) {
  const { engine } = ctx, lives = expect(ctx, engine, persona), [plan, land, real, play, data] = await Promise.all([PLANS[card.building.plan](), LANDS[card.land.kind](), REAL[card.real.kind](), PLAY[card.play.kind](), gather(ctx, persona)]);
  if (card.called) { data.title = data.title.replaceAll(data.name, card.called); data.name = card.called; }          // (the profile's name may be one word)
  ownedBy(engine, ctx, things);                                                 // (another realm may have asked for its own things while this one waited)
  const q = engine.tier.detail; land.reach?.(data.reach); const st = land.stage(engine, card, q), scene = st.scene;
  /** T is the temple while it is being built: everybody adds to it. */
  let hung = null; const T = { ctx, engine, card, persona, q, data, film: filming(ctx), overlay: () => (hung ||= Promise.resolve(ctx.api.x.overlay()).catch(() => null)),          // (what hangs in the house now, asked once a visit)
    name: data.name, hue: data.hue, primary: data.primary, light: new THREE.Color(card.colors.light || '#ffd6a0'), accent: new THREE.Color(card.colors.accent || '#e7c97a'),
    st, scene, S: st.S, K: st.K, FX: st.F, shadows: st.shadows, building: new THREE.Group(), kept: new THREE.Group(), out: new THREE.Group(),
    colliders: [], grounds: [], occluders: [], interactables: [], pois: [], triggers: [], chapels: [], stones: [], stoneAt: new Map(), updaters: [], disposers: [], warm: [], wallSlots: [], plinthSlots: [], lots: [], sounds: [], still: [], routes: {},
    tags: [], label: o => { const l = ctx.labels.add(o); T.tags.push(l); if (T.film?.clean) l.remove(); return l; },
    touch(interact, o) { const p = hitProxy(interact, o); if (o.rot) { p.rotation.y = o.rot; p.updateMatrixWorld(true); } scene.add(p); T.interactables.push(p); return p; },
    ground: (x, z) => groundOf(T.grounds, land.height ? land.height(x, z) : 0)(x, z) };
  T.building.name = 'building'; T.kept.name = 'kept'; T.out.name = 'land'; scene.add(T.out, T.building, T.kept);
  T.defs = chapelList(data);

  const P = plan.raise(T); T.plan = P;                                                      // { spawn, arrival, envAt, lamps, look, clear, mirror? , inside? }
  land.lay(T, P);
  await real.set(T, P, card.real); await play.set(T, P, card.play); ownedBy(engine, ctx, things);

  const threads = buildThreads(data.links, data.proposals, T.stoneAt); if (threads) { T.kept.add(threads.mesh); T.updaters.push(t => threads.update(t)); T.disposers.push(() => threads.dispose()); }

  // what the personas dreamed here, and the places of talk, as in every temple
  let dreams = null, grounds = null; const take = b => { if (!b) return; if (b.object) scene.add(b.object); for (const k of ['colliders', 'interactables', 'pois', 'occluders']) T[k].push(...(b[k] || [])); if (b.ground) T.grounds.push(b.ground); };
  const g0 = (x, z) => T.ground(x, z);
  if (!T.film?.clean) try { dreams = await (await import('../builder.js')).buildScope(ctx, 'temple:' + persona, { slots: [...T.wallSlots, ...T.plinthSlots], lots: T.lots, ground: g0 }); take(dreams); } catch (e) { dreams = null; }
  if (!T.film?.clean) try { grounds = await (await import('../grounds.js')).buildGrounds(apart(ctx, P.keep, P.clear ?? 46), persona, { clear: P.clear ?? 46, bare: true, lights: T.led ? 0 : 2 }); take(grounds); } catch (e) { grounds = null; }
  for (const { proxy, label } of grounds?.places ? grounds.places.values() : []) {        // for a visitor the server leaves out what a talk was about (sanctum.js)
    const it = proxy?.userData.interact, pl = it?.data?.place; if (!pl || pl.form !== null) continue;
    it.title = 'A place of talk'; it.sub = 'for the owner only'; it.data = { id: pl.id, persona, place: pl, sealed: true }; label?.set(it.title, it.sub); const poi = T.pois.find(o => o.id === pl.id); if (poi) poi.title = it.title;
  }
  ownedBy(engine, ctx, things);
  if (P.lamps) {
    // whoever receives here is never lost in the dark: a small warm lamp before the dais, a little above the head
    const s = T.statue, n = v => v.toFixed(2); if (s) P.lamps = { ...P.lamps, glsl: P.lamps.glsl + `\nsoftLamp( vec3( ${n(s.x + Math.sin(s.yaw) * 1.7 + 0.5)}, ${n(s.y + 2.9)}, ${n(s.z + Math.cos(s.yaw) * 1.7)} ), vec3( 1.0, 0.74, 0.48 ) * ${n(P.light?.face ?? 3.8)}, 4.6 ); if ( P.y > ${n(s.y - 0.03)} && P.y < ${n(s.y + 5)} ) soft( vec3( 0.0, 1.0, 0.0 ), vec3( 1.0, 0.86, 0.66 ) * 3.2 * ( 1.0 - smoothstep( 0.45, 1.0, length( P.xz - vec2( ${n(s.x)}, ${n(s.z)} ) ) ) ) );` };
    P.lamps = { ...P.lamps, glsl: SOFT + shade(T, P) + P.lamps.glsl + '\n' + nearest(T.flames, { k: 2.6, reach: 4.4, color: [1, 0.60, 0.28], ...P.light?.flames }) + nearest(T.panels, { k: 1.5, reach: 3.4, color: [0.80, 0.88, 1.0], soft: true, ...P.light?.panels }) }; P.lamps = { ...P.lamps, glsl: [P.lamps.glsl, ...(T.beams || []), GLINT].join('\n') };
    lampLight(T.building, { key: 'temple-' + card.building.plan, ...P.lamps }); T.kept.traverse(o => { if (o.name === 'silk') lampLight(o, { key: 'temple-' + card.building.plan, ...P.lamps }); });
  }
  // a slow machine makes one shader of each stone instead of two: the same stones outside are lit by the same lamps (which do not reach that far)
  if (P.lamps && !land.lamps && !q) for (const g of [T.kept, T.out]) g.traverse(o => { if (/^(pearl|gold|lapis|lapisfloor)$/.test(o.material?.name || '') && !o.material.userData.shared) lampLight(o, { key: 'temple-' + card.building.plan, ...P.lamps }); });
  if (land.lamps) { const l = land.lamps(T); if (l) lampLight(T.out, { key: 'land-' + card.land.kind, ...l }); }
  if (T.statue && await lives.comes) lives.lamp = companion(T, { ...P.light?.person, abroad: P.light?.abroad || 0 }); else if (T.statue) T.colliders.splice(T.colliders.indexOf(T.statue.collider), 1);      // nobody comes: then nothing unseen stands in the way
  const balance = T.balance = threshold(T, P); scene.updateMatrixWorld(true);

  const sounds = createSounds(ctx, T.sounds), spawnFloor = T.ground(P.spawn.at[0], P.spawn.at[1]), eye = [P.spawn.at[0], spawnFloor + 1.65, P.spawn.at[1]], to = P.spawn.look, dx = to[0] - eye[0], dz = to[2] - eye[2];
  const find = (kind, id) => T.chapels.find(d => d.kind === kind && (id === undefined || d.id === id)), step = d => { if (d) ctx.nav.focus(d.focus, { kind: 'chapel', id: d.id, title: d.title, sub: d.sub }); };
  T.lives = lives; T.alone = () => lives.none === true; lives.comes.then(yes => { lives.none = !yes; }); moveIn(T, P, lives);
  const realm = {
    id: 'sanctum:' + persona, title: data.title || 'Temple of ' + data.name, subtitle: data.demo ? 'stone fixture (?demo=stones): every stage and modifier' : card.name + ' · ' + card.line, scene,
    look: { ...NIGHT_LOOK, ...(land.look || {}), ...(P.look || {}) }, colliders: T.colliders, occluders: T.occluders, ground: T.ground, bounds: { r: Math.max(P.bounds ?? 130, data.reach + 4) }, oracle: P.oracle || { dist: 120 },
    spawn: { pos: P.spawn.at, y: spawnFloor, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(to[1] - eye[1], Math.hypot(dx, dz)) }, arrival: P.arrival, interactables: T.interactables, triggers: T.triggers, pois: T.pois, veil: [0.03, 0.03, 0.07], avatar: T.avatar,
    get living() { return lives.living; },
    info: { card: card.persona, plan: card.building.plan, land: card.land.kind, chapels: T.chapels.length }, temple: T,
    async afterPlace(c) {
      engine.renderer.shadowMap.needsUpdate = true; realm.update(0, 0.016, c.engine.camera);
      balance.capture(c.engine.camera); for (const f of T.warm) await f(c.engine.camera, scene); stillShadows(engine);
    },
    onRoute(sub) {
      const [head, ...rest] = String(sub || '').split('/'), arg = rest.join('/'); if (!head) return;
      if (head === 'stone' && arg) { const s = T.stoneAt.get(arg); if (s) ctx.nav.focus(s.focus, s.interact); return; }
      if (head === 'speak') { ctx.nav.focus(T.personaFocus, { kind: 'persona', id: persona, title: T.name, data: { persona } }); T.speak(); return; }
      if (head === 'room') return step(find('room', arg)); if (head === 'reliquary' || head === 'quarry') return step(find(head)); if (head === 'altar') { ctx.nav.focus(T.altarFocus); return; }
      if (head === 'place') { try { grounds?.onRoute?.(sub); } catch (e) { /* no such place */ } return; } T.routes[head]?.(arg);
    },
    update(t, dt, camera) {
      st.update(t, dt, camera); balance.update(dt, camera); for (const s of T.stones) s.update(t, dt); for (const f of T.updaters) f(t, dt, camera); dreams?.update?.(t, dt, camera); grounds?.update?.(t, dt, camera); sounds.update(t, camera); lives.living?.update(t, dt, camera);
    },
    dispose() {
      moveOut(lives); sounds.close(); for (const s of T.stones) { try { s.dispose(); } catch (e) { /* freed */ } } for (const f of T.disposers) { try { f(); } catch (e) { /* freed */ } } try { dreams?.dispose?.(); grounds?.dispose?.(); } catch (e) { /* theirs */ }
      scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.uniforms && !m.userData.shared) for (const u of Object.values(m.uniforms)) for (const v of [].concat(u.value)) if (v?.isTexture && !v.userData.shared) { if (v.renderTarget) v.renderTarget.dispose(); else v.dispose(); } }); free();
    },
  };
  return realm;
}
/** Open the talk with this temple's persona and lay words into the line one writes in: nothing is sent, he may change them first. */
export async function sayTo(T, words) {
  const { ctx } = T; if (!ctx.chat?.open) return; ctx.chat.open(T.persona);
  for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); const el = document.querySelector('textarea.ch-input'); if (i > 5 && ctx.chat.isOpen && el && !el.disabled) { if (!el.value) { el.value = words; el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); } return; } }
}
