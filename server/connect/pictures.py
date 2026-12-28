"""PICTURES AND FILMS: the programs and services that make one out of words.  server/art.py asks; docs/ART.md explains.

    ComfyUI                                  http://127.0.0.1:8188      with the person's own workflow, or a plain one around a checkpoint it has
    AUTOMATIC1111, Forge, SD.Next            http://127.0.0.1:7860      started with --api
    an address like OpenAI's                 https://.../v1             /images/generations, and /videos where there is one

Which of them stands at an address is found out by asking it.  The key goes to that address and nowhere else; redirects are not followed.

    m = at(url, reach=..., key=..., model='', size='1024x1024', flow=None, timeout=900)
    m.look('picture')                 -> { ok, words, what, models }
    m.make('picture', words, gone)    -> (the file as bytes, who made it);  gone() is True when nobody wants it any more"""
from __future__ import annotations

import base64
import binascii
import copy
import json
import random
import re
import secrets
import socket
import time
import urllib.error
import urllib.request
from urllib.parse import urlencode, urljoin, urlsplit

from ..search import DRAW, FILM, at_home
from .base import Refused
from .openai_compatible import OPEN

MOST = 300_000_000
PACE = [1.0]                                                          # seconds between two looks at a piece that is being made
QUICK, FLUX = re.compile(r'turbo|lightning|schnell|hyper|lcm', re.I), re.compile(r'flux', re.I)
WORDS = ('text', 'prompt', 'positive_prompt', 'value', 'string', 't5xxl', 'clip_l', 'clip_g', 'text_g', 'text_l')      # where a node of ComfyUI keeps them
KNOWN: dict = {}                                                      # { address: (when, which kind) }


def suffix(data: bytes) -> str:
    """What a file is, by its first bytes; what somebody says it is does not count."""
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return '.png'
    if data[:3] == b'\xff\xd8\xff':
        return '.jpg'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return '.webp'
    if data[:6] in (b'GIF87a', b'GIF89a'):
        return '.gif'
    if data[4:8] == b'ftyp':
        return '.mp4'
    return '.webm' if data[:4] == b'\x1a\x45\xdf\xa3' else ''


def shape(data: bytes) -> tuple[int, int] | None:
    """How wide and high a film is, as its own head says."""
    for m in re.finditer(b'tkhd', data):
        i = m.end() + (88 if data[m.end():m.end() + 1] == b'\x01' else 76)
        w, h = (int.from_bytes(data[k:k + 4], 'big') >> 16 for k in (i, i + 4))
        if 16 <= w <= 16384 and 16 <= h <= 16384:
            return w, h
    m = re.search(rb'\xb0\x82(..)\xba\x82(..)', data[:65536], re.S) if data[:4] == b'\x1a\x45\xdf\xa3' else None
    return (int.from_bytes(m.group(1), 'big'), int.from_bytes(m.group(2), 'big')) if m else None


# ---- a workflow of ComfyUI, in its API format:  { "6": { "class_type": "CLIPTextEncode", "inputs": { "text": "...", "clip": ["4", 1] } }, ... }
def _link(flow: dict, v) -> str:
    return str(v[0]) if isinstance(v, list) and len(v) == 2 and str(v[0]) in flow else ''


def spots(flow: dict) -> list[tuple[str, str]]:
    """Where the words belong: wherever {prompt} stands; or else the text that leads to the sampler's "positive"."""
    marked = [(n, k) for n, x in flow.items() for k, v in x['inputs'].items() if isinstance(v, str) and '{prompt}' in v]
    if marked:
        return marked

    def up(n: str, seen: set) -> list:
        seen.add(n)
        x = flow[n]['inputs']
        if own := [(n, k) for k in WORDS if isinstance(x.get(k), str)]:
            return own
        for k in ('positive', 'guider', 'conditioning', *WORDS, *x):
            if (m := _link(flow, x.get(k))) and m not in seen and k not in ('negative', 'clip', 'model', 'vae') and (got := up(m, seen)):
                return got
        return []
    for k in ('positive', 'guider', 'conditioning'):
        for x in flow.values():
            if (m := _link(flow, x['inputs'].get(k))) and (got := up(m, set())):
                return got
    one = [(n, k) for n, x in flow.items() for k in ('prompt', 'positive_prompt', 'text') if isinstance(x['inputs'].get(k), str)]
    return one if len(one) == 1 else []


