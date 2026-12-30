// CELINA'S PALACE (ATLAS 9.4), a house of eighteen halves; each is drawn alone.  plan.js has the numbers of all of them, every door in pairs.
// Only the current room and two recent rooms need to be in memory.
//   court.js, room.js     the two halves of the first palace: the basin court and the room over the sea
//   palace.js furnish.js silhouette.js vistas.js light.js tools.js life.js       what all of them are built with
//   spots.js              where she stands, sits, leans, lies, writes, dances, and the long walk she leads a visitor on
// One arrives on the causeway (`first`).  Whoever comes in from the Music Hall or the Library stands in the court, at the door he came by.
import { createPlace } from '../common.js';
import { HALVES } from './plan.js';
import { buildApproach } from './approach.js';
import { buildCourt } from './court.js';
import { buildRoof } from './roof.js';
import { buildHeart } from './heart.js';
import { buildHall } from './grandhall.js';
import { buildMoon } from './moonhall.js';
import { buildBanquet } from './banquet.js';
import { buildAtelier } from './atelier.js';
import { buildGowns } from './gowns.js';
import { buildGallery } from './gallery.js';
import { buildGuests } from './guestcourt.js';
import { suite } from './suites.js';
import { buildRoom } from './room.js';
import { buildLoggia } from './loggia.js';
import { buildGarden } from './seagarden.js';
import { SPOTS } from './spots.js';
export { SPOTS };

// how much of her own light she keeps in each half while nobody speaks with her (docs/PLACES.md, "Who lives here")
const LIGHT = { ...Object.fromEntries(Object.keys(HALVES).map(h => [h, 0.42])), room: 0.5 };
const half = (id, build) => ({ title: HALVES[id].title, build });
export const build = (ctx, params) => createPlace(ctx, params, { id: 'celina', first: 'approach', keep: 3, lives: { persona: 'celina', spots: SPOTS, light: LIGHT },
  comes: { musichall: 'court', library: 'court' }, moved: Object.fromEntries(['basin', 'oranges', 'divan', 'honeycomb', 'e-celina-2', 'back', 'arcade'].map(k => [k, 'court'])),
  halves: {
    approach: half('approach', buildApproach), court: half('court', buildCourt), roof: half('roof', buildRoof),
    heart: half('heart', buildHeart), hall: half('hall', buildHall), moon: half('moon', buildMoon), banquet: half('banquet', buildBanquet),
    gallery: half('gallery', buildGallery), guests: half('guests', buildGuests), rainforest: half('rainforest', suite('rainforest')), desert: half('desert', suite('desert')), city: half('city', suite('city')), stars: half('stars', suite('stars')),
    atelier: half('atelier', buildAtelier), gowns: half('gowns', buildGowns), room: half('room', buildRoom), loggia: half('loggia', buildLoggia), garden: half('garden', buildGarden),
  } });
