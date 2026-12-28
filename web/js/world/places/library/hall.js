// THE HALL: a bowl of books, six rings of wall and five terraces, under a dome 172 m wide and 109 m high that stands on a ring of evening sky.  One
// column of gold falls through its eye, through the turning figure, onto one table.  One comes in from the south between walls of books, crosses the
// round floor, and climbs the great stair in the north: its landings open on every terrace, and at its head one walks all round under the dome.
import { THREE, NIGHT_LOOK, createStage, createMirror, createWalk, createMason, createField, pour, lampLight, sparks, ownEnvironment, stillShadows, lastLight } from '../common.js';
import { veiledFigure } from '../parts.js';
import { alcove, reader } from './parts.js';
import { closeDusk, closePour, lustre } from './paint.js';
import { duskSea } from './sea.js';
import { BookPanels, bookGeometry, bookBands, cell120, openBook, lectern, lampStand, shelve, mulberry32, merge, place, prep, box, cyl, lathe, Profile, MeshBuilder, fixWinding } from '../library-parts.js';
import { bookWall } from './books.js';
import { V, UP, at, bins, arcOf, runOf, terraceFloor, flatRing, drawOrder, softLamps, plainStone } from './make.js';
import { roads } from './roads.js';
import { shore, farColumn } from './shore.js';
import { HOURS } from './light.js';
import { TAU, R, H, BAYS, SUB, WAY, SKY, DOME, CROWN, EYE, RIM, END, EAST, SOUTH, WEST, NORTH, lit, arcs, wayAngle, inWay, ofWay, FLIGHTS, STEPS, FOOT, flight, landing, T, VIEW, Q } from './plan.js';

/** A frame on the wall of a ring: x runs along the wall (azimuth grows), z looks at the axis. */
const inward = (a, r, y, s = [1, 1, 1]) => new THREE.Matrix4().compose(V(Math.cos(a) * r, y, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-Math.cos(a), -Math.sin(a))), V(...s));
/** One who reads: the head bent over the page. */
const bowed = (g, k = 0.8) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = Math.max(0, p.getY(i) / 1.75 - 0.70) / 0.30; p.setZ(i, p.getZ(i) + k * 0.17 * Math.pow(v, 1.7)); p.setY(i, p.getY(i) - k * 0.07 * v * v); } g.computeVertexNormals(); return g; };
const col3 = ([c, k]) => new THREE.Color(c).multiplyScalar(k);

/** The gilt stars of the dome as flat ones: n bossed stars, merged one after another, each become eight points on its own plane. */
function flatStars(g, n) {
  const p = g.attributes.position, idx = g.index, per = idx.count / n, mb = new MeshBuilder(), a = V(0, 0, 0); if (per % 3) return g;
  for (let k = 0; k < n; k++) {
    const pts = []; for (let i = 0; i < per; i++) pts.push(a.fromBufferAttribute(p, idx.getX(k * per + i)).clone());
    const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9); for (const v of pts) { lo.min(v); hi.max(v); } const c = lo.add(hi).multiplyScalar(0.5), nn = V(-c.x, (SKY - c.y) * 0.9 - 6, -c.z).normalize(), r = Math.max(...pts.map(v => v.distanceTo(c))), u = V(0, 1, 0).cross(nn).normalize(), w = nn.clone().cross(u), at0 = c.clone().addScaledVector(nn, 0.05), m = mb.vv(at0, nn), e = [];
    for (let i = 0; i < 16; i++) { const t = i / 16 * TAU, q = r * (i % 2 ? 0.42 : 1); e.push(mb.vv(at0.clone().addScaledVector(u, Math.cos(t) * q).addScaledVector(w, Math.sin(t) * q), nn)); } for (let i = 0; i < 16; i++) mb.tri(m, e[i], e[(i + 1) % 16]);
  }
  return mb.build();
}

