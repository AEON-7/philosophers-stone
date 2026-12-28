// THE STONEMASON'S YARD: forms a temple is put together from.  Each function returns { stone: geometry, gold: geometry, ... }: a part, sorted by what it is made of.
// A plan throws parts on a heap() and the heap lays them down, one drawing for each stone, however many there are.  Metres; a part stands on y = 0 round x = z = 0.
import { THREE, MeshBuilder, V, TAU, at, box, clamp, cyl, fixWinding, lerp, limb, many, merge, mesh, mulberry32, prep, smooth } from './lib.js';
import { apseShell } from './shell.js';

// ------------------------------------------------------------------ the heap
/** What each name on the heap is made of.  A colour costs nothing, another stone costs a shader: most of these are pearl in other colours. */
const STONES = {
  stone: S => S.get('pearl', { ashlar: { course: 0.7, block: 1.7, joint: 0.007, strength: 0.85 }, vein: 0.6 }), pearl: S => S.get('pearl', { vein: 0.55 }), white: S => S.get('pearl', { color: 0xf6f1ea, vein: 0.25 }), gold: S => S.get('gold', {}), silver: S => S.get('gold', { color: 0xc9d2e2, roughness: 0.24 }), copper: S => S.get('gold', { color: 0xbb6a3e, roughness: 0.27 }),
  lapis: S => S.get('lapis', {}), rose: S => S.get('pearl', { color: 0xe9b7a4, vein: 0.5 }), sand: S => S.get('pearl', { color: 0xe2c394, vein: 0.35, lustre: 0.2 }), jade: S => S.get('pearl', { color: 0x9fc8b0, vein: 0.6 }), wood: S => S.get('pearl', { color: 0x6d4329, vein: 0.12, lustre: 0, roughness: 0.62 }), dark: S => S.get('pearl', { color: 0x1c2233, vein: 0.3, lustre: 0.3, roughness: 0.4 }), blue: S => S.get('pearl', { color: 0x2f56a8, vein: 0.5, lustre: 0.8 }), night: S => S.get('pearl', { color: 0x101b4a, vein: 0.2, lustre: 0.5, roughness: 0.5 }),
  leaf: S => S.get('pearl', { color: 0x5e8a4c, vein: 0, lustre: 0.3, roughness: 0.7 }), paper: S => S.get('pearl', { color: 0xffe2b0, vein: 0, glow: 0.9, glowColor: 0xffb45e }), glow: S => S.get('pearl', { color: 0xfff0d0, vein: 0, glow: 1.6, glowColor: 0xffc878 }),
};
/** H.add(kind, geometry, x, y, z, turn, scale) · H.put(part, ...) for a whole part · H.many(part, matrices) for one part many times · H.done() at the end. */
export function heap(T, own = {}) {
  const L = new Map(), mats = new Map(), H = {
    mat(k) { if (!mats.has(k)) { const m = own[k]; mats.set(k, m ? (typeof m === 'function' ? m(T.S) : m) : STONES[k](T.S)); if (!/^(glow|paper|leaf)$/.test(k)) mats.get(k).shadowSide = THREE.DoubleSide; } return mats.get(k); },   // stone throws its shadow from the face the sun meets: no strip of sun along its foot
   
    add(k, g, x = 0, y = 0, z = 0, rot = 0, s = 1) { const c = g.clone(); if (s !== 1) c.scale(...(Array.isArray(s) ? s : [s, s, s])); if (rot) c.rotateY(rot); c.translate(x, y, z); if (!L.has(k)) L.set(k, []); L.get(k).push(c.attributes.aOcc && c.index ? c : prep(c)); return H; },
    put(part, x = 0, y = 0, z = 0, rot = 0, s = 1) { for (const [k, g] of Object.entries(part)) if (g?.isBufferGeometry) H.add(k, g, x, y, z, rot, s); return H; },
    many(part, m4, { cast = true, parent = T.building } = {}) { for (const [k, g] of Object.entries(part)) if (g?.isBufferGeometry) parent.add(many(sound(g.attributes.aOcc && g.index ? g : prep(g)), H.mat(k), m4, { cast })); return H; },
    done(parent = T.building, name = 'heap', { cast = true } = {}) { const out = {}; for (const [k, l] of L) { const o = mesh(sound(merge(l)), H.mat(k), { cast: cast && k !== 'glow', name: name + '-' + k }); parent.add(o); out[k] = o; } L.clear(); return out; },
  }; return H;
}
/** A normal without a length would be no number at all to the light, and one such dot spoils the picture the whole hall is lit by: give it one. */
const sound = g => { const n = g.attributes.normal; if (n) for (let i = 0; i < n.count; i++) { const l = n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2; if (!(l > 1e-8)) n.setXYZ(i, 0, 1, 0); } return g; };
const flat = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); n.computeVertexNormals(); return prep(n); };
/** A curved face: f(u, v) -> [x, y, z] or a vector, u and v from 0 to 1; its outer side is where u goes to the right and v up.  flip: the other side.  ring: u goes all the way round. */
export function face(f, nu, nv, { flip = false, ring = false } = {}) { const p = [], ix = [], w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = f(i / nu, j / nv); if (a.isVector3) p.push(a.x, a.y, a.z); else p.push(a[0], a[1], a[2]); if (i < nu && j < nv) { const k = j * w + i; if (flip) ix.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); else ix.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); if (ring) { const n = g.attributes.normal, c = V(), d = V(); for (let j = 0; j <= nv; j++) { c.fromBufferAttribute(n, j * w); d.fromBufferAttribute(n, j * w + nu); c.add(d).normalize(); n.setXYZ(j * w, c.x, c.y, c.z); n.setXYZ(j * w + nu, c.x, c.y, c.z); } } return prep(g); }
const tidy = part => { for (const k of Object.keys(part)) if (Array.isArray(part[k])) { if (part[k].length) part[k] = merge(part[k]); else delete part[k]; } return part; };

