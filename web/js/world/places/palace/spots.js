// WHERE SHE IS AT HOME, in every half of her palace.  Numbers are the half's own metres (plan.js); nothing here is drawn: the place hands this list to her
// (index.js, `lives`; web/js/figure/resident.js), for whoever meets her.   Names stay: her talk and her movements use them.
//
//   at: [x, z], y      where she STANDS for it, on free floor, before and after (only the old seats, pose 'sit', name the seat itself; new ones have `up`)
//   look: [x, z]       what she faces        pose: stand | sit | lean | lie | read | write | turn | paint | dance        home: where she is when one comes in
//   title, why         said plainly; a place without a reason makes her wander
//   use                for the movement maker, everything to the centimetre, heights over the half's zero (y included):
//     seat [x, y, z]   the middle of where she sits, on the cushion         edge [x, y, z]  the edge she sits down on first (thighs over it)
//     head, feet       lying: where the back of her head and her heels are  pillow [x, y, z] the top of the pillow      bed: height of the cover
//     rail             { y: top of the cap, a: [x, z], b: [x, z], out: [x, z] }  the stretch her forearms may rest on, and the way out over it
//     book, ink, desk  where the open book or the journal lies, the ink, the height of the table's top
//   other: [x, y, z]   the place beside it for the second one (a seat, a pillow, a stretch of rail)
//   walks              ways she can stroll in a half        TOUR (below)  the long walk through the house on which she leads a visitor
// A test (tests/js/palace.test.mjs) holds this table to plan.js; the builder of a half moves a spot only together with the thing it belongs to.
import { GOWN_STANDS } from './plan.js';

