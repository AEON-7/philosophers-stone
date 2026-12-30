// THE GREAT PALACE, IN NUMBERS.  Every half, every room, every door.  No three.js here: the halves, the far likeness of the
// house (silhouette.js) and the tests all read this table.
import { withRealm } from '../../../stone/world.js';
//
// ONE HOUSE, MANY HALVES.  The house has one system of coordinates: metres, x east, z south, y up, the middle of the Court of the Long Basin
// at 0, 0.  A half is drawn alone, in numbers of its own: `at` is where its own 0, 0 lies in the house, `turn` how it is turned (degrees, like
// Object3D.rotation.y).  toHouse() and fromHouse() change one into the other.  Court, roof and approach use the house's own numbers.
//
// DOORS come in pairs (DOORS): one passes from the sill `at` of the one to three metres before the sill of the other.  A builder may move
// nothing here; what he builds round a door is his.  doorsOf(half) and arrivalsOf(half) are what a half returns as `doors` and `arrivals`.
export const WINGS = {
  approach: 'The Approach', halls: 'The Grand Hall and the Hall of the Moon', arts: 'The Heart, the Atelier and the Hall of Gowns',
  vistas: 'The Gallery of the Worlds', guests: 'The Guest Wing', private: 'Her Own Rooms and the Gardens of the Sea Stair',
};
const S = Math.SQRT1_2, T8 = Math.PI / 8;
/** A regular polygon whose sides stand at angle 0, 360/n, ... : r is from the middle to the middle of a side. */
export const ngon = (n, r, x = 0, z = 0) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2, R = r / Math.cos(Math.PI / n); return [x + Math.cos(a) * R, z + Math.sin(a) * R]; });
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// Where the floor of one open room goes on into another there is no rail between them; walls need a gap to be said.
// rooms: { name, p: the floor's outline, y, h: height of the walls (0: open air, a rail instead), free: [side, ...] sides without wall or rail (0 = first to second point) }
// gaps:  { at: [x, z], w, h }  openings between rooms of the same half, and the great arches to the vistas (`rail: true`: one does not go through)
// stairs: { from, to, width }   wet: water nobody steps into (walk shapes)
export const HALVES = {
  approach: { wing: 'approach', title: 'The Causeway', file: 'approach.js', at: [0, 0, 0], turn: 0, size: '32 x 155',
    what: 'a causeway over still water, an island half way, the first great gate, the forecourt; the whole house doubled in the water',
    rooms: [{ name: 'forecourt', p: rect(-16, 24.8, 16, 44), y: 0, h: 0 }, { name: 'the first great gate', p: rect(-4, 44, 4, 52), y: 0, h: 12 }, { name: 'causeway', p: rect(-4, 52, 4, 93), y: 0, h: 0 }, { name: 'the island', p: ngon(8, 11, 0, 104), y: 0, h: 0 }, { name: 'causeway', p: rect(-4, 115, 4, 154), y: 0, h: 0 }, { name: 'the far shore', p: ngon(8, 12, 0, 166), y: 0, h: 0 }, { name: 'landing of the small boat', p: rect(-17, 102, -11, 106), y: 0, h: 0 }],
    gaps: [{ at: [0, 44], w: 5, h: 8 }, { at: [0, 52], w: 5, h: 8 }],
    spawn: { at: [0, 168], look: [0, 12, 0] } },
  court: { wing: 'approach', title: 'The Court of the Long Basin', file: 'court.js, garden.js, upper.js', at: [0, 0, 0], turn: 0, size: '26 x 32, hall 11 x 11', built: true,
    what: 'the court known today with the honeycomb hall; upper galleries over the arcades, stair towers in the south corners' },
  roof: { wing: 'approach', title: 'The Roof Walk', file: 'roof.js', at: [0, 0, 0], turn: 0, size: '74 x 54', floor: 7.2,
    what: 'a walk among the domes and the chimneys of light, round the dome of the Heart, the sea beyond',
    rooms: [{ name: 'the first roof', p: rect(11.6, -31.5, 16.8, -15.6), y: 7.2, h: 0 }, { name: 'round the dome of the Heart', ring: [24, -48, 16.5, 21.5], y: 7.2, h: 0 }, { name: 'the terrace of the chimneys of light', p: rect(-22, -54, 5, -42), y: 7.2, h: 0 }, { name: 'the lookout to the city', p: rect(43, -54, 54, -42), y: 7.2, h: 0 }],
    spawn: { at: [14.2, -20], look: [24, 14, -48] } },
  heart: { wing: 'arts', title: 'The Heart of the House', file: 'heart.js', at: [24, 0, -48], turn: 0, size: '30 across, 18 high',
    what: 'the clear heart: eight sides, eight arches, one star in the floor whose points name the ways; reached by a low dark passage from the honeycomb hall',
    rooms: [{ name: 'the heart', p: ngon(8, 15), y: 0, h: 9 }, { name: 'the dark passage', p: rect(-1.9, 15, 1.9, 21.6), y: 0, h: 4.4 }, { name: 'the dark passage', p: rect(-14.6, 21.6, 1.9, 25.2), y: 0, h: 4.4 }],
    gaps: [{ at: [0, 15], w: 3, h: 3.8 }, { at: [0, 21.6], w: 3.8, h: 4.2 }],
    spawn: { at: [0, 11.6], look: [0, 3.2, -15] } },
  hall: { wing: 'halls', title: 'The Grand Hall', file: 'grandhall.js', at: [24, 0, -99], turn: 0, size: '26 x 66, 24 high',
    what: 'the audience hall: two storeys of horseshoe arches, stalactites of gold, a long mirror of water, and one arch eighteen metres high, open to the night',
    rooms: [{ name: 'the grand hall', p: rect(-13, -33, 13, 33), y: 0, h: 20 }, { name: 'the terrace under the night', p: rect(-9, -42, 9, -33), y: 0, h: 0 }],
    gaps: [{ at: [0, -33], w: 11, h: 18 }], wet: [{ rect: [-3, -20, 3, 20] }],
    spawn: { at: [0, 29], look: [0, 6, -33] } },
  moon: { wing: 'halls', title: 'The Hall of the Moon', file: 'moonhall.js', at: [65, 0, -89], turn: 0, size: '40 across (50 with the alcoves), 22 high',
    what: 'the round ballroom under a dome of pearl shell; "Open the ball" turns its quiet hour into the festive one',
    rooms: [{ name: 'the hall of the moon', p: ngon(24, 20), y: 0, h: 11 }, { name: 'way to the grand hall', p: rect(-24.4, -2, -19.6, 2), y: 0, h: 5 }, { name: 'way to the banquet', p: rect(19.6, -2, 24.4, 2), y: 0, h: 5 }, { name: 'way to the heart', p: [[-12.75, 15.58], [-15.58, 12.75], [-18.67, 15.84], [-15.84, 18.67]], y: 0, h: 5 }],
    gaps: [{ at: [-20, 0], w: 3.4, h: 4.6 }, { at: [20, 0], w: 3.4, h: 4.6 }, { at: [-20 * S, 20 * S], w: 3.4, h: 4.6 }, { at: [-19.6, 0], w: 3.4, h: 4.6 }, { at: [19.6, 0], w: 3.4, h: 4.6 }],
    wet: [], spawn: { at: [-15.2, 0], look: [0, 6, 0] } },
  banquet: { wing: 'halls', title: 'The Banquet Room', file: 'banquet.js', at: [107, 0, -89], turn: 0, size: '32 x 16, 8 high',
    what: 'long tables beside the ballroom; laid when the ball is open; five arches to a terrace over the city',
    rooms: [{ name: 'the banquet room', p: rect(-16, -8, 16, 8), y: 0, h: 8 }, { name: 'its terrace', p: rect(-14, -13, 14, -8), y: 0, h: 0 }],
    gaps: [-11, -5.5, 0, 5.5, 11].map(x => ({ at: [x, -8], w: 4, h: 6 })), spawn: { at: [-12.6, 0], look: [10, 2.4, -4] } },
  atelier: { wing: 'arts', title: 'The Atelier', file: 'atelier.js', at: [-11, 0, -74], turn: 0, size: '26 x 20, 11 high',
    what: 'the studio: a great north arch, a roof of glass and cedar, everything one makes with; the picture wall holds what the Temple has really made',
    rooms: [{ name: 'the atelier', p: rect(-13, -10, 13, 10), y: 0, h: 9 }, { name: 'the balcony of the north light', p: rect(-6, -14, 6, -10), y: 0, h: 0 }],
    gaps: [{ at: [0, -10], w: 9, h: 8.4 }], spawn: { at: [9.6, 5], look: [-6, 3.4, -9] } },
  gowns: { wing: 'arts', title: 'The Hall of Gowns', file: 'gowns.js', at: [-14.2, 0, -49.8], turn: 0, size: '16.4 across, 10 high',
    what: 'her wardrobe: an octagon with twelve deep niches behind silk, a three-leaved mirror, the round step where she turns',
    rooms: [{ name: 'the hall of gowns', p: ngon(8, 8.2), y: 0, h: 7 }, { name: 'the silk passage', p: rect(-1.6, 8.2, 1.6, 12.6), y: 0, h: 4.2 }],
    gaps: [{ at: [0, 8.2], w: 2.6, h: 3.8 }], spawn: { at: [0, 5.6], look: [0, 2.2, -4] } },
  gallery: { wing: 'vistas', title: 'The Gallery of the Worlds', file: 'gallery.js, vistas.js', at: [104, 0, -48], turn: 0, size: '120 x 18, 16 high, three terraces',
    what: 'the promenade: colossal arches, and behind each a world: the canyon of the rainforest, the ancient and advanced city, the red desert',
    rooms: [{ name: 'the promenade', p: rect(-60, -9, 60, 9), y: 0, h: 14 }, { name: 'the canyon terrace', p: rect(-56, 9, -28, 23), y: 0, h: 0 }, { name: 'the city terrace', p: rect(-14, -25, 16, -9), y: 0, h: 0 }, { name: 'the desert terrace', p: rect(60, -14, 76, 14), y: 0, h: 0 }],
    gaps: [{ at: [-51, 9], w: 7.4, h: 11 }, { at: [-42, 9], w: 7.4, h: 11 }, { at: [-33, 9], w: 7.4, h: 11 }, { at: [-8, -9], w: 7.4, h: 11 }, { at: [1, -9], w: 7.4, h: 11 }, { at: [10, -9], w: 7.4, h: 11 }, { at: [60, 0], w: 13, h: 13 }],
    spawn: { at: [-56, 0], look: [40, 5, 0] } },
  guests: { wing: 'guests', title: 'The Court of the Guests', file: 'guestcourt.js', at: [84, 0, -2], turn: 0, size: '30 x 30',
    what: 'a quiet court with a fountain, tea, divans and a fire; four doors with plates',
    rooms: [{ name: 'the court of the guests', p: rect(-15, -15, 15, 15), y: 0, h: 7 }], spawn: { at: [-9, -11.4], look: [2, 1.6, 3] } },
  rainforest: suite([76.5, 0, 23], 180, 'The Rainforest Suite', 'rainforest', 'green light, orchids, the sound of the falls; its arch opens on the canyon'),
  desert: suite([109, 0, 5.5], -90, 'The Desert Suite', 'desert', 'rose and copper, wool and brass, a sky full of stars; its arch opens on the dunes'),
  city: suite([109, 0, -9.5], -90, 'The City Suite', 'city', 'white and lapis, lantern ships passing; its arch opens on the glowing domes'),
  stars: suite([91.5, 0, 23], 180, 'The Suite of the Sea of Stars', 'stars', 'pearl and midnight blue; its arch opens on a still sea that holds every star'),
  room: { wing: 'private', title: 'Her Room', file: 'room.js, bed.js, deco.js', at: [-22.7, 0, -32.6], turn: 90, size: '14 x 12', built: true, what: 'her room as it is, its bed fit to lie on; its balcony opens to the loggia, its passage to the Hall of Gowns' },
  loggia: { wing: 'private', title: 'Her Loggia over the Sea', file: 'loggia.js', at: [-22.7, 0, -32.6], turn: 90, size: '13 x 4.6 and 4.6 x 5.4; cabinet 7.4 x 4.8',
    what: 'five arches round the corner of the house, a rail to lean on, the writing cabinet and its window seat',
    rooms: [{ name: 'the loggia', p: rect(8.6, -11.4, 21.6, -6.8), y: 0, h: 5.6 }, { name: 'round the corner', p: rect(17, -6.8, 21.6, -1.4), y: 0, h: 5.6 }, { name: 'the writing cabinet', p: rect(9, -6.2, 16.4, -1.4), y: 0, h: 4.6 }],
    gaps: [{ at: [10.6, -11.4], w: 3, h: 4.6, rail: true }, { at: [15.1, -11.4], w: 3, h: 4.6, rail: true }, { at: [19.6, -11.4], w: 3, h: 4.6, rail: true }, { at: [21.6, -4.2], w: 3, h: 4.6, rail: true }, { at: [19.3, -6.8], w: 3.6, h: 4.8 }, { at: [16.4, -3.8], w: 2.6, h: 3.6 }, { at: [17, -3.8], w: 2.6, h: 3.6 }],
    spawn: { at: [12, -9.1], look: [17, 1.5, -20] } },
  garden: { wing: 'private', title: 'The Gardens of the Sea Stair', file: 'seagarden.js', at: [-22.7, 0, -32.6], turn: 90, size: '95 x 36, 24 deep',
    what: 'terraces stepping down with rills, roses and cypresses, the moon pool, a pavilion over the cliff, a landing with a small boat',
    rooms: [{ name: 'the rose terrace', p: rect(23, -16, 35, -2), y: 0, h: 0 }, { name: 'the jasmine terrace', p: rect(41, -18, 55, -2), y: -3.2, h: 0 }, { name: 'the terrace of the moon pool', p: rect(61, -22, 77, -4), y: -6.4, h: 0 }, { name: 'the way to the pavilion', p: rect(67, -26, 71, -22), y: -6.4, h: 0 }, { name: 'the pavilion over the cliff', p: ngon(8, 6, 69, -32), y: -6.4, h: 0 }, { name: 'the first rest', p: rect(87, -12, 92, -6), y: -11.8, h: 0 }, { name: 'the second rest', p: rect(87, -28, 92, -23), y: -17.8, h: 0 }, { name: 'the landing', p: rect(104, -30, 116, -21), y: -24.4, h: 0 }],
    stairs: [{ from: [41, -3.2, -9], to: [35, 0, -9], width: 4 }, { from: [61, -6.4, -9], to: [55, -3.2, -9], width: 4 }, { from: [87, -11.8, -9], to: [77, -6.4, -9], width: 3.4 }, { from: [89.5, -17.8, -23], to: [89.5, -11.8, -12], width: 3.4 }, { from: [104, -24.4, -25.5], to: [92, -17.8, -25.5], width: 3.4 }],
    wet: [{ disc: [69, -13, 3.6] }], spawn: { at: [27, -9.1], look: [60, -3, -14] } },
};
/** The four suites share one plan: in at the south (z = 8), the great arch to the world at the north (z = -8), a terrace before it. */
function suite(at, turn, title, vista, what) {
  return { wing: 'guests', title, file: 'suites.js', at, turn, size: '14 x 16, terrace 12 x 5', vista, what, rooms: [{ name: 'the suite', p: rect(-7, -8, 7, 8), y: 0, h: 6.4 }, { name: 'its terrace', p: rect(-6, -13, 6, -8), y: 0, h: 0 }], gaps: [{ at: [0, -8], w: 6, h: 5.6 }], spawn: { at: [0, 5], look: [0, 2.2, -10] } };
}

