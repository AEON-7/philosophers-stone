"""The web server: the page, the files, and the calls of docs/API.md.  Standard library only, for one person on their own computer.

Who may call: only a page that this server gave out itself.  The Host must be this computer (nobody else's name may point here), and a
call that changes something must come from our own page (Origin) with a header that a foreign page cannot send unasked."""
from __future__ import annotations

import hashlib
import hmac
import html
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from . import begin, chat_files, companion, search, update
from .connect import Refused, load
from .art import Art
from .backup import Backups
from .breath import Breath
from .circle import Circles, No
from .door import Door, from_url, session_name
from .dream import Dreams
from . import promises, stage, study
from .figures import Figures
from .helpers import helpers
from .lessons import Lessons
from .library import Library
from .pack import Personas
from .prompt import prompt
from .realms import Realms
from .recall import Recall
from .semantic import Semantic
from .settings import LOCAL, ROOT, Settings, in_container
from .sparks import Sparks
from .store import NotFound, Store
from .talk import Busy, Talks
from .tidy import Tidy
from .update import Updates
from .voice import MAX_HEAR, Voice
from .world import World

WEB = ROOT / 'web'
MAX_WORDS, MAX_BODY = 32000, 12_000_000
KINDS = {'.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
         '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg'}
GUARD = {
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
}


REALM_KINDS = {**{k: v for k, v in KINDS.items() if k not in ('.html', '.svg')}, '.mjs': KINDS['.js'], '.bin': 'application/octet-stream', '.jpeg': 'image/jpeg', '.md': KINDS['.txt'], '.toml': KINDS['.txt']}
OPEN = {'Access_Control_Allow_Origin': 'null', 'Vary': 'Origin', 'Cross_Origin_Resource_Policy': 'cross-origin'}
LISTEN = re.compile(r'/api/voice/[a-z0-9][a-z0-9_-]{0,39}/listen')


class House:
    """Everything one running world consists of."""

    def __init__(self, home: Path):
        self.settings = Settings(home)
        self.stage = stage.Stage(self.settings)
        self.promises = promises.Store(self.settings.data / 'promises')
        self.study = study.Store(self.settings.data / 'study')
        self.personas = Personas(self.settings)
        self.store = Store(self.settings)
        self.sparks = Sparks(self.settings, self.personas, self.store)
        self.realms = Realms(self.settings)
        self.world = World(self.settings, self.personas, self.store, self.sparks, self.realms)
        self.dreams = Dreams(self.settings, self.personas, self.store, self.sparks)
        self.talks = self.dreams.talks = Talks(self.settings, self.personas, self.store, self.sparks, self.dreams)
        self.art = self.dreams.art = self.talks.art = Art(self.settings, self.personas, self.store)
        self.door, self.spoke = Door(self), 0.0
        self.voice = Voice(self.settings, self.personas)
        self.figures, self.breath = Figures(self.personas), Breath(self.settings)
        self.talks.breath = self.breath
        self.library = Library(self.settings, self.personas, self.store, self.dreams)
        self.circles, self.tidy = Circles(self), Tidy(self.settings, self.library)
        self.library.graph.circles = self.circles
        self.lessons = self.talks.lessons = Lessons(self.settings, self.personas, self.store, self.dreams)
        self.lessons.talks, self.lessons.talking, self.talks.recall = self.talks, self.talking, Recall(self.settings, self.store, self.tidy)
        # Pre-1.7 Compose worlds have no flag, but can now add the service without a rebuild.
        if os.environ.get('STONE_SEMANTIC', 'auto') in ('auto', '1') and in_container():
            self.world.semantic = Semantic()
            if os.environ.get('STONE_SEMANTIC_RECALL') == '1':
                self.talks.recall.semantic = self.world.semantic
        self.dreams.after = [self.lessons.night, lambda pids, night: self.tidy.night('night' if night else 'hand')]
        self.updates, self.backups = Updates(self), Backups(self)
        self._checked, self._check, self._lock = 0.0, None, threading.Lock()

    def check(self, fresh=False) -> dict:
        """Does the model answer?  Asked again after twenty seconds."""
        with self._lock:
            if fresh or not self._check or time.time() - self._checked > 20:
                try:
                    self._check = load(self.settings).check()
                except Refused as e:
                    self._check = {'ok': False, 'why': e.why, 'words': e.words, 'models': [], 'model': '', 'host': ''}
                except Exception as e:
                    self._check = {'ok': False, 'why': 'bad answer', 'words': f'The connector failed ({type(e).__name__}).', 'models': [], 'model': '', 'host': ''}
                self._checked = time.time()
            return self._check

    def tell(self, stone: dict) -> dict:
        try:
            load(self.settings).stone(stone)
        except Exception as e:
            print(f'connector: a stone was not noted ({type(e).__name__})', flush=True)
        return stone


    def talking(self) -> bool:
        return bool(self.talks.now) or time.time() - self.spoke < 600

    def nights(self) -> None:
        """Runs beside the server.  Twice a minute it looks whether it is time to dream, never while somebody talks, and writes what was kept into the memory graph."""
        while True:
            time.sleep(30)
            try:
                self.lessons.watch()
                self.dreams.tick(time.time(), self.talking())
            except Exception as e:
                print(f'night: {type(e).__name__}: {e}', flush=True)
            try:
                update.remember(self.settings)
                self.library.write()
            except Exception as e:
                print(f'library: {type(e).__name__}: {e}', flush=True)
            try:
                self.backups.tick(time.time())
            except Exception as e:
                print(f'backup: {type(e).__name__}: {e}', flush=True)


