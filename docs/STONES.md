# The way to the philosopher's stone

Everything in this world serves one search: for the few thoughts that everything else can lean on. It goes like this.

1. **You talk.** About something that matters, with somebody who asks back.
2. **A spark.** When a thought deserves it, it is held out to you, as a card under the answer. You keep it, say it better
   first, or let it go. You can also keep one yourself at any time: "Keep a stone".
3. **A stone.** What you keep stands in the temple of the persona you found it with. From then on they know it in every talk.
4. **A doubt.** What speaks against a stone is held out to you as well. If the stone holds, it grows. If it breaks, its
   shards are kept with the reason.
5. **The fire.** Two stones turn out to say one thing: melted into one, they carry what both had held.
6. **The philosopher's stone.** One that matters most to you, of which you are sure, and which has held against three challenges.

Nobody but you makes, changes, melts or breaks a stone. No model weighs it: how much it matters and how sure you are is
what you say, and how often it has held is counted. The rule is written out in `server/store.py` (`value`).

## Hieros Gamos: the divine union of ideas

Visit the chamber at `#/house/thoth/union`, or open **The work → Stones → Hieros Gamos** from anywhere, even without the river.
Choose two stones, write two questions, or put a stone beside a new idea. For example: *What makes a bridge last?* and
*A reed survives a flood by bending.* What could a bridge learn from a reed?

**Write it myself** needs no model. **Ask for a draft** sends your two offerings and the selected guide's description to
your configured AI in a fresh session. The game adds no chat history, memories or other stones. The provider or harness may
keep its own records. Read and edit the result, choose who keeps it, or close without saving.

**Keep it** makes a new stone and leaves the originals alone. Only when both offerings are stones can you choose to melt
them instead. Their words and numbers are kept in the new stone's history. If either has changed, choose them again.

## Sparks

| It comes from | when | settings |
|---|---|---|
| a talk | a persona ends an answer with one line, `[[stone: …]]`. The server takes the line out: it is never shown, spoken or kept in the talk | `[stones] hold_out = true` |
| a dream | at night, or when you press "Let them dream now" | `[dream]` |
| an agent | your own agent, from whatever harness it lives in: [HARNESS.md](HARNESS.md) | `[door]` |

There are four kinds: a new thought, a doubt about a stone, a stone said better, and one thought in two or more stones. They wait
under the crystal in the corner, "The work", "Sparks", and lie in the quarry of the temple. No more than three from one
talk and sixteen for each persona wait at a time; the oldest fade. What was held out once is not held out again.

They are plain files, `data/sparks/<id>.json`, and stay there after you have decided.

## Dreams

    [dream]
    at_night = true
    hour = 3
    memory = true
    learn = true
    recall = true

After that hour, when nobody is talking, everybody you have talked with since their last dream turns the day over. A dream
asks the model twice: once for the memory page, once for the dream itself, which looks for what belongs together and
questions at least one of your stones, those tested least first. In the morning you find a few sentences and up to four sparks.
Where pictures can be made, the dream is painted too, and hangs in the temple: [ART.md](ART.md).
Without anything new nobody dreams, except once a week over stones that have not held three times yet. If the computer was asleep, the
dream follows when it wakes; if the model did not answer, the next night has it all again.

After the dreams, if you have switched these on, they look again at answers that went wrong and hold out what they have learned (`learn`: [LEARNING.md](LEARNING.md)), and the notes that belong together
are linked (`[library] tidy`: [LIBRARY.md](LIBRARY.md)).

In a container the clock is UTC unless you say otherwise: [DOCKER.md](DOCKER.md).

## What they remember

| | where | who writes it |
|---|---|---|
| the talk you are in | `data/chats/` | both of you |
| their stones | `data/stones/` | you |
| the memory page: who you are, what you work on, what is open | `data/memory/<persona>.md` | their dream; you can read, correct and empty it under "Dreams" |
| lessons: one sentence each, from answers that went wrong | `data/lessons/` | they hold them out; you take them in: [LEARNING.md](LEARNING.md) |
| what fits from your earlier talks with them, with `recall = true` | `data/chats/` | both of you |
| their own texts, where they fit the question | `corpus/` of the persona | whoever made them |

Each persona has a page of their own and does not know the others'. `memory = false` stops both the writing and the reading.
The page before a dream is kept with that dream (`data/dreams/`): if it went wrong, put it back under "Dreams". For everything else there are [backups](BACKUP.md).

`[ai] memory_chars` is how much of all this goes along with a message. As a rule: one and a half times the context length of your
model in tokens. 24000 fits 16k; with 32k take 48000.

## Does it work with my model?

    python3 run.py try

This tries every step once, in a small world of its own that is thrown away: an answer, whether the talk is remembered, whether the stones are
known, whether a thought is held out in the right form, a dream, the memory page, the door. It says in plain words what does not work yet. Whether the
thoughts are any good only you can judge: it prints what the dream found, and a doubt should fit the stone it is about.
