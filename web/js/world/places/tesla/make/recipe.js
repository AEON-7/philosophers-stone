// A RECIPE: one small text that says how a thing is made (docs/WORKSHOP.md).  Lines that begin with `#:` are ours and are read here;
// every other line is the modeller's own language and is only handed on.  Pure functions: the bench in the browser, the maker's check in
// node and the tests all use this one file.  Nothing in this folder ever runs a text as a program.
export const LIMITS = { bytes: 16 * 1024, params: 12, turns: 24, snaps: 48, title: 80, label: 60 };
export const MODELLERS = ['bob'];
export const MATERIALS = { pla: { title: 'PLA', density: 1.24 }, petg: { title: 'PETG', density: 1.27 }, abs: { title: 'ABS', density: 1.04 } };
const NAME = /^[a-z][a-z0-9_]{0,23}$/, PART = /^[A-Za-z][A-Za-z0-9_]{0,39}$/, NUM = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)';
// names a slider may not take: they are words of the modeller, and a slider would silently hide them
const TAKEN = new Set('if else for in def and or not range len sum min max abs pow int float str zip pi sin cos tan asin acos atan atan2 sqrt exp log floor ceil round radians degrees rand clamp spline box cyl cone sphere pipe polygon plane gear thread tube mat color move rot scale units render camera light world volume bbox print section clearance inst del'.split(' '));

export class RecipeError extends Error { constructor(line, says) { super(line ? `line ${line}: ${says}` : says); this.line = line; } }

// ---- the small reader of sums: numbers, names, + - * / % and brackets
function read(text, at = 0) {
  const t = text.match(/\d+\.?\d*(?:e[-+]?\d+)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|[-+*/%()]|\S/g) || []; let i = 0, deep = 0;
  const bad = w => { throw new RecipeError(at, w); };
  const atom = () => {
    const k = t[i++]; if (k === undefined) bad(`the sum "${text.trim()}" ends too early`);
    if (++deep > 60) bad('that sum has too many brackets in one another');
    try {
      if (k === '-') { const a = atom(); return v => -a(v); } if (k === '+') return atom();
      if (k === '(') { const a = sum(); if (t[i++] !== ')') bad(`a ")" is missing in "${text.trim()}"`); return a; }
      if (/^[\d.]/.test(k)) { const n = Number(k); if (!Number.isFinite(n)) bad(`"${k}" is no number`); return () => n; }
      if (/^[A-Za-z_]/.test(k)) return v => { if (!Object.hasOwn(v, k)) bad(`"${k}" is not one of the sliders`); return v[k]; };
      return bad(`"${k}" does not belong in the sum "${text.trim()}"`);
    } finally { deep--; }
  };
  const term = () => { let a = atom(); while (t[i] === '*' || t[i] === '/' || t[i] === '%') { const op = t[i++], l = a, r = atom(); a = op === '*' ? v => l(v) * r(v) : v => { const d = r(v); if (d === 0) bad(`"${text.trim()}" divides by nothing`); return op === '/' ? l(v) / d : l(v) - d * Math.floor(l(v) / d); }; } return a; };
  const sum = () => { let a = term(); while (t[i] === '+' || t[i] === '-') { const op = t[i++], l = a, r = term(); a = op === '+' ? v => l(v) + r(v) : v => l(v) - r(v); } return a; };
  const f = sum(); if (i < t.length) bad(`"${t[i]}" does not belong in the sum "${text.trim()}"`);
  return v => { const n = f(v); if (!Number.isFinite(n)) bad(`"${text.trim()}" gives no number`); return n; };
}
/** The value of a sum: value('-ta/tb', { ta: 12, tb: 36 }). */
export const value = (text, vars = {}) => read(String(text))(vars);

/** "(a, b+(c*2), d)" -> its sums, split at the commas outside of inner brackets. */
function triple(text, n, line) {
  const out = []; let deep = 0, from = 0; const s = text.trim(); if (s[0] !== '(' || s.at(-1) !== ')') throw new RecipeError(line, `a point is written in brackets, like (${'0, 0, 0'.slice(0, n * 3 - 2)})`);
  const b = s.slice(1, -1); for (let i = 0; i <= b.length; i++) { const c = b[i]; if (c === '(') deep++; else if (c === ')') deep--; else if ((c === ',' && deep === 0) || i === b.length) { out.push(b.slice(from, i)); from = i + 1; } }
  if (out.length !== n) throw new RecipeError(line, `that point needs ${n} numbers`); return out.map(x => read(x, line));
}

