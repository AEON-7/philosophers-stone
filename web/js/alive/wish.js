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
import { parts as riverParts, alone as riverNames } from '../world/places/thoth/words.js';

/** What people call the places: the address (world/places/index.js, scopeOf), and the words. */
const CALLED = {
  hall: 'hall of temples|main hall|great hall|main temple|plaza|clearing|hall', forge: 'forge',
  library: 'grand library|library', valley: 'dojo on the snow mountain|snow dojo|dojo|snow mountain', cave: "plato's cave|cave",
  'house:einstein': "einstein's country|einstein's town", 'house:tesla': "tesla's laboratory|tesla's lab|laboratory|lab",
  'house:celina': "celina's palace of the moon|celina's palace|palace of the moon|her palace|palace",
  'house:thoth': "thoth's river|thoth's realm|river of thoth|river", musichall: 'music hall',
};
/** Parts of a place with words of their own: [half, stop?, words].  In the place itself they need no more than their name. */
const PARTS = {
  'house:einstein': [['room', 'board', 'blackboard|chalkboard'], ['room', '', "professor's room|professor's office|professor's study|einstein's study|einstein's office|einstein's room|study|office"], ['square', 'lake', 'lake'], ['square', '', 'square']],
  'house:thoth': riverParts,
  library: [['hall', '', 'bowl of books'], ['quay', '', 'harbour of the library|harbour|harbor']], cave: [['mouth', '', 'mouth of the cave']],
};
/** Said by themselves, from anywhere, these name one place only. */
const ALONE = new Set([...riverNames, 'bowl of books', 'harbour of the library', 'mouth of the cave', 'blackboard', 'chalkboard', "professor's room", "professor's office", "professor's study", "einstein's study", "einstein's office", "einstein's room"]);

/** The rooms of a great house (world/places/rooms.js) by every name they have. */
const NOT_HIS = new Set(['wardrobe', 'garden', 'island', 'approach', 'vistas']);

const flat = s => String(s || '').toLowerCase().normalize('NFKC').replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/\btheater\b/g, 'theatre').replace(/\bwar-room\b/g, 'war room').replace(/\brain-forest\b/g, 'rainforest');
export const clauses = s => flat(s).split(/[.!?;,:\n\u2014\u2013]+|\s-\s/).map(c => c.replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);

