// THE SOUNDS AT THE CONSOLE OF THE MUSIC HALL: his own first (the strings, web/js/music/strings.js: not a recipe, the very sound of the ring), then twelve beside it, eight from the factory and four made for
// this hall.  loud() brings the twelve to the loudness the strings have; the strings are never moved.
import { cleanPatch } from './patch.js';
import { FACTORY, byName } from './patches.js';
const m = (src, dst, amt, via) => via ? { src, dst, amt, via } : { src, dst, amt }, op = (i, r, l, a, d, s) => ({ ['r' + i]: r, ['l' + i]: l, ['a' + i]: a, ['d' + i]: d, ['s' + i]: s });
const NEW = [
  { family: 'keys', name: 'Glass Organ', about: 'An organ under glass, with a soft breath at the start; it sings an octave above the key.', level: 0.526, play: { touch: 0.2, drift: 0.1 }, a: { wave: 'organ', morph: 0.35, level: 0.7 }, b: { wave: 'glass', morph: 0.25, oct: 1, level: 0.35, unison: 2, detune: 5, spread: 1 }, fm: { level: 0.18, algo: 1, index: 0.22, ...op(1, 1, 0.8, 0.02, 3, 0.6), ...op(2, 4, 0.35, 0.004, 0.35, 0.05) }, noise: { level: 0.012, color: 0.85 }, filter: { mode: 'lp12', cutoff: 5200, res: 0.05, key: 0.3 }, amp: { a: 0.035, d: 0.3, s: 0.92, r: 0.45 }, lfo1: { rate: 4.2, fade: 0.8 }, mods: [m('lfo1', 'amp', 0.08), m('wheel', 'morphA', 0.35), m('velocity', 'levelB', 0.2)], chorus: { mix: 0.22, rate: 0.35 }, reverb: { time: 6.5, size: 1.4, mix: 0.4, damp: 0.2 } },
  { family: 'bells', name: 'Bell Choir', about: 'A bell, answered by four voices that rise out of it.', level: 0.846, a: { wave: 'choir', morph: 0.05, level: 0.42, unison: 4, detune: 12, spread: 1 }, fm: { level: 0.75, algo: 2, index: 0.42, ...op(1, 1, 0.85, 0.001, 6, 0), ...op(2, 3.5, 0.4, 0.001, 3.5, 0), ...op(3, 2.76, 0.38, 0.001, 2.6, 0), ...op(4, 5.4, 0.3, 0.001, 0.9, 0) }, filter: { mode: 'lp12', cutoff: 7000, key: 0.2 }, amp: { a: 0.002, d: 7, s: 0.22, r: 2.6 }, env2: { a: 0.7, d: 3, s: 0.6, r: 2 }, mods: [m('env2', 'levelA', 0.35), m('velocity', 'fmIndex', 0.3)], reverb: { time: 7, size: 1.4, mix: 0.4, damp: 0.25 } },
  { family: 'leads', name: 'Bowed Marble', about: 'A bow on a long string: one line at a time, sliding.', level: 0.852, play: { mode: 'legato', glide: 0.05, touch: 0.6 }, a: { wave: 'strings', morph: 0.75, level: 0.75, unison: 3, detune: 7, spread: 0.5 }, b: { wave: 'classic', morph: 0.667, level: 0.35, cents: -4 }, noise: { level: 0.02, color: 0.6 }, filter: { mode: 'lp12', cutoff: 2600, res: 0.08, env: 0.12, key: 0.5 }, amp: { a: 0.11, d: 0.4, s: 0.9, r: 0.28 }, env2: { a: 0.16, d: 0.8, s: 0.6, r: 0.3 }, lfo1: { rate: 5.6, fade: 0.55 }, mods: [m('lfo1', 'pitch', 0.08), m('lfo1', 'amp', 0.06), m('velocity', 'cutoff', 0.15), m('wheel', 'cutoff', 0.25)], reverb: { time: 3.6, mix: 0.3 } },
  { family: 'leads', name: 'Breath Flute', about: 'Nearly a pure tone, with the breath at its beginning: one line at a time.', level: 0.903, play: { mode: 'legato', glide: 0.03 }, a: { wave: 'classic', morph: 0.1, level: 0.8 }, b: { wave: 'reed', morph: 0.1, level: 0.12, oct: 1 }, noise: { level: 0.09, color: 0.75 }, filter: { mode: 'lp12', cutoff: 3200, res: 0.05, env: 0.1, key: 0.6 }, amp: { a: 0.06, d: 0.25, s: 0.88, r: 0.16 }, env2: { a: 0.004, d: 0.12, s: 0.15, r: 0.1 }, lfo1: { rate: 5, fade: 0.8 }, mods: [m('env2', 'levelNoise', 0.12), m('lfo1', 'pitch', 0.06), m('lfo1', 'amp', 0.1), m('velocity', 'levelNoise', 0.05)], delay: { sync: '1/8.', mix: 0.1 }, reverb: { time: 4, mix: 0.34 } },
];
export const RAW = NEW;
const made = new Map(NEW.map(p => [p.name, cleanPatch(p).patch]));
export const STRINGS = 'The Strings of the Hall';
/** What the bar steps through, in this order. */
export const FIRST = [STRINGS, 'Glass Organ', 'Lyre of Gold', 'Pearl Dawn', 'Bell Choir', 'Bowed Marble', 'Foundation', 'Breath Flute', 'Vestals', 'Comet', 'Ivory Tines', 'Temple Bowl', 'Felt Grand'];
const ABOUT = { [STRINGS]: 'The sound of the ring of keys. It rings by itself, like a harp.' };
/** The recipe of a sound by its name, or null for the strings (and for a name nobody knows). */
export const soundOf = name => made.get(name) || byName(name);
export const about = name => ABOUT[name] || soundOf(name)?.about || '';
/** Every other sound of the factory, by family, for whoever opens the list (drums are no sound for the keys). */
export const REST = FACTORY.filter(p => p.kind !== 'drums' && !FIRST.includes(p.name)).map(p => p.name);
/** dB: one phrase with each sound, measured on the desk's tape (the strings: -19 dB); a sound with a hard beginning gets less, so that the limiter leaves it alone. */
const DB = { 'Glass Organ': 4.5, 'Lyre of Gold': 3, 'Pearl Dawn': 6, 'Bell Choir': 2.5, 'Bowed Marble': 5, 'Foundation': 2.5, 'Breath Flute': 4, 'Vestals': 5, 'Comet': 3.5, 'Ivory Tines': 2, 'Temple Bowl': 0, 'Felt Grand': 0 };
export const loud = name => 10 ** ((DB[name] ?? 3) / 40);          // by 40 and not by 20: a recipe's level is squared in the synthesizer
