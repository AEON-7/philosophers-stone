// THE FRONT OF THE HOUSE TOWARD THE LAKE (wing "approach"): the first great gate with its dome, two towers thirty metres high, and on either side a gallery of eight bays standing
// in the water, with an upper storey of lit lattices, domes behind it and a pavilion at its end.  Seen from afar, across the water, and walked through in the middle.
import { THREE } from '../common.js';
import { V, prep, merge, place, box, lathe, trim } from '../palace-parts.js';
import { M, nicheOf, FLAT_RIM } from './tools.js';
import { budLine } from './approach-parts.js';

export const WING = { x0: 21.6, x1: 61.6, z: 50.4, bays: 8, capital: 3.5, h1: 7.4, h2: 12.4 };
const DOMES = [[29.5, 43.6, 3.1, 5.2, 1.2], [41.6, 42.6, 6.2, 10.6, 2.6], [53.7, 43.6, 3.1, 5.2, 1.2]], END = [66.8, 47.0, 5.2];      // x, z, radius, height, drum

export function front({ engine, st, K, X, walk, mesh, many, mat, high }) {
  const furniture = [], ledges = [], lamps = [], frame = (a, b) => [[a, 0], [a, b], [-a, b], [-a, 0]], near = nicheOf(high ? 5 : 3, high ? 5 : 3, high ? 7 : 4, FLAT_RIM), far = high ? nicheOf(4, 4, 5, FLAT_RIM) : nicheOf(3, 3, 3, FLAT_RIM);
  /** three rows of small niches under an eave, as on the great door of the court */
  const comb = [], combs = (w, y, m, k = 0.62) => { const n = Math.round(w / k); for (let r = 0; r < 3; r++) for (let i = 0; i < n + (r % 2); i++) comb.push(m.clone().multiply(M(-w / 2 + (i + (r % 2 ? 0 : 0.5)) * w / n, y + r * 0.46, 0.26 * (r + 1), 0, [w / n, 0.46, 0.30]))); mesh(place(box(w + 0.7, 0.26, 1.9), [0, y + 1.38, -0.1]), mat.plaster, { m }); mesh(place(box(w + 0.74, 0.07, 1.94), [0, y + 1.42, -0.1]), mat.gold, { m, cast: false }); };

  // ---- the gate: 18 m wide, 14 m high, the arch 5 by 8
  const H = 14, holes = [{ at: [0, 52], w: 5, h: 8, lobes: 13, rope: 2.0 }], S0 = M(0, 0, 52), N0 = M(0, 0, 44, Math.PI);
  K.wall([-9, 52], [9, 52], { h: H, t: 1.3, look: [0, 1], holes }); K.wall([9, 44], [-9, 44], { h: H, t: 1.3, look: [0, -1], holes: [{ at: [0, 44], w: 5, h: 8, lobes: 13, rope: 2.0 }] });
  for (const m of [S0, N0]) { for (const [a, b, k] of [[3.55, 9.35, 1.6], [3.95, 12.0, 1.0], [8.6, 12.0, 1.4]]) mesh(K.rope(frame(a, b), k), mat.gold, { m, cast: false }); for (const x of [-1.9, 0, 1.9]) X.pane(1.05, 1.95, m.clone().multiply(M(x, 9.62, 0.04)), 0.8, x ? 0 : 7); for (const s of [-1, 1]) X.pane(2.1, 6.6, m.clone().multiply(M(s * 6.25, 2.4, 0.04)), 1.4, 11); combs(17.6, 12.25, m); }
  mesh(merge([place(box(18.6, 0.5, 9.4), [0, 13.9, 48]), place(box(0.5, H, 5.4), [-8.75, -1, 48]), place(box(0.5, H, 5.4), [8.75, -1, 48])]), mat.plaster); X.crown(-9.1, 43.5, 9.1, 52.5, 14.4, { size: 1.15 });
  X.dome(0, 14.4, 48, 5.0, 9.4, { m: 22, drum: 2.5, windows: 16, seg: high ? 72 : 30 });
  // inside it: a square hall under a small honeycomb with an eye, and one lantern as tall as a man
  for (const s of [-1, 1]) { K.wall([s * 4, 45.2], [s * 4, 50.8], { h: 9.0, t: 0.5, look: [-s, 0], holes: [] }); const m = M(s * 3.98, 0, 48, -s * Math.PI / 2); mesh(K.rope(frame(2.1, 7.6), 1.2), mat.gold, { m, cast: false }); X.pane(2.6, 5.6, m.clone().multiply(M(0, 1.8, 0.02)), 1.2, 11); }
  const v = K.vault({ hw: 4.1, hd: 2.9, to: 1.15, y: 8.7, top: 12.7, rows: high ? 9 : 7, width: high ? 0.56 : 0.8, at: [0, 48] }); void v; mesh(lathe([[1.5, 12.62, 0, true], [1.16, 12.60, 0, true], [1.10, 12.7, 0, true], [1.16, 12.9, 0, true]], 40), mat.starGold, { m: M(0, 0, 48) }); mesh(new THREE.CircleGeometry(1.18, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc470).multiplyScalar(1.5), fog: false }), { cast: false, m: M(0, 12.86, 48) });
  // the lower blocks beside it, each with a dome; their feet in the water
  for (const s of [-1, 1]) { const x = s * 12.4; mesh(place(box(6.8, 10.4, 8.6), [x, -1, 48]), mat.wall(9.4)); mesh(place(box(7.5, 0.4, 9.3), [x, 9.4, 48]), mat.plaster); X.crown(x - 3.6, 43.5, x + 3.6, 52.5, 9.8, { size: 1.0 }); X.dome(x, 9.7, 48, 2.9, 5.2, { m: 16, drum: 1.4, windows: 10, seg: high ? 44 : 22 });
    for (const [z, ry] of [[52.32, 0], [43.68, Math.PI]]) { for (const u of [-1.55, 1.55]) { X.pane(1.7, 4.2, M(x + u, 1.4, z, ry), 1, 9); X.pane(1.0, 1.9, M(x + u, 6.6, z, ry), 0.8); } } walk.box({ x: s * 10.1, z: 48, w: 11.8, d: 9.2, y0: -1, y1: 9 });
    X.tower(s * 19, 48, 5, 30, { floors: 4, faces: [[0, 1], [0, -1], [-s, 0], [s, 0]] }); mesh(merge([place(box(6.4, 1.5, 6.4), [s * 19, -1.2, 48]), place(box(7.2, 0.9, 7.2), [s * 19, -1.2, 48])]), mat.marble);
    // two great bowls of fire in the water before the gate
    const b = st.KN.brazier({ scale: 2.0 }); st.put(b, [s * 7.4, -0.1, 55.2], 0, K.root); mesh(merge([place(box(2.6, 1.0, 2.6), [s * 7.4, -1.1, 55.2]), place(box(3.0, 0.75, 3.0), [s * 7.4, -1.1, 55.2])]), mat.marble); }

  // ---- the galleries in the water
  const { x0, x1, z, bays, capital, h1, h2 } = WING, B = (x1 - x0) / bays;
  for (const s of [-1, 1]) { const A = [s * x0, z], E = [s * x1, z], a = s > 0 ? A : E, e = s > 0 ? E : A, mx = s * (x0 + x1) / 2, L = x1 - x0;
    K.arcade(a, e, { bays, capital, h: h1, look: [0, 1], t: 0.6, r: 0.15, lobes: 0, rope: 1.2 }); K.wall([a[0], z - 3.4], [e[0], z - 3.4], { h: h1, t: 0.3, look: [0, 1], back: false, solid: false }); K.wall([a[0], z - 0.05], [e[0], z - 0.05], { y: h1, h: h2 - h1, t: 0.4, look: [0, 1], back: false, solid: false, material: mat.wall(h2) });
    mesh(merge([place(box(L, 0.30, 5.4), [mx, 0.02, z - 1.4]), place(box(L, 0.9, 6.4), [mx, -1.1, z - 1.1]), place(box(L, 0.7, 7.4), [mx, -1.15, z - 0.8]), place(box(L, 0.3, 3.4), [mx, h1 - 0.35, z - 1.7]), place(box(L, 0.3, 9.4), [mx, h2 - 0.05, z - 4.0]), place(box(L, 0.34, 1.3), [mx, h1 - 0.02, z + 0.45]), place(box(L, 0.5, 0.14), [mx, h1 + 0.2, z + 1.05])]), mat.marble); mesh(merge([place(box(L, 0.08, 1.36), [mx, h1 + 0.12, z + 0.46]), place(box(L + 0.1, 0.10, 0.12), [mx, h2 - 0.25, z + 0.02])]), mat.gold, { cast: false });
    const lm = []; for (let i = 0; i < bays; i++) { const x = s * (x0 + (i + 0.5) * B); X.pane(1.9, 4.3, M(x, 0.7, z - 3.36), 1, 9); for (const u of [-1.12, 1.12]) X.pane(1.25, 2.75, M(x + u, 8.5, z), 0.9, i % 2 ? 0 : 7); lm.push([x, 4.7, z - 1.5, 1.15]); ledges.push({ m: M(x, h1 + 0.42, z + 0.95), w: B, len: 2.6 }); } lamps.push(...lm);
    X.merlons([a[0], z + 0.3], [e[0], z + 0.3], h2 + 0.25, { size: 1.15 }); for (const [x, dz, r, h, dr] of DOMES) X.dome(s * x, h2 + 0.2, dz, r, h, { m: r > 4 ? 22 : 16, drum: dr, windows: r > 4 ? 16 : 10, seg: high ? (r > 4 ? 64 : 40) : 22 });
    // the pavilion at the end, and one more tower, thin as a reed
    const [px, pz, w] = END; { const m = M(s * px, 0, pz + w); mesh(place(box(w * 2, 15.4, w * 2), [s * px, -1, pz]), mat.wall(14.4)); mesh(merge([place(box(w * 2 + 1, 0.45, w * 2 + 1), [s * px, 14.4, pz]), place(box(w * 2 + 1.6, 1.4, w * 2 + 1.6), [s * px, -1.3, pz])]), mat.plaster); X.pane(5.2, 9.2, m.clone().multiply(M(0, 0.9, 0.05)), 1.8, 13); mesh(K.rope(frame(3.4, 11.2), 1.4), mat.gold, { m, cast: false }); for (const x of [-2.4, 0, 2.4]) X.pane(1.0, 1.8, m.clone().multiply(M(x, 11.7, 0.05)), 0.8); combs(w * 2, 12.9, m); X.pane(5.2, 9.2, M(s * (px - w - 0.05), 0.9, pz + 1, -s * Math.PI / 2), 1.8, 13); X.crown(s * px - w - 0.2, pz - w, s * px + w + 0.2, pz + w + 0.2, 14.85, { size: 1.15 }); X.dome(s * px, 14.8, pz, 4.6, 8.4, { m: 20, drum: 2.2, windows: 14, seg: high ? 60 : 28 }); X.tower(s * 77.5, 46, 3.4, 25, { floors: 4 }); mesh(place(box(5, 1.2, 5), [s * 77.5, -1.1, 46]), mat.marble); mesh(merge([place(box(5.6, 8.2, 5), [s * 74, -1, 46]), place(box(5.8, 0.4, 5.6), [s * 74, 7.2, 46])]), mat.plaster); X.pane(2.0, 4.6, M(s * 74, 0.8, 48.55), 1.2, 9); X.merlons([s * 74 - 2.9, 48.6], [s * 74 + 2.9, 48.6], 7.6, { size: 1 }); }
  }
  many(near.shell, mat.plaster, comb, { cast: false }); many(far.rim, mat.gold, comb, { cast: false }).userData.fine = true;

  const glsl = /* glsl */`
      if ( P.z > 43.0 && ax > 21.2 ) { // the galleries: lamps in every arch, fires at the foot of every pier
        if ( ax < 62.0 ) { float k = clamp( floor( ( ax - 21.6 ) / 5.0 ), 0.0, 7.0 ); vec3 at = vec3( sx * ( 24.1 + 5.0 * k ), 4.6, 48.9 ); if ( P.y < 7.5 ) { lamp( at, vec3( 15.0, 7.6, 2.9 ), 8.0 ); if ( P.z < 50.5 ) { float o = fract( ( ax - 21.6 ) / 5.0 ) < 0.5 ? -5.0 : 5.0; lamp( at + vec3( sx * o, 0.0, 0.0 ), vec3( 11.0, 5.4, 2.0 ), 8.0 ); } }
          float n = clamp( floor( ( ax - 21.6 ) / 5.0 + 0.5 ), 0.0, 8.0 ); if ( P.z > 50.0 ) { lamp( vec3( sx * ( 21.6 + 5.0 * n ), 0.4, 52.2 ), vec3( 9.0, 4.3, 1.5 ), 9.0 ); if ( P.y > 7.0 ) { lamp( vec3( at.x, 7.9, 51.3 ), vec3( 5.0, 2.6, 1.0 ), 7.0 ); } } }
        else { lamp( vec3( sx * 61.0, 0.4, 56.0 ), vec3( 60.0, 29.0, 10.0 ), 22.0 ); lamp( vec3( sx * 72.0, 0.4, 56.0 ), vec3( 60.0, 29.0, 10.0 ), 24.0 ); }
        if ( P.y > 12.0 ) { lamp( vec3( sx * 35.5, 12.6, 47.5 ), vec3( 20.0, 10.0, 3.6 ), 13.0 ); lamp( vec3( sx * 47.7, 12.6, 47.5 ), vec3( 20.0, 10.0, 3.6 ), 13.0 ); } }
      else if ( P.z > 43.0 && ax < 4.6 && P.z < 51.6 && P.z > 44.4 && P.y < 13.6 ) { vec3 dq = vec3( 0.0, 6.4, 48.0 ) - P; float d2 = dot( dq, dq ); beam( normalize( dq ), vec3( 30.0, 16.4, 6.6 ) / ( d2 + 6.0 ) ); if ( P.y > 7.6 ) beam( normalize( vec3( - P.x, - 2.2, 48.0 - P.z ) ), vec3( 0.95, 0.50, 0.19 ) * exp( - length( P.xz - vec2( 0.0, 48.0 ) ) * 0.2 ) ); if ( P.y < 0.5 ) { float r = length( P.xz - vec2( 0.0, 48.0 ) ); beam( vec3( 0.0, 1.0, 0.0 ), vec3( 2.6, 1.4, 0.56 ) * ( 1.0 - smoothstep( 1.0, 2.2, r ) ) ); } }
      else if ( P.z > 47.9 ) { // the south face of the gate and its towers
        lamp( vec3( sx * 7.4, 2.6, 55.2 ), vec3( 30.0, 14.6, 5.0 ), 24.0 ); lamp( vec3( sx * 19.0, -0.1, 57.5 ), vec3( 74.0, 35.0, 12.0 ), 40.0 ); lamp( vec3( sx * 1.6, 7.0, 54.2 ), vec3( 5.0, 2.6, 1.0 ), 9.0 ); if ( P.y > 9.0 ) lamp( vec3( sx * 6.0, 15.0, 53.2 ), vec3( 16.0, 8.2, 3.0 ), 13.0 ); }
      else if ( P.z > 42.6 ) { lamp( vec3( sx * 9.0, 2.2, 38.4 ), vec3( 26.0, 13.0, 4.7 ), 22.0 ); lamp( vec3( sx * 15.0, 9.0, 36.0 ), vec3( 30.0, 14.4, 5.0 ), 30.0 ); }
      else `;
  return { ledges, furniture, lamps, glsl };
}

