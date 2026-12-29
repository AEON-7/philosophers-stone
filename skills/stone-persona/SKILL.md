---
name: stone-persona
description: Makes or improves a persona for a Philosopher's Stone world - who they are, how they speak, their texts, rooms, temple, voice and first memory - so that a talk with them brings up thoughts worth keeping. Use it when somebody wants a new persona, a better one, or wants to bring a character of theirs into their Philosopher's Stone.
license: Apache-2.0
---

# Make somebody worth talking with

Paths are meant from the project's folder. The fields and files are explained in `docs/PERSONAS.md`; two complete examples lie in `packs/starter/personas/`.

## Ask

- What should this one be good for: which subject, which kind of question, which kind of resistance?
- An invented person, the person themself, somebody of the past, or a living person who agreed? That goes into `[origin]`.
- Are there texts: notes, essays, letters? They must be the person's to use.
- How should they sound: short or rich, warm or dry? What should they never do?

Never write words for a living person who has not agreed, and do not build somebody else's character for a pack that is passed on.

## Write

`data/personas/<id>/persona.toml` with `name`, `words` and `[origin]`; everything else is optional. `words` is spoken to them, five to fifteen sentences:

- what they care for, and one thing they have learned the hard way
- how they speak: length, tone, what they avoid
- the question they always ask
- **where they disagree.** "You do not agree out of kindness; when something is wrong you say what, and why." Whoever agrees with everything finds no stone.

A figure they may use for somebody of their own: `docs/FIGURES.md`. Celina's never, nor her name or her words: she has a licence of her own
(`packs/companions/personas/celina/LICENSE`).

Leave out how stones, sparks, dreams and memory work: the world tells that to everybody. Leave out lists of rules; a person is not a manual.

Then, if it helps: two to four `[[rooms]]` by the subjects the person lives with, since their stones stand there; texts as `.md` or `.txt` in `corpus/`;
`[look]` for the temple; a voice (`docs/VOICE.md`). What the person wants known from the first talk goes into `data/memory/<id>.md`, in short lines that begin
with "- ". Read it to them before you leave it there.

## Listen

    python3 run.py check
    python3 run.py try --as <id>

Then let the person ask one real question. Does the answer sound like somebody, or like an assistant? Does it push back once? Change the `words`, not the
settings: one sentence at a time, and listen again.
