// THE VISTA KIT (wing "vistas"): the worlds behind the arches, each one function, cheap enough to stand behind another wing's windows.
//   const v = vista('rainforest', { engine, st, q, lite: true, at: [0, 0, -13], look: [0, -1] });   scene.add(v.object); parts.push(...v.parts);
//   nightStage(engine, 'desert', vistaStage('desert'))                                         the sky, fog and moon that belong to it
//   K.finish({ glsl: '...' + v.lamps })                                                        what the world throws back on the terrace's own stone
// Every world is lit by itself (vista-lib.js): no light, no shadow map, no fog of the scene.  vista-rainforest.js, vista-desert.js, vista-city.js, vista-stars.js.
import { THREE } from '../common.js';
import { rainforest } from './vista-rainforest.js';
import { desert } from './vista-desert.js';
import { city } from './vista-city.js';
import { stars } from './vista-stars.js';

const WORLDS = { rainforest, desert, city, stars };
export const VISTAS = Object.keys(WORLDS);
/** What a world throws back on the stone it is seen from: [colour, strength], what comes from the horizon and from below. */
const BACK = { rainforest: [[0.20, 0.44, 0.38], 0.26], desert: [[0.62, 0.26, 0.16], 0.22], city: [[0.72, 0.48, 0.28], 0.24], stars: [[0.22, 0.32, 0.72], 0.24] };
const STAGE = {
  rainforest: { colors: { zenith: 0x0a1c3a, mid: 0x1c4458, horizon: 0x5a6a68, fog: 0x1c3a40 }, fogColor: 0x1a3238, hemiSky: 0x2f6070, hemiGround: 0x10180f },
  desert: { colors: { zenith: 0x060820, mid: 0x20183c, horizon: 0x6a3038, fog: 0x2a1828 }, fogColor: 0x241626, hemiSky: 0x3a3478, hemiGround: 0x24100c },
  city: { colors: { zenith: 0x080e30, mid: 0x1e2a64, horizon: 0x7a5a70, fog: 0x222a56 }, fogColor: 0x20264c, hemiSky: 0x36489a, hemiGround: 0x1c1418 },
  stars: { colors: { zenith: 0x040720, mid: 0x0e1746, horizon: 0x2a3a80, fog: 0x10183c }, fogColor: 0x0e1438, hemiSky: 0x2c3c90, hemiGround: 0x0c1028 },
};
/** What createStage should be told so that sky, fog and the light from above suit this vista: the third word of nightStage (palace.js). */
export function vistaStage(name) { if (!STAGE[name]) throw new Error('vista: ' + name); return { ...STAGE[name], colors: { ...STAGE[name].colors } }; }
/** o: engine, st: the half's stage (createStage), q: 0 1 2, lite: true behind another wing's window (at most 40 thousand triangles and 12 draw calls; the full one 250 thousand and 60), round: true where one can step out before it and look round the corner: its sky and water go all the way round,
 *  at: [x, y, z] the middle of the outer edge of the terrace or sill it is seen from, look: [x, z] the way one looks out.  Everything lies beyond that edge, within 80 degrees to either side.
 *  -> { object: add it to the scene, NOT into the group that gets lampLight; parts: [{ update(t, dt, camera) }]; lamps: glsl for the terrace's own stone (what the vista throws back on it) } */
export function vista(name, { engine, st, q = 2, lite = false, round = !lite, at = [0, 0, 0], look = [0, -1] } = {}) {
  if (!WORLDS[name]) throw new Error('vista: ' + name); const w = WORLDS[name]({ engine, st, q, lite, round }), object = w.group; object.name = 'vista-' + name; object.userData.soft = true;
  const l = Math.hypot(...look), x = look[0] / l, z = look[1] / l, [c, k] = BACK[name], f = v => v.toFixed(3), col = s => `vec3( ${c.map(v => f(v * k * s)).join(', ')} )`;
  object.position.set(...at); object.rotation.y = Math.atan2(x, z); object.updateMatrixWorld(true); object.traverse(o => { o.matrixAutoUpdate = false; });
  const from = `smoothstep( -9.0, 1.5, dot( P.xz - vec2( ${f(at[0])}, ${f(at[2])} ), vec2( ${f(x)}, ${f(z)} ) ) )`;
  return { object, parts: w.parts, lamps: `\n{ float vb = ${from}; if ( vb > 0.0 ) { beam( vec3( ${f(x * 0.94)}, 0.34, ${f(z * 0.94)} ), ${col(1)} * vb ); beam( vec3( ${f(x * 0.5)}, -0.86, ${f(z * 0.5)} ), ${col(0.5)} * vb ); } }\n` };
}
