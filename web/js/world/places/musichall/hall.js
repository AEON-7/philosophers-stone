// THE MUSIC HALL (the odeon, ATLAS 7.2): a round roofed house where sound becomes marble and gold.  In the middle a console, and round it 88 keys of pearl and
// black stone one can walk on; from each key a gold string rises to the ring in the crown.  The vault is the sunflower, and one column of gold falls through it all.
import { THREE, HOME, NIGHT_LOOK, createWalk, createField, createMirror, lampLight, ownEnvironment, stillShadows } from '../common.js';
import { stage, V, mesh, instanced } from '../mystics-tools.js';
import { Profile, lathe, merge, place, box, prep, fixWinding } from '../../../core/geo.js';
import { HOUR } from './hours.js';
import { RV, YB, YS, YC, RC, RW, RO, WALL, TOP, DY, DOOR, WINDOW, SR0, RUN, RISE, SOUTH, TAU, EDGE, KEY1, columnAngles, windows, polar, layWalk } from './plan.js';
import { createInstrument } from './instrument.js';
import { column, mouth } from './beam.js';
import { sheen, veins } from './tune.js';
import { createVoice } from './sound.js';
import { buildSeats } from './seats.js';
import { buildConsole, consoleAt } from './people.js';
import { buildVault } from './vault.js';
import { buildOutside, SCONCE } from './outside.js';
import { buildFoyer, GATES, MONO } from './foyer.js';
import { withRealm } from '../../../stone/world.js';

