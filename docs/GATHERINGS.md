# Gatherings: several of them in one talk

Up to eight personas can sit in one talk with you. They know who is there, answer each other, hand each other the word, and stay with you until you send them home.
Those who have a figure come in person and stand around you; the others take part by voice, or in writing.

![Three of them in one talk](pictures/gathering.webp)

## Calling them

| | |
|---|---|
| In a talk with one | the button **Invite**, or in words: "Tesla, join us", "Invite Plato" |
| Several at once | the bell, "A gathering of minds"; or "Let's hold a gathering" |
| At somebody's place | "Can we meet Einstein in his office?" takes you there together, and the talk goes on there |

## In the talk

- **Speak to all of them, or to one by name.** Whoever is named answers. Otherwise one or two do, and the others keep still unless they have something to add.
- **Let them talk:** they go on among themselves, for eight turns, or two for each of them when there are more than four. You can break in at any time; "Pause" lets them finish the sentence.
- **Work on something:** they work on what you give them, for twelve turns or a few more, and one of them writes down what came out of it.
- **Write it down:** what you have found, what is open, what comes next. You can copy it or save it as a file.
- **Stop** stops everybody at once, the model too.
- **Send Tesla home**, or "Thank you, you can all go home". Until then they stay, also when you close the page of the talk.

## Walking together

![Celina goes ahead along the water, Tesla walks beside her](pictures/gathering-walk.webp)

"Celina, lead the way", "Tesla, show us around", or the button **Lead the way**: one of them goes ahead, and the others walk along. "Take us to Plato's cave" brings all of you there.
"Stop here" ends it. They know only the places that are open in your world, and somebody without a figure cannot lead.

## With your model

- **One small model at home is enough.** At any moment one persona thinks and nobody else. The next one begins to think while the last one is still being heard, so with a voice you wait less.
- Each of them is asked with their own words, corpus and stones, and is told who is there and what was said. `[ai] memory_chars` holds here as well, so a model that can
  follow a talk of two can follow this one; of a long gathering it sees the last part.
- **With a harness that remembers** (`[ai] session`), each persona has a session of its own for each gathering, called `circle-<persona>-<number>`.
- No voice, no figures, no harness: it works with each of these missing.

## What is kept

A gathering is one file, `data/circles/<id>.json`; the last forty are kept, and you can forget one at any time. Each becomes a note in your [memory graph](LIBRARY.md), and stands as a book in the Grand Library, on a shelf of its
own; that note stays when the gathering is no longer among the last forty.
Stones are held out in talks between two, not in gatherings, and the nightly dreams do not read them yet.

## What is known

- It was tried with a stand-in model, not yet with a real one. How well they hand each other the word depends on yours.
- On a walk two of them can come to stand rather close, about 0.4 m apart.
- If you order a walk while somebody is still speaking, the first steps can go in the wrong direction.
