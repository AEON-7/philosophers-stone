// THE DOJO ON THE SNOW MOUNTAIN (#/valley): two halves, the garden at first light and the great hall that opens on the peak.
// It stands beside today's dojo, which stays as it is.  hour.js holds every strength of light; court.js what both halves share.
import { createPlace } from '../common.js';
import { garden } from './dojo.js';
import { hall } from './inside.js';

export const build = (ctx, params) => createPlace(ctx, params, { id: 'dojo', first: 'garden', halves: { garden: { title: 'The Garden', build: garden }, hall: { title: 'The Great Hall', build: hall } } });
