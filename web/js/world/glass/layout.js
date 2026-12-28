// WHAT IS WRITTEN ON THE GLASS: readings in, letters and marks out.  Pure (no three.js, no browser), tested in node.  Every title, head and sentence comes
// with the owner's answers (`W`, server/warroom_words.py, and the sources' own `calm`, `empty`, `blind`): none stands here, because a guest can fetch this file.
// Rules: words are parchment or quiet, the four data colours are marks; a thing that is not known shows no numeral; nothing smaller than 0.06 m on the big panes.
import { toMap } from './land.js';

const PAD = 0.18, SMALL = 0.062, BODY = 0.078;
/** The four words of a plan's pane, and which columns of the board each of them means. */
export const WORK = { wait: ['plan', 'waiting', 'ready'], hand: ['work', 'review'], held: ['blocked'], done: ['done'] };
const two = n => String(n).padStart(2, '0');
export const clock = at => { const d = new Date(at * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); };
export const count = n => (n >= 1e6 ? Math.round(n / 1e6) + ' M' : n >= 10000 ? Math.round(n / 1000) + ' k' : String(n));
/** A large figure: smaller when it has no room, never cut short. */
const figure = (pen, x, y, n, size, max) => { const s = count(n), w = pen.width(s, size, 'head'); return pen.text(x, y, s, { size: w > max ? size * max / w : size, face: 'head' }); };
/** "20 s", "5 min", "3 h", "2 days" */
export const span = (s, T) => (s < 90 ? Math.max(1, Math.round(s)) + ' ' + T.s : s < 5400 ? Math.round(s / 60) + ' ' + T.min : s < 129600 ? Math.round(s / 3600) + ' ' + T.h : Math.round(s / 86400) + ' ' + T.d);
/** The last hours of a series: { v, sum, seen }.  A gap (nobody looked) is null and is never counted as nothing. */
export const last = (s, n) => { const v = (s?.v || []).slice(-n); return { v, sum: v.reduce((a, x) => a + (x || 0), 0), seen: v.some(x => x !== null) }; };
export const initials = who => { const p = String(who || '').split(/[-_ ]+/).filter(Boolean); return p.length > 1 ? (p[0][0] + p[1][0]).toUpperCase() : (p[0] || '').slice(0, 2).replace(/^./, c => c.toUpperCase()); };

/** The emblem of an agent: a dark disc, a ring in the colour of its state, its two letters. */
export function emblem(pen, x, y, r, who, { color = 'teal', line = 0.12, part = 1, alpha = 1, quiet = false } = {}) {
  pen.disc(x, y, r * 0.96, { color: 'night', alpha: 0.96 * alpha }); pen.ring(x, y, r, { color, line: r * line, part, alpha }); const s = r * 0.86;
  if (who) pen.text(x, y + s * 0.34, initials(who), { size: s, face: 'head', align: 'middle', color: quiet ? 'quiet' : 'word', alpha });
}
/** A lantern: lit while the reading is fresh, dark when it is old. */
function lantern(pen, x, y, lit) { pen.box(x - 0.022, y - 0.032, 0.044, 0.064, { color: lit ? 'bright' : 'faint', radius: 0.016, alpha: lit ? 1 : 0.7 }); pen.box(x - 0.028, y - 0.040, 0.056, 0.008, { color: 'gold', alpha: lit ? 0.9 : 0.4 }); if (lit) pen.glow(x, y, 0.13, { color: 'gold', alpha: 0.32 }); }
/** The violet ribbon: what stands here is made up. */
export function ribbon(pen, W, size = 0.075) { pen.dim = 1; pen.grow?.(W.made_up.length); const w = pen.width(W.made_up, size, 'text') + 0.36, y = pen.h - size * 1.9; pen.box(pen.w / 2 - Math.min(w, pen.w) / 2, y, Math.min(w, pen.w), size * 1.5, { color: 'violet', alpha: 0.92, radius: 0.012 }); pen.text(pen.w / 2, y + size * 1.02, W.made_up, { size, align: 'middle', max: pen.w - 0.1 }); }
/** The name an agent is called by: as the map of the house has it, else his id with a capital. */
export const nameOf = (D, who) => { if (!who) return ''; const m = D.L['agents.map']?.readings?.map?.who, k = String(who).toLowerCase(), e = m && m.find(w => String(w.id || w.name).toLowerCase() === k); return e && e.name !== e.name.toLowerCase() ? e.name : String(who).split(/[-_]/).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' '); };

