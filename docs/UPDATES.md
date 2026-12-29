# Updates

A newer version is taken with one button, and nothing of your world changes with it: **Your world → Updates → Look for something newer**.

## Two things that lie apart

| | where | what happens to it |
|---|---|---|
| **Your world** | the folder `world`: `settings.toml`, `data/`, `secrets/` | an update never changes it. It holds your talks, stones, personas, notes, pictures, and the realms you built or let in |
| **The software** | the project's folder or the container, and `app/` for newer versions that were fetched | replaced as a whole. The realms and people that come along belong to it. `app/` may be deleted at any time |

So your world can move: copy the folder `world` to another computer, put it beside a fresh copy of the project, start it. It is the same folder with Docker and without.

*You began before version 1.3, without Docker?* Then `settings.toml`, `data` and `secrets` lie directly in the project's folder, and they go on working there. If you like to have
them apart, stop the world and move the three into a new folder `world` beside `run.py`.

## With the button

1. **Look.** It asks github.com for the newest version, only when you press the button. Nothing about your world goes along. You read what is new and how much there is to fetch:
   only files that have changed.
2. **Update.** Every file is checked. Then the new version has to start once in an empty world, before it may have yours. It waits until nobody speaks or dreams, begins, and the page
   loads again.
3. **If something is wrong,** the version you had goes on. A version that did not come up once is not started again by itself.
4. **Go back.** The version before stays here, under "Updates".

Before another version starts for the first time, it puts a copy of your world into `world/backups/`: the settings and everything in `data/` except pictures and films, without your
keys. The newest three stay. You can go back to one under **Your world → Backup**, where you also choose how often a backup is made by itself, and where to: [BACKUP.md](BACKUP.md).

## By hand

In the folder with `run.py`. It does the same, and brings the newest `docs/` and `skills/` along:

    git pull
    docker compose up -d --build        # with Docker
    python3 run.py                      # without

What came along and what was fetched do not get in each other's way: whichever is newer runs.

**With Docker** the button needs the line `./app:/app` in `compose.yaml`. Without it the container cannot be changed from the inside at all, and the page shows you the two lines above
instead. Rebuild it now and then in any case: that also renews the Python inside.

**The voices** are a program of their own: `docker compose --profile voice up -d --build`.

## Realms by others

A realm you let in stays at the version you looked at. "Look for something newer" also asks whether its maker has changed it since. You see the newer one as you saw the first, and decide.

## For agents

- `python3 run.py check` says in the first line which version runs and where the world lies.
- Update only when the person asks for it. By hand is your way; the button is theirs.
- `POST /x/updates/look`, `/take`, `/back` and `/realms` are in [API.md](API.md).

## For whoever publishes a version

The newest entry in `CHANGES.md` is the version: `## 1.4, 2027-01-12`, then lines that begin with "- ". What stands on the branch `main` is what everybody is offered. A copy of
this project with a repository of its own writes it into `SOURCE` in `server/update.py`.
