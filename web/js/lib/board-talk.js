// THE BLACKBOARD'S LANGUAGE (docs/BOARD.md): what stands between ```board and ``` in a reply.
// Pure: no page, no network.  Tested in tests/js/board-words.test.mjs.
//
//   parse(line)     -> { k: 'math', text, col } …, or { k: 'bad', why }      one line, what it draws
//   ownLine(text)   -> a line he typed himself, with its first word          pagesOf(text) -> [{ block, lines }] of a finished reply
// How a block is found in a reply that streams in, and kept from the voice, is talk-marks.js.  server/study.py reads the same lines;
// tests/fixtures/board-lines.json holds both to one mind.
import { CONTROL, firstWord, blocksOf } from './talk-marks.js';
import { compile, splitPlot } from './expression.js';

export const LIMITS = { lines: 40, line: 160, pages: 3, strokes: 6000 };
export const FIRST = { title: 'title', heading: 'title', headline: 'title', header: 'title', write: 'write', text: 'write', words: 'write', note: 'write', math: 'math', eq: 'math', equation: 'math', formula: 'math', axes: 'axes', axis: 'axes', plot: 'plot', graph: 'plot', curve: 'plot',
  line: 'line', arrow: 'arrow', circle: 'circle', dot: 'dot', point: 'dot', label: 'label', picture: 'picture', image: 'picture', wipe: 'wipe', erase: 'wipe', clear: 'wipe', page: 'page' };
export const DRAWS = new Set(['axes', 'plot', 'line', 'arrow', 'circle', 'dot', 'label']);
export const PICTURE_NAMES = ['lightcone', 'lightclock', 'net', 'bend', 'orbit', 'spirals', 'wave', 'train', 'atom'];
const COLOURS = { white: 'w', yellow: 'y', gold: 'y', blue: 'b', red: 'r', pink: 'r', orange: 'r', green: 'b' };

export const pagesOf = (text, opts) => blocksOf(text, opts).filter(b => b.block === 'board');

