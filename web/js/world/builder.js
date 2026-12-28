// The world builder: what agents add to the overlay (structures and exhibits) becomes things in the world.
// Every realm calls buildScope, so this is the one place where "a dream appears in the world" happens.
//
//   const built = await buildScope(ctx, 'temple:<persona>', { slots, lots, ground? });
//   // -> { object, colliders, occluders, interactables, pois, slots, ground(x,z), update(t,dt,camera), dispose(), sky?, music?,
//   //      ready (settles when media has loaded or failed), plan, usedLots, errors }
//
// Layout is a pure function of the overlay data (planScope, no THREE) so the same overlay always draws the same
// world and the rules can be tested in node (tests/js/builder.test.mjs):
//   structures take `lots` in `slot` order, each the first free lot it fits on (explicit pos wins), then a golden-angle
//   spiral beyond the last lot;
//   exhibits take slots in creation order: painting -> wall, screen -> widest wall >= 4 m, sculpture / music /
//   inscription -> plinth then floor, skybox -> `sky`; `anchor.structure` limits the search to that structure;
//   explicit pos wins; with no slot left a free-standing easel or plinth rises on the next spare lot.
//   Offered wall slots left empty get a few "awaiting a dream" frames; a slot with `noEmpty: true` never does, and a slot
//   with `accepts: [kinds]` takes only those exhibit kinds (a cinema's screen wall: { noEmpty: true, accepts: ['screen'] }).
import { THREE } from '../core/engine.js';
import { placePart, toWorld, hashStr, mulberry32 } from './place.js';
import { placeOccluders } from '../core/sight.js';
import { Profile, lathe, sweepLine, merge, place, prep, box, cyl, TAU } from '../core/geo.js';

export const STRUCTURE_KINDS = ['pavilion', 'rotunda', 'colonnade', 'gallery', 'arch', 'obelisk', 'tower', 'stair', 'pool',
  'garden', 'grove', 'bridge', 'gate', 'plinth', 'brazier', 'fountain', 'amphitheatre'];
export const EXHIBIT_KINDS = ['painting', 'sculpture', 'screen', 'music', 'skybox', 'inscription'];
export const STYLES = ['travertine', 'nero', 'alabaster', 'lapis', 'verdigris', 'obsidian', 'rose', 'sandstone'];

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// a lot may lower a parameter's ceiling, never below its floor (a structure too big for its lot takes another lot)
const num = (v, d, lo, hi) => clamp(Number.isFinite(v) ? v : d, lo, Math.max(lo, hi));
const int = (v, d, lo, hi) => Math.round(num(v, d, lo, hi));
const DEG = Math.PI / 180;

// =============================================================================================
// Pure planning (no THREE)
// =============================================================================================

/** Resolved parameters, footprint radius and local slots of one structure (door / front faces +Z).
 *  `maxR` (a lot's radius) shrinks the radius-like parameters so the structure fits its ground. */
export function structureSpec(st, maxR = Infinity) {
  const p = (st && st.params) || {};
  const kind = st && st.kind;
  const lim = Number.isFinite(maxR) ? Math.max(maxR, 2) : Infinity;
  const S = (x) => Math.round(x * 1000) / 1000;
  const lo = (v) => (Number.isFinite(maxR) ? v * 0.6 : v);   // on a lot a structure may shrink to 60 % of its smallest form
  let r = 3, slots = [], q = {}, top = 6, view = null;
  switch (kind) {
    case 'pavilion': {
      const R = num(p.radius, 4.5, lo(2.5), Math.min(9, lim - 2.4));
      const H = clamp(R * 1.35, 4.2, 9.5);
      const nMax = Math.max(4, Math.floor(TAU * R / Math.max(1.5, H / 9 * 2.6)));
      q = { R, H, n: clamp(int(p.columns, 8, 4, 16), 4, nMax), roof: ['dome', 'open', 'cone'].includes(p.roof) ? p.roof : 'dome', base: 0.51 };
      r = R + 2.1; top = H + R * 0.9 + 1.5;
      slots = [{ kind: 'floor', pos: [0, q.base, 0], normal: [0, 0, 1], w: Math.min(2.4, R), h: H * 0.6 }];
      break;
    }
    case 'rotunda': {
      // a Tempietto: cella drum + dome, ringed by a peristyle on a stepped base
      const R = num(p.radius, 8, lo(5), Math.min(18, (lim - 4.6) / 1.16));
      const T = clamp(R * 0.16, 1.0, 2.6), Rp = R + T + 1.9;
      const spring = clamp(R * 0.95, 6.4, 15), Hc = clamp(spring * 0.64, 4.6, 10.5);
      const D = Hc / 9, nMax = Math.max(8, Math.floor(TAU * Rp / (D + 1.25)));
      const n = clamp(int(p.columns, 16, 8, 28), 8, nMax);
      const doorW = clamp(R * 0.34, 2.6, 4.8), doorH = clamp(Math.max(4.6, R * 0.62), 4.6, Math.min(spring - 1.2, Hc - 0.4));
      const nN = Math.max(4, Math.floor(TAU * R / 3.6));
      const nicheW = clamp(TAU * R / nN * 0.5, 1.4, 2.6), nicheH = clamp(spring * 0.46, 2.6, 4.6);
      q = { R, T, Rp, spring, Hc, n, doorW, doorH, nN, nicheW, nicheH, F: 0.6, oculus: p.oculus === 0 ? 0 : 1 };
      r = Rp + 1.2 + 3 * 0.42 + 0.2; top = 0.6 + spring + R * 1.05 + 2;
      // wall slots: niche backs (the drum's slots are computed the same way as kit-dome)
      for (let i = 0; i < nN; i++) {
        const a = Math.PI / 2 + (i + 0.5) * TAU / nN;
        if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < Math.asin(Math.min(1, (doorW / 2 + nicheW / 2 + 0.6) / R))) continue;
        const back = R + 0.9 - 0.02;
        slots.push({ kind: 'wall', pos: [S(Math.cos(a) * back), S(q.F + 0.95 + nicheH / 2), S(Math.sin(a) * back)], normal: [S(-Math.cos(a)), 0, S(-Math.sin(a))], w: S(nicheW * 0.8), h: S(nicheH * 0.8), niche: { angle: a } });
      }
      slots.push({ kind: 'floor', pos: [0, q.F, 0], normal: [0, 0, 1], w: 2, h: 3 });
      break;
    }
    case 'colonnade': {
      const L = num(p.length, Math.max(int(p.bays, 8, 2, 24) * 3.4, 8), lo(6), Math.min(80, 2 * lim - 2));
      const bays = Math.max(2, Math.min(int(p.bays, 8, 2, 24), Math.floor(L / 2.2)));     // never so many that columns crowd
      const bay = L / bays, H = clamp(bay * 2.5, 4.5, 11), curve = num(p.curve, 0, -1, 1);
      q = { bays, L, bay, H, curve };
      const pts = colonnadePoints(q);
      r = Math.max(...pts.map(([x, z]) => Math.hypot(x, z))) + 2.5; top = H * 1.25;
      if (bay >= 2.4) for (let i = 0; i < bays; i++) {
        const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
        const tx = x1 - x0, tz = z1 - z0, tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;      // +Z side normal for a straight row
        const s = nz >= 0 ? 1 : -1;
        slots.push({ kind: 'floor', pos: [S((x0 + x1) / 2 + nx * s * 2.4), 0.36, S((z0 + z1) / 2 + nz * s * 2.4)], normal: [S(nx * s), 0, S(nz * s)], w: Math.min(2, bay * 0.7), h: H * 0.5 });
      }
      break;
    }
    case 'gallery': {
      const L = num(p.length, Math.max(int(p.bays, 5, 2, 16) * 4.4, 8), lo(8), Math.min(64, 2 * lim - 3));
      const bays = Math.max(2, Math.min(int(p.bays, 5, 2, 16), Math.floor(L / 3)));
      const bay = L / bays, Dp = 7, H = 6.6, F = 0.54;
      q = { bays, L, bay, Dp, H, F };
      r = Math.hypot(L / 2 + 0.8, Dp / 2 + 2.2); top = F + H + 1.6;
      const zb = -Dp / 2 + 0.7 + 0.02;
      // back-wall slots sit above the dado rail (F + 1.0 .. F + 1.24), so frames never cut into it
      for (let i = 0; i < bays; i++) slots.push({ kind: 'wall', pos: [S(-L / 2 + (i + 0.5) * bay), S(F + 2.6), S(zb)], normal: [0, 0, 1], w: S(Math.min(bay * 0.74, 5.6)), h: 2.6 });
      for (const s of [-1, 1]) slots.push({ kind: 'wall', pos: [S(s * (L / 2 - 0.6 - 0.02)), S(F + 2.25), -0.4], normal: [-s, 0, 0], w: S(Dp * 0.5), h: 3.0 });
      break;
    }
    case 'arch': {
      const span = num(p.width, 5, 2, 14), H = Math.max(num(p.height, span * 1.55, 3, 20), span / 2 + 1.6);
      const pier = clamp(span * 0.32, 0.9, 3.2), depth = clamp(span * 0.36, 1.2, 4);
      q = { span, H, pier, depth };
      r = span / 2 + pier + 1.2; top = H + H * 0.28;
      break;
    }
    case 'obelisk': {
      const H = num(p.height, 12, 3, 30); const base = clamp(H / 9.5, 0.45, 2.6);
      q = { H, base };
      r = base * 1.25 + 0.8; top = H + base * 2.6;
      break;
    }
    case 'tower': {
      const H = num(p.height, 20, 8, 48), tiers = int(p.tiers, 3, 1, 7);
      const R0 = num(H * 0.15, 3, lo(2.2), Math.min(6.5, lim - 1.8));
      q = { H, tiers, R0 };
      r = R0 + 1.9; top = H + 3;
      break;
    }
    case 'stair': {
      const steps = int(p.steps, 12, 3, 40), W = num(p.width, 6, 2, 16);
      const rise = 0.17, run = 0.42, Ls = steps * run, land = 3.6, Dt = Ls + land;
      q = { steps, W, rise, run, Ls, land, Dt, h: steps * rise };
      r = Math.hypot(W / 2 + 1, Dt / 2) + 0.4; top = q.h + 2.4;
      slots.push({ kind: 'floor', pos: [0, S(q.h), S(-Dt / 2 + 1.5)], normal: [0, 0, 1], w: 2, h: 2 });
      break;
    }
    case 'pool': { const R = num(p.radius, 4, lo(2), Math.min(20, lim - 1.6)); q = { R }; r = R + 1.7; top = 1; break; }
    case 'garden': {
      const R = num(p.radius, 8, lo(3), Math.min(24, lim - 0.8)), density = num(p.density, 0.5, 0.1, 1);
      q = { R, density }; r = R + 0.9; top = 6;
      slots.push({ kind: 'floor', pos: [0, 0.16, 0], normal: [0, 0, 1], w: 2, h: 2 });
      break;
    }
    case 'grove': {
      const trees = int(p.trees, 12, 3, 40), R = num(p.radius, 8, lo(3), Math.min(30, lim - 0.6));
      q = { trees, R }; r = R + 0.8; top = 10;
      slots.push({ kind: 'floor', pos: [0, 0.02, 0], normal: [0, 0, 1], w: 2, h: 2 });
      break;
    }
    case 'bridge': {
      const L = num(p.length, 16, lo(6), Math.min(60, 2 * lim - 1)), W = num(p.width, 4, 2, 8);
      q = { L, W, hump: clamp(L * 0.075, 0.6, 2.4), chan: L * 0.56, ext: Math.max(5, W * 1.4) };
      r = Math.max(L / 2, W / 2 + q.ext) + 0.8; top = q.hump + 1.4;
      break;
    }
    case 'gate': { const W = num(p.width, 5, 3, 12), H = num(p.height, 9, 4, 18); q = { W, H }; r = W / 2 + 2.6; top = H + 1; break; }
    case 'plinth': {
      const h = num(p.height, 1.2, 0.4, 4), w = clamp(0.8 + h * 0.22, 0.9, 1.7);
      q = { h, w }; r = w * 0.75 + 0.6; top = h + 2;
      slots.push({ kind: 'plinth', pos: [0, S(h), 0], normal: [0, 1, 0], w, h: w, face: [0, 0, 1] });
      break;
    }
    case 'brazier': { q = {}; r = 1.4; top = 2.2; break; }
    case 'fountain': { const R = num(p.radius, 3, lo(1.5), Math.min(8, lim - 0.9)), tiers = int(p.tiers, 2, 1, 4); q = { R, tiers }; r = R + 0.9; top = 1.3 + tiers * 1.05 + 1; break; }
    case 'amphitheatre': {
      const R = num(p.radius, 14, 6, Math.min(30, lim - 1)), rows = int(p.rows, 6, 2, 12);
      const ro = Math.max(2.6, R * 0.34), rowD = (R - ro - 0.8) / rows, rise = clamp(rowD * 0.5, 0.34, 0.5);
      q = { R, rows, ro, rowD, rise, span: 0.2 };
      r = R + 1.2; top = rows * rise + 2;
      // the structure's viewing pose: on the stage (up its back steps), facing the seats
      view = { pos: [0, S(ro + 2.9)], look: [0, S(0.12 + rows * rise * 0.55), S(-(ro + 0.8 + (R - ro) * 0.5))] };
      slots.push({ kind: 'floor', pos: [0, 0.12, 0], normal: [0, 0, 1], w: 2, h: 2 });
      break;
    }
    default: q = {}; r = 2;
  }
  return { kind, p: q, r, slots, top, view };
}

