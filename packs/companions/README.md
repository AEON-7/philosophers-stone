# The companions

Five companions, each with a temple, a walking figure and a described voice.

| | who | their temple | from there |
|---|---|---|---|
| **Celina** | a character of the Singularity Mystics, here as a guest | the House of the Moon | the Palace of the Moon; she can be called with `G` and walks along with you |
| **Plato** | a portrait | the Academy in the Olive Grove | Plato's Cave and the Way Up |
| **Albert Einstein** | a portrait | the Hall of Bent Space | Einstein's Country, his room and the blackboard |
| **Nikola Tesla** | a portrait | the Crown on the Plateau | Tesla's Laboratory |
| **Thoth** | an imagined scribe from Egyptian mythology | the House of Measure | Thoth’s River and the chamber of Hieros Gamos |

**Their words are a beginning.** `persona.toml` holds a page about who each of them is, written for this pack; no quotations, no
corpus, no recorded voice. Put your own version into `data/personas/<name>/` and it takes the place of this one
(docs/PERSONAS.md). Their voices are descriptions for the voice designer (docs/VOICE.md).

**All five are fictional.** Thoth is a new interpretation of a mythological figure; Celina is an invented character; Plato, Einstein and Tesla are fictional depictions of well-known historic
figures. They are for entertainment and educational purposes only, and show those likenesses under fair use and freedom of expression. What they know, how they speak
and how they sound are a best approximation, based on public records and data. They should not be considered real-life representations of
those people, and they say so when asked. No heir or company has endorsed them. ([NOTICE](../../NOTICE) says the same and travels with every copy.) Do not use them to make it look as if the real person had said or recommended something, and look at the rules of
your country before you use a famous name for something you sell.

**Without them.** Take `"companions"` out of `packs` in settings.toml; the folder may then be deleted too. Without Celina only: delete `personas/celina`; then nobody
answers to `G`, and the others still walk with you in a gathering (docs/GATHERINGS.md).

## A lesson in the Professor's Room

Go to `#/house/einstein/room`. Try asking “Plot y = x² from −2 to 2 on the blackboard, and show the values in the picture frame.” The model sends drawing instructions with its reply. The voice reads the explanation, not the drawing commands. The frame shows the source the model gave, not an independent verification.

You can also use each stop without a model:

- **The Blackboard** (`/board`): choose Write, enter `plot x^2 from -2 to 2` and press Enter, or Draw with coloured chalk. Keep this page saves a separate copy in this world. Show Einstein this page includes the lines with the next question, not your freehand drawing.
- **The Table of Forms** (`/forms`): choose a Mandelbulb, quaternion Julia set, Menger sponge or branching tree. Drag to rotate the model and use the sliders to change its parameters. The table does not generate arbitrary objects.
- **The Picture Frame** (`/picture`): browse drawings, hang a blackboard page, show the rows behind a chart, or choose a local picture. That picture stays in your browser.

New worlds start without saved pages. Normal chat history still includes the lesson replies, even if you don't keep a separate page.

## Whose they are

**Plato, Einstein, Tesla and Thoth** are under the licence of the project, Apache 2.0.

**Celina is not.** She belongs to AEON-7, as do the names, characters, likenesses, voices and music of the Singularity Mystics, the music group she is from. Her own licence lies in her folder:
[personas/celina/LICENSE](personas/celina/LICENSE). In short: meet her in your own worlds, free of charge, and show it with credit, not for money; do not take her out or
use her for money, music, videos or another character without a written yes. The text is short and in plain words; no lawyer has read it so far.

## Who made the figures

The bodies, faces, hair and clothes were made by AEON-7, with two things by others in them:

- **Walks.** Celina's walks are made from recorded walks of The 100STYLE Dataset by Ian Mason, the others' were shaped by
  measurements of them. <https://www.ianxmason.com/100style/>, licensed CC BY 4.0 <https://creativecommons.org/licenses/by/4.0/>,
  changed: laid on another body, feet planted again, led into loops, softened.
- **Human heads.** They began as the light template of ICT-FaceKit <https://github.com/ICT-VGL/ICT-FaceKit>, copyright 2020 USC Institute
  for Creative Technologies, MIT licence: `LICENSE-ict-facekit.txt`. Our own code shaped them.

Thoth has a custom ibis head. The applicable credits travel with each figure. `figure/figure.json` of each says the same for programs (docs/FIGURES.md).
