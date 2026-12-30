// AN MP4 FILE, written by ourselves: H.264 pictures and AAC sound, the index in front so that it starts at once.  The silence the sound encoder puts before the first sample is cut off by an edit list.
//   mp4({ w, h, fps, video: [{ data, key, pts }], avcc, audio: { rate, channels, config, delay, samples, packets: [{ data, n }] }, colour, title, made }) -> Blob         pts: number of the picture in the film
import { COLOUR } from './webm.js';
const cat = l => { const n = l.reduce((s, a) => s + a.length, 0), o = new Uint8Array(n); let i = 0; for (const a of l) { o.set(a, i); i += a.length; } return o; };
const u8 = (...a) => Uint8Array.from(a), u16 = n => u8(n >> 8 & 255, n & 255), u32 = n => u8(n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255), txt = s => new TextEncoder().encode(s), many = a => { const o = new Uint8Array(a.length * 4), d = new DataView(o.buffer); a.forEach((v, i) => d.setUint32(i * 4, v)); return o; };
const box = (t, ...b) => { const x = cat(b.flat()); return cat([u32(x.length + 8), Uint8Array.from(t, c => c.charCodeAt(0)), x]); }, full = (t, v, f, ...b) => box(t, u8(v, f >> 16 & 255, f >> 8 & 255, f & 255), ...b), z = n => new Uint8Array(n);
const MATRIX = many([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]), TICK = 1000;
const runs = a => { const o = []; for (const v of a) { const l = o[o.length - 1]; if (l && l[1] === v) l[0]++; else o.push([1, v]); } return many([o.length, ...o.flat()]); };
export function mp4({ w, h, fps, video, avcc, audio, colour = null, title = '', made = new Date() }) {
  const S = 512, vts = Math.round(fps * S), secs = video.length / fps, when = Math.floor(made.getTime() / 1000) + 2082844800, hdlr = (t, n) => full('hdlr', 0, 0, z(4), txt(t), z(12), txt(n + '\0'));
  // the pictures in the order they were encoded; if the encoder looked ahead, their order in time is told apart (ctts)
  const off = video.map((v, i) => (v.pts - i) * S), low = Math.min(0, ...off), early = off.some(v => v !== 0);
  // ---- both kinds lie in the file in turns of about a second, so that no player has to jump
  const chunks = [], perV = Math.round(fps), va = [], aa = []; let ai = 0, at = 0, aTime = 0; for (let i = 0; i < video.length; i += perV) {
    const vs = video.slice(i, i + perV); va.push([at, vs.length]); for (const v of vs) { chunks.push(v.data); at += v.data.length; }
    if (audio) { const upto = (i + perV) / fps * audio.rate, from = ai; const start = at; while (ai < audio.packets.length && (aTime < upto || i + perV >= video.length)) { const p = audio.packets[ai++]; chunks.push(p.data); at += p.data.length; aTime += p.n; } if (ai > from) aa.push([start, ai - from]); }
  }
  const stsc = l => { const o = []; l.forEach(([, n], i) => { if (!o.length || o[o.length - 1][1] !== n) o.push([i + 1, n, 1]); }); return full('stsc', 0, 0, many([o.length, ...o.flat()])); }, stco = (l, base) => full('stco', 0, 0, many([l.length, ...l.map(([p]) => p + base)]));
  const colr = colour ? box('colr', txt('nclx'), u16(COLOUR[colour.primaries] ?? 2), u16(COLOUR[colour.transfer] ?? 2), u16(COLOUR[colour.matrix] ?? 2), u8(colour.fullRange ? 128 : 0)) : z(0);
  const avc1 = box('avc1', z(6), u16(1), z(16), u16(w), u16(h), u32(0x480000), u32(0x480000), z(4), u16(1), z(32), u16(24), u16(0xFFFF), box('avcC', avcc), colr, box('pasp', u32(1), u32(1)));
  const desc = (tag, ...b) => { const x = cat(b.flat()); return cat([u8(tag, 0x80 | x.length >> 21 & 127, 0x80 | x.length >> 14 & 127, 0x80 | x.length >> 7 & 127, x.length & 127), x]); };
  const mp4a = audio && box('mp4a', z(6), u16(1), z(8), u16(audio.channels), u16(16), z(4), u32(audio.rate * 65536 >>> 0), full('esds', 0, 0, desc(3, u16(0), u8(0), desc(4, u8(0x40, 0x15), u8(0, 0x18, 0), u32(256000), u32(192000), desc(5, audio.config)), desc(6, u8(2)))));
  const dinf = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), dur = Math.round(secs * TICK);
  const trak = (id, sound, ts, len, edit, minf) => box('trak', full('tkhd', 0, 3, u32(when), u32(when), u32(id), z(4), u32(dur), z(8), u16(0), u16(sound ? 1 : 0), u16(sound ? 0x100 : 0), z(2), MATRIX, u32(sound ? 0 : w * 65536), u32(sound ? 0 : h * 65536)),
    box('edts', full('elst', 0, 0, u32(1), u32(edit[0]), u32(edit[1]), u32(0x10000))), box('mdia', full('mdhd', 0, 0, u32(when), u32(when), u32(ts), u32(len), u16(0x55C4), z(2)), hdlr(sound ? 'soun' : 'vide', sound ? 'Sound' : 'Pictures'), box('minf', minf)));
  const moovFor = base => box('moov', full('mvhd', 0, 0, u32(when), u32(when), u32(TICK), u32(dur), u32(0x10000), u16(0x100), z(10), MATRIX, z(24), u32(audio ? 3 : 2)),
    trak(1, false, vts, video.length * S, [dur, -low], [full('vmhd', 0, 1, z(8)), dinf, box('stbl', full('stsd', 0, 0, u32(1), avc1), full('stts', 0, 0, runs(video.map(() => S))), ...(early ? [full('ctts', 0, 0, runs(off.map(v => v - low)))] : []), full('stss', 0, 0, (k => many([k.length, ...k]))(video.flatMap((v, i) => (v.key ? [i + 1] : [])))), stsc(va), full('stsz', 0, 0, u32(0), many([video.length, ...video.map(v => v.data.length)])), stco(va, base))]),
    ...(audio ? [trak(2, true, audio.rate, audio.packets.reduce((s, p) => s + p.n, 0), [Math.min(dur, Math.round(audio.samples / audio.rate * TICK)), audio.delay], [full('smhd', 0, 0, z(4)), dinf, box('stbl', full('stsd', 0, 0, u32(1), mp4a), full('stts', 0, 0, runs(audio.packets.map(p => p.n))), stsc(aa), full('stsz', 0, 0, u32(0), many([audio.packets.length, ...audio.packets.map(p => p.data.length)])), stco(aa, base))])] : []),
    ...(title ? [box('udta', full('meta', 0, 0, full('hdlr', 0, 0, z(4), txt('mdir'), txt('appl'), z(9)), box('ilst', box('\u00a9nam', box('data', u32(1), u32(0), txt(title))))))] : []));
  const ftyp = box('ftyp', txt('isom'), u32(512), txt('isom'), txt('iso2'), txt('avc1'), txt('mp41')), len = moovFor(0).length; if (at + 8 > 0xFFFFFFFF) throw new Error('the film is too long for one file'); const moov = moovFor(ftyp.length + len + 8);
  return new Blob([ftyp, moov, u32(at + 8), txt('mdat'), ...chunks], { type: 'video/mp4' });
}
