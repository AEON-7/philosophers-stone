// THE WORKSHOP behind the bronze door: a bright marble nave under a vault of copper and open sky, two aisles with benches and shelves, and in
// the middle the great stand, over which the piece in hand turns, enlarged.  Metres, north is -z, the same numbers as in the hall of coils.
// The light is constant: nothing here ever changes it by itself.  What is made (docs/WORKSHOP.md) is shown by things.js and shelves.js.
import { NIGHT_LOOK, THREE, createWalk, createMason, pour, sparks, lampLight, ownEnvironment, stillShadows } from '../common.js';
import { columnGeometry } from '../../../core/kit-column.js';
import { stage, mesh, instanced, starGeometry } from '../mystics-tools.js';
import { duskSky } from '../tesla-air.js';
import * as P from '../tesla-parts.js';
import { plateau } from './plateau.js';
import { doorLight, arch } from './doorway.js';
import { createThings } from './things.js';
import { createShelves } from './shelves.js';
import { createPrinter } from './printer.js';
const { V, box, cyl, merge, place, lathe, Profile, MeshBuilder, TAU } = P;

export const LIGHT = {                                                                                // every strength and colour of the room's light in one table
  sky: { zenith: 0x060a24, mid: 0x18225a, low: 0x36449a, glow: 0x6a5aa8, fog: 0x141a3c, starLow: -0.02, starHigh: 0.26, galaxy: 0.9, cloud: 0.5 },
  moon: { color: 0xc8d0ff, k: 2.1, el: 62, az: 128 }, hemi: { sky: 0xa8b0e4, ground: 0x8a6c58, k: 0.78 }, env: 0.9,
  bench: { color: 0xffdcb0, k: 9 }, aisle: { color: 0xffc898, k: 19 }, sconce: { color: 0xffc088, k: 3.6 }, stand: { color: 0xffe4c4, k: 36 }, shelf: { color: 0xffe8cc, k: 0.95 },
};
const X = 13, N = -104, S = -68, AX = 6, SPRING = 5.6, RISE = 4.2, WALL = 5.4, CEIL = 5.0, BENCH = { x: 9.6, w: 1.5, l: 3.6, h: 0.96 }, STAND = { x: 0, z: -86 };
const COLS = [-71, -77, -83, -89, -95, -101], BAYS = [-74, -80, -86, -92, -98];
const at = (x, y, z, a = 0) => new THREE.Matrix4().makeRotationY(a).setPosition(x, y, z);
const vault = (th, z, r = 1) => V(AX * r * Math.cos(th), SPRING + RISE * r * Math.sin(th), z);

