// The patch: every setting of a sound as one plain object that can be saved, checked and shared.  No Web Audio here.
//
//   PARAMS                the whole schema by path ('filter.cutoff'): range, default, how a knob should move, its unit
//   cleanPatch(any)       -> { patch, problems }   always a safe, complete patch: unknown things dropped, numbers clamped
//   encodePatch(patch)    -> a short text for a link or a chat;  decodePatch(text) -> { patch, problems } or null
//   getPath / setPath     read and write by path
// A patch from anywhere (a link, a file, an agent) must go through cleanPatch before it reaches the engine.  The engine
// does it again by itself, so a bad one can be wrong but never dangerous.
import { WAVE_NAMES } from './tables.js';

export const PATCH_SPEC = 'philosophers-stone/patch@1';
export const FAMILIES = ['pads', 'keys', 'plucks', 'basses', 'leads', 'bells', 'choirs', 'drones', 'drums'];
export const SOURCES = ['none', 'env2', 'env3', 'lfo1', 'lfo2', 'velocity', 'key', 'wheel', 'pressure', 'random'];
export const TARGETS = ['none', 'pitch', 'pitchA', 'pitchB', 'morphA', 'morphB', 'levelA', 'levelB', 'levelFM', 'levelNoise', 'fmIndex', 'cutoff', 'res', 'pan', 'amp', 'lfo1Rate', 'lfo2Rate'];
export const VIAS = ['none', 'wheel', 'pressure', 'velocity', 'env3'];
export const MOD_SLOTS = 8;
/** Tempo divisions in beats; '0' (off) means free running. */
export const SYNCS = ['off', '4/1', '2/1', '1/1', '1/2', '1/4.', '1/4', '1/4t', '1/8.', '1/8', '1/8t', '1/16', '1/16t', '1/32'];
export const SYNC_BEATS = { off: 0, '4/1': 16, '2/1': 8, '1/1': 4, '1/2': 2, '1/4.': 1.5, '1/4': 1, '1/4t': 2 / 3, '1/8.': 0.75, '1/8': 0.5, '1/8t': 1 / 3, '1/16': 0.25, '1/16t': 1 / 6, '1/32': 0.125 };

const num = (label, min, max, def, unit = '', curve = 'lin', step = 0) => ({ label, min, max, def, unit, curve, step });
const pick = (label, options, def) => ({ label, options, def });
const osc = (level) => ({
  level: num('Level', 0, 1, level), wave: pick('Wave', WAVE_NAMES, 'classic'), morph: num('Morph', 0, 1, 0.667),
  oct: num('Octave', -3, 3, 0, '', 'lin', 1), semi: num('Semitone', -12, 12, 0, '', 'lin', 1), cents: num('Fine', -100, 100, 0, 'ct'),
  unison: num('Unison', 1, 7, 1, '', 'lin', 1), detune: num('Detune', 0, 100, 12, 'ct', 'sq'), spread: num('Spread', 0, 1, 0.5),
});
const env = (a, d, s, r) => ({ a: num('Attack', 0.001, 12, a, 's', 'exp'), d: num('Decay', 0.005, 20, d, 's', 'exp'), s: num('Sustain', 0, 1, s), r: num('Release', 0.005, 20, r, 's', 'exp') });
const lfo = rate => ({ shape: pick('Shape', ['sine', 'triangle', 'saw', 'square', 'random'], 'sine'), rate: num('Rate', 0.02, 24, rate, 'Hz', 'exp'), sync: pick('Sync', SYNCS, 'off'), fade: num('Fade in', 0, 8, 0, 's', 'sq'), restart: pick('Start', ['note', 'free'], 'note') });