// a suite's bed (furnish.js) stands at -6.6, 0, -1.5 with its foot to the east (suites.js); these are its left side as one lies in it
const suite = seeing => ({
  receive: { at: [1.9, 1.3], y: 0, look: [0, 6], pose: 'stand', home: true, title: 'inside the suite', why: 'she shows a guest in here and leaves the rest to the room' },
  arch:    { at: [1.6, -6.6], y: 0, look: [1.6, -20], pose: 'stand', title: 'under its great arch', why: seeing },
  rail:    { at: [-2.0, -12.1], y: 0, look: [-2.0, -30], pose: 'lean', title: 'at the rail of the terrace', why: seeing, use: { rail: { y: 1.0, a: [-5.4, -13], b: [5.4, -13], out: [0, -1] } }, other: [-0.6, 0, -12.1] },
  bedside: { at: [-3.4, 0.6], y: 0, look: [0, -8], pose: 'lie', title: 'at the great bed', why: 'to try the bed before a guest does, and see what he will see from it', use: { bed: 0.62, edge: [-4.55, 0.62, -0.95], head: [-6.18, 0.62, -0.95], feet: [-4.55, 0.62, -0.95], pillow: [-6.18, 0.82, -0.95] }, other: [-6.18, 0.62, -2.05] },
});
export const SPOTS = {
  approach: {
    receive:   { at: [-2.4, 160.5], y: 0, look: [0, 168], pose: 'stand', home: true, title: 'at the head of the causeway', why: 'whoever comes from afar is met before the water, and she walks the whole way in with him' },
    island:    { at: [3.4, 104], y: 0, look: [0, 24], pose: 'stand', title: 'on the island half way', why: 'from there the whole house stands on its head in the water; she always stops for it' },
    gate:      { at: [2.2, 40.5], y: 0, look: [0, 60], pose: 'stand', title: 'inside the first great gate', why: 'she turns round there to see the way one has come' },
    boat:      { at: [-14.2, 102.9], y: 0, look: [-24, 104], pose: 'stand', title: 'at the landing of the small boat', why: 'the boat goes round the cliff to her gardens' },
    walks: { in: [[0, 158], [0, 113], [3.2, 104], [0, 92], [0, 56], [0, 40], [0, 28]] },
  },
  court: {
    receive:  { at: [-2.95, 7.0], y: 0, look: [1.25, 13.6], pose: 'stand', home: true, title: 'beside the long basin', why: 'from there she sees who comes in, and he sees her at once with her whole court behind her' },  // on the west walk of the basin, left of the axis he looks along
    welcome:  { at: [0, 12.9], y: 0, look: [0.6, 16], pose: 'stand', title: 'at the head of the basin', why: 'she goes to meet at the gate whoever is on the way' },  // at the head of the basin, facing who comes in at the gate
    basin:    { at: [-3.2, 0.4], y: 0, look: [0, 1.4], pose: 'stand', title: 'by the fountain', why: 'the water rises there; she stops on the crossing to look at it' },  // on the crossing, by the fountain
    door:     { at: [2.2, -15.0], y: 0, look: [0, -4], pose: 'stand', title: 'at the great door', why: 'from the door the whole court lies before her' },  // at the great door, the gold behind her
    vault:    { at: [2.6, -26.8], y: 0, look: [0, -24.6], pose: 'stand', title: 'in the honeycomb hall', why: 'the gold comes down there; she goes to stand in its light' },  // in the honeycomb hall, looking up into the light
    divan:    { at: [12.35, 2.3], y: 0, seat: 0.46, look: [0, -4], pose: 'sit', up: [11.6, 2.3], use: { seat: [12.50, 0.46, 2.12], edge: [12.18, 0.46, 2.12] }, other: [12.46, 0.46, 1.08] },  // on the divan in the east arcade, beside the visitor
    gallery:  { at: [11.45, 2.0], y: 7.2, look: [0, 0], pose: 'lean', title: 'on the gallery over the arcades', why: 'from up there the basin is one long mirror; she goes up to see who walks beside it', use: { rail: { y: 8.2, a: [10.65, -15], b: [10.65, 15], out: [-1, 0] } }, other: [11.45, 7.2, 3.3] },
    stair:    { at: [12.4, -12.6], y: 7.2, look: [14.7, -15], pose: 'stand', title: 'before the Roof Walk', why: 'the door to the roofs is there, and she likes to go first' },
    walks: { round: [[0, 13.6], [9.0, 14.2], [11.3, 8], [11.3, -13.4], [0, -14], [-11.3, -13.4], [-11.3, 13.4], [0, 13.6]] },
  },
  room: {
    receive:   { at: [0.9, 2.75], y: 0, look: [-1.5, 6.75], pose: 'stand', home: true, title: 'before her bed', why: 'whoever comes in finds her there, in the light that falls from the dome' },  // right of the way he looks
    threshold: { at: [0.7, 5.0], y: 0, look: [-1.2, 8.4], pose: 'stand', title: 'inside her door', why: 'she goes there to look who is coming' },  // inside her door
    window:    { at: [1.4, -5.0], y: 0, look: [0.2, -9], pose: 'stand', title: 'by the lattice', why: 'the moon comes in there' },  // by the lattice, the moon on her
    balcony:   { at: [1.6, -8.5], y: 0, look: [4, -16], pose: 'stand', title: 'at the rail', why: 'the sea lies under her balcony; she goes out to look over it' },  // at the rail, over the sea
    table:     { at: [2.75, 3.75], y: 0, seat: 0.24, look: [3.9, 3.3], pose: 'sit', up: [2.2, 4.6], use: { seat: [2.75, 0.30, 3.75], edge: [2.75, 0.30, 3.75], table: 0.49 }, other: [5.15, 0.30, 3.5] },  // on the amber cushion at the low table, across from the visitor
    bedside:   { at: [-1.62, 0.2], y: 0.34, seat: 0.80, look: [-5, 0.4], pose: 'sit', up: [-2.3, 0.2], use: { seat: [-1.24, 1.15, 0.2], edge: [-1.36, 1.14, 0.2] }, other: [-1.24, 1.15, -0.58] }, // on the foot of the bed
    // on the bed she lies with her head to its head (+x), her back and head on the linen pillow (bed.js); reading and writing she lies further down, so that elbow, book and journal are on the cover.
    // `head` and `feet` tell her line; her clips set her along it: lying her head rests at it, reading and writing about 0.3 m nearer the foot
    // (she sits down on its long side at `seat` and lies down from there, alive/abed.js; `other` is the pillow beside hers, `upBeside` where whoever lay there stands again)
    bed:       { at: [-0.3, 1.95], y: 0.17, look: [-0.3, 7], pose: 'lie', title: 'on her bed', why: 'the day ends there, under the stars of the dome', use: { seat: [-0.3, 1.17, 0.95], edge: [-0.3, 1.17, 1.30], bed: 1.17, head: [0.46, 1.36, 0.62], feet: [-1.02, 1.17, 0.62], pillow: [0.46, 1.36, 0.62] }, other: [0.46, 1.36, -0.62], upBeside: [-0.4, -1.95, 0.17] },
    // `seat`, `edge`: where she sits on its long side to read or write (alive/daily.js); her book and her journal lie at her left hand while she is away
    reading:   { at: [-0.3, 1.95], y: 0.17, look: [-0.3, 7], pose: 'read', title: 'on her bed with a book', why: 'she sits on its edge with a book in her lap, the stars of the dome over the page', use: { seat: [-0.3, 1.17, 0.95], edge: [-0.3, 1.17, 1.30], bed: 1.17, head: [0.28, 1.17, 0.62], feet: [-1.24, 1.17, 0.62], book: [-0.46, 1.17, 1.13], pillow: [0.46, 1.36, 0.62] }, other: [-1.1, 1.17, 1.14] },
    journal:   { at: [-0.95, 1.95], y: 0.17, look: [-0.95, 7], pose: 'write', title: 'on her bed with her journal', why: 'what the day was goes into the journal before she sleeps', use: { seat: [-0.95, 1.17, 0.95], edge: [-0.95, 1.17, 1.30], bed: 1.17, head: [0.32, 1.17, 0.62], feet: [-1.20, 1.17, 0.62], book: [0.07, 1.15, 0.99], pillow: [0.46, 1.36, 0.62] }, other: [-0.1, 1.17, 1.14] },
    rail:      { at: [2.7, -8.5], y: 0, look: [4, -30], pose: 'lean', title: 'by the rail of her balcony', why: 'the sea lies under it and the moon stands over it', use: { rail: { y: 0.92, a: [-6.6, -9.35], b: [6.6, -9.35], out: [0, -1] } }, other: [4.4, 0, -8.5] },
    handiwork: { at: [-5.3, 0.2], y: 0, look: [-7, 0], pose: 'stand', title: 'before the wall of lace', why: 'she runs her eyes along the plaster; every star in it was cut by hand' },
    walks: { round: [[0.8, 5.0], [-4.8, 4.4], [-5.2, -3.6], [0, -4.6], [5.2, -4.2], [0, -8.4]] },
  },
  roof: {
    receive:  { at: [15.4, -21.5], y: 7.2, look: [14, -17], pose: 'stand', home: true, title: 'on the first roof', why: 'she waits there until his eyes are used to so many stars' },
    dome:     { at: [24, -67.4], y: 7.2, look: [24, -48], pose: 'stand', title: 'behind the dome of the Heart', why: 'its star windows glow as large as doors from there' },
    sea:      { at: [-20.9, -48], y: 7.2, look: [-60, -48], pose: 'lean', title: 'at the edge over the sea', why: 'nothing stands between her and the horizon', use: { rail: { y: 8.2, a: [-22, -53], b: [-22, -43], out: [-1, 0] } }, other: [-20.9, 7.2, -46.6] },
    lookout:  { at: [52.8, -48], y: 7.2, look: [90, -80], pose: 'stand', title: 'on the lookout to the city', why: 'the lights of the city come up there, one by one' },
    walks: { round: [[14.2, -20], [14.2, -30], [6, -42], [-12, -48], [6, -54], [24, -67], [42, -54], [48, -48], [42, -42], [24, -29.4], [14.2, -20]] },
  },
  heart: {
    receive:  { at: [2.4, 6.0], y: 0, look: [0, 14], pose: 'stand', home: true, title: 'beside the star of the ways', why: 'whoever comes out of the dark passage finds her, and asks where to go' },
    star:     { at: [0, 3.2], y: 0, look: [0, -15], pose: 'turn', title: 'on the star of the ways', why: 'every point of the star names a door; she turns once and has them all' },
    north:    { at: [-3.4, -11.4], y: 0, look: [0, -30], pose: 'stand', title: 'before the Grand Hall', why: 'the first look down the Grand Hall is worth a pause' },
    west:     { at: [-12.4, 1.2], y: 0, look: [-16, 0], pose: 'stand', title: 'at the quiet side of the Heart', why: 'it is the one side without a door, so one hears the water there' },
    walks: { round: [[0, 11], [9, 6], [11, 0], [8, -8], [0, -11], [-8, -8], [-11, 0], [-8, 8], [0, 11]] },
  },
  hall: {
    receive:  { at: [-5.6, 24], y: 0, look: [0, 33], pose: 'stand', home: true, title: 'at the head of the long mirror', why: 'she receives there, with the whole hall behind her' },
    middle:   { at: [6.2, 0], y: 0, look: [0, 0], pose: 'stand', title: 'half way down the mirror', why: 'the gold of the vault lies in the water there' },
    arch:     { at: [-3.2, -30.6], y: 0, look: [0, -50], pose: 'stand', title: 'under the arch of the night', why: 'it is eighteen metres high and holds nothing but stars' },
    terrace:  { at: [2.2, -41.1], y: 0, look: [2.2, -70], pose: 'lean', title: 'on the terrace under the night', why: 'after the hall one needs the air', use: { rail: { y: 1.0, a: [-8.4, -42], b: [8.4, -42], out: [0, -1] } }, other: [3.6, 0, -41.1] },
    walks: { down: [[0, 27], [6.2, 20], [6.2, -20], [0, -27], [0, -38], [0, -27], [-6.2, -20], [-6.2, 20], [0, 27]] },
  },
  moon: {
    receive:  { at: [-11.6, 2.2], y: 0, look: [-20, 0], pose: 'stand', home: true, title: 'at the edge of the dancing floor', why: 'she opens the ball from there, and closes it' },
    dance:    { at: [0, 0], y: 0, look: [0, 8], pose: 'dance', title: 'under the eye of the dome', why: 'the gold falls on that one place; it asks to be danced on', use: { free: 11 }, other: [0, 0, 0.75] },
    turn:     { at: [5.4, -5.4], y: 0, look: [0, 0], pose: 'turn', title: 'on the outer stars', why: 'a gown is seen best when it turns' },
    banquet:  { at: [17.2, 2.8], y: 0, look: [0, 0], pose: 'stand', title: 'beside the way to the banquet', why: 'she looks whether the tables are ready' },
    walks: { round: [[-15, 0], [-10.6, 10.6], [0, 15], [10.6, 10.6], [15, 0], [10.6, -10.6], [0, -15], [-10.6, -10.6], [-15, 0]] },
  },
  banquet: {
    receive:  { at: [-11.4, 2.0], y: 0, look: [-16, 0], pose: 'stand', home: true, title: 'at the head of the tables', why: 'a hostess stands where the guests come in' },
    windows:  { at: [0, -6.6], y: 0, look: [0, -20], pose: 'stand', title: 'at the five arches', why: 'the lantern ships pass there' },
    terrace:  { at: [-6.6, -12.1], y: 0, look: [-6.6, -40], pose: 'lean', title: 'on the terrace over the city', why: 'to cool her face between two dances', use: { rail: { y: 1.0, a: [-13.4, -13], b: [13.4, -13], out: [0, -1] } }, other: [-5.2, 0, -12.1] },
  },
  gallery: {
    receive:  { at: [-53.4, 2.6], y: 0, look: [-60, 0], pose: 'stand', home: true, title: 'at the beginning of the worlds', why: 'from there one sees all the arches one behind the other, and she lets one look' },
    canyon:   { at: [-42, 22.1], y: 0, look: [-42, 60], pose: 'lean', title: 'over the canyon of the rainforest', why: 'the mist comes up to her hands', use: { rail: { y: 1.0, a: [-55.4, 23], b: [-28.6, 23], out: [0, 1] } }, other: [-40.6, 0, 22.1] },
    city:     { at: [1, -24.1], y: 0, look: [1, -60], pose: 'lean', title: 'over the old city', why: 'she knows which lamp belongs to whom, she says', use: { rail: { y: 1.0, a: [-13.4, -25], b: [15.4, -25], out: [0, -1] } }, other: [2.4, 0, -24.1] },
    desert:   { at: [75.1, 1.5], y: 0, look: [120, 0], pose: 'lean', title: 'before the red desert', why: 'the caravan is a string of lights there, and it never arrives while one watches', use: { rail: { y: 1.0, a: [76, -13.4], b: [76, 13.4], out: [1, 0] } }, other: [75.1, 0, 0.1] },
    middle:   { at: [30, 3.0], y: 0, look: [60, 0], pose: 'stand', title: 'in the middle of the promenade', why: 'the desert is framed by five arches from there' },
    walks: { along: [[-56, 0], [-42, 0], [-42, 17], [-42, 0], [1, 0], [1, -18], [1, 0], [40, 0], [66, 0]] },
  },
  guests: {
    receive:  { at: [-4.4, -8.2], y: 0, look: [-9, -14], pose: 'stand', home: true, title: 'in the court of the guests', why: 'whoever stays the night is met here and shown to a door' },
    fountain: { at: [2.6, 3.4], y: 0, look: [0, 0], pose: 'stand', title: 'by the fountain of the guests', why: 'it is the quietest water in the house' },
    divan:    { at: [-13.88, 3.45], y: 0, seat: 0.46, look: [-6, 3.7], pose: 'sit', up: [-12.9, 3.45], use: { seat: [-13.88, 0.46, 3.45], edge: [-13.56, 0.46, 3.45] }, other: [-13.88, 0.46, 4.55] },
    doors:    { at: [11.6, 0], y: 0, look: [15, 0], pose: 'stand', title: 'between two of the doors', why: 'she looks whether a light is on' },
    walks: { round: [[-9, -10], [10, -10], [11, 0], [10, 10], [-9, 10], [-9, -10]] },
  },
  rainforest: suite('the falls are loudest there, and the air is wet and green'),
  desert: suite('the dunes are still warm there after dark'),
  city: suite('the lantern ships pass so near that one could wave'),
  stars: suite('up and down are the same there: stars'),
  atelier: {
    receive:  { at: [6.0, 3.4], y: 0, look: [13, 5], pose: 'stand', home: true, title: 'inside the Atelier', why: 'she stops work when someone comes, and wipes her hands' },
    paint:    { at: [-3.0, -4.4], y: 0, look: [-4.2, -5.4], pose: 'paint', title: 'at the easel under the north arch', why: 'the light is even there; the picture is never quite done', use: { easel: { canvas: [-3.85, 1.45, -5.12], w: 0.9, h: 1.2 }, palette: 1.0 }, other: [-1.6, 0, -3.6] },
    drawing:  { at: [5.2, -4.8], y: 0, look: [5.2, -6], pose: 'write', title: 'at the drawing table', why: 'the plans of domes lie there; she corrects a curve', use: { desk: 0.92, book: [5.2, 0.92, -5.5], standing: true }, other: [6.6, 0, -4.8] },
    wall:     { at: [0.4, 6.2], y: 0, look: [0.4, 10], pose: 'stand', title: 'before the picture wall', why: 'what the Temple has made hangs there; she looks what is new' },
    balcony:  { at: [2.2, -13.1], y: 0, look: [2.2, -30], pose: 'lean', title: 'on the balcony of the north light', why: 'to rest her eyes from the colours', use: { rail: { y: 1.0, a: [-5.4, -14], b: [5.4, -14], out: [0, -1] } }, other: [3.6, 0, -13.1] },
  },
  gowns: {
    receive:  { at: [2.6, 3.0], y: 0, look: [0, 8], pose: 'stand', home: true, title: 'in the Hall of Gowns', why: 'she asks what the evening is, before she chooses' },
    step:     { at: [0, 0], y: 0.16, look: [0, -4.6], pose: 'turn', title: 'on the round step', why: 'when she has changed she turns there once, and sees herself three times in the mirror', use: { step: { y: 0.16, r: 1.1 }, mirror: [0, 0, -4.6] }, other: [0, 0, 3.4] },
    mirror:   { at: [0, -2.9], y: 0, look: [0, -4.6], pose: 'stand', title: 'before the three-leaved mirror', why: 'the last look before she goes out' },
    niches:   { at: [5.6, 0], y: 0, look: [9, 0], pose: 'stand', title: 'before the silk of the niches', why: 'behind each silk hangs one gown; she draws it aside with two fingers' },
    stands: GOWN_STANDS,
  },
  loggia: {
    receive:  { at: [17.4, -7.5], y: 0, look: [10.4, -8.6], pose: 'stand', home: true, title: 'in her loggia', why: 'half in the house and half over the sea: she is there more than anywhere' },
    rail:     { at: [15.1, -10.7], y: 0, look: [15.1, -40], pose: 'lean', title: 'at the rail of the middle arch', why: 'the moon stands in that arch', use: { rail: { y: 1.0, a: [13.6, -11.65], b: [16.6, -11.65], out: [0, -1] } }, other: [15.9, 0, -10.7] },
    corner:   { at: [20.8, -4.2], y: 0, look: [40, -4.2], pose: 'stand', title: 'round the corner of the house', why: 'the gardens begin there, one smells the jasmine' },
    writing:  { at: [11.9, -3.1], y: 0, look: [12.7, -1.4], pose: 'write', does: null, /* nobody can get between this chair and the table: she only stands here */ title: 'at her writing table', why: 'letters she answers by hand', use: { desk: 0.76, seat: [12.7, 0.46, -2.58], edge: [12.7, 0.46, -2.82], book: [12.7, 0.76, -2.10], ink: [12.28, 0.76, -1.97] }, other: [14.6, 0, -3.4] },
    window:   { at: [12.2, -4.6], y: 0, look: [12.7, -8], pose: 'read', title: 'in the window seat', why: 'a book, a cushion, and the sea when the book is done', use: { seat: [12.2, 0.49, -5.88], edge: [12.2, 0.49, -5.58], back: [11.55, 0.93, -6.0], book: [12.55, 0.74, -5.78] }, other: [13.3, 0.49, -5.88] },
    walks: { along: [[10.4, -9.1], [19.3, -9.1], [19.3, -3], [19.3, -9.1], [10.4, -9.1]] },
  },
  garden: {
    receive:  { at: [27.4, -7.4], y: 0, look: [23, -9], pose: 'stand', home: true, title: 'among her roses', why: 'she waits at the top, so that one goes down together' },
    jasmine:  { at: [48, -14.6], y: -3.2, look: [48, -30], pose: 'stand', title: 'under the jasmine', why: 'it is strongest there, an hour after dark' },
    pool:     { at: [69, -7.6], y: -6.4, look: [69, -13], pose: 'stand', title: 'at the moon pool', why: 'the moon is in it, and does not mind being looked at' },
    pavilion: { at: [69, -36.9], y: -6.4, look: [69, -60], pose: 'lean', title: 'in the pavilion over the cliff', why: 'the last place of the house; after it there is only the sea', use: { rail: { y: -5.4, a: [66.9, -38], b: [71.1, -38], out: [0, -1] } }, other: [70.3, -6.4, -36.9] },
    landing:  { at: [108, -27.6], y: -24.4, look: [110, -34], pose: 'stand', title: 'at the small boat', why: 'the boat is hers; she takes the oar herself' },
    walks: { down: [[25, -9], [38, -9], [48, -9], [58, -9], [64.6, -6.5], [69, -6.6], [74, -13], [69, -20], [69, -31]] },
  },
};

