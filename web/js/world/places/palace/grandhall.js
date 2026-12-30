// THE GRAND HALL (wing "halls"): sixty-six metres of audience hall.  Two storeys of horseshoe arches on twin columns, aisles and galleries behind them, a honeycomb that opens into domes and comes down between
// them in stalactites of gold, star lanterns as large as a room, a long mirror of water with a way on either side, and at the end one arch eighteen metres high with nothing in it but the night.
// Own metres: x -13 .. 13, z -33 (the arch) .. 33 (the door from the Heart); the arcades stand at x = +-9.2, their bays are 5 m and lie at z = 5 k, so that the door to the Hall of the Moon (z = 10) stands in one.
// The vault repeats every 10 m: domes over z = 10 k, star lanterns between them at z = 10 k + 5; from the small domes at the sides light falls on the stars of the two ways.
import { THREE, NIGHT_LOOK, createWalk, createMirror, sparks, stillShadows, lastLight, ownEnvironment } from '../common.js';
import { V, lerp, TAU, MeshBuilder, mulberry32, prep, merge, place, box, lathe, Profile, dressed, TILE, archWall, trim, cloth } from '../palace-parts.js';
import { lampUniforms, starShallow, M } from './tools.js';
import { palaceKit, nightStage, archTo, HUE } from './palace.js';
import { furnisher } from './furnish.js';
import { lattice } from './room.js';
import { arrivalsOf } from './plan.js';
import { HOUR } from './light.js';
import { silhouette } from './silhouette.js';
import { vista, vistaStage } from './vistas.js';
import { combOver, combMaterial, starLantern, starSkin, softShaft, divans, frameLine, ringLine, clearNight, glowLattice, lighten, MEDAL, combField, cutOut, withCards } from './halls-parts.js';

const X = 13, Z = 33, A = 9.2, UP = 8.6, TOP = 15.6, PW = 3, PL = 20, LX = 6.2, LY = 10.9;
const LAMPS = { uLant: [0xffa552, 52], uFall: [0xffb866, 1.5], uDome: [0xffb050, 24], uAisle: [0xffa050, 11], uGal: [0xff9a48, 17], uCand: [0xff8c34, 0.55], uNight: [0x5f7cff, 1.6], uSpill: [0xffb068, 22], uBounce: [0xffa050, 0.55] };
const bump = (top, drop, r, p) => d => top - drop * Math.pow(d / r, p), great = bump(24, 6.5, 5.4, 1.5), small = bump(20.5, 3.2, 3, 1.2);
/** The ceiling of one bay of ten metres, z from -5 to 5. */
const ceiling = (x, z) => { const a = Math.abs(x), b = Math.abs(z), h = Math.max(great(Math.hypot(a, b)), small(Math.hypot(a - LX, b))), c = Math.hypot(a - 4.15, b - 5), d = Math.hypot(a, b - 5); return h - 3.3 * Math.exp(-Math.pow(c / 1.0, 1.25)) - 3.0 * Math.exp(-Math.pow(d / 1.25, 1.25)); };

