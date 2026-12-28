"""ART: pictures and short films that the personas make, when they are asked for one and when they have dreamed.  Off until it is switched on.

    data/art/<id>.json        { persona, kind: picture | film, words, from: talk | task | dream | person, session, dream, task, at, state, by, file, error, hung }
    data/art/<id>.png ...     the piece itself
    data/art/picture.workflow.json, film.workflow.json      for ComfyUI: the person's own workflow in its API format, if there is one

A model asks for one the way it holds out a thought: with a last line  [[picture: what is to be seen]]  that server/sparks.py takes out of the answer.
Whatever stands at [art] url makes it (server/connect/pictures.py): one after the other, and nobody waits for it.  What a dream leaves behind hangs in
the temple of whoever dreamed it; the rest is hung there when the person wants it (docs/ART.md)."""
from __future__ import annotations

import json
import re
import secrets
import threading
import time

from .connect import Refused, pictures
from .places import short
from .store import NotFound, put

KINDS = {'picture': 'painting', 'film': 'screen'}                     # and what each is in the world
NAME = re.compile(r'\d{10}-[0-9a-f]{6}')
SUFFIX = {'.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm'}
URL = re.compile(r'^https?://[^\s/@]+(/\S*)?$')
LONGEST, MOST_WAITING, MOST_HUNG = 1500, 12, 8
MAY = """You can make {what}. When the person asks you for one ({such}), say in a sentence what you will make, and put one last line under your answer, exactly in this form:
{forms}
The word before the colon stays as it is. After the colon, in English whatever language you speak, two to four concrete sentences, as to a painter who knows nothing of this talk: what is seen, where, in which light, and in what manner (a photograph, oil on canvas, an engraving, a render). The person sees the finished piece under your answer; so do not speak of the line, and do not claim to see the piece yourself. Only when you are asked for one."""
MADE = 'You have made these in this talk already:'
DREAMED = """
And last of all, paint it: one more line of its own, exactly in this form:
[[{kind}: what is to be seen]]
In English, in two to four concrete sentences, as to a painter who knows nothing of you: one {image} that holds what the day was about, the way a dream shows it; the place, the things, the light, the manner of painting. Not a list, no writing in it, no names, and nothing by which a stranger could tell who the person is."""


