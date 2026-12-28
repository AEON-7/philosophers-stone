// Persona temples, seen from the plaza: one real small building per persona whose TYPE follows its
// `arch` (doric | ionic | dome | ziggurat | obelisk | pagoda) and whose SIZE and ornament follow its glory
// tier (Foundation → Hall → Sanctuary → Basilica → Radiant → Celestial, lib/design.js).
//
//   buildShrine(ctx, persona, { detail, accents }) → Part
//     Local frame: the door faces +Z; y = 0 is the ground.  Unified ivory architecture; the persona's
//     hue appears only on the crown light, the banners and the door glow.
//     part.info = { arch, tier, s, door:{x,y,z,w,h}, crown:[x,y,z], banners:[{x,y,z,w,h}], height, halfW, halfD, radius }
//   With `accents: false` the hue-coloured pieces are left out so a caller can draw all of them
//   instanced (the plaza does); otherwise each shrine carries its own small accent meshes.
import { THREE } from '../core/engine.js';
import { Profile, lathe, sweepLine, merge, place, prep, box, cyl, groundOcc, setWeather, TAU } from '../core/geo.js';
import { columnGeometry } from '../core/kit-column.js';
import { gloryTier } from '../lib/design.js';

const SCALE = [1, 1.16, 1.33, 1.52, 1.74, 2.0];
export const ARCHES = ['doric', 'ionic', 'dome', 'ziggurat', 'obelisk', 'pagoda'];

/** Tier facts for a glory value: { name, index, s (size factor), gold (gilded trim), ornament }. */
export function shrineTier(glory) {
  const t = gloryTier(Number(glory) || 0);
  const i = Math.max(0, Math.min(5, t.index | 0));
  return { name: t.name, index: i, s: SCALE[i], gold: i >= 1, ornament: t.ornament };
}

/** Half-width of a temple across its facade (metres, without the cypress pair the plaza adds), for layout. */
const HALF_W = { doric: 7.2, ionic: 6.4, dome: 8.6, ziggurat: 7.8, obelisk: 5.7, pagoda: 6.8 };
export function shrineHalfWidth(persona) {
  const t = shrineTier(persona && persona.glory);
  return (HALF_W[persona && persona.arch] || HALF_W.doric) * t.s;
}

const colCache = new Map();
function colGeo(o) {
  const key = JSON.stringify([o.height, o.order, o.detail, o.diameter, o.flutes]);
  let g = colCache.get(key);
  if (!g) { g = columnGeometry(o); colCache.set(key, g); }
  return g;
}

/** Segment count for a lathe: halved on lite (far, med/low) temples. */
const SG = (A, n) => (A.lite ? Math.max(8, Math.round(n / 2)) : n);
/** A lite column for far temples at med/low: one 12-sided lathe (base torus, entasis, echinus) + an abacus box. */
const liteCache = new Map();
function liteColumn(H, D, order) {
  const key = [H, D, order].join();
  let g = liteCache.get(key);
  if (g) return g;
  const r0 = D / 2, r1 = r0 * 0.84, capH = order === 'ionic' ? 0.62 * D : 0.5 * D, yTop = H - capH;
  const p = new Profile(order === 'doric' ? r0 : 0.66 * D, 0, 2);
  if (order !== 'doric') p.up(0.12 * D).torus(0.12 * D, 0.03 * D).to(r0, p.y);
  p._push(r0, p.y + (yTop - p.y) * 0.33, 0, false); p._push(r1, yTop, 0, false);
  p.to(r1 + 0.03 * D, yTop).ovolo(order === 'ionic' ? 0.14 * D : 0.26 * D, order === 'ionic' ? 0.12 * D : 0.2 * D).to(0, p.y);
  const ab = order === 'ionic' ? 0.9 * D : 1.18 * D, abH = H - p.y;
  const stone = lathe(p, 12);
  const abacus = box(ab, abH, order === 'ionic' ? 0.72 * D : ab).translate(0, p.y, 0);
  g = { stone: merge([stone, abacus]), capital: null, D };
  liteCache.set(key, g);
  return g;
}
/** A lite ring entablature: architrave, frieze and a projecting cornice as one closed lathe (~1/8 of the kit ring). */
function liteRingEntab(R, h, w, segs) {
  const p = new Profile(R - w / 2, 0, 2);
  p.to(R + w / 2, 0).up(0.34 * h).out(0.03 * h).up(0.36 * h).out(0.05 * h).ovolo(0.1 * h, 0.12 * h).out(0.06 * h).up(0.2 * h).to(R - w / 2, h).to(R - w / 2, 0);
  return lathe(p, segs);
}
// ------------------------------------------------------------------ shared pieces
function crepidoma(A, w, d, steps, rise, run) {
  for (let k = 0; k < steps; k++) {
    const e = (steps - 1 - k) * run;
    A.stone.push(box(w + 2 * e, rise, d + 2 * e, { occBottom: k === 0 ? 0.35 : 0.15, wea: 0.6 }).translate(0, k * rise, 0));
  }
  const halfW = w / 2, halfD = d / 2;
  const ground = (x, z) => {
    const dd = Math.max(Math.abs(x) - halfW, Math.abs(z) - halfD);
    if (dd <= 0) return steps * rise;
    const outer = Math.floor(dd / run);           // 0 = first step ring outside the top
    if (outer >= steps - 0) return undefined;
    return (steps - 1 - outer) * rise;
  };
  return { top: steps * rise, ground };
}
/** Rectangle walls as collider segments (local). */
/** What hides a label behind a temple: one of its solid masses as a box x0..x1, z0..z1, y0..y1 (core/sight.js). */
const mass = (x0, z0, x1, z1, y0, y1) => ({ type: 'seg', x1: x0, z1: (z0 + z1) / 2, x2: x1, z2: (z0 + z1) / 2, t: Math.abs(z1 - z0) / 2, y0, y1 });