/** Column positions of a (possibly curved) colonnade, x along the row, bending away from +Z when curve > 0. */
export function colonnadePoints(q) {
  const { bays, L, curve } = q;
  const pts = [];
  if (Math.abs(curve) < 0.02) { for (let i = 0; i <= bays; i++) pts.push([-L / 2 + i * L / bays, 0]); return pts; }
  const s = Math.abs(curve) * L * 0.35, Rc = (L * L / 4 + s * s) / (2 * s), sg = curve > 0 ? 1 : -1;
  const zc = sg * (Rc - s) * 1, alpha = Math.asin(Math.min(1, L / 2 / Rc));
  // centre on the +Z side for curve > 0 (the row embraces the visitor standing in front); apex at z = -s
  for (let i = 0; i <= bays; i++) {
    const a = -alpha + 2 * alpha * i / bays;            // 0 at the apex
    pts.push([Rc * Math.sin(a), zc - sg * Rc * Math.cos(a)]);
  }
  return pts;
}

function rotOf(deg) { return Number.isFinite(deg) ? deg * DEG : null; }
function faceToward(from, to) { const dx = to[0] - from[0], dz = to[1] - from[1]; return Math.hypot(dx, dz) < 1e-6 ? 0 : Math.atan2(dx, dz); }
function xform(slot, x, z, rot, structure, y0 = 0) {
  const [wx, wz] = toWorld(slot.pos[0], slot.pos[2], { x, z, rot });
  const c = Math.cos(rot), s = Math.sin(rot), n = slot.normal || [0, 0, 1];
  const out = { ...slot, pos: [wx, y0 + slot.pos[1], wz], normal: [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c], structure };
  if (slot.face) out.face = [slot.face[0] * c + slot.face[2] * s, 0, -slot.face[0] * s + slot.face[2] * c];
  return out;
}

/**
 * Lay a scope out.  Pure: same input, same plan.
 *   scope: { structures, exhibits, sky?, music? }   slots: realm slots (world space)   lots: [{ pos:[x,z], r, rot? }]
 * Returns { structures:[{item, spec, x, z, rot, lot}], exhibits:[{item, mode, slot?, x, y, z, rot, lot?, structure?}],
 *           empty:[slot], sky, music, slots (every slot, with .taken) }
 */
export function planScope(scope, { slots = [], lots = [], maxEmpty = 3, maxEmptyPerStructure = 2, avoid = null } = {}) {
  const sc = scope || {};
  const structs = (Array.isArray(sc.structures) ? sc.structures : []).filter(s => s && STRUCTURE_KINDS.includes(s.kind) && s.id);
  const exhibits = (Array.isArray(sc.exhibits) ? sc.exhibits : []).filter(e => e && EXHIBIT_KINDS.includes(e.kind) && e.id);
  const order = structs.map((s, i) => [s, i]).sort((a, b) => (Number(a[0].slot) || 1e9) - (Number(b[0].slot) || 1e9) || a[1] - b[1]).map(a => a[0]);
  const lotQ = (lots || []).filter(l => l && Array.isArray(l.pos)).map((l, i) => ({ pos: [l.pos[0], l.pos[1]], r: Number.isFinite(l.r) ? l.r : 6, rot: l.rot, i, used: false }));
  const centre = lotQ.length ? [lotQ.reduce((s, l) => s + l.pos[0], 0) / lotQ.length, lotQ.reduce((s, l) => s + l.pos[1], 0) / lotQ.length] : [0, 0];
  const discs = [];                                   // occupied ground (structures, overflow spots)
  let R0 = 14; for (const l of lotQ) R0 = Math.max(R0, Math.hypot(l.pos[0] - centre[0], l.pos[1] - centre[1]) + l.r + 4);
  let spiralK = 0;
  // `avoid(x, z, r)` lets the realm keep overflow structures off its own ground (temple rings, avenues)
  const free = (x, z, r) => (!avoid || !avoid(x, z, r)) && discs.every(d => Math.hypot(d.x - x, d.z - z) >= d.r + r + 1.2) && lotQ.every(l => l.used || Math.hypot(l.pos[0] - x, l.pos[1] - z) >= l.r + r);
  function spiral(r) {
    for (let guard = 0; guard < 4000; guard++) {
      const k = spiralK++;
      const rad = R0 + r + 4.2 * Math.sqrt(k), a = k * GOLDEN;
      const x = centre[0] + Math.cos(a) * rad, z = centre[1] + Math.sin(a) * rad;
      if (free(x, z, r)) return [x, z];
    }
    return [centre[0] + R0 + spiralK * 3, centre[1]];
  }

  // ---- structures
  const outS = [];
  const sSlots = new Map();
  for (const st of order) {
    let x, z, rot, lot = null, spec;
    if (Array.isArray(st.pos) && st.pos.length >= 2 && st.pos.every(Number.isFinite)) {
      spec = structureSpec(st); [x, z] = st.pos;
      rot = rotOf(st.rot) ?? faceToward([x, z], centre);
    } else {
      // the first free lot it fits on (shrunk to the lot, but never below its smallest form)
      lot = lotQ.find(l => !l.used && structureSpec(st, l.r).r <= l.r * 1.08 + 0.5);
      if (lot) { lot.used = true; spec = structureSpec(st, lot.r); [x, z] = lot.pos; rot = rotOf(st.rot) ?? (Number.isFinite(lot.rot) ? lot.rot : faceToward(lot.pos, centre)); }
      else { spec = structureSpec(st); [x, z] = spiral(spec.r); rot = rotOf(st.rot) ?? faceToward([x, z], centre); }
    }
    discs.push({ x, z, r: spec.r });
    const ws = spec.slots.map((s, i) => ({ ...xform(s, x, z, rot, st.id), id: st.id + ':' + i, taken: false }));
    sSlots.set(st.id, ws);
    outS.push({ item: st, spec, x, z, rot, lot: lot ? lot.i : null });
  }

  // ---- exhibits
  const realm = (slots || []).filter(s => s && Array.isArray(s.pos)).map((s, i) => ({ ...s, id: 'realm:' + i, taken: false, structure: null }));
  const allStructSlots = [...sSlots.values()].flat();
  const overflowLots = lotQ.filter(l => !l.used);
  const spotQ = [];                                   // pending positions on spare lots
  let lotCursor = 0;
  function nextSpot() {
    while (!spotQ.length) {
      const l = overflowLots[lotCursor++];
      if (l) {
        l.used = true;
        if (l.r < 2.4) spotQ.push({ x: l.pos[0], z: l.pos[1], rot: faceToward(l.pos, centre), lot: l.i });
        else {
          const rr = clamp(l.r * 0.55, 1.7, l.r - 1), cap = Math.max(2, Math.floor(TAU * rr / 2.8));
          const a0 = Math.atan2(centre[1] - l.pos[1], centre[0] - l.pos[0]);   // first spot faces the realm centre
          for (let k = 0; k < cap; k++) { const a = a0 + k * TAU / cap; spotQ.push({ x: l.pos[0] + Math.cos(a) * rr, z: l.pos[1] + Math.sin(a) * rr, rot: Math.atan2(Math.cos(a), Math.sin(a)), lot: l.i }); }
        }
        discs.push({ x: l.pos[0], z: l.pos[1], r: l.r });
      } else {
        const [x, z] = spiral(1.6); discs.push({ x, z, r: 1.6 });
        spotQ.push({ x, z, rot: faceToward([x, z], centre), lot: null });
      }
    }
    return spotQ.shift();
  }
  const anchorSpots = new Map();
  function anchorSpot(sid) {
    const s = outS.find(o => o.item.id === sid);
    let k = anchorSpots.get(sid) || 0; anchorSpots.set(sid, k + 1);
    const side = k % 2 ? -1 : 1, step = Math.ceil(k / 2);
    const a = Math.PI / 2 + side * (0.35 + step * 0.42);          // around the front, alternating sides
    const rr = s.spec.r + 1.4;
    const [x, z] = toWorld(Math.cos(a) * rr, Math.sin(a) * rr, { x: s.x, z: s.z, rot: s.rot });
    return { x, z, rot: faceToward([x, z], [s.x, s.z]) + Math.PI, lot: null };
  }

  const outE = [];
  let sky = null;
  const skyId = typeof sc.sky === 'string' ? sc.sky : null;
  const musicId = typeof sc.music === 'string' ? sc.music : null;
  for (const ex of exhibits) {
    if (ex.kind === 'skybox') { if (!skyId || ex.id === skyId) sky = ex; continue; }
    const anchored = ex.anchor && ex.anchor.structure && sSlots.has(ex.anchor.structure) ? ex.anchor.structure : null;
    const pool = anchored ? sSlots.get(anchored) : [...realm, ...allStructSlots];
    if (Array.isArray(ex.pos) && ex.pos.length >= 3 && ex.pos.every(Number.isFinite)) {
      outE.push({ item: ex, mode: 'pos', x: ex.pos[0], y: ex.pos[1], z: ex.pos[2], rot: rotOf(ex.rot) ?? faceToward([ex.pos[0], ex.pos[2]], centre), structure: anchored });
      continue;
    }
    let slot = null;
    const open = s => !s.taken && (!Array.isArray(s.accepts) || s.accepts.includes(ex.kind));   // `accepts: ['screen']` reserves a slot
    if (ex.kind === 'painting') slot = pool.find(s => open(s) && s.kind === 'wall');
    else if (ex.kind === 'screen') { if (ex.small) slot = pool.find(s => open(s) && s.kind === 'wall' && (s.w || 0) < 4); if (!slot) for (const s of pool) if (open(s) && s.kind === 'wall' && (s.w || 0) >= 4 && (!slot || s.w > slot.w)) slot = s; }
    else slot = pool.find(s => open(s) && s.kind === 'plinth') || pool.find(s => open(s) && s.kind === 'floor');
    if (slot) {
      slot.taken = ex.id;
      const n = slot.face || slot.normal || [0, 0, 1];
      let rot = Math.atan2(n[0], n[2]);
      if (slot.kind === 'plinth' && !slot.face && Math.abs(n[1]) > 0.5) rot = faceToward([slot.pos[0], slot.pos[2]], centre);
      outE.push({ item: ex, mode: 'slot', slot, x: slot.pos[0], y: slot.pos[1], z: slot.pos[2], rot, structure: slot.structure });
    } else {
      const sp = anchored ? anchorSpot(anchored) : nextSpot();
      outE.push({ item: ex, mode: ex.kind === 'painting' || ex.kind === 'screen' ? 'easel' : 'plinth', x: sp.x, y: 0, z: sp.z, rot: sp.rot, lot: sp.lot, structure: anchored });
    }
  }

  // ---- a few empty frames on offered wall slots ("awaiting a dream"), never dozens
  const empty = [];
  const pick = (list, n) => { if (list.length <= n) return list; const out = []; for (let k = 0; k < n; k++) out.push(list[Math.floor((k + 0.5) * list.length / n)]); return out; };
  const canWait = s => !s.taken && !s.noEmpty;          // `noEmpty: true` opts a slot out (a cinema's screen wall)
  empty.push(...pick(realm.filter(s => canWait(s) && s.kind === 'wall' && (s.w || 0) >= 0.8), maxEmpty));
  for (const [, list] of sSlots) {
    const walls = list.filter(s => s.kind === 'wall');
    if (!walls.length) continue;
    empty.push(...pick(walls.filter(canWait), Math.max(0, maxEmptyPerStructure - walls.filter(s => s.taken).length)));
  }
  for (const s of empty) s.empty = true;
  const music = musicId ? exhibits.find(e => e.id === musicId && e.kind === 'music') || null : null;
  const usedLots = lotQ.filter(l => l.used).map(l => ({ pos: [l.pos[0], l.pos[1]], r: l.r, i: l.i }));
  return { structures: outS, exhibits: outE, empty: empty.slice(0, maxEmpty + 6), sky, music, slots: [...realm, ...allStructSlots], usedLots };
}

