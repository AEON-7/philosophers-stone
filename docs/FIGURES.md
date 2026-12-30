# Figures

A persona can be more than a statue: a 3D figure that stands, walks, looks at you and moves its lips when it speaks. This is optional in every way. A world without any figure
is complete, nobody has to make one, and nobody has to share one.

Five come with this world, in the pack `companions`: Celina, Plato, Albert Einstein, Nikola Tesla and Thoth ([packs/companions](../packs/companions/README.md)).

## Go somewhere together

Open a conversation with a figure. **Follow me** (F) asks them to come along; **Lead the way** (L) starts a guided walk. Use the buttons while typing, or the keys when focus is outside the text box.

Try asking Einstein “Take me to your office” or Thoth “Take me to the pyramids.” On foot, a direct request for a known destination or a local activity such as “Play the violin” asks the companion to lead. Name the guide in group chat. **Esc** pauses the walk; press it again to end it. **Go back** returns you to where you started. If a companion suggests a trip, you can decline it. **Go there** is a separate preference for automatically accepting offers.

In the professor’s office, math questions cue Einstein to approach the board. A fresh page starts when there is work to show. Say “words only” to skip the board. Any speaker can write or draw here, including a guest in group chat. Speakers without a body use the chalk directly. Only **Show Einstein this page** includes a page with your next question to him.

## First person
Open **Tab → Settings → First person → Walk as**. Choose Visitor, a persona’s outfit colors, or Hide body. The first-person figure is a shared gloved walker, not a copy of the resident. The selection stays in this browser. Look down to see your outfit. Clicking a person or object reaches toward it within arm’s length. Ground and travel clicks still navigate. Still quality and reduced motion disable automatic reaches.

On a WebXR headset, use HTTPS or localhost and choose **Enter VR** in the same panel. Allow hand tracking when prompted. Tracked fingers take priority over automatic reaches. Pinch or use controller select to interact; aim at the floor to walk. Use the headset’s system menu to end VR. This mode renders the 3D world directly, without the desktop post-processing or floating HTML panels.

**What [name] knows** shows the location and action instructions sent with the latest message. Stone builds these from the current room, nearby objects and available abilities. It sends them to your configured model or harness, not to the saved Stone transcript. No camera image is required.

## Use one of them for somebody of your own

Plato, Einstein, Tesla and Thoth may be used that way. **Celina may not:** she belongs to AEON-7 and has [a licence of her own](../packs/companions/personas/celina/LICENSE).

Copy the folder `figure` beside your persona, and write the new name into it:

    cp -r packs/companions/personas/plato/figure data/personas/linus/figure
    # in data/personas/linus/figure/figure.json:  "persona": "linus"

They stand in their temple when you reload the page. The licence of these three (Apache 2.0) allows it, also changed, and also for something you sell. Two credits travel with
them; they stand in `figure.json` and on the page `/credits`. The faces of Plato, Einstein and Tesla are portraits: do not give them to somebody else as if they were theirs.

## What a figure is

    data/personas/<id>/figure/figure.json      the label: who made it, its licence, what it may be used for, and its list of files
    data/personas/<id>/figure/figure.glb       the body with a skeleton of about a hundred joints and some sixty shapes of the face
    data/personas/<id>/figure/motion.glb       standing, walking, greeting
    data/personas/<id>/figure/<outfit>.glb     what they wear, near and far
    data/personas/<id>/figure/...              the hair, and small tables for the feet, the hands and the folds

The label says, and the page `/credits` shows it: `maker`, `licence`, `may_be_changed`, `may_be_sold`, `likeness` (whose face it is, or "nobody"), `may` (optional: one sentence of your own instead of the two), and `credits`, which travel with the
figure wherever it goes. `files` gives the size and the SHA-256 of each file; the server hands out only what is listed there.

If one of the files is missing, or the computer is too slow, the statue stands there instead.

## Make one

Honestly: the five were made by hand and by programs that are not part of this edition, and the file format is the one of our own figures, not a standard one. A figure in
the VRM format, or from a character maker, does not fit in here yet. A way in for those is on the list. If you want to try, the reader is `web/js/figure/`.

## Share one

A figure is a folder, so it can be shared like a realm, by a link. A list for figures does not exist yet. Whoever shares one: the label complete, the credits in it, and for the
likeness of a living person their written yes.