class Fault(Exception):
    def __init__(self, code: int, words: str, retry_after: int | None = None):
        super().__init__(words)
        self.code, self.words, self.retry_after = code, words, retry_after


class Handler(BaseHTTPRequestHandler):
    protocol_version, server_version, sys_version = 'HTTP/1.1', 'stone', ''
    house: House
    timeout = 60

    def log_message(self, *a):
        pass

    # ---- answers
    def send(self, code: int, body: bytes, kind: str, **more):
        self.send_response(code)
        for k, v in {**GUARD, 'Content-Type': kind, 'Content-Length': str(len(body)), 'Cache-Control': 'no-store', **{k.replace('_', '-'): v for k, v in more.items()}}.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def json(self, data, code=200, **more):
        self.send(code, json.dumps(data, ensure_ascii=False).encode('utf-8'), 'application/json; charset=utf-8', **more)

    def file(self, base: Path, rel: str, kinds=KINDS, **more):
        f = (base / rel).resolve()
        if not f.is_relative_to(base.resolve()) or any(p.startswith('.') for p in Path(rel).parts) or f.suffix.lower() not in kinds or not f.is_file():
            raise Fault(404, 'there is nothing here')
        st = f.stat()
        tag = self.tag(st)
        if self.headers.get('If-None-Match') == tag:
            return self.same(tag, **more)
        self.send(200, f.read_bytes(), kinds[f.suffix.lower()], Cache_Control='no-cache', ETag=tag, **more)

    @staticmethod
    def tag(st) -> str:
        return f'"{hashlib.sha256(f"{st.st_mtime_ns}-{st.st_size}".encode()).hexdigest()[:20]}"'

    def same(self, tag: str, **more):
        self.send_response(304)
        for k, v in {**GUARD, 'ETag': tag, 'Cache-Control': 'no-cache', **{k.replace('_', '-'): v for k, v in more.items()}}.items():
            self.send_header(k, v)
        self.end_headers()

    def piece(self, f: Path, kind: str, tagged=False):
        """A picture, a film or a part of a figure; also in parts, as some browsers insist.  `tagged`: it may change, so the browser asks each time whether it is still the same."""
        size, tag = f.stat().st_size, self.tag(f.stat())
        if tagged and self.headers.get('If-None-Match') == tag:
            return self.same(tag)
        m = re.fullmatch(r'bytes=(\d*)-(\d*)', self.headers.get('Range') or '') if self.headers.get('If-Range') in (None, tag) else None
        a, z = 0, size - 1
        if m and any(m.groups()):
            a = int(m.group(1)) if m.group(1) else max(0, size - int(m.group(2)))
            z = min(z, int(m.group(2))) if m.group(1) and m.group(2) else z
            if a > z:
                return self.send(416, b'', kind, Content_Range=f'bytes */{size}')
        self.send_response(206 if m else 200)
        for k, v in {**GUARD, 'Content-Type': kind, 'Content-Length': str(z - a + 1), 'Accept-Ranges': 'bytes', **({'Cache-Control': 'no-cache', 'ETag': tag} if tagged else {'Cache-Control': 'private, max-age=31536000, immutable'}), **({'Content-Range': f'bytes {a}-{z}/{size}'} if m else {})}.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command == 'HEAD':
            return
        with f.open('rb') as src:
            src.seek(a)
            left = z - a + 1
            while left > 0 and (part := src.read(min(left, 262144))):
                self.wfile.write(part)
                left -= len(part)

    def page(self):
        rec = self.house.world.record()
        name = rec['name'].strip() or 'Philosopher’s Stone'
        data = json.dumps(rec, ensure_ascii=False).replace('<', '\\u003c')
        text = (WEB / 'index.html').read_text('utf-8')
        text = text.replace('<title>Philosopher’s Stone</title>', f'<title>{html.escape(name)}</title>').replace('<div class="veil-title">Philosopher’s Stone</div>', f'<div class="veil-title">{html.escape(name)}</div>')
        self.send(200, text.replace('<script type="application/json" id="world">{}</script>', f'<script type="application/json" id="world">{data}</script>').encode('utf-8'), KINDS['.html'])

    def apart(self, rest: str):
        """The room of a fetched realm (server/realms.py): its page and its files.  Nobody finds it who was not told the way by our own page."""
        token, _, rest = rest.partition('/')
        rid, _, rel = rest.partition('/')
        r = self.house.realms
        if not hmac.compare_digest(token.encode(), r.token.encode()) or not (d := r.room(rid)):
            raise Fault(404, 'there is nothing here')
        if rel:
            return self.file(d, rel, REALM_KINDS, **OPEN)
        rules = r.room_rules('http://' + self.headers['Host'], rid)
        self.send(200, (WEB / 'js/stone/apart.html').read_bytes(), KINDS['.html'], Content_Security_Policy=rules, X_DNS_Prefetch_Control='off')

    # ---- who asks
    def allowed(self):
        host = urlsplit('//' + (self.headers.get('Host') or '')).hostname
        if host not in LOCAL:
            raise Fault(403, 'this world answers only on this computer')
        if self.command == 'POST':
            origin = self.headers.get('Origin')
            if origin and origin != f'http://{self.headers.get("Host")}':
                raise Fault(403, 'this call came from another page')
            if stage.TRACK.fullmatch(self.path):
                if self.headers.get_content_type() != 'application/octet-stream':
                    raise Fault(415, 'send a recording as bytes')
            elif not (self.headers.get('Content-Type') or '').startswith('audio/wav' if LISTEN.fullmatch(self.path) else 'application/json'):
                raise Fault(415, 'send JSON')
        elif self.path.startswith(('/api', '/x')) and (self.headers.get('Sec-Fetch-Site') in ('cross-site', 'same-site') or self.headers.get('Origin') not in (None, f'http://{self.headers.get("Host")}')):
            raise Fault(403, 'this call came from another page')

    def raw(self, most: int) -> bytes:
        n = self.headers.get('Content-Length') or '0'
        if not n.isdigit() or int(n) > most:
            self.close_connection = True
            raise Fault(413, 'that is too much at once')
        return self.rfile.read(int(n))

    def body(self, most=MAX_BODY) -> dict:
        try:
            d = json.loads(self.raw(most) or b'{}')
        except (ValueError, RecursionError):
            raise Fault(400, 'this could not be read') from None
        if not isinstance(d, dict):
            raise Fault(400, 'this could not be read')
        return d

    def do(self, what):
        try:
            self.allowed()
            what()
        except Fault as e:
            self.json({'error': e.words, **({'retry_after': e.retry_after} if e.retry_after else {})}, e.code, **({'Retry_After': str(e.retry_after)} if e.retry_after else {}))
        except stage.Refused as e:
            self.json({'error': e.says}, e.code)
        except (promises.Refused, study.Refused) as e:
            self.json(e.body, e.code)
        except NotFound as e:
            self.json({'error': str(e)}, 404)
        except (ValueError, TypeError) as e:
            self.json({'error': str(e) if isinstance(e, ValueError) else 'this could not be read'}, 400)
        except No as e:
            self.json({'error': e.words, 'why': e.why}, e.code)
        except Busy as e:
            self.json({'error': str(e), 'retry_after': 5}, 429, Retry_After='5')
        except Refused as e:
            self.json({'error': e.words, **({'retry_after': e.retry_after} if e.retry_after else {})}, 503, **({'Retry_After': str(e.retry_after)} if e.retry_after else {}))
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as e:
            print(f'fault: {self.command} {self.path.split("?")[0]}: {type(e).__name__}: {e}', flush=True)
            self.close_connection = True
            try:
                self.json({'error': 'something went wrong in the server; its window says what'}, 500)
            except OSError:
                pass

    def do_GET(self):
        self.do(self.get)

    do_HEAD = do_GET

    def do_POST(self):
        self.do(self.post)

    def do_DELETE(self):
        self.json({'error': 'nothing is ended this way'}, 405, Allow='POST')

    # ---- the calls
    def music(self):
        if 'musichall' not in self.house.settings.get('world', 'realms'):
            raise Fault(404, 'this realm is closed')
        return self.house.stage

    def river(self):
        if 'thoth' not in self.house.settings.get('world', 'realms'):
            raise Fault(404, 'this realm is closed')
        return self.house.promises

    def get(self):
        u, w, h = urlsplit(self.path), self.house.world, self.house
        path, q = unquote(u.path), {k: v[0] for k, v in parse_qs(u.query).items()}
        if path in ('/', '/index.html'):
            return self.page()
        if path == '/x/stage':
            return self.json(self.music().all())
        if path == '/x/promises':
            return self.json(self.river().said())
        if path == '/x/study':
            return self.json(h.study.heads())
        if path.startswith('/x/study/'):
            return self.json(h.study.get(path.removeprefix('/x/study/')))
        if re.fullmatch(r'/assets/thoth/(?:stars-all|lion-(?:body|head|face|low|far))\.bin', path):
            return self.file(WEB, path[1:], {'.bin': 'application/octet-stream'})
        if m := stage.TRACK.fullmatch(path):
            return self.piece(*self.music().track(*m.groups()), tagged=True)
        if path == '/credits':
            return self.send(200, begin.credits(h.settings, h.figures.credits()).encode('utf-8'), KINDS['.html'])
        if path == '/mcp':
            return self.json({'error': 'agents speak to this address with POST: docs/HARNESS.md'}, 405, Allow='POST')
        if path == '/license':
            return self.send(200, (ROOT / 'LICENSE').read_bytes(), 'text/plain; charset=utf-8')
        if path == '/realm-licence':
            return self.send(200, (ROOT / 'realms' / 'REALM-LICENCE.md').read_bytes(), 'text/plain; charset=utf-8')
        m = re.fullmatch(r'/licence/([a-z0-9][a-z0-9_-]{0,39})', path)
        if m and (f := h.figures.licence(m.group(1))):                    # somebody who is not under the licence of the project
            return self.send(200, f.read_bytes(), 'text/plain; charset=utf-8')
        if path.startswith('/realms/'):
            if h.realms.room(path[8:].partition('/')[0]):                 # a fetched one is given out only into its own room
                raise Fault(404, 'there is nothing here')
            return self.file(h.settings.data / 'realms', path[8:], REALM_KINDS)
        if path.startswith('/apart/'):
            return self.apart(path[7:])
        if not path.startswith(('/api/', '/x/')):
            # a room has no origin of its own; the building blocks are given to it, and only when there is a realm that needs one
            return self.file(WEB, path.lstrip('/'), **(OPEN if self.headers.get('Origin') == 'null' and h.realms.any_apart() else {}))
        fixed = {
            '/api/meta': lambda: {'name': 'stone', 'spec': 1}, '/api/personas': lambda: {'personas': w.personas()}, '/api/design': lambda: json.loads((WEB / 'assets/design-tokens.json').read_text('utf-8')),
            '/api/realm/areas': lambda: {'areas': []}, '/api/sparks': lambda: {'sparks': w.quarry(q.get('persona', ''))}, '/api/events': lambda: {'events': []},
            '/api/search': lambda: w.search(q.get('q', '')[:200], q.get('persona', ''), q.get('status', '')),
            '/api/chat/status': lambda: {'enabled': True, 'available': {p: True for p in h.personas.all()}, 'max_len': MAX_WORDS},
            '/x/meta': lambda: {'version': 1, 'temple': True, 'identity': None, 'can_chat': True, 'can_write': True, 'tokens_injected': [], 'figures': h.figures.all(), 'homes': {}, 'switches': {'temples': True, 'study': True, 'breath': True, 'library': True, 'circle': True, 'companions': True, 'keys': 'musichall' in h.settings.get('world', 'realms')},
                                'alive': {'line': list(h.personas.all()), 'names': companion.ALIASES}, 'caller': 'here'},
            '/x/realms': h.realms.state, '/api/realm/network': lambda: helpers(h), '/x/breath': h.breath.said,
            '/x/overlay': h.art.overlay, '/x/find': lambda: dict(search.NOW), '/x/art': lambda: {**h.art.state(q.get('fresh') == '1'), 'pieces': h.art.all(q.get('persona', ''), q.get('session', ''))[:200]}, '/x/presence': h.dreams.presence, '/x/pulse': w.pulse, '/x/characters': lambda: {'characters': []}, '/x/productions': lambda: {'productions': []},
            '/x/forge': lambda: {'allowed': True, 'configured': bool(h.settings.get('ai', 'base_url')), 'reason': None if h.settings.get('ai', 'base_url') else 'not configured', 'personas': []},
            '/x/forge/status': self.forge, '/x/stones': lambda: {'stones': h.store.stones(q.get('all') == '1')}, '/x/tasks': lambda: {'tasks': h.store.tasks()[:100]}, '/x/begin': lambda: begin.state(h, q.get('fresh') == '1'),
            '/x/voice': lambda: h.voice.state(q.get('fresh') == '1'), '/x/sparks': lambda: {'sparks': h.sparks.shown(q.get('all') != '1', q.get('persona', ''))}, '/x/dreams': h.dreams.state, '/x/door': self.doorstep,
            '/x/circle': h.circles.all, '/x/library': h.library.shown, '/x/library/pulse': h.library.pulse, '/x/library/vault': h.library.vault,
            '/x/updates/services': h.updates.services,
            '/x/updates': h.updates.state, '/x/lessons': h.lessons.state, '/x/waiting': lambda: {'lessons': sum(x.get('state') == 'open' for x in h.lessons.all()), 'backup': b['trouble'] if (b := h.backups.state())['late'] else ''}, '/x/tidy': h.tidy.state, '/x/tidy/look': h.tidy.look, '/x/backup': h.backups.state, '/x/prompt': lambda: {'text': prompt(h.settings, 'http://' + self.headers['Host'])},
        }
        if path in fixed:
            return self.json(fixed[path]())
        m = re.fullmatch(r'/x/realms/([a-z0-9-]{1,40})/picture', path)
        if m and (f := h.realms.picture(m.group(1))):
            return self.send(200, f.read_bytes(), KINDS.get(f.suffix.lower(), 'image/jpeg'))
        m = re.fullmatch(r'/api/temple/([a-z0-9][a-z0-9_-]{0,39})', path)
        if m and (t := w.temple(m.group(1))):
            return self.json(t)
        m = re.fullmatch(r'/x/figures/([a-z0-9][a-z0-9_-]{0,39})/([^/]+)', path)
        if m and (f := h.figures.file(*m.groups())):
            return self.piece(*f, tagged=True)
        m = re.fullmatch(r'/x/temples/([a-z0-9][a-z0-9_-]{0,39})', path)
        if m:                                                             # most have none: that is an answer, not a fault
            card = h.figures.temple(m.group(1))
            if card and isinstance(card.get('doors'), list):
                realms = h.settings.get('world', 'realms')
                closed = ['house/' + pid for pid in ('thoth', 'celina') if pid not in realms]
                card['doors'] = [d for d in card['doors'] if not isinstance(d, dict) or d.get('to') not in closed]
            return self.json({'card': card})
        m = re.fullmatch(r'/api/stone/(\d{1,9})', path)
        if m:
            return self.json(w.stone(int(m.group(1))))
        m = re.fullmatch(r'/api/world/([a-z0-9][a-z0-9_-]{0,39})(?:/place/(pl-[0-9a-f]{8}))?', path)
        if m:
            g = w.ground(m.group(1))
            p = next((p for p in g['places'] if p['id'] == m.group(2)), None) if m.group(2) else g
            if p:
                return self.json(p)
        m = re.fullmatch(r'/api/voice/persona/([a-z0-9][a-z0-9_-]{0,39})', path)
        if m:
            return self.json(h.voice.info(m.group(1)))
        m = re.fullmatch(r'/x/voice/([a-z0-9][a-z0-9_-]{0,39})/sample', path)
        if m and (f := h.voice.of(m.group(1)).get('sample')):
            return self.send(200, f.read_bytes(), 'audio/wav')
        m = re.fullmatch(r'/x/circle/(ci-\d{10}-[0-9a-f]{8})', path)
        if m:
            return self.json(h.circles.get(m.group(1)))
        m = re.fullmatch(r'/x/library/(book|pic)/([0-9a-f]{12})', path)
        if m:
            return self.json(h.library.opened(m.group(2))) if m.group(1) == 'book' else self.send(200, *h.library.picture(m.group(2)))
        m = re.fullmatch(r'/x/art/(\d{10}-[0-9a-f]{6})(/file)?', path)
        if m:
            return self.piece(*h.art.file(m.group(1))) if m.group(2) else self.json(h.art.one(m.group(1)))
        m = re.fullmatch(r'/x/talks/([a-z0-9][a-z0-9_-]{0,39})', path)
        if m and h.personas.get(m.group(1)):
            return self.json({'talks': [{k: t[k] for k in ('id', 'at', 'last', 'turns', 'first')} for t in reversed(h.store.talks(m.group(1)))]})
        raise Fault(404, 'there is nothing here')

    def forge(self):
        c = self.house.check()
        if not c['ok']:
            return {'connected': False, 'reason': c['why'], 'detail': c['words']}
        return {'connected': True, 'at': time.time(), 'models': [self.house.world.counts(c['model'], c['host'])]}

    def doorstep(self) -> dict:
        s, h = self.house.settings.all(), self.house
        return {'open': s['door']['open'], 'talks': s['door']['talks'], 'books': s['door']['books'], 'hold_out': s['stones']['hold_out'], 'seen': h.door.seen(), 'waiting': len(h.door.waiting()), 'path': '/mcp', 'folder': '' if h.settings.inside else str(update.base()), 'inside': h.settings.inside}

    def agent(self):
        h = self.house
        if not h.settings.get('door', 'open'):
            raise Fault(404, 'the door of this world is shut: [door] open in settings.toml')
        by, mine = from_url(urlsplit(self.path).query, self.headers)
        try:
            m = json.loads(self.raw(MAX_BODY))
        except ValueError:
            return self.json({'jsonrpc': '2.0', 'id': None, 'error': {'code': -32700, 'message': 'Parse error'}}, 400)
        code, answer, by = h.door.handle(m, by, mine, self.headers)
        if answer is None:
            return self.send(code, b'', 'application/json')
        self.json(answer, code, **({'Mcp_Session_Id': session_name(by)} if isinstance(m, dict) and m.get('method') == 'initialize' else {}))

    def post(self):
        path, h = urlsplit(self.path).path, self.house
        if path == '/mcp':
            return self.agent()
        if LISTEN.fullmatch(self.path):
            return self.json(h.voice.listen(self.raw(MAX_HEAR)))
        if m := stage.TRACK.fullmatch(self.path):
            return self.json(self.music().upload(*m.groups(), self.headers.get('Content-Range'), self.raw(stage.PIECE)))
        if path == '/x/study':
            return self.json(h.study.act(self.body(study.BODY)))
        b = self.body()
        if path == '/x/stage':
            return self.json(self.music().do(b))
        if path == '/x/promises':
            return self.json(self.river().act(b))
        m = re.fullmatch(r'/api/chat/([a-z0-9][a-z0-9_-]{0,39})/(new|history|send)', path)
        if m:
            pid, act = m.groups()
            if not h.personas.get(pid):
                raise Fault(404, 'nobody of that name lives here')
            if act == 'new':
                return self.json({'session_id': h.store.new_session(pid), 'title': h.personas.get(pid)['name']})
            sid = str(b.get('session_id') or '')
            if act == 'history':
                return self.json({'session_id': sid, 'messages': h.talks.history(pid, sid)})
            try:
                files = chat_files.decode(b.get('attachments', []))
            except chat_files.Invalid as e:
                raise Fault(e.status, str(e)) from None
            sheet = companion.sheet(pid, b.get('here'), h.settings.get('world', 'realms'), h.personas.all()) if b.get('here') else ''
            return self.stream(pid, sid, b.get('text'), files, sheet)
        if path == '/x/union':
            return self.json(h.talks.union(str(b.get('persona') or ''), b.get('pair')))
        if path == '/x/stones':
            pid = str(b.get('persona') or '')
            if not h.personas.get(pid):
                raise Fault(404, 'nobody of that name lives here')
            if b.get('session'):
                h.store.chat_file(pid, str(b['session']))
            rooms = {r['id'] for r in h.world.rooms(h.personas.get(pid))}
            s = h.store.add_stone(str(b.get('claim') or ''), pid, room=b['room'] if b.get('room') in rooms else '', tier=str(b.get('tier') or 'ordinary'), confidence=float(b.get('confidence', 0.6)), unresolved=bool(b.get('unresolved')),
                                  session=str(b.get('session') or ''), melt=[int(i) for i in b.get('melt') or []][:12], melt_claims=b.get('melt_claims'))
            best = h.world.strongest()
            return self.json({**h.tell(s), 'strongest': bool(best and best['id'] == s['id'])})
        m = re.fullmatch(r'/x/stones/(\d{1,9})', path)
        if m:
            return self.json(h.tell(h.store.work_stone(int(m.group(1)), str(b.get('do')), b.get('words') or '', tier=b.get('tier'), confidence=b.get('confidence'))))
        if path == '/x/tasks':
            return self.json(h.talks.hand_over(str(b.get('persona') or ''), str(b.get('words') or ''), str(b.get('by') or '')))
        if path == '/x/sparks':
            return self.json(h.sparks.hold_out(str(b.get('persona') or ''), str(b.get('kind') or 'stone'), str(b.get('claim') or ''), b.get('stones') or [], str(b.get('why') or ''), 'agent', str(b.get('by') or 'an agent')))
        m = re.fullmatch(r'/x/sparks/([0-9a-f-]{8,40})', path)
        if m:
            r = h.sparks.decide(m.group(1), str(b.get('do')), str(b.get('words') or ''), b.get('room') or '', b.get('tier') or '', b.get('confidence'))
            best = h.world.strongest() if r.get('stone') else None
            return self.json({**r, **({'stone': {**h.tell(r['stone']), 'strongest': bool(best and best['id'] == r['stone']['id'])}} if r.get('stone') else {})})
        if path == '/x/breath':
            return self.json(h.breath.act(b))
        if path == '/x/circle/new':
            return self.json(h.circles.new(b))
        m = re.fullmatch(r'/x/circle/(ci-\d{10}-[0-9a-f]{8})/(invite|leave|close|stop|heard|say|go)', path)
        if m:
            return self.circle(m.group(1), m.group(2), b)
        if path == '/x/library/find':
            return self.json({'books': h.library.find(str(b.get('q') or ''))})
        if path == '/x/library/vault':
            return self.json(h.library.set(b))
        if path == '/x/backup':
            return self.json(h.backups.set(b))
        if path == '/x/backup/now':
            return self.json(h.backups.now())
        if path == '/x/backup/back':
            return self.json(h.backups.back(str(b.get('id') or '')))
        if path == '/x/updates/look':
            return self.json(h.updates.look())
        if path == '/x/updates/services':
            if b:
                raise ValueError('Service choices can only be configured on the Docker host.')
            return self.json(h.updates.retry_services())
        if path == '/x/updates/take':
            return self.json(h.updates.take(str(b.get('commit') or '')))
        if path == '/x/updates/back':
            return self.json(h.updates.back())
        if path == '/x/updates/realms':
            return self.json(h.updates.realms())
        if path == '/x/realms/look':
            return self.json(h.realms.look(str(b.get('link') or '')[:400]))
        if path == '/x/realms/take':
            return self.json({**h.realms.take(str(b.get('look') or '')), **h.realms.state()})
        if path == '/x/realms/list':
            return self.json({'shared': h.realms.ask_list()})
        m = re.fullmatch(r'/x/realms/([a-z0-9][a-z0-9-]{0,39})/drop', path)
        if m:
            return self.json({**h.realms.drop(m.group(1)), **h.realms.state()})
        m = re.fullmatch(r'/x/alive/([a-z0-9][a-z0-9_-]{0,39})/send', path)
        if m:
            if not h.personas.get(m.group(1)):
                raise Fault(404, 'nobody of that name lives here')
            return self.aside(m.group(1), b.get('text'))
        if path == '/x/dreams':
            d = h.dreams.set(b)
            h.lessons.watch()                                             # from now on, and not from before
            return self.json(d)
        if path == '/x/dreams/page-back':
            return self.json(h.dreams.page_back(str(b.get('id') or '')))
        if path == '/x/lessons':
            return self.json(h.lessons.teach(str(b.get('persona') or ''), str(b.get('words') or '')))
        if path == '/x/lessons/look':
            if not h.check()['ok']:
                raise Fault(503, h.check()['words'] or 'No model answers just now.')
            threading.Thread(target=h.lessons.night, kwargs={'night': False}, daemon=True).start()
            return self.json(h.lessons.state())
        m = re.fullmatch(r'/x/lessons/(\d{10}-[0-9a-f]{6})', path)
        if m:
            return self.json(h.lessons.decide(m.group(1), str(b.get('do')), str(b.get('words') or '')))
        if path == '/x/tidy':
            return self.json(h.tidy.set(b))
        m = re.fullmatch(r'/x/tidy/(do|no)', path)
        if m:
            return self.json(getattr(h.tidy, m.group(1))([str(k) for k in b.get('keys') or []][:500]))
        if path == '/x/tidy/night':
            h.tidy.night('hand')
            return self.json(h.tidy.state())
        if path == '/x/tidy/back':
            return self.json(h.tidy.back(str(b.get('night') or ''), str(b.get('key') or ''), str(b.get('since') or '')))
        if path == '/x/dreams/begin':
            if not h.check()['ok']:
                raise Fault(503, h.check()['words'] or 'No model answers just now.')
            return self.json({'dreaming': h.dreams.begin([str(b['persona'])] if b.get('persona') else [p for p in h.personas.all() if h.dreams.due(p, time.time())])})
        m = re.fullmatch(r'/x/memory/([a-z0-9][a-z0-9_-]{0,39})', path)
        if m:
            return self.json({'page': h.dreams.write_page(m.group(1), str(b.get('text') or ''))})
        if path == '/x/door':
            for part, keys in (('door', ('open', 'talks', 'books')), ('stones', ('hold_out',))):
                new = {k: b[k] for k in keys if isinstance(b.get(k), bool)}
                if new:
                    h.settings.set(part, **new)
            return self.json(self.doorstep())
        m = re.fullmatch(r'/api/voice/([a-z0-9][a-z0-9_-]{0,39})/speak', path)
        if m:
            return self.sound(*h.voice.speak(m.group(1), b.get('text')))
        if path == '/x/voice':
            return self.json(h.voice.set(b))
        m = re.fullmatch(r'/x/voice/([a-z0-9][a-z0-9_-]{0,39})/(design|keep|forget)', path)
        if m:
            pid, act = m.groups()
            return self.json(h.voice.forget(pid) if act == 'forget' else getattr(h.voice, act)(pid, b))
        if path == '/x/art':
            return self.json(h.art.set(b))
        if path == '/x/art/workflow':
            return self.json(h.art.take_flow(str(b.get('kind') or 'picture'), b.get('workflow')))
        if path == '/x/art/make':
            return self.json(h.art.begin(str(b.get('persona') or ''), str(b.get('words') or ''), str(b.get('kind') or 'picture'), 'person'))
        m = re.fullmatch(r'/x/art/(\d{10}-[0-9a-f]{6})', path)
        if m:
            return self.json(h.art.do(m.group(1), str(b.get('do'))))
        if path == '/x/find':
            return self.json(search.find(h.settings, b['what'] if b.get('what') in ('voice', 'art') else 'mind', str(b.get('where') or 'here')[:300]))
        m = re.fullmatch(r'/x/begin/(world|ai|persona|done)', path)
        if m:
            return self.json(getattr(begin, m.group(1))(h, b))
        raise Fault(404, 'there is nothing here')

    def sound(self, rate: int, it):
        self.close_connection = True
        try:
            self.send_response(200)
            for k, v in {**GUARD, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Connection': 'close', 'X-Audio-Sample-Rate': str(rate)}.items():
                self.send_header(k, v)
            self.end_headers()
            for x in it:
                self.wfile.write(x)
                self.wfile.flush()
        except OSError:
            pass                                                          # hushed, or the voice broke off: the page goes on with the words
        finally:
            it.close()

    def words(self, text) -> str:
        if not isinstance(text, str) or not text.strip():
            raise Fault(400, 'say something')
        if len(text) > MAX_WORDS:
            raise Fault(413, f'{MAX_WORDS} letters at once at most')
        return text.strip()

    def emit(self, name, data):
        self.wfile.write(f'event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n'.encode('utf-8'))
        self.wfile.flush()

    def events(self):
        try:
            self.send_response(200)
            for k, v in {**GUARD, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'Connection': 'close', 'X-Accel-Buffering': 'no'}.items():
                self.send_header(k, v)
            self.end_headers()
        except OSError:
            pass                                                          # nobody listens any more: the turn notices it by itself and gives the talk back

    def aside(self, pid: str, text):
        """One answer outside of every talk: the sentences of a breathing round."""
        text, h = self.words(text), self.house
        p, name = h.talks.begin_aside(pid)
        self.close_connection = True
        self.events()
        h.talks.aside(p, name, text, self.emit)

    def circle(self, cid: str, act: str, b: dict):
        """A talk of several (server/circle.py): `say` and `go` are streams, everything else answers with the record."""
        got = getattr(self.house.circles, act)(cid, b)
        if act not in ('say', 'go'):
            return self.json(got)
        self.close_connection = True
        self.events()
        got(self.emit, self.beat)

    def beat(self):
        self.wfile.write(b': still here\n\n')
        self.wfile.flush()

    def stream(self, pid: str, sid: str, text, files=(), sheet=''):
        if files and isinstance(text, str) and not text.strip():
            text = 'Please review the attached files.'
        text = self.words(text)
        h, new = self.house, not self.house.store.history(pid, sid)
        p, h.spoke = h.talks.begin(pid, sid), time.time()
        self.close_connection, emit = True, self.emit

        def first(name, data):
            if name == 'typing':                                          # the words are kept by now: this talk has its ground
                spot = next((x for x in h.world.places(pid) if x['id'] == 'pl-' + sid.rsplit('-', 1)[1]), None)
                if spot:
                    emit('place', {'action': 'new' if new else 'stay', 'place': spot['id'], 'place_view': spot})
            emit(name, data)
        self.events()
        h.talks.turn(p, sid, text, first, files, sheet=sheet)


class Server(ThreadingHTTPServer):
    daemon_threads, allow_reuse_address, request_queue_size = True, True, 64

    def handle_error(self, request, client_address):
        pass


def serve(home: Path, port: int | None = None) -> Server:
    """A world on a port; call .serve_forever()."""
    house = House(home)
    bad = house.settings.faults()
    if bad:
        raise ValueError('\n'.join(bad))
    house.talks.pick_up()
    house.art.pick_up()
    host = house.settings.get('server', 'host')
    handler = type('H', (Handler,), {'house': house})
    s = Server(('0.0.0.0' if house.settings.inside else '127.0.0.1' if host in ('localhost', '::1') else host, house.settings.get('server', 'port') if port is None else port), handler)
    s.house = house
    threading.Thread(target=house.nights, daemon=True).start()
    return s