// =============================================================================================
// Structures (THREE)
// =============================================================================================

function styleMat(M, style, extra = {}) {
  switch (style) {
    case 'nero': return M.get('nero', { roughness: 0.22, ...extra });
    case 'alabaster': return M.get('alabaster', extra);
    case 'lapis': return M.get('lapis', extra);
    case 'verdigris': return M.get('verdigris', extra);
    case 'obsidian': return M.get('obsidian', { roughness: 0.12, ...extra });
    case 'rose': return M.get('travertine', { tint: 0xf6cdc0, ...extra });
    case 'sandstone': return M.get('travertine', { tint: 0xf0dcb8, scale: 1.4, ...extra });
    default: return M.get('travertine', extra);
  }
}
const DARK = new Set(['nero', 'obsidian', 'lapis', 'verdigris']);

/** Instance every mesh of a Part at the given matrices (rows of columns, groves). */
function instancePart(p, matrices, shadows) {
  const grp = new THREE.Group();
  p.object.updateMatrixWorld(true);
  p.object.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(o.matrixWorld)));
    im.castShadow = shadows; im.receiveShadow = shadows; im.computeBoundingSphere();
    grp.add(im);
  });
  return grp;
}
const Y = new THREE.Vector3(0, 1, 0);
const mat4 = (x, y, z, rot = 0, s = 1, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, rot), new THREE.Vector3(s, sy, s));

/** Horizontal disc (a floor) at height y. */
function disc(R, y, segs = 64) { const g = new THREE.CircleGeometry(R, segs).rotateX(-Math.PI / 2); g.translate(0, y, 0); return prep(g); }

/** Stepped round base: `n` steps of `rise` x `run` up to radius `R` (top). */
function roundBase(R, n = 3, rise = 0.17, run = 0.4) {
  const p = new Profile(R + n * run, 0, 2);
  for (let k = 0; k < n; k++) { p.up(rise, k === 0 ? 0.3 : 0.1); p.out(-run); }
  p.to(0, p.y);
  return { geo: lathe(p, 96, { wea: 0.4 }), h: n * rise, ground: (x, z) => { const d = Math.hypot(x, z); const k = Math.floor((R + n * run - d) / run) + 1; return Math.max(0, Math.min(n, k)) * rise; } };
}

/** Build one overlay structure as a kit Part (local frame, front faces +Z).  `at` is where it will stand in the world:
 *  floor patterns are drawn in world space, so their centre must be the structure's own. */