function rectSegs(x0, z0, x1, z1, t = 0.3) {
  return [
    { type: 'seg', x1: x0, z1: z0, x2: x1, z2: z0, t }, { type: 'seg', x1: x1, z1: z0, x2: x1, z2: z1, t },
    { type: 'seg', x1: x1, z1: z1, x2: x0, z2: z1, t }, { type: 'seg', x1: x0, z1: z1, x2: x0, z2: z0, t },
  ];
}
/** Door: a dark recess cut back into a wall face at z = zFace, a molded frame and (info) the glow sheet. */
function doorway(A, { w, h, y, zFace, depth = 0.7, frame = 0.34, gold = false, s = 1 }) {
  A.dark.push(box(w, h, depth).translate(0, y, zFace - depth / 2 + 0.02));
  const fp = new Profile(0, 0, 3); fp.to(0.05, 0).up(0.1).ovolo(0.05, 0.04).up(0.14).cyma(0.07, 0.05).up(0.1).to(0, 0.48);
  const fr = A.K.frameGeometry(w, h, fp.pts.map(p => [p[0] * frame * s / 0.48 * 1.6, p[1] * frame * s / 0.48, p[2]]), 1);
  fr.translate(0, y + h / 2, zFace + 0.01);
  (gold ? A.gold : A.trim).push(fr);
  // threshold slab
  A.trim.push(box(w + 0.5 * s, 0.08, 0.9 * s).translate(0, y, zFace + 0.3 * s));
  return { x: 0, y, z: zFace + 0.06, w, h };
}
/** Triangular pediment prism spanning the roof length, raking cornices and two roof slopes. */
function gable(A, { w, h, y, zFront, len, s, gold }) {
  const tri = new THREE.Shape(); tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, h); tri.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(tri, { depth: len, bevelEnabled: false }); prep(g, 0, 1);
  g.translate(0, y, zFront - len); A.wall.push(g);
  const sl = Math.atan2(h, w / 2), L = Math.hypot(w / 2, h) + 0.5 * s;
  for (const sx of [-1, 1]) {
    // raking cornice along the front and back gable edges
    for (const zf of [zFront + 0.12 * s, zFront - len - 0.12 * s]) {
      const c = box(L, 0.3 * s, 0.5 * s); c.translate(0, -0.15 * s, 0);
      c.applyMatrix4(new THREE.Matrix4().makeRotationZ(sx > 0 ? -sl : sl));
      place(c, [sx * w / 4, y + h / 2 + 0.16 * s, zf]); A.trim.push(c);
    }
    // roof slope
    const r = box(L + 0.2 * s, 0.22 * s, len + 0.7 * s); r.translate(0, -0.11 * s, 0);
    r.applyMatrix4(new THREE.Matrix4().makeRotationZ(sx > 0 ? -sl : sl));
    place(r, [sx * (w / 4 + 0.05 * s), y + h / 2 + 0.36 * s, zFront - len / 2]); A.roof.push(r);
  }
  // ridge and acroteria
  A.trim.push(box(0.36 * s, 0.22 * s, len + 0.8 * s).translate(0, y + h + 0.32 * s, zFront - len / 2));
  const acro = [];
  for (const [x, yy, zz] of [[0, y + h + 0.5 * s, zFront + 0.2 * s], [-w / 2, y + 0.25 * s, zFront + 0.2 * s], [w / 2, y + 0.25 * s, zFront + 0.2 * s],
    [0, y + h + 0.5 * s, zFront - len - 0.2 * s]]) {
    const a = new THREE.ConeGeometry(0.32 * s, 0.95 * s, 6); a.translate(x, yy + 0.47 * s, zz); acro.push(prep(a));
  }
  (gold ? A.gold : A.trim).push(merge(acro));
  return y + h + 0.55 * s;
}
/** Straight entablature from the kit (architrave, frieze, dentils, cornice). */
function entab(A, K, { length, height, width, x = 0, y, z, rot = 0, detail }) {
  const p = K.entablature({ length, height, width, detail, dentils: detail >= 1 });
  const g = p.object.geometry.clone(); p.object.geometry.dispose();
  place(g, [x, y, z], rot); A.stone.push(g);
}
function columns(A, { positions, H, order, D, y0, detail, gold }) {
  const g = A.lite ? liteColumn(H, D, order) : colGeo({ height: H, order, detail: Math.min(detail, 1), diameter: D, flutes: detail >= 1 ? 16 : 0 });
  for (const [x, z, y] of positions) {
    A.stone.push(place(g.stone.clone(), [x, y ?? y0, z]));
    if (g.capital) (gold ? A.gold : A.stone).push(place(g.capital.clone(), [x, y ?? y0, z]));
  }
  return g.D;
}
/** Banner poles in the forecourt (bronze, gilt finial); returns banner placements for the hue cloth. */
function bannerPoles(A, { xs, z, H, s, bw, bh }) {
  const out = [];
  for (const x of xs) {
    A.trim.push(place(K_plinthGeo(0.62 * s, 0.6 * s), [x, 0, z]));
    A.bronze.push(place(cyl(0.06 * s, 0.085 * s, H - 0.6 * s, A.lite ? 6 : 10), [x, 0.6 * s, z]));
    A.bronze.push(place(cyl(0.035 * s, 0.035 * s, bw + 0.36 * s, 6), [x, H - 0.25 * s, z], [0, 0, Math.PI / 2]));
    const fin = lathe(new Profile(0.07 * s, 0, 3).torus(0.12 * s, 0.05 * s).to(0.0, 0.36 * s), A.lite ? 6 : 12); place(fin, [x, H, z]); A.gold.push(fin);
    out.push({ x, y: H - 0.3 * s, z: z + 0.09 * s, w: bw, h: bh });
  }
  return out;
}
function K_plinthGeo(w, h) {
  return merge([box(w * 1.16, h * 0.14, w * 1.16, { occBottom: 0.35 }), place(box(w, h * 0.72, w), [0, h * 0.14, 0]), place(box(w * 1.12, h * 0.14, w * 1.12), [0, h * 0.86, 0])]);
}

