"""Speaks with anything that answers POST <base_url>/chat/completions the way OpenAI's API does: most local model programs and many services.

The key is read from [ai] key_file for each call and goes to the address in settings.toml and nowhere else: redirects are not followed.
[ai] model = "auto" (or empty) takes the model that is loaded there, or the first one that can talk.  Services on the internet have many, at different
prices: there a person chooses."""
from __future__ import annotations

import http.client
import json
import re
import socket
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

from ..chat_files import ReplyFiles
from ..settings import HARNESS
from .base import Connector, Refused

LONGEST = 400_000          # letters in one answer; past this something is wrong


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


OPEN = urllib.request.build_opener(Stay)


def cuttable(on):
    """The same, but each connection tells `on` how it is hung up: so a stop reaches a model that has not said a word yet."""
    def line(kind):
        def make(host, **k):
            c, plain = kind(host, **k), kind.connect

            def connect():
                plain(c)
                sock = c.sock
                on(lambda: sock.shutdown(socket.SHUT_RDWR))
            c.connect = connect
            return c
        return make

    class Http(urllib.request.HTTPHandler):
        def http_open(self, req):
            return self.do_open(line(http.client.HTTPConnection), req)

    class Https(urllib.request.HTTPSHandler):
        def https_open(self, req):
            return self.do_open(line(http.client.HTTPSConnection), req, context=self._context)
    return urllib.request.build_opener(Stay, Http, Https)


FIT: dict = {}             # { (address, model): what it did not want to hear }, learned from its own refusals and forgotten with the program
LOADED: dict = {}          # { address: (when, names) }


class Thoughts:
    """Some models write what they think between <think> and </think> before they speak.  That is not the answer: it is left out."""

    def __init__(self):
        self.held, self.inside, self.begun = '', False, False

    def feed(self, text: str, end=False) -> str:
        self.held += text
        out = ''
        while self.held:
            mark = '</think>' if self.inside else '<think>'
            i = self.held.find(mark)
            if i >= 0:
                out += '' if self.inside else self.held[:i]
                self.held, self.inside = self.held[i + len(mark):], not self.inside
                continue
            keep = 0 if end else next((n for n in range(min(len(mark) - 1, len(self.held)), 0, -1) if mark.startswith(self.held[-n:])), 0)
            cut = len(self.held) - keep
            out += '' if self.inside else self.held[:cut]
            self.held = self.held[cut:]
            break
        if not self.begun:
            out = out.lstrip()
            self.begun = bool(out)
        return out


