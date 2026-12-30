# Realms

A realm is a place one can walk through. Eight public destinations and the owner's Forge come with this world. You can build your own, let your agent build one, share
it, and let in what somebody else shares.

![The Still Pond, the realm to learn from](../realms/still-pond/picture.webp)

| | |
|---|---|
| Ours | `realms = ["library", "forge", "dojo", "einstein", "tesla", "cave", "thoth", "musichall", "celina"]` in `settings.toml`; leave out what you do not want |
| Your own | a folder in `data/realms/`; no change to the platform |
| By others | **Your world → Realms**: paste a link from GitHub, look at it, let it in |

Follow the avenues to the gold-edged outer walk in the Hall of Temples. Each enabled destination has a building of its own. Walk through its lit doorway, or press **Tab → Here**, select the building, and choose **Enter**. Returning to the Hall brings you to its front steps. Persona temples are separate: `#/hall/celina` looks at her temple, `#/hall/realm-celina` at her palace.

The inner temples use the same design cards as the rooms they open: the moon dome, curved sky, copper crown or open court. A missing or unavailable card gets a rotunda. These are scaled architectural previews; they do not load conversations, library titles, machine readings or the rooms themselves.

Each custom realm has the address `#/realm/<id>` and a line in the Codex. Custom realms get a pavilion while there is space on the outer walk. The optional clean Clearing keeps its five gate sites.

**[The Music Hall](MUSIC-HALL.md)** (`#/musichall`) is a playable instrument, with 88 floor keys, a console, a synth and a wall for your own recordings.
On an existing world, enable **Your world → Name → The Music Hall**, press **Go on** and reload.

**Celina’s Palace of the Moon** (`#/house/celina`) has eighteen rooms. Cross the causeway or jump to the Court of the Long Basin
(`#/house/celina/court`). The palace also has a gate in Celina’s temple. In an existing world, enable the palace under **Your world → Name**.
The architecture works with or without the companions pack. The atelier uses only paintings from your own world.

**Thoth’s River** (`#/house/thoth`) begins at the moonlit gate. Go through the gate for the Hall of Columns at sunrise,
or press **B** at the landing to board the barque. Choose **The Sphinx** for the White Shore, **The Great Pyramid** for
the canal, or **Let it drift** for a circuit. You can stop, turn back or arrive at once.

Search for any room by name, or add its address to `#/house/thoth`:
- `/river`, `/hall`, `/shore`: the landing, the columns, and the White Shore with the Sphinx and pyramids.
- `/stars`: open the wheel of hours to change the sky. The full catalogue has 9,096 stars; low graphics draws the brighter ones.
- `/twelve`: give a column your word. Promises start empty and stay in this world’s data and backups.
- `/union`: join two thoughts into a third in [Hieros Gamos](STONES.md). Review it before saving.

This is a fictional setting, not a reconstruction of an ancient rite.
Upgrading keeps your choice of realms. To add the river, check **Your world → Name → Thoth’s River**, press **Go on** and reload.
Thoth himself is part of the **companions** choice under **Somebody**. You can have either without the other. Meet him in his temple (`#/temple/thoth`), at the landing or in the Hall of Columns.

## Let your agent build one

Say to it: *Build me a realm with the skill stone-realm*, and then in a few sentences what one should see there, and what one should do there. The skill
([skills/stone-realm](../skills/stone-realm/SKILL.md)) leads it from the first sketch to a realm that has been tried, and prepares it for sharing if you want.

## Build one yourself

In the folder of your world, `world`:

    data/realms/<id>/realm.toml       the label
    data/realms/<id>/index.js         the realm
    data/realms/<id>/...              pictures, models and sounds it loads

The quickest way is a copy of the example: `mkdir -p world/data/realms && cp -r realms/still-pond world/data/realms/my-pond`, then reload the page. It is one file of a hundred lines, with a
sky, water, columns, a gate and seven lamps one can wake.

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

**What it is given**, `ctx`:

| | |
|---|---|
| `ctx.createSky(name)` | a sky with its light: `bluehour`, `ember`, `velvet`, `abyss`, `dream` |
| `ctx.K` | columns, plinths, gates, steps, domes. What it makes stands still: call `updateMatrix()` after you move one |
| `ctx.F` | shafts of light, glow, mist, dust, fire |
| `ctx.M` | stone, metal and water; their names: `ctx.M.names` |
| `ctx.labels`, `ctx.nav` | names in the air; the visitor and their steps |
| `ctx.api` | personas, temples and stones. Only in a realm of your own; elsewhere it answers with nothing |
| `ctx.chat.open(id)`, `ctx.go('#/hall')` | begin a talk; go somewhere |
| `ctx.apart` | true when the realm stands in somebody else's world |