// ------------------------------------------------------------------ turned forms
/** A line from a to d, drawn by b and c: [radius, height] each.  -> f(v) for spin() */
export const bez = (a, b, c, d) => v => { const w = 1 - v, k = [w * w * w, 3 * w * w * v, 3 * w * v * v, v * v * v]; return [0, 1].map(i => a[i] * k[0] + b[i] * k[1] + c[i] * k[2] + d[i] * k[3]); };
/** Several lines one after another. */
export const chain = (...f) => v => { const n = f.length, i = Math.min(n - 1, Math.floor(v * n)); return f[i](clamp(v * n - i)); };
/** A form turned round the axis.  f(v) -> [radius, height], from the bottom up (or `inside` for its inner side); lobes: so many ribs like a melon, depth: how deep between them. */
export function spin(f, { nv = 24, segs = 48, a0 = 0, a1 = TAU, inside = false, lobes = 0, depth = 0.06 } = {}) {
  const mb = new MeshBuilder(), P = (u, v) => { const [r, y] = f(clamp(v)), a = a0 + u * (a1 - a0), k = r * (lobes ? 1 - depth * (1 - Math.abs(Math.cos(a * lobes / 2))) : 1); return V(Math.cos(a) * k, y, Math.sin(a) * k); };
  mb.grid(segs, nv, (u, v) => { const e = 2e-3, w = clamp(v, 0.005, 0.995), n = V().crossVectors(P(u, w + e).sub(P(u, w - e)), P(u + e, w).sub(P(u - e, w))); if (n.lengthSq() < 1e-18) n.set(0, 1, 0); n.normalize(); if (inside) n.negate(); return { p: P(u, v), n, occ: 0 }; }); return fixWinding(mb.build());
}
const DOMES = {
  half: (r, h) => v => [r * Math.cos(v * Math.PI / 2), h * Math.sin(v * Math.PI / 2)], keel: (r, h) => bez([r, 0], [r * 1.10, h * 0.42], [r * 0.60, h * 0.74], [0, h]), onion: (r, h) => bez([r * 0.84, 0], [r * 1.62, h * 0.34], [r * 0.26, h * 0.62], [0, h]),
  bell: (r, h) => bez([r, 0], [r * 1.02, h * 0.72], [r * 0.66, h], [0, h]), bud: (r, h) => bez([r * 0.55, 0], [r * 1.45, h * 0.22], [r * 0.72, h * 0.72], [0, h]), cap: (r, h) => bez([r, 0], [r * 1.05, h * 0.55], [r * 0.55, h], [0, h]), peak: (r, h) => bez([r, 0], [r * 0.66, h * 0.34], [r * 0.24, h * 0.62], [0, h]),
};
/** The line of a dome, for whoever wants to follow it (stars, lamps, its inner side). */
export const domeLine = (kind, r, h) => DOMES[kind](r, h);
/** o: { kind, ribs: so many of gold, lobes, skin: name of its stone, star: 'ball' | 'moon' | 'spire' | '' } */
export function dome(r, h, { kind = 'half', ribs = 0, lobes = 0, skin = 'pearl', segs = 64, nv = 28, star = 'ball', from = 0, to = 1, thin = 0.06 } = {}) {
  const f0 = DOMES[kind](r, h), f = v => f0(lerp(from, to, v)), part = { [skin]: [spin(f, { nv, segs, lobes })] }, gold = part.gold ||= [];
  for (let k = 0; k < ribs; k++) { const a = k / ribs * TAU, pts = []; for (let i = 0; i <= 18; i++) { const [x, y] = f(i / 18); pts.push(V(Math.cos(a) * (x + 0.02), y, Math.sin(a) * (x + 0.02))); } gold.push(limb(pts, thin, 6)); }
  if (star && to === 1) { const s = Math.min(1.6, 0.1 + r * 0.13); gold.push(finial(s, star).gold.translate(0, h - 0.05 * s, 0)); } return tidy(part);
}
/** What stands on the top of a dome. */
export function finial(s = 1, kind = 'ball') {
  const g = [spin(chain(bez([0.30, 0], [0.34, 0.10], [0.08, 0.14], [0.08, 0.32]), bez([0.08, 0.32], [0.34, 0.36], [0.34, 0.76], [0.07, 0.80]), bez([0.07, 0.80], [0.16, 0.86], [0.15, 1.04], [0.045, 1.06]), bez([0.045, 1.06], [0.04, 1.3], [0.02, 1.6], [0, 1.9])), { nv: 24, segs: 14 })];
  if (kind === 'moon') g.push(crescent(0.42, 0.10, 0.62).gold.translate(0, 2.25, 0));
  if (kind === 'spire') for (let k = 0; k < 7; k++) g.push(prep(new THREE.CylinderGeometry(0.34 - k * 0.04, 0.38 - k * 0.04, 0.06, 20)).translate(0, 1.0 + k * 0.17, 0));
  const o = merge(g); o.scale(s, s, s); return { gold: o };
}
/** A crescent that lies on its back, horns upward: R its radius, t its thickness, open: how far the horns are apart (radians, half). */
export function crescent(R, t, open = 0.6, kind = 'gold') { const p = [], r = [], n = 40; for (let i = 0; i <= n; i++) { const u = i / n, a = Math.PI / 2 + open + u * (TAU - 2 * open), k = Math.sin(u * Math.PI); p.push(V(Math.cos(a) * (R - t * 0.9 * k), Math.sin(a) * (R - t * 0.9 * k), 0)); r.push(Math.max(0.004, t * Math.max(k, 0) ** 0.85)); } const g = limb(p, r, 16); g.scale(1, 1, 0.42); return { [kind]: g }; }
/** A ring lying flat: the radius of the ring and of its tube. */
export const hoop = (R, r = 0.05, n = 96, m = 8) => prep(new THREE.TorusGeometry(R, r, m, n).rotateX(Math.PI / 2));
/** A flat ring on a floor. */
export const band = (r0, r1, n = 96) => prep(new THREE.RingGeometry(r0, r1, n, 1).rotateX(-Math.PI / 2));

