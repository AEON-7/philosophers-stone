# Personas and world packs

A persona is a folder:

In the folder of your world, `world`:

    data/personas/<id>/persona.toml       your own
    data/personas/<id>/corpus/*.md, *.txt
    packs/<pack>/personas/<id>/...        the same, in a pack that can be passed on

The id is the folder's name: small letters, digits, `-` and `_`. One of your own with the id of a pack's persona takes
its place. `packs` in `settings.toml` says which packs live in your world.

`persona.toml` is checked against [`packs/persona.schema.json`](../packs/persona.schema.json). Three things are needed:

```toml
name = "Maro Fenwick"
words = """
You are a gardener who has never hurried. You ask before you answer, and you like small, true sentences.
"""

[origin]
kind = "invented"        # or "myself", "historical" (a portrait), "public-domain", "with-permission"
note = ""                # whose texts, which permission
```

Everything else is optional: `title`, `epithet`, `greeting`, `sanctum`, `short` (what the others say to them, "Einstein"), `called` (up to other names one may call them by, a list), `[look]` with `hue` (0 to 1) and `arch` (doric,
ionic, dome, ziggurat, obelisk, pagoda), up to eight `[[rooms]]` with `id`, `name`, `about` and `motif`, and `model` or
`temperature` of their own. New worlds use `packs = ["companions"]`. The `starter` pack remains available for older saves
and as an example of adding plain text to a persona.

**People of history.** The personas that come with this project are fictional depictions, for entertainment and education; [NOTICE](../NOTICE) says it in full. If you
bring in a portrait of your own, say the same about it, let it say so when asked, and mind the rules of your country.

**How the words are used.** Before every answer the model is given `words`, the memory page, the stones this persona keeps, and the
passages of the corpus that share rare words with the question. The search is plain counting on your computer. How a thought is held out is told to everybody
in the same way; do not write it into `words`.

**What makes them good.** Five to fifteen sentences, spoken to them: what they care for, how they speak, what they ask, what they would never do. Let them
disagree when they mean it: whoever agrees with everything finds no stone.

**Optional reading.** In **Your world → Somebody → Optional reading and downloads**, choose a title and open its
publisher's page. OpenStax offers physics and calculus PDFs for reading; Project Gutenberg offers plain text for
Einstein, Tesla and Plato. Check the terms for your country. The Caltech link is for reading *The Feynman Lectures
on Physics* online only. No book is bundled or fetched by the game. To give a new persona a text you may use,
choose its `.txt` or `.md` file separately. Relevant passages can go to your configured AI when you chat.

**Memory.** `data/memory/<id>.md` is what they know of you, written by their dreams, yours to correct: [STONES.md](STONES.md).

**A mind of their own.** `model` in `persona.toml` names another model at the same address; `[minds]` in `settings.toml` gives them another address, for example a
profile of your harness: [HARNESS.md](HARNESS.md). A pack cannot set an address: where your words go is said only in your settings.

**Origin.** It is your own note as long as the persona stays with you. When a pack is passed on, it is a promise: no
living person without their yes, no character that belongs to somebody else.

**Voice.** Optional: a description, a sample, or the name of a voice on your server. [VOICE.md](VOICE.md) says how, and whose voice may be used.

**Figures.** A persona can have a temple without a walking figure. All five companions have a 3D figure in the folder `figure/` beside `persona.toml`:
[FIGURES.md](FIGURES.md).
