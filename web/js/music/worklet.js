// The audio thread's side: a thin wrapper that hands messages to the core and samples to the browser.
// Loaded with audioWorklet.addModule (allowed by the site's script-src 'self').
import { Synth, BLOCK } from './synth.js';

registerProcessor('empyrean-synth', class extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = options.processorOptions || {};
    this.s = new Synth(sampleRate, { voices: o.voices || 24, onmessage: m => { if (m.t === 'fired') m.frame += this.off; this.port.postMessage(m); } });
    this.tape = null; this.wait = 0; this.alive = true; this.off = currentFrame;      // (off: the context's frame less the core's: a note's place on the desk's tape)
    this.keep = (L, R) => this.record(L, R);
    this.port.onmessage = e => {
      const m = e.data;
      if (m && m.t === 'close') { this.alive = false; return; }
      if (m && m.t === 'take') { if (m.on) this.tape = { l: new Float32Array(8192), r: new Float32Array(8192), n: 0 }; else if (this.tape) { this.flush(); this.tape = null; } }
      this.s.handle(m);
    };
    for (const m of o.messages || []) this.s.handle(m);                // offline rendering: everything is known beforehand
    if (o.tape > 0) { this.tape = { l: new Float32Array(8192), r: new Float32Array(8192), n: 0 }; this.until = o.tape; }      // the exact samples as well: see renderOffline
    this.port.postMessage({ t: 'ready', rate: sampleRate });
  }
  flush() { const t = this.tape; if (!t.n) return; const l = t.l.slice(0, t.n), r = t.r.slice(0, t.n); this.port.postMessage({ t: 'tape', l, r }, [l.buffer, r.buffer]); t.n = 0; }
  record(L, R) { const t = this.tape; if (t.n + L.length > t.l.length) this.flush(); t.l.set(L, t.n); t.r.set(R, t.n); t.n += L.length; }
  process(inputs, outputs) {
    const out = outputs[0], L = out[0], R = out[1] || (this.spare ||= new Float32Array(L.length)), s = this.s, C = outputs[1] && outputs[1][0]; this.off = currentFrame - s.frame + (s.at < BLOCK ? BLOCK - s.at : 0); if (C) C.fill(0);
    s.process(L, R, this.tape ? this.keep : null, C || null); if (this.until && currentFrame + L.length >= this.until && this.tape) { this.flush(); this.tape = null; }
    if (s.fired) { this.port.postMessage({ t: 'sounded', frame: s.fired, now: currentFrame, clock: s.frame }); s.fired = 0; }
    if ((this.wait -= L.length) <= 0) {                                 // about 30 times a second, for the lamps and the running light
      this.wait = sampleRate / 30; const l = s.limiter;
      this.port.postMessage({ t: 'pulse', playing: s.playing, arp: s.arpRun, beat: s.beat, step: s.playing ? (s.nextStep - 1 + s.pattern.steps) % s.pattern.steps : -1, live: s.live, squeeze: l.lowest, loop: s.loop.state === 'empty' ? 0 : s.loopPos(), counting: !!s.countIn });
      l.lowest = 1;
    }
    return this.alive;
  }
});
