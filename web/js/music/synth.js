// The instrument's core: everything that sounds, and the one clock it all runs on.  It lives in the audio thread
// (worklet.js) and is a plain class, so node and an offline page can run the very same code sample for sample.
//
//   const s = new Synth(sampleRate, { voices: 24 });  s.handle(message);  s.process(L, R)      // any length
//
// Four PARTS, each with its own patch, voices and effects:  keys (who plays), loop (the looper), seq and drums (the
// step sequencer).  They share one pool of voices.  When it is full, the voice that matters least fades out over 6 ms
// in its own place while the new one starts in a spare place: nothing is ever cut.
//
// THE CLOCK is the count of samples.  Nothing here asks the page what time it is, so a slow frame in the 3D world moves
// no note.  Things happen on blocks of 16 samples (a third of a millisecond).
//
// Messages in (all checked here; a wrong one is ignored):
//   {t:'on'|'off', part?, n, v?}  {t:'bend'|'wheel'|'pressure', v}  {t:'patch', part, patch}  {t:'set', part, path, v}
//   {t:'release'} let every held note go     {t:'panic'} silence within 30 ms, echoes too     {t:'beat'} the page is alive
//   {t:'tempo', bpm, swing}  {t:'play', on}  {t:'pattern', pattern}  {t:'arp', …}  {t:'click', on}  {t:'quality', voices, unison}
//   {t:'loop', do:'record'|'stop'|'play'|'undo'|'clear', bars?, countIn?, snap?}  {t:'take', on}  {t:'mix', part, gain}  {t:'reset'}
//   {t:'replay', events: [[seconds, part, 1|0, note, velocity], …]}   play a list of notes back; an empty list stops it
// Messages out through onmessage(msg): 'fired' (a note began or ended), 'state', 'loop', 'notes' (a take's events), 'replayed'.
import { buildTables, limitFor } from './tables.js';
import { cleanPatch, cleanValue, PARAMS, getPath, setPath, SYNC_BEATS } from './patch.js';
import { BLOCK, Voice, Drum, compile, EASED } from './voice.js';
import { Chain, Limiter, Level, CEILING } from './effects.js';

export { BLOCK, CEILING };
export const PARTS = ['keys', 'loop', 'seq', 'drums'];
export const ARP_MODES = ['up', 'down', 'updown', 'random', 'played', 'chord'];
export const ARP_RATES = { '1/4': 1, '1/8': 2, '1/8t': 3, '1/16': 4, '1/16t': 6, '1/32': 8 };
export const MAX_STEPS = 64, MAX_ROWS = 24;
const IDLE = new Float32Array(4096);
const SPARE = 8, HEADROOM = 0.9, DEADMAN = 4;                           // seconds without a word from the page
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const isNote = n => Number.isInteger(n) && n >= 0 && n <= 127;
const fin = (v, d) => typeof v === 'number' && Number.isFinite(v) ? v : d;

export function cleanPattern(p) {
  const steps = clamp(Math.round(fin(p?.steps, 16)), 1, MAX_STEPS), out = { steps, tracks: [] };
  for (const t of Array.isArray(p?.tracks) ? p.tracks.slice(0, 2) : []) {
    if (!t || !['seq', 'drums'].includes(t.part)) continue;
    const rows = (Array.isArray(t.rows) ? t.rows : []).slice(0, MAX_ROWS).filter(r => r && isNote(r.note)).map(r => ({ note: r.note, on: Array.from({ length: steps }, (_, i) => clamp(fin(r.on?.[i], 0), 0, 1)) }));
    out.tracks.push({ part: t.part, gate: clamp(fin(t.gate, 0.9), 0.05, 8), rows });
  }
  return out;
}

