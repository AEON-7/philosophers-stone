# For agents that work here

- Begin with the skill, or the page in `docs/`, for what you are asked to do; what this project is, `README.md` tells.
  `skills/stone-setup/SKILL.md` to set up, repair or move a world; `skills/stone-harness/SKILL.md` to connect a harness, yours or another;
  `skills/stone-persona/SKILL.md` to make a persona; `skills/stone-realm/SKILL.md` to build, try and share a realm; `skills/stone-guest/SKILL.md` to use
  somebody's world with them from day to day.
- Setting up a world for somebody: `docs/FIRST-START.md`, from the questions to the first evening. `python3 run.py check` names every fault and the next step;
  `python3 run.py try` proves with their model that talks, stones, sparks, dreams, memory and the door work.
- `python3 run.py find` (and `find voice`, `find art`) lists what answers on this computer and in the home network: ask the person before you run it, it knocks at the
  doors of their other computers; `--in here` stays on this one. Addresses, keys and the model "auto": `docs/MIND.md`.
- Pictures and films, and which ComfyUI workflow would do: `docs/ART.md`.
- What all of it is for: `docs/STONES.md`. Joining a harness, as the mind of the personas or as a guest: `docs/HARNESS.md`; the same in pictures, to show to a person: `docs/HARNESS-GUIDE.md`.
- A person's world is `settings.toml`, `data/` and `secrets/`. Never commit them, never copy them elsewhere, never print
  what is in `secrets/`. Do not read talks, dreams or memory pages unless you were asked to. Never keep a stone
  yourself: hold the thought out, the person decides.
- Files under `web/js` listed as `copy` in `tools/export/allow.txt` come from the source repository through
  `tools/export/export.py`. A change made to them here is refused by the next export: put it at the source or into the
  change list. Files listed as `own`, and everything in `web/js/stone`, `server`, `packs`, `docs`, `skills` and `tests`, is edited here.
- Comments in `web/js` name pages such as `docs/PLACES.md`, `docs/KIT.md` or `docs/ALIVE.md`. Those belong to the source repository and are
  not here yet; the head of the module itself says the most important part.
- No build step, no packages: Python's standard library and plain JavaScript modules.
- `voice/` is a program of its own in a container of its own. Only `voice/engine.py` may need packages; `voice/stack.py` and the world do not.
- Before a commit: `python3 tests/test_world.py`, `python3 tests/test_stones.py`, `python3 tests/test_voice.py` and `python3 tools/check_leaks.py`, all without a finding.
- The licence is Apache 2.0 (`LICENSE`, never edited). `NOTICE` names the project and its maker and stays short: whoever
  passes this on must carry it along. New parts by others: only under MIT, BSD, Apache 2.0, CC0, CC BY or OFL, and named in `THIRD-PARTY.md`.
- What the README calls free must be in this edition: photograph it here (`?shot=1&quality=high`), never elsewhere.
- Pushing and publishing are decisions of the owner, each time.