export function structurePart(ctx, st, spec = structureSpec(st), at = { x: 0, z: 0 }) {
  const { M, K, F, engine } = ctx;
  const shadows = engine.tier.shadows > 0;
  const body = styleMat(M, st.style);
  const dark = DARK.has(st.style);
  const hue = Number.isFinite(st.hue) ? st.hue : (hashStr(st.id || st.kind) % 1000) / 1000;
  const q = spec.p;
  const C = { cx: Number(at.x) || 0, cz: Number(at.z) || 0 };     // world centre for floor patterns
  const grp = new THREE.Group(); grp.name = 'structure-' + st.kind;
  const colliders = [], extra = { lights: [] };
  const occluders = [];                 // what hides a label behind this structure: its walls and masses (core/sight.js)
  let ground = null;
  const mesh = (geo, mat, opts) => { if (!geo) return null; const m = K.mesh(geo, mat, opts); grp.add(m); return m; };
  const addPart = (p, x = 0, y = 0, z = 0, rot = 0) => {
    p.object.position.set(x, y, z); p.object.rotation.y = rot; p.object.updateMatrix(); p.object.updateMatrixWorld(true); grp.add(p.object);
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const cl of p.colliders || []) {
      if (cl.type === 'circle') colliders.push({ type: 'circle', x: x + cl.x * c + cl.z * s, z: z - cl.x * s + cl.z * c, r: cl.r });
      else if (cl.type === 'seg') colliders.push({ type: 'seg', x1: x + cl.x1 * c + cl.z1 * s, z1: z - cl.x1 * s + cl.z1 * c, x2: x + cl.x2 * c + cl.z2 * s, z2: z - cl.x2 * s + cl.z2 * c, t: cl.t });
      else if (cl.type === 'ring') colliders.push({ ...cl, x: x + (cl.x || 0), z: z + (cl.z || 0), gaps: (cl.gaps || []).map(([a, b]) => [a - rot, b - rot]) });
    }
    occluders.push(...placeOccluders(p.occluders, { x, y, z, rot }));
    return p;
  };
  const columnRow = (pts, H, o = {}) => {
    const proto = K.column({ height: H, order: o.order || 'ionic', detail: o.detail ?? 1, stone: o.stone || body, capital: o.capital || (dark ? 'gold' : o.stone || body) });
    grp.add(instancePart(proto, pts.map(([x, z, y = 0, rot = 0]) => mat4(x, y, z, rot)), shadows));
    const D = H / 9;
    for (const [x, z] of pts) colliders.push({ type: 'circle', x, z, r: D * 0.75 });
    return D;
  };
  // ring of columns with a round entablature, standing at height y
  const columnRing = (R, n, H, y, o = {}) => {
    const stone = o.stone || body;
    addPart(K.colonnadeRing({ radius: R, count: n, height: H, order: o.order || 'ionic', phase: o.phase ?? Math.PI / n, detail: o.detail ?? 1,
      stone, capital: o.capital || (dark ? 'gold' : stone), entStone: o.entStone || body, entHeight: o.entHeight }), 0, y, 0);
    return H / 9;
  };
  const beacon = (y, size = 2.4, inten = 0.7) => {
    const col = new THREE.Color().setHSL(hue, 0.65, 0.62);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(size * 0.12, 18, 12), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(4) }));
    orb.position.y = y; grp.add(orb);
    const g = F.glow({ color: col, size, intensity: inten }); g.position.y = y; grp.add(g);
  };

  switch (st.kind) {
    // ------------------------------------------------------------------ pavilion
    case 'pavilion': {
      const { R, H, n, roof, base } = q;
      const b = roundBase(R + 0.9, 3, 0.17, 0.4); mesh(b.geo, 'paving'); ground = b.ground;
      mesh(disc(R + 0.85, base + 0.003, 64), M.get('nero', { pattern: { seed: 2.2 + hue, sectileIn: R * 0.32, sectileOut: R * 0.58, cells: 12, styIn: R - 0.45, styOut: R + 0.45, slabs: n * 2, ringStep: 0.9, inlay: 0.7, ...C } }), { cast: false });
      columnRing(R, n, H, base, { order: 'ionic', phase: Math.PI / 2 + Math.PI / n });
      const D = H / 9, eh = H * 0.2, yT = base + H + eh;
      if (roof === 'dome') {
        const dp = new Profile(R + D * 0.5, yT, 3); dp.up(0.25).out(-0.18);
        const rd = R + D * 0.32, hd = R * 0.72, nd = 14;
        for (let k = 1; k <= nd; k++) { const a = k / nd * Math.PI / 2; dp._push(Math.max(0.001, rd * Math.cos(a)), yT + 0.25 + hd * Math.sin(a), 0, false); }
        mesh(lathe(dp, 64, { wea: 0.8 }), dark ? body : M.get('verdigris'));
        // underside: coffered lapis vault seen from inside
        const ip = []; for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI / 2; ip.push([Math.max(0.001, (R - D * 0.5) * Math.cos(a)), yT + hd * 0.92 * Math.sin(a), 0, false]); }
        mesh(lathe(ip.reverse(), 48), M.get('lapis', { side: 'double' }), { cast: false });
        const fin = lathe(new Profile(0.3, 0, 3).ovolo(0.2, 0.08).up(0.4).torus(0.18, 0.08).to(0.05, 1.0).to(0, 1.3), 24);
        place(fin, [0, yT + 0.25 + hd, 0]); mesh(fin, 'gold');
        beacon(yT + hd + 2.0, 2.2, 0.55);
      } else if (roof === 'cone') {
        const c = new THREE.ConeGeometry(R + D * 0.7, R * 1.1, 48, 1, true); c.translate(0, yT + R * 0.55, 0); mesh(prep(c, 0, 0.6), dark ? body : M.get('verdigris'), {});
        const fin = lathe(new Profile(0.2, 0, 3).ovolo(0.15, 0.06).up(0.3).to(0.04, 0.8).to(0, 1.0), 16); place(fin, [0, yT + R * 1.1, 0]); mesh(fin, 'gold');
        beacon(yT + R * 1.1 + 1.6, 2.0, 0.5);
      } else {
        // open: a gilt ring crown over the entablature
        const cr = lathe(new Profile(R - 0.25, 0, 3).torus(0.22, 0.1).to(R + 0.25, 0.0), 96); place(cr, [0, yT, 0]); mesh(cr, 'gold');
        beacon(yT + 1.4, 2.0, 0.4);
      }
      break;
    }
    // ------------------------------------------------------------------ rotunda (Tempietto)
    case 'rotunda': {
      const { R, T, Rp, spring, Hc, n, doorW, doorH, nN, nicheW, nicheH, F: FL } = q;
      const extBase = 1.4;
      const base = new Profile(Rp + 1.2 + 3 * 0.42, 0, 2); for (let k = 0; k < 3; k++) { base.up(FL / 3, k === 0 ? 0.3 : 0.1); base.out(-0.42); } base.to(0, FL);
      mesh(lathe(base, 128, { wea: 0.4 }), 'paving');
      const outerR = Rp + 1.2 + 3 * 0.42;
      ground = (x, z) => { const d = Math.hypot(x, z); const k = Math.floor((outerR - d) / 0.42) + 1; return Math.max(0, Math.min(3, k)) * FL / 3; };
      mesh(disc(R + 0.1, FL + 0.004, 96),
        M.get('nero', { pattern: { seed: 1.7 + hue, sectileIn: R * 0.32, sectileOut: R * 0.55, cells: 16, styIn: R * 0.7, styOut: R * 0.78, slabs: nN * 2, ringStep: 1.1, inlay: 0.8, ...C } }), { cast: false });
      const doors = [{ angle: Math.PI / 2, width: doorW, height: doorH }];
      const niches = [];
      for (let i = 0; i < nN; i++) {
        const a = Math.PI / 2 + (i + 0.5) * TAU / nN;
        if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < Math.asin(Math.min(1, (doorW / 2 + nicheW / 2 + 0.6) / R))) continue;
        niches.push({ angle: a, width: nicheW, height: nicheH, sill: 0.95, depth: 0.9 });
      }
      const drum = K.drum({ radius: R, height: spring + extBase, thickness: T, doors, niches, detail: 1,
        stone: M.get('travertine', { tint: dark ? 0x9a90a0 : 0xc8bca8, ashlar: { radial: true, course: 0.9, block: 2.0, joint: 0.003, strength: 0.35 } }),
        outerStone: st.style === 'travertine' || !st.style ? M.get('travertine', { ashlar: { radial: true, course: 0.8, block: 1.9, joint: 0.005, strength: 0.5 } }) : body });
      addPart(drum, 0, FL);
      // inner cornice at the springline + base molding
      const cor = new Profile(R, -0.8, 3); cor.to(R - 0.05, -0.8).up(0.25).out(-0.04).up(0.2).ovolo(0.1, -0.1).up(0.06).out(-0.28).up(0.14).cyma(0.1, -0.08).to(R, cor.y);
      addPart(K.ringMolding(cor.pts, { stone: 'alabaster', segs: 128 }), 0, FL + spring);
      // peristyle
      columnRing(Rp, n, Hc, FL, { order: 'doric', phase: Math.PI / 2 + Math.PI / n });
      const entH = Hc * 0.2, roofY = FL + Hc + entH;
      // peristyle roof: an annulus between drum and entablature, with a balustrade line
      const rf = new Profile(Rp + Hc / 18, roofY - 0.35, 2); rf.up(0.35).to(R + T, roofY);
      mesh(lathe(rf, 128, { wea: 0.6 }), body);
      const bal = new Profile(Rp - 0.1, roofY, 3); bal.up(0.1).out(-0.08).up(0.65).out(0.05).up(0.12).to(Rp - 0.4, bal.y).to(Rp - 0.4, roofY);
      mesh(lathe(bal, 128, { wea: 0.8 }), body);
      // exterior string course and cornice on the drum
      const sc = new Profile(R + T, roofY + 0.9, 3); sc.out(0.1).up(0.18).ovolo(0.12, 0.14).up(0.12).to(R + T, sc.y);
      addPart(K.ringMolding(sc.pts, { stone: 'travertine', segs: 128, wea: 1 }));
      const tc = new Profile(R + T, FL + spring + extBase - 0.9, 4); tc.out(0.08).up(0.35).out(0.06).up(0.2).ovolo(0.1, 0.12).up(0.08).out(0.35).up(0.18).cyma(0.14, 0.12).up(0.04).to(R + T - 0.2, tc.y);
      addPart(K.ringMolding(tc.pts, { stone: 'travertine', segs: 128, wea: 1 }));
      const dome = K.dome({ radius: R, height: R * 1.02, springY: spring, oculus: q.oculus ? clamp(R * 0.17, 1.0, 3.0) : 0.6, wall: T, extBase, drumOuter: R + T, rings: R > 10 ? 5 : 4, coffers: Math.max(16, Math.round(R * 2.4 / 2) * 2), detail: 1, ribStone: 'alabaster',
        outer: dark ? body : M.get('travertine', { tint: 0xece6dc, ashlar: { radial: true, course: 0.8, block: 1.8, joint: 0.006, strength: 0.5 } }) });
      addPart(dome, 0, FL);
      const domeTop = FL + dome.info.yOut;
      const lant = lathe(new Profile(clamp(R * 0.12, 0.6, 1.6), 0, 3).up(0.5).ovolo(0.2, 0.15).up(0.1).to(0.25, 0.9).to(0.06, 1.8).to(0, 2.1), 24);
      place(lant, [0, domeTop - 0.1, 0]); mesh(lant, 'gold');
      if (q.oculus) beacon(domeTop + 2.6, 2.4, 0.5);
      // a soft light pool inside so the cella never reads as a black hole
      const glow = F.glow({ color: 0xffd6a0, size: R * 1.1, intensity: 0.12 }); glow.position.y = FL + spring * 0.7; grp.add(glow);
      extra.inside = { r: R, floor: FL };
      break;
    }
    // ------------------------------------------------------------------ colonnade (stoa row, straight or curved)
    case 'colonnade': {
      const pts = colonnadePoints(q), { H, L, bays, curve } = q;
      const sty = 0.36;
      if (Math.abs(curve) < 0.02) {
        const geos = [place(box(L + 2.2, 0.18, 3.6, { occBottom: 0.3, wea: 0.4 }), [0, 0, 0]), place(box(L + 1.6, 0.18, 3.0, { wea: 0.4 }), [0, 0.18, 0])];
        mesh(merge(geos), 'paving');
        ground = (x, z) => (Math.abs(x) < L / 2 + 0.8 && Math.abs(z) < 1.5 ? sty : (Math.abs(x) < L / 2 + 1.1 && Math.abs(z) < 1.8 ? 0.18 : 0));
        const e = K.entablature({ length: L + H / 9 * 0.9, height: H * 0.2, width: H / 9 * 0.95, detail: 1, stone: body });
        e.object.position.set(0, sty + H, 0); e.object.updateMatrix(); grp.add(e.object);
      } else {
        const s = Math.abs(curve) * L * 0.35, Rc = (L * L / 4 + s * s) / (2 * s), sg = curve > 0 ? 1 : -1, zc = sg * (Rc - s), alpha = Math.asin(Math.min(1, L / 2 / Rc));
        const mid = sg > 0 ? -Math.PI / 2 : Math.PI / 2, a0 = mid - alpha - 0.06, a1 = mid + alpha + 0.06;
        const st2 = new Profile(Rc + 1.8, 0, 2); st2.up(0.18, 0.3).out(-0.3).up(0.18).to(Rc - 1.5, sty).to(Rc - 1.5, 0).to(Rc + 1.8, 0);
        const sg2 = lathe(st2, 96, { a0, a1, wea: 0.4 }); sg2.translate(0, 0, zc); mesh(sg2, 'paving');
        ground = (x, z) => { const d = Math.hypot(x, z - zc), a = Math.atan2(z - zc, x); const inA = Math.abs(Math.atan2(Math.sin(a - mid), Math.cos(a - mid))) < alpha + 0.06; return inA && d > Rc - 1.5 && d < Rc + 1.5 ? sty : 0; };
        const e = K.entablature({ radius: Rc, a0: a0 + 0.03, a1: a1 - 0.03, height: H * 0.2, width: H / 9 * 0.95, detail: 1, stone: body });
        e.object.position.set(0, sty + H, zc); e.object.updateMatrix(); grp.add(e.object);
      }
      columnRow(pts.map(([x, z]) => [x, z, sty]), H, { order: 'ionic' });
      // gilt acroteria on the end blocks
      const acro = []; for (const [x, z] of [pts[0], pts[pts.length - 1]]) { const a = new THREE.ConeGeometry(0.28, 0.9, 6); a.translate(x, sty + H * 1.2 + 0.45, z); acro.push(prep(a)); }
      mesh(merge(acro), 'gold');
      break;
    }
    // ------------------------------------------------------------------ gallery (a stoa with a picture wall)
    case 'gallery': {
      const { L, bays, bay, Dp, H, F: FL } = q;
      const wallT = 0.7, zb = -Dp / 2, zf = Dp / 2;
      // podium + front steps
      const pod = [place(box(L + 1.2, FL, Dp + 0.8, { occBottom: 0.35, wea: 0.4 }), [0, 0, 0])];
      for (let k = 0; k < 3; k++) pod.push(place(box(L * 0.8, FL * (3 - k) / 3, 0.42, { wea: 0.4 }), [0, 0, Dp / 2 + 0.4 + 0.21 + k * 0.42]));
      mesh(merge(pod), 'paving');
      ground = (x, z) => {
        if (Math.abs(x) <= L / 2 + 0.6 && z >= -Dp / 2 - 0.4 && z <= Dp / 2 + 0.4) return FL;
        if (Math.abs(x) <= L * 0.4 && z > Dp / 2 + 0.4 && z < Dp / 2 + 0.4 + 3 * 0.42) { const k = Math.floor((z - Dp / 2 - 0.4) / 0.42); return FL * (3 - k) / 3; }
        return 0;
      };
      // polished floor inside
      const fl = new THREE.PlaneGeometry(L, Dp - 0.2).rotateX(-Math.PI / 2); fl.translate(0, FL + 0.004, 0); prep(fl);
      mesh(fl, M.get('nero', { pattern: { seed: 4.1, sectileIn: 0, sectileOut: 0, cells: 0, styIn: 0, styOut: 0, slabs: 0, ringStep: 1.4, inlay: 0.5, ...C } }), { cast: false });
      // back wall + end walls (ashlar travertine), dado and cornice moldings
      const wallMat = M.get('travertine', { tint: dark ? 0xa89cae : 0xd9cdb8, ashlar: { course: 0.75, block: 1.6, joint: 0.003, strength: 0.4 } });
      const walls = [place(box(L + 0.2, H, wallT), [0, FL, zb + wallT / 2])];
      for (const s of [-1, 1]) walls.push(place(box(wallT, H, Dp - 0.6), [s * (L / 2 - wallT / 2 + 0.1), FL, -0.3]));
      mesh(merge(walls), wallMat);
      const dado = sweepLine(new Profile(0, 0, 3).to(0.08, 0).up(0.12).cyma(0.06, -0.05).to(0, 0.24).pts.map(p => [p[0], p[1], p[2], p[3]]), L - 1.2);
      place(dado, [0, FL, zb + wallT]); const dado2 = dado.clone(); place(dado2, [0, 1.0, 0]);
      const corn = sweepLine(new Profile(0, 0, 3).to(0.05, 0).up(0.14).ovolo(0.08, 0.1).up(0.05).out(0.12).up(0.1).cyma(0.08, 0.08).to(0, 0.5).pts.map(p => [p[0], p[1], p[2], p[3]]), L - 1.2);
      place(corn, [0, FL + H - 0.55, zb + wallT]);
      mesh(merge([dado, dado2, corn]), 'alabaster');
      colliders.push({ type: 'seg', x1: -L / 2, z1: zb + wallT / 2, x2: L / 2, z2: zb + wallT / 2, t: wallT / 2 });
      for (const s of [-1, 1]) colliders.push({ type: 'seg', x1: s * (L / 2 - wallT / 2 + 0.1), z1: zb, x2: s * (L / 2 - wallT / 2 + 0.1), z2: zf - 1.0, t: wallT / 2 });
      // sight: the picture wall, the end walls and the roof (the colonnade side stays open)
      occluders.push({ type: 'seg', x1: -L / 2 - 0.1, z1: zb + wallT / 2, x2: L / 2 + 0.1, z2: zb + wallT / 2, t: wallT / 2, y0: 0, y1: FL + H },
        ...[-1, 1].map(s => ({ type: 'seg', x1: s * (L / 2 - wallT / 2 + 0.1), z1: zb, x2: s * (L / 2 - wallT / 2 + 0.1), z2: zf - 0.9, t: wallT / 2, y0: 0, y1: FL + H })),
        { type: 'seg', x1: -L / 2 - 0.4, z1: 0, x2: L / 2 + 0.4, z2: 0, t: Dp / 2 + 0.2, y0: FL + H - 0.05, y1: FL + H + 0.58 });
      // front colonnade + entablature + roof with a coffered ceiling
      const Hc = H - H * 0.18;
      const pts = []; for (let i = 0; i <= bays; i++) pts.push([-L / 2 + 0.55 + i * (L - 1.1) / bays, zf - 0.6, FL]);
      const D = columnRow(pts, Hc, { order: 'ionic' });
      const e = K.entablature({ length: L + 0.6, height: H * 0.18, width: D * 1.0, detail: 1, stone: body });
      e.object.position.set(0, FL + Hc, zf - 0.6); e.object.updateMatrix(); grp.add(e.object);
      const roofY = FL + H;
      mesh(merge([place(box(L + 0.8, 0.45, Dp + 0.4, { wea: 0.6 }), [0, roofY - 0.05, 0]), place(box(L + 1.2, 0.18, Dp + 0.9, { wea: 0.9 }), [0, roofY + 0.4, 0.1])]), body);
      const beams = []; for (let i = 0; i <= bays; i++) beams.push(place(box(0.32, 0.36, Dp - 0.4), [-L / 2 + 0.55 + i * (L - 1.1) / bays, roofY - 0.41, -0.2]));
      for (const z of [zb + 1.2, zf - 1.6]) beams.push(place(box(L - 0.6, 0.3, 0.26), [0, roofY - 0.35, z]));
      mesh(merge(beams), 'alabaster');
      const pan = new THREE.PlaneGeometry(L - 0.4, Dp - 0.4).rotateX(Math.PI / 2); pan.translate(0, roofY - 0.06, -0.1); mesh(prep(pan), M.get('lapis'), { cast: false });
      // gilt rosettes on the ceiling, one per bay
      const ros = []; for (let i = 0; i < bays; i++) { const x = -L / 2 + 0.55 + (i + 0.5) * (L - 1.1) / bays; for (const z of [-Dp * 0.22, Dp * 0.12]) { const r = new THREE.CylinderGeometry(0.16, 0.2, 0.06, 8); r.translate(x, roofY - 0.1, z); ros.push(prep(r)); } }
      mesh(merge(ros), 'gold', { cast: false });
      extra.inside = { box: [L, Dp], floor: FL };
      break;
    }
    // ------------------------------------------------------------------ arch (triumphal)
    case 'arch': {
      const { span, H, pier, depth } = q;
      const a = K.arch({ span, height: H, depth, pier, stone: body });
      addPart(a);
      const hw = span / 2 + pier;
      for (const s of [-1, 1]) colliders.push({ type: 'seg', x1: s * (span / 2 + pier / 2), z1: -depth / 2 + 0.2, x2: s * (span / 2 + pier / 2), z2: depth / 2 - 0.2, t: pier / 2 });
      // engaged columns on both faces of each pier
      const Hc = H - span / 2 + span * 0.42, D = Hc / 9;
      const cp = []; for (const s of [-1, 1]) for (const f of [-1, 1]) cp.push([s * (span / 2 + pier / 2), f * (depth / 2 + D * 0.4)]);
      columnRow(cp, Hc, { order: 'corinthian', capital: 'gold' });
      const e = K.entablature({ length: hw * 2 + 0.4, height: Hc * 0.18, width: depth + D * 1.4, detail: 1, stone: body });
      e.object.position.set(0, Hc, 0); e.object.updateMatrix(); grp.add(e.object);
      const attY = Hc + Hc * 0.18, attH = H * 0.24;
      mesh(merge([place(box(hw * 2 + 0.2, attH, depth + 0.3, { wea: 0.8 }), [0, attY, 0]), place(box(hw * 2 + 0.5, 0.25, depth + 0.6, { wea: 1 }), [0, attY + attH, 0])]), body);
      // gilt dedication band on both faces
      const ctxm = ctx.media;
      const bandStrokes = ctxm && ctxm.glyphStrokes ? ctxm.glyphStrokes(st.title || 'arch', hw * 1.3, Math.min(0.32, attH * 0.22), 1) : [];
      const gl = [];
      for (const f of [-1, 1]) for (const [x0, y0, x1, y1] of bandStrokes) {
        const len = Math.hypot(x1 - x0, y1 - y0) + 0.03, ang = Math.atan2(y1 - y0, x1 - x0);
        const g = new THREE.BoxGeometry(len, 0.03, 0.02); g.rotateZ(ang); g.translate((x0 + x1) / 2, attY + attH * 0.55 + (y0 + y1) / 2, f * (depth / 2 + 0.16)); gl.push(prep(g));
      }
      if (gl.length) mesh(merge(gl), 'gold', { cast: false });
      // quadriga stand-in: a gilt urn on the attic
      const urn = lathe(new Profile(0.0, 0, 3).to(0.5, 0).up(0.15).cyma(0.5, -0.25).ovolo(0.5, 0.35).up(0.1).cavetto(0.3, -0.3).to(0, 1.6), 32);
      place(urn, [0, attY + attH + 0.25, 0]); mesh(urn, 'gold');
      break;
    }
    // ------------------------------------------------------------------ obelisk
    case 'obelisk': {
      const o = K.obelisk({ height: q.H, base: q.base, beacon: Number.isFinite(st.hue) || q.H >= 16, hue, stone: body });
      addPart(o);
      const b = roundBase(q.base * 1.5, 2, 0.16, 0.45); mesh(b.geo, 'paving'); ground = b.ground;
      o.object.position.y = 0.32; o.object.updateMatrix();
      break;
    }
    // ------------------------------------------------------------------ tower (a pharos of diminishing tholoi)
    case 'tower': {
      const { H, tiers, R0 } = q;
      const b = roundBase(R0 + 0.6, 3, 0.18, 0.42); mesh(b.geo, 'paving'); ground = b.ground;
      let y = 0.54, r = R0;
      const tierH = []; let sum = 0; for (let k = 0; k < tiers; k++) { const h = Math.pow(0.82, k); tierH.push(h); sum += h; }
      const avail = H * 0.86 - y;
      for (let k = 0; k < tiers; k++) {
        const h = avail * tierH[k] / sum, Hc = h * 0.82, D = Hc / 9, rc = r;
        const core = lathe(new Profile(rc - D * 0.9, 0, 2).up(h).to(0, h), 48, { wea: 0.7 });
        place(core, [0, y, 0]); mesh(core, M.get('travertine', { tint: 0xd8ccb6, ashlar: { radial: true, course: 0.7, block: 1.5, joint: 0.004, strength: 0.5 } }));
        const cnt = Math.max(6, Math.round(TAU * rc / (D * 3.4) / 2) * 2);
        const n0 = colliders.length;
        columnRing(rc, cnt, Hc, y, { order: k === 0 ? 'doric' : 'ionic', phase: Math.PI / 2 + Math.PI / cnt, detail: k === 0 ? 1 : 0, entHeight: h - Hc });
        colliders.length = n0;
        if (k === 0) colliders.push({ type: 'circle', x: 0, z: 0, r: rc + D });
        occluders.push({ type: 'circle', x: 0, z: 0, r: rc - D * 0.9, y0: k ? y : 0, y1: y + h + 0.32 });       // sight: the tier's solid core
        // ledge / cornice between tiers
        const lg = lathe(new Profile(rc + D * 0.7, 0, 3).up(0.12).ovolo(0.12, 0.14).up(0.08).to(0, 0.32), 64, { wea: 1 }); place(lg, [0, y + h, 0]); mesh(lg, body);
        y += h + 0.32; r = Math.max(1.0, r * 0.74);
      }
      // the lantern: a gilt cage + beacon
      const lan = lathe(new Profile(r * 0.8, 0, 3).up(0.3).to(r * 0.55, 0.5).up(1.4).to(r * 0.7, 2.0).cavetto(0.4, -r * 0.6).to(0.05, 3.0).to(0, 3.3), 32);
      place(lan, [0, y, 0]); mesh(lan, 'gold');
      beacon(y + 1.2, 4.5, 1.0);
      if (engine.tier.name !== 'low') { const L = new THREE.PointLight(new THREE.Color().setHSL(hue, 0.5, 0.65), 6, 30, 1.8); L.position.y = y + 1.2; grp.add(L); extra.lights.push(L); }
      // door at the base (bronze leaves, gilt frame)
      const dH = Math.min(4.6, avail * tierH[0] / sum * 0.62), dW = Math.min(2.4, dH * 0.5);
      const D0 = (avail * tierH[0] / sum * 0.82) / 9, zd = R0 - D0 * 0.9 + 0.02;
      mesh(place(box(dW, dH, 0.1), [0, 0.54, zd]), 'bronze');
      const fr = K.frameGeometry(dW, dH, new Profile(0, 0, 3).to(0, 0.06).ovolo(0.04, 0.05).up(0.02).to(0.18, 0.1).to(0.2, 0).pts.map(p => [p[0], p[1], p[2]]), 1);
      place(fr, [0, 0.54 + dH / 2, zd + 0.06]); mesh(fr, 'gold');
      break;
    }
    // ------------------------------------------------------------------ stair (a monumental flight to a belvedere)
    case 'stair': {
      const { steps, W, rise, run, Ls, land, Dt, h } = q;
      const zs = Dt / 2 - Ls / 2;
      const sp = K.steps({ width: W, count: steps, rise, run, stone: 'paving' });
      addPart(sp, 0, 0, zs);
      const zl0 = -Dt / 2, zl1 = -Dt / 2 + land;
      mesh(place(box(W + 1.4, h, land, { occBottom: 0.3, wea: 0.4 }), [0, 0, (zl0 + zl1) / 2]), 'paving');
      // cheek walls: sloped parapets following the flight, then level along the landing
      const cheek = new THREE.Shape(); const t = 0.55;
      cheek.moveTo(Dt / 2 + 0.3, 0); cheek.lineTo(Dt / 2 + 0.3, 0.95); cheek.lineTo(zl1, h + 0.95); cheek.lineTo(zl0, h + 0.95); cheek.lineTo(zl0, 0); cheek.lineTo(Dt / 2 + 0.3, 0);
      const geos = [];
      for (const s of [-1, 1]) {
        const g = new THREE.ExtrudeGeometry(cheek, { depth: t, bevelEnabled: false }); prep(g, 0, 0.7);
        g.rotateY(-Math.PI / 2); g.translate(s * (W / 2 + 0.7) - t / 2 + t, 0, 0);
        geos.push(g);
        colliders.push({ type: 'seg', x1: s * (W / 2 + 0.45), z1: Dt / 2 + 0.3, x2: s * (W / 2 + 0.45), z2: zl0, t: 0.3 });
      }
      // landing balustrade at the back
      geos.push(place(box(W + 1.4, 1.0, 0.4, { wea: 0.7 }), [0, h, zl0 + 0.2]));
      colliders.push({ type: 'seg', x1: -W / 2 - 0.7, z1: zl0 + 0.25, x2: W / 2 + 0.7, z2: zl0 + 0.25, t: 0.25 });
      mesh(merge(geos), body);
      // coping and newel blocks
      const cop = [];
      for (const s of [-1, 1]) {
        cop.push(place(box(1.0, 1.25, 1.0, { wea: 0.6 }), [s * (W / 2 + 0.7), 0, Dt / 2 - 0.1]));
        cop.push(place(box(1.0, 1.3, 1.0, { wea: 0.6 }), [s * (W / 2 + 0.7), h, zl1 - 0.4]));
      }
      mesh(merge(cop), body);
      for (const s of [-1, 1]) { const br = K.brazier({ scale: 0.85, light: 0 }); br.object.position.set(s * (W / 2 + 0.7), h + 1.3, zl1 - 0.4); br.object.updateMatrix(); grp.add(br.object); }
      ground = (x, z) => {
        if (Math.abs(x) <= W / 2 + 0.7 && z >= zl0 && z <= zl1) return h;
        const g = sp.ground(x, z - zs); return g;
      };
      break;
    }
    // ------------------------------------------------------------------ pool
    case 'pool': {
      const p = K.pool({ radius: q.R, stone: body });
      addPart(p);
      const sur = new THREE.RingGeometry(q.R + 0.4, q.R + 1.6, 96, 1).rotateX(-Math.PI / 2); sur.translate(0, 0.012, 0);
      mesh(prep(sur), M.get('paving', { pattern: { kind: 'radial', w: 0.8, d: 0.55, ...C } }), { cast: false });
      break;
    }
    // ------------------------------------------------------------------ garden (a parterre)
    case 'garden': {
      const { R, density } = q, rnd = mulberry32(hashStr(st.id || 'garden'));
      const gr = new THREE.CircleGeometry(R + 0.4, 96).rotateX(-Math.PI / 2); gr.translate(0, 0.01, 0);
      mesh(prep(gr), M.get('paving', { tint: 0xd8ccb4, pattern: { kind: 'radial', w: 0.5, d: 0.35, ...C } }), { cast: false });
      const pathW = clamp(R * 0.14, 1.3, 2.2), ri = Math.max(1.6, R * 0.34), ro = R - 0.3;
      const beds = [], hedges = [];
      for (let k = 0; k < 4; k++) {
        const c = k * Math.PI / 2 + Math.PI / 4;
        const ha = (rr) => Math.PI / 4 - Math.asin(Math.min(0.9, (pathW / 2) / rr));
        const g = new THREE.RingGeometry(ri + 0.5, ro - 0.5, 48, 2, -c - ha(ri + 0.5), 2 * ha(ri + 0.5));
        g.rotateX(-Math.PI / 2); g.translate(0, 0.03, 0); beds.push(prep(g));
        for (const rr of [ri + 0.25, ro - 0.25]) {
          const pts = [[rr - 0.28, 0, 0.3, true], [rr - 0.3, 0.45, 0, false], [rr - 0.16, 0.66, 0, false], [rr, 0.7, 0, false], [rr + 0.16, 0.66, 0, false], [rr + 0.3, 0.45, 0, false], [rr + 0.28, 0, 0.3, true]];
          hedges.push(lathe(pts.reverse(), 40, { a0: c - ha(rr), a1: c + ha(rr) }));
        }
      }
      mesh(merge(beds), M.get('grass', { tint: 0x9fb07a }), { cast: false });
      mesh(merge(hedges), 'foliage');
      for (const rr of [ri + 0.25, ro - 0.25]) {
        const gh = Math.asin(Math.min(0.9, (pathW / 2) / rr)) + 0.02;
        colliders.push({ type: 'ring', x: 0, z: 0, r: rr, t: 0.3, gaps: [0, 1, 2, 3].map(k => [k * Math.PI / 2 - gh, k * Math.PI / 2 + gh]) });
      }
      // central dais
      const d = new Profile(ri - 0.2, 0, 3); d.up(0.16, 0.3).ovolo(0.04, 0.04).to(0, 0.16); mesh(lathe(d, 48), body);
      // trees: cypresses at the rim between paths, small olives in the beds by density
      const cyp = K.tree({ kind: 'cypress', height: 6.5 + R * 0.25, seed: 5 }), olv = K.tree({ kind: 'olive', height: 2.6, seed: 13 });
      const mc = [], mo = [];
      const nC = density > 0.55 ? 8 : 4;
      for (let k = 0; k < nC; k++) { const a = Math.PI / 4 + k * TAU / nC + (nC === 8 ? -Math.PI / 8 : 0); const x = Math.cos(a) * (R + 0.15), z = Math.sin(a) * (R + 0.15); const s = 0.85 + rnd() * 0.3; mc.push(mat4(x, 0, z, rnd() * 6, s, s * (0.9 + rnd() * 0.2))); colliders.push({ type: 'circle', x, z, r: 0.6 }); }
      const per = Math.max(1, Math.round(4 * density));
      for (let qd = 0; qd < 4; qd++) for (let k = 0; k < per; k++) {
        const a = Math.PI / 4 + qd * Math.PI / 2 + ((k + 0.5) / per - 0.5) * 0.8 + (rnd() - 0.5) * 0.12;
        const rr = (ri + ro) / 2 + (rnd() - 0.5) * Math.max(0, ro - ri - 2.6); const s = 0.5 + rnd() * 0.3;
        mo.push(mat4(Math.cos(a) * rr, 0.03, Math.sin(a) * rr, rnd() * 6, s));
      }
      grp.add(instancePart(cyp, mc, shadows));
      if (mo.length) grp.add(instancePart(olv, mo, shadows));
      ground = (x, z) => (Math.hypot(x, z) < ri - 0.2 ? 0.16 : 0);
      break;
    }
    // ------------------------------------------------------------------ grove
    case 'grove': {
      const { trees, R } = q, rnd = mulberry32(hashStr(st.id || 'grove'));
      const g = new THREE.CircleGeometry(R + 0.6, 64); const gp = g.attributes.position;
      for (let i = 1; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), a = Math.atan2(y, x), k = 1 + 0.07 * Math.sin(a * 5 + 1.3) + 0.05 * Math.sin(a * 11); gp.setXY(i, x * k, y * k); }
      g.rotateX(-Math.PI / 2); g.translate(0, 0.012, 0);
      mesh(prep(g), M.get('grass', { tint: 0xc4c49a }), { cast: false });
      const olv = K.tree({ kind: 'olive', height: 5, seed: 9 }), cyp = K.tree({ kind: 'cypress', height: 11, seed: 3 });
      const mo = [], mc = [];
      const clear = Math.min(2.6, R * 0.32);
      for (let k = 0; k < trees; k++) {
        const t = (k + 0.5) / trees, rr = clear + 1.0 + Math.sqrt(t) * (R - clear - 1.0), a = k * GOLDEN + rnd() * 0.4;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr, s = 0.75 + rnd() * 0.5;
        (rnd() < 0.3 ? mc : mo).push(mat4(x, 0, z, rnd() * 6, s, s * (0.85 + rnd() * 0.3)));
        colliders.push({ type: 'circle', x, z, r: 0.45 });
      }
      if (mo.length) grp.add(instancePart(olv, mo, shadows));
      if (mc.length) grp.add(instancePart(cyp, mc, shadows));
      // a ring of low stones round the clearing
      const stones = []; for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.2; const s = new THREE.IcosahedronGeometry(0.22 + rnd() * 0.12, 0); s.scale(1.3, 0.6, 1); s.translate(Math.cos(a) * clear, 0.08, Math.sin(a) * clear); stones.push(prep(s)); }
      mesh(merge(stones), body);
      break;
    }
    // ------------------------------------------------------------------ bridge (over a reflecting channel)
    case 'bridge': {
      const { L, W, hump, chan, ext } = q;
      const yAt = z => hump * (1 - Math.pow(2 * z / L, 2));
      // channel of still water spanning under the bridge
      const cx = W / 2 + ext;
      // a raised basin (realm floors are solid slabs, so the water stands above the ground, never sunk into it)
      const water = new THREE.PlaneGeometry(cx * 2, chan).rotateX(-Math.PI / 2); water.translate(0, 0.24, 0); mesh(prep(water), 'water', { cast: false });
      const curb = [];
      for (const s of [-1, 1]) { curb.push(place(box(cx * 2 + 0.9, 0.42, 0.45, { occBottom: 0.3, wea: 0.5 }), [0, 0, s * (chan / 2 + 0.22)])); curb.push(place(box(0.45, 0.42, chan + 0.9, { occBottom: 0.3, wea: 0.5 }), [s * (cx + 0.22), 0, 0])); }
      mesh(merge(curb), 'travertine');
      for (const s of [-1, 1]) {
        colliders.push({ type: 'seg', x1: -cx, z1: s * (chan / 2 + 0.1), x2: -W / 2 - 0.1, z2: s * (chan / 2 + 0.1), t: 0.25 });
        colliders.push({ type: 'seg', x1: W / 2 + 0.1, z1: s * (chan / 2 + 0.1), x2: cx, z2: s * (chan / 2 + 0.1), t: 0.25 });
        colliders.push({ type: 'seg', x1: s * cx, z1: -chan / 2, x2: s * cx, z2: chan / 2, t: 0.25 });
      }
      // deck with an arched underside (extruded side profile)
      const sh = new THREE.Shape(), N = 28, ar = chan / 2 + 0.2, archTop = Math.max(0.2, hump * 0.75 - 0.15);
      sh.moveTo(L / 2, -0.4);
      for (let i = 0; i <= N; i++) { const z = L / 2 - i * L / N; sh.lineTo(z, yAt(z) + 0.06); }
      sh.lineTo(-L / 2, -0.4);
      for (let i = 0; i <= N; i++) { const z = -ar + i * 2 * ar / N; sh.lineTo(z, -0.4 + (archTop + 0.4) * Math.sqrt(Math.max(0, 1 - Math.pow(z / ar, 2)))); }
      sh.lineTo(L / 2, -0.4);
      const deck = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 4 }); prep(deck, 0, 0.5);
      deck.rotateY(-Math.PI / 2); deck.translate(W / 2, 0, 0);
      mesh(deck, body);
      // parapets
      const ps = new THREE.Shape();
      ps.moveTo(L / 2 + 0.3, 0); for (let i = 0; i <= N; i++) { const z = L / 2 - i * L / N; ps.lineTo(z, yAt(z) + 1.0); } ps.lineTo(-L / 2 - 0.3, 0);
      for (let i = 0; i <= N; i++) { const z = -L / 2 + i * L / N; ps.lineTo(z, Math.max(0, yAt(z) - 0.1)); }
      const pg = [];
      for (const s of [-1, 1]) {
        const g = new THREE.ExtrudeGeometry(ps, { depth: 0.36, bevelEnabled: false, curveSegments: 4 }); prep(g, 0, 0.7);
        g.rotateY(-Math.PI / 2); g.translate(s * (W / 2 - 0.18) - 0.18 + 0.36, 0, 0); pg.push(g);
        colliders.push({ type: 'seg', x1: s * (W / 2 - 0.18), z1: -L / 2 - 0.3, x2: s * (W / 2 - 0.18), z2: L / 2 + 0.3, t: 0.2 });
      }
      mesh(merge(pg), body);
      // gilt finials at the four ends
      const fins = []; for (const s of [-1, 1]) for (const e of [-1, 1]) { const f = lathe(new Profile(0.0, 0, 3).to(0.16, 0).ovolo(0.18, 0.08).up(0.05).to(0.05, 0.5).to(0, 0.62), 16); place(f, [s * (W / 2 - 0.18), 1.0, e * (L / 2 + 0.1)]); fins.push(f); }
      mesh(merge(fins), 'gold');
      ground = (x, z) => (Math.abs(x) <= W / 2 && Math.abs(z) <= L / 2 ? yAt(z) + 0.06 : 0);
      break;
    }
    // ------------------------------------------------------------------ gate
    case 'gate': {
      const g = K.gate({ width: q.W, height: q.H, hue, stone: body });
      addPart(g);
      const b = []; for (const s of [-1, 1]) b.push(place(box(3.2, 0.3, 3.2, { occBottom: 0.3, wea: 0.4 }), [s * (q.W / 2 + 1.2), 0, 0]));
      mesh(merge(b), 'paving');
      break;
    }
    // ------------------------------------------------------------------ plinth
    case 'plinth': {
      addPart(K.plinth({ w: q.w, h: q.h, stone: body }));
      break;
    }
    // ------------------------------------------------------------------ brazier
    case 'brazier': {
      const b = roundBase(0.85, 2, 0.12, 0.25); mesh(b.geo, body); ground = b.ground;
      const br = K.brazier({ scale: 1.3, light: 0 }); addPart(br, 0, 0.24);
      colliders.length = 0; colliders.push({ type: 'circle', x: 0, z: 0, r: 0.95 });
      break;
    }
    // ------------------------------------------------------------------ fountain
    case 'fountain': {
      const { R, tiers } = q;
      addPart(K.pool({ radius: R, stone: body }));
      const stem = [], basins = [], waters = [];
      let y = 0.3, rr = R * 0.5;
      for (let k = 0; k < tiers; k++) {
        const hh = 1.05;
        const st2 = lathe(new Profile(0.32 * (1 - k * 0.15), 0, 3).up(0.1).cyma(0.25, -0.1).up(hh - 0.6).cyma(0.25, 0.12).to(0, hh), 24);
        place(st2, [0, y, 0]); stem.push(st2);
        y += hh;
        const bw = lathe(new Profile(0.1, -0.35, 3).to(0.25, -0.35).ovolo(0.3, rr * 0.75).up(0.08).to(rr, 0.04).to(rr - 0.08, 0.04).to(rr - 0.08, -0.02).to(0, -0.02), 48, { wea: 0.6 });
        place(bw, [0, y, 0]); basins.push(bw);
        const wd = new THREE.CircleGeometry(rr - 0.1, 48).rotateX(-Math.PI / 2); wd.translate(0, y + 0.0, 0); waters.push(prep(wd));
        extra.falls = extra.falls || []; extra.falls.push({ r: rr - 0.04, y0: y + 0.03, y1: k === 0 ? 0.32 : y - hh + 0.02 });
        rr *= 0.62;
      }
      mesh(merge(stem), body); mesh(merge(basins), body); mesh(merge(waters), 'water', { cast: false });
      const fin = lathe(new Profile(0.14, 0, 3).ovolo(0.15, 0.06).up(0.1).torus(0.12, 0.06).to(0.03, 0.55).to(0, 0.7), 16); place(fin, [0, y, 0]); mesh(fin, 'gold');
      // falling water: thin luminous sheets that stream downward
      const fm = waterSheetMaterial(M);
      for (const f of extra.falls) {
        const g = new THREE.CylinderGeometry(f.r, f.r * 1.04, f.y0 - f.y1, 48, 1, true); g.translate(0, (f.y0 + f.y1) / 2, 0);
        const m = new THREE.Mesh(g, fm); m.renderOrder = 3; m.userData.noAO = true; grp.add(m);
      }
      extra.update = (t) => { fm.uniforms.uTime.value = t; };
      break;
    }
    // ------------------------------------------------------------------ amphitheatre
    case 'amphitheatre': {
      const { R, rows, ro, rowD, rise, span } = q;
      const a0 = Math.PI - span, a1 = TAU + span;              // seats wrap the -Z side, open to +Z
      const p = new Profile(ro + 0.8, 0, 2);
      p.up(0.12, 0.3);
      for (let k = 0; k < rows; k++) { p.out(rowD * 0.35); p.up(rise, 0.15); p.out(rowD * 0.65); }
      p.up(0.9).out(0.5).to(R + 0.5, 0);
      const cav = lathe(p.pts.slice().reverse(), 96, { a0, a1, wea: 0.5 });   // outer -> inner: treads face up
      mesh(cav, body);
      // end walls: the seat profile as a flat cap at both ends of the arc
      {
        const sh = new THREE.Shape(); sh.moveTo(p.pts[0][0], 0);
        for (const pt of p.pts) sh.lineTo(pt[0], pt[1]);
        const caps = [];
        for (const [a, flip] of [[a0, 1], [a1, -1]]) {
          const g = new THREE.ShapeGeometry(sh); if (flip < 0) { g.scale(1, 1, -1); }
          // shape x = radius, y = height; z = 0 plane -> rotate so +x points along angle a
          g.rotateY(-a); caps.push(prep(g, 0.1, 0.5));
        }
        const cm = merge(caps); cm.computeVertexNormals();
        mesh(cm, styleMat(M, st.style, { side: 'double' }));
      }
      // radial aisles: a half-height step in front of every riser (two steps per row, as in a Greek theatre)
      const aisles = [];
      for (const a of [Math.PI + 0.55, 1.5 * Math.PI, TAU - 0.55]) {
        for (let k = 0; k < rows; k++) {
          const riser = ro + 0.8 + (k + 0.35) * rowD, rc = riser - rowD * 0.25, b = box(1.0, 0.12 + k * rise + rise * 0.5, rowD * 0.5);
          place(b, [Math.cos(a) * rc, 0, Math.sin(a) * rc], -a + Math.PI / 2); aisles.push(b);
        }
      }
      mesh(merge(aisles), 'paving');
      const orch = new THREE.CircleGeometry(ro + 0.8, 64).rotateX(-Math.PI / 2); orch.translate(0, 0.012, 0);
      mesh(prep(orch), M.get('paving', { tint: 0xe2d6c2, pattern: { kind: 'radial', w: 0.9, d: 0.7, ...C } }), { cast: false });
      // low stage across the open side
      const sw = ro * 2.2;
      // three steps up the back of the stage, from the side visitors arrive on
      const zs = ro + 3.8, stp = [];
      for (let k = 0; k < 3; k++) stp.push(place(box(2.6, 0.25 * (3 - k), 0.4, { occBottom: 0.3 }), [0, 0, zs + 0.2 + k * 0.4]));
      mesh(merge([place(box(sw, 0.9, 2.8, { occBottom: 0.3 }), [0, 0, ro + 2.3]), place(box(sw + 0.3, 0.1, 3.0), [0, 0.9, ro + 2.3]), ...stp]), 'paving');
      for (const s of [-1, 1]) { const br = K.brazier({ scale: 1.0, light: 0 }); br.object.position.set(s * (sw / 2 - 0.5), 1.0, ro + 2.6); br.object.updateMatrix(); grp.add(br.object); }
      colliders.push({ type: 'ring', x: 0, z: 0, r: R + 0.4, t: 0.4, gaps: [[span + 0.02, Math.PI - span - 0.02]] });
      ground = (x, z) => {
        const d = Math.hypot(x, z), a = Math.atan2(z, x);
        if (Math.abs(x) < sw / 2 && z > ro + 0.9 && z < ro + 3.75) return 1.0;
        if (Math.abs(x) < 1.3 && z >= ro + 3.75 && z < zs + 1.2) return 0.25 * (3 - Math.max(0, Math.floor((z - zs) / 0.4)));
        const seats = !(a > span && a < Math.PI - span);
        if (!seats || d < ro + 0.8 || d > R + 0.5) return 0;
        const k = Math.floor((d - ro - 0.8 - rowD * 0.35) / rowD) + 1; return 0.12 + Math.max(0, Math.min(rows, k)) * rise;
      };
      break;
    }
  }
  grp.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.matrixAutoUpdate) { o.updateMatrix(); } });
  const part = K.part(grp, colliders, spec.slots.map(s => ({ ...s })), ground, occluders);
  part.extra = extra;
  part.spec = spec;
  return part;
}

