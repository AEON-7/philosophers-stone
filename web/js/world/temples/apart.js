// ROOM FOR EVERYTHING: the places that grew out of talks (world/grounds.js) lie where the house once put them, round every temple alike.  Where a land has things of its own
// standing there, a place moves aside: to the nearest free spot, always the same one, never nearer to the temple than `clear`.
/** places: [{ id, pos: [x, z], r }]; keep: [{ x, z, r }] what stands there already.  -> the same places in the same order, those in the way with another pos.  Pure. */
export function moveApart(places, keep, { clear = 56, gap = 2.5, step = 3, far = 260 } = {}) {
  const taken = keep.map(k => ({ ...k })), size = p => (Number(p.r) || 8) + gap, free = (x, z, r) => Math.hypot(x, z) > clear + r * 0.4 && taken.every(k => Math.hypot(k.x - x, k.z - z) >= k.r + r);
  return places.map(p => {
    if (!Array.isArray(p?.pos) || !Number.isFinite(p.pos[0]) || !Number.isFinite(p.pos[1])) return p; const [x, z] = p.pos, r = size(p); let best = free(x, z, r) ? [x, z] : null;
    for (let d = step; !best && d < far; d += step) { const n = Math.max(8, Math.round(2 * Math.PI * d / step)); for (let i = 0; i < n; i++) { const k = (i % 2 ? -1 : 1) * Math.ceil(i / 2), a = Math.atan2(z, x) + Math.PI / 2 + k / n * 2 * Math.PI, u = x + Math.cos(a) * d, v = z + Math.sin(a) * d; if (free(u, v, r)) { best = [u, v]; break; } } }
    best ||= [x, z]; taken.push({ x: best[0], z: best[1], r }); return best[0] === x && best[1] === z ? p : { ...p, pos: best };
  });
}
/** The app's own context with one difference: what it says of the places round this temple has been moved apart. */
export function apart(ctx, keep, clear) {
  if (!keep?.length) return ctx; const own = Object.create(ctx), api = Object.create(ctx.api);
  api.world = async (...a) => { const d = await ctx.api.world(...a); return d && Array.isArray(d.places) ? { ...d, places: moveApart(d.places, keep, { clear: clear + 10 }) } : d; }; Object.defineProperty(own, 'api', { value: api }); return own;
}
