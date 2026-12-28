// WHAT THE BOARD CAN DRAW BY NAME, and the board of this afternoon.  Each picture is strokes of chalk in the board's own measure
// (300 x 100, y down); BOX says what part of the board it fills, so that a lesson can set it down elsewhere.  Pure: the pen is given.
//   pen: { stroke(points, { col, wd, k, dash }), fill(x, y, r, col, k) }
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;
export const COL = { w: [236, 232, 220], y: [246, 214, 128], b: [150, 190, 235], r: [240, 160, 140] };

/** The few shapes all of them are made of. */
function hand({ stroke, fill }) {
  const curve = (f, n = 120) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), circ = (cx, cy, R, a0 = 0, a1 = TAU, e = 1, n = 90) => curve(t => { const a = lerp(a0, a1, t); return [cx + Math.cos(a) * R, cy + Math.sin(a) * R * e]; }, n), line = (a, b, c2, d, o) => stroke([[a, b], [c2, d]], o);
  const arrow = (a, b, c2, d, o = {}) => { line(a, b, c2, d, o); const t = Math.atan2(d - b, c2 - a); for (const s of [2.6, -2.6]) line(c2, d, c2 + Math.cos(t + s) * 3, d + Math.sin(t + s) * 3, o); };
  return { stroke, fill, curve, circ, line, arrow };
}

