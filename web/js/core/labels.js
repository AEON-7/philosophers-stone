// World-anchored HTML labels: crisp text at any distance, in the page's own fonts.
// Only the nearest few show at once and they fade with distance, so the world stays quiet.
//
// HTML sits over the canvas, so the depth buffer cannot hide a label behind a wall. A realm therefore hands
// the layer its sight blockers (`setSight`, see core/sight.js) and the layer asks, a few labels per frame and
// nearest first, whether the eye can see each label's anchor. A label behind a wall fades out, gives its place
// in the budget to one that can be seen, and fades back when the visitor steps into line of sight.
import { THREE } from './engine.js';
import { createSight, MARGIN, SLACK } from './sight.js';

const SIGHT_EVERY = 0.14;       // seconds between two looks at the same label (about 7 a second)
const SIGHT_PER_FRAME = 3;      // looks per frame at most: the cost never grows with the number of labels
const SIGHT_FADE = 0.2;         // seconds a label takes to leave behind a wall, or to come back
const OWN = 2.5;                // a label this close (on the ground plan) to what the visitor attends to is that thing's label

export function createLabels(engine, layer) {
  const items = new Set();
  const v = new THREE.Vector3();
  let budget = 7, tick = 0;
  let sight = null;               // the realm's line-of-sight test, or null: nothing hides a label
  let order = [];                 // labels in view, best first (kept between the frames that sort)
  let clear = null;               // () => the heads no label may lie across: [{ x, z, box: [left, top, right, bottom] }] (clearOf())
  const attended = new Map();     // what the visitor has stepped up to or opened: slot → thing
  const stats = { looks: 0, ms: 0, frames: 0 };

  function make(o) {
    const el = document.createElement('div');
    el.className = 'wl wl-' + (o.kind || 'name');
    const t = document.createElement('div'); t.className = 'wl-t'; t.textContent = o.text || '';
    el.appendChild(t);
    if (o.sub) { const s = document.createElement('div'); s.className = 'wl-s'; s.textContent = o.sub; el.appendChild(s); }
    el.style.opacity = '0';
    layer.appendChild(el);
    return el;
  }

  // Labels of the thing the visitor is focused on or has selected stay, wall or no wall.
  function own(i) {
    if (i.hot) return true;
    for (const th of attended.values()) {
      if (i.of !== undefined && (i.of === th || i.of === th.id)) return true;
      const at = th.look || (th.focus && th.focus.look);
      if (at && Math.hypot(i.wx - at[0], i.wz - at[2]) < OWN) return true;
    }
    return false;
  }

  /** Does this label lie across somebody's head (their own name does not count)?  A little more room is asked before it comes back. */
  function across(i, heads) {
    if (!i.w) { i.w = i.el.offsetWidth || 0; i.h = i.el.offsetHeight || 0; } const w = (i.w || i.el.textContent.length * 9) * i.sc / 2, h = (i.h || 24) * i.sc, m = i.over ? 10 : 0;
    return heads.some(k => Math.hypot(i.wx - k.x, i.wz - k.z) > 0.7 && i.sx + w + m > k.box[0] && i.sx - w - m < k.box[2] && i.sy + m > k.box[1] && i.sy - h - m < k.box[3]);
  }

  // A few line-of-sight tests, nearest (best ranked) first. True when a label changed sides.
  function look(t, cam) {
    const e = cam.position;
    let n = 0, changed = false;
    for (let k = 0; k < order.length && n < SIGHT_PER_FRAME; k++) {
      const i = order[k];
      if (!i.vis || i.sight === false || (i.seen !== undefined && t < i.due)) continue;
      n++;
      const was = i.seen;
      if (own(i)) i.seen = true;
      else {
        // 2 / -2: seen / hidden from every eye position tried; ±1: at an edge, where a label keeps the side it was on
        const r = sight.verdict(e.x, e.y, e.z, i.wx, i.wy, i.wz, MARGIN, i.slack ?? SLACK);
        if (r === 2) i.seen = true; else if (r === -2) i.seen = false; else if (was === undefined) i.seen = r > 0;
      }
      i.due = t + (k < budget * 2 ? SIGHT_EVERY : SIGHT_EVERY * 2.5);
      if (i.seen !== was) changed = true;
    }
    stats.looks += n;
    return changed;
  }

  const api = {
    /** { pos:[x,y,z] | object:Object3D (+ lift), text, sub?, kind?: 'name'|'title'|'hint'|'plaque', near?: m, far?: m, priority?: n,
     *    sight?: false (never hidden by walls), slack?: m (how far in front of the anchor the sight line stops; default 0.6),
     *    of?: thing | id (the interactable this label names, when it does not sit within 2.5 m of that thing's focus point) } */
    add(o) {
      // `sk` and `due` start as fractions on purpose. Only the labels that are looked at or faded would turn them
      // from whole numbers into fractions, and V8 then keeps those labels as a different kind of object, which
      // slows every loop over the labels (measured: 0.035 ms a frame with 63 labels).
      // `dim` (see fade()) starts a hair over 1 for the same reason, and is used as min(1, dim): unchanged it changes nothing
      const item = { near: 0, far: 60, priority: 0, lift: 0, ...o, el: make(o), shown: 0, score: 0, seen: undefined, sk: 0.999999, due: -0.5, dim: 1.000001, sc: 1.000001, over: false, w: 0, h: 0, wx: 0, wy: 0, wz: 0 };
      items.add(item);
      return {
        set(text, sub) { item.el.firstChild.textContent = text; if (sub !== undefined) { let s = item.el.children[1]; if (!s) { s = document.createElement('div'); s.className = 'wl-s'; item.el.appendChild(s); } s.textContent = sub; } },
        move(pos) { item.pos = pos; },
        highlight(on) { item.el.classList.toggle('wl-hot', !!on); item.hot = !!on; },
        show(on) { item.off = !on; },
        /** A realm's own fade over the layer's (0..1, at once: the realm eases it), e.g. a name nearing the frame's edge. */
        fade(k) { item.dim = Math.max(0, Math.min(1, +k || 0)); },
        remove() { item.el.remove(); item.vis = false; items.delete(item); },
      };
    },
    clear() { for (const i of items) { i.el.remove(); i.vis = false; } items.clear(); order = []; attended.clear(); },
    setBudget(n) { budget = n; },
    /** Whoever walks with the visitor (ui/together.js): no label lies across their head or their name.  fn() -> [{ x, z, box }], or null. */
    clearOf(fn) { clear = fn; },
    /**
     * What blocks sight in the realm the visitor stands in: a list of occluders (core/sight.js), or null for none.
     * Call it again when the realm's walls change (a structure raised while the visitor is there).
     */
    setSight(occluders) {
      const s = occluders && occluders.length ? createSight(occluders) : null;
      sight = s && s.count ? s : null;
      for (const i of items) i.seen = undefined;
    },
    /** The thing the visitor has stepped up to or opened a card for (or null), by slot: its labels are never hidden. */
    attend(slot, thing) { if (thing) attended.set(slot, thing); else attended.delete(slot); },
    /** For tests and tuning: every label with where it stands, and what the sight tests have cost. */
    inspect() {
      return { occluders: sight ? sight.count : 0, looks: stats.looks, ms: stats.ms, frames: stats.frames,
        labels: [...items].map(i => ({ text: i.el.firstChild.textContent, kind: i.kind || 'name', pos: [i.wx, i.wy, i.wz], inView: !!i.vis, seen: i.seen, win: !!i.win, opacity: i.el.style.display === 'none' ? 0 : +i.el.style.opacity })) };
    },
    update(t, dt) {
      const cam = engine.camera, w = layer.clientWidth || window.innerWidth, h = layer.clientHeight || window.innerHeight;
      cam.updateMatrixWorld();                               // labels run before the render: use this frame's camera, not the last
      const ranked = [];
      let rerank = false;
      for (const i of items) {
        if (i.object) { i.object.getWorldPosition(v); v.y += i.lift; } else v.set(i.pos[0], i.pos[1], i.pos[2]);
        i.wx = v.x; i.wy = v.y; i.wz = v.z;
        const d = v.distanceTo(cam.position);
        v.project(cam);
        i.vis = !i.off && v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && d <= i.far && d >= i.near;
        i.sx = (v.x * 0.5 + 0.5) * w; i.sy = (-v.y * 0.5 + 0.5) * h; i.d = d;
        // nearer and more central wins; hovered things always show
        i.score = i.vis ? (i.hot ? 1e6 : 0) + i.priority * 40 - d - Math.hypot(v.x, v.y) * 18 : -1e9;
        if (i.vis) ranked.push(i); else i.win = false;         // out of view: no longer a winner (it must earn its place again)
        if (i.vis && !i.wasVis) rerank = true;
        i.wasVis = i.vis;
        // what the eye last saw of a label goes stale once it is out of view: it is looked at again before it returns
        if (!sight || i.sight === false) i.seen = true; else if (!i.vis) i.seen = undefined;
      }
      let assign = rerank || (tick++ & 3) === 0;
      if (assign) { ranked.sort((a, b) => b.score - a.score); order = ranked; }
      if (sight && order.length) {
        const t0 = performance.now();
        if (look(t, cam)) assign = true;
        stats.ms += performance.now() - t0;
      }
      stats.frames++;
      // the budget goes to labels the eye can see: one behind a wall does not take a place from one in the open
      if (assign) { let k = 0; for (const i of order) i.win = i.vis && i.seen === true && k++ < budget; }
      const heads = clear ? clear() : null, some = !!(heads && heads.length);
      for (const i of items) {
        if (some && i.vis && i.win) { i.sc = Math.min(1.15, Math.max(0.72, 14 / (i.d + 6) + 0.62)); i.over = across(i, heads); } else if (i.over) i.over = false;
        const fade = i.vis && i.win && !i.over ? Math.min(1, Math.max(0, (i.far - i.d) / (i.far * 0.25))) : 0;
        // behind a wall, and coming back from behind one, the sight fade alone carries the label (a steady 0.2 s);
        // every other change (distance, budget, leaving the view) keeps the layer's own easing
        if (i.seen === false) { if (i.sk <= 0) i.shown = 0; }
        else if (i.seen === true && i.sk <= 0) i.shown = fade;
        else i.shown += (fade - i.shown) * Math.min(1, dt * 7);
        if (i.seen === true && i.sk < 1) i.sk = Math.min(1, i.sk + dt / SIGHT_FADE);
        else if (i.seen === false && i.sk > 0) i.sk = Math.max(0, i.sk - dt / SIGHT_FADE);
        const op = i.shown * i.sk * i.sk * (3 - 2 * i.sk) * Math.min(1, i.dim);
        if (op < 0.01) { if (i.el.style.display !== 'none') i.el.style.display = 'none'; continue; }
        if (i.el.style.display === 'none') i.el.style.display = '';
        i.el.style.opacity = op.toFixed(3);
        const sc = Math.min(1.15, Math.max(0.72, 14 / (i.d + 6) + 0.62));
        i.el.style.transform = `translate(-50%, -100%) translate(${i.sx.toFixed(1)}px, ${i.sy.toFixed(1)}px) scale(${sc.toFixed(3)})`;
      }
    },
  };
  return api;
}