const GROUPS = {
  play: { mode: pick('Mode', ['poly', 'mono', 'legato'], 'poly'), voices: num('Voices', 1, 16, 16, '', 'lin', 1), glide: num('Glide', 0, 3, 0, 's', 'sq'), bend: num('Bend range', 0, 24, 2, 'st', 'lin', 1), touch: num('Touch', 0, 1, 0.7), drift: num('Drift', 0, 1, 0.15) },
  a: osc(0.8), b: osc(0),
  fm: {
    level: num('Level', 0, 1, 0), algo: num('Algorithm', 1, 6, 1, '', 'lin', 1), index: num('Brightness', 0, 1, 0.5), feedback: num('Feedback', 0, 1, 0), oct: num('Octave', -3, 3, 0, '', 'lin', 1),
    ...Object.fromEntries([1, 2, 3, 4].flatMap(i => [
      ['r' + i, num('Ratio ' + i, 0.25, 16, i === 1 ? 1 : i, '×', 'exp')], ['l' + i, num('Level ' + i, 0, 1, i < 3 ? 0.8 : 0)],
      ['a' + i, num('Attack ' + i, 0.001, 8, 0.002, 's', 'exp')], ['d' + i, num('Decay ' + i, 0.01, 20, 1.5, 's', 'exp')], ['s' + i, num('Sustain ' + i, 0, 1, 0.3)]])),
  },
  noise: { level: num('Level', 0, 1, 0), color: num('Colour', 0, 1, 0.5) },
  filter: { mode: pick('Filter', ['lp24', 'lp12', 'bp', 'hp', 'notch', 'off'], 'lp24'), cutoff: num('Cutoff', 20, 20000, 8000, 'Hz', 'exp'), res: num('Resonance', 0, 1, 0.1), env: num('Envelope', -1, 1, 0), key: num('Key follow', 0, 1, 0.3) },
  amp: env(0.005, 0.6, 0.7, 0.3), env2: env(0.005, 0.5, 0, 0.4), env3: env(0.5, 1, 1, 0.5),
  lfo1: lfo(5), lfo2: lfo(0.2),
  drive: { amount: num('Drive', 0, 1, 0), mix: num('Mix', 0, 1, 1) },
  chorus: { rate: num('Rate', 0.02, 6, 0.4, 'Hz', 'exp'), depth: num('Depth', 0, 1, 0.4), mix: num('Mix', 0, 1, 0) },
  delay: { time: num('Time', 0.02, 1.9, 0.38, 's', 'exp'), sync: pick('Sync', SYNCS.filter(s => s === 'off' || SYNC_BEATS[s] <= 1.5), 'off'), feedback: num('Repeat', 0, 0.9, 0.35), damp: num('Dark', 0, 1, 0.4), spread: num('Cross', 0, 1, 0.8), mix: num('Mix', 0, 1, 0) },
  reverb: { time: num('Time', 0.3, 20, 3, 's', 'exp'), size: num('Size', 0.4, 2, 1), damp: num('Dark', 0, 1, 0.4), pre: num('Pre-delay', 0, 0.12, 0.012, 's'), mix: num('Mix', 0, 1, 0.2) },
};
export const PARAMS = { level: num('Level', 0, 2, 0.5, '', 'sq') };
for (const g of Object.keys(GROUPS)) for (const k of Object.keys(GROUPS[g])) PARAMS[g + '.' + k] = GROUPS[g][k];

/** One drum: a tuned body with a falling pitch, a metal cluster, and noise in bursts. All of it is synthesis. */
export const PAD = {
  note: num('Note', 24, 96, 36, '', 'lin', 1), tone: num('Body', 0, 1, 0.8), freq: num('Pitch', 25, 4000, 60, 'Hz', 'exp'), sweep: num('Fall', 1, 12, 1, '×', 'exp'), fall: num('Fall time', 0.003, 0.6, 0.04, 's', 'exp'),
  decay: num('Decay', 0.01, 8, 0.4, 's', 'exp'), ratio: num('FM ratio', 0.25, 12, 1.5, '×', 'exp'), index: num('FM', 0, 6, 0), metal: num('Metal', 0, 1, 0), metalDecay: num('Metal decay', 0.01, 8, 0.1, 's', 'exp'),
  noise: num('Noise', 0, 1, 0), center: num('Noise pitch', 80, 14000, 3000, 'Hz', 'exp'), width: num('Noise width', 0, 1, 0.5), noiseDecay: num('Noise decay', 0.005, 4, 0.1, 's', 'exp'), bursts: num('Bursts', 1, 5, 1, '', 'lin', 1),
  level: num('Level', 0, 1, 0.8), pan: num('Pan', -1, 1, 0), choke: num('Choke', 0, 4, 0, '', 'lin', 1),
};
export const MAX_PADS = 16;

export function getPath(o, path) { const i = path.indexOf('.'); return i < 0 ? o?.[path] : o?.[path.slice(0, i)]?.[path.slice(i + 1)]; }
export function setPath(o, path, v) { const i = path.indexOf('.'); if (i < 0) o[path] = v; else (o[path.slice(0, i)] ||= {})[path.slice(i + 1)] = v; return o; }

/** One value against its rule: always a value that is allowed. */
export function cleanValue(rule, v) {
  if (rule.options) return rule.options.includes(v) ? v : rule.def;
  if (typeof v !== 'number' || !Number.isFinite(v)) return rule.def;
  const c = Math.min(rule.max, Math.max(rule.min, v));
  return rule.step ? Math.round(c / rule.step) * rule.step : c;
}
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max, def) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max) : ''; return s || def; };

