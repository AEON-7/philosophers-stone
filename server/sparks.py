"""SPARKS: a thought that is held out to the person.  A persona does it at the end of an answer, a dream does it at night, an agent does it at the
door (docs/STONES.md).  Nobody but the person makes a stone of it, or lets it go.

    data/sparks/<id>.json     { persona, kind, claim, stones, why, from, by, session, at, state, ended?, became? }

kind:  stone   a new thought                         keep -> it becomes a stone
       melt    what two or more stones say together  keep -> they are melted into one
       better  an older stone, said better           keep -> the stone takes these words
       doubt   what speaks against a stone           held | open | shatter -> the stone answers for itself
state: open, kept, let go, faded (it was never looked at, and newer ones came)"""
from __future__ import annotations

import json
import re
import secrets
import time

from .store import NotFound, put

KINDS = ('stone', 'melt', 'better', 'doubt')
PIECES = ('picture', 'film')                                               # asked for in the same way, and made by server/art.py
FROM = {'talk': 'held out in a talk by {who}', 'task': 'held out in the work of {who}', 'dream': 'from a dream of {who}', 'agent': 'held out by {by}'}
MOST_OPEN, MOST_IN_A_TALK, LONGEST = 16, 3, 600
WORD = re.compile(r'[^\W_]{3,}', re.U)
WIDE = re.compile(r'[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]')            # scripts that put no space between their words

# ---- the line in which a model holds something out:  [[stone: …]]  [[doubt 3: …]]  [[better 3: …]]  [[melt 3 5: …]]  [[picture: …]]  [[film: …]]
START = re.compile(r'[\s*_`]*\[\[?\s*(stone|doubt|better|melt|picture|film)\b((?:[\s\d,.#&+]|\b(?:and|und|et|y|e|en|og)\b)*):', re.I)
HALF = re.compile(r'[\s*_`]*(?:\[(?:\[)?(?:\s*(?P<word>[a-z]*)(?P<rest>[\s\d,.#&+a-z]{0,40}))?)?$', re.I)


class Marks:
    """Takes those lines out of a text that comes in pieces, wherever a piece ends.  `feed` gives what may be shown; `found` holds the rest."""

    def __init__(self):
        self.held, self.found, self.after = '', [], False

    def feed(self, text: str, end=False) -> str:
        self.held += text
        out = ''
        while self.held:
            if self.after:                                                 # what was only there to make that line bold goes with it
                self.held = self.held.lstrip('*_`')
                self.after = not self.held
                continue
            m = START.search(self.held)
            if m:
                out += self.held[:m.start()]
                close = ']]' if '[[' in m.group() else ']'
                e = self.held.find(close, m.end())
                if e < 0 and not end and len(self.held) - m.end() < 3 * LONGEST:
                    self.held = self.held[m.start():]
                    break
                stop = e if e >= 0 else self.held.find('\n', m.end()) if '\n' in self.held[m.end():] else len(self.held)          # never closed: until the end of its line
                self.found.append((m.group(1).lower(), [int(n) for n in re.findall(r'\d{1,9}', m.group(2))], self.held[m.end():stop]))
                self.held, self.after = self.held[e + len(close) if e >= 0 else stop:], e >= 0
                continue
            h = None if end else HALF.search(self.held)
            if h and h.group('word'):
                word, rest = h.group('word').lower(), h.group('rest').strip()
                if not (word in KINDS + PIECES and (re.search(r'\d', rest) or not re.search('[a-z]', rest)) or not h.group('rest') and any(k.startswith(word) for k in KINDS + PIECES)):
                    h = None
            cut = h.start() if h else len(self.held)
            out, self.held = out + self.held[:cut], self.held[cut:]
            break
        return out


def tidy(claim: str) -> str:
    return ' '.join(str(claim).split()).strip(' *_`"“”„«»').strip()


def words_of(t: str) -> set:
    wide = WIDE.findall(t)
    return {w.lower() for w in WORD.findall(WIDE.sub(' ', t))} | {a + b for a, b in zip(wide, wide[1:])}


def like(a: str, b: str) -> bool:
    """Do two sentences say the same with nearly the same words?"""
    x, y = words_of(a), words_of(b)
    return bool(x and y) and len(x & y) / len(x | y) >= 0.72


