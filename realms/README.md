# The shared list of realms

Every world can show this list: **Your world → Realms → Shared by others**. A realm on it stays where it is, in the repository of whoever made it, under
their name and their licence. The list only says where, and which version was looked at.

`still-pond` in this folder is the realm to learn from. How a realm is made: [docs/REALMS.md](../docs/REALMS.md).

## Submit yours, in four steps

**1. Finish it.** Give it a label with maker, licence, version and picture, and look at it once more:

    python3 run.py realm data/realms/my-realm

**2. Put it on GitHub,** in a public repository of your own, with its LICENSE. Which one? The [Realm Licence](REALM-LICENCE.md) if people should use it in their own worlds for life but not
pass it on; an open one, such as Apache-2.0 or CC BY 4.0, if it is a gift to everybody: [docs/REALMS.md](../docs/REALMS.md#its-licence).

**3. Try it as others will see it.** In your own world: Your world → Realms, paste the link, let it in, walk through it. It now stands in the closed
room for realms by others. What does not work there will not work for anybody else.

**4. Submit it.** [Open an issue with the form "Submit a realm"](https://github.com/AEON-7/philosophers-stone/issues/new?template=realm.yml), or a pull
request that adds its line to [list.json](list.json). This prints the line, with the link of your version:

    python3 run.py realm data/realms/my-realm https://github.com/you/my-realm/tree/<the 40 letters of the commit>

A new version is submitted the same way. Until then the list keeps pointing at the one that was looked at.

## What is taken

A realm is taken onto the list when

- it works in the closed room, on an ordinary computer, and one can find the way out;
- everything in it is yours or may be passed on, and `credits` says what came from whom;
- the licence allows others at least to use it. It may ask for more: your name, no changes, no use for money. It is shown before anybody lets the realm in;
- it shows no living person without their written yes, and nothing sexual, and does not make anybody small;
- it does not pretend to be something else, ask for passwords, or try to get out of its room.

AEON-7 decides what goes onto the list, and may take a realm off it again. Being on the list means that this version was looked at. It is no promise that it
is free of mistakes. And nobody needs the list: a link is enough.
