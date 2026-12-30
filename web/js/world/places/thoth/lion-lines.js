// THE LINES OF THE SPHINX'S FACE, one table for the chisel (tools/lion-form.mjs) and for the brush (lion.js): where the eye sits, how the brow runs, where the lip has its edge.
// In the head's own measures: 1 = the height of the head, x from the middle (both sides are the same), y up.  No other file is needed here.
// (One looks up at this face from below: outer ends then seem to hang, so eyes, brows and mouth rise a little towards their ends: `rise`.)
export const EYE = { x: 0.180, y: 2.800, w: 0.111, up: 0.036, lo: 0.029, rise: 0.09, iris: 0.044, look: -0.003, gaze: 0.007 }, TAIL = { from: 0.284, to: 0.322, y: -0.003, h: 0.0125, h1: 0.0115 };
export const BROW = { from: 0.062, to: 0.352, y: 2.906, arch: 0.026, h: 0.0155, h1: 0.0100, rise: 0.05 };
export const LIP = { w: 0.142, y: 2.466, rise: 1.45, up: 0.044, lo: 0.052, bow: 0.010 };
export const BAND = { y: 3.032, h: 0.036, lift: 0.045 };
export const PLEAT = { n: 5.7296, lean: 0.10 };
const c01 = v => Math.min(1, Math.max(0, v));
export const eyeY = (x, y) => y - EYE.rise * (x - EYE.x) - EYE.y;
export const lids = x => { const e = (x - EYE.x) / EYE.w, a = 1 - e * e; return a <= 0 ? null : [EYE.up * a * (1 - 0.16 * e), -EYE.lo * a * (1 + 0.10 * e)]; };
export const brow = x => { const t = (x - BROW.from) / (BROW.to - BROW.from); return [BROW.y + BROW.arch * (1 - (1.6 * t - 0.75) ** 2) + BROW.rise * (x - EYE.x), BROW.h + (BROW.h1 - BROW.h) * c01(t), t]; };
/** The mouth at x: [the line between the lips, the edge above, the edge below], or nothing beyond its corners. */
export const mouth = x => { const t = x / LIP.w; if (t >= 1) return null; const m = LIP.y + LIP.rise * x * x, a = Math.sqrt(1 - t * t); return [m, m + LIP.up * (1 - t * t) ** 0.8 * (0.86 + 0.14 * a) - LIP.bow * Math.exp(-((x / 0.022) ** 2)), m - LIP.lo * a ** 1.15]; };
export const bandY = x => BAND.y + BAND.lift * Math.sqrt(Math.max(0, 1 - (x / 0.50) ** 2));
