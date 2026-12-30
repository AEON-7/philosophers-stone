"""What the world keeps, as plain files that a person or an agent can read:

    data/chats/<persona>/<session>.jsonl    one message a line: {role, content, ts}
    data/stones/<number>.json               one stone each
    data/tasks/<id>.json                    one task each
    data/sparks/<id>.json                   thoughts held out to the person (server/sparks.py)
    data/dreams/<id>.json, data/memory/     dreams and memory pages (server/dream.py)
"""
from __future__ import annotations

import json
import re
import secrets
import threading
import time
from pathlib import Path

SESSION = re.compile(r'^temple-([a-z0-9][a-z0-9_-]{0,39})-\d{10}-[0-9a-f]{8}$')
TIERS = {'ordinary': 0.15, 'significant': 0.4, 'profound': 0.62, 'life_changing': 0.82, 'transcendent': 1.0}
STAGES = ((0.30, 'ore'), (0.48, 'cut'), (0.66, 'crystal'), (0.84, 'radiant'), (9.0, 'transcendent'))


class NotFound(Exception):
    pass


def value(s: dict) -> dict:
    """What a stone is worth, from what was said of it: how much it matters, how sure it is, how often it has held.  No model decides this."""
    clamp = lambda v: max(0.0, min(1.0, v))
    tier = TIERS.get(s.get('tier'), 0.15)
    weight, conf, held = 0.4 + 2.4 * tier, float(s.get('confidence', 0.6)), int(s.get('held', 0))
    v = 0.42 * tier + 0.28 * tier + 0.30 * clamp((conf - 0.4) / 0.58) + 0.04 * min(held, 3)
    v -= 0.03 * bool(s.get('modified')) + 0.08 * bool(s.get('unresolved'))
    v = round(max(0.02, min(1.0, v)), 3)
    stage = next(n for top, n in STAGES if v < top)
    if stage == 'transcendent' and held < 3:                    # the last step is not given: it must have held against three challenges
        stage = 'radiant'
    return {'value': v, 'stage': stage, 'weight': round(weight, 2), 'weight_src': 'you', 'tier': s.get('tier') or 'ordinary', 'tier_score': tier, 'tier_src': 'you',
            'confidence': conf, 'held': held, 'downshifted': False, 'modified': bool(s.get('modified')), 'unresolved': bool(s.get('unresolved'))}


def put(f: Path, data) -> None:
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_name(f.name + '.new')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', 'utf-8')
    tmp.replace(f)


