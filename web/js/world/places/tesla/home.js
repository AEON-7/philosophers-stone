// THE PLACE WITH THE MAN WHO LIVES IN IT.  What the builders of the two halves made stays as it is; here Tesla himself is added to it, for whoever may meet him: where he stands
// (spots.js), and what he takes part in (attend.js, fetched only when he has come in).  For everybody else this file does nothing at all.
import { createPlace as place } from '../common.js';
import { SPOTS, LIGHT } from './spots.js';

/** A half with somebody in it: `met(live)` is called when he is in, and with null when he goes (web/js/figure/resident.js). */
export const inhabited = (id, build, ctx) => async (engine, kit) => {
  const half = await build(engine, kit), { update, dispose } = half; let mind = null, now = null;
  return {
    ...half,
    met(live) { now = live; mind?.dispose(); mind = null; if (live) import('./attend.js').then(m => { if (now === live) mind = m.attend[id]({ live, half, ctx }); }); },
    update(t, dt, cam) { update?.call(this, t, dt, cam); mind?.update(dt); },
    dispose() { mind?.dispose(); mind = null; dispose?.call(this); },
    attends: () => mind?.state,                                             // (for the tests)
  };
};
export const createPlace = (ctx, params, spec) => place(ctx, params, { ...spec, lives: { persona: 'tesla', spots: SPOTS, light: LIGHT }, halves: Object.fromEntries(Object.entries(spec.halves).map(([id, h]) => [id, { ...h, build: inhabited(id, h.build, ctx) }])) });
