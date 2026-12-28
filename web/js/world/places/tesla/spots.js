// WHERE TESLA IS AT HOME, in both halves of his laboratory (the same table as einstein/spots.js; docs/PLACES.md, "Who lives here").  Nothing here is drawn: the place
// hands this list to him (index.js, `lives`; web/js/figure/resident.js), for whoever meets him.  Numbers are the place's own metres (hall.js, works.js).
//   light: at this one place he keeps so much of his own light (else LIGHT, below)
export const SPOTS = {
  works: {
    receive: { at: [1.45, -79.8], y: 0, look: [0, -71.6], pose: 'stand', home: true, title: 'before the great stand', why: 'whoever comes through the bronze door finds him there, the piece in hand turning behind him' },
    stand:   { at: [2.9, -88.4], y: 0, look: [0, -86], view: true, pose: 'stand', title: 'beside the great stand', why: 'he walks round a piece before he believes in it' },
    model:   { at: [8.0, -82.5], y: 0, look: [9.6, -80.4], view: true, pose: 'stand', title: 'at the modelling bench', why: 'the piece in hand lies there at its true size' },
    print:   { at: [8.0, -94.5], y: 0, look: [9.6, -92.4], view: true, pose: 'stand', title: 'at the print bench', why: 'layers, weight and hours are reckoned there' },
    board:   { at: [-8.0, -82.5], y: 0, look: [-9.6, -80.4], pose: 'stand', title: 'at the circuit bench', why: 'it waits for its first board, and he is impatient' },
    join:    { at: [-8.0, -94.5], y: 0, look: [-9.6, -92.4], pose: 'stand', title: 'at the joining bench', why: 'kept things shall one day be put together there' },
    shelf:   { at: [9.4, -75.6], y: 0, look: [12.4, -74], pose: 'stand', title: 'before the shelf', why: 'he goes over what has been kept, and why' },
    window:  { at: [1.6, -101.6], y: 0, look: [0, -130], pose: 'stand', title: 'at the north window', why: 'the storm over the plateau is the oldest of his instruments' },
    seat:    { at: [8.72, -86.7], y: 0, look: [0, -86.2], pose: 'sit', sit: [9.18, -86.7], title: 'on the marble bench', why: 'from there he has the great stand before him, and room beside him for whoever wants to think with him' },
    round:   { at: [-2.9, -83.6], y: 0, look: [0, -86], view: true, pose: 'stand', title: 'on the other side of the great stand', why: 'a thing has two sides, and the second one is where the fault is' },
    walks: { nave: [[2.8, -79], [2.9, -92], [0, -99.6], [-2.9, -92], [-2.8, -79]], aisles: [[7.7, -80], [7.9, -86], [7.7, -92], [2.9, -92], [-7.7, -92], [-7.9, -86], [-7.7, -80]] },
  },
  main: {
    desk:    { at: [4.9, 28.5], y: 8, look: [0.7, 33.4], pose: 'stand', home: true, title: 'by the desk of dials', why: 'from there he sees who comes down from the porch, the tower behind him' },
    coils:   { at: [7.4, 16.6], y: 0, look: [9.5, 14.2], view: true, pose: 'stand', title: 'by the lever of the two coils', why: 'he likes to throw it himself' },
    lever:   { at: [9.32, 16.13], y: 0, look: [9.42, 14.2], view: true, pose: 'stand', title: 'at the lever', why: 'when the coils sleep he takes the lever and wakes them' },
    ring:    { at: [8.4, 12.6], y: 0, look: [0, -6], pose: 'stand', title: 'before the ring', why: 'one sees the whole tower from there' },
    gallery: { at: [21.9, -21.4], y: 8, look: [0, -5], pose: 'stand', title: 'beside the lightning', why: 'he stands level with the discharge there' },
    terrace: { at: [2.4, -62.4], y: 14, look: [-14, -160], pose: 'stand', light: 0.85, title: 'over the plateau', why: 'he watches the storm come no nearer' },
  },
};
/** how much of his own light he keeps in each half while nobody speaks with him */
export const LIGHT = { works: 0.4, main: 0.6 };
