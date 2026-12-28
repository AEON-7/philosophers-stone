// THE PICTURE FRAME on the south wall: one sheet of paper behind glass, on which a drawing, a table of numbers or a picture hangs.  It knows nothing of
// conversations or cards: ui/study.js says what hangs there.  Everything is drawn by us on one canvas, once, when it changes; nothing runs while it hangs.
//   const f = pictureFrame({ q, gold, brass, dark, at: [x, y, z] })    f.fixed -> meshes for the room (they never move)    f.sheet -> the paper
//   f.hang(piece)   piece: { kind: 'drawing', name } | { kind: 'page', lines } | { kind: 'chart', chart } | { kind: 'picture', bitmap }, all with { title, source }     f.dispose()
import { THREE } from '../../../core/engine.js';
import { box, cyl, merge, place } from './parts.js';
import { PICTURES } from './board-pictures.js';
import { layPages } from '../../../lib/board-page.js';

export const FRAME = { w: 1.36, h: 0.92 };                                               // m: the paper one sees
const PAPER = '#f3eee1', INK = '#1c1814', SOFT = '#4a4238', GRID = '#cfc5ae', SERIES = ['#2f55b8', '#b8791a', '#1f8a70', '#7a4fb5', '#a8323a'];      // (checked for the colour-blind on this paper)
const PENS = { w: INK, y: '#9a6410', b: '#2f55b8', r: '#a8323a' }, SERIF = "'Cormorant Garamond', 'Times New Roman', serif";

/** A number as one writes it on an axis or beside a point. */
export function said(v) { if (!Number.isFinite(v)) return ''; const a = Math.abs(v); if (a && (a >= 1e7 || a < 1e-3)) return v.toExponential(1).replace('e+', 'e'); const d = a >= 100 || Number.isInteger(v) ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3; return Number(v.toFixed(d)).toLocaleString('en-GB', { maximumFractionDigits: d }).replace('-', '\u2212'); }
/** Clean steps for an axis that shows lo to hi. */
export function ticks(lo, hi, n = 5) { if (!(hi > lo)) { const d = Math.abs(lo) * 0.1 || 1; lo -= d; hi += d; } const raw = (hi - lo) / n, m = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * m).find(s => s >= raw * 0.999), a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, out = []; for (let i = 0; a + i * step <= b + step * 1e-6 && i < 40; i++) out.push(Number((a + i * step).toPrecision(12))); return out; }

const fit = (x, t, room, size, weight = '500', least = 0.7) => { let s = size; for (; s > size * least; s -= 1) { x.font = `${weight} ${s}px ${SERIF}`; if (x.measureText(t).width <= room) return t; } x.font = `${weight} ${s}px ${SERIF}`; let c = t; while (c.length > 2 && x.measureText(c + '…').width > room) c = c.slice(0, -1); return c === t ? t : c.trimEnd() + '…'; };
function sheetOf(x, W, H) { x.fillStyle = PAPER; x.fillRect(0, 0, W, H); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,250,236,.55)'); g.addColorStop(1, 'rgba(120,96,60,.10)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic'; x.textAlign = 'left'; }
/** Title above, source below: on every sheet. -> the room between them */
function words(x, W, H, { title = '', source = '' }) { const M = 48; x.fillStyle = INK; if (title) x.fillText(fit(x, title, W - 2 * M, 60, '600'), M, 84); x.fillStyle = SOFT; if (source) x.fillText(fit(x, source, W - 2 * M, 30, 'italic 600', 0.55), M, H - 28); return { x0: M, y0: title ? 118 : 44, x1: W - M, y1: H - (source ? 78 : 40) }; }

/** Strokes of the board (300 x 100, y down) in ink, as large as they fit. */
function inked(x, strokes, r) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const see = (px, py, m = 0) => { a = Math.min(a, px - m); b = Math.min(b, py - m); c = Math.max(c, px + m); d = Math.max(d, py + m); }; for (const s of strokes) if (Array.isArray(s)) for (const p of s) see(p[0], p[1]); else if (s.fill) see(...s.fill, s.r); else if (s.at) { see(s.at[0], s.at[1]); see(s.at[0] + (s.w || s.size), s.at[1] - s.size); }
  if (!(c > a)) return; const k = Math.min((r.x1 - r.x0) / (c - a), (r.y1 - r.y0) / (d - b)), ox = (r.x0 + r.x1) / 2 - (a + c) / 2 * k, oy = (r.y0 + r.y1) / 2 - (b + d) / 2 * k; x.lineCap = x.lineJoin = 'round';
  for (const s of strokes) { const col = PENS[s.col] || INK; x.globalAlpha = Math.min(1, (s.k ?? 1) * 0.94); if (Array.isArray(s)) { x.strokeStyle = col; x.lineWidth = Math.max(1.6, (s.wd || 0.3) * k * 1.15); x.setLineDash(s.dash ? [s.dash * k, s.dash * k] : []); x.beginPath(); s.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](ox + p[0] * k, oy + p[1] * k)); x.stroke(); } else if (s.fill) { x.fillStyle = col; x.beginPath(); x.arc(ox + s.fill[0] * k, oy + s.fill[1] * k, s.r * k, 0, 7); x.fill(); } else if (s.at) { x.fillStyle = col; x.font = `500 ${s.size * k * 1.45}px ${SERIF}`; x.fillText(s.sign, ox + s.at[0] * k, oy + s.at[1] * k); } }
  x.globalAlpha = 1; x.setLineDash([]);
}
const picture = (name) => (typeof PICTURES[name] === 'function' ? PICTURES[name]().strokes : []);