/** Nobody has answered yet: neither "empty" nor "failed" would be true. */
export const looking = (D, what) => !!D.first && !D.first[what];
/** The one sentence where nothing can be read: the glass still looks, nobody answers, why it failed, or what the source says of itself. */
const nothing = (D, e, src) => (!e ? (looking(D, 'live') ? D.W.looking : D.W.away) : e.state === 'failed' && e.why ? e.why : src?.empty || D.W.off);
/** Why only the Temple's own door is counted: the front never reported here, or it reported and stopped. */
export const apart = D => { const e = D.L['front.wall'], at = e?.was || e?.at; return at ? D.W.front.silent.replace('%s', clock(at)) : D.W.front.apart; };
/** The readings of a source that has any, fresh or old; null when there is nothing to read. */
const shown = e => (e && (e.state === 'live' || e.state === 'stale') && Object.keys(e.readings || {}).length ? e.readings : null);
/** Seen from the far stop a pane says less, and larger. */
const near = pen => (pen.far ? 1.27 : 1);

/** Head and foot of a pane; false when there is nothing to show (then the one sentence stands on the frosted glass). */
function head(pen, D, key, e, src) {
  const { W, now } = D, [title] = W.panes[key], w = pen.w, live = !!shown(e), S = SMALL * near(pen);
  pen.text(PAD, 0.36, title, { size: Math.min(0.155, 0.155 * (w - 2 * PAD - 0.10) / pen.width(title, 0.155, 'head')), face: 'head' }); pen.line(PAD, 0.46, w - PAD, 0.46, { w: 0.005, color: 'gold', alpha: 0.75 }); pen.disc(PAD, 0.46, 0.012, { color: 'gold' });
  if (!live) { pen.wrap(PAD, pen.h * 0.52, nothing(D, e, src), { size: 0.10 * near(pen), width: w - 2 * PAD, lines: 4, color: 'quiet' }); return false; }
  const old = e.state === 'stale', T = W.time, y = pen.h - PAD - (D.made_up ? 0.10 : 0); lantern(pen, w - PAD - 0.02, 0.30, !old);
  const n = pen.text(PAD, y, old ? `${T.as_of} ${clock(e.at)}` : now - e.at < 8 ? `${T.looked} ${T.now}` : `${T.looked} ${span(now - e.at, T)} ${T.ago}`, { size: S, color: 'quiet' });
  if (!pen.far) pen.text(w - PAD, y, W.press.page, { size: SMALL, align: 'right', color: 'quiet', max: w - 2 * PAD - n - 0.12 });
  return true;
}
const foot = (pen, D, s, lines = 2) => { if (!pen.far) pen.wrap(PAD, pen.h - PAD - 0.10 - (D.made_up ? 0.10 : 0) - lines * SMALL * 1.22, s, { size: SMALL, width: pen.w - 2 * PAD, lines, color: 'quiet', alpha: 0.85 }); };
/** Bars by the hour, all to one measure.  Looked and nothing: a tiny point on the ground.  Nobody looked: nothing at all. */
function bars(pen, x, y, w, h, rows, { every = 6, start = 0, floor = 4 } = {}) {
  const n = rows[0].v.length, d = w / n, most = Math.max(floor, ...Array.from({ length: n }, (_, i) => rows.reduce((a, r) => a + (r.v[i] || 0), 0))), size = SMALL * near(pen);
  for (let i = 0; i < n; i++) { let b = 0; const seen = rows.some(r => r.v[i] !== null); for (const r of rows) { const v = r.v[i] || 0, k = h * v / most; if (v) pen.box(x + i * d + d * 0.2, y - b - Math.max(k, 0.008), d * 0.6, Math.max(k, 0.008) - 0.003, { color: r.color, radius: Math.min(0.006, d * 0.2) }); b += k; } if (seen && !b) pen.disc(x + (i + 0.5) * d, y - 0.004, 0.0055, { color: 'gold', alpha: 0.85 }); }
  if (start) for (let i = 0; i < n; i++) { const H = new Date((start + i * 3600) * 1000).getHours(); if (H % every === 0) pen.text(x + (i + 0.5) * d, y + 0.075 + size * 0.3, two(H), { size, align: 'middle', color: 'quiet' }); }
}
/** Points of colour with their words, one after the other.  Returns where it ended. */
function legend(pen, x, y, list, size) { for (const [color, t] of list) { pen.disc(x + 0.014, y - size * 0.3, 0.014, { color }); x += 0.05 + pen.text(x + 0.050, y, t, { size, color: 'quiet' }) + 0.10; } return x; }
/** Of all that was asked, what was turned away and what was not: two rows for one chart. */
const split = (asked, refused) => { const r = asked.map((a, i) => (a === null || a === undefined ? refused[i] ?? null : Math.min(a, refused[i] || 0))); return [{ v: r, color: 'red' }, { v: asked.map((a, i) => (a === null || a === undefined ? null : a - r[i])), color: 'blue' }]; };