/** Thin falling-water sheet: streaks that run downward, additive, faint. */
function waterSheetMaterial(M) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uNoiseA: { value: M.noise.A } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; uniform sampler2D uNoiseA; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float s = texture( uNoiseA, vec2( vUv.x * 6.0, vUv.y * 0.6 + uTime * 0.45 ) ).r;
        float s2 = texture( uNoiseA, vec2( vUv.x * 13.0 + 0.3, vUv.y * 0.9 + uTime * 0.8 ) ).g;
        float streak = smoothstep( 0.45, 0.85, s * 0.6 + s2 * 0.5 );
        float rim = 1.0 - abs( dot( vN, vV ) );
        float a = streak * ( 0.25 + 0.75 * rim ) * smoothstep( 0.0, 0.15, vUv.y ) ;
        gl_FragColor = vec4( vec3( 0.55, 0.68, 0.85 ) * a * 0.45, 1.0 );
        #include <tonemapping_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
}

// =============================================================================================
// Exhibits in the world (THREE)
// =============================================================================================

/** A gilt bronze easel; the painting Part sits on its ledge, leaning back a little. */
function easel(ctx, picture) {
  const { K } = ctx;
  const grp = new THREE.Group();
  const w = picture.size ? picture.size.w : 1.4, h = picture.size ? picture.size.h : 1.1, fw = picture.size ? picture.size.frame : 0.1;
  const ledge = 0.72, lean = 0.1, H = ledge + h + fw * 2 + 0.35, tl = Math.tan(lean);
  const zf = 0.08;                                     // front legs' feet: behind the picture's backing board at every height
  const legs = [];
  for (const s of [-1, 1]) { const l = cyl(0.025, 0.035, H, 8); l.applyMatrix4(new THREE.Matrix4().makeRotationX(-lean)); l.applyMatrix4(new THREE.Matrix4().makeRotationZ(s * 0.06)); place(l, [s * Math.min(w * 0.36, 0.8), 0, zf]); legs.push(l); }
  // the back leg: from a foot well behind up to the apex where the front legs meet (never forward through the picture)
  const apex = new THREE.Vector3(0, H * 0.9, zf - tl * H * 0.9 - 0.045), foot = new THREE.Vector3(0, 0, apex.z - Math.max(0.55, H * 0.3));
  const dir = apex.clone().sub(foot), back = cyl(0.022, 0.03, dir.length(), 8);
  back.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())); back.translate(foot.x, foot.y, foot.z); legs.push(back);
  legs.push(place(box(w * 0.86 + 0.1, 0.05, 0.2), [0, ledge, 0.1]));
  legs.push(place(box(Math.min(w * 0.72, 1.6), 0.03, 0.04), [0, ledge + h * 0.75 + fw, zf - 0.04 - tl * (ledge + h * 0.75 + fw)]));
  grp.add(K.mesh(merge(legs), 'bronze'));
  const pic = picture.object;
  pic.position.set(0, ledge + 0.05 + fw + h / 2, 0.1 - Math.sin(lean) * (fw + h / 2)); pic.rotation.x = -lean; pic.updateMatrix();
  grp.add(pic);
  picture.floorY = undefined; picture.baseY = -(ledge + 0.05 + fw + h / 2);
  return { object: grp, colliders: [{ type: 'circle', x: 0, z: -0.1, r: Math.min(w * 0.4, 0.9) }] };
}

