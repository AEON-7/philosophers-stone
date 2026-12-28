// SpeakProvider (v0.5.11): continuous speak pacing.
// Streamed text -> sentences -> POST /api/voice/<p>/speak (temple relays Qwen3-TTS).
// PCM is scheduled progressively once a short jitter buffer fills (not after the whole
// sentence finishes generating). Next sentence TTS starts only when the current HTTP
// stream ends — some voices take one sentence at a time, so parallel prefetch only added queue_ms
// (10–13s observed) and multi-second / minute-scale gaps after short audio.
// AnalyserNode feeds the face via sample(). iOS: unlock() inside a tap.
// Transient 502/503: one retry per sentence; soft-skip; hard fail only for 401/403/0.
import { VoiceFaceProvider, registerProvider } from './voiceface.js';
import { createChunker, rmsOfBytes, bandsOf, visemeFromBands } from './speak.js';

const AC = globalThis.AudioContext || globalThis.webkitAudioContext;

// Playback: start after START_BUF of PCM, keep lead near LOOKAHEAD while stream continues.
// Serial pipeline (PREFETCH off): overlap = play leftover of N while generating N+1.
const LOOKAHEAD = 0.18;
const FADE_S = 0.006;
const SLICE_S = 0.35;            // smaller slices so progressive schedule stays smooth
const START_BUF = 1.85;          // seconds of PCM before first audible sound (masks TTFA)
const LOW_WATER = 0.20;          // if scheduled lead drops below this while streaming, wait for PCM

