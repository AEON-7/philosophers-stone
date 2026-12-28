// THE DOORS OF A PLACE, as numbers: when has one gone through, and which things stand over a door in a click's way.
/** A door's mouth: (x, z, more) => is one in it?  The circle `r` round its sill, and the whole width of its opening as deep as that: who walks in along the jamb goes through as who walks in
 *  through the middle does.  `more`: metres added all round (an arrival must stand clear of it). */
export function mouthOf(at, out, r, w = 2.2) {
  const l = Math.hypot(...out), ox = out[0] / l, oz = out[1] / l;
  return (x, z, more = 0) => { const dx = x - at[0], dz = z - at[2], deep = dx * ox + dz * oz, side = Math.abs(dz * ox - dx * oz); return Math.hypot(dx, dz) < r + more || (side <= w / 2 + more && deep > -r - more && deep < r + more); };
}
/** Do two boxes { at: [x, y, z] (the middle), size: [w, h, d] } share room?  A house one can step up to encloses its own door: the click is then meant for the door. */
export const share = (a, b) => [0, 1, 2].every(i => Math.abs(a.at[i] - b.at[i]) < (a.size[i] + b.size[i]) / 2);
/** What a click means, of all it meets ([{ thing }], the nearest first): the nearest, but a door before the things that stand over it (`thing.over`: their ids). */
export function meant(found) { const first = found[0]; if (!first) return null; return found.find(f => f.thing.over && f.thing.over.includes(first.thing.id)) || first; }
