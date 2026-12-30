// The film of a performance (docs/MUSIC-HALL.md): where the cameras go, how the director cuts, how the hands are laid, and the two files (web/js/film/, web/js/music/hands.js).   node --test tests/js/film.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CAMERAS, NAMES, NOBODY, place, wayOf, share, speedOf } from '../../web/js/film/cameras.js';
import { direct, LOOKS, LEAD, FADE, EARLY, SHORTEST, apart } from '../../web/js/film/director.js';
import { webm } from '../../web/js/film/webm.js';
import { mp4 } from '../../web/js/film/mp4.js';
import { cavea, columnAngles, windows, polar, RV, RW, RO, SR0, RC, YC, TOP, KEYS, stringFoot, stringHead, WINDOW } from '../../web/js/world/places/musichall/plan.js';

const strings = KEYS.map(k => [stringFoot(k), stringHead(k)]), near = (p, a, b) => { const d = b.map((v, i) => v - a[i]), l2 = d.reduce((s, v) => s + v * v, 0), t = Math.max(0, Math.min(1, p.reduce((s, v, i) => s + (v - a[i]) * d[i], 0) / l2)); return Math.hypot(...p.map((v, i) => v - a[i] - t * d[i])); };
test('no camera goes through a wall, a column, the seats, the console, a string or the head of who plays', () => {
  for (const n of NAMES) for (const alone of [false, true]) for (let i = 0; i <= 60; i++) {
    const c = place(n, i / 60, { ...NOBODY, head: [0.40, 1.62, -0.60], key: 1 + i / 20, alone }), [x, y, z] = c.pos, r = Math.hypot(x, z), a = Math.atan2(z, x), at = `${n} at ${i}/60: ${c.pos.map(v => v.toFixed(2))}`;
    assert.ok(c.pos.every(Number.isFinite) && c.look.every(Number.isFinite), at); if (r > SR0) assert.ok(y > (r < RW ? cavea(x, z) : TOP) + 0.35, at + ' lies in the seats'); else assert.ok(y > 0.75, at + ' lies on the floor');
    for (const b of columnAngles) { const [cx, cz] = polar(b, RV); assert.ok(Math.hypot(x - cx, z - cz) > 0.6, at + ' stands in a column'); }
    if (r > RW - 0.35 && r < RO + 0.35) assert.ok(windows.some(w => Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w))) * r < WINDOW.w / 2 - 0.3), at + ' stands in the wall');
    if (y < 1.62) assert.ok(r < 0.7 || r > 1.6, at + ' stands in the console'); assert.ok(Math.hypot(x - 0.40, y - 1.62, z + 0.60) > 0.7, at + ' is too near to the head');
    if (r < 7) assert.ok(Math.min(...strings.map(([p, q]) => near(c.pos, p, q))) > 0.12, at + ' touches a string'); assert.ok(y < YC, at); void RC;
  }
});
test('a camera never hurries', () => { for (const n of NAMES) for (const s of [2.2, 4, 8]) { const k = share(n, s); assert.ok(k > 0 && k <= 1); assert.ok(1.5 * wayOf(n) * k / s <= speedOf(n) + 1e-6, n); } });