export function cleanPatch(input) {
  const problems = [], src = plain(input) ? input : {};
  if (!plain(input)) problems.push('not a patch: an empty one was made');
  if (src.spec !== undefined && src.spec !== PATCH_SPEC) problems.push('made for another version: ' + String(src.spec).slice(0, 40));
  const family = FAMILIES.includes(src.family) ? src.family : (src.kind === 'drums' ? 'drums' : 'pads');
  const p = { spec: PATCH_SPEC, name: text(src.name, 40, 'Untitled'), family, about: text(src.about, 160, ''), kind: src.kind === 'drums' ? 'drums' : 'synth' };
  const known = new Set(['spec', 'name', 'family', 'about', 'kind', 'mods', 'pads', 'level', ...Object.keys(GROUPS)]);
  for (const k of Object.keys(src)) if (!known.has(k)) problems.push('unknown: ' + k.slice(0, 40));
  for (const path of Object.keys(PARAMS)) {
    const rule = PARAMS[path], v = getPath(src, path), c = v === undefined ? rule.def : cleanValue(rule, v);
    if (v !== undefined && c !== v) problems.push(`${path}: ${typeof v === 'number' || typeof v === 'string' ? String(v).slice(0, 20) : typeof v} became ${c}`);
    setPath(p, path, c);
  }
  for (const g of Object.keys(GROUPS)) if (plain(src[g])) for (const k of Object.keys(src[g])) if (!Object.hasOwn(GROUPS[g], k)) problems.push(`unknown: ${g}.${k.slice(0, 40)}`);
  p.mods = [];
  if (src.mods !== undefined && !Array.isArray(src.mods)) problems.push('mods: not a list');
  for (const m of Array.isArray(src.mods) ? src.mods.slice(0, 64) : []) {
    if (!plain(m) || !SOURCES.includes(m.src) || !TARGETS.includes(m.dst)) { problems.push('mods: a row was dropped'); continue; }
    if (p.mods.length >= MOD_SLOTS) { problems.push(`mods: more than ${MOD_SLOTS}`); break; }
    p.mods.push({ src: m.src, dst: m.dst, amt: cleanValue({ min: -1, max: 1, def: 0 }, m.amt), via: VIAS.includes(m.via) ? m.via : 'none' });
  }
  if (p.kind === 'drums') {
    p.pads = []; const seen = new Set();
    for (const d of Array.isArray(src.pads) ? src.pads.slice(0, MAX_PADS) : []) {
      if (!plain(d)) { problems.push('pads: one was dropped'); continue; }
      const q = { name: text(d.name, 20, 'Pad') };
      for (const k of Object.keys(PAD)) q[k] = d[k] === undefined ? PAD[k].def : cleanValue(PAD[k], d[k]);
      if (seen.has(q.note)) { problems.push('pads: two on note ' + q.note); continue; }
      seen.add(q.note); p.pads.push(q);
    }
  }
  return { patch: p, problems };
}

/** Only what differs from the defaults, so that a shared patch is short and readable. */
export function slimPatch(patch) {
  const p = cleanPatch(patch).patch, o = { spec: PATCH_SPEC, name: p.name, family: p.family };
  if (p.about) o.about = p.about;
  if (p.kind !== 'synth') o.kind = p.kind;
  const round = v => typeof v === 'number' ? Number(v.toPrecision(5)) : v;
  for (const path of Object.keys(PARAMS)) { const v = getPath(p, path); if (v !== PARAMS[path].def) setPath(o, path, round(v)); }
  if (p.mods.length) o.mods = p.mods.map(m => { const r = { src: m.src, dst: m.dst, amt: round(m.amt) }; if (m.via !== 'none') r.via = m.via; return r; });
  if (p.pads) o.pads = p.pads.map(d => { const r = { name: d.name }; for (const k of Object.keys(PAD)) if (d[k] !== PAD[k].def || k === 'note') r[k] = round(d[k]); return r; });
  return o;
}
export function encodePatch(patch) {
  const bytes = new TextEncoder().encode(JSON.stringify(slimPatch(patch))); let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodePatch(txt) {
  if (typeof txt !== 'string' || txt.length > 20000) return null;
  try {
    const s = atob(txt.trim().replace(/-/g, '+').replace(/_/g, '/'));
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0))));
    return plain(o) ? cleanPatch(o) : null;
  } catch (e) { return null; }
}

/** Knob position 0..1 <-> value. */
export function toKnob(rule, v) {
  const t = (v - rule.min) / (rule.max - rule.min);
  if (rule.curve === 'exp') return Math.log(v / rule.min) / Math.log(rule.max / rule.min);
  return rule.curve === 'sq' ? Math.sqrt(Math.max(0, t)) : t;
}
export function fromKnob(rule, t) {
  t = Math.min(1, Math.max(0, t));
  const v = rule.curve === 'exp' ? rule.min * Math.pow(rule.max / rule.min, t) : rule.min + (rule.max - rule.min) * (rule.curve === 'sq' ? t * t : t);
  return cleanValue(rule, v);
}
export function showValue(rule, v) {
  if (rule.options) return String(v);
  if (rule.unit === 'Hz') return v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 1 : 2) + ' kHz' : v.toFixed(v < 10 ? 2 : 0) + ' Hz';
  if (rule.unit === 's') return v < 1 ? (v * 1000).toFixed(v < 0.01 ? 1 : 0) + ' ms' : v.toFixed(2) + ' s';
  if (rule.step) return (rule.min < 0 && v > 0 ? '+' : '') + v + (rule.unit ? ' ' + rule.unit : '');
  if (!rule.unit) return Math.round(v * 100) + '%';
  return v.toFixed(rule.unit === '×' ? 2 : 1) + ' ' + rule.unit;
}
