// WHERE HE IS AT HOME, by half (the same table as celina/spots.js; docs/PLACES.md, "Who lives here").  Nothing here is drawn: the place hands this list to
// him (index.js, `lives`; web/js/figure/resident.js), for whoever meets him.  Numbers are the half's own metres (room.js).
export const SPOTS = {
  room: {
    board:   { at: [4.05, 1.55], y: 0, look: [-2.45, 2.9], pose: 'stand', home: true, title: 'beside his blackboard', why: 'whoever comes in finds him at his board, and what stands on it can be read past him' },
    slate:   { at: [4.45, -2.5], y: 0, look: [5.4, -2.15], view: true, pose: 'stand', title: 'at the blackboard', why: 'a page begins at its left: here he takes the chalk out' },
    slate2:  { at: [4.45, -1.2], y: 0, look: [5.4, -0.85], view: true, pose: 'stand', title: 'before the middle of the blackboard', why: 'he follows his line' },
    slate3:  { at: [4.45, 0.1], y: 0, look: [5.4, 0.45], view: true, pose: 'stand', title: 'before the drawing side of the blackboard', why: 'he follows his line' },
    slate4:  { at: [4.45, 1.25], y: 0, look: [5.4, 1.6], view: true, pose: 'stand', title: 'at the right end of the blackboard', why: 'he follows his line' },
    door:    { at: [-1.7, 2.75], y: 0, look: [-2.8, 4.6], pose: 'stand', title: 'inside the door', why: 'he comes to meet who is on the stair' },
    middle:  { at: [0.8, -1.6], y: 0, look: [4.6, -0.6], pose: 'stand', title: 'in the middle of the room', why: 'from there he has the whole board before him, and walks up and down while he thinks' },
    violin:  { at: [-0.95, 0.15], y: 0, look: [-0.33, 1.05], pose: 'stand', title: 'beside his violin', why: 'it helps him when a thought does not move' },
    window:  { at: [-0.7, -3.35], y: 0, look: [-0.6, -20], pose: 'stand', title: 'at the great window', why: 'the snow keeps the light a little longer than the valley' },
    seat:    { at: [-4.05, -0.38], y: 0, look: [2.0, -0.38], pose: 'sit', sit: [-4.47, -0.38], title: 'on the long seat', why: 'from there he has the board before him, and room beside him for whoever wants to think with him' },
    walks: { round: [[4.05, 1.55], [1.2, -1.0], [-1.5, -1.6], [-1.6, 2.2], [4.05, 1.55]] },
  },
};
