// THE TASK BOARD AND THE DESKS: the harness's cards and its helpers' lines as rectangles, letters and marks.  Pure, tested in node; the words come with the
// owner's answers.  A finished colour says nothing by itself: red is "waits for him" or "did not go through", and a word stands beside it.
import { emblem, initials, span, clock, nameOf, looking } from '../glass/layout.js';

export const COLS = ['plan', 'waiting', 'ready', 'work', 'review', 'blocked', 'done'];
const HEAD = 0.42, SILL = 0.16, LANE = 0.95, ROW = 0.32, CW = 0.70, CH = 0.29;

/** How many rows each lane gets.  Lanes with cards share the board by what they need; empty ones are strips. */
export function share(need, rows, strip = 0.5) {
  const out = need.map(n => (n ? 1 : strip)); let left = rows - out.reduce((a, b) => a + b, 0); for (;;) { let best = -1, most = 0; need.forEach((n, i) => { const lack = n - out[i]; if (n && lack > 0 && left >= 1) { const k = lack / out[i]; if (k > most) { most = k; best = i; } } }); if (best < 0) return out; out[best]++; left--; }
}
/** Every card with its place: { lanes: [{ id, title, y, h, n }], cells: [{ card, x, y, w }], more: [{ x, y, n }] }.  Nothing is lost: what does not fit is counted. */
export function arrange(B, w, h) {
  const all = [...B.cards, ...(B.done || []).flatMap(d => d.cards.map(c => ({ ...c, col: 'done' })))], extra = Object.fromEntries((B.done || []).map(d => [d.day, d.n - d.cards.length])), ids = [...B.lanes], known = new Set(ids.map(l => l.id)); if (all.some(c => !known.has(c.lane || '')) && !known.has('')) ids.push({ id: '', title: '' });
  const cw = (w - LANE) / COLS.length, wide = c => (c.swarm ? 2 : 1), cell = (l, k) => all.filter(c => ((known.has(c.lane || '') ? c.lane || '' : '')) === l && c.col === k), rowsOf = cs => { let r = 0, x = 0; for (const c of cs) { if (x + wide(c) > 2) { r++; x = 0; } x += wide(c); } return cs.length ? r + 1 : 0; };
  const need = ids.map(l => Math.max(...COLS.map(k => rowsOf(cell(l.id, k))))), rows = share(need, (h - HEAD - SILL) / ROW), out = { lanes: [], cells: [], more: [], cw }; let y = HEAD;
  ids.forEach((l, i) => { const H = rows[i] * ROW; out.lanes.push({ ...l, y, h: H, n: COLS.reduce((a, k) => a + (k === 'done' ? 0 : cell(l.id, k).length), 0), empty: !need[i] });
    COLS.forEach((k, j) => { const cs = cell(l.id, k), x0 = LANE + j * cw, cap = Math.floor(rows[i]); let r = 0, x = 0, put = 0; const spot = []; for (const c of cs) { if (x + wide(c) > 2) { r++; x = 0; } if (r >= cap) break; spot.push([c, r, x]); x += wide(c); put++; }
      let lost = cs.length - put; if (lost) while (spot.length && !(spot.length === 0) && spot[spot.length - 1][1] === cap - 1 && spot[spot.length - 1][2] + wide(spot[spot.length - 1][0]) > 1) { spot.pop(); lost++; break; }
      for (const [c, rr, xx] of spot) out.cells.push({ card: c, x: x0 + (cw - 2 * CW) / 3 + xx * (CW + (cw - 2 * CW) / 3), y: y + rr * ROW + (ROW - CH) / 2, w: wide(c) * CW + (wide(c) - 1) * (cw - 2 * CW) / 3, h: CH });
      if (lost) out.more.push({ x: x0 + cw * 0.75, y: y + (cap - 0.5) * ROW, n: lost, lane: l.id, col: k }); }); y += H; });
  out.unseen = Object.values(extra).reduce((a, b) => a + b, 0) + (B.more || 0); return out;
}
const RING = { plan: 'faint', waiting: 'faint', ready: 'blue', work: 'teal', review: 'gold', blocked: 'red', done: 'gold' };

