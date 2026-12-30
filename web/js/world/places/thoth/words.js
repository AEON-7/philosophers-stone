// Names used by the codex, search and spoken navigation when Thoth's River is enabled.
//   parts   [half, stop, words] as in alive/wish.js, PARTS      alone   what names one place only, said from anywhere      titles   what each half is called
export const place = 'house:thoth', id = 'thoth';
export const parts = [
  ['shore', 'pyramid', 'great pyramid|white pyramid|pyramids|pyramid'], ['shore', 'sphinx', 'great sphinx|sphinx|sphynx'], ['shore', '', 'white shore'], ['shore', 'canal', 'canal of obelisks|obelisks'],
  ['stars', '', 'chamber of the whole sky|chamber of the sky|chamber of stars|star chamber|sky chamber|whole sky'], ['twelve', '', 'hall of twelve promises|hall of the twelve promises|twelve promises|hall of promises|promise hall'],
  ['union', '', 'chamber of the sacred union|chamber of sacred union|sacred union chamber|union chamber|sacred union|hieros gamos chamber|hieros gamos|heiros gamos chamber|heiros gamos|bridal chamber|sacred marriage'],
  ['river', 'barque-landing', 'reed barque|barque'],
];
export const alone = new Set(parts.flatMap(p => p[2].split('|')));
/** For the credits in the Codex. */
export const credit = 'The stars of the Chamber of the Whole Sky: The Bright Star Catalogue, 5th revised edition, D. Hoffleit and W. H. Warren Jr., 1991, via the public-domain JSON conversion by aduboisforge. Colours estimated from spectral types.';
export const titles = { river: 'The River and the Gate', hall: 'The Hall of Columns', shore: 'The White Shore', stars: 'The Chamber of the Whole Sky', twelve: 'The Hall of Twelve Promises', union: 'The Chamber of the Sacred Union' };
