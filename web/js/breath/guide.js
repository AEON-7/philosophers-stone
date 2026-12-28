// THE GUIDE: a persona of his choice leads the round.  It is asked ONCE, on its own direct line (docs/ALIVE.md), for all the sentences of the round; the page keeps the time.  Its lines are
// taken as they arrive, each is spoken by the persona's own voice (the same route a talk uses) and handed on with its length, so that index.js can lay it into the breath.
// Nothing here can end a round: whatever fails, the circle goes on, and `told` gets one plain sentence about it.
//
//   const g = createGuide(api, name);   await g.choices() -> [{ id, name }]        those with a line of their own
//   const lead = g.lead({ id, name, plan, minutes, line(l), told(kind, text) });   lead.stop()
//     line({ text, secs, samples, rate })   samples null: nobody says it aloud, it is only read
//     told('asked' | 'words' | 'written' | 'failed' | 'done', sentence)
import { strip } from '../lib/talk-marks.js';
import { ask, read, reading } from './score.js';

const TURN = 'temple/turn@1', PATIENCE = 120000, VOICE_WAIT = 45000;
/** Why nobody guides, in one sentence; the round is not touched by it. */
export function because(e, name) {
  const why = e && e.why, s = e && e.status, on = ' The circle goes on in silence.';
  if (why === 'busy' || why === 'taken' || s === 429) return `${name} is in another talk just now.` + on;
  if (why === 'line_off' || why === 'no_line' || why === 'not_reached' || s === 502 || s === 503) return `${name} cannot be reached just now.` + on;
  if (s === 401 || s === 403 || s === 404) return `${name}’s line is not open to you here.` + on;
  if (e && e.late) return `No word has come from ${name}.` + on;
  if (e && e.empty) return `${name} answered, but with nothing that can be said here.` + on;
  return s ? `${name} could not finish.` + on : `The temple could not be reached for ${name}’s words.` + on;
}
const floats = b => { const v = new DataView(b), n = b.byteLength >> 1, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = v.getInt16(i * 2, true) / 32768; return d; };
const fault = (more) => Object.assign(new Error(Object.keys(more)[0]), more);

export function createGuide(api, called = null) {
  let known = null; const name = id => String((called && called(id)) || id).replace(/^./, c => c.toUpperCase());
  async function choices(fresh = false) {
    if (known && !fresh) return known; const m = await api.x.meta(); if (!m) return known || [];
    return (known = ((m.alive && m.alive.line) || []).map(id => ({ id, name: name(id) })).sort((a, b) => a.name.localeCompare(b.name)));
  }
  function lead({ id, name, plan, minutes, line, told, patience = PATIENCE }) {
    const cut = new AbortController(); let over = false, text = '', end = false, taken = 0, voice, queue = [], busy = false, silent = false, clock = 0, wake = () => {}, given = 0;
    const tell = (k, t = '') => { if (!over) told(k, t); }, stop = () => { over = true; clearTimeout(clock); cut.abort(); wake(); };
    const fresh = () => { const l = read(strip(text, { marks: true }), plan, { minutes, whole: end, block: !taken }); if (l.length > taken) { queue.push(...l.slice(taken)); taken = l.length; speak(); } };
    /** One line after the other, as a house with one voice does it. */
    async function speak() {
      if (busy) return; busy = true;
      while (!over && queue.length) {
        const t = queue.shift(); let got = null;
        if (voice && !silent) for (let k = 0; k < 2 && !got && !over; k++) {
          const c = new AbortController(), off = () => c.abort(), late = setTimeout(off, VOICE_WAIT); cut.signal.addEventListener('abort', off);
          try { const a = await api.speak(id, t, c.signal), s = floats(a.buffer); if (s.length > a.rate * 0.2) got = { text: t, secs: s.length / a.rate, samples: s, rate: a.rate }; }
          catch (e) { if (!over && k === 0 && (e.status === 503 || e.status === 429)) await new Promise(r => { wake = r; setTimeout(r, Math.min(6000, (e.retryAfter || 2) * 1000)); }); } finally { clearTimeout(late); cut.signal.removeEventListener('abort', off); }
        }
        if (over) break; if (!got) { if (!silent) tell('written', voice ? `${name}’s voice does not answer; the words are written here.` : `${name} has no voice yet; the words are written here.`); silent = true; got = { text: t, secs: reading(t), samples: null, rate: 0 }; }
        if (!given++) { clearTimeout(clock); tell('words'); } line(got);
      }
      busy = false; if (end && !queue.length) tell('done');
    }
    (async () => {
      tell('asked', `${name} is gathering the words.`); let late = false; clock = setTimeout(() => { late = true; cut.abort(); }, patience);
      try {
        const v = api.voicePersona(id), { session_id } = await api.chat.create(id, { signal: cut.signal }); const info = await v; voice = !!(info && info.enabled !== false && info.voice); if (over) return;
        let bad = null; await api.x.alive.send(id, { spec: TURN, session_id, text: ask(plan, minutes), plain: true }, { signal: cut.signal, onEvent(n, d) {
          if (over) return; if (n === 'delta') { text += String(d.text ?? ''); fresh(); } else if (n === 'error') bad = fault({ status: 500 }); else if (n === 'done') { if (d.outcome === 'failed' || d.outcome === 'error') bad = fault({ status: 500 }); else if (d.content && String(d.content).length > text.length) text = String(d.content); } } });
        if (over) return; end = !bad; if (bad) { if (!taken) throw bad; end = true; text = text.replace(/[^\n]*$/, ''); }      // broken off in the middle: what was whole is said
        fresh(); if (!taken) throw fault({ empty: true }); if (!busy && !queue.length) tell('done');
      } catch (e) { if (over) return; if (taken) { end = true; if (!busy && !queue.length) tell('done'); return; } clearTimeout(clock); tell('failed', because(late ? fault({ late: true }) : e, name)); over = true; }
    })();
    return { stop, get waiting() { return !given; } };
  }
  return { choices, name, lead };
}