/** A free-standing screen on two bronze posts. */
function screenStand(ctx, scr) {
  const { K } = ctx;
  const grp = new THREE.Group();
  const w = scr.size.w, h = scr.size.h, cy = 1.0 + h / 2;
  const g = [];
  for (const s of [-1, 1]) { g.push(place(cyl(0.07, 0.09, cy + h / 2 + 0.2, 12), [s * (w / 2 + 0.3), 0, -0.1])); g.push(place(box(0.6, 0.12, 0.8), [s * (w / 2 + 0.3), 0, -0.1])); }
  grp.add(K.mesh(merge(g), 'bronze'));
  scr.object.position.set(0, cy, 0); scr.object.updateMatrix(); grp.add(scr.object);
  scr.baseY = -cy;
  return { object: grp, colliders: [-1, 1].map(s => ({ type: 'circle', x: s * (w / 2 + 0.3), z: -0.1, r: 0.4 })) };
}

function mediaUrl(ctx, ex, key = 'media') {
  const rel = ex && ex[key];
  if (!rel || typeof rel !== 'string') return null;
  if (/^(data:|blob:|\/|https?:)/.test(rel)) return rel;                // lab fixtures and absolute paths
  return ctx.api && ctx.api.x && ctx.api.x.media ? ctx.api.x.media(rel) : '/x/' + rel;
}

