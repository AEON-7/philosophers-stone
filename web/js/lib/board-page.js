// HOW A PAGE OF THE BLACKBOARD IS LAID OUT: lines of the board's language in, strokes of chalk out.  Pure; tested in
// tests/js/board-page.test.mjs, seen with tools/board-sheet.mjs.
//
//   const lay = createLayout({ pictures });    lay.reply()  lay.block()       a new answer, a new block in it (they set the limits)
//   lay.line(text, { col, by })                one line; a sketch waits until its last line is known, because its curves share one scale
//   lay.flush()                                nothing more comes for now: what waited is laid
//   lay.acts    everything in the order the hand does it: { page, k: 'write' | 'title' | 'math' | 'sketch' | 'picture', strokes, col, wd }
//               and { page, k: 'turn', wipe }: a new page begins (wipe: with the cloth over the old one)
//   lay.open(page) go on writing on that page (open(page, true): the same answer goes on there, its share of pages and lines as it was)
//   lay.on      the page it writes on now              lay.lay(lines) a page that was kept: never more than the one
//   lay.pages   [{ title, acts, missed, lines, by, told }] (told: the lines a persona said, without his); an act also carries its page as `on`      layPages(lines, opts) -> pages, for a finished page
//
// The page is 300 wide and 100 high, x right, y down; one unit is two centimetres on the wall.  A stroke is [[x, y], …], which may carry
// its own col, wd, k, dash; or { fill: [x, y], r, col, k }; or { sign, at, size, w }, a letter the hand cannot write.
import { parse, DRAWS, LIMITS } from './board-talk.js';
import { handText, textWidth, wrapText } from './chalk-hand.js';
import { fitFormula } from './formula.js';
import { compile, splitPlot, samplePlot } from './expression.js';

export const PAGE = { w: 300, h: 100, top: 9, bottom: 94, left: [10, 146], right: [156, 290], title: 7, text: 5, label: 3.6, step: 9, sketch: 84 };
const shift = (s, dx, dy) => (Array.isArray(s) ? Object.assign(s.map(p => [p[0] + dx, p[1] + dy]), s.col && { col: s.col }, s.wd && { wd: s.wd }, s.k && { k: s.k }, s.dash && { dash: s.dash }) : s.fill ? { ...s, fill: [s.fill[0] + dx, s.fill[1] + dy] } : { ...s, at: [s.at[0] + dx, s.at[1] + dy] });
const styled = (pts, o) => Object.assign(pts, o);

