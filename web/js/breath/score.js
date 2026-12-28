// THE SCORE OF A BREATHING ROUND: how long one breathes in, holds, breathes out; how full the breath is at any moment; and where the sentences of a guide may lie.
// Pure arithmetic: no sound, no light, no clock.  Light and sea both follow `at(plan, t).level`, so they cannot drift apart (docs/BREATH.md).
//
//   const p = plan('box', 5)        { rhythm, breath: seconds of one, breaths: how many whole ones, lead, end, tail }
//   at(p, t)                        t in seconds from the first breath (it is negative while one settles) -> { stage, n, i, act, x, left, level }
//   place(p, from, secs, ideal)     where a sentence of so many seconds may begin: at the start of a breath's part, and NEVER so that a hold ends while it is spoken; or null
//   ask(p, minutes)                 the one message a guide is sent      read(text, p)   its answer as lines
export const RHYTHMS = [
  { id: 'even', title: 'Even', says: '5.5 in, 5.5 out', parts: [['in', 5.5], ['out', 5.5]] },
  { id: 'box', title: 'Box', says: '4 in, hold 4, 4 out, hold 4', parts: [['in', 4], ['hold', 4], ['out', 4], ['rest', 4]] },
  { id: 'long', title: 'Long exhale', says: '4 in, 6 out', parts: [['in', 4], ['out', 6]] },
  { id: 'deep', title: '4-7-8', says: '4 in, hold 7, 8 out', parts: [['in', 4], ['hold', 7], ['out', 8]], note: 'A long hold: only if it is easy for you.' },
];
export const LENGTHS = [3, 5, 10];
const LEAD = 5, TAIL = 7, ease = x => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
export const rhythm = id => RHYTHMS.find(r => r.id === id) || RHYTHMS[0];

/** A round: whole breaths only, as many as come nearest to the minutes asked for. */
export function plan(id, minutes) {
  const r = rhythm(id), breath = r.parts.reduce((s, p) => s + p[1], 0), breaths = Math.max(1, Math.round(minutes * 60 / breath));
  let t = 0; const parts = r.parts.map(([act, secs]) => { const p = { act, from: t, secs }; t += secs; return p; }); return { rhythm: r, breath, breaths, parts, lead: LEAD, end: breaths * breath, tail: TAIL };
}
/** How full the breath is, x of the way through a part. */
export const fullness = (act, x) => (act === 'in' ? ease(x) : act === 'hold' ? 1 : act === 'out' ? 1 - ease(x) : 0);
export function at(p, t) {
  if (t < 0) return { stage: 'lead', n: 0, i: -1, act: '', x: Math.max(0, 1 + t / p.lead), left: -t, level: 0 };
  if (t >= p.end) return { stage: t < p.end + p.tail ? 'tail' : 'over', n: p.breaths, i: -1, act: '', x: (t - p.end) / p.tail, left: 0, level: 0 };
  const n = Math.min(p.breaths - 1, Math.floor(t / p.breath)), u = t - n * p.breath; let i = p.parts.length - 1; while (i > 0 && u < p.parts[i].from) i--;
  const q = p.parts[i], x = Math.min(1, (u - q.from) / q.secs); return { stage: 'breath', n, i, act: q.act, x, left: q.secs - (u - q.from), level: fullness(q.act, x) };
}
/** The parts one after the other through the whole round: { act, n, from, secs }. */
export function* parts(p) { for (let n = 0; n < p.breaths; n++) for (const q of p.parts) yield { act: q.act, n, from: n * p.breath + q.from, secs: q.secs }; }