export async function hall(engine, { q }) {
  const L = HOURS.dusk.hall, st = createStage(engine, L.stage), { scene, S, K, F } = st, high = q >= 2, walk = createWalk(), occluders = [], parts = [], flames = [];
  const bowl = new THREE.Group(), near = new THREE.Group(), all = new THREE.Group(); bowl.name = 'bowl'; near.name = 'near'; all.add(near); scene.add(bowl, all);
  const B = bins(bowl), N = bins(near), C = 1.45 * (q >= 2 ? 1 : q ? 2 : 3.2), segsOf = (r, span) => Math.max(2, Math.round(span * r / C));
  const pearl = q ? S.get('pearl', { vein: 0.4, glow: 0 }) : plainStone(0xe6e0d6, 0.38), dressed = !q ? pearl : S.get('pearl', { vein: 0.4, glow: 0, ashlar: { course: 1.083, block: 2.6, joint: 0.006, strength: 0.6 } }), gold = q ? S.get('gold') : plainStone(0xdcb45c, 0.36, 0.5), paved = S.get('pearlfloor', { slab: { radial: true, w: 2.2, d: 1.68, joint: 0.35 }, glow: 0, roughness: 0.2 });
  const books = bookWall(S), nero = S.core.get('nero', { roughness: 0.22 }), bronze = S.core.get('bronze'), wood = new THREE.MeshStandardMaterial({ color: 0x4a2814, roughness: 0.42 });

  // ---------------------------------------------------------------------------------------------------- the six rings of wall
  const foot = r => [[r + 0.62, 0.55, 0, true], [r - 0.16, 0.55, 0, true], [r - 0.16, 0.42, 0, true], [r - 0.28, 0.36, 0, true], [r - 0.28, 0, 0.4, true]].map(p => p.slice());
  const cornice = r => [[r - 0.60, 0.02, 0, true], [r - 0.60, -0.12, 0, true], [r - 0.50, -0.24, 0.1, false], [r - 0.32, -0.32, 0.3, true], [r - 0.32, -0.44, 0.4, true], [r - 0.12, -0.44, 0.4, true], [r - 0.12, -0.86, 0.1, true], [r - 0.20, -0.90, 0, true], [r - 0.20, -1.14, 0, true], [r + 0.62, -1.14, 0.6, true]];
  const breast = r => [[r + 0.50, 0, 0.3, true], [r + 0.50, 0.14, 0, true], [r + 0.40, 0.18, 0, true], [r + 0.40, 0.94, 0.1, true], [r + 0.52, 1.0, 0, true], [r + 0.52, 1.1, 0, true], [r + 0.04, 1.1, 0, true], [r + 0.04, 1.0, 0, true], [r + 0.16, 0.94, 0.1, true], [r + 0.16, 0.10, 0.2, true]];
  const lift = (pts, y) => pts.map(p => [p[0], p[1] + y, p[2], p[3]]);
  const pil = [], alc = [], flat = new BookPanels(), hang = [], balus = [], posts = [];
  // a balustrade one can look through: h its height in parts of 0.99 m, w how broad its coping is
  const rail = (cx, cz, r, a0, a1, y, skip = () => false, h = 1, w = 1) => { const n = Math.round((a1 - a0) * r / 0.40); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; if (skip(a)) continue; (i % 10 && i < n ? balus : posts).push(at(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, -a, [Math.min(1, w * 1.1), h, Math.min(1, w * 1.1)])); }
    const o = [[0.20, 0.80, 0.3, true], [0.24, 0.86, 0, false], [0.24, 0.95, 0, true], [0.14, 0.99, 0, true], [-0.14, 0.99, 0, true], [-0.24, 0.95, 0, true], [-0.24, 0.86, 0, false], [-0.20, 0.80, 0.3, true], [0.20, 0.80, 0.5, true]].map(p => [r + p[0] * w, y + p[1] * h, p[2], p[3]]);
    let run = null; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, s = skip(a); if (!s && run === null) run = a; if ((s || i === n) && run !== null) { const top = arcOf(o, run, a, Math.max(8, Math.round((a - run) * r / (high ? 0.5 : 1.2)))); top.translate(cx, 0, cz); B.add(top, pearl, 'rail'); run = null; } } };
  const besideT = a => Math.abs(a - TAU - T.a) < 4.62 / R[4];
  for (let k = 0; k < 6; k++) {
    const r = R[k], y = H * k, Y = y + H, n = SUB[k], step = TAU / BAYS / n, chord = 2 * r * Math.sin(step / 2);
    for (const [a0, a1] of arcs(r)) {
      const segs = segsOf(r, a1 - a0), mid = [], w0 = Math.floor(a0 / (TAU / 4)) * 6, bay = b => (w0 + b) * TAU / BAYS;
      // where one looks down through a balustrade: all round the rim and beside the tribune, elsewhere in two wide bays of every quarter
      const wide = k === 5 || (k === 4 && a0 > 4.5), cuts = wide ? [[a0, a1, true]] : k ? [[a0, bay(0.9), false], [bay(0.9), bay(2.2), true], [bay(2.2), bay(3.8), false], [bay(3.8), bay(5.1), true], [bay(5.1), a1, false]] : [[a0, a1, false]];
      B.add(arcOf(lift(foot(r), y), a0, a1, segs), pearl, 'rings');
      for (const [b0, b1, open] of cuts) { B.add(arcOf(lift(open ? [[r + 0.55, 0, 0.3, true], [r + 0.55, 0.12, 0, true], ...cornice(r).map((p, i) => i ? p : [p[0], 0.12, 0, true])] : [...breast(r), ...cornice(r)], Y), b0, b1, segsOf(r, b1 - b0)), pearl, 'rings'); if (open && k < 5) rail(0, 0, r + 0.28, b0, b1, Y + 0.12, wide ? besideT : undefined, wide ? 1 : 0.98, wide ? 1 : 0.8); }
      B.add(lathe([[r - 0.125, Y - 0.56, 0, true], [r - 0.145, Y - 0.56, 0, true], [r - 0.145, Y - 0.74, 0, true], [r - 0.125, Y - 0.74, 0, true]], segs, { a0, a1 }), gold, 'rings');
      for (let i = 0; i <= BAYS; i++) for (let j = 0; j < n; j++) { const a = (i - 0.5) * TAU / BAYS + (j + 0.5) * step; if (a > a0 && a < a1) mid.push({ a, i: i % BAYS, j }); }
      const inside = mid.filter(b => b.a - step / 2 > a0 + 0.35 / r && b.a + step / 2 < a1 - 0.35 / r), first = inside[0].a - step / 2, last = inside[inside.length - 1].a + step / 2;
      for (const [p0, p1] of [[a0, first], [last, a1]]) B.add(arcOf([[r + 0.62, Y - 1.1, 0.2, true], [r + 0.02, Y - 1.1, 0.2, true], [r + 0.02, y + 0.5, 0.2, true], [r + 0.62, y + 0.5, 0, true]], p0, p1, Math.max(1, Math.round((p1 - p0) * r / 1.2))), dressed, 'rings');      // the corner piers beside a way
      for (const b of inside) {
        pil.push(inward(b.a - step / 2, r + 0.1, y + 0.55)); if (b === inside[inside.length - 1]) pil.push(inward(b.a + step / 2, r + 0.1, y + 0.55));
        if (b.j === (n - 1) / 2) { alc.push(inward(b.a, r + 0.12, y + 0.45, [chord / 4, 0.985, 1])); if (lit(k, b.i)) { flames.push({ at: [Math.cos(b.a) * (r + 1.55), y + 3.55, Math.sin(b.a) * (r + 1.55)], size: 1.5, k: 1.0, color: 0xffa850 }); hang.push(inward(b.a, r + 1.55, y + 3.42)); } }
        else flat.arc(r + 0.34, b.a - step / 2, b.a + step / 2, y + 0.55, Y - 1.14, k * 40 + b.i * 7 + b.j, 1);
      }
    }
    const gaps = [0, 1, 2, 3].map(w => [wayAngle(w) - Math.asin(WAY / r), wayAngle(w) + Math.asin(WAY / r)]);
    walk.ring({ r: r + 0.12, t: 0.42, y0: y - 0.2, y1: Y - 0.3, gaps, name: 'ring ' + k }); occluders.push({ type: 'ring', x: 0, z: 0, r: r + 0.3, t: 0.2, y0: y, y1: Y, gaps });
    walk.ring({ r: r + 0.28, t: 0.26, y0: Y - 0.2, y1: Y + 1.1, gaps: k === 5 ? [gaps[NORTH]] : k === 4 ? [...gaps, [T.a - 4.45 / r, T.a + 4.45 / r]] : gaps, name: 'parapet ' + k });
    if (k < 5) { arcs(1e9).forEach(([a0, a1]) => B.add(terraceFloor(r + 0.4, R[k + 1] + 0.7, Y, a0, a1, WAY, segsOf(r + 5, a1 - a0) >> (high ? 1 : 0)), paved, 'terraces'));
      const lo = r + 0.05, hi = R[k + 1] + 0.3; walk.floor({ box: [-hi, -hi, hi, hi], in: (x, z) => { const d = Math.hypot(x, z); if (d < lo || d > hi) return false; for (let w = 0; w < 4; w++) { const [o, s] = ofWay(w, x, z); if (o > 0 && Math.abs(s) < WAY - 0.02) return false; } return true; } }, Y, { name: 'terrace ' + (k + 1) }); }
  }

  // ---------------------------------------------------------------------------------------------------- three ways out, between walls of books
  const flip = pts => pts.map(p => [-p[0], p[1], p[2], p[3]]).reverse(), ledge = y => [...lift(flip(cornice(0)), y), [-0.5, y + 0.02, 0, true]], d = r => Math.sqrt(r * r - WAY * WAY);
  for (const w of [EAST, SOUTH, WEST]) {
    const a = wayAngle(w), e = [Math.round(Math.cos(a)), Math.round(Math.sin(a))], floor = new THREE.PlaneGeometry(END + 1.5 - 33.5, WAY * 2 + 1).rotateX(-Math.PI / 2).rotateY(-a); { const c = (END + 1.5 + 33.5) / 2; floor.translate(e[0] * c, 0, e[1] * c); } B.add(prep(floor), nero, 'ways');
    { const p = [inWay(w, 30, -WAY), inWay(w, END, WAY)]; walk.floor({ rect: [Math.min(p[0][0], p[1][0]), Math.min(p[0][1], p[1][1]), Math.max(p[0][0], p[1][0]), Math.max(p[0][1], p[1][1])] }, 0, { name: 'way ' + w }); }
    for (const s of [-1, 1]) {
      const out = inWay(w, 0, -s), ry = Math.atan2(out[0], out[1]), P = (r, o) => inWay(w, r, s * (WAY - o));                    // o: metres in from the face, toward the middle of the way
      for (let j = 0; j < 6; j++) {
        const y = H * j, Y = y + H, r0 = d(R[j]), n = Math.round((END - 1.1 - r0 - 0.9) / 3.3), wide = (END - 1.1 - r0 - 0.9) / n;
        B.add(runOf(lift(flip(foot(0)), y), P(r0 - 0.28, 0), P(END, 0), out), pearl, 'ways'); B.add(runOf(ledge(Y), P(r0 - 0.6, 0), P(END, 0), out), pearl, 'ways');
        for (const [p0, p1] of [[r0 - 0.02, r0 + 0.9], [END - 1.1, END]]) { const g = box(p1 - p0, H - 1.6, 0.62); g.rotateY(ry); const c = P((p0 + p1) / 2, -0.31 - 0.02); g.translate(c[0], y + 0.5, c[1]); B.add(g, dressed, 'ways'); }
        for (let i = 0; i <= n; i++) { const c = P(r0 + 0.9 + i * wide, -0.1); pil.push(at(c[0], y + 0.55, c[1], ry)); }
        for (let i = 0; i < n; i++) { const u0 = r0 + 0.9 + i * wide, u1 = u0 + wide, A = P(u0, -0.34), D = P(u1, -0.34); flat.quad(V(A[0], y + 0.55, A[1]), V(D[0], y + 0.55, D[1]), V(D[0], Y - 1.14, D[1]), V(A[0], Y - 1.14, A[1]), V(out[0], 0, out[1]), u0, u1, 0, H - 1.69, 300 + w * 90 + (s + 1) * 40 + j * 7 + i); }
        // the walk above has its parapet along the way
        const a1 = j < 5 ? d(R[j + 1]) - 0.2 : d(R[5]) + 0.3; if (j < 5) { B.add(runOf([[0, 0], [0, 1.0], [0.05, 1.02], [0.05, 1.1], [-0.5, 1.1], [-0.5, 1.02], [-0.45, 1.0], [-0.45, 0]].map(([x, yy]) => [x, yy + Y, 0, true]), P(r0 + 0.04, 0), P(a1, 0), out), pearl, 'ways'); const c0 = P(r0, -0.23), c1 = P(a1 + 0.2, -0.23); walk.wall(c0, c1, { t: 0.24, y0: Y - 0.2, y1: Y + 1.1, name: 'way parapet' }); }
      }
      walk.wall(P(d(34) - 0.1, -0.1), P(END + 2, -0.1), { t: 0.42, y0: -1, y1: 6, name: 'way wall' }); { const c0 = P(d(34) + 0.2, -0.3), c1 = P(END, -0.3); occluders.push({ type: 'seg', x1: c0[0], z1: c0[1], x2: c1[0], z2: c1[1], t: 0.2, y0: 0, y1: RIM }); }
    }
  }
  { // lamps on tall stands along both walls of the ways
    const l = []; for (const w of [EAST, SOUTH, WEST]) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const p = inWay(w, 39 + 9 * i, s * 3.62); if (w === EAST && i === 6) continue; l.push(at(p[0], 0, p[1])); walk.post({ x: p[0], z: p[1], r: 0.2 }); flames.push({ at: [p[0], 3.1, p[1]], size: 1.1, k: w === WEST ? 0.7 : 1.1, color: 0xffa850 }); }
    const f = createField(l, [{ geo: lampStand(3.0), mat: bronze, upto: 70 }, { geo: cyl(0.02, 0.03, 3.0, 4), mat: bronze, upto: 220 }], { cell: 12, name: 'way lamps' }); near.add(f.object); parts.push(f); }
  // where the walls of the ways run out beyond the rim they have a back and a coping, for whoever looks down on them
  for (const w of [EAST, SOUTH, WEST]) for (const s of [-1, 1]) { const c = inWay(w, 93.2, s * (WAY + 0.95)), k = inWay(w, 93.65, s * (WAY + 0.55)), a = -wayAngle(w); const b = box(6.0, 13, 0.7), t = box(5.2, 0.34, 2.0); b.rotateY(a); t.rotateY(a); b.translate(c[0], RIM - 13.0, c[1]); t.translate(k[0], RIM + 0.03, k[1]); B.add(b, dressed, 'ways'); B.add(t, pearl, 'ways'); }
  { // over the great door the walls end above the harbour: each end bears a bowl of fire, seen from the rim
    const b = new Profile(0.34, 0, 3); b.up(0.14).to(0.2, 0.3).to(0.17, 0.62).ovolo(0.42, 0.42).up(0.08).to(0.5, 1.12).to(0, 1.0); for (const s of [-1, 1]) { B.add(place(box(1.1, 0.4, 1.1), [s * (WAY + 0.55), RIM + 0.36, 94.7]), pearl, 'rim'); B.add(place(lathe(b, 20), [s * (WAY + 0.55), RIM + 0.76, 94.7]), bronze, 'rim'); flames.push({ at: [s * (WAY + 0.55), RIM + 2.17, 94.7], size: 3.2, k: 1.5, color: 0xff9a3a }); } }
  { // the east way is closed by a wall of books with a gate at its foot; the west one ends at a rail over the sea
    const x = END - 0.9; for (let j = 0; j < 6; j++) { const y = H * j, Y = y + H; if (j) B.add(runOf(lift(flip(foot(0)), y), [x, -WAY], [x, WAY], [-1, 0]), pearl, 'ways'); B.add(runOf(ledge(Y), [x, -WAY], [x, WAY], [-1, 0]), pearl, 'ways'); if (j) { for (let i = 0; i < 3; i++) { const z0 = -WAY + 0.1 + i * 2.9, z1 = z0 + 2.9; flat.quad(V(x + 0.34, y + 0.55, z0), V(x + 0.34, y + 0.55, z1), V(x + 0.34, Y - 1.14, z1), V(x + 0.34, Y - 1.14, z0), V(-1, 0, 0), z0, z1, 0, H - 1.69, 700 + j * 9 + i); if (i) pil.push(at(x + 0.1, y + 0.55, z0, -Math.PI / 2)); } } }
    B.add(place(box(0.7, H - 1, WAY * 2), [x + 0.4, 0, 0]), dressed, 'ways'); walk.wall([x + 0.1, -WAY], [x + 0.1, WAY], { t: 0.4, name: 'east wall' });
    const m = createMason({ parent: near, walk, occluders, mat: pearl }); m.gateway([x - 1.1, 0, 0], [-1, 0], { w: 2.6, h: 4.2, F, hue: 0.62 });
    B.add(runOf([[0.16, 0], [0.16, 0.14], [0.1, 0.18], [0.1, 0.96], [0.2, 1.0], [0.2, 1.1], [-0.2, 1.1], [-0.2, 1.0], [-0.1, 0.96], [-0.1, 0.18], [-0.16, 0.14], [-0.16, 0]].map(p => [p[0], p[1], 0, true]), [-94, WAY], [-94, -WAY], [1, 0]), pearl, 'ways'); walk.wall([-94, -WAY], [-94, WAY], { t: 0.2, y1: 1.1, name: 'west rail' });
  }

  // ---------------------------------------------------------------------------------------------------- the great stair
  {
    const stair = new MeshBuilder(), side = new MeshBuilder(), P = (r, s, y) => V(s, y, -r), back = V(0, 0, 1), dr = 8.4 / STEPS, dy = H / STEPS, lamps = [];
    for (let k = 0; k < FLIGHTS; k++) {
      const f = flight(k);
      for (let i = 0; i < STEPS; i++) { const r0 = f.r0 + i * dr, y0 = f.y0 + i * dy, y1 = y0 + dy; stair.flat(P(r0, -WAY, y0), P(r0, WAY, y0), P(r0, WAY, y1), P(r0, -WAY, y1), [0.35, 0.35, 0, 0], 0, back); stair.flat(P(r0, -WAY, y1), P(r0, WAY, y1), P(r0 + dr, WAY, y1), P(r0 + dr, -WAY, y1), [0, 0, 0.3, 0.3], 0, UP); }
      if (k < 5) stair.flat(P(f.r1, -WAY, f.y1), P(f.r1, WAY, f.y1), P(f.r1 + 1.6, WAY, f.y1), P(f.r1 + 1.6, -WAY, f.y1), [0, 0, 0.2, 0.2], 0, UP);
      walk.stair({ from: [0, f.y0, -f.r0], to: [0, f.y1, -f.r1], width: WAY * 2, sides: false, name: 'flight ' + k });
      if (k < 5) walk.floor({ rect: [-WAY - 0.3, -f.r1 - 1.62, WAY + 0.3, -f.r1 + 0.02] }, f.y1, { name: 'landing ' + (k + 1) });
      for (const s of [-1, 1]) {                                                  // the side walls rise with the steps; their inner face, their outer face, the coping
        const a = s * WAY, b = s * (WAY + 0.42), lo = f.y0 - 0.3, t0 = f.y0 + 1.0, t1 = f.y1 + 1.0, c0 = s * (WAY - 0.06), c1 = s * (WAY + 0.48), h = 0.12;
        side.flat(P(f.r0, a, lo), P(f.r1, a, lo), P(f.r1, a, t1), P(f.r0, a, t0), [0.3, 0.3, 0, 0], 0, V(-s, 0, 0)); side.flat(P(f.r0, b, lo), P(f.r1, b, lo), P(f.r1, b, t1), P(f.r0, b, t0), [0.3, 0.1, 0, 0], 0, V(s, 0, 0));
        for (const [r, t, n] of [[f.r0, t0, 1], [f.r1, t1, -1]]) { side.flat(P(r, a, lo), P(r, b, lo), P(r, b, t), P(r, a, t), [0.2, 0.2, 0, 0], 0, V(0, 0, n)); side.flat(P(r, c0, t), P(r, c1, t), P(r, c1, t + h), P(r, c0, t + h), [0, 0, 0, 0], 0, V(0, 0, n)); }
        side.flat(P(f.r0, c0, t0 + h), P(f.r1, c0, t1 + h), P(f.r1, c1, t1 + h), P(f.r0, c1, t0 + h), [0, 0, 0, 0], 0, V(0, 1, 0)); side.flat(P(f.r0, c0, t0), P(f.r1, c0, t1), P(f.r1, c0, t1 + h), P(f.r0, c0, t0 + h), [0, 0, 0, 0], 0, V(-s, 0, 0)); side.flat(P(f.r0, c1, t0), P(f.r1, c1, t1), P(f.r1, c1, t1 + h), P(f.r0, c1, t0 + h), [0, 0, 0, 0], 0, V(s, 0, 0)); side.flat(P(f.r0, c0, t0), P(f.r1, c0, t1), P(f.r1, c1, t1), P(f.r0, c1, t0), [0.4, 0.4, 0.4, 0.4], 0, V(0, -1, 0));
        walk.wall([s * (WAY + 0.21), -f.r0], [s * (WAY + 0.21), -f.r1], { t: 0.27, y0: f.y0 - 0.3, y1: f.y1 + 1.0, name: 'stair side' });
        // a pedestal with a lamp at the foot of every flight
        const z = -(f.r0 + 0.38); B.add(merge([place(box(0.80, 1.80, 0.72, { occBottom: 0.3 }), [s * (WAY + 0.21), f.y0, z]), place(box(0.94, 0.12, 0.86), [s * (WAY + 0.21), f.y0 + 1.80, z]), place(box(0.94, 0.14, 0.86), [s * (WAY + 0.21), f.y0, z])]), pearl, 'stair');
        walk.box({ x: s * (WAY + 0.21), z, w: 0.94, d: 0.86, y0: f.y0 - 0.2, y1: f.y0 + 1.9 }); lamps.push(at(s * (WAY + 0.21), f.y0 + 1.92, z)); flames.push({ at: [s * (WAY + 0.21), f.y0 + 3.04, z], size: 1.1, k: 1.1, color: 0xffa850 });
      }
    }
    B.add(fixWinding(stair.build()), S.get('pearl', { vein: 0.3, glow: 0, roughness: 0.3 }), 'stair'); B.add(fixWinding(side.build()), pearl, 'stair'); N.many(lampStand(1.05), bronze, lamps, null, { name: 'stair lamps' });
  }

  // ---------------------------------------------------------------------------------------------------- the rim, the ring of sky, the dome
  {
    B.add(flatRing(84.4, 91.1, RIM, 192), paved, 'rim'); walk.floor({ ring: [0, 0, 84.3, 90.7] }, RIM, { name: 'rim' });
    B.add(lathe([[90.98, RIM - 0.5, 0.2, true], [90.98, RIM + 0.80, 0, true], [91.02, RIM + 0.82, 0, true], [91.02, RIM + 0.90, 0, true], [90.62, RIM + 0.90, 0, true], [90.62, RIM + 0.82, 0, true], [90.68, RIM + 0.78, 0.1, true], [90.68, RIM + 0.16, 0.1, true], [90.60, RIM + 0.12, 0, true], [90.60, RIM, 0.3, true]], q ? 192 : 96), pearl, 'rim'); walk.ring({ r: 90.86, t: 0.28, y0: RIM - 0.2, y1: RIM + 1.0, name: 'outer rail' });
    { const g = Math.asin(WAY / 84.28); rail(0, 0, 84.28, -Math.PI / 2 + g, 1.5 * Math.PI - g, RIM + 0.12, undefined, 0.90, 0.62); }                                        // the inner one runs on over the three ways, low and open
    for (const w of [EAST, SOUTH, WEST]) { const g = Math.asin((WAY + 0.55) / 84), a = wayAngle(w); B.add(arcOf([[84.55, RIM, 0.2, true], [84.55, RIM + 0.12, 0, true], [83.70, RIM + 0.12, 0, true], [83.70, RIM - 0.04, 0, true], [83.95, RIM - 0.30, 0.1, true], [83.95, RIM - 0.9, 0.1, true], [91.1, RIM - 0.9, 0.2, true]], a - g, a + g, 8, false), pearl, 'rim'); }
    // 48 columns: fluted where one stands beside them, plain at the far side of the hall
    const h = SKY - RIM - 1.0, fine = K.column({ height: h, diameter: 0.86, order: 'corinthian', detail: q ? 1 : 0, capital: 'gold' }), far = K.column({ height: h, diameter: 0.86, order: 'corinthian', detail: 0, capital: 'gold' }), list = []; for (const c of [fine, far]) c.object.updateMatrixWorld(true);
    for (let i = 0; i < 48; i++) { const a = (i + 0.5) * TAU / 48; list.push(at(Math.cos(a) * 87, RIM, Math.sin(a) * 87, -a)); walk.post({ x: Math.cos(a) * 87, z: Math.sin(a) * 87, r: 0.63, y0: RIM - 0.2 }); }
    const meshes = o => { const l = []; o.traverse(m => { if (m.isMesh) { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); l.push([prep(g), m.material]); } }); return l; }, a = meshes(fine.object), b = q ? meshes(far.object) : (f => a.map(([, m]) => [m.name === 'gold' ? f.cap : f.shaft]))(farColumn(h, 0.86, 7));
    a.forEach(([g, m], i) => { const f = createField(list, [{ geo: g, mat: m, upto: 34 }, { geo: (b[i] || b[0])[0], mat: m, upto: 400 }], { cell: 10, name: 'rim columns' }); near.add(f.object); parts.push(f); });
    B.add(lathe([[86.0, SKY + 1.4, 0, true], [85.5, SKY + 1.2, 0, true], [85.5, SKY + 0.9, 0.1, true], [85.9, SKY + 0.6, 0.2, true], [85.9, SKY + 0.1, 0.1, true], [86.2, SKY - 0.1, 0.1, true], [86.2, SKY - 1.0, 0, true], [88.4, SKY - 1.0, 0.5, true], [88.4, SKY + 1.4, 0, true]], q ? 192 : 96), pearl, 'rim'); B.add(lathe([[85.885, SKY + 0.52, 0, true], [85.86, SKY + 0.52, 0, true], [85.86, SKY + 0.2, 0, true]], q ? 192 : 96), gold, 'rim');
    const keep = (m, from) => { m.onBeforeCompile = from.onBeforeCompile; m.customProgramCacheKey = from.customProgramCacheKey; m.defines = { ...from.defines }; return m; };
    const star = keep(S.get('gold', { glow: 0 }).clone(), S.get('gold', { glow: 0 })); star.emissive = new THREE.Color(0xe08a24); star.emissiveIntensity = 0.22;
    // the lowest quality paints the far vault in plain colours
    const plain = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness }), night = q ? keep(S.get('lapis', { scale: 0.3 }).clone(), S.get('lapis', { scale: 0.3 })) : plain(0x2346d8, 0.35); if (q) night.color.set(0x2148c4); night.emissive = new THREE.Color(0x1534a8); night.emissiveIntensity = q ? 0.06 : 0.14; night.envMapIntensity = 1;
    const D = K.dome({ radius: DOME, height: CROWN - SKY - 1.2, springY: SKY + 1.2, rings: 9, coffers: 64, oculus: EYE, steps: q ? 3 : 1, depth: 0.55, rib: 0.78, stepW: q ? 0.27 : 0.5, cofferStart: 0.06, cofferEnd: 1.20, ribStone: q ? S.get('pearl', { vein: 0.3, glow: 0, color: 0xb4acb0 }) : plain(0xb4acb0, 0.4), rosette: star, panel: night, wall: 3, exterior: false, detail: high ? 1 : 0 });
    D.object.updateMatrixWorld(true); bowl.add(D.object); { const l = []; D.object.traverse(o => { if (o.isMesh && o.material === star) l.push(o); }); for (const o of l) { const m = new THREE.Mesh(high ? o.geometry : flatStars(o.geometry, 576), o.material); m.applyMatrix4(o.matrixWorld); m.name = 'rosettes'; o.removeFromParent(); near.add(m); } }      // the mirror in the floor does without them
    // round the eye no coffers any more: a crown of lapis strewn with gold stars, held between two gilt rings
    const hh = CROWN - SKY - 1.2, E = (th, ph, o) => V((DOME + o) * Math.cos(ph) * Math.cos(th), SKY + 1.2 + (hh + o) * Math.sin(ph), (DOME + o) * Math.cos(ph) * Math.sin(th)), Nn = (th, ph) => V(-Math.cos(ph) * Math.cos(th) / DOME, -Math.sin(ph) / hh, -Math.cos(ph) * Math.sin(th) / DOME).normalize();
    const p0 = 1.222, p1 = Math.acos(EYE / DOME) - 0.012, crown = new MeshBuilder(); crown.grid(q ? 160 : 80, q ? 10 : 5, (u, v) => { const t = u * TAU, ph = p0 + (p1 - p0) * v; return { p: E(t, ph, -0.12), n: Nn(t, ph) }; }, 0, true); B.add(fixWinding(crown.build()), night, 'crown');
    for (const ph of [p0, p1]) { const c = E(0, ph, -0.12); B.add(lathe([[c.x + 0.35, c.y - 0.25, 0, true], [c.x + 0.35, c.y - 0.45, 0, true], [c.x - 0.35, c.y - 0.30, 0, true], [c.x - 0.35, c.y + 0.1, 0, true]], q ? 160 : 80), star, 'crown'); }
    const sh = new THREE.Shape(); for (let k = 0; k <= 16; k++) { const t = k / 16 * TAU, r = k % 2 ? 0.36 : 1; k ? sh.lineTo(Math.cos(t) * r, Math.sin(t) * r) : sh.moveTo(1, 0); } const sg = high ? prep(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 })) : prep(new THREE.ShapeGeometry(sh).translate(0, 0, 0.16)), rnd = mulberry32(5), list2 = [];
    for (let i = 0; i < 330; i++) { const t = rnd() * TAU, ph = p0 + 0.012 + (p1 - p0 - 0.022) * rnd(), z = 0.10 + 0.62 * Math.pow(rnd(), 3.2), n = Nn(t, ph); list2.push(new THREE.Matrix4().compose(E(t, ph, -0.16), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rnd() * 3)), V(z, z, z))); }
    N.many(sg, star, list2, null, { name: 'stars' });
  }

  // ---------------------------------------------------------------------------------------------------- the floor, black and still, and the one table
  const floors = new THREE.Group(); bowl.add(floors); const ring = (r0, r1, mat, y = 0) => { const m = new THREE.Mesh(flatRing(r0, r1, y, q ? 160 : 96), mat); m.matrixAutoUpdate = false; floors.add(m); return m; };
  const mirrorOn = q > 0, hidden = [ring(13.2, 35, S.core.get('nero', { mirror: mirrorOn, roughness: 0.10 })), ring(12.4, 13.2, gold)]; ring(11.6, 12.4, S.get('lapisfloor')); ring(0, 11.6, S.get('pearlfloor', { slab: null, glow: 0, figure: { kind: 'pentagrid', size: 2.3, line: 0.07 } }));
  for (const r of [16, 24, 33]) B.add(flatRing(r, r + 0.22, 0.012, q ? 160 : 96), gold, 'floor');
  walk.floor({ disc: [0, 0, 33.95] }, 0, { name: 'floor' });
  { const p = new Profile(5.0, 0, 3); for (let i = 0; i < 3; i++) { p.up(0.2).out(-0.45); walk.floor({ disc: [0, 0, 5 - i * 0.45] }, 0.2 * (i + 1), { name: 'step' }); } p.to(0, p.y); B.add(lathe(p, 96), S.core.get('nero', { roughness: 0.16 }), 'floor');
    const t = new Profile(1.0, 0.6, 4); t.up(0.1).cavetto(0.3, -0.35).to(0.6, 1.25).ovolo(0.18, 0.9).to(2.5, 1.46).up(0.10).to(0, 1.56); B.add(lathe(t, 96), S.get('lapis'), 'floor'); B.add(lathe(new Profile(2.5, 1.47, 3).torus(0.10, 0.05).to(2.3, 1.575), 96), gold, 'floor'); walk.post({ x: 0, z: 0, r: 2.58, y0: 0, y1: 2 }); }

  // ---------------------------------------------------------------------------------------------------- the figure in the light
  const fig = cell120({ radius: 20, eye: 1.16, tube: 0.135, arc: high ? 4 : 2, sides: high ? 5 : 3 }), base = S.get('gold', { bump: 0.2 }), gilt = base.clone(), figure = new THREE.Mesh(prep(fig.geometry), gilt);
  gilt.onBeforeCompile = base.onBeforeCompile; gilt.defines = { ...base.defines, TURNING: '' }; { const k = base.customProgramCacheKey; gilt.customProgramCacheKey = () => 'turning-' + k(); } gilt.emissive = new THREE.Color(0xd8862a); gilt.emissiveIntensity = 0.20; figure.position.set(0, 62, 0); figure.rotation.set(0.25, 0.4, 0.1); figure.name = 'figure'; bowl.add(figure);

  // ---------------------------------------------------------------------------------------------------- the tribune, and the high step behind it
  const lampAt = V(0, 0, 0), stackAt = V(0, 0, 0), real = [], boards = [], backs = [], own = new THREE.Group(); near.add(own);
  const robes = lustre(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 })), page = new THREE.MeshStandardMaterial({ color: 0xefe3c8, roughness: 0.8 }), red = new THREE.MeshStandardMaterial({ color: 0x5e0f18, roughness: 0.5 });
  {
    const inside = a => Math.hypot(T.x + Math.cos(a) * T.R, T.z + Math.sin(a) * T.R) > R[4] + 0.6; let g0 = null, g1 = null; for (let i = 0; i < 720; i++) { const a = T.a - Math.PI + i * TAU / 720; if (inside(a)) { if (g0 === null) g0 = a; g1 = a; } }
    rail(T.x, T.z, T.R - 0.28, 0, TAU, T.y + 0.02, inside); walk.floor({ disc: [T.x, T.z, T.R] }, T.y, { name: 'tribune' }); walk.ring({ x: T.x, z: T.z, r: T.R - 0.28, t: 0.24, y0: T.y - 0.3, y1: T.y + 1, gaps: [[g0, g1]], name: 'tribune rail' });
    const under = new Profile(0.3, T.y - 3.4, 6); under.cavetto(1.6, 1.3).to(2.4, T.y - 1.7).cavetto(0.9, 1.6).torus(0.2, 0.08).to(T.R, T.y - 0.45).up(0.45); B.add(lathe(under, high ? 72 : 36).translate(T.x, 0, T.z), pearl, 'rail');
    const disc = new THREE.Mesh(prep(new THREE.CircleGeometry(T.R, 72).rotateX(-Math.PI / 2).translate(T.x, T.y + 0.02, T.z)), S.get('pearlfloor', { slab: null, glow: 0, roughness: 0.2, figure: { kind: 'rays', line: 0.05, origin: [T.x, 0, T.z], ring: { count: 20, r0: 0, depth: 1 } } })); bowl.add(disc);
    for (const [a, b] of [[3.7, 3.85], [1.5, 1.56]]) B.add(prep(new THREE.RingGeometry(a, b, 72).rotateX(-Math.PI / 2).translate(T.x, T.y + 0.032, T.z)), gold, 'rail');
    const m4 = new THREE.Matrix4().compose(V(T.x, T.y + 0.02, T.z), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(74 - T.x + 6, -26 - T.z - 3)), V(1, 1, 1));          // its +z looks back to where one stands
    const add = (geo, mat, m) => { const g = prep(geo); g.applyMatrix4(m ? m4.clone().multiply(m) : m4); N.add(g, mat, 'tribune'); }, on = (x, y, z, ry = 0, rx = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), V(1, 1, 1)), spot = (m, r, y1 = 2) => { const p = V(0, 0, 0).applyMatrix4(m4.clone().multiply(m)); walk.post({ x: p.x, z: p.z, r, y0: T.y - 0.2, y1: T.y + y1 }); return p; };
    const Le = lectern(), Bo = openBook(), turn = on(-0.2, 0, -1.2, 0.5); add(Le.stone, S.get('lapis'), turn); add(Le.top, wood, turn); const lay = turn.clone().multiply(on(0, Le.y + 0.02, 0, 0, Le.slope)); add(Bo.pages, page, lay); add(Bo.cover, red, lay); spot(turn, 0.62);
    const who = turn.clone().multiply(on(0.12, 0, 0.92, Math.PI)), rg = reader({ height: 1.74, segs: high ? 96 : 40, rows: high ? 84 : 36, bend: 1.25 }); { const o = new THREE.Mesh(prep(rg), new THREE.MeshStandardMaterial({ color: 0xcfc2aa, roughness: 0.72 })); o.applyMatrix4(m4.clone().multiply(who)); own.add(o); spot(who, 0.38); }
    const s0 = on(-1.35, 0, -0.9); add(lampStand(2.0), bronze, s0); lampAt.set(-1.35, 2.07, -0.9).applyMatrix4(m4); flames.push({ at: lampAt.toArray(), size: 0.7, k: 1.2, color: 0xffa850 }); spot(s0, 0.18);
    add(merge([box(0.74, 0.07, 0.54), place(box(0.66, 0.36, 0.46), [0, 0.06, 0]), place(box(0.74, 0.05, 0.54), [0, 0.41, 0])]), wood, on(1.35, 0, -0.5, -0.4)); spot(on(1.35, 0, -0.5), 0.5); let y = 0.46; for (let i = 0; i < 5; i++) { const w = 0.10 + (i * 37 % 5) * 0.012; real.push({ m: m4.clone().multiply(on(1.35 + (i % 2) * 0.03, y + w / 2, -0.5, -0.4 + ((i * 7) % 5 - 2) * 0.12)).multiply(new THREE.Matrix4().compose(V(0, 0, 0), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), V(w, 0.62, 0.44))).multiply(new THREE.Matrix4().makeTranslation(0, -0.5, 0)), c: new THREE.Color([0x7c1620, 0x1b3aa0, 0xe0d2b4, 0x1d4a35, 0x16307f][i]) }); y += w; }
    // a free-standing case, books on both its sides
    const sa = -0.452, r0 = 75.9, len = 3.9, e = V(Math.cos(sa), 0, Math.sin(sa)), tn = V(-Math.sin(sa), 0, Math.cos(sa)), f = new THREE.Matrix4().makeBasis(e, UP, tn).setPosition(e.clone().multiplyScalar(r0).setY(T.y)), m = (x, yy, z, sx = 1, ry = 0) => f.clone().multiply(new THREE.Matrix4().compose(V(x, yy, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), V(sx, 1, 1)));
    for (const [ry, z, seed] of [[0, 0, 41], [Math.PI, -1.2, 61]]) { real.push(...[0, 1].flatMap(c => shelve({ length: len / 2 - 0.22, y0: 0.62, rows: 5, seed: seed + c, z: 0, frame: m(ry ? len - 0.14 - c * (len / 2 - 0.03) : 0.14 + c * (len / 2 - 0.03), 0, z, 1, ry) }))); for (let i = 0; i <= 5; i++) boards.push(m(len / 2, 0.62 + i * 0.8, z + (ry ? 0.26 : -0.26), len, ry)); }
    backs.push(m(len / 2, 0.62, -0.6, len));
    const st1 = [place(box(len + 0.3, 0.5, 1.5, { occBottom: 0.3 }), [len / 2, 0, -0.6]), place(box(len + 0.16, 0.12, 1.36), [len / 2, 0.5, -0.6]), place(box(len + 0.2, 0.3, 1.36), [len / 2, 4.64, -0.6]), place(box(len + 0.5, 0.14, 1.66), [len / 2, 4.94, -0.6]), place(box(len + 0.36, 0.1, 1.5), [len / 2, 5.08, -0.6])], g2 = []; for (const x of [0.03, len / 2, len - 0.03]) { st1.push(place(box(0.2, 4.1, 1.24), [x, 0.6, -0.6])); for (const z of [0.03, -1.23]) g2.push(place(box(0.24, 0.16, 0.06), [x, 4.44, z])); } for (const z of [0.09, -1.29]) g2.push(place(box(len + 0.22, 0.05, 0.04), [len / 2, 4.76, z]));
    const s1 = merge(st1), s2 = merge(g2); s1.applyMatrix4(f); s2.applyMatrix4(f); N.add(s1, pearl, 'tribune'); N.add(s2, gold, 'tribune'); stackAt.copy(V(len * 0.5, 3.4, 1.5).applyMatrix4(f)); { const c = V(len / 2, 0, -0.6).applyMatrix4(f); walk.box({ x: c.x, z: c.z, w: len + 0.5, d: 1.62, ry: -sa, y0: T.y - 0.2, y1: T.y + 5.2 }); }
  }
  const step = { y: VIEW.y - 1.65 };
  { // the high step: a case of books one can stand on, 2.55 m up, with the whole bowl before it
    const l = Math.hypot(VIEW.look[0] - VIEW.x, VIEW.look[2] - VIEW.z), fx = (VIEW.look[0] - VIEW.x) / l, fz = (VIEW.look[2] - VIEW.z) / l, W = (f, s) => [VIEW.x + fx * f - fz * s, VIEW.z + fz * f + fx * s], ry = Math.atan2(fx, fz), y0 = T.y, y1 = step.y, F1 = 1.02, F0 = -2.2, s0 = -1.7, s1 = 1.7;       // f forward (inward), s to the right
    const put = (w, h, dd, f, s, y, mat, region = 'step') => { const g = box(w, h, dd); g.rotateY(ry); const p = W(f, s); g.translate(p[0], y, p[1]); B.add(g, mat, region); }, cf = (F0 + F1) / 2, cs = 0, lf = F1 - F0, ls = s1 - s0;
    put(ls + 0.16, 0.42, lf + 0.16, cf, cs, y0, pearl); put(ls, 0.5, lf, cf, cs, y1 - 0.52, pearl); put(ls + 0.2, 0.14, lf + 0.2, cf, cs, y1 - 0.14, pearl); for (const f of [F0 + 0.13, F1 - 0.13]) for (const s of [s0 + 0.13, s1 - 0.13]) put(0.26, 1.64, 0.26, f, s, y0 + 0.4, pearl);
    const wall = (a, b, n, seed) => { const A = W(...a), D = W(...b), o = W(n[0], n[1]), z = W(0, 0); flat.quad(V(A[0], y0 + 0.42, A[1]), V(D[0], y0 + 0.42, D[1]), V(D[0], y0 + 2.04, D[1]), V(A[0], y0 + 2.04, A[1]), V(o[0] - z[0], 0, o[1] - z[1]), 0, Math.hypot(A[0] - D[0], A[1] - D[1]), 0, 1.62, seed); }, i = 0.1;
    wall([F1 - i, s0], [F1 - i, s1], [1, 0], 801); wall([F0 + i, s0], [F0 + i, s1], [-1, 0], 811); wall([F0, s1 - i], [F1, s1 - i], [0, 1], 821); wall([F0, s0 + i], [F1, s0 + i], [0, -1], 831);
    walk.floor({ poly: [W(F0, s0), W(F1, s0), W(F1, s1), W(F0, s1)] }, y1, { name: 'the high step' }); { const c = W(cf, cs); walk.box({ x: c[0], z: c[1], w: ls + 0.16, d: lf + 0.16, ry, y0: y0 - 0.2, y1: y1 - 0.2 }); }
    const m = createMason({ parent: own, walk, occluders: [], mat: pearl }), foot = W(-1.25, s0 - 3.9), head = W(-1.25, s0); m.stair([foot[0], y0, foot[1]], [head[0], y1, head[1]], { width: 1.7, riser: 0.196 });
    for (const [a, b] of [[[F1 - 0.1, s0 + 0.1], [F1 - 0.1, s1 - 0.1]], [[F1 - 0.1, s1 - 0.1], [F0 + 0.1, s1 - 0.1]], [[F0 + 0.1, s1 - 0.1], [F0 + 0.1, s0 + 0.1]], [[F1 - 0.1, s0 + 0.1], [-0.42, s0 + 0.1]]]) m.parapet([W(...a), W(...b)], { y: y1, h: 1.0, t: 0.1 });
    step.foot = W(-1.25, s0 - 4.8); step.on = W(-1.2, -0.6); step.eye = W(0, 0);
  }

  // ---------------------------------------------------------------------------------------------------- places to read, benches, those who read
  const desks = [], benches = [], readers = [];
  { const spots = []; for (let k = 1; k < 6; k++) for (let w = 0; w < 4; w++) for (const b of [1.5, 3, 4.5]) { const a = (w * 6 + b) * TAU / BAYS, r = R[k] - 3.3; if (k === 5 && w === 3 && b > 4) continue; spots.push([a, r, H * k]); }
    for (const [a, r, y] of spots) { desks.push(at(Math.cos(a) * r, y, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)))); walk.box({ x: Math.cos(a) * r, z: Math.sin(a) * r, w: 2.3, d: 1.9, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), y0: y - 0.2, y1: y + 0.9 }); { const p = V(-0.72, 1.35, 0.12).applyMatrix4(desks[desks.length - 1]); flames.push({ at: p.toArray(), size: 0.55, k: 0.8, color: 0xffa850 }); } }
    const leg = x => merge([place(box(0.16, 0.66, 0.72), [x, 0.06, 0]), place(box(0.26, 0.08, 0.92), [x, 0, 0])]), table = merge([place(box(2.2, 0.07, 1.0), [0, 0.74, 0]), place(box(2.0, 0.08, 0.8), [0, 0.68, 0]), leg(-0.8), leg(0.8), place(box(1.5, 0.08, 0.10), [0, 0.24, 0]), ...[-1, 1].map(s => merge([place(box(1.5, 0.06, 0.34), [0, 0.42, s * 0.78]), place(box(0.08, 0.42, 0.28), [-0.6, 0, s * 0.78]), place(box(0.08, 0.42, 0.28), [0.6, 0, s * 0.78])]))]), low = merge([place(box(2.2, 0.12, 1.0), [0, 0.70, 0]), place(box(1.8, 0.7, 0.3), [0, 0, 0])]);
    const f = createField(desks, [{ geo: table, mat: wood, upto: 34 }, { geo: low, mat: wood, upto: q ? 220 : 90 }], { cell: 14, name: 'desks' }); near.add(f.object); parts.push(f);
    const op = openBook(), lg = lampStand(0.52); for (const [g, m] of [[op.pages, page], [op.cover, red], [lg, bronze]]) { g.translate(m === bronze ? -0.72 : 0.18, 0.812, m === bronze ? 0.12 : -0.12); const fl = createField(desks, [{ geo: g, mat: m, upto: 22 }], { cell: 10, name: 'desk things' }); near.add(fl.object); parts.push(fl); }
    for (const a of [0.42, 1.15, 1.99, 2.72, 3.56, 5.86]) benches.push([a, 29.8, 0]); for (let i = 0; i < 12; i++) benches.push([(i + 0.5) * TAU / 12, 89.9, RIM]);
    const bench = merge([place(box(2.9, 0.12, 0.62), [0, 0.36, 0]), ...[-1.05, 1.05].map(x => place(box(0.34, 0.36, 0.5, { occBottom: 0.3 }), [x, 0, 0])), place(box(2.7, 0.05, 0.5), [0, 0.31, 0])]);
    N.many(bench, pearl, benches.map(([a, r, y]) => { walk.box({ x: Math.cos(a) * r, z: Math.sin(a) * r, w: 2.9, d: 0.62, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), y0: y - 0.2, y1: y + 0.5 }); return at(Math.cos(a) * r, y, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))); }), null, { name: 'benches' }); }
  {
    const rnd = mulberry32(77), robe = [0xe9dfcc, 0xcfc4b0, 0x2a3f8c, 0x7a2a22, 0xb58a4a, 0x3a5a48], put = (x, y, z, look, dark) => { if (!walk.stand(x, z, y, 0.02)) return; readers.push({ m: new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, look), V(1, 0.96 + rnd() * 0.08, 1)), c: dark ? new THREE.Color([0x1d2452, 0x4a171b, 0x3a2516, 0x1c2f2a][readers.length % 4]) : new THREE.Color(robe[Math.floor(rnd() * robe.length)]).multiplyScalar(0.9) }); walk.post({ x, z, r: 0.36, y0: y - 0.2, y1: y + 1.8 }); };
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.3 + rnd() * 0.4, dd = i % 3 ? 5.8 + rnd() * 3 : 3.3; put(Math.cos(a) * dd, dd < 4 ? 0.6 : 0, Math.sin(a) * dd, Math.atan2(-Math.cos(a), -Math.sin(a)), true); }
    for (let i = 0; i < 9; i++) { const a = rnd() * TAU, r = i % 2 ? 15 + rnd() * 4.5 : 25.5 + rnd() * 3; if (Math.abs(Math.sin(a * 2)) * r < 4.5) continue; put(Math.cos(a) * r, 0, Math.sin(a) * r, rnd() * TAU); }
    for (let k = 1; k < 6; k++) for (let i = 0; i < 9; i++) { const a = rnd() * TAU, r = i % 3 ? R[k] - 1.3 - rnd() * 0.6 : R[k] - 8.4 + rnd() * 0.5; if (Math.abs(Math.sin(a * 2)) * r < 12) continue; if (k === 5 && a > 5.6) continue; put(Math.cos(a) * r, H * k, Math.sin(a) * r, i % 3 ? Math.atan2(Math.cos(a), Math.sin(a)) + (rnd() - 0.5) : Math.atan2(-Math.cos(a), -Math.sin(a)) + (rnd() - 0.5)); }
    const f = createField(readers, [...(q ? [{ geo: reader({ segs: high ? 108 : 72, rows: high ? 96 : 60 }), mat: robes, upto: 5 }, { geo: reader({ segs: 48, rows: 40 }), mat: robes, upto: 16 }] : [{ geo: reader({ segs: 36, rows: 34 }), mat: robes, upto: 6 }]), { geo: reader({ segs: q ? 22 : 14, rows: q ? 24 : 18 }), mat: robes, upto: q ? 60 : 40 }, { geo: bowed(veiledFigure({ segs: 9, rows: 9 })), mat: robes, upto: 400 }], { cell: 3, name: 'readers' }); near.add(f.object); parts.push(f);
  }

  // ---------------------------------------------------------------------------------------------------- the instanced pieces
  { const p = new Profile(0.30, 0, 2), seg = high ? 12 : 8, a0 = -0.05, a1 = Math.PI + 0.05; p.up(0.10).torus(0.10, 0.03).to(0.20, p.y).to(0.205, 1.6).to(0.17, 4.36); const c = new Profile(0.17, 4.36, 3); c.torus(0.06, 0.03).to(0.18, c.y).cavetto(0.24, 0.10).torus(0.05, 0.02).to(0.0, c.y + 0.07);
    const pier = () => place(box(0.44, 4.81, 0.36), [0, 0, -0.17]), farS = merge([lathe([[0.27, 0, 0, true], [0.27, 0.22, 0, true], [0.20, 0.24, 0, true], [0.17, 4.4, 0, true]], 4, { a0, a1 }), pier()]), farC = lathe([[0.18, 4.4, 0, true], [0.30, 4.74, 0, true], [0.0, 4.8, 0, true]], 4, { a0, a1 });
    const fs = createField(pil, [{ geo: merge([lathe(p, seg, { a0, a1 }), pier()]), mat: pearl, upto: q ? 22 : 12 }, { geo: farS, mat: pearl, upto: 400 }], { cell: 11, name: 'shafts' }), fc = createField(pil, [{ geo: lathe(c, seg, { a0, a1 }), mat: gold, upto: q ? 22 : 12 }, { geo: farC, mat: gold, upto: 400 }], { cell: 11, name: 'capitals' }); bowl.add(fs.object, fc.object); parts.push(fs, fc);
    const g = alcove(); B.many(g.stone, pearl, alc, null, { name: 'alcoves', whole: true }); if (q) B.many(g.gold, gold, alc, null, { whole: true }); else { const f = createField(alc, [{ geo: g.gold, mat: gold, upto: 36 }], { cell: 14, name: 'alcove gold' }); near.add(f.object); parts.push(f); } B.many(g.books, books, alc, null, { whole: true });
    const bowlLamp = merge([lathe(new Profile(0.02, -0.02, 3).cavetto(0.05, 0.13).to(0.16, 0.05).to(0.13, 0.05).to(0.02, 0.0), 10), ...[0, 2.1, 4.2].map(t => { const c0 = cyl(0.006, 0.006, 0.75, 4); c0.rotateX(-0.19); c0.rotateY(t); return place(c0, [Math.sin(t) * 0.14, 0.05, Math.cos(t) * 0.14]); }), place(cyl(0.008, 0.008, 0.6, 4), [0, 0.78, 0])]);
    const fl = createField(hang, [{ geo: bowlLamp, mat: bronze, upto: 20 }], { cell: 10, name: 'hanging lamps' }); near.add(fl.object); parts.push(fl);
    const bp = new Profile(0.085, 0, 3); bp.up(0.05).to(0.05, 0.08).cavetto(0.06, 0.05).torus(0.24, 0.025).cyma(0.2, -0.05).torus(0.05, 0.02).to(0.055, 0.72).ovolo(0.06, 0.03).to(0.085, 0.81); const fb = createField(balus, [{ geo: lathe(bp, high ? 10 : 6), mat: pearl, upto: q ? 26 : 8 }, { geo: lathe([[0.08, 0], [0.05, 0.12], [0.085, 0.32], [0.05, 0.62], [0.08, 0.81]], 5), mat: pearl, upto: q ? 70 : 24 }, { geo: lathe([[0.06, 0], [0.08, 0.32], [0.055, 0.81]], q ? 4 : 3), mat: pearl, upto: 260 }], { cell: 8, name: 'balusters' }); near.add(fb.object); parts.push(fb); N.many(merge([box(0.46, 1.0, 0.46, { occBottom: 0.2 }), place(box(0.58, 0.09, 0.58), [0, 0.98, 0])]), pearl, posts, null, { name: 'posts' });
    const cloth = new THREE.MeshStandardMaterial({ roughness: 0.5, color: 0xffffff }); cloth.name = 'leather'; N.many(bookGeometry(), cloth, real.map(b => b.m), real.map(b => b.c), { name: 'real books' }); N.many(bookBands(), gold, real.map(b => b.m), null, { name: 'real bands' });
    N.many(merge([place(box(1, 0.05, 0.62), [0, 0, 0]), place(box(1, 0.075, 0.03), [0, -0.012, 0.31])]), wood, boards, null, { name: 'boards' }); N.many(box(1, 4.0, 0.03), wood, backs, null, { name: 'backs' }); }
  B.add(flat.build(), books, 'books'); B.flush(); N.flush();

  // ---------------------------------------------------------------------------------------------------- outside: the harbour from above, the sea under the last red
  const dusk = closeDusk(lastLight(st, L.dusk), { below: true }); scene.add(dusk);
  { const sea = new THREE.Mesh(prep(new THREE.RingGeometry(60, 2950, 96, 6).rotateX(-Math.PI / 2)), duskSea(st, { dusk: L.dusk, zenith: L.stage.colors.zenith, mid: L.stage.colors.mid, body: 0x0b1433, lighthouse: [-300, 103 - Q, -240] })); sea.name = 'sea'; sea.position.y = -Q - 0.02; scene.add(sea); }
  const vista = shore(st, { q, far: true }); vista.group.position.y = -Q; vista.group.updateMatrixWorld(true); all.add(vista.group); { const p = sparks(engine, vista.flames.map(f => ({ ...f, at: [f.at[0], f.at[1] - Q, f.at[2]] }))); const g = new THREE.Group(); g.add(p); all.add(g);
    // seen from the rim, and along the axis through the great door; from anywhere else a wall or the rail of the rim hides it
    let late = 0; const show = v => { vista.group.visible = g.visible = v; }; parts.push({ all() { show(true); late = 0.5; }, update(t, dt, camera) { const p = camera.position; if (p.y > 38.2 || Math.abs(p.x) < 14) { late = 0.5; show(true); } else if (vista.group.visible && (late -= dt) <= 0) show(false); } }); }

  floors.name = 'floor'; vista.group.traverse(o => { if (o.isMesh) o.name = 'vista ' + o.name; }); st.sky.object.name = 'sky';
  drawOrder(scene, [[9, /^sky/], [8, /^sea/], [7, /^vista/], [6, /^dome|^crown|^rosettes|^stars|^ lapis/], [5, /^rim |^rim columns/], [4, /^floor/], [3, /^books|^alcoves|^terraces/], [2, /^rings|^ways|^shafts|^capitals|^stair /]]);

  // ---------------------------------------------------------------------------------------------------- light
  const shaft = pour(st, { radius: 11, top: 9.4, height: 111, color: L.pour.color, strength: L.pour.strength, edge: 0.45, comb: 0.75, rays: 9, head: 1.6, headLength: 16, foot: 0.35 }); closePour(shaft, 11, 111); scene.add(shaft);
  const motes = F.motes({ radius: 11, height: 100, count: 2600, beamRadius: 10.5, size: 0.16, intensity: 1.2 }); scene.add(motes); scene.add(sparks(engine, flames));
  const on = R.map((_, k) => { let s = 0; for (let i = 0; i < 24; i++) if (lit(k, i) && i % 6) s += 2 ** i; return s; }), l = L.lamps;
  const tune = { uPour: { value: col3(l.pour) }, uPool: { value: col3(l.pool) }, lGlow: { value: col3(l.glow) }, uLamp: { value: col3(l.alcove) }, uStack: { value: stackAt }, uDesk: { value: lampAt }, uDeskC: { value: col3(l.desk) }, uCool: { value: col3(l.cool) }, uOn: { value: on } };
  const out = L.outside; lampLight(vista.group, { key: 'library-vista', uniforms: { oKey: { value: col3(out.key) }, oSky: { value: col3(out.sky) }, oLamp: { value: col3(out.lamps) }, oDoor: { value: col3(out.door) } }, pars: 'uniform vec3 oKey, oSky, oLamp, oDoor;', glsl: (q ? x => x : softLamps)(`beam( vec3( ${out.sun.join(', ')} ), oKey ); beam( vec3( 0.1, 1.0, 0.25 ), oSky );
      if ( P.z > 90.0 && P.z < 215.0 && abs( P.x ) < 131.0 ) {      // the lamps of the quay, and the light that comes out of the great door
        lamp( vec3( clamp( floor( P.x / 17.0 + 0.5 ), -7.0, 7.0 ) * 17.0, 2.2, 199.0 ), oLamp, 34.0 );
        lamp( vec3( sign( P.x ) * 10.2, 2.2, 111.8 + 15.2 * clamp( floor( ( P.z - 104.2 ) / 15.2 ), 0.0, 5.0 ) ), oLamp, 26.0 );
        beam( vec3( - P.x, 16.0, 40.0 - P.z ), oDoor * ( 1.0 - smoothstep( 0.6, 1.2, abs( P.x ) / ( 4.45 + max( P.z - 100.0, 0.0 ) * 0.17 ) ) ) * 46.0 / ( P.z - 20.0 ) );
      }`) });
  const general = { key: 'library', uniforms: tune, pars: 'uniform vec3 uPour, uPool, lGlow, uLamp, uDesk, uDeskC, uStack, uCool; uniform float uOn[6]; bool lampOn( int k, float i ){ float b = floor( uOn[k] / exp2( i ) ); return b - 2.0 * floor( b * 0.5 ) > 0.5; } float soften( vec3 d, float s ){ float q = dot( d, d ); return q / ( q + s ); }',
    glsl: `
      float r = max( length( P.xz ), 0.01 ), inC = 1.0 - smoothstep( 9.2, 11.4, r );
      if ( inC > 0.0 ) beam( vec3( 0.0, 1.0, 0.0 ), uPour * inC );
      vec3 dq = vec3( 0.0, 0.1, 0.0 ) - P; float q2 = dot( dq, dq ); if ( P.y > 0.3 ) beam( dq, uPool * ( P.y / sqrt( q2 ) ) / ( q2 + 60.0 ) );
      if ( r > 11.0 ) beam( vec3( - P.x / r, ( 34.0 - P.y ) * 0.012, - P.z / r ), lGlow * smoothstep( 11.0, 22.0, r ) / ( r + 8.0 ) );
      beam( vec3( P.x / r, 0.7, P.z / r ), uCool );                                                  // the evening that comes in through the ring of sky, on the shaded side
      // which ring's lamps: the height tells it (a terrace lies before the ring that stands on it), so no edge of light falls across a floor
      bool north = - P.z > abs( P.x ), slot = min( abs( P.x ), abs( P.z ) ) < 5.4 && r > 23.0;
      if ( P.y < 39.5 && r > 17.5 && r < 88.0 && ( north || ! ( slot && min( abs( P.x ), abs( P.z ) ) < 4.1 ) ) ) {
        int k = int( clamp( floor( ( P.y + 0.25 ) / 6.5 ), 0.0, 5.0 ) ); float rk = 34.0 + 10.0 * float( k ), i0 = floor( atan( P.z, P.x ) / 0.26179939${high ? ' + 0.5' : ''} ), into = north ? smoothstep( 0.5, 7.0, abs( P.x ) ) : 1.0;
        for ( float j = ${high ? '-1.0' : '0.0'}; j < 1.5; j++ ) { float i = mod( i0 + j, 24.0 ), a = i * 0.26179939; if ( lampOn( k, i ) ) { vec3 la = vec3( cos( a ) * ( rk + 0.2 ), 6.5 * float( k ) + 3.5, sin( a ) * ( rk + 0.2 ) ); lamp( la, uLamp * ( 1.15 * into * soften( la - P, 0.9 ) ), 17.0 ); } }
      }
      if ( north && r > 21.0 && abs( P.x ) < 15.0 ) { float n = clamp( floor( ( - P.z - 26.4 ) / 10.0 + 0.5 ), 0.0, 5.0 ); vec3 la = vec3( sign( P.x ) * 3.4, 6.5 * n + 3.9, - 25.6 - 10.0 * n ); lamp( la, uLamp * ( 0.55 * ( 1.0 - smoothstep( 4.5, 15.0, abs( P.x ) ) ) * soften( la - P, 0.5 ) ), 18.0 ); }
      else if ( slot && ! north ) {
        float along = max( abs( P.x ), abs( P.z ) ), n0 = floor( ( along - 39.0 ) / 9.0 ); bool z = abs( P.z ) > abs( P.x );
        for ( float n = n0; n < n0 + 1.5; n++ ) { float a = 39.0 + 9.0 * clamp( n, 0.0, 6.0 ); if ( n < 0.0 || n > 6.0 ) continue; vec2 at2 = z ? vec2( sign( P.x ) * 2.5, sign( P.z ) * a ) : vec2( sign( P.x ) * a, sign( P.z ) * 2.5 ); lamp( vec3( at2.x, 3.4, at2.y ), uLamp * ( P.x < - 24.0 ? 0.25 : 0.5 ), 15.0 ); }
      }
      #ifdef TURNING
        totalEmissiveRadiance += vec3( 1.0, 0.58, 0.20 ) * 0.95 * ( 1.0 - smoothstep( 8.0, 12.5, r ) );       // what the pour strikes burns
      #endif
      lamp( uDesk, uDeskC, 14.0 ); lamp( uStack, uDeskC * 0.55, 6.0 );` }; if (!q) { bowl.traverse(o => { if (o.isMesh && o.material.name === 'nero') lampLight(o, general); }); general.glsl = softLamps(general.glsl); }      // (the black floor keeps its glints)
  for (const o of [bowl, ...all.children]) if (o !== vista.group) lampLight(o, general);

  // ---------------------------------------------------------------------------------------------------- the ways through it
  const P2 = (a, r, y) => [Math.cos(a) * r, Math.sin(a) * r, y], span = (a0, a1, r, y, n) => Array.from({ length: n + 1 }, (_, i) => P2(a0 + (a1 - a0) * i / n, r, y)), nets = [span(0, TAU, 22, 0, 16)];
  for (const w of [EAST, SOUTH, WEST]) nets.push([P2(wayAngle(w), 22, 0), P2(wayAngle(w), 32, 0), P2(wayAngle(w), 60, 0), P2(wayAngle(w), 88, 0)]);
  const up = [P2(wayAngle(NORTH), 22, 0)]; for (let k = 0; k < 6; k++) { const f = flight(k); up.push([0, -f.r0 + 0.3, f.y0], [0, -f.r1 - 0.8, f.y1]); } up.push([0, -89, RIM]); nets.push(up, span(-Math.PI / 2, 1.5 * Math.PI, 89, RIM, 48).map((p, i) => i % 48 ? p : [0, -89, RIM]));
  for (let k = 1; k < 6; k++) for (const s of [-1, 1]) { const y = H * k, r = R[k - 1] + 3.4, end = Math.asin(6.2 / r), start = Math.asin(7.5 / r), a = i => -Math.PI / 2 + s * i, z = landing(k), n = Math.round(1.25 * r / 9), line = [[0, -(z.r0 + 0.8), y], [s * 5.6, -(z.r0 + 0.95), y]];
    if (k === 5 && s > 0) line.push(...span(a(start), -0.62, r, y, n - 2), P2(-0.56, 81.9, y), P2(-0.47, 82, y), P2(-0.40, 82, y), P2(-0.385, 77, y), P2(-0.30, 77, y), P2(-0.24, 75.4, y), [step.foot[0], step.foot[1], y], P2(-0.12, 79, y)); else line.push(...span(a(start), a(Math.PI / 2 - end), r, y, n)); nets.push(line); }
  nets.push([P2(-0.385, 77, T.y), P2(-0.40, 75.6, T.y), [T.x + 0.9, T.z + 1.9, T.y]], [[step.foot[0], step.foot[1], T.y], [step.on[0], step.on[1], step.y]]); { const s = P2(0, 22, 0); nets.push([s, [6.6, 0, 0], [3.5, 0, 0.6]]); }
  roads(walk, nets); if (walk.net.lost.length) console.warn('library: roads that are not open', JSON.stringify(walk.net.lost));

  // ---------------------------------------------------------------------------------------------------- what one can step up to
  const SHELF = 3.3 * TAU / BAYS, seatA = 2.72, dk = (() => { const a = (3 * 6 + 1.5) * TAU / BAYS, r = R[2] - 3.3; return { a, r, x: Math.cos(a) * r, z: Math.sin(a) * r, y: H * 2 }; })(), look = (x, z, y, tx, ty, tz, fov, more) => ({ pos: [x, y + 1.65, z], look: [tx, ty, tz], fov, ...more });
  const stops = [
    { id: 'table', title: 'The one table', note: 'The catalogue of the library will lie on this table, under the light; it is not connected yet, and the table is empty.', at: [0, 1.4, 0], size: [5, 1.4, 5], focus: look(11.2, 9.0, 0, 0, 3.4, 0, 62) },
    { id: 'figure', title: 'The turning figure', sub: 'the shadow of the 120-cell', note: 'Six hundred corners and twelve hundred edges of a body with four dimensions, as its shadow falls into three; it turns once in ten minutes. One day it will show how the books belong together; it shows nothing yet.', at: [0, 62, 0], size: [36, 36, 36], label: false, focus: look(19, 15.5, 0, 0, 40, 0, 74) },
    { id: 'high-step', title: 'The high step', note: 'From here the whole bowl lies open: five terraces, one hundred alcoves, and the light in the middle.', at: [VIEW.x + 0.2, step.y + 0.6, VIEW.z], size: [3, 1.2, 3], focus: { pos: [VIEW.x, VIEW.y, VIEW.z], look: VIEW.look, fov: VIEW.fov } },
    { id: 'open-book', title: 'The open book', note: 'A page of the vault will open on this desk when a book is asked for; it is not connected yet, and the page is blank.', at: (() => { const p = V(-0.2, 1.1, -1.2).applyMatrix4(new THREE.Matrix4().compose(V(T.x, T.y, T.z), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(74 - T.x + 6, -26 - T.z - 3)), V(1, 1, 1))); return [p.x, p.y, p.z]; })(), size: [1.3, 0.6, 1.0], lift: 0.8, focus: look(...P2(-0.392, 75.7).slice(0, 2), T.y, T.x - 0.9, T.y + 1.0, T.z + 0.6, 58) },
    { id: 'shelves', title: 'The closed books', note: 'Every book here is closed and blank. When the vault is connected, each will stand for one note of the second brain.', at: (() => { const p = P2(SHELF, 33.6); return [p[0], 2.6, p[1]]; })(), size: [3, 3.4, 1.4], focus: (() => { const p = P2(SHELF - 0.02, 31.0), t = P2(SHELF + 0.012, 34); return look(p[0], p[1], 0, t[0], 2.3, t[1], 60); })() },
    { id: 'reading-place', title: 'A place to read', seat: true, note: 'Sit down; the lamp is lit. Nothing is laid out here yet.', at: [dk.x, dk.y + 0.9, dk.z], size: [2.2, 0.9, 1], focus: { pos: [Math.cos(dk.a) * (dk.r + 0.80), dk.y, Math.sin(dk.a) * (dk.r + 0.80)], look: [0, 14, 0], fov: 64 } },
    { id: 'floor-bench', title: 'The bench in the round', seat: true, note: 'A seat on the round floor, with the light in front and the terraces rising behind it.', at: [Math.cos(seatA) * 29.8, 0.5, Math.sin(seatA) * 29.8], size: [2.9, 0.6, 1.0], focus: { pos: [Math.cos(seatA) * 29.7, 0, Math.sin(seatA) * 29.7], look: [6, 30, -4], fov: 72 } },
    { id: 'rim', title: 'The rim', note: 'Thirty-nine metres up, under the columns that carry the dome: the bowl on one side, the sea on the other.', at: P2(-2.35, 84.3, 0).slice(0, 2).toSpliced(1, 0, RIM + 0.8), size: [3, 1.6, 3], focus: (() => { const p = P2(-2.3265, 85.0); return look(p[0], p[1], RIM, 20, 20, 21, 74); })() },
    { id: 'harbour', title: 'The harbour from above', note: 'The quay, the palms and the ship that waits, as one sees them from the rim.', at: P2(1.77, 90.8, 0).slice(0, 2).toSpliced(1, 0, RIM + 0.9), size: [3, 1.4, 1.4], focus: (() => { const p = P2(1.70, 90.1); return { pos: [p[0], RIM + 1.78, p[1]], look: [6, 9, 215], fov: 66, hold: true }; })() },
    { id: 'second-library', title: 'The second library', note: 'A small round house on the hill for the books that have no place yet. One window is lit; there is no way up to it yet.', at: P2(-0.62, 90.8, 0).slice(0, 2).toSpliced(1, 0, RIM + 0.9), size: [1.4, 1.4, 3], focus: (() => { const p = P2(-0.60, 90.1); return { pos: [p[0], RIM + 1.78, p[1]], look: [262, 146, -200], fov: 40, hold: true }; })() },
  ];
  const mirror = mirrorOn ? createMirror(engine, S.core, { y: 0.004, scale: 0.5, hide: hidden, only: [st.sky.object, dusk, bowl, shaft] }) : null, fr = new THREE.Frustum(), pm = new THREE.Matrix4(), round = new THREE.Sphere(V(0, 0, 0), 35.2); const seen = new Float32Array(16); let fresh = true, first = true, rest = 0;
  return {
    stage: st, walk, occluders, parts, look: { ...NIGHT_LOOK }, tune, spawn: { at: [0, 78], look: [0, 16, 0] },
    arrivals: { quay: { at: [0, 84], look: [0, 16, 0] }, court: { at: [86, 0], look: [0, 14, 0] } },
    views: { 'a-library-1': { pos: [VIEW.x, VIEW.y, VIEW.z], look: VIEW.look, fov: VIEW.fov } }, stops,
    doors: [{ to: { half: 'quay' }, at: [0, 0, 95.4], out: [0, -1], r: 4.3, stand: 7, w: 5, h: 6, title: 'The harbour' }, { to: 'court', at: [END - 2.0, 0, 0], out: [-1, 0], r: 1.0 }],
    ways: { floor: [[0, 60], [14, 20], [22, 0], [4, 2.0, 0.6], [-20, -6], [-88, 0], [-20, 8]], east: [[20, 4], [88, 0]], terraces: [[0, -24], [0, -35.2, 6.5], [30, -24, 6.5], [0, -45.2, 13], [-36, -30, 13], [0, -55.2, 19.5], [40, -45, 19.5], [0, -65.2, 26], [-48, -50, 26], [0, -75.2, 32.5]], tribune: [[0, -75.2, 32.5], [T.x + 0.9, T.z + 1.9, T.y], [step.foot[0], step.foot[1], T.y], [step.on[0], step.on[1], step.y]], rim: [[0, -89, RIM], P2(0, 89, RIM), P2(Math.PI / 2, 89, RIM), P2(Math.PI, 89, RIM), [0, -89, RIM]] },
    update(t, dt, camera) {
      st.update(t, dt, camera); figure.rotation.y = 0.4 + t * TAU / 600;
      if (mirror) { fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); pm.elements.forEach((v, i) => { if (Math.abs(v - seen[i]) > 1e-4) { fresh = true; seen[i] = v; } }); if ((fresh || ++rest % 4 === 0) && (first || fr.intersectsSphere(round))) { mirror.render(camera, scene); first = false; } fresh = false; }      // while one stands still the floor's picture is drawn anew every fourth frame only
    },
    async afterPlace() { if (mirror) S.uniforms.uMirrorOn.value = 0; ownEnvironment(engine, st, [44, 24, 30], L.environment, [motes, vista.group]); if (mirror) mirror.warm(engine.camera, scene); stillShadows(engine); fresh = first = true; },
  };
}
