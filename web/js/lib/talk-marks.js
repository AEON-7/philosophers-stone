// ONE READER FOR EVERYTHING A PERSONA'S REPLY MAY CARRY beside its words (docs/ALIVE.md): the
// blocks ```board, ```form, ```chart and ```journal, and the marks [[feel warm 0.6]] [[go balcony]].  Pure: no page, no network.
// Tested in tests/js/talk-marks.test.mjs (the blocks also by the board's own tests/js/board-words.test.mjs).
//
//   const f = createFilter({ blocks: ['board', 'form', 'chart', 'journal'], dollars: () => bool, marks: true, knows: name => bool })
//   f.push(piece) -> { say, show, lines, parts, acts, odd }     f.end() -> the same     f.inside -> the block it stands in, or ''
//     say     what the voice may have         lines   [{ block, line }], each as soon as it is whole
//     show    what the page may have: the same, and code of other kinds (```js) as it was written
//     parts   the same piece in its order: { say } { open: 'board' } { line, block } { close: 'board' }
//     acts    with `marks`: what the marks ask for, [{ do, name?, target?, feel?, for?, at }]; at: letters of `say` before it
//     odd     what looked like a mark (or like *smiles*) and is none: nothing done
//     stage   (true unless it is said otherwise) stage directions go too, only for replies that use marks
//     sheet   her note of the place, or '': what she repeats of it is dropped, from [TEMPLE SHEET to [END OF SHEET] and every whole line of it but an example's
//     knows   is this the name of something here?  Only then is [go balcony], in single brackets, a mark; without it such words are speech
//   blocksOf(text) -> [{ block, lines }]       strip(text) -> the text without blocks (and without other code): what is spoken
//   clean(text)    -> { text, acts } of a FINISHED text for the page: no blocks, no marks, other code kept.  While a reply streams,
//                     paint the joined `show`, never clean(what has come so far): that would flash half marks.
//
// THE PROMISE: a word of a block never reaches the voice, however the reply is cut into pieces; and a word outside is never lost, doubled or late:
// WHAT IS UNCERTAIN IS SPOKEN.  tests/js/talk-ordinary.test.mjs holds it against what 0.4.1 spoke, letter by letter.
// The filter runs in every conversation, with a board or without.  It holds back only what could still become a fence.  Code of any
// other kind (```js) is not read aloud either; it was never meant to be, but three backticks cut in two used to let it through.

export const BLOCKS = ['board', 'form', 'chart', 'journal'];
const LONG = 80, LINES = 160;
// The words a line of each block may begin with.  They tell where speech begins again when nobody closed the block; a journal is
// written in plain words, so there nothing can tell.
export const WORDS = {
  board: new Set(['title', 'heading', 'headline', 'header', 'write', 'text', 'words', 'note', 'math', 'eq', 'equation', 'formula', 'axes', 'axis', 'plot', 'graph', 'curve', 'line', 'arrow', 'circle', 'dot', 'point', 'label', 'picture', 'image', 'wipe', 'erase', 'clear', 'page']),
  form: new Set(['bulb', 'julia', 'box', 'menger', 'sierpinski', 'spheres', 'kleinian', 'plant', 'attractor', 'breathe', 'color', 'colour', 'name', 'rule', 'eye']),
  chart: new Set(['line', 'bars', 'dots', 'number', 'table', 'source', 'columns', 'row', 'title', 'unit']),
};
export const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g;

// ---------------------------------------------------------------------------------------------------------------- the marks
const W = s => s.split(' ');
export const MOODS = W('calm warm joy playful amused tender longing wonder proud thoughtful concerned sad stern surprised shy inspired');
export const GESTURES = W('nod shake bow wave beckon offer point laugh sigh think shrug clap heart twirl hush stretch');
export const THINGS = W('stand stroll sit lean lie read write admire paint pour dance invite');
const LIKE = { happy: 'joy', smiling: 'joy', glad: 'joy', joyful: 'joy', delighted: 'joy', excited: 'joy', smile: 'joy', love: 'tender', loving: 'tender', affectionate: 'tender', curious: 'wonder', awe: 'wonder',
  worried: 'concerned', serious: 'stern', peaceful: 'calm', relaxed: 'calm', pensive: 'thoughtful', nostalgic: 'longing', hug: 'heart', walk: 'stroll', change: 'wear', move: 'go',
  bring: 'go', take: 'go', travel: 'go', lead: 'go', return: 'go', gesture: 'do', emote: 'do', mood: 'feel', emotion: 'feel' };
