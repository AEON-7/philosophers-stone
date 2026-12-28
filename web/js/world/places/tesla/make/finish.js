// FROM A SHAPE TO A THING: everything that is measured, tried and written for one version.  The maker runs this in its sealed room, and the
// patterns that ship with the Temple were made by the same lines.
import { weld, edges, holes, box, boxOf, measure, thickness, overhangs, farForm, stood, moved } from './mesh.js';
import { layers, printing } from './slice.js';
import { tryTurning } from './turn.js';
import { writeGLB, writeSTL, write3MF } from './files.js';
import { MATERIALS, worked } from './recipe.js';
import { lookOf } from './looks.js';

export const MAX = { parts: 24, triangles: 60000, small: 0.5, large: 2000, far: 3000, sheet: 0.05 };       // `sheet`: thinner than this on the whole, and it is a surface and no body
export const PLATE = { size: [220, 220, 250], thin: 0.8 };
const r = (v, n = 2) => Number(v.toFixed(n));
export class TooMuch extends Error {}

/** The parts as they are printed: each on the side it prints on, foot at 0, laid in rows on as many plates as they need.
 *  -> [{ parts: [their numbers], laid: [meshes, on that plate], size: [x, y, z] of all of it, fits }].  Deep ones are laid first, every part on the first
 *  plate that has room; one that is larger than the plate lies on a plate of its own, which says that it does not fit. */
export function onPlates(parts, ups = {}, gap = 5, size = PLATE.size) {
  const all = parts.map((m, i) => { const s = stood(m, ups[m.name] || 'z'), b = box(s); return { i, s, b, big: b.size.some((v, k) => v > size[k] + 1e-6) }; }), plates = [];
  const lay = (p, row, o) => { p.on.push({ i: o.i, m: moved(o.s, [row.x - o.b.lo[0], row.y - o.b.lo[1], -o.b.lo[2]]) }); row.x += o.b.size[0] + gap; };
  const into = (p, o) => { for (const row of p.rows) if (row.x + o.b.size[0] <= size[0] + 1e-6 && o.b.size[1] <= row.deep + 1e-6) { lay(p, row, o); return true; } const last = p.rows.at(-1), y = last ? last.y + last.deep + gap : 0; if (last && (p.big || y + o.b.size[1] > size[1] + 1e-6)) return false; const row = { x: 0, y, deep: o.b.size[1] }; p.rows.push(row); lay(p, row, o); return true; };
  for (const o of [...all].sort((a, b) => b.b.size[1] - a.b.size[1] || a.i - b.i)) { if (o.big || !plates.some(p => !p.big && into(p, o))) { const p = { on: [], rows: [], big: o.big }; plates.push(p); into(p, o); } }
  const out = plates.map(p => { p.on.sort((a, b) => a.i - b.i); const laid = p.on.map(o => o.m), s = boxOf(laid).size; return { parts: p.on.map(o => o.i), laid, size: s, fits: s.every((v, k) => v <= size[k] + 1e-6) }; }); return out.sort((a, b) => a.parts[0] - b.parts[0]);
}
/** The name of a file for plate k (from 1): print.3mf, print-2.3mf, … */
export const printName = (k, kind) => `print${k > 1 ? '-' + k : ''}.${kind}`;
/** What stands in the way of printing it, in plain words: the same sentences for the panel, the agents' tool and whoever reads the facts. */
export function remarks(facts) {
  const out = [], mm = v => String(Number(v.toFixed(2))), size = s => s.map(mm).join(' x ') + ' mm', { plate_mm: plate, plates } = facts.print;
  for (const p of facts.parts) {
    if (!p.closed) out.push(`${p.name}: its skin is open at ${p.holes || 1} ${(p.holes || 1) === 1 ? 'place' : 'places'}; it cannot be printed`);
    else if (thin(p)) out.push(`${p.name}: only ${mm(p.least_mm)} mm thick at the thinnest; two lines of a 0.4 mm nozzle need ${PLATE.thin} mm`);
    if (!p.print.fits) out.push(`${p.name}: ${size(p.print.size_mm)} is larger than a plate of ${size(plate)}`);
  }
  if (facts.turn_check?.most_shared_mm3 > 0) out.push(`the parts run into each other when they turn: ${mm(facts.turn_check.most_shared_mm3)} mm3 at the worst`);
  if (plates.length > 1) out.push(`all together they do not fit one plate: they need ${plates.length} plates, and there are files for each`);
  return out;
}
/** Too thin for a printer.  0 is thin too: only what is open is not measured. */
export const thin = p => p.closed && !(p.thin_mm >= PLATE.thin);