/* ---- the verbs ---- */
const US = '(?:me|us)(?: both| all)?';
const TAKE = new RegExp(`\\b(?:(?:take|bring|lead|guide|walk|fly|teleport|transport|escort|carry|move|send|beam) ${US}|lead the way(?= to ))(?![\\p{L}'])`, 'u');
const GO = /\b(?:let's|lets|let us|shall we|can we|could we|may we|we should|we could|can i|could i|may i|i want to|i wanna|i'd like to|i would like to|i'd love to|i would love to|we want to|we'd like to|we'd love to)(?: both| all| now| just| please| maybe| finally)* (?:go|head|travel|teleport|walk|fly|move|return|visit|see|explore)(?![\p{L}'])/u;
// The prefix is checked against the addressee and LEAD below: “Celina please
// go to your palace” is a command even without a comma in the transcript.
const IMPERATIVE = /\b(?:go|head|travel|teleport|fly|return|visit)(?![\p{L}'])/u;
const SHOW = new RegExp(`\\bshow ${US}(?![\\p{L}'])`, 'u');
/** What may stand before the verb in a sentence that asks. */
export const LEAD = /^(?:(?:hey|hi|hello|ok|okay|so|and|then|now|well|oh|ah|yes|yeah|yep|sure|please|just|alright|all right|great|good|perfect|wonderful|dear|my|friend|actually|first|next|come on|come|can|could|will|would|you|i want you to|i need you to|i'd like you to|i would like you to|i'd love for you to|i'd love you to|i would love you to|why don't you|go ahead and|if you want|if you like|if you can|to) )*$/;
/** 'Walk with me or take me to the library': a second wish in one breath, unless what stands before it is a no, a question about yesterday or a tale. */
export const JOINED = /(?:^|\s)(?:or|and|then)(?: (?:then|please|just|maybe))*$/, TOLD = /n't\b|\b(?:not|never|no|if|did|do|does|why|when|how|what|said|says|told|asked|ask|used to|always|would have|wanted|dream|dreamed)\b/;
export const LATER = /\b(?:later|tomorrow|tonight after|someday|some day|one day|next time|another time|after|when|once|if|unless|but not|not|never|instead of|before|last time|yesterday|again sometime)\b/;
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
for (const [w, ...at] of [...table]) if (w.includes("'s ")) { const bare = w.replace(/'s /g, 's '); table.push([bare, ...at]); if (ALONE.has(w)) ALONE.add(bare); }      // ('the professors office': many write it so, and the ear always may)
table.sort((a, b) => b[0].length - a[0].length);
const starts = (s, w) => s === w || s.startsWith(w + ' ') || (s.startsWith(w + "'s ") && !w.includes("'"));

// The town and the office are distinct routes. A walk to the house gate
// lands in the square, not in the nested room that the visitor asked for.
export const officeRoute = hash => /^#\/house\/einstein\/room(?:\/|$)/.test(hash);
const einsteinName = /^(?:(?:albert )?(?:einstein|einstien|eintien)|albert)(?= |$)/;

/** The place at the very beginning of `s`: { to, left } or null.  `own`: a word before it said that it is hers ('your room', 'my temple'). */
function named(s, { persona = '', who = '', place = '', people = [] }, own) {
  const name = flat(who), house = persona === 'plato' ? 'cave' : CALLED['house:' + persona] ? 'house:' + persona : '', home = house || 'temple:' + persona;
  const give = (id, half, stop, w) => ({ to: half ? (id === place ? { is: 'half', id: half } : { is: 'place', id, half }) : { is: 'place', id }, ...(stop ? { stop } : {}), left: s.slice(w.length).trim() });
  const office = /^(?:(?:albert )?(?:einstein|einstien|eintien)|albert)'?s (?:country (?:the )?)?(?:professor'?s )?(?:room|office|study)\b/.exec(s);
  if (office) return give('house:einstein', 'room', '', office[0]);
  if (persona === 'einstein') {
    const work = /^(?:his |own )?(?:office|study)\b/.exec(s);
    if (work) return give('house:einstein', 'room', '', work[0]);
  }
  const hers = own || (name && s.startsWith(name + "'s ")), t = name && s.startsWith(name + "'s ") ? s.slice(name.length + 3) : s;
  if (hers && persona) {
    const cut = s.length - t.length, m = /^(?:own )?(?:(temple|sanctum|shrine)|(home|house|place|palace|realm|world))(?![\p{L}'])/u.exec(t);
    if (m) return give(m[1] ? 'temple:' + persona : home, '', '', { length: cut + m[0].length });
    for (const [w, id, half, stop] of table) if (half && id === house && starts(t, w)) return give(id, half, stop, { length: cut + w.length });
  }
  if (/^home(?![\p{L}'])/u.test(s) && persona) return give(home, '', '', 'home');
  // another persona's temple: 'Plato's temple', 'the temple of Plato'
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

/** A place named after 'in', 'at' or 'to', without a verb that asks to go there: 'let us work with him in the library'.  -> { is, id, half? } | null */
export function placeIn(text, world = {}) {
  for (const c of clauses(text)) for (const m of c.matchAll(/(?:^|\s)(?:in|at|to|into|inside) (?=\S)/gu)) { const n = named(c.slice(m.index + m[0].length).replace(/^(?:the|a|an) /, ''), world, false); if (n) { const next = n.left.split(' ')[0]; if (!next || AFTER.has(next)) return n.to; } }
  return null;
}

export function wish(text, world = {}) {
  const t = String(text || ''); if (!t.trim() || t.length > 400) return null;
  const all = clauses(t); let found = null;
  for (const c0 of all) {
    const c = c0.replace(KIND, ' ').replace(/\s+/g, ' ').trim();
    const take = TAKE.exec(c), we = GO.exec(c), go = IMPERATIVE.exec(c);
    const m = take || we || go || SHOW.exec(c); if (!m) continue;
    const rest = c.slice(m.index + m[0].length), kind = take ? 'take' : we ? 'we' : go ? 'go' : 'show';
    // Speech recognition often omits the comma in “Celina, can you take me …”.
    // Remove only the current addressee, preserving every other word (especially negation).
    let before = c.slice(0, m.index).trim();
    if (world.persona === 'einstein') before = before.replace(einsteinName, '').trim();
    for (const name of [flat(world.who), flat(world.persona)]) {
      if (name && (before === name || before.startsWith(name + ' '))) { before = before.slice(name.length).trim(); break; }
    }
    if (kind === 'go' && before && !LEAD.test(before + ' ')) continue;
    if (kind === 'go' && /^go (?:back )?home$/.test(c.slice(m.index))) continue; // dismissal, not a trip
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

/** Where do her own words say that she takes him?  'I'll take you to the rail over the sea', 'Follow me to my palace'; else, with `loose`, the first place she names. */
const TAKES = /\b(?:(?:take|bring|lead|guide|walk|show|carry) you|come with me|follow me|walk with me|(?:let's|let us|we'll|we will|we) (?:go|walk|head|travel)|(?:we're|we are|i'm|i am) (?:going|heading|off|taking you|bringing you)|welcome|here we are|this is|there it is)(?![\p{L}'])/gu;
export function promised(reply, world = {}, loose = false) {
  const all = clauses(reply);
  for (const c of all) for (const m of c.matchAll(TAKES)) { const f = find(c.slice(m.index + m[0].length), world, 'my'); if (f.to) return f; }
  if (!loose) return null;
  for (const c of all) { const w = c.split(' '); for (let i = 0; i < w.length; i++) { const s = w.slice(i).join(' '), own = w[i - 1] === 'my', n = named(s, world, own); if (n && !(n.to.is === 'place' && n.to.id === world.place && !n.to.half) && (own || s.length - n.left.length > 9 || w[i - 1] === 'the')) { const next = n.left.split(' ')[0]; if (!next || AFTER.has(next) || i + 1 === w.length) return { to: n.to, ...(n.stop ? { stop: n.stop } : {}) }; } } }
  return null;
}

/* ---- he asks to meet somebody, or to work with them (meet.js reads such a sentence to its end) ---- */
export const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/æ/g, 'ae');
/** Verbs that lead to whoever it is, at home; and those that ask them here, unless he names a place. */
export const GOES = 'meet up with|meet with|meet|visit|go and see|go to see|go see|see|call on|drop in on', CIRCLE = '(?:gathering|council|circle|round ?table|symposium|meeting|conversation|discussion|talk)', WITH = 'work together with|work with|start working with|start work with|join up with|team up with|collaborate with|sit down with|sit with|talk with|talk to|speak with|speak to|think with|join';
/** To call several: "hold a gathering with", "gather", "bring .. together" (these last two only with "together" after the names: meet.js looks). */
export const GATHERS = `(?:hold|have|call|convene|start|open|host|begin|arrange|form|make) (?:a|an|the|our|another|one) (?:[\\p{L}]+ )?${CIRCLE}(?: of (?:(?:the|great|our) )*minds)? (?:with|of|between|among|for)|gather|assemble|convene|summon|call together|bring together|get together with|bring|call|get|put`;
export const MEETS = `(?:^|\\s)(${GOES}|${WITH}|${GATHERS})(?= )`; const MEET = new RegExp(MEETS, 'u');
/** "Let's hold a gathering of minds", and nobody is named: then he is asked whom he wants there (ui/circle.js, `gather`). */
const HOLD = /^(?:(?:please|now|then|so|ok|okay|well|and|let's|lets|let us|(?:can|could|may|shall|should) (?:we|i|you)|(?:we|i) (?:want|would like|need) to|(?:i|we)'d (?:like|love) to|i would love to) )*(?:hold|have|call|convene|start|open|host|begin|arrange) (?:a|an|the|our|another) (?:[\p{L}]+ )?(?:(?:gathering|council|circle|round ?table|symposium)(?: of (?:(?:the|great|our) )*minds)?|meeting of (?:(?:the|great|our) )*minds)(?: (?:here|now|please|together|again|tonight|with (?:some|several|a few) of (?:them|you|the others)))*$/u;
export const mayGather = text => { const t = String(text || ''); return t.length < 160 && clauses(t).some(c => HOLD.test(fold(c))); };
/** The first look, before anything of a talk of several is loaded: such a verb, and one of these names. */
export function mayMeet(text, names = []) {
  const t = fold(String(text || '').slice(0, 600).toLowerCase()); if (!MEET.test(' ' + t.replace(/\s+/g, ' '))) return false;
  return /(?<!\p{L})professor(?!\p{L})/u.test(t) || names.some(n => fold(n).toLowerCase().split(/[^\p{L}]+/u).some(w => w.length > 2 && w !== 'the' && new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'u').test(t)));
}
