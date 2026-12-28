// LAYING OUT A TEMPLE: what every plan does in the same way.  Steps from the road, chapels on the places a plan offers, the floor that shines, the gates, and one
// way to set down a thing that can be touched.  A plan says where; the rules (which chapel goes where, what stops a visitor) are here.
import { THREE, V, TAU, clamp, cyl, box, place, prep, mesh, merge } from './lib.js';
import { placePart } from '../place.js';
import { blocker } from '../../core/sight.js';
import { createMirror } from '../places/common.js';
import { setChapel, setGate } from './keep.js';
import { column } from './light.js';
import { shrine } from './parts.js';

const EYE = 1.65;
/** Steps from the road (y = 0) up to a floor at FL whose edge lies at z = edge.  on(x, z): is that point on the floor?  -> z where the steps end */
export function climb(T, { edge, FL, w = 5.2, run = 0.42, on, stone }) {
  const n = Math.max(1, Math.round(FL / 0.22)), end = edge + n * run - 0.1; placePart(T.building, T.K.steps({ width: w, count: n, rise: FL / n, run, ...(stone ? { stone } : {}) }), { z: end });
  T.grounds.push((x, z) => (on(x, z) ? FL : z > 0 && z < end && Math.abs(x) < w / 2 ? FL * clamp(Math.ceil((end - z) / run), 0, n) / n : undefined)); return end;
}
/** Places on a ring, looking at its middle, from the right hand of the door (+Z) round to the left.  skip: how many beside the door stay free on each side. */
export function round(R, n, { skip = 0, y = 0, x0 = 0, z0 = 0 } = {}) { const l = []; for (let k = 1 + skip; k < n - skip; k++) { const a = Math.PI / 2 + k * TAU / n, c = Math.cos(a), s = Math.sin(a); l.push({ x: x0 + c * R, z: z0 + s * R, y, rot: Math.atan2(-c, -s), a }); } return l; }
/** Which chapel goes where: the Reliquary on the first place, the Quarry on the last, the rooms spread evenly between.  -> Map(place number -> chapel).  Pure. */
export function share(n, defs) {
  const take = new Map(), rooms = defs.filter(d => d.kind === 'room'), mid = n - 2; if (defs.length > n) throw new Error('this building has ' + n + ' places, and the temple has ' + defs.length + ' chapels');
  take.set(0, defs.find(d => d.kind === 'reliquary')); take.set(n - 1, defs.find(d => d.kind === 'quarry')); rooms.forEach((d, i) => take.set(1 + Math.min(mid - 1, Math.floor((i + 0.5) * mid / rooms.length)), d)); return take;
}
/** Set the chapels down.  spots: [{ x, y, z, rot }] (the mouth, looking out along +Z of its own frame); free(spot, k) is called for each place that stays empty.
 *  o: { size, style, roof, stone, stand, labelY, base: metres of footing below the floor, y: the floor they stand on } */