/** THE LONG WALK on which she leads a visitor through her house: [half, spot], in order.  Between two halves she goes through the door of the plan and waits inside it.
 *  About 1.1 km; `short` is about 320 m, the walk of ten minutes with its pauses. */
export const TOUR = {
  long: [['approach', 'receive'], ['approach', 'island'], ['approach', 'gate'], ['court', 'welcome'], ['court', 'basin'], ['court', 'vault'], ['heart', 'receive'], ['heart', 'star'], ['hall', 'receive'], ['hall', 'middle'], ['hall', 'arch'], ['moon', 'receive'], ['moon', 'dance'], ['banquet', 'windows'], ['moon', 'banquet'], ['heart', 'star'],
    ['gallery', 'receive'], ['gallery', 'canyon'], ['gallery', 'city'], ['gallery', 'desert'], ['guests', 'receive'], ['guests', 'fountain'], ['heart', 'north'], ['atelier', 'receive'], ['atelier', 'wall'], ['gowns', 'receive'], ['gowns', 'step'], ['room', 'receive'], ['room', 'balcony'], ['loggia', 'rail'], ['loggia', 'corner'], ['garden', 'receive'], ['garden', 'pool'], ['garden', 'pavilion']],
  short: [['court', 'vault'], ['heart', 'star'], ['hall', 'arch'], ['moon', 'dance'], ['heart', 'star'], ['gallery', 'receive'], ['gallery', 'city']],
};
