// THE PEN: pure bookkeeping of what stands on a pane, in metres from its upper left corner, x to the right and y down.  It knows no three.js and no
// browser: a layout writes with it, the test in node reads what was written, and ink.js / marks.js carry the numbers to the graphics chip.
export const INK = 15, MARK = 15;                         // numbers for one letter, for one mark
const lin = c => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }, rgb = h => [lin(h >> 16), lin(h >> 8 & 255), lin(h & 255)];
/** The colours of the glass.  Words are parchment or quiet; the four colours of data are marks and never words (gold = he, blue = guests and roads,
 *  teal = programs and agents, red = did not go through, or waits for him). */
export const COLOR = Object.fromEntries(Object.entries({ word: 0xf1e8d4, quiet: 0xc9c0ab, faint: 0x7f7a70, gold: 0xcc8c20, bright: 0xe7c97a, blue: 0x5a97e6, red: 0xe26a50, teal: 0x34a78e, night: 0x0b1330, card: 0x14204a, lane: 0x0d1738, violet: 0x7a5cd0, wood: 0x2a1a10, black: 0x04060f }).map(([k, v]) => [k, rgb(v)]));
export const SHAPE = { box: 0, ring: 1, disc: 2, glow: 3 };

/** metrics: { has(face, ch), advance(face, ch) in ems, cell(face, ch) -> { u, v, du, dv, x, y, w, h } in ems }.  Faces: 'head' (Cinzel), 'text' (Cormorant), 'mono'. */
export function createPen(metrics, pane, { w, h, letters = 900, marks = 400 }) {
  const ink = [], mark = []; let cut = 0;
  const width = (s, size, face = 'text') => { let x = 0; for (const c of s) x += metrics.advance(face, c); return x * size; };
  const fit = (s, size, face, max) => { s = String(s ?? ''); if (!(max > 0) || width(s, size, face) <= max) return s; const chars = [...s], dot = metrics.advance(face, '…') * size; let x = 0, i = 0; for (; i < chars.length; i++) { const a = metrics.advance(face, chars[i]) * size; if (x + a + dot > max) break; x += a; } return chars.slice(0, i).join('').trimEnd() + '…'; };
  const pen = {      // dim: how strong all that follows is drawn (an old look is half as strong)
    w, h, pane, width, fit, get letters() { return ink.length / INK; }, get marks() { return mark.length / MARK; }, get cut() { return cut; }, ink, mark, said: [], dim: 1, grow(n) { letters += n; marks += 4; },
    /** One line of words, its foot on y.  o: { size, face, color, alpha, align: 'left' | 'right' | 'middle', max }.  Returns its width. */
    text(x, y, s, { size = 0.06, face = 'text', color = 'word', alpha = 1, align = 'left', max = 0 } = {}) {
      s = fit(s, size, face, max); const W = width(s, size, face), c = COLOR[color] || COLOR.word; let at = align === 'right' ? x - W : align === 'middle' ? x - W / 2 : x; pen.said.push({ s, x: at, y, w: W, size, face, color });
      for (const ch of s) { const a = metrics.advance(face, ch) * size; if (ch !== ' ' && ch !== '\u00a0') { if (ink.length >= letters * INK) { cut++; at += a; continue; } const g = metrics.cell(face, ch); ink.push(at + g.x * size, y - g.y * size, g.w * size, g.h * size, g.u, g.v, g.du, g.dv, c[0], c[1], c[2], alpha * pen.dim, pane, size, 0); } at += a; }
      return W;
    },
    /** Words over several lines; returns the foot of the last one. */
    wrap(x, y, s, { size = 0.06, lines = 3, lead = 1.22, width: max, ...o } = {}) {
      const all = String(s ?? '').split(/\s+/).filter(Boolean), rows = []; let row = '';
      for (let i = 0; i < all.length; i++) { const t = row ? row + ' ' + all[i] : all[i]; if (row && width(t, size, o.face) > max) { if (rows.length === lines - 1) { row = row + ' ' + all.slice(i).join(' '); break; } rows.push(row); row = all[i]; } else row = t; } if (row) rows.push(row);
      rows.forEach((r, i) => pen.text(x, y + i * size * lead, r, { size, max, ...o })); return y + Math.max(0, rows.length - 1) * size * lead;
    },
    put(shape, cx, cy, hw, hh, { color = 'gold', alpha = 1, radius = 0, line = 0, angle = 0, part = 1, keep = 0 } = {}) { if (mark.length >= marks * MARK) { cut++; return; } const c = Array.isArray(color) ? color : COLOR[color] || COLOR.gold; mark.push(cx, cy, hw, hh, shape, radius, line, angle, c[0], c[1], c[2], alpha * pen.dim, pane, part, keep); },
    box(x, y, W, H, o) { pen.put(SHAPE.box, x + W / 2, y + H / 2, W / 2, H / 2, o); },
    ring(x, y, r, o) { pen.put(SHAPE.ring, x, y, r, r, { line: r * 0.12, ...o }); },
    disc(x, y, r, o) { pen.put(SHAPE.disc, x, y, r, r, o); },
    glow(x, y, r, o) { pen.put(SHAPE.glow, x, y, r, r, o); },
    line(x1, y1, x2, y2, { w: t = 0.006, ...o } = {}) { pen.put(SHAPE.box, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) / 2, t / 2, { angle: Math.atan2(y2 - y1, x2 - x1), keep: 1, ...o }); },
  };
  return pen;
}
