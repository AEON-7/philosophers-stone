# Figures

A persona can be more than a statue: a 3D figure that stands, walks, looks at you and moves its lips when it speaks. This is optional in every way. A world without any figure
is complete, nobody has to make one, and nobody has to share one.

Five come with this world, in the pack `companions`: Celina, Plato, Albert Einstein, Nikola Tesla and Thoth ([packs/companions](../packs/companions/README.md)).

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
