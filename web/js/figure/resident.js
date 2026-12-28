// A living figure at home in a place (web/js/world/places/place.js calls this for a place that says who lives there, and
// only for a visitor who may meet her). No statue stands for her: she is simply there, once she is ready, at the spot
// the place calls her home, and goes about between the spots it gives her, on the place's own floors.
//
//   const her = moveIn({ ctx, persona, half, spots, walk, opened, light })     half: the half of the place that is on view; light: 0..1,
//                              how much of her own light she keeps while nobody speaks with her (a figure with living parts, alive.js)
//                              somebody who was called (summon.js) also gives: pre (her files, asked for already), planner, and enter(fig): where she comes in, before anything of her is seen
//                              silent: { name, sub, says, data }: somebody who has no mind and no voice yet. He looks at whoever steps up to him, and his card (data, as ui/inspector.js shows a being)
//                              says who he is and that he does not speak; no talk is offered anywhere, so nothing has to fail
//                              name: how the sign over them calls them, where that is not simply the id
//                              own: he can be spoken with after all, where he stands; her.speak() says it later, and the sign over him, the click and the lists change with it
//   her.speaks   can one speak with them now?
//   her.live     host.js's own (state, figure, timings)       her.avatar   what the talk panel drives (speaking, level)
//   her.update(t, dt, camera)                                 her.dispose()   on leaving the half or the place
//   her.away(on)   gone for now but kept ready: no name, nothing to click, nobody to walk round; or here again
import { prefetchFigure, startFigure } from './host.js';
import { createWalkPlanner, feetGround, spotPlaces, walkGround } from './places.js';
import { hitProxy } from '../world/place.js';

