// FILES to take away: STL and 3MF for a printer's own program, and the GLB the Workshop shows.  Millimetres, z up.
const enc = new TextEncoder();
/** Binary STL, all parts in one. */
export function writeSTL(parts, title = '') {
  const n = parts.reduce((s, m) => s + m.t.length / 3, 0), u = new Uint8Array(84 + n * 50), d = new DataView(u.buffer), head = ('made in the workshop, millimetres: ' + title).replace(/[^\x20-\x7e]/g, '?').slice(0, 79); for (let i = 0; i < head.length; i++) u[i] = head.charCodeAt(i); d.setUint32(80, n, true); let o = 84;
  for (const { p, t } of parts) for (let i = 0; i < t.length; i += 3) { const v = [0, 1, 2].map(k => [0, 1, 2].map(c => Math.fround(p[t[i + k] * 3 + c]))), a = v[1].map((x, c) => x - v[0][c]), b = v[2].map((x, c) => x - v[0][c]), nn = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...nn) || 1; for (const x of [...nn.map(x => x / l), ...v.flat()]) { d.setFloat32(o, x, true); o += 4; } o += 2; }
  return u;
}
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
export const crc32 = u => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A zip that packs nothing together: { name: Uint8Array | string }.  Its times are fixed, so that the same thing gives the same bytes. */
export function zip(files) {
  const parts = [], dir = []; let at = 0; for (const [name, data] of Object.entries(files)) {
    const n = enc.encode(name), b = typeof data === 'string' ? enc.encode(data) : data, c = crc32(b), h = new Uint8Array(30 + n.length), d = new DataView(h.buffer); d.setUint32(0, 0x04034b50, true); d.setUint16(4, 20, true); d.setUint16(6, 0x0800, true); d.setUint16(12, 0x21, true); d.setUint32(14, c, true); d.setUint32(18, b.length, true); d.setUint32(22, b.length, true); d.setUint16(26, n.length, true); h.set(n, 30);
    const e = new Uint8Array(46 + n.length), g = new DataView(e.buffer); g.setUint32(0, 0x02014b50, true); g.setUint16(4, 20, true); g.setUint16(6, 20, true); g.setUint16(8, 0x0800, true); g.setUint16(14, 0x21, true); g.setUint32(16, c, true); g.setUint32(20, b.length, true); g.setUint32(24, b.length, true); g.setUint16(28, n.length, true); g.setUint32(42, at, true); e.set(n, 46); parts.push(h, b); dir.push(e); at += h.length + b.length; }
  const size = dir.reduce((s, e) => s + e.length, 0), end = new Uint8Array(22), d = new DataView(end.buffer); d.setUint32(0, 0x06054b50, true); d.setUint16(8, dir.length, true); d.setUint16(10, dir.length, true); d.setUint32(12, size, true); d.setUint32(16, at, true); return joined([...parts, ...dir, end]);
}
const joined = list => { const o = new Uint8Array(list.reduce((s, b) => s + b.length, 0)); let at = 0; for (const b of list) { o.set(b, at); at += b.length; } return o; };
const xml = s => String(s).replace(/[^\t\n\x20-\ud7ff\ue000-\ufffd]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = v => { const s = v.toFixed(5).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
/** 3MF: one object for each part, in millimetres, under its own name. */
export function write3MF(parts, title = '') {
  const objects = parts.map((m, i) => { const v = [], t = []; for (let k = 0; k < m.p.length; k += 3) v.push(`<vertex x="${num(m.p[k])}" y="${num(m.p[k + 1])}" z="${num(m.p[k + 2])}"/>`); for (let k = 0; k < m.t.length; k += 3) t.push(`<triangle v1="${m.t[k]}" v2="${m.t[k + 1]}" v3="${m.t[k + 2]}"/>`); return `<object id="${i + 1}" type="model" name="${xml(m.name)}"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>`; });
  return zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    '3D/3dmodel.model': `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${xml(title)}</metadata><resources>${objects.join('')}</resources><build>${parts.map((_, i) => `<item objectid="${i + 1}"/>`).join('')}</build></model>`,
  });
}
/** The shape as the Workshop keeps it: one node a part, under its name, points once, in millimetres with z up; the root turns and scales it for other programs. */
export function writeGLB(parts) {
  const bufs = [], views = [], acc = [], meshes = [], mats = [], nodes = [{ name: 'thing', matrix: [0.001, 0, 0, 0, 0, 0, -0.001, 0, 0, 0.001, 0, 0, 0, 0, 0, 1], children: parts.map((_, i) => i + 1) }]; let at = 0;
  const put = (a, target) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - u.length % 4) % 4; views.push({ buffer: 0, byteOffset: at, byteLength: u.length, target }); bufs.push(u, new Uint8Array(pad)); at += u.length + pad; return views.length - 1; };
  for (const m of parts) {
    const p = Float32Array.from(m.p), few = p.length / 3 < 65536, t = few ? Uint16Array.from(m.t) : m.t, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; p.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
    acc.push({ bufferView: put(p, 34962), componentType: 5126, count: p.length / 3, type: 'VEC3', min: lo, max: hi }, { bufferView: put(t, 34963), componentType: few ? 5123 : 5125, count: t.length, type: 'SCALAR' }); let k = mats.findIndex(x => x.name === m.look); if (k < 0) k = mats.push({ name: m.look || 'plain' }) - 1; meshes.push({ name: m.name, primitives: [{ attributes: { POSITION: acc.length - 2 }, indices: acc.length - 1, material: k }] }); nodes.push({ name: m.name, mesh: meshes.length - 1 });
  }
  const json = enc.encode(JSON.stringify({ asset: { version: '2.0', generator: 'the workshop', extras: { frame: 'mm-zup' } }, scene: 0, scenes: [{ nodes: [0] }], nodes, meshes, materials: mats, accessors: acc, bufferViews: views, buffers: [{ byteLength: at }] })), jp = (4 - json.length % 4) % 4, head = new DataView(new ArrayBuffer(20)), bh = new DataView(new ArrayBuffer(8));
  head.setUint32(0, 0x46546c67, true); head.setUint32(4, 2, true); head.setUint32(8, 28 + json.length + jp + at, true); head.setUint32(12, json.length + jp, true); head.setUint32(16, 0x4e4f534a, true); bh.setUint32(0, at, true); bh.setUint32(4, 0x004e4942, true); return joined([new Uint8Array(head.buffer), json, new Uint8Array(jp).fill(32), new Uint8Array(bh.buffer), ...bufs]);
}
