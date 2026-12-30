// THE ROOMS OF A GREAT HOUSE, BY NAME: so that "take me to the ballroom" finds the Hall of the Moon, from anywhere in the realm.  Only a house whose halves
// one asks for by name stands here; a place of one or two halves needs no line.  Pure data, no three.js: the lists of the interface, the talk and the node tests read it.
//
//   ROOMS[<id of the place>][<half>] = [title, sheet name, other names, words for the search]
//     title        as the half is called in the place itself (its HALVES)
//     sheet name   what a persona is told to write: [[go ballroom]].  A word that speaks for itself, and no name of a place (server/sheet.py, NAMES) or of a spot
//     other names  what a model or a visitor may say instead; small letters, '-' between words
// realm/facts/<address>.json, `rooms`, tells the server the sheet names; tests/js/rooms.test.mjs holds both together.
import { withRealm } from '../../stone/world.js';
import { parts, titles } from './thoth/words.js';
const river = Object.fromEntries(Object.entries(titles).map(([half, title]) => [
  half, [title, 'thoth-' + half, parts.filter(p => p[0] === half).flatMap(p => p[2].split('|')).map(w => w.replaceAll(' ', '-'))],
]));
const palace = {
    approach: ['The Causeway', 'causeway', ['approach', 'great-gate', 'still-water', 'lake', 'island']],
    court: ['The Court of the Long Basin', 'basin-court', ['long-basin', 'courtyard', 'orange-court', 'honeycomb-hall']],
    roof: ['The Roof Walk', 'roof-walk', ['roof', 'roofs', 'rooftop', 'rooftops']],
    heart: ['The Heart of the House', 'heart-of-the-house', ['palace-heart', 'star-of-the-ways']],
    hall: ['The Grand Hall', 'grand-hall', ['audience-hall', 'long-mirror']],
    moon: ['The Hall of the Moon', 'ballroom', ['moon-hall', 'ball-room', 'dance-hall', 'dancing-hall', 'dance-floor', 'ball', 'gala', 'gala-ball']],
    banquet: ['The Banquet Room', 'banquet-room', ['banquet-hall', 'banquet', 'dining-room', 'dining-hall']],
    gallery: ['The Gallery of the Worlds', 'gallery-of-worlds', ['world-gallery', 'gallery', 'promenade', 'vistas']],
    guests: ['The Court of the Guests', 'guest-court', ['guest-wing', 'guest-rooms', 'guest-room', 'guest-suites', 'suites', 'guests-court']],
    rainforest: ['The Rainforest Suite', 'rainforest-suite', []],
    desert: ['The Desert Suite', 'desert-suite', []],
    city: ['The City Suite', 'city-suite', []],
    stars: ['The Suite of the Sea of Stars', 'star-suite', ['stars-suite', 'sea-of-stars']],
    atelier: ['The Atelier', 'atelier', ['studio', 'art-studio', 'design-studio', 'painting-room']],
    gowns: ['The Hall of Gowns', 'hall-of-gowns', ['gowns', 'gown-hall', 'wardrobe', 'dressing-room']],
    room: ['Her Room', 'bedroom', ['her-room', 'bedchamber', 'her-chamber', 'celinas-room']],
    loggia: ['Her Loggia over the Sea', 'loggia', ['her-loggia', 'writing-cabinet', 'writing-room']],
    garden: ['The Gardens of the Sea Stair', 'sea-gardens', ['gardens', 'garden', 'sea-garden', 'rose-garden', 'rose-terrace', 'sea-stair', 'moon-pool', 'pavilion']],
};
export const ROOMS = { ...(withRealm('celina') ? { celina: palace } : {}), ...(withRealm('thoth') ? { thoth: river } : {}) };

const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), bare = s => slug(s).split('-').filter(w => !/^(the|a|an|of|to|at|in)$/.test(w)).join('-');
/** Every name of every room: Map(name without its small words -> { place, half, title, name }). */
const all = new Map(); for (const [place, rs] of Object.entries(ROOMS)) for (const [half, [title, name, also]] of Object.entries(rs)) for (const k of [title, name, ...also]) all.set(bare(k), { place, half, title, name });
/** The room somebody means, or null.  Only a whole name counts: "hall" or "suite" is no room's.   */
export const roomNamed = text => all.get(bare(text)) || null;
/** Halves of smaller houses that one can be taken to straight away (server/sheet.py, NAMES; alive/wish.js, PARTS): only what they are called, so that he is told where he is going. */
const HALVES = { einstein: { room: 'The Professor\u2019s Room', square: 'The Square by the Lake' }, tesla: { works: 'The Workshop' } };
/** What a half of a place is called there, or ''. */
export const roomTitle = (place, half) => ROOMS[place]?.[half]?.[0] || HALVES[place]?.[half] || '';
/** Everything a room may be called. */
export const roomWords = (place, half) => { const r = ROOMS[place]?.[half]; return r ? [r[0], r[1], ...r[2]] : []; };
/** Every room as a row: { place, half, title, name, keys }: the words it is found by. */
export const roomRows = place => Object.entries(ROOMS[place] || {}).map(([half, [title, name, also]]) => ({ place, half, title, name, keys: [title, ...[name, ...also].map(k => k.replace(/-/g, ' '))] }));
