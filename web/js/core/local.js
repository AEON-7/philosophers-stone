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
