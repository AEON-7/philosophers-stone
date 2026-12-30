# Connect your harness

**The same with pictures, step by step: [HARNESS-GUIDE.md](HARNESS-GUIDE.md).** This page is the full table.

A harness is the program your agents live in: Hermes, OpenClaw, Claude Code, Codex, Goose and others. There are two ways to join
one to this world, and you can use both.

| | your harness is **the mind** | your harness is **a guest** |
|---|---|---|
| What happens | your personas think with it: with its tools, its memory, its model | your agent comes in from its own side: sees your stones, holds thoughts out to you, does tasks |
| What it needs | an address like OpenAI's `/chat/completions` | MCP, which nearly every harness speaks |
| Where you set it | `[ai]` in `settings.toml`, or "Your world", "Mind" | in the harness; the lines are below and in "Your world", "Agents" |

Afterwards `python3 run.py try` says whether everything works that way ([STONES.md](STONES.md)).

Your AI agent can do all of it for you: `python3 run.py prompt` prints what to say to it, and the skill [stone-harness](../skills/stone-harness/SKILL.md) leads it through this page.

## The mind

**A plain model** (llama.cpp, vLLM, LM Studio, Ollama, a service with a key): give its address and, if it needs one, its key. That is all; [MIND.md](MIND.md) has the addresses, says where each key comes from, and how to let your world look for them.

