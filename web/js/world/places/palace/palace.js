// THE PALACE KIT: the house's own arches, walls, columns, vaults, domes, lanterns and doors, so that eighteen halves read as one house.
// Taken from the court and her room (which keep their own code and their look); the furniture is in furnish.js, the far likeness of the house in silhouette.js.
//
//   const K = palaceKit({ engine, st, root, walk, occluders, q });          root: the group everything goes into (the half's own)
//   K.wall([-13, 33], [13, 33], { h: 20, t: 1.2, look: [0, -1], holes: [{ at: [0, 33], w: 5, h: 8, lobes: 11 }] })
//   K.arcade([-9, 30], [-9, -30], { bays: 14, capital: 3.4, h: 8, look: [1, 0] })
//   const v = K.vault({ hw: 13, hd: 33, to: 4, y: 14, top: 22, rows: 15, at: [0, 0] }); parts.push(...v.parts)
//   K.doors('hall')                                                        every door of this half (plan.js), its arch, its light, the likeness behind it, its walls
//   K.lanterns([[0, 9, 0, 6, 20]])  K.flames                               [x, y, z, size, height it hangs from]; flames go to sparks()
//   K.finish({ key, glsl, uniforms, pars })                                bake, lampLight with the pierced lamps, draw order: last, when everything stands
import { createStage } from '../common.js';
import { NIGHT, HOUR } from './light.js';
import { THREE, createField, lampLight } from '../common.js';
import { V, TAU, prep, merge, place, box, lathe, Profile, dressed, TILE, wallMaterial, plasterMaterial, cedar, archLine, archWall, trim, ROPE, honeycomb, rectRound, kiteDome, silkMaterial, lantern, lanternMaterial, giveLocal } from '../palace-parts.js';
import { hands, bake, shellsLast, teachPattern, nicheOf, starShallow, FLAT_RIM, M } from './tools.js';
import { doorLight } from './life.js';
import { HALVES, doorsOf } from './plan.js';
import { glimpse } from './silhouette.js';
import { doorView } from './doorviews.js';

/** The hues of the house, sRGB: take them from here, not from memory. */
export const HUE = { amber: 0xffa050, gold: 0xffb75e, ember: 0xff8a3a, moon: 0x9ab4ff, sea: 0x6a88ff, blue: 0x5f9ff0, cyan: 0x8fd0d4, pearl: 0xf1e7d8, saffron: 0xc88838, wine: 0x5a1a28, night: 0x1b2f7a, lapis: 0x0f3f58, rose: 0xd88a86, leaf: 0x2f6a4a };
/** The heights that belong to the body, over the floor it stands on: for furniture, spots and the movement maker. */
export const BODY = { seat: 0.46, rail: 1.0, desk: 0.76, bed: 0.62, table: 0.42, step: 0.16 };

/** The line of a horseshoe arch by what one asks of it: clear width at the foot, height at the crown.  lobes: 0 smooth, else 7, 9, 11, 13. */
export function archTo(w, h, { horse = 0.14, point = 0.13, lobes = 0, amp, n = 72 } = {}) {
  const a = w / 2, R = a * (1 + horse), spring = h - R * (1 + 1.6 * point) - Math.sqrt(R * R - a * a); return archLine({ a, h: Math.max(0.12, spring), horse, point, lobes, amp: amp ?? (lobes ? a * 0.55 / Math.max(5, lobes) + 0.02 : 0), n: lobes ? Math.max(n, lobes * 12) : n });
}
const rope = (line, k) => trim(line, ROPE.map(([a, b]) => [a * k, b * k]));

/** The house's one night as a stage for a half: createStage with NIGHT (light.js) and what `o` says otherwise, the key light coming from the moon.  The moon stands where it stands in the
 *  house, however the half is turned: over the court as in the court's view, and for her loggia and gardens as from her balcony, low over the sea. */
