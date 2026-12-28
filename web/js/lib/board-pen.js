// THE HAND THAT HOLDS THE CHALK: acts (lib/board-page.js) in, time in, and out comes which stroke has got how far and where the tip is.
// Pure; tested in tests/js/board-pen.test.mjs.
//   pen.add(acts)    pen.step(dt) -> [{ act, i, to, whole }]     stroke i of the act is drawn up to `to` units of its length
//   pen.finish()     -> the same list for all that is left: at once      pen.halt() -> only the stroke in hand is finished, the rest is let go
//   pen.at [x, y]    pen.down     pen.speed (units a second, 0 when lifted)     pen.idle     pen.left (seconds of writing that wait, at its usual pace)
export const PACE = { write: 55, sketch: 80, lift: 0.06, travel: 260, line: 0.22, fast: 3, much: 12 };
export function lengthOf(s) { if (!Array.isArray(s)) return s.fill ? Math.max(1.5, s.r * 5) : s.size * 1.6; let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return l; }
/** The point `d` units along a stroke. */
export function along(s, d) {
  if (!Array.isArray(s)) { const c = s.fill || s.at, a = d * 2.2, r = s.fill ? s.r * 0.7 : 1; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; }
  for (let i = 1; i < s.length; i++) { const l = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (d <= l && l > 0) { const t = d / l; return [s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * t]; } d -= l; }
  return s[s.length - 1].slice(0, 2);
}
const first = s => (Array.isArray(s) ? s[0] : along(s, 0));
const paceOf = act => (act.k === 'sketch' || act.k === 'picture' ? PACE.sketch : PACE.write);

export function createPen() {
  const queue = []; let i = 0, to = 0, wait = 0, from = null, travel = 0, at = [20, 40], down = false, speed = 0, left = 0;
  const cost = act => act.strokes.reduce((a, s) => a + lengthOf(s) / paceOf(act) + PACE.lift, PACE.line);
  const pen = {
    taps: 0,                                                                          // strokes begun: each is a small tap to be heard
    get at() { return at; }, get down() { return down; }, get speed() { return speed; }, get idle() { return !queue.length; }, get left() { return left; }, get act() { return queue[0] || null; },
    add(acts) { for (const a of acts) if (a.strokes.length) { queue.push(a); left += cost(a); } },
    step(dt) {
      const out = []; let t = dt * Math.min(PACE.fast, Math.max(1, left / PACE.much)); speed = 0; if (dt > 0) left = Math.max(0, left - t);
      const page = queue[0]?.on; while (t > 1e-9 && queue.length && queue[0].on === page) {                                        // never two pages in one step
        const act = queue[0], s = act.strokes[i], v = paceOf(act), L = lengthOf(s);
        if (!down) {                                                                  // on the way to the stroke's beginning
          if (!from) { from = at; const [x, y] = first(s); travel = wait = PACE.lift + Math.hypot(x - at[0], y - at[1]) / PACE.travel + (i ? 0 : PACE.line); }
          const u = Math.min(t, wait); wait -= u; t -= u; const [x, y] = first(s), k = travel > 0 ? 1 - wait / travel : 1, e = k * k * (3 - 2 * k); at = [from[0] + (x - from[0]) * e, from[1] + (y - from[1]) * e];
          if (wait > 1e-9) break; down = true; from = null; to = 0;
        }
        const go = Math.min(t * v, L - to); to += go; t -= go / v; at = along(s, to); speed = v; const whole = to >= L - 1e-6; out.push({ act, i, to, whole });
        pen.taps += to === go ? 1 : 0; if (whole) { down = false; i++; if (i >= act.strokes.length) { queue.shift(); i = 0; } }
      }
      if (!queue.length) { left = 0; down = false; }
      return out;
    },
    finish() { const out = []; for (const [k, act] of queue.entries()) for (let j = k ? 0 : i; j < act.strokes.length; j++) out.push({ act, i: j, to: lengthOf(act.strokes[j]), whole: true }); queue.length = 0; i = 0; down = false; from = null; left = speed = 0; return out; },
    /** Stop: what is in hand is finished, what waits is not.  -> [pieces, the acts that were cut or never begun] */
    halt() { const act = queue[0], out = []; const rest = queue.splice(0); if (act && down) { out.push({ act, i, to: lengthOf(act.strokes[i]), whole: true }); } if (act) act.stopped = i + (down ? 1 : 0); for (const a of rest.slice(1)) a.stopped = 0; i = 0; down = false; from = null; left = speed = 0; return out; },
  };
  return pen;
}