class Part {
  constructor(name, fs, limit) {
    this.name = name; this.fs = fs; this.open = limit; this.limit = limit; this.gain = 1; this.level = 0; this.eased = new Float64Array(EASED.length); this.freePhase = new Float64Array(2);
    this.L = new Float32Array(BLOCK); this.R = new Float32Array(BLOCK); this.chain = new Chain(fs); this.zero();
  }
  zero() { this.wheel = 0; this.pressure = 0; this.bend = 0; this.bendNow = 0; this.wheelTo = 0; this.pressTo = 0; this.stack = []; this.count = 0; this.fade = 1; this.next = null; this.wait = []; this.freePhase.fill(0); }
  use(patch, tables, snap) {
    this.patch = patch; let h = 2166136261; for (const ch of patch.name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); this.seed = h >>> 0;
    this.sync(tables); if (snap) { this.eased.set(this.want); this.level = patch.level * patch.level; }
  }
  /** Work the numbers out again after a knob has moved. */
  sync(tables) {
    this.limit = this.patch.drive.amount > 0 ? Math.min(20000, this.fs * 0.415) : this.open;   // what lies above 20 kHz is harmless until drive mixes it back down: a driven sound goes in without it
    this.c = compile(this.patch, this.fs, tables); this.want = Float64Array.from(EASED, (path, i) => i === 8 ? Math.log2(getPath(this.patch, path)) : getPath(this.patch, path)); this.echo = SYNC_BEATS[this.patch.delay.sync];
  }
  ease() {
    const e = this.eased, w = this.want;
    for (let i = 0; i < e.length; i++) { const d = w[i] - e[i]; if (d !== 0) e[i] = Math.abs(d) < 1e-6 ? w[i] : e[i] + d * 0.022; }
    this.bendNow += (this.bend - this.bendNow) * 0.12; this.wheel += (this.wheelTo - this.wheel) * 0.03; this.pressure += (this.pressTo - this.pressure) * 0.03;
  }
}

export class Synth {
  constructor(fs, { voices = 24, onmessage = null } = {}) {
    this.fs = fs; this.tables = buildTables(fs); this.onmessage = onmessage || (() => {});
    this.max = voices; this.uni = 7;
    this.voices = Array.from({ length: 24 + SPARE }, () => new Voice(fs)); this.drums = Array.from({ length: 16 + SPARE }, () => new Drum(fs));
    this.limiter = new Limiter(fs); this.outL = new Float32Array(BLOCK); this.outR = new Float32Array(BLOCK); this.at = BLOCK;
    const limit = limitFor(fs); this.parts = PARTS.map(n => new Part(n, fs, limit)); this.by = Object.fromEntries(this.parts.map(p => [p.name, p]));
    const blank = cleanPatch({}).patch; for (const p of this.parts) p.use(blank, this.tables, true);
    this.reset();
  }
  /** Back to the first sample: the same patches and messages then give the same sound again. */
  reset() {
    this.frame = 0; this.serial = 0; this.pending = []; for (const v of this.voices) v.on = false; for (const d of this.drums) d.on = false;
    for (const p of this.parts) { const patch = p.next || p.patch; p.zero(); p.chain.reset(); p.use(patch, this.tables, true); }
    this.limiter = new Limiter(this.fs); this.flat = new Level(this.fs); this.at = BLOCK; this.hush = 0;
    this.bpm ??= 96; this.swing ??= 0; this.playing = false; this.beat0 = 0; this.frame0 = 0; this.clicking ??= false;
    this.pattern ??= cleanPattern({}); this.nextStep = 0; this.ends = [];
    this.arp ??= { on: false, mode: 'up', rate: '1/16', octaves: 1, gate: 0.6 }; this.arpHeld = []; this.arpNext = 0; this.arpCount = 0; this.arpRun = false; this.arpEnds = [];
    this.loop = { state: 'empty', beats: 0, layers: [], from: 0, pass: null, on: new Map(), playing: new Set(), ptr: [], was: 0, snap: 0 };
    this.clickNext = 0; this.clickT = -1; this.taking = null; this.again = null; this.lastWord = 0; this.watch = false;
  }

