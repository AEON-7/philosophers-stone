// THE CAUSEWAY (wing "approach"): one arrives at night at the far end of still water and sees the whole house for the first time, twice.  From the south to the north: the far
// shore, the causeway, the island half way with its four small pavilions, the causeway again, the first great gate between two towers with the galleries of the house standing in
// the water on either side, and behind the gate a forecourt between hanging gardens.   House metres: x east, z south; the measures of the ways and doors are plan.js.
//   approach-front.js the gate, the towers, the galleries      approach-gardens.js what grows      approach-water.js the lake and what floats      approach-parts.js domes, lattices, leaves
import { THREE, NIGHT_LOOK, createWalk, createField, pour, sparks, stillShadows, lastLight } from '../common.js';
import { V, TAU, lerp, prep, merge, place, box, lathe, Profile, dressed, TILE, trim } from '../palace-parts.js';
import { palaceKit, nightStage, HUE } from './palace.js';
import { furnisher } from './furnish.js';
import { silhouette } from './silhouette.js';
import { doorsOf, arrivalsOf, HALVES, ngon } from './plan.js';
import { HOUR } from './light.js';
import { waterBell, fireflies } from './life.js';
import { M } from './tools.js';
import { outside, zoned } from './approach-parts.js';
import { lake, doubled, underSky, hills, floating, lotus, boat } from './approach-water.js';
import { front, frontFar } from './approach-front.js';
import { hangingGardens } from './approach-gardens.js';

const FINE = 104;   // m: from beyond this the rims of windows and stars on the front are finer than a line of the picture
export const LAKE = -0.35, KIOSKS = [[8.95, 95.05], [-8.95, 95.05], [8.95, 112.95], [-8.95, 112.95]], LAMPS = [56, 64, 72, 80, 88, 120, 128, 136, 144, 152];
const oct = (n, r, x, z) => ngon(n, r, x, z), T8 = Math.tan(Math.PI / 8);
/** The night sky of the court: the milky way stands over the house (court.js says the same). */
export function starrier(st) { const m = st.sky.object.material; m.fragmentShader = m.fragmentShader.replace('normalize( vec3( 0.3, 0.2, 0.93 ) )', 'normalize( vec3( 0.86, 0.10, 0.36 ) )').replace('galN ) * 0.07', 'galN ) * 0.16').replace('c += ( starC', 'galN = mix( galN, texture( uNoiseA, cd.xz * 0.55 + 0.2 ).r, smoothstep( 0.6, 0.86, abs( cd.y ) ) );\n  c += ( starC'); }