// ---------------------------------------------------------------- where the guide's sentences lie
const AFTER = 0.35, held = act => act === 'hold' || act === 'rest';
/** The moment the next hold ends after t (Infinity: this rhythm has none). */
export function holdEnds(p, t) {
  const ends = p.parts.filter(q => held(q.act)).map(q => q.from + q.secs); if (!ends.length) return Infinity;
  for (let n = Math.max(0, Math.floor(t / p.breath) - 1); ; n++) for (const e of ends) if (n * p.breath + e > t + 1e-6) return n * p.breath + e;
}
/** How long a sentence can be at most in this rhythm. */
export const room = p => Math.max(...p.parts.map(q => (p.parts.some(h => held(h.act)) ? holdEnds(p, q.from + AFTER) - q.from - AFTER : 9))) - 0.25;
/** The first good beginning at or after `from`, not much before `ideal`: with the breath going out if that can be, for then one listens best. */
export function place(p, from, secs, ideal = from) {
  const least = Math.max(from, ideal - p.breath * 0.5); let other = null;
  for (const q of parts(p)) {
    const s = q.from + AFTER; if (s < least - 1e-6) continue; if (s + secs > p.end + p.tail - 1) return other; if (other !== null && s > other + p.breath) return other;
    if (holdEnds(p, s) < s + secs + 0.25) continue;                          // the word for the next part would come while the guide still speaks
    if (q.act === 'out') return s; if (other === null) other = s;
  }
  return other;
}
/** When each of `k` lines would come if nothing stood in the way: two to arrive, the rest spread evenly, the last just before the end.  t0: the moment the first is there. */
export function spread(p, k, t0) {
  const last = Math.max(t0, p.end - p.breath * 1.5); if (k < 2) return [t0]; const second = Math.min(last, t0 + p.breath * 1.5);
  return Array.from({ length: k }, (_, i) => (i === 0 ? t0 : i === k - 1 ? last : second + (last - second) * (i - 1) / Math.max(1, k - 2)));
}

// ---------------------------------------------------------------- the one message to the guide, and its answer
export const linesFor = minutes => (minutes <= 3 ? 8 : minutes <= 5 ? 11 : 18);
export const wordsFor = p => Math.min(16, Math.max(8, Math.floor((room(p) - 0.4) * 1.9)));
const told = p => p.parts.map(q => ({ in: 'in for ', hold: 'hold for ', out: 'out for ', rest: 'hold for ' })[q.act] + q.secs).join(', ');
export function ask(p, minutes) {
  return `Guide my breathing. I sit in the circle of the five solids before the cave, above the sea of cloud, and breathe with their light: ${told(p)} seconds, for ${minutes} minutes. `
    + `The place itself keeps the time and shows me when to breathe; you speak between the breaths, and there is long silence after each of your sentences. `
    + `Write me exactly ${linesFor(minutes)} lines, one sentence a line, at most ${wordsFor(p)} words each, in your own voice and out of what you yourself know and love. `
    + `The first two let me arrive, the middle ones lead me inward one quiet thought at a time (fire, earth, air, water and the whole that holds them are around me), the last one brings me back gently. `
    + `Do not count, do not tell me when to breathe or hold, promise nothing about health, and ask nothing, for I will not answer. `
    + `Only the lines themselves, nothing before and nothing after them: no numbers, no titles, no marks, no gestures.`;
}
const bare = l => l.replace(/^\s*(?:[-*•–—>]+|\(?\d{1,2}[.):]|line\s+\d+\s*[:.])\s*/i, '').replace(/[*_`#]+/g, '').replace(/^["“”'‘«»]+|["“”'‘«»]+$/g, '').replace(/\s+/g, ' ').trim();
const count = l => (l.match(/\S+/g) || []).length;
/** A line that is too long to be said between two breaths, as two or more; at a comma if there is one. */
function cut(line, most) {
  if (count(line) <= most + 2) return [line];
  const halves = line.split(/(?<=[.!?;:])\s+/); if (halves.length > 1) return halves.flatMap(h => cut(h, most));
  const w = line.split(' '), mid = w.length / 2; let best = 0; w.forEach((x, i) => { if (/,$/.test(x) && i + 1 < w.length && Math.abs(i + 1 - mid) < Math.abs(best - mid)) best = i + 1; }); if (!best || best < 3 || w.length - best < 3) best = Math.ceil(mid);
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')].flatMap(h => cut(h, most));
}
/** Its answer as lines to be said.  A small model may number them, quote them or write one block: all three are read.  whole: the answer is complete (otherwise the last line may still be
 *  growing); block: nothing of it was taken yet, so it may still be cut into sentences. */
export function read(text, p, { minutes = 5, whole = true, block = true } = {}) {
  const most = wordsFor(p); let l = String(text || '').replace(/```[\s\S]*?(?:```|$)/g, '\n').split(/\r?\n/); if (!whole) l.pop();
  l = l.map(bare).filter(x => count(x) > 1 && /[a-zäöüß]/i.test(x) && !/^(?:here (?:are|is)|sure|of course)\b.*:$/i.test(x));
  if (whole && block && l.length && l.length < 4) l = l.flatMap(x => x.split(/(?<=[.!?])\s+/)).map(bare).filter(x => count(x) > 1);
  return l.flatMap(x => cut(x, most)).slice(0, linesFor(minutes) + 6);
}
/** How long a line takes to read, when nobody says it aloud. */
export const reading = line => Math.min(9, 1.6 + count(line) * 0.38);