// ------------------------------------------------------------------ the six types
function doric(A, K, s, tier, detail, o = {}) {
  const ionic = o.ionic;
  const W = (ionic ? 10.2 : 11.4) * s, L = (ionic ? 17.5 : 16.2) * s;
  const H = (ionic ? 6.6 : 6.0) * s, D = ionic ? H / 9 : H / 6.4;
  const n = tier.index >= 2 ? 6 : 4;
  const colliders = [];
  let y0, ground;
  if (!ionic) {
    const c = crepidoma(A, W, L, 3, 0.3 * s, 0.48 * s); y0 = c.top; ground = c.ground;
  } else {
    // Roman podium with a frontal stair
    const P = 1.7 * s, nSt = Math.max(5, Math.round(P / 0.24)), rise = P / nSt, run = 0.4, sw = W * 0.64;
    A.wall.push(box(W + 0.4, P, L + 0.4, { occBottom: 0.35, wea: 0.6 }).translate(0, 0, 0));
    A.trim.push(box(W + 0.7, 0.22 * s, L + 0.7).translate(0, P - 0.22 * s, 0));
    A.trim.push(box(W + 0.75, 0.3 * s, L + 0.75, { occBottom: 0.3 }));
    for (let k = 0; k < nSt; k++) A.stone.push(box(sw, rise * (k + 1), run, { occBottom: 0.2, wea: 0.5 }).translate(0, 0, L / 2 + 0.2 + run * (nSt - k - 0.5)));
    for (const sx of [-1, 1]) A.wall.push(box(0.7 * s, P + 0.25 * s, nSt * run).translate(sx * (sw / 2 + 0.35 * s), 0, L / 2 + 0.2 + nSt * run / 2));
    y0 = P;
    const zs0 = L / 2 + 0.2;
    ground = (x, z) => {
      if (Math.abs(x) <= W / 2 + 0.2 && Math.abs(z) <= L / 2 + 0.2) return P;
      if (Math.abs(x) <= sw / 2 && z > zs0 && z < zs0 + nSt * run) { const k = Math.floor((z - zs0) / run); return rise * (nSt - k); }
      return undefined;
    };
    const hw = W / 2 + 0.2, hd = L / 2 + 0.2;
    colliders.push({ type: 'seg', x1: -hw, z1: -hd, x2: hw, z2: -hd }, { type: 'seg', x1: -hw, z1: -hd, x2: -hw, z2: hd }, { type: 'seg', x1: hw, z1: -hd, x2: hw, z2: hd },
      { type: 'seg', x1: -hw, z1: hd, x2: -sw / 2 - 0.7 * s, z2: hd }, { type: 'seg', x1: hw, z1: hd, x2: sw / 2 + 0.7 * s, z2: hd });
    for (const sx of [-1, 1]) colliders.push({ type: 'seg', x1: sx * (sw / 2 + 0.35 * s), z1: hd, x2: sx * (sw / 2 + 0.35 * s), z2: hd + nSt * run + 0.1, t: 0.4 * s });
  }
  const margin = D * 0.95, sp = (W - 2 * margin) / (n - 1), zf = L / 2 - margin;
  const deep = ionic ? 2 : 1;
  const pos = [];
  for (let i = 0; i < n; i++) pos.push([-W / 2 + margin + i * sp, zf]);
  for (let r = 1; r <= deep; r++) for (const i of [0, n - 1]) pos.push([-W / 2 + margin + i * sp, zf - r * sp]);
  const Dm = columns(A, { positions: pos, H, order: ionic ? 'ionic' : 'doric', D, y0, detail, gold: tier.index >= 3 });
  for (const [x, z] of pos) colliders.push({ type: 'circle', x, z, r: Dm * 0.6 });
  // cella
  const cw = W - 2 * margin - Dm * 0.6, zc = zf - deep * sp - Dm * 0.3, zb = -L / 2 + margin * 0.6;
  const dw = 2.4 * s, dh = Math.max(4.3, 4.3 * s * 0.92);
  A.wall.push(box((cw - dw) / 2, H, zc - zb).translate(-(dw / 2 + (cw - dw) / 4), y0, (zc + zb) / 2));
  A.wall.push(box((cw - dw) / 2, H, zc - zb).translate(dw / 2 + (cw - dw) / 4, y0, (zc + zb) / 2));
  A.wall.push(box(dw + 0.02, H - dh, zc - zb).translate(0, y0 + dh, (zc + zb) / 2));
  A.wall.push(box(dw, 0.3, zc - zb - 0.8).translate(0, y0 + dh - 0.3, (zc + zb) / 2 - 0.4));
  // antae (pilasters closing the cella walls) + wall base
  for (const sx of [-1, 1]) A.trim.push(box(Dm * 0.7, H, 0.5).translate(sx * (cw / 2 - Dm * 0.35), y0, zc + 0.1));
  A.trim.push(box(cw + 0.12, 0.34 * s, zc - zb + 0.12, { occBottom: 0.25 }).translate(0, y0, (zc + zb) / 2));
  colliders.push(...rectSegs(-cw / 2, zb, cw / 2, zc, 0.25));
  const door = doorway(A, { w: dw, h: dh, y: y0, zFace: zc, gold: tier.gold, s });
  // entablature all round, ceiling, gable
  const eh = H * 0.22, ew = Dm * 1.02;
  const xs = W / 2 - margin;
  entab(A, K, { length: W - 2 * margin + ew * 1.1, height: eh, width: ew, y: y0 + H, z: zf, detail });
  entab(A, K, { length: W - 2 * margin + ew * 1.1, height: eh, width: ew, y: y0 + H, z: zb + 0.2, detail: 0 });
  for (const sx of [-1, 1]) entab(A, K, { length: zf - zb - 0.2, height: eh, width: ew, x: sx * xs, y: y0 + H, z: (zf + zb + 0.2) / 2, rot: Math.PI / 2, detail: 0 });
  A.stone.push(box(2 * xs, 0.4, zf - zb).translate(0, y0 + H + eh - 0.42, (zf + zb) / 2));
  if (tier.gold) A.gold.push(box(2 * xs + ew * 1.12, 0.07 * s, 0.08).translate(0, y0 + H + eh * 0.42, zf + ew * 0.62));
  const top = gable(A, { w: 2 * xs + ew * 1.3, h: (2 * xs) * (ionic ? 0.2 : 0.17), y: y0 + H + eh, zFront: zf + ew * 0.55, len: zf - zb + ew * 0.55 + 0.2, s, gold: tier.gold });
  const bannersAt = bannerPoles(A, { xs: [-(W / 2 + 2.2 * s), W / 2 + 2.2 * s], z: L / 2 - 1.0 * s, H: 7.4 * s, s, bw: 1.15 * s, bh: 3.6 * s });
  for (const b of bannersAt) colliders.push({ type: 'circle', x: b.x, z: b.z - 0.09 * s, r: 0.5 * s });
  const occluders = [mass(-cw / 2, zb, cw / 2, zc, 0, y0 + H), mass(-xs, zb, xs, zf, y0 + H, y0 + H + eh + (top - y0 - H - eh) * 0.5)];
  return { door, crown: [0, top + 1.6 * s, zf - (zf - zb) * 0.1], height: top, halfW: W / 2 + 1.0 * s, halfD: L / 2 + (ionic ? 3.6 : 1.4) * s, ground, colliders, banners: bannersAt, occluders };
}