/** One scale up, bars from nought, thin lines, words in ink; names stand at the ends of the lines and, for two and more, in a legend. */
export function drawChart(x, W, H, c, o = {}) {
  const r = words(x, W, H, { title: c.title || o.title, source: o.source }), many = c.series.length > 1 && c.kind !== 'number' && c.kind !== 'table', S = c.kind === 'dots' ? c.series.slice(0, 3) : c.series.slice(0, 5);
  if (c.kind === 'number') { const v = c.series[0]?.v.find(Number.isFinite); x.fillStyle = INK; x.textAlign = 'center'; const t = said(v) + (c.unit ? ' ' + c.unit : ''); x.fillText(fit(x, t, r.x1 - r.x0, 190, '600', 0.3), W / 2, (r.y0 + r.y1) / 2 + 56); x.textAlign = 'left'; return; }
  if (c.kind === 'table') {
    const n = c.columns.length, rows = c.rows.slice(0, 10), w = (r.x1 - r.x0) / n, h = Math.min(66, (r.y1 - r.y0) / (rows.length + 1.4)), numeric = c.columns.map((_, i) => i > 0 && c.series.length && c.rows.every(q => !q[i] || /^[\s\d.,%+\-\u2212]+$/.test(q[i])));
    const put = (t, i, y, wgt, col) => { x.fillStyle = col; const s = fit(x, t, w - 18, Math.min(38, h * 0.62), wgt); x.textAlign = numeric[i] ? 'right' : 'left'; x.fillText(s, r.x0 + w * i + (numeric[i] ? w - 14 : 4), y); }; c.columns.forEach((t, i) => put(t, i, r.y0 + h * 0.7, '600', SOFT)); x.strokeStyle = GRID; x.lineWidth = 1.5;
    rows.forEach((q, j) => { const y = r.y0 + h * (j + 1); x.beginPath(); x.moveTo(r.x0, y); x.lineTo(r.x1, y); x.stroke(); q.forEach((t, i) => put(t, i, y + h * 0.7, '500', INK)); }); x.textAlign = 'left'; if (c.rows.length > rows.length) { x.fillStyle = SOFT; x.font = `italic 600 28px ${SERIF}`; x.fillText(`and ${c.rows.length - rows.length} more rows: the whole table is on the card`, r.x0, r.y1); } return;
  }
  let y0 = r.y0; if (many) { x.font = `600 33px ${SERIF}`; let px = r.x0; S.forEach((s, i) => { const t = fit(x, s.name, 300, 33, '600'), w = x.measureText(t).width + 76; if (px + w > r.x1) return; x.fillStyle = SERIES[i]; if (c.kind === 'line') x.fillRect(px, y0 + 12, 28, 6); else { x.beginPath(); x.roundRect(px + 3, y0 + 4, 21, 21, 4); x.fill(); } x.fillStyle = INK; x.fillText(t, px + 38, y0 + 26); px += w; }); y0 += 52; }
  const all = S.flatMap(s => s.v.filter(Number.isFinite)); let lo = Math.min(...all), hi = Math.max(...all); if (c.kind === 'bars' || (lo > 0 && lo < hi * 0.45)) lo = Math.min(0, lo); if (c.kind === 'bars') hi = Math.max(0, hi); const T = ticks(lo, hi, 4); lo = T[0]; hi = T[T.length - 1];
  x.font = `600 32px ${SERIF}`; const unit = c.unit || (S.length === 1 && S[0].name) || '';      // (one line or one row of bars alone: its column's name says what is measured)
  const left = r.x0 + Math.max(...T.map(t => x.measureText(said(t)).width)) + 16, foot = r.y1 - (c.x.name ? 82 : 44), top = y0 + (unit ? 46 : 16), Y = v => foot - (v - lo) / (hi - lo) * (foot - top), names = c.kind === 'line' && !many ? [] : c.kind === 'line' ? S.map(s => { const i = s.v.findLastIndex(Number.isFinite); return { s, y: i < 0 ? NaN : Y(s.v[i]) }; }) : [];
  const apart = names.length > 1 && names.every((a, i) => names.every((b, j) => i >= j || Math.abs(a.y - b.y) > 36)), right = r.x1 - (apart ? Math.min(250, Math.max(...names.map(n => x.measureText(n.s.name).width)) + 26) : 18); if (unit) { x.fillStyle = SOFT; x.fillText(unit, r.x0, y0 + 24); }
  x.lineWidth = 1.5; for (const t of T) { x.strokeStyle = t === 0 ? SOFT : GRID; x.beginPath(); x.moveTo(left, Y(t)); x.lineTo(r.x1, Y(t)); x.stroke(); x.fillStyle = SOFT; x.textAlign = 'right'; x.fillText(said(t), left - 14, Y(t) + 10); }
  const n = c.rows.length, under = (t, px, room) => { x.fillStyle = SOFT; x.textAlign = 'center'; x.fillText(fit(x, t, room, 32, '600', 0.6), px, foot + 36); x.font = `600 32px ${SERIF}`; }; if (c.x.name) { x.fillStyle = SOFT; x.textAlign = 'center'; x.fillText(c.x.name, (left + right) / 2, r.y1); }
  if (c.kind === 'bars') {
    const slot = (right - left) / n, each = Math.min(60, slot * 0.74 / S.length), gap = 4, few = n * S.length <= 14; c.x.words.forEach((t, i) => { if (n <= 10 || i % Math.ceil(n / 10) === 0) under(t, left + slot * (i + 0.5), slot * (n <= 10 ? 1 : Math.ceil(n / 10)) - 8); });
    S.forEach((s, j) => s.v.forEach((v, i) => { if (!Number.isFinite(v)) return; const px = left + slot * (i + 0.5) + (j - S.length / 2) * each + gap / 2, a = Y(0), b = Y(v), h = Math.abs(b - a), w = each - gap; x.fillStyle = SERIES[j]; x.beginPath(); x.roundRect(px, Math.min(a, b), w, Math.max(h, 1), v >= 0 ? [Math.min(6, h), Math.min(6, h), 0, 0] : [0, 0, Math.min(6, h), Math.min(6, h)]); x.fill(); if (few) { const t = said(v); x.font = `600 32px ${SERIF}`; if (x.measureText(t).width < each * 1.9 || S.length === 1) { x.fillStyle = INK; x.textAlign = 'center'; x.fillText(t, px + w / 2, v >= 0 ? b - 11 : b + 34); } } })); x.textAlign = 'left'; return;
  }
  const xv = c.x.v || c.x.words.map((_, i) => i), xt = c.x.v ? ticks(Math.min(...xv), Math.max(...xv), 5) : null, xa = xt ? Math.min(xv[0], xt[0]) : 0, xb = xt ? Math.max(...xv, ...xt) : Math.max(1, n - 1), X = v => left + 10 + (v - xa) / (xb - xa || 1) * (right - left - 20);
  if (xt) for (const t of xt) under(said(t), X(t), 120); else c.x.words.forEach((t, i) => { const k = Math.ceil(n / 7); if (i % k === 0) under(t, X(i), (right - left) / Math.min(n, 7) - 8); });
  S.forEach((s, j) => {
    if (c.kind === 'line') { x.strokeStyle = SERIES[j]; x.lineWidth = 6; x.lineJoin = x.lineCap = 'round'; x.beginPath(); let on = false; s.v.forEach((v, i) => { if (!Number.isFinite(v)) { on = false; return; } x[on ? 'lineTo' : 'moveTo'](X(xv[i]), Y(v)); on = true; }); x.stroke(); }       // (a gap stays a gap)
    const last = s.v.findLastIndex(Number.isFinite); s.v.forEach((v, i) => { if (!Number.isFinite(v) || (c.kind === 'line' && n > 16 && i !== last)) return; x.fillStyle = PAPER; x.beginPath(); x.arc(X(xv[i]), Y(v), 14, 0, 7); x.fill(); x.fillStyle = SERIES[j]; x.beginPath(); x.arc(X(xv[i]), Y(v), 10, 0, 7); x.fill(); });
    if (last >= 0 && c.kind === 'line') { x.fillStyle = INK; x.font = `600 33px ${SERIF}`; if (apart) { x.textAlign = 'left'; x.fillText(fit(x, s.name, r.x1 - right - 20, 33, '600', 0.6), X(xv[last]) + 22, Y(s.v[last]) + 10); } else if (!many) { x.textAlign = 'right'; x.fillText(said(s.v[last]), Math.min(X(xv[last]) + 12, r.x1), Y(s.v[last]) - 24); } }
  }); x.textAlign = 'left';
}

