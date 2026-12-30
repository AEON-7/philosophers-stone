// THOTH'S HALLS (ATLAS 9.5).  Two halves, because they are two hours: the river and the gate under the setting full moon, and the hall of columns at sunrise.
// The passage in the gate joins them: one walks out of the night and into the morning without turning round.
import { createPlace } from '../common.js';
import { extend } from './beyond.js';
import { buildRiver, STAGE } from './river.js';
import { buildHall } from './hall.js';

// Leave the gangway and the central aisle clear. The shrine still works without a figure.
const spots = {
  river: { landing: { at: [-2.1, 90.4], y: STAGE, look: [-3.2, 92], home: true, title: 'at the river landing' } },
  hall: { desk: { at: [-1.65, 0.15], y: 0, look: [0, 6.2], home: true, title: 'beside the writing desk' } },
};

export async function build(ctx, params) {
  const def = { id: 'thoth', first: 'river', lives: { persona: 'thoth', spots, light: { river: 0.65, hall: 0.42 } },
    halves: { river: { title: 'The River and the Gate', build: buildRiver }, hall: { title: 'The Hall of Columns', build: buildHall } } };
  await extend(ctx, def);
  return createPlace(ctx, params, def);
}
