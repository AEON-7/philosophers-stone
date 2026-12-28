// THE LAND "desert-moon": white and rose dunes on a clear night, and a very large moon low over them.  The way goes as a causeway through one long still pool; palms stand to its left and right,
// and small warm lamps along the water.  One may step down into the pool: it is knee-deep, and rings go out.
import { THREE, V, at, many, mesh, mulberry32, TAU, clamp, lerp, smooth, makeNoise, ringLand, box, place, prep, merge, limb } from './lib.js';
import { landStage, moon, brightWater, layWater, flags, taken, footOf, ROAD_END } from './land-parts.js';
import { leafSheet, tuft } from './land-trees.js';
import { leafMaterial, palm, mist, TILE } from '../places/terraces-lib.js';

const N = makeNoise(29), MOON = V(-0.50, 0.33, -0.80).normalize(), POOL = -0.15, FLOOR = -0.52, HALF = 8.4, SOUTH = ROAD_END - 1.5, NORTH = 30; let FLAT = 104;
/** The places of talk need level ground: as far out as the furthest of them. */
export const reach = r => { FLAT = Math.max(104, r + 14); };
/** One train of dunes: long backs that rise slowly with the wind and fall steeply behind the crest.  0..1 */
const train = (x, z, turn, len, seed) => { const c = Math.cos(turn), s = Math.sin(turn), u = x * c + z * s, v = z * c - x * s, w = u / len + 0.85 * N.fbm(v * 0.0042 + seed, seed, u * 0.0016, 2), p = w - Math.floor(w); return (p < 0.74 ? smooth(0, 0.74, p) : 1 - smooth(0.74, 1, p)) * (0.45 + 0.55 * smooth(-0.35, 0.45, N.fbm(x * 0.0035, seed + 3, z * 0.0035, 2))); };
export function height(x, z) {
  if (Math.abs(x) < HALF + 1 && z > NORTH - 1 && z < SOUTH + 1) return FLOOR * smooth(HALF + 0.9, HALF + 0.2, Math.abs(x)) * smooth(NORTH - 0.9, NORTH - 0.2, z) * smooth(SOUTH + 0.9, SOUTH + 0.2, z);
  const r = Math.hypot(x, z); if (r < FLAT) return 0; const k = smooth(FLAT, FLAT + 190, r); return k * (3 + 23 * train(x, z, 0.5, 128, 2.3) + 5 * train(x, z, 0.9, 47, 7.1) * smooth(520, 260, r)) + smooth(330, 1050, r) * (26 + 40 * smooth(0, 1, train(x, z, 0.35, 520, 5.7)) + 16 * N.fbm(x * 0.0016, 8, z * 0.0016, 2));
}
export function stage(engine) {
  const st = landStage(engine, { light: MOON, key: 2.5, keyColor: 0xdfe4f6, rim: 1.15, rimColor: 0xe2e8ff, hemi: 0.40, hemiSky: 0x8f9fd0, hemiGround: 0xa87a62, env: 0.62, fog: [0.0009, 0.012], fogColor: 0x5a4a62, haze: 0.00030,
    sky: { zenith: 0x05082a, mid: 0x18255c, low: 0x8e5a60, glow: 0xd8967c, fog: 0x76545f, fogSun: 0xb08480, sunColor: 0xdfe6ff, sunK: 0.10, starLow: 0.04, starHigh: 0.42, galaxy: 1.0, galaxyNormal: [0.45, -0.50, -0.74], cloud: 0.12, belt: 0.35 } });
  st.rim.position.set(-94, 28, 14); moon(st, MOON, { size: 0.082, color: 0xfff0dc, k: 0.95, halo: 0.20, haloColor: 0xc3b4e8, seed: 0.61 }); return st;
}
export const look = { exposure: 1.10, bloom: { strength: 0.32, radius: 0.6, threshold: 0.88 }, grade: { contrast: 1.12, saturation: 1.12, vignette: 0.28, grain: 0.026, shadows: [0.002, -0.002, 0.012], highlights: [0.014, 0.004, -0.008] } };

