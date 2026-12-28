// WHERE EACH BOOK OF THE VAULT STANDS.  Plain arithmetic: no three.js, no page (tests/js/library-shelves.test.mjs).
// books.js draws a hundred thousand spines out of a few numbers, without one triangle for a book.  The same numbers are worked out here, so that a title can be
// printed on the right spine and a click finds the right book.  server/library.py says: book X is number n of case c.  Here case c becomes a panel of the wall
// (they are counted from the great door round the bowl, the ground floor first) and n one of its spines.
import { R, H, BAYS, SUB, TAU, arcs } from './plan.js';

export const PITCH = 0.8, WIDTH = 0.17, CASE = 48, COLS = 26, ROWS = 4, ORDER = [2, 1, 0, 3];      // the rows one can read, from the eye down, then the one above
const f = Math.fround, fr = x => f(x - Math.floor(x)), K = f(0.1031), S = f(33.33);
/** hash12 of core/glsl.js, in the graphics card's own precision. */
export function hash(x, y) {
  let a = fr(f(f(x) * K)), b = fr(f(f(y) * K)), c = a; const d = f(f(f(a * f(b + S)) + f(b * f(c + S))) + f(c * f(a + S)));
  a = f(a + d); b = f(b + d); c = f(c + d); return fr(f(f(a + b) * c));
}
const edge = (i, seed) => i + 0.55 * (hash(i, seed) - 0.5);
/** The book at u: its left and right edge and its number (bookAt in books.js). */
export function bookAt(u, seed) { let i = Math.floor(u), a = edge(i, seed); if (u < a) { i -= 1; a = edge(i, seed); } return [a, edge(i + 1, seed), i]; }

/** Every panel of flat books on the six rings, just as hall.js lays them. */
export function panels() {
  const out = [];
  R.forEach((r, k) => { const n = SUB[k], step = TAU / BAYS / n; for (const [a0, a1] of arcs(r)) {
    for (let i = 0; i <= BAYS; i++) for (let j = 0; j < n; j++) { const a = (i - 0.5) * TAU / BAYS + (j + 0.5) * step; if (!(a > a0 && a < a1) || a - step / 2 <= a0 + 0.35 / r || a + step / 2 >= a1 - 0.35 / r || j === (n - 1) / 2) continue; out.push(panel(k, i % BAYS, j, a, step)); } } });
  const turn = p => (p.a - TAU / 4 + 2 * TAU) % TAU;                                     // from the great door in the south on, the way the sun goes
  return out.sort((p, q) => p.k - q.k || turn(p) - turn(q));
}
function panel(k, i, j, a, step) {
  const r = R[k] + 0.34, a0 = a - step / 2, a1 = a + step / 2, y = H * k + 0.55, seed = Math.floor((k * 40 + i * 7 + j) * 3 + 0.01), d = r * Math.cos(step / 2);
  return { k, a, r, u0: a0 * r / WIDTH, u1: a1 * r / WIDTH, y, seed, at: [Math.cos(a) * d, y, Math.sin(a) * d], n: [-Math.cos(a), -Math.sin(a)], half: r * Math.sin(step / 2) };
}
const shift = (p, row) => hash(p.seed + row * 17, 2) * 9;
/** The number of the first spine of a row; the pictures of the titles count from it. */
export const first = (p, row) => Math.floor(p.u0 + shift(p, row));

/** The spines of a panel that can hold an entry, in the order in which they are filled: { row, i, u: its middle along the shelf (in spines), wide }. */
export function spines(p) {
  if (p.spines) return p.spines; const out = [];
  for (const row of ORDER) {
    const seed = p.seed + row * 17, s = shift(p, row), l = p.u0 + s; if (Math.abs(l - Math.round(l)) < 0.004) continue;      // too near an edge to be sure what the card makes of it
    for (let i = Math.floor(l); i < p.u1 + s; i++) {
      const a = edge(i, seed), b = edge(i + 1, seed); if (a < l + 0.5 || b > p.u1 + s - 0.5 || b - a < 0.62 || i - Math.floor(l) >= COLS) continue;
      if (hash(i + 7, seed + 1) > 0.9645) continue;                                      // a gap in the row
      out.push({ row, i, u: (a + b) / 2 - s, wide: b - a });
    }
  }
  return (p.spines = out);
}
/** The panels that can hold a whole case: case c of the server stands at place c of this list. */
export const cases = () => panels().filter(p => spines(p).length >= CASE);
/** The point in front of a spine, on the panel. */
export function spot(p, s) { const t = ((s.u - p.u0) / (p.u1 - p.u0) - 0.5) * 2 * p.half; return [p.at[0] - Math.sin(p.a) * t, p.y + s.row * PITCH + 0.36, p.at[2] + Math.cos(p.a) * t]; }

/** Which spine of the panel does a look from `eye` along `dir` meet?  { row, i, dist } or null: the ray goes in over the edge of the board, as in books.js. */
export function under(p, eye, dir) {
  const den = dir[0] * p.n[0] + dir[2] * p.n[1]; if (den > -1e-4) return null;           // it looks away, or along the wall
  const t = ((p.at[0] - eye[0]) * p.n[0] + (p.at[2] - eye[2]) * p.n[1]) / den; if (t <= 0) return null;
  const P = [eye[0] + dir[0] * t, eye[1] + dir[1] * t, eye[2] + dir[2] * t], T = [-Math.sin(p.a), Math.cos(p.a)], x = (P[0] - p.at[0]) * T[0] + (P[2] - p.at[2]) * T[1]; if (Math.abs(x) > p.half) return null;
  const up = P[1] - p.y, row = Math.floor(up / PITCH); if (row < 0 || row >= ROWS) return null;
  const E = [P[0] - eye[0], P[1] - eye[1], P[2] - eye[2]], into = Math.max(-(E[0] * p.n[0] + E[2] * p.n[1]), 0.06 * Math.hypot(...E)), slide = Math.max(-6, Math.min(6, (E[0] * T[0] + E[2] * T[1]) / into));
  const seed = p.seed + row * 17, u0 = p.u0 + (x / p.half + 1) / 2 * (p.u1 - p.u0) + shift(p, row); let b = bookAt(u0 + slide * 0.07 / WIDTH, seed); b = bookAt(u0 + slide * (0.07 + 0.07 * hash(b[2] + 3, seed + 4)) / WIDTH, seed);
  return { row, i: b[2], dist: t };
}
/** Where one stands to read a spine, or (without one) a whole case: { pos, look, fov }.  aside: how far to the left of the middle it shall be seen (0..1 of half the
 *  window), because something lies over the right part; wide: the window's width over its height. */
export function stand(p, s = null, aside = 0, wide = 1.8) {
  const away = s ? 2.0 : 3.1, q = s ? spot(p, s) : [p.at[0], p.y + 1.75, p.at[2]], floor = H * p.k;
  const off = aside * away * wide * Math.tan((s ? 50 : 60) * Math.PI / 360), tx = -Math.sin(p.a), tz = Math.cos(p.a);
  return { pos: [q[0] + p.n[0] * away + tx * off, floor + 1.65, q[2] + p.n[1] * away + tz * off], look: [q[0] + tx * off, s ? floor + 1.65 + (q[1] - floor - 1.65) * 0.8 : q[1] + 0.1, q[2] + tz * off], fov: s ? 50 : 60 };
}
