// THE GRAND LIBRARY (#/library): the harbour one arrives in by water, and the hall behind the great door.  Two halves under two lights.
// plan.js holds the numbers, light.js the hour, hall.js and quay.js the halves, shore.js the coast both of them see, books.js the walls of books.
import { createPlace } from '../common.js';
import { quay } from './quay.js';
import { hall } from './hall.js';

export const build = (ctx, params) => createPlace(ctx, params, { id: 'library', first: 'quay', halves: {
  quay: { title: 'The Harbour of the Library', build: quay },
  hall: { title: 'The Bowl of Books', build: hall },
} });
