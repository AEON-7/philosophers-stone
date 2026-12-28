// Works out the people in cloth beside the page, while the page cuts the rock: { id, how } in, { id, shape } out.
import { figureShape } from './figure-shape.js';
self.onmessage = e => { const { id, how } = e.data, s = figureShape(how); self.postMessage({ id, shape: s }, [s.P.buffer, s.N.buffer, s.I.buffer, s.O.buffer]); };
