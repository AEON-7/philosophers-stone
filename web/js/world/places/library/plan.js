// THE GRAND LIBRARY IN NUMBERS.  Everything that stands and everything one walks on is taken from here, so that stone and feet agree.
// Metres; -Z is north, the great door lies in the south.  Angles are atan2(z, x).
//   the bowl     six rings of book walls, R[k] from the axis, H high each; terrace k (1..5) is the walk at the foot of ring k, at height H k
//   the rim      a ring gallery on top of the last wall, 39 m up, under the columns that carry the dome
//   the ways     four slots cut through the bowl to the outside: east 0, south (the Cleft, the great door), west, north (the great stair)
export const TAU = Math.PI * 2;
export const R = [34, 44, 54, 64, 74, 84], H = 6.5, BAYS = 24, SUB = [3, 3, 5, 5, 5, 7], WAY = 4.45, WAYS = [0, 6, 12, 18];
export const SKY = 47, DOME = 86, CROWN = 109, EYE = 11, RIM = H * 6, END = 96;
export const wayAngle = q => WAYS[q] * TAU / BAYS;
export const EAST = 0, SOUTH = 1, WEST = 2, NORTH = 3;
/** Which alcoves have a lamp in them. */
export const lit = (k, i) => { const x = Math.sin((i + 1) * 12.9898 + (k + 1) * 78.233) * 43758.5453; return x - Math.floor(x) < [0.85, 0.75, 0.68, 0.60, 0.55, 0.50][k]; };
/** The four arcs of a ring of radius r that the ways leave standing. */
export const arcs = r => { const g = Math.asin(WAY / r); return WAYS.map(w => [w * TAU / BAYS + g, (w + 6) * TAU / BAYS - g]); };
/** The point r out along way q and s to its side, as [x, z]. */
export const inWay = (q, r, s) => { const a = wayAngle(q), c = Math.round(Math.cos(a)), n = Math.round(Math.sin(a)); return [c * r - n * s, n * r + c * s]; };
/** Of a point: how far out along way q, and how far to its side. */
export const ofWay = (q, x, z) => { const a = wayAngle(q), c = Math.round(Math.cos(a)), n = Math.round(Math.sin(a)); return [x * c + z * n, -x * n + z * c]; };

// THE GREAT STAIR, in the north way: six flights of 33 steps, and between them landings that open on the terraces to both sides
export const FLIGHTS = 6, STEPS = 33, RUN = 8.4, LAND = 1.6, FOOT = 26;                // flight k (0..5) starts FOOT + 10 k from the axis
export const flight = k => ({ r0: FOOT + 10 * k, r1: FOOT + 10 * k + RUN, y0: H * k, y1: H * (k + 1) });
export const landing = k => ({ r0: FOOT + 10 * (k - 1) + RUN, r1: FOOT + 10 * k, y: H * k });   // before terrace k = 1..5

// THE TRIBUNE: the round balcony on the fifth terrace, and the high step behind it from which the bowl is best seen
export const T = { a: -0.418, r: 74.4, R: 4.4, y: H * 5 }; T.x = Math.cos(T.a) * T.r; T.z = Math.sin(T.a) * T.r;
export const VIEW = { a: -0.34, r: 80, y: 36.7 }; VIEW.x = Math.cos(VIEW.a) * VIEW.r; VIEW.z = Math.sin(VIEW.a) * VIEW.r; VIEW.look = [-46, 55.5, -34]; VIEW.fov = 76.5;

// OUTSIDE.  The water is at 0 there, the quay and the hall's floor Q above it; inside, the floor is 0 and the water -Q.
export const Q = 2.4, DRUM = 95, SHORE = 201;
export const SEAVIEW = { pos: [15, 3.6, 330], look: [-8, 53, 60], fov: 58 };