const piece = (bars, sure = true, bpm = 84) => { const b = 60 / bpm, notes = []; for (let i = 0; i < bars * 8; i++) notes.push({ at: i * b / 2, dur: b / 2, note: 45 + (i * 5) % 30, vel: 0.4 + (i % 8 === 0 ? 0.3 : 0), part: 'keys' }); return { notes, seconds: bars * 4 * b + 2, bars: { bpm, first: 0, beats: 4, sure } }; };
test('the director: whole, without a gap, no camera twice, on the bar', () => {
  for (const look of Object.keys(LOOKS)) for (let seed = 1; seed <= 40; seed++) for (const person of [false, true]) for (const [bars, sure] of [[1, true], [4, true], [12, true], [40, false]]) {
    const p = piece(bars, sure), l = direct(p, { look, seed, person }), end = LEAD + p.seconds + FADE, bar = 4 * 60 / 84, tag = `${look} ${seed} ${person} ${bars}`; let at = 0;
    assert.deepEqual(l, direct(p, { look, seed, person })); if (bars >= 12) assert.ok(l.some(s => CAMERAS[s.cam].kind === 'hands'), tag + ': nobody sees the keys being played'); l.forEach((s, i) => { assert.ok(Math.abs(s.at - at) < 0.01, tag); at = s.at + s.len; if (l.length > 1) assert.ok(s.len >= SHORTEST - 0.01, tag + ' ' + s.len); assert.ok(person || !CAMERAS[s.cam].person, tag); if (i && l[i - 1].cam !== 'wide' && s.cam !== 'wide') { assert.notEqual(s.cam, l[i - 1].cam, tag); assert.ok(apart(s.cam, l[i - 1].cam) >= 30 || s.cam === 'orbit-back' || s.cam === 'shoulder', tag + ` ${l[i - 1].cam} ${s.cam}`); } });
    assert.ok(Math.abs(at - end) < 0.02, tag); assert.equal(l[0].cam, 'wide'); assert.equal(l.at(-1).cam, 'wide');
    if (sure && bars === 12) { const on = l.slice(1).filter(s => { const k = (s.at + EARLY - LEAD) / bar; return Math.abs(k - Math.round(k)) < 0.01; }).length; assert.ok(on >= (l.length - 1) * 0.6, `${tag}: ${on} of ${l.length - 1} cuts on a bar`); }
  }
});
test('nothing played, very short, very long: always a film', () => { for (const t of [{ notes: [], seconds: 0.4 }, { notes: [], seconds: 30 }, piece(200)]) { const l = direct(t, {}); assert.ok(l.length); assert.ok(Math.abs(l.at(-1).at + l.at(-1).len - LEAD - t.seconds - FADE) < 0.05); } });