class OpenAICompatible(Connector):
    @property
    def remembers(self) -> bool:
        return bool(self.settings.get('ai', 'session'))

    def local_files(self, pid):
        base = self.settings.reach(self._mind(pid)[0])
        return (self.remembers and self.settings.get('ai', 'local_files') is True
                and urlsplit(base).hostname in ('127.0.0.1', '::1'))

    def context_size(self, persona):
        """Use the selected model's advertised capacity when available, not a different model on the same host."""
        pid = persona['id']
        try:
            rows = self._rows(pid)
            self._chosen = self._want(persona) or self._auto(pid, rows)
        except Refused:
            return 0
        model = next((m for m in rows if m['id'] == self._chosen), {})
        return next((model[k] for k in ('max_model_len', 'context_length', 'context_window', 'n_ctx')
                     if type(model.get(k)) is int and model[k] > 0), 0)

    def _mind(self, pid='') -> tuple[str, str]:
        """(address, key file) of a persona's own mind, or of the one for everybody.  The common key goes along only to the server it belongs to."""
        base, key = self.settings.get('ai', 'base_url').strip().rstrip('/'), self.settings.get('ai', 'key_file')
        own = str(self.settings.all()['minds'].get(pid) or '').strip().rstrip('/')
        if not own or own == base:
            return base, key
        f = f'secrets/{pid}.key'
        return own, f if self.settings.path(f).is_file() else key if urlsplit(own)[:2] == urlsplit(base)[:2] else ''

    def _ask(self, path: str, body=None, timeout=8.0, pid='', more=None, on=None):
        base, f = self._mind(pid)
        if not re.match(r'^https?://[^\s/]+', base):
            raise Refused('not configured', 'No address of a model is set yet.')
        head = {'Accept': 'application/json, text/event-stream', 'User-Agent': 'philosophers-stone', **(more or {})}
        try:
            key = self.settings.path(f).read_text('utf-8').strip() if f else ''
        except OSError:
            key = ''
        if key:
            head['Authorization'] = 'Bearer ' + key
        data = None
        if body is not None:
            data, head['Content-Type'] = json.dumps(body).encode('utf-8'), 'application/json'
        try:
            return (cuttable(on) if on else OPEN).open(urllib.request.Request(self.settings.reach(base) + path, data=data, headers=head), timeout=timeout)
        except urllib.error.HTTPError as e:
            with e:
                said = self._words(e.read(4000))
                wait = e.headers.get('Retry-After') or ''
            if e.code in (401, 403):
                raise Refused('refused', 'The model’s server wants a key, or does not accept this one.' + said) from None
            if e.code in (429, 503):
                raise Refused('busy', 'The model is busy.' + said, int(wait) if wait.isdigit() else 10) from None
            if e.code == 404:
                raise Refused('bad answer', f'Nothing answers at {base}{path}. Does the address end in /v1?' + said) from None
            raise Refused('bad answer', f'The model’s server answered with an error ({e.code}).' + said, code=e.code) from None
        except (socket.timeout, TimeoutError):
            raise Refused('too long', 'The model did not answer in time.') from None
        except (urllib.error.URLError, OSError, ValueError) as e:
            late = isinstance(getattr(e, 'reason', None), (socket.timeout, TimeoutError))
            raise Refused('too long' if late else 'unreachable', f'No model answers at {base}. Is the program running?' + (' On Linux it must also listen beyond 127.0.0.1: docs/DOCKER.md says how.' if self.settings.reach(base) != base else '')) from None

    @staticmethod
    def _words(raw: bytes) -> str:
        """What an error says of itself, short, and never with something in it that looks like a key."""
        try:
            e = json.loads(raw).get('error')
            text = e.get('message') if isinstance(e, dict) else e
        except (ValueError, AttributeError):
            return ''
        text = re.sub(r'\b(?:sk|key|pk)[-_][\w*.-]{4,}|\b[A-Za-z0-9_-]{32,}\b', '…', str(text or ''))
        return f' It says: {" ".join(text.split())[:240]}' if text else ''

    def _rows(self, pid='') -> list[dict]:
        with self._ask('/models', timeout=6, pid=pid) as r:
            try:
                rows = json.loads(r.read(2_000_000)).get('data') or []
            except (ValueError, AttributeError):
                raise Refused('bad answer', 'Something answers there, but not like a model’s server.') from None
        return [m for m in rows if isinstance(m, dict) and m.get('id')][:2000]

    def models(self, pid='') -> list[str]:
        return [str(m['id']) for m in self._rows(pid)]

    def _loaded(self, base: str) -> list[str]:
        """The models that Ollama or LM Studio hold in memory just now: asking for another one would make them load it."""
        at, names = LOADED.get(base, (0.0, []))
        if time.monotonic() - at < 20 and at:
            return names
        root, names = re.sub(r'/v1$', '', self.settings.reach(base)), []
        for path, rows, mine in (('/api/ps', 'models', lambda m: True), ('/api/v0/models', 'data', lambda m: m.get('state') == 'loaded')):
            try:
                with OPEN.open(urllib.request.Request(root + path, headers={'Accept': 'application/json', 'User-Agent': 'philosophers-stone'}), timeout=1.5) as r:
                    names = [str(m.get('id') or m.get('model') or m.get('name')) for m in json.loads(r.read(1_000_000)).get(rows) or [] if isinstance(m, dict) and mine(m)]
            except urllib.error.HTTPError as e:                                           # the other program of the two, or neither
                e.close()
                continue
            except (OSError, ValueError, AttributeError, TypeError):
                continue
            if names:
                break
        LOADED[base] = time.monotonic(), names
        return names

    def _auto(self, pid='', rows=None) -> str:
        """The model to speak with when nobody chose one."""
        from ..search import at_home, talks                                             # (it uses the opener above)
        base, rows = self._mind(pid)[0], self._rows(pid) if rows is None else rows
        names = [str(m['id']) for m in rows]
        if 'auto' in names:
            return 'auto'
        if urlsplit(base).hostname == 'openrouter.ai':
            return 'openrouter/auto'
        fit = [n for n in names if talks(n)] or names
        if len(fit) < 2:
            return next(iter(fit), '')
        if not at_home(base):
            raise Refused('not configured', 'This service has many models, at different prices. Choose one of them.')
        awake = {str(m['id']) for m in rows if isinstance(m.get('status'), dict) and m['status'].get('value') == 'loaded'} or set(self._loaded(base))
        return next((n for n in fit if n in awake), fit[0])

    def check(self, persona=None) -> dict:
        pid = (persona or {}).get('id', '')
        base, want = self._mind(pid)[0], self._want(persona)
        out = {'ok': False, 'why': '', 'words': '', 'models': [], 'model': want, 'host': urlsplit(base).netloc.rpartition('@')[2] if base else ''}
        try:
            from ..search import talks
            rows = self._rows(pid)
            names = [str(m['id']) for m in rows]
            out['models'] = ([n for n in names if talks(n)] or names)[:500]
            if want and names and want not in names and f'models/{want}' not in names:             # (Gemini lists them with this word before the name)
                return {**out, 'why': 'not configured', 'words': f'The server is there but does not know a model called {want}.'}
            if not want and not names:
                return {**out, 'why': 'not configured', 'words': 'The server is there but names no model. Write the model’s name into the settings.'}
            return {**out, 'ok': True, 'model': want or self._auto(pid, rows)}
        except Refused as e:
            if e.why == 'bad answer' and want:                    # not every server lists its models; with a name we may still speak
                return {**out, 'ok': True, 'words': 'The server does not list its models; the name from the settings is used.'}
            return {**out, 'why': e.why, 'words': e.words}

    def _want(self, persona=None) -> str:
        """The model a person named, for this persona or for everybody; empty when it is left to us.  The common one is known only at the common address."""
        pid = (persona or {}).get('id', '')
        want = (persona or {}).get('model') or ('' if pid and self._mind(pid)[0] != self._mind()[0] else self.settings.get('ai', 'model'))
        return '' if want.strip().lower() == 'auto' else want

    def _speak(self, body: dict, pid: str, more: dict, on=None):
        """Not every model takes every wish: some want `max_completion_tokens`, some no `temperature`.  What one refuses is left out, and remembered."""
        fit = FIT.setdefault((self._mind(pid)[0], body['model']), set())
        for _ in range(4):
            b = {('max_completion_tokens' if k == 'max_tokens' and k in fit else k): v for k, v in body.items() if k == 'max_tokens' or k not in fit}
            try:
                return self._ask('/chat/completions', b, timeout=float(self.settings.get('ai', 'timeout')), pid=pid, more=more, on=on)
            except Refused as e:
                no = next((k for k, said in (('max_tokens', 'max_tokens'), ('temperature', 'temperature'), ('reasoning_effort', 'reasoning')) if k in body and k not in fit and said in e.words and (k != 'max_tokens' or 'max_completion_tokens' in e.words)), '') if e.code in (400, 422) and not re.search(r'too (?:large|long)|context', e.words) else ''
                if not no:
                    raise
                fit.add(no)
        raise Refused('bad answer', 'The model’s server refuses the way it is asked.')

    def _short(self, got: int) -> Refused:
        n = self.settings.get('ai', 'max_tokens')
        return Refused('cut short', ('The answer stops here because it reached' if got else 'No answer came: the thinking alone used up') + f' the longest length allowed ({n}). [ai] max_tokens and thinking in settings.toml set how much there is.')

    def send(self, persona, session, messages, stopped):
        pid, more, session_as = persona['id'], {}, self.settings.get('ai', 'session')
        model = getattr(self, '_chosen', '') or self._want(persona) or self._auto(pid)
        if not model:
            raise Refused('not configured', 'No model is named in the settings.')
        body = {'model': model, 'messages': messages, 'stream': True, 'max_tokens': self.settings.get('ai', 'max_tokens'),
                'temperature': persona.get('temperature', self.settings.get('ai', 'temperature'))}
        if self.settings.get('ai', 'thinking'):
            body['reasoning_effort'] = self.settings.get('ai', 'thinking')
        if session_as == 'user':
            body['user'] = session
        elif session_as:
            more[HARNESS.get(session_as, session_as)] = session
        thoughts, got, end, told = Thoughts(), 0, '', 0.0
        media = ReplyFiles()
        with self._speak(body, pid, more, getattr(stopped, 'on', None)) as r:
            try:
                if 'event-stream' not in (r.headers.get('Content-Type') or ''):         # it does not stream: the whole answer at once
                    c = json.loads(r.read(8_000_000))['choices'][0]
                    got = len(text := thoughts.feed(media.feed(media.message(c['message']), final=True), True))
                    if isinstance(c['message'].get('context'), dict):
                        yield 'context', c['message']['context']
                    yield 'text', text
                    if c.get('finish_reason') == 'length':
                        raise self._short(got)
                    for item in media.files:
                        yield 'attachment', item
                    return
                for raw in r:
                    if stopped():
                        return
                    line = raw.decode('utf-8', 'replace').strip()
                    if not line.startswith('data:'):
                        continue
                    line = line[5:].strip()
                    if line == '[DONE]':
                        break
                    d = json.loads(line)
                    if not isinstance(d, dict):
                        continue
                    if isinstance(d.get('context'), dict):
                        yield 'context', d['context']
                    if d.get('attachments'):
                        media.message({'attachments': d['attachments']})
                    if not d.get('choices') and isinstance(name := d.get('tool') or d.get('name'), str):              # a harness tells what it is doing, in a line of its own
                        yield 'tool', {'name': name, 'state': 'completed' if str(d.get('status') or d.get('state')) in ('completed', 'complete', 'done', 'success', 'ok') else 'started'}
                        continue
                    if d.get('error'):
                        raise Refused('bad answer', 'The model stopped with an error.' + self._words(line.encode()))
                    for c in d.get('choices') or []:
                        delta, end = c.get('delta') or {}, c.get('finish_reason') or end
                        text = thoughts.feed(media.feed(media.message(delta)))
                        if text:
                            if told:
                                yield 'tool', {'name': 'thinking', 'state': 'completed'}
                                told = 0.0
                            got += len(text)
                            yield 'text', text
                        elif (thoughts.inside or delta.get('reasoning') or delta.get('reasoning_content')) and time.monotonic() - told > 2:
                            told = time.monotonic()                   # said again now and then: so it is noticed when nobody waits any more
                            yield 'tool', {'name': 'thinking', 'state': 'started'}
                    if got > LONGEST:
                        raise Refused('bad answer', 'The answer would not end.')
                rest = thoughts.feed(media.feed(final=True), True)
                if rest:
                    got += len(rest)
                    yield 'text', rest
                if end == 'length':
                    raise self._short(got)
                for item in media.files:
                    yield 'attachment', item
            except (socket.timeout, TimeoutError):
                raise Refused('too long', 'The model went quiet in the middle of its answer.') from None
            except (OSError, ValueError, KeyError, IndexError, TypeError):
                raise Refused('bad answer', 'The connection to the model broke, or it answered in a way that could not be read.') from None


connect = OpenAICompatible
