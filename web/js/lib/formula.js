// THE FORMULA SETTER: LaTeX as people and small models write it -> strokes of chalk.  Pure; tested in tests/js/board-hand.test.mjs.
//
//   setFormula(text, size) -> { w, up, down, strokes, missed }     strokes as in chalk-hand.js: y down, the writing line at 0
//   fitFormula(text, size, width) -> [the same, …]                 too wide: smaller, down to 60 %, then broken before = + or −
//
// Never throws.  What it cannot read is left out and counted in `missed`; an unknown \word is written as the word.  At most 400
// characters and 8 levels; every step has a bound, so 64 KB of "{" costs nothing.
import { glyph, handText, noise, canWrite } from './chalk-hand.js';

const LONG = 400, DEEP = 8, SLANT = 0.2, AXIS = 5 / 14;
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'o', pi: 'π', rho: 'ρ', varrho: 'ρ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };
const SIGN = { partial: '∂', nabla: '∇', infty: '∞', infinity: '∞', hbar: 'ħ', ell: 'ℓ', degree: '°', circ: '°', prime: '′', ldots: '…', cdots: '…', dots: '…', angle: '∠', forall: '∀', exists: '∃', therefore: '∴', perp: '⊥', odot: '☉', sun: '☉', langle: '⟨', rangle: '⟩', lbrace: '{', rbrace: '}', vert: '|', mid: '|', checkmark: '✓', '%': '%', '&': '&', '#': '#', '$': '$', _: '_', '|': '∥' };
const OPS = { pm: '±', mp: '∓', cdot: '·', times: '×', div: '÷', ast: '*', to: '→', rightarrow: '→', longrightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', Rightarrow: '⇒', implies: '⇒', Leftrightarrow: '⇔', iff: '⇔', approx: '≈', simeq: '≈', cong: '≈', sim: '~', neq: '≠', ne: '≠', leq: '≤', le: '≤', geq: '≥', ge: '≥', propto: '∝', equiv: '≡', in: '∈', oplus: '⊕', otimes: '⊗', ll: '<<', gg: '>>', lt: '<', gt: '>' };
const FUNCS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'exp', 'ln', 'log', 'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan', 'min', 'max', 'det', 'arg', 'dim', 'ker', 'sup', 'inf', 'gcd', 'mod']);
const BIG = { sum: 'Σ', prod: 'Π', int: '∫', oint: '∮', lim: 'lim', iint: '∫∫', bigcup: 'U', bigoplus: '⊕' };
const OVER = { vec: 'vec', hat: 'hat', widehat: 'hat', bar: 'bar', overline: 'bar', dot: 'dot', ddot: 'ddot', tilde: 'tilde', widetilde: 'tilde', overrightarrow: 'vec' };
const PLAIN = new Set(['text', 'mathrm', 'operatorname', 'textrm', 'textit', 'textbf', 'mbox', 'rm']), STYLE = new Set(['mathbf', 'mathit', 'mathcal', 'mathbb', 'boldsymbol', 'mathsf', 'mathfrak', 'displaystyle', 'textstyle', 'limits', 'nolimits', 'boxed', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'underbrace', 'color']);
const GAPS = { ',': 0.17, ';': 0.28, ':': 0.22, ' ': 0.28, '!': 0, quad: 1, qquad: 2, space: 0.28 };
const RELATION = new Set(['=', '≈', '~', '≠', '≡', '<', '>', '≤', '≥', '∝', '∈', '→', '←', '↔', '⇒', '⇔', '<<', '>>']), BINARY = new Set(['+', '−', '±', '∓', '×', '÷', '·', '*', '⊕', '⊗']);
const SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', 'ⁿ': 'n', '⁻': '−', '⁺': '+' }, SUBS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
const TWO = { '>=': '≥', '<=': '≤', '!=': '≠', '->': '→', '=>': '⇒', '+-': '±', '~=': '≈', '==': '=', '<<': '<<', '>>': '>>' };