/** Make the Part for one exhibit (no placement). */
function exhibitPart(ctx, media, ex, fit = {}) {
  const url = mediaUrl(ctx, ex);
  const base = { id: ex.id, title: ex.title || '', data: ex };
  const size = Number.isFinite(ex.size) ? ex.size : null;
  switch (ex.kind) {
    case 'painting': return media.painting({ ...base, url, w: ex.w, h: ex.h, height: size ?? fit.height ?? 2.0, maxW: fit.maxW, maxH: fit.maxH, lamp: fit.lamp, wash: fit.wash });
    case 'screen': {
      // the picture plus its bronze bezel and backing (0.4 m in all) fits the slot
      const aspect = ex.w && ex.h ? ex.w / ex.h : 16 / 9;
      const w = Math.max(1.2, Math.min(size ?? 4.8, (fit.maxW ?? 99) - 0.4, ((fit.maxH ?? 99) - 0.4) * aspect));
      return media.screen({ ...base, url, poster: mediaUrl(ctx, ex, 'poster'), w, pw: ex.w, ph: ex.h });
    }
    case 'sculpture': return media.sculpture({ ...base, url, buffer: ex.glb, height: size ?? 1.8, plinth: fit.plinth !== false });
    case 'music': return media.musicSource({ ...base, url, plinth: fit.plinth !== false });
    case 'inscription': return media.stele({ ...base, text: ex.text, height: fit.plinth === false ? Math.min(size ?? 0.9, 1.1) : (size ?? 2.1), data: ex });
    default: return null;
  }
}

/**
 * Build a scope: the overlay's structures and exhibits for one place, laid out on the realm's slots and lots.
 * opts: { slots, lots, ground?(x,z) (realm floor, for viewing poses), maxEmpty = 3, overlay? (skip the fetch) }
 */