  // ------------------------------------------------------------------------------------------------ messages
  handle(m) {
    if (!m || typeof m !== 'object') return;
    const part = typeof m.part === 'string' && Object.hasOwn(this.by, m.part) ? this.by[m.part] : this.by.keys; this.lastWord = this.frame;
    switch (m.t) {
      case 'on': if (isNote(m.n)) { const v = clamp(fin(m.v, 0.8), 0.01, 1); if (part.name === 'keys') this.watch = !!m.watch || this.watch; part.name === 'keys' && this.arp.on ? this.arpOn(m.n, v) : this.noteOn(part, m.n, v); } break;
      case 'off': if (isNote(m.n)) { if (part.name === 'keys') this.arpOff(m.n); this.noteOff(part, m.n); } break;
      case 'bend': part.bend = clamp(fin(m.v, 0), -1, 1); break;
      case 'wheel': part.wheelTo = clamp(fin(m.v, 0), 0, 1); break;
      case 'pressure': part.pressTo = clamp(fin(m.v, 0), 0, 1); break;
      case 'patch': this.setPatch(part, m.patch); break;
      case 'set': this.setParam(part, m.path, m.v); break;
      case 'mix': part.gain = clamp(fin(m.gain, 1), 0, 1.5); break;
      case 'release': this.releaseAll(); break;
      case 'panic': this.releaseAll(); this.stop(); if (!this.hush) this.hush = 1; break;
      case 'tempo': this.anchor(); this.bpm = clamp(fin(m.bpm, this.bpm), 30, 260); this.swing = clamp(fin(m.swing, this.swing), 0, 0.7); break;
      case 'play': m.on ? this.play() : this.stop(); break;
      case 'pattern': this.pattern = cleanPattern(m.pattern); break;
      case 'click': this.clicking = !!m.on; break;
      case 'arp': this.setArp(m); break;
      case 'loop': this.loopDo(m); break;
      case 'take': this.take(!!m.on); break;
      case 'quality': this.max = clamp(Math.round(fin(m.voices, 24)), 8, 24); this.uni = clamp(Math.round(fin(m.unison, 7)), 1, 7); for (const p of this.parts) this.setPatch(p, p.next || p.patch); break;
      case 'replay': {
        this.replayEnd(); const q = (Array.isArray(m.events) ? m.events.slice(0, 20000) : []).filter(e => Array.isArray(e) && fin(e[0], -1) >= 0 && PARTS.includes(e[1]) && isNote(e[3])).map(e => [e[0] * this.fs, e[1], !!e[2], e[3], clamp(fin(e[4], 0.8), 0.01, 1)]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
        if (q.length) this.again = { q, i: 0, from: this.frame, down: new Set() }; break;
      }
      case 'reset': this.reset(); break;
    }
  }
  setPatch(part, raw) {
    const patch = cleanPatch(raw).patch; if (this.uni < 7) for (const o of ['a', 'b']) patch[o].unison = Math.min(patch[o].unison, this.uni);
    const busy = !part.chain.idle || this.voices.some(v => v.on && v.part === part) || this.drums.some(d => d.on && d.part === part);
    if (!busy) { part.next = null; part.chain.reset(); part.use(patch, this.tables, true); return; }
    part.next = patch;                                                 // the old sound leaves over 20 ms, then the new one is in
  }
  setParam(part, path, v) {
    if (typeof path !== 'string' || !Object.hasOwn(PARAMS, path)) return;
    const p = part.next || part.patch; setPath(p, path, cleanValue(PARAMS[path], v));
    if (part.next) return;
    part.sync(this.tables);
  }

  // ------------------------------------------------------------------------------------------------ notes
  noteOn(part, n, v) {
    if (part.next) { part.wait.push([n, v]); return; }
    this.log(part, 1, n, v);
    if (part.patch.kind === 'drums') return this.hit(part, n, v);
    if (part.c.poly) { for (const w of this.voices) if (w.on && w.part === part && w.note === n && w.held) w.release(); this.start(part, n, v); return; }
    part.stack = part.stack.filter(s => s.n !== n); part.stack.push({ n, v });
    const cur = this.voices.find(w => w.on && w.part === part && !w.leaving && w.mono);
    if (cur && cur.held) { cur.move(n, v, !part.c.legato); return; }
    const from = part.c.glide && part.last !== undefined ? part.last : undefined;
    if (cur) cur.leave();
    this.start(part, n, v, from); part.last = n;
  }
  noteOff(part, n) {
    for (let i = 0; i < part.wait.length; i++) if (part.wait[i][0] === n) { part.wait.splice(i, 1); return; }
    this.log(part, 0, n, 0);
    if (part.patch.kind === 'drums') return;
    for (const q of this.pending) if (q.part === part && q.n === n) q.gone = true;
    if (!part.c.poly) {
      part.stack = part.stack.filter(s => s.n !== n); const top = part.stack[part.stack.length - 1], cur = this.voices.find(w => w.on && w.part === part && !w.leaving && w.mono && w.held);
      if (cur && cur.note === n) { if (top) cur.move(top.n, top.v, false); else cur.release(); }
      part.last = top ? top.n : n; if (!top) for (const w of this.voices) if (w.on && w.part === part) w.release();
      return;
    }
    for (const w of this.voices) if (w.on && w.part === part && w.note === n) w.release();
  }
  /** Find a place: make room by the rules, and never cut a sounding voice. */
  start(part, n, v, from) {
    let all = 0, mine = 0; for (const w of this.voices) if (w.on && !w.leaving) { all++; if (w.part === part) mine++; }
    const own = Math.min(part.c.voices, this.max);
    if (mine >= own) this.steal(this.voices, part); else if (all >= this.max) this.steal(this.voices, null);
    const free = this.voices.find(w => !w.on);
    if (!free) { this.pending.push({ part, n, v, from, gone: false }); return null; }                // at most a few milliseconds until one has faded
    free.start(part, n, v, (Math.imul(part.seed, 31) + Math.imul(++this.serial, 2654435761)) >>> 0, from); free.mono = !part.c.poly; free.born = this.serial;
    if (!this.fired) this.fired = this.frame;
    return free;
  }
  steal(pool, part) {
    let best = null, score = Infinity;
    for (const w of pool) { if (!w.on || w.leaving || (part && w.part !== part)) continue; const s = (w.held === false ? 0 : 1000) + (w.held === false ? w.level || 0 : 0) + (w.born || 0) * 1e-6; if (s < score) { score = s; best = w; } }
    if (best) best.leave();
  }
  hit(part, n, v) {
    const d = part.patch.pads?.find(p => p.note === n); if (!d) return;
    if (d.choke) for (const w of this.drums) if (w.on && w.part === part && w.d.choke === d.choke) w.leave();
    let live = 0; for (const w of this.drums) if (w.on && !w.leaving) live++;
    if (live >= 16) this.steal(this.drums, null);
    const free = this.drums.find(w => !w.on); if (!free) return;                                     // 24 drums inside 6 ms: one more is not missed
    free.start(part, d, v, (Math.imul(part.seed, 31) + Math.imul(++this.serial, 2654435761)) >>> 0); free.born = this.serial;
  }
  releaseAll() {
    this.replayEnd();
    for (const p of this.parts) { p.stack = []; p.wait = []; p.bend = 0; p.wheelTo = 0; p.pressTo = 0; }
    this.pending = []; this.watch = false; this.arpHeld = []; this.endArp();
    for (const v of this.voices) if (v.on) { if (v.held) this.log(v.part, 0, v.note, 0); v.release(); }
  }
  log(part, on, n, v) {
    const k = part.name;
    if (this.taking && this.taking.length < 20000) this.taking.push([this.frame, PARTS.indexOf(k), on, n, Math.round(v * 1000) / 1000]);
    if (k === 'keys') this.loopHear(on, n, v);
    this.onmessage({ t: 'fired', part: k, on, n, v, frame: this.frame });
  }
  take(on) {
    if (on) { this.taking = []; this.takeFrom = this.frame; for (const v of this.voices) if (v.on && v.held && !v.leaving) this.taking.push([this.frame, PARTS.indexOf(v.part.name), 1, v.note, Math.round(v.vel * 1000) / 1000]); }      // a chord already held belongs to it
    else if (this.taking) { this.onmessage({ t: 'notes', events: this.taking, from: this.takeFrom, to: this.frame, fs: this.fs, bpm: this.bpm }); this.taking = null; }
  }

  // ------------------------------------------------------------------------------------------------ the clock
  get beat() { return this.beat0 + (this.frame - this.frame0) * this.bpm / 60 / this.fs; }
  anchor(beat = this.beat) { this.beat0 = beat; this.frame0 = this.frame; }
  play() { if (this.playing) return; this.playing = true; this.anchor(0); this.nextStep = 0; this.clickNext = 0; this.arpNext = 0; if (this.loop.state === 'stopped') this.loopStart(0); }
  stop() {
    this.playing = false; for (const e of this.ends) this.noteOff(this.by[e.part], e.n); this.ends = []; this.arpNext = 0; if (this.arpRun) this.anchor(0);
    const l = this.loop; if (l.state === 'waiting' || l.state === 'record') this.loopClose(); if (l.state !== 'empty') { this.loopQuiet(); l.state = l.layers.length ? 'stopped' : 'empty'; } this.loopTell();
  }
  swung(i, per) { return i / per + ((i & 1) && (per === 4 || per === 2) ? this.swing * 0.5 / per : 0); }
  tick() {
    const run = this.playing || this.arpRun; if (!run) return;
    const end = this.beat + BLOCK * this.bpm / 60 / this.fs;
    if (this.ends.length) this.ends = this.ends.filter(e => { if (e.at < end) { this.noteOff(this.by[e.part], e.n); return false; } return true; });
    if (this.arpEnds.length) this.arpEnds = this.arpEnds.filter(e => { if (e.at < end) { this.noteOff(this.by.keys, e.n); return false; } return true; });
    if (this.playing) {
      while (this.swung(this.nextStep, 4) < end) {
        const s = this.nextStep++ % this.pattern.steps, b = this.swung(this.nextStep - 1, 4);
        if (!this.countIn) for (const t of this.pattern.tracks) for (const r of t.rows) if (r.on[s] > 0) {
          const part = this.by[t.part]; this.ends = this.ends.filter(e => { if (e.part === t.part && e.n === r.note) { this.noteOff(part, r.note); return false; } return true; });
          this.noteOn(part, r.note, r.on[s]); this.ends.push({ part: t.part, n: r.note, at: b + t.gate / 4 });
        }
      }
      while (this.clickNext < end) { if (this.clicking || this.countIn) { this.clickT = 0; this.clickHi = this.clickNext % 4 === 0; } this.clickNext++; if (this.countIn && this.clickNext > this.countIn) this.countIn = 0; }
      this.loopTick(end);
    }
    if (this.arp.on && this.arpHeld.length) { const per = ARP_RATES[this.arp.rate]; while (this.swung(this.arpNext, per) < end) this.arpStep(this.arpNext++, per); }
  }

  // ---- a take's notes, played again
  replayTick() {
    const a = this.again; while (a.i < a.q.length && a.q[a.i][0] <= this.frame - a.from) { const [, name, on, n, v] = a.q[a.i++], part = this.by[name], k = name + n; if (on) { a.down.add(k); this.noteOn(part, n, v); } else { a.down.delete(k); this.noteOff(part, n); } }
    if (a.i >= a.q.length) this.replayEnd();
  }
  replayEnd() { const a = this.again; if (!a) return; this.again = null; for (const k of a.down) { const m = /^(\D+)(\d+)$/.exec(k); this.noteOff(this.by[m[1]], +m[2]); } this.onmessage({ t: 'replayed' }); }

  // ---- arpeggiator
  setArp(m) {
    const a = this.arp, on = m.on === undefined ? a.on : !!m.on;
    if (m.mode !== undefined && ARP_MODES.includes(m.mode)) a.mode = m.mode;
    if (m.rate !== undefined && ARP_RATES[m.rate]) { a.rate = m.rate; this.arpNext = Math.ceil(this.beat * ARP_RATES[a.rate] - 1e-6); }
    a.octaves = clamp(Math.round(fin(m.octaves, a.octaves)), 1, 4); a.gate = clamp(fin(m.gate, a.gate), 0.05, 1);
    if (on !== a.on) { const held = a.on ? [] : this.voices.filter(v => v.on && v.held && v.part === this.by.keys).map(v => [v.note, v.vel]); a.on = on; if (on) for (const [n, v] of held) { this.noteOff(this.by.keys, n); this.arpOn(n, v); } else { this.arpHeld = []; this.endArp(); } }
  }
  arpOn(n, v) {
    this.arpHeld = this.arpHeld.filter(h => h.n !== n); if (this.arpHeld.length < 32) this.arpHeld.push({ n, v });
    if (!this.arpRun) { this.arpRun = true; this.arpCount = 0; if (!this.playing) { this.anchor(0); this.arpNext = 0; } else this.arpNext = Math.ceil(this.beat * ARP_RATES[this.arp.rate] - 0.25); }   // a key a little late still catches its step
  }
  arpOff(n) { if (this.arpHeld.length) { this.arpHeld = this.arpHeld.filter(h => h.n !== n); if (!this.arpHeld.length) this.endArp(); } }
  endArp() { for (const e of this.arpEnds) this.noteOff(this.by.keys, e.n); this.arpEnds = []; this.arpRun = false; }
  arpStep(i, per) {
    const a = this.arp, c = this.arpCount++; let base = a.mode === 'played' ? this.arpHeld : [...this.arpHeld].sort((x, y) => x.n - y.n); const seq = [];
    for (let o = 0; o < a.octaves; o++) for (const h of base) if (h.n + 12 * o <= 127) seq.push({ n: h.n + 12 * o, v: h.v });
    const n = seq.length; let play;
    if (a.mode === 'chord') { const o = c % a.octaves; play = base.map(h => ({ n: Math.min(127, h.n + 12 * o), v: h.v })); }
    else if (a.mode === 'random') { let h = Math.imul(c + 1, 0x45D9F3B); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); play = [seq[((h ^ (h >>> 13)) >>> 0) % n]]; }
    else if (a.mode === 'down') play = [seq[n - 1 - c % n]];
    else if (a.mode === 'updown') { const l = Math.max(1, 2 * n - 2), k = c % l; play = [seq[k < n ? k : l - k]]; }
    else play = [seq[c % n]];
    const at = this.swung(i, per) + a.gate / per * 0.98;
    for (const e of this.arpEnds) if (play.some(p => p.n === e.n)) this.noteOff(this.by.keys, e.n);
    this.arpEnds = this.arpEnds.filter(e => !play.some(p => p.n === e.n));
    for (const p of play) { this.noteOn(this.by.keys, p.n, p.v); this.arpEnds.push({ n: p.n, at }); }
  }

