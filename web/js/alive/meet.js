// He asks to meet somebody, or to work with them: "Can we meet Einstein in his office?", "Take us there and work with Einstein".  Then he means a talk of all of them, where that one is
// at home (docs/CIRCLE.md, "He asks to meet somebody").  Pure: no page, no network; tests/js/meet.test.mjs.
// Loaded with the talk of several (ui/circle.js); the first look at a sentence is mayMeet in wish.js, for guests are given nothing of that talk.
//
//   meeting(text, { people, persona, who, place, half, homes }) -> { who: [ids], to: { is: 'place', id, half } | null } | null      to: null: here, where they are
//   people: whom he can mean, as in ui/circle-words.js; homes: { id: { place } }, those of whom the page's own code says nothing
import { clauses, wish, placeIn, fold, GOES, GATHERS, MEETS, LEAD, TOLD, LATER } from './wish.js';
import { forms } from '../ui/circle-words.js';
import { withRealm } from '../stone/world.js';

const GOING = new RegExp(`^(?:${GOES})$`), CALLS = new RegExp(`^(?:${GATHERS})$`, 'u'), LOOSE = /^(?:bring|call|get|put|convene|summon)$/, TOGETHER = /^(?:and )?(?:together|here together|all together|in one room|around (?:a|the|one|this) table|for a (?:gathering|council|talk|conversation|discussion|round ?table))(?![\p{L}'])/u, VERB = new RegExp(MEETS, 'gu');
/** He says it of them both, as a wish: "can we", "let's", "I'd like us to", "take us there and". */
const US = /\b(?:let's|lets|let us|(?:can|could|may|might|shall|should) (?:we|i)|(?:we|i)(?:'d| would|'ll| will| should| could| can| want| need)|(?:take|bring|lead|walk|fly|teleport|guide) (?:us|me)|(?:want|like|love|need) us)(?![\p{L}'])/u;
const TITLE = /^(?:(?:professor|prof|doctor|dr|mister|mr|mrs|ms|our|old|good|dear|friend|the|great|both|also) )*/;
const ON = /^(?:and|in|at|on|about|with|now|please|there|here|together|too|again|so|to|for|over|then|today|tonight|inside|by|next)(?![\p{L}'])/u;
const HIS = /(?:^|\s)(?:in|at|to|into|inside|by) (?:his|her|their)(?: own)? (temple|workshop|[\p{L}]+)/u, HOUSE = /^(?:office|study|room|place|home|house|lab|laboratory|country|town|realm|world|land|hall|halls|palace|studio|chamber|chambers|quarters|desk|board|blackboard)$/;

/** Where somebody is to be met: the half where their own place in the house is (world/places/<id>/spots.js, `home`); everybody else in their temple. */
const AT = Object.fromEntries(Object.entries({ einstein: ['house:einstein', 'room'], tesla: ['house:tesla', ''] }).filter(([id]) => withRealm(id)));      // (a world without that realm: they are met in their temple)
export function homeOf(p, homes = {}) { const [id, half] = AT[p] || [(homes[p] && homes[p].place) || 'temple:' + p, '']; return { is: 'place', id, ...(half ? { half } : {}) }; }

/** 'the professor' is Einstein here: it stands over his door. */
const ALIAS = [['professor', 'einstein']], SOFT = /^(?:(?:the|our|old|good|dear) )*/, HIM = /^(?:him|her|them)(?![\p{L}'])/u;

export function meeting(text, { people = [], persona = '', who = '', place = '', half = '', homes = {} } = {}) {
  const t = String(text || ''); if (!t.trim() || t.length > 600) return null;
  const all = people.filter(p => p.id !== persona).flatMap(p => forms(p).map(f => [f, p.id])).sort((a, b) => b[0].length - a[0].length); if (!all.length) return null;
  for (const [f, id] of ALIAS) if (id !== persona && people.some(p => p.id === id)) all.push([f, id]);
  // a list of names is one thing: 'Einstein, Plato and Tesla'
  const some = [...new Set(all.map(([f]) => f))].map(f => f.replace(/[^\p{L}\p{N} ]/gu, '\\$&')).join('|'), lists = new RegExp(`(?<![\\p{L}])(${some}),\\s*(?:and\\s+)?(?=(?:(?:the|professor|doctor|dr\\.?|mr\\.?)\\s+)*(?:${some})(?![\\p{L}]))`, 'gu');
  const cs = clauses(fold(t.toLowerCase()).replace(lists, '$1 and ')).map(fold), begins = s => all.find(([f]) => s === f || s.startsWith(f + ' '));
  /** 'him': the only one he has named, else whoever is at home in the place he names. */
  const he = () => {
    const l = [...new Set(all.filter(([f]) => cs.some(c => new RegExp(`(?<![\\p{L}])${f.replace(/[^\p{L}\p{N} ]/gu, '\\$&')}(?![\\p{L}])`, 'u').test(c))).map(x => x[1]))]; if (l.length) return l.length === 1 ? l : [];
    const w = wish(t, { persona, who, place, people: people.map(p => ({ id: p.id, name: p.short || p.name })) }), id = w && w.to && w.to.is === 'place' && /^(?:house|temple):(.+)$/.exec(w.to.id); return id && id[1] !== persona && people.some(p => p.id === id[1]) ? [id[1]] : [];
  };
  /** The names at the beginning of `s`, one or several: [ids, what follows]. */
  const read = s => { const ids = []; for (;;) { const s0 = s; s = s.replace(TITLE, ''); let m = begins(s); if (!m) { const soft = s0.replace(SOFT, ''); m = begins(soft); if (m) s = soft; } if (!m && !ids.length && HIM.test(s0)) return [he(), s0.replace(HIM, '').trim()]; if (!m) return [ids, ids.length ? 'and ' + s : s]; if (!ids.includes(m[1])) ids.push(m[1]); s = s.slice(m[0].length).trim(); if (!s.startsWith('and ')) return [ids, s]; s = s.slice(4); } };
  for (const c of cs) for (const v of c.matchAll(VERB)) {
    const before = c.slice(0, v.index).trim(), verb = v[1], [ids, rest] = read(c.slice(v.index + v[0].length).trim());
    if (!ids.length || (rest && !ON.test(rest)) || TOLD.test(before) || LATER.test(rest) || /^for (?:me|us)(?![\p{L}'])/u.test(rest) || (LOOSE.test(verb) && !TOGETHER.test(rest))) continue;
    if (CALLS.test(verb) && /\b(?:did|do|does|have|has|had|they|he|she|who|why|when|how)$/.test(before)) continue;
    if (!US.test(before) && !((!before || LEAD.test(before + ' ')) && verb !== 'see')) continue;
    return { who: ids, to: there(ids, verb, rest, cs.map(x => (x === c ? before + ' . ' + rest : x)).join('. ')) };
  }
  return null;

  /** `others`: his words without the one he names after the verb: 'talk to Einstein' names nobody's house. */
  function there(ids, verb, rest, others) {
    const home = homeOf(ids[0], homes), same = to => (to && to.id === place && (!to.half || to.half === half) ? null : to), h = HIS.exec(' ' + rest);
    if (h && h[1] === 'temple') return same({ is: 'place', id: 'temple:' + ids[0] });
    if (h && h[1] === 'workshop' && ids[0] === 'tesla') return same({ is: 'place', id: 'house:tesla', half: 'works' });
    if (h && HOUSE.test(h[1])) return same(home);
    if (/^here(?![\p{L}'])/u.test(rest) || /(?:^|\s)(?:here|right here|over here)$/.test(rest)) return null;
    const world = { persona, who, place, people: people.map(p => ({ id: p.id, name: p.short || p.name })) }, w = wish(t, world), named = (w && w.to) || placeIn(others, world);
    if (named) { const to = named.is === 'half' ? { is: 'place', id: place, half: named.id } : named; return same(to.id === home.id && !to.half ? home : to); }       // ("in Einstein's country": where he is, not only the square)
    return GOING.test(verb) || (w && (w.there || w.open || w.any)) ? same(home) : null;
  }
}
