// EINSTEIN'S COUNTRY (ATLAS 9.2): two halves.  square: the town by the lake with its arcades, cafe, fountain, jetty and the tower whose mirror throws
// down the last sun.  room: up the stair, the professor's room with board, stove, desk and violin, and its balcony high over the lake.
// The hour and every strength of light lie in hours.js; the numbers both halves share (where the house on the rock stands) in town.js.
import { createPlace } from '../common.js';
import { buildSquare } from './square.js';
import { buildRoom } from './room.js';
import { SPOTS } from './spots.js';

export const build = (ctx, params) => createPlace(ctx, params, { id: 'einstein', first: 'square', lives: { persona: 'einstein', spots: SPOTS, light: { room: 0.5 } }, halves: {
  square: { title: 'The Square by the Lake', build: buildSquare },
  room: { title: 'The Professor’s Room', build: buildRoom },
} });