  // ---- looper: passes of whole bars, laid over one another
  loopDo(m) {
    const l = this.loop;
    if (m.do === 'record') {
      if (l.state === 'empty') {
        l.beats = [1, 2, 4, 8].includes(m.bars) ? m.bars * 4 : 8; l.snap = m.snap ? 0.25 : 0; l.layers = []; l.pass = []; l.over = false;
        this.by.loop.next = null; this.setPatch(this.by.loop, JSON.parse(JSON.stringify(this.by.keys.next || this.by.keys.patch))); l.gainOf = this.by.keys.gain; this.by.loop.gain = this.by.keys.gain;
        const was = this.playing; if (!was) this.play();
        l.from = was ? Math.ceil(this.beat / 4 - 1e-6) * 4 : (m.countIn === false ? 0 : 4); if (!was && l.from) this.countIn = 4; l.state = l.from > this.beat ? 'waiting' : 'record'; l.was = 0; l.ptr = [];
      } else if (l.state === 'play') { l.state = 'record'; l.over = true; l.pass = []; l.on.clear(); } else if (l.state === 'record') { this.loopClose(); l.state = 'play'; }
      else if (l.state === 'stopped') { this.play(); l.state = 'record'; l.over = true; l.pass = []; l.on.clear(); }
    } else if (m.do === 'stop' && l.state !== 'empty') { if (l.state === 'waiting' || l.state === 'record') this.loopClose(); this.loopQuiet(); l.state = l.layers.length ? 'stopped' : 'empty'; this.countIn = 0; }
    else if (m.do === 'play' && l.state === 'stopped') { if (!this.playing) this.play(); else this.loopStart(Math.ceil(this.beat / 4 - 1e-6) * 4); }
    else if (m.do === 'undo' && l.layers.length) { l.layers.pop(); this.loopQuiet(); this.loopSeek(); if (!l.layers.length && l.state !== 'record') l.state = 'empty'; }
    else if (m.do === 'clear') { this.loopQuiet(); l.layers = []; l.pass = null; l.on.clear(); l.state = 'empty'; this.countIn = 0; }
    this.loopTell();
  }
  loopStart(from) { const l = this.loop; l.from = from; l.was = 0; l.ptr = l.layers.map(() => 0); l.state = l.from > this.beat + 1e-9 ? 'cued' : 'play'; this.loopTell(); }
  loopTell() { const l = this.loop; this.onmessage({ t: 'loop', state: l.state, bars: l.beats / 4, layers: l.layers.length, notes: l.layers.reduce((s, x) => s + x.filter(e => e.on).length, 0) }); }
  loopQuiet() { const l = this.loop; for (const n of l.playing) this.noteOff(this.by.loop, n); l.playing.clear(); }
  loopPos() { const l = this.loop, b = this.beat - l.from; return ((b % l.beats) + l.beats) % l.beats; }
  loopSeek() { const l = this.loop, p = this.loopPos(); l.ptr = l.layers.map(x => { let i = 0; while (i < x.length && x[i].at < p) i++; return i; }); }
  loopHear(on, n, v) {
    const l = this.loop; if (l.state !== 'record' || !l.pass) { if (l.state === 'waiting' && on && l.from - this.beat < 0.12) { l.pass.push({ at: 0, on: 1, n, v }); l.on.set(n, 1); } return; }
    let at = this.loopPos(); if (on && l.snap) at = Math.round(at / l.snap) * l.snap; if (at >= l.beats) at = l.beats - 1e-4;
    if (on) l.on.set(n, 1); else if (!l.on.delete(n)) return;
    if (!on) { const o = l.pass.findLast(e => e.on && e.n === n); if (o && at <= o.at) at = Math.min(l.beats, o.at + 0.05); }
    if (l.pass.length < 4000) l.pass.push({ at, on, n, v });
  }
  /** A pass is over: notes still down end with it, and it becomes a layer. */
  loopClose() {
    const l = this.loop; if (!l.pass) return;
    for (const n of l.on.keys()) l.pass.push({ at: l.beats - 0.02, on: 0, n, v: 0 }); l.on.clear();
    if (l.pass.some(e => e.on)) { l.layers.push(l.pass.map((e, i) => ({ ...e, i })).sort((a, b) => a.at - b.at || a.on - b.on || a.i - b.i)); if (l.layers.length > 12) l.layers.shift(); }
    l.pass = null; this.loopSeek();
  }
  loopTick(end) {
    const l = this.loop; if (l.state === 'empty' || l.state === 'stopped') return;
    if (end <= l.from) return;
    if (l.state === 'waiting') { l.state = 'record'; this.loopTell(); } else if (l.state === 'cued') { l.state = 'play'; this.loopTell(); }
    const step = BLOCK * this.bpm / 60 / this.fs, turn = Math.floor((this.beat - l.from + 1e-9) / l.beats);
    if (turn > l.was) {                                                // round again
      l.was = turn; const rec = l.state === 'record';
      if (rec) { const down = [...l.on.keys()]; this.loopClose(); l.pass = []; if (l.layers.length === 1 && !l.over) { l.state = 'play'; l.pass = null; } else for (const n of down) l.on.delete(n); }
      l.ptr = l.layers.map(() => 0); this.loopTell();
    }
    const upto = this.loopPos() + step;
    for (let k = 0; k < l.layers.length; k++) { const x = l.layers[k]; while (l.ptr[k] < x.length && x[l.ptr[k]].at < upto) { const e = x[l.ptr[k]++]; if (e.on) { l.playing.add(e.n); this.noteOn(this.by.loop, e.n, e.v); } else { l.playing.delete(e.n); this.noteOff(this.by.loop, e.n); } } }
  }

