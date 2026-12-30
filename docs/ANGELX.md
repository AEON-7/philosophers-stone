# Deploy angelX with Philosopher’s Stone

This optional bridge connects [Philosopher’s Stone by Aeon Forge](https://github.com/AEON-7/philosophers-stone)
to [angelX v0.2.11](https://github.com/newjordan/angelX/releases/tag/v0.2.11).
It runs one short text task per turn on your existing local model. It does not replace your Matrix accounts,
install a second model or import another harness's history. The normal Compose command does not install it.

## Local or cloud model?

The harness runs in a local container. [Upstream angelX](https://github.com/newjordan/angelX/blob/v0.2.11/docs/MODELS.md)
also supports cloud drivers such as OpenAI API, Anthropic and OpenRouter. **This bridge selects the local driver** and does not
pass provider keys through. For a cloud model, choose the service directly in **Your world → Mind** (bypasses angelX),
or use a trusted local OpenAI-compatible gateway that manages its own upstream credentials and supports model listing,
streaming and tools. The latter route still sends prompts and relevant memory to the cloud and may incur charges.
Never put a provider secret in the bridge URL, model name or Compose file.

## Set up the local harness

1. In `.env` beside `compose.yaml`, set `ANGEL_LOCAL_URL=http://host.docker.internal:8080/v1`
   and `ANGEL_LOCAL_MODEL=your-exact-model-id`. Substitute the address reachable from Docker and an ID
   listed by its `GET /v1/models`. This pilot expects a trusted, keyless, OpenAI-compatible model with
   streaming chat and tool support. Do not put keys in the URL. Review the
   [upstream licence](https://github.com/newjordan/angelX/blob/v0.2.11/LICENSE) before building.
   Run `docker compose -f compose.yaml -f compose.angelx.yaml up -d --build` to start the world, the local harness and [automatic WeMM search](DOCKER.md#semantic-search).
2. Open **Your world → Mind**, choose **angelX** under Agent harnesses, leave the model on **Auto** and press **Try it**.
   This selects the running service; the browser does not install Docker or download an LLM. If changing an existing setup, back up its settings first.
   Start a new conversation and ask the persona to recall a made-up word from the preceding turn.

For manual setup instead of the second step, edit the existing `[ai]` section in `world/settings.toml`:

```toml
[ai]
connector = "openai_compatible"
base_url = "http://stone-angelx.invalid:8080/v1"
model = "auto"
key_file = ""
session = ""
local_files = false
timeout = 180
```

Use the same Compose project for both commands. Explicit `[minds]` addresses and persona model IDs still
take precedence. Do not mix a session-based Hermes setup with this stateless bridge under the same global
`session` setting. For short spoken answers, try `thinking = "none"` in `[ai]` if the model supports
`reasoning_effort`; leave it empty for the model default. To undo, restore your previous `[ai]` settings and run
`docker compose -f compose.yaml -f compose.angelx.yaml rm -sf angelx`. This leaves world data alone.

## What goes where

- Stone provides each persona's instructions, relevant corpus excerpts, stone context and conversation,
  including Stone's 85% context management. `session` must be empty. There is **no** persistent angelX
  chat session. Each task uses a new temporary home and workspace. The bridge has no world volume,
  account tokens, Docker socket or host port by default. Your model server still sees prompts;
  check its logging policy.
- The bridge advertises only angelX's `handle_read` tool, not shell, file or delegation tools.
  The process has a three-hop and 150-second budget, one active task, and no configured cloud providers.
  Extra simultaneous requests return busy. This is a single-user pilot, not a multi-tenant service.
  `GET /health` checks the listener; `GET /v1/models` also checks the configured model.
- The CLI returns one final answer. Even for streaming clients the text arrives all at once.
  Only text and extracted document text are supported. Images, audio attachments and requests to
  execute caller-supplied tools are rejected. Generation parameters such as temperature and output
  tokens are controlled by the harness/model, not forwarded by this adapter.
- Stone's [speech services](VOICE.md) remain independent. `listen_url` and `speak_url` are the `/v1`
  bases of your local ASR and TTS services. ASR turns speech into text **before** angelX; TTS uses the
  selected persona's voice **after** it. This is not a WebRTC or Matrix calling implementation.

## Optional Matrix command via Hermes

For a trusted, single-user Linux host only. Add `-f compose.angelx.host.yaml` after
`-f compose.angelx.yaml` in the start command. This additionally binds an **unauthenticated**
bridge to `127.0.0.1:24786` for local clients. Do not expose it to the LAN or proxy it publicly.

Install `integrations/hermes/stone-angelx` as a local plugin in **one test profile**, set
`STONE_ANGELX_MODEL` to the same exact model ID in that profile and optionally set
`STONE_ANGELX_ROLE` to a short, non-sensitive role description. Enable the plugin using your
Hermes plugin manager, restrict `/angelx` to the intended users, and restart only that test gateway.
Try `/angelx Explain a rainbow in one sentence` in a private Matrix chat. Hermes handles admission,
encryption, delivery and normal chat. The command sends only your question and the configured role;
it doesn't import the room, account ID, other messages, private persona files or memories. Replies
are visible to the room. Disable the plugin and remove the host overlay when done.

Do not replace a native Hermes sessions URL or a production call backend with this address.
The bridge is a text-only `/v1/chat/completions` subset. A voice gateway would need its own test
route for ASR → conversation → TTS, cancellation, interruptions, timeouts and fallback before cutover.

## Why this interface

[Plugins](https://github.com/newjordan/angelX/blob/v0.2.11/docs/PLUGINS.md) are config cartridges
for commands, skills, tools and documentation. They aren't Hermes pre/post-turn hooks. The
[headless CLI](https://github.com/newjordan/angelX/blob/v0.2.11/cockpit/src/main.rs) supports
`--task-json`, stdin and a system prompt file. The bridge checks the `angel.task_result` v1 envelope
and only returns a completed answer. No upstream fork is needed for that.

The default [Treebeard lane](https://github.com/newjordan/angelX/blob/v0.2.11/docs/MODELS.md#treebeard-compactor)
keeps large tool results behind handles. A separate summarizer can digest them and compact
context in the background; it isn't required for chat. Subagent personas and workspace-oriented
[Atlas memory](https://github.com/newjordan/angelX/blob/v0.2.11/docs/MEMORY.md) are not substitutes
for Stone's per-persona library or cross-chat memory.

The build downloads the pinned Linux release and checks its SHA-256 before installing the binary
and `LICENSE`. Stone updates do not silently replace this runtime. To upgrade, verify the new
release, archive layout and hashes in `angelx/install.py`, test the JSON contract and rebuild.
Do not publish the built image as an Apache-only distribution.