// ------------------------------------------------------------------ arches and walls
/** The outline of an opening, from its left foot over the head to its right foot. */
export function archLine(w, h, kind = 'round') {
  const s = w / 2, p = [], arc = (cx, cy, r, a0, a1, n = 18) => { for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  if (kind === 'flat') p.push([-s, h], [s, h]);
  else if (kind === 'round') arc(0, h - s, s, Math.PI, 0, 28);
  else if (kind === 'moon') arc(0, h / 2, h / 2, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45 - TAU, 52);
  else if (kind === 'horseshoe') { const r = s * 1.13, c = h - r, d = Math.asin(clamp(Math.sqrt(r * r - s * s) / r)); arc(0, c, r, Math.PI + d, -d, 34); }
  else if (kind === 'pointed') { const r = w * 0.92, b = Math.acos((r - s) / r), y = h - r * Math.sin(b); arc(r - s, y, r, Math.PI, Math.PI - b, 14); arc(s - r, y, r, b, 0, 14); }
  else if (kind === 'keel') { const y = h - w * 0.86, a = bez([-s, y], [-s, y + w * 0.44], [-s * 0.30, y + w * 0.52], [0, h]), b = bez([0, h], [s * 0.30, y + w * 0.52], [s, y + w * 0.44], [s, y]); for (let i = 0; i <= 16; i++) p.push(a(i / 16)); for (let i = 1; i <= 16; i++) p.push(b(i / 16)); }
  else if (kind === 'foil') { const n = 7, c = h - s; for (let k = 0; k < n; k++) { const a = Math.PI * (1 - (k + 0.5) / n), r = s * Math.sin(Math.PI / 2 / n) * 1.12, R = s * Math.cos(Math.PI / 2 / n) * 0.98; arc(Math.cos(a) * R, c + Math.sin(a) * R, r, a + 1.62, a - 1.62, 8); } }
  else for (let i = 0; i <= 28; i++) { const x = lerp(-s, s, i / 28); p.push([x, h * (1 - (Math.abs(x) / s) ** 2.4 * 0.62)]); }      // 'bow': a hanging chain turned over
  return kind === 'moon' ? p : [[-s, 0], ...p, [s, 0]];
}
/** A wall in the plane z = 0, w wide and h high, with openings { x, w, h, kind, y }.  top: a list of [x, y] for its upper edge, from right to left. */
export function wall({ w, h, t = 0.5, holes = [], rim = 0.05, kind = 'stone', top = null, trim = 'gold' }) {
  const s = new THREE.Shape(), part = { [kind]: [] }, gold = part[trim] ||= [], doors = holes.filter(o => !(o.y > 0) && o.kind !== 'moon').sort((a, b) => a.x - b.x); let u = [[-w / 2, 0]];
  for (const d of doors) u.push(...archLine(d.w, d.h, d.kind).map(p => [p[0] + (d.x || 0), p[1]]));
  u.push([w / 2, 0]); u = u.concat(top || [[w / 2, h], [-w / 2, h]]); s.setFromPoints(u.map(p => new THREE.Vector2(p[0], p[1])));
  for (const o of holes) {
    const l = archLine(o.w, o.h, o.kind).map(p => [p[0] + (o.x || 0), p[1] + (o.y || 0)]); if (!doors.includes(o)) s.holes.push(new THREE.Path(l.map(p => new THREE.Vector2(p[0], p[1])).reverse()));
    if (rim) { const q = l.filter((p, i) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.02); for (const z of [-1, 1]) gold.push(limb(q.map(p => V(p[0], p[1], z * t / 2)), rim, 5)); }
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -t / 2); part[kind].push(flat(g)); return tidy(part);
}
/** A wall that goes round: n flat pieces at radius R (measured to the middle of a piece), each with the same openings; skip(k) leaves one out. */
export function ringWall(R, n, o, skip = () => false, turn = 0) {
  const w = 2 * R * Math.tan(Math.PI / n), one = wall({ ...o, w: w + 0.02 }), out = {};
  for (let k = 0; k < n; k++) { if (skip(k)) continue; const a = turn + k / n * TAU; for (const [m, g] of Object.entries(one)) { const c = g.clone(); c.rotateY(-a + Math.PI / 2); c.translate(Math.cos(a) * R, 0, Math.sin(a) * R); (out[m] ||= []).push(c); } }
  return tidy(out);
}

// ------------------------------------------------------------------ posts
/** kind: 'papyrus' | 'moor' | 'pot' (India) | 'reed' (a slim round post) | 'stem' (grown) */
export function post(kind, h, r = 0.4, { skin = 'pearl', head = 'gold', segs = 24 } = {}) {
  const p = {}, on = (k, ...g) => (p[k] ||= []).push(...g), S = (k, f, o) => on(k, spin(f, { segs, nv: 10, ...o }));
  if (kind === 'papyrus') {
    S(skin, chain(bez([r * 1.5, 0], [r * 1.5, 0.12], [r * 1.45, 0.24], [r, 0.26]), bez([r * 0.86, 0.26], [r * 1.12, h * 0.10], [r * 1.02, h * 0.3], [r * 0.78, h * 0.76])), { nv: 18, lobes: 8, depth: 0.10, segs: 48 });
    for (let k = 0; k < 4; k++) on('gold', hoop(r * 0.80, r * 0.07, 24, 6).translate(0, h * 0.70 + k * r * 0.17, 0));
    S(head, bez([r * 0.78, h * 0.76], [r * 0.86, h * 0.86], [r * 1.15, h * 0.925], [r * 1.95, h * 0.95]), { lobes: 16, depth: 0.05, segs: 64 }); S('gold', bez([r * 1.95, h * 0.95], [r * 1.98, h * 0.955], [r * 1.2, h * 0.96], [r * 0.7, h * 0.96]), { segs: 48, nv: 3 }); on(skin, box(r * 1.5, h * 0.04, r * 1.5).translate(0, h * 0.96, 0));
  } else if (kind === 'moor') {
    on(skin, box(r * 3.0, r * 0.7, r * 3.0), box(r * 3.6, r, r * 3.6).translate(0, h - r, 0)); S(skin, v => [r * (1.04 - 0.10 * v), r * 0.7 + v * (h - r * 4.2)], { nv: 2, lobes: 14, depth: 0.09, segs: 84 }); for (const y of [r * 0.95, h - r * 3.7]) on('gold', hoop(r * 1.06, r * 0.16, 24, 6).translate(0, y, 0));
    S(head, bez([r * 0.9, h - r * 3.5], [r * 0.95, h - r * 2.6], [r * 1.9, h - r * 2.3], [r * 1.85, h - r]), { lobes: 8, depth: 0.16, segs: 48 });
  } else if (kind === 'pot') {
    on(skin, box(r * 3, r * 1.1, r * 3)); S(skin, chain(bez([r * 0.9, r * 1.1], [r * 1.9, r * 1.4], [r * 1.8, r * 2.6], [r * 0.95, r * 2.9]), v => [r * 0.92, lerp(r * 2.9, h * 0.62, v)], bez([r * 0.92, h * 0.62], [r * 1.25, h * 0.65], [r * 1.25, h * 0.72], [r * 0.85, h * 0.75]), bez([r * 0.85, h * 0.75], [r * 1.9, h * 0.78], [r * 1.7, h * 0.87], [r, h * 0.90])), { nv: 40, lobes: 16, depth: 0.07, segs: 64 });
    for (const y of [r * 2.95, h * 0.62, h * 0.755]) on('gold', hoop(r * 0.98, r * 0.11, 28, 6).translate(0, y, 0));
    on(head, box(r * 2.6, h * 0.04, r * 2.6).translate(0, h * 0.90, 0)); on(skin, box(r * 5.2, h * 0.03, r * 1.7).translate(0, h * 0.94, 0), box(r * 1.7, h * 0.03, r * 5.2).translate(0, h * 0.94, 0), box(r * 3.2, h * 0.03, r * 3.2).translate(0, h * 0.97, 0));
  } else if (kind === 'stem') { S(skin, bez([r * 2.2, 0], [r * 0.7, h * 0.25], [r * 0.9, h * 0.7], [r * 2.6, h]), { nv: 18, lobes: 7, depth: 0.16, segs: 42 }); on('gold', hoop(r, r * 0.06, 28, 6).translate(0, h * 0.42, 0)); }
  else { S(skin, v => [r, v * h], { nv: 1 }); for (const y of [0.05, h - 0.16]) on('gold', prep(cyl(r * 1.16, r * 1.16, 0.12, segs)).translate(0, y, 0)); }
  return tidy(p);
}

// ------------------------------------------------------------------ great bodies
/** A block that leans inward: w0 x d0 at the foot, w1 x d1 at the top. */
export function taper(w0, d0, w1, d1, h) { const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) > 0; p.setXYZ(i, p.getX(i) * (k ? w1 : w0), k ? h : 0, p.getZ(i) * (k ? d1 : d0)); } return flat(g); }
const frame = (w, d, r) => merge([[-w, d, w, d], [-w, -d, w, -d], [-w, -d, -w, d], [w, -d, w, d]].map(([a, b, c, e]) => limb([V(a / 2, 0, b / 2), V(c / 2, 0, e / 2)], r, 8)));
/** The hollow moulding that crowns an Egyptian wall: out: how far it leans out. */
export function cornice(w, d, out = 0.85, h = 1.38, kind = 'stone') { const s = [], e = x => out * (1 - Math.cos(x * Math.PI / 2)), n = 6; for (let k = 0; k < n; k++) s.push(taper(w + 2 * e(k / n), d + 2 * e(k / n), w + 2 * e((k + 1) / n), d + 2 * e((k + 1) / n), h / n).translate(0, 0.12 * out + k * h / n, 0)); s.push(box(w + 2 * out, h * 0.16, d + 2 * out).translate(0, 0.12 * out + h, 0)); return tidy({ [kind]: s, gold: [frame(w, d, 0.2 * out).translate(0, 0.05, 0)] }); }
/** The leaning tower beside an Egyptian gate, with the round rod along its edges and the hollow cornice. */
export function pylon(w, h, d, { lean = 0.08, kind = 'stone' } = {}) {
  const w1 = w - 2 * lean * h, d1 = d - 1.3 * lean * h, s = [taper(w, d, w1, d1, h)], c = cornice(w1, d1, 0.85, 1.38, kind); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.push(limb([V(i * w / 2, 0, j * d / 2), V(i * w1 / 2, h, j * d1 / 2)], 0.16, 8));
  s.push(c[kind].translate(0, h, 0)); return { ...tidy({ [kind]: s, gold: [c.gold.translate(0, h, 0)] }), w1, d1 };
}
/** An Indian spire: a stepped square that draws in as it climbs, in courses, with a ribbed stone and a gold jar on top. */
export function spire(w, h, { kind = 'white', rows = 26, trim = 'gold', disc = kind } = {}) {
  const q = [[1, 0], [1, 0.40], [0.90, 0.40], [0.90, 0.64], [0.78, 0.64], [0.78, 0.78], [0.64, 0.78], [0.64, 0.90], [0.40, 0.90], [0.40, 1]], o = []; for (let k = 0; k < 4; k++) for (const [x, y] of q) { const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k]; o.push([(x * c - y * s) * w / 2, (x * s + y * c) * w / 2]); }
  const H = h * 0.86, grow = t => 1 - 0.78 * t ** 2.1 - 0.02 * t, lv = [], pos = [], n = o.length; for (let j = 0; j < rows; j++) { const a = j / rows, b = (j + 1) / rows, m = lerp(a, b, 0.72); lv.push([a * H, grow(a)], [m * H, grow(m)], [m * H, grow(b) * 0.955], [b * H, grow(b) * 0.955]); }
  for (let j = 0; j < lv.length - 1; j++) { const [y0, s0] = lv[j], [y1, s1] = lv[j + 1]; for (let i = 0; i < n; i++) { const A = o[i], B = o[(i + 1) % n], a = [A[0] * s0, y0, A[1] * s0], b = [B[0] * s0, y0, B[1] * s0], c = [B[0] * s1, y1, B[1] * s1], d = [A[0] * s1, y1, A[1] * s1]; pos.push(...a, ...c, ...b, ...a, ...d, ...c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const r = w / 2 * 0.24, top = spin(bez([r * 0.7, 0], [r * 2.1, 0.05 * r], [r * 2.1, r * 0.95], [r * 0.5, r]), { segs: 72, nv: 10, lobes: 22, depth: 0.12 }).translate(0, H - 0.05, 0), f = finial(Math.min(2.4, w * 0.13 + 0.12)).gold.translate(0, H + r * 0.9, 0), p = { [kind]: [flat(g)] };
  (p[disc] ||= []).push(top); (p[trim] ||= []).push(f); return tidy(p);
}
/** A roof with four sloping sides that hang a little and lift at the corners.  w x d at the eaves; ridge: its length along x. */
export function hipRoof(w, d, h, { ridge = Math.max(0.2, w - d), lift = 0.8, tile = 0.34, skin = 'night', under = 'wood', from = 0 } = {}) {
  const mb = new MeshBuilder(), ub = new MeshBuilder(), gold = [], Y = v => h * (0.42 * v + 0.58 * v ** 2.1);
  const side = (u, v, k) => { const e = [[w / 2 * u, d / 2], [w / 2, -d / 2 * u], [-w / 2 * u, -d / 2], [-w / 2, d / 2 * u]][k], t = [ridge / 2 * u, ridge / 2, -ridge / 2 * u, -ridge / 2][k]; return V(lerp(e[0], t, v), Y(v) + lift * Math.abs(u) ** 5 * (1 - v) ** 2.5, lerp(e[1], 0, v)); };
  for (let k = 0; k < 4; k++) {
    const nu = Math.round((k % 2 ? d : w) / tile) * 2, P = (u, v) => side(u * 2 - 1, lerp(from, 1, v), k), nn = (u, v) => { const e = 0.01, n = V().crossVectors(P(clamp(u + e), v).sub(P(clamp(u - e), v)), P(u, clamp(v + e)).sub(P(u, clamp(v - e)))); if (n.y < 0) n.negate(); return n.lengthSq() < 1e-12 ? n.set(0, 1, 0) : n.normalize(); };
    mb.grid(nu, 10, (u, v) => { const n = nn(u, v), i = Math.round(u * nu), t = V(k % 2 ? 0 : 1, 0, k % 2 ? 1 : 0), m = n.clone().addScaledVector(t, (i % 2 ? 0.45 : -0.45) * ((i >> 1) % 2 ? 1 : -1)); return { p: P(u, v).addScaledVector(n, i % 2 ? 0.075 : 0), n: m.normalize(), occ: 0 }; });
    ub.grid(12, 4, (u, v) => ({ p: P(u, v).addScaledVector(nn(u, v), -0.20), n: nn(u, v).negate(), occ: 0.15 }));
    const e = [], c = []; for (let i = 0; i <= 20; i++) e.push(P(i / 20, 0).add(V(0, -0.09, 0))); for (let i = 0; i <= 12; i++) c.push(P(1, i / 12).add(V(0, 0.10, 0))); gold.push(limb(e, 0.10, 6), limb(c, 0.09, 6));
  }
  gold.push(limb([V(-ridge / 2 - 0.1, h + 0.12, 0), V(ridge / 2 + 0.1, h + 0.12, 0)], 0.13, 8)); return tidy({ [skin]: [fixWinding(mb.build())], [under]: [fixWinding(ub.build())], gold });
}
/** A round table of stone: radius, height, with a moulded edge.  sides: 0 round, or 4, 8, 12 for a corner table. */
export function terrace(R, h, { sides = 0, kind = 'stone', lip = 0.12 } = {}) {
  const f = chain(bez([R + lip, 0], [R + lip, h * 0.25], [R + lip, h * 0.28], [R, h * 0.34]), v => [R, h * lerp(0.34, 0.78, v)], bez([R, h * 0.78], [R + lip * 0.6, h * 0.8], [R + lip, h * 0.9], [R + lip, h])), n = sides || 112, t0 = sides ? Math.PI / sides : 0, g = spin(f, { segs: n, nv: 12, a0: t0, a1: TAU + t0 });
  return { [kind]: merge([sides ? flat(g) : g, prep(new THREE.CircleGeometry(R + lip, n, t0).rotateX(-Math.PI / 2)).translate(0, h, 0)]) };
}
/** The little house round a chapel, with a roof in the manner of its temple: half | naos | cube | keel | bell | spire | cap | hut */
export function shrine(size, style = 'half', { roof = 'pearl', stone = 'stone' } = {}) {
  const s = apseShell(size), hw = size.w / 2 + 0.45, hv = size.h - size.w / 2, z = -Math.max(0.6, size.d - size.w / 2), out = {}, on = (k, g) => (out[k] ||= []).push(g), add = (p, y, zz = z) => { for (const [k, g] of Object.entries(p)) if (g?.isBufferGeometry) on(k, g.translate(0, y, zz)); };
  if (style === 'naos' || style === 'cube') { const w = size.w + 1.4, d = size.d + size.w * 0.55, y = size.h + 0.5; add(wall({ w, h: y, t: 0.16, holes: [{ x: 0, w: size.w, h: size.h, kind: 'round' }], rim: 0.045, kind: stone }), 0, 0.10); for (const k of [-1, 1]) on(stone, box(0.5, y, d).translate(k * (w / 2 - 0.25), 0, -d / 2)); on(stone, box(w, y, 0.4).translate(0, 0, -d - 0.02)); on(stone, box(w, 0.2, d).translate(0, y - 0.1, -d / 2)); if (style === 'naos') add(cornice(w, d, 0.42, 0.7, stone), y, -d / 2); else { on(roof, box(w + 0.7, 0.28, d + 0.7).translate(0, y + 0.06, -d / 2)); on('gold', box(w + 0.74, 0.05, d + 0.74).translate(0, y + 0.02, -d / 2)); } return tidy(out); }
  on(stone, s.stone); if (style === 'half') { on(roof, s.roof); on('gold', s.gold); return tidy(out); } on(stone, s.roof);
  if (style === 'keel') add(dome(hw * 0.74, hw * 1.32, { kind: 'keel', ribs: 8, skin: roof, segs: 40, nv: 18, thin: 0.03, star: 'moon' }), hv + hw * 0.66);
  if (style === 'bell') { on(stone, spin(v => [hw * 1.04, v * 0.4], { segs: 32, nv: 1 }).translate(0, hv + hw * 0.34, z)); add(dome(hw, hw * 1.25, { kind: 'bell', skin: roof, segs: 40, nv: 16, star: 'spire' }), hv + hw * 0.5); }
  if (style === 'spire') add(spire(hw * 1.9, hw * 4.6, { kind: roof, rows: 14 }), hv + hw * 0.35);
  if (style === 'cap') { const y = hv + hw * 0.55; on(roof, spin(bez([hw * 1.9, 0], [hw * 1.95, hw * 0.75], [hw * 0.9, hw * 1.5], [0, hw * 1.55]), { segs: 44, nv: 16 }).translate(0, y, z)); on('gold', hoop(hw * 1.88, 0.05, 48, 6).translate(0, y, z)); on(stone, spin(bez([hw * 0.7, -0.5], [hw, -0.2], [hw * 1.7, 0], [hw * 1.9, 0.02]), { segs: 64, nv: 5, lobes: 40, depth: 0.05 }).translate(0, y, z)); }
  if (style === 'hut') add(hipRoof(hw * 3.1, hw * 3.1, hw * 1.3, { ridge: 0.3, lift: 0.4, skin: roof }), hv + hw * 0.72);
  return tidy(out);
}

// ------------------------------------------------------------------ growing things, light things
/** A great tree: { bark, leaves: matrices for tuft(), ends }.  wide: how far it spreads; droop: how its outer boughs hang. */
export function tree(seed, h, { wide = 0.75, fork = 0.30, thick = 0.055, levels = 4, droop = 0, tufts = 420, lean = 0, old = false, clumps = 0, leaf = [0.075, 0.055] } = {}) {
  const r = mulberry32(seed), bark = [], ends = [], R = h * thick;
  const grow = (p, dir, len, rad, lv) => {
    const pts = [p.clone()], rr = [rad * (old && lv === 1 ? 1.75 : 1)], n = 6, d = dir.clone(); for (let i = 1; i <= n; i++) { d.add(V((r() - 0.5) * 0.30, lv < 2 ? 0.05 : -droop * 0.16, (r() - 0.5) * 0.30)).normalize(); pts.push(pts[i - 1].clone().addScaledVector(d, len / n)); rr.push(rad * (1 - 0.42 * i / n) * (old && lv === 1 ? 1 + 0.55 * Math.exp(-(i - 1) * 1.1) : 1)); if (lv >= 2) ends.push(pts[i].clone()); }
    bark.push(old && !lv ? oldTrunk(pts, rad, { seed }) : limb(pts, rr, lv < 2 ? 10 : 6)); if (lv >= levels) return; const m = lv ? 3 : 5, a0 = r() * TAU;
    for (let k = 0; k < m; k++) { const a = a0 + k / m * TAU + (r() - 0.5) * 0.6, o = V(Math.cos(a) * wide, 0.62 - lv * 0.14 + 0.3 * r(), Math.sin(a) * wide).normalize(); grow(old && !lv ? pts[n].clone().lerp(pts[n - 1], 1.15) : pts[n - (k % 3 === 2 && lv ? 2 : 0)], d.clone().multiplyScalar(0.35).add(o).normalize(), len * (0.66 + 0.16 * r()), rr[n] * 0.72, lv + 1); }
  };
  if (!old) for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + r() * 0.5, c = Math.cos(a), s = Math.sin(a); bark.push(limb([V(c * R * 3.4, -0.1, s * R * 3.4), V(c * R * 1.6, R * 0.5, s * R * 1.6), V(c * R * 0.5, R * 2.8, s * R * 0.5)], [R * 0.16, R * 0.42, R * 0.5], 7)); }
  grow(V(0, -0.2, 0), V(lean, 1, 0).normalize(), h * fork + 0.2, R, 0);
  const leaves = [], j = 0.05 * h; const hearts = clumps ? spreadOut(ends, clumps) : null; if (hearts) for (let i = 0; i < tufts; i++) { const e = hearts[i % hearts.length], a = r() * TAU, b = Math.cbrt(r()), u = 2 * r() - 1, q = Math.sqrt(1 - u * u) * b, k = e.k * (0.50 + 0.14 * Math.sin(i % hearts.length * 2.4)), s = h * (leaf[0] + leaf[1] * r()); leaves.push(new THREE.Matrix4().compose(V(e.p.x + Math.cos(a) * q * k, e.p.y + 0.10 * k + u * b * k * 0.56, e.p.z + Math.sin(a) * q * k), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.1, r() * TAU, (r() - 0.5) * 1.1)), V(s, s, s))); } else for (let i = 0; i < tufts; i++) { const e = ends[Math.floor(r() * ends.length)], s = h * (0.075 + 0.055 * r()); leaves.push(new THREE.Matrix4().compose(e.clone().add(V((r() - 0.5) * j * 2, (r() - 0.3) * j, (r() - 0.5) * j * 2)), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.9, r() * TAU, (r() - 0.5) * 0.9)), V(s, s, s))); }
  return { bark: merge(bark), leaves, ends };
}
/** n places out of many, each as far from the others as can be: { p, k }, k: how large the cluster round it may be (from the way to its neighbour). */
export function spreadOut(list, n) {
  const out = [list.reduce((a, b) => (b.y > a.y ? b : a))], d = list.map(p => p.distanceTo(out[0])); while (out.length < Math.min(n, list.length)) { let m = 0; for (let i = 1; i < d.length; i++) if (d[i] > d[m]) m = i; if (d[m] < 1e-6) break; out.push(list[m]); for (let i = 0; i < d.length; i++) d[i] = Math.min(d[i], list[i].distanceTo(list[m])); }
  return out.map(p => ({ p, k: out.reduce((m, q) => (q === p ? m : Math.min(m, q.distanceTo(p))), 9) }));
}
/** A tuft of leaves: three crossed cards with a painted twig.  shape: 'heart' (fig), 'long' (willow, olive), 'round' */
export function tuft(shape = 'round', { color = '#7da05a', dark = '#3f5e30', light = '#cfe0a0', seed = 3 } = {}) {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), r = mulberry32(seed); g.translate(s / 2, s / 2);
  for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * s * 0.38, L = s * (shape === 'long' ? 0.11 : 0.085) * (0.75 + 0.5 * r()), k = shape === 'long' ? 0.22 : shape === 'heart' ? 0.85 : 0.6; g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(a + (r() - 0.5) * 1.6); g.fillStyle = r() < 0.4 ? dark : r() < 0.8 ? color : light; g.beginPath(); g.moveTo(-L * 0.6, 0); g.bezierCurveTo(-L * 0.4, -L * k, L * 0.3, -L * k * 0.8, L, 0); g.bezierCurveTo(L * 0.3, L * k * 0.8, -L * 0.4, L * k, -L * 0.6, 0); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.10 }); m.name = 'tuft';
  return { geo: mergeUv([0, 1, 2].map(k => { const p = new THREE.PlaneGeometry(2, 2); if (k === 2) p.rotateX(Math.PI / 2); p.rotateY(k * Math.PI / 2); return p; })), mat: m };
}
/** A spray of small narrow leaves on thin twigs, for a large tree one stands under: three crossed cards of 2 x 2 (scale them to about one metre), so that a leaf is as long as a finger and the
 *  sky shows between.  Far off, where the picture gets small, thin leaves would melt away: the finer the picture has to be drawn, the more of each leaf is kept. */
