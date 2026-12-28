"""What somebody breathed in the circle before the cave: how many seconds, in which rhythm, on which days (docs/REALMS.md).

One small file, data/breath.json.  It holds days and seconds: no hour, no word of a guide, no persona.  A persona hears one thing of it, that
the person breathed here today, and only while they allow it (`tell`, off until they say so).  `forget` empties it."""
from __future__ import annotations

import json
import os
import re
import threading
import time

RHYTHMS = ('even', 'box', 'long', 'deep')                 # web/js/breath/score.js
LEAST, MOST = 30, 1200                                    # a round shorter than half a minute was none; twenty minutes is more than the longest
EMPTY = {'spec': 'temple/breath@1', 'tell': False, 'rounds': 0, 'days': {}}


def _whole(v, most):
    return type(v) is int and 0 <= v <= most


def _sound(d) -> bool:
    return (isinstance(d, dict) and type(d.get('tell')) is bool and _whole(d.get('rounds'), 10 ** 9) and isinstance(d.get('days'), dict)
            and all(re.fullmatch(r'\d{4}-\d\d-\d\d', k) and isinstance(v, dict) and all(r in RHYTHMS and _whole(s, 10 ** 6) for r, s in v.items()) for k, v in d['days'].items()))


class Breath:
    def __init__(self, settings):
        self.settings, self._lock = settings, threading.Lock()

    @property
    def path(self):
        return self.settings.data / 'breath.json'

    def _read(self) -> dict:
        try:
            d = json.loads(self.path.read_text('utf-8'))
        except FileNotFoundError:
            return {**EMPTY, 'days': {}}
        except (OSError, ValueError, RecursionError):
            d = None
        if not _sound(d):
            raise ValueError('What was kept of your breathing (data/breath.json) cannot be read. Nothing was changed.')
        return d

    def _write(self, d: dict) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        new = self.path.with_name('.breath.new')
        with open(os.open(new, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w', encoding='utf-8') as f:
            json.dump(d, f, separators=(',', ':'))
        os.replace(new, self.path)

    @staticmethod
    def _said(d: dict) -> dict:
        by = {}
        for v in d['days'].values():
            for r, s in v.items():
                by[r] = by.get(r, 0) + s
        return {'tell': d['tell'], 'rounds': d['rounds'], 'days': len(d['days']), 'seconds': sum(by.values()), 'by': by, 'today': sum(d['days'].get(time.strftime('%Y-%m-%d'), {}).values())}

    def said(self) -> dict:
        with self._lock:
            return self._said(self._read())

    def act(self, b: dict) -> dict:
        do = b.get('do')
        with self._lock:
            d = self._read()
            if do == 'keep':
                r, s = b.get('rhythm'), b.get('seconds')
                if r not in RHYTHMS or not _whole(s, MOST):
                    raise ValueError('That is no round of breathing.')
                if s < LEAST:
                    return self._said(d)
                day = d['days'].setdefault(time.strftime('%Y-%m-%d'), {})
                day[r] = min(86400, day.get(r, 0) + s)
                d['rounds'] += 1
            elif do == 'tell' and type(b.get('tell')) is bool:
                d['tell'] = b['tell']
            elif do == 'forget':                          # all of it; what they may know stays as it was set
                d = {**EMPTY, 'tell': d['tell'], 'days': {}}
            else:
                raise ValueError('do: keep, tell or forget')
            self._write(d)
            return self._said(d)

    def told(self) -> str:
        """One line for a persona, or nothing."""
        try:
            s = self.said()
        except ValueError:
            return ''
        return 'The person sat in the circle before the cave today and breathed for a while. They let you know this; it is no task for you.' if s['tell'] and s['today'] else ''
