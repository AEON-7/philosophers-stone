// THE ROOMS OF A GREAT HOUSE, BY NAME: so that "take me to the ballroom" finds the Hall of the Moon, from anywhere in the realm.  Only a house whose halves
// one asks for by name stands here; a place of one or two halves needs no line.  Pure data, no three.js: the lists of the interface, the talk and the node tests read it.
//
//   ROOMS[<id of the place>][<half>] = [title, sheet name, other names, words for the search]
//     title        as the half is called in the place itself (its HALVES)
//     sheet name   what a persona is told to write: [[go ballroom]].  A word that speaks for itself, and no name of a place (server/sheet.py, NAMES) or of a spot
//     other names  what a model or a visitor may say instead; small letters, '-' between words
// realm/facts/<address>.json, `rooms`, tells the server the sheet names; tests/js/rooms.test.mjs holds both together.
export const ROOMS = {};

const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), bare = s => slug(s).split('-').filter(w => !/^(the|a|an|of|to|at|in)$/.test(w)).join('-');
/** Every name of every room: Map(name without its small words -> { place, half, title, name }). */
const all = new Map(); for (const [place, rs] of Object.entries(ROOMS)) for (const [half, [title, name, also]] of Object.entries(rs)) for (const k of [title, name, ...also]) all.set(bare(k), { place, half, title, name });
/** The room somebody means, or null.  Only a whole name counts: "hall" or "suite" is no room's.   */
export const roomNamed = text => all.get(bare(text)) || null;
/** What a half of a place is called there, or ''. */
export const roomTitle = (place, half) => ROOMS[place]?.[half]?.[0] || '';
/** Everything a room may be called. */
export const roomWords = (place, half) => { const r = ROOMS[place]?.[half]; return r ? [r[0], r[1], ...r[2]] : []; };
/** Every room as a row: { place, half, title, name, keys }: the words it is found by. */
export const roomRows = place => Object.entries(ROOMS[place] || {}).map(([half, [title, name, also]]) => ({ place, half, title, name, keys: [title, ...[name, ...also].map(k => k.replace(/-/g, ' '))] }));
