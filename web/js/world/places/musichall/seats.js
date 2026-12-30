// THE SEATS: seven rows of pearl on three sides, the small stairs between the wedges, the great stair one comes down by, its two broad cheeks, and the lamps.
import { V, lerp, mesh, instanced } from '../mystics-tools.js';
import { MeshBuilder, Profile, lathe, merge, fixWinding } from '../../../core/geo.js';
import { THREE, sparks } from '../common.js';
import { SR0, RUN, RISE, ROWS, TOP, WED, S0, S1, ST, SOUTH, TAU, RO, FLIGHT, CHEEK, cheekTop, flight, polar } from './plan.js';

/** The side of a stepped body at angle a, looking along `s` times the turn: one upright strip for every step, each down to the floor of the one before. */
function side(mb, a, s, steps, r1, occ = 0.35) {
  const c = V(Math.cos(a), 0, Math.sin(a)), t = V(-Math.sin(a) * s, 0, Math.cos(a) * s), N = t.clone().multiplyScalar(0.7).addScaledVector(c, -0.7), P = (r, y, o) => mb.v(c.x * r, y, c.z * r, N.x, 0.12, N.z, o); let y0 = 0;      // the light comes from the middle and would only graze these faces: they lean a little toward it
  for (const [r, y] of steps) { mb.quad(P(r, y0, occ), P(r1, y0, occ), P(r1, y, 0.05), P(r, y, 0.05)); y0 = y; }
}

