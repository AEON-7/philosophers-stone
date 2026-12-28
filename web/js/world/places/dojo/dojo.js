// THE GARDEN of the Dojo on the Snow Mountain, at first light: the outer gate, the lantern road, the raked garden and its eight stones,
// the shooting hall, the veranda all round the great hall, a place to sit under the peak.  Its first sight is the preview picture b-dojo-1,
// taken from the viewing deck in the south-west corner.
import { THREE, createWalk, createMaterials, createStones, createFx, createKit, pour, stillShadows } from '../common.js';
import { place } from '../dojo-lib.js';
import { veiledFigure } from '../parts.js';
import { HOUR, raiseHour, nearFirst } from './hour.js';
import { buildDojoHall } from './dojo-hall.js';
import { buildValley } from './valley.js';
import { HALL, GRAVEL, ROAD, stuffs } from './court.js';
import { pile, hat } from './carpentry.js';
import { hallWalk, table, bars, company, fires, farFloor, hallSight, roomLamps } from './rooms.js';
import { frames, solid } from './glass.js';
import { switched } from '../../../core/switched.js';
import { grounds, DECK, RX, RZ, RY, LOOK, WAYS, F } from './grounds.js';

export async function garden(engine, { q, ctx }) {
  const glass = await switched(ctx, ['watch', 'warroom'], ['hall']);      // whether the hall one sees through the door has the glass in it (inside.js)
  const M = createMaterials(engine), S = createStones(engine), Fx = createFx(engine), K = createKit(engine, M, Fx), H = raiseHour(engine, M), scene = H.scene, walk = createWalk(), occluders = [], here = new THREE.Group(); here.name = 'garden'; scene.add(here);
  const mats = stuffs(engine, M), glow = []; mats.floor = farFloor(H.lamps);
  const valley = buildValley(engine, M, K, { q, keepOut: (x, z) => Math.abs(x - RX) < 14 && z > RZ - 44 }), ground = (x, z) => valley.ground(x, z); scene.add(valley.north, valley.south);
  // ---------------------------------------------------------------- feet
  walk.floor({ rect: [-36.4, -36.3, 29.2, 45.4] }, ground); walk.floor({ rect: [29.0, 15.2, 47.4, 45.4] }, ground); walk.floor({ rect: [-13, 45, 13, 61.6] }, ground);
  walk.floor({ rect: [-GRAVEL.x, GRAVEL.z0, GRAVEL.x, GRAVEL.z1] }, GRAVEL.y); walk.floor({ rect: [-2.05, ROAD.z0, 2.05, ROAD.z1] }, ROAD.y);
  for (const s of [-1, 1]) walk.floor({ rect: [s * 32.1 - 0.25, -6, s * 32.1 + 0.25, 40] }, 0.25); for (const z of [-6.2, 40.2]) for (const s of [-1, 1]) walk.floor({ rect: s < 0 ? [-32, z - 0.25, -4, z + 0.25] : [3.1, z - 0.25, 32, z + 0.25] }, 0.25);
  // ---------------------------------------------------------------- the hall
  const hall = buildDojoHall(K, mats, { north: false, inside: true, q }); hall.object.position.set(...HALL); hall.object.updateMatrix(); scene.add(hall.object); hall.object.updateMatrixWorld(true); occluders.push(...hallSight(false, glass));
  hallWalk(walk, hall, { north: false }); const front = pile(); bars(front); const t = table(K, M, mats); t.position.set(0, F, HALL[2]); scene.add(t); const room = new THREE.Group(); scene.add(room);
  company(K, S, M, mats, room, front, Math.min(q, 1), walk, glass); fires(front, glow, Math.min(q, 1), walk); if (glass) { frames(front, { plain: true }); solid(walk); }      // the room one sees through the door is the room one enters
  const air = new THREE.Group(); scene.add(air);
  const shaft = pour({ engine, S: M }, { radius: 1.62, top: 1.45, height: hall.ridgeY + 0.6 - F - 0.38, color: 0xffb65e, strength: 0.86, edge: 0.26, comb: 0.55, rays: 8, head: 0.7, headLength: 5, foot: 0.25, steps: q ? 14 : 4 }); shaft.position.set(0, F + 0.38, HALL[2]);
  const from = Fx.shaft({ radius: 1.7, height: 64, color: 0xffbe74, intensity: 0.8, topFade: 58, bottomGlow: 0.4, baseFade: 1 }); from.position.set(0, hall.ridgeY - 0.35, HALL[2]);        // it comes down out of the night, and nobody explains it
  const motes = Fx.motes({ radius: 2.2, height: 12, count: q ? 900 : 350, beamRadius: 1.9, size: 0.022, intensity: 1.4 }); motes.position.set(0, F, HALL[2]); air.add(shaft, from, motes);
  // someone who stands on the veranda and looks at the garden; carved, veiled, without a face
  here.add(K.mesh(place(veiledFigure({ height: 1.72, segs: q ? 72 : 32, rows: q ? 64 : 28 }), [-4.6, F - 0.08, -6.9], 0.35), mats.figure, { name: 'watcher' })); front.add('cane', hat().translate(-4.6, F - 0.08 + 1.67, -6.9)); walk.post({ x: -4.6, z: -6.9, r: 0.38, y0: 1 });
  // ---------------------------------------------------------------- all round it
  const out = grounds({ engine, scene, M, K, Fx, H, mats, here, air, walk, q, ground, more: { P: front, glow, room: roomLamps(false), lanterns: [[-30.4, -30.5, 2.0], [17.2, -34.6, 1.9]], lamps: [[LOOK[0] + 1.3, 2.4, LOOK[1] + 2.05, 6.5, 8], [-30.4, 1.5, -30.5, 4.5, 9], [17.2, 1.45, -34.6, 4.5, 9]] } });

  nearFirst(scene);
  const e = 1.65, hero = { pos: [-19.5, 2.75, 38.5], look: [9.5, 9.0, -16], fov: 50 };
  return {
    scene, walk, occluders, look: HOUR.look, lens: { near: 0.2, far: 9000 }, parts: [out.field],
    spawn: { at: [-19.5, 38.5, DECK.y], look: hero.look }, arrivals: { hall: { at: [0, -1.4, ROAD.y], look: [4, 2.4, 30] }, workshop: { at: [-9.6, 53.6], look: [0, 3, 46] }, theatre: { at: [9.6, 53.6], look: [0, 3, 46] } },
    views: { 'b-dojo-1': hero, 'road': { pos: [0, 0.16 + e, 41], look: [3, 6.6, -16], fov: 60 }, 'corner': { pos: [23, 0.06 + e, 37], look: [-6, 5, -16], fov: 60 } },
    stops: [
      { id: 'deck', title: 'The Viewing Deck', note: 'The place to see it all from: the hall with the light standing in it, the raked garden, and the peak that has the sun already.', at: [-21.8, 1.5, 38.9], size: [0.9, 1.0, 2.2], seat: true, focus: { pos: [-21.75, DECK.y, 38.9], look: [4, 6, -8], fov: 62 } },
      { id: 'gate', title: 'The Outer Gate', note: 'Tablets will hang on this rack, one for each thing an exercise is allowed to touch. It is not connected yet, so it is empty, and empty means that nothing may be touched.', at: [-6.2, 1.4, 44.0], size: [2.8, 2.2, 0.8], focus: { pos: [-5.0, ground(-5.0, 37.2) + e, 37.2], look: [-3.2, 2.0, 45], fov: 60 } },
      { id: 'lanterns', title: 'The Lantern Road', note: 'These lanterns are to show the last day, hour by hour: who came in, who was turned away. They are not connected yet; tonight they simply burn.', at: [-3.25, 1.3, 28.7], size: [1.4, 2.2, 1.4], focus: { pos: [-0.9, ROAD.y + e, 32.2], look: [-3.2, 1.9, 24.5], fov: 60 } },
      { id: 'stones', title: 'The Eight Stones', note: 'One stone for each part of the watch over this house. The rings in the gravel will say how each is doing; they are not connected yet and mean nothing tonight.', at: [-12, 0.9, 16], size: [3.4, 2.2, 3.2], focus: { pos: [-6.6, GRAVEL.y + e, 20.6], look: [-12.4, 1.0, 14], fov: 60 } },
      { id: 'range', title: 'The Shooting Hall', note: 'Six lanes for six kinds of exercise, twenty-eight metres to the targets. Drills will be started here; nothing is connected yet.', at: [RX, 1.4, RZ - 27.4], size: [17, 2.4, 1.6], focus: { pos: [RX, RY + e, RZ + 2.6], look: [RX - 0.6, 1.9, RZ - 27], fov: 58 } },
      { id: 'basin', title: 'The Stone Basin', note: 'Cold water from the mountain. One rinses the hands here before going in.', at: [-20.8, 0.5, -5.0], size: [1.8, 1.3, 1.8], focus: { pos: [-19.2, GRAVEL.y + e, -3.0], look: [-20.9, 0.7, -5.2], fov: 52 } },
      { id: 'lookout', title: 'Under the Peak', note: 'A bench over the valley. The sun reaches the summit long before it reaches the garden.', at: [LOOK[0], 0.7, LOOK[1] + 0.7], size: [2.4, 1.0, 0.9], seat: true, focus: { pos: [LOOK[0], 0.18, LOOK[1] + 0.62], look: [LOOK[0] + 32, 17, LOOK[1] - 42], fov: 62 } },
    ],
    doors: [{ to: { half: 'hall' }, at: [0, F, -10.5], out: [0, 1], r: 1.7, h: 3.2, w: 3.2 }, ...WAYS.map(([at, ry, to]) => ({ to, at: [at[0], ground(at[0], at[2]), at[2]], out: [Math.sin(ry), Math.cos(ry)], r: 0.95 }))],
    ways: {
      road: [[-19.6, 42.8], [0, 42.8], [0, 20], [0, -1.5], [0, -7.6, F]], garden: [[-12, 42.8], [-6, 30], [-17, 9], [-6, -1], [16, 9], [24, 22], [6, 36]], veranda: [[0, -1.5], [6, -6.8, F], [15.2, -7.2, F], [15.4, -28, F], [-15.4, -28.6, F], [-15.3, -8, F]],
      range: [[2, 42.8], [34, 42.6], [38, 18.4], [38, 13, RY], [44, 11.4, RY], [31.4, 13.6, RY]], round: [[-34.4, 42], [-34.4, 20], [-34.2, -7], [-24, -20], [-20.4, -33], [2, -34], [18.6, -33], [24, -10], [20, -3]], forecourt: [[0, 42.8], [0, 50], [-9, 54.4], [0, 58.8], [9, 53.4]],
    },
    update(t, dt, camera) { M.update(t); S.update(t); H.update(t, camera); },
    afterPlace() { stillShadows(engine); },
  };
}