/* ---------------------------------------------------------------- the words of a formula */
function read(text) {
  const out = [], s = [...text]; let i = 0;
  const run = re => { let j = i; while (j < s.length && re.test(s[j])) j++; const r = s.slice(i, j).join(''); i = j; return r; };
  while (i < s.length) {
    const c = s[i], two = c + (s[i + 1] || '');
    if (/\s/.test(c)) { run(/\s/); out.push({ t: 'blank' }); continue; }
    if (c === '\\') { i++; if (/[A-Za-z]/.test(s[i] || '')) out.push({ t: 'cmd', v: run(/[A-Za-z]/) }); else if (i < s.length) out.push({ t: 'cmd', v: s[i++] }); continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) { out.push({ t: 'num', v: run(/[0-9.]/).replace(/\.+$/, m => { i -= m.length; return ''; }) }); continue; }
    if (/[A-Za-z]/.test(c)) { out.push({ t: 'word', v: run(/[A-Za-z]/) }); continue; }
    if (c in SUPS) { const v = []; while (s[i] in SUPS) v.push(SUPS[s[i++]]); out.push({ t: 'sup', v }); continue; }
    if (c in SUBS) { const v = []; while (s[i] in SUBS) v.push(SUBS[s[i++]]); out.push({ t: 'sub', v }); continue; }
    if (two in TWO) { out.push({ t: 'op', v: TWO[two] }); i += 2; continue; }
    if (s.slice(i, i + 3).join('') === '...') { out.push({ t: 'sign', v: '…' }); i += 3; continue; }
    i++;
    if ('{}^_&()[]|'.includes(c)) out.push({ t: c });
    else if (c === '$') continue;
    else if (c === '-' || c === '−' || c === '–') out.push({ t: 'op', v: '−' });
    else if (c === '*' || c === '⋅' || c === '∙') out.push({ t: 'op', v: '·' });
    else if (c === '√') out.push({ t: 'cmd', v: 'sqrt' });
    else if (c === '∑') out.push({ t: 'cmd', v: 'sum' }); else if (c === '∏') out.push({ t: 'cmd', v: 'prod' }); else if (c === '∫') out.push({ t: 'cmd', v: 'int' }); else if (c === '∮') out.push({ t: 'cmd', v: 'oint' });
    else if (c === "'" || c === '’') out.push({ t: 'sign', v: '′' });
    else if (RELATION.has(c) || BINARY.has(c)) out.push({ t: 'op', v: c });
    else out.push({ t: 'sign', v: c });
  }
  return out;
}

