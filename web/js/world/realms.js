// Realm manager: the hash route decides which realm you stand in; moving between realms is a
// short crossing (fade to the realm's colour, build, arrive) rather than a hard cut.
//
// A realm module exports `async build(ctx, params)` and returns a Realm:
//
//   { id, title, subtitle?, scene, look?,
//     colliders: [...], ground?(x,z), bounds?: {r,x?,z?}, oracle?: {dist},
//     occluders?: [...],                // what blocks sight (walls, masses, domes): labels behind them are hidden
//     spawn: { pos:[x,z], yaw, pitch?, y? },
//     arrival?: { from:{ pos:[x,y,z], look:[x,y,z], fov? }, secs? },   // optional establishing move
//     interactables: Object3D[],        // each carries userData.interact = { kind, id, title, sub?, focus?, go?, act?() }
//                                       //   focus = { pos:[x,y,z], look:[x,y,z], fov?, hold? }: where the visitor stands to see it.
//                                       //   A stop stands at eye height (pos[1] = floor + 1.65) unless its pose says hold: true;
//                                       //   then the eye keeps pos[1] until the visitor leaves the stop, and eases down (core/nav.js).
//                                       //   Leaving a stop by walking (a key, a click on the floor) closes its card in every realm
//     triggers?: [{ x, z, r, go, y?, in?(x, z) }],    // walk into the circle -> route change (doors, portals)
//     pois?: [{ id, title, kind, pos:[x,z], focus?, go? }],              // for the compass, codex and palette
//     walk?,                            // floors and walls of its own, one above another (places/walk.js), instead of colliders and ground
//     veil?: [r,g,b],                   // crossing colour (0..1)
//     afterPlace?(ctx),                 // runs once the scene is live (e.g. capture an interior environment)
//     living?,                          // a living figure's host while one is here (docs/FIGURE.md); null for whoever does not meet her
//     onRoute?(sub),                    // deep link inside the realm: 'stone/12', 'room/x', 'place/pl-…', 'speak'
//     update?(t, dt, camera), dispose?() }
import { disposeTree } from '../core/engine.js';
import { placeRoute, placeById, mayOpen } from './places/index.js';
import { CLEAN, ownRealm } from '../stone/world.js';

