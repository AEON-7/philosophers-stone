// RECORDING AT THE CONSOLE: what was heard, sample for sample (the desk's tape), and what was played, as notes on the same clock (frames of the desk's context).  Made only when he asks, kept in his browser
// (the shelf of recorder.js), sent nowhere.
//
//   const t = createTaker({ desk, sounds, bpm, beat })     beat(): { frame, beat, bpm } of the running drums, or null
//   t.start({ countIn: 4, click })   four clicks, then it runs; with drums running it begins on their next bar line      t.stop() -> take, when the last sound has died away (at most TAIL s)      t.cancel()
//   t.note(frame, on, n, v, part, row)  whoever plays tells it every note      t.state  'idle' | 'count' | 'on' | 'tail'      t.seconds
import { toShorts, toWav, findKey, noteName, TAKE_SPEC } from './recorder.js';
import { rng } from './tables.js';
import { RATE } from './desk.js';
export const MOST = 600, TAIL = 7, LATE = 0.09;
const r4 = v => Math.round(v * 10000) / 10000;

/** On and off, in frames, to notes in seconds from `from`.  What was struck a breath before the first beat belongs to it. */
export function pair(events, from, to) {
  const open = new Map(), out = [], end = (k, f) => { const o = open.get(k); if (!o) return; open.delete(k); o.dur = Math.max(0.02, (Math.min(f, to) - from) / RATE - o.at); out.push(o); };
  for (const [f, on, n, v, part, row] of events) {
    const k = part + n; if (!on) { end(k, f); continue; } end(k, f); if (f < from - LATE * RATE || f >= to) continue;
    const o = { at: Math.max(0, (f - from) / RATE), dur: 0, note: n, vel: v, part, row }; if (part === 'drums') { o.dur = 0.1; out.push(o); } else open.set(k, o);
  }
  for (const k of [...open.keys()]) end(k, to); return out.map(o => ({ ...o, at: r4(o.at), dur: r4(o.dur), vel: Math.round(o.vel * 1000) / 1000 })).sort((a, b) => a.at - b.at || a.note - b.note);
}
export function createTaker({ desk, sounds = () => [], bpm = () => 90, beat = () => null, onChange = () => {} }) {
  let state = 'idle', from = 0, l = [], r = [], got = 0, ev = [], dither = null, pending = null, bars = null, quiet = 0, tailAt = 0, notesTo = 0, done = null, ticks = 0, clicking = false, names = new Set();
  const say = s => { if (s !== state) { state = s; onChange(state); } };
  desk.on('tape', m => { if (state === 'idle') return; l.push(toShorts(m.l, dither)); r.push(toShorts(m.r, dither)); got += m.l.length; });
  desk.on('level', m => { quiet = m.peak < 0.0012 ? quiet + 1 : 0; });
  desk.on('end', () => { if (!done) return; const f = done; done = null; f(finish()); });
  function finish() {
    const n = got; say('idle'); if (n < RATE * 0.3) return null;
    // the last 0.4 s go down to nothing, whatever still rang
    const k = Math.min(n, Math.round(RATE * 0.4)); let at = n; for (let b = l.length - 1; b >= 0 && at > n - k; b--) { const L = l[b], R = r[b]; for (let i = L.length - 1; i >= 0 && at > n - k; i--) { at--; const g = (n - at) / k, s = g * g * (3 - 2 * g); L[i] = Math.round(L[i] * s); R[i] = Math.round(R[i] * s); } }
    const notes = pair(ev, from, notesTo), key = findKey(notes), take = { spec: TAKE_SPEC, id: 'tk-' + Date.now().toString(36), title: '', made: new Date().toISOString(), rate: RATE, seconds: Math.round(n / RATE * 1000) / 1000, bpm: bars.bpm, key, sounds: [...names], notes, wav: toWav(l, r, RATE), performance: { spec: 'philosophers-stone/performance@1', bars } };
    const first = notes.find(o => o.part !== 'drums'); take.title = key && first ? `In ${key.name}, from ${noteName(first.note)}` : 'A take'; l = []; r = []; ev = []; return take;
  }
  const api = {
    get state() { return state; }, get seconds() { return state === 'on' || state === 'tail' ? Math.max(0, (desk.frame - from) / RATE) : 0; }, get beats() { return state === 'count' ? Math.min(4, Math.ceil((from - desk.frame) / RATE * bars.bpm / 60)) : 0; }, MOST,
    start({ countIn = 4, click = false } = {}) {
      if (state !== 'idle' || !desk.running) return false; const b = beat(), ac = desk.context, now = ac.currentTime; l = []; r = []; got = 0; ev = []; dither = rng(1); names = new Set(sounds()); clicking = !!click;
      if (b) { const next = Math.ceil((b.beat + 1) / 4) * 4; from = Math.round(b.frame + (next - b.beat) * 60 / b.bpm * RATE); bars = { bpm: b.bpm, first: 0, beats: 4, sure: true }; }
      else { const step = 60 / bpm(), t0 = now + 0.15; from = Math.round((t0 + countIn * step) * RATE); bars = { bpm: bpm(), first: 0, beats: 4, sure: !!click }; for (let i = 0; i < countIn; i++) desk.tick(t0 + i * step, i % 4 === 0); ticks = 0; }
      desk.tape(true, from); say('count'); return true;
    },
    note(frame, on, n, v, part = 'keys', row = null) { if (state === 'count' || state === 'on') ev.push([frame, on, n, v, part, row]); else if (state === 'tail' && on) tailAt = 0; if (on && state !== 'idle') for (const s of sounds()) names.add(s); },
    update() {
      if (state === 'count' && desk.frame >= from) say('on'); if (state === 'on' && api.seconds > MOST) { api.stop(); return; }
      if (clicking && state === 'on') { const step = 60 / bars.bpm; while (from / RATE + ticks * step < desk.context.currentTime + 0.25) { const t = from / RATE + ticks * step; if (t > desk.context.currentTime) desk.tick(t, ticks % 4 === 0); ticks++; } }
      if (state === 'tail' && (quiet > 12 || desk.frame > tailAt)) { state = 'closing'; desk.tape(false); }
    },
    stop() { if (state === 'count') { api.cancel(); return Promise.resolve(null); } if (state !== 'on') return done ? pending : Promise.resolve(null); notesTo = desk.frame; tailAt = desk.frame + TAIL * RATE; quiet = 0; return (pending = new Promise(res => { done = res; say('tail'); })); },
    cancel() { if (state === 'idle') return; const f = done; done = null; desk.tape(false); l = []; r = []; ev = []; say('idle'); f?.(null); },
  };
  return api;
}