/** Read a recipe.  Throws a RecipeError with the line; otherwise { modeller, title, params, turns, snaps, ups, material, text }. */
export function parse(text) {
  if (typeof text !== 'string') throw new RecipeError(0, 'a recipe is a text');
  if (new TextEncoder().encode(text).length > LIMITS.bytes) throw new RecipeError(0, `a recipe is at most ${LIMITS.bytes / 1024} KB long`);
  if (/[^\t\n\x20-\x7e\u00a0-\ud7ff\uf900-\ufdff\ufe00-\uffef]/.test(text.replace(/\r\n/g, '\n').replace(/[\ud800-\udbff][\udc00-\udfff]/g, ''))) throw new RecipeError(0, 'a recipe is plain text: it holds a character that is none');
  const lines = text.replace(/\r\n/g, '\n').split('\n'), r = { modeller: null, title: '', params: [], turns: [], snaps: [], ups: {}, material: 'pla', text: lines.join('\n') };
  let body = 0;
  lines.forEach((raw, i) => {
    const n = i + 1, l = raw.trim(), bad = w => { throw new RecipeError(n, w); };
    if (l.startsWith('#!')) { const m = l.match(/^#!\s*recipe@1\s+([a-z]+)$/); if (!m) bad('the first line is "#! recipe@1 bob"'); if (!MODELLERS.includes(m[1])) bad(`there is no modeller called "${m[1]}" here; there is: ${MODELLERS.join(', ')}`); if (r.modeller) bad('"#! recipe@1" stands twice'); r.modeller = m[1]; return; }
    if (!l.startsWith('#:')) { if (l && !l.startsWith('#')) body++; return; }
    const m = l.slice(2).trim().match(/^(\S+)\s*(.*)$/); if (!m) return; const [, word, rest] = m;
    if (word === 'title') { if (!rest || rest.length > LIMITS.title) bad(`a title has 1 to ${LIMITS.title} letters`); r.title = rest; }
    else if (word === 'param') {
      const p = rest.split('|').map(x => x.trim()), a = (p[0] || '').match(new RegExp(`^(\\S+)\\s*=\\s*(${NUM})$`)), b = (p[1] || '').match(new RegExp(`^(${NUM})\\s*\\.\\.\\s*(${NUM})(?:\\s+step\\s+(${NUM}))?(?:\\s+([A-Za-z°%]{1,6}))?$`));
      if (p.length !== 3 || !a || !b) bad('a slider is written: param name = value | low..high step s mm | what it is');
      const [name, v, low, high, step] = [a[1], +a[2], +b[1], +b[2], b[3] === undefined ? 0 : +b[3]];
      if (!NAME.test(name)) bad(`"${name}" cannot be the name of a slider: small letters, digits and _, at most 24`); if (TAKEN.has(name)) bad(`"${name}" is a word of the modeller; give the slider another name`);
      if (r.params.some(q => q.name === name)) bad(`there are two sliders called "${name}"`); if (!(low < high)) bad(`"${low}..${high}" is no range`); if (v < low || v > high) bad(`${name} = ${v} lies outside ${low}..${high}`); if (step < 0 || step > high - low) bad('the step does not fit the range');
      if (!p[2] || p[2].length > LIMITS.label) bad(`say in 1 to ${LIMITS.label} letters what the slider is`); if (r.params.length >= LIMITS.params) bad(`at most ${LIMITS.params} sliders`);
      r.params.push({ name, value: v, low, high, step, unit: b[4] || '', label: p[2] });
    } else if (word === 'turn') {
      const q = rest.match(/^(\S+)\s+about\s+(\(.*\))\s+by\s+(.+)$/); if (!q || !PART.test(q[1])) bad('a turn is written: turn part about (x, y) by ratio'); if (r.turns.some(t => t.part === q[1])) bad(`"${q[1]}" turns twice`); if (r.turns.length >= LIMITS.turns) bad(`at most ${LIMITS.turns} turning parts`);
      r.turns.push({ part: q[1], line: n, about: triple(q[2], 2, n), by: read(q[3], n) });
    } else if (word === 'snap') {
      const q = rest.match(/^(\S+)\s+at\s+(\(.*\))\s+facing\s+([-+]?[xyz])(?:\s+round\s+(.+))?$/); if (!q || !PART.test(q[1])) bad('a joint is written: snap name at (x, y, z) facing z round 5'); if (r.snaps.length >= LIMITS.snaps) bad(`at most ${LIMITS.snaps} joints`);
      r.snaps.push({ name: q[1], line: n, at: triple(q[2], 3, n), facing: q[3], round: q[4] === undefined ? null : read(q[4], n) });
    } else if (word === 'print') { const q = rest.match(/^(\S+)\s+up\s+([-+]?[xyz])$/); if (!q || !PART.test(q[1])) bad('how it lies on the plate is written: print part up z'); r.ups[q[1]] = q[2].replace('+', ''); }
    else if (word === 'material') { if (!Object.hasOwn(MATERIALS, rest.toLowerCase())) bad(`the materials are: ${Object.keys(MATERIALS).join(', ')}`); r.material = rest.toLowerCase(); }
    else bad(`"${word}" is not one of ours; there are: title, param, turn, snap, print, material`);
  });
  if (!r.modeller) throw new RecipeError(1, 'the first line is "#! recipe@1 bob"'); if (!r.title) throw new RecipeError(0, 'the recipe needs a line "#: title …"'); if (!body) throw new RecipeError(0, 'the recipe says nothing to the modeller yet');
  worked(r, settle(r)); return r;                                     // every sum is tried once with the values it is written with
}

const near = (v, p) => { if (!p.step) return v; const k = Math.round((v - p.low) / p.step), x = Number((p.low + k * p.step).toFixed(6)); return x > p.high + 1e-9 ? Number((x - p.step).toFixed(6)) : x; };
/** The values to make it with: what was asked, on the slider's steps, everything else as written. */
export function settle(recipe, given = {}) {
  if (!given || typeof given !== 'object' || Array.isArray(given)) throw new RecipeError(0, 'the sliders are given as names and numbers');
  const out = {}; for (const k of Object.keys(given)) if (!recipe.params.some(p => p.name === k)) throw new RecipeError(0, `there is no slider called "${String(k).slice(0, 40)}"`);
  for (const p of recipe.params) { const v = Object.hasOwn(given, p.name) ? given[p.name] : p.value; if (typeof v !== 'number' || !Number.isFinite(v) || v < p.low || v > p.high) throw new RecipeError(0, `${p.name} must lie between ${p.low} and ${p.high}`); out[p.name] = Object.hasOwn(given, p.name) ? near(v, p) : v; }
  return out;
}
/** Everything the sliders decide outside of the shape: [turns, snaps] as plain numbers. */
export function worked(recipe, vars) {
  return { turns: recipe.turns.map(t => ({ part: t.part, about: t.about.map(f => f(vars)), by: t.by(vars) })), snaps: recipe.snaps.map(s => ({ name: s.name, at: s.at.map(f => f(vars)), facing: s.facing, ...(s.round ? { round: s.round(vars) } : {}) })) };
}
/** What the modeller is handed: millimetres first, then the sliders, then the recipe itself, line for line.  `shift` lines stand before line 1. */
export function program(recipe, vars) { const head = ['units("mm")', ...recipe.params.map(p => `${p.name} = ${vars[p.name]}`)]; return { text: head.join('\n') + '\n' + recipe.text + (recipe.text.endsWith('\n') ? '' : '\n'), shift: head.length }; }
/** The modeller counts from the first line it was handed; he counts from the first line of the recipe. */
export const mend = (says, shift) => String(says).replace(/\bline (\d+)/g, (_, n) => (+n > shift ? `line ${n - shift}` : 'a line of the sliders'));