export async function buildHall(engine, { q }) {
  const high = q >= 2, mirrorOn = q > 0, st = nightStage(engine, 'hall', { ...vistaStage('stars'), shadow: false, hemi: 0.30, hemiSky: 0x4a4a90, hemiGround: 0x3a2412, env: 0.3, fog: [0.0011, 0.012], fogColor: 0x241c3c }), { scene, S, F } = st, root = new THREE.Group(); scene.add(root); clearNight(st);
  const walk = createWalk(), occluders = [], furniture = [], K = palaceKit({ engine, st, root, walk, occluders, q }), U = furnisher(K), { mesh, many, mat } = K, gold = mat.gold, marble = mat.marble, plaster = mat.plaster, noCast = { cast: false };
  const moonD = st.key.position.clone().sub(st.key.target.position).normalize(), moonC = st.key.color.clone().multiplyScalar(st.key.intensity); st.key.intensity = 0;            // the moon is reckoned below: it only reaches the terrace
  const wallN = mat.wall(24), low8 = mat.wall(UP - 0.2), hues = [HUE.cyan, HUE.pearl, HUE.saffron, HUE.wine];

  // ---- the two storeys, on either side: the great arches, over them the gallery with twice as many
  const bays = Array.from({ length: 13 }, (_, i) => (i - 6) * 5);
  for (const s of [-1, 1]) {
    K.arcade([s * A, -32.5], [s * A, 32.5], { bays: 13, capital: 4.1, h: UP - 0.2, look: [-s, 0], t: 0.8, r: 0.16, material: low8, rope: 1.8 });
    K.arcade([s * A, -32.5], [s * A, 32.5], { bays: 26, capital: 2.9, y: UP, h: TOP - UP, look: [-s, 0], t: 0.7, r: 0.105, lobes: 7, material: mat.wall(TOP), rope: 1.1 });
    mesh(place(box(1.0, 0.24, 66), [s * (A + 0.3), UP - 0.22, 0]), marble); mesh(place(box(0.06, 0.10, 66), [s * (A - 0.22), UP - 0.14, 0]), gold, noCast); mesh(place(box(0.3, 3.4, 66), [s * (A + 0.17), TOP, 0]), plaster);
    mesh(place(box(3.3, 0.3, 66), [s * (X - 1.35), UP - 0.4, 0]), mat.dark); many(prep(new THREE.BoxGeometry(1, 1, 1)), mat.wood, Array.from({ length: 27 }, (_, i) => M(s * (X - 1.5), UP - 0.5, -32.5 + i * 2.5, 0, [3.1, 0.26, 0.2])), noCast);
    mesh(new THREE.PlaneGeometry(66, TOP - UP).translate(0, (TOP + UP) / 2, 0), mat.wall(TOP), { m: M(s * (X - 0.02), 0, 0, -s * Math.PI / 2) }); mesh(place(box(3.8, 0.3, 66), [s * (X - 1.6), TOP, 0]), mat.dark);
    // the parapet of the gallery
    const p = lattice(-1.25, 0.06, 2.5, 0.84, high ? 0.42 : 0.84, (x, y) => y > 0.05 && y < 0.92, { b: high ? 0.045 : 0.07, t: 0.05 }); many(p, plaster, Array.from({ length: 26 }, (_, i) => M(s * (A + 0.30), UP, -31.25 + i * 2.5, -s * Math.PI / 2)), noCast); mesh(place(box(0.34, 0.09, 65), [s * (A + 0.30), UP + 0.94, 0]), plaster);
    // the outer wall of the aisle: niches with divans, between them windows of blue night
    const nich = bays.filter(z => z % 10), win = bays.filter(z => !(z % 10) && !(s > 0 && z === 10)), holes = [...nich.map(z => ({ at: [s * X, z], w: 3.5, h: 4.7, lobes: 9, solid: true })), ...win.map(z => ({ at: [s * X, z], w: 2.1, h: 4.2, y: 1.1, rope: 1.1, solid: true })), ...(s > 0 ? [{ at: [X, 10], w: 3.46, h: 5.25, lobes: 9 }] : [])];
    K.wall([s * X, -Z], [s * X, Z], { h: UP - 0.2, t: 1.0, look: [-s, 0], holes, material: low8, back: false });
    mesh(merge(nich.map(z => new THREE.PlaneGeometry(4.4, 5.4).rotateY(-s * Math.PI / 2).translate(s * (X + 0.96), 2.7, z))), mat.night, noCast); many(starShallow(8, 0.42), mat.starGold, nich.flatMap(z => [[0, 3.05, 0.52], [-0.95, 3.0, 0.15], [0.95, 3.0, 0.15], [-0.62, 3.85, 0.17], [0.62, 3.85, 0.17], [0, 4.15, 0.12], [-1.2, 2.3, 0.11], [1.2, 2.3, 0.11]].map(([u, y, k]) => M(s * (X + 0.94), y, z + u, -s * Math.PI / 2, k))), noCast);
    mesh(merge(win.map(z => new THREE.PlaneGeometry(2.8, 5).rotateY(-s * Math.PI / 2).translate(s * (X + 0.55), 3.2, z))), glowLattice(S, { color: 0x5878ff, k: 0.55, cell: 0.46, back: 0.04, tag: '-blue' }), noCast);
    const ms = nich.map(z => M(s * (X + 0.62), 0, z, -s * Math.PI / 2)); divans(K, HUE, ms, { len: 3.1, seed: s > 0 ? 2 : 5 }); ms.forEach((m, i) => { const z = nich[i], id = `divan-${s > 0 ? 'e' : 'w'}${i + 1}`; U.block(m, 0, 0.43, 3.2, 0.96, 1.0); [-1, 1].forEach((e, j) => furniture.push(U.seat(m, `${id}-${j + 1}`, { x: e * 0.62, z: 0.52, w: 1.5, look: [e * 0.6, 2.6, 11], up: [e * 0.62, 1.9], title: 'A divan in the aisle', with: `${id}-${2 - j}` }).use)); });
  }

  // ---- the vault: one bay of ten metres, seven times
  const step = high ? 0.75 : 1.05, rows = high ? 15 : 11, y0 = 11.7, ys = Array.from({ length: rows + 1 }, (_, k) => y0 + k * step), combs = combMaterial(S), bay = combOver({ H: ceiling, box: [-A - 0.05, -5, A + 0.05, 5], ys, width: high ? 0.74 : 1.05, grid: high ? 0.14 : 0.2 }), cells = [];
  for (let k = -3; k <= 3; k++) { const o = M(0, 0, k * 10); for (const c of bay.cells) { const m = o.clone().multiply(c); if (Math.abs(m.elements[14]) < Z - 0.25) cells.push(m); } }
  many(bay.shell, combs, Array.from({ length: 5 }, (_, k) => M(0, 0, (k - 2) * 10)), { cast: false, noAir: true }); for (const e of [-1, 1]) mesh(cutOut(bay.shell.clone().translate(0, 0, e * 30), (x, y, z) => Math.abs(z) > Z + 0.3), combs, { cast: false, noAir: true });
  combField(K, cells, combs, { near: 9, mid: 18 });
  { const eyes = [], rings = []; for (let k = -3; k <= 3; k++) { eyes.push([0, ys[rows] + 0.1, k * 10, 1.75]); for (const s of [-1, 1]) eyes.push([s * LX, 19.95 + 0.06, k * 10, 0.86]); }
    mesh(merge(eyes.map(([x, y, z, r]) => new THREE.CircleGeometry(r, high ? 32 : 16).rotateX(Math.PI / 2).translate(x, y, z))), glowLattice(S, { color: 0xffc070, k: 2.2, cell: 0.5, flat: true, back: 0.12 }), noCast); for (const [x, y, z, r] of eyes) rings.push(M(x, y, z, 0, [r, 1, r])); many(lathe([[1.06, 0.06, 0, true], [1.02, -0.10, 0, true], [0.95, -0.14, 0, false], [0.90, -0.06, 0, true], [0.90, 0.06, 0, true]], high ? 40 : 20), mat.starGold, rings, noCast);
    const drops = []; for (let k = -3; k < 3; k++) { drops.push(M(0, ceiling(0, 5) + 0.62, k * 10 + 5, 0, 1.3)); for (const s of [-1, 1]) drops.push(M(s * 4.15, ceiling(4.15, 5) + 0.62, k * 10 + 5)); } many(lathe([[0.001, -1.05, 0, true], [0.05, -0.92, 0, false], [0.02, -0.80, 0, true], [0.12, -0.62, 0, false], [0.17, -0.45, 0, false], [0.10, -0.26, 0, true], [0.26, -0.10, 0, false], [0.30, 0.1, 0, true], [0.2, 0.4, 0, true]], high ? 16 : 8), mat.starGold, drops, noCast); }

  // ---- star lanterns, and the light that falls between them
  const lamps = [], falls = []; for (let k = -3; k < 3; k++) for (const s of [-1, 1]) lamps.push([s * LX, LY, k * 10 + 5]); const skin = starSkin(S, 0xffa040, 2.6), LS = 2.25; many(starLantern(1, 0.44), skin, lamps.map(([x, y, z], i) => M(x, y, z, i * 0.9, LS)), noCast);
  many(prep(new THREE.CylinderGeometry(0.03, 0.03, 1, 6)), gold, lamps.map(([x, y, z]) => M(x, (y + LS + 15.4) / 2, z, 0, [1, 15.4 - y - LS, 1])), { cast: false, noAir: true }); for (const [x, y, z] of lamps) K.flames.push({ at: [x, y, z], size: 6.5, k: 0.30, color: 0xffa24a });
  for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) { const f = softShaft(S, { radius: 1.15, top: 0.7, height: 19.8, lid: 17.6, k: 0.34 }); f.position.set(s * LX, 0, k * 10); f.updateMatrixWorld(); scene.add(f); falls.push(f); }
  K.lanterns([-1, 1].flatMap(s => bays.filter(z => !(z % 10)).map(z => [s * 11.5, 5.4, z, 1.5, UP - 0.5])));

  // ---- the two ends
  const N = 18, arch = archTo(11, N, { lobes: 13, n: high ? 117 : 78 });
  K.wall([-X, -Z], [X, -Z], { h: 24, t: 1.6, look: [0, 1], holes: [{ at: [0, -Z], w: 11, h: N, line: arch, rope: 3.0, frame: false }], material: wallN }); { const mN = M(0, 0, -Z), mO = M(0, 0, -Z - 1.6, Math.PI), fr = (a, b, k, m) => mesh(K.rope(frameLine(a, b), k), gold, { m, cast: false }); for (const m of [mN, mO]) { fr(6.9, 19.6, 2.4, m); fr(7.5, 20.2, 1.3, m); } mesh(K.rope(arch, 2.4), gold, { m: mO, cast: false }); }
  K.wall([-X, Z], [X, Z], { h: 24, t: 0.6, look: [0, -1], holes: [{ at: [0, Z], w: 5.06, h: 8.05, lobes: 13, rope: 2.0 }, ...[-1, 0, 1].map(i => ({ at: [i * 4.6, Z], w: 2.9, h: i ? 5.2 : 6.4, y: 11.2, lobes: 9, rope: 1.4, solid: true }))], material: wallN, back: false }); mesh(new THREE.PlaneGeometry(15, 8).rotateY(Math.PI).translate(0, 14.8, Z + 0.4), glowLattice(S, { color: 0xffa850, k: 0.9, cell: 0.62 }), noCast);
  const doors = K.doors('hall');

  // ---- the floor, polished, and the long mirror
  const floorM = dressed(S, 'pearlfloor', { mirror: mirrorOn, color: 0xd9cdbf, vein: 0.6, glow: 0, lustre: 0.05, slab: { w: 1.6667, d: 1.6667, joint: 0.3 }, roughness: 0.17 }, 'grand-floor', /* glsl */`
    vec2 p = vWPos.xz, a = abs( p ); float px = length( fwidth( p ) ), b = max( a.x - ${(PW + 0.36).toFixed(2)}, a.y - ${(PL + 0.36).toFixed(2)} ); vec3 c = diffuseColor.rgb * 0.8, em = vec3( 0.0 ); float r = roughnessFactor, m = 0.0, mi = 0.75; vec3 GO = vec3( 0.86, 0.56, 0.18 );
    #define LINE( d, w ) ( ( 1.0 - smoothstep( ( w ), ( w ) + px, abs( d ) ) ) * min( 1.0, ( w ) * 2.4 / px + 0.1 ) )
    if ( b > 0.0 && b < 1.0 ) { tile( p / 0.5, 0.020, c, r, m, em, 0.0 ); c *= 0.8; mi = 0.35; } float ln = max( LINE( b - 1.05, 0.03 ), LINE( b + 0.02, 0.03 ) );
    if ( a.x > 9.95 ) { tile( p / 1.25, 0.012, c, r, m, em, 0.0 ); c *= 0.62; mi = 0.4; } ln = max( ln, LINE( a.x - 9.9, 0.035 ) );
    { vec2 g = vec2( a.x - ${LX.toFixed(2)}, ( fract( p.y / 10.0 + 0.5 ) - 0.5 ) * 10.0 ); // a star under every fall of light, small ones between
      vec2 h = abs( g ), g2 = vec2( g.x, 5.0 - abs( g.y ) ), h2 = abs( g2 ); float d1 = min( max( h.x, h.y ), ( h.x + h.y ) * 0.70711 ), d2 = min( max( h2.x, h2.y ), ( h2.x + h2.y ) * 0.70711 ), rr = length( g );
      if ( rr < 1.75 ) { c = mix( c, vec3( 0.88, 0.84, 0.78 ), 0.4 ); } if ( d1 < 1.12 ) { c = vec3( 0.014, 0.045, 0.30 ) * ( 0.7 + 0.8 * texture( uNoiseA, p * 0.23 ).r ); mi = 0.5; } if ( d1 < 0.62 ) { c = vec3( 0.86, 0.82, 0.75 ); mi = 0.7; } if ( d1 < 0.30 ) c = vec3( 0.03, 0.22, 0.30 );
      if ( d2 < 0.55 ) { c = vec3( 0.014, 0.045, 0.30 ); mi = 0.5; } ln = max( ln, max( max( LINE( rr - 1.75, 0.022 ), LINE( d1 - 1.12, 0.03 ) ), max( LINE( d1 - 0.62, 0.02 ), max( LINE( d1 - 0.30, 0.016 ), LINE( d2 - 0.55, 0.022 ) ) ) ) ); if ( rr > 1.75 && d2 > 0.55 ) ln = max( ln, LINE( g.x, 0.014 ) ); }
    { vec2 g = vec2( p.x, a.y - 26.6 ); MEDAL( g, 1.0 ) }  // the great stars before and behind the water
    c = mix( c, GO, ln ); m = mix( m, 0.6, ln ); r = mix( r, 0.3, ln ); s.mirror *= mi * ( 1.0 - 0.7 * ln ); diffuseColor.rgb = c; roughnessFactor = r; metalnessFactor = m;`, { pars: TILE + MEDAL });
  let floor; { const sh = new THREE.Shape([[-14.6, 34.8], [14.6, 34.8], [14.6, -34.4], [-14.6, -34.4]].map(p => new THREE.Vector2(...p))); sh.holes.push(new THREE.Path([[-PW, -PL], [PW, -PL], [PW, PL], [-PW, PL]].map(p => new THREE.Vector2(...p)))); const fl = mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), floorM, noCast); fl.userData.keep = true; floor = fl; }
  { const mb = new MeshBuilder(), c = [[-PW, -PL], [PW, -PL], [PW, PL], [-PW, PL]]; for (let i = 0; i < 4; i++) { const P = c[i], Q = c[(i + 1) % 4]; mb.flat(V(P[0], -0.7, P[1]), V(Q[0], -0.7, Q[1]), V(Q[0], 0, Q[1]), V(P[0], 0, P[1]), [0.6, 0.6, 0, 0], 0, V(-(P[0] + Q[0]), 0, -(P[1] + Q[1]))); } mesh(mb.build(), S.get('lapis', { scale: 1.5 }), noCast);
    const l = [[PW, -PL], [PW, PL], [-PW, PL], [-PW, -PL]], g = trim([...l, l[0], l[1]], [[0, 0], [0, 0.07], [0.05, 0.13], [0.27, 0.13], [0.33, 0.07], [0.33, 0]]); g.rotateX(-Math.PI / 2); mesh(g, marble, noCast); }
  const water = mesh(new THREE.PlaneGeometry(PW * 2, PL * 2).rotateX(-Math.PI / 2), dressed(S, 'pearlfloor', { mirror: mirrorOn, color: 0x020a16, vein: 0, glow: 0, lustre: 0, slab: null, roughness: 0.04 }, 'grand-water', /* glsl */`
    vec2 q = vWPos.xz; vec2 g = ( texture( uNoiseA, q * 0.30 + uTime * 0.008 ).rg - 0.5 ) * 0.018 + ( texture( uNoiseA, q * vec2( 0.09, 0.05 ) - uTime * 0.004 ).gr - 0.5 ) * 0.016; normal = normalize( ( viewMatrix * vec4( normalize( vec3( g.x, 1.0, g.y ) ), 0.0 ) ).xyz ); s.f0 = 0.10;${mirrorOn ? '' : `
    { vec3 v = normalize( vWPos - cameraPosition ), n = normalize( vec3( - g.x, 1.0, - g.y ) ), R = reflect( v, n ); float F = 0.08 + 0.80 * pow( 1.0 - max( dot( - v, n ), 0.0 ), 3.0 ); vec3 c = vec3( 0.20, 0.105, 0.045 );
      if ( abs( R.x ) > 0.03 ) { vec3 w = vWPos + R * ( ( sign( R.x ) * ${A.toFixed(1)} - vWPos.x ) / R.x ); float hi = step( ${UP.toFixed(1)}, w.y ), bw = mix( 5.0, 2.5, hi ), u = abs( fract( w.z / bw + 0.5 ) - 0.5 ) * bw, foot = mix( 0.0, ${UP.toFixed(1)}, hi ), top = mix( 6.4, 13.4, hi ), half_ = bw * 0.36, sp = top - half_, dy = max( w.y - sp, 0.0 ), arch = 1.0 - smoothstep( half_ - 0.16, half_ + 0.16, length( vec2( u, dy ) ) ), rim = exp( - 26.0 * pow( abs( length( vec2( u, dy ) ) - half_ ), 2.0 ) ); // the two storeys of arches, reckoned
        if ( w.y < ${TOP.toFixed(1)} && abs( w.z ) < 33.0 ) { c = mix( vec3( 0.27, 0.135, 0.055 ), vec3( 0.045, 0.026, 0.040 ), arch * step( foot + 0.2, w.y ) ) + vec3( 0.55, 0.30, 0.10 ) * ( rim * 0.5 + exp( - 30.0 * ( w.y - ${UP.toFixed(1)} ) * ( w.y - ${UP.toFixed(1)} ) ) * 0.4 ); } }
      float t = R.y > 0.02 ? ${LY.toFixed(1)} / R.y : 600.0; vec3 a = vWPos + R * t; vec2 u = vec2( abs( a.x ) - ${LX.toFixed(1)}, ( fract( a.z / 10.0 ) - 0.5 ) * 10.0 ); if ( abs( a.z ) < 31.0 ) c += vec3( 1.0, 0.58, 0.22 ) * ( 1.2 * exp( - dot( u, u ) * 0.45 ) + 0.16 * exp( - dot( u, u ) * 0.05 ) );
      if ( R.z < -0.02 ) { vec3 h = vWPos + R * ( ( -33.0 - vWPos.z ) / R.z ); float op = smoothstep( 5.7, 5.3, abs( h.x ) ) * smoothstep( 18.0, 17.0, h.y + 0.10 * h.x * h.x ); c = mix( c, vec3( 0.03, 0.045, 0.16 ) + vec3( 0.16, 0.06, 0.08 ) * exp( - max( h.y, 0.0 ) * 0.25 ), op ); }
      totalEmissiveRadiance += c * F; }`}`), { cast: false, m: M(0, -0.08, 0), soft: true }); water.userData.keep = water.userData.noLamps = true;
  K.candles([-1, 1].flatMap(s => Array.from({ length: 17 }, (_, i) => [s * (PW + 0.70), 0, -PL + i * 2.5])).concat([-1, 1].flatMap(s => [-1.6, 0, 1.6].map(x => [x, 0, s * (PL + 0.70)]))));

  // ---- the terrace under the night
  mesh(new THREE.PlaneGeometry(26, 7.6).rotateX(-Math.PI / 2).translate(0, 0.002, -38.2), mat.floor({ tag: 'night', inner: 'min( 9.0 - abs( p.x ), p.y + 42.0 )', band: 0.7 }), noCast);
  const rail = U.rail([-8.8, -42], [8.8, -42], { id: 'night-rail', out: [0, -1], title: 'The rail under the night' }); furniture.push(...rail.uses); for (const s of [-1, 1]) U.rail([s * 9, -34.7], [s * 9, -42], { out: [s, 0], lean: false });
  walk.floor({ rect: [-X, -Z, X, Z + 0.1] }, 0); walk.floor({ rect: [-9, -42, 9, -Z + 0.1] }, 0); walk.deny({ rect: [-PW - 0.36, -PL - 0.36, PW + 0.36, PL + 0.36] }, { name: 'the long mirror' }); { const pw = (x0, z0, x1, z1, o = {}) => walk.box({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, ...o }); for (const s of [-1, 1]) pw(s > 0 ? 9.0 : -X - 1, -34.9, s > 0 ? X + 1 : -9.0, -34.4); }
  const world = vista('stars', { engine, st, q, lite: true, round: true, at: [0, 0, -42], look: [0, -1] }); scene.add(world.object); K.parts.push(...world.parts); const dusk = lastLight(st, HOUR.court.dusk); scene.add(dusk);

  // ---- silk at the great arch, the night wind in it
  { const silk = mat.silk(HUE.pearl, 0.42), nu = high ? 40 : 18, nv = high ? 44 : 20; for (const s of [-1, 1]) { const o = mesh(cloth(nu, nv, (u, v) => { const w = 0.7 + 2.3 * Math.pow(Math.abs(v - 0.62) / 0.62, 1.4), f = 0.16 * Math.sin(u * TAU * 5 + v * 2.0 + s); return V(s * (5.75 - w * (1 - u) * (v < 0.62 ? 1 : 0.9)), lerp(15.2, 0.06, v) - 0.8 * (1 - u) * Math.sin(v * Math.PI), -Z - 0.75 + f - 0.35 * Math.sin(v * 3.1) * (1 - u)); }, (u, v) => 0.5 + v * (1 - u) * 1.4), silk, { cast: false, soft: true, noAir: true }); o.renderOrder = 5; } }

  // ---- light
  const tune = { ...lampUniforms(LAMPS), uMoonD: { value: moonD }, uMoonC: { value: moonC } }, cand0 = tune.uCand.value.clone();
  K.finish({ key: 'hall', uniforms: tune, pars: 'uniform vec3 uLant, uFall, uDome, uAisle, uGal, uCand, uNight, uSpill, uBounce, uMoonD, uMoonC;', glsl: /* glsl */`
    float sx = P.x > 0.0 ? 1.0 : -1.0, ax = abs( P.x );
    if ( P.z < -34.3 ) { // the terrace and the front of the hall: the moon where the hall does not stand before it, and what falls out of the arch
      float up = ( P.z + 34.6 ) / uMoonD.z * -1.0, mx = P.x + uMoonD.x * up, my = P.y + uMoonD.y * up; float dark = uMoonD.z > 0.0 ? ( 1.0 - step( 13.9, abs( mx ) ) ) * ( 1.0 - step( 26.0, my ) ) : 0.0; if ( P.z > -34.75 ) dark = 1.0; beam( uMoonD, uMoonC * ( 1.0 - dark ) );
      vec3 o = vec3( 0.0, 7.0, -31.0 ) - P; if ( P.z < -34.75 ) wide( normalize( o ), uSpill * ( 1.0 - smoothstep( 6.0, 11.0, abs( P.x ) - ( P.z + 34.6 ) * -0.3 ) ) / ( dot( o, o ) + 30.0 ) ); wide( vec3( 0.0, 0.4, -0.916 ), uNight * 0.55 ); wide( vec3( 0.0, 1.0, 0.0 ), uNight * 0.16 ); }
    else if ( ax > 9.97 && P.y < 8.2 ) { float zk = clamp( floor( P.z / 10.0 + 0.5 ), -3.0, 3.0 ) * 10.0; starNear( vec3( sx * 11.5, 5.4, zk ), uAisle, 9.5, zk ); wide( normalize( vec3( - sx, 0.35, 0.0 ) ), uLant * 0.0042 ); wide( vec3( 0.0, -1.0, 0.0 ), uAisle * 0.02 ); }
    else if ( ax > 9.87 && P.y > 8.5 ) { float zk = ( clamp( floor( P.z / 10.0 ), -4.0, 3.0 ) + 0.5 ) * 10.0; lamp( vec3( sx * 11.0, 9.6, zk ), uGal, 9.0 ); wide( vec3( - sx, 0.0, 0.0 ), uGal * 0.012 ); }
    else {
      float z1 = ( clamp( floor( P.z / 10.0 ), -3.0, 2.0 ) + 0.5 ) * 10.0, z2 = z1 + ( P.z > z1 ? 10.0 : -10.0 ), zk = clamp( floor( P.z / 10.0 + 0.5 ), -3.0, 3.0 ) * 10.0;
      starNear( vec3( sx * ${LX.toFixed(1)}, ${LY.toFixed(1)}, z1 ), uLant, 21.0, z1 ); if ( abs( z2 ) < 26.0 ) starNear( vec3( sx * ${LX.toFixed(1)}, ${LY.toFixed(1)}, z2 ), uLant, 21.0, z2 ); lamp( vec3( - sx * ${LX.toFixed(1)}, ${LY.toFixed(1)}, z1 ), uLant * 0.7, 23.0 );
      if ( P.y > 11.0 ) { lamp( vec3( 0.0, 20.8, zk ), uDome, 9.0 ); lamp( vec3( sx * ${LX.toFixed(1)}, 18.6, zk ), uDome * 0.22, 4.0 ); wide( vec3( 0.0, -1.0, 0.0 ), uBounce ); }
      else { vec2 g = vec2( ax - ${LX.toFixed(1)}, P.z - zk ); float r = length( g ); if ( r < 2.4 && P.y < 8.0 ) wide( vec3( 0.0, 1.0, 0.0 ), uFall * exp( - r * r * 0.9 ) ); wide( normalize( vec3( - P.x, 0.4, 0.0 ) + 1e-4 ), uBounce * 0.12 );
        if ( P.y < 2.4 && ax < 6.6 && ax > 2.5 && abs( P.z ) < 22.0 ) { float zz = clamp( floor( P.z / 2.5 + 0.5 ), -8.0, 8.0 ) * 2.5; lamp( vec3( sx * 3.70, 0.36, zz ), uCand, 3.2 ); } }
      { vec3 o = vec3( 0.0, 8.0, -37.0 ) - P; wide( normalize( o ), uNight / ( dot( o, o ) * 0.012 + 0.6 ) ); } }` });
  const small = lighten(root); scene.add(sparks(engine, K.flames, { halo: 0.3 })); const house = silhouette(S, 'hall'); scene.add(house);
  const motes = F.motes({ radius: 11, height: 14, count: high ? 420 : 140, beamRadius: 12, size: 0.022, intensity: 0.7 }); scene.add(motes);
  const mirror = mirrorOn ? createMirror(engine, S.core, { y: -0.04, scale: 0.5, hide: [water, floor, house, ...small, ...K.parts.filter(p => p.object?.name === 'comb-rim').map(p => p.object)], only: [st.sky.object, dusk, root, world.object, ...falls], lights: 'lit' }) : null, eye = 1.65;
  return {
    stage: st, tune, walk, occluders, furniture, parts: K.parts, look: { ...NIGHT_LOOK, bloom: { strength: 0.30, radius: 0.5, threshold: 0.86, rim: 0.1 } }, lens: { near: 0.1 }, spawn: { at: [0, 29], look: [0, 6, -33] }, arrivals: arrivalsOf('hall'),
    views: { 'grand-hall': { pos: [0, eye, 29], look: [0, 7.4, -33], fov: 66 }, 'the-way': { pos: [6.3, eye, 26], look: [4.6, 5.6, -20], fov: 68 }, 'vault': { pos: [4.6, eye, 8.5], look: [-1.0, 17.0, -6], fov: 74 }, 'aisle': { pos: [11.4, eye, 30], look: [10.6, 3.2, -10], fov: 62 }, 'from-the-arch': { pos: [0.8, eye, -30.5], look: [-0.4, 7.6, 33], fov: 70 }, 'terrace': { pos: [5.5, eye, -41], look: [-1.0, 9.0, -30], fov: 72 } },
    stops: withCards([
      { id: 'long-mirror', title: 'The Long Mirror', note: 'Forty metres of still water: every lantern hangs in this hall twice.', at: [0, 0.3, 14], size: [6, 0.8, 9], focus: { pos: [0, 1.5, 24.5], look: [0, 4.6, -20], fov: 66 } },
      { id: 'stalactites', title: 'The Vault of Gold', note: 'Thousands of small niches; they open into domes, and between the domes they hang down like stalactites.', at: [0, 17, 0], size: [9, 6, 10], focus: { pos: [5.2, eye, 5.4], look: [0.2, 17.6, -4.0], fov: 74 }, label: false },
      { id: 'arch-of-night', title: 'The Arch of the Night', note: 'Eleven metres wide and eighteen high, and nothing hangs in it.', at: [0, 8, -33.8], size: [11, 16, 1.6], focus: { pos: [0, eye, -20.9], look: [0, 8.4, -34], fov: 78 }, lift: -5.5 },
    ]),
    doors, ways: { east: [[0, 26], [6.2, 20], [6.2, -20], [0, -27]], west: [[-6.2, 20], [-6.2, -20], [0, -23]], aisles: [[11.2, 30], [11.2, -31], [0, -31], [-11.2, -31], [-11.2, 30]], out: [[0, -31], [0, -38], [7.6, -40.6], [-7.6, -40.6], [0, -36]] },
    update(t, dt, camera) { st.update(t, dt, camera); tune.uCand.value.copy(cand0).multiplyScalar(1 + 0.07 * Math.sin(t * 5.1) + 0.05 * Math.sin(t * 8.7 + 1)); if (mirror) mirror.render(camera, scene); },
    afterPlace() { if (mirror) S.uniforms.uMirrorOn.value = 0; ownEnvironment(engine, st, [2.2, 3.0, 5.0], 0.5, [motes, ...falls]); if (mirror) mirror.warm(engine.camera, scene); stillShadows(engine); },
  };
}