export async function hall(engine, kit) {
  const { ctx, q } = kit, H = HOUR, st = stage(engine, { ...H.stage, key: 0, rim: 0, shadow: false }), { scene, L, K, F } = st, shadows = engine.tier.shadows > 0, walk = createWalk(), occluders = [];
  scene.remove(st.key, st.key.target, st.rim);                                 // this house has its own lights, below
  const region = name => { const g = new THREE.Group(); g.name = name; g.matrixAutoUpdate = false; scene.add(g); return Object.assign((...o) => { g.add(...o); }, { g }); }, core = region('core'), small = region('small'), out = region('outside'), foy = region('foyer');
  const pearl = L.get('pearl', { vein: 0.8, roughness: 0.42 }), dim = L.get('alabaster', { vein: 0.3 }), gold = L.get('gold'), cedar = L.get('cedar'), black = L.get('ink', { roughness: 0.16 }), wallL = veins(L.get('lapis', { scale: 1.35, bump: 0.5, roughness: 0.3 }));
  layWalk(walk);

  // ---- the floor: black, polished, with the sunflower in gold
  const floor = mesh(prep(new THREE.RingGeometry(KEY1 + 0.5, SR0 + 0.2, 96, 1).rotateX(-Math.PI / 2)), sheen(L.get('ink', { roughness: 0.10, mirror: true, figure: { kind: 'sunflower', size: 1, line: 0.035 } }), 0.36, 0.16), { cast: false }); floor.name = 'floor'; scene.add(floor);

  const voice = createVoice(ctx), inst = createInstrument(st, core, q, H, voice);
  const [manuals, consolePlay, discs] = await Promise.all([import('./manuals.js'), import('./play.js'), import('./fame.js')]);
  const con = buildConsole(st, scene, q, { manuals: manuals.manuals });
  const seats = buildSeats(engine, st, core, q, H, pearl, black); const fields = [];

  // ---- columns, beam, the wall with its tall windows, the ceiling of the walk
  let shellMesh = null; const plain = new THREE.Group(), fluted = []; plain.name = 'plain columns'; core(plain);      // in the black floor the columns are drawn smooth: nobody can tell, and it is a fifth of the picture
  { const dets = q === 2 ? [[2, 8], [1, 60]] : q ? [[2, 7], [1, 60]] : [[1, 60]], lv = dets.map(([d, upto]) => { const c = K.column({ height: YB - TOP, order: 'corinthian', stone: 'pearl', capital: 'gold', detail: d, diameter: 0.66 }).object, l = []; c.updateMatrixWorld(true); c.traverse(o => { if (o.isMesh) l.push({ geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat: o.material, upto }); }); return l; }), at = columnAngles.map(a => { const [x, z] = polar(a, RV); return new THREE.Matrix4().makeRotationY(-a).setPosition(x, TOP, z); });
    for (let i = 0; i < lv[0].length; i++) { const f = createField(at, lv.map(l => l[i]), { shadow: shadows ? lv.length - 1 : -1, cell: 8, name: 'columns' }); fields.push(f); fluted.push(f.object); core(f.object); }
    if (q) { const c = K.column({ height: YB - TOP, order: 'corinthian', stone: 'pearl', capital: 'gold', detail: 0, diameter: 0.66 }).object; c.updateMatrixWorld(true); c.traverse(o => { if (o.isMesh) plain.add(instanced(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material, at, { cast: false })); }); } }
  { const e = K.entablature({ radius: RV, height: YS - YB, width: 0.9, stone: 'pearl', detail: q === 2 ? 2 : 1, dentils: q > 0 }).object; e.position.y = YB; e.updateMatrix(); e.updateMatrixWorld(true); core(e); const p = new Profile(RV - 0.62, YS - 0.10, q ? 4 : 2); p.torus(0.10, 0.05); core(mesh(lathe(p, q ? 200 : 96), gold, { cast: false })); }
  { const doors = [{ angle: SOUTH, width: DOOR.w, height: DOOR.h }, ...windows.map(a => ({ angle: a, width: WINDOW.w, height: WINDOW.h }))], shell = L.get('pearl', { vein: 0.7, roughness: 0.5, ashlar: { radial: true, course: 0.62, block: 1.7, joint: 0.004, strength: 0.7 } }), dr = K.drum({ radius: RW, height: YS + 0.2, thickness: WALL, doors, stone: wallL, outerStone: shell }); core(dr.object); shell.envMap = st.sky.env; shell.envMapIntensity = H.outside; dr.object.traverse(o => { if (o.material === shell) shellMesh = o; }); occluders.push(...(dr.occluders || []));
    // the frames of the windows, within and without
    const b = z => { const g = [place(box(0.26, 5.3, 0.22), [-1.05, TOP, z]), place(box(0.26, 5.3, 0.22), [1.05, TOP, z]), place(box(2.6, 0.34, 0.30), [0, 8.2, z]), place(box(2.9, 0.12, 0.42), [0, 8.54, z])]; return g; }, one = merge([...b(0), ...b(-(WALL + 0.16)).slice(0, 4), place(box(1.9, 0.05, WALL + 0.3), [0, TOP - 0.035, -(WALL + 0.16) / 2])]);
    core(instanced(one, dim, windows.map(a => new THREE.Matrix4().makeRotationY(Math.PI / 2 - a + Math.PI).setPosition(Math.cos(a) * (RW - 0.08), 0, Math.sin(a) * (RW - 0.08))))); }
  { // a foot of black stone under the lapis, with a line of gold
    const open = [[SOUTH, DOOR.w + 0.75], ...windows.map(a => [a, WINDOW.w + 0.5])].sort((a, b) => a[0] - b[0]), g = [], l = []; open.forEach(([a, w], i) => { const [b, w2] = open[(i + 1) % open.length], a0 = a + Math.asin(w / 2 / RW), a1 = (i + 1 === open.length ? b + TAU : b) - Math.asin(w2 / 2 / RW), n = Math.max(3, Math.round((a1 - a0) * (q ? 26 : 12))); g.push(lathe([[RW + 0.02, TOP + 0.44, 0, true], [RW - 0.06, TOP + 0.44, 0, true], [RW - 0.09, TOP + 0.38, 0, true], [RW - 0.09, TOP, 0.4, true]], n, { a0, a1 })); l.push(lathe([[RW - 0.03, TOP + 0.475, 0, true], [RW - 0.05, TOP + 0.475, 0, true], [RW - 0.05, TOP + 0.44, 0, true]], n, { a0, a1 })); }); core(mesh(merge(g), black, { cast: false }), mesh(merge(l), gold, { cast: false })); }
  { const c = lathe([[RV + 0.35, YS - 0.05, 0.3, true], [RW + 0.05, YS - 0.05, 0.4, true]], q ? 128 : 64); c.attributes.normal.array.forEach((v, i, a) => { a[i] = i % 3 === 1 ? -1 : 0; }); fixWinding(c); core(mesh(c, cedar));
    // its beams, one from every column to the wall, and one between
    const beam = place(box(RW - RV - 0.35, 0.22, 0.24), [(RW + RV + 0.4) / 2, YS - 0.26, 0]); core(instanced(beam, cedar, Array.from({ length: 48 }, (_, i) => new THREE.Matrix4().makeRotationY(-(SOUTH + i / 48 * TAU))), { cast: false })); }

  const top = buildVault(engine, st, core, q, dim, gold, cedar), outside = buildOutside(engine, st, out, q, H), foyer = buildFoyer(engine, st, foy, walk, occluders, q, H);

  // ---- light
  const beam = column(st, { radius: 1.75, top: 1.55, height: YC - DY + 1, color: H.beam.color, strength: H.beam.strength, edge: 0.40, comb: 0.65, head: 0.7, headLength: 6, foot: -0.8, steps: q === 2 ? 28 : q ? 18 : 9 }); beam.position.y = DY; beam.name = 'beam'; const top0 = mouth(RC - 0.02, YC + 1.1, H.beam.color, H.beam.mouth); core(beam, top0);
  const motes = F.motes({ radius: 2.6, height: 20, count: 900, beamRadius: 1.8, size: 0.028, intensity: 1.2 }); motes.position.y = DY; small(motes);
  const spot = new THREE.SpotLight(H.spot[0], H.spot[1], 0, Math.atan(2.1 / (YC - DY)), 0.6, 0); spot.position.set(0, YC + 0.8, 0); spot.target.position.set(0, 0, 0); scene.add(spot, spot.target);
  if (shadows) { spot.castShadow = true; spot.shadow.mapSize.setScalar(1024); spot.shadow.camera.near = 10; spot.shadow.camera.far = 30; spot.shadow.bias = -0.0002; spot.shadow.normalBias = 0.02; }
  for (const m of [outside.stone]) m.shadowSide = THREE.DoubleSide;
  // what the lit disc gives back: from above the keys, so that seats, columns and vault stand in it and throw their shadows outward
  const glow = new THREE.PointLight(H.glow[0], H.glow[1], 0, 1.9); glow.position.set(0, 5.4, 0); scene.add(glow);
  if (shadows) { glow.castShadow = true; glow.shadow.mapSize.setScalar(1024); glow.shadow.camera.near = 3.4; glow.shadow.camera.far = 40; glow.shadow.bias = -0.0006; glow.shadow.normalBias = 0.05; }
  const high = new THREE.PointLight(H.high[0], H.high[1], 13.5, 1.7); high.position.set(0, YC - 7, 0); scene.add(high);
  // the evening through the western windows: eight times weaker, and blue
  const moon = new THREE.DirectionalLight(...H.moon); moon.position.set(...H.moonAt); if (shadows) scene.add(moon, moon.target);        // without shadows it would come through the walls: then only the terrace has it, below
  if (shadows) { moon.castShadow = true; moon.shadow.mapSize.setScalar(q === 2 ? 4096 : 2048); moon.shadow.radius = 2;
    // the frame of its shadow lies close round the house, so that an edge of shade is a line and not a saw
    const c = moon.shadow.camera, m = new THREE.Matrix4().lookAt(moon.position, V(), V(0, 1, 0)).setPosition(moon.position).invert(), b = new THREE.Box3(), p = (x, y, z) => b.expandByPoint(V(x, y, z).applyMatrix4(m));
    for (let i = 0; i < 48; i++) { const [x, z] = polar(i / 48 * TAU, 1); p(x * (EDGE + 0.1), TOP - 3, z * (EDGE + 0.1)); p(x * (EDGE + 0.1), TOP + 1.3, z * (EDGE + 0.1)); p(x * (RO + 0.75), YS + 0.6, z * (RO + 0.75)); p(x * RV, YS + 5, z * RV); p(x * 5, YC + 1.4, z * 5); } for (const x of [-4.4, 4.4]) for (const y of [TOP - 1, YS + 0.6]) p(x, y, 29.7);
    c.left = b.min.x - 0.3; c.right = b.max.x + 0.3; c.bottom = b.min.y - 0.3; c.top = b.max.y + 0.3; c.near = Math.max(1, -b.max.z - 2); c.far = -b.min.z + 2; moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.05; }
  { const cap = new THREE.Mesh(new THREE.CircleGeometry(5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); cap.position.y = YC + 1.2; cap.castShadow = true; small(cap); }
  // the lamps of the foyer light the foyer alone
  { const v = a => `vec3( ${a.map(x => (+x).toFixed(3)).join(', ')} )`, c = (h, k) => v(new THREE.Color(h).multiplyScalar(k).toArray());
    const within = `lamp( ${v([0, TOP + 5.2, 23.7])}, ${c(...H.vault)}, 12.0 )\nlamp( ${v([0, TOP + 3.6, 26.9])}, ${c(...H.back)}, 7.0 )\n${foyer.lamps.map(p => `lamp( ${v(p)}, ${c(H.foyer[0], H.foyer[1])}, 9.0 )`).join('\n')}`; lampLight(foy.g, { key: 'foyer', glsl: within });
    // and what falls out through the tall windows lies on the terrace before each of them
    const open = { key: 'terrace', glsl: `${shadows ? '' : `if ( dot( P.xz, P.xz ) > 361.0 ) beam( ${v(new THREE.Vector3(...H.moonAt).normalize().toArray())}, ${c(H.moon[0], H.moon[1])} );\n`}{ float s = 0.52359878, a = atan( P.z, P.x ), m = ( floor( a / s ) + 0.5 ) * s; vec2 u = vec2( cos( m ), sin( m ) ); float side = abs( dot( P.xz, vec2( - u.y, u.x ) ) ), r = dot( P.xz, u ); if ( r > 18.6 && r < 24.0 && P.y > 2.0 ) { float k = 1.0 - smoothstep( 0.75, 1.25, side - ( r - 18.6 ) * 0.22 ); lamp( vec3( u.x * 17.0, ${(TOP + 3.0).toFixed(2)}, u.y * 17.0 ), ${c(...H.spill)} * k, 9.0 ); }
  float m2 = floor( ( a - ${SOUTH.toFixed(6)} ) / s + 0.5 ) * s + ${SOUTH.toFixed(6)}; vec2 u2 = vec2( cos( m2 ), sin( m2 ) ); if ( dot( P.xz, u2 ) > 18.7 && P.y > 2.0 && ! ( P.z > 18.0 && abs( P.x ) < 4.2 ) ) lamp( vec3( u2.x * ${SCONCE.r.toFixed(3)}, ${SCONCE.y.toFixed(3)}, u2.y * ${SCONCE.r.toFixed(3)} ), ${c(...H.sconce)}, 8.0 ); }` }; lampLight(out.g, open); if (shellMesh) lampLight(shellMesh, { key: 'shell', glsl: `if ( P.z > 18.0 && abs( P.x ) < 3.4 ) {\n${within}\n} else {\n${open.glsl}\n}` }); }
  void RC; void RUN; void RISE;

  // ---- a click on a key sounds it and leaves the visitor where he stands, so that one can play
  { const hit = walk.hit; walk.hit = (o, d, max) => { const h = hit(o, d, max), k = inst.aim(o, d); if (!k) return h; const far = h ? Math.hypot(h[0] - o.x, h[2] - o.y, h[1] - o.z) : 1e9; if (far < k[1] - 1.5) return h; inst.strike(k[0], 0.9); return null; }; }

  const lights = [spot, spot.target, glow, high, ...(shadows ? [moon, moon.target] : []), st.hemi], mirror = createMirror(engine, L, { y: 0, scale: 0.5, hide: fluted, only: [core.g, con, ...lights] });
  const cAt = consoleAt(), nav = ctx.nav, feet = [0, 0, 0]; let last = null;
  const play = consolePlay.createPlay(ctx, {
    inst, con, pose: { pos: [-1.75, DY + 1.64, -1.75], look: [0.45, 1.2, -0.35], fov: 58 },
    lamp(k) {
      spot.intensity = H.spot[1] * (1 - 0.5 * k);
      beam.material.uniforms.uK.value.x = H.beam.strength * (1 - 0.4 * k);
    },
  });
  const fame = discs.createFame(ctx, { scene, L, q });
  const rowSeat = (a, k) => { const r = SR0 + k * RUN - 0.30, [x, z] = polar(a, r); return [x, k * RISE, z]; };

  return {
    stage: st, walk, occluders, parts: fields, look: { ...NIGHT_LOOK },
    spawn: { at: [0.35, 13.75], look: [-0.25, 7.4, 0] },
    arrivals: { library: { at: [-0.2, 23.4], look: [0, 6.2, 0] }, dojo: { at: [0.2, 23.4], look: [0, 6.2, 0] } },
    arrival: { from: { pos: [0.3, TOP + 1.7, 24.5], look: [-0.1, 6.4, 0], fov: 62 }, secs: 5.0 },
    views: { 'c-musichall-1': { pos: [1.0, 4.72, 13.9], look: [-0.25, 8.0, 0], fov: 79 }, 'c-musichall-2': { pos: [1.7, 2.7, 8.6], look: [-0.15, 2.5, 0], fov: 50 } },
    stops: [                                                                 // the card of a place prints its summary: the sentence has to stand there
      { id: 'tent', title: 'The tent of strings', sub: '88 straight lines', note: 'Every key has one gold string that runs straight to the crown. Together the 88 straight lines make this curved bell.', at: [0, 9.5, 0], size: [3.6, 5, 3.6], focus: { pos: [1.0, TOP + 1.65, 14.0], look: [-0.25, 7.6, 0], fov: 74 }, label: false },
      { id: 'keys', title: 'The ring of keys', sub: 'walk on them, or click them', note: 'Click a key to hear it, or walk along the ring. The sound is made in your browser, and it follows the sound switch of this world.', at: [...((a, r) => { const [x, z] = polar(a, r); return [x, DY + 0.28, z]; })(SOUTH + 0.44 + 0.10, 5.32)], size: [0.5, 0.36, 0.5], focus: { pos: [0.55, DY + 1.64, 2.62], look: [-2.6, 0.3, -0.6], fov: 66 }, lift: 0.35, far: 7 },
      { id: 'console', title: 'The console', sub: 'sit down and play', note: 'Your computer\u2019s keys are the keys of the console. Escape stands you up.', at: [cAt[0] * 0.9, DY + 0.95, cAt[1] * 0.9], size: [1.3, 0.5, 1.2], open: () => play.sit(), focus: { pos: [-1.05, DY + 1.64, -0.55], look: [0.5, 1.2, -0.6], fov: 58 }, lift: 0.75, far: 8 },
      { id: 'crown', title: 'Under the crown', sub: 'look up', note: 'From the middle one sees where all the strings meet, and the sunflower of the vault: 21 ribs turn one way and 34 the other.', at: [0, 21.5, 0], size: [3.4, 2.4, 3.4], focus: { pos: [1.5, DY + 1.64, 2.2], look: [-0.1, 14, -0.4], fov: 84 }, label: false },
      { id: 'seat', title: 'A seat in the rows', note: 'Sit down. When nobody plays, four strings glow without a sound.', at: ((p) => [p[0], p[1] + 0.8, p[2]])(rowSeat(2.62, 4)), size: [1.1, 0.8, 1.1], seat: true, eye: 1.18, focus: { pos: rowSeat(2.62, 4), look: [0.4, 4.6, 0.2], fov: 66 }, far: 14 },
      { id: 'edge', title: 'At the edge of the round floor', sub: 'the instrument from the stair', note: 'The figure in the black floor is the same sunflower as in the vault, drawn in gold.', at: [2.9, 0.4, 6.7], size: [1.4, 0.5, 1.0], focus: { pos: [1.7, 2.7, 8.9], look: [-0.15, 2.5, 0], fov: 52, hold: true }, label: false },
      { id: 'terrace', title: 'The evening terrace', sub: 'round the house, in the open air', note: 'The tall windows are doors. The terrace runs round the whole house, above the sea.', at: [...polarAt(windows[3], 21.9, TOP + 1.0)], size: [2.0, 1.0, 1.0], focus: { pos: polarAt(windows[3] - 0.02, 20.7, TOP + 1.65), look: polarAt(windows[3] + 0.28, 220, 22), fov: 62 }, far: 16 },
      { id: 'monochord', title: 'The monochord', sub: 'one string', note: 'One string with a bridge at its middle. The half sounds the octave of the whole; two thirds sound the fifth. Step up to it and it plays the three.', at: [MONO.x, TOP + 0.9, MONO.z], size: [0.6, 0.5, 1.6], focus: { pos: [-1.15, TOP + 1.65, 26.75], look: [MONO.x, TOP + 0.8, 27.0], fov: 52 } },
      fame.stop,
    ].map(s => ({ ...s, data: { summary: s.note } })), touch: fame.touch,
    doors: [
      { to: HOME, at: GATES.home, out: [0, -1], r: 1.0 },
      { id: 'door-library', to: withRealm('library') ? 'library' : HOME, at: GATES.library, out: [1, 0], r: 0.95, stand: 2.9 },
      { id: 'door-dojo', to: withRealm('dojo') ? 'dojo' : HOME, at: GATES.dojo, out: [-1, 0], r: 0.95, stand: 2.9 },
    ],
    ways: {
      floor: [[0, 11], [0, 7], [0, 4], [0, 2.4]],
      keys: [[0, 7], [0, 2.5], [-2.4, 2.4], [-3.5, 0.4], [-2.4, -2.6], [0.4, -3.5], [3.0, -2.0], [3.55, 0.6], [2.3, 2.6], [0, 6.6]],
      round: [[0, 7], [-6.8, 0], [0, -6.8], [6.8, 0]],
      rows: [[0, 7], ...[2, 5].map(i => { const a = SOUTH + 0.33 + (TAU - 0.66) * i / 7; return polar(a, 13.4); }), polar(-0.6, 10.9), polar(-0.95, 9.9)],
      walk: [polar(2.3, 16), polar(3.6, 16), polar(-1.6, 16), polar(0, 16)],
      terrace: [polar(windows[3], 16.5), [...polar(windows[3], 20.8), TOP], [...polar(windows[6], 20.8), TOP], [...polar(windows[9], 20.8), TOP]],
      foyer: [[0, 21], [-1.4, 26.6], [1.5, 26.8]],
    },
    update(t, dt, camera) {
      st.update(t, dt, camera); const s = nav.state, walking = s.mode === 'pilgrim' && !s.focused; feet[0] = s.x; feet[1] = s.z; feet[2] = s.foot; inst.update(Math.min(dt, 0.1), walking ? feet : null); voice.update(); play?.update(Math.min(dt, 0.1)); fame?.update(Math.min(dt, 0.1));
      const id = s.mode === 'pilgrim' && s.focused ? s.focused.id : null; if (id !== last) { last = id; if (id === 'monochord') [[45, 0], [52, 0.9], [57, 1.8]].forEach(([m, w]) => voice.play(m, 0.8, w)); }
      plain.visible = true; mirror.render(camera, scene); plain.visible = false;
    },
    afterPlace(eng) { ownEnvironment(eng, st, [6.2, 4.5, -3], H.own, [beam, top0, motes, inst.strings, inst.waves, floor]); mirror.warm(eng.camera, scene); plain.visible = false; stillShadows(eng); },
    dispose() { fame?.dispose(); play?.dispose(); voice.close(); },
    /** For the tests and the curious. */
    inst, voice, play, fame, hour: H, lamps: { seats, top, outside, foyer },
  };
}
const polarAt = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
void V; void DOOR;
