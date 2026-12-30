// THE PLAN OF THE MUSIC HALL in numbers (metres; +z is south, the way in; angles are atan2(z, x)).  The stone, the floors and the walls of
// the walk are all made from these, and from nothing else.
export const TAU = Math.PI * 2, SOUTH = Math.PI / 2;
export const RV = 14.2, YB = 9.3, YS = 10.6, RC = 2.0, YC = 23.0;             // columns, beam, spring of the vault, crown
export const KEY0 = 3.05, KEY1 = 4.75, DY = 0.36, GAP = 0.44;                 // the keys: inner and outer radius, top of the dais, half the way in (radians)
export const WHITES = 52, A0 = SOUTH + GAP, DW = (TAU - 2 * GAP) / WHITES, WHITE_H = 0.09, BLACK_Y = 0.09, BLACK_H = 0.07;
export const STRING_R = KEY1 + 0.17, TWIST = 1.9;
export const ROWS = 7, SR0 = 8.0, RUN = 0.80, RISE = 0.43, ST = 0.33, WED = 7, S0 = SOUTH + ST, S1 = SOUTH + TAU - ST;      // the seats; ST: half the way in
export const TOP = ROWS * RISE, FLIGHT = 0.062;                               // the walk under the columns; half the width of a small stair (radians)
export const RW = 18.2, WALL = 0.9, RO = RW + WALL, DOOR = { w: 2.6, h: TOP + 5.1 }, WINDOW = { w: 1.9, h: 8.2 };
export const RAIL = 22.5, EDGE = 22.95;                                       // the evening terrace: its rail and its rim
export const FOYER = { hw: 3.3, t: 0.3, z0: RO - 0.35, z1: 28.6, spring: TOP + 4.15 };      // half width, half the thickness of its walls, from the drum to the south end
export const NC = 24;
export const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
export const flight = i => S0 + (S1 - S0) * i / WED;                          // the middle of small stair i, 1 to WED - 1
export const windows = Array.from({ length: 12 }, (_, i) => SOUTH + (i + 0.5) / 12 * TAU);
export const columnAngles = Array.from({ length: NC }, (_, i) => SOUTH + (i + 0.5) / NC * TAU);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The height of the seats, of their stairs and of the walk behind them. */
export function cavea(x, z) {
  const r = Math.hypot(x, z), d = Math.abs(wrap(Math.atan2(z, x) - SOUTH));
  if (d < ST) { const k = Math.floor((r - SR0 - 0.02) / (RUN / 3)) + 1; return clamp(k, 0, 3 * ROWS) * RISE / 3; }
  let a = Math.atan2(z, x) - S0; a = ((a % TAU) + TAU) % TAU; const w = (S1 - S0) / WED, n = Math.round(a / w);
  if (n > 0 && n < WED && Math.abs(a - n * w) < FLIGHT) return clamp(Math.floor((r - SR0 + 0.12) / (RUN / 2)) + 1, 0, 2 * ROWS) * RISE / 2;
  return clamp(Math.floor((r - SR0) / RUN) + 1, 0, ROWS) * RISE;
}
/** The dais: two low steps, the ring of keys, the player's floor.  Feet follow it. */
export function dais(x, z) {
  const r = Math.hypot(x, z); if (r > KEY1 + 0.43) return 0.16; if (r > KEY1 + 0.03) return 0.32;
  const n = keyAt(x, z); return n < 0 || r > KEY1 ? DY - 0.012 : DY + (isBlack(n) && r > KEY0 + 0.62 ? BLACK_Y + BLACK_H : WHITE_H);
}
export const isBlack = n => [1, 4, 6, 9, 11].includes(n % 12);                // 88 keys, from A
/** The 88 keys: the angle of each and, for a white one, its place among the 52. */
export const KEYS = (() => { const l = []; let w = 0; for (let n = 0; n < 88; n++) { if (isBlack(n)) l.push({ n, black: true, th: A0 + w * DW, midi: 21 + n }); else { l.push({ n, black: false, th: A0 + (w + 0.5) * DW, w, midi: 21 + n }); w++; } } return l; })();
const WHITE = KEYS.filter(k => !k.black).map(k => k.n), BLACK = new Map(KEYS.filter(k => k.black).map(k => [Math.round((k.th - A0) / DW), k.n]));
/** Which key lies at (x, z)?  -1: none.  `reach`: how far beyond the keys still counts (their strings stand there). */
export function keyAt(x, z, reach = 0) {
  const r = Math.hypot(x, z); if (r < KEY0 || r > KEY1 + reach) return -1; let a = Math.atan2(z, x) - A0; a = ((a % TAU) + TAU) % TAU; const w = a / DW; if (w >= WHITES) return -1;
  const e = Math.round(w); if (r > KEY0 + 0.62 && Math.abs(w - e) < 0.29 && BLACK.has(e)) return BLACK.get(e); return WHITE[Math.floor(w)];
}
/** A string's two ends. */
export const stringFoot = k => [STRING_R * Math.cos(k.th), DY + 0.10, STRING_R * Math.sin(k.th)];
export const stringHead = k => [(RC - 0.12) * Math.cos(k.th + TWIST), YC - 0.6, (RC - 0.12) * Math.sin(k.th + TWIST)];
export const CONSOLE = { turn: 2.55, arc: 1.15, r: 1.32 };

