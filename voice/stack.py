#!/usr/bin/env python3
"""THE VOICE STACK: speaks, listens and designs voices for a world, on one NVIDIA card.  docs/VOICE.md says how to start and use it.

Three parts, each a model of its own that takes memory only while it is awake:
    speak    says a text in the voice of a short sample            listen   writes down what was said
    design   makes a new voice out of a description, once; what it says is kept as a sample, and from then on `speak` does the talking

The calls are those of OpenAI's audio API with the few extra words of vLLM-Omni's (task_type, ref_audio, ref_text, instructions), so that a world can
use this server or another one without a difference:
    POST /v1/audio/speech            {input, ref_audio: "data:audio/wav;base64,...", ref_text, language, response_format: "pcm" | "wav", stream}
                                     {input, task_type: "VoiceDesign", instructions: "a low, unhurried voice", ...}
    POST /v1/audio/transcriptions    multipart: file (WAV), language       -> {"text": ...}
    GET  /v1/models                                                        and two of its own:
    GET  /health                     what is awake, what it takes, what is free on the card
    POST /v1/parts                   {"speak": true, "listen": false}: wake one, let the other sleep and give its memory back

This file needs only Python's standard library; engine.py holds the models.  Nothing that is said or heard is kept or written down anywhere."""
from __future__ import annotations

import base64
import binascii
import email.parser
import email.policy
import hmac
import io
import json
import os
import queue
import re
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PARTS = ('speak', 'listen', 'design')
ABOUT_MB = {'speak': 3584, 'listen': 2048, 'design': 6144}      # to be expected before anything was measured; server/voice.py shows the same numbers
MAX_BODY, MAX_TEXT, MAX_SAMPLE, MAX_HEAR, MAX_WAITING = 12_000_000, 1200, 31.0, 65.0, 4
TICK, RENEW = 15.0, 20.0                                        # how often it looks who may sleep; and the seconds of quiet with everything asleep, before the last of the memory is given back
DESIGN_IDLE = 180.0                                             # the designer is large and seldom needed: after three quiet minutes it sleeps
LANGUAGES = {'zh': 'Chinese', 'en': 'English', 'ja': 'Japanese', 'ko': 'Korean', 'de': 'German', 'fr': 'French', 'ru': 'Russian', 'pt': 'Portuguese', 'es': 'Spanish', 'it': 'Italian'}


class Fault(Exception):
    def __init__(self, code: int, words: str, retry_after: int = 0):
        super().__init__(words)
        self.code, self.words, self.retry_after = code, words, retry_after


# ---- sound
def read_wav(data: bytes, longest: float) -> tuple[bytes, int]:
    """(16 bit mono samples, rate) of a plain WAV."""
    try:
        with wave.open(io.BytesIO(data)) as w:
            ch, width, rate, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
            pcm = w.readframes(n)
    except (wave.Error, EOFError, ValueError):
        raise Fault(400, 'this is not a plain WAV recording') from None
    if width != 2 or ch != 1 or not 8000 <= rate <= 48000:
        raise Fault(400, 'send a WAV with 16 bits, one channel, 8000 to 48000 samples a second')
    if len(pcm) / 2 / rate > longest:
        raise Fault(413, f'{int(longest)} seconds at most')
    if len(pcm) / 2 / rate < 0.2:
        raise Fault(400, 'this recording is too short')
    return pcm, rate


def write_wav(pcm: bytes, rate: int) -> bytes:
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return out.getvalue()


def sample_of(url) -> bytes:
    """The bytes of a data: address.  No other kind is taken: this server fetches nothing for anybody."""
    m = re.match(r'^data:audio/[\w.+-]+;base64,', url) if isinstance(url, str) else None
    if not m:
        raise Fault(400, 'ref_audio: give the sample itself, as data:audio/wav;base64,...')
    try:
        return base64.b64decode(url[m.end():], validate=True)
    except (binascii.Error, ValueError):
        raise Fault(400, 'ref_audio could not be read') from None


