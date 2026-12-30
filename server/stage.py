"""What the owner played in the Music Hall and chose to keep: golden discs, albums, and the music he gave to places (docs/MUSIC-HALL.md; tests/test_stage.py).

    <data>/stage/                       folders 700, files 600
        rec/rc-1a2b3c4d/info.json       title, length, key, sounds, which look
                        sound.wav  cover.jpg  notes.json  film.webm | film.mp4       (while one arrives: <name>.part)
        shelf.json                      { albums: [{ id, title, songs }], themes: { <place>: { kind, id, loop } } }, written whole beside itself and renamed

    GET  /x/stage                       all of it, without the files
    GET  /x/stage/{rec}/{track}         one file, in parts if asked (Range)
    POST /x/stage                       one JSON word: { do: 'lay' | 'done' | 'name' | 'drop' | 'album' | 'album-drop' | 'theme' }
    POST /x/stage/{rec}/{track}         a piece of a file: Content-Type application/octet-stream, Content-Range: bytes <from>-<to>/<whole>, at most PIECE bytes, one after the other

Only the local world can access the shelf. Dropping a recording deletes its files.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import threading
import time
from pathlib import Path

SPEC = 'philosophers-stone/stage@1'
REC, ALBUM, PLACE = re.compile(r'rc-[0-9a-f]{8}\Z'), re.compile(r'al-[0-9a-f]{8}\Z'), re.compile(r'[a-z0-9-]{1,40}\Z')
MB = 1 << 20
MOST = {'sound.wav': 120 * MB, 'film.webm': 700 * MB, 'film.mp4': 700 * MB, 'cover.jpg': 2 * MB, 'notes.json': 4 * MB}
TYPES = {'sound.wav': 'audio/wav', 'film.webm': 'video/webm', 'film.mp4': 'video/mp4', 'cover.jpg': 'image/jpeg', 'notes.json': 'application/json'}
TRACK = re.compile(r'/x/stage/(rc-[0-9a-f]{8})/(' + '|'.join(map(re.escape, TYPES)) + ')')
PIECE, RECORDS, ALBUMS, SONGS, ALL, SPARE = 4 * MB, 200, 40, 40, 4 << 30, 512 * MB      # SPARE: so much of the disk stays free for the rest of the house
STALE = 6 * 3600                                          # a recording that was never finished is swept away after this
CONTROL = re.compile('[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff\ud800-\udfff]')
BEGINS = {'sound.wav': lambda b: b[:4] == b'RIFF' and b[8:12] == b'WAVE', 'film.webm': lambda b: b[:4] == b'\x1a\x45\xdf\xa3', 'film.mp4': lambda b: b[4:8] == b'ftyp', 'cover.jpg': lambda b: b[:3] == b'\xff\xd8\xff',
          'notes.json': lambda b: b[:1] == b'{'}


class Refused(Exception):
    def __init__(self, code, says):
        super().__init__(says)
        self.code, self.says = code, says


def words(s, most, default=''):
    return re.sub(r'\s+', ' ', CONTROL.sub(' ', s)).strip()[:most].strip() if isinstance(s, str) else default


def number(v, lo, hi, default=None):
    return min(hi, max(lo, float(v))) if type(v) in (int, float) and v == v and abs(v) < 1e12 else default


class Stage:
    def __init__(self, app, spare=SPARE, most=ALL):
        self.app, self.spare, self.most, self.lock = app, spare, most, threading.RLock()

    # -- the folder ------------------------------------------------------------------------------------
    @property
    def dir(self):
        return Path(self.app.data) / 'stage'

    def _make(self, p):
        for d in (self.dir.parent, self.dir, self.dir / 'rec', p):
            if d.is_symlink():
                raise Refused(400, 'the recording folder must be inside this world')
            if not d.is_dir():
                d.mkdir(mode=0o700, exist_ok=True)

    def _write(self, path, obj):
        tmp = path.with_name(path.name + '.new')
        with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600), 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)

    def _read(self, path):
        try:
            with open(path, encoding='utf-8') as f:
                got = json.load(f)
            return got if isinstance(got, dict) else None
        except (OSError, ValueError, RecursionError):
            return None

    def shelf(self, change=False):
        got = self._read(self.dir / 'shelf.json')
        if got is None and change and (self.dir / 'shelf.json').exists():      # what cannot be read is never written over
            raise Refused(500, 'the shelf of albums cannot be read; nothing was changed')
        got = got or {}
        albums = [a for a in got.get('albums', []) if isinstance(a, dict) and ALBUM.match(str(a.get('id')))] if isinstance(got.get('albums'), list) else []
        themes = {k: v for k, v in got.get('themes', {}).items() if PLACE.match(k) and isinstance(v, dict)} if isinstance(got.get('themes'), dict) else {}
        return {'albums': albums, 'themes': themes}

    def _folders(self):
        try:
            return [p for p in (self.dir / 'rec').iterdir() if REC.match(p.name) and p.is_dir() and not p.is_symlink()]
        except OSError:
            return []

    @staticmethod
    def _files(p):
        out = {}
        for name in MOST:
            try:
                out[name] = (p / name).stat().st_size
            except OSError:
                pass
        return out

    def used(self):
        n = 0
        for p in self._folders():
            for f in p.iterdir():
                try:
                    n += f.stat().st_size
                except OSError:
                    pass
        return n

    def record(self, rec):
        p = self.dir / 'rec' / rec
        info = self._read(p / 'info.json')
        if not info:
            return None
        return {**info, 'id': rec, 'files': self._files(p)}

    def all(self):
        with self.lock:
            now, records = time.time(), []
            for p in self._folders():
                r = self.record(p.name)
                if r and r.get('done'):
                    records.append(r)
                else:
                    try:                                  # begun and never finished
                        if now - p.stat().st_mtime > STALE:
                            shutil.rmtree(p, ignore_errors=True)
                    except OSError:
                        pass
            records.sort(key=lambda r: (str(r.get('made')), r['id']))
            return {'spec': SPEC, 'records': records, **self.shelf(), 'room': {'used': self.used(), 'most': self.most, 'records': RECORDS, 'piece': PIECE, 'limits': MOST}}

    # -- his words ---------------------------------------------------------------------------------------
    def do(self, body):
        what = body.get('do')
        fn = {'lay': self._lay, 'done': self._done, 'name': self._name, 'drop': self._drop, 'album': self._album, 'album-drop': self._album_drop, 'theme': self._theme}.get(what) if isinstance(what, str) else None
        if not fn:
            raise Refused(400, 'do: lay, done, name, drop, album, album-drop or theme')
        with self.lock:
            return fn(body)

    def _rec(self, body, done=True):
        rec = body.get('id')
        r = self.record(rec) if isinstance(rec, str) and REC.match(rec) else None
        if not r or (done and not r.get('done')):
            raise Refused(404, 'no such recording')
        return r

    def _keep(self, r):
        self._write(self.dir / 'rec' / r['id'] / 'info.json', {k: v for k, v in r.items() if k not in ('files', 'id')})

    def _lay(self, b):
        if len(self._folders()) >= RECORDS:
            raise Refused(409, 'the hall holds %d recordings; take one down first' % RECORDS)
        title, seconds = words(b.get('title'), 80), number(b.get('seconds'), 0, 3600)
        if not title or not seconds:
            raise Refused(400, 'a recording has a title and a length')
        rec = 'rc-' + secrets.token_hex(4)
        self._make(self.dir / 'rec' / rec)
        sounds = [words(s, 60) for s in b.get('sounds', []) if isinstance(s, str)][:12] if isinstance(b.get('sounds'), list) else []
        r = {'id': rec, 'spec': SPEC, 'title': title, 'made': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'seconds': round(seconds, 2), 'bpm': number(b.get('bpm'), 20, 400), 'key': words(b.get('key'), 20), 'sounds': sounds,
             'look': words(b.get('look'), 20), 'done': False}
        self._keep(r)
        return {'ok': True, 'id': rec}

    def _done(self, b):
        r = self._rec(b, done=False)
        if not {'sound.wav', 'cover.jpg'} <= set(r['files']):
            raise Refused(409, 'the sound and the cover have not arrived')
        r['done'] = True
        self._keep(r)
        return {'ok': True, 'record': self.record(r['id'])}

    def _name(self, b):
        r, title = self._rec(b), words(b.get('title'), 80)
        if not title:
            raise Refused(400, 'a recording has a title')
        r['title'] = title
        self._keep(r)
        return {'ok': True, 'record': r}

    def _drop(self, b):
        r = self._rec(b, done=False)
        s = self.shelf(True)
        shutil.rmtree(self.dir / 'rec' / r['id'])
        for a in s['albums']:
            a['songs'] = [x for x in a.get('songs', []) if x != r['id']]
        gone = {a['id'] for a in s['albums'] if not a['songs']}
        s['albums'] = [a for a in s['albums'] if a['songs']]
        s['themes'] = {k: v for k, v in s['themes'].items() if v.get('id') != r['id'] and v.get('id') not in gone}
        self._write(self.dir / 'shelf.json', s)
        return {'ok': True, **s}

    def _album(self, b):
        s, title, aid = self.shelf(True), words(b.get('title'), 80), b.get('id')
        have, songs = {p.name for p in self._folders() if (self.record(p.name) or {}).get('done')}, []
        for x in b.get('songs') if isinstance(b.get('songs'), list) else []:
            if isinstance(x, str) and x in have and x not in songs:
                songs.append(x)
        if not title or not songs or len(songs) > SONGS:
            raise Refused(400, 'an album has a title and one to %d songs of the hall' % SONGS)
        old = next((a for a in s['albums'] if a['id'] == aid), None)
        if aid is not None and not old:
            raise Refused(404, 'no such album')
        if not old:
            if len(s['albums']) >= ALBUMS:
                raise Refused(409, 'the hall holds %d albums' % ALBUMS)
            old = {'id': 'al-' + secrets.token_hex(4)}
            s['albums'].append(old)
        old.update(title=title, songs=songs)
        self._make(self.dir / 'rec')
        self._write(self.dir / 'shelf.json', s)
        return {'ok': True, 'id': old['id'], **s}

    def _album_drop(self, b):
        s, aid = self.shelf(True), b.get('id')
        if not any(a['id'] == aid for a in s['albums']):
            raise Refused(404, 'no such album')
        s['albums'] = [a for a in s['albums'] if a['id'] != aid]
        s['themes'] = {k: v for k, v in s['themes'].items() if v.get('id') != aid}
        self._write(self.dir / 'shelf.json', s)
        return {'ok': True, **s}

    def _theme(self, b):
        s, place = self.shelf(True), b.get('place')
        if not isinstance(place, str) or not PLACE.match(place):
            raise Refused(400, 'which place?')
        if b.get('kind') is None:
            s['themes'].pop(place, None)                  # as it was
        else:
            kind, i = b.get('kind'), b.get('id')
            if not isinstance(i, str) or not (kind == 'song' and REC.match(i) and (self.record(i) or {}).get('done') or kind == 'album' and any(a['id'] == i for a in s['albums'])):
                raise Refused(404, 'no such song or album')
            if place not in s['themes'] and len(s['themes']) >= 200:
                raise Refused(409, 'too many places')
            s['themes'][place] = {'kind': kind, 'id': i, 'loop': b.get('loop') is not False}
        self._make(self.dir / 'rec')
        self._write(self.dir / 'shelf.json', s)
        return {'ok': True, **s}

    # -- a file comes in pieces ----------------------------------------------------------------------------
    def track(self, rec, track):
        with self.lock:
            r = self._rec({'id': rec})
            path = self.dir / 'rec' / rec / track
            if track not in TYPES or track not in r['files'] or not path.resolve().is_relative_to(self.dir.resolve()) or path.is_symlink():
                raise Refused(404, 'no such track')
            return path, TYPES[track]

    def upload(self, rec, track, span, data):
        m = re.fullmatch(r'bytes (\d{1,10})-(\d{1,10})/(\d{1,10})', span or '')
        if not m or not data or len(data) > PIECE or track not in TYPES:
            raise Refused(400, 'send one piece with its byte range')
        at, end, whole = map(int, m.groups())
        if end != at + len(data) - 1 or end >= whole:
            raise Refused(400, 'the byte range does not match the piece')
        return self.piece(rec, track, at, whole, data)

    def piece(self, rec, track, at, whole, data):
        with self.lock:
            r = self._rec({'id': rec}, done=False)
            if r.get('done') and not track.startswith('film.'):
                raise Refused(409, 'the recording is already complete')
            if whole > MOST[track] or at + len(data) > whole or not data:
                raise Refused(413, 'too large')
            p = self.dir / 'rec' / rec
            part = p / (track + '.part')
            have = part.stat().st_size if part.is_file() and not part.is_symlink() else 0
            if self.used() - have + whole > self.most:
                raise Refused(507, 'the hall is full: take a recording down first')
            if shutil.disk_usage(p).free - (whole - have) < self.spare:
                raise Refused(507, 'the disk has no room for it')
            if at == 0:
                if not BEGINS[track](data):
                    raise Refused(415, 'that is not what its name says')
            elif at != have:
                raise Refused(409, 'the pieces come one after the other; %d bytes are here' % have)
            with os.fdopen(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW | (os.O_TRUNC if at == 0 else os.O_APPEND), 0o600), 'wb') as f:
                f.write(data)
            if at + len(data) < whole:
                return {'ok': True, 'have': at + len(data)}
            if track == 'notes.json' and self._read(part) is None:
                part.unlink()
                raise Refused(400, 'the notes cannot be read')
            os.replace(part, p / track)
            if track.startswith('film.'):                 # one film for each recording
                for other in ('film.webm', 'film.mp4'):
                    if other != track:
                        (p / other).unlink(missing_ok=True)
            return {'ok': True, 'have': whole, 'files': self._files(p), 'id': r['id']}