function dome(A, K, s, tier, detail) {
  const run = 0.5 * s, rise = 0.3 * s, Rc = 8.6 * s;
  const pod = new Profile(Rc, 0, 2); for (let k = 0; k < 3; k++) { pod.up(rise, k === 0 ? 0.35 : 0.12); pod.out(-run); } pod.to(0, pod.y);
  A.stone.push(lathe(pod, SG(A, 64), { wea: 0.5 }));
  const y0 = 3 * rise, Rt = Rc - 3 * run;
  const Rd = 4.2 * s, Hc = 5.6 * s, Rp = Rt - 0.8 * s, n = tier.index >= 2 ? 12 : 8, D = Hc / 9;
  const ph = Math.PI / 2 + Math.PI / n;               // a bay (not a column) on the door axis (+Z)
  const pos = []; for (let k = 0; k < n; k++) { const a = ph + k * TAU / n; pos.push([Math.cos(a) * Rp, Math.sin(a) * Rp]); }
  const Dm = columns(A, { positions: pos, H: Hc, order: 'ionic', D, y0, detail, gold: tier.index >= 3 });
  const colliders = pos.map(([x, z]) => ({ type: 'circle', x, z, r: Dm * 0.6 }));
  // ring entablature + the ambulatory roof
  const eh = Hc * 0.2;
  let rg;
  if (A.lite) rg = liteRingEntab(Rp, eh, Dm, 40);
  else { const ring = K.entablature({ radius: Rp, height: eh, width: Dm, detail: Math.min(detail, 1) }); rg = ring.object.geometry.clone(); ring.object.geometry.dispose(); }
  rg.translate(0, y0 + Hc, 0); A.stone.push(rg);
  const yR = y0 + Hc + eh;
  const roof = new Profile(Rp + Dm * 0.8, yR - 0.05, 2); roof.to(Rd + 0.1, yR + 1.1 * s).to(Rd, yR + 1.1 * s);
  A.roof.push(lathe(roof, SG(A, 64), { wea: 0.6 }));
  // drum (walls) with string course and cornice
  const Hd = yR + 1.1 * s + 2.4 * s;
  const drum = cyl(Rd, Rd, Hd - y0, SG(A, 48)); drum.translate(0, y0, 0); A.wall.push(drum);
  const sc = new Profile(Rd, Hd - 0.55 * s, 3); sc.out(0.1 * s).up(0.18 * s).ovolo(0.12 * s, 0.14 * s).up(0.1 * s).out(0.22 * s).up(0.16 * s).cyma(0.12 * s, 0.1 * s).to(Rd - 0.05, sc.y);
  A.trim.push(lathe(sc, SG(A, 64)));
  // dome with Pantheon step rings and a lantern
  const yD = Hd + 0.2 * s, Rdo = Rd + 0.25 * s, hD = Rdo * 0.82;
  const dp = new Profile(Rdo, yD - 0.25 * s, 2);
  const nd = A.lite ? 9 : 14; for (let k = 1; k <= nd; k++) { const a = k / nd * Math.PI / 2; dp._push(Math.max(0.9 * s, Rdo * Math.cos(a)), yD + hD * Math.sin(a), 0, false); }
  A.roof.push(lathe(dp, SG(A, 56), { wea: 1 }));
  for (let k = 0; k < 3; k++) { const r = Rdo + 0.12 * s - k * 0.28 * s; const p = new Profile(r, yD - 0.25 * s + k * 0.42 * s, 2); p.up(0.42 * s).to(r - 0.6 * s, p.y).to(r - 0.6 * s, p.y - 0.42 * s); A.roof.push(lathe(p, SG(A, 56), { wea: 1 })); }
  const yL = yD + hD - 0.15 * s;
  const lan = new Profile(1.15 * s, yL, 3); lan.up(0.2 * s).to(0.85 * s, lan.y).up(1.1 * s).out(0.2 * s).up(0.16 * s).ovolo(0.12 * s, 0.1 * s).to(0, lan.y + 0.36 * s);
  A.trim.push(lathe(lan, SG(A, 32)));
  const fin = lathe(new Profile(0.26 * s, 0, 3).ovolo(0.2 * s, 0.08 * s).up(0.4 * s).torus(0.16 * s, 0.08 * s).to(0.05 * s, 1.0 * s).to(0, 1.3 * s), SG(A, 20));
  const yTop = lan.y; place(fin, [0, yTop, 0]); A.gold.push(fin);
  if (tier.gold) { const gr = new Profile(Rdo + 0.13 * s, yD - 0.27 * s, 2); gr.up(0.06 * s).to(Rdo, gr.y); A.gold.push(lathe(gr, SG(A, 56))); }
  // door: a framed portal proud of the drum
  const dw = 2.3 * s, dh = Math.max(4.3, 4.2 * s);
  for (const sx of [-1, 1]) A.trim.push(box(0.5 * s, dh + 0.6 * s, 0.7 * s).translate(sx * (dw / 2 + 0.25 * s), y0, Rd - 0.15));
  A.trim.push(box(dw + 1.4 * s, 0.55 * s, 0.8 * s).translate(0, y0 + dh + 0.55 * s, Rd - 0.1));
  const door = doorway(A, { w: dw, h: dh, y: y0, zFace: Rd + 0.2, depth: 0.9, gold: tier.gold, s });
  colliders.push({ type: 'circle', x: 0, z: 0, r: Rd + 0.15 });
  const ground = (x, z) => { const r = Math.hypot(x, z); if (r > Rc) return undefined; if (r <= Rt) return y0; return Math.max(0, 3 - Math.floor((r - Rt) / run) - 1) * rise; };
  const bannersAt = bannerPoles(A, { xs: [-(Rc - 0.6 * s), Rc - 0.6 * s], z: Rc * 0.55, H: 7.4 * s, s, bw: 1.1 * s, bh: 3.6 * s });
  for (const b of bannersAt) colliders.push({ type: 'circle', x: b.x, z: b.z - 0.09 * s, r: 0.5 * s });
  const occluders = [{ type: 'circle', x: 0, z: 0, r: Rd, y0: 0, y1: yD + hD * 0.55 }];
  return { door, crown: [0, yTop + 2.6 * s, 0], height: yTop + 1.3 * s, halfW: Rc, halfD: Rc + 2.4 * s, radius: Rc, ground, colliders, banners: bannersAt, occluders };
}

