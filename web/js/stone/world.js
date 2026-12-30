// WHAT THIS WORLD IS.  Its name, its framework, its gates and its own realms: one small record, written into index.html by the
// server out of settings.toml and data/realms (server/world.py).  Everything that would otherwise be a fixed list in the code reads it here.
//
//   WORLD     the name                          CLEAN    true: the clean framework (stone/clearing.js) in place of the built hall and temples
//   REALMS    the rows of the realm lists       GATES    the five gates of the hall, by their angle; a gate with no realm is dormant
//   ownRealm(id)   the code of a realm of your own (data/realms/<id>/index.js, docs/REALMS.md)
let given = {};
try { given = JSON.parse(globalThis.document?.getElementById?.('world')?.textContent || '{}') || {}; } catch (e) { /* the defaults below */ }

export const WORLD = String(given.name || '').trim() || 'Philosopher’s Stone';
export const CLEAN = given.framework === 'clean';
export const STARTED = given.started !== false;
export const SUPPORT = given.support && typeof given.support === 'object' ? given.support : {};
const own = (Array.isArray(given.own) ? given.own : []).filter(r => r && /^[a-z0-9][a-z0-9-]{0,39}$/.test(r.id));

/** The realms that ship with the platform and may be left out. */
const SHIPPED = {
  library: { title: 'The Grand Library', go: '#/library', hue: 0.09, blurb: 'walls of books, and the light that falls between them' },
  forge: { title: 'The Forge', go: '#/forge', hue: 0.065, blurb: 'the model on the anvil, and what your talks have left there', veil: [1.0, 0.16, 0.0], beam: [1.0, 0.22, 0.0] },
  dojo: { title: 'The Dojo on the Snow Mountain', go: '#/valley', hue: 0.02, blurb: 'cedar, paper light and the first sun on the snow' },
  einstein: { title: 'Einstein’s Country', go: '#/house/einstein', hue: 0.6, blurb: 'a town, a lake and a long road for thinking' },
  tesla: { title: 'Tesla’s Laboratory', go: '#/house/tesla', hue: 0.76, blurb: 'a hall of coils under an open eye' },
  cave: { title: 'Plato’s Cave and the Way Up', go: '#/cave', hue: 0.1, blurb: 'from the shadows to the light that casts them' },
  musichall: { title: 'The Music Hall', go: '#/musichall', hue: 0.12, blurb: 'play the floor, the console or the synthesizer' },
  celina: { title: 'Celina’s Palace of the Moon', go: '#/house/celina', hue: 0.1, blurb: 'eighteen rooms, from the causeway to the sea gardens' },
  thoth: { title: 'Thoth’s River', go: '#/house/thoth', hue: 0.52, blurb: 'a boat to the pyramids and the union of ideas' },
};
const wanted = Array.isArray(given.realms) ? given.realms : Object.keys(SHIPPED);
export const withRealm = id => wanted.includes(id);

const ours = wanted.filter(id => SHIPPED[id]).map(id => ({ id, ...SHIPPED[id] })), FIRST = 3;
// The built Hall has room for the full register. The optional clean Clearing
// still uses its original five gate sites and reserves the last for a custom realm.
export const HALL_REALMS = [...ours.slice(0, FIRST),
  ...own.map(r => ({ id: 'own-' + r.id, title: r.title || r.id, go: '#/realm/' + r.id, hue: Number.isFinite(r.hue) ? r.hue : 0.55, blurb: [r.sub || (r.apart ? '' : 'a realm of your own'), r.apart && `by ${r.maker}, ${r.licence}`].filter(Boolean).join(' · ') })),
  ...ours.slice(FIRST)];
const open = HALL_REALMS.slice(0, own.length ? 5 : 4);
const ANGLES = [-Math.PI / 2, -0.35, -2.79, 0.785, 2.36];
export const GATES = ANGLES.map((a, i) => (open[i] ? { ...open[i], a }
  : { id: 'dormant-' + i, title: 'A realm not yet dreamed', a, go: null, hue: 0.6, dormant: true, blurb: 'this gate waits for a realm of your own, or for one that somebody shares' }));
/** The gate through which somebody comes back from `from`, the key of a realm: 'forge', 'place:library', 'own:garden'. */
export const gateOf = from => { const id = String(from || '').replace(/^place:/, '').replace(/^own:/, 'own-'); return GATES.some(g => g.id === id) ? id : null; };

/** The other realms that ship are places and stand in the register of places. */
export const REALMS = [
  CLEAN ? { id: 'plaza', route: '#/hall', title: 'The Clearing', sub: 'open ground, your personas and their stones', glyph: 'hall' }
    : { id: 'plaza', route: '#/hall', title: 'The Hall', sub: 'the temples of your personas at blue hour', glyph: 'hall' },
  ...(withRealm('forge') ? [{ id: 'forge', route: '#/forge', title: 'The Forge', sub: 'the model, and what your talks have left there', glyph: 'forge', owner: true }] : []),
  ...own.map(r => ({ id: 'own-' + r.id, route: '#/realm/' + r.id, title: r.title || r.id, sub: [r.sub || (r.apart ? '' : 'a realm of your own'), r.apart && 'by ' + r.maker].filter(Boolean).join(' · '), glyph: 'place' })),
];

export function ownRealm(id) {
  const r = own.find(x => x.id === id); if (!r) return Promise.reject(new Error('there is no realm of that name here'));
  if (r.apart) return import('./apart.js');                                   // somebody else's: in a room of its own
  return import(`/realms/${id}/index.js`);
}
