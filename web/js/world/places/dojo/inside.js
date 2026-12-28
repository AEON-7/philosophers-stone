// THE GREAT HALL of the Dojo: the light falls through the open ridge onto a low table, the north side stands open on the snow, the cedars
// and the peak in the first sun, and the black floor holds it all a second time.  The preview picture b-dojo-2 was taken from the
// veranda, looking in through the bay beside the entrance; one can stand there.
import { THREE, createWalk, createMaterials, createFx, createKit, createStones, createMirror, pour, stillShadows } from '../common.js';
import { box, cyl, lathe } from '../../../core/geo.js';
import { V, prep, place, taperedTube, mulberry32 } from '../dojo-lib.js';
import { HOUR, raiseHour, nearFirst } from './hour.js';
import { buildDojoHall } from './dojo-hall.js';
import { buildValley } from './valley.js';
import { HALL, stuffs, toros } from './court.js';
import { pile, bench, path, trunk } from './carpentry.js';
import { hallWalk, table, bars, company, fires, roomLamps, hallSight } from './rooms.js';
import { grounds, F } from './grounds.js';
import { frames, solid, stops as glassStops, hangGlass } from './glass.js';
import { createFeed } from '../../glass/feed.js';
import { onDuty } from '../../../mission/post.js';

const HZ = HALL[2], YARD = { x0: -15, x1: 17, z0: -45, z1: -30.2 };
export async function hall(engine, kit) {
  const { q } = kit;
  // the samurai on duty stands behind the table, at the middle of the back: the one place that is clear of the light from every way in, and before no glass and no desk
  const duty = onDuty(kit.ctx, { hall: 'dojo', detail: q, at: [-0.1, F, HZ - 6.6], face: 0, helmet: [-1.18, HZ - 6.75, 0.10], gong: [1.5, HZ - 6.7, -0.06], view: { pos: [0.36, F + 1.62, HZ - 4.55], look: [0.06, F + 1.32, HZ - 6.6], fov: 52 }, lamp: { at: [1.7, F + 2.9, HZ - 3.9], k: 34 }, council: { pos: [4.7, F + 3.3, HZ + 5.6], look: [1.3, F + 0.55, HZ - 1.3], fov: 64 }, formYaw: -0.75,
    spots: [-60, 180, -20, 142, -100, -140, 22, 98].map(g => { const a = g * Math.PI / 180, x = Math.cos(a) * 3.35, z = Math.sin(a) * 3.35; return [x, HZ + z, Math.atan2(-x, -z)]; }) }).catch(e => { console.warn('dojo: nobody on duty', e); return null; });      // (without his files the hall opens without him)
  const feed = await createFeed(), his = feed.any;      // the glass, the desks and the task board hang for whoever has them (server/switches.py); for everybody else the hall stands as it was
  const M = createMaterials(engine), S = createStones(engine), Fx = createFx(engine), K = createKit(engine, M, Fx), H = raiseHour(engine, M, { east: 0 }), scene = H.scene, walk = createWalk(), nowhere = createWalk(), occluders = [], room = new THREE.Group(), here = new THREE.Group(), air = new THREE.Group(), far = new THREE.Group();
  room.name = 'hall'; here.name = 'garden'; scene.add(room, here, air, far); const mats = stuffs(engine, M, { inside: true });
  const valley = buildValley(engine, M, K, { inside: true, q, keepOut: (x, z) => Math.abs(x - 38) < 14 && z > -35 }), ground = (x, z) => valley.ground(x, z); scene.add(valley.north, valley.south);
  // ---------------------------------------------------------------- the hall, open to the north
  const built = buildDojoHall(K, mats, { north: true, inside: true, q }); built.object.position.set(...HALL); built.object.updateMatrix(); room.add(built.object); room.updateMatrixWorld(true); occluders.push(...hallSight(true, his));
  hallWalk(walk, built, { north: true }); const P = pile(); bars(P); const t = table(K, M, mats, { walk }); t.position.set(0, F, HZ); room.add(t); const floors = [built.floor]; built.floor.userData.noLamps = true;      // black stone: it shows the lamps in its mirror, not as white patches
  mats.floor.emissive.setRGB(0.0034, 0.0019, 0.0013);                    // and is never quite without light where the mirror shows only shade
  // the light: it pours through the ridge, combed by the vent, and dies in the glass of the table
  const ray = pour({ engine, S: M }, { radius: 1.62, top: 1.45, height: built.ridgeY + 0.6 - F - 0.38, color: 0xffb65e, strength: 0.44, edge: 0.26, comb: 0.55, rays: 8, head: 0.7, headLength: 5, foot: 0.25, steps: q ? 18 : 4 }); ray.position.set(0, F + 0.38, HZ);
  const motes = Fx.motes({ radius: 2.0, height: 12, count: q ? 900 : 350, beamRadius: 1.3, size: 0.022, intensity: 1.4 }); motes.position.set(0, F, HZ); air.add(ray, motes);
  // ---------------------------------------------------------------- the one who sits here, warm light under the rafters
  const glow = []; company(K, S, M, mats, room, P, q, walk, his); fires(P, glow, q, walk);
  // ---------------------------------------------------------------- the glass: the Watch and the Strategy in the west, the World in the north, desks and task board in the east
  let glass = null; if (his) { frames(P); solid(walk); glass = await hangGlass(engine, kit, { time: M.uniforms.uTime, feed }); scene.add(glass.group); }
  // ---------------------------------------------------------------- the one who keeps watch (mission/post.js), his helmet and the gong
  const post = await duty; if (post) room.add(post.object); for (const [x, z, r] of post?.solids || []) walk.post({ x, z, r, y0: F - 0.1, y1: F + 1.9 });
  // ---------------------------------------------------------------- the drum under its cloth, the rail of blank tablets, the staves
  drum(P, [-10.7, F, HZ + 5.3], 2.19, q); walk.post({ x: -10.7, z: HZ + 5.3, r: 0.92, y0: 1 });
  { const s = his ? -1 : 1, x = s * 12.72, z = his ? -22.6 : HZ + 0.2; for (const y of [1.42, 2.2]) P.add('dark', place(box(0.07, 0.09, 4.4), [x, F + y, z])); for (let i = 0; i < 9; i++) P.add('tablet', place(box(0.03, 0.62, 0.26), [x - s * 0.05, F + 1.53, z - 1.92 + i * 0.48])); walk.wall([x, z - 2.3], [x, z + 2.3], { t: 0.12, y0: 1 }); }
  { const x = -12.7, z = HZ - 0.2, r = mulberry32(6); for (const y of [0.46, 1.28]) P.add('dark', place(box(0.16, 0.08, 2.6), [x, F + y, z])); for (const e of [-1, 1]) P.add('dark', place(box(0.16, 1.5, 0.09), [x, F, z + e * 1.26])); P.add('dark', place(box(0.34, 0.09, 2.6), [x + 0.06, F, z])); for (let i = 0; i < 8; i++) { const zz = z - 1.0 + i * 0.29; P.add(i % 3 ? 'timber' : 'cane', taperedTube([V(x + 0.16, F + 0.08, zz), V(x + 0.10, F + 1.72 + 0.12 * r(), zz + 0.02)], 0.021, 0.018, 8)); } walk.box({ x: x + 0.02, z, w: 0.46, d: 2.7, y0: 1 }); }
  // ---------------------------------------------------------------- the snow garden behind the hall
  const lamps = [[-6.5, -33, 2.1], [6.8, -38, 2.1], [15, -46.6, 2.0]]; toros(mats, here, lamps, 0.05); for (const [x, z, h] of lamps) { walk.post({ x, z, r: 0.2 * h }); glow.push({ at: [x, h * 0.72 + 0.05, z], size: 2.2, color: 0xff9a48, k: 0.34 }); }
  walk.floor({ rect: [YARD.x0, YARD.z0, YARD.x1, YARD.z1] }, ground); { const r = mulberry32(9), put = (x, z, a) => P.add('stone', place(box(2.12, 0.40 + 0.08 * r(), 0.6, { occBottom: 0.4 }), [x, -0.12, z], a + (r() - 0.5) * 0.04)); for (let x = YARD.x0; x < YARD.x1; x += 2.2) put(x + 1.1, YARD.z0 - 0.5, 0); for (let z = YARD.z0; z < YARD.z1 - 1.2; z += 2.2) { put(YARD.x0 - 0.45, z + 1.1, Math.PI / 2); put(YARD.x1 + 0.45, z + 1.1, Math.PI / 2); } }
  trunk(walk, [11, -40, 8, [-3.5, -1], 17]); path(P, [[0, -32.6], [-1.0, -36.4], [-6.8, -39.4]], ground, { seed: 21, lift: 0.02 }); bench(P, walk, [-8.4, ground(-8.4, -40.2), -40.2], 0, 2.1);
  // ---------------------------------------------------------------- the garden in front, seen from the veranda
  const out = grounds({ engine, scene, M, K, Fx, H, mats: { ...mats, drape: M.get('velvet', { color: 0x36409a, side: 'double' }), tablet: M.get('bark', { color: 0x8a6a48, roughness: 0.5, scale: 1.2, bump: 0.25 }) }, here: far, air, walk: nowhere, q, ground, inside: true, more: { P, glow, lamps: [[-6.5, 1.6, -33, 9, 13], [6.8, 1.6, -38, 9, 13], [15, 1.5, -46.6, 9, 13]], room: roomLamps(q > 0), glsl: `
    if ( P.z < ${(HZ - 8).toFixed(3)} && P.z > -46.0 && abs( P.x ) < 24.0 && P.y < 1.4 ) { vec3 s = vec3( 0.0, 3.15, ${HZ.toFixed(3)} ), dv = P - s; float d = length( dv ), x = dv.x * 8.0 / -dv.z; beam( normalize( - dv ), vec3( 1.0, 0.479, 0.188 ) * uFire.y * 5.0 * smoothstep( 8.2, 7.4, abs( x ) ) * pow( d, -0.7 ) * smoothstep( -46.0, -31.0, P.z ) ) }
    if ( P.z < -4.0 && P.z > -34.0 && abs( P.x ) < 20.0 ) { lamp( vec3( 0.0, -0.35, ${HZ.toFixed(3)} ), vec3( 1.0, 0.479, 0.188 ) * 13.0 * uFire.y, 17.0 ) }` } });
  const mirror = createMirror(engine, M, { y: F, scale: 0.5, hide: floors, only: [...H.lights, H.sky.object, room, valley.north, here, air, ...(glass ? [glass.group] : [])] }), reflect = draw => (post ? post.mirrored(draw) : draw());      // (the floor shows the light version of him)

  nearFirst(scene);
  const e = 1.65, V0 = F - 0.08, hero = { pos: [4.95, F + 1.5, -8.5], look: [0.9, F + 4.2, -26], fov: 58 };
  return {
    scene, walk, occluders, look: HOUR.look, lens: { near: 0.2, far: 9000 }, parts: [out.field],
    spawn: { at: [3.1, -11.9, F], look: [0.4, F + 3.1, -26] }, arrivals: { garden: his ? { at: [-2.6, -12.2, F], look: [-1.4, F + 2.4, -26] } : { at: [0.9, -12.1, F], look: [0.4, F + 3.1, -26] } },
    views: { 'b-dojo-2': hero, ...(his ? { 'glass-1': { pos: [-2.6, F + e, -10.9], look: [-1.0, F + 2.2, -26], fov: 74 } } : {}), 'middle': { pos: [-4.2, F + e, -13], look: [3, F + 3.4, -26], fov: 62 }, 'back': { pos: [3.2, F + e, -24.6], look: [-2, F + 3.6, -8], fov: 62 } },
    stops: [
      { id: 'table', title: 'The Low Table', note: 'An exercise will be laid out and followed on this glass, with him on this side and six across. It is not connected yet; tonight it holds the light and nothing else.', at: [0, F + 0.4, HZ], size: [3.6, 0.6, 3.6], focus: { pos: [3.1, F + e, HZ + 2.2], look: [-0.5, F + 0.9, HZ - 0.8], fov: 60 } },
      { id: 'seat', title: 'The Free Cushion', note: 'A place beside the one who watches: the light in front, the mountain behind it.', at: [1.72, F + 0.2, HZ + 2.3], size: [0.9, 0.5, 0.9], label: false, seat: true, eye: 0.98, focus: { pos: [1.95, F, HZ + 2.75], look: [0.7, F + 3.0, HZ - 8], fov: 62 } },
      ...(his ? [] : [{ id: 'screens', title: 'The Folding Screens', note: 'The readings of the house will stand on these panels, one question to a panel. They are not connected yet and show only their pattern.', at: [9.4, F + 1.3, HZ - 4.4], size: [5.6, 2.5, 3.4], focus: { pos: [9.9, F + e, HZ - 0.4], look: [9.1, F + 1.35, HZ - 5.0], fov: 64 } }]),
      { id: 'drum', title: 'The Drum under its Cloth', note: 'It will sound when an exercise begins. None can be started from here yet, so it stays covered.', at: [-10.7, F + 1.0, HZ + 5.3], size: [1.8, 2.0, 1.8], ...(his ? { far: 8 } : {}), focus: { pos: [-8.3, F + e, HZ + 3.6], look: [-10.9, F + 1.2, HZ + 5.4], fov: 56 } },
      { id: 'rail', title: 'The Name Rail', note: 'One tablet for each who can be called to work here, turned face out while he is at it. Not connected yet: all are blank.', ...(his ? { at: [-12.7, F + 1.8, -22.6], focus: { pos: [-9.9, F + e, -22.2], look: [-12.7, F + 1.9, -22.7], fov: 60 } } : { at: [12.7, F + 1.8, HZ + 0.2], focus: { pos: [9.9, F + e, HZ + 0.6], look: [12.7, F + 1.9, HZ + 0.1], fov: 60 } }), size: [0.6, 1.2, 4.6] },
      ...(post?.stops || []),
      ...(his ? glassStops(glass.D.W) : []),
      { id: 'edge', title: 'The Edge of the Boards', note: 'One sits here with the feet over the snow, and the peak has the whole view to itself.', at: [3.6, V0 + 0.1, HZ - 11.8], size: [1.6, 0.5, 0.8], seat: true, eye: 0.95, focus: { pos: [3.6, V0, HZ - 11.7], look: [1.2, V0 + 5.2, HZ - 40], fov: 60 } },
      { id: 'bench', title: 'The Bench in the Snow', note: 'From here the whole hall glows behind one, and there is nothing in front but trees and the mountain.', at: [-8.4, 0.5, -40.2], size: [2.1, 0.9, 0.9], seat: true, focus: { pos: [-8.4, 0, -40.15], look: [-3.0, 11, -70], fov: 62 } },
    ],
    doors: [{ to: { half: 'garden' }, at: [0, V0, -6.5], out: [0, -1], r: 1.0, title: 'The Garden', h: 3.0, w: 3.0 }],
    ways: { round: [[-5.5, -13, F], [-6, -23, F], [-3, -21.9, F], [2.6, -21.9, F], [5.6, -23.6, F], [6, -13, F]], veranda: [[0, -9.4, F], [4.95, -8.4, V0], [15.3, -8, V0], [15.4, -28, V0], [0, -28.4, V0], [-15.3, -28, V0], [-15.3, -8, V0]], snow: [[3, -24.6, F], [0, -28.6, V0], [0, -33, 0], [-6.6, -38], [10, -43], [-12, -43]] },
    update(t, dt, camera) { M.update(t); S.update(t); H.update(t, camera); glass?.update(t, dt, camera); post?.update(t, dt, camera); reflect(() => mirror.render(camera, scene)); },
    afterPlace() { glass?.touch(scene); reflect(() => mirror.warm(engine.camera, scene)); stillShadows(engine); },
    leave() { glass?.leave(); post?.leave(); }, dispose() { glass?.dispose(); post?.dispose(); }, glass, duty: post,
  };
}

