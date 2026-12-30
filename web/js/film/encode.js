// PICTURES AND SOUND TO ONE FILE, in his browser, sent nowhere.  What the browser can do is asked, not guessed: MP4 (H.264 and AAC) where it has both, else WebM (VP9 or VP8, and Opus), else nothing, and the
// caller records the running picture instead (stage.js, `record`).
//   const plan = await choose({ w, h, fps })  -> { kind: 'mp4' | 'webm', words, video, audio } | null
//   const e = await createFilm(plan, { wav, lead, fade, title });   await e.picture(canvas, n, key);   const blob = await e.finish();   e.stop()
import { webm } from './webm.js';
import { mp4 } from './mp4.js';
const RATE = 48000, V = globalThis.VideoEncoder, A = globalThis.AudioEncoder;
export const rateOf = (w, h) => Math.round(4_400_000 * (w * h) / (1280 * 720));
const ask = async (K, c) => { try { const r = await K.isConfigSupported(c); return r.supported ? c : null; } catch (e) { return null; } };
export async function choose({ w, h, fps = 30, prefer = null }) {
  if (!V || !A || !globalThis.VideoFrame) return null; const base = { width: w, height: h, framerate: fps, bitrate: rateOf(w, h), latencyMode: 'quality' }, big = h > 720;
  const first = async (K, list) => { for (const c of list) { const r = await ask(K, c); if (r) return r; } return null; };
  if (prefer !== 'webm') { const a = await ask(A, { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 }), v = a && await first(V, (big ? ['avc1.640028', 'avc1.4d0028', 'avc1.420028'] : ['avc1.64001f', 'avc1.4d001f', 'avc1.42001f']).map(codec => ({ ...base, codec, avc: { format: 'avc' } }))); if (a && v) return { kind: 'mp4', words: 'MP4: plays everywhere', video: v, audio: a, w, h, fps }; }
  const a = await ask(A, { codec: 'opus', sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 }), v = a && await first(V, [big ? 'vp09.00.40.08' : 'vp09.00.31.08', 'vp8'].map(codec => ({ ...base, codec }))); return a && v ? { kind: 'webm', words: 'WebM: plays in browsers and in VLC; some phones and editors refuse it', video: v, audio: a, w, h, fps } : null;
}

/** 16 bits from the WAV of a take, with silence before and after: n samples from `at`, for both sides in turn. */
export async function soundOf(wav, { lead = 0, fade = 0 } = {}) {
  const all = new Int16Array(await wav.slice(44).arrayBuffer()), a = Math.round(lead * RATE), n = all.length / 2, total = a + n + Math.round(fade * RATE);
  return { total, piece(at, len) { const o = new Int16Array(len * 2), from = Math.max(0, a - at), i = at + from - a; if (i < n && from < len) o.set(all.subarray(i * 2, Math.min(n, i + len - from) * 2), from * 2); return o; }, all, a, n };
}
/** How many samples a sound encoder puts before the first one: a crack is encoded and looked for in what comes out. */
async function lateness(cfg) {
  const N = 14400, AT = 6000, x = new Int16Array(N * 2); let s = 7; for (let i = 0; i < 480; i++) { s = (s * 16807) % 2147483647; x[(AT + i) * 2] = x[(AT + i) * 2 + 1] = (s % 30000) - 15000; }
  try {
    const got = [], out = []; let conf = null; const e = new A({ output: (c, m) => { if (m?.decoderConfig) conf = m.decoderConfig; got.push(c); }, error() {} }); e.configure(cfg); e.encode(new AudioData({ format: 's16', sampleRate: RATE, numberOfFrames: N, numberOfChannels: 2, timestamp: 0, data: x })); await e.flush(); e.close();
    const d = new AudioDecoder({ output: a => { const o = new Float32Array(a.numberOfFrames); a.copyTo(o, { planeIndex: 0, format: 'f32-planar' }); out.push(o); a.close(); }, error() {} }); d.configure(conf); for (const c of got) d.decode(c); await d.flush(); d.close();
    const y = new Float32Array(out.reduce((n, o) => n + o.length, 0)); let p = 0; for (const o of out) { y.set(o, p); p += o.length; } let best = 0, at = 0; for (let lag = 0; lag < 4000; lag++) { let c = 0; for (let i = 0; i < 480; i++) c += (y[AT + lag + i] || 0) * x[(AT + i) * 2]; if (c > best) { best = c; at = lag; } } return best > 0 ? at : null;
  } catch (e) { return null; }
}