const DRAW = {
  // the net with a weight in it: a sheet seen a little from above
  net({ stroke, fill, curve, circ }) {
    const cx = 92, cy = 38, F = (u, v) => { const R = Math.hypot(u, v), z = -30 / Math.sqrt(R * R + 0.10) * 0.42; return [cx + u * 36 + v * 9, cy + v * 13 - z * 1.05 * 0.9]; }; for (let i = -6; i <= 6; i++) { stroke(curve(t => F(i / 6, lerp(-1, 1, t)), 70), { wd: 0.24, k: 0.7 }); stroke(curve(t => F(lerp(-1, 1, t), i / 6), 90), { wd: 0.24, k: 0.7 }); } const [bx, by] = F(0, 0); fill(bx, by - 3.6, 4.2, 'y', 0.8); stroke(circ(bx, by - 3.6, 4.3), { col: 'y', wd: 0.4 });
    stroke(curve(t => { const a = t * TAU * 1.6, R = lerp(0.95, 0.34, t); const p = F(Math.cos(a) * R, Math.sin(a) * R); return [p[0], p[1] - 0.8]; }, 220), { col: 'b', wd: 0.55 });
  },
  // a star's light passes a sun and arrives from the wrong place
  bend({ stroke, fill, curve, circ, line }) {
    const sx = 34, sy = 30; fill(sx, sy, 6.4, 'y', 0.6); stroke(circ(sx, sy, 6.6), { col: 'y', wd: 0.5 }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; line(sx + Math.cos(a) * 8, sy + Math.sin(a) * 8, sx + Math.cos(a) * (i % 2 ? 9.5 : 11), sy + Math.sin(a) * (i % 2 ? 9.5 : 11), { col: 'y', wd: 0.3 }); }
    stroke(curve(t => { const X = lerp(4, 66, t); return [X, 12 + 3.6 * Math.log(Math.cosh((X - sx) / 7)) * 0.62 + (X - sx) * 0.02]; }), { col: 'w', wd: 0.55 }); line(sx, 12, 4, 13.6 - 6.4, { dash: 1.5, wd: 0.3 }); for (const [X, Y] of [[4, 21.5], [4, 6.6]]) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; line(X - Math.cos(a) * 1.9, Y - Math.sin(a) * 1.9, X + Math.cos(a) * 1.9, Y + Math.sin(a) * 1.9, { wd: 0.28 }); } stroke(circ(66.5, 27, 1.7), { col: 'b', wd: 0.4 });
  },
  // an orbit that does not close
  orbit({ stroke, fill, curve, circ, arrow }) {
    const cx = 30, cy = 72; stroke(curve(t => { const a = t * TAU * 9, R = 17 / (1 + 0.62 * Math.cos(a * 0.945)) * 0.72; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.78]; }, 1100), { wd: 0.24, k: 0.75 }); fill(cx, cy, 1.8, 'y', 0.9); stroke(circ(cx, cy, 1.9), { col: 'y', wd: 0.35 }); arrow(cx + 25, cy - 15, cx + 18.5, cy - 19.5, { col: 'r', wd: 0.4 });
  },
  // the cone of light, and one life within it
  lightcone({ stroke, fill, curve, circ, line }) {
    const cx = 152, cy = 50; for (const s of [-1, 1]) { line(cx, cy, cx - 19, cy - s * 34); line(cx, cy, cx + 19, cy - s * 34); stroke(circ(cx, cy - s * 34, 19, 0, TAU, 0.26), { wd: 0.42 }); } stroke(circ(cx, cy, 27, 0, TAU, 0.24), { col: 'b', wd: 0.26, dash: 1.4 }); stroke(curve(t => [cx + 5.5 * Math.sin((t - 0.5) * 5) * Math.min(1, Math.abs(t - 0.5) * 6), lerp(cy + 42, cy - 42, t)], 90), { col: 'r', wd: 0.6 }); fill(cx, cy, 1.2, 'r', 1); for (const [a, b] of [[-10, -24], [8, -28], [-6, 25], [11, 27]]) line(cx, cy, cx + a, cy + b, { wd: 0.2, k: 0.5, dash: 1 });
  },
  // the clock of light on a moving floor
  lightclock({ stroke, circ, line, arrow }) {
    const x0 = 192, y0 = 12, H = 24, D = 15; line(x0 - 3, y0, x0 + 5 * D + 3, y0, { wd: 0.6 }); line(x0 - 3, y0 + H, x0 + 5 * D + 3, y0 + H, { wd: 0.6 }); for (let i = 0; i < 5; i++) { const a = i % 2 ? [y0, y0 + H] : [y0 + H, y0]; line(x0 + i * D, a[0], x0 + (i + 1) * D, a[1], { col: 'y', wd: 0.5 }); } line(x0, y0 + H, x0, y0, { col: 'y', wd: 0.4, dash: 1.4 }); arrow(x0 + 20, y0 + H + 6, x0 + 52, y0 + H + 6, { col: 'b', wd: 0.42 }); for (const X of [x0 + 1.5, x0 + 5 * D - 2]) { stroke(circ(X, y0 + H + 7, 4), { wd: 0.4 }); const a = X < x0 + 10 ? -1.2 : 0.1; line(X, y0 + H + 7, X + Math.cos(a) * 3, y0 + H + 7 + Math.sin(a) * 3, { wd: 0.4 }); line(X, y0 + H + 7, X, y0 + H + 4.9, { wd: 0.4 }); }
  },
  // two dark stars fall together, and the rings go out
  spirals({ stroke, fill, curve, line }) {
    const cx = 232, cy = 72; for (const s of [0, Math.PI]) stroke(curve(t => { const a = s + t * TAU * 2.3, R = 2.4 + 22 * Math.pow(t, 1.2); return [cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.62]; }, 260), { col: s ? 'b' : 'w', wd: 0.40 }); for (const s of [-1, 1]) { fill(cx + s * 2.6, cy, 1.6, 'w', 0.9); } stroke(curve(t => { const X = lerp(178, 206, t); return [X, 88 - 5.5 * Math.sin(t * t * 20 + t * 5) * (0.2 + 0.8 * t)]; }, 260), { col: 'r', wd: 0.34 }); line(176, 88, 209, 88, { wd: 0.2, k: 0.5 });
  },
  // ---- three that did not hang there this afternoon
  // a wave on its way: its length from crest to crest, its height, where it goes
  wave({ stroke, curve, line, arrow }) {
    line(0, 30, 92, 30, { wd: 0.24, k: 0.6 }); stroke(curve(t => [2 + 84 * t, 30 - 13 * Math.sin(t * TAU * 3)], 200), { wd: 0.5 }); stroke(curve(t => [8 + 84 * t, 30 - 13 * Math.sin(t * TAU * 3)], 200), { col: 'b', wd: 0.24, k: 0.5, dash: 1.4 });
    line(9, 15, 9, 7, { col: 'y', wd: 0.28 }); line(37, 15, 37, 7, { col: 'y', wd: 0.28 }); arrow(21, 9.5, 36, 9.5, { col: 'y', wd: 0.36 }); arrow(25, 9.5, 10, 9.5, { col: 'y', wd: 0.36 }); line(65, 30, 65, 17, { col: 'r', wd: 0.32, dash: 1.2 }); arrow(38, 52, 62, 52, { col: 'b', wd: 0.42 });
  },
  // two flashes, a train between them, one who stands and one who rides
  train({ stroke, fill, circ, line, arrow }) {
    stroke([[14, 14], [78, 14], [78, 37], [14, 37], [14, 14]], { wd: 0.5 }); stroke([[12, 14], [18, 9.5], [74, 9.5], [80, 14]], { wd: 0.4 }); for (let i = 0; i < 4; i++) { const x = 20 + i * 14.5; stroke([[x, 18], [x + 9, 18], [x + 9, 26], [x, 26], [x, 18]], { wd: 0.34 }); } for (const x of [23, 33, 59, 69]) { stroke(circ(x, 41, 3.6), { wd: 0.45 }); line(x, 41, x + 2.4, 39.2, { wd: 0.3 }); } line(0, 45.2, 92, 45.2, { wd: 0.4 });
    const man = (x, y, col) => { stroke(circ(x, y - 8.4, 1.7), { col, wd: 0.4 }); line(x, y - 6.6, x, y - 3, { col, wd: 0.4 }); line(x, y - 3, x - 1.7, y, { col, wd: 0.4 }); line(x, y - 3, x + 1.7, y, { col, wd: 0.4 }); line(x - 2.2, y - 4.6, x + 2.2, y - 5.6, { col, wd: 0.36 }); };
    man(46, 36, 'b'); man(46, 60, 'w'); for (const [x, s] of [[7, 1], [85, -1]]) { stroke([[x - s * 2, 1], [x + s * 1.6, 9], [x - s * 1.4, 10], [x + s * 2.6, 19]], { col: 'y', wd: 0.55 }); fill(x + s * 2.8, 20, 1.3, 'y', 0.9); line(x + s * 3, 22, 46 - s * 3, 51, { col: 'y', wd: 0.24, dash: 1.4 }); } arrow(83, 32, 92, 32, { col: 'b', wd: 0.42 });
  },
  // the small sun with its wanderers, and the light that leaves when one of them falls
  atom({ stroke, fill, curve, circ, arrow }) {
    const cx = 32, cy = 30, ring = (R, e, tilt) => curve(t => { const a = t * TAU, x = Math.cos(a) * R, y = Math.sin(a) * R * e; return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]; }, 110); for (const [i, t] of [0.35, 0.35 + Math.PI / 3, 0.35 + 2 * Math.PI / 3].entries()) { stroke(ring(25, 0.34, t), { wd: 0.36 }); const p = ring(25, 0.34, t)[[12, 47, 80][i]]; fill(p[0], p[1], 1.3, 'b', 1); stroke(circ(p[0], p[1], 1.4), { col: 'b', wd: 0.34 }); }
    fill(cx, cy, 3, 'r', 0.9); stroke(circ(cx, cy, 3.2), { col: 'r', wd: 0.4 }); stroke(curve(t => [60 + 24 * t, 16 - 6 * t + 2.4 * Math.sin(t * TAU * 4)], 90), { col: 'y', wd: 0.4 }); arrow(84, 10, 90, 8.5, { col: 'y', wd: 0.4 });
  },
};
export const BOX = { net: [46, 20, 138, 86], bend: [1, 4, 69, 42], orbit: [-2, 45, 62, 99], lightcone: [124, 6, 180, 94], lightclock: [187, 10, 272, 48], spirals: [175, 55, 258, 95], wave: [0, 5, 94, 55], train: [0, 0, 94, 62], atom: [4, 3, 92, 57] };
export const drawPicture = (name, pen) => { if (Object.hasOwn(DRAW, name)) DRAW[name](hand(pen)); };

