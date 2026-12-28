// He asks to be taken somewhere: 'Take me to the library', 'Let's go to the library', 'Take me somewhere'.  (docs/ALIVE.md, "When he asks to be taken")
// Her marks are written by a model, and a model forgets them; his own words are enough.  Read strictly, clause by clause: only a sentence that asks for it now.
// A place that is talked about, a doubt, a tale of yesterday, a wish for later moves nobody.  Pure: no page, no world.
//
//   wish(text, { who, persona, half, halves, people })  -> null, or one of
//        { to }           a place he named: { is: 'place', id, sub? } or { is: 'half', id, sub? } of the place they are in
//        { any: true }    somewhere, another place: where is hers to say
//        { there: true }  'Let's go', 'Take me there': the place she spoke of last
//        { back: true }   'Take me back'
//        { open: words }  to something that is no place of the realm: a spot or a thing here, or her marks say what it is
//   promised(reply, same) -> the place her words take him to, or null

import { ROOMS } from '../world/places/rooms.js';

/** What people call the places: the address (world/places/index.js, scopeOf), and the words. */
const CALLED = {
  hall: 'hall of temples|main hall|great hall|main temple|plaza|clearing|hall', forge: 'forge',
  library: 'grand library|library', valley: 'dojo on the snow mountain|snow dojo|dojo|snow mountain',
};
/** Parts of a place with words of their own: [half, stop?, words].  In the place itself they need no more than their name. */
const PARTS = { library: [['hall', '', 'bowl of books'], ['quay', '', 'harbour of the library|harbour|harbor']] };
/** Said by themselves, from anywhere, these name one place only. */
const ALONE = new Set(['bowl of books', 'harbour of the library']);
/** The rooms of a great house (world/places/rooms.js) by every name they have. */
const NOT_HIS = new Set(['wardrobe', 'garden', 'island', 'approach', 'vistas']);

const flat = s => String(s || '').toLowerCase().normalize('NFKC').replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/\btheater\b/g, 'theatre').replace(/\bwar-room\b/g, 'war room').replace(/\brain-forest\b/g, 'rainforest');
const clauses = s => flat(s).split(/[.!?;,:\n\u2014\u2013]+|\s-\s/).map(c => c.replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);