export function buildSeats(engine, st, put, q, H, stone, black) {
  const { L } = st, top = RO + 0.25, g = [], seg = q === 2 ? 40 : q ? 26 : 14;
  { // the rows: a nose, a hollow under it, a step
    const pts = [[13.9, TOP, 0.05, true]];
    for (let k = ROWS - 1; k >= 0; k--) { const r = SR0 + k * RUN, y = (k + 1) * RISE; if (q) pts.push([r + 0.02, y, 0, true], [r, y - 0.02, 0, true], [r, y - 0.075, 0, true], [r + 0.05, y - 0.095, 0.35, true], [r + 0.13, y - RISE * 0.55, 0.45, false], [r + 0.10, y - RISE + 0.005, 0.6, true]); else pts.push([r, y, 0, true], [r, y - 0.075, 0, true], [r + 0.10, y - 0.12, 0.45, true], [r + 0.10, y - RISE + 0.005, 0.6, true]); if (k) pts.push([r - 0.25, y - RISE, 0.1, false]); }
    const ends = new MeshBuilder(), rows = Array.from({ length: ROWS }, (_, k) => [SR0 + k * RUN + 0.001, (k + 1) * RISE - 0.0005]);
    for (let i = 0; i < WED; i++) { const h = 0.05, a = flight(i) + (i ? h : 0), b = flight(i + 1) - (i < WED - 1 ? h : 0); g.push(lathe(pts, seg, { a0: a, a1: b })); if (i) side(ends, a, -1, rows, 13.9); if (i < WED - 1) side(ends, b, 1, rows, 13.9); }
    // the small stairs: two steps to a row, with sides of their own
    const steps = Array.from({ length: 2 * ROWS }, (_, k) => [SR0 + k * RUN / 2 - 0.12, (k + 1) * RISE / 2]);
    for (let i = 1; i < WED; i++) { const c = flight(i), p = [[13.9, TOP - 0.002, 0, true]]; for (let k = 2 * ROWS - 1; k >= 0; k--) { const [r, y] = steps[k], e = k === 2 * ROWS - 1 ? 0.002 : 0; p.push([r, y - e, 0, true], [r, y - RISE / 2, 0.4, true]); } g.push(lathe(p, 4, { a0: c - FLIGHT, a1: c + FLIGHT })); side(ends, c - FLIGHT, -1, steps, 13.6, 0.2); side(ends, c + FLIGHT, 1, steps, 13.6, 0.2); }
    g.push(fixWinding(ends.build()));
  }
  { // the great stair, as wide as a wedge
    const p = [[13.9, TOP - 0.002, 0.1, true]], n = 3 * ROWS; for (let k = n - 1; k >= 0; k--) { const r = SR0 + k * RUN / 3 + 0.02, y = (k + 1) * RISE / 3 - (k === n - 1 ? 0.002 : 0); p.push([r, y, 0, true], [r, y - 0.03, 0, true], [r + 0.02, y - 0.03, 0.3, true], [r + 0.02, y - RISE / 3, 0.55, true]); }
    g.push(lathe(p, seg, { a0: SOUTH - ST + 0.02, a1: SOUTH + ST - 0.02 })); }
  { // its cheeks: broad ramped rails with a worked edge, closed at both ends
    const mb = new MeshBuilder(), N = q ? 24 : 12, R0 = 7.75; for (const s of [-1, 1]) {
      const at = i => { const r = lerp(R0, CHEEK, i / N); return [r, cheekTop(r)]; }, P = (r, y, d) => { const a = SOUTH + s * ST + d / r; return V(r * Math.cos(a), y, r * Math.sin(a)); }, up = V(0, 1, 0), t = V(1, 0, 0), w = 0.495, o = 0.04, h = 0.10;
      for (let i = 0; i < N; i++) { const [r0, y0] = at(i), [r1, y1] = at(i + 1); mb.flat(P(r0, y0, -w), P(r1, y1, -w), P(r1, y1, w), P(r0, y0, w), undefined, 0, up);
        for (const e of [-1, 1]) { const T = t.clone().multiplyScalar(-e); mb.flat(P(r0, y0 - h, e * w), P(r1, y1 - h, e * w), P(r1, y1, e * w), P(r0, y0, e * w), undefined, 0, T); mb.flat(P(r0, y0 - h, e * w), P(r1, y1 - h, e * w), P(r1, y1 - h, e * (w - o)), P(r0, y0 - h, e * (w - o)), [0.3, 0.3, 0.6, 0.6], 0, V(0, -1, 0)); mb.flat(P(r0, 0, e * (w - o)), P(r1, 0, e * (w - o)), P(r1, y1 - h, e * (w - o)), P(r0, y0 - h, e * (w - o)), [0.4, 0.4, 0.25, 0.25], 0, T); } }
      for (const [i, z] of [[0, -1], [N, 1]]) { const [r, y] = at(i), T = V(0, 0, z), rr = r + z * 0.03; mb.flat(P(r, 0, -w + o), P(r, 0, w - o), P(r, y - h, w - o), P(r, y - h, -w + o), [0.4, 0.4, 0.2, 0.2], 0, T); mb.flat(P(rr, y - h, -w), P(rr, y - h, w), P(rr, y, w), P(rr, y, -w), undefined, 0, T); mb.flat(P(rr, y, -w), P(rr, y, w), P(r, y, w), P(r, y, -w), undefined, 0, up); mb.flat(P(rr, y - h, -w), P(rr, y - h, w), P(r, y - h, w), P(r, y - h, -w), undefined, 0, V(0, -1, 0)); }
    }
    g.push(mb.build()); }
  // the walk under the columns, whole all the way round, and on through the windows
  g.push(lathe([[top, TOP, 0.05, true], [13.62, TOP, 0, true]], q === 2 ? 144 : q ? 96 : 60));
  const all = mesh(merge(g), stone); all.name = 'seats'; put(all);
  { const pts = [[SR0 + 0.02, 0.10, 0, true], [SR0 - 0.10, 0.10, 0, true], [SR0 - 0.10, 0, 0.3, true]]; put(mesh(lathe(pts, q ? 120 : 60, { a0: S0 + 0.065, a1: S1 - 0.065 }), black)); }
  // two lines of gold round the walk, and a band of black between them
  put(mesh(lathe([[17.30, TOP + 0.004, 0, true], [16.94, TOP + 0.004, 0, true]], q ? 128 : 64), black, { cast: false }));
  put(mesh(merge([[17.36, 17.30], [16.94, 16.88]].map(([a, b]) => lathe([[a, TOP + 0.006, 0, true], [b, TOP + 0.006, 0, true]], q ? 128 : 64))), L.get('gold'), { cast: false }));

  // ---- small flames on gold cups, along the stairs
  const fl = []; for (let i = 0; i <= WED; i++) for (const k of [0, 2, 4, 6]) { if (i === 0 || i === WED) continue; const a = flight(i) + 0.078, r = SR0 + k * RUN + 0.42, y = (k + 1) * RISE; fl.push([r * Math.cos(a), y, r * Math.sin(a)]); }
  for (const s of [-1, 1]) for (const k of [0, 2, 4, 6]) { const r = Math.min(CHEEK - 0.3, SR0 + k * RUN + 0.05), [x, z] = polar(SOUTH + s * ST, r); fl.push([x, cheekTop(r) + 0.004, z]); }
  const p = new Profile(0.05, 0, 3); p.up(0.02).to(0.02, 0.05).up(0.05).ovolo(0.05, 0.05).to(0.04, 0.12); put(instanced(lathe(p, q ? 14 : 8), L.get('gold'), fl.map(f => new THREE.Matrix4().setPosition(...f)), { cast: false }));
  const flames = sparks(engine, fl.map(f => ({ at: [f[0], f[1] + 0.17, f[2]], size: 0.55, color: H.lamps, k: H.lamp })), { halo: 0.22, heart: 0.10 }); put(flames);
  void TAU; return { seats: all, flames, lamps: fl };
}