# ---- the card does one thing at a time, always in the same thread
class Worker:
    END = object()

    def __init__(self):
        self.jobs, self.waiting, self.lock = queue.Queue(), 0, threading.Lock()
        threading.Thread(target=self._run, daemon=True, name='card').start()

    def _run(self):
        while True:
            self.jobs.get()()

    def stream(self, make, anyway=False):
        """Runs the generator `make()` on the worker and passes on what it yields.  Whoever stops listening stops the work."""
        with self.lock:
            if self.waiting >= MAX_WAITING and not anyway:
                raise Fault(503, 'the voice is busy', 3)
            self.waiting += 1
        out, stop = queue.Queue(64), threading.Event()

        def put(x):
            while not stop.is_set():
                try:
                    return out.put(x, timeout=0.3)
                except queue.Full:
                    pass

        def job():
            try:
                if not stop.is_set():
                    it = make()
                    try:
                        for x in it:
                            put(x)
                            if stop.is_set():
                                break
                    finally:
                        it.close()
                put(self.END)
            except BaseException as e:
                put(e)
            finally:
                with self.lock:
                    self.waiting -= 1
        self.jobs.put(job)
        try:
            while (x := out.get()) is not self.END:
                if isinstance(x, BaseException):
                    raise x
                yield x
        finally:
            stop.set()

    def call(self, fn, anyway=False):
        def once():
            yield fn()
        got = None
        for x in self.stream(once, anyway):
            got = x
        return got


class Stack:
    """Which parts are awake, and what they take."""

    def __init__(self, engine, idle_minutes: float = 0):
        self.engine, self.worker, self.idle = engine, Worker(), idle_minutes * 60
        self.state = {p: 'asleep' for p in PARTS}                # asleep, waking, awake, failed
        self.words, self.mb, self.used = dict.fromkeys(PARTS, ''), dict.fromkeys(PARTS), dict.fromkeys(PARTS, 0.0)
        self.renew, self.touched = None, 0.0                     # see _watch
        threading.Thread(target=self._watch, daemon=True).start()

    # these three run on the worker only
    def _sleep(self, part):
        if self.state[part] == 'awake':
            self.engine.unload(part)
        if self.state[part] != 'failed':
            self.state[part] = 'asleep'

    def _free(self):
        c = self.engine.card()
        if not c:
            raise Fault(503, 'No NVIDIA card can be reached from here. docs/VOICE.md says what the voice stack needs.')
        return c['free_mb']

    def _wake(self, part):
        self.used[part] = time.monotonic()
        if self.state[part] == 'awake':
            return
        try:
            if part == 'design':
                self._sleep('speak')                             # the two are never needed at once
                if self._free() < ABOUT_MB[part]:
                    self._sleep('listen')
            elif part == 'speak':
                self._sleep('design')
            elif self._free() < ABOUT_MB[part]:
                self._sleep('design')
            before = self._free()
            need = self.mb[part] or ABOUT_MB[part]
            if before < need * 0.85:                             # said beforehand and plainly, instead of failing half-way
                raise Fault(507, f'Not enough memory on the card: this needs about {need / 1024:.1f} GB, {before / 1024:.1f} GB are free.')
            self.state[part], self.words[part], self.touched = 'waking', '', time.monotonic()
            self.engine.load(part)
            self.mb[part] = max(0, before - self._free()) or None
            self.state[part] = 'awake'
        except Fault as e:
            self.state[part], self.words[part] = 'failed', e.words
            raise
        except Exception as e:
            self.state[part], self.words[part] = 'failed', f'It could not be started ({type(e).__name__}); `docker compose logs voice` says why.'
            print(f'{part}: {type(e).__name__}: {e}', file=sys.stderr, flush=True)
            self.engine.unload(part)
            raise Fault(503, self.words[part]) from None
        self.used[part] = time.monotonic()

    def _work(self, part, make):
        """Wakes a part, lets it do something, and notes what it took: a model needs more while it works than when it was just loaded."""
        self._wake(part)
        before = self.engine.taken()
        try:
            yield from make()
        finally:
            self.used[part] = self.touched = time.monotonic()
            if self.mb[part]:
                self.mb[part] = max(1, self.mb[part] + self.engine.taken() - before)

    # these are called from anywhere
    def parts(self, want: dict):
        for p in ('speak', 'listen'):
            if want.get(p) is True and self.state[p] in ('asleep', 'failed'):
                self.state[p] = 'waking'
                threading.Thread(target=self._quietly, args=(p,), daemon=True).start()
            elif want.get(p) is False:
                self.worker.call(lambda p=p: self._sleep(p), anyway=True)

    def _quietly(self, part):
        try:
            self.worker.call(lambda: self._wake(part), anyway=True)
        except Fault:
            pass

    def _watch(self):
        while True:
            time.sleep(TICK)
            for p in PARTS:
                rest = DESIGN_IDLE if p == 'design' else self.idle
                if rest and self.state[p] == 'awake' and time.monotonic() - self.used[p] > rest:
                    self.worker.call(lambda p=p: self._sleep(p) if time.monotonic() - self.used[p] > rest else None, anyway=True)
            # With every part asleep the program itself still holds some 700 MB of the card, and only its end gives them back: so it begins anew.
            if self.renew and self.touched and not self.worker.waiting and time.monotonic() - self.touched > RENEW and set(self.state.values()) == {'asleep'}:
                self.renew()

    def speak(self, text, language, sample, said):
        pcm, rate = read_wav(sample, MAX_SAMPLE)

        return self.worker.stream(lambda: self._work('speak', lambda: self.engine.speak(text, language, pcm, rate, said)))

    def design(self, text, language, words):
        def make():
            yield self.engine.design(text, language, words)
        return self.worker.stream(lambda: self._work('design', make))

    def listen(self, data, language) -> str:
        pcm, rate = read_wav(data, MAX_HEAR)

        def make():
            yield self.engine.listen(pcm, rate, language)
        return ''.join(self.worker.stream(lambda: self._work('listen', make)))

    def health(self) -> dict:
        return {'stone_voice': 1, 'card': self.engine.card(), 'parts': {p: {'state': self.state[p], 'words': self.words[p], 'about_mb': ABOUT_MB[p], 'mb': self.mb[p], 'model': self.engine.models[p]} for p in PARTS}}


