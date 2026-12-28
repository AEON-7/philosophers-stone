// WHO ELSE LIVES HERE: those of whom the page's own code says nothing, because everybody who is signed in can read it (docs/PLACES.md, "Who lives here").  The server names them in /x/meta under `homes`, apart from those who
// can be called (`figures`), and only to a visitor who may meet them.  Their row, is home.json in their own folder, which nobody else is given.
// A file of its own, and nothing new in core/local.js: a page that was open before a release has that one in its old form, and the place would not open there.
import { demoSwitch } from '../../core/local.js';

const pair = a => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite);
const AGAIN = [4000, 20000, 60000];       // when it is asked again who can speak, ms after the answer before
/** A row that can be used: somebody without a voice, with a name and a card, and in every half one home and only places that are places. */
const sound = r => !!(r && r.silent && r.silent.name && r.silent.data && r.spots) && Object.values(r.spots).every(h => { const l = Object.values(h); return l.filter(s => s.home).length === 1 && l.every(s => pair(s.at) && pair(s.look)); });

/** Calls add([rows as in `lives`]) with all who live in `place`, for a guest never, and nothing is asked for him.  Whose row is lost or broken is not there; whose row is late is added later, and neither the place nor the others
 *  wait longer than `wait` ms for it.  Nothing is said about it.  The promise is kept when nobody more will come.
 *  speaks(id): this one can be spoken with (server/talks.py found it out).  It is asked beside everything else, only with the switch `talks`, and nothing waits for the answer: until it is there the sign says what it always said.
 *  Somebody is expected and did not answer in that moment (or the answer was lost): it is asked again, three times at most, while the place is there (speaks(null) says false when it is not).  Who spoke once this visit is not silenced again: a talk says itself that nobody answers.
 *  Their row has `own: true` then, so that whoever comes in later speaks from the first moment. */
export async function whoLives(ctx, place, add, wait = 1500, speaks = null) {
  try {
    const asked = demoSwitch('figure', ctx.query); if (asked === 'off') return;
    const m = await ctx.once('meta', () => ctx.api.x.meta()), him = asked === 'live' || !!(m && m.identity && m.identity.role === 'admin');
    const mine = Object.entries((m && m.homes) || {}).filter(([, h]) => h && h.place === place && (him || h.open === 'public')).map(([p]) => p);
    const voices = new Map(), rows = [], own = ctx.api && ctx.api.own;                 // (a page that was open before a release has no `own`: there they stay silent)
    const ask = n => ctx.api.x.talks().catch(() => null).then(d => {
      if (speaks(null) === false) return; const l = Object.entries((d && d.people) || {}).filter(([p]) => mine.includes(p) && !voices.has(p)); for (const [p, name] of l) voices.set(p, name); own.set(voices);
      for (const [p] of l) { for (const r of rows) if (r.persona === p) r.own = true; speaks(p); } if ((!d || d.more) && AGAIN[n]) setTimeout(() => { if (speaks(null) !== false) ask(n + 1); }, AGAIN[n]);
    }).catch(() => {});
    if (mine.length && speaks && own && m.switches && m.switches.talks) ask(0);
    const row = async p => { try { const r = await fetch('/x/figures/' + encodeURIComponent(p) + '/home.json', { cache: 'no-cache' }), d = r.ok ? await r.json() : null; return d && d.place === place && sound(d.row) ? { ...d.row, persona: p } : null; } catch (e) { return null; } };
    let ready = [], out = false; const give = () => { out = true; const l = ready; ready = []; if (l.length) add(l); }, timer = mine.length ? setTimeout(give, wait) : 0;
    await Promise.all(mine.map(async p => { const r = await row(p); if (r) { if (voices.has(p)) r.own = true; rows.push(r); ready.push(r); } if (out) give(); })); clearTimeout(timer); give();
  } catch (e) { /* nobody */ }
}
