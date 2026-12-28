// THE BUILDING "curve": a white table under a sheet of night that sixteen thin posts hold up by its rim.  The sheet sinks toward the middle and ends in a throat over the
// altar: it has the very shape of space round a heavy star (Flamm's paraboloid, 2·sqrt(rs·(r - rs))), and the planets that go round under it keep Kepler's time.
// No walls.  Made for Einstein; anybody who thinks about fields could take it.
import { THREE, V, TAU, bez, box, band, chain, heap, hoop, lerp, limb, mesh, prep, spin, star, starsOn, terrace } from './parts.js';
import { chapels, climb, gates, glassFloor, hides, plinths, round, slab } from './lay.js';
import { answer, column, lead } from './light.js';
import { setAltar, setPersona } from './keep.js';
import { goldPlate, goldWords } from './lib.js';

const N = 16, RIM = 17.2, RS = 1.55, FL = 1.3, THROAT = 7.2;
/** The height of the sheet at r metres from the middle.  Pure: the shape of space round a mass whose own radius is RS. */
export const sheet = r => THROAT + 1.22 * Math.sqrt(4 * RS * Math.max(0, r - RS));
/** Turns a second at r, by Kepler: the square of the time goes with the cube of the way. */
export const kepler = (r, k = 0.055) => k * (6 / r) ** 1.5;

