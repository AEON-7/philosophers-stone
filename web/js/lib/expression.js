// THE READER OF EXPRESSIONS, for a curve on the blackboard: "x^2", "2 sin(3x)", "1/sqrt(1 - v^2)", "\frac{1}{x}".
// Pure and small: it makes a tree of at most 60 parts and walks it.  No eval, no recursion without a count.  Tested in tests/js/board-words.test.mjs.
//
//   compile(text) -> { f: x => number, letter } or null        what is not a number is NaN; nothing is ever thrown
//   constant(text) -> number or NaN                            for "from -2pi to 2pi"
//   splitPlot(text) -> { expr, from, to }                      the line "y = x^2 from -2 to 2" of a board block
//   samplePlot(f, from, to, n) -> { runs: [[[x, y], …], …], lo, hi } or null       where the curve is finite; poles cut off
const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan };
const PARTS = 60, DEPTH = 24, LONG = 200;
const POWERS = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };

function words(text) {
  const out = [], s = text; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c) || c === '$') { i++; continue; }
    if (/[0-9.]/.test(c)) { let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; const n = Number(s.slice(i, j)); if (!Number.isFinite(n)) return null; if (/[eE]/.test(s[j] || '') && /^[eE][-+]?\d+(?![\w(])/.test(s.slice(j, j + 8))) { const m = /^[eE][-+]?\d+/.exec(s.slice(j, j + 8)); out.push(Number(s.slice(i, j) + m[0])); i = j + m[0].length; continue; } out.push(n); i = j; continue; }
    if (c === '\\') { i++; if (/[,;! ]/.test(s[i] || '')) i++; continue; }                           // \sin is sin, \, is nothing
    if (/[A-Za-z]/.test(c)) { let j = i; while (j < s.length && /[A-Za-z]/.test(s[j])) j++; let w = s.slice(i, j); i = j;
      if (w === 'left' || w === 'right') continue; if (w === 'cdot' || w === 'times') { out.push('*'); continue; } if (w === 'frac' || w === 'dfrac' || w === 'tfrac') { out.push('frac'); continue; }
      while (w) { const f = Object.keys(FN).filter(k => w.startsWith(k)).sort((a, b) => b.length - a.length)[0]; if (f) { out.push({ fn: f }); w = w.slice(f.length); } else if (w.startsWith('pi')) { out.push(Math.PI); w = w.slice(2); } else { out.push({ letter: w[0] }); w = w.slice(1); } }
      continue; }
    if (c in POWERS) { out.push('^', POWERS[c]); i++; continue; }
    const same = { '−': '-', '–': '-', '·': '*', '×': '*', '⋅': '*', '÷': '/', '{': '(', '}': ')', '[': '(', ']': ')', '√': { fn: 'sqrt' }, 'π': Math.PI }[c];
    if (same !== undefined) { out.push(same); i++; continue; }
    if (/[-+*/^()|]/.test(c)) { if (c === '*' && s[i + 1] === '*') { out.push('^'); i += 2; continue; } out.push(c); i++; continue; }
    if (/[\u0370-\u03ff]/.test(c)) { out.push({ letter: c }); i++; continue; }
    return null;
  }
  return out;
}

function tree(text) {
  if (typeof text !== 'string' || text.length > LONG) return null;
  const w = words(text); if (!w || !w.length || w.length > 4 * PARTS) return null;
  const letters = new Set(); let i = 0, parts = 0, depth = 0;
  const stop = () => { throw stop; }, node = (...n) => { if (++parts > PARTS) stop(); return n; }, deep = fn => { if (++depth > DEPTH) stop(); const r = fn(); depth--; return r; };
  const starts = t => typeof t === 'number' || t === '(' || t === 'frac' || (t && (t.fn || t.letter));
  const sum = () => deep(() => { let a = product(); while (w[i] === '+' || w[i] === '-') { const o = w[i++]; a = node(o, a, product()); } return a; });
  const product = () => { let a = signed(); for (;;) { if (w[i] === '*' || w[i] === '/') { const o = w[i++]; a = node(o, a, signed()); } else if (starts(w[i])) a = node('*', a, power()); else return a; } };
  const signed = () => { if (w[i] === '-') { i++; return node('neg', deep(signed)); } if (w[i] === '+') { i++; return deep(signed); } return power(); };
  const power = () => { const a = atom(); if (w[i] !== '^') return a; i++; return node('^', a, deep(() => (w[i] === '-' || w[i] === '+' ? signed() : power()))); };
  const group = () => { if (w[i] !== '(') stop(); i++; const a = sum(); if (w[i] === ')') i++; else if (i < w.length) stop(); return a; };
  const atom = () => {
    const t = w[i];
    if (typeof t === 'number') { i++; return node('n', t); }
    if (t === '(') return group();
    if (t === 'frac') { i++; const a = group(); return node('/', a, group()); }
    if (t === '|') { i++; const a = sum(); if (w[i] === '|') i++; else stop(); return node('f', 'abs', a); }
    if (t && t.fn) { i++; let p = null; if (w[i] === '^') { i++; p = deep(atom); } const a = w[i] === '(' ? group() : deep(() => (w[i] === '-' ? signed() : bare())), f = node('f', t.fn, a); return p ? node('^', f, p) : f; }      // sin^2 x, sin 2x
    if (t && t.letter) { i++; letters.add(t.letter); return node('x', t.letter); }
    return stop();
  };
  const bare = () => { let a = power(); while (starts(w[i]) && !(w[i] && w[i].fn)) a = node('*', a, power()); return a; };
  try { const t = sum(); if (i < w.length) return null; return { t, letters }; } catch (e) { if (e === stop) return null; throw e; }
}
function walk(n, x, letter) {
  switch (n[0]) {
    case 'n': return n[1]; case 'x': return n[1] === letter ? x : Math.E;
    case '+': return walk(n[1], x, letter) + walk(n[2], x, letter); case '-': return walk(n[1], x, letter) - walk(n[2], x, letter); case '*': return walk(n[1], x, letter) * walk(n[2], x, letter);
    case '/': return walk(n[1], x, letter) / walk(n[2], x, letter); case '^': return walk(n[1], x, letter) ** walk(n[2], x, letter); case 'neg': return -walk(n[1], x, letter); default: return FN[n[1]](walk(n[2], x, letter));
  }
}
/** Its letter is x; or, when there is no x, the one other letter it has (a physicist writes 1/sqrt(1 - v^2)).  e is always the number. */
export function compile(text) {
  const got = tree(text); if (!got) return null;
  const other = [...got.letters].filter(l => l !== 'e'); if (other.length > 1) return null;
  const letter = other[0] || 'x', { t } = got;
  return { letter, f: x => { const y = walk(t, x, letter); return typeof y === 'number' && Number.isFinite(y) ? y : NaN; } };
}
export function constant(text) { const got = tree(text); if (!got || [...got.letters].some(l => l !== 'e')) return NaN; const y = walk(got.t, 0, 'x'); return Number.isFinite(y) ? y : NaN; }