function ziggurat(A, K, s, tier, detail) {
  const nT = 3 + (tier.index >= 2 ? 1 : 0) + (tier.index >= 4 ? 1 : 0);
  const th = 2.7 * s, W0 = 15.5 * s, shrink = 2.3 * s;
  const colliders = [];
  for (let k = 0; k < nT; k++) {
    const w = W0 - 2 * k * shrink;
    // gently battered tier: a square frustum
    const t = new THREE.CylinderGeometry((w / 2 - 0.25 * s) * Math.SQRT2, (w / 2) * Math.SQRT2, th, 4, 1); t.rotateY(Math.PI / 4); t.translate(0, k * th + th / 2, 0);
    prep(t, 0, 0.8); if (k === 0) groundOcc(t, 0, 0.8, 0.45); A.wall.push(t);
    const cw = w - 0.3 * s;
    A.trim.push(box(cw + 0.3 * s, 0.26 * s, cw + 0.3 * s).translate(0, (k + 1) * th - 0.26 * s, 0));
    if (tier.gold && k === nT - 1) A.gold.push(box(cw + 0.34 * s, 0.06 * s, cw + 0.34 * s).translate(0, (k + 1) * th - 0.33 * s, 0));
  }
  const topY = nT * th, Ws = 4.6 * s;
  A.wall.push(box(Ws, 3.2 * s, Ws).translate(0, topY, 0));
  A.trim.push(box(Ws + 0.5 * s, 0.4 * s, Ws + 0.5 * s).translate(0, topY + 3.2 * s, 0));
  const pyr = new THREE.ConeGeometry((Ws / 2 + 0.1 * s) * Math.SQRT2, 1.8 * s, 4); pyr.rotateY(Math.PI / 4); pyr.translate(0, topY + 3.6 * s + 0.9 * s, 0);
  (tier.gold ? A.gold : A.roof).push(prep(pyr));
  // small dark shrine door at the top (not walkable) for the silhouette
  A.dark.push(box(1.3 * s, 2.0 * s, 0.3).translate(0, topY + 0.2 * s, Ws / 2 - 0.12));
  // the grand stair up the front faces of the upper tiers
  const sw = 2.6 * s;
  for (let k = 1; k < nT; k++) {
    const z0 = (W0 - 2 * (k - 1) * shrink) / 2, z1 = (W0 - 2 * k * shrink) / 2, y0 = k * th, steps = Math.round(th / (0.3 * s));
    for (let j = 0; j < steps; j++) { const z = z0 - (z0 - z1) * (j / steps); A.stone.push(box(sw, (j + 1) * th / steps, (z0 - z1) / steps + 0.02).translate(0, y0, z - (z0 - z1) / steps / 2)); }
    for (const sx of [-1, 1]) A.trim.push(box(0.36 * s, th + 0.3 * s, z0 - z1 + 0.2).translate(sx * (sw / 2 + 0.18 * s), y0, (z0 + z1) / 2));
  }
  // ground-level portal projecting from the first tier
  const pw = 5.6 * s, pd = 1.8 * s, ph = 6.2 * s, dw = 2.4 * s, dh = Math.max(4.3, 4.3 * s * 0.92);
  const zP = W0 / 2 + pd / 2 - 0.2 * s;
  for (const sx of [-1, 1]) { const j = new THREE.CylinderGeometry(0.62 * s * Math.SQRT2, 0.78 * s * Math.SQRT2, ph, 4, 1); j.rotateY(Math.PI / 4); j.scale(1, 1, pd / (1.4 * s)); j.translate(sx * (dw / 2 + 0.75 * s), ph / 2, zP); A.wall.push(prep(j, 0, 0.8)); }
  A.wall.push(box(pw, ph - dh, pd).translate(0, dh, zP));
  A.trim.push(box(pw + 0.5 * s, 0.45 * s, pd + 0.4 * s).translate(0, ph, zP));
  if (tier.gold) A.gold.push(box(pw * 0.6, 0.12 * s, 0.1).translate(0, dh + 0.6 * s, zP + pd / 2 + 0.03));
  const door = doorway(A, { w: dw, h: dh, y: 0, zFace: zP + pd / 2, depth: pd + 0.4, gold: tier.gold, s });
  colliders.push(...rectSegs(-W0 / 2, -W0 / 2, W0 / 2, W0 / 2, 0.3));
  colliders.push({ type: 'seg', x1: -pw / 2, z1: W0 / 2, x2: -pw / 2, z2: zP + pd / 2, t: 0.3 }, { type: 'seg', x1: pw / 2, z1: W0 / 2, x2: pw / 2, z2: zP + pd / 2, t: 0.3 });
  colliders.push({ type: 'seg', x1: -pw / 2, z1: zP + pd / 2, x2: pw / 2, z2: zP + pd / 2, t: 0.25 });
  const bannersAt = bannerPoles(A, { xs: [-(W0 / 2 + 1.4 * s), W0 / 2 + 1.4 * s], z: W0 / 2 - 0.5 * s, H: 7.4 * s, s, bw: 1.1 * s, bh: 3.6 * s });
  for (const b of bannersAt) colliders.push({ type: 'circle', x: b.x, z: b.z - 0.09 * s, r: 0.5 * s });
  const occluders = [mass(-Ws / 2, -Ws / 2, Ws / 2, Ws / 2, topY, topY + 3.4 * s)];
  for (let k = 0; k < nT; k++) { const hw = (W0 - 2 * k * shrink) / 2 - 0.12 * s; occluders.push(mass(-hw, -hw, hw, hw, k * th, (k + 1) * th)); }
  return { door, crown: [0, topY + 3.6 * s + 1.8 * s + 1.4 * s, 0], height: topY + 5.4 * s, halfW: W0 / 2, halfD: W0 / 2 + pd + 2.6 * s, ground: null, colliders, banners: bannersAt, occluders };
}

