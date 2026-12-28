// Any recording the browser can read -> a plain WAV: one channel, 16 bits.  So no server needs a converter, whatever the browser records in.
export async function toWav(blob, rate = 16000, longest = 60) {
  const AC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const sound = await new AC(1, 1, rate).decodeAudioData(await blob.arrayBuffer());           // decoded and brought to `rate` in one go
  const n = Math.min(sound.length, Math.floor(longest * rate)), out = new DataView(new ArrayBuffer(44 + n * 2)), ch = Array.from({ length: sound.numberOfChannels }, (_, i) => sound.getChannelData(i));
  const word = (at, s) => { for (let i = 0; i < 4; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  word(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); word(8, 'WAVE'); word(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); word(36, 'data'); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { let v = 0; for (const c of ch) v += c[i]; v = Math.max(-1, Math.min(1, v / ch.length)); out.setInt16(44 + i * 2, v * (v < 0 ? 32768 : 32767), true); }
  return new Blob([out], { type: 'audio/wav' });
}
export const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('The recording could not be read.')); r.readAsDataURL(blob); });
export const fromBase64 = (text, type = 'audio/wav') => new Blob([Uint8Array.from(atob(text), c => c.charCodeAt(0))], { type });