const VERBS = new Set(['feel', 'do', 'go', 'look', 'wear', 'show', ...THINGS]), KNOWN = new Set([...VERBS, ...MOODS, ...GESTURES, ...Object.keys(LIKE)]);
const SMALL = /^(a|an|the|to|at|on|in|by|over|into|my|your|down|up|out|back|and)$/, HIM = /^(him|you|visitor|guest|user)$/, SLUG = /^[a-z0-9][a-z0-9:/-]{0,59}$/;
const MOST = 80, WRAP = /[`"“”'‘’«»]/;
const word = w => { if (KNOWN.has(w)) return LIKE[w] || w; for (const cut of [/s$/, /es$/, /ing$/]) { const b = w.replace(cut, ''); if (b !== w && KNOWN.has(b)) return LIKE[b] || b; } return w; };
const words = s => s.toLowerCase().replace(/[:=,;!?()*]/g, ' ').replace(/_/g, '-').replace(/\.(?!\d)/g, ' ').trim().split(/\s+/).filter(Boolean);
/** The inside of one mark -> an act, or null. */
export function readMark(inside) {
  const w = words(inside); if (!w.length) return null;
  let v = word(w[0]), a = w.slice(1);
  if (MOODS.includes(v)) { a = w; v = 'feel'; } else if (GESTURES.includes(v) && !(v === 'point' && a.length)) { a = [v]; v = 'do'; } else if (v === 'point') v = 'show';
  if (!VERBS.has(v)) return null;
  if (v === 'do' && a.length && MOODS.includes(word(a[0]))) v = 'feel';
  if (v === 'feel') {
    const feel = {}; let last = null;
    for (const x of a) { const m = word(x); if (MOODS.includes(m)) { if (Object.keys(feel).length < 2) feel[last = m] ??= /^smil/.test(x) ? 0.5 : 0.6; } else if (last && /^\d*\.?\d+%?$/.test(x)) { const n = parseFloat(x) / (x.endsWith('%') ? 100 : 1); if (n <= 1) feel[last] = n; last = null; } }
    return last || Object.keys(feel).length ? { do: 'feel', feel } : null;
  }
  if (/[,;]/.test(inside) && ['go', 'look', 'show', 'wear'].includes(v)) { const b = words(inside.split(/[,;]/)[0]).slice(1); if (b.length) a = b; }     // two wishes in one mark: the first
  a = a.filter(x => !SMALL.test(x)); if (v === 'go' && a.length > 1 && HIM.test(a[0])) a.shift();                                                     // [[bring him palace]]
  if (v === 'do') { const g = word(a[0] || ''); return GESTURES.includes(g) ? { do: 'gesture', name: g } : THINGS.includes(g) ? { do: 'be', name: g } : null; }
  if (v === 'wear' && a[0] === 'for') return SLUG.test(a.slice(1).join('-')) ? { do: 'wear', for: a.slice(1).join('-') } : null;
  const t = a.length && HIM.test(a[0]) ? 'him' : a.join('-');
  if (THINGS.includes(v)) return !t ? { do: 'be', name: v } : SLUG.test(t) ? { do: 'be', name: v, target: t } : null;
  return SLUG.test(t) ? { do: v, target: t } : null;
}
const CAPITAL = /^\p{Lu}/u, FOREIGN = /^(?![\p{Lu}\p{Script=Latin}])\p{L}/u;
/** Between double brackets: is it a mark, or a try at one?  Then its words are never shown, also when it cannot be read.  Otherwise (`[[rose garden]]`,
 *  `[[Love Letters]]`, a whole sentence) they are words like any others, and stay. */
export function isTry(inside, knows = () => false) {
  const s = inside.trim(); if (!s || s[0] === '/') return true;
  const w = words(s), v = word(w[0] || ''), rest = w.slice(1); if (w.length > 7) return false;
  if (FOREIGN.test(s)) return w.length < 4;                                                                                               // [[улыбка]]: she has put a mark into the language of the talk
  if (v === 'point' && rest[0] === 'of') return false;                                                                                    // [[Points of interest]]
  if (!KNOWN.has(v)) return isStage(w[0]) && (!rest.length || HIM.test(rest[0]));                                                       // [[kiss him]]
  if (!VERBS.has(v) && !(v === 'point' && rest.length)) return rest.every(x => MOODS.includes(word(x)) || SMALL.test(x) || HIM.test(x) || /^[\d.]+%?$|ly$/.test(x));   // [[smile at him]], but not [[wave function]]
  if (!CAPITAL.test(s) || !s.split(/\s+/).slice(1).some(x => CAPITAL.test(x))) return true;
  const act = readMark(s); return !!act && (v === 'feel' || v === 'do' || act.target === 'him' || act.target === 'around' || (!!act.target && knows(act.target)));                       // a title: [[Stand By Me]]
}
/** Between single brackets: the whole contract, word for word, and a name that is here.  -> the act, or null: then it is speech, brackets and all. */
function single(inside, knows) {
  const w = words(inside), v = w[0], act = VERBS.has(v) && w.length > 1 ? readMark(inside) : null; if (!act) return null;
  if (v === 'feel') return w.slice(1).every(x => MOODS.includes(word(x)) || /^[\d.]+%?$/.test(x)) ? act : null;
  if (v === 'do') return w.length === 2 ? act : null;
  return act.target && (v === 'look' && (act.target === 'him' || act.target === 'around') ? true : act.target !== 'him' && knows(act.target)) ? act : null;
}
const couldBeSingle = s => { const [all, v, stop] = /^([a-z]*)([\s:=,]?)/.exec(s); return stop ? VERBS.has(v) : all.length === s.length && [...VERBS].some(c => c.startsWith(v)); };

// ---- A STAGE DIRECTION: *smiles softly*, _walks to the window_.  Said about herself, not to him, so it goes; and nothing is done, for nobody can tell
// what was meant.  It is taken out only when it is surely one: alone between single stars or underscores, at the beginning of a sentence, a listed verb in
// the third person and then a way or a part of the body, and after it a new sentence begins.  Everything else is speech: **bold**, a heading, a title
// (*Waves*, *Walks in Rome*), a point of a list, a stressed word, anything between round brackets.
const ALONE = new Set(W('smiles grins beams smirks nods laughs chuckles giggles sighs winks blushes bows shrugs pauses ponders kneels beckons waves'));       // enough by themselves
const FEET = new Set([...ALONE, ...W('leans walks steps turns looks glances gazes sits stands gestures points twirls claps dances settles rests breathes thinks strolls stretches hums rises moves reaches')]);
const HANDS = new Set(W('shakes tilts bows raises lowers lifts opens closes takes places touches brushes extends offers holds rests leans'));                    // these need what they are done with
const STAGE = [...new Set([...FEET, ...HANDS])], isStage = w => ['kiss', 'hug', 'touch'].includes(w) || STAGE.some(v => v === w || v === w + 's' || v === w + 'es');
const ONE = '(?:my|your|her|his|the|an?|one|both|him|you|himself|herself|\\p{Lu}\\p{L}+)', LY = "(?:\\p{L}+ly|softly)";
const WAY = new RegExp(`^(?:${LY}|up|down|back|away|closer|nearer|forward|aside|again|out (?:over|at|of|into|across|for|towards?) ${ONE}|(?:at|to|towards?|into|from|around|across|over|by|beside|near|with|against|through|on|onto|for) ${ONE}|and (?:then )?\\p{L}+s)(?![\\p{L}])`, 'u');
const PART = new RegExp(`^(?:${ONE} (?:\\p{L}+ )?(?:hands?|arms?|heads?|chin|fingers?|fingertips|hair|shoulders?|cheeks?|eyebrows?|brows?|window|door|curtains?|book|lamp|candle|cup)|(?:her|his|my) (?:gaze|eyes)|an? (?:\\p{L}+ )?(?:breath|step|seat|sip))(?![\\p{L}])`, 'u');
const PLAIN = /^[\p{L} ,'’-]+\.?$/u, SPEAKS = /\b(?:i|we|is|are|am|was|were|will|can)\b/i, STAGE_MOST = 70;
/** What stands between the stars, `past` before them -> 0 speech, 1 surely a direction, 2 only when a sentence follows on the same line.  One word alone
 *  could be a title or an answer: with a capital it counts only as the reply's first word, and *waves* not after a question. */
function direction(t, past) {
  const m = /^([A-Z]?[a-z]+)(?: (.+?))?\.?$/.exec(t); if (!m || !PLAIN.test(t) || SPEAKS.test(t)) return 0;
  const v = m[1].toLowerCase(), rest = m[2] || '', big = v !== m[1]; if (!FEET.has(v) && !HANDS.has(v)) return 0;
  if (!rest) return !ALONE.has(v) || (v === 'waves' && (big || /\?["”’»]?$/.test(past))) ? 0 : !big ? 1 : past ? 0 : 2;
  if (big) return (FEET.has(v) && new RegExp(`^${LY}$|^(?:at|to|towards?) (?:you|him)$`, 'u').test(rest)) || (HANDS.has(v) && PART.test(rest)) ? 1 : 0;
  return (FEET.has(v) && WAY.test(rest)) || (HANDS.has(v) && PART.test(rest)) ? 1 : 0;
}
/** Does something new begin behind it?  null: that cannot be seen yet. */
function begins(after, end, same) {
  const [, gap, stars, a, b] = /^(\s*)([*_]*)([^\s*_]?)([^]?)/.exec(after);
  if (!gap && after) return false;
  if (!a) return b ? stars.length === 1 && gap.includes('\n') : !end ? null : !same && !stars;                                 // (a star and a space: the first point of a list)
  if (CAPITAL.test(a)) return !same || (gap.includes('\n') ? false : a !== 'I' ? true : !b && !end ? null : /\p{L}/u.test(b));                 // *Looks* I can live without
  if (gap.includes('\n')) return !stars && /["“«'‘`#>\-•\d]/.test(a);
  if (stars.length !== 1) return !stars && !same && /["“«‘¡¿]/.test(a);
  const w = /^\s*[*_]([a-z]*)([^]?)/.exec(after); return w[2] || end ? FEET.has(w[1]) || HANDS.has(w[1]) : STAGE.some(v => v.startsWith(w[1])) ? null : false;     // *smiles* *nods*
}
const NO_END = /(?:^|[\s(])(?:\d+|\p{L}|e\.g|i\.e|cf|vs|etc|ca|st|dr|mrs?)\.$/iu;                                                       // 1. or e.g.: no sentence has ended there

// Some models narrate the pose instead of emitting a mark. Recognize a
// whole, closed gesture sentence only. Never turn inferred prose into an
// action: actual [[do ...]] and [[feel ...]] marks have their own reader.
const manners = W('slowly softly slightly gently warmly faintly quietly briefly thoughtfully lightly knowingly wryly ruefully');
const poses = W('smile grin chuckle laugh sigh nod shrug wink blink frown pause');
const poseStarts = [...poses, ...manners, ...W('shake tilt bow raise lower close open')];
const manner = `(?:${manners.join('|')})`;
const pose = `(?:${poses.join('|')}|(?:shake|tilt|bow|nod) my head|(?:raise|lower) (?:my (?:eyebrows?|brow|hand)|an eyebrow)|(?:close|open) my eyes)`;
const motion = `(?:${manner} )?${pose}(?: ${manner})?`;
const narrated = new RegExp(`^I ${motion}(?:,? (?:and |then |and then )(?:I )?${motion}){0,2}$`, 'i');
const wrappers = { '*': '*', '_': '_', '(': ')' };
// null: wait for another token; 0: speech; otherwise how much to omit.
function narratedLength(input, end) {
  const close = wrappers[input[0]], start = close ? 1 : 0;
  const text = input.slice(start, start + STAGE_MOST + 2);
  const prefix = /^I ([a-z]*)/i.exec(text);
  if (!prefix) return !end && /^(?:I)?$/i.test(text) ? null : 0;
  const word = prefix[1].toLowerCase();
  if (!poseStarts.some(v => v === word || (text.length === prefix[0].length && v.startsWith(word)))) return 0;
  const at = close ? text.indexOf(close) : text.search(/[.!…\n]/);
  if (at < 0 && !end && text.length <= STAGE_MOST && /^[a-z ,]*[.!…]?$/i.test(text)) return null;
  if (at < 0 && (close || !end)) return 0;
  const body = at < 0 ? text : text.slice(0, at);
  if (body.length > STAGE_MOST || !narrated.test(body.trimEnd().replace(/[.!…]$/, ''))) return 0;
  const size = start + body.length + (at < 0 || text[at] === '\n' ? 0 : 1);
  if (size === input.length && !end) return null;
  return !input[size] || /\s/.test(input[size]) ? size : 0;
}

function stageDirections(holes, on) {
  let spoken = 0;
  let hold = '', at = 0, past = '', gap = true, ticks = 0, skip = false;       // at: letters taken in before `hold`; past: the last letters given out; skip: the space after what went
  const fresh = () => gap && (!past || (/[.!?…]["”’»]?$/.test(past) && !NO_END.test(past)));
  return (piece, end, acts) => {
    const all = hold + piece, odd = [], was = at; let say = '', i = 0; hold = '';
    // Action offsets refer to the speech that remains, not the omitted
    // narration. This also keeps later marks on time in a group conversation.
    let next = 0;
    const sync = () => {
      while (next < acts.length && acts[next].at <= was + i) acts[next++].at = spoken + say.length;
    };
    const put = c => { if (skip) { skip = false; if (c === ' ') return; } say += c; if (c === '`') ticks ^= 1; if (/\s/.test(c)) gap = true; else { past = ((gap && past ? past + ' ' : past) + c).slice(-12); gap = false; } };
    for (; i < all.length; i++) {
      if (next < acts.length) sync();
      const c = all[i];
      if (on && !ticks && (c === 'I' || c === 'i' || wrappers[c]) && fresh()) {
        const size = narratedLength(all.slice(i), end);
        if (size === null) break;
        if (size) { odd.push(all.slice(i, i + Math.min(40, size))); i += size - 1; skip = true; continue; }
      }
      if ((c !== '*' && c !== '_') || ticks) { put(c); continue; }
      let n = 1; while (all[i + n] === c) n++;
      if (i + n === all.length && !end && n < 8) break;                                                                 // ** or *?
      if (n % 2 === 0 && holes.delete(was + i + n / 2)) { skip = gap; i += n - 1; continue; }                                 // *[[do nod]]*: the mark is gone, and its stars with it
      if (on && n === 1 && fresh()) {
        const rest = all.slice(i + 1, i + 2 + STAGE_MOST), k = rest.indexOf(c), t = k < 0 ? rest : rest.slice(0, k);
        if (k < 0) { if (!end && rest.length <= STAGE_MOST && (rest.includes(' ') ? PLAIN.test(rest) && isStage(rest.slice(0, rest.indexOf(' ')).toLowerCase()) : STAGE.some(v => v.startsWith(rest.replace(/\.$/, '').toLowerCase())))) break; }
        else { const d = direction(t, past), b = d ? begins(all.slice(i + k + 2), end, d === 2) : false; if (b === null) break; if (b) { odd.push((c + t + c).slice(0, 40)); i += k + 1; skip = true; continue; } }
      }
      for (let j = 0; j < n; j++) put(c); i += n - 1;
    }
    sync();
    spoken += say.length;
    while (next < acts.length) acts[next++].at = spoken;
    hold = all.slice(i); at = was + i; return { say, odd };
  };
}
/** How much of an unclosed mark belongs to the mark: the verb and its one name (and the number after a mood). */
const INNER = '[^\\[\\]\\n]', NEST = new RegExp(`^\\[\\[(${INNER}{1,60})\\[\\[(${INNER}{0,60})\\]\\](${INNER}{0,24})\\]\\]`);                // [[feel [[do nod]] joy 0.5]]
/** Could `s` still become one? */
const nests = s => new RegExp(`^\\[\\[${INNER}{1,60}(\\[(\\[${INNER}{0,60}(\\](\\](${INNER}{0,24}\\]?)?)?)?)?)?$`).test(s);
const lead = s => { const m = /^\s*([a-z]+)[:=]?(?:\s+(?:to|the|at|on|for|him|her)\b)*(?:\s+[a-z0-9:/-]+)?,?(?:\s+[01]?\.?\d*(?![a-z]))?\s*/i.exec(s), v = m && word(m[1].toLowerCase()); return m && (VERBS.has(v) || (KNOWN.has(v) && m[0].length === s.length)) ? m[0].length : 0; };

/** The marks half: `push(piece)`/`end()` -> { say, acts, odd }. What looks like a try at a mark is never seen or heard; it is done only when
 *  it can be read, and never inside quotes or code. */
export function createMarks(knows = () => false, stage = true) {
  const holes = new Set(), told = stageDirections(holes, stage);
  let held = '', code = 0, run = 0, before = '', clean = 0, out = { say: '', acts: [], odd: [] };
  const ticks = () => { if (run) { code = code ? (run >= code ? 0 : code) : run; run = 0; } };
  const emit = s => { for (const c of s) { if (c === '`') run++; else { ticks(); if (c === '\n' && code && code < 3) code = 0; } before = c; } out.say += s; clean += s.length; };
  const gone = n => { if (before === '*' || before === '_') holes.add(clean); held = held.slice(n); if (held[0] === " " && /^$|[\s"“(]/.test(before)) held = held.slice(1); };
  const take = (inside, n, may) => { const act = may ? readMark(inside) : null; if (act) out.acts.push({ ...act, at: clean }); else out.odd.push(inside.trim().slice(0, 40)); gone(n); };
  const step = last => {
    for (;;) {
      const i = held.search(/[`"“”'‘’«»]?\[|[`"“”'‘’«»]$/);
      if (i < 0) { emit(held); held = ''; return; }
      emit(held.slice(0, i)); held = held.slice(i);
      if (WRAP.test(held[0])) {                                       // a mark alone between quotes or ticks: gone, not done
        if (held.length < 3 && !last) return;
        if (held.slice(1, 3) === '[[' && before !== held[0]) {
          const m = /^.\[\[([^\]\n]{0,80})\]\]([\s\S])/.exec(held), nl = held.indexOf('\n');
          if (!m && !last && nl < 0 && held.length < MOST + 8 && !/^.\[\[[^\]]*\][^\]]/.test(held)) return;
          if (m && WRAP.test(m[2]) && isTry(m[1])) { if (held.length < m[0].length + 1 && !last) return; take(m[1], m[0].length, false); continue; }
        }
        emit(held[0]); held = held.slice(1); if (held[0] !== '[') continue;
      }
      ticks();
      if (code) { emit('['); held = held.slice(1); continue; }
      if (held.length < 2 && !last) return;
      if (held.startsWith('[[[') && held[3] !== '[') {                  // one bracket too many: [[[do nod]]]
        const m = /^\[\[\[([^[\]\n]{0,80})\]\]/.exec(held); if (!m && !last && /^\[\[\[[^[\]\n]{0,80}\]?$/.test(held)) return;
        if (m && isTry(m[1], knows)) held = held.slice(1);
      }
      const two = held[1] === '[', from = two ? 2 : 1, k = held.indexOf(']', from), nl = held.indexOf('\n'), again = held.indexOf('[', from);
      if (k >= 0 && k - from <= MOST && (nl < 0 || nl > k) && (again < 0 || again > k)) {
        if (held.length < k + 3 && !last) return;
        if (two) { let e = k + 2; while (held[e] === ']' && e < k + 8) e++; if (e > k + 2 && isTry(held.slice(from, k), knows)) { if (e === held.length && e < k + 8 && !last) return; held = held.slice(0, k + 2) + held.slice(e); } }      // ]]]: the rest of it goes too
        const inside = held.slice(from, k), shut = two && held[k + 1] === ']', n = k + (shut ? 2 : 1), next = held[n] || '';
        if (two && shut) {
          if (isTry(inside, knows)) take(inside, n, true);
          else if (/^[\p{L}]/u.test(inside.trim())) { out.odd.push(inside.slice(0, 40)); held = held.slice(n); emit(inside); }          // [[Black Holes]]: the words stay
          else { emit(held.slice(0, n)); held = held.slice(n); }                                                                          // [[0, 1]]: nothing of ours
        } else if (two ? KNOWN.has(word(words(inside)[0] || '')) && isTry(inside, knows) : couldBeSingle(held.slice(1)) && !/[\w\])]/.test(before) && !/[(:]/.test(next) && single(inside, knows)) take(inside, n, true);
        else { emit('['); held = held.slice(1); }
        continue;
      }
      if (two && again > 0) {
        const m = NEST.exec(held);
        if (m && KNOWN.has(word(words(m[1])[0] || '')) && isTry(m[1] + ' ' + m[3], knows) && isTry(m[2], knows)) { if (held.length === m[0].length && !last) return; const act = readMark(m[2]); if (act) out.acts.push({ ...act, at: clean }); take(m[1] + ' ' + m[3], m[0].length, true); continue; }
        if (!m && !last && KNOWN.has(word(words(held.slice(2, again))[0] || '')) && nests(held)) return;
      }
      if (nl >= 0 || again > 0 || held.length > MOST + 3 || last || (!two && !couldBeSingle(held.slice(1)))) {    // never closed, or none: the mark's own words go, the sentence stays, nothing is done
        const open = held.slice(2, nl < 0 ? undefined : nl), half = last && nl < 0 && /^[a-z]*$/.test(open) && [...KNOWN].some(v => v.startsWith(open));       // (half: cut off in its first word, [[fe)
        const cut = !two ? 0 : half ? open.length : lead(open);
        if (cut || (two && half)) { out.odd.push(held.slice(2, 2 + cut).trim().slice(0, 40)); gone(2 + cut); } else { if (!two) emit('['); held = held.slice(from); }
        continue;
      }
      return;
    }
  };
  const give = last => { const r = out; out = { say: '', acts: [], odd: [] }; const t = told(r.say, last, r.acts); r.say = t.say; r.odd.push(...t.odd); return r; };
  return { push(p) { held += p; step(false); return give(); }, end() { step(true); if (held) { emit(held); held = ''; } return give(true); } };
}

// ---------------------------------------------------------------------------------------------------------------- her sheet, said back
const HEAD = '[TEMPLE SHEET', TAIL = '[END OF SHEET]', SHEET_MOST = 6000, SAME = 10;
const bareLine = s => s.replace(/^[\s>*-]+/, '');
/** A small model sometimes repeats the note it was given.  From [TEMPLE SHEET to [END OF SHEET] everything goes, and so does a line that is, whole, a line
 *  of it.  A line is held back only while it reads letter for letter like the beginning of one.  An example between two fences on the sheet (the blackboard's) is
 *  there to be written just so: its lines are no note, and stay.  (server/marks.py unsheet is the same.) */
export function unsheet(sheet = '') {
  const lines = [...new Set(String(sheet || '').replace(/^```[a-z]*\n[^]*?^```$/gm, '').split('\n').map(l => bareLine(l).trim()).filter(l => l.length >= SAME && !l.startsWith(HEAD)))];
  let buf = '', begins = true, inside = false, blank = false;
  function step(end) {
    let out = '';
    for (;;) {
      if (blank) { buf = buf.replace(/^\s+/, ''); if (!buf) return out; blank = false; begins = true; }
      if (inside) {
        const k = buf.indexOf(TAIL);
        if (k >= 0 && k <= SHEET_MOST) { buf = buf.slice(k + TAIL.length); inside = false; blank = true; continue; }
        if (!end && k < 0 && buf.length < SHEET_MOST + TAIL.length) return out;
        inside = false; const c = buf.search(/[\]\n]/); buf = buf.slice(c < 0 ? buf.length : c + 1); begins = c >= 0; continue;      // nobody ended it: its first bracket goes, the rest is read as words
      }
      if (!buf) return out;
      const nl = buf.indexOf('\n');
      if (begins && lines.length) {
        const l = bareLine(nl < 0 ? buf : buf.slice(0, nl));
        if (nl >= 0 || end) { if (lines.includes(l.trim())) { buf = nl < 0 ? '' : buf.slice(nl + 1); continue; } } else if (lines.some(x => x.startsWith(l) || x === l.trim())) return out;
      }
      const h = buf.indexOf(HEAD), stop = nl < 0 ? buf.length : nl + 1;
      if (h >= 0 && h < stop) { out += buf.slice(0, h); buf = buf.slice(h); inside = true; continue; }
      let n = stop; if (nl < 0 && !end) for (let k = Math.min(HEAD.length - 1, buf.length); k > 0; k--) if (HEAD.startsWith(buf.slice(-k))) { n = buf.length - k; break; }
      out += buf.slice(0, n); if (n) begins = nl >= 0; buf = buf.slice(n); if (nl < 0) return out;
    }
  }
  return { push(p) { buf += p; return step(false); }, end() { const s = step(true); buf = ''; return s; } };
}

// ---------------------------------------------------------------------------------------------------------------- the blocks
export const firstWord = line => { const m = /^\s*(?:[-*•]\s+)?(?:\*\*)?([A-Za-z]{2,12})(?:\*\*)?\s*(?::|\s|$)/.exec(line.slice(0, 40)); return m ? m[1].toLowerCase() : ''; };
const known = (block, line) => !WORDS[block] || WORDS[block].has(firstWord(line)) || /^\s*#{1,3}\s/.test(line);

export function createFilter({ blocks = BLOCKS, dollars = false, marks = false, stage = true, sheet = null, knows } = {}) {
  const wantsMath = typeof dollars === 'function' ? dollars : () => !!dollars;
  let mode = 'out', hold = '', ticks = 0, pad = '', line = '', long = false, blank = false, block = '', fresh = false, sent = 0;       // mode: out | code | block | math
  let parts, said, shown;
  const heard = marks ? createMarks(knows, stage) : null, seen = marks ? createMarks(knows, stage) : null, own = sheet === null ? null : unsheet(sheet);
  const code = s => { shown += s; };                                       // code of another kind: for the eye alone
  let begun = false;                                                       // is there anything on this line yet?  A page for her journal begins one; quoted in a sentence, ```journal is code
  const opens = t => blocks.includes(t) && (t !== 'journal' || fresh || !begun);
  const say = s => { if (!s) return; const nl = s.lastIndexOf('\n'); begun = (nl < 0 && begun) || /\S/.test(s.slice(nl + 1)); said += s; shown += s; const l = parts[parts.length - 1]; if (l && 'say' in l) l.say += s; else parts.push({ say: s }); };
  const open = b => { say('\n\n'); mode = 'block'; block = b; line = ''; long = blank = fresh = false; sent = 0; parts.push({ open: b }); };
  const give = () => { const l = line.replace(CONTROL, ''); line = ''; if (long) { long = false; } if (!l.trim()) { blank = true; return; } blank = false; sent++; if (sent <= LINES) parts.push({ line: l, block }); };
  const close = () => { begun = false; if (line.trim()) give(); line = ''; parts.push({ close: block }); mode = 'out'; block = ''; };
  /** Is the block over although nobody closed it?  A long line that begins with none of our words, after an empty line: that is speech again. */
  const over = () => blank && line.length > LONG && !known(block, line);

  /** The run of backticks held in `hold` has ended; `c` is what follows it ('' at the end of the reply). */
  function fence(n) {
    if (mode === 'code') { code('`'.repeat(n)); if (n >= ticks) { mode = 'out'; const k = shown; say(' '); shown = k; begun = true; } return; }
    if (mode === 'block') { close(); mode = 'word'; line = ''; ticks = n; fresh = true; return; }      // it may open another one at once
    mode = 'word'; line = pad = ''; ticks = n; fresh = false;
  }
  /** Behind three backticks: whose block is it?  `line` holds what has come of the word.  true: decided. */
  function word(c) {
    if (c === ' ' || c === '\t') { if (!line && !fresh) { pad += c; return true; } }      // "``` board" opens; after a closing fence only "```board" does
    const t = line.toLowerCase();
    if (/[a-z]/i.test(c) && t.length < 12 && blocks.some(b => b.startsWith(t + c.toLowerCase()))) { line += c; return true; }
    if (opens(t) && !/[\w.+#-]/.test(c || ' ')) { open(t); if (c && c !== '\n' && c !== ':') take(c); return true; }
    if (fresh) { mode = 'out'; const l = line; line = ''; say(' ' + l); if (c) take(c); return true; }
    mode = 'code'; code('`'.repeat(ticks) + pad + line); line = ''; if (c === '`') hold = c; else code(c); return true;
  }
  function take(c) {
    if (hold && hold[0] === '`') {
      if (c === '`') { if (hold.length < 64) hold += c; return; }
      const n = hold.length, h = hold; hold = '';
      if (mode === 'code' && n < 3) code(h);
      if (n >= 3) { fence(n); if (mode === 'out') { take(c); return; } } else if (mode === 'block') line += h; else if (mode === 'out') say(h); else if (mode === 'math') line += h;
      if (mode === 'code' && n >= 3) return;
    }
    if (c === '`' && mode !== 'word') { hold = '`'; return; }
    if (mode === 'word') { word(c); return; }
    if (mode === 'code') { code(c); return; }
    if (mode === 'block') {
      if (c === '\n') { if (over()) { const l = line; line = ''; parts.push({ close: block }); mode = 'out'; say(l + '\n'); } else give(); return; }
      if (line.length < 600) line += c; else long = true;
      if (over()) { const l = line; line = ''; parts.push({ close: block }); mode = 'out'; for (const x of l) take(x); }
      return;
    }
    if (mode === 'math') {                                                  // $$ … $$ or \[ … \], taken for the board
      line += c;
      if (line.endsWith(ticks === 1 ? '\\]' : '$$')) { const l = line.slice(0, -2).replace(/\s+/g, ' ').trim(); line = ''; mode = 'out'; if (l) parts.push({ open: 'board', loose: true }, { line: 'math ' + l, block: 'board' }, { close: 'board' }); say(' '); }
      else if (line.length > 400 || /\n\s*\n$/.test(line)) { const l = (ticks === 1 ? '\\[' : '$$') + line; line = ''; mode = 'out'; say(l); }
      return;
    }
    if (hold) {                                                              // a lone $ or \ waiting for its second half
      const h = hold; hold = '';
      if (h + c === '$$' || h + c === '\\[') { mode = 'math'; ticks = c === '[' ? 1 : 0; line = ''; return; }
      say(h);
    }
    if ((c === '$' || c === '\\') && wantsMath()) { hold = c; return; }
    say(c);
  }
  const run = (fn, last) => {
    parts = []; said = shown = ''; fn();
    if (!marks) return { say: said, show: shown, lines: parts.filter(p => 'line' in p), parts, acts: [], odd: [] };
    // the marks come out of the words as they stand between the blocks (never out of a block); what is done is read from what is heard
    const out = [], acts = [], odd = [], more = r => { said += r.say; if (r.say) out.push({ say: r.say }); acts.push(...r.acts); odd.push(...r.odd); };
    said = ''; for (const p of parts) { if ('say' in p) more(heard.push(p.say)); else out.push(p); }
    shown = seen.push(shown).say;
    if (last) { more(heard.end()); shown += seen.end().say; }
    return { say: said, show: shown, lines: out.filter(p => 'line' in p), parts: out, acts, odd };
  };
  return {
    push(piece) { return run(() => { const s = String(piece ?? ''); for (const c of own ? own.push(s) : s) take(c); }); },
    end() {
      return run(() => {
        if (own) for (const c of own.end()) take(c);
        if (hold && hold[0] === '`') { const n = hold.length, h = hold; hold = ''; if (n >= 3) fence(n); else if (mode === 'block') line += h; else if (mode === 'out') say(h); else if (mode === 'math') line += h; else if (mode === 'code') code(h); } else if (hold) { say(hold); hold = ''; }
        if (mode === 'word') { const t = line.toLowerCase(); if (opens(t)) { open(t); close(); } else if (fresh) say(' ' + line); else code('`'.repeat(ticks) + pad + line); }
        if (mode === 'block') { if (over()) { const l = line; line = ''; parts.push({ close: block }); say(l); } else close(); }
        if (mode === 'math') say((ticks === 1 ? '\\[' : '$$') + line);
        mode = 'out'; line = ''; hold = '';
      }, true);
    },
    get inside() { return mode === 'block' ? block : ''; },
  };
}

/** Every block of a finished text, in its order. */
export function blocksOf(text, opts) {
  const f = createFilter(opts), out = []; let b = null;
  for (const p of [...f.push(text).parts, ...f.end().parts]) { if (p.open) out.push(b = { block: p.open, lines: [], ...(p.loose ? { loose: true } : {}) }); else if ('line' in p) b.lines.push(p.line); }
  return out;
}
/** The text without our blocks (and without other code): what is spoken. */
export function strip(text, opts) { const f = createFilter(opts); return f.push(text).say + f.end().say; }
/** A finished text as the page shows it: our blocks and marks gone, other code kept; and what the marks asked for. */
export function clean(text, opts) { const f = createFilter({ marks: true, ...opts }), a = f.push(text), b = f.end(); return { text: (a.show + b.show).replace(/^\s*\n/, ''), acts: [...a.acts, ...b.acts] }; }
