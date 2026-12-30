"""Speaking, listening, and whose voice is whose.  The models live elsewhere: in the voice stack beside this world (voice/), or in any server that answers
/audio/speech and /audio/transcriptions the way OpenAI's API and vLLM-Omni do.  docs/VOICE.md

A persona's voice is a folder, data/voices/<id>/ (or voice/ in the persona's own folder, in a pack):
    voice.toml    kind = "designed", "cloned", "archive", "named" or only "described"; the words it was made from; what is said in the sample
    sample.wav    some seconds of it.  It goes along with every sentence, so the voice sounds the same on every server and is never kept there"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import shutil
import socket
import subprocess
import threading
import time
import tomllib
import urllib.error
import urllib.request
import uuid
import wave
from pathlib import Path

from .connect import Refused
from .connect.openai_compatible import OPEN
from .search import LISTEN, SPEAK
from . import heard
from .settings import ROOT, toml

ABOUT_MB = {'speak': 3584, 'listen': 2048, 'design': 6144}          # what each part takes, before the voice stack has measured it (voice/stack.py says the same)
PARTS = tuple(ABOUT_MB)
LANGUAGES = {'': '', 'English': 'en', 'Chinese': 'zh', 'Japanese': 'ja', 'Korean': 'ko', 'German': 'de', 'French': 'fr', 'Russian': 'ru', 'Portuguese': 'pt', 'Spanish': 'es', 'Italian': 'it'}
URL = re.compile(r'^https?://[^\s/@]+(/\S*)?$')
MAX_SAY, MAX_HEAR, SAMPLE = 1000, 2_600_000, (1.0, 30.0)
START = 'docker compose --profile voice up -d'

# Optional, separately licensed audio. Never take a URL or a recording from the client for this preset.
EINSTEIN = ROOT / 'packs/companions/personas/einstein'
ARCHIVE = {
    'title': '03 ALBERT EINSTEIN.ogg (1943)',
    'author': 'Radio Universidad Nacional de La Plata',
    'source': 'https://commons.wikimedia.org/wiki/File:03_ALBERT_EINSTEIN.ogg',
    'licence': 'CC BY-SA 3.0 Unported',
    'licence_url': 'https://creativecommons.org/licenses/by-sa/3.0/',
    'changes': 'Noise reduction by Aavindraa; excerpt 00:12.4–00:27.3 converted to 24 kHz mono PCM by Philosopher’s Stone.',
}
ARCHIVE_URL = 'https://upload.wikimedia.org/wikipedia/commons/4/46/03_ALBERT_EINSTEIN.ogg'
ARCHIVE_SHA256 = 'ede1ee299308c37c0e9d1ce334b25aac37cb7a7cad785d238c36d98c84b61e95'


def einstein_sample() -> bytes:
    """Decode only the checked Commons revision, between pauses after the introduction and before the next sentence."""
    exe = shutil.which('ffmpeg')
    if not exe:
        raise ValueError('Install FFmpeg on the computer running the world to use the 1943 recording, or choose Describe it.')
    req = urllib.request.Request(ARCHIVE_URL, headers={'User-Agent': 'PhilosophersStone/1.6 (https://github.com/AEON-7/philosophers-stone)'})
    try:
        # _ask is for the configured voice provider and would send its key. This is an anonymous download.
        with OPEN.open(req, timeout=20) as response:
            ogg = response.read(784_339 + 1)
    except OSError:
        raise ValueError('The 1943 recording could not be downloaded from Wikimedia Commons.') from None
    if hashlib.sha256(ogg).hexdigest() != ARCHIVE_SHA256:
        raise ValueError('The Commons recording has changed. No voice was installed.')
    try:
        pcm = subprocess.run([exe, '-nostdin', '-v', 'error', '-f', 'ogg', '-i', 'pipe:0', '-ss', '12.4', '-t', '14.9',
                              '-ac', '1', '-ar', '24000', '-f', 's16le', 'pipe:1'],
                             input=ogg, capture_output=True, check=True, timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        raise ValueError('FFmpeg could not read the 1943 recording.') from None
    if len(pcm) != 357_600 * 2:
        raise ValueError('The 1943 excerpt was incomplete. No voice was installed.')
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(24000)
        w.writeframes(pcm)
    return out.getvalue()


def seconds(data: bytes, longest: float, what='The recording') -> float:
    """How long a plain WAV is; ValueError with plain words when it is none, or too short or too long."""
    try:
        with wave.open(io.BytesIO(data)) as w:
            if w.getnchannels() != 1 or w.getsampwidth() != 2 or not 8000 <= w.getframerate() <= 48000:
                raise ValueError(f'{what} must be a WAV with one channel and 16 bits.')
            s = len(w.readframes(w.getnframes())) / 2 / w.getframerate()
    except (wave.Error, EOFError):
        raise ValueError(f'{what} could not be read.') from None
    if s > longest + 0.5:
        raise ValueError(f'{what} is too long: {int(longest)} seconds at most.')
    return s


class Voice:
    def __init__(self, settings, personas):
        self.settings, self.personas = settings, personas
        self._lock, self._at, self._seen, self._names = threading.Lock(), 0.0, None, {}

    # ---- where it is
    def base(self, part: str) -> str:
        """The address of a part.  An empty one means the voice stack beside this world."""
        s = self.settings.all()['voice']
        given = (s['design_url'] or s['speak_url'] if part == 'design' else s[part + '_url']).strip().rstrip('/')
        return given or ('http://voice:24785/v1' if self.settings.inside else 'http://127.0.0.1:24785/v1')

    def on(self, part: str) -> bool:
        return bool(self.settings.get('voice', part))

    def _key(self) -> str:
        f = self.settings.get('voice', 'key_file')
        try:
            return self.settings.path(f).read_text('utf-8').strip() if f else ''
        except OSError:
            return ''

    def _ask(self, base: str, path: str, data: bytes | None = None, kind='application/json', timeout: float = 3.0):
        head = {'User-Agent': 'philosophers-stone', **({'Content-Type': kind} if data is not None else {})}
        if key := self._key():
            head['Authorization'] = 'Bearer ' + key
        try:
            return OPEN.open(urllib.request.Request(self.settings.reach(base) + path, data=data, headers=head), timeout=timeout)
        except urllib.error.HTTPError as e:
            with e:
                said, wait = self._words(e.read(4000)), e.headers.get('Retry-After') or ''
            if e.code in (401, 403):
                raise Refused('refused', 'The voice server wants a key, or does not accept this one.') from None
            if e.code in (429, 503):
                raise Refused('busy', said or 'The voice is busy.', int(wait) if wait.isdigit() else 5) from None
            raise Refused('bad answer', said or f'The voice server answered with an error ({e.code}).') from None
        except (urllib.error.URLError, OSError, ValueError) as e:
            late = isinstance(e, (socket.timeout, TimeoutError)) or isinstance(getattr(e, 'reason', None), (socket.timeout, TimeoutError))
            raise Refused('too long' if late else 'unreachable', 'The voice did not answer in time.' if late else f'No voice answers at {base}.') from None

    @staticmethod
    def _words(raw: bytes) -> str:
        try:
            e = json.loads(raw).get('error')
            text = e.get('message') if isinstance(e, dict) else e
        except (ValueError, AttributeError):
            return ''
        return re.sub(r'\b(?:sk|key|pk)[-_][\w*.-]{4,}|\b[A-Za-z0-9_-]{32,}\b', '…', ' '.join(str(text or '').split()))[:300]

    # ---- is it there, what does it take
    def _look(self, base: str) -> dict:
        """{ok, words, stone: the voice stack's own report, or None when another server answers there}"""
        root = base[:-3] if base.endswith('/v1') else base
        try:
            with self._ask(root, '/health', timeout=2.5) as r:
                d = json.loads(r.read(100_000))
            if isinstance(d, dict) and d.get('stone_voice'):
                return {'ok': False, 'words': 'The voice stack is there, but it wants a key, or does not accept this one.', 'stone': None} if d.get('locked') else {'ok': True, 'words': '', 'stone': d}
        except Refused as e:
            if e.why in ('unreachable', 'too long'):
                return {'ok': False, 'words': e.words, 'stone': None}
        except (ValueError, OSError):
            pass
        try:
            with self._ask(base, '/models', timeout=3) as r:
                r.read(2_000_000)
        except Refused as e:
            if e.why != 'bad answer':
                return {'ok': False, 'words': e.words, 'stone': None}
        except OSError:
            return {'ok': False, 'words': f'No voice answers at {base}.', 'stone': None}
        return {'ok': True, 'words': '', 'stone': None}

    def _here(self) -> dict | None:
        """The card of this computer, when it can be seen from here (from inside a container it cannot)."""
        exe = None if self.settings.inside else shutil.which('nvidia-smi')
        if not exe:
            return None
        try:
            out = subprocess.run([exe, '--query-gpu=name,memory.total,memory.free', '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=3).stdout
            rows = [[x.strip() for x in line.rsplit(',', 2)] for line in out.strip().splitlines()]
            name, total, free = max(rows, key=lambda r: int(r[1]))
            return {'name': name, 'total_mb': int(total), 'free_mb': int(free)}
        except (OSError, subprocess.SubprocessError, ValueError):
            return None

    def check(self, fresh=False) -> dict:
        """What answers where.  Asked again after ten seconds."""
        with self._lock:
            if not fresh and self._seen and time.time() - self._at < 10:
                return self._seen
            bases = {self.base(p) for p in PARTS}
            looks = {}
            threads = [threading.Thread(target=lambda b=b: looks.__setitem__(b, self._look(b))) for b in bases]
            for t in threads:
                t.start()
            for t in threads:
                t.join()
            s, out = self.settings.all()['voice'], {}
            for p in PARTS:
                b = looks[self.base(p)]
                part = ((b['stone'] or {}).get('parts') or {}).get(p) or {}
                failed = part.get('state') == 'failed'
                out[p] = {'ok': b['ok'] and not failed, 'words': str(part.get('words') or '')[:300] if failed else b['words'], 'state': part.get('state') or '', 'mb': part.get('mb') or None, 'about_mb': ABOUT_MB[p],
                          'ours': bool(b['stone']), 'beside': not (s['speak_url'] or s['design_url'] if p == 'design' else s[p + '_url']).strip()}
            stones = [looks[self.base(p)]['stone'] for p in PARTS if looks[self.base(p)]['stone']]
            card = next((d['card'] for d in stones if isinstance(d.get('card'), dict)), None)
            self._seen, self._at = {'parts': out, 'card': card or (None if stones else self._here()), 'card_from': 'stack' if card else 'here'}, time.time()
            return self._seen

    def state(self, fresh=False) -> dict:
        s = self.settings.all()['voice']

        def row(i, p):
            info = {k: v for k, v in self.of(i).items() if k in ('kind', 'words', 'name_there', 'said', 'text')}
            if p['folder'] == EINSTEIN:
                info['archive'] = ARCHIVE
            return {'id': i, 'name': p['name'], **info}

        return {**{k: s[k] for k in ('speak', 'listen', 'speak_url', 'listen_url', 'design_url', 'speak_model', 'listen_model', 'language')}, 'has_key': bool(self._key()), 'inside': self.settings.inside, **self.check(fresh), 'start': START,
                'languages': [x for x in LANGUAGES if x], 'personas': [row(i, p) for i, p in self.personas.all().items()]}

    def set(self, b: dict) -> dict:
        """The answers of the voice page.  Switching a part off also gives its memory back, when our own voice stack holds it."""
        s, new = self.settings.all()['voice'], {}
        for k in ('speak', 'listen'):
            if isinstance(b.get(k), bool):
                new[k] = b[k]
        for k in ('speak_url', 'listen_url', 'design_url'):
            if k in b:
                new[k] = str(b[k] or '').strip().rstrip('/')
                if new[k] and not URL.match(new[k]):
                    raise ValueError('An address should look like http://other-computer:24785/v1')
        for k in ('speak_model', 'listen_model'):
            if k in b:
                new[k] = ' '.join(str(b[k] or '').split())[:200]
        if b.get('language') in LANGUAGES:
            new['language'] = b['language']
        was, moved = {self.base('speak'), self.base('listen')}, any(new.get(k, s[k]) != s[k] for k in ('speak_url', 'listen_url', 'design_url'))
        key = b.get('key')
        f = self.settings.path(s['key_file'] or 'secrets/voice.key')
        if isinstance(key, str) and key.strip():
            if not s['key_file']:
                new['key_file'] = 'secrets/voice.key'
        if new:
            self._rest(was, {'speak': False, 'listen': False} if moved else {})         # the old key still fits the old address
            self.settings.set('voice', **new)
        if isinstance(key, str) and key.strip():
            self.settings.keep_secret(f, key.strip())
        elif moved and f.is_file():
            f.unlink()                                                                  # a key belongs to the address it was given for
        self._names.clear()
        for base in {self.base('speak'), self.base('listen')}:
            self._rest({base}, {p: self.on(p) for p in ('speak', 'listen') if self.base(p) == base})
        return self.state(True)

    def _rest(self, bases, want: dict):
        for base in bases if want else ():
            if base.endswith('/v1') and self._look(base)['stone']:
                try:
                    self._ask(base, '/parts', json.dumps(want).encode(), timeout=10).close()
                except (Refused, OSError):
                    pass

    # ---- whose voice
    def folder(self, pid: str) -> Path:
        return self.settings.data / 'voices' / pid

    def of(self, pid: str) -> dict:
        """{kind, words, text, name_there, sample: Path} or {} """
        p = self.personas.get(pid)
        for d in (self.folder(pid), Path(p['folder']) / 'voice') if p else ():
            try:
                v = tomllib.loads((d / 'voice.toml').read_text('utf-8'))
            except (OSError, tomllib.TOMLDecodeError, UnicodeDecodeError):
                continue
            kind, sample = v.get('kind'), d / 'sample.wav'
            out = {k: str(v.get(k) or '') for k in ('words', 'text', 'name_there', 'said')}
            if kind == 'archive' and p['folder'] == EINSTEIN and v.get('source_sha256') == ARCHIVE_SHA256 and sample.is_file():
                return {'kind': kind, **out, 'sample': sample}
            if kind in ('designed', 'cloned') and sample.is_file():
                return {'kind': kind, **out, 'sample': sample}
            if kind == 'named' and out['name_there']:
                return {'kind': kind, **out}
            if out['words']:
                return {'kind': 'described', **out}
        return {}

    def has(self, pid: str) -> bool:
        return self.of(pid).get('kind') in ('designed', 'cloned', 'archive', 'named')

    def info(self, pid: str) -> dict:
        """What the talk needs to know (web/js/ui/voice): is there a voice, may one speak."""
        off = {'enabled': False, 'listen': {'enabled': False}}
        if not self.personas.get(pid) or not (self.on('speak') or self.on('listen')):
            return off
        c, v = self.check()['parts'], self.of(pid)
        speak = self.on('speak') and c['speak']['ok'] and self.has(pid)
        return {'enabled': speak, 'voice': {'mode': v['kind'], 'style': v['words'][:160]} if speak else None, 'listen': {'enabled': self.on('listen') and c['listen']['ok'], 'max_secs': 60, 'formats': ['wav']}}

    def design(self, pid: str, b: dict) -> dict:
        """Lets a described voice say the sample sentence once.  Nothing is kept yet."""
        words, text = ' '.join(str(b.get('words') or '').split())[:1000], ' '.join(str(b.get('text') or '').split())[:400]
        if len(words) < 8:
            raise ValueError('Describe the voice in a few words: how old, how high or low, how it speaks.')
        if len(text) < 20:
            raise ValueError('The sentence it says should be a little longer: about ten seconds make the best sample.')
        body = {'task_type': 'VoiceDesign', 'input': text, 'instructions': words, 'language': self.settings.get('voice', 'language') or 'Auto', 'response_format': 'wav'}
        if m := self._model('design'):
            body['model'] = m
        try:
            with self._ask(self.base('design'), '/audio/speech', json.dumps(body).encode(), timeout=900) as r:          # the first time the model is fetched: that takes as long as it takes
                data = r.read(12_000_000)
        except OSError:
            raise Refused('bad answer', 'The connection to the voice broke.') from None
        try:
            if seconds(data, 60, 'The voice') < 0.5:
                raise ValueError
        except ValueError:
            raise Refused('bad answer', 'The voice server answered, but not with a voice. Can it design voices?') from None
        return {'wav': base64.b64encode(data).decode(), 'words': words, 'text': text}

    def keep(self, pid: str, b: dict) -> dict:
        kind = b.get('kind')
        persona = self.personas.get(pid)
        if not persona:
            raise ValueError('Nobody of that name lives here.')
        v, data = {'kind': kind, 'words': ' '.join(str(b.get('words') or '').split())[:1000], 'text': ' '.join(str(b.get('text') or '').split())[:1000]}, b''
        if kind == 'archive':
            if persona['folder'] != EINSTEIN or b != {'kind': 'archive', 'source': ARCHIVE['source']}:
                raise ValueError('Choose the 1943 recording in Albert Einstein’s voice settings.')
            data = einstein_sample()
            v = {'kind': kind, **ARCHIVE, 'source_sha256': ARCHIVE_SHA256}
        elif kind == 'named':
            v['name_there'] = ' '.join(str(b.get('name_there') or '').split())[:120]
            if not v['name_there']:
                raise ValueError('What is the voice called on that server?')
        elif kind in ('designed', 'cloned'):
            try:
                data = base64.b64decode(str(b.get('wav') or ''), validate=True)
            except ValueError:
                raise ValueError('The recording could not be read.') from None
            if seconds(data, SAMPLE[1]) < SAMPLE[0]:
                raise ValueError('The recording is too short: three seconds at least, ten are better.')
            if kind == 'cloned':
                if b.get('said') not in ('myself', 'with-permission'):
                    raise ValueError('Whose voice is it? Only your own, or the voice of somebody who agreed to this.')
                v['said'] = b['said']
        else:
            raise ValueError('kind: designed, cloned, archive or named')
        d = self.folder(pid)
        d.mkdir(parents=True, exist_ok=True)
        for name, content in (('sample.wav', data), ('voice.toml', ''.join(f'{k} = {toml(x)}\n' for k, x in v.items() if x).encode('utf-8'))):
            if content:
                (d / (name + '.new')).write_bytes(content)
                (d / (name + '.new')).replace(d / name)
        if kind == 'named':
            (d / 'sample.wav').unlink(missing_ok=True)
        return self.state()

    def forget(self, pid: str) -> dict:
        for name in ('voice.toml', 'sample.wav'):
            (self.folder(pid) / name).unlink(missing_ok=True)
        return self.state()

    # ---- a sentence, and what was heard
    def _model(self, part: str) -> str:
        """The name of a model, for servers that insist on one: from the settings, or the first one they list that can do this.  Our own needs none."""
        want = self.settings.get('voice', 'listen_model' if part == 'listen' else 'speak_model') if part != 'design' or not self.settings.get('voice', 'design_url') else ''
        base, want = self.base(part), '' if want.strip().lower() == 'auto' else want
        if want or self.check()['parts'][part]['ours']:
            return want
        if (base, part) not in self._names:
            try:
                with self._ask(base, '/models') as r:
                    names = [str(m['id']) for m in json.loads(r.read(2_000_000)).get('data') or [] if isinstance(m, dict) and m.get('id')]
                self._names[base, part] = next((n for n in names if (LISTEN if part == 'listen' else SPEAK).search(n)), names[0] if names else '')
            except (Refused, OSError, ValueError, AttributeError):
                return ''
        return self._names[base, part]

    def speak(self, pid: str, text) -> tuple[int, object]:
        """(rate, the sound as it comes: 16 bit mono)."""
        v = self.of(pid)
        if not self.on('speak') or not self.has(pid):
            raise Refused('not configured', 'This voice is switched off, or nobody has given them one.')
        text = ' '.join(re.sub(r'[\x00-\x1f\x7f]', ' ', str(text or '')).split())[:MAX_SAY]
        if not text:
            raise ValueError('There is nothing to say.')
        body = {'input': text, 'language': self.settings.get('voice', 'language') or 'Auto', 'response_format': 'pcm', 'stream': True, 'stream_format': 'audio'}
        if v['kind'] == 'named':
            body['voice'] = v['name_there']
        else:
            body.update(task_type='Base', ref_audio='data:audio/wav;base64,' + base64.b64encode(v['sample'].read_bytes()).decode(), ref_text=v['text'])
            if not v['text']:
                body['x_vector_only_mode'] = True
        if m := self._model('speak'):
            body['model'] = m
        r = self._ask(self.base('speak'), '/audio/speech', json.dumps(body).encode(), timeout=60)
        kind = (r.headers.get('Content-Type') or '').lower()
        if 'json' in kind or 'text/' in kind or 'mpeg' in kind:
            r.close()
            raise Refused('bad answer', 'The voice server does not send plain sound (pcm).')
        rate = r.headers.get('X-Audio-Sample-Rate') or ''

        def sound():
            with r:
                first = True
                while x := r.read1(16384):
                    if first and x[:4] == b'RIFF':                         # some send a WAV all the same: its head is no sound
                        i = x.find(b'data')
                        x = x[i + 8:] if i > 0 else x[44:]
                    first = False
                    if x:
                        yield x
        it = sound()
        try:
            begin = next(it, b'')
        except OSError:
            raise Refused('too long', 'The voice did not answer in time.') from None
        if not begin:
            raise Refused('bad answer', 'The voice stayed silent.')

        def whole():
            try:
                yield begin
                yield from it
            finally:
                it.close()
        return int(rate) if rate.isdigit() and 8000 <= int(rate) <= 48000 else 24000, whole()

    def listen(self, data: bytes) -> dict:
        if not self.on('listen'):
            raise Refused('not configured', 'Listening is switched off.')
        s = seconds(data, 60)
        if s < 0.25:
            raise ValueError('That was too short.')
        fields = {'response_format': 'json', 'temperature': '0', 'model': self._model('listen') or 'default', **({'language': LANGUAGES[x]} if (x := self.settings.get('voice', 'language')) in LANGUAGES and x else {})}
        b = uuid.uuid4().hex
        parts = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items()]
        parts += [f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="speech.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode(), data, f'\r\n--{b}--\r\n'.encode()]
        try:
            with self._ask(self.base('listen'), '/audio/transcriptions', b''.join(parts), f'multipart/form-data; boundary={b}', timeout=60) as r:
                text = json.loads(r.read(400_000)).get('text')
        except (OSError, ValueError, AttributeError):
            raise Refused('bad answer', 'What was heard could not be read.') from None
        text = re.sub(r'^\s*(?:language\s+[\w-]+\s*)?<asr_text>', '', text if isinstance(text, str) else '', flags=re.I)          # some servers pass on the model's own marks
        return {'text': heard.names(' '.join(text.split())[:4000], self.personas.all().values()), 'secs': round(s, 2)}
