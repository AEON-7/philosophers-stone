#!/usr/bin/env node
// Draws the skin of the Sphinx (tools/lion-form.mjs) and writes it for the page: web/assets/thoth/lion-{body,head,face,low,far}.bin.  Run it again after a change of the form; tests/js/lion.test.mjs compares.
// A file: "LION" + parts (u32), then per part: corners, indices (u32), the box (6 f32); then positions (3 u16 each, within the box; padded to 4), and per corner 4 signed bytes twice:
// normal (3) + openness, paint (3) + 0; then the indices (u16, padded to 4).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { lionSkin, paint, open } from './lion-form.mjs';
export const SIZES = { near: [0.062, 0.0235, 0.0122], low: [0.10, 0.042, 0.019], far: [0.165, 0.075, 0.042] };
export function bake(name, writePart) {
  const parts = lionSkin(...SIZES[name]), head = [], bufs = [];
  for (const { p, n, i } of parts) {
    const c = p.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; if (c > 65535) throw new Error(name + ': too many corners for short indices: ' + c); for (let k = 0; k < p.length; k++) { lo[k % 3] = Math.min(lo[k % 3], p[k]); hi[k % 3] = Math.max(hi[k % 3], p[k]); }
    const P = new Uint16Array(c * 3 + (c * 3) % 2), Q = new Int8Array(c * 8), I = new Uint16Array(i.length + i.length % 2); I.set(i); for (let k = 0; k < c * 3; k++) P[k] = Math.round((p[k] - lo[k % 3]) / (hi[k % 3] - lo[k % 3]) * 65535);
    for (let k = 0; k < c; k++) { const [x, y, z] = [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], m = [n[k * 3], n[k * 3 + 1], n[k * 3 + 2]], q = paint(x, y, z); Q.set([...m.map(v => Math.round(v * 127)), Math.round(open(x, y, z, m) * 127), Math.round(q[0] * 127), Math.round(q[1] * 127), Math.round(q[2] * 127), 0], k * 8); }
    const h = Buffer.alloc(32); h.writeUInt32LE(c, 0); h.writeUInt32LE(i.length, 4); [...lo, ...hi].forEach((v, k) => h.writeFloatLE(v, 8 + k * 4)); head.push(h); bufs.push(Buffer.from(P.buffer), Buffer.from(Q.buffer), Buffer.from(I.buffer));
  }
  if (writePart && name === 'near') {
    const names = ['body', 'head', 'face'];
    head.forEach((header, i) => writePart(names[i], Buffer.concat([Buffer.from('LION\x01\0\0\0'), header, ...bufs.slice(i * 3, i * 3 + 3)])));
  }
  const a = Buffer.alloc(8); a.write('LION'); a.writeUInt32LE(parts.length, 4); return Buffer.concat([a, ...head, ...bufs]);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'assets', 'thoth'); fs.mkdirSync(out, { recursive: true });
  const write = (name, bytes) => fs.writeFileSync(path.join(out, `lion-${name}.bin`), bytes);
  for (const n of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SIZES)) { const t = Date.now(), b = bake(n, write); if (n !== 'near') write(n, b); console.log(`lion-${n}.bin`, (b.length / 1024).toFixed(0) + ' kB', 'triangles', [0, 1, 2].map(k => b.readUInt32LE(8 + k * 32 + 4) / 3).join(' + '), ((Date.now() - t) / 1000).toFixed(1) + ' s'); }
}