/** Draw a piece on a canvas of this size.  (Also for a test, and for the card's large view.) */
export function drawPiece(x, W, H, p) {
  sheetOf(x, W, H); const say = { title: p.title || '', source: p.source || '' };
  if (p.kind === 'chart') drawChart(x, W, H, p.chart, say); else if (p.kind === 'drawing') { const s = picture(p.name); inked(x, s, words(x, W, H, say)); }
  else if (p.kind === 'page') { const s = layPages(p.lines, { pictures: PICTURES })[0]?.acts.filter(a => a.k !== 'title').flatMap(a => a.strokes.map(q => (Array.isArray(q) ? Object.assign(q.map(z => z.slice()), { col: q.col || a.col, wd: q.wd || a.wd, k: q.k, dash: q.dash }) : { ...q, col: q.col || a.col }))) || []; inked(x, s, words(x, W, H, say)); }
  else if (p.kind === 'picture' && p.bitmap) { const b = p.bitmap, r = { x0: 34, y0: 34, x1: W - 34, y1: H - 70 }, k = Math.min((r.x1 - r.x0) / b.width, (r.y1 - r.y0) / b.height), w = b.width * k, h = b.height * k; x.imageSmoothingQuality = 'high'; x.drawImage(b, (W - w) / 2, (r.y0 + r.y1 - h) / 2, w, h); x.fillStyle = SOFT; x.textAlign = 'center'; x.fillText(fit(x, [p.title, p.source].filter(Boolean).join('. '), W - 90, 30, 'italic 600'), W / 2, H - 26); x.textAlign = 'left'; }
}