def about(flow) -> dict:
    """Would this workflow do?  -> { nodes, words: into which nodes they go }; ValueError in plain words when not."""
    if isinstance(flow, dict) and isinstance(flow.get('nodes'), list):
        raise ValueError('This is the workflow as ComfyUI’s editor keeps it. Export it there with File, Export Workflow (API), and take that file.')
    if not (isinstance(flow, dict) and flow and all(isinstance(x, dict) and isinstance(x.get('class_type'), str) and isinstance(x.get('inputs'), dict) for x in flow.values())):
        raise ValueError('This is no ComfyUI workflow in API format.')
    at_ = spots(flow)
    if not at_:
        raise ValueError('It is not clear where the words belong in this workflow. Write {prompt} there in ComfyUI, and export it again.')
    return {'nodes': len(flow), 'words': ', '.join(dict.fromkeys(str((flow[n].get('_meta') or {}).get('title') or flow[n]['class_type']) for n, _ in at_))}


def filled(flow: dict, words: str) -> dict:
    out, here = copy.deepcopy(flow), spots(flow)
    for n, k in here:
        was = out[n]['inputs'][k]
        out[n]['inputs'][k] = was.replace('{prompt}', words) if '{prompt}' in was else words
    for x in out.values():
        for k in ('seed', 'noise_seed'):                                 # the same words shall not always give the same picture
            if isinstance(x['inputs'].get(k), int) and not isinstance(x['inputs'][k], bool):
                x['inputs'][k] = random.getrandbits(48)
    return out


