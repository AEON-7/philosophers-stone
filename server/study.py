"""Blackboard pages kept by this world's user, one file per page in data/study.

The index is made from the pages, so a new world starts empty and a backup needs
no separate catalogue. Only a persona and a time can accompany a page from a talk.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import stat
import tempfile
import threading
import time
from pathlib import Path

SPEC = 'philosophers-stone/page@1'
ID = re.compile(r'bp-[0-9a-f]{8}')
WHO = re.compile(r'[a-z0-9][a-z0-9_-]{0,39}')
BODY, FILE = 96 * 1024, 64 * 1024
PAGES, LINES, LINE, NAME, STROKES, POINTS = 200, 120, 160, 60, 400, 200
FIELDS = ('id', 'name', 'by', 'who', 'at', 'rev', 'from')

# The language of web/js/lib/board-talk.js. Unrecognised words are ordinary text.
CONTROL = re.compile('[\x00-\x08\x0a-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff\ud800-\udfff]')
COLOUR = re.compile(r'\s*\((white|yellow|gold|blue|red|pink|orange|green)\)$', re.I)
FIRST = re.compile(r'(?:[-*•]\s+)?(?:\*\*)?([A-Za-z]{2,12})(?:\*\*)?\s*(?::\s*|\s+|$)')
KINDS = {word: group.split()[0] for group in (
    'title heading headline header', 'write text words note', 'math eq equation formula', 'axes axis', 'plot graph curve',
    'line', 'arrow', 'circle', 'dot point', 'label', 'picture image', 'wipe erase clear', 'page',
) for word in group.split()}
PICTURES = ('lightcone', 'lightclock', 'net', 'bend', 'orbit', 'spirals', 'wave', 'train', 'atom')
NUMBER = re.compile(r'[\s,;()\[\]]*-?(?:[0-9]{1,6}(?:\.[0-9]{0,6})?|\.[0-9]{1,6})%?[\s,;)\]]*(?:to\b|->|→|=>|-(?=\s))?', re.I)


class Refused(Exception):
    def __init__(self, code, words):
        super().__init__(words)
        self.code, self.body = code, {'error': words}


def clean(text, limit=LINE):
    return ' '.join(CONTROL.sub('', text).split())[:limit].strip()


def _command(line):
    text = COLOUR.sub('', line)
    if m := re.match(r'#{1,3}\s+(.+)', text):
        return 'title', m[1]
    m = FIRST.match(text)
    if m and (word := KINDS.get(m[1].lower())):
        return word, text[m.end():].strip()
    return 'write', text


def kind(line):
    """What the board can draw from one line, or None."""
    word, rest = _command(clean(line))
    if word in ('write', 'title', 'math', 'plot') and not rest.strip('"\'“”` '):
        return None
    if word in ('line', 'arrow', 'circle', 'dot', 'label'):
        rest = re.sub(r'^(from|at)\b', '', rest, flags=re.I)
        for _ in range(4 if word in ('line', 'arrow') else 2):
            m = NUMBER.match(rest)
            if not m:
                return None
            rest = rest[m.end():]
        if word == 'label' and not rest.strip(' ,;:)]"\'“”'):
            return None
    if word == 'picture' and re.sub('[^a-z]', '', rest.lower()) not in PICTURES:
        return None
    return 'write' if word in ('page', 'wipe') and len(rest) > 24 else word


def _name(value):
    return clean(value, NAME) if isinstance(value, str) else ''


def _suggest(lines):
    """Prefer a title, then the first words, even when a drawing comes first."""
    first = ''
    for line in lines:
        word, text = _command(line)
        if word == 'title':
            return text[:NAME].strip()
        if word == 'write' and not first:
            first = text[:NAME].strip()
    return first or 'A page'


def lines_of(value):
    if not isinstance(value, list) or not all(isinstance(x, str) for x in value):
        raise Refused(400, 'A page needs a list of lines.')
    if len(value) > 4 * LINES:
        raise Refused(413, 'Too many lines for one page.')
    lines = [s for x in value if (s := clean(x))]
    kept = [s for s in lines if kind(s)][:LINES]
    return kept, len(lines) - len(kept)


def _number(x):
    return type(x) in (int, float) and -1e12 < x < 1e12


def hand_of(value):
    if value is None:
        return []
    if not isinstance(value, list):
        raise Refused(400, 'A drawing needs a list of strokes.')
    if len(value) > STROKES:
        raise Refused(413, 'Too many strokes for one page.')
    out = []
    for stroke in value:
        pts = stroke.get('pts') if isinstance(stroke, dict) else None
        if (not isinstance(pts, list) or not 4 <= len(pts) <= 2 * POINTS or len(pts) % 2
                or stroke.get('col') not in ('w', 'y', 'b', 'r', 'x') or not all(_number(x) for x in pts)):
            raise Refused(400, 'Invalid stroke of chalk.')
        # board-page.js: 300 units across and 100 down, rounded to a tenth.
        out.append({'col': stroke['col'], 'pts': [round(min(max(x, 0), 100 if i % 2 else 300), 1) for i, x in enumerate(pts)]})
    return out


def _source(value):
    if value is None:
        return None
    at = value.get('at') if isinstance(value, dict) else None
    if not _number(at) or at < 0 or not isinstance(value.get('persona'), str) or not WHO.fullmatch(value['persona']):
        raise Refused(400, 'Expected a persona and time.')
    return {'persona': value['persona'], 'at': int(at)}


def _sound(d, pid):
    """Only serve the same fields and values we would write, including after a restore."""
    return (isinstance(d, dict) and set(d) == {*FIELDS, 'spec', 'lines', 'hand'} and d['spec'] == SPEC and d['id'] == pid
            and d['by'] == 'human' and isinstance(d['who'], str) and (not d['who'] or WHO.fullmatch(d['who']))
            and type(d['at']) is int and 0 <= d['at'] < 1e12 and type(d['rev']) is int and 0 < d['rev'] < 1e12
            and d['name'] and _name(d['name']) == d['name'] and _source(d['from']) == d['from']
            and (d['lines'] or d['hand']) and lines_of(d['lines'])[0] == d['lines'] and hand_of(d['hand']) == d['hand'])


def head(page):
    return {**{k: page[k] for k in FIELDS}, 'lines': len(page['lines']), 'hand': len(page['hand'])}


class Store:
    def __init__(self, folder, clock=time.time):
        self.dir, self.clock = Path(folder), clock
        self._lock = threading.Lock()
        self._known = {}

    def _ids(self):
        if self.dir.is_symlink():
            raise Refused(500, 'The study folder cannot be a link.')
        try:
            return {p.stem for p in self.dir.iterdir() if p.suffix == '.json' and ID.fullmatch(p.stem)}
        except FileNotFoundError:
            return set()

    def get(self, pid):
        if not isinstance(pid, str) or not ID.fullmatch(pid):
            raise Refused(404, 'No such page.')
        if self.dir.is_symlink():
            raise Refused(500, 'The study folder cannot be a link.')
        path = self.dir / (pid + '.json')
        try:
            info = path.lstat()
            if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > FILE:
                raise ValueError()
            flags = os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0) | getattr(os, 'O_BINARY', 0)
            with os.fdopen(os.open(path, flags), 'rb') as f:
                raw = f.read(FILE + 1)
            page = json.loads(raw) if len(raw) <= FILE else None
            if _sound(page, pid):
                return page
        except FileNotFoundError:
            raise Refused(404, 'No such page.') from None
        except (OSError, ValueError, RecursionError, Refused):
            pass
        raise Refused(500, 'This page cannot be read. Its file was left unchanged.')

    def heads(self):
        """The board polls this list. Only read a page again when its file changes."""
        pages, unread, seen = [], 0, {}
        with self._lock:
            for pid in self._ids():
                try:
                    st = (self.dir / (pid + '.json')).lstat()
                    stamp = st.st_ino, st.st_size, st.st_mtime_ns, st.st_ctime_ns
                    old = self._known.get(pid)
                    item = old[1] if old and old[0] == stamp else head(self.get(pid))
                except (OSError, Refused):
                    unread += 1
                    continue
                seen[pid] = stamp, item
                pages.append(item)
            self._known = seen
        pages.sort(key=lambda p: (-p['at'], p['id']))
        index = {'pages': pages, 'forms': [], 'walls': []}
        if unread:
            index['unread'] = unread
        index['rev'] = hashlib.sha256(json.dumps(index, sort_keys=True).encode()).hexdigest()[:16]
        return index

    def _write(self, page):
        raw = json.dumps(page, ensure_ascii=False, separators=(',', ':')).encode()
        if len(raw) > FILE:
            raise Refused(413, 'A page can hold at most 64 KB.')
        self.dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.dir.chmod(0o700)
        # Backups skip hidden files at the root of data/, not inside study/.
        tmp = tempfile.NamedTemporaryFile(dir=self.dir.parent, prefix='.study-', delete=False)
        try:
            with tmp:
                tmp.write(raw)
                tmp.flush()
                os.fsync(tmp.fileno())
            os.replace(tmp.name, self.dir / (page['id'] + '.json'))
        finally:
            Path(tmp.name).unlink(missing_ok=True)

    def _new(self, body):
        who = body.get('who', '')
        if not isinstance(who, str) or (who and not WHO.fullmatch(who)):
            raise Refused(400, 'Expected a persona identifier.')
        ids = self._ids()
        if len(ids) >= PAGES:
            raise Refused(409, 'All places are taken. Remove a page first.')
        pid = 'bp-' + secrets.token_hex(4)
        while pid in ids:
            pid = 'bp-' + secrets.token_hex(4)
        return {'spec': SPEC, 'id': pid, 'by': 'human', 'who': who, 'from': _source(body.get('from')), 'rev': 1}

    def act(self, body):
        do, pid = body.get('do'), body.get('id')
        if do not in ('page.put', 'page.name', 'page.remove'):
            raise Refused(400, 'do: page.put, page.name or page.remove')
        with self._lock:
            if do == 'page.put' and pid is None:
                page = self._new(body)
            else:
                page = self.get(pid)
                rev = body.get('rev')
                if (do == 'page.put' or 'rev' in body) and (type(rev) is not int or rev != page['rev']):
                    raise Refused(409, 'This page changed in another window.')
                page['rev'] += 1

            if do == 'page.remove':
                (self.dir / (pid + '.json')).unlink()
                return {'ok': True, 'removed': pid}
            if do == 'page.name':
                page['name'] = _name(body.get('name'))
                if not page['name']:
                    raise Refused(400, 'A page needs a name.')
                self._write(page)
                return {'ok': True, 'page': head(page)}

            lines, left = lines_of(body.get('lines'))
            hand = hand_of(body.get('hand'))
            if not lines and not hand:
                raise Refused(400, 'There is nothing to draw on this page.')
            name = _name(body.get('name')) or page.get('name') or _suggest(lines)
            page.update(name=name, at=int(self.clock()), lines=lines, hand=hand)
            self._write(page)
            return {'ok': True, 'page': head(page), 'left_out': left}
