// v0.4.5 two-way voice: the visitor speaks, the temple listens.
// MediaRecorder (audio/mp4 AAC on iOS Safari, audio/webm Opus elsewhere) -> POST the raw clip to
// /api/voice/<p>/listen (chat gate) -> the server converts + relays it to the listener (ASR) and returns
// {text}. The browser never learns where the ASR lives. Audio is not kept anywhere.
//
// Modes: push-to-talk (hold the mic; a quick tap = talk until you pause or tap again) and
// hands-free (a small energy VAD opens the mic for each utterance and auto-sends).
// Echo: getUserMedia echoCancellation + a TTS gate: while the persona speaks, the VAD needs a much
// louder, longer onset (a barge-in) before it listens - and a barge-in hushes the persona.

const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
export const MIC_OK_KEY = 'temple-mic-ok';
const MIMES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/aac'];

export function pickMime(isSupported = (t) => globalThis.MediaRecorder?.isTypeSupported?.(t)) {
  for (const m of MIMES) { try { if (isSupported(m)) return m; } catch {} }
  return '';
}

// Pure energy VAD (unit-tested in node). step(rms, dt, {tts}) -> 'start' | 'end' | 'barge' | null.
// The noise floor tracks quiet input; onset needs `onMs` above max(minOn, floor*k); end needs
// `offMs` below 60 % of that. While TTS plays the gate is raised (gain x tts, longer onset): a
// persona voice leaking through the speakers stays below it, a visitor talking over it does not.
export function createVad(o = {}) {
  const cfg = { minOn: 0.012, k: 3.2, onMs: 140, offMs: 900, maxMs: 30000, ttsGain: 3.4, ttsMinOn: 0.07, ttsOnMs: 480, ttsHoldS: 0.15, warmMs: 600, ...o };
  const v = { floor: 0.004, speaking: false, above: 0, below: 0, len: 0, thr: cfg.minOn, cfg, warm: 0, hold: 0 };
  v.reset = () => { v.speaking = false; v.above = 0; v.below = 0; v.len = 0; };
  v.step = (rms, dt, { tts = false } = {}) => {
    const ms = dt * 1000;
    // v0.7.1: a short peak hold (fast attack, ~150 ms release) bridges the dips between syllables. While TTS plays the
    // barge-in onset is judged on it: a visitor talking over the persona is only ~60 % of the time above the raised gate
    // in raw 20 ms windows, and the 2x leak meant real speech could never barge. Steady bleed stays below the gate.
    v.hold = Math.max(rms, v.hold * Math.exp(-dt / Math.max(0.01, cfg.ttsHoldS)));
    if (v.warm < cfg.warmMs) {               // the first moments after the mic opens only learn the room
      v.warm += ms; v.floor += (Math.min(rms, 0.05) - v.floor) * Math.min(1, dt * 6); return null;
    }
    let on = Math.max(cfg.minOn, v.floor * cfg.k), need = cfg.onMs;
    // the floor falls fast and creeps up slowly - but never toward a sound that is already over the line
    if (!v.speaking && !tts && rms < on) v.floor += (Math.min(rms, 0.05) - v.floor) * Math.min(1, dt * (rms < v.floor ? 2.5 : 0.4));
    if (tts) { on = Math.max(on * cfg.ttsGain, cfg.ttsMinOn); need = cfg.ttsOnMs; }
    v.thr = on;
    if (!v.speaking) {
      v.above = (tts ? v.hold : rms) > on ? v.above + ms : Math.max(0, v.above - ms * 2);
      if (v.above >= need) { v.speaking = true; v.below = 0; v.len = v.above; v.above = 0; return tts ? 'barge' : 'start'; }
      return null;
    }
    v.len += ms;
    v.below = rms < on * 0.6 ? v.below + ms : 0;
    if (v.below >= cfg.offMs || v.len >= cfg.maxMs) { v.speaking = false; v.below = 0; v.len = 0; return 'end'; }
    return null;
  };
  return v;
}

export class Listener {
  // opts: { fetch, headers(), persona(), isSpeaking(), hush(), onState(s, d), onText(text, meta), onError(err) }
  constructor(opts) {
    this.o = opts; this.stream = null; this.ctx = null; this.an = null; this.buf = null;
    this.rec = null; this.chunks = []; this.state = 'idle'; this.mode = 'ptt'; this.mime = '';
    this.level = 0; this.vad = createVad(); this.t0 = 0; this.heard = false; this.timer = null; this.idleT = null;
    this.uploading = 0; this.maxSecs = 60;
  }
  static supported() { return !!(globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder && AC); }
  get open() { return !!this.stream; }
  set(s, d) { if (this.state === s && !d) return; this.state = s; this.o.onState?.(s, d || {}); }