export async function createFilm(plan, { wav, lead = 0, fade = 0, title = '' }) {
  const video = [], packets = [], { fps } = plan; let bad = null, vconf = null, aconf = null, shut = false; const fail = e => { bad ||= e; };
  // ---- the sound first: it is quick, and what cannot be encoded is known before the pictures are drawn
  const snd = await soundOf(wav, { lead, fade }), late = plan.kind === 'mp4' ? await lateness(plan.audio) ?? 1024 : 0;
  { const e = new A({ output: (c, m) => { if (m?.decoderConfig) aconf = m.decoderConfig; const data = new Uint8Array(c.byteLength); c.copyTo(data); packets.push({ data, n: Math.round((c.duration || (plan.kind === 'mp4' ? 1024 : 960) / RATE * 1e6) * RATE / 1e6) }); }, error: fail }); e.configure(plan.audio);
    // a little more than the film is long: what the encoder holds back at its beginning must not be missing at the end
    for (let at = 0; at < snd.total + 4800 && !bad; at += 9600) { e.encode(new AudioData({ format: 's16', sampleRate: RATE, numberOfFrames: 9600, numberOfChannels: 2, timestamp: Math.round(at / RATE * 1e6), data: snd.piece(at, 9600) })); if (e.encodeQueueSize > 40) await new Promise(r => setTimeout(r, 4)); } if (!bad) await e.flush().catch(fail); try { e.close(); } catch (x) { /* closed by its error */ } if (bad) throw bad; }
  const enc = new V({ output: (c, m) => { if (m?.decoderConfig) vconf = m.decoderConfig; const data = new Uint8Array(c.byteLength); c.copyTo(data); video.push({ data, key: c.type === 'key', pts: Math.round(c.timestamp * fps / 1e6) }); }, error: fail }); enc.configure(plan.video);
  const room = () => new Promise(r => { const f = () => { if (enc.state !== 'configured' || enc.encodeQueueSize <= 3 || bad) r(); else setTimeout(f, 2); }; f(); });
  return {
    seconds: snd.total / RATE, get bytes() { return video.reduce((s, v) => s + v.data.length, 0) + packets.reduce((s, p) => s + p.data.length, 0); }, get queued() { return enc.encodeQueueSize; },
    /** Take the picture that stands on the canvas now (in the same breath as it was drawn). */
    picture(canvas, n, key = false) { if (bad) throw bad; const f = new VideoFrame(canvas, { timestamp: Math.round(n * 1e6 / fps), duration: Math.round(1e6 / fps) }); try { enc.encode(f, { keyFrame: key }); } finally { f.close(); } return enc.encodeQueueSize > 3 ? room() : null; },
    async finish() {
      await enc.flush().catch(fail); if (bad) throw bad; shut = true; enc.close(); const seconds = video.length / fps, bytesOf = b => new Uint8Array(b instanceof ArrayBuffer ? b : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), colour = vconf?.colorSpace || null;
      if (plan.kind === 'mp4') return mp4({ w: plan.w, h: plan.h, fps, video, avcc: bytesOf(vconf.description), audio: { rate: RATE, channels: 2, config: aconf?.description ? bytesOf(aconf.description) : Uint8Array.from([0x11, 0x90]), delay: late, samples: snd.total, packets }, colour, title });
      const head = aconf?.description ? bytesOf(aconf.description) : null, skip = head ? head[10] | head[11] << 8 : 312, plain = Uint8Array.from([...new TextEncoder().encode('OpusHead'), 1, 2, skip & 255, skip >> 8, 0x80, 0xBB, 0, 0, 0, 0, 0]);
      let upto = 0; const need = snd.total + skip, short = packets.filter(p => { const keep = upto < need; upto += p.n; return keep; });
      return webm({ w: plan.w, h: plan.h, fps, codec: plan.video.codec === 'vp8' ? 'V_VP8' : 'V_VP9', video, audio: { rate: RATE, channels: 2, head: head || plain, skip, packets: short }, seconds, colour, title });
    },
    stop() { if (!shut) { shut = true; try { enc.close(); } catch (e) { /* closed */ } } },
  };
}