function obelisk(A, K, s, tier, detail) {
  const dw = 2.4 * s, dh = Math.max(4.3, 4.3 * s * 0.92), tw = 4.4 * s, td = 2.6 * s, Hp = 8.4 * s;
  const colliders = [];
  for (const sx of [-1, 1]) {
    const x = sx * (dw / 2 + tw / 2);
    const t = new THREE.CylinderGeometry(0.5 * 0.8, 0.5, 1, 4, 1); t.rotateY(Math.PI / 4); t.scale(tw / 0.7071, Hp, td / 0.7071); t.translate(x, Hp / 2, 0);
    prep(t, 0, 0.9); groundOcc(t, 0, 0.8, 0.45); A.wall.push(t);
    // cavetto cornice + torus roll
    const cw = tw * 0.8 + 0.1, cd = td * 0.8 + 0.1;
    A.trim.push(box(cw, 0.25 * s, cd).translate(x, Hp - 0.02, 0));
    A.trim.push(box(cw + 0.5 * s, 0.5 * s, cd + 0.5 * s).translate(x, Hp + 0.22 * s, 0));
    if (tier.gold) A.gold.push(box(cw + 0.04, 0.08 * s, cd + 0.04).translate(x, Hp - 0.12 * s, 0));
    colliders.push(...rectSegs(x - tw / 2, -td / 2, x + tw / 2, td / 2, 0.25));
  }
  // lintel over the door between the pylons
  A.wall.push(box(dw + 0.8 * s, 1.5 * s, td * 0.86).translate(0, dh, 0));
  A.trim.push(box(dw + 1.2 * s, 0.4 * s, td * 0.86 + 0.4 * s).translate(0, dh + 1.5 * s, 0));
  if (tier.gold) { const disc = new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.1, 24); disc.rotateX(Math.PI / 2); disc.translate(0, dh + 0.75 * s, td * 0.43 + 0.05); A.gold.push(prep(disc)); }
  const door = doorway(A, { w: dw, h: dh, y: 0, zFace: td * 0.43, depth: td * 0.86, gold: tier.gold, s });
  // the walled court behind and its sanctuary block
  const cz0 = -td / 2, cz1 = cz0 - 8.5 * s, cwid = dw + 2 * tw - 1.2 * s;
  A.wall.push(box(cwid, 4.4 * s, cz0 - cz1).translate(0, 0, (cz0 + cz1) / 2));
  A.trim.push(box(cwid + 0.4 * s, 0.4 * s, cz0 - cz1 + 0.4 * s).translate(0, 4.4 * s, (cz0 + cz1) / 2));
  colliders.push(...rectSegs(-cwid / 2, cz1, cwid / 2, cz0, 0.25));
  // the obelisk rising behind the gate
  const Ho = 15 * s, b = 1.25 * s, zO = cz1 + 2.2 * s;
  const ped = merge([box(b * 2.2, b * 0.5, b * 2.2, { occBottom: 0.3 }), place(box(b * 1.9, b * 0.9, b * 1.9), [0, b * 0.5, 0]), place(box(b * 2.1, b * 0.2, b * 2.1), [0, b * 1.4, 0])]);
  place(ped, [0, 4.4 * s, zO]); A.trim.push(ped);
  const y0 = 4.4 * s + b * 1.6;
  const sh = new THREE.CylinderGeometry(b * 0.36, b * 0.5, Ho, 4, 6); sh.rotateY(Math.PI / 4); sh.translate(0, y0 + Ho / 2, zO); A.stone.push(prep(sh, 0, 0.8));
  const py = new THREE.ConeGeometry(b * 0.36 * Math.SQRT1_2 * 1.414, b * 0.75, 4); py.rotateY(Math.PI / 4); py.translate(0, y0 + Ho + b * 0.37, zO); A.gold.push(prep(py));
  // Luxor pair of small obelisks before the pylons once the temple has grown
  if (tier.index >= 3) for (const sx of [-1, 1]) {
    const x = sx * (dw / 2 + tw / 2), z = td / 2 + 3.0 * s, h2 = 7 * s, b2 = 0.7 * s;
    A.trim.push(place(K_plinthGeo(b2 * 2, b2 * 1.4), [x, 0, z]));
    const s2 = new THREE.CylinderGeometry(b2 * 0.36, b2 * 0.5, h2, 4, 3); s2.rotateY(Math.PI / 4); s2.translate(x, b2 * 1.4 + h2 / 2, z); A.stone.push(prep(s2, 0, 0.8));
    colliders.push({ type: 'circle', x, z, r: b2 * 1.3 });
  }
  const bannersAt = [];
  // banners hang on the pylon faces (the Egyptian flagstaff niches)
  for (const sx of [-1, 1]) {
    const x = sx * (dw / 2 + tw * 0.5);
    A.bronze.push(place(cyl(0.07 * s, 0.1 * s, Hp + 2.4 * s, A.lite ? 6 : 10), [x, 0, td / 2 + 0.25 * s]));
    A.bronze.push(place(cyl(0.035 * s, 0.035 * s, 1.5 * s, 6), [x, Hp + 1.6 * s, td / 2 + 0.25 * s], [0, 0, Math.PI / 2]));
    const fin = lathe(new Profile(0.08 * s, 0, 3).torus(0.12 * s, 0.05 * s).to(0, 0.4 * s), A.lite ? 6 : 12); place(fin, [x, Hp + 2.4 * s, td / 2 + 0.25 * s]); A.gold.push(fin);
    bannersAt.push({ x, y: Hp + 1.55 * s, z: td / 2 + 0.36 * s, w: 1.2 * s, h: 4.6 * s });
  }
  const occluders = [mass(-(dw / 2 + tw * 0.95), -td * 0.45, dw / 2 + tw * 0.95, td * 0.45, 0, Hp), mass(-cwid / 2, cz1, cwid / 2, cz0, 0, 4.4 * s)];
  return { door, crown: [0, y0 + Ho + b * 0.75 + 1.4 * s, zO], height: y0 + Ho + b, halfW: dw / 2 + tw, halfD: Math.max(td / 2 + 1.5 * s, -cz1), ground: null, colliders, banners: bannersAt, occluders };
}