export function createLayout({ pictures = {} } = {}) {
  const acts = [], pages = []; let page = null, cols = null, col = 0, wide = false, waiting = null, one = false, inBlock = 0, inReply = 0, count = 0, closed = false;

  function fresh(wipe) {
    const before = page; leave(); page = { title: '', acts: [], missed: 0, lines: [], by: '', strokes: 0 }; pages.push(page); inReply++; if (before) acts.push({ page: pages.length - 1, on: page, k: 'turn', wipe: !!wipe, strokes: [] }); cols = [{ y: PAGE.top, used: '' }, { y: PAGE.top, used: '' }]; col = 0; wide = false;
  }
  const leave = () => { if (page) page.at = { cols, col, wide, inReply, inBlock, closed }; };                 // where the hand stopped on it
  const mine = () => { if (!page) fresh(); return page; };
  /** Is there room for another page in this answer? */
  const turn = wipe => { if (page && !page.acts.length) return true; if (one) return false; if (inReply >= LIMITS.pages && !closed) { closed = true; } if (closed) return false; fresh(wipe); return true; };
  function put(k, strokes, o = {}) {
    if (closed || !strokes.length) return; const p = mine(); if (p.strokes + strokes.length > LIMITS.strokes) { p.missed++; return; }
    p.strokes += strokes.length; const act = { page: pages.indexOf(p), on: p, k, strokes, col: o.col || 'w', wd: o.wd || 0.3, line: count }; p.acts.push(act); acts.push(act);
  }
  const xs = () => (col ? PAGE.right : PAGE.left);
  /** Room for `h` units in the flow -> the y of its top, or null when the answer has used up its pages. */
  function room(h) {
    mine(); if (cols[col].y + h <= PAGE.bottom) return cols[col].y;
    if (col === 0 && !cols[1].used) { col = 1; return cols[1].y; }
    if (!turn(false)) return null; return cols[col].y;
  }

  function words(text, o) {
    for (const l of wrapText(text, PAGE.text, PAGE.left[1] - PAGE.left[0])) { const y = room(PAGE.step - 1); if (y === null) return miss(); const t = handText(l, PAGE.text); put('write', t.strokes.map(s => shift(s, xs()[0], y + 5.6)), o); cols[col].y = y + PAGE.step; cols[col].used ||= 'text'; }
  }
  function math(text, o) {
    for (const f of fitFormula(text, PAGE.text * 1.32, PAGE.left[1] - PAGE.left[0] - 3)) { if (f.missed) mine().missed += f.missed; if (!f.strokes.length) continue; const h = f.up + f.down + 3, y = room(h); if (y === null) return miss(); put('math', f.strokes.map(s => shift(s, xs()[0] + 3, y + 1 + f.up)), o); cols[col].y = y + Math.max(PAGE.step, h + 1.2); cols[col].used ||= 'text'; }
  }
  function title(text, o) {
    if (mine().acts.length && !turn(false)) return miss(); page.title ||= text; const full = PAGE.right[1] - PAGE.left[0]; let first = true;
    for (const l of wrapText(text, PAGE.title, full).slice(0, 2)) {
      const t = handText(l, PAGE.title), y = cols[0].y, base = y + (first ? 6.2 : 7.4), x = PAGE.left[0]; first = false; put('title', t.strokes.map(s => shift(s, x, base)), { ...o, wd: 0.38 });
      put('title', [[[x - 0.5, base + 3.1], [x + t.w * 0.3, base + 2.7], [x + t.w * 0.7, base + 3.2], [x + t.w + 1, base + 2.8]]], { ...o, wd: 0.32 }); cols[0].y = base + 6.4; if (t.w > PAGE.left[1] - PAGE.left[0]) wide = true;
    }
    cols[0].used ||= 'title'; if (wide) cols[1].y = cols[0].y;
  }
  /** The free column for a drawing: the right one, else the left one, else a new page. */
  function field(h = 40) {
    mine(); for (const c of [1, 0]) if ((!cols[c].used || cols[c].used === 'title') && PAGE.bottom - cols[c].y >= h && !(c === 1 && col === 1)) { if (c === 0 && cols[0].used !== 'title' && !cols[1].used) continue; cols[c].used = 'sketch'; const top = cols[c].y; cols[c].y = PAGE.bottom + 1; if (c === 0) col = 0; return { x: c ? PAGE.right : PAGE.left, top }; }
    if (!turn(false)) return null; cols[1].used = 'sketch'; const top = cols[1].y; cols[1].y = PAGE.bottom + 1; return { x: PAGE.right, top };
  }
  function picture(name, o) {
    const got = pictures[name] && (typeof pictures[name] === 'function' ? pictures[name]() : pictures[name]); if (!got) return miss(); const f = field(); if (!f) return miss();
    const [a, b, c, d] = got.box, w = f.x[1] - f.x[0], h = PAGE.bottom - f.top, k = Math.min(w / (c - a), h / (d - b), 2), x = f.x[0] + (w - k * (c - a)) / 2, y = f.top + (h - k * (d - b)) / 2, P = ([X, Y]) => [x + (X - a) * k, y + (Y - b) * k];
    put('picture', got.strokes.map(s => (Array.isArray(s) ? styled(s.map(P), { col: s.col, wd: s.wd * Math.min(1.25, Math.sqrt(k)), k: s.k, dash: s.dash }) : { ...s, fill: P(s.fill), r: s.r * k })), o);
  }

  /** Several drawing lines at once: they belong to one sketch, and its curves share one scale.  Every line of it is worked out first and drawn
   *  after, so that a word knows where all the lines will be and stands beside them, not on them. */
  function sketch(list) {
    const f = field(); if (!f) { list.forEach(miss); return; }
    const spots = []; lines(list, f, (k, strokes) => { for (const s of strokes) if (!Array.isArray(s)) { if (s.fill) spots.push(s.fill); } else for (let i = 1; i < s.length; i++) { const [a, b] = [s[i - 1], s[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.7)); for (let j = 0; j <= n; j++) spots.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } }, null);
    lines(list, f, put, clear(spots, f));
  }
  /** -> how far a word must step aside, [dx, dy], so that no line goes through it and no other word: the nearest free place, else the least crossed one. */
  function clear(spots, f) {
    const taken = [], L = f.x[0] - 2, R = f.x[1] + 2, T = f.top - 1, B = 99;
    return (x, y, w, h) => {
      let best = null, least = Infinity; const steps = [[0, 0]]; for (const d of [2, 3.5, 5, 7, 9]) steps.push([0, -d], [0, d], [d, 0], [-d, 0], [d, -d], [-d, -d], [d, d], [-d, d]); steps.push([-(w + 5), 0], [w / 2 + 2, 0], [-(w / 2 + 2), 0]);
      for (const [dx, dy] of steps) {
        const a = x + dx - 0.5, b = a + w + 1, c = y + dy - PAGE.label * 0.95, d = y + dy + h + PAGE.label * 0.3; if ((dx || dy) && (a < L || b > R + 1 || c < T || d > B)) continue;
        let n = 0; for (const [p, q] of spots) if (p > a && p < b && q > c && q < d) n++; for (const o of taken) if (a < o[2] && b > o[0] && c < o[3] && d > o[1]) n += 40;
        const cost = n + 0.4 * Math.hypot(dx, dy); if (cost < least) { least = cost; best = [dx, dy, [a, c, b, d]]; } if (!n) break;          // (the steps grow: the first free one is the nearest)
      }
      taken.push(best[2]); return best;
    };
  }
  /** The lines of a sketch, given to `put`; the words too, when `aside` says where there is room for them. */
  function lines(list, f, put, aside) {
    const S = Math.min(PAGE.sketch, PAGE.bottom - f.top), x0 = (f.x[0] + f.x[1] - S) / 2, y0 = f.top + (PAGE.bottom - f.top - S) / 2, X = x => x0 + x / 100 * S, Y = y => y0 + (100 - y) / 100 * S, box = [f.x[0] - 2, f.x[1] + 2];
    const word = (text, x, y, o, place = 'left') => {
      if (!text || !aside) return; const size = PAGE.label, most = box[1] - box[0], rows = (textWidth(text, size) > most ? wrapText(text, size, most) : [text]).slice(0, 3).map(l => [l, textWidth(l, size)]);
      const at = rows.map(([, lw]) => Math.max(box[0], Math.min(box[1] - lw, place === 'middle' ? x - lw / 2 : place === 'right' ? x - lw : x))), left = Math.min(...at), y0 = Math.max(f.top + 3, Math.min(98 - 5 * (rows.length - 1), y)), [dx, dy] = aside(left, y0, Math.max(...rows.map(([, lw], i) => at[i] + lw)) - left, 5 * (rows.length - 1));
      rows.forEach(([l], i) => put('sketch', handText(l, size).strokes.map(s => shift(s, at[i] + dx, y0 + dy + i * 5)), { ...o, wd: 0.26 }));
    };
    const plots = []; for (const p of list) if (p.k === 'plot') { const r = splitPlot(p.text), c = compile(r.expr), g = c && samplePlot(c.f, r.from, r.to); if (g) plots.push({ ...g, from: r.from, to: r.to, letter: c.letter, col: p.col }); else if (aside) miss(); }
    const from = Math.min(...plots.map(p => p.from)), to = Math.max(...plots.map(p => p.to)); let lo = Math.min(...plots.map(p => p.lo)), hi = Math.max(...plots.map(p => p.hi)); if (plots.length) { if (lo > 0 && lo < 0.6 * hi) lo = 0; if (hi < 0 && hi > 0.6 * lo) hi = 0; }
    const px = x => 8 + 84 * (x - from) / (to - from), py = y => 9 + 80 * (y - lo) / (hi - lo), ax = plots.length && lo < 0 && hi > 0 ? py(0) : plots.length ? (lo >= 0 ? 9 : 89) : 5, ay = plots.length && from < 0 && to > 0 ? px(0) : 8, tip = (a, b, o, n = 2.4) => { const t = Math.atan2(b[1] - a[1], b[0] - a[0]); put('sketch', [[a, b], [[b[0] + Math.cos(t + 2.6) * n, b[1] + Math.sin(t + 2.6) * n], b, [b[0] + Math.cos(t - 2.6) * n, b[1] + Math.sin(t - 2.6) * n]]], o); };
    const axes = list.find(p => p.k === 'axes'), short = v => { const a = Math.abs(v); return a === 0 ? '0' : (a >= 1e4 || a < 0.01 ? v.toExponential(0).replace('e+', 'e') : String(Number(v.toFixed(a < 1 ? 2 : a < 10 ? 1 : 0)))).replace('-', '−'); };
    if (axes || plots.length) {
      const o = { col: axes?.col, wd: 0.34 }; tip([X(plots.length ? 4 : ay - 4), Y(ax)], [X(98), Y(ax)], o); tip([X(ay), Y(plots.length ? 5 : ax - 4)], [X(ay), Y(97)], o);
      word(axes?.across || (plots[0]?.letter ?? ''), X(98), Y(ax) + 5.4, o, 'right'); word(axes?.up || '', X(ay) + 2.6, Y(97) + 2.6, o);
      if (plots.length) for (const v of [from, to]) if (Math.abs(px(v) - ay) > 6) { const x = X(px(v)); put('sketch', [[[x, Y(ax) - 1], [x, Y(ax) + 1]]], { ...o, wd: 0.26 }); if (v === from || !axes?.across) word(short(v), x, Y(ax) + (v === to ? 10 : 5.4), o, 'middle'); else word(short(v), x, Y(ax) - 2.2, o, 'middle'); }
    }
    const inks = ['y', 'b', 'r', 'w']; plots.forEach((p, i) => { for (const r of p.runs) put('sketch', [r.map(([x, y]) => [X(px(x)), Y(py(y))])], { col: p.col || inks[i % 4], wd: 0.46 }); });
    for (const p of list) {
      const o = { col: p.col, wd: 0.38 };
      if (p.k === 'line' || p.k === 'arrow') { const a = [X(p.at[0]), Y(p.at[1])], b = [X(p.to[0]), Y(p.to[1])]; if (p.k === 'arrow' && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1) { if (p.dashed) { put('sketch', [styled([a, b], { dash: 1.4 })], o); const t = Math.atan2(b[1] - a[1], b[0] - a[0]); put('sketch', [[[b[0] + Math.cos(t + 2.6) * 2.4, b[1] + Math.sin(t + 2.6) * 2.4], b, [b[0] + Math.cos(t - 2.6) * 2.4, b[1] + Math.sin(t - 2.6) * 2.4]]], o); } else tip(a, b, o); } else put('sketch', [p.dashed ? styled([a, b], { dash: 1.4 }) : [a, b]], o);
        if (p.word) { const flat = Math.abs(b[1] - a[1]) < 0.15 * Math.abs(b[0] - a[0]), steep = Math.abs(b[1] - a[1]) > 1.2 * Math.abs(b[0] - a[0]), up = (b[1] - a[1]) * (b[0] - a[0]) < 0; word(p.word, (a[0] + b[0]) / 2 + (flat ? 0 : steep ? 2 : up ? -1.5 : 1.5), (a[1] + b[1]) / 2 + (steep ? 1.4 : -1.8), o, flat ? 'middle' : steep ? 'left' : up ? 'right' : 'left'); } }
      else if (p.k === 'circle') { const x = X(p.at[0]), y = Y(p.at[1]), r = p.r / 100 * S; const runs = [[]]; for (let i = 0; i <= 60; i++) { const a = -1.9 + i / 60 * (Math.PI * 2 + 0.12), q = [x + Math.cos(a) * r * (1 + 0.012 * Math.sin(3 * a)), y + Math.sin(a) * r]; if (q[0] > box[0] - 2 && q[0] < box[1] + 2 && q[1] > f.top - 2 && q[1] < 98) runs[runs.length - 1].push(q); else if (runs[runs.length - 1].length) runs.push([]); }      // what goes over the edge of its place is not drawn
        put('sketch', runs.filter(l => l.length > 1), o); word(p.word, x, y + r + 4.6, o, 'middle'); }
      else if (p.k === 'dot') { const x = X(p.at[0]), y = Y(p.at[1]); put('sketch', [{ fill: [x, y], r: 0.9, col: p.col || 'w', k: 1 }, [[x - 0.5, y], [x + 0.2, y - 0.4], [x + 0.4, y + 0.4], [x - 0.4, y + 0.3]]], o); word(p.word, x + 2.4, y - 1.2, o); }
      else if (p.k === 'label') word(p.word, X(p.at[0]), Y(p.at[1]) + 1.4, o);
    }
  }
  function miss() { mine().missed++; }
  function flush() { if (waiting) { const l = waiting; waiting = null; sketch(l); } }

  return {
    acts, pages,
    /** A new answer: three pages are its share.  A new block in it: forty lines. */
    reply() { flush(); inReply = 0; closed = false; inBlock = 0; }, block() { flush(); inBlock = 0; }, flush,
    /** Turn to a fresh page by hand.  -> its number.  An empty page is not left behind, unless it is `used` (something is drawn on it by hand). */
    page(wipe, used) { flush(); closed = false; if (!page || page.acts.length || used) fresh(wipe); return pages.length - 1; },
    get on() { return page; },
    open(p, on) { flush(); if (p === page || !pages.includes(p)) return; leave(); page = p; ({ cols, col, wide } = p.at); if (on) ({ inReply, inBlock, closed } = p.at); else { closed = false; inReply = 0; inBlock = 0; } },
    lay(lines) { flush(); closed = false; if (!page || page.acts.length) fresh(); const p = page; one = true; inBlock = -1e6; for (const x of lines) this.line(x); flush(); one = false; inBlock = inReply = 0; closed = false; return p; },
    drop(p) { const i = pages.indexOf(p); if (i < 0) return; if (p === page) { waiting = null; leave(); page = null; } pages.splice(i, 1); },
    line(text, { col: ink = null, by = '' } = {}) {
      count++; inBlock++; mine(); if (inBlock > LIMITS.lines || closed) { miss(); return null; }
      const p = parse(text); if (p.k === 'bad') { miss(); return p; } if (p.cut) miss(); if (!p.col) p.col = ink;
      if (DRAWS.has(p.k)) { if (p.k === 'axes' && waiting?.some(q => q.k === 'axes')) flush(); (waiting ||= []).push(p); } else {
        const o = { col: p.col };
        // words between the lines of one drawing do not end it, unless they need its place
        if (p.k === 'write' && waiting) { flush(); words(p.text, o); } else { flush(); if (p.k === 'write') words(p.text, o); else if (p.k === 'title') title(p.text, o); else if (p.k === 'math') math(p.text, o); else if (p.k === 'picture') picture(p.name, o); else if (p.k === 'wipe' || p.k === 'page') { if (page.acts.length && !turn(p.k === 'wipe')) miss(); } }
      }
      page.lines.push(ink === 'b' && !/\((white|yellow|gold|blue|red|pink|orange|green)\)\s*$/i.test(text) ? String(text).slice(0, LIMITS.line - 7) + ' (blue)' : String(text).slice(0, LIMITS.line)); if (by && !page.by) page.by = by; else if (by && page.by && page.by !== by && !page.by.includes(by)) page.by += ' ' + by; if (by && by !== 'you') (page.told ||= []).push(page.lines[page.lines.length - 1]); return p;
    },
    get missed() { return pages.reduce((a, p) => a + p.missed, 0); }, get count() { return count; },
  };
}
export function layPages(lines, opts) { const l = createLayout(opts); for (const x of lines) l.line(x); l.flush(); return l.pages; }
