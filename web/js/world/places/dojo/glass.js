// WHERE THE GLASS HANGS in the Great Hall: the Watch between the west posts, the Strategy on its back, the World in the open north side, eight desks between the
// east posts and the task board on the east wall.  Wood and gold go into the hall's own piles; the panes, marks and letters are three meshes (world/slate/hall.js).
// It hangs only for whoever has one of the switches `watch` and `warroom` (core/switched.js); for everybody else the folding screens stand here (rooms.js).
import { THREE } from '../common.js';
import { box, cyl } from '../../../core/geo.js';
import { prep, place } from '../dojo-lib.js';
import { HALL } from './court.js';
import { createGlassHall } from '../../slate/hall.js';
import { nameOf } from '../../glass/layout.js';

const F = 1.25, V0 = F - 0.08, HZ = HALL[2], LEAN = 35 * Math.PI / 180;
export const WATCH = { x: -7.8, back: -8.06, y0: F + 0.42, w: 2.24, h: 2.60, z: [HZ - 6.55, HZ - 4.15, HZ - 1.20, HZ + 1.20] };
export const WORLD = { at: [-4.4, V0 + 0.65, HZ - 8.9], w: 5.9, h: 3.3, turn: 0.12 };
export const BOARD = { x: 12.30, z0: -25.4, w: 11.5, y0: 2.15, h: 4.1 };
export const DESKS = { x: 7.78, y: F + 0.92, w: 1.10, h: 0.66, z: [-23.35, -18.0].flatMap(m => [-1.755, -0.585, 0.585, 1.755].map(d => m + d)) };

/** The panes with their frames of reference: `at` the upper left corner, `right` and `up` as he sees it who stands before it. */
export function panes() {
  const out = [], { w, h, y0 } = WATCH;
  [...WATCH.z].reverse().forEach((z, i) => out.push({ id: 'w' + (i + 1), area: 'watch', at: [WATCH.x, y0 + h, z + w / 2], right: [0, 0, -1], up: [0, 1, 0], w, h, letters: 620, marks: i === 1 ? 520 : 150 }));      // read from the left: the south pane is the first
  WATCH.z.forEach((z, i) => out.push({ id: 's' + (i + 1), area: 'strategy', at: [WATCH.back, y0 + h, z - w / 2], right: [0, 0, 1], up: [0, 1, 0], w, h, letters: 520, marks: 60 }));
  { const c = Math.cos(WORLD.turn), s = Math.sin(WORLD.turn), [x, y, z] = WORLD.at; out.push({ id: 'world', area: 'world', kind: 'world', at: [x - c * WORLD.w / 2, y + WORLD.h, z + s * WORLD.w / 2], right: [c, 0, -s], up: [0, 1, 0], w: WORLD.w, h: WORLD.h, map: [0.15, 0.42, 5.6, 2.42], letters: 700, marks: 330 }); }
  out.push({ id: 'tasks', area: 'board', kind: 'solid', at: [BOARD.x, BOARD.y0 + BOARD.h, BOARD.z0], right: [0, 0, 1], up: [0, 1, 0], w: BOARD.w, h: BOARD.h, letters: 4600, marks: 760 });
  const c = Math.cos(LEAN), s = Math.sin(LEAN); DESKS.z.forEach((z, i) => out.push({ id: 'desk-' + (i + 1), area: 'desk', kind: 'solid', at: [DESKS.x + s * DESKS.h / 2, DESKS.y + c * DESKS.h / 2, z - DESKS.w / 2], right: [0, 0, 1], up: [s, c, 0], w: DESKS.w, h: DESKS.h, letters: 1500, marks: 90 }));
  return out;
}

