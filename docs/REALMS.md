# Realms

A realm is a piece of the world one can stand in. Ours are optional: `realms = ["library", "forge", "dojo"]` in
`settings.toml`, or `[]`. Your own need no change to the platform.

## A realm of your own

    data/realms/<id>/realm.toml       title = "The Pond"    sub = "still water"    hue = 0.5
    data/realms/<id>/index.js         the realm
    data/realms/<id>/...              pictures, models and sounds it loads

Reload the page: it has a gate in the hall (or on the clearing), a line in the codex, and the address `#/realm/<id>`.
There are five gates in the hall; more realms than that are reached through the codex.

`index.js` exports one function. The smallest that works:

```js
import { THREE } from '/js/core/engine.js';

export async function build(ctx) {
  const scene = new THREE.Scene(), sky = ctx.createSky('bluehour');
  scene.add(sky.object, new THREE.HemisphereLight(0xffffff, 0x223344, 1));
  scene.environment = sky.env;
  const water = new THREE.Mesh(new THREE.CircleGeometry(20, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b3a4a, roughness: 0.1 }));
  scene.add(water);
  return { id: 'pond', title: 'The Pond', scene, colliders: [], interactables: [], spawn: { pos: [0, 12], yaw: 0 }, bounds: { r: 40 },
    update(t, dt, camera) { sky.update(t, dt, camera); } };
}
```

A full example, with people, stones, gates and labels, is the clean ground itself: `web/js/stone/clearing.js`. Everything
a realm may return is listed at the head of `web/js/world/realms.js`.

Meshes made with `ctx.K` stand still: call `updateMatrix()` after you move one.

What `ctx` offers: `ctx.THREE`; `ctx.K`, columns, plinths, gates, steps and domes; `ctx.F`, light, mist, dust and fire;
`ctx.M`, stone, metal and water (their names: `ctx.M.names`); `ctx.labels`; `ctx.nav`; `ctx.api` for personas, temples and stones; `ctx.chat.open(id)`;
`ctx.go('#/hall')`.

**A realm is code** and runs with everything your world may do. Use only realms that you or your agent wrote, or that you
have read.

## Realms that grow by themselves

Already now every talk becomes a place in the ground of its persona: its form, plants and light come from the talk, it
grows when the talk is taken up again, and it carries the stones that were found in it.

The next step, not built yet: when enough places and stones speak of the same thing, the world proposes a realm for it. An
agent then writes `data/realms/<id>/` from a short brief, and the person looks at it before its gate opens.

## Someone on duty

The dojo has a post for a guard who reports on tasks. Nobody stands there in this edition. `web/js/mission/post.js` is
the seam: `onDuty(ctx, options)` answers nobody (`null`) or `{ object, solids, stops, update, dispose }`.