// ---- the files.  WebM is read back by our own few lines; both are read by ffprobe where there is one.
const has = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }), enc = has.status === 0 ? has.stdout : '';
const run = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stderr; };
const probe = f => JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', f], { encoding: 'utf8' }).stdout);
test('MP4: H.264 and AAC lie in it as they were made, and what the encoder put before the sound is cut', { skip: !/libx264/.test(enc) || !/ aac /.test(enc) ? 'no ffmpeg with H.264 here' : false }, async () => {
  const d = mkdtempSync(path.join(process.env.TMPDIR || tmpdir(), 'film-')); try {
    run('-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=2', '-c:v', 'libx264', '-bf', '0', '-g', '30', '-pix_fmt', 'yuv420p', '-bsf:v', 'h264_mp4toannexb', '-f', 'h264', d + '/v.h264'); run('-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=2', '-ac', '2', '-c:a', 'aac', '-b:a', '128k', '-f', 'adts', d + '/a.adts');
    const raw = readFileSync(d + '/v.h264'), nal = []; let at = -1; for (let i = 0; i + 3 <= raw.length; i++) if (raw[i] === 0 && raw[i + 1] === 0 && raw[i + 2] === 1) { if (at >= 0) nal.push(raw.subarray(at, raw[i - 1] === 0 ? i - 1 : i)); at = i + 3; i += 2; } nal.push(raw.subarray(at));
    const sps = nal.find(n => (n[0] & 31) === 7), pps = nal.find(n => (n[0] & 31) === 8), u16 = n => [n >> 8, n & 255], avcc = Uint8Array.from([1, sps[1], sps[2], sps[3], 0xFF, 0xE1, ...u16(sps.length), ...sps, 1, ...u16(pps.length), ...pps]), video = nal.filter(n => [1, 5].includes(n[0] & 31) && n[1] & 0x80).map((n, i) => { const b = new Uint8Array(4 + n.length); new DataView(b.buffer).setUint32(0, n.length); b.set(n, 4); return { data: b, key: (n[0] & 31) === 5, pts: i }; });
    const ad = readFileSync(d + '/a.adts'), packets = []; for (let i = 0; i < ad.length;) { const n = (ad[i + 3] & 3) << 11 | ad[i + 4] << 3 | ad[i + 5] >> 5; packets.push({ data: Uint8Array.from(ad.subarray(i + 7, i + n)), n: 1024 }); i += n; }
    assert.equal(video.length, 60); const blob = mp4({ w: 320, h: 180, fps: 30, video, avcc, audio: { rate: 48000, channels: 2, config: Uint8Array.from([0x11, 0x90]), delay: 1024, samples: 96000, packets }, title: 'A piece' }), f = d + '/x.mp4'; writeFileSync(f, Buffer.from(await blob.arrayBuffer()));
    const p = probe(f), v = p.streams.find(s => s.codec_type === 'video'), a = p.streams.find(s => s.codec_type === 'audio'); assert.equal(v.codec_name, 'h264'); assert.equal(v.width, 320); assert.equal(v.avg_frame_rate, '30/1'); assert.equal(+v.nb_read_packets, 60); assert.equal(a.codec_name, 'aac'); assert.equal(+a.sample_rate, 48000); assert.ok(Math.abs(p.format.duration - 2) < 0.05, p.format.duration); assert.ok(Math.abs(a.duration - 2) < 0.03, a.duration);
    assert.equal(run('-i', f, '-f', 'null', '-'), ''); run('-i', f, '-map', '0:v', '-f', 'rawvideo', '-pix_fmt', 'gray', d + '/a.raw'); run('-i', d + '/v.h264', '-f', 'rawvideo', '-pix_fmt', 'gray', d + '/b.raw'); assert.ok(readFileSync(d + '/a.raw').equals(readFileSync(d + '/b.raw')), 'the pictures came back as they were');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('WebM: VP9 and Opus lie in it as they were made', { skip: !/libvpx-vp9/.test(enc) || !/libopus/.test(enc) ? 'no ffmpeg with VP9 here' : false }, async () => {
  const d = mkdtempSync(path.join(process.env.TMPDIR || tmpdir(), 'film-')); try {
    run('-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=2', '-c:v', 'libvpx-vp9', '-lag-in-frames', '0', '-auto-alt-ref', '0', '-g', '30', '-deadline', 'realtime', '-pix_fmt', 'yuv420p', '-f', 'ivf', d + '/v.ivf'); const iv = readFileSync(d + '/v.ivf'), video = []; for (let i = 32; i < iv.length;) { const n = iv.readUInt32LE(i); video.push({ data: Uint8Array.from(iv.subarray(i + 12, i + 12 + n)), key: video.length % 30 === 0, pts: video.length }); i += 12 + n; }
    run('-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=2', '-ac', '2', '-c:a', 'libopus', '-f', 'ogg', d + '/a.ogg'); const og = readFileSync(d + '/a.ogg'), pk = []; let part = []; for (let i = 0; i < og.length;) { const n = og[i + 26], seg = og.subarray(i + 27, i + 27 + n); let q = i + 27 + n; for (const s of seg) { part.push(og.subarray(q, q + s)); q += s; if (s < 255) { pk.push(Uint8Array.from(Buffer.concat(part))); part = []; } } i = q; }
    const head = pk[0], packets = pk.slice(2).map(data => ({ data, n: 960 })), skip = head[10] | head[11] << 8, blob = webm({ w: 320, h: 180, fps: 30, codec: 'V_VP9', video, audio: { rate: 48000, channels: 2, head, skip, packets }, seconds: 2, title: 'A piece' }), f = d + '/x.webm'; writeFileSync(f, Buffer.from(await blob.arrayBuffer()));
    const p = probe(f), v = p.streams.find(s => s.codec_type === 'video'), a = p.streams.find(s => s.codec_type === 'audio'); assert.equal(v.codec_name, 'vp9'); assert.equal(+v.nb_read_packets, video.length); assert.equal(a.codec_name, 'opus'); assert.ok(Math.abs(p.format.duration - 2) < 0.06, p.format.duration); assert.equal(p.format.tags?.title, 'A piece'); assert.equal(run('-i', f, '-f', 'null', '-'), '');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