/** W1  Who tried the door and was turned away: at the front of the house when it reports, else at the Temple's own door. */
export function gate(pen, D) {
  const { W, S, L } = D, G = W.gate, F = W.front, w = pen.w - 2 * PAD, k = near(pen), own = shown(L['temple.gate']), wall = shown(L['front.wall']);
  if (!wall) {
    if (!head(pen, D, 'w1', L['temple.gate'], S['temple.gate'])) return; const day = last(own.refused, 24), why = (own.reasons?.rows || []).slice(0, pen.far ? 2 : 3); pen.text(PAD, 0.575, G.here, { size: 0.074 * k, max: w });
    if (day.sum) { figure(pen, PAD, 1.00, day.sum, 0.50, w); pen.text(PAD, 1.17, G.today, { size: 0.092, color: 'quiet', max: w }); } else if (day.seen) pen.wrap(PAD, 0.86, G.calm, { size: 0.150, width: w, lines: 2 }); else pen.text(PAD, 0.86, W.time.now, { size: 0.12, color: 'quiet' });
    bars(pen, PAD, 1.54, w, 0.26, [{ v: day.v, color: 'red' }], { start: own.refused.start + (own.refused.v.length - day.v.length) * 3600 });
    let y = 1.77; if (why.length) { pen.text(PAD, y, G.why, { size: SMALL * k, color: 'quiet' }); y += 0.094 * k; } for (const [r, n] of why) { pen.disc(PAD + 0.014, y - 0.022, 0.011, { color: 'red' }); pen.text(PAD + 0.05, y, G.reasons[r] || r, { size: 0.070 * k, max: w - 0.30 }); pen.text(PAD + w, y, count(n), { size: 0.070 * k, align: 'right' }); y += 0.088 * k; }
    pen.wrap(PAD, pen.far ? 2.15 : 2.165, apart(D), { size: SMALL * k, width: w, lines: 2, color: 'quiet' }); return;
  }
  if (!head(pen, D, 'w1', L['front.wall'], S['front.wall'])) return;
  const t = last(wall.refused, 24), a = shown(L['front.traffic'])?.asked, held = shown(L['front.promises']), usual = (wall.sites?.rows || []).map(r => r[3]).filter(Number.isFinite);
  if (t.sum) { figure(pen, PAD, 0.92, t.sum, 0.42, w * 0.60); pen.wrap(PAD, 1.045, F.away, { size: 0.080, width: usual.length ? w * 0.62 : w, lines: 2, color: 'quiet' }); if (usual.length) { pen.text(PAD + w, 0.92, count(usual.reduce((x, y) => x + y, 0)), { size: 0.17, face: 'head', align: 'right', color: 'quiet' }); pen.text(PAD + w, 1.045, F.usual, { size: 0.070 * k, align: 'right', color: 'quiet', max: w * 0.36 }); } } else pen.wrap(PAD, 0.80, F.calm, { size: 0.130, width: w, lines: 2 });
  const v = t.v, asked = a ? last(a, 24).v : v.map(() => 0), st = wall.refused.start + (wall.refused.v.length - v.length) * 3600; bars(pen, PAD, 1.555, w, 0.27, a ? split(asked, v) : [{ v, color: 'red' }], { start: st });
  legend(pen, PAD, 1.245, a ? [['blue', F.asked], ['red', F.turned]] : [['red', F.turned]], 0.066 * k);
  const rules = new Map(); for (const r of wall.rules?.rows || []) rules.set(r[1], (rules.get(r[1]) || 0) + (r[3] || 0)); let y = 1.79;
  for (const [says, n] of [...rules].sort((x, z) => z[1] - x[1]).slice(0, pen.far ? 2 : 3)) { pen.disc(PAD + 0.014, y - 0.022, 0.011, { color: 'red' }); pen.text(PAD + 0.05, y, says, { size: 0.068 * k, max: w - 0.34 }); pen.text(PAD + w, y, count(n), { size: 0.068 * k, align: 'right' }); y += 0.086 * k; }
  if (held?.promises) { const b = held.broken; held.promises.slice(0, 8).forEach((p, i) => lamp(pen, PAD + 0.024 + i * 0.066, 2.055, 0.020, p.state)); pen.text(PAD + 0.05 + held.promises.length * 0.066, 2.077, b ? (b.n ? `${count(b.n)} ${F.of} ${count(b.of ?? 0)} ${F.tries}` : F.held) : F.unknown, { size: 0.068 * k, max: w - 0.05 - held.promises.length * 0.066 }); }
  if (own) { pen.text(PAD, 2.19, G.here, { size: 0.068 * k, color: 'quiet', max: w - 0.30 }); pen.text(PAD + w, 2.19, count(last(own.refused, 24).sum), { size: 0.068 * k, align: 'right', color: 'quiet' }); }
}
/** One lamp of the front: full = well, a ring with a point = something failed, an empty ring = nobody can say. */
function lamp(pen, x, y, r, state) { if (state === 'well') pen.disc(x, y, r, { color: 'teal' }); else if (state === 'warn' || state === 'down') { pen.ring(x, y, r * 1.15, { color: 'red', line: r * 0.35 }); pen.disc(x, y, r * (state === 'down' ? 0.8 : 0.4), { color: 'red' }); } else pen.ring(x, y, r, { color: state === 'idle' ? 'teal' : 'quiet', line: r * 0.28, alpha: 0.8, part: state === 'idle' ? 1 : -5 }); }

