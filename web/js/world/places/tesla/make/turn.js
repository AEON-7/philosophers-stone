// DO THE TEETH TOUCH?  Parts that turn about upright axes stay in their own heights, so their common room can be found layer by layer: the
// outlines of both at one height, turned, and how much of the plane both cover.  It is reckoned in rows, which no odd outline can upset.
// Twenty-five positions are a trial, not a proof, and the card says so.
import { box } from './mesh.js';
import { layer, plain } from './slice.js';

export const POSITIONS = 25;
const GOLDEN = 0.6180339887498949;
/** The angles that are tried: spread over one turn so that every tooth is met at another phase, whatever their number. */
export const angles = (n = POSITIONS) => Array.from({ length: n }, (_, i) => (i * GOLDEN % 1) * Math.PI * 2);
const turned = (loops, [x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return loops.map(l => { const o = new Float64Array(l.length); for (let i = 0; i < l.length; i += 2) { const u = l[i] - x, v = l[i + 1] - y; o[i] = x + u * c - v * s; o[i + 1] = y + u * s + v * c; } return o; }); };
/** Common area of two sets of outlines (mm²), in rows of `step` mm. */
export function common(A, B, step = 0.05) {
  const span = L => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const l of L) for (let i = 0; i < l.length; i += 2) { if (l[i] < a) a = l[i]; if (l[i] > b) b = l[i]; if (l[i + 1] < c) c = l[i + 1]; if (l[i + 1] > d) d = l[i + 1]; } return [a, b, c, d]; };
  const a = span(A), b = span(B), x0 = Math.max(a[0], b[0]), x1 = Math.min(a[1], b[1]), y0 = Math.max(a[2], b[2]), y1 = Math.min(a[3], b[3]); if (!(x0 < x1 && y0 < y1)) return 0;
  const n = Math.max(1, Math.ceil((y1 - y0) / step)), dy = (y1 - y0) / n;
  const rows = L => { const r = Array.from({ length: n }, () => []); for (const l of L) for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) { const ax = l[j], ay = l[j + 1], bx = l[i], by = l[i + 1]; if (ay === by || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) continue; const w = by > ay ? 1 : -1, lo = Math.min(ay, by), hi = Math.max(ay, by), s = (bx - ax) / (by - ay); for (let k = Math.max(0, Math.ceil((lo - y0) / dy - 0.5)); k < n; k++) { const y = y0 + (k + 0.5) * dy; if (y >= hi) break; if (y >= lo) r[k].push([ax + (y - ay) * s, w]); } } for (const k of r) k.sort((p, q) => p[0] - q[0]); return r; };
  const inside = r => { const o = []; let w = 0, from = 0; for (const [x, d] of r) { const was = w; w += d; if (was === 0 && w !== 0) from = x; else if (was !== 0 && w === 0) o.push([from, x]); } return o; };
  const ra = rows(A), rb = rows(B); let sum = 0; for (let k = 0; k < n; k++) { if (!ra[k].length || !rb[k].length) continue; const p = inside(ra[k]), q = inside(rb[k]); let i = 0, j = 0; while (i < p.length && j < q.length) { const l = Math.max(p[i][0], q[j][0]), h = Math.min(p[i][1], q[j][1]); if (h > l) sum += h - l; if (p[i][1] < q[j][1]) i++; else j++; } } return sum * dy;
}
/** The heights at which two parts are compared: up to `most`, spread over the heights they share. */
function heights(a, b, most) { const lo = Math.max(box(a).lo[2], box(b).lo[2]), hi = Math.min(box(a).hi[2], box(b).hi[2]), d = hi - lo; if (d <= 1e-6) return []; const n = Math.max(1, Math.min(most, Math.ceil(d / 1.0))); return Array.from({ length: n }, (_, i) => [lo + (i + 0.5) * d / n, d / n]); }

/** parts: the measured parts by name; turns: [{ part, about: [x, y], by }].  { positions, most_shared_mm3, worst: { parts, turn_deg } }.
 *  A thing that stands still is compared too: a wheel may run into its own frame.  What touches already at rest and never turns is not judged. */
export function tryTurning(parts, turns, { positions = POSITIONS, step = 0.05, most = 9 } = {}) {
  const by = new Map(turns.map(t => [t.part, t])), all = angles(positions), pairs = []; for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const s = by.get(parts[i].name), t = by.get(parts[j].name); if (s || t) pairs.push([parts[i], parts[j], s, t]); }
  // equal outlines at several heights are reckoned once, with the heights put together: a wheel is the same all the way up
  const same = (a, b, hs) => { const seen = new Map(); for (const [z, h] of hs) { const A = layer(a, z).loops, B = layer(b, z).loops; if (!A.length || !B.length) continue; const key = JSON.stringify([A, B].map(L => L.map(l => plain(l).map(v => Math.round(v * 1000))).sort((p, q) => p[0] - q[0] || p[1] - q[1]))), o = seen.get(key); if (o) o[2] += h; else seen.set(key, [A.map(l => plain(l)), B.map(l => plain(l)), h]); } return [...seen.values()]; };
  let worst = 0, who = null; for (const [a, b, s, t] of pairs) {
    const hs = same(a, b, heights(a, b, most)); if (!hs.length) continue;
    for (const w of all) { let v = 0; for (const [A, B, h] of hs) v += common(s ? turned(A, s.about, w * s.by) : A, t ? turned(B, t.about, w * t.by) : B, step) * h; if (v > worst) { worst = v; who = { parts: [a.name, b.name], turn_deg: Math.round(w * 180 / Math.PI) }; } }
  }
  // less than a hair's breadth over the whole height is the coarseness of round shapes made of flat pieces, not a tooth
  return { positions, most_shared_mm3: worst < 0.05 ? 0 : worst, ...(worst < 0.05 ? {} : { worst: who }) };
}