/* ---------------------------------------------------------------- from words to a tree */
// nodes: { k: 'sign', v, slant } { k: 'word', v } { k: 'op', v } { k: 'row', c } { k: 'frac', a, b } { k: 'root', a, n } { k: 'script', a, up, low }
//        { k: 'fence', l, r, c } { k: 'big', v } { k: 'over', v, a } { k: 'grid', rows, l, r } { k: 'gap', v }
function parse(words) {
  let i = 0, depth = 0, missed = 0;
  const blank = () => { while (words[i] && words[i].t === 'blank') i++; }, look = () => { blank(); return words[i]; };
  const EMPTY = { k: 'row', c: [] };
  /** A group too deep to be read: passed over, counted. */
  const pass = () => { missed++; let n = 0; while (i < words.length) { const t = words[i].t; if (t === '{' || t === '(' || t === '[') n++; else if (t === '}' || t === ')' || t === ']') { if (n === 0) break; n--; } i++; if (n === 0) break; } return EMPTY; };
  const deep = fn => { if (depth >= DEEP) return pass(); depth++; try { return fn(); } finally { depth--; } };
  const letter = v => ({ k: 'sign', v: v === 'x' ? 'mx' : v, slant: true });

  function row(done) {                                                                // until done(word) or the end
    const c = [];
    while (i < words.length) {
      const w = look(); if (!w || done(w)) break;
      const was = i, n = item(c); if (n) c.push(n); if (i === was) { i++; missed++; }   // nothing here can stand still
    }
    return { k: 'row', c };
  }
  const closing = (...t) => w => t.includes(w.t);
  function braces() { i++; const r = row(closing('}')); if (words[i] && words[i].t === '}') i++; return r; }
  /** What one ^ or _ or \sqrt takes. */
  function one() {
    const w = look(); if (!w) return EMPTY;
    if (w.t === '{') return deep(braces);
    if (w.t === 'op' && (w.v === '−' || w.v === '+' || w.v === '±')) { i++; const a = one(); return { k: 'row', c: [{ k: 'op', v: w.v, tight: true }, a] }; }
    if (w.t === 'op' || w.t === '|') { i++; return { k: 'op', v: w.v || '|', tight: true }; }
    if (w.t === '}' || w.t === ')' || w.t === ']' || w.t === '^' || w.t === '_' || w.t === '&') return EMPTY;
    if (w.t === 'word' && w.v.length > 1 && !known(w.v)) { i++; return w.v.length > 2 ? { k: 'word', v: w.v } : { k: 'row', c: [...w.v].map(letter) }; }
    return item([]) || EMPTY;
  }
  function raw() { blank(); if (!words[i]) return ''; if (words[i].t !== '{') { const w = words[i++]; return w.v || w.t; } i++; let s = '', n = 0; while (i < words.length) { const w = words[i++]; if (w.t === '{') n++; else if (w.t === '}') { if (n-- === 0) break; } s += w.t === 'blank' ? ' ' : w.t === 'cmd' ? (GREEK[w.v] || SIGN[w.v] || OPS[w.v] || (/[A-Za-z]/.test(w.v) ? w.v : ' ')) : w.v !== undefined ? [].concat(w.v).join('') : w.t; } return s; }
  const known = v => FUNCS.has(v) || v in GREEK || v === 'sqrt' || v === 'hbar' || v === 'infinity' || v === 'lim';
  function fence(l, r, close) { return deep(() => { const c = row(close); if (words[i]) i++; return { k: 'fence', l, r: typeof r === 'function' ? r() : r, c }; }); }
  function grid(env) {
    const rows = [[]], l = { p: '(', b: '[', v: '|', B: '{', V: '∥' }[env[0]] || (env === 'cases' ? '{' : ''), r = { p: ')', b: ']', v: '|', B: '}', V: '∥' }[env[0]] || '';
    const wall = w => w.t === '&' || w.t === '}' || (w.t === 'cmd' && (w.v === '\\' || w.v === 'end'));
    for (let n = 0; n < 64; n++) {
      rows[rows.length - 1].push(row(wall)); const w = words[i]; if (!w || w.t === '}') { i++; break; } i++;
      if (w.t === '&') continue; if (w.v === '\\') { rows.push([]); continue; } raw(); break;
    }
    const last = rows[rows.length - 1]; if (rows.length > 1 && last.length === 1 && !last[0].c.length) rows.pop();
    return { k: 'grid', rows, l, r };
  }

  function item(before) {
    const w = words[i];
    switch (w.t) {
      case 'num': i++; return { k: 'word', v: w.v, num: true };
      case 'word': {
        i++;
        if (w.v === 'sqrt') return root(null); if (w.v === 'lim') return { k: 'big', v: 'lim' };
        if (FUNCS.has(w.v)) return { k: 'word', v: w.v, func: true }; if (w.v in GREEK) return { k: 'sign', v: GREEK[w.v], slant: GREEK[w.v] === GREEK[w.v].toLowerCase() }; if (w.v === 'hbar' || w.v === 'infinity') return { k: 'sign', v: SIGN[w.v], slant: w.v === 'hbar' };
        if (w.v.length > 3) return { k: 'word', v: w.v, apart: true };
        if (w.v.length === 1) return letter(w.v);
        const all = [...w.v]; for (const c of all.slice(0, -1)) before.push(letter(c)); return letter(all[all.length - 1]);      // mc: two letters, and ^ belongs to the last
      }
      case 'op': i++; return { k: 'op', v: w.v };
      case 'sign': i++; return { k: 'sign', v: w.v, slant: /[α-ω]/.test(w.v) };
      case 'sup': case 'sub': { i++; const a = { k: 'row', c: w.v.map(v => (/[0-9]/.test(v) ? { k: 'word', v, num: true } : v === 'n' ? letter(v) : { k: 'op', v, tight: true })) }; return script(before.pop() || EMPTY, w.t === 'sup' ? '^' : '_', a); }
      case '^': case '_': { i++; const a = one(); let b = before.pop() || EMPTY; if (b.k === 'op' || b.k === 'gap') { before.push(b); b = EMPTY; } return script(b, w.t, a); }
      case '{': return deep(braces);
      case '(': i++; return fence('(', () => (words[i - 1] && words[i - 1].t === ']' ? ']' : ')'), closing(')', ']', '}'));
      case '[': i++; return fence('[', () => (words[i - 1] && words[i - 1].t === ')' ? ')' : ']'), closing(')', ']', '}'));
      case '|': i++; return { k: 'sign', v: '|' };
      case '&': i++; return null;
      case ')': case ']': i++; return { k: 'sign', v: w.t };
      case '}': i++; return null;
      case 'cmd': i++; return command(w.v);
      default: i++; missed++; return null;
    }
  }
  function script(b, t, a) { const s = b.k === 'script' && !(t === '^' ? b.up : b.low) ? { ...b } : { k: 'script', a: b }; if (t === '^') s.up = a; else s.low = a; return s; }
  function root(n) { const w = look(); let a; if (w && w.t === '(') { i++; a = deep(() => { const r = row(closing(')')); if (words[i]) i++; return r; }); } else a = one(); return { k: 'root', a, n }; }
  function command(v) {
    if (v in GAPS) return { k: 'gap', v: GAPS[v] };
    if (v in GREEK) return { k: 'sign', v: GREEK[v], slant: v[0] === v[0].toLowerCase() };
    if (v in BIG) return { k: 'big', v: BIG[v] };
    if (v in OPS) return { k: 'op', v: OPS[v] };
    if (v in SIGN) return { k: 'sign', v: SIGN[v], slant: v === 'partial' || v === 'hbar' || v === 'ell' };
    if (v === '{' || v === '}') return { k: 'sign', v };
    if (v === '\\') return { k: 'gap', v: 1 };
    if (v === '(' || v === ')' || v === '[' || v === ']') return null;                 // \( … \): the marks of a formula inside a formula
    if (v === 'frac' || v === 'dfrac' || v === 'tfrac' || v === 'binom') { const a = one(), b = one(); return v === 'binom' ? { k: 'grid', rows: [[a], [b]], l: '(', r: ')' } : { k: 'frac', a, b }; }
    if (v === 'sqrt') { let n = null; if (look()?.t === '[') { i++; n = deep(() => { const r = row(closing(']')); if (words[i]) i++; return r; }); } return root(n); }
    if (v in OVER) return { k: 'over', v: OVER[v], a: one() };
    if (PLAIN.has(v)) { const s = raw().replace(/\s+/g, ' '); return s.trim() ? { k: 'word', v: s, text: true } : null; }
    if (STYLE.has(v)) return null;
    if (FUNCS.has(v)) return { k: 'word', v, func: true };
    if (v === 'left') {
      const side = () => { const w = look(); i++; if (!w) return ''; const s = w.t === 'cmd' ? (SIGN[w.v] || (w.v === '{' || w.v === '}' ? w.v : '')) : w.v || w.t; return s === '.' ? '' : s; }, l = side();
      return deep(() => { const c = row(w => w.t === 'cmd' && w.v === 'right'); const r = words[i] ? (i++, side()) : ({ '(': ')', '[': ']', '{': '}', '|': '|', '⟨': '⟩' }[l] || ''); return { k: 'fence', l, r, c }; });
    }
    if (v === 'right') { i++; return null; }
    if (v === 'begin') { const env = raw().trim(); return deep(() => grid(env)); }
    if (v === 'end') { raw(); return null; }
    if (/^([pbvBV]?matrix|cases)$/.test(v)) { const w = look(); if (w && w.t === '{') i++; return deep(() => grid(v)); }
    return /[A-Za-z]/.test(v) ? { k: 'word', v, text: true } : null;
  }
  const tree = row(() => false);
  return { tree, get missed() { return missed; } };
}

