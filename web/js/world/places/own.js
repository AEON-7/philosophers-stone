// Whose things are these?  While a place (or one half of it) is built, and whenever that half is the one being shown, a list is open;
// what is registered with own() goes on it and is freed when the visitor leaves.  A scene's own objects need not be registered:
// place.js frees every geometry, material and texture it finds under the scene.
let owner = null; const contexts = new WeakMap();
export function ownedBy(engine, ctx, list) { contexts.set(engine, ctx); owner = list; }
/** Say that things with a dispose() belong to this place: a render target, a full-screen material, a geometry no scene holds. Returns the first. */
export function own(...things) { for (const x of things) if (x && typeof x.dispose === 'function') { if (owner) owner.add(x); else console.warn('places: own() was called outside a place'); } return things[0]; }
export const ctxOf = engine => { const c = contexts.get(engine); if (!c) throw new Error('places: createPlace(ctx, params, ...) must be the outermost call (docs/PLACES.md)'); return c; };
