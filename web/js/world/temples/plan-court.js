// THE BUILDING "court": a long court open to the sky, a walk of columns round it, chapels behind the walk, a half dome at its end, and a front that is nothing but
// columns, so that one sees from the road right through to the altar.  Low and wide: what rises over its roofs is the thing the card puts in the middle.
// Made for Plato; any teacher, walker or gardener could live in it under another sky.
import { THREE, V, at, many, mesh, columns, box, cyl, place, prep, merge, lathe, Profile, MeshBuilder, fixWinding, goldWords, goldPlate, mulberry32, TAU } from './lib.js';
import { placePart } from '../place.js';
import { blocker } from '../../core/sight.js';
import { sparks } from '../places/common.js';
import { stillWater, sheetMirror } from '../places/terraces-lib.js';
import { starGeometry } from '../places/mystics-tools.js';
import { setAltar, setPersona, setChapel, setGate } from './keep.js';
import { answer, ray, sunward, throughRoof } from './light.js';

export const M = { FL: 1.2, PITCH: 4.7, IX: 10, IZ: 14.1, WALL: 14.4, OUT: 19.4, FRONT: 18.2, NORTH: -18.3, R: 6.6, COL: 5.4, ENT: 1.3, W: 3.3, H: 4.9, D: 4.2, pool: [2.7, 7.0, 11.2] };