/* ---------------------------------------------------------------- from the tree to strokes */
const none = () => ({ w: 0, up: 0, down: 0, strokes: [] });
const shift = (s, dx, dy) => s.map(p => (Array.isArray(p) ? p.map(q => [q[0] + dx, q[1] + dy]) : { ...p, at: [p.at[0] + dx, p.at[1] + dy] }));
const laid = (box, dx, dy, into) => { for (const s of shift(box.strokes, dx, dy)) into.push(s); };
function setter(seed) {
  const shake = noise(seed); let missed = 0;
  const wave = (a, b, bow) => [0, 0.25, 0.5, 0.75, 1].map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + bow * Math.sin(t * Math.PI) * (shake() - 0.3)]);      // a line drawn by hand
  function sign(v, size, slant, tall = 1) {
    const g = canWrite(v) || v === 'mx' ? glyph(v, size, { slant: slant ? SLANT : 0, shake, tall }) : null; if (g) return g;
    const t = handText(v, size, { seed: Math.floor(shake() * 1e9) }); return t;
  }
  function word(v, size) { const t = handText(v, size, { seed: Math.floor(shake() * 1e9) }); return { ...t, w: t.w - 0.04 * size }; }
  /** A bracket as tall as what it holds. */
  function side(v, up, down, size) {
    if (!v) return none(); const h = up + down, k = Math.max(1, h / (1.12 * size)); if (k < 1.18) return sign(v, size, false);
    const g = glyph(v, size, { shake, tall: k }); if (!g) return none(); const mid = (g.up - g.down) / 2, want = (up - down) / 2, d = mid - want;
    return { w: g.w, up: g.up - d, down: g.down + d, strokes: shift(g.strokes, 0, d) };
  }
  const row = (n, size) => (n.k === 'row' ? line(n.c, size) : line([n], size));
  function line(c, size) {
    const out = none(); let prev = null;
    for (const n of c) {
      const b = box(n, size); let before = 0, after = 0;
      if (n.k === 'op' && !n.tight) { const unary = (n.v === '−' || n.v === '+' || n.v === '±') && (!prev || (prev.k === 'op')); const g = RELATION.has(n.v) ? 0.34 : n.v === '·' ? 0.12 : 0.24; if (!unary) { before = g * size; after = (g - 0.06) * size; } }
      else if (n.func) { before = prev && prev.k !== 'op' ? 0.18 * size : 0; after = 0.2 * size; } else if (n.apart) { before = prev && prev.k !== 'op' ? 0.32 * size : 0; after = 0.3 * size; }
      else if (n.k === 'sign' && n.v === ',') after = 0.25 * size; else if (n.k === 'script' && n.a.func) { before = prev && prev.k !== 'op' ? 0.18 * size : 0; after = 0.16 * size; } else if (n.k === 'frac') before = after = 0.06 * size;
      if (n.k === 'word' && n.num && prev && prev.k === 'word' && prev.num) before = 0.25 * size;
      laid(b, out.w + before, 0, out.strokes); out.w += before + b.w + after; out.up = Math.max(out.up, b.up); out.down = Math.max(out.down, b.down); if (n.k !== 'gap') prev = n;
    }
    return out;
  }
  function box(n, size) {
    switch (n.k) {
      case 'row': return line(n.c, size);
      case 'gap': return { ...none(), w: n.v * size };
      case 'sign': return sign(n.v, size, n.slant);
      case 'word': return word(n.v, size);
      case 'op': if (n.v === '<<' || n.v === '>>') { const a = sign(n.v[0], size), b = sign(n.v[0], size); return { w: a.w * 0.6 + b.w, up: a.up, down: a.down, strokes: [...a.strokes, ...shift(b.strokes, a.w * 0.6, 0)] }; } return sign(n.v, size, false);
      case 'frac': {
        const s = size * 0.86, a = row(n.a, s), b = row(n.b, s), w = Math.max(a.w, b.w) + 0.3 * size, y = -AXIS * size, gap = 0.24 * size, out = { w: w + 0.1 * size, up: 0, down: 0, strokes: [] };
        const ya = y - gap - a.down, yb = y + gap + b.up; laid(a, (w - a.w) / 2, ya, out.strokes); out.strokes.push(wave([0, y], [w, y], 0.06 * size)); laid(b, (w - b.w) / 2, yb, out.strokes);
        out.up = Math.max(-y, a.up - ya); out.down = Math.max(0, yb + b.down); return out;
      }
      case 'root': {
        const a = row(n.a, size), up = Math.max(a.up, 0.7 * size) + 0.2 * size, down = Math.max(a.down, 0.04 * size), hook = 0.62 * size, out = { w: hook + a.w + 0.16 * size, up: up + 0.04 * size, down, strokes: [] }; let x = 0;
        if (n.n) { const r = row(n.n, size * 0.5); laid(r, 0, -0.62 * size, out.strokes); x = Math.max(0, r.w - 0.24 * size); out.up = Math.max(out.up, r.up + 0.62 * size); out.w += x; }
        const h = up + down; out.strokes.push([[x, -0.36 * size], [x + 0.12 * size, -0.44 * size], [x + 0.16 * size + 0.02 * h, down - 0.12 * h], [x + 0.28 * size, down], [x + hook - 0.12 * size, -up + 0.25 * h], [x + hook - 0.04 * size, -up], [x + hook + a.w * 0.5, -up - 0.03 * size], [x + hook + a.w + 0.1 * size, -up], [x + hook + a.w + 0.12 * size, -up + 0.14 * size]]);
        laid(a, x + hook + 0.04 * size, 0, out.strokes); return out;
      }
      case 'script': {
        if (n.a.k === 'big' && !/∫|∮/.test(n.a.v)) return limits(n, size);
        const integral = n.a.k === 'big', a = box(n.a, size), s = size * 0.66, up = n.up ? row(n.up, s) : null, low = n.low ? row(n.low, s) : null, tall = n.a.k !== 'sign' && n.a.k !== 'word' && a.up > 1.15 * size;
        const lean = n.a.k === 'sign' && n.a.slant ? 0.1 * size : 0, yu = up ? -(integral || tall ? a.up - 0.3 * size : Math.max(0.62 * size, Math.min(a.up, size) - 0.28 * size)) - Math.max(0, up.down - 0.12 * size) : 0, yl = low ? (integral || a.down > 0.3 * size ? Math.max(0.24 * size, a.down) : 0.26 * size) + Math.max(0, low.up - 0.72 * size) * 0.7 : 0;
        const out = { w: a.w, up: a.up, down: a.down, strokes: [...a.strokes] }, x = a.w + 0.02 * size;
        if (low) { const xl = integral ? x - 0.3 * size : x; laid(low, xl, yl, out.strokes); out.w = Math.max(out.w, xl + low.w); out.down = Math.max(out.down, yl + low.down); }
        if (up) { laid(up, x + lean, yu, out.strokes); out.w = Math.max(out.w, x + lean + up.w); out.up = Math.max(out.up, up.up - yu); }
        out.w += 0.06 * size; return out;
      }
      case 'big': return big(n, size);
      case 'fence': { const c = row(n.c, size), up = Math.max(c.up, 0.9 * size), down = Math.max(c.down, 0.1 * size), l = side(n.l, up, down, size), r = side(n.r, up, down, size), out = { w: l.w + c.w + r.w + 0.04 * size, up: Math.max(c.up, l.up, r.up), down: Math.max(c.down, l.down, r.down), strokes: [...l.strokes] }; laid(c, l.w, 0, out.strokes); laid(r, l.w + c.w + 0.04 * size, 0, out.strokes); return out; }
      case 'over': {
        const a = row(n.a, size), y = -a.up - 0.16 * size, m = a.w / 2 + 0.08 * size, h = Math.max(0.22 * size, a.w * 0.42), out = { ...a, strokes: [...a.strokes], up: a.up + 0.42 * size }, dot = x => out.strokes.push([[x, y - 0.05 * size], [x + 0.03 * size, y]]);
        if (n.v === 'vec') { out.strokes.push(wave([m - h, y], [m + h, y], 0.04 * size), [[m + h - 0.18 * size, y - 0.14 * size], [m + h, y], [m + h - 0.18 * size, y + 0.12 * size]]); } else if (n.v === 'bar') out.strokes.push(wave([m - h, y], [m + h, y], 0.04 * size)); else if (n.v === 'hat') out.strokes.push([[m - 0.2 * size, y], [m, y - 0.22 * size], [m + 0.2 * size, y]]);
        else if (n.v === 'tilde') out.strokes.push([[m - 0.24 * size, y], [m - 0.12 * size, y - 0.12 * size], [m + 0.08 * size, y - 0.02 * size], [m + 0.22 * size, y - 0.14 * size]]); else if (n.v === 'dot') dot(m); else { dot(m - 0.13 * size); dot(m + 0.13 * size); }
        return out;
      }
      case 'grid': {
        const s = size * 0.9, cells = n.rows.map(r => r.map(c => row(c, s))), cols = Math.max(...cells.map(r => r.length)), ws = Array.from({ length: cols }, (_, c) => Math.max(0, ...cells.map(r => (r[c] ? r[c].w : 0)))), gapX = 0.8 * size, gapY = 0.4 * size;
        const hs = cells.map(r => [Math.max(0.8 * s, ...r.map(c => c.up)), Math.max(0.1 * s, ...r.map(c => c.down))]), h = hs.reduce((a, [u, d]) => a + u + d, 0) + gapY * (cells.length - 1), top = -AXIS * size - h / 2, w = ws.reduce((a, b) => a + b, 0) + gapX * (cols - 1);
        const l = side(n.l, -top + 0.1 * size, top + h + 0.1 * size, size), r = side(n.r, -top + 0.1 * size, top + h + 0.1 * size, size), out = { w: l.w + w + r.w + 0.2 * size, up: Math.max(-top, l.up), down: Math.max(0, top + h, l.down), strokes: [...l.strokes] }; let y = top;
        cells.forEach((row_, k) => { let x = l.w + 0.1 * size; y += hs[k][0]; row_.forEach((c, j) => { laid(c, x + (n.l === '{' && !n.r ? 0 : (ws[j] - c.w) / 2), y, out.strokes); x += ws[j] + gapX; }); y += hs[k][1] + gapY; });
        laid(r, l.w + w + 0.2 * size, 0, out.strokes); return out;
      }
      default: missed++; return none();
    }
  }
  function big(n, size) {
    if (n.v === 'lim') return word('lim', size); if (n.v === '∫∫') { const a = big({ v: '∫' }, size), b = big({ v: '∫' }, size); return { ...a, w: a.w + b.w * 0.6, strokes: [...a.strokes, ...shift(b.strokes, a.w * 0.6, 0)] }; }
    const integral = n.v === '∫' || n.v === '∮', s = size * (integral ? 1.25 : 1.35), g = sign(n.v, s, false), d = integral ? 0.12 * size : 0.2 * size; return { w: g.w + 0.08 * size, up: g.up - d, down: g.down + d, strokes: shift(g.strokes, 0, d) };
  }
  function limits(n, size) {
    const a = big(n.a, size), s = size * 0.6, up = n.up ? row(n.up, s) : null, low = n.low ? row(n.low, s) : null, w = Math.max(a.w, up ? up.w : 0, low ? low.w : 0), out = { w: w + 0.14 * size, up: a.up, down: a.down, strokes: [] }; laid(a, (w - a.w) / 2, 0, out.strokes);
    if (low) { const y = a.down + 0.18 * size + low.up; laid(low, (w - low.w) / 2, y, out.strokes); out.down = y + low.down; } if (up) { const y = -a.up - 0.18 * size - up.down; laid(up, (w - up.w) / 2, y, out.strokes); out.up = up.up - y; }
    return out;
  }
  return { line, get missed() { return missed; } };
}

