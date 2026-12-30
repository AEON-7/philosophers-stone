// THE FOUR SUITES (wing "guests"): one plan, four worlds.  In by the south, the bed on the left, a pool to bathe in on the right, a writing table behind it, a
// divan in the corner, two chairs before the great arch, and beyond the arch a terrace with a rail and the suite's own vista (vistas.js).
//   guests-rainforest.js  a house of glass: vines on pearl ribs, orchids, a veil of water          guests-desert.js  a tent of striped wool, a brazier, copper
//   guests-city.js        a white honeycomb, lapis, screens with light behind them                 guests-stars.js   a dome of stars, stars hung in the air, a floor that holds them
// Each of those says: its stones (stones), its ceiling (ceiling), what stands in it (dress), its lamps, its light.  Measures, doors and spots are those of plan.js.
import { THREE, NIGHT_LOOK, createWalk, createMirror, sparks, ownEnvironment, stillShadows } from '../common.js';
import { prep, merge, place, box, lathe } from '../palace-parts.js';
import { nightStage, palaceKit, archTo, BODY, HUE } from './palace.js';
import { furnisher } from './furnish.js';
import { M } from './tools.js';
import { HALVES, arrivalsOf } from './plan.js';
import { vista, vistaStage } from './vistas.js';
import { poolWater, basin, openBook, throwOver, tray, teapot, glassCup, lowTable, rgb } from './guests-parts.js';
import { rainforest } from './guests-rainforest.js';
import { desert } from './guests-desert.js';
import { city } from './guests-city.js';
import { stars } from './guests-stars.js';

const WORLDS = { rainforest, desert, city, stars }, W = 7, D = 8, TOP = 6.4, TZ = -13, EYE = 1.65;
export const POOL = [4.55, -1.05];
const v3 = a => `vec3( ${a.map(x => x.toFixed(3)).join(', ')} )`;