/** Where the lamps stand: every LAMP metres on both sides of the pool. */
const LAMP = 5.2, SIDE = HALF + 0.75, NL = 5;
/** Their light on sand and stone. */
export const lamps = () => ({ glsl: `float lX = P.x < 0.0 ? -1.0 : 1.0, lK = clamp( floor( ( P.z - ${(NORTH + 1).toFixed(1)} ) / ${LAMP} + 0.5 ), 0.0, ${(NL - 1).toFixed(1)} ); if ( abs( P.x ) < 16.0 && P.z > ${(NORTH - 8).toFixed(1)} && P.z < ${(SOUTH + 8).toFixed(1)} ) lamp( vec3( lX * ${SIDE.toFixed(2)}, 0.95, ${(NORTH + 1).toFixed(1)} + lK * ${LAMP} ), vec3( 1.0, 0.55, 0.22 ) * 2.6, 4.2 );` });

const sheet = () => leafSheet(91, { [TILE.crown]: '#ffffff', [TILE.fine]: '#ffffff', [TILE.broad]: '#ffffff', [TILE.fern]: '#ffffff', [TILE.orchid]: { count: 6, L: 112, W: 36, shape: 'lance', hue: [330, 350], sat: [30, 60], lum: [84, 94], twig: '#e8d48c', spread: 6 }, [TILE.vine]: '#8a7050', [TILE.frond]: '#ffffff', [TILE.moss]: '#8a9468' }, [128, 128, 110]);

