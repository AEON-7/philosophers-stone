// PLATO'S CAVE AND THE WAY UP (ATLAS 9.1).  Two halves, because they are two hours: the hall of shadows with its great fire, where it is always the same
// hour, and the mouth of the cave with its terrace over the sea of cloud, at dawn.  The climb between them belongs to the first half: past the cold ray, a
// pool that shows stars, a window in the rock from which one sees how the shadows are made, and a last flight that is almost too bright to look at.
//   light.js    every strength and colour, in one table          cavern.js  passages cut through rock, and the ground one can walk on in it
//   hall.js     the hall, the watchers, the fire, the climb      shades.js  what is carried before the fire, and the moving shadows (yours too)
//   mouth.js    pool, terrace, cliff, prow      city.js  the far city      air.js  lit dust, the dazzle      sound.js  fire, drops, wind
//   stone.js   boulders and the arches of great blocks         cliff.js the rock wall outside      life.js  ships on the cloud, birds      figures.js people in cloth
import { createPlace } from '../common.js';
import { buildHall } from './hall.js';
import { buildMouth } from './mouth.js';

export const build = (ctx, params) => createPlace(ctx, params, { id: 'cave', first: 'hall', halves: {
  hall: { title: 'The Hall of Shadows', build: buildHall },
  mouth: { title: 'The Mouth of the Cave', build: buildMouth },
} });