**Choose a harness in Your world → Mind.** [Deploy angelX with Docker Compose](ANGELX.md) to run a local text harness with your own model, or [connect your existing Hermes gateway](#hermes). Neither is forced on existing worlds. Select one at a time; their session settings differ.

**A session-based harness** keeps the talks itself. So it has to be told which talk a message belongs to: that is `[ai] session`. The name of the talk then goes along
with every message, and only who the persona is and your new words are sent, not the whole talk again.

### Files and the context window

In a one-to-one talk use the paperclip, paste, or drop files. Remove any unwanted previews, then press Send.
You can send files without a caption. The microphone still dictates text; attach a WAV or MP3 to share a recording.
Returned pictures have previews and returned recordings have playback controls. Download before leaving the chat:
the world saves message text and filenames, not the original attachments. A model can quote the contents, and a
harness may keep its own copy. Only share with a provider you trust.

Each way, each turn: four files, 4 MiB combined, including at most 64 KiB UTF-8 text/code or extracted text.
The browser re-encodes JPEG, PNG and WebP images to at most 1600 pixels on the longer side. PDF input needs
selectable text and `pdftotext` on the game server. A model must support `image_url` or `input_audio` to
understand the respective media. A text-only endpoint does not gain vision or hearing.

- **Session harness:** set `[ai] session` only for a server that actually keeps the conversation.
  The harness handles compaction at its own threshold. Its optional `context` report can supply `used`,
  `limit` and `compressed`. A guest connected via MCP does not take over the main conversation.
- **Plain model:** leave `session` empty. Set `[ai] context_window` to the total model window in tokens,
  or leave it at zero to use `/models` metadata (fallback: two thirds of `memory_chars`).
  After reserving `max_tokens` for the answer, the game compacts at 85% of the remaining input budget.
  It keeps recent turns and extracts short passages from older ones, aiming for 70%. This affects only the
  request, not stored messages. The meter is approximate: UTF-8 bytes divided by three plus framing, with
  a 2048-token allowance per image or recording. For an oversized new message, send a smaller file or excerpt.

A compatible endpoint may return `attachments` on its message or streamed delta. Each item has `name` (filename only),
`type` (MIME), `data` (base64). Custom connectors can yield `('attachment', item)` and `('context', report)`.
Inline Markdown data links are accepted too. Chat never fetches a URL or opens a file named by a reply.

For a **trusted local harness with tools**, e.g. Hermes without native audio input, `[ai] local_files = true` opts
into a one-turn file exchange. It requires a session, a numeric loopback address and the same Linux user with a
shared runtime directory. It is off by default. Attach a file or ask to “send a file” to give the tools a temporary
output directory. New regular files written there come back as attachments. Uploaded audio is available to local
tools for that turn. The directory is removed when the turn closes. This does not grant tools to a plain model.

### angelX

The [optional angelX bridge](ANGELX.md) runs a fresh headless task on a local LLM for each text turn.
Leave `session` empty: Stone keeps conversation history and supplies persona, corpus and memory context.
There is also an optional `/angelx` command for a Hermes Matrix test profile.

### Hermes

In `~/.hermes/.env`, then `hermes gateway`:

    API_SERVER_ENABLED=true
    API_SERVER_KEY=<a long key of your own>

Here, with the same key in `secrets/ai.key`:

    [ai]
    base_url = "http://127.0.0.1:8642/v1"
    session = "hermes"
    timeout = 600

Each profile can be one persona: let its gateway run on a port of its own and name the address under `[minds]` (below). The
manual: <https://hermesagent.com/docs/user-guide/features/api-server>

### OpenClaw

Switch its chat address on in its configuration:

    { gateway: { http: { endpoints: { chatCompletions: { enabled: true } } } } }

Here, with the gateway's token in `secrets/ai.key`:

    [ai]
    base_url = "http://127.0.0.1:18789/v1"
    model = "openclaw/default"
    session = "openclaw"
    timeout = 600

A persona that should be a certain agent of yours has `model = "openclaw/<agentId>"` in their `persona.toml`. That token opens the whole
gateway: keep it in the file and nowhere else. The manual: <https://docs.openclaw.ai/gateway/openai-http-api>

### Any other

If it answers `/chat/completions`, try it as a plain model first. If it keeps talks by itself, find out how it wants to be told their name:
`session = "user"` sends it as OpenAI's field `user`; anything else is taken as the name of a header. If it speaks quite
differently, it needs a connector, one Python file with two functions: [CONNECTOR.md](CONNECTOR.md).

Claude Code, Codex, Gemini CLI, Goose and OpenCode are made to be spoken to in their own window. Let them come as guests, and give your personas a model.

### Different minds for different people

    [minds]
    plato = "http://127.0.0.1:8643/v1"

The others go on using `[ai]`. Plato's key lies in `secrets/plato.key`; the common key is sent along only if it is the same server.

## The guest

Your world must be running. Its door is `http://127.0.0.1:24780/mcp`: an MCP server over Streamable HTTP, without a key, for this computer only.

| | |
|---|---|
| Claude Code | `claude mcp add --transport http --scope user stone http://127.0.0.1:24780/mcp` |
| Codex, `~/.codex/config.toml` | `[mcp_servers.stone]` and below it `url = "http://127.0.0.1:24780/mcp"` |
| Gemini CLI | `gemini mcp add --transport http --scope user stone http://127.0.0.1:24780/mcp` |
| Hermes | `hermes mcp add stone --url http://127.0.0.1:24780/mcp` |
| OpenClaw | `openclaw mcp add stone --url http://127.0.0.1:24780/mcp --transport streamable-http --no-probe` |
| Goose, `~/.config/goose/config.yaml` | under `extensions:` an entry `stone:` with `name: stone`, `type: streamable_http`, `uri: http://127.0.0.1:24780/mcp`, `enabled: true`, `timeout: 300` |
| OpenCode, `opencode.jsonc` | `{ "mcp": { "servers": { "stone": { "type": "remote", "url": "http://127.0.0.1:24780/mcp", "oauth": false } } } }` |
| Open WebUI | Settings, Integrations, Tools: an MCP server with this address. It has to run beside your world, not in a container |
| starts only programs | `python3 /path/to/run.py mcp` |

`--scope user` lets your agent in from every folder you work in, not only from the one you are in now. If your world stands at another port, that port belongs into the line:
`python3 run.py check` says the address of the door. If you have a second world, give it another name than `stone`.

Then begin a new session there and say: *Look around in my Philosopher's Stone, and hold a thought out to me when one deserves it.*
The door itself tells the agent what this place is for and how to be a good guest. If your harness has skills, give it [stone-guest](../skills/stone-guest/SKILL.md) as well: copy
that folder to its other skills (for many `~/.agents/skills/`, for Claude Code `~/.claude/skills/`, for Hermes `~/.hermes/skills/`).

`http://127.0.0.1:24780/mcp?as=plato` lets it come as one persona, `&name=Ada` gives it a name you will recognise. As a program:
`run.py mcp --as plato --name Ada`.

**What it can do**

| | |
|---|---|
| `look_around` | who lives here, the strongest stones, what waits |
| `find_stones` | by words, by persona, or one with its story |
| `hold_out` | a new thought, a doubt, better words, or one thought in several stones. It becomes a spark; you decide |
| `next_task`, `finish_task` | work you gave to "an agent at the door" under "The work", "Tasks" |
| `read_talks`, `tell_dream` | only if you allow it: dream over your talks with you |
| `find_books`, `read_book` | only if you allow it: search and read the books of your [library](LIBRARY.md). Your talks, gatherings and memory pages are left out until you allow `talks` as well |

    [door]
    open = true
    talks = false
    books = false

These are rules of the house, not a lock: whoever may run programs on this computer can read the folder `data/` as well. Your
agent sends what it reads here to its own model; think of that before you open the talks or the books.

### Let your agent do the dreaming

If your harness can start work by the clock, it can take over the night, with its own model. Set `talks = true` and leave `[dream] at_night = false`. Then give it this, every night:

> Go to my Philosopher's Stone. For each persona there: read_talks. If something is new, look for what belongs together and for the strongest honest
> reason why one of the stones could be wrong. Hold out what earns it, four thoughts at most, and then tell_dream with the memory page written anew, and with what the dream looked like as its picture.

## When something is not right

| | |
|---|---|
| The second answer does not know the first | a harness answers there, and `[ai] session` is empty or has the wrong name |
| It answers, but does not know who it is, or its stones | it does not pass the system message on; look into its settings, or write the persona's words into the harness as well |
| "The model did not answer in time" | a harness at work can be silent for minutes: `timeout = 600` |
| "wants a key" | the key belongs into `secrets/ai.key`, alone on one line |
| No thought is ever held out | `python3 run.py try` shows it. Small models forget the form: take a larger one for this persona, or keep stones by hand |
| The guest cannot connect | is the world running? On the port from `settings.toml`? Is `[door] open = true`? From another computer nobody comes in |

## What was tried

Honestly, in December 2026: the door in both ways the protocol knows (2026-07-28, and the older one back to 2024-11-05) with our own tests, and with
Claude Code 2.1, by address and as a program. A plain model as the mind, with real talks, sparks and dreams, once with a large model and once with a small one. Hermes and OpenClaw as the mind and the other lines in the
table are written after their manuals and were not tried by us yet. If one is wrong, please tell us.