class Art:
    def __init__(self, settings, personas, store):
        self.settings, self.personas, self.store = settings, personas, store
        self.lock, self.busy, self.gone = threading.RLock(), False, set()
        self._seen: dict = {}

    @property
    def folder(self):
        return self.store.data / 'art'

    # ---- who makes them
    def base(self, kind='picture') -> str:
        s = self.settings.all()['art']
        return ((s['film_url'].strip() if kind == 'film' else '') or s['url'].strip()).rstrip('/')

    def _key(self, kind: str) -> str:
        """The key goes with its address: films made at the address for pictures use the one for pictures."""
        f = self.settings.path('secrets/film.key') if kind == 'film' and self.settings.get('art', 'film_url').strip() else self.settings.path(self.settings.get('art', 'key_file') or 'secrets/art.key')
        try:
            return f.read_text('utf-8').strip()
        except OSError:
            return ''

    def maker(self, kind='picture'):
        s = self.settings.all()['art']
        model = s['film_model' if kind == 'film' else 'model'].strip()
        return pictures.at(self.base(kind), reach=self.settings.reach, key=self._key(kind), model='' if model.lower() == 'auto' else model, size=s['size'], flow=self.flow(kind), timeout=float(s['timeout']))

    def flow(self, kind: str) -> dict | None:
        try:
            return json.loads((self.folder / f'{kind}.workflow.json').read_text('utf-8'))
        except (OSError, ValueError):
            return None

    def may(self, kind='picture') -> bool:
        """Is this switched on, and is there an address that could do it?  (Whether it answers is seen when it is asked.)"""
        return bool(self.settings.get('art', 'make') and self.base(kind) and (kind == 'picture' or self.settings.get('art', 'film_url').strip() or self.flow('film') or self.settings.get('art', 'film_model').strip().lower() not in ('', 'auto')))

    def look(self, kind='picture', fresh=False) -> dict:
        """{ ok, words, what, models }: asked again after twenty seconds."""
        with self.lock:
            at, d = self._seen.get(kind, (0.0, None))
        if d and not fresh and time.monotonic() - at < 20:
            return d
        if not self.base(kind):
            d = {'ok': False, 'words': '', 'what': '', 'models': []}
        else:
            try:
                d = self.maker(kind).look(kind)
            except Refused as e:
                d = {'ok': False, 'words': e.words, 'what': '', 'models': []}
        with self.lock:
            self._seen[kind] = time.monotonic(), d
        return d

    # ---- what a model is told
    def told(self, session='') -> str:
        if not self.may():
            return ''
        film = self.may('film')
        text = MAY.format(what='pictures and short films' if film else 'pictures', such='a picture, a painting, a drawing, a render, a design' + (', a film' if film else ''),
                          forms='[[picture: what is to be seen]]' + ('\nor, only for a film, with what moves in it:\n[[film: what is to be seen, and what happens]]' if film else ''))
        made = [x for x in self.all(session=session) if x['state'] != 'failed'][:6] if session else []
        return text + (f'\n{MADE}\n' + '\n'.join(f'- {x["words"][:200]}' for x in reversed(made)) if made else '')

    def after_dream(self) -> str:
        """'picture', 'film' or '': what a dream leaves behind."""
        kind = self.settings.get('art', 'dreams')
        return kind if kind in KINDS and self.may(kind) else ''

    def dream_line(self) -> str:
        kind = self.after_dream()
        return DREAMED.format(kind=kind, image='image' if kind == 'picture' else 'short scene, with what moves in it,') if kind else ''

    def take(self, marks: list, persona: str, source: str, **where) -> list[dict]:
        """What a model asked for in its own lines."""
        out = []
        for kind, _, words in marks:
            if kind in KINDS and len(out) < 2:
                kind = kind if self.may(kind) else 'picture'
                try:
                    out.append(self.begin(persona, words, kind, source, **where))
                except (ValueError, NotFound):
                    continue
        return out

    # ---- the pieces
    def all(self, persona='', session='') -> list[dict]:
        """The newest first."""
        out = []
        for f in self.folder.glob('*.json') if self.folder.is_dir() else ():
            if not NAME.fullmatch(f.stem):
                continue
            try:
                x = self.store._read(f, json.loads)
                if isinstance(x, dict) and x.get('kind') in KINDS and (not persona or x.get('persona') == persona) and (not session or x.get('session') == session):
                    out.append({**x, 'id': f.stem})
            except (OSError, ValueError):
                continue
        return sorted(out, key=lambda x: (-float(x.get('at') or 0), x['id']))

    def one(self, aid: str) -> dict:
        x = next((x for x in self.all() if x['id'] == aid), None)
        if not x:
            raise NotFound('there is no such piece')
        return x

    def file(self, aid: str):
        """(path, kind of file)"""
        x = self.one(aid)
        f = self.folder / str(x.get('file') or '-')
        if x['state'] != 'done' or f.suffix not in SUFFIX or f.name != aid + f.suffix or not f.is_file():
            raise NotFound('it is not finished')
        return f, SUFFIX[f.suffix]

    def _put(self, x: dict) -> dict:
        put(self.folder / f'{x["id"]}.json', {k: v for k, v in x.items() if k != 'id'})
        return x

    def begin(self, persona: str, words: str, kind='picture', source='person', session='', dream='', task='') -> dict:
        words = ' '.join(str(words).split()).strip(' *_`"“”')[:LONGEST]
        if persona and not self.personas.get(persona):
            raise NotFound('nobody of that name lives here')
        if kind not in KINDS or not self.may(kind):
            raise ValueError('Nobody can make films here yet: Your world, Art.' if kind == 'film' else 'Nobody can make pictures here yet: Your world, Art.')
        if len(words) < 3:
            raise ValueError('Say what is to be seen.')
        with self.lock:
            if sum(x['state'] in ('waiting', 'working') for x in self.all()) >= MOST_WAITING:
                raise ValueError('Twelve pieces are waiting already. One moment.')
            x = self._put({'id': f'{int(time.time()):010d}-{secrets.token_hex(3)}', 'persona': persona, 'kind': kind, 'words': words, 'from': source, 'session': session, 'dream': dream, 'task': task, 'at': round(time.time(), 3), 'state': 'waiting', 'hung': source == 'dream'})
            if not self.busy:
                self.busy = True
                threading.Thread(target=self._work, daemon=True).start()
        return x

    def _work(self) -> None:
        while True:
            with self.lock:
                x = next((x for x in reversed(self.all()) if x['state'] == 'waiting'), None)
                if not x:
                    self.busy = False
                    return
                self._put({**x, 'state': 'working'})
            self._make(x)

    def _make(self, x: dict) -> None:
        aid, got = x['id'], {'state': 'failed', 'error': 'It failed.'}
        try:
            style = self.settings.get('art', 'style').strip()
            data, by = self.maker(x['kind']).make(x['kind'], x['words'] + (f'\n{style}' if style else ''), lambda: aid in self.gone)
            end = pictures.suffix(data)
            if end not in SUFFIX or (x['kind'] == 'film') != (end in ('.mp4', '.webm', '.gif')):
                raise Refused('bad answer', 'What came back is no film.' if x['kind'] == 'film' else 'What came back is no picture.')
            with self.lock:
                if aid not in self.gone:
                    (self.folder / (aid + end)).write_bytes(data)
            got = {'state': 'done', 'file': aid + end, 'by': by}
            if wide := pictures.shape(data):
                got |= {'w': wide[0], 'h': wide[1]}
        except Refused as e:
            got = {'state': 'failed', 'error': e.words}
        except Exception as e:
            print(f'art: {type(e).__name__}: {e}', flush=True)
            got = {'state': 'failed', 'error': f'It failed ({type(e).__name__}).'}
        with self.lock:
            if aid in self.gone:
                self.gone.discard(aid)
            else:
                self._put({**self.one(aid), **got, 'ended': round(time.time(), 3)})

    def do(self, aid: str, do: str) -> dict:
        """What the person does with a piece: again, hang, take down, let go."""
        with self.lock:
            x = self.one(aid)
            if do == 'again':
                return self.begin(x['persona'], x['words'], x['kind'], x['from'], session=x.get('session', ''), dream=x.get('dream', ''), task=x.get('task', ''))
            if do in ('hang', 'take down'):
                return self._put({**x, 'hung': do == 'hang'})
            if do == 'let go':
                if x['state'] == 'working':
                    self.gone.add(aid)
                for f in (self.folder / f'{aid}{end}' for end in ('.json', *SUFFIX)):
                    f.unlink(missing_ok=True)
                return {'id': aid, 'state': 'let go'}
        raise ValueError('do: again, hang, take down or let go')

    def pick_up(self) -> None:
        """What a stop of the server cut short."""
        for x in self.all():
            if x['state'] in ('waiting', 'working'):
                self._put({**x, 'state': 'failed', 'error': 'The server was stopped before this was done.', 'ended': round(time.time(), 3)})

    # ---- where they hang
    def title(self, x: dict) -> str:
        return ('A dream, ' + time.strftime('%d.%m.%Y', time.localtime(x['at']))) if x['from'] == 'dream' else short(x['words'], 60)

    def overlay(self) -> dict:
        """The exhibits of each temple, the newest first, in the shape the world's builder reads."""
        scopes: dict = {}
        for x in self.all():
            here = scopes.setdefault('temple:' + x['persona'], {'structures': [], 'exhibits': []})['exhibits'] if x['persona'] and x.get('hung') and x['state'] == 'done' else None
            if here is not None and len(here) < MOST_HUNG:
                here.append({'id': 'art-' + x['id'], 'kind': KINDS[x['kind']] if not x['file'].endswith('.gif') else 'painting', **({'small': True} if x['kind'] == 'film' else {}), **({'w': x['w'], 'h': x['h']} if 'w' in x else {}), 'media': f'/x/art/{x["id"]}/file', 'title': self.title(x), 'caption': x['words'], 'by': x['persona'], 'created_at': x['at']})
        return {'scopes': scopes}

    # ---- the settings
    def state(self, fresh=False) -> dict:
        s = self.settings.all()['art']
        flows = {}
        for k in KINDS:
            f = self.flow(k)
            flows[k] = pictures.about(f) if f else None
        return {**{k: s[k] for k in ('make', 'dreams', 'url', 'film_url', 'model', 'film_model', 'size', 'style')}, 'has_key': bool(self._key('picture')), 'has_film_key': bool(s['film_url'].strip() and self._key('film')), 'inside': self.settings.inside,
                'may': {k: self.may(k) for k in KINDS}, 'flows': flows, 'check': {'picture': self.look('picture', fresh), 'film': self.look('film', fresh) if s['film_url'].strip() else None}}

    def set(self, b: dict) -> dict:
        s, new = self.settings.all()['art'], {}
        if isinstance(b.get('make'), bool):
            new['make'] = b['make']
        if b.get('dreams') in ('', *KINDS):
            new['dreams'] = b['dreams']
        for k in ('url', 'film_url'):
            if k in b:
                new[k] = str(b[k] or '').strip().rstrip('/')
                if new[k] and not URL.match(new[k]):
                    raise ValueError('An address should look like http://127.0.0.1:8188 or https://api.openai.com/v1')
        for k in ('model', 'film_model'):
            if k in b:
                new[k] = ' '.join(str(b[k] or 'auto').split())[:200]
        if 'style' in b:
            new['style'] = ' '.join(str(b['style'] or '').split())[:400]
        if b.get('size'):
            if not re.fullmatch(r'\d{3,4}x\d{3,4}', str(b['size'])):
                raise ValueError('A size looks like 1024x1024.')
            new['size'] = str(b['size'])
        if new.get('make') and not new.get('url', s['url']):
            raise ValueError('Where are the pictures made? An address is missing.')
        where = {'key': ('url', self.settings.path(s['key_file'] or 'secrets/art.key')), 'film_key': ('film_url', self.settings.path('secrets/film.key'))}
        moved = {k: new.get(u, s[u]) != s[u] for k, (u, _) in where.items()}
        if new:
            self.settings.set('art', **new)
        for k, (_, f) in where.items():
            if isinstance(b.get(k), str) and b[k].strip():
                self.settings.keep_secret(f, b[k].strip())
            elif moved[k] and f.is_file():
                f.unlink()                                                             # a key belongs to the address it was given for
        with self.lock:
            self._seen.clear()
        return self.state(True)

    def take_flow(self, kind: str, flow) -> dict:
        """The person's own ComfyUI workflow, or None to go back to the plain one."""
        if kind not in KINDS:
            raise ValueError('kind: picture or film')
        f = self.folder / f'{kind}.workflow.json'
        if flow is None:
            f.unlink(missing_ok=True)
        else:
            pictures.about(flow)                                                       # says in plain words why it would not do
            put(f, flow)
        with self.lock:
            self._seen.clear()
        return self.state()
