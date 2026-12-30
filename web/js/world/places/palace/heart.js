// THE HEART OF THE HOUSE (wing "arts"; its measures and doors are those of plan.js): out of a low dark passage into a hall of eight sides, 30 m across and 20 m high.  Eight great arches on
// columns of white marble stand one step before eight walls; in seven of them a door in a light of its own, in the eighth, to the west, water.  In the floor one star of eight points,
// each point to a door; over it a lantern as large as a room, whose stars wander over the walls.   x east, z south.
import { THREE, NIGHT_LOOK, createWalk, createMirror, pour, sparks, ownEnvironment, stillShadows } from '../common.js';
import { giveLocal } from '../palace-parts.js';
import { palaceKit, nightStage, HUE } from './palace.js';
import { furnisher } from './furnish.js';
import { doorsOf, arrivalsOf, HALVES, ngon } from './plan.js';
import { octWall, greatLantern, greatSkin, hoops, chuteMaterial, basinMaterial, petals, V, TAU, prep, merge, place, box, lathe, dressed, TILE, mulberry32, M } from './arts-parts.js';

const RW = 15, RA = 13.2, HW = 9.2, HA = 10.2, Q = Math.PI / 4;                 // the walls, the ring of great arches before them, their heights
const LAMP = { y: 6.15, s: 4.7 }, LY = LAMP.y + 0.40 * LAMP.s;                                    // the great lantern: its foot, its size, its heart
const HUES = { gallery: 0x2f9a68, guests: 0xc2542a, roof: 0x3258cc, atelier: 0x4a8cc4, hall: 0xcc7a22, moon: 0x7866d6 };      // of the likenesses behind the doors

