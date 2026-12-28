# Philosopher's Stone

[![Tip AEON Forge on LotusMake](https://lotusmake.com/badges/coffee-light.v2.svg)](https://lotusmake.com/support?mode=gpu&from=%2Fc%2Faeon-forge#once) [![Subscribe to AEON Forge on LotusMake](https://lotusmake.com/badges/subscribe-light.v2.svg)](https://lotusmake.com/support?mode=tiers&billing=month&from=%2Fc%2Faeon-forge)

![The hall at blue hour](docs/pictures/hero.webp)

**Turn the mundane into the profound.**

Most of what we think with AI is gone by evening. We ask, we get an answer, we close the window. Somewhere in there was a
thought that could have changed how we build, heal, teach or live.

Philosopher's Stone gives that thought somewhere to stand. It is an immersive world beside your agents, open source and
in your browser. You walk through it and talk with the minds that live there. Every talk leaves a place behind. The
thoughts that matter become stones: you question them, say them better, melt two into one, and the strongest stands in
the light at the centre of your world.

We are building it as a force for good, for people who carry the hard questions: a place where ideas earn their worth by
surviving honest doubt. The alchemists searched for one stone that turns lead into gold. We search for it in ideas.

> This is young, and it has been tried on Linux only. Not tried by us yet: Mac and Windows, pictures with a real ComfyUI or a paid
> service, and agents or harnesses other than Claude Code. If something breaks there, please say so.

## Who is waiting for you

Four people live here in person. They stand in temples of their own, turn to you, greet you, and speak with moving lips. Their words are a first page, written for this
edition; what they become is up to you and your talks.

<table>
<tr><td width="25%"><img src="docs/pictures/celina.webp" alt="Celina in a pearl gown, greeting"></td><td width="25%"><img src="docs/pictures/plato.webp" alt="Plato in a woollen cloak, greeting"></td><td width="25%"><img src="docs/pictures/einstein.webp" alt="Albert Einstein in a tweed jacket, greeting"></td><td width="25%"><img src="docs/pictures/tesla.webp" alt="Nikola Tesla in a dark suit, greeting"></td></tr>
<tr><td><b>Celina</b><br>Keeper of the House of the Moon. Call her, and she walks along with you.</td><td><b>Plato</b><br>The teacher in the olive grove. He answers a question with a better one.</td><td><b>Albert Einstein</b><br>The walker by the lake. He thinks in pictures first.</td><td><b>Nikola Tesla</b><br>The engineer on the plateau. He builds it in his head and lets it run there.</td></tr>
</table>

> **About the figures.** All figures and personas here are fictional depictions of well-known historic figures, or entirely fictional characters. They are for entertainment
> and educational purposes only, and show the likenesses of historic figures under fair use and freedom of expression. What they know, how they speak and how they sound are a best approximation,
> based on public records and data. They should not be considered real-life representations of those people, but a fun, playful way to interact with depictions of
> well-known personas. Nobody they depict, and no heir or company, has endorsed them.

Plato, Einstein and Tesla say so themselves when asked. You can bring in anybody else, invent somebody, or live without all of them: [docs/PERSONAS.md](docs/PERSONAS.md).

## Where you can walk

<table>
<tr><td width="50%"><img src="docs/pictures/einstein-country.webp" alt="A small town at night, a clock tower, mountains in the last light"><br><b>Einstein's Country.</b> A town, a lake, and a long road for thinking. His room and his blackboard are there.</td><td width="50%"><img src="docs/pictures/tesla-laboratory.webp" alt="A hall of coils, lightning under an open iron dome, a ring of fire"><br><b>Tesla's Laboratory.</b> A hall of coils under an open sky, and a ring of fire in the middle.</td></tr>
<tr><td width="50%"><img src="docs/pictures/cave.webp" alt="Seated figures before a wall with the shadows of a bird, a horse, a vase and a ship"><br><b>Plato's Cave.</b> Watch the shadows for a while. Then take the way up, and breathe in the circle before the entrance.</td><td width="50%"><img src="docs/pictures/library.webp" alt="The Grand Library"><br><b>The Grand Library.</b> What your personas have read, and what your talks have written.</td></tr>
<tr><td width="50%"><img src="docs/pictures/forge.webp" alt="The Forge"><br><b>The Forge.</b> See the models at work.</td><td width="50%"><img src="docs/pictures/dojo.webp" alt="The Dojo on the Snow Mountain"><br><b>The Dojo on the Snow Mountain.</b> See what is open in your house, and what is shut.</td></tr>
</table>

Take the ones you like. Or begin on **open land**, with a light for every persona and a standing stone for every talk, and build the rest yourself. Both ways the ground
grows out of your own talks, and you can change over at any time.

## How a thought becomes a precious stone

<table>
<tr><td width="46%"><img src="docs/pictures/stone-rough.webp" alt="A rough stone in an open hand"></td><td><b>Keep it.</b><br>In the middle of an ordinary talk, something is said that you want to find again. They hold it out to you, or you see it first. You keep it in one sentence, as rough ore.</td></tr>
<tr><td width="46%"><img src="docs/pictures/stone-doubt.webp" alt="The stone in crossing beams of light"></td><td><b>Question it.</b><br>Let them dream over the day at night, and they bring you what speaks against it. If it holds, it grows. If you can say it better, you do. If it breaks, you write down why.</td></tr>
<tr><td width="46%"><img src="docs/pictures/stone-fire.webp" alt="Two stones in the fire"></td><td><b>Melt it.</b><br>Two thoughts from different days turn out to belong together. The new stone remembers what it was made from.</td></tr>
<tr><td width="46%"><img src="docs/pictures/stone-crystal.webp" alt="A clear golden crystal"></td><td><b>Watch it clear.</b><br>Ore, cut, crystal, radiant, transcendent: you see at a glance what you can build on.</td></tr>
<tr><td width="46%"><img src="docs/pictures/stone-great.webp" alt="A ring of crystals around one light"></td><td><b>Find the one in the middle.</b><br>The strongest stone of your world stands at its centre, in the light.</td></tr>
</table>

## Start

You need Python 3.11 or newer and a browser with WebGL 2. Get it, and start it; nothing else is installed or downloaded. It is about 200 MB, most of it the four figures.

    git clone https://github.com/AEON-7/philosophers-stone
    cd philosophers-stone
    python3 run.py

Or with Docker, and without Python:

    docker compose up -d

Your world then stands at http://127.0.0.1:24780, and all it keeps lies in the folder `world`: [docs/DOCKER.md](docs/DOCKER.md).

Open the address. A short path asks for a name for your world, the AI your personas think with, whether they
should have voices, somebody to talk with, and what their temple looks like. Then see whether everything works with your model:

    python3 run.py try

To look around without a model, start the stand-in in a second window and give the first start its address:

    python3 tests/standin_model.py

## Use your AI agent of choice to set all this up

You do not have to do any of it by hand. Give this prompt to an agent that can read files and run commands on your computer: Claude Code, Codex, Gemini CLI,
Goose, OpenCode, Hermes, OpenClaw or another. It asks you what it needs to know, sets up the model, the personas, their memory, the stones and the dreams,
connects itself, and proves that it works. You need nothing else beforehand, not even the download.

```text
Help me set up my Philosopher's Stone, completely, and connect yourself to it.

It is an open-source world that runs on my own computer. In it I talk with personas, keep the thoughts that matter as stones, and have them questioned until one of them holds.
If it is not on my computer yet: it lives at https://github.com/AEON-7/philosophers-stone. Ask me where to put it, and get it from there.

1. Read AGENTS.md in its folder, then skills/stone-setup/SKILL.md, and follow that. The skills beside it are for the steps in between: stone-harness connects you or another harness, stone-persona makes somebody worth talking with, stone-guest tells you how to use this world with me from day to day, and stone-realm builds new places in it.
2. Look at what is there. Then ask me everything you need to know in one message, and say what you recommend for my computer, and why.
3. Set up what I choose: the model, the personas, their memory, the stones and the dreams at night; voices and pictures if I want them; and your own harness, as the mind of my personas, as a guest, or both.
4. Prove it with "run.py check" and "run.py try", and mend what does not work. Do not tell me that it is ready before they do.
5. Then tell me what you set, what you left out, what you could not test, and how my first evening begins.

Ask me before you install or download anything else, look through my home network, spend money, or change the settings of another program. Keys belong in the secrets folder: never show or repeat them. Do not read my talks unless I allow it. And never keep a stone for me: you may hold a thought out, I decide.
```

It leads your agent to [AGENTS.md](AGENTS.md) and to five [skills](skills), in the open format that most agents know:

| | |
|---|---|
| [stone-setup](skills/stone-setup/SKILL.md) | from nothing to the first evening |
| [stone-harness](skills/stone-harness/SKILL.md) | connects your harness, as the mind of your personas or as a guest |
| [stone-persona](skills/stone-persona/SKILL.md) | makes somebody worth talking with |
| [stone-guest](skills/stone-guest/SKILL.md) | how your agent uses this world with you from day to day |
| [stone-realm](skills/stone-realm/SKILL.md) | builds a new place to walk through, and prepares it for sharing |

Is the world here already? `python3 run.py prompt` prints the same prompt with its place filled in, and so does "Your world → Agents".

## Their mind

Your personas think with a model that you choose: Ollama, LM Studio, llama.cpp or vLLM at home, a service you have a key for, or your harness.
**Your world → Mind → Look for it** finds what runs on this computer and in your home network, "Auto" takes the model, and each program and
service says how to get its key. In a terminal: `python3 run.py find`. All of them in one table: [docs/MIND.md](docs/MIND.md).

## Pictures and films

Ask somebody for a picture in the middle of a talk, and they make one. When they dream, the day becomes a painting that hangs in their temple.
Whoever paints is up to you: ComfyUI with your own workflow, AUTOMATIC1111, or a service. **Your world → Art** looks for them, and says how to
get a key. It is optional, and off until you switch it on: [docs/ART.md](docs/ART.md).

## Your harness, and any agent

**Step by step, in pictures: [docs/HARNESS-GUIDE.md](docs/HARNESS-GUIDE.md).**

![Two ways to join a harness: as the mind, or as a guest](docs/pictures/guide/two-ways.svg)

Nothing here is tied to one program. Your harness can be the mind your personas think with: anything that answers like OpenAI's chat
interface. And the agents you already work with can come in as guests, by MCP, wherever they live:

    claude mcp add --transport http --scope user stone http://127.0.0.1:24780/mcp

They see your stones, bring you a thought when your work together turns one up, and do the tasks you leave at the door. You alone
decide what is kept. The lines for Hermes, OpenClaw, Codex, Gemini CLI, Goose, OpenCode and others: [docs/HARNESS.md](docs/HARNESS.md).

## Voices

Your personas can say their answers aloud, each in a voice of their own, and you can speak to them. Describe a voice in a
sentence and listen to it, or bring a recording of your own. It is optional, and it runs on your own graphics card:

    docker compose --profile voice up -d

| | memory of the card |
|---|---|
| they speak | about 3.5 GB |
| you speak | about 2 GB |
| designing a new voice | about 6 GB, for a moment |

Your world shows what each part takes and what is free, and gives the memory back when you switch a part off. If your
card is too small, let the voices run on another computer, or name a voice server you already have: [docs/VOICE.md](docs/VOICE.md).

## Realms by you, and by others

A realm is one folder with one file of code. **Ask your agent:** *Build me a realm with the skill stone-realm*, and say what one should see and do there. Or copy the
[example](realms/still-pond) and begin yourself: [docs/REALMS.md](docs/REALMS.md).

- **Let one in.** Your world → Realms: paste a link from GitHub. You see who made it, what it looks like and what its licence allows, and it opens only when you say so.
- **Safely.** A realm by somebody else stands in a closed room. It cannot read your talks, your stones or your settings, and it can send nothing out.
- **Share yours.** It stays in your own repository, under your name and your licence. To get it onto the list that every world can see: [realms/README.md](realms/README.md).

### Still to come, or yours to build

These places stand in the world this edition was made from. **They are not part of it yet.** We show them because they were built from the same blocks that lie in this
repository, and because the next one could be yours.

<table>
<tr><td width="33%"><img src="web/assets/previews/palace.webp" alt="A palace with golden domes at the end of a causeway in still water"><br><b>The Palace of the Moon</b></td><td width="33%"><img src="web/assets/previews/banquet.webp" alt="A long table in a golden hall under a dome of stars"><br><b>Its Banquet Hall</b></td><td width="33%"><img src="web/assets/previews/terraces.webp" alt="A waterfall, still pools and a tree house in a rainforest valley"><br><b>The Rainforest Terraces</b></td></tr>
<tr><td width="33%"><img src="web/assets/previews/music.webp" alt="A round hall whose floor is a ring of piano keys, golden strings rising to the dome"><br><b>The Music Hall</b></td><td width="33%"><img src="web/assets/previews/halls.webp" alt="Painted papyrus columns, sunrise shining down the axis of the hall"><br><b>The Egyptian Halls</b></td><td width="33%"><img src="web/assets/previews/river.webp" alt="The gate of a temple on a river at night"><br><b>The Temple on the River</b></td></tr>
<tr><td width="33%"><img src="web/assets/previews/redcoast.webp" alt="Red cliffs, palms around a spring, and a ringed planet"><br><b>The Red Coast</b></td><td width="33%"><img src="web/assets/previews/court.webp" alt="A round hall of justice, one shaft of light falling into its middle"><br><b>The High Court</b></td><td width="33%"><img src="web/assets/previews/teachers.webp" alt="Marble figures between columns, a blue and gold dome, evening light"><br><b>The Hall of the Teachers</b></td></tr>
</table>

## A gift

All of this is a gift. It is free, it is open source, and nothing in here is locked. We give it freely and hope the good
will travels on: say where it came from, show the realms you build, and send back what you make better.

## What is where

| | |
|---|---|
| `settings.toml` | the one settings file, made at the first start; every line is explained in `settings.example.toml` |
| `data/` | everything your world keeps: talks, stones, sparks, dreams, memory, tasks, your personas, your realms. Plain files. Back it up, never publish it |
| `packs/` | world packs. `starter` holds two invented people |
| `server/` | the small server, standard library only; `server/connect/` holds the connectors |
| `web/` | the world itself: three.js and plain JavaScript modules, no build step |
| `voice/` | the voice stack, a program of its own: speaking, listening, designing voices |
| `compose.yaml` | the same world in a container; `Dockerfile` and `docker/` belong to it |
| `skills/`, `AGENTS.md` | for your AI agent: how to set this up, connect a harness, make a persona, be a good guest |
| `docs/` | [the way to the stone](docs/STONES.md), [setting it up](docs/FIRST-START.md), [a mind for them](docs/MIND.md), [your harness](docs/HARNESS.md), [personas](docs/PERSONAS.md), [connectors](docs/CONNECTOR.md), [realms](docs/REALMS.md), [figures](docs/FIGURES.md), [the Forge](docs/FORGE.md), [voices](docs/VOICE.md), [pictures and films](docs/ART.md), [the calls](docs/API.md), [support](docs/SUPPORT.md) |

## Safety

The server answers on this computer only. There is no sign-in yet, so it refuses to listen on a network. A key for a
model lies in a file only you can read and goes to the address you gave and nowhere else.

## Tests

    python3 tests/test_world.py        # an empty folder, the first start, a talk, a stone, a restart
    python3 tests/test_stones.py       # sparks, dreams, memory, a harness, agents at the door
    python3 tests/test_voice.py        # speaking and listening, with a hum instead of a model
    python3 tests/test_container.py    # the container, really built and started (needs Docker)
    python3 tools/check_leaks.py       # nothing private in any file or in the history

## Licence and credit

Copyright 2026 AEON-7. [Apache License 2.0](LICENSE): use it, change it, build on it, sell what you build, at home or in a company.

- **Whoever passes on a copy, or something built from it, keeps the text of [NOTICE](NOTICE) with it.** It names this
  project and links to where it comes from. Files you changed say so. That is the licence, section 4.
- **A wish, not a condition:** leave the line "Built with Philosopher's Stone" where people can see it. It stands at the
  end of the codex' settings and on the page `/credits`.
- **The name** Philosopher's Stone says where your work comes from; it is not a name for your own product (section 6).
- **What grows in your world is yours:** your personas, talks, stones, pictures and realms in `data/` are not touched by this licence.
- **What you send in** for this repository comes under the same licence (section 5).

What was made by others is named in [THIRD-PARTY.md](THIRD-PARTY.md); it keeps its own licences.

If it is worth something to you, you can support the people who make it. Nothing here depends on it.

[![Tip AEON Forge on LotusMake](https://lotusmake.com/badges/coffee-light.v2.svg)](https://lotusmake.com/support?mode=gpu&from=%2Fc%2Faeon-forge#once) [![Subscribe to AEON Forge on LotusMake](https://lotusmake.com/badges/subscribe-light.v2.svg)](https://lotusmake.com/support?mode=tiers&billing=month&from=%2Fc%2Faeon-forge)