/** Cedar and gold round every pane.  `plain`: the hall as one sees it from the garden, dark panes without any reading, no mesh of their own. */
export function frames(P, { plain = false } = {}) {
  const g = 0.022, { w, h, y0 } = WATCH, xm = (WATCH.x + WATCH.back) / 2, dark = (sx, sy, sz, at, ry = 0) => P.add('dark', place(box(sx, sy, sz), at, ry));
  // the Watch and, back to back with it, the Strategy: a thin back of cedar between two lintels, each pane in a gold line
  for (const z of WATCH.z) { P.add('dark', place(box(0.05, h + 0.08, w + 0.08), [xm, y0 - 0.04, z])); for (const x of [WATCH.x, WATCH.back]) { for (const y of [y0 - g, y0 + h]) P.add('gold', place(box(g, g, w + 2 * g), [x, y, z])); for (const e of [-1, 1]) P.add('gold', place(box(g, h, g), [x, y0, z + e * (w / 2 + g / 2)])); if (plain) dark(0.01, h, w, [x + (x === WATCH.x ? 0.006 : -0.006), y0, z]); } }
  for (const [a, b] of [[HZ - 7.75, HZ - 2.95], [HZ - 2.45, HZ + 2.45]]) { const L = b - a, m = (a + b) / 2; P.add('timber', place(box(0.34, 0.13, L), [xm, y0 + h + 0.05, m]), place(box(0.30, 0.09, L), [xm, y0 - 0.14, m])); for (const z of [a + 0.06, b - 0.06, m]) P.add('timber', place(box(0.24, y0 - 0.14 - F, 0.10), [xm, F, z])); P.add('gold', place(box(0.36, 0.012, L + 0.02), [xm, y0 + h + 0.18, m])); }
  // the World: two round posts, a rail under it and a small roof beam over it
  { const m = P.mark(), W = WORLD.w, H = WORLD.h; for (const e of [-1, 1]) { P.add('timber', place(cyl(0.12, 0.13, 0.65 + H + 0.42, 16), [e * (W / 2 + 0.19), -0.65, 0])); P.add('gold', place(cyl(0.135, 0.135, 0.05, 16), [e * (W / 2 + 0.19), H + 0.02, 0]), place(cyl(0.142, 0.142, 0.05, 16), [e * (W / 2 + 0.19), -0.42, 0])); P.add('gold', place(box(g, H, g), [e * (W / 2 + g / 2), 0, 0])); } for (const y of [-g, H]) P.add('gold', place(box(W + 2 * g, g, g), [0, y, 0])); P.add('timber', place(box(W + 0.62, 0.12, 0.15), [0, -0.16, 0]), place(box(W + 0.94, 0.15, 0.19), [0, H + 0.10, 0])); P.add('gold', place(box(W + 0.96, 0.012, 0.21), [0, H + 0.25, 0])); if (plain) dark(W, H, 0.012, [0, 0, 0]); P.lay(m, WORLD.at, WORLD.turn); }
  // the task board: the largest thing in the hall, in cedar with a gold line
  { const { x, z0, w: W, y0: y, h: H } = BOARD, z = z0 + W / 2, f = 0.15; P.add('dark', place(box(0.07, H + 0.1, W + 0.1), [x + 0.05, y - 0.05, z])); for (const yy of [y - f, y + H]) { P.add('timber', place(box(0.17, f, W + 2 * f), [x + 0.02, yy, z])); } for (const e of [-1, 1]) P.add('timber', place(box(0.17, H, f), [x + 0.02, y, z + e * (W / 2 + f / 2)])); for (const yy of [y - 0.02, y + H]) P.add('gold', place(box(0.03, 0.02, W + 0.04), [x - 0.012, yy, z])); for (const e of [-1, 1]) P.add('gold', place(box(0.03, H, 0.02), [x - 0.012, y, z + e * (W / 2 + 0.01)])); P.add('dark', place(box(0.24, 0.05, W + 0.5), [x - 0.01, y - f - 0.05, z]), place(box(0.26, 0.07, W + 0.6), [x + 0.01, y + H + f, z])); for (const e of [-1, 0, 1]) P.add('timber', place(box(0.10, y - f - 0.05 - F, 0.14), [x + 0.10, F, z + e * (W / 2 - 0.4)])); if (plain) dark(0.012, H, W, [x, y, z]); }
  // eight desks of cedar, leaning back
  for (const z of DESKS.z) { const slab = (sx, sy, sz, off) => prep(new THREE.BoxGeometry(sx, sy, sz).translate(off, 0, 0).rotateZ(-LEAN).translate(DESKS.x, DESKS.y, z)); P.add('timber', slab(0.05, DESKS.h + 0.09, DESKS.w + 0.05, 0.036)); for (const y of [-1, 1]) P.add('gold', slab(0.014, 0.012, DESKS.w + 0.024, 0.002).translate(-0 + y * Math.sin(LEAN) * (DESKS.h / 2 + 0.006), y * Math.cos(LEAN) * (DESKS.h / 2 + 0.006), 0)); for (const e of [-1, 1]) P.add('gold', slab(0.014, DESKS.h, 0.012, 0.002).translate(0, 0, e * (DESKS.w / 2 + 0.006))); P.add('dark', place(box(0.16, 0.74, 0.56), [DESKS.x + 0.13, F, z]), place(box(0.44, 0.05, 0.78), [DESKS.x + 0.10, F, z])); P.add('timber', place(box(0.13, 0.05, DESKS.w - 0.08), [DESKS.x - 0.235, F + 0.60, z])); if (plain) P.add('dark', slab(0.008, DESKS.h, DESKS.w, 0)); }
}
/** The same numbers for the feet and for the labels in the air. */
export function solid(walk) {
  walk.wall([BOARD.x + 0.06, BOARD.z0 - 0.1], [BOARD.x + 0.06, BOARD.z0 + BOARD.w + 0.1], { t: 0.30, y0: 1 }); for (const m of [-23.35, -18.0]) walk.wall([DESKS.x + 0.04, m - 2.30], [DESKS.x + 0.04, m + 2.30], { t: 0.45, y0: 1, y1: F + 1.2 });
  walk.wall([(WATCH.x + WATCH.back) / 2, HZ - 7.75], [(WATCH.x + WATCH.back) / 2, HZ + 2.45], { t: 0.36, y0: 1, y1: F + 3.3 }); const c = Math.cos(WORLD.turn), s = Math.sin(WORLD.turn), r = WORLD.w / 2 + 0.25, [x, , z] = WORLD.at; walk.wall([x - c * r, z + s * r], [x + c * r, z - s * r], { t: 0.28, y0: 0.9, y1: F + 4.4 });
}
export const sight = () => { const w = (x1, z1, x2, z2, y0, y1, t) => ({ type: 'seg', x1, z1, x2, z2, t, y0, y1 }), c = Math.cos(WORLD.turn), s = Math.sin(WORLD.turn), r = WORLD.w / 2, [x, y, z] = WORLD.at; return [w(-7.93, HZ - 7.75, -7.93, HZ + 2.45, F, F + 4.4, 0.25), w(BOARD.x, BOARD.z0, BOARD.x, BOARD.z0 + BOARD.w, BOARD.y0, BOARD.y0 + BOARD.h, 0.1), w(x - c * r, z + s * r, x + c * r, z - s * r, y, y + WORLD.h, 0.1)]; };

