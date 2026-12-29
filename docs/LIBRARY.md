# The books of the Grand Library

Every book with a title on its spine is yours. Each world has a memory graph of its own, also called its vault: a folder of plain Markdown notes that link to each other. It starts
clean, and every note in it is a book on a shelf. A link in a note opens the next book, and at the end of each one stand the books that speak of it.

![The shelves of the Grand Library](pictures/library-shelves.webp)

## Your memory graph

At the first start you choose, and on any later day under **Your world → Books**:

| | |
|---|---|
| **A new memory graph** | the folder `data/vault`. It begins empty and grows with your world. This is also what you get when you skip the question |
| **Use one I have** | an Obsidian vault, or any folder with `.md` files. It is only read, and stands on the shelves beside the new one |

    [library]
    folder = ""          # "" is the new one alone; or the path of one you have, for example "~/Notes"
    kept = true          # stones, talks, gatherings and memories are written into data/vault as linked notes

**What grows in it by itself.** Every stone you keep, every talk, every gathering and what each persona remembers of you becomes a note in `data/vault`, linked to the others: from a stone
to the talk it comes from, to the stones it was melted from, and to whoever you kept it with.

    data/vault/
      Stones/A clock is a promise that somebody has to keep.md
      Talks/Tobren Ashlight/2026-05-14 How do I mend a clock.md
      Memory/What Tobren Ashlight remembers.md
      Gatherings/2026-05-16 What makes a question good.md

**They are plain files.** `data/vault` is written the way Obsidian reads a vault, so you can open it there as one (we have not tried that ourselves yet); any editor will do. Lay notes of your own beside them, or ask your agent to:
[the skill stone-library](../skills/stone-library/SKILL.md) tells it how, for a new graph and for one you have. Links lead across, from `data/vault` into your own folder and back.

**What you do with them is respected.**

- Change a note, and it is yours: the world does not touch it again. When there is something new, it writes a new note beside it.
- Move or rename one, and it is found again by its line `kept:`. Delete one, and it stays away.
- The stones, talks and memories themselves lie elsewhere in `data/`. Changing a note changes no stone and nothing that a persona remembers.
- `kept = false` takes the written notes away again, except those you have changed. `true` writes them anew.

## Their order

At night, when `tidy = true`, the notes in `data/vault` that belong together are linked: a stone with an earlier talk about the same thing, a talk with a note of yours. The first start asks about it;
later it is under **Your world → Books → Their order**.

    [library]
    tidy = true          # link what belongs together in what the world has written
    tidy_mine = false    # true: also tidy the notes you have put into data/vault yourself

Plain rules do it, on this computer: two notes are linked when they share several rare words, and each is among the nearest of the other. No model is asked. A note gets at most three such
links, under "Related", with the words they share.

**Your own notes in `data/vault`** are not changed unless you say so. "Show me what would be done" lists it, line by line, and you press what you like:

| | |
|---|---|
| a link | to a note that speaks of the same |
| a link that led nowhere | when there is exactly one note of nearly that name |
| a tag | written in two ways: the more frequent one stands |
| two notes with the same words | one stays, the other leads on to it |

With `tidy_mine = true` the first three are done at night. The last is only ever done when you press it. Notes in which something looks like a password are not touched, nor those you changed within the last hour.

**Everything can be taken back**, one change, one night, or everything since a certain night, under "What was done". What you have written since stays: only what was done here is taken out. Where you changed the
same lines, the note is left as you have it. What you took back is not done again.

A folder of your own that you named above is only read here, too.

## Reading

- **On the shelf:** walk up to it and click a spine.
- **At the table in the middle:** the catalogue, with what is new, every shelf, and a search through every page.
- **In a book:** a link opens the next one, "Back" goes back, "To its shelf" shows where it stands.

A note stands on the shelf of the folder it lies in; stones, talks and memories stand with the persona, and the gatherings have a shelf of their own. These lines on top of a note are read, and none of them is needed:

    ---
    title: The tower clock
    persona: tobren
    type: letter
    date: 2026-05-14
    tags: [clocks, patience]
    series: Letters
    part: 2
    ---

Without `title` it is the first heading, or the name of the file; a daily note is called by its day. `persona` is the id of somebody who lives in your world: the note
stands on their shelf. The parts of a `series` stand side by side.

Every book keeps its place; a new one gets the next free one.

## What is safe about it

- A folder you have already is only read. Nothing is ever written, moved, renamed or copied there; what is new goes into `data/vault`.
- Nothing outside of it is opened: links in the file system are not followed, hidden folders such as `.obsidian` and folders called `Templates` are left out.
- What stands in a note is shown as text. HTML in it does nothing, and a picture from the net is not fetched: it becomes a link you may follow.
- Realms by others cannot reach the library. An agent at the door can search and read it only when you allow it: `[door] books = true`, or
  **Your world → Agents**. Your talks, gatherings and memory pages stay closed to it even then, until you allow `talks` as well. What it reads goes to its own model; think of that
  before you open it. See [HARNESS.md](HARNESS.md).
- `data/vault` holds your talks. Whoever syncs or shares that folder shares them, too; with `kept = false` they are not in it.

## With Docker

The container sees only `world/`, so the new graph is `world/data/vault`. To let another folder in, take the `#` away from the line in `compose.yaml` and name yours:

      - ~/Notes:/notes:ro

`ro` means that the container could not write there even if it wanted to. After `docker compose up -d`, name the folder `/notes` under **Your world → Books**.

## How much it holds

It was tried with an invented vault of 5,000 notes: half a second for the first look, and hardly anything after that. Finding what belongs together among 1,500 notes took half a second. A world with 600 talks and 300 stones wrote its notes in one second. At most 40,000 files are looked at, a note may have 2 MB, a picture 12 MB. The folder is looked at again every
few seconds while you are in the hall, so a note you have just written stands there without a new start.