const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h; };
function open(text) {
  let s = String(text ?? ''), cut = 0; if (s.length > LONG) { s = s.slice(0, LONG); cut = 1; }
  s = s.replace(/^\s*(\$\$?|\\\[|\\\()/, '').replace(/(\$\$?|\\\]|\\\))\s*$/, '');
  const got = parse(read(s)); return { c: got.tree.c, missed: got.missed + cut, seed: seedOf(s) };
}
export function setFormula(text, size) { const o = open(text), s = setter(o.seed), b = s.line(o.c, size); return { ...b, missed: o.missed + s.missed }; }

/** The formula in lines of at most `width`. */
export function fitFormula(text, size, width) {
  const o = open(text), whole = setter(o.seed).line(o.c, size); if (whole.w <= width) return [{ ...whole, missed: o.missed, size }];
  const k = Math.max(0.6, width / whole.w), small = size * k; if (whole.w * k <= width + 1e-6) return [{ ...setter(o.seed).line(o.c, small), missed: o.missed, size: small }];
  const parts = []; let part = []; for (const n of o.c) { if (n.k === 'op' && part.length && (RELATION.has(n.v) || n.v === '+' || n.v === '−')) { parts.push(part); part = []; } part.push(n); } if (part.length) parts.push(part);
  const lines = []; let line = [];
  for (const p of parts) { if (line.length && setter(o.seed).line([...line, ...p], small).w > width - (lines.length ? size : 0)) { lines.push(line); line = []; } line.push(...p); } if (line.length) lines.push(line);
  return lines.slice(0, 6).map((l, i) => { const at = i ? size : 0; let b = setter(o.seed + i).line(l, small); if (b.w + at > width) b = setter(o.seed + i).line(l, small * Math.max(0.35, (width - at) / b.w)); const over = b.w + at > width * 1.02; return { ...b, strokes: over ? [] : shift(b.strokes, at, 0), w: over ? 0 : b.w + at, missed: (i ? 0 : o.missed) + (over ? 1 : 0) + (i === 0 && lines.length > 6 ? 1 : 0), size: small }; });
}