function card(pen, { card: c, x, y, w, h }, D) {
  const { W, now, low } = D, far = !!pen.far, you = c.stop === 'you', gone = c.col === 'done', dim = c.stop === 'aside' || c.stop === 'paused', tint = dim || c.quiet ? 'faint' : c.stop && !you ? 'red' : RING[c.col], r = far ? 0.058 : 0.080, cx = x + (far ? 0.074 : 0.105), cy = y + h * 0.45, tx = x + (far ? 0.146 : 0.205), tw = w - (far ? 0.160 : 0.225);
  pen.box(x, y, w, h, { color: gone ? 'lane' : 'card', alpha: gone ? 0.8 : 0.95, radius: 0.014 }); pen.box(x, y, w, h, { color: you ? 'red' : c.col === 'work' ? 'teal' : 'quiet', alpha: you ? 0.95 : c.col === 'work' ? 0.7 : 0.22, radius: 0.014, line: you ? 0.007 : 0.004 });
  if (pen.far > 1) { pen.box(x, y, 0.035, h, { color: you ? 'red' : tint, radius: 0.012 }); if (c.who) pen.text(x + w / 2 + 0.015, y + h * 0.5 + 0.055, initials(c.who), { size: 0.155, face: 'head', align: 'middle', color: gone || dim ? 'quiet' : 'word' }); if (you) pen.disc(x + w - 0.065, y + 0.065, 0.035, { color: 'red' }); return; }      // across the hall: whose, and in what state; the titles come in front of the board
  const part = c.parts ? c.parts[0] / Math.max(1, c.parts[1]) : c.says ? c.says[0] / Math.max(1, c.says[1]) : 1; emblem(pen, cx, cy, r, far ? '' : c.who, { color: tint, part, quiet: gone });
  // from the stop before the whole board a card is its title, large; who has it, how far it is and since when come when one steps up to it
  if (far) pen.wrap(tx, y + 0.090, c.title, { size: 0.084, width: tw - (you ? 0.03 : 0), lines: low ? 2 : 3, lead: 1.0, color: gone || dim ? 'quiet' : 'word' });
  else {
    pen.wrap(tx, y + (low ? 0.085 : 0.068), c.title, { size: low ? 0.072 : 0.054, width: tw, lines: 2, lead: 1.08, color: gone || dim ? 'quiet' : 'word' });
    const S = W.states, note = c.stop ? W.stops[c.stop] : c.quiet ? `${S.quiet} ${span(now - (c.seen || c.since), W.time)}` : c.parts ? `${c.parts[0]} ${W.board.steps} ${c.parts[1]}` : c.says ? `${c.says[0]} ${W.board.steps} ${c.says[1]}` : c.since ? span(Math.max(1, now - c.since), W.time) : '';
    if (!low) { const n = pen.text(x + w - 0.024, y + h - 0.030, note, { size: 0.040, align: 'right', color: c.stop === 'you' ? 'word' : 'quiet', max: tw * 0.86 }); if (tw - n > 0.12) pen.text(tx, y + h - 0.030, nameOf(D, c.who) || W.board.nobody, { size: 0.040, color: 'quiet', max: tw - n - 0.03 }); }
  }
  if (you) { pen.disc(x + w - 0.035, y + 0.034, 0.021, { color: 'red' }); pen.ring(x + w - 0.035, y + 0.034, 0.012, { color: 'word', line: 0.003, alpha: 0.8 }); }
  if (c.priority > 0 && !gone) pen.box(x, y + h * 0.2, 0.007, h * 0.6, { color: 'gold', radius: 0.003 });
}
/** The card at a point of the board (metres from its upper left corner), or null. */
export function cardAt(D, w, h, x, y) { const B = D.board; if (!B?.cards) return null; return arrange(B, w, h).cells.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)?.card || null; }
/** The whole board on a pane of w x h. */
export function board(pen, D) {
  const { W, board: B } = D, { w, h } = pen, G = W.board; if (!B || (B.state !== 'live' && !B.cards)) { pen.text(w / 2, h * 0.5, !B ? (looking(D, 'board') ? W.looking : W.away) : B.state === 'none' ? G.none : G.failed, { size: 0.20, align: 'middle', color: 'quiet' }); return !!B && B.state === 'none'; }
  const A = arrange(B, w, h), { cw } = A;
  // nobody answers now: what stands here is an old look.  It says so where the eye begins, and all of it is half as strong
  if (B.old) { pen.text(0.09, 0.215, `${W.time.as_of} ${clock(B.at)}`, { size: 0.150, max: LANE - 0.12 }); if (!pen.far) pen.wrap(0.09, 0.295, W.away, { size: 0.062, width: LANE - 0.12, lines: 2, color: 'quiet' }); pen.dim = 0.45; }
  for (let j = 0; j < COLS.length; j++) { const x = LANE + j * cw, k = COLS[j], n = k === 'done' ? (B.done || []).reduce((a, d) => a + d.n, 0) : B.count?.[k] || 0; pen.text(x + 0.05, 0.29, W.columns[k], { size: 0.175, face: 'head', max: cw - 0.36 }); if (n) pen.text(x + cw - 0.07, 0.29, String(n), { size: 0.150, face: 'head', align: 'right', color: k === 'blocked' && B.waits ? 'word' : 'quiet' }); if (j) pen.line(x, 0.10, x, h - SILL, { w: 0.003, color: 'gold', alpha: 0.28 }); }
  pen.line(0.06, HEAD - 0.03, w - 0.06, HEAD - 0.03, { w: 0.006, color: 'gold', alpha: 0.8 });
  A.lanes.forEach((l, i) => { if (!l.empty && i % 2 === 0) pen.box(0.03, l.y, w - 0.06, l.h, { color: 'lane', alpha: 0.55, radius: 0.012 }); if (i) pen.line(0.06, l.y, w - 0.06, l.y, { w: 0.003, color: 'gold', alpha: 0.22 }); const s = l.empty ? (pen.far > 1 ? 0.122 : pen.far ? 0.092 : 0.080) : pen.far ? 0.120 : 0.105; pen.text(0.09, l.y + (l.empty ? l.h * 0.5 + 0.026 : 0.155), l.title || W.no_lane, { size: s, color: l.empty ? 'quiet' : 'word', alpha: l.empty ? 0.7 : 1, max: LANE - 0.12 }); });
  for (const c of A.cells) card(pen, c, D); for (const m of A.more) pen.text(m.x, m.y + 0.02, G.more.replace('%d', m.n), { size: 0.062, align: 'middle', color: 'quiet' });
  if (!A.cells.length) pen.text(LANE + (w - LANE) / 2, HEAD + (h - HEAD - SILL) / 2, G.empty, { size: 0.20, align: 'middle', color: 'quiet' });
  // near the board one half of its height is in view: the heads stand once more at its foot, where the ribbon of a made-up day leaves room
  if (!pen.far) { const free = x => !D.made_up || Math.abs(x + 0.35 - w / 2) > pen.width(W.made_up, 0.10) / 2 + 0.6; COLS.forEach((k, j) => { const x = LANE + j * cw + 0.05; if (free(x)) pen.text(x, h - 0.092, W.columns[k], { size: 0.070, face: 'head', color: 'quiet', max: cw - 0.36 }); }); for (const x of [2.45, 7.35]) pen.text(x, h - 0.022, W.press.card, { size: 0.056, color: 'quiet' }); }
  if (B.waits) { pen.disc(0.14, h - 0.075, 0.026, { color: 'red' }); pen.text(0.20, h - 0.045, `${B.waits} ${B.waits === 1 ? W.stops.you : G.waits}`, { size: pen.far > 1 ? 0.125 : 0.085 }); } if (A.unseen) pen.text(w - 0.10, h - 0.055, G.more.replace('%d', A.unseen), { size: 0.075, align: 'right', color: 'quiet' });
  return true;
}

