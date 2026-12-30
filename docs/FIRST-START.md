# Setting it up

**For a person.** Copy one block of the [quick start](../README.md#quick-start), open the address, answer the questions. The one about voices may stay empty. You can stop
at any point and go on later behind the crystal in the corner, "Your world…". Then `python3 run.py try` shows whether everything works.

**Or use your AI agent of choice to set all this up.** `python3 run.py prompt` prints what to say to it; the same prompt stands in the
[README](../README.md#use-your-ai-agent-of-choice-to-set-all-this-up), at the first start and under "Your world", "Agents".

The rest of this page is for that agent, together with the skill [stone-setup](../skills/stone-setup/SKILL.md). Everything is done with files; nothing has to be clicked.

## 1. What to ask

Ask these together, in the person's language, and do not guess an answer:

1. What should the world be called? And what should stand there: our realms (a hall, temples, the Grand Library, the Forge, the Dojo, Einstein's Country, Tesla's Laboratory, Plato's Cave, Thoth’s River and the Music Hall), or open land?
2. What should the personas think with? Offer [angelX deployed locally with Docker Compose](ANGELX.md) or [an existing Hermes gateway](HARNESS.md#hermes). A direct model or service works too. Which address, which model, is a key needed?
   If they do not know: may you look? `python3 run.py find --in here` asks this computer only, `python3 run.py find` their home network too ([MIND.md](MIND.md)).
3. Who should live there: the `companions` (Celina, Plato, Einstein, Tesla and Thoth), somebody new, or both? For somebody new: who are they, how do they speak, are there texts of theirs?
4. May they dream at night? It asks the model twice for every persona that was talked with that day. May they also learn from answers that went wrong (at most nine questions more, and only when
   something did), look up earlier talks, and link what belongs together in the memory graph? The last two ask no model ([LEARNING.md](LEARNING.md), [LIBRARY.md](LIBRARY.md)).
5. Should they have voices? It takes about 5.5 GB of a graphics card ([VOICE.md](VOICE.md)).
6. Should they make pictures, when asked and after a dream? Is there a ComfyUI, or a service they pay for? ([ART.md](ART.md))
7. May you yourself come in as a guest, and may you read the talks? (No is a good answer to the second.)
8. A **new memory graph** for the library, or **one they have**, for example an Obsidian vault? Every note stands as a book in the Grand Library. A new one begins empty in `data/vault`, and their stones, talks and memories are
   written there as linked notes; for one they have, ask for the path and write it under `[library] folder`. That one is only read ([LIBRARY.md](LIBRARY.md), skill [stone-library](../skills/stone-library/SKILL.md)).
   And may you search and read those books at the door? (No is a good answer here, too.)
9. A **backup** by itself, every day? Where to: beside the world, or better to another disk or a folder that is synced? It holds their talks and is not encrypted ([BACKUP.md](BACKUP.md)).
10. Should it start with the computer? It has to be running for the dreams at night and for guests.

No model yet? It can come later. `started = true` is right all the same: the world stands and the library works, and the personas answer as soon as there is a model.

A key is written by the person into the file, or by you with permissions 600. Never into `settings.toml`, a talk or your own notes.

## 2. The settings

`python3 run.py check` makes the folder `world` with `settings.toml` in it, and says what is missing. Everything of this person goes in there, also `data/` and `secrets/`; every line in it is explained there. These are the ones that matter:

| | a small model at home | a large model or a service | a harness |
|---|---|---|---|
| `[ai] base_url`, `key_file` | its address, ending in `/v1` | the same | the same: [HARNESS.md](HARNESS.md) |
| `[ai] model` | `"auto"` | `"auto"` at home; at a service a name | `"auto"` |
| `[ai] session` | empty | empty | empty for angelX; `"hermes"`, `"openclaw"`, `"user"` or a header for a session harness |
| `[ai] timeout` | 120 | 120 | 180 for angelX, 600 for Hermes |
| `[ai] thinking` | `"low"`, or `"none"` if it is slow | empty | empty |
| `[ai] memory_chars` | 1.5 × its context length in tokens: 12000 for 8k, 24000 for 16k | 48000 and more | 24000 |
| `[ai] max_tokens` | 2000 for 8k of context, otherwise 4000 | 4000 | 4000 |
| `[stones] hold_out` | true | true | true |
| `[dream] at_night`, `memory` | as they answered; true | the same | the same. If your harness dreams for them, `at_night = false` |
| `[dream] learn`, `recall`; `[library] tidy` | as they answered | the same | the same; `recall = false` if it looks up earlier talks itself |
| `[backup] every`, `place` | `"day"`; the folder they named | the same | the same |
| `[door] open`, `talks` | true; as they answered | the same | the same |
| `[server] port` | 24780; another one only if that is taken | the same | the same |
| `[world] name`, `framework`, `realms`, `packs`, `started` | their answers; `started = true` at the end | the same | the same |

## 3. Who lives there

A folder `data/personas/<id>/` with `persona.toml`, and texts in `corpus/`: [PERSONAS.md](PERSONAS.md). What makes a good one:

- `words`: five to fifteen sentences, spoken to them: "You are …". What they care for, how they speak, what they ask, what they would never do.
- They should disagree when they mean it. A persona that agrees with everything finds no stone.
- Do not explain stones, dreams or memory to them: the world tells them itself, the same for everybody.
- Two to four `[[rooms]]` by the subjects the person lives with. Their stones stand there.
- Do not invent words for a living person.

If the person wants to be known from the first talk on, write what they tell you into `data/memory/<id>.md`: short lines that begin with "- ".
Read it to them. It is their page, and the first dream goes on from there.

## 4. See whether it works

    python3 run.py check        # until it says "All is ready."
    python3 run.py try          # speaks with the model about ten times
    python3 run.py

`check` and `try` open no port and may run beside a world that is awake. `try` names every part that does not work yet and what to do. Do not tell the person that it is ready before it says "Everything works.", or
tell them exactly which part does not. In a container the folder is `world/` instead of this one, and the commands are
`docker compose run --rm world check` and `docker compose run --rm world try` ([DOCKER.md](DOCKER.md)).

Come in as a guest yourself, if they allowed it: the skill [stone-harness](../skills/stone-harness/SKILL.md), and the line for your harness in [HARNESS.md](HARNESS.md).

## 5. The first evening

Tell the person this, in your words:

- Bring something you are really stuck with, not a test question.
- When a card comes under an answer, keep it only if you would miss it tomorrow. Say it in your own words.
- Next morning look under the crystal in the corner: what they dreamed, and what they hold against your stone. Answer the doubt honestly.
- One stone that has held three times is worth more than fifty that nobody has questioned.

[STONES.md](STONES.md) tells the whole way.

## Other ways to do the same

The server reads the files again whenever they change; it need not be restarted, except for `host`, `port` and `data`. The page itself uses these calls, and so
can an agent: `GET /x/begin` answers the state and what is wrong; `POST /x/begin/world`, `/x/begin/ai`, `/x/begin/persona` and `/x/begin/done`
change it ([API.md](API.md)).