const ROUTES = [
  [/^#\/temple\/([a-z0-9][a-z0-9_-]{0,39})(?:\/(.*))?$/, 'sanctum', m => ({ persona: m[1], sub: m[2] || '' })],
  [/^#\/realm\/([a-z0-9][a-z0-9-]{0,39})(?:\/(.*))?$/, 'own', m => ({ realm: m[1], sub: m[2] || '' })],
  [/^#\/forge(?:\/(.*))?$/, 'forge', m => ({ sub: m[1] || '' })],
  [/^#\/hall(?:\/(.*))?$/, 'plaza', m => ({ sub: m[1] || '' })],
];
const MODULES = {
  plaza: () => (CLEAN ? import('../stone/clearing.js') : import('./plaza.js')),
  sanctum: () => (CLEAN ? import('../stone/clearing.js') : import('./sanctum.js')),
  own: route => ownRealm(route.realm),
  forge: () => import('./forge.js'),
};

export function parseRoute(hash) {
  for (const [re, name, fn] of ROUTES) {
    const m = re.exec(hash || '');
    if (m) { const p = fn(m); return { name, key: name + (p.persona ? ':' + p.persona : p.realm ? ':' + p.realm : ''), ...p }; }
  }
  return placeRoute(hash) || { name: 'plaza', key: 'plaza', sub: '' };
}

export function createRealms(ctx) {
  const { engine, nav, labels, hud } = ctx;
  let current = null, currentKey = '', busy = false, queued = null, armed = 0, lastTrigger = null, here = '#/hall';

  // Free a realm. The engine stops drawing its scene first: the frame loop keeps running through a crossing,
  // and a scene drawn after it was disposed is uploaded again, all of it, and never freed (hundreds of
  // geometries and a dozen textures a crossing). Called under the full fade, so the frame does not change.
  function teardown(realm) {
    engine.release();
    try { ctx.summon?.leave?.(realm); } catch (e) { console.error(e); }      // who was called here goes first (figure/summon.js)
    try { realm.dispose?.(); } catch (e) { console.error(e); }
    labels.clear();
    labels.setSight(null);
    ctx.audio?.leave?.();
    realm.scene.remove(nav.marker);
    ctx.F?.forget?.(realm.scene);
    disposeTree(realm.scene);
  }

  async function enter(route, first) {
    if (busy) { queued = route; return; }
    if (route.key === currentKey && current) { here = location.hash || here; current.onRoute?.(route.sub || ''); return; }
    busy = true;
    // A place may not be built yet, or its code may not arrive: ask before leaving, so that the visitor stays where he is.
    let mod = null;
    if (route.name === 'place') {
      const p = placeById(route.place);
      try { if (mayOpen(p)) mod = await p.load(); } catch (e) { console.warn('place not loaded:', p.id, e && e.message); }
      if (!mod) {
        busy = false;
        hud.toast(p.title + ' is not open yet. It is still being built.');
        history.replaceState(null, '', current ? here : '#/hall');
        if (queued) { const q = queued; queued = null; return enter(q, first); }
        return current ? undefined : enter(parseRoute('#/hall'), first);
      }
    }
    const from = currentKey || (current ? current.id : null);       // e.g. 'plaza', 'sanctum:<persona>', 'forge'
    let raised = null;                                              // built but not yet current: freed below if the crossing fails
    try {
      nav.enable(false);
      hud.veil(true, route);
      if (!first) await engine.fadeTo(1, { color: (current && current.veil) || [0.02, 0.02, 0.05], seconds: 0.45 });
      if (current) {
        teardown(current);
        current = null; currentKey = '';
      }
      if (ctx.M?.uniforms?.uMirrorOn) ctx.M.uniforms.uMirrorOn.value = 0;   // a realm with a mirror floor turns it on itself
      engine.renderer.shadowMap.autoUpdate = true;          // realms that bake static shadows switch this off themselves
      engine.renderer.shadowMap.needsUpdate = true;
      mod ||= await MODULES[route.name](route);
      const realm = raised = await mod.build(ctx, { ...route, from });
      realm.scene.add(nav.marker);
      engine.setScene(realm.scene, realm.look || {});
      nav.setWorld({ colliders: realm.colliders || [], ground: realm.ground, bounds: realm.bounds, oracle: realm.oracle, walk: realm.walk,
        interactables: () => (realm.touchable ? realm.touchable() : realm.interactables) || [] });
      const sp = realm.spawn || { pos: [0, 10], yaw: 0 };
      nav.place(sp.pos, sp.yaw || 0, sp.pitch || 0, sp.y);
      if (realm.afterPlace) await realm.afterPlace(ctx);
      labels.setSight(realm.occluders || null);             // what hides a label: walls and masses (core/sight.js)
      current = realm; currentKey = route.key; here = location.hash || '#/hall'; lastTrigger = null; armed = 1.2; raised = null;
      await engine.ready(6);
      if (realm.living) await engine.quiet();               // with a living figure in it: never a veil that lifts on a still picture
      hud.setRealm(realm, route);
      ctx.audio?.enter?.(realm);
      if (realm.arrival && !ctx.shot) nav.arrive(realm.arrival.from, { pos: sp.pos, y: sp.y, yaw: sp.yaw || 0, pitch: sp.pitch || 0 }, realm.arrival.secs || 2.8);
      hud.veil(false);
      engine.fadeTo(0, { color: realm.veil || [0.02, 0.02, 0.05], seconds: first ? 1.4 : 0.9 });
      if (!ctx.shot) hud.title(realm.title, realm.subtitle);
      nav.enable(true);
      if (route.sub) realm.onRoute?.(route.sub);
    } catch (e) {
      console.error('realm failed:', route, e);
      // A realm that was built but failed in afterPlace is shown by no one: free it, and walk nothing of it.
      // (One whose build() threw never handed us its scene; what it made is lost to us.)
      if (raised) { try { teardown(raised); } catch (e2) { console.error(e2); } raised = null; nav.setWorld({}); }
      hud.veil(false);
      hud.toast('That realm could not be raised: ' + (e && e.message ? e.message : e));
      engine.fadeTo(0, { seconds: 0.3 });
      nav.enable(true);
      if (route.name !== 'plaza' && !current) { busy = false; location.hash = '#/hall'; return; }
    } finally {
      busy = false;
      if (queued) { const q = queued; queued = null; enter(q); }
    }
  }

  const realms = {
    get current() { return current; },
    go(hash) { if (location.hash === hash) enter(parseRoute(hash)); else location.hash = hash; },
    /** Raises the realm of the present address again: something in it has changed. */
    refresh() { ctx.cache.delete('personas'); currentKey = ''; return enter(parseRoute(location.hash)); },
    start() {
      window.addEventListener('hashchange', () => enter(parseRoute(location.hash)));
      return enter(parseRoute(location.hash), true);
    },
    update(t, dt) {
      if (!current || busy) return;
      current.update?.(t, dt, engine.camera);
      if (armed > 0) { armed -= dt; return; }                 // do not re-trigger the door you arrived through
      const s = nav.state;
      if (s.mode !== 'pilgrim') return;
      let inside = null;
      for (const g of current.triggers || []) {
        if ((g.in ? g.in(s.x, s.z) : Math.hypot(s.x - g.x, s.z - g.z) < g.r) && (g.y === undefined || Math.abs(g.y - s.foot) < 1.6)) { inside = g; break; }
      }
      if (nav.carried) { lastTrigger = inside; return; }       // whom somebody leads is not drawn into a door they only pass
      if (inside && inside !== lastTrigger && inside.go) { lastTrigger = inside; realms.go(inside.go); }
      else if (!inside) lastTrigger = null;
    },
  };
  ctx.go = realms.go;
  Object.defineProperty(ctx, 'realm', { get: () => (busy ? null : current) });
  return realms;
}