/** A great barrel drum on its cradle, its two heads to the front and the back, a cloth laid over its back with a gold hem. */
function drum(P, at, ry, q) {
  const m = P.mark(), Y = 1.14, C = q ? 44 : 22;
  P.add('timber', lathe([[0.001, -0.5], [0.54, -0.5], [0.56, -0.49], [0.62, -0.28], [0.645, 0], [0.62, 0.28], [0.56, 0.49], [0.54, 0.5], [0.001, 0.5]], C).rotateX(Math.PI / 2).translate(0, Y, 0));
  for (const s of [-1, 1]) { P.add('skin', place(cyl(0.53, 0.53, 0.012, C).rotateX(Math.PI / 2), [0, Y, s * 0.503])); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832; P.add('gold', place(cyl(0.016, 0.016, 0.03, 6), [Math.cos(a) * 0.583, Y + Math.sin(a) * 0.583, s * 0.44])); } P.add('dark', place(prep(new THREE.TorusGeometry(0.30, 0.008, 4, C)), [0, Y, s * 0.517], 0, [1, 1, 0.3])); P.add('gold', place(prep(new THREE.TorusGeometry(0.545, 0.014, 6, C)), [0, Y, s * 0.5])); }
  for (const z of [-0.3, 0.3]) { for (const e of [-1, 1]) P.add('dark', taperedTube([V(e * 0.74, 0, z), V(e * 0.60, 0.92, z)], 0.065, 0.05, 6)); P.add('dark', place(box(1.42, 0.12, 0.12), [0, 0.40, z]), place(box(0.5, 0.05, 0.12), [0, 0.50, z])); } for (const e of [-1, 1]) P.add('dark', place(box(0.1, 0.1, 0.86), [e * 0.70, 0.16, -0.43 + 0.43]));
  // the cloth: over the back of the barrel, then straight down with a few soft folds
  const f = (u, v) => { const s = (u - 0.5) * 2, R = 0.685, turn = 1.36, arc = R * turn, hang = 0.52, l = Math.abs(s) * (arc + hang), e = Math.sign(s) || 1, z = (v - 0.5) * 1.12, k = Math.max(0, l - arc) / hang, a = Math.min(l, arc) / R, w = 0.035 * k * Math.sin(v * 21 + e) + 0.05 * k; return V(e * (Math.sin(a) * R + w), Y + Math.cos(a) * R - Math.max(0, l - arc) * (0.96 + 0.04 * Math.sin(v * 9)), z * (1 + 0.03 * k)); };
  const A = q ? 48 : 24, B = q ? 40 : 16, pos = [], idx = []; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const p = f(i / A, j / B); pos.push(p.x, p.y, p.z); if (i && j) { const k = j * (A + 1) + i; idx.push(k, k - A - 1, k - 1, k - 1, k - A - 1, k - A - 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); P.add('drape', prep(g));
  for (const u of [0.004, 0.996]) P.add('gold', taperedTube(Array.from({ length: B + 1 }, (_, j) => f(u, j / B)), 0.014, 0.014, 5)); for (const v of [0, 1]) P.add('gold', taperedTube(Array.from({ length: A + 1 }, (_, i) => f(i / A, v)), 0.012, 0.012, 5));
  P.lay(m, at, ry);
}