/** Every floor and every wall one meets. */
export function layWalk(walk) {
  walk.floor({ ring: [0, 0, KEY1 + 0.75, SR0 + 0.04] }, 0, { name: 'floor' });
  walk.floor({ disc: [0, 0, KEY1 + 0.75] }, dais, { name: 'dais' });
  walk.floor({ ring: [0, 0, SR0 - 0.12, RO + 0.06] }, cavea, { name: 'seats' });
  // the strings: a fence with one opening, to the south.  They lean, so at the height of the head they stand a little to one side
  walk.ring({ r: 4.72, t: 0.24, gaps: [[SOUTH - GAP + 0.07, SOUTH + GAP + 0.01]], y1: 12, name: 'strings' });
  { const m = Math.PI / 2 - CONSOLE.turn, h = CONSOLE.arc + 0.05; walk.ring({ r: 1.13, t: 0.31, gaps: [[m + h, m - h + TAU]], y1: 1.6, name: 'console' }); walk.post({ x: 0.07, z: -0.10, r: 0.34, name: 'player' }); }
  // the two cheeks of the great stair
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const r0 = 7.75 + (CHEEK - 7.75) * i / 7, r1 = 7.75 + (CHEEK - 7.75) * (i + 1) / 7, rm = (r0 + r1) / 2, a = SOUTH + s * ST, [x, z] = polar(a, rm); walk.box({ x, z, w: r1 - r0 + 0.02, d: 0.99, ry: -a, y1: cheekTop(rm), name: 'cheek' }); }
  for (const a of columnAngles) { const [x, z] = polar(a, RV); walk.post({ x, z, r: 0.47, y0: TOP - 1, name: 'column' }); }
  const half = (w, r) => Math.asin((w / 2 - 0.05) / r), doors = [[SOUTH, DOOR.w], ...windows.map(a => [a, WINDOW.w])];
  walk.ring({ r: (RW + RO) / 2 - 0.05, t: WALL / 2 + 0.06, y0: 0, gaps: doors.map(([a, w]) => [a - half(w, RW), a + half(w, RW)]), name: 'wall' });
  // the terrace in the evening air, all the way round but for the foyer
  const o = Math.asin((FOYER.hw + 2 * FOYER.t) / RO), arc = [SOUTH + o * 0.8, SOUTH - o * 0.8 + TAU];
  walk.floor({ ring: [0, 0, RO - 0.02, EDGE], arc }, TOP, { name: 'terrace' }); { const g = Math.asin((FOYER.hw + FOYER.t) / RAIL); walk.ring({ r: RAIL, t: 0.24, y0: 0, y1: TOP + 1.1, gaps: [[SOUTH - g, SOUTH + g]], name: 'rail' }); }
  const F = FOYER, w = F.hw + F.t;
  walk.floor({ rect: [-F.hw, F.z0 - 0.4, F.hw, F.z1] }, TOP, { name: 'foyer' });
  for (const s of [-1, 1]) walk.box({ x: s * w, z: (F.z0 + F.z1) / 2, w: 2 * F.t, d: F.z1 - F.z0 + 0.6, y0: 0, name: 'foyer wall' });
  walk.box({ x: 0, z: F.z1 + F.t, w: 2 * w + 0.6, d: 2 * F.t, y0: 0, name: 'foyer end' });
}
export const CHEEK = 13.5, cheekTop = r => Math.min(TOP, Math.max(0, (r - SR0) / RUN * RISE)) + 0.78;