export function raise(T) {
  const { FX, q, light } = T, H = heap(T, { deep: s => s.get('pearl', { color: 0x14246a, vein: 0.25, lustre: 1.1, roughness: 0.24, glow: 0.42, glowColor: 0x2446c8 }), star1: s => s.get('pearl', { color: 0xfff0d6, vein: 0, glow: 2.2, glowColor: 0xffce86 }) }), size = { w: 2.8, h: 4.2, d: 3.3 }, R = 19.4, Rc = 14.0;
  H.put(terrace(R, FL, { kind: 'white' })); const stepsEnd = climb(T, { edge: R, FL, w: 6, on: (x, z) => Math.hypot(x, z) < R }); H.add('gold', hoop(R + 0.03, 0.045, 160), 0, FL - 0.06, 0);

  // ---- the sheet: night below, white above, and on it the lines of a grid that was even before the star came
  const f = v => { const r = RS + 0.02 + (RIM - RS) * v ** 1.6; return [r, sheet(r)]; }; H.add('deep', spin(f, { segs: 128, nv: q ? 44 : 26, inside: false }), 0, FL, 0); H.add('white', spin(v => { const [r, y] = f(v); return [r, y + 0.16 + 0.1 * v]; }, { segs: 112, nv: 30, inside: true }), 0, FL, 0);
  const yR = sheet(RIM); H.add('white', spin(chain(bez([RIM - 0.25, yR - 0.10], [RIM + 0.1, yR - 0.22], [RIM + 0.5, yR - 0.2], [RIM + 0.62, yR + 0.12]), bez([RIM + 0.62, yR + 0.12], [RIM + 0.62, yR + 0.4], [RIM + 0.3, yR + 0.46], [RIM - 0.1, yR + 0.28])), { segs: 160, nv: 12 }), 0, FL, 0); H.add('gold', hoop(RIM + 0.64, 0.06, 160), 0, FL + yR + 0.12, 0); H.add('gold', hoop(RS + 0.05, 0.10, 64), 0, FL + THROAT + 0.03, 0);
  { let s = 0, r = RS; const rings = []; while (r < RIM - 0.4) { const d = 0.05; s += d * Math.sqrt(1 + 1.22 * 1.22 * RS / Math.max(0.05, r - RS + d)); r += d; if (s >= 1.7) { s = 0; rings.push(r); } } for (const x of rings) H.add('gold', hoop(x, 0.026, q ? 128 : 72, 5), 0, FL + sheet(x) - 0.03, 0);
    for (let k = 0; k < 32; k++) { const a = k / 32 * TAU, c = Math.cos(a), z = Math.sin(a), p = []; for (let i = k % 2 ? 7 : 0; i <= 26; i++) { const [x, y] = f(i / 26); p.push(V(c * x, FL + y - 0.03, z * x)); } H.add('gold', limb(p, 0.022, 4)); } }
  { const l = starsOn(v => f(lerp(0.2, 1, v)), q ? 420 : 160, 5, { from: 0.02, to: 0.96, size: 0.085 }), e = 0.02; H.many({ star1: star(4, 0.28) }, l.map(m => { const p = V().setFromMatrixPosition(m), s = m.getMaxScaleOnAxis(), r = Math.hypot(p.x, p.z), sl = (sheet(r + e) - sheet(r - e)) / 2 / e, n = V(p.x / r * sl, -1, p.z / r * sl).normalize(); p.y = FL + sheet(r) - 0.05; return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n), V(s, s, s)); }), { cast: false }); }

  // ---- what holds it: thin posts that lean a little outward, each with a gold foot and a fork at the top
  for (let k = 0; k < N; k++) {
    const a = Math.PI / 2 + (k + 0.5) * TAU / N, c = Math.cos(a), z = Math.sin(a), r0 = 16.3, r1 = RIM - 0.35, top = FL + sheet(r1) - 0.05, P = t => V(c * lerp(r0, r1, t), lerp(FL, top, t), z * lerp(r0, r1, t)); H.add('white', limb([P(0), P(0.35), P(0.8), P(0.93)], [0.34, 0.25, 0.19, 0.17], 14)); H.add('gold', limb([P(0), P(0.018)], 0.42, 16)); H.add('gold', limb([P(0.80), P(0.806)], 0.24, 14));
    for (const e of [-1, 1]) { const b = a + e * 0.10, tip = V(Math.cos(b) * r1, top, Math.sin(b) * r1); H.add('white', limb([P(0.80), P(0.88).lerp(tip, 0.25), tip], [0.15, 0.13, 0.10], 10)); } T.colliders.push({ type: 'circle', x: c * r0, z: z * r0, r: 0.5 });
  }

  T.occluders.push({ type: 'ring', x: 0, z: 0, r: (RIM + 6) / 2, t: (RIM - 6) / 2, y0: FL + sheet(6), y1: FL + sheet(6) + 0.8, gaps: [] });

  // ---- white houses with flat roofs, and between them boards of slate
  chapels(T, H, round(Rc, N), { size, y: FL, style: 'cube', roof: 'white', stand: 3.4, free(p, k) { if (k % 2) { slab(T, H, { ...p, x: p.x * 1.02, z: p.z * 1.02 }, { w: 3.0, h: 3.3, face: 'dark', stone: 'white' }); return; } H.add('white', box(2.4, 0.46, 0.7), p.x * 1.08, FL, p.z * 1.08, p.rot); H.add('gold', box(2.42, 0.04, 0.72), p.x * 1.08, FL + 0.46, p.z * 1.08, p.rot); T.colliders.push({ type: 'circle', x: p.x * 1.08, z: p.z * 1.08, r: 0.8 }); } });
  { const w = goldPlate(T, goldWords('E = mc²', 512, 160, { size: 130 }), 2.5, 0.78, 1.2); w.position.set(0, FL + 0.017, 11.6); w.rotation.x = -Math.PI / 2; T.kept.add(w); }

  // ---- the floor: the same grid, bent round the altar as it is drawn from above
  for (let k = 0; k < 9; k++) { const r = 2.6 + 0.62 * k + 0.075 * k * k; H.add('gold', band(r, r + 0.045), 0, FL + 0.012, 0); } for (let k = 0; k < 32; k++) { const g = prep(new THREE.PlaneGeometry(8.6, 0.022).rotateX(-Math.PI / 2)); g.translate(7.1, FL + 0.011, 0); H.add('gold', g, 0, 0, 0, -k / 32 * TAU); }

  // ---- the planets, in Kepler's time; the light that falls through the throat
  const balls = [[3.4, 0.17, 'copper'], [5.4, 0.26, 'sand'], [7.6, 0.28, 'blue'], [9.9, 0.21, 'copper'], [13.2, 0.55, 'rose']].map(([r, s, k], i) => { const g = new THREE.Group(); g.add(mesh(prep(new THREE.SphereGeometry(s, 28, 18)), H.mat(k), { cast: false })); if (i === 4) g.add(mesh(hoop(s * 1.75, 0.03, 48, 5).rotateX(0.35), H.mat('gold'), { cast: false })); if (i === 2) { const m = mesh(prep(new THREE.SphereGeometry(0.075, 14, 10)), H.mat('white'), { cast: false }); m.position.set(0.52, 0.1, 0); g.add(m); } T.kept.add(g); return { g, r, s, a: i * 1.9 }; });
  const slope = r => Math.atan((sheet(r + 0.05) - sheet(r - 0.05)) / 0.1), speed = { k: 1, want: 1 }; T.orbits = speed; T.updaters.push((t, dt) => { speed.k += (speed.want - speed.k) * Math.min(1, dt); for (const b of balls) { b.a += kepler(b.r) * TAU * dt * speed.k; const s = slope(b.r), d = b.s + 0.05, x = b.r + Math.sin(s) * d; b.g.position.set(Math.cos(b.a) * x, FL + sheet(b.r) - Math.cos(s) * d, Math.sin(b.a) * x); b.g.rotation.y = -b.a * 3; } });
  lead(T, { from: [0, FL + THROAT + 5, 0], to: [0, FL, 0], r: 2.0, k: 17, color: 0xffe0ae, soft: 0.45, near: 0.8 }); const beam = column(T.st, { radius: 1.85, top: 0.95, height: THROAT + 5, color: light, strength: 0.26 }); beam.position.y = FL; T.kept.add(beam); const sun = FX.glow({ color: 0xffd9a0, size: 7.5, intensity: 0.34 }); sun.position.set(0, FL + THROAT + 0.4, 0); T.kept.add(sun);
  T.where = 'where space itself comes down to it'; setAltar(T, { at: [0, FL, 0], stand: 5.6 }); setPersona(T, { at: [-3.9, FL, -1.8], toward: [0.5, 14] }); H.done(T.building, 'curve'); glassFloor(T, { R: 12.4, FL: FL + 0.004, color: 0x0d1840, hide: [beam, sun] }); gates(T); plinths(T, [[-4.4, FL, 14.6], [4.4, FL, 14.6]]);
  const posts = []; for (let k = 0; k < N; k++) { const a = Math.PI / 2 + (k + 0.5) * TAU / N; posts.push({ at: [Math.cos(a) * 12.0, FL, Math.sin(a) * 12.0], a }); } posts.sort((a, b) => b.at[2] - a.at[2]);
  return { spawn: { at: [0, 50.5], look: [0, 10.5, 0] }, arrival: { from: { pos: [7.2, 7.5, 52.4], look: [0, 12, 0], fov: 56 }, secs: 3.6 }, envAt: [0, FL + 3.6, 5.4], light: { r: 15.4, in: { fogColor: 0x10122a, env: 0.50, hemi: 0.05, rim: 0.05, key: 1.0 }, out: { hemi: 0.14, env: 0.34, rim: 2.2, fog: 0.0006, haze: 0.0001 } }, clear: 46, bounds: 116, stepsEnd, foot: R + 0.2, FL, clocks: posts, station: { at: [6.7, FL, 7.4], from: [3.6, 10.8] }, haunts: [{ id: 'altar', title: 'under the throat', why: 'to look up along the light', pos: [2.4, 2.4], yaw: -2.36 }], nogo: [{ x: 0, z: 0, r: 2.3 }], within: [0, 0, 11.6],
    lamps: { glsl: `float rP = length( P.xz ), aP = atan( P.z, P.x ), kP = ( floor( ( aP - 1.5707963 ) / ${(TAU / N).toFixed(6)} + 0.5 ) ) * ${(TAU / N).toFixed(6)} + 1.5707963;
      if ( P.y < ${(FL + 6.4).toFixed(1)} ) { lamp( vec3( cos( kP ) * ${(Rc + 2.0).toFixed(1)}, ${(FL + 3.4).toFixed(1)}, sin( kP ) * ${(Rc + 2.0).toFixed(1)} ), vec3( 1.0, 0.68, 0.40 ) * 2.4, 4.8 ); } if ( rP < 15.0 ) { lamp( vec3( 0.0, ${(FL + 4.4).toFixed(1)}, 0.0 ), vec3( 1.0, 0.76, 0.46 ) * 3.0, 15.0 ); ${answer({ at: [0, FL - 1.6, 0], k: 4.4, color: 0xffd6a4 })} }
      lamp( vec3( 0.0, ${(FL + THROAT + 0.6).toFixed(1)}, 0.0 ), vec3( 1.0, 0.72, 0.38 ) * 7.0, 9.0 ); lamp( vec3( cos( aP ) * 11.0, ${(FL + 6.5).toFixed(1)}, sin( aP ) * 11.0 ), vec3( 0.34, 0.44, 1.0 ) * 7.5, 11.0 );` } };
}
