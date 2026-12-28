// WHAT THE SERVER GIVES THIS VISITOR.  /x/meta names a switch only to whoever has it (server/switches.py); a guest's page learns of none.  A room that has
// a new part asks here before it is raised: whoever has not got the part finds the room as it stood before.
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Ask until an answer comes; null is none (core/api.js, soft()).  One that is lost or late is asked for again, `tries` times in all, `wait` ms for each. */
export async function answer(ask, { tries = 3, wait = 4500, pause = 700 } = {}) {
  for (let i = 0; i < tries; i++) {
    if (i) await sleep(pause);
    const a = await Promise.race([Promise.resolve().then(ask).catch(() => null), sleep(wait).then(() => null)]); if (a) return a;
  }
  return null;
}
/** The server's word on who this is, or null when it does not answer.  The page asked once as it began: that answer will do. */
export function visitor(ctx, how) { let again = false; return answer(() => { const fresh = again; again = true; return ctx.once('meta', () => ctx.api.x.meta(), fresh); }, how); }
/** Is one of these switches on for this visitor?  `calls`: what core/api.js must know to ask for the part.  A page that was opened before the house was
 *  renewed still has the old calls, and finds the old rooms until it is loaded again. */
export async function switched(ctx, names, calls = []) {
  const x = ctx.api?.x; if (!x?.meta || !ctx.once || calls.some(c => typeof x[c] !== 'function')) return false;
  const m = await visitor(ctx); return names.some(n => !!m?.switches?.[n]);
}
