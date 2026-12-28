# Connectors: joining a harness to the world

The world does not think. It asks a connector, one Python file in `server/connect/`, named in `settings.toml`
(`[ai] connector = "my_harness"` loads `server/connect/my_harness.py`, which offers `connect(settings)`).
The class to start from, with the exact words of each verb, is [`server/connect/base.py`](../server/connect/base.py).

| Verb | What it does | If you leave it out |
|---|---|---|
| `check()` | Is somebody there? `{ok, why, words, models, model, host}` within a few seconds; never raises | must be written |
| `send(persona, session, messages, stopped)` | One turn, streamed: yields `('text', words)` and `('tool', {name, state})` | must be written |
| `personas()` | People who live on the other side | the world's own packs and `data/personas` |
| `history(persona, session)` | A talk the other side remembers | the world's own files |
| `stone(stone)` | A stone was kept or changed; note it in your own memory if you have one | nothing happens |
| `task(persona, task, messages, stopped)` | Work handed over, with nobody waiting; yields like `send` | runs as one `send` |

Set `remembers = True` if your harness keeps the talk itself: then `messages` holds who the persona is (role `system`: their words, the memory
page, the stones, the fitting passages, and how a thought is held out) and the new words. Otherwise the whole talk stands between the two. Pass the first message
on in any case: without it there are no stones. `session` is the name of the talk; `task-…` is a task, `dream-…` a dream,
`circle-…` one persona's side of a talk of several.

When something goes wrong raise `Refused(why, words)`. `why` is one of: `not configured`, `unreachable`, `refused`, `busy`,
`too long`, `cut short`, `bad answer`; `words` is a sentence for the person. Look at `stopped()` between pieces: it turns true when
the person has left, or has stopped them. While you wait for the first word you cannot look: `stopped.on(function)`, where it is there, calls you at that moment, so that you can hang up. Keys belong into the file named by `[ai] key_file`, never into an error.

A harness that would rather come from its own side comes through the door, by MCP: [HARNESS.md](HARNESS.md).

**There today:** `openai_compatible`, for anything that answers `/chat/completions`. Models that think
before they speak: `[ai] thinking` sets how much (sent as `reasoning_effort`), the thoughts themselves are never shown or kept. Not
tried yet: hosted models that want `max_completion_tokens` in place of `max_tokens`.

A harness that already answers `/chat/completions` needs no connector of its own: `[ai] session` tells `openai_compatible` how to name
the talk, and [HARNESS.md](HARNESS.md) has the lines for Hermes, OpenClaw and others. A connector is for whatever speaks differently, or
for more than that: personas that live on the other side, its own history, its own way to work on a task.

Nothing here is tied to one harness.