// ---- the doors, in pairs.  at: the middle of the sill, in the half's own numbers; out: from the door to who stands before it; w, h: clear width and height
export const DOORS = [
  { w: 2.5, h: 4.0, a: ['approach', [0, 0, 24.6], [0, 1]], b: ['court', [0, 0, 23.05], [0, -1]], was: { b: 2.1 } },
  { w: 3.0, h: 3.6, a: ['approach', [-17.2, 0, 104], [1, 0], 'The small boat, to the gardens'], b: ['garden', [110, -24.4, -30.2], [0, 1], 'The small boat, to the causeway'] },
  { w: 2.5, h: 4.0, a: ['court', [7.6, 0, -24.6], [-1, 0]], b: ['heart', [-14.8, 0, 23.4], [1, 0]] },
  { w: 2.5, h: 2.8, a: ['court', [14.7, 7.2, -14.9], [0, 1]], b: ['roof', [14.2, 7.2, -15.4], [0, -1]] },
  { w: 2.5, h: 4.0, a: ['court', [-7.6, 0, -24.6], [1, 0]], b: ['room', [-8.0, 0, 15.05], [0, -1]], was: { a: 2.1, b: 2.1 } },
  { w: 2.5, h: 3.4, a: ['heart', [-15.2 * S, 0, 15.2 * S], [S, -S], 'The stair to the Roof Walk'], b: ['roof', [24, 7.2, -26.3], [0, -1], 'The stair down to the Heart'] },
  { w: 5.0, h: 8.0, a: ['heart', [0, 0, -15.2], [0, 1]], b: ['hall', [0, 0, 33.2], [0, -1]] },
  { w: 4.0, h: 6.4, a: ['heart', [15.2, 0, 0], [-1, 0]], b: ['gallery', [-60.2, 0, 0], [1, 0]] },
  { w: 3.4, h: 5.2, a: ['heart', [15.2 * S, 0, -15.2 * S], [-S, S]], b: ['moon', [-24.6 * S, 0, 24.6 * S], [S, -S]] },
  { w: 3.0, h: 4.6, a: ['heart', [15.2 * S, 0, 15.2 * S], [-S, -S]], b: ['guests', [-9, 0, -15.2], [0, 1]] },
  { w: 3.0, h: 4.6, a: ['heart', [-15.2 * S, 0, -15.2 * S], [S, S]], b: ['atelier', [13.2, 0, 5], [-1, 0]] },
  { w: 3.4, h: 5.2, a: ['hall', [13.2, 0, 10], [-1, 0]], b: ['moon', [-24.6, 0, 0], [1, 0]] },
  { w: 3.4, h: 5.2, a: ['moon', [24.6, 0, 0], [-1, 0]], b: ['banquet', [-16.2, 0, 0], [1, 0]] },
  { w: 2.5, h: 3.8, a: ['atelier', [-3.2, 0, 10.2], [0, -1]], b: ['gowns', [0, 0, -8.4], [0, 1]] },
  { w: 2.5, h: 3.8, a: ['gowns', [0, 0, 12.8], [0, -1]], b: ['room', [3.5, 0, 8.5], [-1, 0]] },
  { w: 2.3, h: 4.0, a: ['room', [7.7, 0, -7.95], [-1, 0]], b: ['loggia', [8.4, 0, -8.3], [1, 0]] },
  { w: 3.0, h: 4.2, a: ['loggia', [21.8, 0, -9.1], [-1, 0]], b: ['garden', [22.8, 0, -9.1], [1, 0]] },
  { w: 3.0, h: 4.6, a: ['gallery', [-14, 0, 9.2], [0, -1]], b: ['guests', [6, 0, -15.2], [0, 1]] },
  { w: 2.6, h: 4.2, a: ['guests', [-7.5, 0, 15.2], [0, -1]], b: ['rainforest', [0, 0, 8.2], [0, -1]] },
  { w: 2.6, h: 4.2, a: ['guests', [7.5, 0, 15.2], [0, -1]], b: ['stars', [0, 0, 8.2], [0, -1]] },
  { w: 2.6, h: 4.2, a: ['guests', [15.2, 0, -7.5], [-1, 0]], b: ['city', [0, 0, 8.2], [0, -1]] },
  { w: 2.6, h: 4.2, a: ['guests', [15.2, 0, 7.5], [-1, 0]], b: ['desert', [0, 0, 8.2], [0, -1]] },
];
/** Doors out of the house: [half, to, at, out, w, h]. */
export const OUTER = [
  { half: 'approach', to: '#/hall', at: [0, 0, 178.4], out: [0, -1], w: 3, h: 4.6 },
  { half: 'court', to: 'musichall', at: [-11.3, 0, -17.5], out: [0, 1], w: 2.1, h: 4 },
  { half: 'court', to: 'library', at: [11.3, 0, -17.5], out: [0, 1], w: 2.1, h: 4 },
];
const sides = d => [[d.a, d.b, d.was?.a], [d.b, d.a, d.was?.b]], IN = 3.0;
/** What a half returns as `doors`: its doors inside the house and out of it.  One goes through 0.9 m from the middle of the sill, more at a wide door. */
export function doorsOf(half) {
  const l = []; for (const d of DOORS) for (const [m, o, w] of sides(d)) if (m[0] === half) l.push({ to: { half: o[0] }, at: m[1], out: m[2], w: w || d.w, h: d.h, r: d.w > 3.9 ? 1.4 : 0.9, stand: 3.0, ...(m[3] ? { title: m[3] } : {}) });
  for (const d of OUTER) if (d.half === half) l.push({ id: 'door-' + (d.to === '#/hall' ? 'home' : d.to), to: d.to === '#/hall' || withRealm(d.to) ? d.to : '#/hall', at: d.at, out: d.out, w: d.w, h: d.h, r: 0.9 }); return l;
}
/** What a half returns as `arrivals`: three metres inside the door one came by, the back to it. */
export function arrivalsOf(half) {
  const r = {}; for (const d of DOORS) for (const [m, o] of sides(d)) if (m[0] === half) { const [x, y, z] = m[1], [a, b] = m[2]; r[o[0]] = { at: [x + a * IN, z + b * IN, y], look: [x + a * 14, y + 2.0, z + b * 14] }; } return r;
}
/** Where the twelve stands of the Hall of Gowns are: { id, at: [x, z] the middle of its niche, look: [x, z] outward into the hall }.  Niches 2.6 m wide, 1.5 m deep, their floor 0.12 m high. */
export const GOWN_STANDS = [0, 1, 3, 4, 5, 7].flatMap((k, j) => [-1.55, 1.55].map((s, i) => { const a = k * Math.PI / 4, c = Math.cos(a), n = Math.sin(a), R = 9.0; return { id: 'gown-' + (j * 2 + i + 1), at: [+(c * R - n * s).toFixed(3), +(n * R + c * s).toFixed(3)], y: 0.12, look: [+(c * 3 - n * s).toFixed(3), +(n * 3 + c * s).toFixed(3)] }; }));

const frame = h => { const f = HALVES[h], t = f.turn * Math.PI / 180; return [f.at, Math.cos(t), Math.sin(t)]; };
/** [x, z] or [x, y, z] of a half -> the same in the house.  And back. */
export const toHouse = (h, p) => { const [[X, Y, Z], c, s] = frame(h), x = p[0], z = p[p.length - 1], q = [X + x * c + z * s, Z - x * s + z * c]; return p.length > 2 ? [q[0], p[1] + Y, q[1]] : q; };
export const fromHouse = (h, p) => { const [[X, Y, Z], c, s] = frame(h), x = p[0] - X, z = p[p.length - 1] - Z, q = [x * c - z * s, x * s + z * c]; return p.length > 2 ? [q[0], p[1] - Y, q[1]] : q; };
/** The way a direction [x, z] of a half points in the house. */
export const dirToHouse = (h, d) => { const [, c, s] = frame(h); return [d[0] * c + d[1] * s, -d[0] * s + d[1] * c]; };
