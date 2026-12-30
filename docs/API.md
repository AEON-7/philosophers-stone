# The calls

Everything the page does goes through these, on `http://127.0.0.1:24780`. A `POST` sends JSON (`Content-Type:
application/json`). A fault is `{"error": "words", "retry_after"?: seconds}` with a fitting status. There is no sign-in: the
server answers only this computer, and refuses calls that come from another web page.

## Personas and talks

| | |
|---|---|
| `GET /api/personas` | everybody, with the worth of their stones |
| `GET /api/temple/<id>` | one temple: rooms and the stones in them. `commons` is the middle of the world |
| `POST /api/chat/<id>/new` | a new talk: `{session_id, title}`. The server makes the id; use it in the next calls |
| `POST /api/chat/<id>/history` `{session_id}` | `{messages: [{role, content, ts}]}` |
| `POST /api/chat/<id>/send` `{session_id, text}` | a stream of events: `place`, `typing`, `delta {text}`, `tool {name, state}`, `error {message, why}`, `spark {…}` when a thought is held out, and always at the end `done {content, outcome}` |
| `GET /x/talks/<id>` | the talks with somebody: `{id, at, last, turns, first}` |
| `GET /api/world/<id>` | the ground: one place for each talk |

## Blackboard

`GET /x/meta` advertises `switches.study`. `GET /x/study` lists saved page headers and a revision for the list; `GET /x/study/<id>` fetches one page, including its lines and freehand strokes.

`POST /x/study` with `{"do":"page.put","name":"Squares","lines":["math y = x^2"],"hand":[]}` creates a page. Each stroke has `col` (`w`, `y`, `b`, `r` or `x` for the eraser) and `pts` (alternating x and y on a 300 by 100 slate). To replace a page, include its `id` and `rev`. Use `page.name` with `name` to rename it or `page.remove` to remove it; supply `id` and the last `rev` for conflict detection. A stale revision returns 409. Only explicitly kept pages live in `data/study/`; the 3D table and picture frame have no upload endpoint.

## Stones

| | |
|---|---|
| `GET /x/stones` (`?all=1`) | those that stand (and the melted and shattered ones) |
| `POST /x/union` `{persona, pair: [first, second]}` | drafts a third thought as `{claim}` without saving it. Two distinct strings, up to 2000 characters each. Uses a fresh model session |
| `GET /x/promises`, `POST /x/promises` | The twelve columns and past promises in this world. With the river enabled, send `{do: "give", column: 0, text: "…"}` (0–11, 140 characters), `keep` or `release` with a column, or `again` once all are kept |
| `POST /x/stones` `{persona, claim, tier?, confidence?, unresolved?, room?, session?, melt?: [ids], melt_claims?: [texts]}` | keeps one; with `melt` it is made of older ones. Send their original claims in the same order to reject stale edits |
| `POST /x/stones/<n>` `{do, words?, tier?, confidence?}` | `held`, `word`, `open`, `settle`, `value`, `shatter` |
| `GET /api/stone/<n>`, `GET /api/search?q=` | one with its story; a search |

`tier`: ordinary, significant, profound, life_changing, transcendent. The worth is counted from what was said of the stone,
by a rule that is written out in `server/store.py` (`value`); no model decides it.

## Sparks, dreams, memory

What they are: [STONES.md](STONES.md).

| | |
|---|---|
| `GET /x/sparks` (`?all=1`, `?persona=`) | thoughts held out to the person: `{id, persona, kind, claim, stones, of, why, from, by, session, at, state}` |
| `POST /x/sparks` `{persona, kind, claim, stones?, why?, by?}` | holds one out. `kind`: `stone`, `doubt`, `better`, `melt` |
| `POST /x/sparks/<id>` `{do, words?, tier?, confidence?, room?}` | the person decides: `keep` or `let go`; a doubt: `held`, `open`, `shatter` or `let go`. `{spark, stone?}` |
| `GET /x/dreams` | the settings, who dreams just now, who has something to dream about, the memory pages, the last forty dreams |
| `POST /x/dreams` `{at_night?, hour?, memory?, learn?, recall?}`, `POST /x/dreams/begin` `{persona?}` | changes the settings; lets somebody, or everybody who has reason to, dream now |
| `POST /x/dreams/page-back` `{id}` | puts the memory page back to before that dream; once more brings the page of the dream again |
| `POST /x/memory/<id>` `{text}` | writes a memory page |

## Lessons, and the order of the notes

What they are: [LEARNING.md](LEARNING.md), [LIBRARY.md](LIBRARY.md).

