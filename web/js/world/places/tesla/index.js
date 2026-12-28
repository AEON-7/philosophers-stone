// TESLA'S LABORATORY (ATLAS 9.3), to walk in.  One comes in high up behind the landing, where the picture was taken; stairs lead down to the
// landing with the desk, down again to the black floor, under the ring of plasma to the foot of the tower, and at the far end up through the
// loggia to a terrace under the great window, where the plateau and a far storm lie before one.  Galleries at both sides lead back.
// In the loggia, under the terrace, is the bronze door.  For whoever has the switch `workshop` (core/switched.js) it stands open, and behind it is the
// Workshop (works.js, docs/WORKSHOP.md), a half of its own; for everybody else it is shut, and the place has the one half.
import { createPlace } from './home.js';
import { switched } from '../../../core/switched.js';
import { hall } from './hall.js';
import { works } from './works.js';

export async function build(ctx, params) {
  const shop = await switched(ctx, ['workshop'], ['workshop', 'order', 'make', 'mark']);
  // a printer behind the print bench, for whoever has the switch `print`: the owner, signed in (docs/PRINTING.md)
  const printing = !!shop && await switched(ctx, ['print']);
  return createPlace(ctx, params, { id: 'tesla', first: 'main', halves: { main: { title: 'The hall of coils', build: (engine, kit) => hall(engine, { ...kit, shop }) }, ...(shop ? { works: { title: 'The Workshop', build: (engine, kit) => works(engine, { ...kit, printing }) } } : {}) } });
}
