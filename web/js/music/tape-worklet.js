// The desk's own thread: one limiter over everything that is played, then the tape.  What stands on the tape is what was heard before the volume was turned.
//   in    {t:'tape', on, from?}     from: the frame of the context the tape begins at (now, if it is left out)     {t:'ear'}  say when the next sound passes     {t:'close'}
//   out   {t:'tape', l, r, frame}   blocks of about a sixth of a second, frame: of their first sample     {t:'end', frame}     {t:'ear', frame}     {t:'level', peak}
import { Limiter } from './effects.js';
const BLOCK = 8192;
registerProcessor('empyrean-tape', class extends AudioWorkletProcessor {
  constructor() {
    super(); this.lim = new Limiter(sampleRate); this.on = false; this.from = 0; this.ear = false; this.alive = true; this.n = 0; this.first = 0; this.l = new Float32Array(BLOCK); this.r = new Float32Array(BLOCK); this.peak = 0; this.tick = 0;
    this.port.onmessage = e => { const m = e.data; if (m.t === 'tape') { if (m.on) { this.on = true; this.n = 0; this.from = m.from ?? currentFrame; } else if (this.on) { this.flush(); this.on = false; this.port.postMessage({ t: 'end', frame: currentFrame }); } } else if (m.t === 'ear') this.ear = true; else if (m.t === 'close') this.alive = false; };
  }
  flush() { if (!this.n) return; const l = this.l.slice(0, this.n), r = this.r.slice(0, this.n); this.port.postMessage({ t: 'tape', l, r, frame: this.first }, [l.buffer, r.buffer]); this.n = 0; }
  process(inputs, outputs) {
    const inp = inputs[0], L = outputs[0][0], R = outputs[0][1], a = inp[0], b = inp[1] || inp[0]; if (a) { L.set(a); R.set(b); } else { L.fill(0); R.fill(0); }
    this.lim.run(L, R, 0, L.length);
    if (this.ear || this.tick % 8 === 0) { let p = 0, at = -1; for (let i = 0; i < L.length; i++) { const x = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (x > p) p = x; if (at < 0 && x > 5e-4) at = i; } if (this.ear && at >= 0) { this.ear = false; this.port.postMessage({ t: 'ear', frame: currentFrame + at }); } if (p > this.peak) this.peak = p; }
    if (++this.tick % 16 === 0) { this.port.postMessage({ t: 'level', peak: this.peak }); this.peak = 0; }
    if (this.on) { let i = Math.max(0, this.from - currentFrame); for (; i < L.length; i++) { if (!this.n) this.first = currentFrame + i; this.l[this.n] = L[i]; this.r[this.n++] = R[i]; if (this.n === BLOCK) this.flush(); } }
    return this.alive;
  }
});
