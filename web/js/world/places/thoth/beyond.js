// Thoth's River: one shared vessel, with each destination built on first arrival.
import { createVessel } from './vessel.js';
import { WAKE_PARS, WAKE_GLSL } from './barque.js';
import { mistBank } from './mist.js';
import { readLion, farLion } from './lion.js';
import { createFerryCard } from './ferry-card.js';

export async function extend(ctx, def) {
  const low = ctx.engine.tier.detail === 0, V = createVessel(ctx, { most: low ? 4 : 6 }), river = def.halves.river.build; if (!ctx.shot) V.card = createFerryCard(ctx, V);
  def.halves.river = { ...def.halves.river, build: (e, k) => river(e, { ...k, vessel: V, sails: { WAKE_PARS, WAKE_GLSL, mistBank, readLion, farLion } }) };
  def.halves.shore = { title: 'The White Shore', build: async (e, k) => (await import('./shore.js')).buildShore(e, { ...k, vessel: V, has: n => n in def.halves }) };
  def.halves.stars = { title: 'The Chamber of the Whole Sky', build: async (e, k) => (await import('./stars.js')).buildStars(e, { ...k, vessel: V, has: n => n in def.halves }) };
  def.halves.twelve = { title: 'The Hall of Twelve Promises', build: async (e, k) => (await import('./twelve.js')).buildTwelve(e, { ...k, vessel: V }) };
  def.halves.union = { title: 'The Chamber of the Sacred Union', build: async (e, k) => (await import('./union.js')).buildUnion(e, { ...k, vessel: V }) };
  if (!ctx.shot) {      // what one hears there: every half tells it once a frame what there is to hear, the hall of the morning too (there it falls silent)
    const { createRiverSound } = await import('./sound.js'), sound = createRiverSound(ctx, V), off = V.dispose; V.sound = sound; V.dispose = () => { sound.close(); off(); };
    for (const [n, h] of Object.entries(def.halves)) { const make = h.build; def.halves[n] = { ...h, build: async (e, k) => { const o = await make(e, k), up = o.update; o.update = (t, dt, camera, ...m) => { up.call(o, t, dt, camera, ...m); sound.update(t, dt, n, camera, o); }; return o; } }; }
  }
  def.vessel = V; def.keep = 3; return def;
}
