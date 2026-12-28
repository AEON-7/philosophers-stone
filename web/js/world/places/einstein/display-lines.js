// WHAT THE TABLE OF FORMS AND THE PICTURE FRAME UNDERSTAND: the lines between ```form or ```chart and ``` in a reply, and a wish in plain words.
// Pure: no page, no network.  Tested in tests/js/display-lines.test.mjs.  How such a block is found in a reply, and kept from the voice, is lib/talk-marks.js.
//
//   parseForm(lines)  -> { form, missed, unmade }     form: { kind, set, breathe: null | { k, from, to, secs }, colour, name }, or null
//   wish(text)        -> the same, from "a Menger sponge, cut open" or from a line of the language
//   parseChart(lines) -> { chart, missed, why }       chart: { kind, title, source, unit, columns, rows, series, x }, or null
//   hold(kind, k, v)  -> v within the range of that number
import { CONTROL, firstWord } from '../../../lib/talk-marks.js';

const N = (k, name, from, to, start, step, o = {}) => ({ k, name, from, to, start, step, ...o });
/** The families: the formula as it is said, the numbers one may turn (at most three have a slider; the others are for words), and one sentence that is true. */
export const FORMS = {
  bulb: { title: 'The Mandelbulb', formula: 'z → zⁿ + c', says: 'Every point is raised to a power and moved by itself, again and again. What does not fly away is the body.', breath: ['n', 5.5, 9, 24],
    set: [N('n', 'Power n', 2, 12, 8, 0.1), N('twist', 'Twist', -3.14, 3.14, 0, 0.01), N('cut', 'Cut open', 0, 1, 0, 0.01)] },
  julia: { title: 'A Julia set of quaternions', formula: 'q → q² + c', says: 'Four numbers in one, squared and moved by the same c each time. We see the slice of it that fits into our space.', breath: ['c1', -0.26, 0.02, 18],
    set: [N('c1', 'c, first', -1, 1, -0.125, 0.005), N('c2', 'c, second', -1, 1, -0.255, 0.005), N('c3', 'c, third', -1, 1, 0.845, 0.005), N('c4', 'c, fourth', -1, 1, 0.09, 0.005, { quiet: true }), N('cut', 'Cut open', 0, 1, 0, 0.01, { quiet: true })] },
  menger: { title: 'The Menger sponge', formula: '20 of 27 cubes stay', says: 'Cut a cube into twenty-seven, take out seven, do the same with each that is left. The skin grows without end, the body goes to nothing.', breath: ['turn', -0.16, 0.16, 26],
    set: [N('step', 'Size step', 2.4, 3.4, 3, 0.01), N('turn', 'Turn', -0.6, 0.6, 0, 0.005), N('cut', 'Cut open', 0, 1, 0, 0.01)] },
  plant: { title: 'A Lindenmayer tree', formula: 'A → F [A] [A] [A]', says: 'One rule, used on its own result: a shoot, and at its end three smaller ones. That is the whole tree.', breath: ['angle', 20, 34, 16],
    set: [N('angle', 'Angle', 8, 60, 27, 0.5), N('depth', 'Rule used', 1, 8, 7, 1), N('thin', 'Next shoot', 0.55, 0.85, 0.76, 0.005)] },
};
export const COLOURS = { 'lapis-gold': 'Lapis and gold', 'pearl-rose': 'Pearl and rose', verdigris: 'Verdigris', ember: 'Ember' };
/** Families that have a word in the language and stand on no table yet. */
export const UNMADE = { box: 'the Mandelbox', sierpinski: 'the Sierpinski body', spheres: 'the packed spheres', kleinian: 'the Kleinian group', attractor: 'the attractors' };
const KEYS = { power: 'n', exponent: 'n', p: 'n', turns: 'turn', size: 'step', scale: 'step', angles: 'angle', depths: 'depth', levels: 'depth', level: 'depth', thinning: 'thin', open: 'cut', section: 'cut' };
const num = (k) => FORMS[k].set, find = (kind, k) => num(kind).find(x => x.k === (KEYS[k] || k));
export function hold(kind, k, v) { const f = find(kind, k); if (!f) return NaN; const x = Math.min(f.to, Math.max(f.from, Number(v))); return Number.isFinite(x) ? (f.step >= 1 ? Math.round(x) : x) : f.start; }
export const plain = (kind) => ({ kind, set: Object.fromEntries(num(kind).map(f => [f.k, f.start])), breathe: null, colour: 'lapis-gold', name: '' });
const tidy = (l) => String(l ?? '').replace(CONTROL, ' ').replace(/^\s*(?:[-*•]\s+)?(?:\*\*)?/, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);
const NUMBER = '-?(?:\\d{1,6}(?:\\.\\d{0,6})?|\\.\\d{1,6})';