/** "y = x^2 from -2 to 2", "f(x) = sin x for x in [0, 2pi]", "x^2" -> { expr, from, to }; without a range -5 to 5. */
export function splitPlot(text) {
  let s = String(text || '').slice(0, LONG), from = -5, to = 5; const low = s.toLowerCase();
  let at = low.lastIndexOf(' from '), sep = ' to ', end = 6;
  if (at < 0) { at = Math.max(low.lastIndexOf(' in ['), low.lastIndexOf(' in (')); sep = ','; end = 5; }
  if (at > 0) {
    const r = s.slice(at + end), k = r.toLowerCase().indexOf(sep);
    if (k > 0) { let hi = r.slice(k + sep.length).trim(); while (hi && /[\]).,;]$/.test(hi) && (hi.match(/\(/g) || []).length < (hi.match(/\)/g) || []).length + (/[\].,;]$/.test(hi) ? 1 : 0)) hi = hi.slice(0, -1).trim(); const a = constant(r.slice(0, k)), b = constant(hi); if (Number.isFinite(a) && Number.isFinite(b) && a !== b) { from = Math.min(a, b); to = Math.max(a, b); } else return { expr: '', from, to }; }
    s = s.slice(0, at).replace(/[,;\s]+(for|with|where)?\s*[A-Za-z]?\s*$/i, m => (/for|with|where|,|;/i.test(m) ? '' : m));
  }
  const eq = s.lastIndexOf('='); if (eq >= 0) s = s.slice(eq + 1);
  return { expr: s.trim(), from, to };
}

export function samplePlot(f, from, to, n = 240) {
  const pts = Array.from({ length: n + 1 }, (_, i) => { const x = from + (to - from) * i / n; return [x, f(x)]; }), ys = pts.map(p => p[1]).filter(Number.isFinite).sort((a, b) => a - b);
  if (ys.length < 2) return null;
  let lo = ys[0], hi = ys[ys.length - 1]; const a = ys[Math.floor(ys.length * 0.06)], b = ys[Math.ceil((ys.length - 1) * 0.94)], span = b - a;
  if (span > 0) { lo = Math.max(lo, a - 0.9 * span); hi = Math.min(hi, b + 0.9 * span); }                           // a pole must not press the rest flat
  if (!(hi > lo)) { const d = Math.max(1, Math.abs(lo) * 0.5); lo -= d; hi += d; }
  const runs = []; let run = [];
  const end = () => { if (run.length > 1) runs.push(run); run = []; };
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]; if (!Number.isFinite(y) || y < lo || y > hi) { const p = run[run.length - 1]; if (p && Number.isFinite(y) && y !== p[1]) { const Y = y > hi ? hi : lo, t = (Y - p[1]) / (y - p[1]); if (t >= 0 && t <= 1) run.push([p[0] + (x - p[0]) * t, Y]); } end(); continue; }
    if (!run.length && i > 0 && Number.isFinite(pts[i - 1][1])) { const q = pts[i - 1], Y = q[1] > hi ? hi : lo, t = (Y - q[1]) / (y - q[1]); if (t >= 0 && t <= 1) run.push([q[0] + (x - q[0]) * t, Y]); }
    run.push([x, y]);
  }
  end(); return runs.length ? { runs, lo, hi } : null;
}
