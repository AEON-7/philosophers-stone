"""The twelve promises he gave in the hall under the Great Pyramid (web/js/world/places/thoth/twelve.js; tests/test_promises.py).

One small file, <data>/promises/kept.json, folder 700, file 600, written whole beside itself and renamed.  Twelve columns, each
empty or with one sentence of his own, the day it was given and the day he said it was kept.  When all twelve are kept he may
begin a new hall; the old twelve stay in `past`.  It belongs to this world only.  No persona, no agent and no log
hears a word of it.  A file that cannot be read is said to be so and never written over.
"""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path

SPEC = 'philosophers-stone/promises@1'
COLUMNS, LONGEST, PAST, FILE = 12, 140, 600, 1024 * 1024


class Refused(Exception):
    def __init__(self, code, says):
        super().__init__(says)
        self.code, self.body = code, {'error': says}


def _when(v):
    return type(v) is int and 0 <= v < 10 ** 11


def _one(p):
    return (isinstance(p, dict) and set(p) == {'text', 'given', 'kept'} and isinstance(p['text'], str) and 0 < len(p['text']) <= LONGEST
            and _when(p['given']) and (p['kept'] is None or _when(p['kept'])))


def _sound(d):
    return (isinstance(d, dict) and d.get('spec') == SPEC and isinstance(d.get('columns'), list) and len(d['columns']) == COLUMNS
            and all(p is None or _one(p) for p in d['columns']) and isinstance(d.get('past'), list) and len(d['past']) <= PAST and all(_one(p) for p in d['past']))


class Store:
    def __init__(self, folder, clock=time.time):
        self.dir, self.clock, self._lock = Path(folder), clock, threading.Lock()

    def _read(self):
        try:
            with os.fdopen(os.open(self.dir / 'kept.json', os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC), 'rb') as f:
                raw = f.read(FILE + 1)
        except FileNotFoundError:
            return {'spec': SPEC, 'columns': [None] * COLUMNS, 'past': []}
        except OSError:
            raw = b''
        try:
            d = json.loads(raw) if len(raw) <= FILE else None
        except (ValueError, RecursionError):
            d = None
        if not _sound(d):
            raise Refused(500, 'Your promises cannot be read just now. Nothing was changed.')
        return d

    def _write(self, d):
        self.dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.chmod(self.dir, 0o700)
        tmp = self.dir / '.kept.new'
        try:
            with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW | os.O_CLOEXEC, 0o600), 'wb') as f:
                f.write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.dir / 'kept.json')
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise

    def said(self):
        with self._lock:
            return self._read()

    def act(self, body):
        do, i = body.get('do'), body.get('column')
        with self._lock:
            d, now = self._read(), int(self.clock())
            c = d['columns']
            if do == 'again':                             # all twelve are kept: a new hall, and the old twelve are remembered
                if not all(p and p['kept'] for p in c):
                    raise Refused(409, 'Not all twelve are kept yet.')
                d['past'] = (d['past'] + c)[-PAST:]
                d['columns'] = [None] * COLUMNS
            else:
                if type(i) is not int or not 0 <= i < COLUMNS:
                    raise Refused(400, 'Which of the twelve columns?')
                if do == 'give':
                    t = body.get('text')
                    t = ' '.join(t.split()) if isinstance(t, str) else ''
                    if not t or len(t) > LONGEST or any(ord(x) < 32 or 0xD800 <= ord(x) < 0xE000 for x in t):
                        raise Refused(400, 'One sentence, up to %d signs.' % LONGEST)
                    if c[i]:
                        raise Refused(409, 'That column bears a promise already.')
                    c[i] = {'text': t, 'given': now, 'kept': None}
                elif do in ('keep', 'release'):
                    if not c[i]:
                        raise Refused(409, 'That column bears no promise.')
                    if do == 'release':                   # let go: nothing of it stays
                        c[i] = None
                    elif c[i]['kept'] is None:
                        c[i]['kept'] = now
                else:
                    raise Refused(400, 'give, keep, release or again')
            self._write(d)
            return d