export function chapels(T, H, spots, { size = { w: 3.2, h: 5.2, d: 4.0 }, style = 'half', roof = 'pearl', stone = 'stone', stand = 3.4, labelY, base = 0, y = 0, free = null } = {}) {
  spots = spots.map(p => ({ ...p, y: p.y || y })); const take = share(spots.length, T.defs), shape = shrine(size, style, { roof, stone }), foot = cyl(size.w / 2 + 1.0, size.w / 2 + 1.1, base || 1, 24);
  spots.forEach((p, k) => {
    const d = take.get(k), s = Math.sin(p.rot), c = Math.cos(p.rot), L = (x, z) => [p.x + x * c + z * s, p.z - x * s + z * c]; if (!d) { free?.(p, k); return; } d.spot = p;
    setChapel(T, d, p, size, { stand, labelY }); H.put(shape, p.x, p.y, p.z, p.rot); if (base) { const [x, z] = L(0, -size.d * 0.55); H.add(stone, foot, x, p.y - base - 0.02, z); }
    const hw = size.w / 2 + 0.3, seg = (a, b) => ({ type: 'seg', x1: a[0], z1: a[1], x2: b[0], z2: b[1], t: 0.3 }); T.colliders.push(seg(L(-hw, 0), L(-hw, -size.d)), seg(L(hw, 0), L(hw, -size.d)), seg(L(-hw, -size.d - 0.2), L(hw, -size.d - 0.2)));
    { const [x, z] = L(0, -size.d * 0.6); T.occluders.push(blocker({ type: 'circle', x, z, r: size.w * 0.42 }, p.y + size.h * 0.9)); }
  });
  return take;
}
/** A floor of lapis glass (round: R, or rect: [w, d]) that shows what stands on it; on a slow machine it is only polished.  hide: what is not to be seen in it. */
export function glassFloor(T, { R = 0, rect = null, FL, x = 0, z = 0, color = 0x101c4e, hide = [], near = 36, scale = 0.7, kind = 'lapisfloor', foot = 0x2a1c10 }) {
  const on = T.q > 0, g = prep((rect ? new THREE.PlaneGeometry(rect[0], rect[1]) : new THREE.CircleGeometry(R, 96)).rotateX(-Math.PI / 2)), m = mesh(g, T.S.get(kind, { color, roughness: 0.09, mirror: on, scale }), { cast: false, name: 'temple-floor' }); m.position.set(x, FL, z); m.updateMatrix(); T.building.add(m); if (!on) return m;
  // The mirror cuts off all that lies below the floor, and in the last fingers of floor before a wall one would then see under the wall into the bright sky.  A dark brim round the floor, which only the eye below can see, closes that.
  if (foot !== null) { const b = rect ? (() => { const s = new THREE.Shape(), w = rect[0] / 2, d = rect[1] / 2, e = 8; s.moveTo(-w - e, -d - e); s.lineTo(w + e, -d - e); s.lineTo(w + e, d + e); s.lineTo(-w - e, d + e); const h = new THREE.Path(); h.moveTo(-w, -d); h.lineTo(-w, d); h.lineTo(w, d); h.lineTo(w, -d); s.holes.push(h); return new THREE.ShapeGeometry(s); })() : new THREE.RingGeometry(R - 0.02, R + 8, 96, 1);
    const o = mesh(prep(b.rotateX(Math.PI / 2)), new THREE.MeshBasicMaterial({ color: foot }), { cast: false, receive: false, name: 'mirror-brim' }); o.position.set(x, FL + 0.006, z); T.building.add(o); }
  const only = T.mirrorOnly = [T.building, T.kept, T.st.sky.object], mirror = T.mirror = createMirror(T.engine, T.S, { y: FL + 0.002, scale: T.q > 1 ? 0.5 : 0.33, hide: [m, ...hide], lights: 'dark', only });
  T.warm.push((c, s) => mirror.warm(c, s)); T.updaters.push((t, dt, cam) => { if (cam.position.y > FL + 0.5 && Math.hypot(cam.position.x - x, cam.position.z - z) < near) mirror.render(cam, T.scene); else T.S.uniforms.uMirrorOn.value = 0; }); return m;
}
/** The gate home and the doors to the neighbours the card names. */
export function gates(T, { at = [[27, 20], [-27, 20], [27, -16]] } = {}) {
  setGate(T, { x: 0, z: 56 }); T.card.doors.forEach((d, i) => { const [x, z] = at[i], s = Math.sign(x); setGate(T, { x, z, y: T.doorY || 0, rot: s * (Math.PI / 2 - 0.4), go: '#/' + d.to, id: d.to.replace(/\//g, '-'), title: d.title, sub: 'the way to a neighbour', w: 3.4, h: 5, r: 1.5, back: 5.2 }); });
  T.lots = [38, 142, 12, 168, -28, -152, -60, -120].map(a => { a = a * Math.PI / 180; return { pos: [Math.cos(a) * 41, Math.sin(a) * 41], r: 3.6, rot: Math.atan2(Math.cos(a), Math.sin(a)) }; });
}
/** A place where a picture somebody dreamed may hang: a slab with a lapis face, w x h, in the frame of `p`. */
export function slab(T, H, p, { w = 2.6, h = 3.4, face = 'lapis', stone = 'stone' } = {}) {
  (T.panels ||= []).push([p.x + Math.sin(p.rot) * 1.1, p.y + h * 0.86, p.z + Math.cos(p.rot) * 1.1]);
  const s = Math.sin(p.rot), c = Math.cos(p.rot); H.add(stone, box(w, h, 0.34), p.x, p.y, p.z, p.rot); H.add(stone, box(w + 0.3, 0.24, 0.56), p.x, p.y + h, p.z, p.rot); H.add(face, box(w - 0.28, h - 0.5, 0.03).translate(0, 0.3, 0.18), p.x, p.y, p.z, p.rot);
  T.wallSlots.push({ kind: 'wall', pos: [p.x + s * 0.21, p.y + h * 0.54, p.z + c * 0.21], normal: [s, 0, c], w: w - 0.6, h: Math.min(2.5, h - 1) }); T.colliders.push({ type: 'seg', x1: p.x - c * w / 2, z1: p.z + s * w / 2, x2: p.x + c * w / 2, z2: p.z - s * w / 2, t: 0.24 });
}
/** Two plinths where a dreamed thing may stand. */
export function plinths(T, list, { h = 1.05, w = 0.9 } = {}) { for (const [x, y, z] of list) { const p = placePart(T.building, T.K.plinth({ w, h }), { x, z, y }); T.colliders.push(...p.colliders); T.plinthSlots.push(...p.slots); } }
/** A thing one can touch, with its way there: hit box, place on the map, words above it, an address of its own.
 *  o: { id, title, sub, at: [x, y, z] (its foot), size: [w, h, d], focus: { pos, look, fov }, card(tools), note, say: height of the words, far, solid: radius } -> its interact */
export function thing(T, { id, title, sub = '', at: [x, y, z], size = [1.6, 1.8, 1.6], focus, card = null, note = '', say = size[1] + 0.35, far = 15, solid = 0, kind = 'object', act = null, poi = true, label = true, route = true }) {
  const it = { kind, id, title, sub, focus, data: { note, ...(card ? { card } : {}) }, ...(act ? { act } : {}) }; T.touch(it, { w: size[0], h: size[1], d: size[2], pos: [x, y + size[1] / 2, z] });
  if (poi) T.pois.push({ id, title, kind: kind === 'place' ? 'place' : 'object', pos: [x, z], focus }); if (label) it.tag = T.label({ pos: [x, y + say, z], text: title, sub, kind: 'plaque', far }); if (solid) T.colliders.push({ type: 'circle', x, z, r: solid }); if (route) T.routes[id] = () => T.ctx.nav.focus(focus, it); return it;
}
/** From where one looks at a thing: `d` metres off, on the side of (towards) the point given. */
export const seen = (T, [x, y, z], from, d = 2.4, up = EYE, lookUp = 1, fov = 52) => { const l = Math.hypot(from[0] - x, from[1] - z) || 1; return { pos: [x + (from[0] - x) / l * d, y + up, z + (from[1] - z) / l * d], look: [x, y + lookUp, z], fov }; };
/** The same view, but so that the thing stands to the right of the card that opens on the left; on a narrow window, where the card lies below, nothing changes.  m: metres. */
export const aside = (f, m = 0.5) => { if (typeof innerWidth !== 'undefined' && innerWidth < 900) return f; const dx = f.look[0] - f.pos[0], dz = f.look[2] - f.pos[2], l = Math.hypot(dx, dz) || 1, x = dz / l * m, z = -dx / l * m; return { ...f, pos: [f.pos[0] + x, f.pos[1], f.pos[2] + z], look: [f.look[0] + x, f.look[1], f.look[2] + z] }; };
/** A sentence that has its full stop, so that the next one can follow it on a card.  Pure. */
export const stop = t => { const s = String(t ?? '').trim(); return !s || /[.!?…:][”’"')\]]?$/.test(s) ? s : s + '.'; };
/** A button that has nothing to do just now is not there. */
export const shown = (b, yes) => { b.style.display = yes ? '' : 'none'; b.disabled = !yes; };
/** A line (or a page: rows > 1) to write on, on a card: the keys that move a visitor stay in it.  enter(text) is called for the Enter key. */
export function field(h, { hint = '', label = hint, most = 200, rows = 1, value = '', enter = null } = {}) {
  const e = h(rows > 1 ? 'textarea' : 'input', { ...(rows > 1 ? { rows: String(rows) } : { type: 'text' }), placeholder: hint, 'aria-label': label, maxlength: String(most) }); e.value = value; e.style.cssText = 'width:100%;box-sizing:border-box;padding:10px 12px;margin:4px 0 8px;font:inherit;color:inherit;background:rgba(10,16,40,.45);border:1px solid rgba(231,201,122,.45);border-radius:10px;resize:none';
  for (const k of ['keydown', 'keyup', 'keypress', 'pointerdown']) e.addEventListener(k, ev => { ev.stopPropagation(); if (k === 'keydown' && ev.key === 'Enter' && !ev.shiftKey && enter) { ev.preventDefault(); enter(e.value.trim()); } }); return e;
}
/** Words that carry a thought, the longest first: small words are left out.  Pure. */
const SMALL = new Set('about above after again against almost also although always among another anybody anything because been before being below between both cannot could does doing done down during each either enough even ever every everybody everything from further have having here hers herself himself into itself just least less like made make makes many might more most much must myself neither never nobody nothing often once only other others ought ours over perhaps rather same shall should since some somebody something such than that their theirs them themselves then there these they thing things this those though through thus together under until upon very want wants were what whatever when where whether which while whole whom whose will with within without would your yours yourself'.split(' '));
export const weighty = text => [...new Set(String(text || '').toLowerCase().match(/[\p{L}]{4,}/gu) || [])].filter(w => !SMALL.has(w)).sort((a, b) => b.length - a.length);
/** How many weighty words two sayings share (a word counts when its first five letters agree).  Pure. */
export const shared = (a, b) => { const B = weighty(b).map(w => w.slice(0, 5)); return weighty(a).filter(w => B.includes(w.slice(0, 5))).length; };
/** Ask the house for something now and again: ask() -> what it said or null; told(answer) is called when it said something. */
export function askAgain(T, ask, told, every = 30) { let next = every, gone = false; T.disposers.push(() => { gone = true; }); T.updaters.push(t => { if (t <= next || T.ctx.shot || document.hidden) return; next = t + every; Promise.resolve(ask()).then(a => { if (!gone && a) told(a); }).catch(() => {}); }); }
const UNITS = [[86400, 'day'], [3600, 'hour'], [60, 'minute']];
/** How long ago, in words.  secs: since then. */
export const ago = secs => { if (!Number.isFinite(secs)) return 'nobody knows when'; for (const [n, w] of UNITS) { const k = Math.floor(secs / n); if (k >= 1) return k + ' ' + w + (k > 1 ? 's' : '') + ' ago'; } return 'just now'; };

/** Silk that hangs and stirs: shape(u, v) -> [x, y, z], u across, v down; loose: how much it moves.  One shader for all of them; colours by the piece. */
const silks = new WeakMap();
export function silk(T, shape, { color = 0xf4efe6, nu = 12, nv = 24, loose = 0.10, parent = T.kept, sheer = 1 } = {}) {
  let m = silks.get(T)?.get(sheer); if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0, sheen: 1, sheenRoughness: 0.35, sheenColor: 0xfff0d8, side: THREE.DoubleSide, transparent: sheer < 1, opacity: sheer, depthWrite: sheer === 1 }); m.name = 'silk'; const time = T.S.uniforms.uTime;
    m.onBeforeCompile = sh => { sh.uniforms.uSilkT = time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLoose; uniform float uSilkT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float w = aLoose.x; vec3 q = position; transformed += normal * w * ( sin( q.y * 1.9 + q.x * 1.3 + uSilkT * 0.9 + aLoose.y ) * 0.6 + sin( q.y * 0.8 - q.z * 1.7 + uSilkT * 0.53 + aLoose.y * 2.0 ) * 0.4 ); }'); };
    if (!silks.has(T)) silks.set(T, new Map()); silks.get(T).set(sheer, m);
  }
  const pos = [], col = [], lo = [], ix = [], c = new THREE.Color(color), ph = (T.silkN = (T.silkN || 0) + 1) * 1.7; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = shape(u, v); pos.push(p[0], p[1], p[2]); const k = p[3] ?? 1; col.push(c.r * k, c.g * k, c.b * k); lo.push(loose * (p[4] ?? v), ph); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; ix.push(a, d, b, b, d, e); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aLoose', new THREE.Float32BufferAttribute(lo, 2)); g.setIndex(ix); g.computeVertexNormals();
  const o = new THREE.Mesh(g, m); o.name = 'silk'; o.receiveShadow = true; parent.add(o); return o;
}
export { place, merge, V };
/** A bowl of fire that also lights what stands round it: its light hangs a little above the flame, and `off` metres before it towards `to` (away from the wall behind). */
export function fire(T, H, lamp, x, y, z, { h = 1.0, off = 0.7, to = [0, 0] } = {}) { H.put(lamp, x, y, z); const dx = to[0] - x, dz = to[1] - z, l = Math.hypot(dx, dz) || 1; (T.flames ||= []).push([x + dx / l * off, y + h + 0.75, z + dz / l * off]); }
/** The shaft of gold that falls on the altar, with the glow at its head.  -> [beam, glow] (what the floor's mirror is to leave out) */
export function shaft(T, { y, height, radius = 1.9, top = radius * 0.8, strength = 0.34, glow = 7, k = 0.30, color = T.light } = {}) {
  const beam = column(T.st, { radius, top, height, color, strength }); beam.position.y = y; T.kept.add(beam); if (!glow) return [beam];
  const sun = T.FX.glow({ color: 0xffd9a0, size: glow, intensity: k }); sun.position.set(0, y + height - 0.4, 0); T.kept.add(sun); return [beam, sun];
}
/** Lamps that need no light of their own in the engine: one in every bay of a ring of n (the nearest shines), and any others: more: [x, y, z, r, g, b, reach].  between: { r, y, k, reach }: the small ones that stand between the bays. */
export function lampsRound({ n, r, y, below, k = 2.4, reach = 4.6, color = [1, 0.68, 0.40], more = [], between = null }) {
  const f = x => { const s = (+x).toFixed(3); return s; }, st = TAU / n, v = (...a) => `vec3( ${a.map(f).join(', ')} )`;
  return { glsl: `float aP = atan( P.z, P.x ), kP = floor( ( aP - 1.5707963 ) / ${st.toFixed(6)} + 0.5 ) * ${st.toFixed(6)} + 1.5707963; if ( P.y < ${f(below)} ) lamp( vec3( cos( kP ) * ${f(r)}, ${f(y)}, sin( kP ) * ${f(r)} ), ${v(...color.map(c => c * k))}, ${f(reach)} );\n` + (between ? `if ( P.y < ${f(between.below ?? below)} ) { float kQ = floor( ( aP - 1.5707963 ) / ${st.toFixed(6)} ) * ${st.toFixed(6)} + ${(Math.PI / 2 + st / 2).toFixed(6)}; lamp( vec3( cos( kQ ) * ${f(between.r)}, ${f(between.y)}, sin( kQ ) * ${f(between.r)} ), ${v(...color.map(c => c * between.k))}, ${f(between.reach)} ); }\n` : '') + more.map(m => `lamp( ${v(m[0], m[1], m[2])}, ${v(m[3], m[4], m[5])}, ${f(m[6])} );`).join('\n') };
}

/** What a round hall puts in the way of the eye (core/sight.js), and of the feet: its ring wall with n openings, and the vault over it.
 *  R, t, y0, y1: the wall; hole: { w, top }: each opening's width and the height of its head; skip(k): a bay without wall; solid: stops a walker too, between the openings
 *  dome: { r, h, y, oculus }: a vault (its outer skin) */
export function hides(T, { R, n = 16, t = 0.4, y0 = 0, y1, hole = null, skip = () => false, turn = Math.PI / 2, dome = null, solid = false }) {
  if (R) { const gaps = [], walk = [], bay = Math.PI / n; for (let k = 0; k < n; k++) { const a = turn + k * 2 * bay; if (skip(k)) { gaps.push([a - bay, a + bay]); walk.push([a - bay, a + bay]); } else if (hole) { const h = Math.asin(Math.min(1, hole.w / 2 / R)); gaps.push([a - h, a + h, hole.top]); walk.push([a - h, a + h]); } }
    T.occluders.push({ type: 'ring', x: 0, z: 0, r: R, t, y0, y1, gaps }); if (solid) T.colliders.push({ type: 'ring', x: 0, z: 0, r: R, t, gaps: walk }); }
  if (dome) T.occluders.push({ type: 'dome', x: 0, z: 0, oculus: 0, ...dome });
}