  async ensureMic() {
    if (this.stream && this.stream.getAudioTracks().some((t) => t.readyState === 'live')) { this.ctx?.state !== 'running' && this.ctx?.resume?.(); return; }
    // iOS: keep the speaker route (not the earpiece) while the mic is open
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch {}
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    try { localStorage.setItem(MIC_OK_KEY, '1'); } catch {}
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch {} }
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; this.buf = new Float32Array(this.an.fftSize);
    src.connect(this.an);                        // analyser only: never routed to the speakers
    this.mime = pickMime();
    this.stream.getAudioTracks()[0]?.addEventListener('ended', () => this.drop('the microphone was turned off'));
    if (!this.timer) { let last = performance.now(); this.timer = setInterval(() => { const n = performance.now(); this.tick(Math.min(0.2, (n - last) / 1000)); last = n; }, 40); }
  }

  rms() {
    if (!this.an) return 0;
    this.an.getFloatTimeDomainData(this.buf);
    let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    return Math.sqrt(s / this.buf.length);
  }

  tick(dt) {
    const r = this.rms(); this.level = r;
    this.o.onLevel?.(r);
    const tts = !!this.o.isSpeaking?.();
    if (this.state === 'recording') {
      if (r > Math.max(0.015, this.vad.floor * 3)) this.heard = true;
      const auto = this.recWhy === 'hands' || this.tap;            // hold-to-talk ends on release only
      const ev = auto ? this.vad.step(r, dt, { tts: false }) : null;
      const secs = (performance.now() - this.t0) / 1000;
      if (ev === 'end' || secs > this.maxSecs - 0.5 || (this.tap && !this.heard && secs > 8)) this.stop(true);
      return;
    }
    if (this.mode === 'hands' && this.state === 'armed' && !this.uploading) {
      const ev = this.vad.step(r, dt, { tts });
      if (ev === 'barge') { this.o.hush?.('barge-in'); this.startRec('hands'); this.vad.speaking = true; }
      else if (ev === 'start') { this.startRec('hands'); this.vad.speaking = true; }
    }
  }

  async press({ tap = false } = {}) {
    if (this.state === 'recording') { if (this.tap) this.stop(true); return; }
    await this.ensureMic();
    if (this.o.isSpeaking?.()) this.o.hush?.('barge-in');       // talking over the persona hushes it
    this.tap = tap; this.vad.reset(); this.vad.warm = this.vad.cfg.warmMs;   // a press means "I am speaking now": no warm-up
    this.startRec('ptt');
  }
  up() { if (this.state === 'recording' && !this.tap) this.stop(true); }        // hold-to-talk released
  cancel() { if (this.state === 'recording') this.stop(false); }

  startRec(why) {
    if (!this.stream || this.state === 'recording') return;
    this.chunks = []; this.heard = why === 'hands'; this.recWhy = why;
    try { this.rec = this.mime ? new MediaRecorder(this.stream, { mimeType: this.mime }) : new MediaRecorder(this.stream); }
    catch { this.rec = new MediaRecorder(this.stream); }
    this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.rec.onstop = () => this.finish();
    this.t0 = performance.now(); this.rec.start(250);
    this.set('recording', { why });
  }

  stop(send) {
    if (!this.rec || this.state !== 'recording') return;
    this.sendOnStop = send; this.tap = false;
    this.set('stopping');
    try { this.rec.stop(); } catch { this.finish(); }
  }

  async finish() {
    const secs = (performance.now() - this.t0) / 1000;
    const type = (this.rec?.mimeType || this.mime || 'audio/webm').split(';')[0];
    const blob = new Blob(this.chunks, { type }); this.chunks = []; this.rec = null; this.vad.reset();
    const back = () => this.set(this.mode === 'hands' ? 'armed' : 'idle');
    if (!this.sendOnStop) return back();
    if (secs < 0.35 || blob.size < 600) { this.o.onError?.(Object.assign(new Error('that was too short — hold the mic while you speak'), { soft: true })); return back(); }
    if (!this.heard) { this.o.onError?.(Object.assign(new Error('I heard only silence'), { soft: true })); return back(); }
    this.uploading++; this.set('transcribing');
    try {
      const p = this.o.persona();
      const r = await this.o.fetch(`/api/voice/${encodeURIComponent(p)}/listen`, { method: 'POST', headers: { ...this.o.headers(), 'Content-Type': type }, body: blob });
      let d = null; try { d = await r.json(); } catch { d = {}; }
      if (!r.ok) throw Object.assign(new Error(d?.error || `HTTP ${r.status}`), { status: r.status, retry: d?.retry_after || Number(r.headers.get('Retry-After')) || 0 });
      const text = String(d.text || '').trim();
      if (!text) throw Object.assign(new Error('I could not make out any words'), { soft: true });
      this.o.onText?.(text, { mode: this.mode, secs, auto: this.mode === 'hands' });
    } catch (e) { this.o.onError?.(e); }
    finally { this.uploading--; back(); this.scheduleIdle(); }
  }

  setMode(m) { this.mode = m === 'hands' ? 'hands' : 'ptt'; this.vad.reset(); if (this.mode === 'hands') { this.set('armed'); clearTimeout(this.idleT); } else { if (this.state === 'armed') this.set('idle'); this.scheduleIdle(); } }
  async arm() { await this.ensureMic(); this.setMode('hands'); }
  // push-to-talk keeps the mic open 45 s for the next press, then lets it go (the OS mic dot goes away)
  scheduleIdle() { clearTimeout(this.idleT); if (this.mode === 'ptt') this.idleT = setTimeout(() => { if (this.state === 'idle') this.shutdown(); }, 45000); }
  drop(why) { this.shutdown(); if (why) this.o.onError?.(new Error(why)); }
  shutdown() {
    clearInterval(this.timer); this.timer = null; clearTimeout(this.idleT);
    if (this.rec && this.state === 'recording') { this.sendOnStop = false; try { this.rec.stop(); } catch {} }
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.an = null;
    try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch {}
    this.mode = 'ptt'; this.set('idle');
  }
}

export function micErrorText(e) {
  const n = e?.name || '';
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Microphone blocked. On iPad: tap “aA” in the address bar → Website Settings → Microphone → Allow, then try again. You can always type instead.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No microphone found — type instead.';
  if (n === 'NotReadableError') return 'The microphone is in use by another app — type instead.';
  return null;
}
