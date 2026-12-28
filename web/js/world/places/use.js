// FURNITURE ONE CAN USE: sit down, lie down, lean on a rail.  Pure arithmetic (no three.js), so that the node tests can ask it.
// place.js makes a thing to click out of every piece; docs/PLACES.md, "Furniture", tells a builder what to write:
//   { id, title, use: 'sit' | 'lie' | 'lean', at, size, turn?, focus: { pos, look, fov? }, up?: [x, z, y?], with?: id, eye?, note? }
// sit   focus.pos[1] is the floor; the eye comes to rest `eye` (1.18) above it.
// lie   focus.pos[1] is the top of the pillow; the eye comes to rest `eye` (0.16) above it and looks up at focus.look.
// lean  focus.pos[1] is the floor; the eye stays `eye` (1.52) above it, a little lower and further out than one who stands.
// up    where one gets up to, when that is not simply the nearest free floor: the side of the bed, never the gap behind it.
export const HEIGHTS = { sit: 1.18, lie: 0.16, lean: 1.52 };
export const WORDS = { sit: 'a seat', lie: 'lie down', lean: 'lean on the rail' };
export const VERBS = { sit: 'click to sit down', lie: 'click to lie down', lean: 'click to lean on the rail' };   // what the hint beside the pointer says
export const useOf = s => s.use || (s.seat ? 'sit' : '');
const SPEED = 0.05;                                       // metres a frame while one gets up: three metres a second at sixty frames

/** The pose of the eye for a piece (or a stop), given the walk it stands in: a held pose, as core/nav.js takes it. */
export function poseOf(s, walk) {
  const use = useOf(s), f = { fov: use === 'lie' ? 68 : 55, ...s.focus, hold: s.focus.hold ?? !!use }; if (!use) return f;
  if (HEIGHTS[use] === undefined) throw new Error(`furniture: ${s.id} is used as "${use}"; it can be sit, lie or lean`);
  const [x, y, z] = f.pos, base = use === 'lie' ? y : walk.ground(x, z, y) ?? y; f.pos = [x, base + (s.eye ?? HEIGHTS[use]), z]; return f;
}
/** Where one gets up to from this piece: [x, z, y], or null when the nearest free floor will do.  Throws when nobody can stand there. */
export function upOf(s, walk) {
  if (!s.up) return null; const [x, z, y] = s.up, g = walk.ground(x, z, y ?? s.focus.pos[1]); if (g === undefined || !walk.stand(x, z, g)) throw new Error(`furniture: nobody can stand where one gets up from ${s.id} (${s.up})`); return [x, z, g];
}
/** Is this place taken (somebody sits there)?  movers: walk.movers. */
export const taken = (pose, movers) => movers.some(m => m.r > 0 && Math.hypot(m.x - pose.pos[0], m.z - pose.pos[2]) < 0.6 && Math.abs(m.y + 1.0 - pose.pos[1]) < 1.6);

/** Whoever is let go in a piece that says where one gets up is led there softly, in a straight line; everything else moves as it did. */
export function gettingUp(walk, places) {
  const list = places.filter(p => p.up).map(p => ({ a: [p.pose.pos[0], p.pose.pos[2]], b: p.up, low: Math.min(p.up[2], p.pose.pos[1] - 1.7) - 0.6, high: p.pose.pos[1] + 0.2 })); if (!list.length) return walk;
  const move = walk.move, off = (p, x, z) => { const ex = p.b[0] - p.a[0], ez = p.b[1] - p.a[1], k = Math.min(1, Math.max(0, ((x - p.a[0]) * ex + (z - p.a[1]) * ez) / (ex * ex + ez * ez || 1e-9))); return Math.hypot(x - p.a[0] - ex * k, z - p.a[1] - ez * k); };
  walk.move = (x, z, y, dx, dz) => {
    const p = list.find(p => y > p.low && y < p.high && off(p, x, z) < 0.12); if (!p || walk.stand(x, z, y, 0.002)) return move(x, z, y, dx, dz);
    const ex = p.b[0] - x, ez = p.b[1] - z, l = Math.hypot(ex, ez), k = l > SPEED ? SPEED / l : 1; return { x: x + ex * k, z: z + ez * k, y: p.b[2], touched: true };
  };
  return walk;
}