/** The board as he left it this afternoon: six thoughts, no letter, no number. */
export function afternoon(pen) {
  const p = hand(pen), { stroke, fill, curve, circ, line } = p; for (const n of ['net', 'bend', 'orbit', 'lightcone', 'lightclock', 'spirals']) DRAW[n](p);
  // small thoughts in the margins: triangles, a circle with its chord, two ways round a corner
  line(120, 78, 142, 90); line(142, 90, 120, 90); line(120, 90, 120, 78); line(120, 90, 125, 82.4 - 1.7, { dash: 1, wd: 0.25 }); stroke(circ(84, 82, 9), { wd: 0.36 }); line(75.6, 78.6, 92.8, 80.4, { wd: 0.36 }); stroke(curve(t => [lerp(100, 114, t), 84 + 7 * Math.sin(t * Math.PI)]), { col: 'b', wd: 0.4 }); stroke(curve(t => [lerp(100, 114, t), 84 - 5 * Math.sin(t * Math.PI)]), { col: 'r', wd: 0.4 }); fill(100, 84, 0.8, 'w', 1); fill(114, 84, 0.8, 'w', 1);
}

/** Every picture as { box: [x0, y0, x1, y1], strokes }, for the page (lib/board-page.js): nothing is drawn, the pen only writes down. */
export const PICTURES = Object.fromEntries(Object.keys(DRAW).map(name => { let got = null; return [name, () => got ||= (() => { const strokes = []; drawPicture(name, { stroke: (pts, o = {}) => strokes.push(Object.assign(pts.slice(), { col: o.col || 'w', wd: o.wd ?? 0.42, k: o.k ?? 0.95, dash: o.dash || 0 })), fill: (x, y, r, col = 'w', k = 0.5) => strokes.push({ fill: [x, y], r, col, k }) }); return { box: BOX[name], strokes }; })()]; }));

