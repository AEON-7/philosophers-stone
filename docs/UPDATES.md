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

## Docker service updates

Optional for the standard **Linux** Compose installation (local Docker, Python 3.11+, systemd user session).
The game itself never needs Docker access. First update the game as usual. Then, **once**, on the Docker host,
in the original trusted public Git checkout beside `compose.yaml`, with the world running:

    git pull --ff-only && python3 -I tools/stone_services.py install

Use your normal account with Docker access, not sudo. This starts a user service and enables it on login.
It also checks the current installation. [WeMM](DOCKER.md#semantic-search) needs about 2 GB of weights plus the image.
Auto mode skips a build below 5 GiB available RAM. Set `STONE_SEMANTIC=0` in `.env` to skip WeMM.
Existing stopped services are not started. Changing a running world's environment still requires a Compose restart.

**Also want angelX?** In the host `.env` file, set `ANGEL_LOCAL_MODEL` to your model's exact ID and
`ANGEL_LOCAL_URL` to its Docker-reachable `/v1` endpoint ([example and licence](ANGELX.md)). No keys.
Add `--angelx` to the install command, or rerun `python3 -I tools/stone_services.py install --angelx` later.
Once ready, choose **Your world → Mind → angelX → Try it**. Installing the service does not switch you away from Hermes
or another model. Voice, memory settings and past talks are not part of this operation.

From then on use **Your world → Updates**. When a fetched version has started successfully, the companion independently
checks its commit against public `main`, verifies just the required build files against the GitHub tree and caches them
outside the game in `.stone-services/`. It uses the installed host Compose templates, not files or commands from `app/`.
It builds changed images one at a time, leaves the world running and checks container health (and the model listing for angelX).
On failure it attempts to restore that service's previous image, or remove a failed first install. This does not undo the
game update or revert `.env`, model caches or data. **Go back** reuses previously verified inputs; the base uses your
host checkout. If an uncached version is no longer current, update to the latest version or use manual Compose.

- **Trouble?** In Updates choose **Check services again** after correcting the problem. For an interrupted switch,
  the first check attempts recovery. See `systemctl --user status stone-services` and `docker compose logs embeddings`.
  For angelX use `docker compose -f compose.yaml -f compose.angelx.yaml logs angelx`. A stopped service needs a manual start.
- **No systemd?** Run `python3 -I tools/stone_services.py watch` in a regular Linux terminal (same optional flag).
  Stop with Ctrl+C. To disable the installed service use `systemctl --user disable --now stone-services`. Running containers stay up.
- **Custom overrides, host networking, non-Linux systems or no companion?** Use the manual instructions below.
  Host template, Docker runtime and companion changes also need a manual host update. Never mount the Docker socket into the game.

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
