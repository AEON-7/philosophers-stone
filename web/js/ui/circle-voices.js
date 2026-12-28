// The order of the voices in a talk of several (docs/CIRCLE.md): one line after the other, each in its speaker's own voice, and never two at once.
//
//   const V = createVoices({ fetch, headers, on: { begin(line), over(line), error(d, line) }, gap, clock })
//   V.line(n, who, { aloud, letters })   the next line begins to arrive      V.word(n, say)   more of its words, as they are to be spoken      V.end(n)   it is whole
//   V.tick() -> { line, level, sound }   once a frame: whose line is being heard, how loud
//   V.after()   -> { n, letters } | null   he begins to write: the sentence that sounds is spoken to its end, and nothing after it         V.cut()  the same, at once (he speaks himself)
//   V.heard     the same for this moment, changing nothing             V.busy   is anything still to be heard?             V.unlock()  inside a press of his
//
// Two players on one sound card take turns: while one still plays what it has, the other may already fetch the next voice, and it is laid behind the first, a breath later.  The players are
// the talk's own (lib/voiceplayer.js), each persona's road is its own (voice/net.js).  Without a voice (`aloud` false, or it cannot be had) a line lasts as long as somebody needs to read it.
import { SpeakProvider } from '../lib/voiceplayer.js';
import { createSpeech } from '../lib/talk-math.js';
import { readingTime } from './circle-words.js';

/** A player that knows which sentence sounds, and can end after it.  `letters`: how far into what was given each sentence reaches. */
export function follow(vf) {
  const say0 = vf.say.bind(vf), play0 = vf.playSentence.bind(vf), lay0 = vf.schedule.bind(vf);
  let marks = [], ends = [], given = 0, at = -1;
  vf.say = (s) => { if (!s) return; given += s.length + 1; ends.push(given); return say0(s); };
  vf.playSentence = (text, g) => { if (g === vf.gen) at++; return play0(text, g); };
  vf.schedule = (f32, sr, g, live) => {
    const had = new Set(vf.sources), was = vf.nextT; lay0(f32, sr, g, live); if (vf.nextT === was) return;
    for (const src of vf.sources) if (!had.has(src)) marks.push({ i: at, from: vf.nextT - f32.length / sr, to: vf.nextT, src });
  };
  const now = () => (vf.ctx ? vf.ctx.currentTime : 0);
  /** The sentence that sounds, or the last one that did; -1: none yet. */
  const sounding = () => { let i = -1; const t = now(); for (const m of marks) if (m.from <= t) i = m.i; return i; };
  return {
    fresh() { marks = []; ends = []; given = 0; at = -1; },
    get first() { return marks.length ? marks[0].from : null; }, sounding, letters: () => { const i = sounding(); return i < 0 ? 0 : ends[i] || 0; },
    /** Nothing more is spoken after the sentence that sounds. */
    last() {
      const i = sounding(); vf.queue = []; vf.hushed = true; if (at > i) for (const c of vf.ctrls) { try { c.abort(); } catch (e) { /* over */ } }
      let to = 0; for (const m of marks) if (m.i <= i) to = Math.max(to, m.to); else { try { m.src.stop(); } catch (e) { /* not begun */ } vf.sources.delete(m.src); } marks = marks.filter(m => m.i <= i); vf.nextT = Math.min(vf.nextT, to || 0);
    },
  };
}

