// A WEBM FILE, written by ourselves: one track of pictures (VP9 or VP8), one of sound (Opus).  The index stands in front.  The sound's own beginning (what the encoder puts before the first sample) is named in
// CodecDelay, so that sound and picture are together from the first moment.
//   webm({ w, h, fps, codec: 'V_VP9'|'V_VP8', video: [{ data, key }], audio: { rate, channels, head, skip, packets: [{ data, n }] }, seconds, colour, title }) -> Blob
const td = new TextEncoder(), cat = l => { const n = l.reduce((s, a) => s + a.length, 0), o = new Uint8Array(n); let i = 0; for (const a of l) { o.set(a, i); i += a.length; } return o; };
const idb = id => { const o = []; for (let s = 24; s >= 0; s -= 8) { const b = Math.floor(id / 2 ** s) & 255; if (b || o.length) o.push(b); } return Uint8Array.from(o); };
const vint = n => { for (let l = 1; l <= 8; l++) if (n < 2 ** (7 * l) - 1) { const o = new Uint8Array(l); let v = n; for (let i = l - 1; i >= 0; i--) { o[i] = v % 256; v = Math.floor(v / 256); } o[0] |= 1 << (8 - l); return o; } throw new Error('too long'); };
const uint = n => { const o = []; let v = Math.round(n); do { o.unshift(v % 256); v = Math.floor(v / 256); } while (v > 0); return Uint8Array.from(o); }, f64 = x => { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, x); return new Uint8Array(d.buffer); };
const el = (id, ...body) => { const b = cat(body.flat().map(x => (typeof x === 'number' ? uint(x) : typeof x === 'string' ? td.encode(x) : x))); return cat([idb(id), vint(b.length), b]); };
const u32 = n => Uint8Array.from([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
export const COLOUR = { bt709: 1, 'iec61966-2-1': 13, bt470bg: 5, smpte170m: 6, rgb: 0 };

export function webm({ w, h, fps, codec, video, audio, seconds, colour = null, title = '' }) {
  const col = colour ? el(0x55B0, el(0x55B1, COLOUR[colour.matrix] ?? 2), el(0x55B9, colour.fullRange ? 2 : 1), el(0x55BA, COLOUR[colour.transfer] ?? 2), el(0x55BB, COLOUR[colour.primaries] ?? 2)) : new Uint8Array(0);
  const head = el(0x1A45DFA3, el(0x4286, 1), el(0x42F7, 1), el(0x42F2, 4), el(0x42F3, 8), el(0x4282, 'webm'), el(0x4287, 4), el(0x4285, 2));
  const info = el(0x1549A966, el(0x2AD7B1, 1000000), el(0x4489, f64(seconds * 1000)), ...(title ? [el(0x7BA9, title)] : []), el(0x4D80, 'Philosopher’s Stone'), el(0x5741, 'Philosopher’s Stone'));
  const tracks = el(0x1654AE6B,
    el(0xAE, el(0xD7, 1), el(0x73C5, 1), el(0x9C, 0), el(0x83, 1), el(0x86, codec), el(0x23E383, Math.round(1e9 / fps)), el(0xE0, el(0xB0, w), el(0xBA, h), col)),
    ...(audio ? [el(0xAE, el(0xD7, 2), el(0x73C5, 2), el(0x9C, 0), el(0x83, 2), el(0x86, 'A_OPUS'), el(0x63A2, audio.head), el(0x56AA, Math.round(audio.skip / 48000 * 1e9)), el(0x56BB, 80000000), el(0xE1, el(0xB5, f64(audio.rate)), el(0x9F, audio.channels)))] : []));
  // ---- both tracks in one row by time; a new cluster at every key picture (and before a block's 16 bits of time run out)
  const all = video.map((v, i) => ({ t: Math.round(i * 1000 / fps), n: 1, key: v.key, data: v.data })); let at = 0; for (const p of audio?.packets || []) { all.push({ t: Math.round(at / 48), n: 2, key: true, data: p.data }); at += p.n; } all.sort((a, b) => a.t - b.t || a.n - b.n);
  const clusters = []; let c = null; for (const b of all) { if (!c || (b.n === 1 && b.key && b.t > c.t) || b.t - c.t > 30000) { c = { t: b.t, blocks: [], bytes: 0, cue: b.n === 1 && b.key }; clusters.push(c); } const d = b.t - c.t, x = cat([Uint8Array.from([0x80 | b.n, d >> 8 & 255, d & 255, b.key ? 0x80 : 0]), b.data]); c.blocks.push(idb(0xA3), vint(x.length), x); }
  const bodies = clusters.map(k => { const parts = [el(0xE7, k.t), ...k.blocks], n = parts.reduce((s, a) => s + a.length, 0); return [cat([idb(0x1F43B675), vint(n)]), parts, n]; });
  // ---- the index names where each cluster lies: four bytes each, so its own length is known before
  const cuesFor = at => el(0x1C53BB6B, ...clusters.map((k, i) => (k.cue ? el(0xBB, el(0xB3, k.t), el(0xB7, el(0xF7, 1), el(0xF1, u32(at[i])))) : null)).filter(Boolean)), zero = clusters.map(() => 0);
  const seekFor = cues => el(0x114D9B74, el(0x4DBB, el(0x53AB, idb(0x1549A966)), el(0x53AC, u32(cues[0]))), el(0x4DBB, el(0x53AB, idb(0x1654AE6B)), el(0x53AC, u32(cues[1]))), el(0x4DBB, el(0x53AB, idb(0x1C53BB6B)), el(0x53AC, u32(cues[2])))), sl = seekFor([0, 0, 0]).length, cl = cuesFor(zero).length;
  const places = []; let p = sl + info.length + tracks.length + cl; for (const [hd, , n] of bodies) { places.push(p); p += hd.length + n; }
  const size = new Uint8Array(8); { let v = p; for (let i = 7; i > 0; i--) { size[i] = v % 256; v = Math.floor(v / 256); } size[0] = 1; }
  return new Blob([head, idb(0x18538067), size, seekFor([sl, sl + info.length, sl + info.length + tracks.length]), info, tracks, cuesFor(places), ...bodies.flatMap(([hd, parts]) => [hd, ...parts])], { type: 'video/webm' });
}