/** "n 8 twist 0.3", "n = 8, twist = 0.3" or the bare numbers in their order, into `form.set`.  false: nothing of it was understood. */
function numbers(form, s) {
  let any = false; const said = [...s.matchAll(new RegExp(`([a-z][a-z0-9]{0,11})\\s*[:=]?\\s*(${NUMBER})(?![\\w.])`, 'gi'))];
  for (const [, k, v] of said) { const f = find(form.kind, k.toLowerCase()); if (f) { form.set[f.k] = hold(form.kind, f.k, v); any = true; } }
  if (!said.length) { const bare = s.match(new RegExp(NUMBER, 'g')) || []; bare.slice(0, num(form.kind).length).forEach((v, i) => { const f = num(form.kind)[i]; form.set[f.k] = hold(form.kind, f.k, v); any = true; }); }
  return any;
}
function breath(form, s) {
  const m = new RegExp(`^([a-z][a-z0-9]{0,11})?\\s*(?:from\\s+)?(${NUMBER})\\s*(?:to|-|→|->)\\s*(${NUMBER})(?:\\s*(?:in|over|for)?\\s*(${NUMBER})\\s*s?)?`, 'i').exec(s), d = FORMS[form.kind].breath;
  if (!m) return { k: d[0], from: d[1], to: d[2], secs: d[3] };
  const f = find(form.kind, (m[1] || d[0]).toLowerCase()); if (!f) return null;
  return { k: f.k, from: hold(form.kind, f.k, m[2]), to: hold(form.kind, f.k, m[3]), secs: Math.min(120, Math.max(6, Number(m[4]) || d[3])) };
}
const colourOf = (s) => { const t = s.toLowerCase(); return /rose|pearl/.test(t) ? 'pearl-rose' : /verdigris|green|copper/.test(t) ? 'verdigris' : /ember|fire|red/.test(t) ? 'ember' : /lapis|gold|blue/.test(t) ? 'lapis-gold' : null; };

export function parseForm(lines) {
  let form = null, missed = 0; const unmade = [], later = [];
  for (const raw of lines) {
    const s = tidy(raw); if (!s) continue; const w = firstWord(s), rest = s.slice((/^[A-Za-z]+/.exec(s) || [''])[0].length).replace(/^\s*[:=]?\s*/, '');
    if (FORMS[w]) { if (form) { missed++; continue; } form = plain(w); if (rest && !numbers(form, rest)) missed++; } else if (UNMADE[w]) { unmade.push(UNMADE[w]); }
    else if (w === 'breathe' || w === 'color' || w === 'colour' || w === 'name') later.push([w, rest]); else missed++;
  }
  if (form) for (const [w, rest] of later) {
    if (w === 'breathe') { const b = breath(form, rest); if (b && b.from !== b.to) form.breathe = b; else missed++; } else if (w === 'name') form.name = rest.slice(0, 48); else { const c = colourOf(rest); if (c) form.colour = c; else missed++; }
  }
  return { form, missed, unmade };
}

/** His own words: "show me the Mandelbulb with power 5", "a tree, angle 40, that breathes", or a line of the language.  Nothing found: form is null. */
export function wish(text) {
  const s = tidy(text), t = s.toLowerCase(); if (!s) return { form: null, missed: 0, unmade: [] }; if (FORMS[firstWord(s)]) return parseForm(s.split(/\s*;\s*/));
  const kind = /bulb/.test(t) ? 'bulb' : /julia|quaternion/.test(t) ? 'julia' : /menger|sponge/.test(t) ? 'menger' : /lindenmayer|l-?system|\btree|\bplant|\bfern|\bbranch/.test(t) ? 'plant' : null;
  const not = Object.keys(UNMADE).filter(k => t.includes(k) || (k === 'box' && /mandelbox/.test(t)) || (k === 'attractor' && /lorenz/.test(t))).map(k => UNMADE[k]); if (!kind) return { form: null, missed: not.length ? 0 : 1, unmade: not };
  const form = plain(kind); numbersIn(form, t); if (/breath/.test(t)) form.breathe = breath(form, ''); if (/cut|half|inside|section/.test(t) && find(kind, 'cut') && !form.set.cut) form.set.cut = 0.5; const c = colourOf(t.replace(/show|green ?ish/g, '')); if (c) form.colour = c; return { form, missed: 0, unmade: not };
}
const numbersIn = (form, t) => { for (const f of num(form.kind)) { const names = [f.k, ...Object.keys(KEYS).filter(k => KEYS[k] === f.k)].filter(n => n.length > 1 || f.k === n), m = new RegExp(`\\b(?:${names.join('|')})\\b\\s*(?:of|=|:|is|to)?\\s*(${NUMBER})`).exec(t); if (m) form.set[f.k] = hold(form.kind, f.k, m[1]); } };

