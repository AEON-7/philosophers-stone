// A piece of this place in a finer cut than the shared one: the alcove, closed all round.
import { MeshBuilder, fixWinding, merge, prep } from '../../../core/geo.js';
import { alcove as shared } from '../library-parts.js';
import { V } from './make.js';

const TAU = Math.PI * 2;
/** The shared alcove leaves two centimetres open between its jamb and the shelf beside it, and a hand's breadth under the shelves, and the evening shows through.
 *  Here the jamb runs on behind the shelf, and a skirting goes round the little room. */
export function alcove(o = {}) {
  const { open = 2.7, spring = 3.35, deep = 2.6 } = o, a = shared(o), mb = new MeshBuilder(), r = open / 2, P = V;
  for (const s of [-1, 1]) { mb.flat(P(s * r, 0, -0.45), P(s * r, 0, -deep), P(s * r, spring + 0.04, -deep), P(s * r, spring + 0.04, -0.45), [0.6, 0.8, 0.8, 0.6], 0, V(-s, 0, 0)); mb.flat(P(s * (r - 0.03), 0, -0.5), P(s * (r - 0.03), 0, -deep), P(s * (r - 0.03), 0.12, -deep), P(s * (r - 0.03), 0.12, -0.5), [0.6, 0.8, 0.5, 0.4], 0, V(-s, 0, 0)); }
  mb.flat(P(-r, 0, -deep - 0.01), P(r, 0, -deep - 0.01), P(r, spring + 0.04, -deep - 0.01), P(-r, spring + 0.04, -deep - 0.01), [0.8, 0.8, 0.8, 0.8], 0, V(0, 0, 1)); mb.flat(P(-r, 0, -deep + 0.03), P(r, 0, -deep + 0.03), P(r, 0.12, -deep + 0.03), P(-r, 0.12, -deep + 0.03), [0.8, 0.8, 0.5, 0.5], 0, V(0, 0, 1));
  return { ...a, stone: merge([a.stone, prep(fixWinding(mb.build()))]) };
}
