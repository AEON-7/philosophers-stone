// FOR THE CAMERA (docs/TEMPLES.md, "For a film").  A switch in the address, on this machine only: ?film=<words, joined by commas>.  Nobody else can put a temple into a state that
// is not true, and nothing of it is remembered.
//   clean          nothing of the house's own is shown: no pictures of its agents, no dreams, no places of talk, no titles.  Sheets hang empty, drawers open upon nothing
//   alone          whoever looks throws no shadow
//   clock-1642     every clock shows this time (and today's date; clock-1642-20260621 another day)
//   at-24          the caravan is this many seconds further on its way
//   still-24       the caravan stands still at this second
//   night          it is night when one arrives
//   paint          whoever paints here sets out for his frame at once instead of receiving first
//   home           he is met on his dais, not by the water; with paint he walks the whole way to the frame
import { demoSwitch } from '../../core/local.js';

/** What the words say.  -> null (no film) or { clean, alone, night, time() -> Date, at, still }.  Pure. */
export function filmOf(words) {
  const l = String(words || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean); if (!l.length) return null; const f = { words: l.join(',') };
  for (const w of l) {
    const [k, a, b] = w.split('-'), n = Number(a); if (w === 'clean' || w === 'alone' || w === 'night' || w === 'paint' || w === 'home') f[w] = true;
    else if (k === 'clock' && /^\d{4}$/.test(a || '') && Number(a.slice(0, 2)) < 24 && Number(a.slice(2)) < 60) { const d = /^\d{8}$/.test(b || '') ? new Date(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6)) : new Date(); d.setHours(+a.slice(0, 2), +a.slice(2), 0, 0); f.time = () => new Date(d); }
    else if ((k === 'at' || k === 'still') && a !== undefined && Number.isFinite(n)) f[k] = n;
  } return f;
}
export const filming = ctx => filmOf(demoSwitch('film', ctx.query));