const EYE = 1.65;
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function moveIn({ ctx, persona, half, spots, walk, opened, light = 0, planner = null, enter = null, pre = null, silent = null, own = false, name = '' }) {
  const { engine, nav, labels } = ctx, scene = half.scene;
  if (half.spots) spots = { ...spots, ...half.spots };                     // (what a part that is not everybody's adds: places/einstein/display.js)
  const places = spotPlaces(spots), title = silent ? silent.name : name || capital(persona);
  const body = { type: 'circle', x: 0, z: 0, y: 0, r: 0, person: true };                 // what a visitor walks round once she is here
  const avatar = { persona, speaking: false, level: 0, setSpeaking(b) { avatar.speaking = !!b; }, setLevel(l) { avatar.level = Math.max(0, Math.min(1, Number(l) || 0)); } };
  const focus = { pos: [0, 0, 0], look: [0, 0, 0], fov: 55 }, act = () => { try { ctx.chat?.open?.(persona); } catch (e) { /* no talk here */ } };
  let speaks = !silent || !!own; const quiet = () => !speaks;
  const said = () => { const c = silent.data && silent.data.concept, i = c ? c.search(/[^.]*\bdoes not speak yet\b/) : -1; return { ...silent.data, ...(i >= 0 ? { concept: c.slice(0, i).trim() } : {}), persona, epithet: silent.sub }; };      // his card, without the sentence that is no longer true
  const interact = silent ? { kind: 'character', id: persona, title, sub: silent.sub, focus, data: silent.data } : { kind: 'persona', id: persona, title, sub: 'speak', focus, act, data: { persona } };
  let proxy = null, label = null, poi = null, at = [0, 0, 0];
  const named = (st) => labels.add({ pos: [st.x, st.y + 2.2, st.z], text: title, sub: quiet() ? silent.says : 'click to speak', kind: 'name', far: 26, priority: 3 }), sets = () => [[walk.movers, body], [half.interactables, proxy], [half.pois, poi]];
  // (one place may be darker than the rest of its half: there he keeps more of his own light, eased in over the last metres of his way to it; spots.js, `light`)
  const lit = places.filter(p => typeof spots[p.id].light === 'number').map(p => ({ at: p.pos, k: spots[p.id].light }));
  const lightAt = () => { const st = lit.length && live.figure ? live.figure.state : null; let l = light; if (st) for (const p of lit) if (Math.abs(st.y - p.at[2]) < 1.5) { const u = Math.max(0, Math.min(1, (9 - Math.hypot(st.x - p.at[0], st.z - p.at[1])) / 6)); l += (p.k - light) * u * u * (3 - 2 * u); } return l; };
  const live = startFigure({
    persona, engine, scene, nav, avatar, shot: !!ctx.shot, ground: (planner ? walkGround : feetGround)(walk), statue: null, statueCollider: body, colliders: [],
    mirror: null, mirrorOnly: [], mirrorFigure: false, bakedShadows: false, mute: !!silent, chatOpen: () => speaks && (ctx.circle?.isOpen ? ctx.circle.holds(persona) : !!(ctx.chat && ctx.chat.isOpen && (ctx.chat.persona || persona) === persona)), opened,
    room: { planner: planner || createWalkPlanner(walk, { steps: true }), places }, spots: places.map(p => ({ id: p.id, title: p.title, pose: spots[p.id].pose || 'stand' })), pre: pre || prefetchFigure(persona, engine.tier.name, engine.renderer, !!ctx.shot), get light() { return lightAt(); },
    onIn(fig) {
      enter?.(fig);
      body.y = fig.state.y; walk.movers.push(body);
      proxy = hitProxy(interact, { w: 1.1, h: 2.3, d: 1.1, pos: [fig.state.x, fig.state.y + 1.15, fig.state.z] }); scene.add(proxy); half.interactables.push(proxy);
      half.pois.push(poi = silent ? { id: persona, title, kind: 'character', pos: [fig.state.x, fig.state.z], focus, data: silent.data } : { id: 'speak', title: 'Speak with ' + title, kind: 'persona', pos: [fig.state.x, fig.state.z], focus, data: { persona } });
      if (silent && speaks) voice(); label = named(fig.state);
      half.met?.(live, persona, () => label);      // (a room that has something for his hands: places/einstein/writing.js)
      engine.poke();
    },
    follow(fig) {
      const st = fig.state, s = Math.sin(st.yaw), c = Math.cos(st.yaw), low = st.pose === 'sit' ? 0.42 : 0; body.y = st.y;
      if (Math.abs(at[0] - st.x) + Math.abs(at[1] - st.y) + Math.abs(at[2] - st.z) < 0.01 && focus.yaw === st.yaw && focus.low === low) return;
      at = [st.x, st.y, st.z]; focus.yaw = st.yaw; focus.low = low;          // (low: he sits, and so does his name over him)
      proxy.position.set(st.x, st.y + 1.15, st.z); proxy.updateMatrix(); proxy.updateMatrixWorld(true);
      poi.pos[0] = st.x; poi.pos[1] = st.z; label?.move?.([st.x, st.y + 2.2 - low, st.z]);
      // where one stands to speak with her: before her, where one can stand
      let d = 2.4; while (d > 1.2 && walk.clear([st.x, st.z, st.y], [st.x + s * d, st.z + c * d]) === undefined) d -= 0.3;
      focus.pos = [st.x + s * d, st.y + EYE, st.z + c * d]; focus.look = [st.x, st.y + 1.4 - low, st.z];
    },
  });
  /** From now on he is somebody to speak with: the same thing to click and the same point in the lists, which now open a talk. */
  function voice() {
    Object.assign(interact, { kind: 'persona', sub: 'speak', act, data: said() }); if (poi) Object.assign(poi, { kind: 'persona', title: 'Speak with ' + title, data: interact.data }); label?.set?.(title, 'click to speak'); engine.poke();
  }
  return {
    persona, live, avatar, silent: !!silent, get speaks() { return speaks; }, speak() { if (!speaks) { speaks = true; voice(); } }, update: silent ? (...a) => { live.heed = !!nav.focused && nav.focused.id === persona; live.update(...a); } : live.update,      // (whoever steps up to one who does not speak is looked at like anybody who came to talk)
    away(on) {
      for (const [l, o] of sets()) { const i = l.indexOf(o); if (on && i >= 0) l.splice(i, 1); else if (!on && i < 0 && o) l.push(o); }
      if (on) { label?.remove?.(); label = null; } else if (!label && live.figure) { label = named(live.figure.state); at = [1e9, 0, 0]; }
    },
    dispose() {
      half.met?.(null); live.dispose(); label?.remove?.(); if (proxy) { scene.remove(proxy); proxy.geometry.dispose(); }
      for (const [l, o] of sets()) { const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); }
    },
  };
}