function pagoda(A, K, s, tier, detail) {
  const nS = 3 + (tier.index >= 2 ? 1 : 0) + (tier.index >= 4 ? 1 : 0);
  const P = 1.05 * s, Wp = 12.5 * s;
  A.wall.push(box(Wp, P, Wp, { occBottom: 0.35, wea: 0.6 }));
  A.trim.push(box(Wp + 0.35 * s, 0.22 * s, Wp + 0.35 * s).translate(0, P - 0.22 * s, 0));
  const nSt = 5, rise = P / nSt, run = 0.42, sw = 4.4 * s;
  for (let k = 0; k < nSt; k++) A.stone.push(box(sw, rise * (k + 1), run, { occBottom: 0.2 }).translate(0, 0, Wp / 2 + run * (nSt - k - 0.5)));
  let y = P, w = 7.4 * s, top = 0;
  const colliders = [], occluders = [];
  for (let k = 0; k < nS; k++) {
    const hk = k === 0 ? 5.2 * s : 2.5 * s * (1 - 0.06 * k);
    A.wall.push(box(w, hk, w).translate(0, y, 0));
    occluders.push(mass(-w / 2, -w / 2, w / 2, w / 2, k ? y : 0, y + hk + 0.24 * s));
    // corner posts and a lintel band per storey
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) A.trim.push(box(0.42 * s, hk, 0.42 * s).translate(sx * (w / 2), y, sz * (w / 2)));
    A.trim.push(box(w + 0.5 * s, 0.32 * s, w + 0.5 * s).translate(0, y + hk - 0.32 * s, 0));
    if (k > 0) { // balcony rail
      A.trim.push(box(w + 1.0 * s, 0.14 * s, w + 1.0 * s).translate(0, y + 0.55 * s, 0));
    }
    y += hk;
    // the eave: a flared square roof (underside slab + sloped top) in pale stone
    const over = 1.75 * s * (1 - 0.06 * k), half = w / 2 + over;
    A.roof.push(box(2 * half, 0.24 * s, 2 * half).translate(0, y, 0));
    const ro = new THREE.CylinderGeometry((w / 2 * 0.62) * Math.SQRT2, half * Math.SQRT2, 1.25 * s, 4, 1); ro.rotateY(Math.PI / 4); ro.translate(0, y + 0.24 * s + 0.62 * s, 0); A.roof.push(prep(ro, 0, 1));
    // upturned corner tips (gilt from Hall up)
    const tips = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = new THREE.ConeGeometry(0.16 * s, 0.7 * s, 5); c.rotateZ(-sx * 0.6); c.rotateX(sz * 0.6); c.translate(sx * (half - 0.05), y + 0.45 * s, sz * (half - 0.05)); tips.push(prep(c)); }
    (tier.gold ? A.gold : A.trim).push(merge(tips));
    y += 0.24 * s + 1.25 * s - 0.1 * s;
    w *= 0.8;
  }
  // spire (sorin): gilt rings on a mast
  const sp = [];
  sp.push(place(cyl(0.12 * s, 0.16 * s, 4.0 * s, 10), [0, y - 0.2 * s, 0]));
  for (let k = 0; k < 7; k++) { const t = new THREE.TorusGeometry(0.42 * s * (1 - k * 0.07), 0.07 * s, A.lite ? 4 : 6, A.lite ? 10 : 18); t.rotateX(Math.PI / 2); t.translate(0, y + 0.5 * s + k * 0.42 * s, 0); sp.push(prep(t)); }
  const ball = new THREE.SphereGeometry(0.3 * s, A.lite ? 8 : 14, A.lite ? 6 : 10); ball.translate(0, y + 4.0 * s, 0); sp.push(prep(ball));
  A.gold.push(merge(sp));
  top = y + 4.3 * s;
  const W0 = 7.4 * s;
  const dw = 2.4 * s, dh = Math.max(4.3, 4.3 * s * 0.92);
  const door = doorway(A, { w: dw, h: dh, y: P, zFace: W0 / 2 + 0.02, gold: tier.gold, s });
  colliders.push(...rectSegs(-W0 / 2 - 0.2, -W0 / 2 - 0.2, W0 / 2 + 0.2, W0 / 2 + 0.2, 0.3));
  const hp = Wp / 2;
  colliders.push({ type: 'seg', x1: -hp, z1: -hp, x2: hp, z2: -hp }, { type: 'seg', x1: -hp, z1: -hp, x2: -hp, z2: hp }, { type: 'seg', x1: hp, z1: -hp, x2: hp, z2: hp },
    { type: 'seg', x1: -hp, z1: hp, x2: -sw / 2, z2: hp }, { type: 'seg', x1: hp, z1: hp, x2: sw / 2, z2: hp });
  const zs0 = Wp / 2;
  const ground = (x, z) => {
    if (Math.abs(x) <= hp && Math.abs(z) <= hp) return P;
    if (Math.abs(x) <= sw / 2 && z > zs0 && z < zs0 + nSt * run) { const k = Math.floor((z - zs0) / run); return rise * (nSt - k); }
    return undefined;
  };
  const bannersAt = bannerPoles(A, { xs: [-(hp + 1.6 * s), hp + 1.6 * s], z: hp - 0.8 * s, H: 7.4 * s, s, bw: 1.1 * s, bh: 3.6 * s });
  for (const b of bannersAt) colliders.push({ type: 'circle', x: b.x, z: b.z - 0.09 * s, r: 0.5 * s });
  return { door, crown: [0, top + 1.4 * s, 0], height: top, halfW: hp + 0.5, halfD: hp + 3.0 * s, ground, colliders, banners: bannersAt, occluders };
}

