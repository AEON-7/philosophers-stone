// FURNITURE OF THE HOUSE THAT ONE CAN USE.  Every piece stands where its matrix `m` says, looks to +z of it, bars the way with its own colliders, and
// returns { uses, spots }:
//   uses    pieces for the half's `furniture` (places/use.js, docs/PLACES.md "Furniture"): sit, lie, lean, by clicking the piece itself
//   spots   the same places for a living figure: { at, y, seat | bed | rail, look, pose, up, other } in the half's own metres, exact heights, `other` = where the second one is
//           (copy them into spots.js with a title and a reason; furnish.js draws nothing of hers)
//   const f = furnisher(K);   const d = f.divan(M(0, 0, 4, Math.PI), { id: 'tea', len: 2.6 });   return { ..., furniture: [...d.uses] }
import { THREE } from '../common.js';
import { V, prep, merge, place, box, cyl, lathe, Profile, archLine, silkMaterial, cloth, lerp } from '../palace-parts.js';
import { divan as divanMesh, pillow, M } from './tools.js';
import { lattice } from './room.js';
import { BODY, HUE } from './palace.js';

const r3 = v => +v.toFixed(3);
export function furnisher(K) {
  const { mesh, many, mat, walk, high } = K, p = V(), pt = (m, x, y, z) => { p.set(x, y, z).applyMatrix4(m); return [r3(p.x), r3(p.y), r3(p.z)]; }, turn = m => Math.atan2(m.elements[8], m.elements[10]);
  const block = (m, x, z, w, d, y1, y0 = 0) => { const [X, Y, Z] = pt(m, x, y0, z); walk.box({ x: X, z: Z, w, d, ry: turn(m), y0: Y - 0.2, y1: Y + y1 - y0 }); };
  /** A place to sit at local x, z: the clickable part w x d x h round it, the eye over it, looking to `look` (local), getting up to `up` (local). */
  function seat(m, id, o) {
    const { x = 0, z = 0.5, w = 0.9, d = 0.9, h = 1.0, y = BODY.seat, look = [x * 0.4, 1.25, 8], up = [x, z + 0.95], title = 'The divan', note, with: w2, other, eye = y + 0.72, fov = 62 } = o, a = pt(m, x, 0, z), b = pt(m, ...look), u = pt(m, up[0], 0, up[1]);
    return { use: { id, title, use: 'sit', at: pt(m, x, h / 2, z - 0.05), size: [w, h, d], turn: turn(m), eye, focus: { pos: a, look: b, fov }, up: [u[0], u[2], u[1]], ...(w2 ? { with: w2 } : {}), ...(note ? { note } : {}) }, spot: { at: [a[0], a[2]], y: a[1], seat: r3(y), look: [b[0], b[2]], pose: 'sit', up: [u[0], u[2]], ...(other ? { other: pt(m, other[0], 0, other[1]).filter((_, i) => i !== 1) } : {}) } };
  }
  const pack = l => ({ uses: l.map(s => s.use), spots: l.map(s => s.spot) });
  return {
    seat, block, pt,
    /** The low divan of the court, back at z = 0: places for two and more, 1 m apart. */
    divan(m, { id = 'divan', len = 2.6, title = 'The divan', note, seed = 1, cover = HUE.night, look } = {}) {
      divanMesh({ mesh, m, len, tile: mat.plaster, wood: mat.wood, cloth: mat.cloth(cover), colours: [HUE.cyan, HUE.pearl, HUE.saffron, HUE.wine].map(mat.cloth), gold: mat.gold, seed }); block(m, 0, 0.43, len + 0.1, 0.96, 1.0);
      const n = Math.max(1, Math.floor((len - 0.4) / 1.0)), xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * Math.min(1.1, (len - 0.9) / Math.max(1, n - 1) || 0)); return pack(xs.map((x, i) => { const j = i % 2 ? i - 1 : i + 1 < n ? i + 1 : i - 1; return seat(m, `${id}-${i + 1}`, { x, z: 0.52, title, note, w: len / n, up: [x, 1.42], ...(look ? { look } : {}), ...(j >= 0 ? { with: `${id}-${j + 1}`, other: [xs[j], 0.52] } : {}) }); }));
    },
    /** A chair of cedar with a horseshoe back and a cushion; origin under its seat, looking to +z. */
    chair(m, { id = 'chair', title = 'The chair', note, cover = HUE.wine, look, up = [0.75, 0.1] } = {}) {
      const g = []; for (const x of [-0.24, 0.24]) { g.push(place(box(0.05, 0.42, 0.05), [x, 0, 0.22]), place(box(0.05, 0.62, 0.05), [x, 0, -0.24]), place(box(0.05, 0.05, 0.50), [x, 0.62, 0])); g.push(place(box(0.05, 0.22, 0.05), [x, 0.42, 0.22])); } g.push(place(box(0.56, 0.05, 0.54), [0, 0.38, 0])); mesh(merge(g), mat.wood, { m });
      const l = archLine({ a: 0.25, h: 0.30, horse: 0.10, point: 0.14, lobes: 7, amp: 0.03, n: 56 }), sh = new THREE.Shape(l.map(([a, b]) => new THREE.Vector2(a, b))); mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: false }).translate(0, 0.44, -0.265), mat.wood, { m }); mesh(pillow(0.52, 0.12, 0.50, 3), mat.cloth(cover), { m: m.clone().multiply(M(0, BODY.seat - 0.03, 0.01)) }); block(m, 0, 0, 0.62, 0.62, 1.1);
      return pack([seat(m, id, { z: 0.02, w: 0.7, d: 0.7, h: 1.1, title, note, up, ...(look ? { look } : {}) })]);
    },
    /** A round cushion on the floor, for a low table. */
    pouf(m, { id = 'pouf', title = 'A cushion', color = HUE.saffron, look } = {}) { mesh(pillow(0.74, 0.32, 0.74, 4), mat.cloth(color), { m: m.clone().multiply(M(0, 0.16, 0)) }); block(m, 0, 0, 0.66, 0.66, 0.4); return pack([seat(m, id, { z: 0, y: 0.26, w: 0.8, d: 0.8, h: 0.5, title, up: [0, -0.85], ...(look ? { look } : {}) })]); },
    /** The writing table, 1.6 x 0.75, its top at BODY.desk; the chair stands before it at +z, looking to -z.  -> book, ink: where they lie. */
    desk(m, { id = 'desk', title = 'The writing table', note, w = 1.6, d = 0.75 } = {}) { const y = BODY.desk, g = [place(box(w, 0.045, d), [0, y - 0.045, 0]), place(box(w - 0.12, 0.10, d - 0.10), [0, y - 0.145, 0])]; for (const x of [-1, 1]) for (const z of [-1, 1]) g.push(place(box(0.06, y - 0.14, 0.06), [x * (w / 2 - 0.09), 0, z * (d / 2 - 0.08)])); mesh(merge(g), mat.wood, { m }); mesh(place(box(w + 0.012, 0.012, d + 0.012), [0, y - 0.026, 0]), mat.gold, { m }); block(m, 0, 0, w, d, y); const c = this.chair(m.clone().multiply(M(0, 0, d / 2 + 0.24, Math.PI)), { id, title, note, look: [0, 0.95, 1.2], up: [0.8, -0.3] }); c.spots[0].pose = 'write'; c.spots[0].desk = y; c.spots[0].book = pt(m, 0, y, d / 2 - 0.22); c.spots[0].ink = pt(m, 0.42, y, 0.02); return { ...c, top: y, book: c.spots[0].book, ink: c.spots[0].ink }; },
    /** A great bed, its head at z = 0, 2.3 m wide, 2.2 m long, under a canopy of silk (h: its height; 0: none).  Two can lie in it and look up, two can sit on its foot. */
    bed(m, { id = 'bed', title = 'The great bed', note = 'Lie down and look up; any step gets you up again.', cover = HUE.night, trimHue = HUE.pearl, silk = HUE.pearl, h = 3.3, up = null } = {}) {
      const W = 2.3, L = 2.2, y = BODY.bed, on = (g, mm, o = {}) => mesh(g, mm, { m, ...o }); on(merge([place(box(W + 0.16, 0.26, L + 0.14), [0, 0.06, L / 2]), place(box(W + 0.26, 0.06, L + 0.24), [0, 0.32, L / 2])]), mat.wood); on(place(box(W + 0.28, 0.02, L + 0.26), [0, 0.345, L / 2]), mat.gold);
      { const g = prep(new THREE.BoxGeometry(W, 0.26, L, 14, 3, 14)), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i) / W * 2, z = q.getZ(i) / L * 2, u = q.getY(i) / 0.26 * 2, k = Math.pow(Math.max(Math.abs(x), Math.abs(z)), 8); q.setY(i, q.getY(i) - (u > 0 ? 0.05 * k - 0.010 * Math.sin(x * 6 + z * 3) : 0)); } g.computeVertexNormals(); on(g, mat.cloth(trimHue), { m: m.clone().multiply(M(0, y - 0.13, L / 2)) }); }
      on(cloth(high ? 40 : 18, high ? 40 : 18, (u, v) => { const a = (u - 0.5) * 2, w = W / 2 + 0.04, s = Math.abs(a) * (w + 0.34), over = Math.max(0, s - w), z = lerp(0.95, L + 0.36, v), f = Math.max(0, z - L - 0.03); return V(Math.sign(a) * (Math.min(s, w) + 0.05 * (1 - Math.exp(-over * 12)) + 0.02 * Math.sin(z * 11) * Math.min(1, over * 4)), y + 0.022 + 0.012 * Math.sin(a * 7 + z * 4) - over - f, Math.min(z, L + 0.03) + 0.05 * (1 - Math.exp(-f * 12))); }), Object.assign(mat.cloth(cover), { side: THREE.DoubleSide }));
      const cs = [[-0.55, 0.34, 0.92, 0.22, 0.52, HUE.pearl], [0.55, 0.34, 0.92, 0.22, 0.52, HUE.pearl], [-0.55, 0.16, 0.8, 0.24, 0.6, HUE.cyan], [0.55, 0.16, 0.8, 0.24, 0.6, HUE.cyan]]; cs.forEach(([x, z, w, t, d, c], i) => on(pillow(w, t, d, i + 2), mat.cloth(c), { m: m.clone().multiply(i > 1 ? M(x, y + 0.24, z, 0, 1, 1.1) : M(x, y + 0.08, z, 0, 1, 0.10)) }));
      { const l = archLine({ a: W / 2, h: 0.55, horse: 0.02, point: 0.10, lobes: 9, amp: 0.11, n: high ? 108 : 60 }), sh = new THREE.Shape(l.map(q => new THREE.Vector2(...q))); on(new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }).translate(0, 0.36, -0.08), mat.lapis); on(K.rope(l, 0.9).translate(0, 0.36, -0.01), mat.gold); }
      if (h) { const post = new Profile(0.07, 0, 6); post.up(0.10).torus(0.06, 0.02).to(0.036, post.y).to(0.028, h * 0.62).torus(0.07, 0.02).to(0.028, post.y).to(0.024, h - 0.1).ovolo(0.05, 0.03).to(0, h + 0.12); const g = lathe(post, high ? 12 : 8); for (const x of [-1, 1]) for (const z of [0.02, L + 0.02]) on(g.clone(), mat.gold, { m: m.clone().multiply(M(x * (W / 2 + 0.06), 0, z)) });
        const sk = mat.silk(silk, 0.40), sm = g2 => { const o = on(g2, sk, { cast: false, soft: true, noAir: true }); o.renderOrder = 5; }; sm(cloth(high ? 40 : 20, high ? 26 : 14, (u, v) => V((u - 0.5) * (W + 0.12), h - 0.04 - 0.34 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + 0.03 * Math.sin(v * 38), v * (L + 0.04)), (u, v) => 0.3 * Math.sin(v * Math.PI))); for (const x of [-1, 1]) for (const z of [0.02, L + 0.02]) sm(cloth(high ? 26 : 14, high ? 30 : 16, (u, v) => { const a = (u - 0.5) * 2, k = 1 - 0.72 * Math.exp(-(((v - 0.5) / 0.12) ** 2)); return V(x * (W / 2 + 0.08) + x * 0.05 * Math.sin(a * 12) * (0.4 + v) * k, lerp(h, 0.05, v), z + a * (0.10 + 0.22 * v) * k); }, (u, v) => 0.6 * v)); }
      block(m, 0, L / 2, W + 0.3, L + 0.2, 1.5); const uses = [], spots = [];
      for (const s of [-1, 1]) { const x = s * 0.55, head = pt(m, x, y + 0.20, 0.42), lk = pt(m, x * 0.4, Math.max(4.4, h + 1.4), 2.6), u = up ? pt(m, up[0] * s, 0, up[1]) : pt(m, s * (W / 2 + 0.75), 0, 1.3), k = s < 0 ? 'left' : 'right', o = s < 0 ? 'right' : 'left';
        uses.push({ id: `${id}-${k}`, title, note, use: 'lie', at: pt(m, x, 0.75, 0.75), size: [1.12, 0.9, 1.5], turn: turn(m), focus: { pos: head, look: lk, fov: 72 }, up: [u[0], u[2], u[1]], with: `${id}-${o}` });
        const f = seat(m, `${id}-foot-${k}`, { x, z: L - 0.16, w: 1.1, d: 0.7, h: 0.9, y: BODY.bed, title: 'The foot of the bed', up: [x, L + 0.85], with: `${id}-foot-${o}`, other: [-x, L - 0.16], look: [x * 0.4, 1.3, 9] }); uses.push(f.use); spots.push(f.spot);
        const e = pt(m, s * (W / 2 - 0.16), 0, 1.2); spots.push({ at: [u[0], u[2]], y: u[1], pose: 'lie', bed: y, pillow: head, head: pt(m, x, y, 0.42), feet: pt(m, x, y, 2.05), edge: [e[0], e[2]], book: pt(m, x + s * 0.34, y + 0.02, 0.95), look: [lk[0], lk[2]], up: [u[0], u[2]], other: pt(m, -x, y, 0.42) }); }
      return { uses, spots };
    },
    /** The balustrade of the house from a to b ([x, z]) at floor y: pierced work between posts, a broad cap at BODY.rail.  One leans on it every 1.7 m, looking out to `out` ([x, z], the direction).  lean: false for a rail nobody goes to. */
    rail(a, b, { id = 'rail', y = 0, out = [0, -1], lean = true, title = 'The rail', note, look = 30, down = 2, solid = true } = {}) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ln = Math.hypot(...out), ox = out[0] / ln, oz = out[1] / ln, m = M((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(-ox, -oz)), n = Math.max(1, Math.round(L / 2)), g = [place(box(L + 0.1, 0.10, 0.40), [0, BODY.rail - 0.10, 0]), place(box(L, 0.08, 0.24), [0, 0, 0])]; for (let i = 0; i <= n; i++) g.push(place(box(0.20, BODY.rail - 0.1, 0.28), [-L / 2 + L * i / n, 0, 0])); mesh(merge(g), mat.plaster, { m });
      mesh(lattice(-L / 2, 0.07, L, BODY.rail - 0.16, high ? 0.415 : 0.83, (x, yy) => yy > 0.07 && yy < BODY.rail - 0.10, { b: high ? 0.03 : 0.05, t: 0.05 }), mat.plaster, { m, cast: false }); if (solid) walk.wall(a, b, { t: 0.20, y0: y - 0.3, y1: y + 1.3 });
      const uses = [], spots = []; if (lean) { const k = Math.max(1, Math.floor(L / 1.7)); for (let i = 0; i < k; i++) { const x = (i - (k - 1) / 2) * L / k, q = pt(m, x, 0, 0.20), u = pt(m, x, 0, 0.72), l = pt(m, x, -down, -look), w = i % 2 ? i - 1 : i + 1 < k ? i + 1 : i - 1; uses.push({ id: `${id}-${i + 1}`, title, ...(note ? { note } : {}), use: 'lean', at: pt(m, x, BODY.rail / 2 + 0.05, 0), size: [L / k, BODY.rail + 0.1, 0.46], turn: turn(m), focus: { pos: q, look: l, fov: 62 }, up: [u[0], u[2], y], ...(w >= 0 ? { with: `${id}-${w + 1}` } : {}) }); spots.push({ at: [u[0], u[2]], y, rail: BODY.rail, look: [l[0], l[2]], pose: 'lean', ...(w >= 0 ? { other: pt(m, (w - (k - 1) / 2) * L / k, 0, 0.72).filter((_, j) => j !== 1) } : {}) }); } }
      return { uses, spots };
    },
  };
}
