---
name: stone-harness
description: Connects an agent harness (Hermes, OpenClaw, Claude Code, Codex, Gemini CLI, Goose, OpenCode, Open WebUI or another) to a Philosopher's Stone world - as the mind its personas think with, as a guest that comes in by MCP, or both - and checks it. Use it when somebody wants to join their agent or harness to their Philosopher's Stone, let it dream for them, or when such a connection does not work.
license: Apache-2.0
---

# Join a harness to a Philosopher's Stone

Paths are meant from the project's folder. The lines for each harness, and what goes wrong, stand in `docs/HARNESS.md`: read it now.

## Which way?

| | the harness is **the mind** | the harness is **a guest** |
|---|---|---|
| what for | the personas think with its model, its tools and its own memory | its agent sees the stones, holds thoughts out, does tasks, dreams |
| needs | an address like OpenAI's `/chat/completions` | MCP |
| good for | Hermes, OpenClaw | all of them, also the coding agents |

Both together are fine. Say to the person which one you suggest and what will change in the harness, show them the lines, and wait for a yes. Keep a
copy of every file of theirs that you change. Restarting a gateway cuts off whoever is speaking with it: ask when.

## As the mind

1. Switch its chat address on, with a long key made for this purpose (`docs/HARNESS.md`, "The mind").
2. The same key alone into `secrets/ai.key`, for this person's eyes only (permissions 600).
3. In `settings.toml`, `[ai]`: `base_url`, `session` ("hermes", "openclaw", "user" or a header), `timeout = 600`. The `session` matters most: without it every
   message is the first one.
4. A harness that has a character of its own mixes it with the persona's. A profile without one is best; several profiles can be several personas, each
   with an address under `[minds]`.
5. Two memories? The harness keeps its own; the memory page here is written by the dreams and read before every answer. Leave both on, unless they
   contradict each other.

Proof: `python3 run.py try`. "The talk is remembered" says that `session` is right; "the stones are known" says that the system message arrives.

## As a guest

1. The world runs, and `[door] open = true`. `[door] talks = true` only if the person says so: the agent's model then reads their talks.
2. Add the server: the line for the harness is in `docs/HARNESS.md`, "The guest". The address is `http://127.0.0.1:24780/mcp`, or the port from
   `settings.toml`. A harness that only starts programs takes `python3 /full/path/to/run.py mcp`.
3. Most harnesses see a new server only in a new session. If you are that agent, say so, and ask the person to begin one.
4. Give the agent the skill `skills/stone-guest`, so that it knows how to behave there: copy the folder to where the harness keeps its skills (for
   many `~/.agents/skills/`, for Claude Code `~/.claude/skills/`, for Hermes `~/.hermes/skills/`). Ask first.

Proof: call `look_around` in the new session. In the world, "Your world", "Agents" then names who was here.

## Dreaming by the harness

If it can start work by the clock, it can dream instead of the world: `[door] talks = true`, `[dream] at_night = false`, and every night the errand from
`docs/HARNESS.md`, "Let your agent do the dreaming". Not both at once. Without a clock, leave the dreams to the world.

## When you are done

Tell the person what you changed in the harness and how to undo it, what `try` said, and which of it you could not test.