export function createVoices({ fetch, headers, on = {}, gap = 0.45, clock = () => performance.now() / 1000, Player = SpeakProvider } = {}) {
  let lines = [], current = null; const heardError = (d) => { const l = current; try { on.error?.(d, l); } catch (e) { /* the page's own */ } };
  const make = () => { const vf = new Player({ fetch, headers }), f = follow(vf); vf.on('error', d => { if (d && d.status !== undefined) heardError(d); }); return { vf, f, line: null }; };
  const players = [];
  function player(i) {
    if (players[i]) return players[i]; const p = players[i] = make(), a = players[0];
    if (i && a.vf.ctx) { const c = p.vf.ctx = a.vf.ctx; p.vf.gain = c.createGain(); p.vf.analyser = c.createAnalyser(); p.vf.analyser.fftSize = 1024; p.vf.analyser.smoothingTimeConstant = 0.35; p.vf.gain.connect(p.vf.analyser); p.vf.analyser.connect(c.destination); p.vf.td = new Uint8Array(1024); p.vf.fd = new Uint8Array(p.vf.analyser.frequencyBinCount); }
    return p;
  }
  const free = () => { player(0); for (const i of [0, 1]) if (i === 0 || players[0].vf.ctx) { const p = player(i); if (!p.line) return p; } return null; };
  const fail = (l) => l.p && l.p.vf.failed;
  /** Give a line its player: what has come of it so far is spoken, the rest as it comes. `after`: laid behind the sound that is still to be heard. */
  function give(l, after = 0) {
    const p = free(); if (!p) return false; l.p = p; p.line = l; p.f.fresh(); p.vf.stopAudio(); p.vf.setEnabled(true); p.vf.begin({ persona: l.who }); if (after) p.vf.nextT = after; l.words = createSpeech();
    const s = l.said; l.said = ''; say(l, s); if (l.whole) close(l); return true;
  }
  function say(l, s) { l.said += s; if (l.p) { const w = l.words.push(s); if (w) l.p.vf.text(w); } }
  function close(l) { if (l.p && !l.closed) { l.closed = true; const w = l.words.end(); if (w) l.p.vf.text(w); l.p.vf.end(); } }
  function drop(l) { if (l.p) { l.p.vf.cancel(); l.p.line = null; l.p = null; } }
  const done = (l) => (l.aloud && l.p && !fail(l) ? l.whole && !l.p.vf.busy : l.whole && clock() - l.t0 >= (l.short ? 0.2 : readingTime(l.said.length)));
  function start(l) { current = l; l.t0 = clock(); if (l.aloud && !l.p && !give(l)) l.aloud = false; try { on.begin?.(l); } catch (e) { console.error(e); } }
  function finish(l) { if (l.p) { l.p.line = null; l.p = null; } lines = lines.filter(x => x !== l); current = null; try { on.over?.(l); } catch (e) { console.error(e); } }
  const point = () => { const l = current; if (!l) return null; if (!l.aloud || !l.p || fail(l)) return { n: l.n }; return { n: l.n, letters: l.whole && !l.p.vf.busy ? l.said.length : l.p.f.letters() }; };
  const V = {
    unlock() { return player(0).vf.unlock(); }, get unlocked() { return !!(players[0] && players[0].vf.unlocked); },
    line(n, who, { aloud = true } = {}) { lines.push({ n, who, aloud, said: '', whole: false, closed: false, p: null, t0: 0 }); },
    word(n, s) { const l = lines.find(x => x.n === n); if (l && s) say(l, s); },
    /** `nothing`: he passed, or nothing of it is left: it is over without a pause. */
    end(n, { nothing = false } = {}) { const l = lines.find(x => x.n === n); if (!l) return; l.whole = true; if (nothing || !l.said.trim()) l.short = true; close(l); },
    /** It was never said after all (nobody was reached, or he passed). */
    forget(n) { const l = lines.find(x => x.n === n); if (!l) return; drop(l); lines = lines.filter(x => x !== l); if (current === l) current = null; },
    tick() {
      if (current && done(current)) finish(current);
      if (!current && lines.length && (lines[0].said.trim() || lines[0].whole)) start(lines[0]);
      const l = current, next = l && lines[lines.indexOf(l) + 1];
      // all that is still to be heard of this one lies ready: the next voice may be fetched now, and begins a breath after it
      if (l && l.whole && l.aloud && l.p && !fail(l) && !l.p.vf.pumping && !l.p.vf.queue.length && next && next.aloud && !next.p && next.said.trim() && l.p.vf.ctx) give(next, Math.max(l.p.vf.nextT, l.p.vf.ctx.currentTime) + gap);
      if (!l) return { line: null, level: 0, sound: false, read: false }; const s = l.p ? l.p.vf.sample() : null, sound = !!(l.p && l.p.vf.playing && s && l.p.f.sounding() >= 0);
      return { line: l, level: sound ? s.rms : 0, sound, read: !l.short && !(l.aloud && l.p && !fail(l)) };            // (read: nobody lends it a voice; it lasts as long as he needs to read it)
    },
    get heard() { return point(); }, get sounding() { return !!(current && current.p && current.p.vf.playing); }, get current() { return current; }, get busy() { return !!current || lines.length > 0; }, get waiting() { return lines.filter(l => l !== current).map(l => l.n); },
    after() { const h = point(), l = current; for (const x of [...lines]) if (x !== l) { drop(x); lines = lines.filter(y => y !== x); } if (l) { if (l.p && !fail(l)) { l.p.f.last(); l.closed = l.whole = true; if (!l.p.vf.playing) { drop(l); l.short = true; } } else { l.whole = l.short = true; } } return h; },
    cut() { const h = point(); for (const x of lines) drop(x); const l = current; lines = []; current = null; if (l) { try { on.over?.(l, true); } catch (e) { console.error(e); } } return h; },
    /** The voice is switched off in the middle of a line: the rest of it is read. */
    mute() { for (const l of lines) { if (l.p) drop(l); l.aloud = false; if (l === current) l.t0 = clock(); } },
    dispose() { V.cut(); const c = players[0] && players[0].vf.ctx; try { c?.close?.(); } catch (e) { /* closed */ } players.length = 0; },
    /** For the tests. */
    _players: players,
  };
  return V;
}