export class SpeakProvider extends VoiceFaceProvider {
  static id = 'speak'; static label = 'Voice (Qwen3-TTS) + face';
  constructor(opts = {}) {
    super(opts);
    this.fetch = opts.fetch; this.headers = opts.headers || (() => ({}));
    this.ctx = null; this.gain = null; this.analyser = null; this.td = null; this.fd = null;
    this.enabled = false; this.persona = null; this.gen = 0;
    this.queue = []; this.pumping = false; this.ctrls = new Set(); this.sources = new Set();
    this.nextT = 0; this.streaming = false; this.failed = false; this.speakingAudio = false;
    this.hushed = false; this.chunker = createChunker();
    this.lvl = { rms: 0, zc: 0, f1: 0, f2: 0, hi: 0, vis: 'sil' };
  }
  static supported() { return !!AC; }
  unlock() {
    if (!AC) return false;
    try {
      if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch {} }
      if (!this.ctx) {
        this.ctx = new AC();
        this.gain = this.ctx.createGain(); this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 1024; this.analyser.smoothingTimeConstant = 0.35;
        this.gain.connect(this.analyser); this.analyser.connect(this.ctx.destination);
        this.td = new Uint8Array(this.analyser.fftSize); this.fd = new Uint8Array(this.analyser.frequencyBinCount);
      }
      if (this.ctx.state !== 'running') this.ctx.resume?.()?.catch?.(() => {});   // no device / not a gesture: stays locked
      const b = this.ctx.createBuffer(1, 1, 22050); const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      return true;
    } catch (e) { console.warn('audio unlock failed', e); return false; }
  }
  get unlocked() { return !!this.ctx && this.ctx.state === 'running'; }
  setEnabled(on) { this.enabled = !!on; if (!on) this.stopAudio(); }
  async begin({ persona } = {}) {
    this.gen++; this.persona = persona; this.queue = []; this.failed = false; this.hushed = false; this.streaming = true; this.chunker.reset();
    this.softMisses = 0;                 // v0.5.19: one soft-skip warning per reply; later misses are marked repeat
    this.emit('state', { speaking: true });
  }
  text(delta) { if (!this.enabled || this.failed || this.hushed) return; for (const s of this.chunker.push(delta)) this.say(s); }
  async end() {
    this.streaming = false;
    if (this.enabled && !this.failed && !this.hushed) for (const s of this.chunker.flush()) this.say(s);
    if (!this.busy) this.emit('state', { speaking: false });
  }
  hushTurn() { this.hushed = true; this.stopAudio(); }
  cancel() { this.streaming = false; this.stopAudio(); this.emit('state', { speaking: false }); }
  stopAudio() {
    this.gen++; this.queue = []; this.chunker.reset();
    for (const c of this.ctrls) { try { c.abort(); } catch {} } this.ctrls.clear();
    for (const s of this.sources) { try { s.stop(); } catch {} } this.sources.clear();
    this.nextT = 0; this.pumping = false; this.liveMap = [];
  }
  say(sentence) { if (!sentence) return; this.queue.push(sentence); this.pump(); }
  get playing() { return !!this.ctx && this.sources.size > 0 && this.ctx.currentTime < this.nextT; }
  get bufferedAhead() { return this.ctx ? Math.max(0, this.nextT - this.ctx.currentTime) : 0; }
  get busy() { return this.pumping || this.queue.length > 0 || this.playing; }

  async pump() {
    if (this.pumping) return; this.pumping = true; const g = this.gen;
    try {
      while (g === this.gen && this.queue.length) {
        if (!this.ctx) throw Object.assign(new Error('tap 🔊 to let the persona speak'), { status: 0 });
        if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch {} }
        const text = this.queue.shift();
        if (!text) break;
        try {
          await this.playSentence(text, g);
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          const st = e.status || 0;
          const hard = st === 401 || st === 403 || st === 0;
          if (!hard) this.softMisses = (this.softMisses || 0) + 1;
          this.emit('error', { status: st, message: e.message || String(e), retry: e.retry || 0, soft: !hard, repeat: !hard && this.softMisses > 1 });
          // v0.5.19: hard failures were emitted here AND again by the outer catch (two warning bubbles)
          if (hard) { this.failed = true; this.queue = []; e.emitted = true; throw e; }
          // soft: skip phrase, continue pipeline
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError' && g === this.gen && !e.emitted) {
        const st = e.status || 0;
        const hard = st === 401 || st === 403 || st === 0;
        if (hard) { this.failed = true; this.queue = []; }
        else this.queue = [];
        this.emit('error', { status: st, message: e.message || String(e), retry: e.retry || 0, soft: !hard });
      }
    } finally {
      if (g === this.gen) {
        this.pumping = false;
        // If more text arrived during the last sentence, keep going.
        if (this.queue.length && !this.failed && !this.hushed) this.pump();
        else if (!this.busy && !this.streaming) this.emit('state', { speaking: false });
      }
    }
  }

  // Progressive play one sentence: retry once on 502/503; start audio after START_BUF.
  async playSentence(text, g) {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (g !== this.gen) return;
      try {
        await this.streamPlay(text, g);
        return;
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        const st = e.status;
        if (attempt === 0 && (st === 502 || st === 503 || st == null)) {
          lastErr = e;
          await new Promise((res) => setTimeout(res, 400 + Math.floor(Math.random() * 300)));
          continue;
        }
        throw e;
      }
    }
    throw lastErr || Object.assign(new Error('voice HTTP 502'), { status: 502 });
  }

  async streamPlay(text, g) {
    const ctrl = new AbortController(); this.ctrls.add(ctrl);
    try {
      const r = await this.fetch(`/api/voice/${encodeURIComponent(this.persona)}/speak`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...this.headers() },
        body: JSON.stringify({ text }), signal: ctrl.signal });
      if (!r.ok) {
        let d = {}; try { d = await r.json(); } catch {}
        throw Object.assign(new Error(d.error || `voice HTTP ${r.status}`), { status: r.status, retry: d.retry_after || 0 });
      }
      const sr = Number(r.headers.get('X-Audio-Sample-Rate')) || 24000;
      // v0.6 live face: the server teed this sentence's PCM to the live face under this id (null = no live face)
      const liveUtt = r.headers.get('X-Live-Utt') || null;
      // v0.6.5: a reply's sentences chain into ONE live utterance; X-Live-S0 = samples of it before this sentence
      let liveS0 = Number(r.headers.get('X-Live-S0')) || 0;     // + samples of this sentence already scheduled
      // v0.7.8: why her live face got no frames for this sentence ('unwatched' | 'resting'); the face card's ℹ line says so
      const skip = r.headers.get('X-Live-Skip');
      this.liveSkip = liveUtt ? null : (skip === 'unwatched' || skip === 'resting' ? { why: skip, at: Date.now(), persona: this.persona } : null);
      const pending = []; // Float32Array chunks not yet scheduled
      let pendingN = 0;
      let carry = null;
      let started = false;
      const sliceN = Math.max(1, Math.floor(sr * SLICE_S));

      const flushSched = (force) => {
        if (g !== this.gen || !this.ctx) return;
        // Wait for start buffer, or for low-water refill while streaming.
        const have = pendingN / sr;
        if (!started) {
          if (!force && have < START_BUF) return;
          started = true;
        } else if (!force && this.bufferedAhead > LOW_WATER && have < SLICE_S) {
          return; // enough lead; wait for a fuller slice
        }
        while (pending.length) {
          if (!force && pendingN < sliceN && this.bufferedAhead > LOOKAHEAD) break;
          const need = force ? pendingN : Math.min(sliceN, pendingN);
          if (need <= 0) break;
          if (!force && need < sliceN && this.bufferedAhead > LOW_WATER) break;
          const out = new Float32Array(need);
          let o = 0;
          while (o < need && pending.length) {
            const h = pending[0];
            const take = Math.min(h.length, need - o);
            out.set(h.subarray(0, take), o); o += take;
            if (take === h.length) pending.shift();
            else pending[0] = h.subarray(take);
          }
          pendingN -= need;
          this.schedule(out, sr, g, liveUtt ? { utt: liveUtt, s0: liveS0 } : null);
          liveS0 += need;
        }
      };

      const feed = (u8) => {
        let bytes = u8;
        if (carry) { const m = new Uint8Array(carry.length + u8.length); m.set(carry); m.set(u8, carry.length); bytes = m; carry = null; }
        const even = bytes.length & ~1; if (even < bytes.length) carry = bytes.slice(even);
        if (!even) return;
        const dv = new DataView(bytes.buffer, bytes.byteOffset, even);
        const f = new Float32Array(even >> 1);
        for (let i = 0; i < f.length; i++) f[i] = dv.getInt16(i * 2, true) / 32768;
        pending.push(f); pendingN += f.length;
        flushSched(false);
      };

      if (r.body && r.body.getReader) {
        const rd = r.body.getReader();
        for (;;) {
          const { value, done } = await rd.read();
          if (done || g !== this.gen) break;
          if (value?.length) feed(value);
        }
      } else {
        feed(new Uint8Array(await r.arrayBuffer()));
      }
      flushSched(true);
      // Near-silent / empty TTS (observed 0.32s for 106 chars): treat as soft miss.
      if (g === this.gen && !started) {
        throw Object.assign(new Error('the voice was silent'), { status: 502, retry: 2 });
      }
    } finally { this.ctrls.delete(ctrl); }
  }

  // v0.6 live face: which sentence (X-Live-Utt) and PCM sample offset is audible right now, so web/js/live.js can show
  // the frame stamped with that offset. null between sentences / without a live face.
  liveAt(t) {
    if (!this.ctx || !this.liveMap?.length) return null;
    const at = t ?? (this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0));
    for (let i = this.liveMap.length - 1; i >= 0; i--) {
      const m = this.liveMap[i];
      if (at >= m.t0 && at < m.t0 + m.n / m.sr) return { utt: m.utt, samples: m.s0 + Math.floor((at - m.t0) * m.sr), sr: m.sr };
      if (at >= m.t0 + m.n / m.sr) break;
    }
    return null;
  }

  schedule(f32, sr, g, live = null) {
    if (g !== this.gen || !this.ctx || !f32.length) return;
    // edge fade on a copy
    const buf = new Float32Array(f32.length); buf.set(f32);
    const fade = Math.min(Math.floor(sr * FADE_S), Math.floor(buf.length / 4));
    if (fade > 1) {
      for (let k = 0; k < fade; k++) {
        const a = k / fade;
        buf[k] *= a;
        buf[buf.length - 1 - k] *= a;
      }
    }
    const b = this.ctx.createBuffer(1, buf.length, sr);
    if (b.copyToChannel) b.copyToChannel(buf, 0); else b.getChannelData(0).set(buf);
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.gain);
    const now = this.ctx.currentTime;
    const t = this.nextT > now + 0.005 ? this.nextT : now + Math.min(LOOKAHEAD, 0.04);
    s.start(t); this.nextT = t + b.duration; this.sources.add(s);
    if (live) {
      (this.liveMap ||= []).push({ utt: live.utt, s0: live.s0, t0: t, n: buf.length, sr });
      if (this.liveMap.length > 96) this.liveMap.splice(0, this.liveMap.length - 96);
    }
    s.onended = () => { this.sources.delete(s); };
    if (!this.speakingAudio) { this.speakingAudio = true; this.emit('state', { speaking: true }); }
  }

  sample() {
    const L = this.lvl;
    if (!this.analyser || !this.playing) {
      if (this.speakingAudio && !this.busy) { this.speakingAudio = false; if (!this.streaming) this.emit('state', { speaking: false }); }
      L.rms = 0; L.vis = 'sil'; return L;
    }
    this.analyser.getByteTimeDomainData(this.td); this.analyser.getByteFrequencyData(this.fd);
    const { rms, zc } = rmsOfBytes(this.td); const b = bandsOf(this.fd, this.ctx.sampleRate, this.analyser.fftSize);
    L.rms = rms; L.zc = zc; L.low = b.low; L.f1 = b.f1; L.f2 = b.f2; L.f3 = b.f3; L.hi = b.hi; L.vis = visemeFromBands(rms, b.f1, b.f2, b.hi, zc);
    return L;
  }
}
registerProvider(SpeakProvider);
