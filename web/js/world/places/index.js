// THE REGISTER OF PLACES.  Every place beyond the hall: its address, its name, what it borders on, and where its code lies
// (`./<id>/index.js`, which exports `build(ctx, params)`).  Nothing here loads three.js: the router and the lists read it.
//
// Eight of them ship with the platform and may be left out in settings.toml.  Some of their doors lead on to places that this
// edition does not have; those stand here without code, so that the door can say so.  Realms of your own need no line here: docs/REALMS.md.
import { onLocalHost } from '../../core/local.js';
import { withRealm } from '../../stone/world.js';
import { BUILT as ALL } from './built.js';
import { ROOMS, roomRows } from './rooms.js';

const BUILT = ALL.filter(withRealm);
const P = (id, at, title, subtitle, glyph, veil, near, more = {}) => ({ id, at, route: '#/' + at, title, subtitle, glyph, veil, near, open: 'public', load: () => import(`./${id}/index.js`), ...more });
/** A place that is only a door so far. */
const SOON = (id, title, subtitle, glyph, veil, near) => P(id, 'soon/' + id, title, subtitle, glyph, veil, near, { soon: true, load: () => Promise.resolve(null) });

export const PLACES = [
  P('library', 'library', 'The Grand Library', 'walls of books, and the light that falls between them', 'inscription', [0.10, 0.065, 0.035], ['court', 'cave', 'redcoast']),
  P('cave', 'cave', 'Plato’s Cave and the Way Up', 'from the shadows to the light that casts them', 'moon', [0.06, 0.035, 0.02], ['library', 'einstein']),
  P('einstein', 'house/einstein', 'Einstein’s Country', 'a town, a lake and a long road for thinking', 'star', [0.07, 0.055, 0.08], ['cave', 'tesla']),
  P('tesla', 'house/tesla', 'Tesla’s Laboratory', 'a hall of coils under an open eye', 'node', [0.05, 0.035, 0.10], ['einstein', 'dojo']),
  P('dojo', 'valley', 'The Dojo on the Snow Mountain', 'cedar, paper light and the first sun on the snow', 'dojo', [0.09, 0.07, 0.09], ['tesla', 'theatre']),
  P('musichall', 'musichall', 'The Music Hall', '88 strings, a playable console and a synthesizer', 'play', [0.08, 0.06, 0.12], ['library', 'dojo']),
  P('thoth', 'house/thoth', 'Thoth’s River', 'sail to the pyramids, turn the sky and join two ideas in Hieros Gamos', 'moon', [0.04, 0.07, 0.10], ['library', 'musichall']),
  P('celina', 'house/celina', 'Celina’s Palace of the Moon', 'eighteen rooms, from the causeway to the sea gardens', 'moon', [0.09, 0.055, 0.11], ['library', 'musichall'], { load: () => import('./palace/index.js') }),
  SOON('court', 'The Court', 'where one question is heard from every side', 'hall', [0.05, 0.05, 0.09], ['library']),
  SOON('redcoast', 'The Red Coast', 'red stone and warm water', 'gate', [0.11, 0.045, 0.03], ['library']),
  SOON('theatre', 'The Theatre', 'a stage at the edge of the air', 'theatre', [0.09, 0.06, 0.07], ['dojo']),
];

const byId = new Map(PLACES.map(p => [p.id, p]));
export const placeById = id => byId.get(id) || null;
export const isBuilt = (p, built = BUILT) => built.includes(p.id);

/** The route of an address, or null when it is not a place's: { name: 'place', key, place, sub }. */
export function placeRoute(hash) {
  const h = String(hash || '').replace(/^#\//, '');
  for (const p of PLACES) if (h === p.at || h.startsWith(p.at + '/')) return { name: 'place', key: 'place:' + p.id, place: p.id, sub: h.slice(p.at.length + 1).replace(/\/+$/, '') };
  return null;
}
/** May this address be tried?  Only a place that is built and chosen. */
export const mayOpen = (p, { built = BUILT } = {}) => isBuilt(p, built);
/** The places the lists may name: the built ones that were chosen. */
export function listed({ owner = false, local = onLocalHost(), built = BUILT } = {}) {
  return PLACES.filter(p => (p.local ? false : isBuilt(p, built)) && (p.open === 'public' || owner || local));
}
/** The same as rows for the realm list and the palette. */
export const placeRows = who => listed(who).map(p => ({ id: 'place:' + p.id, route: p.route, title: p.title, sub: p.open === 'public' ? p.subtitle : 'new · ' + p.subtitle, glyph: p.glyph, fresh: p.open !== 'public' }));
/** The rooms of the great houses, for the search and for the list of whoever stands in one: named to those to whom the house is named.  `keys`: every word a room is found by. */
export const roomsListed = who => listed(who).filter(p => ROOMS[p.id]).flatMap(p => roomRows(p.id).map(r => ({ id: 'place:' + p.id + '/' + r.half, house: 'place:' + p.id, half: r.half, route: p.route + '/' + r.half, title: r.title, sub: 'in ' + p.title, glyph: p.glyph, keys: r.keys })));

/** The name of a place for the server: the words of its address, with ':' for '/'. */
export const scopeOf = p => p.at.replace('/', ':');
export const placeOfScope = scope => PLACES.find(p => !p.local && scopeOf(p) === scope) || null;