  // ------------------------------------------------------------------------------------------------ sound
  block() {
    const L = this.outL, R = this.outR, fs = this.fs; L.fill(0); R.fill(0);
    if (this.watch && this.frame - this.lastWord > DEADMAN * fs) { this.releaseAll(); this.stop(); this.onmessage({ t: 'state', why: 'the page went quiet' }); }   // nobody is there to lift the key
    if (this.pending.length) { const q = this.pending; this.pending = []; for (const p of q) { const v = this.start(p.part, p.n, p.v, p.from); if (v && p.gone) v.release(); else if (!v) this.pending[this.pending.length - 1].gone = p.gone; } }
    if (this.again) this.replayTick();
    this.tick();
    let live = 0;
    for (const p of this.parts) { p.ease(); p.L.fill(0); p.R.fill(0); p.count = 0; p.bpm = this.bpm; for (let i = 0; i < 2; i++) { const l = p.c.lfos[i]; p.freePhase[i] += (l.beats ? this.bpm / 60 / l.beats : l.rate) * BLOCK / fs; } }
    for (const v of this.voices) if (v.on) { v.part.count++; if (v.render(v.part.L, v.part.R)) live++; }
    for (const d of this.drums) if (d.on) { d.part.count++; d.render(d.part.L, d.part.R); }
    for (const p of this.parts) {
      const ringing = p.chain.run(p.L, p.R, p.patch, p.echo ? p.echo * 60 / this.bpm : p.patch.delay.time, p.count > 0);
      const f0 = p.fade; if (p.next) p.fade = Math.max(0, f0 - BLOCK / (0.02 * fs)); else if (f0 < 1) p.fade = Math.min(1, f0 + BLOCK / (0.004 * fs));
      const g0 = p.level * f0, want = p.patch.level * p.patch.level * p.gain; p.level += (want - p.level) * 0.03; const g1 = p.level * p.fade;
      if (ringing) for (let i = 0; i < BLOCK; i++) { const g = (g0 + (g1 - g0) * (i + 1) / BLOCK) * HEADROOM; L[i] += p.L[i] * g; R[i] += p.R[i] * g; }
      if (p.next && p.fade === 0) {
        for (const v of this.voices) if (v.part === p) v.on = false; for (const d of this.drums) if (d.part === p) d.on = false;
        p.chain.reset(); p.use(p.next, this.tables, true); p.next = null; p.level *= p.gain; p.fade = 1; const w = p.wait; p.wait = []; for (const [n, v] of w) this.noteOn(p, n, v);
      }
    }
    this.flat.run(L, R);
    if (this.hush) {                                                   // panic: down over 30 ms, then every echo is emptied
      const s = BLOCK / (0.03 * fs), a = this.hush, b = Math.max(0, a - s); for (let i = 0; i < BLOCK; i++) { const g = a + (b - a) * (i + 1) / BLOCK; L[i] *= g; R[i] *= g; }
      this.hush = b; if (!b) { for (const v of this.voices) v.on = false; for (const d of this.drums) d.on = false; for (const p of this.parts) p.chain.reset(); this.flat = new Level(fs); }
    }
    this.limiter.run(L, R, 0, BLOCK); this.live = live; this.frame += BLOCK;
  }
  /** The metronome is mixed in after the limiter and after a take is copied: it is heard, never kept. */
  tock(L, R, i) { const t = this.clickT / this.fs, y = Math.sin(6.2832 * (this.clickHi ? 1760 : 1175) * t) * Math.exp(-t * 70) * 0.09 * Math.min(1, t * 2000); L[i] += y; R[i] += y; if (++this.clickT > this.fs * 0.08) this.clickT = -1; }

  /** Fill L and R. `keep(L, R)` gets the music alone (for a take), before the metronome is added; with `click` (one channel, emptied by the caller) the metronome goes there and not into the music. */
  process(L, R, keep, click = null) {
    for (let i = 0; i < L.length; i++) { if (this.at === BLOCK) { this.block(); this.at = 0; } L[i] = this.outL[this.at]; R[i] = this.outR[this.at++]; }
    if (keep) keep(L, R);
    if (this.clickT >= 0) for (let i = 0; i < L.length && this.clickT >= 0; i++) click ? this.tock(click, IDLE, i) : this.tock(L, R, i);
  }
}
