# With Docker

The whole way, from nothing to the first evening. Then open http://127.0.0.1:24780:

```bash
git clone --depth 1 https://github.com/AEON-7/philosophers-stone
cd philosophers-stone
docker compose up -d --build
```

No Docker yet? The [README](../README.md#quick-start) has a block for a fresh Ubuntu, and the links for Mac, Windows and other Linux. Afterwards, always in the folder `philosophers-stone`:

    docker compose up -d            # start again
    docker compose run --rm world check       # what is still missing, in plain words
    docker compose run --rm world try         # does every part work with your model?
    docker compose logs             # what the server says
    docker compose down             # stop; everything is kept
    git pull                        # a newer version of the project; then:
    docker compose up -d --build

Or with one button in your world: [UPDATES.md](UPDATES.md). Newer versions are then put into `app/`, beside `world/`.

"Permission denied" from Docker on Linux? Put `sudo` before `docker`, or [let your account use it](https://docs.docker.com/engine/install/linux-postinstall/).

The first start builds the image. It downloads Python's own image once and nothing else.

**What your world keeps** stands beside `compose.yaml` in `world/`: `settings.toml`, `data/` and `secrets/`, plain files that belong
to you. Copy that folder to back it up. To take a world you began with `python3 run.py` along, copy those three into `world/`.

**Your memory graph:** the new one is `world/data/vault`. A folder you have already, for example an Obsidian vault, comes in through one line of `compose.yaml`:
[LIBRARY.md](LIBRARY.md).

**Another port:** write `STONE_PORT=8080` into a file `.env` beside `compose.yaml`. The port in `settings.toml` does not count here.

**Backups** go into `world/backups`, or into another folder that you let in with one line: [BACKUP.md](BACKUP.md).

**The clock** in a container is UTC. If they dream at night, write `TZ=Europe/Berlin`, or where you live, into the same file.

**Agents** come in through the same door as without Docker, `http://127.0.0.1:24780/mcp`: [HARNESS.md](HARNESS.md). For a harness that only starts programs:
`docker compose exec -T world python3 docker/start.py mcp`.

**Only this computer.** There is no sign-in yet, so `compose.yaml` opens the port on 127.0.0.1 alone. Do not take the `127.0.0.1:`
away: whoever can reach the port could read your talks. The program runs without any rights and can write only into `world/`.

**With voices:** `docker compose --profile voice up -d` starts the voice stack as well. It needs an NVIDIA card: [VOICE.md](VOICE.md). To stop both,
`docker compose --profile voice down`.

## The AI

"Look for it" sees your computer from inside the container, and any network you name, such as `192.168.x.0/24`; which one is yours it cannot recognise from there.
In a terminal: `docker compose exec -T world python3 docker/start.py find`.

- **Somewhere else** (a service, another computer): give its address as always.
- **On this computer:** write `http://127.0.0.1:<port>/v1` as always. Inside the container that would be the container itself, so
  the server goes to your computer instead.
  - Mac and Windows with Docker Desktop: made for this, but not tried by us yet.
  - Linux: a program that listens on 127.0.0.1 alone cannot be reached from a container (ComfyUI, for example, unless it was started with `--listen`). Either let it listen on Docker's
    address too (`ip address show docker0` names it; a firewall may have to allow it), or give the world your computer's own network with a
    file `compose.override.yaml`:

        services:
          world:
            network_mode: host
            environment: { STONE_CONTAINER: "0" }
            ports: !reset []
            extra_hosts: !reset []

    The server then listens on 127.0.0.1 of your computer, exactly as without Docker. Keep the `"0"`.