class Handler(BaseHTTPRequestHandler):
    protocol_version, server_version, sys_version, timeout = 'HTTP/1.1', 'stone-voice', '', 60
    stack: Stack
    key = ''

    def log_message(self, *a):
        pass

    def answer(self, code, body, kind='application/json; charset=utf-8', **more):
        body = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        for k, v in {'Content-Type': kind, 'Content-Length': str(len(body)), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', **{k.replace('_', '-'): v for k, v in more.items()}}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def body(self) -> bytes:
        n = self.headers.get('Content-Length') or ''
        if not n.isdigit() or int(n) > MAX_BODY:
            self.close_connection = True
            raise Fault(413, 'that is too much at once')
        return self.rfile.read(int(n))

    def known(self) -> bool:
        return not self.key or hmac.compare_digest((self.headers.get('Authorization') or '').encode('utf-8', 'replace'), ('Bearer ' + self.key).encode('utf-8'))

    def do(self, what):
        try:
            if self.headers.get('Origin') is not None:           # worlds ask from server to server; a page of somebody else's has no business here
                self.close_connection = True
                raise Fault(403, 'this server does not speak with web pages')
            what()
        except Fault as e:
            self.answer(e.code, {'error': {'message': e.words}}, **({'Retry_After': str(e.retry_after)} if e.retry_after else {}))
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as e:
            print(f'fault: {self.path}: {type(e).__name__}: {e}', file=sys.stderr, flush=True)
            self.close_connection = True
            try:
                self.answer(500, {'error': {'message': 'something went wrong in the voice server; its log says what'}})
            except OSError:
                pass

    def do_GET(self):
        self.do(self.get)

    def do_POST(self):
        self.do(self.post)

    def get(self):
        if self.path == '/health':
            return self.answer(200, self.stack.health() if self.known() else {'stone_voice': 1, 'locked': True})
        if not self.known():
            raise Fault(401, 'a key is needed here, or this is not the right one')
        if self.path == '/v1/models':
            return self.answer(200, {'object': 'list', 'data': [{'id': m, 'object': 'model', 'part': p} for p, m in self.stack.engine.models.items()]})
        raise Fault(404, 'there is nothing here')

    def post(self):
        raw = self.body()
        if not self.known():
            raise Fault(401, 'a key is needed here, or this is not the right one')
        if self.path == '/v1/audio/transcriptions':
            return self.hear(raw)
        if not (self.headers.get('Content-Type') or '').startswith('application/json'):
            raise Fault(415, 'send JSON')
        try:
            b = json.loads(raw or b'{}')
        except ValueError:
            b = None
        if not isinstance(b, dict):
            raise Fault(400, 'this could not be read')
        if self.path == '/v1/parts':
            self.stack.parts(b)
            return self.answer(200, self.stack.health())
        if self.path == '/v1/audio/speech':
            return self.say(b)
        raise Fault(404, 'there is nothing here')

    def hear(self, raw):
        kind = self.headers.get('Content-Type') or ''
        if not kind.startswith('multipart/form-data'):
            raise Fault(415, 'send the recording as multipart/form-data')
        m = email.parser.BytesParser(policy=email.policy.HTTP).parsebytes(b'Content-Type: ' + kind.encode('latin-1') + b'\r\n\r\n' + raw)
        got = {p.get_param('name', header='content-disposition'): p.get_payload(decode=True) for p in m.iter_parts()} if m.is_multipart() else {}
        if not got.get('file'):
            raise Fault(400, 'file: the recording is missing')
        lang = (got.get('language') or b'').decode('utf-8', 'replace').strip()
        self.answer(200, {'text': self.stack.listen(got['file'], language(lang))})

    def say(self, b):
        text = ' '.join(str(b.get('input') or '').split())
        if not text:
            raise Fault(400, 'input: there is nothing to say')
        if len(text) > MAX_TEXT:
            raise Fault(413, f'{MAX_TEXT} letters at once at most')
        form, lang = str(b.get('response_format') or 'wav'), language(str(b.get('language') or ''))
        if form not in ('pcm', 'wav'):
            raise Fault(400, 'response_format: pcm or wav')
        if b.get('task_type') == 'VoiceDesign':
            words = ' '.join(str(b.get('instructions') or '').split())
            if not words:
                raise Fault(400, 'instructions: describe the voice')
            it = self.stack.design(text, lang, words[:1000])
        elif b.get('ref_audio'):
            it = self.stack.speak(text, lang, sample_of(b['ref_audio']), ' '.join(str(b.get('ref_text') or '').split())[:1000])
        else:
            raise Fault(400, 'This server has no voices of its own: send a sample (ref_audio and ref_text), or describe a voice (task_type VoiceDesign and instructions).')
        rate = self.stack.engine.rate
        if form == 'wav' or not (b.get('stream') or b.get('stream_format')):
            pcm = b''.join(it)
            return self.answer(200, write_wav(pcm, rate) if form == 'wav' else pcm, 'audio/wav' if form == 'wav' else 'audio/pcm', X_Audio_Sample_Rate=str(rate), X_Audio_Channels='1')
        first = next(it, b'')                                    # what goes wrong shows before the first sound: then it can still be said properly
        self.close_connection = True
        try:
            self.send_response(200)
            for k, v in {'Content-Type': 'audio/pcm', 'Cache-Control': 'no-store', 'Connection': 'close', 'X-Audio-Sample-Rate': str(rate), 'X-Audio-Channels': '1'}.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(first)
            self.wfile.flush()
            for x in it:
                self.wfile.write(x)
                self.wfile.flush()
        except Fault:
            pass                                                 # the sound ends here; the world notices a sentence that stops
        finally:
            it.close()


def language(given: str) -> str:
    """'de', 'de-AT' or 'German' -> 'German'; anything else: the model finds out by itself."""
    return next((name for code, name in LANGUAGES.items() if given.lower() == name.lower() or given.lower().split('-')[0] == code), 'Auto')


class Server(ThreadingHTTPServer):
    daemon_threads, allow_reuse_address, request_queue_size = True, True, 32

    def handle_error(self, request, client_address):
        pass


def start(engine, host='127.0.0.1', port=24785, key='', idle_minutes: float = 0) -> Server:
    stack = Stack(engine, idle_minutes)
    s = Server((host, port), type('H', (Handler,), {'stack': stack, 'key': key}))
    s.stack = stack
    return s


if __name__ == '__main__':
    e = os.environ.get
    host, port, key = e('STONE_VOICE_HOST') or '127.0.0.1', int(e('STONE_VOICE_PORT') or 24785), (e('STONE_VOICE_KEY') or '').strip()
    if len(sys.argv) > 1 and sys.argv[1] == 'health':
        import urllib.request
        urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=4).read()
        sys.exit(0)
    from engine import Engine
    s = start(Engine(), host, port, key, float(e('STONE_VOICE_IDLE') or 0))
    s.stack.renew = lambda: os.execv(sys.executable, [sys.executable, *sys.argv])
    print(f'The voice stack listens on port {port}' + (', with a key.' if key else ', without a key: only for the world beside it.'), flush=True)
    c = s.stack.engine.card()
    print(f'Card: {c["name"]}, {c["free_mb"] / 1024:.1f} of {c["total_mb"] / 1024:.1f} GB free.' if c else 'No NVIDIA card can be reached from here: nothing can wake up.', flush=True)
    try:
        s.serve_forever()
    except KeyboardInterrupt:
        pass