| | |
|---|---|
| `GET /x/lessons` | `{learn, busy, waits, kinds, lessons: [{id, persona, kind, ask, worse, next, better, lesson, state, taken, count}]}`. `state`: `open`, `taken` or `rests`; `count`: answers since, faults since, answers before, faults before, what follows from it |
| `POST /x/lessons` `{persona, words}` | a lesson from the person |
| `POST /x/lessons/look` | looks now instead of at night; needs `learn` |
| `POST /x/lessons/<id>` `{do, words?}` | the person decides: `take`, `words`, `rest` or `no` |
| `GET /x/tidy` | the settings, how many links there are, and the last nights with every change |
| `POST /x/tidy` `{tidy?, tidy_mine?}`, `POST /x/tidy/night` | changes the settings; does now what the night would do |
| `GET /x/tidy/look` | what would be done with the person's own notes, line by line. Changes nothing |
| `POST /x/tidy/do`, `/x/tidy/no` `{keys}` | does these; or never proposes them again |
| `POST /x/tidy/back` `{night, key?}` or `{since}` | takes back one change, a night, or everything since a night. `left`: notes left alone, because the person changed the same lines since |

## Backups

What they are: [BACKUP.md](BACKUP.md).

| | |
|---|---|
| `GET /x/backup` | the settings, where they lie, what is wrong, what is being done, and `copies: [{id, at, bytes, world, name, why, talks, stones, mine}]`, the newest first; `came` says why the world could not go back, when it could not |
| `POST /x/backup` `{every?, place?, keep?, pictures?}` | changes the settings |
| `POST /x/backup/now` | makes one |
| `POST /x/backup/back` `{id}` | goes back to it. The world begins again; `boot` in `GET /x/backup` is another one then |
| `GET /x/waiting` | how many lessons wait for the person, and what is wrong when no backup could be made for some time |

## Updates

What an update is and what it leaves alone: [UPDATES.md](UPDATES.md).

| | |
|---|---|
| `GET /x/updates` | which version runs, whether a newer one is known or under way, the one before, the kept copies |
| `GET /x/updates/services` | last reported service update states (`embeddings`, optional `angelx`); `{}` if no recent Docker companion heartbeat |
| `POST /x/updates/services` `{}` | request a recheck of the host-selected services only; no configuration, paths or commands accepted |
| `POST /x/updates/look` | asks github.com for the newest version: `newer: {number, date, changes, bytes, commit}` or `null` |
| `POST /x/updates/take` `{commit}`, `POST /x/updates/back` | fetches, tries and begins that version; goes back to the one before. `doing` in `GET /x/updates` says how far it is |
| `POST /x/updates/realms` | asks for each realm that came from a link whether its maker has changed it since |

## Music Hall

Only available when `musichall` is enabled. These local routes are not tools for a connected model.
`GET /x/stage` lists finished recordings, albums, themes and storage limits. `POST /x/stage` takes JSON with
`do` set to `lay`, `done`, `name`, `drop`, `album`, `album-drop` or `theme`.
Begin with `lay` (title and seconds), then POST each file to `/x/stage/{id}/{track}` as `application/octet-stream`
with `Content-Range: bytes first-last/total`, in order, up to 4 MiB per piece. Finish with `done` and the id.
`sound.wav` and `cover.jpg` are required; `notes.json` and a `film.mp4` or `film.webm` are optional.
GET on the same file path supports byte ranges. See [Music Hall](MUSIC-HALL.md) for browser-only takes.

## Pictures and films

What they are and who makes them: [ART.md](ART.md).

| | |
|---|---|
| `GET /x/art` (`?persona=`, `?session=`, `?fresh=1`) | the settings, whether the maker answers, and `pieces`: `{id, persona, kind, words, from, state, hung, file?, error?}`, the newest first |
| `POST /x/art` `{make?, url?, model?, key?, film_url?, film_model?, film_key?, dreams?, size?, style?}` | changes the settings. Keys go into files and are never told again |
| `POST /x/art/make` `{words, persona?, kind?}` | asks for one. `kind`: `picture` or `film`. It answers at once; the piece is `waiting`, `working`, `done` or `failed` |
| `GET /x/art/<id>`, `GET /x/art/<id>/file` | how far it is; the file itself |
| `POST /x/art/<id>` `{do}` | `again`, `hang`, `take down`, `let go` |
| `POST /x/art/workflow` `{kind, workflow}` | a ComfyUI workflow in API format; `null` takes it away |

In a talk, a picture that was asked for comes as an event of its own, `art`, with the same fields. `GET /x/overlay` tells the world what hangs in which temple.

## Looking for a mind, a voice or a maker of pictures

`POST /x/find` `{what: "mind", "voice" or "art", where: "here", "network", a computer or a network}` -> `{found: [{base_url, name, who, models, key, session, here, computer, speak?, listen?, words?}], looked, words}`.
`GET /x/find` says how far it is meanwhile: `{what, looked, step: "knocking" or "asking", done, all, open, asked, found}`, or `{}` when nobody looks.
`key` is true when it wants one. One search at a time, private addresses only: [MIND.md](MIND.md).

## The prompt for an agent

`GET /x/prompt` -> `{text}`: what to say to the AI agent of one's choice, so that it sets this world up; it names the folder and the address. The words are in `server/prompt.txt`.