class Sparks:
    def __init__(self, settings, personas, store):
        self.settings, self.personas, self.store = settings, personas, store

    def all(self, open_only=True, persona='') -> list[dict]:
        """The newest first."""
        d, out = self.store.data / 'sparks', []
        for f in d.glob('*.json') if d.is_dir() else ():
            try:
                s = self.store._read(f, json.loads)
                if isinstance(s, dict) and isinstance(s.get('claim'), str) and s.get('kind') in KINDS and (not open_only or s.get('state') == 'open') and (not persona or s.get('persona') == persona):
                    out.append({**s, 'id': f.stem})
            except (OSError, ValueError, TypeError):
                continue
        return sorted(out, key=lambda s: (-float(s.get('at') or 0), s['id']))

    def shown(self, open_only=True, persona='') -> list[dict]:
        """With the words of the stones they speak of."""
        claims = {s['id']: s['claim'] for s in self.store.stones(True)}
        return [{**s, 'of': [{'id': i, 'claim': claims.get(i, '')} for i in s['stones']]} for s in self.all(open_only, persona)]

    def in_talk(self, session: str) -> list[str]:
        """What was held out in this talk and what became of it, for whoever held it out: the lines themselves are taken out of what they said."""
        end = {'open': 'the person has not answered yet', 'faded': 'the person never answered', 'let go': 'the person let it go', 'held': 'the person says: the stone holds', 'shatter': 'the person broke the stone', 'kept': 'the person has kept it'}
        return [f'“{s["claim"]}” ({"it is an open question now" if s["state"] == "kept" and s.get("did") == "open" else end.get(s.get("did"), end.get(s["state"], ""))})' for s in reversed(self.all(False)) if session and s.get('session') == session]

    def _put(self, s: dict) -> dict:
        put(self.store.data / 'sparks' / f'{s["id"]}.json', s)
        return s

    def hold_out(self, persona: str, kind: str, claim: str, stones=(), why='', source='agent', by='', session='', dream='') -> dict:
        """A new spark.  ValueError in plain words when it cannot be one; whoever held it out may read them."""
        p, claim = self.personas.get(persona), tidy(claim)
        if not p:
            raise NotFound('nobody of that name lives here')
        if kind not in KINDS:
            raise ValueError(f'kind: one of {", ".join(KINDS)}')
        if not (6 if WIDE.search(claim) else 12) <= len(claim) <= LONGEST or len(words_of(claim)) < 3:
            raise ValueError(f'one whole thought, in one or two sentences: from 12 to {LONGEST} letters')
        with self.store.lock:
            stones = list(dict.fromkeys(int(i) for i in stones))[:12]
            want = {'stone': (0, 0), 'melt': (2, 12), 'better': (1, 1), 'doubt': (1, 1)}[kind]
            if kind == 'stone':
                stones = []
            if not want[0] <= len(stones) <= want[1]:
                raise ValueError('melt names two or more stones by their numbers' if kind == 'melt' else f'{kind} names one stone by its number')
            of = [self.store.stone(i) for i in stones]
            if any(o['state'] != 'stands' for o in of):
                raise ValueError('that stone does not stand any more')
            if kind != 'doubt' and any(like(claim, s['claim']) for s in self.store.stones(True) if s['id'] not in stones or kind == 'better' and s['claim'] == claim):
                raise ValueError('there is a stone already that says this')
            before = self.all(False)
            if any(like(claim, s['claim']) and s['kind'] == kind and s['stones'] == stones for s in before):
                raise ValueError('this was held out before')
            if session and sum(s['state'] == 'open' and s.get('session') == session for s in before) >= MOST_IN_A_TALK:
                raise ValueError('three thoughts of this talk are waiting already')
            for old in [s for s in before if s['state'] == 'open' and s['persona'] == persona][MOST_OPEN - 1:]:
                self._put({**old, 'state': 'faded', 'ended': round(time.time(), 3)})
            return self._put({'id': f'{int(time.time()):010d}-{secrets.token_hex(3)}', 'persona': persona, 'kind': kind, 'claim': claim, 'stones': stones, 'why': tidy(why)[:LONGEST], 'from': source if source in FROM else 'agent',
                              'by': ' '.join(str(by).split())[:60], 'session': session, 'dream': dream, 'at': round(time.time(), 3), 'state': 'open'})

    def take(self, marks: list, persona: str, **where) -> list[dict]:
        """What a model held out in its own lines; what cannot be a spark is passed over without a word."""
        out = []
        for kind, stones, claim in marks:
            try:
                out.append(self.hold_out(persona, kind, claim, stones, **where))
            except (ValueError, NotFound):
                continue
        return out

    def decide(self, sid: str, do: str, words='', room='', tier='', confidence=None) -> dict:
        """What the person does with it.  -> { spark, stone? }"""
        with self.store.lock:
            s = next((s for s in self.all(False) if s['id'] == sid), None)
            if not s:
                raise NotFound('there is no such spark')
            if s['state'] not in ('open', 'faded'):
                raise ValueError('this was decided already')
            may = ('held', 'open', 'shatter', 'let go') if s['kind'] == 'doubt' else ('keep', 'let go')
            if do not in may:
                raise ValueError(f'do: one of {", ".join(may)}')
            stone, claim = None, tidy(words) or s['claim']
            if do == 'keep':
                p = self.personas.get(s['persona']) or {'name': s['persona']}
                if s['kind'] == 'better':
                    stone = self.store.work_stone(s['stones'][0], 'word', claim)
                else:
                    note = FROM[s['from']].format(who=p['name'], by=s['by'] or 'an agent') + ('' if claim == s['claim'] else ', in your words')
                    stone = self.store.add_stone(claim, s['persona'], room=room, tier=tier or ('profound' if s['kind'] == 'melt' else 'significant'), confidence=0.6 if confidence is None else confidence, session=s['session'], note=note, melt=s['stones'])
            elif do != 'let go':
                stone = self.store.work_stone(s['stones'][0], do, claim)
            s = self._put({**s, 'state': 'let go' if do == 'let go' else 'kept', 'did': do, 'ended': round(time.time(), 3), **({'became': stone['id']} if stone else {})})
            if stone:                                                     # what spoke of stones that do not stand any more has no ground left
                stand = {x['id'] for x in self.store.stones()}
                for o in self.all():
                    if o['stones'] and not set(o['stones']) <= stand:
                        self._put({**o, 'state': 'faded', 'ended': round(time.time(), 3)})
            return {'spark': s, **({'stone': stone} if stone else {})}