/** W2  Who came: every site of the house when the front reports, else the Temple alone. */
export function road(pen, D) {
  const { W, S, L } = D, G = W.road, F = W.front, w = pen.w - 2 * PAD, k = near(pen), own = shown(L['temple.gate']), t = shown(L['front.traffic']), day = own && Object.fromEntries(['owner', 'visitors', 'programs', 'refused'].map(x => [x, last(own[x], 24)]));
  if (t?.hours) {
    if (!head(pen, D, 'w2', L['front.traffic'], S['front.traffic'])) return; const H = t.hours, X = shown(L['front.wall'])?.hours, lamps = new Map((shown(L['front.health'])?.sites || []).map(s => [s.name, s.state])), no = v => (v || []).map(() => 0);
    const rows = H.rows.map((name, i) => ({ name, asked: H.v[i], refused: X ? X.v[X.rows.indexOf(name)] || no(H.v[i]) : no(H.v[i]), state: lamps.get(name) || 'unknown' })); if (own) rows.push({ name: G.here, asked: day.owner.v.map((v, i) => (v === null ? null : v + (day.visitors.v[i] || 0) + (day.programs.v[i] || 0) + (day.refused.v[i] || 0))), refused: day.refused.v, state: 'well' });
    pen.text(PAD, 0.60, F.sites, { size: 0.070 * k, color: 'quiet' }); const list = rows.slice(0, 9), step = Math.min(0.215, 1.44 / list.length), bw = pen.far ? 0.52 : 0.74, bx = PAD + w - bw - 0.32; let y = 0.62 + step;
    for (const r of list) { lamp(pen, PAD + 0.022, y - 0.026, 0.019, r.state); pen.text(PAD + 0.065, y, r.name, { size: 0.071 * k, max: bx - PAD - 0.10 }); bars(pen, bx, y + 0.006, bw, step * 0.62, split(r.asked, r.refused), { floor: 12 }); pen.text(PAD + w, y, count(r.asked.reduce((a, v) => a + (v || 0), 0)), { size: 0.078 * k, align: 'right' }); y += step; }
    legend(pen, PAD, 2.205, [['blue', F.asked], ['red', F.turned]], 0.066 * k); return;
  }
  if (!head(pen, D, 'w2', L['temple.gate'], S['temple.gate'])) return; const col = { owner: 'gold', visitors: 'blue', programs: 'teal' };
  pen.text(PAD, 0.70, G.here, { size: 0.105 }); const opened = day.owner.sum + day.visitors.sum;
  if (opened || day.programs.sum) { let x = PAD; for (const [n, t] of [[opened, G.opened], [day.programs.sum, G.asks]]) { figure(pen, x, 1.06, n, 0.27, w / 2 - 0.08); pen.wrap(x, 1.17, t, { size: 0.070 * k, width: w / 2 - 0.08, lines: 2, color: 'quiet' }); x += w / 2; } } else pen.wrap(PAD, 0.95, G.calm, { size: 0.130, width: w, lines: 2 });
  const st = own.owner.start + (own.owner.v.length - 24) * 3600; bars(pen, PAD, 1.62, w, 0.24, ['owner', 'visitors'].map(c => ({ v: day[c].v, color: col[c] }))); bars(pen, PAD, 1.86, w, 0.16, [{ v: day.programs.v, color: 'teal' }], { start: st });
  legend(pen, PAD, 2.05, Object.keys(col).map(c => [col[c], G[c]]), 0.068 * k); if (!pen.far) pen.wrap(PAD, 2.135, G.others, { size: SMALL, width: w, lines: 2, color: 'quiet', alpha: 0.85 });
}
/** W3  The doors of this machine. */
export function open(pen, D) {
  const { W, S, L } = D, e = L['watch.doors'], G = W.open, k = near(pen); if (!head(pen, D, 'w3', e, S['watch.doors'])) return; const r = e.readings, w = pen.w - 2 * PAD, up = L['watch.updates'], u = up?.readings || {}, wall = L['watch.wall'], disks = L['watch.stores']?.readings?.disks || [];
  const f = [[r.unknown?.n, G.unknown], [r.wider?.n, G.wider], [u.updates?.n, G.updates]].filter(x => Number.isFinite(x[0])); if (r.unknown?.n === 0) { f.shift(); pen.wrap(PAD, 0.66, G.calm, { size: 0.098, width: w, lines: 1 }); }
  f.forEach(([n, t], i) => { const x = PAD + i * w / 3, y = r.unknown?.n === 0 ? 1.02 : 0.86; figure(pen, x, y, n, 0.29, w / 3 - 0.06); pen.wrap(x, y + 0.115, t, { size: 0.066 * k, width: w / 3 - 0.05, lines: 3, color: 'quiet' }); });
  let y = pen.far ? 1.41 : 1.34; const row = (color, t, v) => { pen.disc(PAD + 0.016, y - 0.024, 0.016, { color }); pen.text(PAD + 0.055, y, t, { size: 0.074 * k, max: w - (v ? 0.30 : 0.06) }); if (v) pen.text(PAD + w, y, v, { size: 0.074 * k, align: 'right' }); y += 0.112 * (pen.far ? 1.12 : 1); };
  if (wall?.readings?.wall) row(wall.readings.wall[0].state === 'well' ? 'teal' : 'red', wall.readings.wall[0].name); else if (wall && S['watch.wall']) row('quiet', S['watch.wall'].empty);
  if (u.extended?.n) row('gold', `${count(u.extended.n)} ${G.extended}`); if (u.restart?.[0]?.state === 'warn') row('gold', u.restart[0].name);
  for (const d of disks.slice(0, 4)) { pen.text(PAD, y, `${d.name}, ${G.disks}`, { size: 0.070 * k, color: 'quiet', max: w - 0.30 }); pen.text(PAD + w, y, d.n + ' %', { size: 0.070 * k, align: 'right' }); pen.box(PAD, y + 0.030, w, 0.012, { color: 'blue', alpha: 0.18, radius: 0.006 }); pen.box(PAD, y + 0.030, w * Math.min(1, d.n / 100), 0.012, { color: d.n >= 85 ? 'red' : 'blue', radius: 0.006 }); y += 0.128 * (pen.far ? 1.12 : 1); }
  if (y < 2.05) foot(pen, D, S['watch.doors'].blind, 3);
}
/** W4  What needs him: fixed sentences, each with the next step, or with its rule where there is none. */
export function needs(pen, D) {
  const { W, S, L } = D, e = L['watch.needs'], G = W.needs, k = near(pen); if (!head(pen, D, 'w4', e, S['watch.needs'])) return; const l = e.readings.needs, un = e.readings.unseen?.n, w = pen.w - 2 * PAD;
  if (!l.length) { pen.wrap(PAD, 0.92, un ? G.partly : G.calm, { size: 0.160, width: w, lines: 3 }); for (let i = 0; i < 24; i++) pen.disc(PAD + (i + 0.5) * w / 24, 1.55, 0.0055, { color: 'gold', alpha: 0.85 }); if (un) pen.text(PAD, 1.75, `${un} ${G.unseen}`, { size: 0.070 * k, color: 'quiet' }); return; }
  let y = 0.66, n = 0; const size = 0.080 * k, end = pen.h - 0.40; for (const x of l) { const more = pen.far ? '' : x.do ? `${G.do}: ${x.do}` : `${G.rule}: ${x.rule}`; if (n && y + 2 * size * 1.22 + (more ? 0.16 : 0) > end) break; pen.ring(PAD + 0.026, y - 0.026, 0.024, { color: 'red', line: 0.007 }); y = pen.wrap(PAD + 0.085, y, x.says, { size, width: w - 0.085, lines: 2 });
    if (more) y = pen.wrap(PAD + 0.085, y + 0.082, more, { size: SMALL, color: 'quiet', width: w - 0.085, lines: 2 }); y += 0.135 * k; n++; }
  if (l.length > n) pen.text(PAD, Math.min(y, pen.h - 0.37), W.board.more.replace('%d', l.length - n), { size: 0.070 * k, color: 'quiet' }); else if (un) pen.text(PAD, Math.min(y + 0.05, pen.h - 0.37), `${un} ${G.unseen}`, { size: 0.070 * k, color: 'quiet' });
}

