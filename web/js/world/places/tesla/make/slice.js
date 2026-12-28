// LAYERS AND CUTS.  Where a plane meets a closed mesh there are closed outlines, always: a point counts as above or below, never as on the
// plane, and every crossing is named by the edge it lies on, so that neighbouring triangles name the same one.  Millimetres, z up.
import { box, faces, measure } from './mesh.js';

/** The outlines at `h`, where `height[v]` is each point's height over the plane's foot.  [[x, y, z, x, y, z, …], …], seen from above
 *  counterclockwise round what is solid.  `open`: how many did not close (none, when the mesh is closed). */
function outlines(m, height, h) {
  const { p, t } = m, n = p.length / 3, next = new Map(), at = new Map(), up = v => height[v] > h;
  const cross = (a, b) => { const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * n + hi; if (!at.has(key)) { const d = height[hi] - height[lo], s = d === 0 ? 0 : (h - height[lo]) / d; at.set(key, [0, 1, 2].map(c => p[lo * 3 + c] + (p[hi * 3 + c] - p[lo * 3 + c]) * s)); } return key; };
  for (let i = 0; i < t.length; i += 3) { const v = [t[i], t[i + 1], t[i + 2]], u = v.map(up), c = u[0] + u[1] + u[2]; if (c === 0 || c === 3) continue; const k = c === 1 ? u.indexOf(true) : u.indexOf(false), a = v[k], b = v[(k + 1) % 3], d = v[(k + 2) % 3], e = cross(a, b), f = cross(a, d);
    const [from, to] = c === 1 ? [e, f] : [f, e]; if (from !== to) { if (next.has(from)) next.get(from).push(to); else next.set(from, [to]); } }
  const loops = []; let open = 0;
  while (next.size) { const [start] = next.keys(), l = []; let k = start, closed = false; for (;;) { const o = next.get(k); if (!o) break; const q = o.pop(); if (!o.length) next.delete(k); l.push(...at.get(k)); k = q; if (k === start) { closed = true; break; } } if (!closed) { open++; continue; } if (l.length >= 9) loops.push(l); }
  return { loops, open };
}
/** One layer of a part that stands on its plate: flat outlines [[x, y, x, y, …], …]. */
export function layer(m, z) { const h = new Float64Array(m.p.length / 3); for (let i = 0; i < h.length; i++) h[i] = m.p[i * 3 + 2]; const { loops, open } = outlines(m, h, z); return { open, loops: loops.map(l => { const o = []; for (let i = 0; i < l.length; i += 3) o.push(l[i], l[i + 1]); return o; }) }; }
/** The cut by any plane { n: unit normal, d }: outlines in space, for the closed face of a thing cut open. */
export function cut(m, n, d) { const h = new Float64Array(m.p.length / 3); for (let i = 0; i < h.length; i++) h[i] = m.p[i * 3] * n[0] + m.p[i * 3 + 1] * n[1] + m.p[i * 3 + 2] * n[2]; return outlines(m, h, d); }
/** Signed area of a flat outline: positive round what is solid, negative round a hole. */
export const areaOf = l => { let a = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) a += l[j] * l[i + 1] - l[i] * l[j + 1]; return a / 2; };
const round = l => { let s = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) s += Math.hypot(l[i] - l[j], l[i + 1] - l[j + 1]); return s; };
/** The outline without points that lie on the straight line between their neighbours (to within `eps` mm).  It begins at its leftmost corner, which
 *  is always a real one, so that the same outline is always written the same way. */
