// The address switches that show made-up states (`?forge=demo`, `?forge=cold`, `?forgelooks`, `?pulse=demo`) are for
// the tools and tests on this machine. On any other address they are ignored, so the public site always shows what
// the server said: nobody can send the owner a link that dresses the Forge or the plaza in a false state.
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** True when the page was opened on a loopback name (`loc` is a Location, or anything with a `hostname`). */
export function onLocalHost(loc = globalThis.location) {
  try { return !!loc && LOCAL.has(String(loc.hostname).toLowerCase()); } catch (e) { return false; }
}

/** Does this visitor meet the persona as a living figure (docs/FIGURE.md, "Who meets her")?  The server decides: /x/meta,
 *  which the page asks once as it starts, names her under `figures` only to a visitor who may have her files: the owner
 *  while she is under review ("open": "review" in figures/<persona>/figure.json), everybody once it says "public".
 *  On this machine, where nobody is signed in, she is under review too and comes with ?figure=live; ?figure=off keeps
 *  the statue.  Nothing else is asked for, and no file of her code is loaded before the answer is yes. */
export async function meetsFigure(ctx, persona) {
  const asked = demoSwitch('figure', ctx.query);
  if (asked === 'live' || asked === 'off') return asked === 'live';
  try {
    const m = await ctx.once('meta', () => ctx.api.x.meta()), her = m && m.figures && m.figures[persona];
    return !!her && (her.open === 'public' || !!(m.identity && m.identity.role === 'admin'));
  } catch (e) { return false; }
}

/** Who can be called and comes along (docs/SUMMON.md): whoever has a living figure that this visitor meets; the server says who.  -> their names; none for a guest, who then has no bell.
 *  Forms of light for all the others wait for the owner's yes: null, everybody, only on this machine, with ?form=light or ?form=veiled. */
export async function whoComes(ctx) {
  if (/^(light|veiled)$/.test(demoSwitch('form', ctx.query) || '')) return null;
  try {
    const m = await ctx.once('meta', () => ctx.api.x.meta()), names = Object.keys((m && m.figures) || {}), yes = await Promise.all(names.map(p => meetsFigure(ctx, p)));
    if (!yes.some(Boolean)) return [];      // (a guest asks for nothing of figure/)
    const { STAYS } = await import('../figure/stays.js'); return names.filter((p, i) => yes[i] && !STAYS.has(p));       // (who stays at home is not offered by the bell)
  } catch (e) { return []; }
}

/** The value of the address switch `name` (from `query`, or the page's own address), or null when the switch is
 *  absent or the page is not on a local address. */
export function demoSwitch(name, query, loc = globalThis.location) {
  if (!onLocalHost(loc)) return null;
  try { return (query || new URLSearchParams(loc.search)).get(name); } catch (e) { return null; }
}

// ---- Whom this house serves by itself, and the addresses their talks go to (server/talks.py, docs/ALIVE.md "People of the house").  The server says who (places/homes.js asks it, for the owner alone);
// nobody is named here.  For everybody else an address comes back as it went in, letter for letter: their talks go the way they always did.
//
//   own.set([[id, name], …])   own.has(id)   own.name(id)        road('/api/chat/<id>/send') -> '/x/talk/<id>/send' for one of them
const folk = new Map();
const TALK = /^\/(?:api\/chat|api\/voice|x\/alive)\/([a-z0-9][a-z0-9_-]{0,39})\/(new|history|send|speak|listen|here)$/, VOICE = /^\/api\/voice\/persona\/([a-z0-9][a-z0-9_-]{0,39})$/;

export const own = {
  /** Who can be spoken with now; whoever is not in the list cannot. */
  set(people) { folk.clear(); for (const [p, name] of people) folk.set(p, String(name)); },
  has: p => folk.has(p), name: p => folk.get(p) || '',
};
export function road(path) {
  if (!folk.size || typeof path !== 'string') return path;
  let m = TALK.exec(path); if (m) return folk.has(m[1]) ? `/x/talk/${m[1]}/${m[2]}` : path;
  m = VOICE.exec(path); return m && folk.has(m[1]) ? '/x/talk/' + m[1] : path;
}