const planHead = (pen, D, key) => { const [title] = D.W.panes[key]; pen.text(PAD, 0.36, title, { size: 0.155, face: 'head', max: pen.w - 2 * PAD }); pen.line(PAD, 0.46, pen.w - PAD, 0.46, { w: 0.005, color: 'gold', alpha: 0.75 }); pen.disc(PAD, 0.46, 0.012, { color: 'gold' }); };
const blank = (pen, s) => pen.wrap(PAD, pen.h * 0.52, s, { size: 0.10, width: pen.w - 2 * PAD, lines: 3, color: 'quiet' });
/** S1 to S4  The plan that was last touched (or the chosen one).  Returns whether there is something on it. */
export function plan(pen, D, key) {
  const { W, plans } = D, P = W.plans, p = plans?.plans?.[D.plan || 0], w = pen.w - 2 * PAD; if (!p && key !== 's1') return false; planHead(pen, D, key);      // without a plan the first pane says so and the three beside it stay frosted
  if (!p) { blank(pen, plans?.state === 'failed' ? P.failed : P.none); return true; }
  const k = near(pen), far = !!pen.far, small = SMALL * k, foot = y => { if (!far) pen.text(PAD + w, pen.h - PAD, W.press.page, { size: SMALL, align: 'right', color: 'quiet', max: w * 0.55 }); return y; };
  if (key === 's1') {
    let y = pen.wrap(PAD, 0.66, p.title, { size: 0.120, width: w, lines: 2 }); if (p.goal && !far) y = pen.wrap(PAD, y + 0.13, p.goal, { size: 0.078, width: w, lines: 3, color: 'quiet' }); y += 0.20; const y0 = y;
    for (const s of p.steps) { const now = s.state === 'now'; pen.put(s.state === 'done' ? 2 : 1, PAD + 0.034, y - 0.026, now ? 0.030 : 0.022, now ? 0.030 : 0.022, { color: s.state === 'next' ? 'faint' : 'gold', line: 0.007 }); if (now) pen.disc(PAD + 0.034, y - 0.026, 0.011, { color: 'bright' });
      const who = s.who && !far, e = pen.wrap(PAD + 0.10, y, s.text, { size: 0.078 * k, width: w - 0.10 - (who ? 0.36 : 0), lines: far ? 1 : 2, color: s.state === 'next' ? 'quiet' : 'word' }); if (who) pen.text(PAD + w, y, nameOf(D, s.who), { size: SMALL, align: 'right', color: 'quiet' }); y = e + (far ? 0.170 : 0.135); }
    if (p.steps.length > 1) pen.line(PAD + 0.034, y0 + 0.012, PAD + 0.034, y - (far ? 0.215 : 0.18), { w: 0.003, color: 'gold', alpha: 0.35 });
    if (p.by) pen.text(PAD, pen.h - PAD - (far ? 0 : 0.095), `${P.by} ${nameOf(D, p.by)}, ${clock(p.at)}`, { size: small, color: 'quiet', max: w }); foot(); return true;
  }
  if (key === 's2') {
    const mine = new Set(p.cards), all = [...(D.board?.cards || []), ...(D.board?.done || []).flatMap(d => d.cards)].filter(c => mine.has(c.id)); if (!all.length) { blank(pen, !D.board && looking(D, 'board') ? W.looking : P.no_cards); return false; }
    const cols = WORK; let y = 0.64, row = far ? 0.124 : 0.108; const many = far ? 2 : 3;
    for (const [c4, l] of Object.entries(cols)) { const cs = all.filter(c => l.includes(c.col)); pen.text(PAD, y, P.work[c4], { size: 0.085 * k, color: 'quiet' }); pen.text(PAD + w, y, String(cs.length), { size: 0.085 * k, align: 'right', color: 'quiet' }); y += 0.115; for (const c of cs.slice(0, many)) { emblem(pen, PAD + 0.045, y - 0.024, 0.042, far ? '' : c.who, { color: c4 === 'held' ? 'red' : c4 === 'done' ? 'gold' : 'teal' }); pen.text(PAD + 0.115, y, c.title, { size: 0.072 * k, max: w - 0.115 }); y += row; } y += 0.045; } foot(); return true;
  }
  if (key === 's3') {
    if (!p.found.length) { blank(pen, P.no_found); return true; } let y = 0.64; for (const f of p.found) { pen.text(PAD, y, `${f.at ? clock(f.at) + '  ' : ''}${P.kinds[f.kind]}${f.who ? ", " + nameOf(D, f.who) : ""}`, { size: small, color: 'quiet' }); pen.disc(PAD + w - 0.012, y - 0.02, 0.011, { color: { finding: 'gold', open: 'blue', dead_end: 'faint', note: 'teal' }[f.kind] }); y = pen.wrap(PAD, y + 0.090 * k, f.outside ? P.outside : f.text, { size: 0.076 * k, width: w, lines: 2, color: f.outside ? 'quiet' : 'word' }) + 0.145 * k; if (y > pen.h - 0.42 * k) break; } foot(); return true;
  }
  if (!p.decisions.length) blank(pen, P.no_decisions); else { let y = 0.68; for (const d of p.decisions) { pen.ring(PAD + 0.026, y - 0.026, 0.024, { color: 'red', line: 0.007 }); y = pen.wrap(PAD + 0.085, y, d.ask, { size: 0.086 * k, width: w - 0.085, lines: 3 }); if (d.who) pen.text(PAD + 0.085, y + 0.088 * k, nameOf(D, d.who) + (d.at ? `, ${W.board.since} ${clock(d.at)}` : ''), { size: small, color: 'quiet' }); if (d.meanwhile) pen.text(PAD + 0.085, y + 0.168 * k, `${P.meanwhile}: ${d.meanwhile}`, { size: small, color: 'quiet', max: w - 0.085 }); y += 0.31 * k; if (y > pen.h - 0.55 * k) break; } }
  if (p.used) { const [a, b] = p.used, y = pen.h - 0.32, u = 1 - a / b; pen.line(PAD, y, PAD + w * u, y, { w: 0.010, color: 'gold' }); pen.line(PAD + w * u, y, PAD + w, y, { w: 0.004, color: 'faint', alpha: 0.6 }); pen.glow(PAD + w * u, y, 0.05, { color: 'red', alpha: 0.8 }); pen.disc(PAD + w * u, y, 0.010, { color: 'bright' }); pen.text(PAD, y + 0.10, `${a} ${W.board.steps} ${b} ${P.turns}`, { size: small, color: 'quiet' }); }
  foot(); return p.decisions.length > 0 || !!p.used;
}