export function raise(T) {
  const { S, K, FX, q, building: B, card } = T, { FL, PITCH, IX, IZ, WALL, OUT, FRONT, NORTH, R, COL, ENT } = M, TOP = FL + COL + ENT, stone = [], floor = [], gold = [], lapis = [], under = [];
  const bx = (list, w, h, d, x, y, z, o) => list.push(place(box(w, h, d, o), [x, y, z]));
  const flat = (x0, x1, z0, z1, y = FL) => { const g = prep(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2)); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); floor.push(g); };
  const [p0, p1, pz] = M.pool;

  // ---- the ground it stands on: floor, steps, two long pools
  flat(-p0, p0, -IZ, IZ); for (const s of [-1, 1]) { const a = s < 0 ? -WALL : p1, b = s < 0 ? -p1 : WALL; flat(a, b, -IZ, IZ); flat(s < 0 ? -p1 : p0, s < 0 ? -p0 : p1, pz, IZ); flat(s < 0 ? -p1 : p0, s < 0 ? -p0 : p1, -IZ, -pz); }
  flat(-WALL, WALL, IZ, FRONT + 0.9); flat(-WALL, WALL, NORTH, -IZ); { const g = prep(new THREE.CircleGeometry(R + 0.1, 48, 0, Math.PI).rotateX(-Math.PI / 2)); g.translate(0, FL, NORTH); floor.push(g); }
  for (const s of [-1, 1]) { bx(stone, OUT - WALL + 0.9, FL, 2 * IZ + 9.4, s * (OUT + WALL + 0.6) / 2, 0, 0.0, { occBottom: 0.4 }); }
  bx(stone, 2 * WALL, FL - 0.02, 3.2, 0, 0, FRONT - 0.7, { occBottom: 0.4 }); bx(stone, 2 * OUT + 1, FL, 5.2, 0, 0, NORTH - 2.6, { occBottom: 0.4 }); { const c = cyl(R + 1.4, R + 1.6, FL, 48); c.translate(0, -0.012, NORTH); stone.push(c); }
  // Rectangular steps are centred on their run, not anchored at the lowest tread.
  const landing = FRONT + 0.9, count = 5, run = 0.44, stepsEnd = landing + count * run;
  const steps = placePart(B, K.steps({ width: 2 * WALL - 1.6, count, rise: FL / count, run }), { z: (landing + stepsEnd) / 2 });
  T.grounds.push((x, z) => {
    if (z > landing) return z <= stepsEnd && Math.abs(x) <= WALL - 0.8 ? steps.ground(x, z) : undefined;
    if (z > NORTH - 0.2 && Math.abs(x) < WALL + 0.2) return FL;
    return Math.hypot(x, z - NORTH) < R + 0.2 ? FL : undefined;
  });
  const water = mesh(merge([-1, 1].map(s => { const g = prep(new THREE.PlaneGeometry(p1 - p0, 2 * pz).rotateX(-Math.PI / 2)); g.translate(s * (p0 + p1) / 2, FL - 0.10, 0); return g; })), stillWater(S, { color: 0x0c2440, ripple: 0.012, base: 0.42, scale: 0.16 }), { cast: false, name: 'pools' }); B.add(water);
  for (const s of [-1, 1]) { const x0 = s * p0, x1 = s * p1; for (const x of [x0, x1]) { bx(gold, 0.09, 0.05, 2 * pz + 0.09, x, FL - 0.03, 0); bx(lapis, 0.32, 0.20, 2 * pz, x + (x === x0 ? s : -s) * 0.13, FL - 0.24, 0); } for (const z of [-pz, pz]) { bx(gold, p1 - p0, 0.05, 0.09, (x0 + x1) / 2, FL - 0.03, z); bx(lapis, p1 - p0, 0.20, 0.32, (x0 + x1) / 2, FL - 0.24, z * 0.988); }
    for (const x of [x0, x1]) T.colliders.push({ type: 'seg', x1: x, z1: -pz, x2: x, z2: pz, t: 0.08 }); for (const z of [-pz, pz]) T.colliders.push({ type: 'seg', x1: x0, z1: z, x2: x1, z2: z, t: 0.08 }); }

  // ---- columns and what they carry
  const line = []; for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) line.push([s * IX, FL, k * PITCH]); for (const s of [-1, 1]) for (const z of [-IZ, IZ]) line.push([s * 5.4, FL, z]);
  const front = [2.35, 6.3, 10.25].flatMap(x => [[x, FL, FRONT], [-x, FL, FRONT]]); columns(T, [...line, ...front], { height: COL, diameter: 0.92, detail: q ? 1 : 0 });
  const ent = (len, x, z, ry) => placePart(B, K.entablature({ height: ENT, width: 1.04, length: len, detail: q ? 1 : 0 }), { x, z, y: FL + COL, rot: ry });
  for (const s of [-1, 1]) { ent(2 * IZ + 1.04, s * IX, 0, Math.PI / 2); ent(2 * IX, 0, s * IZ, 0); } ent(2 * WALL - 2.6, 0, FRONT, 0);
  bx(lapis, 2 * WALL - 3.2, 0.52, 0.04, 0, FL + COL + 0.44, FRONT + 0.54); if (card.building.motto) { const w = 10.4, p = goldPlate(T, goldWords(card.building.motto, 2048, 72, { size: 56, spread: 14 }), w, w * 72 / 2048, 1.6); p.position.set(0, FL + COL + 0.69, FRONT + 0.60); B.add(p); }
  // the roof of the walk: pearl above with a gold edge, lapis beneath
  const slab = (w, d, x, z) => { bx(stone, w, 0.34, d, x, TOP - 0.02, z); const g = prep(new THREE.PlaneGeometry(w - 0.5, d - 0.5).rotateX(Math.PI / 2)); g.translate(x, TOP - 0.05, z); under.push(g); };
  for (const s of [-1, 1]) { slab(OUT - IX + 1.3, 2 * IZ + 9.6, s * (OUT + IX + 0.3) / 2, 0); bx(gold, 0.07, 0.10, 2 * IZ - 0.9, s * (IX - 0.60), TOP + 0.30, 0); bx(gold, 0.07, 0.10, 2 * IZ + 9.7, s * (OUT + 0.82), TOP + 0.30, 0); } slab(2 * IX - 0.6, FRONT - IZ + 1.3, 0, (FRONT + IZ) / 2); slab(2 * IX - 0.6, IZ + NORTH * -1 - 2 * IZ + 1.0, 0, (-IZ + NORTH) / 2); bx(gold, 2 * OUT + 1.7, 0.10, 0.07, 0, TOP + 0.30, FRONT + 0.70); bx(gold, 2 * IX - 1.2, 0.10, 0.07, 0, TOP + 0.30, -IZ + 0.60); bx(gold, 2 * IX - 1.2, 0.10, 0.07, 0, TOP + 0.30, IZ - 0.60);

  // ---- the walls behind the walk, with a room for every chapel; where there is none yet, a wall to hang a dream on
  const bays = []; for (let k = 0; k < 6; k++) for (const s of [-1, 1]) bays.push({ x: s * WALL, z: (k - 2.5) * PITCH, y: FL, rot: -s * Math.PI / 2 });
  bays.sort((a, b) => Math.abs(a.z) - Math.abs(b.z) || a.x - b.x); const rooms = T.defs.filter(d => d.kind === 'room'), wallH = COL + ENT, size = { w: M.W, h: M.H, d: M.D };
  const wall = (b, full) => { const s = Math.sign(b.x); if (full) { bx(stone, 0.5, wallH, PITCH, b.x + s * 0.25, FL, b.z, { occBottom: 0.35 }); bx(lapis, 0.03, 2.9, 3.1, b.x - s * 0.02, FL + 1.35, b.z); for (const y of [1.28, 4.28]) bx(gold, 0.05, 0.06, 3.24, b.x - s * 0.025, FL + y, b.z); for (const z of [-1.6, 1.6]) bx(gold, 0.05, 3.06, 0.06, b.x - s * 0.025, FL + 1.28, b.z + z); return; }
    for (const e of [-1, 1]) {
      const z1 = b.z + e * M.W / 2, z2 = b.z + e * PITCH / 2;
      bx(stone, 0.5, wallH, Math.abs(z2 - z1), b.x + s * 0.25, FL, (z1 + z2) / 2, { occBottom: 0.35 });
      T.colliders.push({ type: 'seg', x1: b.x, z1, x2: b.x, z2, t: 0.12 });
    }
    bx(stone, 0.5, wallH - M.H, M.W, b.x + s * 0.25, FL + M.H, b.z); };
  bays.forEach((b, i) => { const d = rooms[i], n = [-Math.sign(b.x), 0, 0]; wall(b, !d); if (d) setChapel(T, d, b, size, { stand: 3.4 }); else { T.wallSlots.push({ kind: 'wall', pos: [b.x + n[0] * 0.06, FL + 2.8, b.z], normal: n, w: 2.6, h: 2.5 }); T.colliders.push({ type: 'seg', x1: b.x, z1: b.z - PITCH / 2, x2: b.x, z2: b.z + PITCH / 2, t: 0.12 }); } });
  for (const s of [-1, 1]) {
    // Join the last bay to the end walls. Behind these returns there is no walkable floor.
    for (const [z1, z2] of [[NORTH - 0.1, -IZ], [IZ, IZ + 0.4]]) {
      bx(stone, 0.5, wallH, z2 - z1, s * (WALL + 0.25), FL, (z1 + z2) / 2);
      T.colliders.push({ type: 'seg', x1: s * WALL, z1, x2: s * WALL, z2, t: 0.12 });
    }
    const d = T.defs[s < 0 ? 0 : 1], x = s * 10.5; setChapel(T, d, { x, z: NORTH, y: FL, rot: 0 }, size, { stand: 3.2 }); for (const [a, b] of [[R + 0.3, 10.5 - M.W / 2], [10.5 + M.W / 2, WALL]]) { bx(stone, b - a, wallH, 0.5, s * (a + b) / 2, FL, NORTH - 0.25, { occBottom: 0.35 }); T.colliders.push({ type: 'seg', x1: s * a, z1: NORTH - 0.1, x2: s * b, z2: NORTH - 0.1, t: 0.12 }); } bx(stone, M.W, wallH - M.H, 0.5, x, FL + M.H, NORTH - 0.25);
    bx(stone, 0.6, wallH, 2 * IZ + 9.0, s * (OUT + 0.3), FL, 0, { wea: 0.4 }); bx(stone, OUT - R - 0.6, wallH, 0.6, s * (OUT + R + 1.2) / 2, FL, NORTH - 4.6, { wea: 0.4 }); for (let k = 0; k < 8; k++) bx(stone, 0.22, wallH - 0.4, 0.9, s * (OUT + 0.68), FL, (k - 3.5) * PITCH, { occBottom: 0.3 });
    T.colliders.push({ type: 'seg', x1: s * (OUT + 0.3), z1: -IZ - 9, x2: s * (OUT + 0.3), z2: FRONT + 0.6, t: 0.5 }, { type: 'seg', x1: s * (R + 0.8), z1: NORTH - 4.6, x2: s * OUT, z2: NORTH - 4.6, t: 0.5 }); T.occluders.push(blocker({ type: 'seg', x1: s * (OUT + 0.3), z1: -IZ - 8, x2: s * (OUT + 0.3), z2: FRONT, t: 0.25 }, TOP), blocker({ type: 'seg', x1: s * R, z1: NORTH - 4.6, x2: s * OUT, z2: NORTH - 4.6, t: 0.25 }, TOP));
    // the two solid ends of the front, each with a panel of lapis cut with the persona's measure
    bx(stone, OUT - WALL + 1.2, wallH, FRONT + 0.9 - IZ - 0.35, s * (OUT + WALL + 0.0) / 2, FL, (FRONT + 0.9 + IZ + 0.35) / 2, { occBottom: 0.3, wea: 0.3 }); bx(lapis, 3.0, 4.3, 0.05, s * 16.9, FL + 1.0, FRONT + 0.92); for (const e of [-1, 1]) { bx(gold, 0.07, 4.44, 0.09, s * 16.9 + e * 1.54, FL + 0.93, FRONT + 0.93); bx(gold, 3.15, 0.07, 0.09, s * 16.9, FL + (e < 0 ? 0.93 : 5.30), FRONT + 0.93); }
    const fig = new THREE.TorusGeometry(1.1, 0.03, 6, 64); fig.translate(s * 16.9, FL + 3.15, FRONT + 0.96); gold.push(prep(fig)); for (let k = 0; k < (s < 0 ? 3 : 5); k++) { const n = s < 0 ? 3 : 5, a = k / n * TAU + Math.PI / 2, b = (k + (n === 5 ? 2 : 1)) / n * TAU + Math.PI / 2, A = V(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0), E = V(Math.cos(b) * 1.1, Math.sin(b) * 1.1, 0), L = A.distanceTo(E), g = box(L, 0.045, 0.045); g.rotateZ(Math.atan2(E.y - A.y, E.x - A.x)); g.translate(s * 16.9 + (A.x + E.x) / 2, FL + 3.13 + (A.y + E.y) / 2, FRONT + 0.96); gold.push(g); }
    T.colliders.push({ type: 'seg', x1: s * WALL, z1: IZ + 0.4, x2: s * WALL, z2: FRONT + 0.9, t: 0.15 }, { type: 'seg', x1: s * WALL, z1: FRONT + 0.8, x2: s * OUT, z2: FRONT + 0.8, t: 0.3 }); T.wallSlots.push({ kind: 'wall', pos: [s * (WALL - 0.66), FL + 2.7, (IZ + FRONT) / 2 + 0.4], normal: [-s, 0, 0], w: 2.6, h: 2.4 });
    const pl = placePart(B, K.plinth({ w: 0.9, h: 1.05 }), { x: s * 8.4, z: IZ - 1.6, y: FL }); T.colliders.push(...pl.colliders); T.plinthSlots.push(...pl.slots); const pm = placePart(B, K.plinth({ w: 0.9, h: 1.05 }), { x: s * 8.4, z: -IZ + 1.6, y: FL }); T.colliders.push(...pm.colliders); T.plinthSlots.push(...pm.slots);
    const br = placePart(B, K.brazier({ scale: 1.1, light: 0 }), { x: s * 12.2, z: stepsEnd + 1.0, y: 0 }); T.colliders.push(...br.colliders);
  }

  // ---- the half dome: a round wall, a bench along it, the night sky in lapis over it, and the disc of the Good
  { const p = new Profile(R, FL, 3); p.to(R, FL + 6.2, 0.05); stone.push(lathe(p.pts.slice().reverse(), 48, { a0: Math.PI, a1: TAU }).translate(0, 0, NORTH)); const o = new Profile(R + 1.0, FL, 3); o.to(R + 1.0, FL + 6.2).ovolo(0.3, 0.25).to(R + 1.3, FL + 6.8).to(R + 0.9, FL + 6.85); for (let k = 1; k <= 12; k++) { const a = k / 12 * Math.PI / 2 * 0.985; o.to((R + 0.9) * Math.cos(a), FL + 6.85 + (R + 0.9) * 0.92 * Math.sin(a)); } stone.push(lathe(o, 48, { a0: Math.PI, a1: TAU, wea: 0.3 }).translate(0, 0, NORTH));
    const b = new Profile(R - 0.02, FL + 0.46, 2); b.to(R - 0.75, FL + 0.46).to(R - 0.75, FL + 0.40).to(R - 0.68, FL).to(R - 0.67, FL); stone.push(lathe(b.pts, 48, { a0: Math.PI + 0.16, a1: TAU - 0.16 }).translate(0, 0, NORTH)); for (const y of [2.1, 6.05]) { const g = new Profile(R - 0.06, FL + y, 2); g.to(R - 0.06, FL + y + 0.09).to(R, FL + y + 0.09).to(R, FL + y).to(R - 0.06, FL + y); gold.push(lathe(g.pts.slice().reverse(), 48, { a0: Math.PI, a1: TAU }).translate(0, 0, NORTH)); }
    const mb = new MeshBuilder(); mb.grid(48, 18, (u, v) => { const a = Math.PI + u * Math.PI, h = v * Math.PI / 2, c = Math.cos(h); return { p: V(Math.cos(a) * R * c, FL + 6.2 + R * Math.sin(h) * 0.98, NORTH + Math.sin(a) * R * c), n: V(-Math.cos(a) * c, -Math.sin(h), -Math.sin(a) * c), occ: 0.12 * (1 - v) }; }); lapis.push(fixWinding(mb.build()));
    const r = mulberry32(11), st = [], n = 130; for (let i = 0; i < n; i++) { const a = Math.PI + 0.06 + r() * (Math.PI - 0.12), h = Math.asin(0.06 + 0.92 * r()), c = Math.cos(h), d = V(-Math.cos(a) * c, -Math.sin(h), -Math.sin(a) * c), s = 0.07 + 0.11 * r() ** 2; st.push(new THREE.Matrix4().compose(V(Math.cos(a) * R * c, FL + 6.2 + R * Math.sin(h) * 0.98, NORTH + Math.sin(a) * R * c).addScaledVector(d, 0.02), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(s, s, s))); } B.add(many(starGeometry(6, 0.4, 0.14), S.get('gold', { roughness: 0.3 }), st, { cast: false, receive: false }));
    const arch = new Profile(R + 0.02, 0, 3); arch.to(R + 0.02, -0.12).to(R + 0.2, -0.16).ovolo(0.06, 0.08).to(R + 0.55, -0.18).to(R + 0.62, -0.06).to(R + 0.62, 0.02); const ag = lathe(arch.pts, 64, { a0: 0, a1: Math.PI }); ag.rotateX(-Math.PI / 2); ag.translate(0, FL + 6.2, NORTH + 0.02); gold.push(ag);
    const front = new THREE.Shape(); front.moveTo(-R - 1.3, 0); front.lineTo(-R - 1.3, 0.9); front.absarc(0, 0.3, R + 1.25, Math.PI * 0.985, Math.PI * 0.015, true); front.lineTo(R + 1.3, 0); front.lineTo(R + 0.1, 0); front.absarc(0, 0, R + 0.1, 0, Math.PI, false); const fg = prep(new THREE.ExtrudeGeometry(front, { depth: 0.9, bevelEnabled: false, curveSegments: 40 })); fg.translate(0, FL + 6.2, NORTH - 0.95); stone.push(fg);
    for (const s of [-1, 1]) bx(stone, 0.95, 6.2, 0.9, s * (R + 0.55), FL, NORTH - 0.45); T.colliders.push({ type: 'ring', x: 0, z: NORTH, r: R + 0.5, t: 0.55, gaps: [[0.02, Math.PI - 0.02]] }); T.occluders.push({ type: 'ring', x: 0, z: NORTH, r: R + 0.5, t: 0.4, y0: 0, y1: FL + 6, gaps: [[0, Math.PI]] });
    const good = new THREE.Mesh(new THREE.CircleGeometry(1.35, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.08, 0.56), fog: false })); good.position.set(0, FL + 5.15, NORTH - R + 0.42); good.rotation.x = 0.14; B.add(good); const rg = new THREE.TorusGeometry(1.42, 0.07, 10, 72); rg.rotateX(0.14); rg.translate(0, FL + 5.15, NORTH - R + 0.42); gold.push(prep(rg)); for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, L = k % 2 ? 0.42 : 0.72, g = box(0.05, L, 0.03); g.translate(0, 1.6, 0); g.rotateZ(a); g.rotateX(0.14); g.translate(0, FL + 5.15, NORTH - R + 0.40); gold.push(g); }
    const gl = FX.glow({ color: 0xffc070, size: 6.4, intensity: 0.34 }); gl.position.set(0, FL + 5.15, NORTH - R + 0.75); T.kept.add(gl); }

  // ---- the kept things
  T.where = 'under the half dome'; setAltar(T, { at: [0, FL, NORTH - 0.7], stand: 6.2 }); setPersona(T, { at: [-3.95, FL, NORTH + 1.1], toward: [0.6, IZ] });
  const G = 58; setGate(T, { x: 0, z: G }); for (const d of T.card.doors) setGate(T, { x: -33, z: 20, rot: -Math.PI / 2 - 0.35, go: '#/' + d.to, id: d.to.replace(/\//g, '-'), title: d.title, sub: 'the way to a neighbour', w: 3.2, h: 4.4, r: 1.5, back: 5 });
  T.lots = [48, 132, 22, 158, -28, -152, -58, -122].map(a => { a = a * Math.PI / 180; return { pos: [Math.cos(a) * 43, Math.sin(a) * 43], r: 3.6, rot: Math.atan2(Math.cos(a), Math.sin(a)) }; });

  // ---- the low sun over the wall: one broad beam that leans as it does and ends where it lies on the floor before the altar (a second one before the door veiled the columns, and cost more than all the lamps)
  { const s = sunward(T); for (const [x, z, k] of [[2.6, -7.5, 0.125]]) { const h = (TOP + 5 - FL) / s.y; ray(T, { from: [x + s.x * h, TOP + 5, z + s.z * h], to: [x, FL, z], r0: 1.9, r1: 1.9, color: 0xffb870, strength: k, comb: 0.9, rays: 6, fadeTop: 0.5 }); } }

  // ---- lamps in the walk: bowls of gold on three threads
  const lamps = bays.map(b => [b.x - Math.sign(b.x) * 2.2, FL + 4.1, b.z]); { const bowl = lathe(new Profile(0.0, 0, 3).to(0.16, 0.02).ovolo(0.12, 0.10).to(0.28, 0.16).to(0.22, 0.13).to(0, 0.08), 20), rod = [0, 1, 2].map(k => { const g = cyl(0.008, 0.008, 1.95, 4); g.translate(0, 0.125, 0); g.rotateZ(0.0); g.translate(Math.cos(k * 2.1) * 0.24, 0, Math.sin(k * 2.1) * 0.24); return g; }); B.add(many(merge([bowl, ...rod]), S.get('gold', {}), lamps.map(l => at(l[0], l[1] - 0.2, l[2])), { cast: false })); T.kept.add(sparks(T.engine, lamps.map(l => ({ at: [l[0], l[1] + 0.02, l[2]], size: 0.62, k: 0.8 })), { halo: 0.3, heart: 0.12 })); }

  // ---- the two circles of the world's soul over the end of the court: the Same, whole; the Different, cut into seven, each with its wanderer
  const orbit = new THREE.Group(); orbit.position.set(0, FL + 12.7, -9.0); orbit.scale.setScalar(1.22); T.kept.add(orbit); const gm = S.get('gold', { roughness: 0.2 }), band = (r, w, t) => { const p = new Profile(r - t, -w / 2, 2); p.to(r, -w / 2).to(r, w / 2).to(r - t, w / 2).to(r - t, -w / 2); return lathe(p, 128); };
  const same = mesh(band(5.1, 0.62, 0.08), gm, { cast: false }), diff = new THREE.Group(), radii = [1.15, 1.7, 2.25, 2.8, 3.35, 3.9, 4.45], beads = []; same.rotation.set(0.0, 0, 0); { const pins = []; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, g = starGeometry(5, 0.4, 0.2); g.scale(0.13, 0.13, 0.13); g.rotateX(Math.PI / 2); g.translate(0, 0, 5.11); g.rotateY(a); pins.push(prep(g)); } same.add(mesh(merge(pins), S.get('lapis', {}), { cast: false })); }
  radii.forEach((r, k) => { const g = mesh(band(r, 0.11, 0.035), gm, { cast: false }); diff.add(g); const b = mesh(prep(new THREE.SphereGeometry([0.17, 0.12, 0.14, 0.25, 0.15, 0.21, 0.19][k], 24, 16)), k === 3 ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.2, 0.6) }) : S.get('shell', {}), { cast: false }); beads.push(b); diff.add(b); }); const a1 = new THREE.Group(), a2 = new THREE.Group(); a1.rotation.set(Math.PI / 2 - 0.42, 0, 0.28); a2.rotation.set(Math.PI / 2 + 0.46, 0, -0.24); a1.add(same); a2.add(diff); orbit.add(a1, a2); const heart = FX.glow({ color: 0xffc27a, size: 1.6, intensity: 0.3 }); beads[3].add(heart);
  T.updaters.push(t => { same.rotation.y = t * 0.05; radii.forEach((r, k) => { const a = -t * [0.42, 0.33, 0.27, 0.21, 0.14, 0.09, 0.06][k] + k * 2.3; beads[k].position.set(Math.cos(a) * r, 0, Math.sin(a) * r); }); }); T.movers = [orbit];
  T.label({ pos: [0, FL + 19.8, -9], text: 'The two circles of the soul of the world', sub: 'the Same goes round whole, the Different in seven', kind: 'hint', far: 30 });

  B.add(mesh(merge(stone), S.get('pearl', { ashlar: { course: 0.6, block: 1.5, joint: 0.004, strength: 0.5 }, vein: 0.5 }), { name: 'court-stone' }), mesh(merge(floor), S.get('pearlfloor', { slab: [1.6, 1.6], vein: 0.8 }), { cast: false, name: 'court-floor' }), mesh(merge(gold), S.get('gold', {}), { cast: false, name: 'court-gold' }), mesh(merge(lapis), S.get('lapis', {}), { cast: false, name: 'court-lapis' }), mesh(merge(under), S.get('lapis', { roughness: 0.4 }), { cast: false, name: 'court-ceiling' }));
  const mirror = sheetMirror(T.engine, water, FL - 0.10, { scale: q > 1 ? 0.5 : 0.33, hide: [], lights: 'dark' }); T.warm.push((c, s) => mirror.warm?.(c, s)); T.updaters.push((t, dt, cam) => { if (cam.position.z < 40) mirror.render(cam, T.scene); });
  return { spawn: { at: [0, G - 6.2], look: [0, 6.6, FRONT] }, arrival: { from: { pos: [-16, 13, G + 20], look: [0, 8, 0], fov: 52 }, secs: 3.4 }, envAt: [0, FL + 3.4, -4], light: { room: (x, z, e) => Math.abs(x) < WALL + e && z < FRONT + e && z > NORTH - R - e, top: 12, person: { k: 7.5, color: 0xffdcb0 }, in: { fogColor: 0x3a3050, fog: 0.0006, haze: 0.00004, env: 0.24, hemi: 0.08, rim: 0, key: 1.15 }, out: { hemi: 0.12, env: 0.26, key: 1.1, haze: 0.00010 }, shade: `abs( P.x ) < ${(WALL + 0.3).toFixed(2)} && P.z < ${(FRONT + 0.3).toFixed(2)} && P.z > ${(NORTH - R - 0.4).toFixed(2)} && P.y > ${(FL - 0.4).toFixed(2)} && P.y < ${(TOP - 0.02).toFixed(2)}`, sunlit: throughRoof(T, { x: [-IX, IX], z: [NORTH + 0.6, IZ], y: TOP }) }, clear: 46, foot: 28, bounds: 150, nogo: [{ x: 0, z: NORTH - 0.7, r: 2.3 }], steps: [[-12.1, -10.2]], stepsEnd, FL,
    lamps: { glsl: `float sX = P.x < 0.0 ? -1.0 : 1.0, kZ = clamp( floor( P.z / ${PITCH} ), -3.0, 2.0 ) + 0.5; float inW = step( abs( P.z ), ${(IZ + 1.2).toFixed(1)} );
      if ( abs( P.x ) > 8.0 && P.y < ${(TOP + 0.02).toFixed(2)} ) { lamp( vec3( sX * ${(WALL - 2.2).toFixed(1)}, ${(FL + 4.0).toFixed(1)}, kZ * ${PITCH} ), vec3( 1.0, 0.56, 0.24 ) * 3.4 * inW, 6.0 ); lamp( vec3( sX * ${(WALL + 1.9).toFixed(1)}, ${(FL + 3.3).toFixed(1)}, kZ * ${PITCH} ), vec3( 1.0, 0.62, 0.32 ) * 3.0 * inW, 4.6 ); }
      if ( P.z < ${(NORTH + 4).toFixed(1)} ) { lamp( vec3( 0.0, ${(FL + 4.9).toFixed(1)}, ${(NORTH - R + 2.0).toFixed(1)} ), vec3( 1.0, 0.66, 0.30 ) * 5.5, 13.0 ); lamp( vec3( sX * 10.5, ${(FL + 3.3).toFixed(1)}, ${(NORTH - 1.9).toFixed(1)} ), vec3( 1.0, 0.62, 0.32 ) * 3.0, 4.6 ); }
      ${answer({ at: [3.0, FL - 1.6, -4.0], k: 5.0, fall: 1.5, color: 0xffcfa0, only: `abs( P.x ) < ${(WALL + 0.3).toFixed(2)} && P.z < ${(FRONT + 0.3).toFixed(2)} && P.y < ${(TOP + 6).toFixed(2)}` })}` } };
}