/** The same front as a likeness of a few thousand triangles, for its double in the water at the low tier: two draw calls, in the stone of silhouette.js. */
export function frontFar(wall, dome) {
  const w = [], d = [], b = (x0, z0, x1, z1, h, y = -1) => w.push(place(box(x1 - x0, h - y, z1 - z0), [(x0 + x1) / 2, y, (z0 + z1) / 2])), D = (x, z, r, y, h, dr = 0) => { if (dr) w.push(new THREE.CylinderGeometry(r, r, dr, 24).translate(x, y + dr / 2, z)); d.push(place(lathe(budLine(r, h, 14).map(([a, c]) => [a, c, 0, false]), 22), [x, y + dr, z])); }, T = (x, z, s, h) => { b(x - s / 2, z - s / 2, x + s / 2, z + s / 2, h); b(x - s * 0.62, z - s * 0.62, x + s * 0.62, z + s * 0.62, h + s * 0.16, h); b(x - s * 0.3, z - s * 0.3, x + s * 0.3, z + s * 0.3, h + s * 1.1, h); D(x, z, s * 0.33, h + s * 1.1, s * 0.82); };
  b(-9, 44, 9, 52, 14.4); D(0, 48, 5, 14.4, 9.4, 2.5); for (const s of [-1, 1]) { const o = (x0, x1, ...r) => b(Math.min(s * x0, s * x1), r[0], Math.max(s * x0, s * x1), r[1], r[2]); o(9, 15.8, 43.7, 52.3, 9.8); D(s * 12.4, 48, 2.9, 9.7, 5.2, 1.4); T(s * 19, 48, 5, 30); o(WING.x0, WING.x1, 41.7, 50.4, WING.h2); for (const [x, z, r, h, dr] of DOMES) D(s * x, z, r, WING.h2, h, dr); o(61.6, 72, 41.8, 52.2, 14.6); D(s * END[0], END[1], 4.6, 14.8, 8.4, 2.2); T(s * 77.5, 46, 3.4, 25); }
  const g = new THREE.Group(); for (const [l, m] of [[w, wall], [d, dome]]) { const o = new THREE.Mesh(merge(l.map(x => prep(x))), m); o.castShadow = o.receiveShadow = false; o.userData.soft = o.userData.noAir = true; g.add(o); } g.userData.soft = true; return g;
}
export { V, trim };
