// Speak mode (v0.4.4), pure logic (no DOM / WebAudio): sentence chunking of streamed text, audio
// features -> viseme (visemeFromBands), (face-kit morphs: lipsync.js)
// with hold/hysteresis so the mouth never thrashes between frames. Tested in tests/js/speak.test.mjs.

// ---- text: what to say aloud -------------------------------------------------------------
export function cleanSpeech(t) {
  return String(t || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s*\[MOCK\]\s*/i, '')
    .replace(/[*_#>|~]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
const speakable = (s) => /[\p{L}\p{N}]/u.test(s);

// Streamed deltas in, whole sentences out. v0.5.11: medium chunks — some voices take one sentence at a time,
// so 150–200 char sentences caused 10–20s wall times and queue pile-up; ~55–180 keeps TTFB
// manageable while progressive play covers intra-sentence generation.
// A sentence longer than `max` is split at the last comma/semicolon/space before max.
export function createChunker({ min = 55, first = 24, max = 180 } = {}) {
  let buf = '', fence = false, emitted = 0, pending = '';
  const END = /([.!?…。！？]+["'”’)\]]*)(\s+|$)|\n{2,}/g;
  function take(force) {
    const out = [];
    for (;;) {
      END.lastIndex = 0; let m, cut = -1;
      while ((m = END.exec(buf))) { if (m.index + m[0].length < buf.length || force || m[2] || m[0].startsWith('\n')) { cut = m.index + m[0].length; break; } }
      if (cut < 0 && buf.length > max) {
        const w = buf.slice(0, max); const i = Math.max(w.lastIndexOf(', '), w.lastIndexOf('; '), w.lastIndexOf(': '));
        cut = i > max * 0.4 ? i + 2 : (w.lastIndexOf(' ') > 0 ? w.lastIndexOf(' ') + 1 : max);
      }
      if (cut < 0) break;
      const s = buf.slice(0, cut); buf = buf.slice(cut);
      pending = pending ? `${pending} ${s.trim()}` : s.trim();
      const need = emitted === 0 ? first : min;
      if (pending.length >= need || pending.length > max * 0.6) { const c = cleanSpeech(pending); pending = ''; if (speakable(c)) { out.push(c.slice(0, max + 40)); emitted++; } }
    }
    if (force) {
      const rest = cleanSpeech(`${pending} ${buf}`); pending = ''; buf = '';
      if (speakable(rest)) { out.push(rest.slice(0, max + 40)); emitted++; }
    }
    return out;
  }
  return {
    push(delta) {
      // drop fenced code: it is never read aloud
      let d = String(delta || '');
      for (;;) {
        const i = d.indexOf('```');
        if (i < 0) { if (!fence) buf += d; break; }
        if (!fence) buf += d.slice(0, i);
        fence = !fence; d = d.slice(i + 3);
      }
      return take(false);
    },
    flush() { return take(true); },
    reset() { buf = ''; pending = ''; fence = false; emitted = 0; },
  };
}

// ---- audio features ------------------------------------------------------------------------
export function rmsOfBytes(td) {            // Uint8 time-domain (128 = 0)
  let s = 0, zc = 0, prev = 0; const n = td.length || 1;
  for (let i = 0; i < td.length; i++) { const v = (td[i] - 128) / 128; s += v * v; if ((prev >= 0) !== (v >= 0) && i) zc++; prev = v; }
  return { rms: Math.sqrt(s / n), zc: zc / n };
}
export function bandsOf(freq, sampleRate, fftSize) {      // Uint8 frequency data -> 0..1 band energies
  const binHz = sampleRate / fftSize;
  const band = (lo, hi) => { const a = Math.max(0, Math.floor(lo / binHz)), b = Math.min(freq.length - 1, Math.ceil(hi / binHz)); let s = 0, c = 0; for (let i = a; i <= b; i++) { s += freq[i]; c++; } return c ? s / c / 255 : 0; };
  return { low: band(80, 280), f1: band(280, 750), f2: band(750, 1600), f3: band(1600, 3200), hi: band(3200, 7000) };
}
// bands -> viseme, with the thresholds of the face kits
export function visemeFromBands(rms, f1, f2, hi, zc) {
  if (rms < 0.02) return 'sil';
  if (hi > 0.4 && zc > 0.1) return 'SS';
  if (f1 > 0.42 && f2 < 0.32) return 'aa';
  if (f1 > 0.34 && f2 > 0.34) return 'E';
  if (f2 > 0.4 && f1 < 0.32) return 'I';
  if (f1 > 0.3 && f2 < 0.28) return 'O';
  if (rms > 0.06 && f1 < 0.28) return 'PP';
  if (rms > 0.035) return 'DD';
  return 'sil';
}
// loudness -> 0..1 "open" (compressive; conversational speech mostly stays on the low rungs)
export const openness = (rms) => Math.pow(Math.min(1, Math.max(0, (rms - 0.014) / 0.1)), 0.85);

// ---- face kit -----------------------------------------------------------------------------
export function validKit(kit) {
  if (!kit || typeof kit !== 'object' || !kit.frames || !kit.frames.sil) return false;
  const keys = Object.keys(kit.frames);
  if (!keys.every(k => /^[A-Za-z0-9_-]{1,40}$/.test(k) && /^[A-Za-z0-9_-]{1,40}\.(png|jpg|webp)$/.test(kit.frames[k]))) return false;
  if (kit.mouth != null && !(Array.isArray(kit.mouth) && kit.mouth.length === 4 && kit.mouth.every(x => x >= 0 && x <= 1))) return false;
  return true;
}