/* ---- the verbs ---- */
const US = '(?:me|us)(?: both| all)?';
const TAKE = new RegExp(`\\b(?:take|bring|lead|guide|walk|fly|teleport|transport|escort|carry|move|send|beam) ${US}(?![\\p{L}'])`, 'u');
const GO = /\b(?:let's|lets|let us|shall we|can we|could we|may we|we should|we could|can i|could i|may i|i want to|i wanna|i'd like to|i would like to|i'd love to|i would love to|we want to|we'd like to|we'd love to)(?: both| all| now| just| please| maybe| finally)* (?:go|head|travel|teleport|walk|fly|move|return|visit|see|explore)(?![\p{L}'])/u;
const IMPERATIVE = /^(?:go|head|travel|teleport|fly|return|visit)(?![\p{L}'])/u;
const SHOW = new RegExp(`\\bshow ${US}(?![\\p{L}'])`, 'u');
/** What may stand before the verb in a sentence that asks. */
const LEAD = /^(?:(?:hey|hi|hello|ok|okay|so|and|then|now|well|oh|ah|yes|yeah|yep|sure|please|just|alright|all right|great|good|perfect|wonderful|dear|my|friend|actually|first|next|come on|come|can|could|will|would|you|i want you to|i need you to|i'd like you to|i would like you to|i'd love for you to|i'd love you to|i would love you to|why don't you|go ahead and|if you want|if you like|if you can|to) )*$/;
/** 'Walk with me or take me to the library': a second wish in one breath, unless what stands before it is a no, a question about yesterday or a tale. */
const JOINED = /(?:^|\s)(?:or|and|then)(?: (?:then|please|just|maybe))*$/, TOLD = /n't\b|\b(?:not|never|no|if|did|do|does|why|when|how|what|said|says|told|asked|ask|used to|always|would have|wanted|dream|dreamed)\b/;
const LATER = /\b(?:later|tomorrow|tonight after|someday|some day|one day|next time|another time|after|when|once|if|unless|but not|not|never|instead of|before|last time|yesterday|again sometime)\b/;
const KIND = /\b(?:if you(?:'d)? (?:want|like|can|will|please|wish|would)(?: to)?|when(?:ever)? you(?:'re| are) ready|if (?:that's|it's) (?:ok|okay|all right|alright|fine))\b/g;
/** Words between the verb and the place that change nothing. */
const SMALL = new Set("to into inside in on onto at over up down out back along away with you together now please the our my this that a an of for through around go see visit take come right straight all way both again just maybe perhaps really very most more some beautiful grand great old lovely famous wonderful amazing cool nice favourite favorite walk trip tour journey and then own".split(' '));
/** Words that may follow the name of a place; anything else ('the court case', 'the network traffic') means that it was no place he named. */
const AFTER = new Set('and with please now then again together right for so where that which at in on tonight first because to too quickly today dear my as or like from i you we there instead of thanks thank here over by under next real once'.split(' '));
const SOMEWHERE = /^(?:some ?where|some ?place|any ?where|any ?place|else ?where|where ?ver|another (?:place|realm|world|spot|location)|(?:a |the )?(?:new|different|next|other|secret|special|magical|hidden) (?:place|realm|world|spot|location)|(?:a|one of your|your)(?: (?:most|very))?(?: (?:favou?rite|beautiful|special|secret|nice|cool|quiet|magical))+ (?:place|realm|world|spot|location)s?|on an? (?:adventure|tour|trip|journey))(?![\p{L}'])/u;

const table = [];      // [words, address | null, half, stop]
for (const [id, w] of Object.entries(CALLED)) for (const x of w.split('|')) table.push([x, id, '', '']);
for (const [id, list] of Object.entries(PARTS)) for (const [half, stop, w] of list) for (const x of w.split('|')) table.push([x, id, half, stop]);
for (const [id, rooms] of Object.entries(ROOMS)) for (const [half, [title, name, also]] of Object.entries(rooms)) for (const x of [title.replace(/^(?:the|her) /i, ''), name, ...also]) { const w = flat(x).replace(/-/g, ' '); if (!NOT_HIS.has(w)) table.push([w, 'house:' + id, half, '']); }      // (after PARTS: a stop with that name goes first)
table.sort((a, b) => b[0].length - a[0].length);
const starts = (s, w) => s === w || s.startsWith(w + ' ') || (s.startsWith(w + "'s ") && !w.includes("'"));

/** The place at the very beginning of `s`: { to, left } or null.  `own`: a word before it said that it is hers ('your room', 'my temple'). */
function named(s, { persona = '', who = '', place = '', people = [] }, own) {
  const name = flat(who), house = CALLED['house:' + persona] ? 'house:' + persona : '', home = house || 'temple:' + persona;
  const give = (id, half, stop, w) => ({ to: half ? (id === place ? { is: 'half', id: half } : { is: 'place', id, half }) : { is: 'place', id }, ...(stop ? { stop } : {}), left: s.slice(w.length).trim() });
  const hers = own || (name && s.startsWith(name + "'s ")), t = name && s.startsWith(name + "'s ") ? s.slice(name.length + 3) : s;
  if (hers && persona) {
    const cut = s.length - t.length, m = /^(?:own )?(?:(temple|sanctum|shrine)|(home|house|place|palace|realm|world))(?![\p{L}'])/u.exec(t);
    if (m) return give(m[1] ? 'temple:' + persona : home, '', '', { length: cut + m[0].length });
    for (const [w, id, half, stop] of table) if (half && id === house && starts(t, w)) return give(id, half, stop, { length: cut + w.length });
  }
  if (/^home(?![\p{L}'])/u.test(s) && persona) return give(home, '', '', 'home');
  // another persona's temple: 'Ada's temple', 'the temple of Ada'
  for (const p of people) { const n = flat(p.name || ''); if (n.length > 2) for (const w of [n + "'s temple", n + "' temple", 'temple of ' + n]) if (starts(s, w)) return give('temple:' + p.id, '', '', w); }
  for (const [w, id, half, stop] of table) {
    if (!starts(s, w) || (half && id !== place && !ALONE.has(w))) continue;
    let len = w.length; const more = /^'s (?:country|town|house|home|place|study|realm|world|halls?|temple|land|laboratory|lab|room)?/.exec(s.slice(len)); if (more) len += more[0].trimEnd().length;
    return give(id, half, stop, { length: len });
  }
  if (/^temple(?![\p{L}'])/u.test(s) && persona) return give('temple:' + persona, '', '', 'temple');      // 'back to the temple'
  return null;
}

/** Reads on from the verb: small words, then a place, and nothing behind it that makes something else of it. */
function find(rest, world, mine = 'your') {
  let s = rest.trim(), own = false, some = false, back = false;
  for (let i = 0; i < 14 && s; i++) {
    const n = named(s, world, own); if (n) { const next = n.left.split(' ')[0]; if (!next || AFTER.has(next)) return { to: n.to, ...(n.stop ? { stop: n.stop } : {}) }; return some ? { any: true } : { none: true }; }
    const w = SOMEWHERE.exec(s); if (w) { some = true; s = s.slice(w[0].length).trim(); continue; }
    if (/^there(?![\p{L}'])/u.test(s)) return { there: true };
    const [word] = s.split(' ', 1); if (word === mine) own = true; else if (word === 'back') back = true; else if (!SMALL.has(word) && !(some && word === 'like')) break;
    s = s.slice(word.length).trim();
  }
  if (some) return { any: true };
  return s ? { open: /^(?:to|into)\b/.test(rest.trim()) && s } : back ? { back: true } : { bare: true };
}

export function wish(text, world = {}) {
  const t = String(text || ''); if (!t.trim() || t.length > 400) return null;
  const all = clauses(t); let found = null;
  for (const c0 of all) {
    const c = c0.replace(KIND, ' ').replace(/\s+/g, ' ').trim();
    const m = TAKE.exec(c) || GO.exec(c) || IMPERATIVE.exec(c) || SHOW.exec(c); if (!m) continue;
    const before = c.slice(0, m.index).trim(), rest = c.slice(m.index + m[0].length), kind = TAKE.exec(c) ? 'take' : SHOW.exec(c) ? 'show' : IMPERATIVE.exec(c) ? 'go' : 'we';
    if (before && !LEAD.test(before + ' ') && !(JOINED.test(before) && !TOLD.test(before))) continue;
    if (LATER.test(rest)) continue;
    const f = find(rest, world);
    if (f.to) return f;                                                         // a place by its name is the clearest word: it wins over the rest of what he said
    if (f.any) found = { any: true };
    else if (f.there || f.back) found ||= f;
    else if (f.bare && (kind === 'take' || (kind === 'we' && /\b(?:go|head)$/.test(m[0])))) found ||= { there: true };
    else if (f.open && kind === 'take') found ||= { open: f.open };
  }
  if (!found && all.some(c => /^(?:please )?surprise me$/.test(c))) found = { any: true };
  return found;
}

/** Where do her own words say that she takes him?  'I'll take you to the harbour', 'Follow me to the library'; else, with `loose`, the first place she names. */
const TAKES = /\b(?:(?:take|bring|lead|guide|walk|show|carry) you|come with me|follow me|walk with me|(?:let's|let us|we'll|we will|we) (?:go|walk|head|travel)|(?:we're|we are|i'm|i am) (?:going|heading|off|taking you|bringing you)|welcome|here we are|this is|there it is)(?![\p{L}'])/gu;
export function promised(reply, world = {}, loose = false) {
  const all = clauses(reply);
  for (const c of all) for (const m of c.matchAll(TAKES)) { const f = find(c.slice(m.index + m[0].length), world, 'my'); if (f.to) return f; }
  if (!loose) return null;
  for (const c of all) { const w = c.split(' '); for (let i = 0; i < w.length; i++) { const s = w.slice(i).join(' '), own = w[i - 1] === 'my', n = named(s, world, own); if (n && !(n.to.is === 'place' && n.to.id === world.place && !n.to.half) && (own || s.length - n.left.length > 9 || w[i - 1] === 'the')) { const next = n.left.split(' ')[0]; if (!next || AFTER.has(next) || i + 1 === w.length) return { to: n.to, ...(n.stop ? { stop: n.stop } : {}) }; } } }
  return null;
}