/** soup: what readGLB gave.  -> { facts, files: { 'shape.glb', 'far.glb', 'layers.json', 'print.stl', 'print.3mf', and 'print-2.…' for a second plate } }, or TooMuch with a sentence. */
export function finish(soup, recipe, vars) {
  if (!soup.length) throw new TooMuch('the recipe makes no part; a part is a line "name = …" whose name does not begin with _');
  if (soup.length > MAX.parts) throw new TooMuch(`that is ${soup.length} parts; at most ${MAX.parts} can be made at once`);
  const n = soup.reduce((s, p) => s + p.soup.length / 9, 0); if (n > MAX.triangles) throw new TooMuch(`that is ${n} triangles; at most ${MAX.triangles} can be shown. Use fewer pieces (segs=) for the round parts`);
  const names = new Set(), parts = soup.map(p => { const m = weld(p); if (!m.t.length) throw new TooMuch(`the part "${p.name}" is empty`); if (names.has(m.name)) throw new TooMuch(`two parts are called "${m.name}"`); names.add(m.name); return m; }), b = boxOf(parts), said = parts.map(m => m.look); parts.forEach(m => { m.look = lookOf(m.look); });
  const most = Math.max(...b.size); if (most > MAX.large) throw new TooMuch(`it is ${r(most, 0)} mm long; at most ${MAX.large} mm can be made here`); if (most < MAX.small) throw new TooMuch(`it is only ${r(most, 3)} mm long; at least ${MAX.small} mm`);
  const { turns, snaps } = worked(recipe, vars); for (const t of turns) if (!names.has(t.part)) throw new TooMuch(`the recipe turns "${t.part}", but there is no such part; there is: ${[...names].join(', ')}`); for (const k of Object.keys(recipe.ups)) if (!names.has(k)) throw new TooMuch(`the recipe lays "${k}" on the plate, but there is no such part`);
  const plates = onPlates(parts, recipe.ups), laid = [], onPlate = [], material = MATERIALS[recipe.material], sheets = [], open = []; let grams = 0, h0 = 0, h1 = 0; plates.forEach((p, k) => p.parts.forEach((i, n) => { laid[i] = p.laid[n]; onPlate[i] = k + 1; }));
  const said2 = parts.map((m, i) => {
    const s = laid[i], e = edges(m), q = measure(m); if (Math.min(...q.size) < MAX.sheet || (e.closed && 2 * Math.abs(q.volume) < MAX.sheet * q.area)) throw new TooMuch(`the part "${m.name}" is a surface without thickness (${q.size.map(v => r(v)).join(' x ')} mm); give it a body, at least ${PLATE.thin} mm thick`);
    const th = thickness(s), ov = overhangs(s), l = layers(s), pr = e.closed ? printing(s, l, material.density) : null, out = box(s).size;
    if (!e.closed) open.push(...e.open.slice(0, 200).map(([a, c]) => [a, c].flatMap(v => [0, 1, 2].map(k => r(m.p[v * 3 + k], 3))))); if (pr) { grams += pr.grams; h0 += pr.hours[0]; h1 += pr.hours[1]; }
    sheets.push({ part: m.name, plate: onPlate[i], up: recipe.ups[m.name] || 'z', height: l.height, whole: l.whole, order: l.order, shapes: l.shapes });
    return { name: m.name, look: m.look, ...(said[i] && lookOf(said[i]) === 'plain' && said[i] !== 'plain' ? { look_unknown: said[i].slice(0, 40) } : {}), triangles: m.t.length / 3, closed: e.closed, ...(e.closed ? {} : { holes: holes(m, e.open) }), size_mm: q.size.map(v => r(v)), volume_mm3: r(q.volume), layer_sum_mm3: r(l.volume), thin_mm: r(th.five), least_mm: r(th.least), thin_at: th.points.slice(0, 40).map(g => g.at.map(v => r(v))), over_deg45_mm2: r(ov.area, 1), print: { plate: onPlate[i], up: recipe.ups[m.name] || 'z', size_mm: out.map(v => r(v, 1)), fits: out.every((v, k) => v <= PLATE.size[k] + 1e-6), layers: l.count, ...(pr ? { grams: r(pr.grams, 1), hours_guess: pr.hours.map(v => r(v)), metres: r(pr.metres, 1) } : {}) } };
  });
  const turn_check = turns.length ? tryTurning(parts, turns) : null; if (turn_check) turn_check.most_shared_mm3 = r(turn_check.most_shared_mm3, 1);
  const facts = { size_mm: b.size.map(v => r(v)), middle_mm: b.lo.map((v, i) => r((v + b.hi[i]) / 2)), triangles: said2.reduce((s, p) => s + p.triangles, 0), parts: said2, turns: turns.map(t => ({ ...t, by: r(t.by, 9) })), ...(snaps.length ? { snaps } : {}), ...(turn_check ? { turn_check } : {}), ...(open.length ? { open_edges: open.slice(0, 200) } : {}), print: { material: recipe.material, density: material.density, plate_mm: PLATE.size, plates: plates.map(p => ({ parts: p.parts.map(i => parts[i].name), size_mm: p.size.map(v => r(v, 1)), fits: p.fits })), ...(h1 ? { grams: r(grams, 1), hours_guess: [r(h0), r(h1)] } : {}) } };
  const say = remarks(facts); facts.print.ready = !facts.parts.some(p => !p.closed || thin(p) || !p.print.fits); if (say.length) facts.remarks = say;
  return { facts, files: { 'shape.glb': writeGLB(parts), 'far.glb': writeGLB(farForm(parts, MAX.far)), 'layers.json': new TextEncoder().encode(JSON.stringify({ spec: 'temple/layers@1', unit: 'mm/100', parts: sheets })), ...Object.fromEntries(plates.flatMap((p, k) => { const t = recipe.title + (plates.length > 1 ? `, plate ${k + 1} of ${plates.length}` : ''); return [[printName(k + 1, 'stl'), writeSTL(p.laid, t)], [printName(k + 1, '3mf'), write3MF(p.laid, t)]]; })) } };
}
