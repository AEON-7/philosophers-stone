"""What a connector is.  Only `check` and `send` must be written; every other verb has an answer here that keeps the world whole:
the world itself then holds the personas, the history, the stones and the tasks."""
from __future__ import annotations

from typing import Callable, Iterator


class Refused(Exception):
    """Something went wrong on the other side.  `why` is one of: not configured, unreachable, refused, busy, too long, cut short, bad answer."""

    def __init__(self, why: str, words: str, retry_after: int | None = None, code=0):
        super().__init__(words)
        self.why, self.words, self.retry_after, self.code = why, words, retry_after, code


class Connector:
    #: True: the other side remembers the talk; `send` gets who the persona is (system) and the new words.  False: it gets the whole talk each time.
    remembers = False

    def __init__(self, settings):
        self.settings = settings

    def check(self) -> dict:
        """{ ok, why, words, models: [names], model, host }: is somebody there?  Never raises, never waits longer than a few seconds."""
        raise NotImplementedError

    def personas(self) -> list[dict] | None:
        """Personas that live on the other side, in the form of packs/persona.schema.json with an `id`.  None: the world's own."""
        return None

    def send(self, persona: dict, session: str, messages: list[dict], stopped: Callable[[], bool]) -> Iterator[tuple[str, object]]:
        """One turn.  `messages`: [{role: system | user | assistant, content}], the last one is the new one.
        `session` is the name of the talk; a task begins with 'task-', a dream with 'dream-'.  Yields, as they come:
              ('text', 'some words')      ('tool', {'name': ..., 'state': 'started' | 'completed' | 'failed'})
        and ends when the answer is whole.  Raises Refused.  Stops soon after stopped() says True.
        In a talk of several `stopped` also has `stopped.on(fn)`: fn is called at the moment of the stop, from another thread, and may hang up; a connector may ignore it."""
        raise NotImplementedError

    def history(self, persona: dict, session: str) -> list[dict] | None:
        """[{role, content, ts}] of a talk that the other side remembers.  None: the world's own."""
        return None

    def stone(self, stone: dict) -> None:
        """A stone was kept or changed: a harness with a memory of its own may note it.  Whatever it raises is ignored."""

    def task(self, persona: dict, task: dict, messages: list[dict], stopped: Callable[[], bool]) -> Iterator[tuple[str, object]]:
        """A task handed over, to be worked on without anybody waiting.  Yields like `send`.  A harness starts its own work here."""
        yield from self.send(persona, 'task-' + task['id'], messages, stopped)