export async function buildScope(ctx, scope, opts = {}) {
  const { slots = [], lots = [] } = opts;
  const object = new THREE.Group(); object.name = 'scope:' + scope;
  const result = { object, colliders: [], occluders: [], interactables: [], pois: [], slots: [], ground: () => undefined, update() {}, dispose() {}, sky: null, music: null, plan: null, errors: [], usedLots: [], ready: Promise.resolve() };
  let ov = opts.overlay || null;
  if (!ov) { try { ov = await ctx.once('overlay', () => ctx.api.x.overlay()); } catch (e) { ov = null; } }
  const sc = (ov && ov.scopes && ov.scopes[scope]) || null;
  if (!sc && !(slots || []).some(s => s && s.kind === 'wall' && !s.noEmpty)) return result;
  let media = ctx.media;
  if (!media) { try { const m = await import('../core/media.js'); media = ctx.media = m.createMedia(ctx); } catch (e) { media = null; } }

  const plan = planScope(sc || {}, { slots, lots, maxEmpty: opts.maxEmpty ?? 3, avoid: opts.avoid || null });
  result.plan = plan;
  result.usedLots = plan.usedLots;     // lots something now stands on (realms skip their empty-foundation dressing there)
  const parts = [], grounds = [], updaters = [];
  const realmGround = typeof opts.ground === 'function' ? opts.ground : null;
  const structGround = (x, z) => { let y; for (const g of grounds) { const v = g(x, z); if (v !== undefined && v !== null && (y === undefined || v > y)) y = v; } return y; };
  const floorAt = (x, z) => { const s = structGround(x, z); const r = realmGround ? realmGround(x, z) : 0; return Math.max(Number.isFinite(s) ? s : -Infinity, Number.isFinite(r) ? r : 0); };

  // ---- structures
  const raised = [];
  for (const s of plan.structures) {
    let part;
    try { part = structurePart(ctx, s.item, s.spec, { x: s.x, z: s.z }); } catch (e) { console.warn('builder: could not raise', s.item.kind, e); result.errors.push(s.item.kind + ': ' + (e && e.message)); continue; }
    const placed = placePart(object, part, { x: s.x, z: s.z, rot: s.rot });
    result.colliders.push(...placed.colliders); result.occluders.push(...placed.occluders);
    if (placed.ground) grounds.push(placed.ground);
    if (part.extra && part.extra.update) updaters.push(part.extra.update);
    const by = s.item.by === 'human' ? 'a visitor' : (s.item.by || 'a dreamer');
    const title = s.item.title || (s.item.kind[0].toUpperCase() + s.item.kind.slice(1));
    // ray target: the upper part (roof, crown) so it never hides exhibits inside
    const hasInside = s.spec.slots.some(sl => sl.kind === 'wall' || sl.kind === 'floor');
    const y0 = hasInside ? Math.min(s.spec.top * 0.62, 5.2) : 0, h = Math.max(1.2, s.spec.top - y0);
    const pr = new THREE.Mesh(new THREE.CylinderGeometry(s.spec.r * 0.82, s.spec.r * 0.82, h, 16), PROXY);
    pr.position.set(s.x, y0 + h / 2, s.z);
    pr.userData.interact = { kind: 'structure', id: s.item.id, title, sub: 'raised by ' + by,
      data: { kind: s.item.kind, style: s.item.style, note: s.item.sealed ? 'It came out of a talk. What it is called is for the owner only.' : s.item.note, params: s.item.params, by: s.item.by, at: s.item.at, dream: s.item.dream },
      focus: null };
    object.add(pr); result.interactables.push(pr);
    const poi = { id: s.item.id, title, kind: 'structure', pos: [s.x, s.z], focus: null };
    result.pois.push(poi);
    raised.push({ s, it: pr.userData.interact, poi, self: part.object });
    parts.push(part);
  }
  // viewing poses, once every structure stands (so the floor and the neighbours are known): the structure's own
  // (spec.view, local) or the best of a few spots around its front: off every other structure's ground and, once the
  // realm has added us to its scene, with a clear line of sight (a realm's pergola or tree never hides what you clicked)
  for (const { s, it, poi, self } of raised) {
    const W = (lx, lz) => toWorld(lx, lz, { x: s.x, z: s.z, rot: s.rot });
    let cached = null;
    const compute = () => {
      if (cached) return cached;
      let focus, sure = true;
      if (s.spec.view) {
        const [fx, fz] = W(s.spec.view.pos[0], s.spec.view.pos[1]), [lx, lz] = W(s.spec.view.look[0], s.spec.view.look[2]);
        focus = { pos: [fx, floorAt(fx, fz) + 1.65, fz], look: [lx, s.spec.view.look[1], lz], fov: 60 };
      } else {
        const far = clamp(Math.max(s.spec.r * 1.4 + 3.5, s.spec.top * 1.1), 7, 50), near = Math.min(far, s.spec.r + 2.5);
        const look = [s.x, Math.min(s.spec.top * 0.45, 12), s.z];
        const clear = (x, z) => raised.every(o => o.s === s || Math.hypot(x - o.s.x, z - o.s.z) > o.s.spec.r + 1);
        const scene = sceneOf(object); sure = !!scene;
        let pick = null, first = null;
        for (const da of [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5]) {
          for (let k = 0; k <= 4 && !pick; k++) {
            const d = far + (near - far) * k / 4, lx = Math.sin(da) * d, lz = Math.cos(da) * d, [x, z] = W(lx, lz);
            if (!clear(x, z)) continue;
            const pos = [x, floorAt(x, z) + 1.65, z];
            if (!first) first = { pos, d };
            if (!scene || inSight(scene, pos, look, s.spec.r, self, ctx.engine && ctx.engine.camera)) pick = { pos, d };
          }
          if (pick) break;
        }
        const c = pick || first || { pos: (([x, z]) => [x, floorAt(x, z) + 1.65, z])(W(0, far)), d: far };
        focus = { pos: c.pos, look, fov: c.d < far * 0.75 ? 62 : 55 };
      }
      if (sure) cached = focus;
      return focus;
    };
    Object.defineProperty(it, 'focus', { enumerable: true, configurable: true, get: compute });
    Object.defineProperty(poi, 'focus', { enumerable: true, configurable: true, get: compute });
  }
  result.slots = plan.slots.filter(s => s.structure);

  // ---- exhibits
  const free = [];
  if (media) {
    const mount = (ex, entry) => {
      let fit = {};
      const slot = entry.slot;
      if (entry.mode === 'slot' && slot && slot.kind === 'wall') fit = { maxW: (slot.w || 2) * 0.96, maxH: (slot.h || 2) * 0.94, height: Math.min(2.2, (slot.h || 2) * 0.86) };
      else if (entry.mode === 'slot' && slot && slot.kind === 'plinth') fit = { plinth: false };
      else if (entry.mode === 'easel') fit = { height: 1.3, maxW: 2.0, lamp: false, maxH: 1.5 };
      else if (entry.mode === 'pos') fit = entry.y > 0.8 ? { height: 2.0 } : { lamp: false, height: 1.3, maxW: 2.0 };
      const part = exhibitPart(ctx, media, ex, fit);
      if (!part) return null;
      let holder = part.object, cols = part.colliders || [];
      if (ex.kind === 'painting' && (entry.mode === 'easel' || (entry.mode === 'pos' && entry.y <= 0.8))) { const e = easel(ctx, part); holder = e.object; cols = e.colliders; }
      else if (ex.kind === 'screen' && (entry.mode === 'easel' || (entry.mode === 'pos' && entry.y <= 0.8))) { const e = screenStand(ctx, part); holder = e.object; cols = e.colliders; }
      const wall = (ex.kind === 'painting' || ex.kind === 'screen') && holder === part.object;
      const n = slot && slot.normal ? slot.normal : [Math.sin(entry.rot), 0, Math.cos(entry.rot)];
      const off = wall ? 0.06 : 0;
      const y = wall ? entry.y : (entry.mode === 'slot' ? entry.y : (entry.mode === 'pos' ? entry.y : floorAt(entry.x, entry.z)));
      holder.position.set(entry.x + n[0] * off, y, entry.z + n[2] * off);
      holder.rotation.y = entry.rot; holder.updateMatrix(); object.add(holder); holder.updateMatrixWorld(true);
      // viewing floor: the ground in front of the exhibit
      const fx = entry.x + n[0] * 2.5, fz = entry.z + n[2] * 2.5;
      part.floorY = floorAt(fx, fz);
      if (entry.mode !== 'slot' || slot.kind !== 'wall') {
        const c = Math.cos(entry.rot), s = Math.sin(entry.rot);
        for (const cl of cols) if (cl.type === 'circle') result.colliders.push({ type: 'circle', x: entry.x + cl.x * c + cl.z * s, z: entry.z - cl.x * s + cl.z * c, r: cl.r });
      }
      if (part.hit) result.interactables.push(part.hit);
      updaters.push(part.update);
      parts.push(part);
      // free-standing and not explicitly turned: may turn to face open ground once the realm stands around it
      if (!wall && !(slot && slot.face) && !(entry.mode === 'pos' && Number.isFinite(ex.rot))) free.push({ part, holder, rot0: entry.rot, stand: holder !== part.object });
      return part;
    };
    for (const e of plan.exhibits) {
      try {
        const p = mount(e.item, e);
        if (p && e.item.kind !== 'skybox') result.pois.push({ id: e.item.id, title: p.interact.title, kind: e.item.kind, pos: [e.x, e.z], get focus() { return p.interact.focus; } });
      } catch (err) { console.warn('builder: could not mount', e.item.kind, err); result.errors.push(e.item.kind + ': ' + (err && err.message)); }
    }
    for (const s of plan.empty) {
      try {
        const part = media.painting({ id: 'awaiting:' + s.id, maxW: (s.w || 2) * 0.9, maxH: (s.h || 2) * 0.9, height: Math.min(2.0, (s.h || 2) * 0.8) });
        const n = s.normal || [0, 0, 1];
        part.object.position.set(s.pos[0] + n[0] * 0.06, s.pos[1], s.pos[2] + n[2] * 0.06); part.object.rotation.y = Math.atan2(n[0], n[2]); part.object.updateMatrix();
        object.add(part.object); part.object.updateMatrixWorld(true);
        part.floorY = floorAt(s.pos[0] + n[0] * 2.5, s.pos[2] + n[2] * 2.5);
        if (part.hit) result.interactables.push(part.hit);
        updaters.push(part.update); parts.push(part);
      } catch (err) { console.warn('builder: empty frame', err); }
    }
    if (plan.sky) result.sky = { exhibit: plan.sky, url: mediaUrl(ctx, plan.sky), texture: () => media.skyTexture(mediaUrl(ctx, plan.sky)) };
  }
  result.music = plan.music;
  // settles once every image and model has loaded or failed (callers may wait on it before a screenshot)
  result.ready = Promise.allSettled(parts.map(p => p.ready).filter(Boolean)).then(() => undefined);
  result.ground = (x, z) => structGround(x, z);
  // Once the realm has added us to its scene: a free-standing exhibit whose viewing spot is walled off or hidden (a
  // plinth set against a wall, a stele facing a hedge) turns to the first side with a clear view. Runs once.
  let settled = false;
  const settle = () => {
    const scene = sceneOf(object); if (!scene) return false;
    const cam = ctx.engine && ctx.engine.camera;
    let moved = false;
    for (const f of free) {
      const turn = a => { f.holder.rotation.y = a; f.holder.updateMatrix(); f.holder.updateMatrixWorld(true); f.part._floors = null; };
      const ok = () => { const fc = f.part.interact.focus; return !fc || inSight(scene, fc.pos, fc.look, 0.7, f.holder, cam); };
      if (ok()) continue;
      const tries = f.stand ? [Math.PI] : [Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4];
      let found = false;
      for (const da of tries) { turn(f.rot0 + da); if (ok()) { found = moved = true; break; } }
      if (!found) turn(f.rot0);
    }
    if (moved && ctx.engine && ctx.engine.renderer) ctx.engine.renderer.shadowMap.needsUpdate = true;
    return true;
  };
  result.update = (t, dt, cam) => {
    if (!settled) { try { settled = settle(); } catch (e) { settled = true; } }
    for (const f of updaters) { try { f(t, dt, cam); } catch (e) { /* one exhibit must not stop the rest */ } }
  };
  result.dispose = () => { for (const p of parts) { try { p.dispose && p.dispose(); } catch (e) { /* gone */ } } parts.length = 0; updaters.length = 0; };
  if (ctx.engine && ctx.engine.renderer) ctx.engine.renderer.shadowMap.needsUpdate = true;
  return result;
}

const PROXY = new THREE.MeshBasicMaterial({ visible: false });

/** The scene an object has been added to, or null. */
function sceneOf(o) { let r = o; while (r && r.parent) r = r.parent; return r && r.isScene ? r : null; }
/** Can an eye at `from` see `to` (the middle of a structure of radius r, whose root is `self`)?  The first opaque
 *  surface along the line must be the structure itself, or lie within its radius of the target. */
const _ray = new THREE.Raycaster(), _f = new THREE.Vector3(), _t = new THREE.Vector3();
function inSight(scene, from, to, r, self, camera) {
  _ray.camera = camera || null;
  _f.fromArray(from); _t.fromArray(to).sub(_f); const len = _t.length(); if (len < 1e-3) return true;
  _ray.set(_f, _t.divideScalar(len)); _ray.near = 0.3; _ray.far = len;
  let hits = []; try { hits = _ray.intersectObject(scene, true); } catch (e) { return true; }
  for (const h of hits) {
    const o = h.object, m = o.material;
    if (!o.isMesh || o.isSprite || (m && (m.visible === false || m.transparent || m.colorWrite === false || m.depthWrite === false))) continue;
    let vis = true, mine = false; for (let p = o; p; p = p.parent) { if (p.visible === false) vis = false; if (p === self) mine = true; }
    if (!vis) continue;
    return mine || h.distance > len - r;
  }
  return true;
}