export function plain(l, eps = 0.004) { return straight(straight(l, 1e-6), eps); }     // first what the triangles' own edges left on a straight line, then what nobody can see
function straight(l, eps) {
  const n = l.length / 2; let s = 0; for (let i = 1; i < n; i++) if (l[i * 2] < l[s * 2] - 1e-6 || (l[i * 2] < l[s * 2] + 1e-6 && l[i * 2 + 1] < l[s * 2 + 1])) s = i;
  const keep = [s]; for (let j = 1; j < n; j++) { const i = (s + j) % n, a = keep.at(-1), b = (i + 1) % n, x = l[i * 2], y = l[i * 2 + 1], ux = l[b * 2] - l[a * 2], uy = l[b * 2 + 1] - l[a * 2 + 1], w = Math.hypot(ux, uy); if (Math.hypot(x - l[a * 2], y - l[a * 2 + 1]) > 1e-6 && (w < 1e-9 || Math.abs((x - l[a * 2]) * uy - (y - l[a * 2 + 1]) * ux) / w > eps || (x - l[a * 2]) * (l[b * 2] - x) + (y - l[a * 2 + 1]) * (l[b * 2 + 1] - y) < 0)) keep.push(i); }
  return keep.length >= 3 ? keep.flatMap(i => [l[i * 2], l[i * 2 + 1]]) : l;
}

export const PRINT = { height: 0.2, line: 0.45, walls: 2, fill: 0.15, skins: 4, wallSpeed: 40, fillSpeed: 60, slack: 1.25, perLayer: 3, spread: 0.3 };
/** All layers of a part on its plate, cut in the middle of each: the sums, and the outlines to look at.  Equal layers are kept once. */
export function layers(m, o = PRINT, { points = 60000 } = {}) {
  const b = box(m), n = Math.max(1, Math.ceil(b.size[2] / o.height - 1e-6)), shapes = [], order = [], known = new Map(); let volume = 0, open = 0, wall = 0, rest = 0, kept = 0, thinnedOut = false, walls = 0;
  // every triangle is looked at only by the layers it passes through
  const lo = [], { p, t } = m; for (let i = 0; i < t.length; i += 3) { const z = [p[t[i] * 3 + 2], p[t[i + 1] * 3 + 2], p[t[i + 2] * 3 + 2]], a = Math.max(0, Math.floor((Math.min(...z) - b.lo[2]) / o.height - 0.5) - 1), e = Math.min(n - 1, Math.ceil((Math.max(...z) - b.lo[2]) / o.height)); for (let k = a; k <= e; k++) (lo[k] ||= []).push(t[i], t[i + 1], t[i + 2]); }
  for (let k = 0; k < n; k++) {
    const z0 = b.lo[2] + k * o.height, h = Math.min(o.height, b.hi[2] - z0), z = z0 + h / 2, r = layer({ p, t: lo[k] || [] }, z), a = r.loops.reduce((s, l) => s + areaOf(l), 0), around = r.loops.reduce((s, l) => s + round(l), 0); open += r.open;
    volume += a * h; const w = Math.min(Math.max(a, 0), around * o.line * o.walls); wall += w * h; walls += around * o.walls; rest += (Math.max(a, 0) - w) * h;
    const flat = r.loops.map(l => plain(l).map(v => Math.round(v * 100))).sort((x, y) => x[0] - y[0] || x[1] - y[1] || x.length - y.length), key = JSON.stringify(flat); let id = known.get(key);
    if (id === undefined) { const c = flat.reduce((s, l) => s + l.length / 2, 0); if (kept + c > points) { thinnedOut = true; id = Math.max(0, shapes.length - 1); } else { kept += c; id = shapes.push(flat) - 1; known.set(key, id); } } order.push(id);
  }
  return { count: n, volume, open, wall, rest, walls, shapes, order, foot: b.lo[2], height: o.height, whole: !thinnedOut };
}
/** What printing it would take: a sum by formula, never a measurement.  grams, metres of line, hours as a range. */
export function printing(m, l = layers(m), density = 1.24, o = PRINT) {
  const f = faces(m); let flat = 0; for (let i = 0; i < f.length; i += 4) if (Math.abs(f[i + 2]) > 0.7) flat += f[i + 3];
  const skin = Math.min(l.rest, flat * o.skins * o.height), fill = skin + (l.rest - skin) * o.fill, mm3 = l.wall + fill, bead = o.line * o.height, seconds = (l.wall / bead / o.wallSpeed + fill / bead / o.fillSpeed) * o.slack + l.count * o.perLayer, hours = seconds / 3600;
  return { grams: mm3 / 1000 * density, metres: mm3 / bead / 1000, layers: l.count, hours: [hours * (1 - o.spread), hours * (1 + o.spread)] };
}
export { measure };
