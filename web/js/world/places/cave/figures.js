// People in cloth, for scale and company: no face, no likeness.  A body of round bones is wrapped in soft unions and folds, and its skin is
// drawn once (surface nets on a grid), so a lap, a bent arm and a mantle over a shoulder are really there (figure-shape.js).
//   figure({ pose: 'sit' | 'lean' | 'stand' | 'carry', seed, cell })  ->  geometry, faces +z, feet at y = 0 (sit: seat at 0.46)
//   const later = figuresAhead([how, ...]) ... await later(k)         ->  the same geometry; it is worked out beside the page meanwhile
import { THREE } from '../common.js';
import { prep } from '../../../core/geo.js';
import { figureShape } from './figure-shape.js';

function dress({ P, N, I, O }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); const q = prep(g), oc = q.attributes.aOcc; if (oc && oc.count === O.length / 2) for (let i = 0; i < oc.count; i++) oc.setX(i, O[i * 2]); return q;
}
const copy = s => ({ P: s.P.slice(), N: s.N.slice(), I: s.I.slice(), O: s.O });
export const figure = how => dress(figureShape(how));

/** One helper for the whole list; where there is none, or it fails, the page does the work itself.  It is gone when the last one is done. */
export function figuresAhead(list) {
  const done = list.map(() => { const d = {}; d.shape = new Promise(ok => { d.ok = ok; }); return d; }); let left = list.length, helper = null;
  const alone = () => { helper?.terminate(); helper = null; for (const d of done) d.ok(null); };
  try { helper = new Worker(new URL('./figure-worker.js', import.meta.url), { type: 'module' }); helper.onmessage = e => { done[e.data.id].ok(e.data.shape); if (!--left) { helper.terminate(); helper = null; } }; helper.onerror = e => { e.preventDefault?.(); alone(); }; list.forEach((how, id) => helper.postMessage({ id, how })); } catch { alone(); }
  const kept = []; return async k => dress(copy(kept[k] ??= await done[k].shape || figureShape(list[k])));      // each asker gets his own
}