class Store:
    def __init__(self, settings):
        self.settings = settings
        self.lock = threading.RLock()
        self._cache: dict[Path, tuple] = {}

    @property
    def data(self) -> Path:
        return self.settings.data

    def _read(self, f: Path, parse):
        """A file, parsed once until it changes."""
        st = f.stat()
        seen = (st.st_mtime_ns, st.st_size)
        with self.lock:
            hit = self._cache.get(f)
            if hit and hit[0] == seen:
                return hit[1]
        got = parse(f.read_text('utf-8'))
        with self.lock:
            self._cache[f] = (seen, got)
        return got

    # ---- talks
    def new_session(self, persona: str) -> str:
        return f'temple-{persona}-{int(time.time()):010d}-{secrets.token_hex(4)}'

    def chat_file(self, persona: str, session: str) -> Path:
        m = SESSION.match(session or '')
        if not m or m.group(1) != persona:
            raise NotFound('there is no such talk')
        return self.data / 'chats' / persona / f'{session}.jsonl'

    @staticmethod
    def _lines(text: str) -> list[dict]:
        out = []
        for line in text.splitlines():
            try:
                m = json.loads(line)
                if isinstance(m, dict) and m.get('role') in ('user', 'assistant') and isinstance(m.get('content'), str):
                    out.append(m)
            except json.JSONDecodeError:
                continue                      # a line cut short by a power failure loses itself, not the talk
        return out

    def history(self, persona: str, session: str) -> list[dict]:
        f = self.chat_file(persona, session)
        return list(self._read(f, self._lines)) if f.is_file() else []

    def say(self, persona: str, session: str, role: str, content: str) -> dict:
        f, m = self.chat_file(persona, session), {'role': role, 'content': content, 'ts': round(time.time(), 3)}
        with self.lock:
            f.parent.mkdir(parents=True, exist_ok=True)
            with f.open('a', encoding='utf-8') as out:
                out.write(json.dumps(m, ensure_ascii=False) + '\n')
        return m

    def talks(self, persona: str) -> list[dict]:
        """Every talk with somebody, the oldest first: { id, at, last, turns, first }."""
        d, out = self.data / 'chats' / persona, []
        for f in d.glob('temple-*.jsonl') if d.is_dir() else ():
            if not SESSION.match(f.stem):
                continue
            try:
                ms = self._read(f, self._lines)
            except (OSError, UnicodeDecodeError):
                continue
            mine = [m for m in ms if m['role'] == 'user']
            if mine:
                out.append({'id': f.stem, 'at': float(mine[0].get('ts') or 0), 'last': float(ms[-1].get('ts') or 0), 'turns': len(mine), 'answers': len(ms) - len(mine), 'first': mine[0]['content'], 'stamps': [float(m.get('ts') or 0) for m in mine]})
        return sorted(out, key=lambda t: (t['at'], t['id']))

    # ---- stones
    def stones(self, all_of_them=False) -> list[dict]:
        """The stones that stand, or with the melted and the shattered ones, by number."""
        d, out = self.data / 'stones', []
        for f in d.glob('*.json') if d.is_dir() else ():
            if f.stem.isdigit():
                try:
                    s = self._read(f, json.loads)
                    if isinstance(s, dict) and isinstance(s.get('claim'), str) and (all_of_them or s.get('state', 'stands') == 'stands'):
                        out.append({**s, 'id': int(f.stem), 'value': value(s)})
                except (OSError, ValueError, TypeError):
                    continue
        return sorted(out, key=lambda s: s['id'])

    def stone(self, sid) -> dict:
        s = next((s for s in self.stones(True) if s['id'] == int(sid)), None)
        if not s:
            raise NotFound('there is no stone of that number')
        return s

    def _keep(self, s: dict) -> dict:
        put(self.data / 'stones' / f'{s["id"]}.json', {k: v for k, v in s.items() if k != 'value'})
        return self.stone(s['id'])

    def add_stone(self, claim: str, persona: str, room='', tier='ordinary', confidence=0.6, unresolved=False, session='', note='', melt=(), melt_claims=None) -> dict:
        """A new stone.  With `melt`, numbers of older stones, it is made out of them: they leave their places, and it carries what they had held."""
        claim = ' '.join(claim.split())
        if not 3 <= len(claim) <= 2000:
            raise ValueError('a stone is one thought in words: from 3 to 2000 letters')
        if tier not in TIERS:
            raise ValueError(f'tier: one of {", ".join(TIERS)}')
        now = round(time.time(), 3)
        with self.lock:
            old = [self.stone(i) for i in dict.fromkeys(int(i) for i in melt)]
            if any(o.get('state', 'stands') != 'stands' for o in old):
                raise ValueError('one of these stones does not stand any more')
            if melt_claims is not None and melt_claims != [o['claim'] for o in old]:
                raise ValueError('a stone changed since you chose it; open the stones again before melting')
            sid = 1 + max((s['id'] for s in self.stones(True)), default=0)
            events = [{'at': now, 'kind': 'kept', 'detail': note or ('from a talk' if session else 'by hand')}] + [{'at': now, 'kind': 'melted in', 'detail': f'stone {o["id"]}: {o["claim"]}'} for o in old]
            s = {'id': sid, 'claim': claim, 'persona': persona, 'room': room, 'tier': tier, 'confidence': max(0.0, min(1.0, float(confidence))), 'unresolved': bool(unresolved),
                 'held': min(9, sum(int(o.get('held', 0)) for o in old) + (1 if old else 0)), 'session': session, 'timestamp': now, 'from': [o['id'] for o in old], 'state': 'stands', 'events': events}
            made = self._keep(s)
            for o in old:
                o.update(state='melted', into=sid)
                o['events'] = [*o.get('events', []), {'at': now, 'kind': 'melted', 'detail': f'into stone {sid}'}]
                self._keep(o)
            return made

    def work_stone(self, sid, do: str, words='', **more) -> dict:
        """held: it stood against a challenge · word: said better · open / settle: its question · value: how much it matters, how sure it is · shatter: it broke, and why."""
        with self.lock:
            s = self.stone(sid)
            if s.get('state', 'stands') != 'stands':
                raise ValueError('this stone does not stand any more')
            words = ' '.join(str(words).split())[:2000]
            if do == 'held':
                s['held'] = min(9, int(s.get('held', 0)) + 1)
            elif do == 'word':
                if len(words) < 3:
                    raise ValueError('say it in words')
                words, s['claim'], s['modified'] = 'before: ' + s['claim'], words, True
            elif do in ('open', 'settle'):
                s['unresolved'] = do == 'open'
            elif do == 'value':
                if more.get('tier') in TIERS:
                    s['tier'] = more['tier']
                if isinstance(more.get('confidence'), (int, float)):
                    s['confidence'] = max(0.0, min(1.0, float(more['confidence'])))
            elif do == 'shatter':
                s['state'] = 'shattered'
            else:
                raise ValueError('do: held, word, open, settle, value or shatter')
            s['events'] = [*s.get('events', []), {'at': round(time.time(), 3), 'kind': {'held': 'held against', 'word': 'said better', 'open': 'a question opened', 'settle': 'settled', 'value': 'weighed again', 'shatter': 'shattered'}[do], 'detail': words}]
            return self._keep(s)

    # ---- tasks
    def tasks(self) -> list[dict]:
        d, out = self.data / 'tasks', []
        for f in d.glob('*.json') if d.is_dir() else ():
            try:
                t = self._read(f, json.loads)
                out.append({**t, 'id': f.stem})
            except (OSError, ValueError, TypeError):
                continue
        return sorted(out, key=lambda t: -float(t.get('at') or 0))

    def add_task(self, persona: str, words: str, by='') -> dict:
        words = words.strip()
        if not 3 <= len(words) <= 8000:
            raise ValueError('a task in words: from 3 to 8000 letters')
        t = {'id': f'{int(time.time())}-{secrets.token_hex(3)}', 'persona': persona, 'words': words, 'state': 'waiting', 'at': round(time.time(), 3), 'answer': '', **({'by': by} if by else {})}
        put(self.data / 'tasks' / f'{t["id"]}.json', t)
        return t

    def change_task(self, tid: str, **values) -> dict:
        t = next((t for t in self.tasks() if t['id'] == tid), None)
        if not t:
            raise NotFound('there is no such task')
        t = {**t, **values}
        put(self.data / 'tasks' / f'{tid}.json', t)
        return t
