// THE MUSIC HALL, `#/musichall`: one half.  plan.js holds the plan as numbers; hours.js every strength of light; instrument.js the ring of keys and the
// tent of 88 strings; sound.js their voice; seats.js, vault.js, people.js, foyer.js and outside.js the rest of the house; hall.js puts it together.
import { createPlace } from '../common.js';
import { hall } from './hall.js';

export const build = (ctx, params) => createPlace(ctx, params, { id: 'musichall', build: hall });
