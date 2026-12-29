# Backups, and going back

Your talks, stones and memories exist once. A backup is your whole world in one file, made by itself, in a place you choose; and you can go back to any of them:
**Your world → Backup**. The first start asks about it, too.

    [backup]
    every = "day"        # "hour", "day" or "week", when something has changed; "" is never by itself
    place = ""           # the folder; "" is the folder backups beside your data
    keep = 14            # how many of those made by themselves stay
    pictures = false     # true: pictures and films go along

## Where to

| | helps when |
|---|---|
| **Beside your world**, `world/backups` | something was lost or spoiled by mistake |
| **A folder of your choice**: another disk, a stick, a folder that Nextcloud, Dropbox, Syncthing or another program keeps in step | also when the disk breaks or the computer is gone |

The page offers the disks and synced folders it finds; any other path will do. If only the last part of it is missing, it is made. A small page, `About these backups.txt`, is laid into it. By that page your
world knows the folder again: when the disk is not there, nothing is written into the empty place where it should be. It is tried again until the disk is back, and after two days without
a backup you are told so in the hall.

Several worlds may use one folder. Each takes away only its own old backups, and never a file that it did not make. A copy of your folder `world` counts as a world of its own, so
it does not take away the backups of the first. Only in a container it cannot see that it was copied: give the copy another folder for its backups.

## What is in it

One file for each, `2026-05-14 03.10.22, The Quiet Harbour.zip`, which any program can open: `settings.toml` and everything in `data/`. Pictures and films only when you want them.

- **Your keys are never in it.** After moving to another computer, enter them again.
- **It is not encrypted.** Whoever can open the folder can read your talks. Before you choose a folder that goes to a service on the internet, think of that; or let the disk or the
  service encrypt it.
- Each is read through once after it was made. One that cannot be read does not count, and you are told.
- Those you make yourself with "Make one now" are never taken away.

An hour, a day and a week go by the clock of the computer. If the world was asleep at that time, the backup is made when it wakes; when nothing has changed, none is made.

## Going back

Choose one, press "Go back to it", and press again. It is unpacked and looked through first. Then your world, as it is now, is kept as a backup, too, so you can change your mind. The world waits until nobody
speaks or dreams, begins again, and the page loads anew. That takes a few seconds.

- Talks, stones, sparks, lessons, notes, memories, personas and realms are then what they were on that day.
- Your settings and your keys stay as they are now. So do your pictures; those from the backup are laid beside them.
- What is still said after that backup of now was made is kept in one more. Nothing is lost by going back.
- If the computer goes off in the middle of it, the next start finishes it. If a step cannot be done, for example because a file is held by another program, everything is put back as it was, and you are told why.
- Links and hidden files in `data/` are in no backup. They stay, or are laid into a folder `data/.aside-…`, and you are told.

To take back less than everything:

| | |
|---|---|
| what a night has linked in the memory graph, all of it or one change | **Your world → Books → What was done**: [LIBRARY.md](LIBRARY.md) |
| the memory page that a dream wrote | **The work → Dreams**, under that dream |
| a lesson | **The work → Lessons**: [LEARNING.md](LEARNING.md) |
| a version of the software | **Your world → Updates**: [UPDATES.md](UPDATES.md) |

## To another computer

Start a new world there. At the step "Backup" choose the folder with your backups, press "Look there for backups", and then "Bring this world in". Its settings come along as well; its keys you
enter again. Let only one of the two go on: they do not know of each other.

## By hand

A backup is a plain zip. Stop the world, lay `settings.toml` and `data/` from it into the folder `world`, and start.

## With Docker

The container sees only `world/`. For another folder, take the `#` away from the line in `compose.yaml` and name yours, then `docker compose up -d`:

      - /media/me/Disk/Stone backups:/backups

Under **Your world → Backup** the folder is then `/backups`. It has to belong to you, like the folder `world`. If the disk is not there when Docker starts, Docker makes an empty folder in its place; your world sees that its page is
missing and writes nothing.

## For agents

- `python3 run.py check` has a line `backup`: how often, where to, and when the last one was made. It says `WRONG` when it does not work. While a world
  is on the way back, `check` opens nothing and says so; start the world, and it goes on by itself.
- Ask where the backups should go; do not choose a service on the internet for the person.
- `GET /x/backup`, `POST /x/backup`, `/x/backup/now` and `/x/backup/back` are in [API.md](API.md). Go back only when the person has asked for it and has named the day.