export async function buildApproach(engine, { q }) {
  const high = q >= 2, st = nightStage(engine, 'approach', { hemi: 0.62, env: 0.34, fog: [0.0009, 0.02], shadow: { half: 78, near: 1, far: 330, at: [0, 6, 92], bias: 0.06 } }), { scene, S, F } = st; starrier(st);
  const root = new THREE.Group(), far = new THREE.Group(); scene.add(root, far); const walk = createWalk(), occluders = [], K = palaceKit({ engine, st, root, walk, occluders, q }), U = furnisher(K), X = outside(K), { mesh, many, mat } = K, furniture = [], fields = [], moonDir = st.sky.moonDir.toArray();

  // ---- the ground one walks on: forecourt, causeway, island, far shore, as one paved way with the same border all round
  const way = dressed(S, 'pearlfloor', { glow: 0, vein: 0.45, lustre: 0, roughness: 0.16, color: 0xd6d0d2, mirror: q > 0, slab: { w: 1.6, d: 1.6, joint: 0.4 } }, 'approach-way', /* glsl */`
    { vec2 p = vWPos.xz; float cs = p.y > 52.0 && p.y < 154.0 ? 4.0 - abs( p.x ) : -9.0; vec2 i = abs( p - vec2( 0.0, 104.0 ) ), f = abs( p - vec2( 0.0, 166.0 ) ); float isl = 11.0 - max( max( i.x, i.y ), ( i.x + i.y ) * 0.70711 ), sho = 12.0 - max( max( f.x, f.y ), ( f.x + f.y ) * 0.70711 ), fc = min( 16.0 - abs( p.x ), min( p.y - 24.4, 44.0 - p.y ) );
      vec2 pl = vec2( abs( abs( p.x ) - 9.0 ) - 3.4, abs( p.y - 34.0 ) - 5.6 ); if ( p.y < 46.0 ) fc = min( fc, max( pl.x, pl.y ) ); float b = max( max( cs, isl ), max( sho, fc ) ); if ( p.y > 43.5 && p.y < 52.5 ) b = 4.0 - abs( p.x );
      vec3 c = diffuseColor.rgb * vec3( 0.50, 0.50, 0.55 ), em = vec3( 0.0 ); float r = roughnessFactor, m = 0.0; float ri = length( p - vec2( 0.0, 104.0 ) );
      if ( b > 0.10 && b < 0.92 ) { tile( p / 0.46, 0.020, c, r, m, em, 0.0 ); c *= 0.85; } else if ( b > 0.0 && b < 1.0 ) { c = vec3( 0.80, 0.50, 0.15 ); m = 0.5; r = 0.32; }
      else if ( ( cs > 0.0 || p.y < 52.5 ) && isl < 0.0 && abs( p.x ) < 1.30 ) { // the long carpet of stone down the middle: night, and gold stars in it
        float id, d = zel( vec2( p.x / 1.86, p.y / 1.86 ) + vec2( 0.5, 0.0 ), id ), px = max( fwidth( d ), 1e-4 ), ln = 1.0 - smoothstep( 0.010, 0.010 + px, d ); c = id < 0.5 ? vec3( 0.42, 0.27, 0.09 ) : id < 1.5 ? vec3( 0.012, 0.030, 0.20 ) : vec3( 0.010, 0.014, 0.060 ); m = id < 0.5 ? 0.6 : 0.0; c = mix( c, vec3( 0.86, 0.55, 0.16 ), ln ); m = max( m, ln * 0.6 ); r = 0.12; if ( abs( p.x ) > 1.20 ) { c = vec3( 0.80, 0.50, 0.15 ); m = 0.5; } }
      else if ( isl > 1.0 || sho > 1.0 ) { if ( isl <= 1.0 ) ri = length( p - vec2( 0.0, 166.0 ) ); float a = atan( p.y - ( isl > 1.0 ? 104.0 : 166.0 ), p.x + 1e-4 ), st8 = abs( mod( a + 0.3927, 0.7854 ) - 0.3927 ), ray = ri * sin( st8 ); if ( ri > 3.15 && ri < 3.25 || ri > 8.6 && ri < 8.7 ) { c = vec3( 0.80, 0.50, 0.15 ); m = 0.5; r = 0.3; } else if ( isl <= 1.0 && ri < 3.15 ) { tile( ( p - vec2( 0.0, 166.0 ) ) / 0.90, 0.014, c, r, m, em, 0.0 ); c *= 0.8; } else if ( ri > 3.2 && ri < 8.65 ) { float w = 0.95 * ( 1.0 - ( ri - 3.2 ) / 5.45 ); if ( abs( ray ) < w ) { c = vec3( 0.012, 0.030, 0.20 ); r = 0.12; } if ( abs( abs( ray ) - w ) < 0.035 ) { c = vec3( 0.80, 0.50, 0.15 ); m = 0.5; } } }
      diffuseColor.rgb = c; roughnessFactor = r; metalnessFactor = m; }`, { pars: TILE });
  const sh2 = p => new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z))), hole = p => new THREE.Path(p.map(([x, z]) => new THREE.Vector2(x, -z))), rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], flat = s => new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  const star = Array.from({ length: 16 }, (_, i) => { const a = i / 8 * Math.PI, r = i % 2 ? 1.72 : 2.35; return [Math.cos(a) * r, 104 + Math.sin(a) * r]; }), POOLS = [[-12.4, 28.4, -5.6, 39.6], [5.6, 28.4, 12.4, 39.6]];
  { const f = sh2(rect(-16.6, 24.0, 16.6, 44.2)); for (const p of POOLS) f.holes.push(hole(rect(...p))); const isl = sh2(oct(8, 11.5, 0, 104)); isl.holes.push(hole(star)); mesh(merge([flat(f), flat(sh2(rect(-4.6, 44.2, 4.6, 92.6))), flat(isl), flat(sh2(rect(-4.6, 115.4, 4.6, 153.6))), flat(sh2(oct(8, 12.4, 0, 166))), flat(sh2(rect(-17.7, 101.7, -11.4, 106.3))), ...KIOSKS.map(([x, z]) => flat(sh2(oct(8, 2.5, x, z)))), flat(sh2(rect(-1.6, 178.2, 1.6, 180)))]), way, { cast: false }); }
  // its edge over the water: a white foot, a gilt line, and along the open water a low broad kerb to rest a hand or a shoulder bag on
  const kerbs = [], lines = [], feet = [], kerb = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), m = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]; kerbs.push(place(box(L, 0.34, 0.42), m, ry), place(box(L + 0.08, 0.09, 0.54), [m[0], 0.34, m[2]], ry)); lines.push(place(box(L, 0.03, 0.46), [m[0], 0.27, m[2]], ry)); }, foot = (pts, closed = true) => { const n = pts.length; for (let i = 0; i < n - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]); feet.push(place(box(L + 0.2, 1.3, 0.22), [(a[0] + b[0]) / 2, -1.305, (a[1] + b[1]) / 2], ry)); lines.push(place(box(L + 0.22, 0.05, 0.25), [(a[0] + b[0]) / 2, -0.10, (a[1] + b[1]) / 2], ry)); } };
  for (const s of [-1, 1]) { kerb([s * 4.32, 53.4], [s * 4.32, 93.2]); kerb([s * 4.32, 114.8], [s * 4.32, 154.2]); foot([[s * 4.62, 52.4], [s * 4.62, 93]], false); foot([[s * 4.62, 115], [s * 4.62, 154]], false); }
  foot(oct(8, 11.5, 0, 104)); foot(oct(8, 12.4, 0, 166)); foot(rect(-17.7, 101.7, -11.4, 106.3)); for (const [x, z] of KIOSKS) foot(oct(8, 2.5, x, z)); { const e = 11.2, h = e * T8, w = 2.35; kerb([e, 104 - h], [e, 104 + h]); kerb([-e, 104 - h], [-e, 104 - w]); kerb([-e, 104 + w], [-e, 104 + h]); }
  { const pr = [[-0.02, 0], [-0.02, 0.10], [0.04, 0.16], [0.22, 0.16], [0.28, 0.10], [0.28, 0]], rim = l => { const g = trim([...l.map(([x, z]) => [x, -z]), [l[0][0], -l[0][1]], [l[1][0], -l[1][1]]], pr); g.rotateX(-Math.PI / 2); return g; }; const rr = ([x0, z0, x1, z1]) => rim([[x0, z1], [x0, z0], [x1, z0], [x1, z1]].reverse()); kerbs.push(...POOLS.map(rr), rim([...star].reverse())); for (const p of POOLS) foot(rect(...p)); foot(star); }
  mesh(merge(kerbs), mat.marble); mesh(merge(feet), mat.marble, { cast: false }); mesh(merge(lines), mat.gold, { cast: false });
  walk.floor({ rect: [-16, 24.4, 16, 44.4] }, 0); walk.floor({ rect: [-4, 44, 4, 93.4] }, 0); walk.floor({ poly: oct(8, 11, 0, 104) }, 0); walk.floor({ rect: [-4, 114.6, 4, 154.4] }, 0); walk.floor({ poly: oct(8, 12, 0, 166) }, 0); walk.floor({ rect: [-17.6, 102, -10.6, 106] }, 0); for (const [x, z] of KIOSKS) walk.floor({ disc: [x, z, 1.95] }, 0);
  for (const p of POOLS) walk.deny({ rect: [p[0] - 0.3, p[1] - 0.3, p[2] + 0.3, p[3] + 0.3] }, { name: 'a pool' }); walk.deny({ disc: [0, 104, 2.55] }, { name: 'the star basin' });

  // ---- the doors: into the court, back to the world; the small boat is its own door
  const doors = K.doors('approach', { skip: ['garden'], hue: { '#/hall': HUE.blue } });
  for (const s of [-1, 1]) walk.wall([-17.7, 104 + s * 2.1], [-15.6, 104 + s * 2.1], { t: 0.1, y0: -1, y1: 1 });

  // ---- the lanterns of the causeway, one on every eighth metre, on both sides
  const post = (() => { const p = new Profile(0.26, 0, 6); p.up(0.10).to(0.20, p.y).up(0.52).ovolo(0.06, 0.05).up(0.05).to(0.10, p.y).cavetto(0.10, -0.03).up(0.55).ovolo(0.05, 0.05).up(0.03).to(0, p.y); return lathe(p, high ? 14 : 8); })(), posts = [], lamps = []; for (const z of LAMPS) for (const s of [-1, 1]) { posts.push(M(s * 4.32, 0.42, z)); lamps.push([s * 4.32, 2.24, z, 0.86]); }
  for (const z of [101.98, 106.02]) { posts.push(M(-17.42, 0, z, 0, 0.9)); lamps.push([-17.42, 1.66, z, 0.72]); walk.post({ x: -17.42, z, r: 0.26, y0: -1, y1: 2 }); } // the landing
  many(post, mat.marble, posts);

  // ---- the four small pavilions of the island: a place to sit down and look
  for (const [i, [x, z]] of KIOSKS.entries()) { const a = Math.atan2(-x, 104 - z), R = 2.05; const c = Array.from({ length: 8 }, (_, k) => { const t = (k + 0.5) / 8 * TAU; return [x + Math.cos(t) * R, z + Math.sin(t) * R]; }); c.forEach(([u, v], k) => { const n = c[(k + 1) % 8], mx = (u + n[0]) / 2, mz = (v + n[1]) / 2, L = Math.hypot(n[0] - u, n[1] - v), ry = Math.atan2(mx - x, mz - z); const arc = K.archTo(L - 0.24, 1.25, { n: high ? 28 : 16 }), g = kioskArch(L, arc, K); mesh(g.face, mat.plaster, { m: M(mx, 2.42, mz, ry) }); mesh(g.jamb, mat.plaster, { m: M(mx, 2.42, mz, ry) }); mesh(K.rope(arc, 0.55), mat.gold, { m: M(mx, 2.42, mz, ry), cast: false }); });
    K.columns(c, { h: 2.46, r: 0.075 }); mesh(lathe([[R - 0.3, 4.20, 0.3, true], [R + 0.34, 4.20, 0, true], [R + 0.34, 4.32, 0, true], [R + 0.02, 4.44, 0, true], [R - 0.2, 4.44, 0, true]], 8).rotateY(Math.PI / 8), mat.plaster, { m: M(x, 0, z) }); mesh(lathe([[R - 0.06, 4.18, 0.4, true], [0.001, 4.2, 0.4, true]], 24), mat.night, { m: M(x, 0, z), cast: false }); X.dome(x, 4.40, z, R * 0.92, 2.5, { m: 14, seg: high ? 40 : 20 });
    const d = U.divan(M(x - Math.sin(a) * 1.55, 0, z - Math.cos(a) * 1.55, a), { id: 'pavilion-' + (i + 1), title: 'The pavilion on the water', len: 2.3, seed: i + 2 }); furniture.push(...d.uses); lamps.push([x, 3.15, z, 0.55, 4.2]); }

  // ---- the far shore: a gate back into the world, a wood of palms and cypresses, two seats before the whole view
  for (const s of [-1, 1]) { const d = U.divan(M(s * 7.4, 0, 172.3, Math.PI - s * 0.30), { id: s < 0 ? 'shore-west' : 'shore-east', title: 'A seat before the water', len: 2.7, seed: 8 + s, look: [0, 5, 60] }); furniture.push(...d.uses); }
  mesh(merge([place(box(17, 5.4, 0.7), [0, 5.2, 179.6]), place(box(6.6, 5.2, 0.7), [-5.2, 0, 179.6]), place(box(6.6, 5.2, 0.7), [5.2, 0, 179.6])]), mat.wall(10.6)); mesh(place(box(17.8, 0.36, 1.4), [0, 10.6, 179.6]), mat.plaster); X.merlons([-8.7, 179.5], [8.7, 179.5], 10.96); X.dome(0, 10.9, 181.4, 3.6, 6.2, { m: 18, drum: 1.6, windows: 10 }); for (const s of [-1, 1]) { X.pane(1.7, 3.8, M(s * 5.2, 0.9, 179.24, Math.PI), 1, 9); X.tower(s * 11.5, 180.6, 3.0, 15, { floors: 2, faces: [[0, -1], [-s, 0]] }); } X.pane(1.2, 2.2, M(0, 6.6, 179.24, Math.PI), 1, 7); for (const s of [-1, 1]) X.pane(1.0, 1.9, M(s * 2.6, 6.7, 179.24, Math.PI), 1);

  const built = front({ engine, st, K, X, U, walk, root, mesh, many, mat, high, q, POOLS }), green = hangingGardens({ engine, st, K, X, walk, root, mesh, many, mat, high, q, fields, ledges: built.ledges }); furniture.push(...built.furniture);
  lamps.push(...built.lamps, [-18.97, 1.30, 102.83, 0.42]); K.lanterns(lamps); X.done(); const D = K.flames;

  // ---- on the water: lights in lotus cups, boats with a lantern
  const onWater = floating(high ? 150 : 90, { free: (x, z) => (Math.abs(x) > 6.4 && !(z > 88 && z < 120 && Math.abs(x) < 21) && !(z > 150 && Math.abs(x) < 26)) }), near = [...star.filter((_, i) => i % 2 === 0).map(([x, z]) => [x * 0.55, LAKE + 0.06, 104 + (z - 104) * 0.55]), ...POOLS.flatMap(([x0, z0, x1, z1]) => [0.16, 0.5, 0.84].map((t, i) => [lerp(x0, x1, i % 2 ? 0.72 : 0.3), LAKE + 0.06, lerp(z0, z1, t)]))];
  many(lotus(), new THREE.MeshStandardMaterial({ color: 0xf6e6dc, roughness: 0.6, emissive: 0x4a2208 }), [...onWater, ...near].map(([x, y, z], i) => M(x, LAKE + 0.02, z, i)), { cast: false, soft: true }); for (const [x, , z] of [...onWater, ...near]) D.push({ at: [x, LAKE + 0.22, z], size: 0.62, k: 1.15, color: 0xffa04a });
  const b = boat(), bm = [M(-19.0, LAKE + 0.02, 104.6, 0.12), ...[0, 1, 2].map(() => new THREE.Matrix4())], hulls = many(b.hull, mat.wood, bm, { cast: false, soft: true }), gilts = many(b.gilt, mat.gold, bm, { cast: false, soft: true }); hulls.userData.keep = gilts.userData.keep = true; hulls.frustumCulled = gilts.frustumCulled = false;
  const sail = (i, t) => { const w = t * (0.006 + 0.002 * i) + i * 2.1, R = [62, 88, 46][i], cx = [70, -78, -62][i], cz = [112, 100, 146][i], x = cx + Math.cos(w) * R * 0.62, z = cz + Math.sin(w) * R * 0.42; return [x, z, Math.atan2(-Math.sin(w) * 0.62, Math.cos(w) * 0.42) + Math.PI]; }, boats = sparks(engine, [0, 1, 2].map(() => ({ at: [0, 0, 0], size: 1.5, k: 1.3, color: 0xffa650 })), { halo: 0.3 }), bp = boats.geometry.attributes.position; scene.add(boats);
  const drift = t => { for (let i = 0; i < 3; i++) { const [x, z, a] = sail(i, t), m = M(x, LAKE + 0.02 + 0.02 * Math.sin(t * 0.7 + i), z, a); hulls.setMatrixAt(i + 1, m); gilts.setMatrixAt(i + 1, m); const p = V(...b.lamp).applyMatrix4(m); bp.setXYZ(i, p.x, p.y, p.z); } hulls.instanceMatrix.needsUpdate = gilts.instanceMatrix.needsUpdate = bp.needsUpdate = true; }; drift(0);

  // ---- sorted by where it stands: the forecourt is not drawn for those who are far out on the water, nor the shore for the forecourt's pools
  const Zn = zoned(root, (x, z) => z > 157 ? 'shore' : z > 60 ? 'mid' : z > 40.5 || Math.abs(x) > 28 || (Math.abs(x) < 7.3 && z < 26.6) ? 'front' : 'fore', mat.gold), fine = [...Zn.fine, ...fields.map(f => f.object)]; let drawn = 0;
  const thin = Zn.fine.filter(o => { if (!o.isInstancedMesh) return false; let g = o; while (g && g.name !== 'front') g = g.parent; return !!g; });
  const inMirror = (cam, on) => { for (const o of fine) o.visible = on; if (on && drawn > 3 && cam.position.z > FINE) for (const o of thin) o.visible = false; if (Zn.fore) Zn.fore.visible = on ? drawn < 4 || cam.position.z < 82 : cam.position.z < 52; Zn.shore.visible = on ? drawn < 4 || cam.position.z > 44 : cam.position.z > 125; Zn.mid.visible = on || cam.position.z > 40; };

  // ---- light: every lamp as arithmetic, asked only where it reaches
  const lz = /* glsl */`
    float ax = abs( P.x ), sx = P.x > 0.0 ? 1.0 : -1.0;
    if ( P.z > 53.0 ) {
      if ( ax < 13.0 ) { float k = floor( ( P.z - 56.0 ) / 8.0 + 0.5 ); for ( float j = -1.0; j < 1.5; j++ ) { float n = k + j; if ( n >= 0.0 && n < 12.5 && ( n < 4.5 || n > 7.5 ) ) { vec3 at = vec3( sx * 4.32, 2.24, 56.0 + 8.0 * n ); starNear( at, vec3( 7.0, 3.7, 1.45 ), 9.0, n ) if ( ax < 4.0 && j == 0.0 ) lamp( vec3( - at.x, at.yz ), vec3( 5.6, 2.9, 1.1 ), 10.0 ); } } }
      if ( P.z > 88.0 && P.z < 120.0 ) { vec3 at = vec3( sx * 8.95, 3.15, P.z < 104.0 ? 95.05 : 112.95 ); starNear( at, vec3( 7.5, 4.0, 1.6 ), 9.5, 0.3 ) if ( ax < 3.4 ) lamp( vec3( 0.0, 0.3, 104.0 ), vec3( 2.4, 1.15, 0.4 ), 6.0 ); }
      if ( ax > 13.0 && P.z > 96.0 && P.z < 112.0 && P.y < 4.0 ) { lamp( vec3( -17.42, 1.7, 101.98 ), vec3( 6.0, 3.1, 1.2 ), 9.0 ); lamp( vec3( -17.42, 1.7, 106.02 ), vec3( 6.0, 3.1, 1.2 ), 9.0 ); }
      if ( P.z > 154.0 ) { lamp( vec3( sx * 5.6, 0.7, 176.6 ), vec3( 26.0, 13.2, 4.8 ), 24.0 ); lamp( vec3( sx * 17.0, 0.6, 171.0 ), vec3( 16.0, 8.0, 2.8 ), 15.0 ); }
      if ( P.z < 60.0 ) lamp( vec3( sx * 7.2, 2.2, 55.0 ), vec3( 26.0, 13.0, 4.6 ), 16.0 );
    } else {${built.glsl}${green.glsl}}`;
  K.finish({ key: 'approach', glsl: lz });
  const sh = pour(st, { radius: 1.5, top: 0.75, height: 12.4, color: 0xffb75e, strength: 0.80, edge: 0.4, comb: 0.6, rays: 7, head: 1.2, headLength: 4, foot: 0.3, soft: 1.3, steps: 16, walkIn: true }); sh.position.set(0, 0.02, 48); sh.updateMatrixWorld(); scene.add(sh);
  scene.add(sparks(engine, D, { halo: 0.3 })); const lights = scene.children[scene.children.length - 1], dusk = lastLight(st, { ...HOUR.court.dusk, k: 0.85 }), house = silhouette(S, 'approach', { omit: ['approach', 'court'], moon: moonDir, haze: 620, air: 0x2a2c66, k: 1.15 }); scene.add(dusk); far.add(house);
  const ring = hills(S, [{ r: 1080, h: 150, seed: 5, from: -178, to: -8, color: 0x171c4a }, { r: 860, h: 92, seed: 9, from: -30, to: 128, color: 0x10143a }, { r: 940, h: 70, seed: 14, from: 100, to: 176, color: 0x12173e }]); far.add(ring);
  if (green.fly.length) scene.add(fireflies(engine, S, green.fly)); const bell = waterBell(S, { r: 0.34, h: 0.30 }); bell.position.set(0, LAKE + 0.02, 104); scene.add(bell);
  const water = lake(engine, st, { y: LAKE, moon: moonDir, only: [st.sky.object, st.key, st.rim, st.hemi, dusk, far, root, lights, boats, sh], glass: q === 0, sky: [0x3a2e62, 0x0a1038] }); scene.add(water.mesh);
  if (q === 0) { // no mirror at the low tier: the house, its front and its lights stand on their heads under a sheet of glass
    const dim = house.children.map(({ material: m }) => { const c = m.clone(); c.uniforms = { ...THREE.UniformsUtils.clone(m.uniforms), uTime: m.uniforms.uTime }; c.fragmentShader = c.fragmentShader.replace('vec3( 0.34, 0.36, 0.52 )', 'vec3( 0.17, 0.19, 0.36 )').replace('exp( - max( vP.y, 0.0 ) * 0.22 )', '1.7 * exp( - max( vP.y, 0.0 ) * 0.20 )'); return c; }), wings = frontFar(...dim); /* in the water the walls are the blue of the night, warm only at their foot, as the front above it is */ const upside = [doubled(wings, LAKE), doubled(ring, LAKE)]; scene.add(...upside, underSky(S, { y: LAKE })); Zn.upside = upside;
    const under = sparks(engine, D.filter(f => f.at[1] < 12).map(f => ({ ...f, at: [f.at[0], 2 * LAKE - f.at[1], f.at[2]], k: f.k * 0.55, size: f.size * 1.1 })), { halo: 0.3 }); under.renderOrder = 2; scene.add(under); }

  const eye = 1.65;
  return {
    stage: st, walk, occluders, furniture, parts: [...K.parts, ...fields], look: { ...NIGHT_LOOK, bloom: { strength: 0.34, radius: 0.55, threshold: 0.84, rim: 0.1 } }, lens: { near: 0.1 },
    spawn: HALVES.approach.spawn, arrivals: arrivalsOf('approach'), doors,
    arrival: { from: { pos: [0, 2.6, 174], look: [0, 9, 0], fov: 58 }, secs: 5 },
    views: { approach: { pos: [0, eye, 160], look: [0, 10.5, 48], fov: 50 }, island: { pos: [6.6, eye, 101.5], look: [-1, 9.5, 48], fov: 66 }, gate: { pos: [-2.6, eye, 66], look: [0.6, 9.5, 48], fov: 70 }, forecourt: { pos: [-3.2, eye, 41.5], look: [3.4, 4.4, 24], fov: 70 }, back: { pos: [2.6, eye, 27.4], look: [-1.6, 6.6, 46], fov: 70 }, water: { pos: [-9.6, eye, 160.6], look: [6, 7.4, 44], fov: 54 }, west: { pos: [-10.2, eye, 101], look: [-60, 6, 128], fov: 64 } },
    stops: [
      { id: 'house-twice', title: 'The House Seen Twice', note: 'The whole palace stands on its head in the still water. Nothing stirs it but the lantern boats.', at: [0, 1.2, 150], size: [7, 2.2, 3], focus: { pos: [0, eye, 158.5], look: [0, 10.5, 48], fov: 50 }, label: false },
      { id: 'star-basin', title: 'The Star Basin', note: 'An opening in the island, cut as a star with eight points: the lake looks up through it.', at: [0, 0.4, 104], size: [4.6, 1, 4.6], focus: { pos: [2.6, eye, 108.0], look: [-0.8, 1.2, 98], fov: 62 } },
      { id: 'great-gate', title: 'The First Great Gate', note: 'Fourteen metres of cut plaster over an arch with thirteen lobes; the light inside falls from its own dome.', at: [0, 9.4, 52], size: [12, 8, 1.4], focus: { pos: [-2.6, eye, 66], look: [0.6, 8.8, 48], fov: 70 }, lift: -6 },
      { id: 'hanging-gardens', title: 'The Hanging Gardens', note: 'Three terraces to a side, and everything on them grows downward to the water.', at: [15.2, 3, 34], size: [2.4, 5, 12], focus: { pos: [3.2, eye, 37.5], look: [18, 4.2, 31], fov: 66 } },
    ],
    ways: { in: [[0, 158], [0, 113], [3.4, 104], [0, 92], [0, 56], [0, 40], [0, 28]], island: [[8, 104], [6, 110], [-6, 110], [-8, 104], [-6, 98], [6, 98]], landing: [[-9, 104], [-14.2, 103]], forecourt: [[3.4, 42], [14.4, 41.6], [14.4, 26.6], [0, 26.4], [-14.4, 26.6], [-14.4, 41.6], [-3.4, 42]], shore: [[6, 160], [9, 166], [4, 174], [-4, 174], [-9, 166], [-6, 160]] },
    update(t, dt, camera) { st.update(t, dt, camera); drift(t); if (q > 0) { inMirror(camera, false); water.render(camera, scene); } inMirror(camera, true); if (Zn.upside) for (const o of Zn.upside) o.visible = drawn < 4 || camera.position.z > 53; drawn++; },
    afterPlace() { water.warm(scene); stillShadows(engine); },
  };
}
function kioskArch(L, line, K) { const sh = new THREE.Shape([[-L / 2, 0], [L / 2, 0], [L / 2, 1.8], [-L / 2, 1.8]].map(p => new THREE.Vector2(...p))), h = new THREE.Path(line.map(([x, y]) => new THREE.Vector2(x, Math.max(0.002, y)))); sh.holes.push(h); const f = prep(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false }).translate(0, 0, -0.08)); return { face: f, jamb: new THREE.BufferGeometry().copy(prep(new THREE.BoxGeometry(L * 0.98, 0.05, 0.2).translate(0, 1.78, 0))) }; }