/* ------------------------------------------------------------------------------------------ one line */
const NUMBER = /^[\s,;()[\]]*(-?\d{1,6}(?:\.\d{0,6})?|-?\.\d{1,6})%?/;
function numbers(s, n) {                                                      // `n` numbers from the start; "to", arrows, commas, brackets between them are nothing
  const out = []; s = s.replace(/^\s*(from|at)\b/i, '');
  while (out.length < n) { const m = NUMBER.exec(s); if (!m) return null; out.push(Math.min(100, Math.max(0, Number(m[1])))); s = s.slice(m[0].length).replace(/^[\s,;)\]]*(to\b|->|→|=>|-(?=\s))?/i, ''); }
  return { n: out, rest: s.replace(/^[\s,;:)\]]+/, '').trim() };
}
const quiet = s => s.replace(/^["'“”]+|["'“”]+$/g, '').trim();

/** One line of a board block -> what it draws.  col: 'w' | 'y' | 'b' | 'r' | null. */
export function parse(input) {
  let s = String(input ?? '').replace(CONTROL, '').replace(/\s+/g, ' ').trim(), col = null; const cut = s.length > LIMITS.line; if (cut) s = s.slice(0, LIMITS.line).trim();
  if (!s) return { k: 'bad', why: 'empty' };
  const c = /\s*\((white|yellow|gold|blue|red|pink|orange|green)\)\s*$/i.exec(s); if (c) { col = COLOURS[c[1].toLowerCase()]; s = s.slice(0, c.index).trim(); }
  if (!s) return { k: 'bad', why: 'empty' };
  if (/^#{1,3}\s+\S/.test(s)) s = 'title ' + s.replace(/^#+\s+/, '');
  const m = /^(?:[-*•]\s+)?(?:\*\*)?([A-Za-z]{2,12})(?:\*\*)?\s*(?::\s*|\s+|$)/.exec(s), w = m && FIRST[m[1].toLowerCase()], rest = w ? s.slice(m[0].length).trim() : s;
  const say = (k, more) => ({ k, col, ...(cut ? { cut } : {}), ...more }), bad = why => ({ k: 'bad', why });
  switch (w) {
    case 'title': case 'write': return rest ? say(w, { text: quiet(rest) }) : bad('nothing to write');
    case 'math': { const t = rest.replace(/^`+|`+$/g, '').trim(); return t ? say('math', { text: t }) : bad('nothing to write'); }
    case 'axes': { const i = rest.indexOf('/'), [a, b] = i < 0 ? (rest.split(/,| and | vs\.? /i)) : [rest.slice(0, i), rest.slice(i + 1)]; return say('axes', { across: quiet(a || '').slice(0, 40), up: quiet(b || '').slice(0, 40) }); }
    case 'plot': return rest ? say('plot', { text: rest }) : bad('nothing to plot');
    case 'line': case 'arrow': { const g = numbers(rest, 4); if (!g) return bad('a point is missing'); let word_ = g.rest, dashed = false; word_ = word_.replace(/\(?\bdash(ed)?\b\)?/i, () => { dashed = true; return ''; }).trim(); return say(w, { at: g.n.slice(0, 2), to: g.n.slice(2), dashed, word: quiet(word_).slice(0, 60) }); }
    case 'circle': { const g = numbers(rest, 2); if (!g) return bad('a point is missing'); let r = 10, t = g.rest; const q = /^(?:r|radius)?\s*=?\s*(\d{1,3}(?:\.\d{0,4})?)(?=\s|$|,)/i.exec(t); if (q) { r = Math.min(50, Math.max(0.5, Number(q[1]))); t = t.slice(q[0].length); } return say('circle', { at: g.n, r, word: quiet(t.replace(/^[\s,]+/, '')).slice(0, 60) }); }
    case 'dot': case 'label': { const g = numbers(rest, 2); if (!g) return bad('a point is missing'); const word_ = quiet(g.rest).slice(0, 80); return w === 'label' && !word_ ? bad('nothing to write') : say(w, { at: g.n, word: word_ }); }
    case 'picture': { const n = rest.toLowerCase().replace(/[^a-z]/g, ''); return PICTURE_NAMES.includes(n) ? say('picture', { name: n }) : bad('no such picture'); }
    case 'wipe': case 'page': return rest && rest.length > 24 ? say('write', { text: s }) : say(w, {});
    default: return say('write', { text: s });                               // a first word that is none of ours: the line is words
  }
}
/** A line he types himself.  A command is one only when it can be drawn as it stands: "arrow 10 10 to 40 40", "plot sin(x)", "wipe".  Everything else is what he
 *  wrote ("Point taken", "Picture a falling man", "Clear skies"), whole: a formula when it looks like one, else words.  Nothing he types is ever lost. */
export function ownLine(text) {
  const s = String(text ?? '').replace(CONTROL, '').replace(/\s+/g, ' ').trim(), plain = /[=\\^]/.test(s) ? 'math ' + s : 'write ' + s; if (/^#{1,3}\s+\S/.test(s)) return s;
  const w = firstWord(s), k = FIRST[w]; if (!k) return plain; const p = parse(s), colon = new RegExp('^[^A-Za-z]*' + w + '(?:\\*\\*)?\\s*:', 'i').test(s), alone = s.replace(/[^A-Za-z]/g, '').length === w.length;
  if (p.k !== k) return plain;                                                 // it cannot be drawn, or was never meant to be
  if (k === 'wipe' || k === 'page') return alone ? s : plain;
  if (k === 'axes') return alone || colon || /[/,]/.test(s) ? s : plain;
  if (k === 'plot') return compile(splitPlot(p.text).expr) ? s : plain;
  return DRAWS.has(k) || k === 'picture' || colon || w === k || (k === 'math' && plain[0] === 'm') ? s : plain;      // "Note that it falls", "Text me": words, unless he puts a colon
}

/* ------------------------------------------------------------------------------------------ the notes under his words */
// How the persona knows that it may write: the first note of a conversation, and the short one after it.  ui/chat.js folds them (splitNote).
export const NOTE = '[A blackboard stands beside you. If a formula or a sketch helps, put one block in your answer: a line with three backticks and the word board, then up to 8 lines, then three backticks. Each line starts with one of: title, write, math, axes, plot, line, arrow, circle, dot, label, picture, page, wipe. Examples: math E = m c^2 | axes time / distance | plot y = x^2 from -2 to 2 | arrow 10 20 to 60 80 light | picture lightclock. Points run 0 to 100, x right, y up. The block is drawn, not read aloud. Explain it in words outside the block.]';
export const AGAIN = '[The blackboard is still there: one board block if it helps.]';
/** What goes along when he sends the page: its words, never his drawing.  At most `most` letters. */
export function pageNote(p, most = 1200) {
  let body = p.lines.join(' / '); const head = '[On the blackboard now' + (p.hand && p.hand.length ? ', beside something drawn by hand that you cannot see' : '') + ': ', room = most - head.length - 1;
  if (body.length > room) body = body.slice(0, body.lastIndexOf(' / ', room - 1) > 0 ? body.lastIndexOf(' / ', room - 1) : room - 1) + '…'; return head + body.replace(/[[\]]/g, m => (m === '[' ? '(' : ')')) + ']';
}