/* ------------------------------------------------------------------ the stick of chalk on a 2D canvas */
/** One dry stroke is many small squares.  U: pixels for one unit; r: random 0..1; -> { stroke, fill, dab } */
export function dryChalk(x, U, r) {
  const dabs = (qx, qy, W, C, k, press) => { for (let q = 0; q < 5; q++) { const a = r() * TAU, d = Math.sqrt(r()) * W * 0.62; x.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${k * press * (0.3 + 0.6 * r())})`; const s = W * (0.10 + 0.24 * r()); x.fillRect(qx + Math.cos(a) * d, qy + Math.sin(a) * d, s, s); } };
  const stroke = (pts, o = {}) => { const { col = 'w', wd = 0.42, k = 0.95, dash = 0 } = o, C = COL[col], W = wd * U * 1.75; let run = 0, on = true;
    for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay) * U, n = Math.max(1, Math.ceil(l / (W * 0.33))); for (let j = 0; j < n; j++) { const t = j / n, qx = lerp(ax, bx, t) * U, qy = lerp(ay, by, t) * U; run += l / n; if (dash) { on = Math.floor(run / (dash * U)) % 2 === 0; if (!on) continue; } const press = 0.65 + 0.35 * Math.sin(run * 0.013 + i * 0.1); dabs(qx, qy, W, C, k, press); } } };
  const fill = (cx, cy, R, col = 'w', k = 0.5) => { const C = COL[col]; for (let i = 0; i < R * R * 34; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R; x.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${k * r()})`; const s = U * 0.16 * (0.4 + r()); x.fillRect((cx + Math.cos(a) * d) * U, (cy + Math.sin(a) * d) * U, s, s); } };
  return { stroke, fill, dabs };
}
/** Slate with old lessons on it, wiped away with the flat of the hand. */
export function slate(x, w, h, r) {
  const U = h / 100; x.fillStyle = '#111a18'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const px = r() * w, py = r() * h, a = -0.35 + 0.7 * r(), l = (8 + 22 * r()) * U, g = x.createLinearGradient(-l / 2, 0, l / 2, 0), k = 0.018 + 0.035 * r(); g.addColorStop(0, 'rgba(190,205,195,0)'); g.addColorStop(0.5, `rgba(190,205,195,${k})`); g.addColorStop(1, 'rgba(190,205,195,0)'); x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = g; x.fillRect(-l / 2, -3 * U, l, (4 + 5 * r()) * U); x.restore(); }
}
/** The hand has rested here. */
export function rested(x, w, h, r) { const U = h / 100; for (let i = 0; i < 26; i++) { const px = r() * w, py = r() * h, R = (3 + 8 * r()) * U, g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, `rgba(205,212,200,${0.05 * r()})`); g.addColorStop(1, 'rgba(205,212,200,0)'); x.fillStyle = g; x.fillRect(px - R, py - R, 2 * R, 2 * R); } }