**What it returns:** `scene`, and as far as it needs them `spawn`, `bounds`, `colliders`, `interactables`, `triggers`, `pois`, `update(t, dt, camera)`,
`dispose()`. All of it is listed at the head of `web/js/world/realms.js`. A larger example, with people and stones, is `web/js/stone/clearing.js`.

**What your realm loads, it names by its own place:** `new URL('picture.webp', import.meta.url).href`. In another world it lies at another address.

## The label

`realm.toml` says what it is and whose it is. For your own use `title` is enough. For sharing it needs the first five:

```toml
title = "The Still Pond"
maker = "AEON-7"
licence = "Apache-2.0"            # what others may do with it: see below; the full text lies beside it as LICENSE
version = "1.0"
picture = "picture.webp"          # .webp, .jpg or .png, wide, at most 1 MB

id = "still-pond"                 # the address it would like to have
sub = "seven lamps on dark water"
about = "A few sentences for somebody who has not seen it."
link = "https://github.com/AEON-7/philosophers-stone"
credits = "what you took from others, from whom, and under which licence"
hue = 0.52                        # the colour of its gate, 0 to 1
```

## Its licence

You made it, so you say what others may do with it. Write the name into `realm.toml` and put the text beside it as `LICENSE`. Your world shows both, in plain words, to whoever looks at the realm.

| You want | `licence =` | the text |
|---|---|---|
| People use it in their own worlds for life, change it for themselves, and do not pass it on or sell it | `"Realm Licence 1.0"` | [realms/REALM-LICENCE.md](../realms/REALM-LICENCE.md) |
| Everybody may use, change, pass on and sell it, as long as your name goes along | `"Apache-2.0"` | [LICENSE](../LICENSE) |
| The same, for a realm that is mostly pictures and models | `"CC BY 4.0"` | <https://creativecommons.org/licenses/by/4.0/legalcode.txt> |

- **An open licence stays.** Whoever has a copy under Apache or Creative Commons keeps those rights, also if you choose another licence for the next version.
- **You began with a copy of The Still Pond?** Choose what you like, and say so in `credits`: "began with The Still Pond by AEON-7, Apache-2.0".
- **A public repository is public.** On GitHub everybody can see and fork what is in it, whatever its licence allows them to do with it afterwards. There is no other way of handing over a realm here yet.
- The Realm Licence is short and in plain words. No lawyer has read it so far. Ask one before you earn money with it.

## Share it

    python3 run.py realm data/realms/my-pond

says in plain words what is still missing and what will not work in other people's worlds. Then put the folder on GitHub, in a repository of your own.
That is all: whoever has the link can let it in. It stays yours, under your name and your licence.

If you want it on the list that every world can see, submit it: [realms/README.md](../realms/README.md).

## Realms by others

**Your world → Realms → A link from GitHub.** Your world fetches the files at one fixed version and shows you the picture, the maker, the licence and the size.
Until you say yes, nothing of it runs. "Take it out" removes it again. If the maker improves it, you get the new version only when you look at it again and take it.

**A realm is a program.** Your own runs in your world like any other part of it. One that was fetched does not: it stands in a room of its own.

| It can | It cannot |
|---|---|
| draw, move, sound, react to you | read your talks, stones, personas, settings or keys |
| load its own files and the building blocks of this world | load or send anything over the internet |
| ask your world to go to another place or to begin a talk with somebody, while you are in it | see that talk, or anything outside its room |

That room is a frame without an origin, with rules that the browser keeps ([server/realms.py](../server/realms.py), `room_rules`). You can see for
yourself that they hold: `python3 tests/try_room.py` lets in a realm with bad manners that tries 27 ways out and writes on its wall what became of each.
It was tried in a browser of the Chromium family; not yet in Firefox and Safari. A browser without Trusted Types is turned away.

What no room can prevent: a realm can be ugly, loud, or so heavy that the page stands still. Then reload the page at `#/hall` and take it out.

Do not copy a realm by a stranger into `data/realms/` by hand: without the note where it came from (`from.json`) it counts as your own.

## Realms that grow by themselves

Already now every talk becomes a place in the ground of its persona: its form, plants and light come from the talk, it
grows when the talk is taken up again, and it carries the stones that were found in it.

The next step, not built yet: when enough places and stones speak of the same thing, the world proposes a realm for it. An
agent then writes `data/realms/<id>/` from a short brief, and the person looks at it before its gate opens.

## Someone on duty

The dojo has a post for a guard who reports on tasks. Nobody stands there in this edition. `web/js/mission/post.js` is
the seam: `onDuty(ctx, options)` answers nobody (`null`) or `{ object, solids, stops, update, dispose }`.
