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

The first start builds the world and its separate [local search service](#semantic-search). To build only the world, use `docker compose up -d --build world`.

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

## Semantic search

Search for “melody” and a stone about a piano can turn up even if it never uses that word. Keyword matches still come first.
Docker Compose starts [Tencent WeMM-Embedding-Omni-0.9B](https://huggingface.co/tencent/WeMM-Embedding-Omni-0.9B)
on CPU by default. No NVIDIA runtime is needed. Existing installations can enable the [host update companion](UPDATES.md#docker-service-updates)
on Linux or update the checkout and run `docker compose up -d --build` manually. This needs Compose networking, not `network_mode: host`.
Plain `python3 run.py` stays keyword-only.

- With `STONE_SEMANTIC=auto` (default), the service checks available Linux and container memory before downloading weights.
  Below 5 GiB it exits cleanly. Otherwise, first use downloads a pinned revision of Tencent's model code and BF16 checkpoint
  (about 2 GB, plus the Docker image) into `wemm-models`. The service checks the weights' SHA-256 before installation.
  It is capped at two CPUs and 6 GiB of RAM, with swap disabled.
- `docker compose ps -a` shows the service state; `docker compose logs embeddings` explains a skipped start.
  Run `docker compose up -d embeddings` to check again after freeing RAM. The world does not wait for a model;
  a busy, starting or unreachable service leaves keyword search available.
- The world sends search text and eligible standing stone claims to the local sidecar. No published model port, world mount or cloud embedding API.
  The model cache persists; the world keeps up to 2,048 vectors in RAM only. Each search considers up to 512 recent non-keyword candidates,
  adding up to eight uncached texts at a time. Results improve as the cache fills. Images, video and file contents are not indexed.
- **Earlier talks are separate and off by default.** To include them, set `[dream] recall = true` in `world/settings.toml`
  and `STONE_SEMANTIC_RECALL=1` in `.env`, then rerun the start command. The local sidecar can then receive the query and excerpts from
  that persona's other talks. Leave this off if your harness already handles memory. See [Learning](LEARNING.md#earlier-talks).

For keyword-only search, put `STONE_SEMANTIC=0` in `.env` beside `compose.yaml` and rerun `docker compose up -d`.
Remove that line to restore automatic mode. This keeps your world and downloaded weights.

**For integrations:** the internal `POST /v1/embeddings` endpoint accepts `model: wemm-embedding-omni-0.9b`
and `input` as text, a batch of up to 32 texts, or a single object with optional `text` (up to 512 characters)
and exactly one of these fields:
- `pcm16`: base64 mono 16 kHz signed little-endian PCM, 0.1–10 seconds, no file header.
- `image`: base64 JPEG or PNG, 32–768 pixels per side.
- `frames`: 2, 4, 6 or 8 base64 JPEG or PNG frames sampled from a video, all the same size, 32–256 pixels per side.

The total JSON request must fit in 512 KiB. The service returns normalized 1,024-dimensional vectors.
It does not fetch media URLs or open paths supplied by clients. Media can take much longer than text on CPU.
The world does not automatically send chat attachments or recordings.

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