const GLYPH = 0.0225, STEP = 0.030, LIT = { running: 'teal', thinking: 'teal', work: 'teal', quiet: 'faint', done: 'gold', stopped: 'faint', failed: 'red', limit: 'red', ended: 'faint', waiting: 'red' };
/** The helpers' lights stand in one row under the head: how far apart, and which one lies at a point of the desk (-1: none). */
const lightStep = (w, n) => Math.min(0.030, (w - 0.25) / n);
export function lightAt(w, a, x, y) { const n = a?.runs?.length || 0, step = lightStep(w, n), i = Math.round((x - 0.055) / step); return n > 1 && Math.abs(y - 0.137) < 0.022 && i >= 0 && i < n && Math.abs(x - 0.055 - i * step) < 0.02 ? i : -1; }
/** A desk from the stop where all eight are seen: who, how it goes, at what, and the lights of the helpers.  The lines come when one steps up. */
function deskFar(pen, D, a) {
  const { W, now } = D, { w } = pen, x = 0.05, W2 = w - 2 * x, S = W.states, n = (a.runs || []).length, st = D.consoles?.old ? `${W.time.as_of} ${clock(D.consoles.at)}` : `${S[a.state] || a.state}${a.state === 'quiet' && a.seen ? ' ' + span(now - a.seen, W.time) : ''}`;
  emblem(pen, x + 0.075, 0.115, 0.072, a.who || W.desks.swarm, { color: LIT[a.state] || 'faint' }); pen.text(x + 0.175, 0.115, a.kind === 'swarm' ? `${W.desks.swarm}${a.who ? ', ' + nameOf(D, a.who) : ''}` : nameOf(D, a.who), { size: 0.098, max: W2 - 0.18 }); pen.text(x + 0.175, 0.205, st, { size: 0.074, color: 'quiet', max: W2 - 0.18 }); if (D.consoles?.old) pen.dim = 0.45;
  pen.line(x, 0.235, x + W2, 0.235, { w: 0.004, color: 'gold', alpha: 0.6 }); pen.wrap(x, 0.325, a.task || a.runs?.[0]?.goal || '', { size: 0.078, width: W2, lines: D.beyond ? 1 : n > 1 ? 2 : 3, lead: 1.1 }); if (D.beyond) pen.text(x, 0.418, W.desks.beyond.replace('%d', D.beyond), { size: 0.074, max: W2, color: 'quiet' });
  if (n > 1) { const step = Math.min(0.062, W2 / n); a.runs.forEach((u, i) => pen.disc(x + step * (i + 0.5), 0.500, Math.min(0.020, step * 0.4), { color: LIT[u.state] || 'faint', alpha: u.state === 'done' ? 0.7 : 1 })); }
  return true;
}
/** One desk: whoever is at work there, his helpers as points, and the lines of the one that is turned to him.  `full` 2: every line, 1: eight, 0: head and three. */
export function desk(pen, D, a, { full = 0, run = 0, lines = null } = {}) {
  const { W, now } = D, { w, h } = pen, x = 0.045, W2 = w - 2 * x, S = W.states, T = W.time, adv = pen.width('0', GLYPH, 'mono'), most = Math.floor(W2 / adv); if (!a) return false;
  if (pen.far) return deskFar(pen, D, a);
  const r = a.runs?.[run % Math.max(1, a.runs.length)]; emblem(pen, x + 0.034, 0.062, 0.034, a.who || W.desks.swarm, { color: LIT[a.state] || 'faint' });
  const old = D.consoles?.old, st = old ? `${T.as_of} ${clock(D.consoles.at)}` : `${S[a.state] || a.state}${a.state === 'quiet' && a.seen ? ' ' + span(now - a.seen, T) : ''}`, sw = pen.width(st, 0.032) + 0.02; pen.text(x + 0.085, 0.055, a.kind === 'swarm' ? `${W.desks.swarm}${a.who ? ', ' + nameOf(D, a.who) : ''}` : nameOf(D, a.who), { size: 0.042, max: W2 - 0.10 - sw }); pen.text(x + W2, 0.055, st, { size: 0.032, align: 'right', color: 'quiet' }); if (old) pen.dim = 0.45;
  const task = a.task || r?.goal || ''; pen.text(x + 0.085, 0.092, task, { size: 0.030, color: 'quiet', max: W2 - 0.09 }); pen.line(x, 0.112, x + W2, 0.112, { w: 0.0025, color: 'gold', alpha: 0.6 });
  let y = 0.137; const n = (a.runs || []).length; if (n > 1) { const step = lightStep(w, n); a.runs.forEach((u, i) => { pen.disc(x + 0.010 + i * step, y, Math.min(0.0085, step * 0.4), { color: LIT[u.state] || 'faint', alpha: u.state === 'done' ? 0.7 : 1 }); if (i === run % n) pen.ring(x + 0.010 + i * step, y, 0.0135, { color: 'word', line: 0.002 }); }); pen.text(x + W2, y + 0.009, `${n + (a.left || 0)} ${W.desks.helpers}`, { size: 0.028, align: 'right', color: 'quiet' }); y += 0.030; }
  if (!r) { if (a.state === 'waiting') pen.wrap(x, y + 0.05, a.card ? W.press.answer.replace('%s', nameOf(D, a.who)).replace('%d', a.card) : S.waiting, { size: 0.042, width: W2, lines: 5, lead: 1.3 }); return true; }
  if (n > 1 || r.goal !== task) { pen.text(x, y + 0.012, r.goal || '', { size: 0.030, max: W2 }); y += 0.030; }
  const room = Math.max(1, Math.floor((h - y - (D.made_up ? 0.075 : 0.028)) / STEP)), show = full === 2 && lines ? lines : r.last?.[0] ? [[r.seen, ...r.last]] : [], rows = [];
  for (const [at, role, text] of show.slice(-room)) { if (role === 'goal') continue; const t = text === null ? W.desks.withheld : text, head = full === 2 ? clock(at || now) + ' ' : '', sign = { think: '~ ', tool: '→ ', result: '  ', final: '· ' }[role] ?? '  ', k = most - head.length - 2, cs = [...t.replace(/\s+/g, ' ')], fold = full === 2 && show.length < room / 2 ? 2 : 1; for (let i = 0; i < fold && (i === 0 || i * k < cs.length); i++) rows.push([i ? '' : head, i ? '  ' : sign, i === fold - 1 && cs.length > (i + 1) * k ? cs.slice(i * k, (i + 1) * k - 1).join('') + '…' : cs.slice(i * k, (i + 1) * k).join(''), role, text === null]); }
  for (const [head, sign, t, role, gone] of rows.slice(-room)) { y += STEP; if (head) pen.text(x, y, head, { size: GLYPH, face: 'mono', color: 'faint' }); const x1 = x + (full === 2 ? 6 * adv : 0); pen.text(x1, y, sign, { size: GLYPH, face: 'mono', color: 'quiet' }); pen.text(x1 + 2 * adv, y, t, { size: GLYPH, face: 'mono', color: gone || role === 'think' || role === 'result' ? 'quiet' : 'word', alpha: gone ? 0.6 : 1 }); }
  return true;
}
/** Who sits where: whoever sat keeps his desk; who waits for him and who works come before who has finished.  Returns `n` entries, null where nobody is. */
export function seats(agents, before, n = 8) { const rank = a => (a.state === 'waiting' ? 0 : ['running', 'thinking', 'work'].includes(a.state) ? 1 : 2), pick = [...agents].sort((a, b) => rank(a) - rank(b) || before.includes(b.key) - before.includes(a.key) || (b.seen || 0) - (a.seen || 0)).slice(0, n), out = Array(n).fill(null), left = []; for (const a of pick) { const i = before.indexOf(a.key); if (i >= 0 && !out[i]) out[i] = a; else left.push(a); } for (let i = 0; i < n; i++) if (!out[i]) out[i] = left.shift() || null; return out; }
