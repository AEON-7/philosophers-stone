// FORMULAS IN A CONVERSATION: $E = mc^2$, $$ … $$, \( … \) and \[ … \] in what a persona says.  The page draws them (ui/chat.js, with lib/formula.js);
// the voice is given words for the short ones, and only "the formula you see here" for the long.  Pure; tested in tests/js/talk-math.test.mjs.
//
//   mathAt(s, i)      -> { tex, end, wide } when a formula begins at i, null when none does ("$5 and $10" is money), undefined when it may still be coming
//   spoken(tex)       -> its words                      createSpeech() -> { push(piece), end() }: a reply that streams in, with its formulas as words
export const LONGEST = { line: 200, wide: 400, words: 90 };
const PAIRS = [['$$', '$$', true], ['\\[', '\\]', true], ['\\(', '\\)', false], ['$', '$', false]];
/** Does this look like mathematics, not like money or a shell? */
const looks = t => /[\\^_=<>+*/|]|[≤≥≈≠±·×√∞∂∇ΔΣα-ωΑ-Ω]/.test(t) ? !/^[\d.,]+\s*[a-z]{2,}/i.test(t) : /^[A-Za-z]{1,2}'*$|^-?\d+(\.\d+)?$|^[A-Za-z]\([^()]{1,12}\)$/.test(t);

export function mathAt(s, i, whole = true) {
  if (s[i] !== '$' && s[i] !== '\\') return null; if (!whole && i === s.length - 1) return undefined; if (s[i] === '\\' && s[i + 1] !== '(' && s[i + 1] !== '[') return null;
  const [open, close, wide] = PAIRS.find(p => s.startsWith(p[0], i)), from = i + open.length, most = wide ? LONGEST.wide : LONGEST.line; if (!wide && /\s/.test(s[from] || '') && open === '$') return null;
  let j = from; for (;;) { j = s.indexOf(close, j); if (j < 0) break; if (close !== '$' || s[j - 1] !== '\\') break; j++; }
  const end = j < 0 ? s.length : j, stop = s.slice(from, end).search(wide ? /\n\s*\n/ : /\n/); if (stop >= 0 || end - from > most) return null; if (j < 0) return whole ? null : undefined;
  if (!whole && open === '$' && j === s.length - 1) return undefined;                                                                       // "$5-$" may go on "10"
  const tex = s.slice(from, j).replace(/\s+/g, ' ').trim(); if (!tex || (open === '$' && (/\s/.test(s[j - 1]) || /\d/.test(s[j + 1] || '')))) return null;
  return wide || open === '\\(' || looks(tex) ? { tex, end: j + close.length, wide } : null;
}

const NAMES = { cdot: 'times', times: 'times', div: 'divided by', pm: 'plus or minus', approx: 'is about', simeq: 'is about', sim: 'is about', neq: 'is not', ne: 'is not', le: 'is at most', leq: 'is at most', ge: 'is at least', geq: 'is at least', ll: 'is much less than', gg: 'is much greater than', propto: 'grows with',
  to: 'to', rightarrow: 'to', longrightarrow: 'to', Rightarrow: 'so', implies: 'so', iff: 'exactly when', infty: 'infinity', partial: 'd', nabla: 'nabla', hbar: 'h bar', int: 'the integral of', sum: 'the sum of', prod: 'the product of', lim: 'the limit of', ldots: 'and so on', dots: 'and so on', cdots: 'and so on', in: 'in', degree: 'degrees', circ: 'degrees', ell: 'l' };
const SIGNS = { '=': 'equals', '+': 'plus', '-': 'minus', '−': 'minus', '*': 'times', '·': 'times', '×': 'times', '/': 'over', '<': 'is less than', '>': 'is greater than', '≤': 'is at most', '≥': 'is at least', '≈': 'is about', '≠': 'is not', '±': 'plus or minus', '→': 'to', '⇒': 'so', '∞': 'infinity', '√': 'the root of', '∂': 'd', '²': 'squared', '³': 'cubed', '|': ' ' };
const QUIET = new Set(['left', 'right', 'big', 'Big', 'bigl', 'bigr', 'displaystyle', 'limits', 'quad', 'qquad', 'mathrm', 'text', 'mathbf', 'mathit', 'operatorname', 'boldsymbol', 'mathcal', 'vec', 'hat', 'bar', 'boxed']);

/** A formula in words: "E equals m c squared".  What would be long, or cannot be read, is only named. */
export function spoken(tex) {
  const s = String(tex).slice(0, LONGEST.wide + 1), out = []; let i = 0, deep = 0, steps = 0;
  const group = () => { while (s[i] === ' ') i++; if (s[i] === '{') { i++; const w = walk('}'); i++; return w; } if (s[i] === '\\') return one(); const m = /^\d+/.exec(s.slice(i)); if (m) { i += m[0].length; return m[0]; } return one(); };
  const power = p => (p === '2' ? 'squared' : p === '3' ? 'cubed' : p === 'times' ? 'star' : p === "'" ? 'prime' : 'to the power ' + p.replace(/^minus /, 'minus '));
  function one() {
    if (++steps > 600) { i = s.length; return ''; } const c = s[i];
    if (c === '\\') {
      const m = /^\\([A-Za-z]+)/.exec(s.slice(i)); if (!m) { i += 2; return ''; } i += m[0].length; const n = m[1];
      if (/^[dt]?frac$/.test(n)) { const a = group(), b = group(); return a + (/ /.test(a) ? ', all over ' : ' over ') + b; } if (n === 'sqrt') { if (s[i] === '[') { const e = s.indexOf(']', i); if (e > 0) i = e + 1; } return 'the root of ' + group(); }
      return QUIET.has(n) ? '' : NAMES[n] || n.replace(/^var/, '');
    }
    if (c === '{') return group(); i++; if (c === '^') return power(group()); if (c === '_') return group(); if (c === "'" || c === '′') return 'prime'; if (/\d/.test(c)) { const m = /^[\d.,]*\d/.exec(s.slice(i)); if (m) { i += m[0].length; return c + m[0]; } return c; }
    return SIGNS[c] || (/[\s()[\]~&,;:!}]/.test(c) ? '' : c);
  }
  function walk(until) { const l = []; if (++deep > 8) { i = s.length; return ''; } while (i < s.length && !(until && s[i] === until)) { const w = one(); if (w) l.push(w); } deep--; return l.join(' '); }
  out.push(walk('')); const w = out.join(' ').replace(/\s+/g, ' ').trim(); return !w || w.length > LONGEST.words || steps > 600 ? 'the formula you see here' : w;
}

/** The words for the voice while a reply streams in: what may still become a formula is held back, never longer than one can be. */
export function createSpeech() {
  let buf = '';
  const take = whole => { let out = '', from = 0; for (let i = 0; i < buf.length; i++) { if (buf[i] !== '$' && buf[i] !== '\\') continue; const m = mathAt(buf, i, whole); if (m === undefined) { out += buf.slice(from, i); buf = buf.slice(i); return out; } if (m) { const w = spoken(m.tex); out += buf.slice(from, i) + (/[\p{L}\p{N}]$/u.test(buf.slice(from, i)) ? ' ' : '') + w; from = m.end; i = from - 1; if (/[\p{L}\p{N}]/u.test(buf[from] || '')) out += ' '; } else if (buf[i] === '$' && buf[i + 1] === '$') i++; } out += buf.slice(from); buf = ''; return out; };
  return { push(d) { buf += String(d || ''); return take(false); }, end() { return take(true); } };
}