const BUILDERS = { doric: (A, K, s, t, d) => doric(A, K, s, t, d), ionic: (A, K, s, t, d) => doric(A, K, s, t, d, { ionic: true }), dome, ziggurat, obelisk, pagoda };

/**
 * Build one persona temple.  persona: the /api/personas record (persona, display_name, hue, arch, glory, …).
 * opts: { detail = 1 (0 far, 1 near), accents = true, lite = false (far temples at med/low: lite columns,
 *        a lite ring entablature, half the lathe segments; same silhouette, about a quarter of the triangles) }
 */
export function buildShrine(ctx, persona, opts = {}) {
  const { K, M } = ctx;
  const detail = Math.min(opts.detail ?? 1, ctx.engine.tier.detail >= 1 ? 1 : 0);
  const tier = shrineTier(persona.glory);
  const arch = ARCHES.includes(persona.arch) ? persona.arch : 'doric';
  const A = { wall: [], stone: [], trim: [], gold: [], roof: [], dark: [], bronze: [] };
  Object.defineProperty(A, 'K', { value: K, enumerable: false });
  Object.defineProperty(A, 'lite', { value: !!opts.lite, enumerable: false });
  const r = BUILDERS[arch](A, K, tier.s, tier, detail);
  const mats = shrineMaterials(M);
  const grp = new THREE.Group(); grp.name = 'shrine-' + persona.persona;
  for (const k of Object.keys(A)) {
    if (!A[k].length) continue;
    const g = merge(A[k]); if (!g) continue;
    if (k === 'wall' || k === 'stone' || k === 'roof') setWeather(g, k === 'roof' ? 1 : 0.7);
    grp.add(K.mesh(g, mats[k], { cast: k !== 'dark' }));
  }
  const hue = Number.isFinite(persona.hue) ? persona.hue : 0.12;
  const info = { arch, tier, s: tier.s, hue, door: r.door, crown: r.crown, banners: r.banners || [], height: r.height, halfW: r.halfW, halfD: r.halfD,
    radius: r.radius || Math.hypot(r.halfW, r.halfD) };
  if (opts.accents !== false) addAccents(ctx, grp, info);
  const part = K.part(grp, r.colliders, [], r.ground || null, r.occluders || []);
  if (!r.ground) part.ground = () => undefined;
  part.info = info;
  return part;
}

export function shrineMaterials(M) {
  return {
    wall: M.get('travertine', { ashlar: { course: 0.62, block: 1.5, joint: 0.004, strength: 0.42 } }),
    stone: M.get('travertine'),
    trim: M.get('alabaster', { roughness: 0.45 }),
    gold: M.get('gold'),
    roof: M.get('travertine', { tint: 0xd9d0c2, scale: 1.3 }),
    dark: M.get('nero', { roughness: 0.55 }),
    bronze: M.get('bronze'),
  };
}

/** The persona hue for its lights: saturated, luminous. */
export function hueColor(h, l = 0.62, sat = 0.72) { return new THREE.Color().setHSL(((h % 1) + 1) % 1, sat, l); }

/** Standalone accents (used when a caller does not instance them): door glow, banners, crown orb. */
function addAccents(ctx, grp, info) {
  const { M, F } = ctx;
  const col = hueColor(info.hue);
  const d = info.door;
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h).translate(0, d.h / 2, 0),
    new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  veil.position.set(d.x, d.y, d.z + 0.02); grp.add(veil);
  for (const b of info.banners) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h).translate(0, -b.h / 2, 0), M.get('velvet', { hue: info.hue, side: 'double' }));
    m.position.set(b.x, b.y, b.z); grp.add(m);
  }
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42 * info.s, 1), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(3) }));
  orb.position.fromArray(info.crown); orb.scale.y = 1.45; grp.add(orb);
  if (F) { const g = F.glow({ color: col, size: 5 * info.s, intensity: 0.6 }); g.position.fromArray(info.crown); grp.add(g); }
}