/** THE WORLD.  `box` = [x, y, w, h] of the map on the pane.  Whoever's place is not known stands in the tray and nowhere on the map. */
export function world(pen, D, box) {
  const { W, S, L, now } = D, e = L['agents.map'], G = W.map, m = e?.readings?.map, [mx, my, mw, mh] = box, xy = p => { const [u, v] = toMap(...p.at); return [mx + u * mw, my + v * mh]; };
  pen.text(PAD, 0.30, W.world[0], { size: 0.165, face: 'head' }); if (!m) { pen.text(pen.w / 2, pen.h / 2, nothing(D, e, S['agents.map']), { size: 0.12, align: 'middle', color: 'quiet' }); return !!e && e.state !== 'failed'; }
  const at = Object.fromEntries(m.places.map(p => [p.id, p])), home = at[m.house]; pen.disc(pen.w - PAD - 0.02, 0.215, 0.016, { color: m.road === 'house' ? 'teal' : m.road === 'changed' ? 'red' : 'faint' }); pen.text(pen.w - PAD - 0.06, 0.24, W.map[m.road === 'house' ? 'house' : m.road], { size: 0.070, align: 'right', color: 'quiet' });
  const groups = new Map(), tray = []; for (const w of m.who) { const p = at[w.place === 'house' ? m.house : w.place]; if (!p) tray.push(w); else { if (!groups.has(p.id)) groups.set(p.id, []); groups.get(p.id).push(w); } }
  if (home) for (const id of groups.keys()) if (id !== home.id) { const [x1, y1] = xy(home), [x2, y2] = xy(at[id]), h = Math.min(0.55, Math.hypot(x2 - x1, y2 - y1) * 0.28); let px = x1, py = y1; for (let i = 1; i <= 22; i++) { const t = i / 22, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t - h * 4 * t * (1 - t); pen.line(px, py, x, y, { w: 0.009, color: 'blue', alpha: 0.35 + 0.45 * t }); px = x; py = y; } }
  const R = 0.082, taken = [[PAD, 0, 2.2, 0.40]], free = (x, y, w, h) => x > PAD && x + w < pen.w - PAD && y > 0.42 && y + h < my + mh + 0.02 && !taken.some(([a, b, c, d]) => x < a + c && x + w > a && y < b + d && y + h > b);
  const order = [...groups].sort((a, b) => (b[0] === home?.id) - (a[0] === home?.id) || b[1].length - a[1].length);
  for (const [id, ws] of order) { const [x, y] = xy(at[id]); taken.push([x - 0.06, y - 0.06, 0.12, 0.12]); }
  for (const [id, ws] of order) {
    const [x, y] = xy(at[id]), h = id === home?.id; if (h) { pen.glow(x, y, 0.34, { color: 'gold', alpha: 0.55 }); pen.ring(x, y, 0.050, { color: 'bright', line: 0.008 }); } pen.disc(x, y, 0.017, { color: 'bright' });
    const say = ws.filter(w => w.work && w.until > now), show = [...say, ...ws.filter(w => !say.includes(w))], cols = Math.min(4, Math.max(1, show.length)), rows = Math.min(3, Math.ceil(show.length / cols)), nameW = pen.width(at[id].name, 0.088), wide = Math.max(nameW + 0.05, cols * R * 2.35, say.length ? 1.30 : 0), H = 0.13 + rows * R * 2.35 + Math.min(4, say.length) * 0.095 + 0.02;
    let bx = 0, by = 0, ok = false; for (const d of [0.16, 0.34, 0.6, 0.9, 1.25]) { for (const [a, b] of [[1, -0.5], [-1, -0.5], [1, 0.1], [-1, 0.1], [0, 1], [0, -1], [1, -1], [-1, -1], [1, 1], [-1, 1]]) { bx = a > 0 ? x + d : a < 0 ? x - d - wide : x - wide / 2; by = b === -0.5 ? y - H / 2 : b < 0 ? y - d * 0.7 - H : b === 0.1 ? y - H * 0.2 : y + d * 0.7; if (free(bx, by, wide, H)) { ok = true; break; } } if (ok) break; }
    if (!ok) { bx = Math.max(PAD, Math.min(pen.w - PAD - wide, x + 0.16)); by = Math.max(0.42, Math.min(my + mh - H, y)); } taken.push([bx - 0.04, by - 0.03, wide + 0.08, H + 0.06]);
    pen.box(bx - 0.05, by - 0.02, wide + 0.10, H + 0.03, { color: 'black', alpha: 0.66, radius: 0.03 }); pen.line(x, y, bx + (bx > x ? -0.05 : bx + wide < x ? wide + 0.05 : wide / 2), Math.max(by, Math.min(by + H, y)), { w: 0.004, color: 'bright', alpha: 0.55 });
    pen.text(bx, by + 0.085, at[id].name, { size: 0.088 }); let yy = by + 0.13 + R; show.slice(0, cols * rows).forEach((w, i) => ringed(pen, bx + R + (i % cols) * R * 2.35, yy + Math.floor(i / cols) * R * 2.35, R, w)); if (show.length > cols * rows) pen.text(bx + wide, by + 0.085, '+' + (show.length - cols * rows), { size: 0.070, align: 'right', color: 'quiet' });
    yy += rows * R * 2.35 - R + 0.055; for (const w of say.slice(0, 4)) { const n = pen.text(bx, yy, nameOf(D, w.name) + '  ', { size: 0.068, color: 'quiet' }); pen.text(bx + n + 0.03, yy, w.work, { size: 0.068, max: wide - n - 0.03 }); yy += 0.095; }
  }
  if (!home) pen.text(pen.w / 2, my + mh * 0.93, G.nowhere, { size: 0.090, align: 'middle', color: 'quiet' });
  const ty = my + mh + 0.17; if (tray.length) { const n = pen.text(PAD, ty + 0.03, G.tray, { size: 0.080, color: 'quiet' }), room = Math.floor((pen.w - 2 * PAD - n - 0.5) / 0.175); tray.slice(0, room).forEach((w, i) => ringed(pen, PAD + n + 0.16 + i * 0.175, ty, 0.072, w)); if (tray.length > room) pen.text(PAD + n + 0.10 + room * 0.175, ty + 0.03, '+' + (tray.length - room), { size: 0.075, color: 'quiet' }); }
  return true;
}
/** How a place is known: seen here = a full ring and a second fine one, set by him = full, said in its name = broken, not known = thin and quiet. */
function ringed(pen, x, y, r, w) { const far = w.how === 'none'; emblem(pen, x, y, r, w.name, { color: far ? 'faint' : w.state === 'shut' ? 'faint' : 'teal', line: far ? 0.06 : 0.13, part: w.how === 'said' ? -9 : 1, quiet: far }); if (w.how === 'seen') pen.ring(x, y, r * 1.18, { color: 'bright', line: r * 0.05, alpha: 0.8 }); if (w.says) pen.disc(x + r * 0.8, y - r * 0.8, r * 0.2, { color: 'red' }); }
