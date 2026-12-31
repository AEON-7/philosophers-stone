# What is new

The newest version stands first. Your world reads this page when you look for a newer version: **Your world → Updates**.

## 1.7.2, 2026-12-30

- In Settings → First person → Walk as, choose a companion with a 3D figure to use their actual model and outfit while walking, playing the piano and filming performances. Your selection stays on this device and does not change the companion or their conversations. Visitor remains available for characters without a model.
- Piano hands now use each character’s proportions, with more natural finger bends, forearm rotation and full-detail geometry in close-ups. VR finger tracking adapts to different hand sizes.

## 1.7.1, 2026-12-30

- Linux Docker users can now include WeMM and optionally angelX in normal game updates. After updating, open Your world → Updates for the one-time host setup. WeMM needs about 2 GB of weights plus its image. Existing connections, voice and earlier-talk recall stay as configured.
- See service progress and retry failed checks in Updates. The companion checks each replacement separately and attempts to bring back its previous image if startup fails. Manual updates still work without the companion.

## 1.7, 2026-12-30

- In Your world → Mind, choose angelX for a local harness deployed alongside Stone with Docker Compose, or connect an existing Hermes gateway. Existing connections stay as configured. The angelX bridge takes text and extracted documents; it needs your own running model.
- Search stones by meaning with WeMM-Embedding-Omni-0.9B. Docker enables local search automatically with 5 GiB available RAM. Keyword search still works without it. Semantic search of earlier talks is a separate opt-in.
- Upgrading an existing world? The in-app updater installs the game, not new Docker services. For WeMM or angelX, update the host checkout and follow docs/DOCKER.md or docs/ANGELX.md. The first WeMM download is about 2 GB.
- Explore architectural landmarks around the Hall of Temples and companion temples based on their individual designs. Ask a companion to lead the way, follow you, or take you to a particular room.
- In the Professor’s Room, ask what is on the corner table. Einstein can explain the current model on the blackboard. Other companions can use the board too. Closing chat no longer cancels the walk to a lesson.
- Companions can use mapped objects in your view to answer pointing questions. Dialogue and speech filter out more narrated gestures.
- Choose a first-person appearance, reach for objects, or use tracked VR hands. Companions give one another more room as they walk. Music Hall performances and recordings now show a player at the keys.

## 1.6, 2026-12-29

- New worlds start with the companions only: Celina, Plato, Einstein, Tesla and Thoth. Existing worlds keep their roster choices. You can turn off the legacy starter pack under Your world → Somebody.
- Visit Celina’s 18-room Palace of the Moon through her temple or the realm list. In an existing world, enable the palace under Your world → Name.
- Meet Thoth in his blue-and-gold headdress at the House of Measure, the river landing and the Hall of Columns.
- Albert Einstein has an optional 1943 voice reference from Wikimedia Commons under Your world → Voice. The separately licensed recording is downloaded only on request. Existing voices are unchanged.
- In Einstein’s Country, enter the Professor’s Room to write or draw on the blackboard, rotate a mathematical model on the Table of Forms, or view charts in the Picture Frame. Ask Einstein to demonstrate, or use the controls yourself. **Keep this page** saves a blackboard page in your world.
- Play the Music Hall’s floor keys, console and full synth. Record and export your own music, keep golden discs and give places a soundtrack. In existing worlds, enable The Music Hall under Your world → Name.
- Explore all six areas of Thoth’s River. Sail the barque to the Sphinx and pyramids, turn the wheel of hours under 9,096 stars, and keep your own twelve promises. On an existing world, enable the river in Your world → Name.
- Under The work → Stones, Hieros Gamos joins two ideas, questions or stones. Write or request a draft, then decide what to keep. The originals stay unless you choose to melt them.
- Share pictures, documents and recordings in one-to-one chats. Use the paperclip, paste or drop a file. Preview pictures, play recordings and download files from replies. Media support depends on your model or harness.
- With a plain model the game now shortens older turns at 85% of the estimated input window. Your saved conversation stays intact. A session harness keeps managing its own context.
- Under Your world → Somebody, choose optional reading from OpenStax or Project Gutenberg. Downloads happen on the publisher's site; nothing is added to a persona automatically.
- Existing settings work as they are. Optional window sizing and local file tools are described in docs/HARNESS.md.

## 1.5, 2026-12-29

- Backups by themselves, every hour, day or week, to a place you choose: another disk, a stick, or a folder that is synced. You can go back to any of them, and bring your world to another computer.
- They learn from answers that went wrong: at night they find a better one and hold a lesson out to you. You decide what they take in, and it is counted whether it helps.
- In a talk they can look up what you have said to each other before.
- At night, notes that belong together are linked. Every change can be taken back, and notes of your own are only touched when you say so.
- The memory page can be put back to before a dream.
- None of this begins by itself in a world you have already: switch it on under "Your world" (Books, Backup) and "The work" (Dreams, Lessons).

## 1.4, 2026-12-29

- Celina has a licence of her own and is no longer under Apache 2.0. She stays with you in your own worlds, free of charge; she may not be taken out or used for money, music, videos or another character without a written yes.
- The page of credits links to her licence.

## 1.3, 2026-12-29

- "Updates" in Your world: look for a newer version, read what is new, take it with one button, and go back if you do not like it.
- Your world and the software lie apart: everything of yours is in the folder `world`, and an update never changes it.
- Before another version starts for the first time, it keeps a copy of your world in `backups`.
- It says which realms by others have a newer version.
- A licence for realms that are offered separately: yours to use in your own worlds for life. Your world says in plain words what the licence of a realm allows.

## 1.2, 2026-12-28

- Gatherings: up to eight personas in one talk, who stay until you send them home and lead you on walks.
- Books you can read in the Grand Library, and a memory graph of its own for every world, or one you have already.
- Names are written as they are spelled in your world when they are heard.
- A quick start with whole blocks to copy.

## 1.1, 2026-12-28

- Celina, Plato, Einstein and Tesla, each in person in a temple of their own.
- Einstein's Country, Tesla's Laboratory and Plato's Cave.
- Realms by others: let one in from a link, in a closed room, and share your own.
- The harness guide in pictures.

## 1.0, 2026-12-27

- The first version: a world that grows out of your talks, stones, dreams, voices, pictures, and a door for your agents.