const e = 1.65, zm = BOARD.z0 + BOARD.w / 2;
/** The board in six parts, each as wide as whole columns: where a press on it steps up to.  `x` in metres from its left edge, `cols` the columns that stand there. */
export const PARTS = [[0, 3.96, ['plan', 'waiting']], [3.96, 8.49, ['ready', 'work', 'review']], [8.49, 11.5, ['blocked', 'done']]].flatMap(([x0, x1, cols], i) => [[2.04, 4.10, 5.10], [0, 2.04, 3.14]].map(([y0, y1, eye], j) => ({ id: 'tasks-' + (i + 1 + 3 * j), x0, x1, y0, y1, eye, cols, upper: !j })));
/** Where he stands before each.  `W`: the words of the hall, or null (a guest, or the glass is not switched on): then all of it is one sheet of glass in the lists. */
export function stops(W) {
  const plain = 'A sheet of glass', out = [], add = (id, words, at, size, focus, more = {}) => out.push({ id, title: words?.[0] || plain, note: words?.[1] || 'It is dark, and shows nothing.', at, size, focus, ...(W || id === 'watch' ? {} : { listed: false }), ...more });
  const p = W?.panes || {}, y = F + 1.72, off = { label: false }, name = (a, b) => W && [W.press.part.replace('%s', a).replace('%s', b), W.press.card];
  add('watch', W?.watch, [WATCH.x + 0.95, F + 2.85, HZ + 0.6], [0.2, 0.5, 2.6], { pos: [-2.55, F + e, HZ - 2.7], look: [WATCH.x, F + 1.72, HZ - 2.7], fov: 72 }); [...WATCH.z].reverse().forEach((z, i) => add('w' + (i + 1), p['w' + (i + 1)], [WATCH.x, y, z], [0.12, WATCH.h, WATCH.w], { pos: [-5.0, F + e, z], look: [WATCH.x, y, z], fov: 56 }, off));
  add('strategy', W?.strategy, [WATCH.back - 0.95, F + 2.85, HZ - 5.9], [0.2, 0.5, 2.6], { pos: [-12.1, F + e, HZ - 2.65], look: [WATCH.back, y, HZ - 2.65], fov: 76 }); WATCH.z.forEach((z, i) => add('s' + (i + 1), p['s' + (i + 1)], [WATCH.back, y, z], [0.12, WATCH.h, WATCH.w], { pos: [-10.86, F + e, z], look: [WATCH.back, y, z], fov: 56 }, off));
  add('world', W?.world, [WORLD.at[0], WORLD.at[1] + WORLD.h / 2, WORLD.at[2]], [WORLD.w, WORLD.h, 0.5], { pos: [-4.0, F + e, HZ - 4.65], look: [-4.4, V0 + 2.36, HZ - 8.9], fov: 58 });
  // all eight desks at once: the thing to press stands in the gap between the two rows and lies before no desk; the post of the hall hides the empty half of one column of the board and no head
  add('work', W?.work, [7.7, F + 0.95, -20.675], [0.3, 0.7, 0.56], { pos: [2.45, F + e + 0.25, -20.94], look: [8.2, F + 1.42, -20.72], fov: 66, hold: true }, { lift: 0.02 });
  add('tasks', W?.tasks, [BOARD.x, BOARD.y0 + BOARD.h + 0.13, zm], [0.2, 0.26, BOARD.w], { pos: [7.3, 3.9, zm], look: [12.3, 4.2, zm], fov: 70, hold: true }, { lift: 0.17 });
  for (const q of PARTS) { const z = BOARD.z0 + (q.x0 + q.x1) / 2; add(q.id, name(W?.tasks[0], q.cols.map(k => W?.columns[k]).join(', ')), [BOARD.x, BOARD.y0 + (q.y0 + q.y1) / 2, z], [0.12, q.y1 - q.y0 - 0.02, q.x1 - q.x0 - 0.02], { pos: [8.9, q.eye, z], look: [12.3, q.eye, z], fov: 45, hold: true }, { ...off, ...(q.upper ? {} : { listed: false }) }); }
  DESKS.z.forEach((z, i) => add('desk-' + (i + 1), W && [W.press.desk.replace('%d', i + 1), W.work[1]], [DESKS.x, DESKS.y, z], [0.08, DESKS.h, DESKS.w], { pos: [6.84, 2.83, z], look: [DESKS.x, DESKS.y, z], fov: 45, hold: true }, { ...off, tilt: -LEAN })); return out;
}