export function lay(T, P) {
  const { S, q, out } = T, r = mulberry32(101), foot = footOf(P), gone = taken(T), map = sheet(), z0 = P.stepsEnd, lm = (o = {}) => leafMaterial(map, { through: 0.7, sun: MOON, sunColor: 0xc8d4ff, wind: 0.010, uTime: S.uniforms.uTime, dark: 0.6, ...o });
  // white sand, and rose sand where the wind has sorted it
  const white = [0.62, 0.56, 0.50], rose = [0.56, 0.32, 0.27], deep = [0.30, 0.19, 0.20], tone = (x, z, up) => { const d = Math.hypot(x, z), n = N.fbm(x * 0.009, 2, z * 0.009, 3) * 0.5 + 0.5, m = N.n3(x * 0.17, 5, z * 0.17) * 0.5 + 0.5, k = clamp(n * 2.6 - 0.85), s = smooth(0.975, 0.86, up ?? 1) * 0.45; void d; return [0, 1, 2].map(i => lerp(lerp(white[i], rose[i], k), deep[i], s) * (0.88 + 0.22 * m)); };
  const gm = S.core.get('grass', { color: 0xffffff, bump: 0.75, scale: 0.7, roughness: 0.95 }); gm.vertexColors = true; const land = mesh(ringLand(height, tone, { r0: 0, r1: 1400, na: q > 1 ? 288 : q ? 208 : 144, first: q ? 1.4 : 2.0, grow: q > 1 ? 0.034 : q ? 0.042 : 0.058 }), gm, { cast: false, name: 'dunes' }); land.position.y = -0.03; out.add(land);

  // the long pool: the way in its middle, a pale border round it with a thread of gold
  { const w = new THREE.PlaneGeometry(HALF * 2 + 0.6, SOUTH - NORTH + 0.6).rotateX(-Math.PI / 2); w.translate(0, 0, (SOUTH + NORTH) / 2); layWater(T, w, brightWater(S, { color: 0x0c2433, ripple: 0.006, base: 0.14, scale: 0.10, max: 0.97, low: 0x94606e, mid: 0x18255c, high: 0x05082a, moon: MOON, moonColor: 0xfff0dc, moonK: 0.7, house: 0xffb468, houseK: 0.45 }), POOL, { name: 'the long pool', scale: [0, 0.33, 0.5], has: (x, z) => Math.abs(x) > 3.0 && Math.abs(x) < HALF - 0.4 && z > NORTH + 0.5 && z < SOUTH - 0.5 });
    const g = [], gold = [], slab = (x, z, a, b) => g.push(place(box(a, 0.62, b), [x, -0.575, z])), W = 1.5, n = 9, L = SOUTH - NORTH; for (const s of [-1, 1]) { for (let i = 0; i < n; i++) slab(s * (HALF + W / 2), NORTH + (i + 0.5) * L / n, W, L / n - 0.05); gold.push(place(box(0.05, 0.02, L), [s * (HALF + 0.16), 0.040, (NORTH + SOUTH) / 2])); for (const z of [NORTH - W / 2, SOUTH + W / 2]) for (let i = 0; i < 3; i++) slab(s * (2.35 + (HALF + W - 2.35) * (i + 0.5) / 3), z, (HALF + W - 2.35) / 3 - 0.05, W); for (const z of [NORTH - 0.16, SOUTH + 0.16]) gold.push(place(box(HALF - 2.2, 0.02, 0.05), [s * (HALF + 2.5) / 2, 0.040, z])); }
    const st = S.get('paving', { slab: false, color: 0xe0cfb2, roughness: 0.84 }); out.add(mesh(merge(g), st, { cast: false, name: 'border' }), mesh(merge(gold), S.get('gold', { roughness: 0.35 }), { cast: false })); flags(T, { from: z0 + 0.2, to: ROAD_END + 1, w: 4.4, row: 1.6, cols: 2, gap: 0.03, deep: 0.6, seed: 33, mat: st });
    const bed = new THREE.PlaneGeometry(HALF * 2, L).rotateX(-Math.PI / 2); bed.translate(0, FLOOR - 0.02, (NORTH + SOUTH) / 2); out.add(mesh(prep(bed), S.get('lapis', { roughness: 0.6 }), { cast: false, name: 'bed' }));
    T.grounds.push((x, z) => (Math.abs(x) < 2.3 && z > z0 - 0.5 && z < ROAD_END + 1.4 || Math.abs(x) > HALF && Math.abs(x) < HALF + W && z > NORTH - W && z < SOUTH + W || Math.abs(x) < HALF + W && (z > NORTH - W && z < NORTH || z > SOUTH && z < SOUTH + W) ? 0.03 : undefined)); }

  // the lamps: a bowl of pierced brass on a slender foot, and in it a small flame behind glass
  { const M = [], F = []; for (const s of [-1, 1]) for (let i = 0; i < NL; i++) { const z = NORTH + 1 + i * LAMP; M.push(at(s * SIDE, 0.03, z)); F.push(at(s * SIDE, 0.98, z)); T.colliders.push({ type: 'circle', x: s * SIDE, z, r: 0.2 }); if (q || i % 2 === 0) { const g = T.FX.glow({ color: 0xffa04a, size: 1.7, intensity: 0.42 }); g.position.set(s * SIDE, 0.98, z); out.add(g); } }
    const lathe = (p, n = 16) => prep(new THREE.LatheGeometry(p.map(a => new THREE.Vector2(...a)), n)); out.add(many(merge([lathe([[0.17, 0], [0.18, 0.03], [0.06, 0.09], [0.028, 0.16], [0.024, 0.62], [0.05, 0.70], [0.13, 0.76], [0.15, 0.80], [0.14, 0.81]]), lathe([[0.15, 1.15], [0.16, 1.17], [0.09, 1.27], [0.02, 1.34], [0.001, 1.42]]), ...[0, 1, 2, 3, 4, 5].map(k => place(box(0.012, 0.36, 0.012), [Math.cos(k * TAU / 6) * 0.143, 0.80, Math.sin(k * TAU / 6) * 0.143]))]), S.get('gold', { roughness: 0.35 }), M, { cast: false }), many(new THREE.SphereGeometry(0.075, 10, 8).scale(1, 1.7, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.25, 0.48) }), F, { cast: false, receive: false })); }

  // palms: in loose groups left and right of the pool, never between the visitor and the house
  { const kinds = [palm(11, { h: 10.5, fronds: q ? 26 : 18, L: 3.9, leaflets: q > 1 ? 24 : q ? 16 : 9, lean: 1.5, width: q > 1 ? 0.045 : q ? 0.062 : 0.10 }), palm(24, { h: 8.2, fronds: q ? 24 : 16, L: 3.6, leaflets: q > 1 ? 22 : q ? 15 : 8, lean: 2.1, width: q > 1 ? 0.045 : q ? 0.062 : 0.10 })], sets = [[], []], open = (x, z) => Math.abs(x) > (50 - z) * 0.98 + 3.6 || z < -10, spots = [[-12.6, 52.5], [12.9, 53.6], [-14.4, 47.4], [14.1, 47.8], [-17.6, 44.2], [18.0, 43.4], [-20.8, 49.8], [21.4, 51.0], [-13.6, 58.2], [13.2, 59.4]];
    for (let i = 0; i < 700 && spots.length < (q > 1 ? 46 : q ? 38 : 24); i++) { const a = r() * TAU, d = 38 + 58 * r(), cx = Math.cos(a) * d, cz = Math.sin(a) * d; if (N.n3(cx * 0.045, 4, cz * 0.045) < 0.10 || Math.hypot(cx, cz) < foot + 7 || !open(cx, cz) || Math.abs(cx) < 12 && cz > 0 || Math.hypot(Math.abs(cx) - 30, cz - 20) < 7 || gone.some(c => Math.hypot(c.x - cx, c.z - cz) < c.r + 1.4) || spots.some(s => Math.hypot(s[0] - cx, s[1] - cz) < 4.2)) continue; spots.push([cx, cz]); }
    spots.forEach(([x, z], i) => { if (gone.some(c => Math.hypot(c.x - x, c.z - z) < c.r)) return; sets[i % 2].push(at(x, height(x, z) - 0.1, z, i * 2.1, 0.86 + 0.32 * r())); T.colliders.push({ type: 'circle', x, z, r: 0.4 }); });
    const fm = lm({ color: 0x47604a, wind: 0.006, through: 0.5 }), tm = S.get('bark', { color: 0x9c8468, bump: 2.4 }); kinds.forEach((k, i) => { const n = k.pts.length; out.add(many(k.fronds, fm, sets[i], { receive: false }), many(prep(limb(k.pts, k.pts.map((_, j) => lerp(0.24, 0.15, j / (n - 1)) * (1 + 0.10 * (j % 2)) + (j === 0 ? 0.12 : 0)), q ? 9 : 6)), tm, sets[i])); }); }
  // what grows in sand: pale tufts, and small rose flowers after the one rain
  { const g = [], gc = [], f = []; for (let i = 0; i < (q > 1 ? 2600 : q ? 1500 : 620); i++) { const a = r() * TAU, d = 12 + 84 * r() ** 0.8, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x, z) < foot - 7 && Math.abs(x) < 26 || Math.abs(x) < HALF + 1.8 && z > 0 && z < SOUTH + 3 || gone.some(c => Math.hypot(c.x - x, c.z - z) < c.r - 2) || N.n3(x * 0.10, 9, z * 0.10) < 0.08) continue; if (i % 4 === 0) f.push(at(x, -0.03, z, a * 9, 0.7 + 0.6 * r())); else { g.push(at(x, -0.04, z, a * 7, 0.7 + 0.9 * r())); gc.push(new THREE.Color().setHSL(0.12 + 0.05 * r(), 0.24, 0.42 + 0.2 * r())); } }
    const m = lm({ wind: 0.05, dark: 0.35, through: 0.5 }); out.add(many(tuft(3, { blades: q ? 16 : 9, tall: 0.42, wide: q ? 0.008 : 0.016, room: 0.18, bend: 0.8 }), m, g, { cast: false, receive: false, colors: gc })); if (f.length) out.add(many(tuft(6, { blades: 12, tall: 0.20, wide: 0.008, head: 0.12, room: 0.3 }), m, f, { cast: false, receive: false })); }
  // sand smoke over the far crests
  for (const [x, y, z, w, h, k] of [[-260, 26, -330, 460, 34, 1], [290, 24, -300, 480, 34, 1], [420, 30, 90, 460, 34, 0.7], [-420, 30, 70, 460, 34, 0.7], [0, 34, -620, 760, 44, 0.8]]) out.add(mist(S, { at: [x, y, z], w, h, color: 0xc08a86, k: 0.62, opacity: 0.42 * k, seed: x * 0.01 + 11, soft: 1.1 }));
  const motes = T.FX.motes({ radius: 32, height: 7, y0: 0, count: q ? 420 : 180, beamRadius: 32, size: 0.022, intensity: 0.5 }); T.kept.add(motes); T.still = [motes]; T.sounds.push({ kind: 'wind', level: 0.045 }, { kind: 'water', level: 0.05, at: [0, 0, 42], reach: 12 });
}