export function pictureFrame({ q, gold, brass, dark, at }) {
  const [X, Y, Z] = at, { w, h } = FRAME, rail = (parts, t, d, z, o) => { for (const s of [-1, 1]) { const a = box(w + 2 * (o + t), t, d); place(a, [X, Y + s * (h / 2 + o + t / 2) - t / 2, Z - z]); const b = box(t, h + 2 * o, d); place(b, [X + s * (w / 2 + o + t / 2), Y - h / 2 - o, Z - z]); parts.push(a, b); } };
  const g = [], b = [], k = []; rail(g, 0.055, 0.05, 0.028, 0.045); rail(k, 0.030, 0.034, 0.020, 0.015); rail(g, 0.015, 0.042, 0.024, 0); const back = box(w + 0.18, h + 0.18, 0.02); place(back, [X, Y - h / 2 - 0.09, Z - 0.010]); k.push(back);      // gold, a dark hollow, a gold edge
  { const t = cyl(0.014, 0.014, 0.62, 14); place(t, [X - 0.31, Y + h / 2 + 0.235, Z - 0.20], [0, 0, -Math.PI / 2]); b.push(t); for (const s of [-1, 1]) { const a = cyl(0.006, 0.006, 0.20, 8); place(a, [X + s * 0.2, Y + h / 2 + 0.235, Z], [-Math.PI / 2, 0, 0]); b.push(a); } const pl = box(0.34, 0.036, 0.008); place(pl, [X, Y - h / 2 - 0.097, Z - 0.054]); b.push(pl); }
  const metal = (l, m) => { const o = new THREE.Mesh(merge(l), m); o.castShadow = false; o.receiveShadow = true; return o; }, fixed = [metal(g, gold), metal(b, brass), metal(k, dark)], glow = new THREE.Mesh((() => { const s = box(0.58, 0.004, 0.010); place(s, [X, Y + h / 2 + 0.219, Z - 0.20]); return s; })(), new THREE.MeshBasicMaterial({ color: 0xffdcb0 })); glow.name = 'frame-lamp'; fixed.push(glow);
  const W = q > 1 ? 1536 : q ? 1280 : 1024, H = Math.round(W * h / w), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), base = 1280, map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  // the paper is lit by its own lamp only (it hangs in the dark corner beside the stove): brighter above, where the lamp is
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.62, 0.55, 0.45) })); sheet.position.set(X, Y, Z - 0.024); sheet.rotation.y = Math.PI; sheet.name = 'picture-sheet'; { const col = new Float32Array(12), y = sheet.geometry.attributes.position; for (let i = 0; i < 4; i++) col.fill(y.getY(i) > 0 ? 1.0 : 0.52, i * 3, i * 3 + 3); sheet.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); sheet.material.vertexColors = true; }
  let on = null;
  return { fixed, sheet, get piece() { return on; }, hang(p) { on = p; x.setTransform(W / base, 0, 0, W / base, 0, 0); drawPiece(x, base, H * base / W, p); map.needsUpdate = true; }, dispose() { map.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); } };
}