/** name: 'rainforest' | 'desert' | 'city' | 'stars' */
export const suite = name => async (engine, { q }) => {
  const H = HALVES[name], C = WORLDS[name], high = q >= 2, st = nightStage(engine, name, { hemi: 0.14, env: 0.3, ...vistaStage(H.vista), ...(C.stage || {}), shadow: { half: 13, near: 1, far: 70, at: [0, 3, -2], bias: 0.02 } }), { scene, S, F } = st;
  const root = new THREE.Group(); scene.add(root); const walk = createWalk(), occluders = [], K = palaceKit({ engine, st, root, walk, occluders, q }), { mesh, many, mat } = K;
  for (const [k, f] of Object.entries(C.stones?.(S, K) || {})) Object.defineProperty(mat, k, { get: () => f, configurable: true });                    // the suite's own gold, wood, plaster: the kit and the furniture take them from here
  const U = furnisher(K), G = { K, U, S, F, st, scene, root, walk, mesh, many, mat, q, high, engine, flames: K.flames, parts: K.parts, moves: [], furniture: [], lights: {}, stops: [], POOL, W, D, TOP };
  const wall = C.wall(S, TOP), floor = C.floor(S, q), use = (...l) => l.forEach(p => { G.furniture.push(...p.uses); return p; });

  // ---- floors: the room, the sill under the great arch, the terrace
  { const sh = new THREE.Shape([[-W - 0.6, 9.2], [W + 0.6, 9.2], [W + 0.6, -D - 1.0], [-W - 0.6, -D - 1.0]].map(([x, z]) => new THREE.Vector2(x, -z))); sh.holes.push(new THREE.Path(C.pool.map(([x, z]) => new THREE.Vector2(x + POOL[0], -z - POOL[1])))); G.floor = mesh(new THREE.ShapeGeometry(sh, 24).rotateX(-Math.PI / 2), floor, { cast: false }); G.floor.userData.keep = true;
    G.deck = mesh(merge([place(box(13.2, 0.4, 5.3), [0, -0.405, -11.0])]), C.deck ? C.deck(S, q) : floor, { cast: false }); mesh(place(box(13.4, 0.5, 5.4), [0, -0.92, -11.05]), mat.plaster, { cast: false }); }
  walk.floor({ rect: [-W, -D, W, D] }, 0); walk.floor({ rect: [-2.95, -D - 1.0, 2.95, -D + 0.2] }, 0); walk.floor({ rect: [-6, TZ, 6, -D - 0.86] }, 0);

  // ---- walls: the door in the south, blind arches at the sides, the great arch and two windows in the north
  const doors = K.doors(name, { hue: C.hue }), big = archTo(6, 5.6, { horse: 0.08, point: 0.10, lobes: C.lobes ?? 0, n: high ? 120 : 64 }), win = archTo(1.5, 3.7, { horse: 0.10 }), WX = 5.15, one = { material: wall, jamb: mat.plaster };
  K.wall([-W, D], [W, D], { h: TOP, t: 0.5, look: [0, -1], ...one, holes: doors.map(d => ({ at: [d.at[0], D], w: d.w + 0.06, h: d.h + 0.05, lobes: 9 })) });
  K.wall([-W, -D], [W, -D], { h: TOP, t: 0.9, look: [0, 1], ...one, holes: [{ at: [0, -D], w: 6, h: 5.6, line: big, rope: 1.7 }, ...[-WX, WX].map(x => ({ at: [x, -D], w: 1.5, h: 3.7, y: 0.75, line: win, rope: 1.0, solid: true }))] });
  mesh(K.rope(big, 1.7), mat.gold, { m: M(0, 0, -D - 0.9, Math.PI), cast: false }); for (const x of [-WX, WX]) mesh(K.rope(win, 1.0), mat.gold, { m: M(x, 0.75, -D - 0.9, Math.PI), cast: false });
  const niche = archTo(C.nicheW ?? 2.2, 4.3, { lobes: 9, n: high ? 90 : 54 }), side = [-5.0, -1.05, 3.2]; G.side = side;
  for (const s of [-1, 1]) { const a = [s * W, -D], b = [s * W, D]; K.wall(a, b, { h: TOP, t: 0.45, look: [-s, 0], back: false, ...one, holes: side.map(z => ({ at: [s * W, z], w: C.nicheW ?? 2.2, h: 4.3, y: 0.001, line: niche, rope: 0.9, solid: true, frame: false })) }); mesh(place(box(16, TOP, 0.1), [0, 0, -0.52]), C.behind ? C.behind(S, G) : wall, { m: M(s * W, 0, 0, -s * Math.PI / 2) }); }
  // the front of the house as one sees it from the terrace, and its cornice
  for (const s of [-1, 1]) K.wall([s * 7.0, -D - 0.9], [s * 13.5, -D - 0.9], { h: TOP, t: 0.4, look: [0, -1], back: false, ...one, solid: false });
  mesh(merge([place(box(27.5, 0.30, 0.8), [0, TOP, -D - 0.72]), place(box(27.5, 0.16, 1.5), [0, TOP + 0.62, -D - 0.95]), place(box(27.5, 0.36, 0.3), [0, TOP + 0.28, -D - 0.55])]), mat.wood, { cast: false }); { const g = []; for (let i = 0; i < 54; i++) g.push(M(-13.4 + i * 0.505, TOP + 0.30, -D - 1.05, 0, [0.13, 0.32, 1.1])); many(prep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), mat.wood, g, { cast: false }); }
  mesh(merge([place(box(27.5, 0.95, 0.34), [0, TOP + 0.76, -D - 1.0]), ...Array.from({ length: 27 }, (_, i) => place(box(0.52, 0.55, 0.34), [-13 + i, TOP + 1.7, -D - 1.0])), ...Array.from({ length: 27 }, (_, i) => place(box(0.26, 0.26, 0.34), [-13 + i, TOP + 2.24, -D - 1.0]))]), mat.plaster, { cast: false }); mesh(place(box(27.5, 0.05, 0.42), [0, TOP + 1.70, -D - 1.0]), mat.gold, { cast: false });
  mesh(merge([place(box(15.4, C.open ? 0.5 : 6.6, 0.3), [0, TOP + 0.75, -D - 0.45]), ...(C.open ? [] : [place(box(15.4, 0.2, 17.4), [0, 13.4, 0]), place(box(15.4, 7.2, 0.2), [0, TOP, D + 0.55]), place(box(0.2, 7.2, 17.4), [W + 0.6, TOP, 0]), place(box(0.2, 7.2, 17.4), [-W - 0.6, TOP, 0])])]), mat.dark);
  for (const s of [-1, 1]) walk.box({ x: s * 6.3, z: -11, w: 0.3, d: 5, y0: -0.3, y1: 1.3 });
  use(U.rail([-6, TZ], [6, TZ], { id: 'rail', out: [0, -1], title: 'The rail of the terrace', note: C.railNote, look: 40, down: 3 }), U.rail([-6, -D - 0.9], [-6, TZ], { id: 'rail-w', out: [-1, 0], lean: false }), U.rail([6, TZ], [6, -D - 0.9], { id: 'rail-e', out: [1, 0], lean: false }));

  // ---- the pool: sunk 0.45 m, its lip, its water
  const B = basin(C.pool, { d: 0.5, lip: 0.08, b: 0.24 }), PM = M(POOL[0], 0, POOL[1]), far = Math.max(...B.out.map(p => Math.hypot(...p))); mesh(B.inside, C.poolStone ? C.poolStone(S) : mat.lapis, { m: PM, cast: false }); mesh(B.lip, mat.plaster, { m: PM }); mesh(K.rope([...B.out, B.out[0], B.out[1]].map(([x, z]) => [x, -z]), 0.5).rotateX(-Math.PI / 2), mat.gold, { m: PM, cast: false });
  G.water = mesh(B.sheet(-0.07), poolWater(S, name, { at: C.ringsAt || POOL, ...(C.water || {}) }), { m: PM, cast: false, soft: true }); G.water.userData.keep = true; walk.deny({ poly: B.out.map(([x, z]) => [x * 1.02 + POOL[0], z * 1.02 + POOL[1]]) }, { name: 'the pool' }); G.poolFar = far;

  // ---- what every guest finds: the bed, the writing table, two chairs before the world, a divan
  const hues = { ...HUE }; Object.assign(HUE, C.hues || {});                                          // the cushions of this suite; the house's own hues come back a few lines on
  const lie = U.bed(M(-6.6, 0, -1.5, Math.PI / 2), { id: 'bed', note: C.bedNote, h: 0, ...C.bed }); for (const u of lie.uses) if (u.use === 'lie') u.focus = { ...u.focus, look: C.above || [0.6, 3.6, -9.0], fov: 74 }; use(lie); throwOver(G, mat.cloth(C.throw));
  const desk = U.desk(M(5.0, 0, 4.7), { id: 'desk', title: 'The writing table', note: 'Paper, ink and a view over the water: here a guest will write to the house. It is not connected yet.' }); use(desk); for (const u of desk.uses) u.focus.look = [2.6, 1.35, -8];
  { const k = openBook(), m = M(5.0, BODY.desk + 0.006, 4.86, 0, 1), paper = mat.cloth(0xf0e6d2); mesh(k.pages, paper, { m, cast: false }); mesh(k.cover, mat.cloth(C.bed.cover), { m, cast: false }); mesh(lathe([[0.001, 0, 0, true], [0.035, 0, 0, true], [0.04, 0.03, 0, false], [0.018, 0.05, 0, true], [0.018, 0.065, 0, true], [0.001, 0.065, 0, true]], 14), mat.gold, { m: M(5.42, BODY.desk, 4.72), cast: false }); K.candles([[4.42, BODY.desk, 4.52], [5.62, BODY.desk, 4.52]], { size: 0.34, k: 0.9 }); }
  const chairs = [[1.8, -5.4, 'chair-1'], [3.05, -5.25, 'chair-2']].map(([x, z, id], i) => U.chair(M(x, 0, z, Math.PI + 0.10 + i * 0.10), { id, title: 'A chair before the arch', cover: C.seat ?? C.bed.cover, up: [i ? 0 : 0.75, i ? 0.95 : 0.1] })); chairs[0].uses[0].with = 'chair-2'; chairs[1].uses[0].with = 'chair-1'; for (const c of chairs) { c.uses[0].focus.look = [0, 1.9, -30]; use(c); }
  use(U.divan(M(-6.95, 0, 4.7, Math.PI / 2), { id: 'divan', len: 3.2, title: 'The divan', seed: C.seed || 3, cover: C.divan ?? C.bed.cover }));
  { const o = U.divan(M(4.15, 0, -9.0, Math.PI), { id: 'terrace', len: 2.4, title: 'The divan on the terrace', seed: (C.seed || 3) + 5, cover: C.divan ?? C.bed.cover }); use(o); for (const u of o.uses) u.focus.look = [1.2, 1.7, -30]; }
  const t2 = [M(-4.80, 0, 4.7, 0.2)]; many(lowTable(0.42, 0.40), mat.wood, t2); many(tray(0.42), mat.gold, [M(-4.80, 0.45, 4.7)], { cast: false }); mesh(teapot(), mat.gold, { m: M(-4.75, 0.465, 4.64, 2.2, 1.05), cast: false }); many(glassCup(), new THREE.MeshStandardMaterial({ color: C.glass ?? 0x8fe4dc, emissive: 0x0c2a2a, roughness: 0.25, side: THREE.DoubleSide }), [M(-4.95, 0.465, 4.84), M(-4.83, 0.465, 4.95), M(-4.59, 0.465, 4.82)], { cast: false }); walk.post({ x: -4.80, z: 4.7, r: 0.50, y1: 0.8 });

  Object.assign(HUE, hues);

  // ---- its ceiling, its things, its lamps
  C.ceiling(G); C.dress(G); if (C.lamps) K.lanterns(C.lamps, { k: C.flame ?? 0.42 });
  const world = (C.world3d || (o => vista(H.vista, { ...o, lite: !C.full, look: [0, -1] })))({ engine, st, q, at: [0, 0, TZ] }); scene.add(world.object); K.parts.push(...world.parts);
  const noShadow = !st.shadows, u = { uWorld: { value: new THREE.Color(C.world[0]).multiplyScalar(C.world[1]) }, uWarm: { value: new THREE.Color(C.warm[0]).multiplyScalar(C.warm[1]) }, uFlick: { value: 1 }, uMoonD: { value: st.sky.moonDir }, uMoonC: { value: st.key.color.clone().multiplyScalar(st.key.intensity) } }; if (noShadow) st.key.intensity = 0;
  K.finish({ key: 'suite-' + name, uniforms: u, pars: 'uniform vec3 uWorld, uWarm, uMoonD, uMoonC; uniform float uFlick;\n' + (C.pars || ''), glsl: /* glsl */`
      ${noShadow ? `if ( FACES( uMoonD ) ) { float op = P.z < -9.0 ? ${C.moonOut ?? '0.25'} : ${C.moonIn ?? '0.0'}; if ( op > 0.01 ) beam( uMoonD, uMoonC * op ); }` : ''}
      if ( P.z > -8.45 ) { // inside: what the world throws in by the great arch, and what the floor throws back
        vec3 a = vec3( clamp( P.x, -2.4, 2.4 ), clamp( P.y, 0.6, 4.6 ), -8.6 ) - P; float d2 = dot( a, a ); if ( FACES( a ) ) wide( normalize( a + vec3( 0.0, 0.001, 0.0 ) ), uWorld / ( d2 * 0.62 + 13.0 ) );
        vec3 b = vec3( 0.0, 1.6, 0.5 ) - P; wide( normalize( b ), uWarm / ( dot( b, b ) * 0.6 + 14.0 ) );
        ${C.lamps ? C.lamps.map((l, i) => `starNear( ${v3(l.slice(0, 3))}, ${rgb(C.lampHue ?? 0xffa458, (l[5] ?? 5) * (noShadow ? 1.15 : 1))} * uFlick, ${(l[6] ?? 9).toFixed(1)}, ${(i * 1.7).toFixed(2)} );`).join('\n') : ''}
        ${(C.glow || []).map(([x, y, z, c, k, r]) => `lamp( ${v3([x, y, z])}, ${rgb(c, k)} * uFlick, ${r.toFixed(1)} );`).join(' ')}
        lamp( ${v3([5.0, 1.12, 4.45])}, vec3( 1.0, 0.55, 0.22 ) * 0.55 * uFlick, 3.2 );
      } else { ${world.lamps || ''}
        wide( vec3( 0.0, 0.32, -0.95 ), uWorld * 0.11 ); if ( P.z > -10.6 ) { vec3 a = vec3( clamp( P.x, -2.4, 2.4 ), 2.6, -8.2 ) - P; wide( normalize( a ), uWarm * 0.40 / ( dot( a, a ) + 2.0 ) ); } lamp( vec3( P.x > 0.0 ? 5.55 : -5.55, 1.5, -12.55 ), ${rgb(C.lampHue ?? 0xffa458, 1.4)} * uFlick, 5.0 ); }
      ${C.glsl || ''}` });
  scene.add(sparks(engine, K.flames, { halo: 0.28 }));
  const mirror = C.mirror && q > 0 ? createMirror(engine, S.core, { y: 0, scale: 0.42, hide: [G.floor, G.deck, G.water, ...(G.unmirrored || [])], only: [st.sky.object, root, world.object, ...(G.mirrored || [])], lights: 'lit' }) : null;
  return {
    stage: st, tune: u, walk, occluders, parts: K.parts, furniture: G.furniture, doors, look: { ...NIGHT_LOOK, bloom: { strength: 0.30, radius: 0.5, threshold: 0.86, rim: 0.1 }, ...(C.look || {}) }, lens: { near: 0.1 }, spawn: H.spawn, arrivals: arrivalsOf(name),
    views: { [name + '-1']: { pos: [0.9, EYE, 6.6], look: [-0.5, 2.5, -8], fov: 70 }, [name + '-2']: { pos: [0.3, EYE, -5.6], look: [-0.2, 2.5, -13], fov: 72 }, [name + '-3']: { pos: [-1.2, EYE, -7.0], look: [0.4, 2.7, 6], fov: 74 } },
    stops: [
      { id: 'arch', title: C.archTitle, note: C.archNote, at: [0, 2.9, -8.4], size: [5.6, 5.0, 0.8], focus: { pos: [0.5, EYE, -4.6], look: [0, 2.5, -13], fov: 72 }, label: false },
      { id: 'pool', title: C.poolTitle, note: C.poolNote, at: [POOL[0], 0.15, POOL[1]], size: [3.2, 0.5, 3.2], focus: { pos: [1.9, EYE, 0.6], look: [POOL[0] + 0.4, 0.7, POOL[1] - 0.4], fov: 64 }, lift: 0.9 },
      ...G.stops,
    ],
    ways: { through: [[0, 4.8], [0.4, 0], [0, -6.6], [0, -10.6], [4.4, -11.6], [-4.4, -11.4], [0, -7.4]], round: [[1.6, 4.4], [2.7, 6.4], [6.2, 6.6]], west: [[-3.2, 2.0], [-3.4, -4.2], [-3.2, -6.8]], ...(C.ways || {}) },
    update(t, dt, camera) { st.update(t, dt, camera); u.uFlick.value = 1 + 0.045 * Math.sin(t * 5.1) + 0.035 * Math.sin(t * 8.7 + 1) + 0.025 * Math.sin(t * 13.3 + 2); for (const f of G.moves) f(t, dt, camera); if (mirror && camera.position.y > 0) mirror.render(camera, scene); },
    afterPlace() { if (mirror) S.uniforms.uMirrorOn.value = 0; ownEnvironment(engine, st, [-1.6, 2.6, 2.4], C.envK ?? 0.42, G.hidden || []); if (mirror) mirror.warm(engine.camera, scene); stillShadows(engine); },
  };
};
