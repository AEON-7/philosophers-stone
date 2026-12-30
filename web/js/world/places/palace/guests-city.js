// THE CITY SUITE: white and lapis.  A white honeycomb closes over the room to one small dome of stars; one lamp as wide as a table hangs from it; screens of cut cedar
// stand before the light; on a table lies a small white model of a city with domes.
import { THREE } from '../common.js';
import { prep, merge, place, box, cyl, lathe, dressed } from '../palace-parts.js';
import { lattice } from './room.js';
import { M, V, TAU, carved, wallOf, floorOf, headSilk, starLine, rgb, screenOf, jar, mulberry32 } from './guests-parts.js';

export const city = {
  full: true,                                         // the whole city of the gallery, out to its hills: the light one leaves them bare
  stage: { hemi: 0.20, env: 0.34 }, hue: { guests: 0xffb070 }, lobes: 13, seed: 4,
  world: [0xe8d4ff, 27], warm: [0xffecd8, 21], lampHue: 0xffc890, envK: 0.45, moonOut: '0.3', lamps: [[0, 6.5, 0.2, 2.6, 11.5, 17, 13], [-4.9, 3.5, -5.6, 0.75, 6.9, 3.4, 7], [5.6, 3.4, 6.2, 0.75, 6.8, 3.4, 7], [-5.6, 3.4, 6.6, 0.75, 6.8, 3.2, 7]],
  stones: (S, K) => ({ gold: dressed(S, 'gold', { roughness: 0.42 }, 'guest-gold', ''), plaster: S.get('pearl', { glow: 0, vein: 0.12, lustre: 0.3, roughness: 0.46, color: 0xf8f5ef }), lapis: S.get('lapis', { scale: 1.6 }) }),
  wall: (S, top) => wallOf(S, 'city', { top, dado: `tile5( q / 0.40, 0.020, ${rgb(0xf4f1ea)}, ${rgb(0x0d2a9c)}, ${rgb(0xeef0f2)}, ${rgb(0x3f78c8)}, ${rgb(0x0a1a66)}, vec3( 0.86, 0.60, 0.22 ), c, r, m );`, field: carved({ fn: 'gebs', cell: 0.98, depth: 0.10, front: 'vec3( 0.98, 0.97, 0.95 )', back: rgb(0x12309c), rough: 0.5 }) }),
  floor: S => floorOf(S, 'city', { color: 0xf2efe9, slab: null, roughness: 0.16, vein: 0.5, code: /* glsl */`
      float b = max( abs( p.x ) - 5.75, abs( p.y ) - 6.75 ); if ( p.y < -8.2 ) b = max( abs( p.x ) - 5.0, abs( p.y + 11.0 ) - 1.4 );
      if ( b < 0.0 ) { float id, d = zel( p / 1.45 + 0.5, id ), q2 = px / 1.45, ln = ( 1.0 - smoothstep( 0.0060, 0.0060 + q2, d ) ) * min( 1.0, 0.013 / q2 + 0.15 ); c *= 0.94; if ( id == 1.0 ) c = ${rgb(0x10309a)} * ( 0.55 + 0.9 * texture( uNoiseA, p * 0.7 ).r ); else if ( id == 3.0 ) c = ${rgb(0x4f86cc)}; else if ( id == 4.0 ) c = ${rgb(0x0c1c62)} * ( 0.7 + 0.6 * texture( uNoiseA, p * 0.9 ).g ); c = mix( c, vec3( 0.84, 0.54, 0.17 ), ln ); m = ln * 0.5; r = mix( r, 0.46, ln ); }
      else if ( b > 0.05 && b < 0.62 ) { tile5( p / 0.285, 0.020, ${rgb(0xf4f1ea)}, ${rgb(0x0d2a9c)}, ${rgb(0xe6e8ea)}, ${rgb(0x3f78c8)}, ${rgb(0x0a1a66)}, vec3( 0.86, 0.60, 0.22 ), c, r, m ); c *= 0.85; } else if ( b < 0.68 ) { c = vec3( 0.80, 0.50, 0.15 ); m = 0.55; r = 0.34; }` }),
  behind: S => screenOf(S, { color: 0xffa650, k: 0.75, wood: 0x4a2814, tag: 'city' }),
  pool: starLine(1.98, 8, 0.80), water: { color: 0x04142c, glow: 0x1a6ac8, k: 0.16 },
  hues: { cyan: 0x6f9ae0, pearl: 0xf6f3ec, saffron: 0xd8a850, wine: 0x1a2f86 }, throw: 0xf2ece0,
  bed: { cover: 0x2448c0, trimHue: 0xf6f3ec }, seat: 0x1f45b4, divan: 0x1c3a9c, bedNote: 'Lie down: the lights of the city move over the honeycomb. Any step gets you up again.', above: [0.4, 3.4, -9.0],
  archTitle: 'The Arch of the City', archNote: 'Below lies a city that is very old and far ahead of us; every lamp down there is somebody\'s evening.', railNote: 'The lantern ships pass at the height of the terrace.',
  poolTitle: 'The Star Bath', poolNote: 'An eight-pointed star of warm water, lit from its own ground.',
  glow: [[4.55, 0.35, -1.05, 0x3f8cff, 2.2, 4.5]],
  ceiling(G) {
    const { K, mesh, mat } = G; K.vault({ hw: 7, hd: 8, to: 2.35, y: 6.4, top: 10.3, rows: G.high ? 12 : 8, width: G.high ? 0.54 : 0.7 }); K.starDome({ radius: 2.42, height: 2.2, y: 10.42, eye: 0.3, m: 16, rib: 0.05, depth: 0.07 });
  },
  dress(G) {
    const { K, U, S, mesh, many, mat, high, flames, walk } = G;
    headSilk(G, { silk: mat.silk(0xf4f1ea, 0.42), y: 4.9 }); mesh(lathe([[0.001, 0.42, 0, true], [0.10, 0.30, 0, false], [0.30, 0.12, 0, false], [0.42, 0, 0, true], [0.45, 0.03, 0, true], [0.46, -0.05, 0, true], [0.40, -0.05, 0, true]], 24), mat.gold, { m: M(-6.75, 4.92, -1.5) });
    // a folding screen of cut cedar, three leaves, between the bed and the divan
    { const w = 0.92, h = 2.15, leaf = lattice(-w / 2 + 0.05, 0.10, w - 0.10, h - 0.2, 0.21, (x, y) => Math.abs(x) < w / 2 - 0.04 && y > 0.1 && y < h - 0.06, { b: 0.020, t: 0.035 }), fr = merge([place(box(0.06, h, 0.06), [-w / 2, 0, 0]), place(box(0.06, h, 0.06), [w / 2, 0, 0]), place(box(w, 0.07, 0.05), [0, 0.06, 0]), place(box(w, 0.07, 0.05), [0, h - 0.07, 0])]); let x = -6.35, z = 1.72; [0.5, -0.5, 0.5].forEach((a, i) => { const cx = x + Math.cos(a) * w / 2, cz = z - Math.sin(a) * w / 2, m = M(cx, 0, cz, a); mesh(leaf.clone(), mat.wood, { m }); mesh(fr.clone(), mat.gold, { m, cast: false }); walk.box({ x: cx, z: cz, w, d: 0.10, ry: a, y1: h }); x += Math.cos(a) * w; z -= Math.sin(a) * w; }); }
    // the model of a city with domes, on an eight-sided table
    { const o = [-4.9, -5.7], r = mulberry32(12), y = 0.80; mesh(merge([place(cyl(0.98, 0.98, 0.06, 8), [0, y - 0.06, 0]), place(cyl(0.80, 0.86, 0.10, 8), [0, y - 0.16, 0]), place(cyl(0.16, 0.30, y - 0.16, 8), [0, 0, 0]), place(cyl(0.62, 0.68, 0.06, 8), [0, 0, 0])]), mat.wood, { m: M(o[0], 0, o[1], Math.PI / 8) }); mesh(prep(new THREE.TorusGeometry(0.985, 0.016, 5, 8)).rotateX(Math.PI / 2), mat.gold, { m: M(o[0], y, o[1], 0) }); const b = [], d = [], t = []; mesh(place(cyl(0.90, 0.93, 0.03, 8), [0, y, 0]), mat.plaster, { m: M(o[0], 0, o[1], Math.PI / 8), cast: false }); mesh(place(cyl(0.20, 0.20, 0.004, 24), [0, y + 0.03, 0]), mat.lapis, { m: M(o[0] + 0.45, 0, o[1] + 0.28), cast: false }); const dome = [o[0], y, o[1]]; b.push(M(...dome, 0.4, [0.24, 0.20, 0.24])); d.push(M(dome[0], y + 0.20, dome[2], 0, 0.115)); for (const [q0, q1] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.push(M(dome[0] + q0 * 0.17, y, dome[2] + q1 * 0.17, 0.4, [0.026, 0.48, 0.026])); for (let i = 6; i < 210; i++) { const a = i * 2.39996, R = 0.85 * Math.sqrt((i + 0.5) / 210); if (Math.hypot(Math.cos(a) * R - 0.45, Math.sin(a) * R - 0.28) < 0.25) continue; const h = 0.07 + 0.13 * Math.exp(-R * R * 3) * (0.5 + 0.8 * r()), s = 0.050 + 0.040 * r(), X = o[0] + Math.cos(a) * R, Z = o[1] + Math.sin(a) * R; b.push(M(X, y, Z, Math.round(r() * 3) * 0.4, [s, h, s * (0.8 + 0.5 * r())])); if (i % 7 === 0) d.push(M(X, y + h, Z, 0, s * 0.46)); if (i % 23 === 3) t.push(M(X, y, Z, 0.3, [0.020, h * 1.7 + 0.08, 0.020])); } const cube = prep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)); many(cube, mat.plaster, [...b, ...t]); many(prep(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2)), mat.starGold, d); walk.post({ x: o[0], z: o[1], r: 1.02, y1: 1.4 }); G.stops.push({ id: 'model', title: 'The Small City', note: 'A model in white plaster and gilt, as a guest would like to hold a city: all at once.', at: [o[0], 1.0, o[1]], size: [2, 0.7, 2], focus: { pos: [-3.3, 1.65, -4.4], look: [o[0], 0.9, o[1]], fov: 56 } }); }
    // jars of lapis in the niches, lamps between them
    { const l = [], c = []; for (const s of [-1, 1]) for (const z of G.side) if (!(s < 0 && z === -1.05)) (s > 0) === (z > 0) ? (l.push(M(s * 6.84, 0, z, 0, 1.5)), walk.post({ x: s * 6.84, z, r: 0.42, y1: 1.4 })) : c.push([s * 6.82, 0, z - 0.3], [s * 6.80, 0, z], [s * 6.82, 0, z + 0.3]); many(jar(high ? 32 : 18), dressed(S, 'lapis', { scale: 1.2 }, 'guest-glaze', 'roughnessFactor = 0.10;'), l); K.candles(c); }
    { const [x, z] = G.POOL; K.candles([[x - 2.35, 0, z - 1.4], [x - 2.45, 0, z + 1.5], [x + 1.0, 0, z + 2.35], [x - 0.6, 0, z - 2.45]]); }
    K.candles([[-5.6, 0, -9.5], [-5.35, 0, -9.35], [5.5, 0, -12.4], [5.25, 0, -12.45]], { size: 0.5 });
  },
};
