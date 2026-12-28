// INSIDE THE ROOM.  A realm that somebody else made is raised here: in a page without an origin, with the same building blocks as the big world and with nothing
// that belongs to the person (docs/REALMS.md, "Realms by others"; the rules of the room: server/realms.py).  What the realm wants from the world outside it says to
// apart.js by one of four short messages:   ready | failed | go <address in this world> | talk <persona>
import './apart-shut.js';
import { createEngine, THREE } from '../core/engine.js';
import { createSky } from '../core/sky.js';
import { createMaterials } from '../core/materials.js';
import { createKit } from '../core/kit.js';
import { createFx } from '../core/fx.js';
import { createNav } from '../core/nav.js';
import { createLabels } from '../core/labels.js';

const tell = m => parent.postMessage({ stone: 1, ...m }, '*'), query = new URLSearchParams(location.search), $ = id => document.getElementById(id);
const words = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

async function raise() {
  const canvas = $('view'), engine = createEngine(canvas, { quality: /^(high|med|low|still)$/.test(query.get('quality')) ? query.get('quality') : undefined });
  const M = createMaterials(engine), F = createFx(engine, M), K = createKit(engine, M, F), nav = createNav(engine, canvas), labels = createLabels(engine, $('labels')), cache = new Map();
  const nobody = async () => null, go = to => tell({ go: words(to, 120) });
  const ctx = { THREE, engine, nav, labels, M, K, F, createSky: (preset = 'bluehour') => createSky(engine, preset, M), shot: false, query, tier: engine.tier, go, cache, apart: true, audio: null, media: null,
    api: { personas: async () => [], temple: nobody, world: nobody, stone: nobody, overlay: nobody, network: nobody, x: { meta: nobody, overlay: nobody, pulse: nobody } },          // nobody's talks, stones and names are known here
    chat: { open: p => tell({ talk: words(p, 40) }) }, hud: { toast: t => card({ title: words(t, 200) }), inspect: t => card(t) },
    async once(key, fn, fresh) { if (fresh || !cache.has(key)) cache.set(key, fn()); return cache.get(key); } };

  let left = 0; const box = $('card');
  function card(t) {
    box.hidden = !t; box.textContent = ''; left = 9; if (!t) return;
    const put = (tag, v, n) => { const s = words(v, n); if (s) { const e = document.createElement(tag); e.textContent = s; box.append(e); } };
    put('b', t.title, 90); put('i', t.sub, 160); put('p', t.note ?? t.data?.note, 700);
  }
  nav.on('interact', hit => { const t = hit.thing; if (t.act) t.act(hit); else if (t.go && !t.focus) go(t.go); else if (!t.focus || t.noFocus) card(t); });
  nav.on('focus', t => card(t && (t.title || t.kind) ? t : null)); nav.on('escape', () => card(null));

  const { build } = await import(new URL('index.js', location.href).href), realm = await build(ctx, { realm: query.get('realm') || '', sub: words(query.get('sub'), 80), from: null });
  if (!realm || !realm.scene) throw new Error('it returned no scene');
  realm.scene.add(nav.marker); engine.setScene(realm.scene, realm.look || {});
  nav.setWorld({ colliders: realm.colliders || [], ground: realm.ground, bounds: realm.bounds, oracle: realm.oracle, walk: realm.walk, interactables: () => realm.interactables || [] });
  const at = realm.spawn || { pos: [0, 10], yaw: 0 }; nav.place(at.pos, at.yaw || 0, at.pitch || 0, at.y); await realm.afterPlace?.(ctx); labels.setSight(realm.occluders || null); ctx.realm = realm;
  let armed = 1.2, last = null;
  engine.onFrame((t, dt) => {
    nav.update(t, dt); realm.update?.(t, dt, engine.camera); M.update?.(t); F.update(t, dt, engine.camera); labels.attend('focus', nav.focused); labels.update(t, dt);
    if (left > 0 && (left -= dt) <= 0 && !nav.focused) card(null);
    if (armed > 0) { armed -= dt; return; }
    const s = nav.state, door = s.mode === 'pilgrim' ? (realm.triggers || []).find(g => (g.in ? g.in(s.x, s.z) : Math.hypot(s.x - g.x, s.z - g.z) < g.r) && (g.y === undefined || Math.abs(g.y - s.foot) < 1.6)) : last;
    if (door && door !== last && door.go) go(door.go); last = door || null;
  });
  if (matchMedia('(pointer: coarse)').matches) { const s = $('stick'); s.hidden = false; nav.attachStick(s); }
  engine.start(); await engine.ready(6); nav.enable(true); canvas.focus(); if (query.get('sub')) realm.onRoute?.(words(query.get('sub'), 80)); tell({ ready: true });
}
raise().catch(e => { console.error(e); tell({ failed: words(e && e.message, 200) || 'it stopped' }); });