/** The lines that make this form again: what goes to Einstein when he is shown it, and what a test compares. */
export function linesOf(form) {
  const v = (f) => +form.set[f.k].toFixed(3), out = [form.kind + ' ' + num(form.kind).map(f => f.k + ' ' + v(f)).join(' ')]; if (form.breathe) out.push(`breathe ${form.breathe.k} from ${form.breathe.from} to ${form.breathe.to} in ${form.breathe.secs} s`);
  if (form.colour !== 'lapis-gold') out.push('color ' + form.colour); if (form.name) out.push('name ' + form.name); return out;
}

// ---------------------------------------------------------------------------------------------------------------- tables and charts
export const CHART = { rows: 120, columns: 6, series: 5, cell: 48 };
const KIND = { line: 'line', bars: 'bars', dots: 'dots', number: 'number', table: 'table' };
/** What a cell says as a number, or NaN: a cell that is no number stays a word, and leaves a gap. */
export function cell(s) { const t = String(s).trim().replace(/[\u2212\u2013]/g, '-').replace(/\s*(%|°C|°|€|\$|[a-zA-Z]{1,4})$/, '').replace(/^[€$]\s*/, ''); if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, '')); if (/^-?\d{1,3}( \d{3})+$/.test(t)) return Number(t.replace(/ /g, '')); return /^-?(\d+(\.\d*)?|\.\d+)(e-?\d{1,3})?$/i.test(t) ? Number(t) : NaN; }
export function parseChart(lines) {
  let kind = null, title = '', source = '', unit = '', columns = [], missed = 0; const rows = [], cells = (s) => s.split('|').map(x => x.trim().slice(0, CHART.cell)).slice(0, CHART.columns);
  for (const raw of lines) {
    const s = tidy(raw); if (!s) continue; const w = firstWord(s), rest = s.slice((/^[A-Za-z]+/.exec(s) || [''])[0].length).replace(/^\s*:?\s*/, '');
    if (KIND[w]) { if (kind) { missed++; continue; } kind = KIND[w]; if (rest) title = rest.slice(0, 80); } else if (w === 'title') title = rest.slice(0, 80); else if (w === 'source') source = rest.slice(0, 140); else if (w === 'unit') unit = rest.slice(0, 16);
    else if (w === 'columns') columns = cells(rest); else if (w === 'row') { if (rows.length < CHART.rows) rows.push(cells(rest)); else missed++; } else if (s.includes('|') && !/^[\s|:-]+$/.test(s)) { const c = cells(s.replace(/^\||\|$/g, '')); if (!columns.length && !rows.length) columns = c; else if (rows.length < CHART.rows) rows.push(c); } else if (!/^[\s|:-]+$/.test(s)) missed++;
  }
  if (!rows.length) return { chart: null, missed, why: 'there are no rows in it' };
  const wide = Math.min(CHART.columns, Math.max(columns.length, ...rows.map(r => r.length))); while (columns.length < wide) columns.push(columns.length ? 'value ' + columns.length : ''); for (const r of rows) while (r.length < wide) r.push('');
  const first = rows.map(r => cell(r[0])), rising = first.every((v, i) => Number.isFinite(v) && (!i || v > first[i - 1])), series = []; for (let c = 1; c < wide; c++) { const v = rows.map(r => cell(r[c])); if (v.some(Number.isFinite)) series.push({ name: columns[c] || 'value ' + c, v }); }
  if (wide === 1 && first.some(Number.isFinite)) { series.push({ name: columns[0] || 'value', v: first }); }
  kind ||= !series.length ? 'table' : rows.length === 1 && series.length === 1 ? 'number' : rising && wide > 1 ? 'line' : 'bars'; if (!series.length && kind !== 'table') kind = 'table'; if (kind === 'line' && !rising && rows.length > 24) kind = 'dots'; if (kind === 'dots' && !first.every(Number.isFinite)) kind = 'bars';
  return { chart: { kind, title, source, unit, columns, rows, series, x: { name: columns[0] || '', words: rows.map(r => r[0]), v: rising || kind === 'dots' ? first : null } }, missed, why: '' };
}