## Tasks

`POST /x/tasks` `{persona, words, by?}` hands one over; with `by: "door"` it waits for an agent. `GET /x/tasks` lists them: `waiting`, `working`, `done`, `failed`.

## Realms, figures and temples

| | |
|---|---|
| `GET /x/realms` | the realms in `data/realms`, with label, whether they stand apart and where from; and the shared list |
| `POST /x/realms/look` `{link}` | fetches a realm from GitHub to be looked at: label, size, version. Nothing of it runs. Asks github.com |
| `POST /x/realms/take` `{look}`, `/x/realms/<id>/drop` | lets it in, takes it out again |
| `POST /x/realms/list` | the newest shared list. Asks github.com |
| `GET /x/figures/<persona>/<file>` | one file of a figure, as `figure.json` lists it; also in pieces (`Range`) |
| `GET /x/temples/<persona>` | the card of a temple of their own, or `null` |
| `GET /x/breath`, `POST /x/breath` `{do: "keep", "tell" or "forget"}` | the breathing circle before the cave: seconds by day, on this computer only |
| `POST /x/alive/<persona>/send` `{text}` | one answer outside every talk, as events; nothing is written down |

## The library

What it is: [LIBRARY.md](LIBRARY.md). Realms by others and other web pages are refused here.

| | |
|---|---|
| `GET /x/library`, `GET /x/library/pulse` | every book: number, title, whose, kind, date, its place; whether something changed |
| `GET /x/library/book/<number>` | one book: `{title, text, leads, back, …}`: where its links go, and what speaks of it |
| `POST /x/library/find` `{q}` | the books that hold all of these words |
| `GET /x/library/vault`, `POST /x/library/vault` `{folder?, kept?}` | which folder it is, and how many notes are yours (`notes`, `mine`) and written by the world (`kept`); names another. `""` is the new one, `data/vault` |

## Gatherings

What they are: [GATHERINGS.md](GATHERINGS.md).

| | |
|---|---|
| `GET /x/circle`, `GET /x/circle/<id>` | who can join, and the gatherings that rest; one with its lines |
| `POST /x/circle/new` `{with: [ids]}`, `/x/circle/<id>/invite` `{who}`, `/leave` `{who}`, `/close` | calls them together; one more; one goes home; all of them do |
| `POST /x/circle/<id>/say` `{text, to?}`, `/go` `{mode: "talk", "work" or "page", task?}` | a stream of events, one speaker after the other: `next`, `word`, `tool`, `end`, `page`, `close` |
| `POST /x/circle/<id>/stop` | everybody stops |

## The door

`POST /mcp` speaks the Model Context Protocol, one JSON-RPC message at a time: [HARNESS.md](HARNESS.md). `GET /x/door` tells whether it is open, who was here
and how many tasks wait; `POST /x/door` `{open?, talks?, books?, hold_out?}` changes it.

## Voices

What they are and where they run: [VOICE.md](VOICE.md).

| | |
|---|---|
| `GET /x/voice` (`?fresh=1`) | what is switched on, what answers where, what each part takes, what is free on the card, who has which voice |
| `POST /x/voice` `{speak?, listen?, speak_url?, listen_url?, design_url?, key?, language?, speak_model?, listen_model?}` | changes it. The key goes into a file and is never told again |
| `POST /x/voice/<id>/design` `{words, text}` | the designer says `text` in the voice that `words` describe: `{wav, words, text}`, the sound in base64. Nothing is kept |
| `POST /x/voice/<id>/keep` `{kind, words?, text?, wav?, said?, name_there?}` | gives somebody a voice: `designed` and `cloned` with a WAV of 1 to 30 seconds, `named` with a name. `cloned` needs `said`: `myself` or `with-permission` |
| `POST /x/voice/einstein/keep` `{"kind":"archive","source":"…"}` | Optional [1943 recording](VOICE.md). Only the bundled Einstein persona offers `archive.source` in `GET /x/voice`. Pass that exact value to confirm the download. No custom URLs or uploads. |
| `POST /x/voice/<id>/forget`, `GET /x/voice/<id>/sample` | takes it away; the sample |
| `GET /api/voice/persona/<id>` | may one speak with them, and do they speak |
| `POST /api/voice/<id>/speak` `{text}` | the sound as it comes: 16 bit, one channel; `X-Audio-Sample-Rate` names the rate |
| `POST /api/voice/<id>/listen` | a WAV as the body (`audio/wav`), 60 seconds at most: `{text, secs}` |

## First start and signs of life

`GET /x/begin`, `POST /x/begin/world` `{name, framework, realms, packs}`, `/x/begin/ai` `{base_url, model, key?, session?, hold_out?, at_night?}`,
`/x/begin/persona` (the fields of a persona and `corpus: [{name, text}]`), `/x/begin/done`. A key is never given back.
`GET /x/pulse`, `GET /x/forge/status`: when and how much was talked, never what.