export async function buildHeart(engine, { q }) {
  const high = q >= 2, st = nightStage(engine, 'heart', { key: 0, hemi: 0.16, hemiSky: 0x3a4a9a, hemiGround: 0x2a1a10, env: 0.3, shadow: false, fog: [0.0003, 0.002] }), { scene, S, F } = st, root = new THREE.Group(); scene.add(root);
  const walk = createWalk(), occluders = [], K = palaceKit({ engine, st, root, walk, occluders, q }), U = furnisher(K), { mesh, many, mat } = K, furniture = [], gold = mat.gold;
  const wallO = octWall(S, { top: HW, cell: 0.62 }), wallR = octWall(S, { top: HA, cell: 0.92, frieze: 0.62 }), side = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], T8 = Math.tan(Math.PI / 8), doors = doorsOf('heart');
  const edge = (i, r) => { const a = i * Q, [x, z] = side(a, r), t = [-Math.sin(a) * r * T8, Math.cos(a) * r * T8]; return [[x - t[0], z - t[1]], [x + t[0], z + t[1]]]; };

  // ---- the eight walls with their doors, and the ring of eight great arches one step before them
  const ways = doors.filter(d => d.to.half !== 'court').map(d => ({ i: ((Math.round(Math.atan2(d.at[2], d.at[0]) / Q) % 8) + 8) % 8, w: d.w + 0.06, h: d.h + 0.05, lobes: d.w > 3.9 ? 13 : 9 })); ways.push({ i: 2, w: 3.0, h: 3.8, lobes: 9 }, { i: 4, w: 4.4, h: 6.6, lobes: 11, solid: true });
  for (let i = 0; i < 8; i++) { const a = i * Q, look = [-Math.cos(a), -Math.sin(a)], o = ways.find(w => w.i === i), [p, r] = edge(i, RW), [p2, r2] = edge(i, RA);
    K.wall(p, r, { h: HW, t: 0.5, look, material: wallO, holes: [{ at: side(a, RW), rope: 1.4, ...o }], back: i === 2 });
    K.wall(p2, r2, { h: HA, t: 0.8, look, material: wallR, holes: [{ at: side(a, RA), w: 8.5, h: 8.95, line: K.archTo(8.5, 8.95, { horse: 0.07, point: 0.12, lobes: 0, n: high ? 72 : 40 }), rope: 2.4, frame: false }] });
    const m = M(...[side(a, RA)[0], 0, side(a, RA)[1]], Math.atan2(look[0], look[1])); mesh(K.rope(K.archTo(8.5, 8.95, { horse: 0.07, point: 0.12, n: high ? 72 : 40 }).map(([x, y]) => [x * 1.055, y * 1.018 + (y > 0.05 ? 0.05 : 0)]), 1.0), gold, { m, cast: false });
    mesh(K.rope(K.archTo(8.5, 8.95, { horse: 0.07, point: 0.12, n: high ? 72 : 40 }), 1.6), gold, { m: m.clone().multiply(M(0, 0, -0.8, Math.PI)), cast: false }); }
  { const ceil = lathe([[RA / Math.cos(Math.PI / 8) - 0.2, HW - 0.02, 0, true], [RW / Math.cos(Math.PI / 8) + 0.3, HW - 0.02, 0, true]], 8); ceil.rotateY(Math.PI / 8); mesh(ceil, mat.dark, { cast: false }); }
  // columns in the eight corners, three together, carrying the cornice
  { const cs = []; for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Q, [x, z] = side(a, 13.52), t = [-Math.sin(a), Math.cos(a)]; cs.push([x - Math.cos(a) * 0.16, z - Math.sin(a) * 0.16], [x - t[0] * 0.86, z - t[1] * 0.86], [x + t[0] * 0.86, z + t[1] * 0.86]); } K.columns(cs, { h: HA - 0.12, r: 0.235 }); const b = lathe([[RA / Math.cos(Math.PI / 8) + 0.05, HA - 0.14, 0.2, true], [RA / Math.cos(Math.PI / 8) - 0.75, HA - 0.14, 0, true], [RA / Math.cos(Math.PI / 8) - 0.85, HA + 0.02, 0, true], [RA / Math.cos(Math.PI / 8) - 0.75, HA + 0.16, 0, true], [RA / Math.cos(Math.PI / 8) + 0.05, HA + 0.16, 0, true]].map(p => p), 8); b.rotateY(Math.PI / 8); mesh(b, mat.marble, { cast: false }); }

  // ---- honeycomb from the eight sides to a ring, a drum of small blue windows, and the dome of stars
  const RD = 9.7, Y1 = 13.1, Y2 = 14.5, rows = high ? 8 : 6, oct = u => { const a = u * TAU, f = ((a + Math.PI / 8) % Q + Q) % Q - Math.PI / 8; return (RA - 0.55) / Math.cos(f); };
  K.vault({ path: (k, u) => { const t = k / rows, a = u * TAU, e = Math.min(1, t * 1.5), r = oct(u) * (1 - e) + RA * 1.0 * e, R = r + (RD - r) * Math.pow(t, 1.15) + 0.35 * Math.sin(Math.PI * t) * Math.cos(a * 8); return [Math.cos(a) * R, Math.sin(a) * R]; }, y: HA + 0.14, top: Y1, rows, width: high ? 0.74 : 0.95, rims: true, shell: S.get('pearl', { glow: 0, vein: 0.1, lustre: 0, roughness: 0.5, color: 0xb08a5e }) });
  const drum = dressed(S, 'pearl', { glow: 0, vein: 0.2, roughness: 0.4 }, 'heart-drum', /* glsl */`
    float a = atan( vWPos.z, vWPos.x ) / 6.2831853 * 40.0, y = ( vWPos.y - ${Y1.toFixed(2)} ) / ${(Y2 - Y1).toFixed(2)}; float px = max( length( fwidth( vWPos ) ), 1e-4 ); vec2 g = vec2( ( fract( a ) - 0.5 ) * 1.52, ( y - 0.14 ) * ${(Y2 - Y1).toFixed(2)} );
    float r = 0.42, top = g.y > 0.46 ? length( vec2( g.x, ( g.y - 0.46 ) * 0.86 ) ) - r : max( abs( g.x ) - r * 0.92, - g.y ); float w = 1.0 - smoothstep( - px, px, top ), rim = 1.0 - smoothstep( 0.03, 0.03 + px, abs( top - 0.045 ) ), id, d = zel( vec2( g.x, g.y ) / 0.28, id ), lat = mix( smoothstep( 0.05, 0.10, d ), 0.7, smoothstep( 0.03, 0.14, px ) );
    vec3 c = diffuseColor.rgb, em = vec3( 0.0 ); float ro = 0.4, me = 0.0; if ( y < 0.10 || y > 0.94 ) { c = vec3( 0.80, 0.50, 0.15 ); me = 0.6; ro = 0.3; } else { tile( vec2( a * 1.52, vWPos.y ) / 0.30, 0.02, c, ro, me, em, 0.0 ); }
    c = mix( c, vec3( 0.86, 0.55, 0.16 ), rim ); me = mix( me, 0.6, rim ); c = mix( c, vec3( 0.02 ), w ); diffuseColor.rgb = c; metalnessFactor = me * ( 1.0 - w ); roughnessFactor = ro; totalEmissiveRadiance += vec3( 0.16, 0.30, 0.95 ) * w * lat * 0.95 + vec3( 0.02, 0.012, 0.003 ) * rim;`, { pars: TILE });
  mesh(lathe([[RD, Y2, 0, true], [RD, Y1, 0, true]], high ? 96 : 48), drum, { cast: false }); mesh(lathe([[RD + 0.4, Y1 - 0.1, 0.2, true], [RD - 0.12, Y1 - 0.1, 0, true], [RD - 0.18, Y1 - 0.02, 0, false], [RD - 0.10, Y1 + 0.08, 0, true], [RD + 0.02, Y1 + 0.1, 0, true]], high ? 96 : 48), mat.starGold, { cast: false });
  const eyeY = K.starDome({ radius: RD - 0.05, height: 6.2, y: Y2 + 0.16, eye: 1.05, m: high ? 32 : 24, rib: 0.13, depth: 0.17 }); mesh(new THREE.CircleGeometry(1.1, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9ab4ff).multiplyScalar(0.9), fog: false }), { cast: false, m: M(0, eyeY + 0.25, 0) });

  // ---- the lantern as large as a room, two hoops of glass lamps round it
  { const L = greatLantern(high), m = M(0, LAMP.y, 0, Q / 2, LAMP.s); const b = mesh(L.body, giveLocal(greatSkin(S)), { m, cast: false }); b.userData.keep = true; mesh(L.solid, gold, { m, cast: false }); mesh(prep(new THREE.CylinderGeometry(0.035, 0.035, eyeY - LAMP.y - LAMP.s, 8)), gold, { m: M(0, (eyeY + LAMP.y + LAMP.s) / 2, 0), cast: false }); K.flames.push({ at: [0, LY, 0], size: 5.6, k: 0.30, color: 0xffa24a }); }
  hoops(K, [{ r: 4.6, y: 8.0, n: high ? 36 : 24, up: 14.4, upR: 6.0 }, { r: 7.7, y: 9.7, n: high ? 60 : 40, up: 14.4, upR: 9.3 }]);

  // ---- the floor: one star of eight points in lapis, pearl and gold, a border of cut tile, slabs beyond it
  const mirrorOn = q > 0, floorMat = dressed(S, 'pearlfloor', { mirror: mirrorOn, glow: 0, vein: 0.5, lustre: 0.15, roughness: 0.12, color: 0xd8cfc4, slab: { w: 1.5, d: 1.5, joint: 0.3 } }, 'heart-floor', /* glsl */`
    vec2 p = vWPos.xz; float px = max( length( fwidth( p ) ), 1e-4 ), r = length( p ), a = atan( p.y, p.x ), f = abs( mod( a + 0.39269908, 0.78539816 ) - 0.39269908 ); vec2 u = r * vec2( cos( f ), sin( f ) ); float R = 12.35, D = R * 0.38268343, o = u.x;
    vec3 c = diffuseColor.rgb * 0.60, em = vec3( 0.0 ); float ro = roughnessFactor, me = 0.0, mi = 1.0, ln = 1e3, n = 0.0;
    for ( int i = 0; i < 4; i++ ) { float t = 0.39269908 + float( i ) * 0.78539816, e = dot( u, vec2( cos( t ), sin( t ) ) ) - D, g = dot( u, vec2( cos( t ), - sin( t ) ) ) - D; n += step( 0.0, e ) + step( 0.0, g ); ln = min( ln, min( abs( e ), abs( g ) ) ); }
    bool inside = dot( u, vec2( 0.38268343, 0.92387953 ) ) < D && p.y < 15.4;
    if ( inside && o < 13.0 ) { // the star: every crossing of its lines changes the stone
      vec3 lap = vec3( 0.014, 0.045, 0.30 ) * ( 0.7 + 0.9 * texture( uNoiseA, p * 0.23 ).r ), nig = vec3( 0.012, 0.014, 0.034 ), pea = diffuseColor.rgb * vec3( 0.66, 0.62, 0.58 ), ros = vec3( 0.26, 0.10, 0.075 );
      c = n < 0.5 ? nig : n < 1.5 ? pea : n < 2.5 ? lap : pea * 0.9; mi = n < 0.5 || ( n > 1.5 && n < 2.5 ) ? 0.8 : 1.0;
      if ( n > 1.5 && n < 2.5 ) { float id, d = zel( p / 0.72, id ), w = ( 1.0 - smoothstep( 0.012, 0.012 + px / 0.72, d ) ) * min( 1.0, 0.03 / ( px / 0.72 ) ); c = mix( c, vec3( 0.80, 0.50, 0.15 ), w * 0.8 ); }
      float g = 1.0 - smoothstep( 0.040, 0.040 + px, ln ), g2 = 1.0 - smoothstep( 0.010, 0.010 + px, abs( ln - 0.13 ) ); g = max( g, g2 * min( 1.0, 0.02 / px ) ); c = mix( c, vec3( 0.88, 0.57, 0.18 ), g ); me = g * 0.6; ro = mix( ro, 0.28, g ); mi *= 1.0 - g * 0.7;
      if ( r < 2.35 ) { tile( p / 0.78 + 0.5, 0.016, c, ro, me, em, 0.0 ); mi = 0.6; } if ( abs( r - 2.40 ) < 0.06 ) { c = vec3( 0.88, 0.57, 0.18 ); me = 0.6; ro = 0.3; } }
    if ( o > 12.42 && o < 13.02 ) { tile( p / 0.42, 0.02, c, ro, me, em, 0.0 ); c *= 0.8; mi = 0.35; } if ( ( abs( o - 12.40 ) < 0.03 || abs( o - 13.04 ) < 0.03 ) ) { c = vec3( 0.80, 0.50, 0.15 ); me = 0.55; ro = 0.35; }
    if ( p.y > 15.2 ) { float w = 1.0 - smoothstep( 0.02, 0.02 + px, min( p.x < 0.02 && p.y > 21.0 ? abs( p.y - 23.4 ) : 9.0, p.y < 23.42 ? abs( p.x ) : 9.0 ) ); c = mix( c * 0.7, vec3( 0.95, 0.62, 0.20 ), w ); em += vec3( 0.5, 0.26, 0.06 ) * w; }
    diffuseColor.rgb = c; roughnessFactor = ro; metalnessFactor = me; totalEmissiveRadiance += em; s.mirror *= mi;`, { pars: TILE });
  const shape = pts => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), H = HALVES.heart.rooms, floor = mesh(merge([shape(ngon(8, RW + 0.12)), shape([[-1.95, 15.13], [1.95, 15.13], [1.95, 25.25], [-14.7, 25.25], [-14.7, 21.55], [-1.95, 21.55]])]), floorMat, { cast: false }); floor.userData.keep = true;
  walk.floor({ poly: ngon(8, RW) }, 0); for (const r of H.slice(1)) walk.floor({ poly: r.p }, 0); walk.floor({ rect: [-1.45, 14.4, 1.45, 15.8] }, 0);

  // ---- the dark passage from the honeycomb hall: low, one turn, a thread of gold in the floor
  { const w = octWall(S, { top: 4.4, cell: 0.42, dado: 1.2, frieze: 0.3, ground: [0.016, 0.034, 0.17], tint: [0.80, 0.62, 0.44] }), o = { h: 4.4, t: 0.4, material: w, back: false }; K.wall([-1.9, 15.5], [-1.9, 21.6], { ...o, look: [1, 0] }); K.wall([1.9, 15.5], [1.9, 25.2], { ...o, look: [-1, 0] }); K.wall([-14.6, 21.6], [-1.9, 21.6], { ...o, look: [0, 1] }); K.wall([-14.6, 25.2], [1.9, 25.2], { ...o, look: [0, -1] }); K.wall([-14.6, 21.6], [-14.6, 25.2], { ...o, look: [1, 0], holes: [{ at: [-14.6, 23.4], w: 2.56, h: 4.02, lobes: 9, frame: false }] });
    mesh(merge([place(box(4.6, 0.3, 11), [0, 4.4, 20.4]), place(box(14, 0.3, 4.4), [-8, 4.4, 23.4])]), mat.dark, { cast: false }); const b = []; for (let i = 0; i < 17; i++) b.push(place(box(0.16, 0.22, 3.6), [-14.2 + i * 0.98, 4.18, 23.4])); for (let i = 0; i < 6; i++) b.push(place(box(3.8, 0.22, 0.16), [0, 4.18, 16.4 + i * 0.98])); mesh(merge(b), mat.wood, { cast: false });
    K.lanterns([[0, 3.05, 23.4, 0.62, 4.4], [-10.6, 3.05, 23.4, 0.5, 4.4]]); K.candles([[-1.62, 0, 16.6], [1.62, 0, 16.6], [-1.62, 0, 19.4], [1.62, 0, 19.4]], { size: 0.36, k: 0.9 }); for (const [x, z] of [[-1.62, 16.6], [1.62, 16.6], [-1.62, 19.4], [1.62, 19.4]]) walk.post({ x, z, r: 0.10, y1: 0.4 }); }

  // ---- the quiet side: water sliding over scales of marble into a raised basin, a light under it, petals, small flames
  const X0 = -17.7, PX = -13.95, PZ = 2.05, WY = 0.40;
  { const back = octWall(S, { top: 7.2, cell: 0.5, dado: 1.2 }), g = [box(0.3, 7.4, 5.2)]; mesh(place(g[0], [X0 - 0.15, 0, 0]), back, { cast: false }); for (const s of [-1, 1]) mesh(place(box(3.0, 7.4, 0.3), [X0 + 1.2, 0, s * 2.55]), back, { cast: false }); mesh(place(box(2.5, 0.3, 5.4), [X0 + 1.1, 7.2, 0]), mat.dark, { cast: false });
    const ch = prep(new THREE.PlaneGeometry(1.9, 4.6, 1, 1).rotateY(Math.PI / 2)); { const p = ch.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getY(i) < 0 ? 0.95 : 0); ch.computeVertexNormals(); } const chute = mesh(ch, chuteMaterial(S), { m: M(X0 + 0.12, WY + 2.3, 0), cast: false }); chute.userData.keep = true;
    for (const s of [-1, 1]) { const l = Math.hypot(0.95, 4.6), t = place(box(0.16, l, 0.14), [0, -l / 2, 0]); t.rotateZ(Math.atan2(0.95, 4.6)); mesh(t, gold, { m: M(X0 + 0.60, WY + 2.3, s * 1.02), cast: false }); } mesh(K.rope(K.archTo(2.3, 1.7, { lobes: 7 }), 1.0), gold, { m: M(X0 + 0.03, 4.55, 0, Math.PI / 2), cast: false }); mesh(new THREE.ShapeGeometry(new THREE.Shape(K.archTo(2.3, 1.7, { lobes: 7 }).map(p => new THREE.Vector2(...p)))), mat.night, { m: M(X0 + 0.02, 4.55, 0, Math.PI / 2), cast: false });
    const rim = [[0, 0, 0, true], [0.40, 0, 0, true], [0.40, 0.06, 0, true], [0.34, 0.10, 0, true], [0.34, 0.36, 0, true], [0.42, 0.40, 0, true], [0.42, 0.50, 0, true], [0, 0.50, 0, true]]; const bar = (L, m) => { const mb = place(box(L, 0.50, 0.42), [0, 0, 0]); mesh(mb, mat.marble, { m }); mesh(place(box(L + 0.06, 0.09, 0.52), [0, 0.44, 0]), mat.marble, { m }); mesh(place(box(L + 0.02, 0.03, 0.44), [0, 0.38, 0]), gold, { m, cast: false }); };
    bar(PZ * 2 + 0.42, M(PX, 0, 0, Math.PI / 2)); for (const s of [-1, 1]) bar(PX - X0 - 0.2, M((X0 + PX) / 2, 0, s * PZ)); const water = mesh(new THREE.PlaneGeometry(PX - X0, PZ * 2).rotateX(-Math.PI / 2), basinMaterial(S, [X0 + 1.2, 0], 'heart'), { m: M((X0 + PX) / 2, WY, 0), cast: false, soft: true }); water.userData.keep = true;
    walk.box({ x: (X0 + PX) / 2, z: 0, w: PX - X0 + 0.55, d: PZ * 2 + 0.55, y1: 1.2 }); const r = mulberry32(4), l = []; for (let i = 0; i < 46; i++) l.push([X0 + 1.4 + r() * 2.0, WY + 0.008, (r() - 0.5) * 3.5]); petals(K, l); K.candles([[-15.0, WY - 0.02, -0.9], [-14.6, WY - 0.02, 0.7], [-15.6, WY - 0.02, 1.35], [-15.7, WY - 0.02, -1.5]], { size: 0.34 }); }
  // a place to rest on either side of the water and of the way one came by
  for (const [m, id, look] of [[M(-14.9, 0, 3.35, Math.PI / 2), 'water-south', [0, 1.6, 6]], [M(-14.9, 0, -3.35, Math.PI / 2), 'water-north', [0, 1.6, 6]], [M(-3.05, 0, 14.9, Math.PI), 'heart-west', [0, 5, 12]], [M(3.05, 0, 14.9, Math.PI), 'heart-east', [0, 5, 12]]]) furniture.push(...U.divan(m, { id, len: 1.7, seed: id.length, look, title: 'A divan in the Heart' }).uses);

  K.doors('heart', { hue: { ...HUES, court: 0xffa050 } });

  // ---- light: the lantern, whose stars wander; at each door its own colour; a hidden glow under the honeycomb; the moon through the dome
  const uTurn = { value: 0 }, hues = [0x6fe0a8, 0xff7a48, 0xff9a48, 0x5080ff, 0x4fd6e0, 0x8ed0ff, 0xffa040, 0xb09cff].map(h => new THREE.Color(h)), kd = [15, 13, 10, 14, 18, 17, 24, 17], md = st.sky.moonDir;
  const glsl = /* glsl */`
    if ( P.z > 15.45 && P.x > - 14.7 ) { starNear( vec3( 0.0, 3.05, 23.4 ), vec3( 1.0, 0.56, 0.22 ) * 4.6, 8.0, 0.4 ); starNear( vec3( -10.6, 3.05, 23.4 ), vec3( 1.0, 0.56, 0.22 ) * 3.4, 7.0, 1.2 ); lamp( vec3( 0.0, 2.2, 14.0 ), vec3( 1.0, 0.60, 0.26 ) * 2.6, 8.0 ); lamp( vec3( -5.4, 1.0, 23.4 ), vec3( 1.0, 0.50, 0.18 ) * 1.5, 6.5 ); lamp( vec3( 0.0, 0.5, clamp( P.z, 16.0, 20.0 ) ), vec3( 1.0, 0.52, 0.18 ) * 0.22, 2.4 ); }
    else {
      vec3 dw = vec3( 0.0, ${LY.toFixed(2)}, 0.0 ) - P; float w2 = max( dot( dw, dw ), 0.01 ); vec3 dn = - dw / sqrt( w2 );
      { float el = asin( clamp( dn.y, -1.0, 1.0 ) ); vec2 sq = vec2( ( atan( dn.z, dn.x + 1e-5 ) + uTurn ) * 3.8197186, el * 3.8197186 ); float hol = FACES( dw ) ? pierced( sq, 0.06 ) : 0.4; hol = mix( hol, 0.55, smoothstep( 0.80, 0.97, abs( dn.y ) ) ); lamp( vec3( 0.0, ${LY.toFixed(2)}, 0.0 ), uBig * ( 0.10 + 1.25 * hol * hol ) * ( P.y > 9.0 ? 0.55 : 1.0 ), 40.0 ); }
      float si = floor( atan( P.z, P.x + 1e-5 ) / 0.78539816 + 0.5 ), an = si * 0.78539816; int k = int( mod( si + 8.0, 8.0 ) ); vec3 dc = uDoor[ k ]; float rr = length( P.xz );
      if ( rr > 5.0 && P.y < 9.4 ) lamp( vec3( cos( an ) * 14.3, 2.7, sin( an ) * 14.3 ), dc, 8.6 );
      if ( P.x < - 13.6 && abs( P.z ) < 3.4 ) { lamp( vec3( -15.6, 0.7, 0.0 ), vec3( 0.20, 0.80, 0.95 ) * 5.0, 7.5 ); lamp( vec3( -15.4, 4.6, 0.0 ), vec3( 0.5, 0.75, 1.0 ) * 4.0, 7.0 ); }
      if ( P.y > 9.7 && P.y < 14.6 ) wide( normalize( vec3( - P.x * 0.30, -3.0, - P.z * 0.30 ) ), vec3( 1.0, 0.55, 0.22 ) * 0.8 * exp( - max( P.y - 10.2, 0.0 ) * 0.42 ) );
      if ( P.y > 14.0 ) wide( normalize( vec3( - P.x, 0.5, - P.z ) + 1e-4 ), vec3( 0.35, 0.42, 1.0 ) * 0.7 );
      { vec2 h = P.xz + uMoonD.xz * ( ( 15.5 - P.y ) / uMoonD.y ); float R = length( h ); if ( R < 9.4 && P.y < 9.0 && rr < 14.6 && FACES( uMoonD ) ) { float id, d = zel( h / 1.7, id ), st = ( id < 1.5 ? 1.0 : 0.0 ) * smoothstep( 0.02, 0.11, d ); beam( uMoonD, vec3( 0.34, 0.50, 1.0 ) * 2.1 * st * smoothstep( 9.4, 8.2, R ) ); } }
    }`;
  K.finish({ key: 'heart', glsl, uniforms: { uTurn, uBig: { value: new THREE.Color(0xffa850).multiplyScalar(96) }, uDoor: { value: hues.map((c, i) => c.clone().multiplyScalar(kd[i])) }, uMoonD: { value: md } }, pars: 'uniform float uTurn; uniform vec3 uBig, uDoor[ 8 ], uMoonD;' });
  const shaft = pour(st, { radius: 1.9, top: 0.72, height: LAMP.y - 0.02, color: 0xffb75e, strength: 0.34, edge: 0.15, comb: 0.8, rays: 7, head: 1.6, headLength: 1.8, foot: 0.25, soft: 1.3, steps: high ? 18 : 12, walkIn: true }); shaft.position.y = 0.05; scene.add(shaft); const airs = [shaft];
  if (q > 0) { const L = 25, b = pour(st, { radius: 2.6, top: 2.6, height: L, color: 0x7f9cff, strength: 0.17, edge: 0.2, comb: 0.95, rays: 11, head: 0, foot: 0, soft: 1.6, steps: 14, fadeTop: 0.3 }); b.quaternion.setFromUnitVectors(V(0, 1, 0), md); b.position.copy(V(0, 18.5, 0).addScaledVector(md, -L + 1.0)); scene.add(b); airs.push(b); }
  const motes = F.motes({ radius: 1.8, height: 6, count: high ? 260 : 110, beamRadius: 1.6, size: 0.016, intensity: 1.0 }); scene.add(motes); scene.add(sparks(engine, K.flames));
  const mirror = mirrorOn ? createMirror(engine, S.core, { y: 0, scale: 0.42, hide: [floor], only: [root], lights: 'lit' }) : null, eye = 1.65;
  const note = 'Eight points, eight sides: north the Grand Hall, north-east the Hall of the Moon, east the Gallery of the Worlds, south-east the guests, south the court, south-west the stair to the roof, west the water, north-west the Atelier.';
  return {
    stage: st, walk, occluders, look: { ...NIGHT_LOOK, bloom: { strength: 0.32, radius: 0.55, threshold: 0.86, rim: 0.1 } }, lens: { near: 0.1 }, parts: K.parts, furniture, doors, arrivals: arrivalsOf('heart'), spawn: { at: [0, 11.6, 0], look: [0, 4.6, -15] },
    views: { heart: { pos: [0, eye, 11.6], look: [0, 4.9, -15], fov: 72 }, 'heart-dome': { pos: [3.6, eye, 8.6], look: [-1.2, 11.6, -3.4], fov: 80 }, 'heart-water': { pos: [-5.2, eye, 3.6], look: [-16, 2.6, -0.6], fov: 64 }, 'heart-passage': { pos: [-9.6, eye, 23.4], look: [4, 2.0, 22.6], fov: 66 } },
    stops: [
      { id: 'star', title: 'The Star of the Ways', note, at: [0, 0.1, 0], size: [4.6, 0.4, 4.6], focus: { pos: [0, eye, 6.4], look: [0, 0.6, -2.0], fov: 68 }, lift: 0.9 },
      { id: 'lantern', title: 'The Great Lantern', note: 'Brass pierced with stars, as large as a room; what falls through it wanders slowly over the walls.', at: [0, LY, 0], size: [4, 4.6, 4], focus: { pos: [5.0, eye, 7.6], look: [0, 8.6, -0.4], fov: 76 }, label: false },
      { id: 'water', title: 'The Quiet Side', note: 'Water runs down over scales of marble and makes no more noise than a breath.', at: [-15.6, 1.6, 0], size: [3.0, 3.2, 3.8], focus: { pos: [-10.4, eye, 1.5], look: [-16.4, 2.2, -0.2], fov: 58 }, lift: 1.4 },
    ],
    ways: { passage: [[-11.8, 23.4], [0, 23.4], [0, 17], [0, 11]], round: HALVES.heart && [[0, 11], [9, 6], [11, 0], [8, -8], [0, -11], [-8, -8], [-11, 0], [-8, 8], [0, 11]], sides: [[12.6, 3.0], [12.6, -3.2], [-3.4, -13.9], [3.4, -13.9]] },
    update(t, dt, camera) { st.update(t, dt, camera); uTurn.value = t * 0.012; if (mirror) mirror.render(camera, scene); },
    afterPlace() { if (mirror) S.uniforms.uMirrorOn.value = 0; ownEnvironment(engine, st, [6, 3.2, 5], 0.36, [motes, ...airs]); if (mirror) mirror.warm(engine.camera, scene); stillShadows(engine); },
  };
}