def plain(checkpoint: str, size: str) -> dict:
    w, h = map(int, size.split('x'))
    quick, flux = QUICK.search(checkpoint), FLUX.search(checkpoint)
    steps, cfg = 6 if quick else 24, 1.0 if flux else 1.5 if quick else 6.0
    text = lambda t: {'class_type': 'CLIPTextEncode', 'inputs': {'text': t, 'clip': ['1', 1]}}
    return {'1': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': checkpoint}}, '2': text('{prompt}'), '3': text('text, watermark, signature, blurry'),
            '4': {'class_type': 'EmptyLatentImage', 'inputs': {'width': w // 8 * 8, 'height': h // 8 * 8, 'batch_size': 1}},
            '5': {'class_type': 'KSampler', 'inputs': {'seed': 1, 'steps': steps, 'cfg': cfg, 'sampler_name': 'euler', 'scheduler': 'normal', 'denoise': 1.0, 'model': ['1', 0], 'positive': ['2', 0], 'negative': ['3', 0], 'latent_image': ['4', 0]}},
            '6': {'class_type': 'VAEDecode', 'inputs': {'samples': ['5', 0], 'vae': ['1', 2]}},
            '7': {'class_type': 'PreviewImage', 'inputs': {'images': ['6', 0]}}}                                                                # kept by us, not in ComfyUI's own folder


class Maker:
    def __init__(self, base, reach=lambda u: u, key='', model='', size='1024x1024', flow=None, timeout=900.0):
        self.base, self.reach, self.key, self.model, self.size, self.flow, self.timeout = base.rstrip('/'), reach, key, model, size, flow, timeout

    # ---- asking
    def ask(self, url: str, data=None, kind='application/json', timeout=20.0, key=True):
        head = {'User-Agent': 'philosophers-stone', 'Accept': '*/*', **({'Content-Type': kind} if data is not None else {})}
        if key and self.key:
            head['Authorization'] = 'Basic ' + base64.b64encode(self.key.encode()).decode() if re.fullmatch(r'[^:\s]+:\S+', self.key) else 'Bearer ' + self.key
        body = json.dumps(data).encode() if isinstance(data, (dict, list)) else data
        try:
            with OPEN.open(urllib.request.Request(self.reach(url), data=body, headers=head), timeout=timeout) as r:
                got = r.read(MOST + 1)
        except urllib.error.HTTPError as e:
            with e:
                raw, wait = e.read(20_000), e.headers.get('Retry-After') or ''
            said = self.said(raw)
            if e.code in (401, 403):
                raise Refused('refused', 'It wants a key, or does not accept this one.', code=e.code) from None
            if e.code in (429, 503):
                raise Refused('busy', said or 'It is busy, or the limit of your plan is reached.', int(wait) if wait.isdigit() else None, code=e.code) from None
            raise Refused('bad answer', said or f'It answered with an error ({e.code}).', code=e.code) from None
        except (urllib.error.URLError, OSError, ValueError) as e:
            late = isinstance(e, (socket.timeout, TimeoutError)) or isinstance(getattr(e, 'reason', None), (socket.timeout, TimeoutError))
            raise Refused('too long' if late else 'unreachable', 'It did not answer in time.' if late else f'Nobody answers at {self.base}.') from None
        except Exception:                                                # whatever stands there does not speak HTTP
            raise Refused('bad answer', f'What stands at {self.base} makes no pictures.') from None
        if len(got) > MOST:
            raise Refused('bad answer', 'What came back is too large.')
        return got

    def json(self, url: str, data=None, **more):
        try:
            return json.loads(self.ask(url, data, **more))
        except ValueError:
            raise Refused('bad answer', f'What stands at {self.base} makes no pictures.') from None

    @staticmethod
    def said(raw: bytes) -> str:
        """The words of an error, without anything that looks like a key."""
        try:
            d = json.loads(raw)
            e = d.get('error', d.get('detail')) if isinstance(d, dict) else ''
            out = [str(e.get('message') or '') if isinstance(e, dict) else e if isinstance(e, str) else '']
            for x in (d.get('node_errors') or {}).values() if isinstance(d, dict) and isinstance(d.get('node_errors'), dict) else ():      # ComfyUI: which node is not content
                out += [f'{x.get("class_type", "")}: {y.get("message", "")} ({y.get("details", "")})' for y in x.get('errors') or []]
        except (ValueError, AttributeError, TypeError):
            return ''
        return re.sub(r'\b(?:sk|key|pk)[-_][\w*.-]{4,}|\b[A-Za-z0-9_-]{32,}\b', '…', ' '.join(' '.join(out[:4]).split()))[:400]

    def fetch(self, url: str) -> bytes:
        """A file the maker names by its address.  Our key goes along only to the maker itself; a stranger's address must be on the internet and https."""
        mine, u = urlsplit(self.base), urlsplit(urljoin(self.base + '/', url))
        if u.hostname in ('localhost', '127.0.0.1', '0.0.0.0'):           # it means itself
            u = u._replace(scheme=mine.scheme, netloc=mine.netloc)
        same = (u.scheme, u.netloc) == (mine.scheme, mine.netloc)
        if not same and (u.scheme != 'https' or at_home(u.geturl())):
            raise Refused('bad answer', 'It named an address for the file that is not to be trusted.')
        return self.ask(u.geturl(), timeout=120, key=same)

    def rest(self, t0: float, gone) -> None:
        if gone():
            raise Refused('cut short', 'It was let go.')
        if time.monotonic() - t0 > self.timeout:
            raise Refused('too long', f'It was not finished after {self.timeout / 60:.0f} minutes ([art] timeout).')
        time.sleep(PACE[0])


class ComfyUI(Maker):
    name = 'ComfyUI'

    def checkpoints(self) -> list[str]:
        try:
            got = self.json(self.base + '/models/checkpoints')
        except Refused:
            return []
        return [str(x) for x in got if isinstance(x, str)] if isinstance(got, list) else []

    def look(self, kind='picture') -> dict:
        d = self.json(self.base + '/system_stats', timeout=4).get('system') or {}
        what, have = f'ComfyUI {d.get("comfyui_version", "")}'.strip(), self.checkpoints()
        words = ''
        if not self.flow:
            if kind == 'film':
                words = 'ComfyUI makes films with a workflow of yours. Export one there and give it to me here.'
            elif not have:
                words = 'ComfyUI is there, but it has no checkpoint for the plain way. Give it a workflow of yours.'
            elif self.model and self.model not in have:
                words = f'ComfyUI has no checkpoint called {self.model}.'
        return {'ok': not words, 'words': words, 'what': what, 'models': have}

    def make(self, kind, words, gone):
        flow = self.flow
        if not flow:
            seen = self.look(kind)
            if not seen['ok']:
                raise Refused('not configured', seen['words'])
            flow = plain(self.model or seen['models'][0], self.size)
        t0 = time.monotonic()
        pid = str(self.json(self.base + '/prompt', {'prompt': filled(flow, words), 'client_id': 'philosophers-stone'}).get('prompt_id') or '')
        if not pid:
            raise Refused('bad answer', 'ComfyUI did not take the work.')
        try:
            lost = 0
            while True:
                d = self.json(f'{self.base}/history/{pid}').get(pid)
                if d and ((d.get('status') or {}).get('completed') or (d.get('status') or {}).get('status_str') == 'error' or d.get('outputs') and not d.get('status')):
                    break
                lost = 0 if d or self._queued(pid) else lost + 1            # neither finished nor waiting any more: somebody emptied the list
                if lost > 3:
                    raise Refused('cut short', 'ComfyUI does not know of this work any more.')
                self.rest(t0, gone)
        except Refused as e:
            if e.why in ('cut short', 'too long'):
                self._stop(pid)
            raise
        if (d.get('status') or {}).get('status_str') == 'error':
            why = next((m[1] for m in reversed((d['status'].get('messages') or [])) if isinstance(m, list) and len(m) == 2 and m[0] == 'execution_error' and isinstance(m[1], dict)), {})
            raise Refused('bad answer', f'ComfyUI could not finish it. {why.get("node_type", "")}: {str(why.get("exception_message") or "it was stopped there").strip()[:300]}')
        files = [x for out in (d.get('outputs') or {}).values() if isinstance(out, dict) for rows in out.values() if isinstance(rows, list) for x in rows if isinstance(x, dict) and x.get('filename')]
        film = re.compile(r'\.(mp4|webm|mov|gif)$', re.I)
        files.sort(key=lambda x: (bool(film.search(str(x['filename']))) != (kind == 'film'), x.get('type') != 'output'))
        if not files:
            raise Refused('bad answer', 'The workflow ran, but left no picture behind. It needs a node that saves or shows one.')
        x = files[0]
        return self.ask(f'{self.base}/view?' + urlencode({'filename': x['filename'], 'subfolder': x.get('subfolder') or '', 'type': x.get('type') or 'output'}), timeout=120), 'ComfyUI'

    def _queued(self, pid: str, part='') -> bool:
        q = self.json(self.base + '/queue')
        return any(isinstance(x, list) and len(x) > 1 and x[1] == pid for k in ([part] if part else ['queue_running', 'queue_pending']) for x in q.get(k) or [])

    def _stop(self, pid: str) -> None:
        """Only our own work: what is waiting is taken out, and what runs is stopped only when it is ours."""
        try:
            if self._queued(pid, 'queue_running'):
                self.ask(self.base + '/interrupt', {'prompt_id': pid})
            else:
                self.ask(self.base + '/queue', {'delete': [pid]})
        except Refused:
            pass


class WebUI(Maker):
    name = 'Stable Diffusion web UI'

    def look(self, kind='picture') -> dict:
        if kind == 'film':
            return {'ok': False, 'words': 'This program makes no films.', 'what': self.name, 'models': []}
        rows = self.json(self.base + '/sdapi/v1/sd-models', timeout=6)
        return {'ok': True, 'words': '', 'what': self.name, 'models': [str(x['title']) for x in rows if isinstance(x, dict) and x.get('title')] if isinstance(rows, list) else []}

    def make(self, kind, words, gone):
        if kind == 'film':
            raise Refused('not configured', 'This program makes no films.')
        w, h = map(int, self.size.split('x'))
        d = self.json(self.base + '/sdapi/v1/txt2img', {'prompt': words, 'width': w, 'height': h, 'steps': 28, **({'override_settings': {'sd_model_checkpoint': self.model}} if self.model else {})}, timeout=self.timeout)
        return unpack((d.get('images') or [''])[0]), self.model or self.name


class Service(Maker):
    """An address like OpenAI's."""
    name = 'a service'

    def names(self) -> list[str]:
        d = self.json(self.base + '/models', timeout=15)
        return [str(x['id']) for x in (d.get('data') if isinstance(d, dict) else None) or [] if isinstance(x, dict) and x.get('id')]

    def look(self, kind='picture') -> dict:
        all_ = self.names()
        fit = [n for n in all_ if (FILM if kind == 'film' else DRAW).search(n)]
        have = fit or [n for n in all_ if DRAW.search(n) or FILM.search(n)] or all_
        words = ''
        if self.model and all_ and self.model not in all_ and f'models/{self.model}' not in all_:
            words = '' if not at_home(self.base) else f'It does not know a model called {self.model}.'       # a service does not always name them all
        elif not self.model and not at_home(self.base):
            words = 'This service has many models, at different prices. Choose one of them.'
        elif not self.model and not fit and len(all_) > 1:
            words = 'None of its models has a name that speaks of pictures. Choose one of them.'
        return {'ok': not words, 'words': words, 'what': urlsplit(self.base).hostname or '', 'models': have[:500]}

    def _model(self, kind) -> str:
        if self.model:
            return self.model
        seen = self.look(kind)
        if not seen['ok']:
            raise Refused('not configured', seen['words'])
        return next(iter(seen['models']), '')

    def make(self, kind, words, gone):
        model = self._model(kind)
        return (self._film if kind == 'film' else self._picture)(model, words, gone), model or self.name

    def _picture(self, model, words, gone):
        body = {**({'model': model} if model else {}), 'prompt': words, 'n': 1, 'size': self.size}
        for _ in range(3):
            try:
                d = self.json(self.base + '/images/generations', body, timeout=self.timeout)
                break
            except Refused as e:
                no = next((k for k in ('size', 'n') if k in body and re.search(rf'\b{k}\b', e.words)), '') if e.code in (400, 422) else ''
                if not no:
                    raise
                del body[no]                                             # not every model lets one choose
        x = next((x for x in (d.get('data') if isinstance(d, dict) else None) or [] if isinstance(x, dict)), {})
        if x.get('b64_json'):
            return unpack(x['b64_json'])
        if x.get('url'):
            return unpack(x['url']) if str(x['url']).startswith('data:') else self.fetch(str(x['url']))
        raise Refused('bad answer', 'It answered, but sent no picture.')

    def _film(self, model, words, gone):
        host, t0 = urlsplit(self.base).hostname or '', time.monotonic()
        body = {**({'model': model} if model else {}), 'prompt': words}
        if host in ('api.grok.com', 'api.x.ai'):
            d = self.json(self.base + '/videos/generations', body, timeout=120)
        elif host == 'openrouter.ai':
            d = self.json(self.base + '/videos', body, timeout=120)
        else:                                                           # vLLM-Omni, SGLang and others at home take a form
            line = 'stone' + secrets.token_hex(12)
            form = ''.join(f'--{line}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n' for k, v in body.items()) + f'--{line}--\r\n'
            d = self.json(self.base + '/videos', form.encode(), kind=f'multipart/form-data; boundary={line}', timeout=120)
        vid = str(d.get('id') or d.get('request_id') or '')
        if not re.fullmatch(r'[\w.:-]{1,200}', vid):
            raise Refused('bad answer', 'It did not take the work.')
        while True:
            state = str(d.get('status') or '').lower()
            if state in ('completed', 'succeeded', 'done'):
                break
            if state in ('failed', 'cancelled', 'canceled', 'expired', 'error'):
                e = d.get('error')
                raise Refused('bad answer', ('It could not finish the film. ' + str((e.get('message') if isinstance(e, dict) else e) or ''))[:300].strip())
            self.rest(t0, gone)
            d = self.json(f'{self.base}/videos/{vid}', timeout=60)
        where = (d.get('video') or {}).get('url') if isinstance(d.get('video'), dict) else (d.get('unsigned_urls') or [None])[0] or d.get('url')
        return self.fetch(str(where)) if where else self.ask(f'{self.base}/videos/{vid}/content', timeout=300)


def unpack(text) -> bytes:
    try:
        return base64.b64decode(re.sub(r'^data:[^,]*,', '', str(text)), validate=False)
    except (binascii.Error, ValueError):
        raise Refused('bad answer', 'The picture could not be read.') from None


def at(base: str, **more) -> Maker:
    """The maker that stands at an address."""
    if not base:
        raise Refused('not configured', 'No address yet for pictures: Your world, Art.')
    when, kind = KNOWN.get(base, (0.0, None))
    if kind and time.monotonic() - when < 300:
        return kind(base, **more)
    if re.search(r'/(v\d\w*|openai)$', base):
        kind = Service
    else:
        m, kind, last = Maker(base, **more), None, None
        for path, what in (('/system_stats', ComfyUI), ('/sdapi/v1/options', WebUI)):
            try:
                d = m.json(base + path, timeout=4)
                if isinstance(d, dict) and (what is WebUI or isinstance(d.get('system'), dict)):
                    kind = what
                    break
            except Refused as e:
                last = e
                if e.why == 'unreachable':
                    raise
        if not kind and last and last.why == 'refused':
            raise last
    if not kind:
        raise Refused('bad answer', f'What stands at {base} makes no pictures. An address like OpenAI’s usually ends in /v1.')
    KNOWN[base] = time.monotonic(), kind
    return kind(base, **more)