/** Everything that lives: the feed, the three meshes, what a press does. */
export async function hangGlass(engine, kit, { time, feed }) {
  const { ctx } = kit, glass = await createGlassHall(engine, feed, panes(), { time, shot: ctx.shot }), ids = new Set(glass.panes.map(p => p.id));
  /** Whom the sheet may offer to speak with: a persona of the temple, and only where he may speak at all. */
  let known = null; feed.speak = who => (ctx.chat?.open && known?.has(who) ? () => ctx.chat.open(who) : null);
  if (feed.any && ctx.once) ctx.once('personas', () => ctx.api.personas()).then(l => { known = new Set((l || []).map(p => p.persona)); }).catch(() => {});
  /** The first press steps up to a pane; the next one opens the same thing as a page of words and tables, on the board the card that was pressed, on a desk the helper whose light it was. */
  /** Its page belongs to the thing it was opened at: it goes when he steps to another one, walks off, or leaves the hall by whatever way. */
  let sheet = null, off = null; const shut = () => { sheet?.page.close(); sheet = null; }, { update, dispose } = glass;
  glass.update = (t, dt, camera) => { update(t, dt, camera); if (sheet && (!sheet.page.open || ctx.nav.focused !== sheet.th)) shut(); }; glass.leave = shut; glass.dispose = () => { shut(); off?.(); dispose(); };
  /** On a narrow window a pane is wider than what one sees of it from any place in the hall: there the first press opens the page. */
  const narrow = () => innerWidth / innerHeight < 0.8;
  glass.touch = scene => {
    const { nav } = ctx, W = feed.D.W, desks = [], ours = new Set(); if (!feed.any || !W) return;
    for (const o of scene.getObjectByName('touch')?.children || []) {
      const th = o.userData.interact, part = th && /^tasks-/.test(th.id); if (!th || !(ids.has(th.id) || ['watch', 'strategy', 'work', 'tasks'].includes(th.id) || part)) continue;
      const desk = /^desk-(\d)$/.exec(th.id); if (desk) desks[desk[1] - 1] = th; th.look = true; ours.add(th);
      const far = 'click to approach'; Object.defineProperty(th, 'verb', { configurable: true, get: () => (nav.focused !== th ? far : part ? W.press.card : desk && glass.lights(th.id) ? `${W.press.helper} ${W.press.page}` : W.press.page) });
      th.act = async hit => {
        const first = nav.focused !== th; if (first && !narrow()) return; const id = part ? 'tasks' : th.id, at = ids.has(id) ? glass.onPane(id, hit?.point, engine.camera) : null; if (desk && !first && glass.light(id, at)) return;
        const card = part ? glass.card(id, at) : null, { openSheet } = await import('../../../ui/warroom-page.js'); if (nav.focused !== th) return; const page = openSheet(feed, card ? { area: 'card', id: card.id } : glass.subject(id) || { area: id === 'work' ? 'desk' : id }); sheet = page && { page, th };
      };
    }
    // the keyboard alone: Enter is the second press
    const key = ev => { const a = document.activeElement; if (ev.key !== 'Enter' || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || sheet || (a && a !== document.body && a !== engine.renderer.domElement) || !ours.has(nav.focused)) return; ev.preventDefault(); nav.focused.act(null); };
    window.addEventListener('keydown', key); off = () => window.removeEventListener('keydown', key);
    glass.onSeats(who => who.forEach((a, i) => { const n = W.press.desk.replace('%d', i + 1); if (desks[i]) desks[i].title = a ? `${n}, ${a.swarm ? W.desks.swarm + (a.who ? ' ' + nameOf(feed.D, a.who) : '') : nameOf(feed.D, a.who)}` : n; }));
  };
  return glass;
}