export function nightStage(engine, half, o = {}) {
  const h = HALVES[half], t = h.turn * Math.PI / 180, [x, y, z] = NIGHT.moon, moon = o.moon || (h.wing === 'private' ? HOUR.room.moon : [x * Math.cos(t) - z * Math.sin(t), y, x * Math.sin(t) + z * Math.cos(t)]), st = createStage(engine, { pole: true, ...NIGHT, ...o, moon, shadow: o.shadow === false ? false : { ...NIGHT.shadow, ...(o.shadow || {}) } });
  st.key.position.copy(st.sky.moonDir).multiplyScalar((o.shadow?.far ?? NIGHT.shadow.far) * 0.55).add(st.key.target.position); st.key.updateMatrixWorld(true); return st;
}

export function palaceKit({ engine, st, root, walk, occluders = [], q = 2 }) {
  const { S } = st, high = q >= 2, { mesh, many } = hands(S, root), flames = [], kept = {}, once = (k, f) => kept[k] ||= f(), parts = [];
  const mat = {
    wall: (top = 5.6) => once('wall' + top, () => wallMaterial(S, top)), get plaster() { return once('plaster', () => plasterMaterial(S)); }, get gold() { return S.get('gold'); }, get wood() { return once('wood', () => cedar(S)); }, get dark() { return once('dark', () => cedar(S, 0x3a1c0e)); },
    get marble() { return once('marble', () => S.get('pearl', { glow: 0, vein: 0.5, roughness: 0.3 })); }, get roof() { return S.get('lapis', { scale: 2, color: HUE.lapis }); }, get lapis() { return S.get('lapis', { scale: 1.8 }); },
    cloth: c => once('cloth' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68 })), silk: (c = 0xf2e6d6, sheer = 0.46) => once('silk' + c + sheer, () => silkMaterial(S, { color: c, sheer, tag: 'palace-silk-' + c + sheer, glow: 1.3 })),
    get starGold() { return once('starGold', () => dressed(S, 'gold', {}, 'star-gold', 'totalEmissiveRadiance += vec3( 0.30, 0.15, 0.035 );')); }, get night() { return once('night', () => dressed(S, 'lapis', { scale: 0.6 }, 'night-lapis', 'diffuseColor.rgb *= 1.25; totalEmissiveRadiance += vec3( 0.004, 0.010, 0.050 );')); },
    /** A floor of the house: marble slabs with a border of cut tile.  `inner`: glsl of the distance (metres) inside the border's outer edge, from p = vWPos.xz; `band` how wide the border is. */
    floor: ({ tag = 'plain', inner = '1e3', band = 0.8, cell = 0.45, color = 0xd8cfc4, dark = 0.62, mirror = false, roughness = 0.3 } = {}) => once('floor' + tag, () => dressed(S, mirror ? 'pearlfloor' : 'pearl', { glow: 0, vein: 0.5, lustre: 0, roughness, color, mirror, slab: { w: 1.6, d: 1.6, joint: 0.4 } }, 'palace-floor-' + tag, /* glsl */`
      { vec2 p = vWPos.xz; float b = ${inner}; vec3 c = diffuseColor.rgb * ${dark.toFixed(2)}, em = vec3( 0.0 ); float r = roughnessFactor, m = 0.0; if ( b > 0.06 && b < ${band.toFixed(2)} ) { tile( p / ${cell.toFixed(2)}, 0.018, c, r, m, em, 0.0 ); c *= 0.8; } else if ( b > 0.0 && b < ${(band + 0.06).toFixed(2)} ) { c = vec3( 0.80, 0.50, 0.15 ); m = 0.5; r = 0.35; } diffuseColor.rgb = c; roughnessFactor = r; metalnessFactor = m; }`, { pars: TILE })),
  };

  /** A wall from a to b ([x, z]), its face on that line looking toward `look`; its body lies behind.  holes: [{ at: [x, z] on the line, w, h, y: 0, lobes, line?, rope: 1.2, frame: true, solid: true for a window }].
   *  The stone, the inside of the arches, the gilt ropes, the colliders and what hides a label, all from the same numbers. */
  function wall(a, b, { h = 5.6, y = 0, t = 0.5, look = [0, 1], holes = [], material = mat.wall(h), jamb = mat.plaster, back = true, solid = true } = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ln = Math.hypot(...look), nx = look[0] / ln, nz = look[1] / ln, tx = nz, tz = -nx, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m = M(mid[0], y, mid[1], Math.atan2(nx, nz)), at = p => (p[0] - mid[0]) * tx + (p[1] - mid[1]) * tz;
    const hs = holes.map(o => ({ ...o, x: at(o.at), y: o.y || 0, line: o.line || archTo(o.w, o.h, { lobes: o.lobes || 0, n: high ? 96 : 48 }) })), g = archWall({ w: L, h, t, holes: hs, back }); mesh(g.face, material, { m }); if (g.jamb) mesh(g.jamb, jamb, { m });
    for (const o of hs) { const k = o.rope ?? 1.2; if (k) { mesh(rope(o.line.map(([u, v]) => [u + o.x, v + o.y]), k), mat.gold, { m, cast: false }); if (o.frame !== false && !o.y) { const W = o.w / 2 * 1.14 + 0.38, H = o.h + 0.42; if (H < h && W * 2 < L) mesh(rope([[W, 0], [W, H], [-W, H], [-W, 0]].map(([u, v]) => [u + o.x, v]), k * 0.6), mat.gold, { m, cast: false }); } } }
    if (solid) { const cuts = hs.filter(o => o.y < 0.5 && !o.solid).map(o => [o.x - o.w / 2, o.x + o.w / 2]).sort((p, r) => p[0] - r[0]); let s = -L / 2; const piece = (u, v) => { if (v - u < 0.03) return; const c = (u + v) / 2, f = 0.12, d = t + f + (back ? 0.02 : 0), px = mid[0] + tx * c + nx * (f - d / 2), pz = mid[1] + tz * c + nz * (f - d / 2); walk.box({ x: px, z: pz, w: v - u, d, ry: Math.atan2(nx, nz), y0: y, y1: y + h }); if (h > 2.2) occluders.push({ type: 'seg', x1: mid[0] + tx * u - nx * t / 2, z1: mid[1] + tz * u - nz * t / 2, x2: mid[0] + tx * v - nx * t / 2, z2: mid[1] + tz * v - nz * t / 2, t: t / 2, y0: y, y1: y + h }); }; for (const [u, v] of cuts) { piece(s, u); s = v; } piece(s, L / 2); }
    return { m, holes: hs };
  }

  /** The house's column: white marble, a gilt capital; `h` to the top of the capital, `r` of the shaft.  -> { shaft, cap } to be instanced. */
  const column = (h = 2.75, r = 0.095) => once(`column${h},${r}`, () => { const k = r / 0.095, sg = high ? 18 : 10, b = 0.22 * k, c = 0.40 * k; return { shaft: lathe([[1.8 * r, 0, 0.3, true], [1.8 * r, 0.10 * k, 0, true], [1.37 * r, 0.13 * k, 0, false], [1.58 * r, 0.18 * k, 0, false], [1.1 * r, b, 0, true], [r, h - c - 0.07 * k, 0, true], [1.26 * r, h - c - 0.04 * k, 0, false], [r, h - c, 0, true]], sg), cap: merge([lathe([[r, h - c, 0, true], [1.16 * r, h - c + 0.10 * k, 0, false], [1.9 * r, h - 0.17 * k, 0, false], [2 * r, h - 0.15 * k, 0, true]], sg), place(box(4.42 * r, 0.15 * k, 4.42 * r), [0, h - 0.15 * k, 0])]) }; });
  /** Columns at [[x, z, y?], ...], with their posts.  pair: [dx, dz] sets two beside each other. */
  function columns(list, { h = 2.75, r = 0.095, pair = null } = {}) { const c = column(h, r), ms = list.flatMap(([x, z, y = 0]) => pair ? [M(x - pair[0] / 2, y, z - pair[1] / 2), M(x + pair[0] / 2, y, z + pair[1] / 2)] : [M(x, y, z)]); many(c.shaft, mat.marble, ms); many(c.cap, mat.gold, ms); ms.forEach(m => walk.post({ x: m.elements[12], z: m.elements[14], r: 2.05 * r, y0: m.elements[13], y1: m.elements[13] + h })); return ms.length; }

  /** A row of horseshoe arches on twin columns from a to b, as in the court.  capital: height of the columns; h: top of the wall over them; look: the side it is seen from; t: its thickness; lobes. */
  function arcade(a, b, { bays = 8, capital = 2.75, h = 6.6, y = 0, look = [0, 1], t = 0.42, r = 0.095, lobes = 0, material = mat.wall(h), ends = true, rope: k = 0.9 } = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), B = L / bays, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ln = Math.hypot(...look), nx = look[0] / ln, nz = look[1] / ln, ry = Math.atan2(nx, nz), clear = B - Math.max(0.68, 4.6 * r), up = h - capital, line = archTo(clear, Math.min(up - 0.35, clear * 0.72), { lobes, horse: 0.15, point: 0.12, n: high ? 44 : 24 });
    const g = archWall({ w: B, h: up, t, holes: [{ x: 0, line }] }), at = i => [a[0] + ux * B * i, a[1] + uz * B * i], ms = Array.from({ length: bays }, (_, i) => { const [x, z] = at(i + 0.5); return M(x, y + capital, z, ry); }); many(g.face, material, ms); many(g.jamb, mat.plaster, ms); many(rope(line, k), mat.gold, ms, { cast: false });
    const gap = Math.max(0.24, 2.5 * r), c = column(capital - 0.15, r), cs = []; for (let i = ends ? 0 : 1; i <= bays - (ends ? 0 : 1); i++) { const [x, z] = at(i); for (const s of [-0.5, 0.5]) { const X = x - nx * (t / 2 - s * gap), Z = z - nz * (t / 2 - s * gap); cs.push(M(X, y, Z, ry)); walk.post({ x: X, z: Z, r: 2.05 * r, y0: y, y1: y + capital }); } }
    many(c.shaft, mat.marble, cs); many(c.cap, mat.gold, cs); const blocks = []; for (let i = ends ? 0 : 1; i <= bays - (ends ? 0 : 1); i++) { const [x, z] = at(i); blocks.push(M(x - nx * t / 2, y + capital - 0.15, z - nz * t / 2, ry)); } many(box(B - clear + 0.02, 0.15, gap + 4.6 * r), mat.marble, blocks); return { bay: B, clear, line, at };
  }

  /** A honeycomb that closes from a rectangle (hw x hd, half sizes; or `path`) to a round opening of radius `to`: niches in rows, three thicknesses, gilt rims near by.  -> { cells, parts } */
  function vault({ hw = 6, hd = 6, to = 2, path = null, y = 5.6, top = 9, rows = 10, width = 0.5, at = [0, 0], rims = true, shell = mat.plaster } = {}) {
    const ys = Array.from({ length: rows + 1 }, (_, k) => y + (top - y) * Math.pow(k / rows, 0.96)), hc = honeycomb({ path: path || rectRound(hw, hd, to, rows), ys, width }), o = M(at[0], 0, at[1]), cells = hc.cells.map(m => o.clone().multiply(m)); mesh(hc.back, shell, { m: o });
    const near = nicheOf(high ? 7 : 4, high ? 6 : 4, high ? 10 : 5, FLAT_RIM), far = nicheOf(4, 4, 5, FLAT_RIM), f = [createField(cells, high ? [{ geo: near.shell, mat: shell, upto: 18 }, { geo: far.shell, mat: shell, upto: 120 }] : [{ geo: far.shell, mat: shell, upto: 120 }], { cell: 10, name: 'comb' })]; if (rims) f.push(createField(cells, [{ geo: far.rim, mat: mat.gold, upto: high ? 60 : 30 }], { cell: 10, name: 'comb-rim' }));
    for (const x of f) { root.add(x.object); parts.push(x); } return { cells, parts: f, ys };
  }
  /** The dome of crossing cedar ribs with a gold star in every coffer (her room's).  -> the height of its eye */
  function starDome({ radius = 5.45, height = 4.6, y = 7.46, eye = 0.9, m = 24, rib = 0.10, depth = 0.13, at = [0, 0], stars = true } = {}) { const d = kiteDome({ radius, height, y, eye, m, rib, depth }), o = M(at[0], 0, at[1]); mesh(d.shell, mat.night, { m: o }); mesh(d.ribs, mat.wood, { m: o }); if (stars) many(starShallow(), mat.starGold, d.stars.map(s => o.clone().multiply(s)), { cast: false, noAir: true }); mesh(lathe([[radius + 0.1, y - 0.16, 0.2, true], [radius - 0.10, y - 0.16, 0, true], [radius - 0.16, y - 0.10, 0, false], [radius - 0.10, y - 0.02, 0, true], [radius - 0.02, y + 0.04, 0, true]], high ? 96 : 48), mat.starGold, { m: o }); return y + height * Math.sin(Math.acos(eye / radius)); }

  /** Pierced brass lamps: [x, y, z, size (1 = 82 cm across), height of what it hangs from].  Their light on the stone is yours: starNear( vec3( x, y, z ), colour, reach, turn ) in finish(). */
  function lanterns(list, { k = 0.42 } = {}) { const L = once('lantern', lantern), skin = once('lampskin', () => giveLocal(lanternMaterial(S))), ms = list.map(([x, y, z, s = 1], i) => M(x, y - 0.42 * s, z, i * 0.7, s)); many(L.body, skin, ms, { cast: false }); many(L.solid, mat.gold, ms, { cast: false }); const rods = list.filter(l => l[4]).map(([x, y, z, s = 1, top]) => M(x, (y + 0.55 * s + top) / 2, z, 0, [1, top - y - 0.55 * s, 1])); if (rods.length) many(prep(new THREE.CylinderGeometry(0.012, 0.012, 1, 5)), mat.gold, rods, { cast: false, noAir: true }); for (const [x, y, z, s = 1] of list) flames.push({ at: [x, y, z], size: 1.15 * s, k, color: 0xffa24a }); }
  /** Little oil flames in glass along the water, on steps, on tables: [[x, y, z], ...]; one draw call for the cups, the flames go to `flames`. */
  function candles(list, { size = 0.42, k = 1.1 } = {}) { const cup = once('cup', () => lathe([[0.001, 0, 0, true], [0.07, 0, 0, true], [0.08, 0.02, 0, true], [0.03, 0.04, 0, false], [0.025, 0.10, 0, false], [0.09, 0.15, 0, false], [0.10, 0.17, 0, true], [0.085, 0.17, 0, true], [0.02, 0.12, 0.5, true]], high ? 16 : 9)); many(cup, mat.gold, list.map(([x, y, z]) => M(x, y, z)), { cast: false }); for (const [x, y, z] of list) flames.push({ at: [x, y + 0.24, z], size, k, color: 0xffa24a }); }

  /** The doors of a half (plan.js): an arch in a slab of lace, gilt rope, a sheet of light, and behind it the likeness of the hall beyond; the sill to stand on and the jambs one cannot pass.
   *  The likeness closes the arch at the back of its reveal: it reckons its depth from the eye, so it may stand that close, and nothing dark shows beside or above it.
   *  skip: doors you frame yourself, by the name of the half (or place) they lead to; hue: { hall: colour }; own: names of doors before which you hang a likeness of your own.
   *  Returns doorsOf(half), ready for `doors`. */
  function doors(half, { skip = [], hue = {}, own = [], plain = false } = {}) {
    const list = doorsOf(half); for (const d of list) { const to = d.to.half || d.to; if (skip.includes(to)) continue; const l = Math.hypot(...d.out), nx = d.out[0] / l, nz = d.out[1] / l, m = M(d.at[0], d.at[1], d.at[2], Math.atan2(nx, nz)), W = d.w + 1.0, H = d.h + 0.55, line = archTo(d.w, d.h, { lobes: plain ? 0 : d.w > 3.9 ? 13 : 9, n: high ? 108 : 60 }), g = archWall({ w: W, h: H, t: 0.36, holes: [{ x: 0, line }] });
      mesh(g.face, mat.plaster, { m }); mesh(g.jamb, mat.plaster, { m }); mesh(rope(line, 1.0), mat.gold, { m, cast: false }); mesh(merge([place(box(0.12, H, 1.0), [-W / 2 + 0.06, 0, -0.8]), place(box(0.12, H, 1.0), [W / 2 - 0.06, 0, -0.8]), place(box(W, 0.12, 1.0), [0, H - 0.12, -0.8]), place(box(W, H, 0.1), [0, 0, -1.4])]), mat.dark, { m });
      const c = hue[to] ?? (d.to.half ? HUE.amber : HUE.blue), view = own.includes(to) || !d.to.half ? null : doorView(half, to, st.scene.userData.views ||= [], { low: q === 0 }), back = own.includes(to) ? null : glimpse(S, { w: W, h: H, arch: [d.w, d.h], color: c, view }), veil = doorLight(S, { w: d.w + 0.1, h: d.h, color: c, k: view?.taken ? 0.16 : 0.55 }), grp = new THREE.Group(); if (back) { back.position.z = -0.29; back.userData.soft = true; } veil.position.z = -0.22; for (const o of [back, veil]) if (o) { o.updateMatrix(); grp.add(o); } grp.applyMatrix4(m); root.add(grp); grp.updateMatrixWorld(true);
      const tx = nz, tz = -nx; for (const s of [-1, 1]) { const u = s * (d.w / 2 + 0.25); walk.box({ x: d.at[0] + tx * u - nx * 0.6, z: d.at[2] + tz * u - nz * 0.6, w: 0.5, d: 1.5, ry: Math.atan2(nx, nz), y0: d.at[1] - 0.2, y1: d.at[1] + H }); } walk.box({ x: d.at[0] - nx * 1.35, z: d.at[2] - nz * 1.35, w: W, d: 0.3, ry: Math.atan2(nx, nz), y0: d.at[1] - 0.2, y1: d.at[1] + H });
      const h = d.w / 2, c4 = [[-h, 0.7], [h, 0.7], [h, -1.2], [-h, -1.2]].map(([u, v]) => [d.at[0] + tx * u + nx * v, d.at[2] + tz * u + nz * v]); walk.floor({ poly: c4 }, d.at[1]); const sh = new THREE.ShapeGeometry(new THREE.Shape([[-h - 0.1, -0.7], [h + 0.1, -0.7], [h + 0.1, 1.3], [-h - 0.1, 1.3]].map(p => new THREE.Vector2(...p)))).rotateX(-Math.PI / 2); mesh(sh, mat.marble, { m: m.clone().multiply(M(0, 0.004, 0)), cast: false }); }
    return list;
  }

  /** Last, when everything stands: joins what shares a stone, gives every stone the lamps (`starNear`, `lamp`, `beam`, `wide` in `glsl`; docs/PLACES.md, "Light") and sets the draw order. */
  function finish({ key, glsl, uniforms = {}, pars = '' }) { bake(root); root.updateMatrixWorld(true); shellsLast(root); st.sky.object.renderOrder = 4; lampLight(root, { key: 'palace-' + key, glsl, uniforms, pars }); teachPattern(root, high ? 1 : 2); root.traverse(o => { if (o.isMesh && o.material.transparent) o.material.forceSinglePass = true; }); }
  return { S, q, high, st, root, walk, occluders, mesh, many, M, mat, flames, parts, wall, column, columns, arcade, vault, starDome, lanterns, candles, doors, finish, archTo, rope, silk: mat.silk };
}