export async function works(engine, { q, ctx, printing }) {
  const h = LIGHT, st = stage(engine, { colors: { zenith: 0x050818, mid: 0x141c48, horizon: 0x2c3570, fog: 0x141a3c }, sunEl: h.moon.el, sunAz: h.moon.az, key: h.moon.k, keyColor: h.moon.color, rim: 0.35, rimColor: 0x8fa0ff, moon: [-0.2, 0.5, 1],
    hemi: h.hemi.k, hemiSky: h.hemi.sky, hemiGround: h.hemi.ground, env: 0.6, fog: [0.0012, 0], fogColor: 0x141a3c, haze: 0, lobe: 0, shadow: { half: 22, near: 1, far: 90, at: [0, 0, -86], bias: 0.03 } });
  const { scene, L, F } = st, put = (...o) => scene.add(...o), walk = createWalk(), occluders = []; st.sky.object.visible = false;
  const sky = duskSky(engine, st.S.core, { ...h.sky, sun: [0.1, 0.02, -1], sunColor: 0x9a8cff, sunK: 0, galaxyNormal: [0.75, 0.25, -0.60] }); sky.object.renderOrder = 6; put(sky.object); scene.environment = sky.env;

  // ------------------------------------------------------------------ stones and metals
  const wallMat = L.get('pearl', { color: 0xd9d2d6, roughness: 0.40, ashlar: { course: 0.675, block: 1.6, joint: 0.003 } }), marble = L.get('pearl', { color: 0xe6e0e4, roughness: 0.26 }), gold = L.get('gold'), ink = L.get('ink', { roughness: 0.16 }), lapis = L.get('lapis', { roughness: 0.3, scale: 2.4 });
  const metal = (tag, color, rough, k) => P.dressed(L.get('gold', { color, roughness: rough }), 'works-' + tag, `metalnessFactor = ${k.toFixed(2)};`), copper = metal('copper', 0xb8734e, 0.40, 0.6), bronze = metal('bronze', 0x7c5a44, 0.42, 0.5);
  const heap = { wall: [], marble: [], ink: [], lapis: [], gold: new MeshBuilder(), goldG: [], copper: new MeshBuilder(), bronze: [] }, block = (l, w, y, d, p, ry = 0) => { const g = box(w, y, d); place(g, p, ry); l.push(g); return g; };
  const m = createMason({ parent: scene, walk, occluders, mat: wallMat }), Z = () => V(0, 0, 1), Y = () => V(0, 1, 0);

  // ------------------------------------------------------------------ the floor: pale and polished; brass lines run from the great stand to every bench
  { const poles = [[0, STAND.z, 48], ...[-80, -92].flatMap(z => [-1, 1].map(s => [s * BENCH.x, z, -8])), ...[-1, 1].map(s => [s * 9.6, -101, -8])];
    const mat = P.dressed(L.get('pearlfloor', { color: 0xd8d2d8, roughness: 0.16, slab: [2.0, 2.0] }), 'works-floor', P.fieldLines(poles, 0.035));
    const f = mesh(P.prep(new THREE.PlaneGeometry(2 * X, S - N).rotateX(-Math.PI / 2).translate(0, 0, (S + N) / 2)), mat, { cast: false, name: 'floor' }); f.renderOrder = 3; put(f); walk.floor({ rect: [-X, N, X, S] }, 0, { name: 'workshop' }); }

  // ------------------------------------------------------------------ walls: two long ones, and two ends that rise into the vault
  const rockets = { z: -98, w: 2.6, h: 4.2 };
  m.wall([X + 0.3, S], [X + 0.3, N], { h: WALL, t: 0.3 }); m.wall([-X - 0.3, N], [-X - 0.3, S], { h: WALL, t: 0.3 }); for (const s of [-1, 1]) occluders.push({ type: 'seg', x1: s * X, z1: S, x2: s * X, z2: N, t: 0.3, y0: 0, y1: WALL });
  const end = (z, holes) => { const sh = new THREE.Shape(); sh.moveTo(-X - 0.6, -0.4); sh.lineTo(X + 0.6, -0.4); sh.lineTo(X + 0.6, WALL); sh.lineTo(AX + 0.75, WALL); for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI, p = vault(t, 0, 1.075); sh.lineTo(p.x, p.y); } sh.lineTo(-X - 0.6, WALL); sh.closePath();
    for (const [x, y, w, hh] of holes) sh.holes.push(arch(new THREE.Path(), x, y, w, hh)); const g = P.prep(new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false, curveSegments: 40 })).translate(0, 0, z); heap.wall.push(g); };
  const DOOR = [0, -0.001, 5.4, 8.8], NORTH = [[0, 0.55, 9.0, 8.45], [-9.6, 0.75, 4.2, 3.9], [9.6, 0.75, 4.2, 3.9]];
  end(S, [DOOR]); end(N - 0.6, NORTH);
  for (const [a, b] of [[-X - 0.6, -2.7], [2.7, X + 0.6]]) { walk.wall([a, S + 0.3], [b, S + 0.3], { t: 0.3, y1: WALL }); occluders.push({ type: 'seg', x1: a, z1: S + 0.3, x2: b, z2: S + 0.3, t: 0.3, y0: 0, y1: WALL }); }
  walk.wall([-X, N - 0.3], [X, N - 0.3], { t: 0.3, y1: WALL });
  // frames of gilt marble round every opening, and the bars of the great window: rays and rings, like the fan over the hall
  const frame = (x, y, w, hh, z, out) => { const r = w / 2, pts = [V(x - r, y, z)]; for (let i = 0; i <= 36; i++) { const a = Math.PI - i / 36 * Math.PI; pts.push(V(x + Math.cos(a) * r, y + hh - r + Math.sin(a) * r, z)); } pts.push(V(x + r, y, z)); const grow = (k, d) => pts.map(p => { const o = p.y > y + hh - r ? V(p.x - x, p.y - (y + hh - r), 0).normalize() : V(Math.sign(p.x - x), 0, 0); return p.clone().addScaledVector(o, k).add(V(0, 0, out * d)); });
    const mb = new MeshBuilder(); P.bar(mb, grow(0.16, 0.05), 0.34, 0.16, Z); heap.marble.push(P.done(mb)); P.bar(heap.gold, grow(0.0, 0.10), 0.05, 0.10, Z); P.bar(heap.gold, grow(0.34, 0.08), 0.03, 0.08, Z); };
  frame(...DOOR, S, -1); for (const n of NORTH) frame(...n, N, 1); for (const [x, y, w] of NORTH) { block(heap.marble, w + 0.9, 0.14, 0.95, [x, y - 0.14, N - 0.2]); }
  { const mb = heap.copper, z = N - 0.3, [x, y, w, hh] = NORTH[0], r = w / 2, c = V(x, y + hh - r, z), ray = (a, r0, r1, t) => P.bar(mb, [V(c.x + Math.cos(a) * r0, c.y + Math.sin(a) * r0, z), V(c.x + Math.cos(a) * r1, c.y + Math.sin(a) * r1, z)], t, t, Z), ring = (rr, t) => P.bar(mb, Array.from({ length: 41 }, (_, i) => V(c.x + Math.cos(i / 40 * Math.PI) * rr, c.y + Math.sin(i / 40 * Math.PI) * rr, z)), t, t * 1.2, Z);
    for (const rr of [1.1, 2.9]) ring(rr, 0.07); for (let i = 0; i <= 16; i++) ray(i / 16 * Math.PI, i % 2 ? 2.9 : 1.1, r, i % 4 ? 0.05 : 0.09); P.bar(mb, [V(x - r, c.y, z), V(x + r, c.y, z)], 0.12, 0.14, Y); for (const dx of [-2.9, 2.9]) P.bar(mb, [V(dx, y, z), V(dx, c.y, z)], 0.09, 0.12, Z);
    for (const s of NORTH.slice(1)) { const cy = s[1] + s[3] - 2.1; P.bar(mb, [V(s[0], s[1], z), V(s[0], s[1] + s[3], z)], 0.07, 0.09, Z); P.bar(mb, [V(s[0] - 2.1, cy, z), V(s[0] + 2.1, cy, z)], 0.07, 0.09, Y); P.bar(mb, Array.from({ length: 25 }, (_, i) => V(s[0] + Math.cos(i / 24 * Math.PI) * 1.0, cy + Math.sin(i / 24 * Math.PI) * 1.0, z)), 0.05, 0.07, Z); } }
  // a band of lapis between two lines of gold, all round the aisles
  { const y = 4.62, line = (a, b, n) => { const l = a.distanceTo(b), g = box(l, 0.26, 0.05), mid = a.clone().lerp(b, 0.5), ry = Math.atan2(n.x, n.z); place(g, [mid.x + n.x * 0.025, y, mid.z + n.z * 0.025], ry); heap.lapis.push(g); for (const d of [-0.02, 0.27]) P.bar(heap.gold, [a.clone().add(V(n.x * 0.04, y + d, n.z * 0.04)), b.clone().add(V(n.x * 0.04, y + d, n.z * 0.04))], 0.035, 0.07, () => n); };
    line(V(X, 0, S), V(X, 0, N), V(-1, 0, 0)); line(V(-X, 0, N), V(-X, 0, S), V(1, 0, 0)); for (const s of [-1, 1]) { line(V(s * X, 0, S), V(s * 3.1, 0, S), V(0, 0, -1)); line(V(s * X, 0, N), V(s * 11.95, 0, N), V(0, 0, 1)); line(V(s * 7.25, 0, N), V(s * 4.95, 0, N), V(0, 0, 1)); }
    for (const s of [-1, 1]) { block(heap.marble, 0.10, 0.32, S - N, [s * (X - 0.05), 0, (S + N) / 2]); } }

  // ------------------------------------------------------------------ columns, the beam they carry, and the ceilings of the aisles: lapis coffers, thin ribs of gold, a rosette in each
  { const g = columnGeometry({ height: CEIL, diameter: 0.6, order: 'corinthian', detail: q > 1 ? 2 : 1 }), l = COLS.flatMap(z => [at(-AX, 0, z), at(AX, 0, z)]); put(instanced(g.stone, marble, l), instanced(g.capital, gold, l)); for (const z of COLS) for (const s of [-1, 1]) walk.post({ x: s * AX, z, r: 0.46 }); }
  for (const s of [-1, 1]) {
    block(heap.marble, 0.78, 0.6, S - N, [s * AX, CEIL, (S + N) / 2]); block(heap.lapis, 0.80, 0.20, S - N - 0.02, [s * AX, CEIL + 0.22, (S + N) / 2]); for (const y of [CEIL + 0.18, CEIL + 0.45]) block(heap.goldG, 0.84, 0.035, S - N - 0.01, [s * AX, y, (S + N) / 2]);
    for (let i = 0; i < 90; i++) block(heap.goldG, 0.86, 0.06, 0.10, [s * AX, CEIL + 0.10, S - 0.2 - i * (S - N) / 90]);                                // dentils
    const x0 = AX + 0.39, x1 = X, w = x1 - x0, cx = s * (x0 + x1) / 2; block(heap.lapis, w, 0.12, S - N, [cx, CEIL + 0.22, (S + N) / 2]); block(heap.wall, w + 0.8, 0.10, S - N + 1.2, [s * ((x0 + x1) / 2 + 0.4), CEIL + 0.34, (S + N) / 2]);
    const nx = 4, nz = 24, dx = w / nx, dz = (S - N) / nz; for (let i = 0; i <= nx; i++) { const x = s * (x0 + i * dx); block(heap.marble, 0.14, 0.22, S - N, [x, CEIL, (S + N) / 2]); block(heap.goldG, 0.05, 0.02, S - N, [x, CEIL - 0.015, (S + N) / 2]); } for (let j = 0; j <= nz; j++) { const z = S - j * dz, big = j % 4 === 2; block(heap.marble, w, big ? 0.24 : 0.20, big ? 0.34 : 0.14, [cx, CEIL + (big ? -0.02 : 0.02), z]); block(heap.goldG, w, 0.02, 0.05, [cx, CEIL + (big ? -0.035 : 0.005), z]); }
    const star = starGeometry(8, 0.45, 0.06).rotateX(Math.PI), rose = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) rose.push(at(s * (x0 + (i + 0.5) * dx), CEIL + 0.215, S - (j + 0.5) * dz, 0).scale(V(0.24, 1, 0.24))); put(instanced(star, gold, rose, { cast: false }));
  }

  for (const s of [-1, 1]) for (const z of COLS) { const x = s * (X - 0.06); block(heap.marble, 0.16, 0.34, 0.74, [x, 0, z]); block(heap.marble, 0.12, 4.0, 0.58, [x, 0.34, z]); block(heap.marble, 0.18, 0.14, 0.72, [x, 4.42, z]); for (const y of [0.35, 4.24, 4.38]) block(heap.goldG, 0.15, 0.03, 0.64, [x, y, z]); for (const dz of [-0.17, 0, 0.17]) block(heap.goldG, 0.125, 3.2, 0.012, [x, 0.7, z + dz]); }      // pilasters answer the columns

  // ------------------------------------------------------------------ the vault: ribs of copper on every column, a fine net between them, and nothing before the sky
  { const mb = heap.copper, out = (i, p) => V(p.x / AX / AX, (p.y - SPRING) / RISE / RISE, 0).normalize(), nr = q ? 36 : 20; for (const z of [S - 0.15, ...COLS, N + 0.15]) { for (const [r, w, d] of [[1.03, 0.30, 0.14], [0.955, 0.20, 0.10]]) P.bar(mb, Array.from({ length: nr + 1 }, (_, i) => vault(i / nr * Math.PI, z, r)), w, d, out); if (q) for (let i = 0; i < nr / 2; i++) { const a = i / (nr / 2) * Math.PI, b = (i + 1) / (nr / 2) * Math.PI, c = (a + b) / 2; P.bar(mb, [vault(a, z, 0.955), vault(c, z, 1.03), vault(b, z, 0.955)], 0.05, 0.05, Z); } }
    for (let i = 1; i < 12; i++) { const a = vault(i / 12 * Math.PI, S, 1.02), b = a.clone().setZ(N); P.bar(mb, [a, b], i === 6 ? 0.16 : 0.07, i === 6 ? 0.16 : 0.10, () => out(0, a)); }
    const fine = new MeshBuilder(), n = q ? 22 : 12, step = 3, turn = 2; for (const s of [-1, 1]) for (let z = N - turn * 6; z <= S + turn * 6; z += step) { let run = []; const flush = () => { if (run.length > 1) P.bar(fine, run, 0.035, 0.07, out); run = []; }; for (let i = 0; i <= n; i++) { const p = vault(i / n * Math.PI, z + s * (i / n) * turn * 6, 1.045); if (p.z < N || p.z > S) flush(); else run.push(p); } flush(); } put(mesh(P.done(fine), bronze, { name: 'net', cast: false })); }

  // ------------------------------------------------------------------ the great stand
  { const { x, z } = STAND, p = new Profile(2.6, 0, 6); p.up(0.13).out(-0.05).up(0.02).out(-0.35).up(0.13).out(-0.05).up(0.02).to(1.22, 0.30).torus(0.10, 0.06).out(-0.08).up(0.02).cavetto(0.14, -0.14).up(0.34).cavetto(0.12, 0.16).torus(0.08, 0.05).to(1.12, 0.93); p.to(0, p.y); const top = p.y, drum = lathe(p, q ? 96 : 56); place(drum, [x, 0, z]); heap.marble.push(drum);
    block(heap.lapis, 0.001, 0.001, 0.001, [x, 0.1, z]); const disc = cyl(0.98, 0.98, 0.02, q ? 72 : 40); place(disc, [x, top, z]); heap.lapis.push(disc); const ringAt = (r, y, t) => P.tube(heap.gold, Array.from({ length: 72 }, (_, i) => V(x + Math.cos(i / 72 * TAU) * r, y, z + Math.sin(i / 72 * TAU) * r)), t, 6, true); ringAt(1.0, top + 0.015, 0.018); ringAt(0.72, top + 0.02, 0.008); ringAt(2.56, 0.135, 0.02); ringAt(2.16, 0.285, 0.018);
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, long = i % 18 === 0 ? 0.20 : i % 6 === 0 ? 0.13 : 0.07, t = i % 6 === 0 ? 0.012 : 0.006, c = V(x + Math.cos(a) * (0.97 - long / 2), top + 0.022, z + Math.sin(a) * (0.97 - long / 2)); P.bar(heap.gold, [c.clone().add(V(-Math.cos(a) * long / 2, 0, -Math.sin(a) * long / 2)), c.clone().add(V(Math.cos(a) * long / 2, 0, Math.sin(a) * long / 2))], t, 0.006, Y); }      // the dial: a stroke for every five degrees
    walk.floor({ disc: [x, z, 2.6] }, 0.15); walk.floor({ disc: [x, z, 2.2] }, 0.30); walk.post({ x, z, r: 1.42 }); STAND.top = top; }

  // ------------------------------------------------------------------ four benches (the fourth waits, empty, for putting things together), each with a lamp and a slate
  const bench = (x, z) => { const s = Math.sign(x), { w, l, h: hh } = BENCH, X0 = x - s * w / 2; block(heap.ink, w, 0.09, l, [x, hh - 0.09, z]); block(heap.marble, w - 0.16, 0.09, l - 0.16, [x, hh - 0.18, z]);
    for (const dz of [-1.35, 1.35]) { const f = new THREE.Shape(); f.moveTo(-0.62, 0); f.lineTo(0.62, 0); f.lineTo(0.62, 0.09); f.quadraticCurveTo(0.34, 0.16, 0.30, 0.40); f.quadraticCurveTo(0.34, 0.66, 0.62, 0.70); f.lineTo(0.62, 0.78); f.lineTo(-0.62, 0.78); f.lineTo(-0.62, 0.70); f.quadraticCurveTo(-0.34, 0.66, -0.30, 0.40); f.quadraticCurveTo(-0.34, 0.16, -0.62, 0.09); f.closePath(); heap.marble.push(P.prep(new THREE.ExtrudeGeometry(f, { depth: 0.26, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 8 })).translate(x, 0, z + dz - 0.13)); }
    // the brass edge with its scale: a stroke for every centimetre, longer at five and ten
    block(heap.goldG, 0.012, 0.05, l + 0.02, [X0 - s * 0.004, hh - 0.055, z]); for (let i = 0; i <= 340; i += q ? 1 : 5) { const long = i % 10 === 0 ? 0.075 : i % 5 === 0 ? 0.052 : 0.030; block(heap.goldG, long, 0.0016, i % 10 === 0 ? 0.0022 : 0.0013, [X0 + s * (0.012 + long / 2), hh, z - 1.7 + i / 100]); }
    // the slate's frame, and the lamp that hangs over the bench
    const sx = x + s * (w / 2 - 0.10); block(heap.marble, 0.12, 0.05, 2.7, [sx, hh, z]); for (const [dy, dz, hy, lz] of [[0.05, 0, 0.03, 2.66], [1.17, 0, 0.03, 2.66], [0.05, -1.315, 1.15, 0.03], [0.05, 1.315, 1.15, 0.03]]) block(heap.goldG, 0.05, hy, lz, [sx, hh + dy, z + dz]);
    const shade = lathe([[0.03, 2.98, 0, true], [0.05, 2.94, 0], [0.10, 2.90, 0], [0.30, 2.72, 0.1], [0.36, 2.60, 0.3, true], [0.35, 2.60, 0.6, true], [0.28, 2.71, 0.6], [0.09, 2.88, 0.8], [0, 2.90, 0.9, true]], q ? 40 : 24); place(shade, [x - s * 0.1, 0, z]); heap.goldG.push(shade); P.tube(heap.gold, [V(x - s * 0.1, 2.96, z), V(x - s * 0.1, CEIL, z)], 0.012, 6);
    walk.box({ x, z, w, d: l, y1: 2.2 }); return { x, z, s, top: hh, slate: { x: sx - s * 0.03, y: hh + 0.62, z, ry: -s * Math.PI / 2, w: 2.58, h: 1.09 } }; };
  const benches = { model: bench(BENCH.x, -80), print: bench(BENCH.x, -92), board: bench(-BENCH.x, -80), join: bench(-BENCH.x, -92) };

  // ------------------------------------------------------------------ plinths, seats, and the shut door to the bay of engines
  const plinths = [[-3.6, -74.5], [3.6, -74.5], [-3.6, -97.5], [3.6, -97.5]].map(([x, z]) => { block(heap.marble, 1.1, 0.10, 1.1, [x, 0, z]); block(heap.marble, 0.92, 0.76, 0.92, [x, 0.10, z]); block(heap.lapis, 0.94, 0.12, 0.94, [x, 0.66, z]); block(heap.marble, 1.06, 0.09, 1.06, [x, 0.86, z]); for (const y of [0.63, 0.79, 0.845]) block(heap.goldG, 0.97, 0.02, 0.97, [x, y, z]); walk.box({ x, z, w: 1.1, d: 1.1, y1: 1.6 }); return { x, z, y: 0.95 }; });
  const seats = [[-BENCH.x, -86], [BENCH.x, -86]]; for (const [x, z] of seats) { block(heap.marble, 0.62, 0.11, 2.4, [x, 0.36, z]); block(heap.goldG, 0.64, 0.02, 2.42, [x, 0.345, z]); for (const dz of [-0.85, 0.85]) { block(heap.marble, 0.42, 0.34, 0.24, [x, 0.02, z + dz]); block(heap.marble, 0.54, 0.05, 0.34, [x, 0, z + dz]); } walk.box({ x, z, w: 0.62, d: 2.4, y1: 0.6 }); }
  { const { z, w, h: hh } = rockets, x = X - 0.02, r = w / 2, pts = k => [V(x, 0, z - r - k), ...Array.from({ length: 25 }, (_, i) => V(x, hh - r + Math.sin(i / 24 * Math.PI) * (r + k), z - Math.cos(i / 24 * Math.PI) * (r + k))), V(x, 0, z + r + k)], out = () => V(-1, 0, 0), mb = new MeshBuilder(); P.bar(mb, pts(0.16), 0.32, 0.22, out); heap.marble.push(P.done(mb)); P.bar(heap.gold, pts(0.0), 0.04, 0.16, out);
    const leaf = arch(new THREE.Shape(), 0, 0, w, hh), g = P.prep(new THREE.ExtrudeGeometry(leaf, { depth: 0.06, bevelEnabled: false, curveSegments: 24 })).rotateY(-Math.PI / 2).translate(x, 0, z); heap.bronze.push(g); P.bar(heap.gold, [V(x - 0.07, 0, z), V(x - 0.07, hh - 0.03, z)], 0.04, 0.04, out);
    for (const rr of [0.36, 0.62, 0.86]) P.bar(heap.gold, Array.from({ length: 40 }, (_, i) => V(x - 0.07, 2.55 + Math.sin(i / 40 * TAU) * rr, z + Math.cos(i / 40 * TAU) * rr)), 0.03, 0.03, out, true); for (let i = 0; i < 12; i++) { const c = Math.cos(i / 12 * TAU), e = Math.sin(i / 12 * TAU); P.bar(heap.gold, [V(x - 0.07, 2.55 + e * 0.36, z + c * 0.36), V(x - 0.07, 2.55 + e * 0.86, z + c * 0.86)], 0.02, 0.025, out); } for (const k of [-1, 1]) P.bar(heap.gold, [V(x - 0.07, 0.25, z + k * 0.2), V(x - 0.07, 0.25, z + k * 1.1), V(x - 0.07, 1.35, z + k * 1.1), V(x - 0.07, 1.35, z + k * 0.2)], 0.03, 0.03, out, true); }

  // ------------------------------------------------------------------ the shelves of things kept
  const racks = [{ id: 'w1', s: -1, z: -74 }, { id: 'w2', s: -1, z: -98 }, { id: 'e1', s: 1, z: -74 }].map(r => { const x = r.s * 12.45, len = 5.2, dp = 0.55, H = 3.1; block(heap.marble, dp + 0.10, 0.22, len + 0.16, [x, 0, r.z]); block(heap.marble, dp + 0.14, 0.10, len + 0.22, [x, H - 0.02, r.z]); block(heap.goldG, dp + 0.16, 0.025, len + 0.24, [x, H - 0.045, r.z]); block(heap.lapis, 0.04, H - 0.24, len, [r.s * 12.72, 0.22, r.z]);
    for (let k = 0; k <= 4; k++) { const z = r.z - len / 2 + k * len / 4; block(heap.bronze, k % 4 ? 0.05 : dp, H - 0.24, 0.05, [k % 4 ? x + r.s * 0.24 : x, 0.22, z]); } for (const y of [0.55, 1.20, 1.85, 2.50]) { block(heap.marble, dp, 0.045, len - 0.04, [x, y - 0.045, r.z]); block(heap.goldG, 0.02, 0.05, len - 0.02, [x - r.s * (dp / 2), y - 0.047, r.z]); }
    walk.box({ x, z: r.z, w: dp + 0.12, d: len + 0.2, y1: 3 }); return { ...r, x, len, boards: [0.55, 1.20, 1.85, 2.50] }; });

  // ------------------------------------------------------------------ the heaps become meshes
  put(mesh(merge(heap.wall), wallMat, { name: 'wall' }), mesh(merge(heap.marble), marble, { name: 'marble' }), mesh(merge(heap.ink), ink), mesh(merge(heap.lapis), lapis), mesh(merge([...heap.goldG, P.done(heap.gold)]), gold, { name: 'gold' }), mesh(P.done(heap.copper), copper, { name: 'ribs' }), mesh(merge(heap.bronze), bronze));
  put(doorLight(st, { w: 5.4, h: 8.8, at: [0, 0, S + 0.35], out: -1, kind: 'coils' }));

  // ------------------------------------------------------------------ lamps one sees: over the benches, in the aisles, on the columns
  { const l = [], globe = [], rods = new MeshBuilder(), arms = []; for (const s of [-1, 1]) { for (const z of [-80, -92]) l.push({ at: [s * (BENCH.x - 0.1), 2.70, z], size: 0.9, color: 0xffdcae, k: 0.8 }); for (const z of BAYS) for (const dz of z === -80 || z === -92 ? [-2.2, 2.2] : [-1.4, 1.4]) { const p = [s * 9.6, 3.95, z + dz]; globe.push(at(...p)); P.tube(rods, [V(p[0], 4.07, p[2]), V(p[0], CEIL, p[2])], 0.010, 5); l.push({ at: p, size: 1.0, color: 0xffb060, k: 0.7 }); }
      for (const z of COLS) { const p = [s * (AX - 0.62), 3.25, z]; arms.push(p); P.tube(rods, [V(s * (AX - 0.26), 3.05, z), V(s * (AX - 0.5), 2.98, z), V(p[0], 3.10, z)], 0.018, 6); globe.push(at(...p)); l.push({ at: p, size: 0.95, color: 0xffb060, k: 0.7 }); } }
    const bulb = P.prep(new THREE.SphereGeometry(0.10, q ? 20 : 12, q ? 14 : 8)); put(instanced(bulb, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a0).multiplyScalar(1.25) }), globe, { cast: false, receive: false }), mesh(P.done(rods), gold, { cast: false, name: 'rods' }), sparks(engine, l, { halo: 0.20, heart: 0.07 })); }
  if (q) { const a = pour(st, { radius: 1.9, top: 0.9, height: 8.2, color: 0xe6e4ff, strength: 0.10, edge: 0.1, soft: 1.6, comb: 0.7, rays: 8, head: 0.8, headLength: 3, foot: 0, steps: 12 }); a.position.set(STAND.x, STAND.top, STAND.z); put(a); st.pour = a; }
  if (q) { const motes = F.motes({ radius: 5, height: 8, count: 260, beamRadius: 5, color: 0xffe6c8, size: 0.018, intensity: 0.5 }); motes.position.set(0, 0.8, -86); put(motes); }

  // ------------------------------------------------------------------ outside the north window: the plateau and the far storm, the same as from the hall's terrace
  const out = plateau(engine, st, { moon: { at: [34, 70, -52] }, q }); put(out.object);

  // ------------------------------------------------------------------ what is made: on the bench, over the stand, on the print bench, on the shelves
  const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }, redraw = () => { if (engine.tier.shadows > 0) engine.renderer.shadowMap.needsUpdate = true; };
  const things = createThings({ engine, st, q, put, benches, stand: STAND, ink, gold, calm, redraw }), shelves = createShelves({ engine, st, q, put, racks, plinths, things, redraw });

  // ------------------------------------------------------------------ light written as arithmetic: one term for each kind of lamp, the nearest ones only
  const c3 = ({ color, k }) => { const c = new THREE.Color(color).multiplyScalar(k); return `vec3( ${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)} )`; };
  scene.traverse(o => { if (o.isMesh && !o.renderOrder && o.material.isMeshStandardMaterial) o.renderOrder = /net|ribs/.test(o.name) ? 4 : /wall/.test(o.name) ? 2 : 0; });
  lampLight(scene, { key: 'works', glsl: /* glsl */`
    #define wide( at, col, reach ) { vec3 dv = ( at ) - P; float d2 = dot( dv, dv ), k2 = d2 / ( ( reach ) * ( reach ) ), fc = dot( lampN, dv ); if ( k2 < 1.0 && fc > 0.0 ) { float fo = 1.0 - k2 * k2; reflectedLight.directDiffuse += ( col ) * ( fo * fo / max( d2, 0.05 ) * fc * inversesqrt( max( d2, 0.0001 ) ) * 0.318310 ) * material.diffuseColor; } }
    vec3 lampN = inverseTransformDirection( geometryNormal, viewMatrix ); float sx = P.x < 0.0 ? -1.0 : 1.0, ax = abs( P.x );
    { vec3 sd = vec3( 0.0, 7.6, ${STAND.z.toFixed(1)} ) - P; float cone = smoothstep( 0.86, 0.985, sd.y * inversesqrt( max( dot( sd, sd ), 0.01 ) ) ); if ( cone > 0.0 ) ${q ? 'lamp' : 'wide'}( vec3( 0.0, 7.6, ${STAND.z.toFixed(1)} ), ${c3(h.stand)} * cone, 11.0 ); }
    if ( ax > 5.6 ) {
      float zb = P.z > -86.0 ? -80.0 : -92.0; ${q ? 'lamp' : 'wide'}( vec3( sx * ${(BENCH.x - 0.1).toFixed(2)}, 2.62, zb ), ${c3(h.bench)}, 5.6 );
      vec3 la = vec3( sx * 9.6, 3.9, -98.0 + 6.0 * clamp( floor( ( P.z + 98.0 ) / 6.0 ), 0.0, 3.0 ) );      // the two lamps this point hangs between
      wide( la, ${c3(h.aisle)}, 8.0 ); wide( la + vec3( 0.0, 0.0, 6.0 ), ${c3(h.aisle)}, 8.0 );
      if ( ax > 12.05 && P.y < 3.1 && ( abs( P.z + 74.0 ) < 2.65 || ( sx < 0.0 && abs( P.z + 98.0 ) < 2.65 ) ) ) { float b = clamp( ceil( ( P.y + 0.10 ) / 0.65 ), 1.0, 4.0 ) * 0.65 + 0.48; wide( vec3( sx * 12.14, b, P.z ), ${c3(h.shelf)}, 1.3 ); }
    }
    if ( ax < 7.2 ) { float zc = -101.0 + 6.0 * clamp( floor( ( P.z + 101.0 ) / 6.0 ), 0.0, 4.0 ); wide( vec3( sx * ${(AX - 0.62).toFixed(2)}, 3.25, zc ), ${c3(h.sconce)}, 6.5 ); wide( vec3( sx * ${(AX - 0.62).toFixed(2)}, 3.25, zc + 6.0 ), ${c3(h.sconce)}, 6.5 ); }` });

  const near = (id, title, x, z, note, more = {}) => ({ id, title, note, at: [x, 1.1, z], size: [1.4, 0.5, 3.4], focus: { pos: [Math.sign(x) * 7.75, 1.65, z], look: [x, 1.05, z], fov: 52 }, ...more });
  const shelf = r => ({ id: 'shelf-' + r.id, title: 'Shelf of things kept', at: [r.s * 12.4, 1.6, r.z], size: [0.7, 2.6, 5.2], focus: { pos: [r.s * 9.0, 1.65, r.z], look: [r.s * 12.5, 1.5, r.z], fov: 62 }, data: { get note() { return shelves.say(r.id); } } });
  // the panel is a part of the page, not of the place: it is fetched when a bench is first opened, and goes when one steps away
  let panel = null; const face = async () => (panel ||= (await import('../../../ui/workshop.js')).createWorkshopPanel(ctx, shop)); things.open = async (tab, id) => { if (ctx.shot) return; (await face()).open(tab, id); };
  things.asked = id => { if (!/^th-[0-9a-f]{8}$/.test(id)) return; things.open('shelf', id); };      // an address of a thing leads to the bench
  // the first piece on the bench; when the house was away as he came in, it is fetched later
  let later = 6, asking = false; const first = async () => { asking = true; try { await things.take({ title: '', base: '/assets/workshop/gears/', source: 'pattern', id: 'gears' }); } catch (e) { /* asked again below */ } asking = false; };
  const printer = printing ? createPrinter({ things, shelves }) : null;
  const open = tab => () => things.open(tab), shop = { things, shelves, stand: STAND, benches, light: LIGHT, printer };
  // what waits for the printer is offered beside the talk too, while the panel is shut
  let offer = null, offered = false; const offering = () => { offered = true; import('./printer-panel.js').then(m => { if (offered) offer = m.createPrinterOffer(shop, { open: async o => (await face()).toPrinter(o) }); }); };
  if (printer && !ctx.shot) offering();
  return {
    stage: st, walk, occluders, look: { ...NIGHT_LOOK, exposure: 1.0 }, lens: { near: 0.06, far: 3000 }, shop,
    panel: () => panel,                                                                                // (what is open just now: who lives here comes to it, attend.js)
    spawn: { at: [0, -71.6], look: [0, 2.2, -86] }, arrivals: { main: { at: [0, -71.2], look: [0, 2.1, -86] } },
    views: { 'works-1': { pos: [0.8, 1.65, -70.6], look: [0, 3.2, -92], fov: 66 }, 'works-2': { pos: [6.9, 1.65, -83.2], look: [10.0, 1.15, -79.6], fov: 60 }, 'works-3': { pos: [-3.4, 1.65, -100.6], look: [1.4, 3.0, -80], fov: 66 }, 'works-4': { pos: [-7.6, 1.65, -70.2], look: [-10.4, 1.8, -84], fov: 62 } },
    stops: [
      near('model', 'The modelling bench', BENCH.x, -80, 'The piece in hand lies here at its true size.', { open: open('model'), focus: { ...things.eye.model, fov: 40, hold: true } }), near('print', 'The print bench', BENCH.x, -92, 'What a printer would need to know: layers, weight, and an honest guess of the hours.', { open: open('print'), focus: { ...things.eye.print, fov: 40, hold: true } }),
      near('board', 'The circuit bench', -BENCH.x, -80, 'Not connected yet. Boards and their parts are planned for this bench; it does nothing so far.'), near('join', 'The joining bench', -BENCH.x, -92, 'Not connected yet. Here kept things shall one day be put together; it does nothing so far.'),
      { id: 'stand', title: 'The great stand', at: [0, 1.95, STAND.z], size: [2.2, 2.0, 2.2], focus: { pos: [0, 1.65, -81.2], look: [0, 1.85, STAND.z], fov: 48 }, open: open('stand') },
      ...racks.map(shelf),
      { id: 'rockets', title: 'The shut door', note: 'Behind it a bay for engines and rockets is planned, worked out by formula; it is not built yet and the door stays shut.', at: [X - 0.1, 2.2, rockets.z], size: [0.6, 4.0, 2.6], focus: { pos: [8.6, 1.65, rockets.z], look: [X, 2.3, rockets.z], fov: 60 } },
      { id: 'window', title: 'The north window', note: 'The dry plateau, and the storm that stays a long way off.', at: [0, 4.4, N + 0.1], size: [8, 6, 0.6], focus: { pos: [0, 1.65, -99.6], look: [0, 4.6, -130], fov: 70 } },
      ...seats.map(([x, z], i) => ({ id: i ? 'seat-east' : 'seat-west', title: 'A seat by the stand', seat: true, note: 'One sees the great stand and what turns over it.', at: [x, 0.5, z], size: [0.7, 0.6, 2.4], label: false, focus: { pos: [x - Math.sign(x) * 0.1, 0, z], look: [0, 1.9, STAND.z], fov: 58 } })),
    ],
    doors: [{ to: { half: 'main' }, title: 'The hall of coils', at: [0, 0, S - 0.35], out: [0, -1], r: 0.95, w: 5.0, h: 5.2, far: 16 }],
    ways: { nave: [[2.8, -79], [2.9, -92], [0, -99.6], [-2.9, -92], [-2.8, -79]], east: [[8.0, -74], [7.7, -80], [7.9, -86], [7.7, -92], [9.4, -98]], west: [[-8.4, -74], [-7.7, -80], [-7.9, -86], [-7.7, -92], [-8.6, -98]] },
    show(id) { things.asked?.(id); },
    update(t, dt, cam) { const still = calm.matches, d = Math.min(dt, 0.25); st.update(t, dt, cam); sky.update(still ? 0 : t, cam); out.update(t, d, still, cam); things.update(t, d, still, cam); shelves.update(t, d, still, cam); printer?.update(d, !!panel?.isOpen); offer?.update(!panel?.isOpen); if (!things.piece && !asking && (later -= d) < 0) { later = 6; first(); } },
    async afterPlace(eng) { await Promise.all([shelves.begin(ctx, this), first()]); ownEnvironment(eng, st, [0, 3.2, -78], h.env, [st.pour].filter(Boolean)); stillShadows(eng); },
    leave() { panel?.close(); offer?.update(false); },
    dispose() { offered = false; offer?.dispose(); panel?.dispose(); printer?.dispose(); things.dispose(); shelves.dispose(); },
  };
}