export function spray({ color = '#8a9c66', dark = '#56683f', light = '#c9cfa6', twig = '#7d6f58', seed = 3, size = 512, twigs = 9, leaves = 15, long = 0.062, broad = 0.115, rough = 0.62 } = {}) {
  const s = size, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), r = mulberry32(seed); g.lineCap = 'round';
  for (let j = 0; j < twigs; j++) { const a = j / twigs * TAU + r() * 0.5, d0 = 0.02 + 0.10 * r(), L = 0.30 + 0.12 * r(), bend = (r() - 0.5) * 1.1; let x = 0.5 + Math.cos(a) * d0, y = 0.5 + Math.sin(a) * d0, w = a; const P = [[x, y, w]]; for (let i = 0; i < 12; i++) { w += bend / 12; x += Math.cos(w) * L / 12; y += Math.sin(w) * L / 12; P.push([x, y, w]); }
    g.strokeStyle = twig; g.lineWidth = s * 0.0055; g.beginPath(); P.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](u * s, v * s)); g.stroke();
    for (let i = 0; i < leaves; i++) { const q = P[Math.min(12, 1 + Math.floor(i / leaves * 12))], e = i % 2 ? 1 : -1, l = s * long * (0.75 + 0.5 * r()), b = l * broad; g.save(); g.translate(q[0] * s, q[1] * s); g.rotate(q[2] + e * (0.55 + 0.35 * r())); g.fillStyle = r() < 0.34 ? dark : r() < 0.72 ? color : light; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.3, -b * 1.5, l * 0.7, -b * 1.3, l, 0); g.bezierCurveTo(l * 0.7, b * 1.3, l * 0.3, b * 1.5, 0, 0); g.fill(); g.restore(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.42, side: THREE.DoubleSide, roughness: rough }); m.name = 'spray';
  m.onBeforeCompile = o => { o.fragmentShader = o.fragmentShader.replace('#include <map_fragment>', `vec4 leafC = texture2D( map, vMapUv ); { vec2 px = vMapUv * vec2( textureSize( map, 0 ) ), dx = dFdx( px ), dy = dFdy( px ); float lod = 0.5 * log2( max( 1.0, max( dot( dx, dx ), dot( dy, dy ) ) ) ); leafC.rgb /= max( leafC.a, 0.04 ); leafC.a *= 1.0 + 0.55 * lod; } diffuseColor *= vec4( min( leafC.rgb, vec3( 1.0 ) ), min( leafC.a, 1.0 ) );`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.10;'); };
  return { geo: mergeUv([0, 1, 2].map(k => { const p = new THREE.PlaneGeometry(2, 2); if (k === 2) p.rotateX(Math.PI / 2); p.rotateY(k * Math.PI / 2 + 0.3); return p; })), mat: m };
}
/** The trunk of a very old tree along a line of points: fluted, turned a little about itself, spreading into its roots below and closed in a round head above.  R: how thick it is at the middle. */
export function oldTrunk(pts, R, { ribs = 7, turn = 1.5, spread = 1.7, rows = 44, cols = 84, seed = 5 } = {}) {
  const r = mulberry32(seed), ph = Array.from({ length: 4 }, () => r() * TAU), H = pts[pts.length - 1].y - pts[0].y, line = new THREE.CatmullRomCurve3(pts), P = [], I = []; for (let j = 0; j <= rows; j++) { const v = (j / rows) ** 1.25, c = line.getPoint(Math.min(1, v)), y = v * H, foot = Math.exp(-y / 0.85), head = v > 0.72 ? Math.sqrt(Math.max(0, 1 - ((v - 0.72) / 0.28) ** 2)) : 1, thick = R * (1 - 0.30 * Math.sin(Math.min(1, v * 1.35) * Math.PI * 0.5) + 0.16 * v);
    for (let k = 0; k <= cols; k++) { const a = k / cols * TAU, w = a + turn * v, rib = 0.5 + 0.5 * Math.sin(ribs * w + ph[0] + 0.8 * Math.sin(2 * w + ph[1])), fine = Math.sin(17 * w + ph[2] + 3 * v), big = Math.sin(3 * w + ph[3]), rr = thick * (0.84 + 0.20 * rib ** 1.4 + 0.07 * big + 0.020 * fine) * head + R * spread * foot * (0.22 + 0.78 * rib ** 2.2); P.push(c.x + Math.cos(a) * rr, c.y, c.z + Math.sin(a) * rr); } }
  const w = cols + 1; for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) { const a = j * w + k; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); { const n = g.attributes.normal; for (let j = 0; j <= rows; j++) { const a = j * w, b = a + cols, m = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); if (j === rows) for (let k = 0; k <= cols; k++) n.setXYZ(a + k, 0, 1, 0); else for (const q of [a, b]) n.setXYZ(q, m.x, m.y, m.z); } } return prep(g);
}
/** Several plain geometries in one, with their picture coordinates kept; up: the light comes from above on all of them. */
export function mergeUv(list, up = true) {
  const pos = [], uv = [], nor = [], ix = []; let b = 0;
  for (const g of list) { const p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(u.getX(i), u.getY(i)); const d = up ? V(p.getX(i) * 0.5, 0.9 + p.getY(i) * 0.4, p.getZ(i) * 0.5).normalize() : V(n.getX(i), n.getY(i), n.getZ(i)); nor.push(d.x, d.y, d.z); } for (let i = 0; i < g.index.count; i++) ix.push(g.index.getX(i) + b); b += p.count; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setIndex(ix); return o;
}
/** A lotus of about one metre: open 0 (bud) .. 1 (wide). */
export function lotus(open = 0.7, { kind = 'rose', heart = 'gold', n = 8, rows = 3 } = {}) {
  const l = []; for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) {
    const a = (k + j * 0.5) / n * TAU, tilt = lerp(0.10, lerp(1.25, 0.45, j / Math.max(1, rows - 1)), open), L = 0.5 * (1 - 0.13 * j), mb = new MeshBuilder();
    mb.grid(4, 6, (u, v) => { const x = u * 2 - 1, w = 0.17 * Math.max(0, Math.sin(Math.PI * (0.10 + 0.90 * v))) ** 0.8 * (1 - 0.12 * j), y = v * L, cup = 0.10 * x * x + 0.16 * v * v * (1 - open * 0.4); return { p: V(0.05 + Math.sin(tilt) * y - cup * Math.cos(tilt), Math.cos(tilt) * y + cup * Math.sin(tilt), x * w), n: V(-Math.cos(tilt), Math.sin(tilt), x * 0.5).normalize(), occ: 0 }; }); const g = mb.build(); g.rotateY(-a); l.push(g);
  }
  const c = prep(new THREE.SphereGeometry(0.085, 12, 8)); c.scale(1, 0.7, 1); c.translate(0, 0.09, 0); return { [kind]: merge(l), [heart]: c };
}
/** Gold stars on the inner side of a vault: f as given to spin(). -> matrices for a star of one metre */
export function starsOn(f, n, seed = 7, { from = 0.05, to = 0.93, size = 0.16 } = {}) {
  const r = mulberry32(seed), l = []; for (let i = 0; i < n; i++) { const v = lerp(from, to, r()), a = r() * TAU, [x, y] = f(v), [x2, y2] = f(Math.min(1, v + 0.01)), t = V(Math.cos(a) * (x2 - x), y2 - y, Math.sin(a) * (x2 - x)).normalize(), s = V(-Math.sin(a), 0, Math.cos(a)), nn = V().crossVectors(t, s).normalize(); if (nn.x * Math.cos(a) + nn.z * Math.sin(a) + nn.y > 0) nn.negate(); const k = size * (0.4 + r() ** 3), m = new THREE.Matrix4().makeBasis(s, V().crossVectors(nn, s), nn); m.scale(V(k, k, k)); m.setPosition(Math.cos(a) * x + nn.x * 0.03, y + nn.y * 0.03, Math.sin(a) * x + nn.z * 0.03); l.push(m); }
  return l;
}
export function star(points = 8, inner = 0.42) { const s = new THREE.Shape(); for (let i = 0; i < points * 2; i++) { const a = i / points * Math.PI, r = i % 2 ? inner : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return prep(new THREE.ShapeGeometry(s)); }
/** A bowl of light on a foot, as they stand along a way. */
export function bowlLamp(h = 1.1, { kind = 'pearl', flame = 'glow' } = {}) { return tidy({ [kind]: [spin(chain(bez([0.26, 0], [0.26, 0.05], [0.10, 0.08], [0.07, 0.16]), v => [0.07, lerp(0.16, h * 0.8, v)], bez([0.07, h * 0.8], [0.10, h * 0.86], [0.30, h * 0.88], [0.34, h])), { segs: 24, nv: 21 })], gold: [hoop(0.34, 0.025, 28, 6).translate(0, h, 0)], [flame]: [spin(bez([0, h - 0.10], [0.24, h - 0.08], [0.16, h + 0.16], [0, h + 0.40]), { segs: 14, nv: 8 })] }); }
export { at, box, clamp, cyl, lerp, limb, many, merge, mesh, mulberry32, prep, smooth, THREE, V, TAU };
