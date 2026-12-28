"""What the browser is told of the world: the personas, their temples, the stones, the ground, and the small record in index.html."""
from __future__ import annotations

import colorsys
import re
import time
import tomllib

from . import places
from .store import Store

ONE_ROOM = {'id': 'first', 'name': 'The First Chapel', 'about': 'Where the stones of this persona stand until they have rooms of their own.', 'motif': 'library'}
GOLD = 0.12
REALM_ID = re.compile(r'^[a-z0-9][a-z0-9-]{0,39}$')


def _hex(h, s, v) -> str:
    return '#' + ''.join(f'{round(c * 255):02x}' for c in colorsys.hsv_to_rgb(h % 1, s, v))


def palette(hue: float) -> dict:
    return {'primary': _hex(hue, 0.62, 0.60), 'secondary': _hex(hue + 0.5, 0.35, 0.16), 'accent': _hex(hue + 0.12, 0.85, 0.68), 'auto': True}


def public(s: dict | None) -> dict | None:
    """A stone in the form the browser knows."""
    if not s:
        return None
    return {'id': s['id'], 'claim': s['claim'], 'topic_tags': [s['room']] if s.get('room') else [], 'resistance': '', 'confidence': s['confidence'], 'unresolved': s['unresolved'], 'source_debate': 'a talk' if s.get('session') else 'kept by hand',
            'timestamp': s['timestamp'], 'persona': s['persona'], 'example': False, 'value': s['value'], 'disciplines': [s['room']] if s.get('room') else []}


class World:
    def __init__(self, settings, personas, store: Store, sparks):
        self.settings, self.people, self.store, self.sparks = settings, personas, store, sparks

    # ---- realms of one's own
    def realms(self) -> list[dict]:
        """data/realms/<id>/realm.toml (title, sub, hue) beside index.js; docs/REALMS.md."""
        base, out = self.settings.data / 'realms', []
        for d in sorted(base.iterdir()) if base.is_dir() else ():
            if not REALM_ID.match(d.name) or not (d / 'index.js').is_file():
                continue
            try:
                t = tomllib.loads((d / 'realm.toml').read_text('utf-8')) if (d / 'realm.toml').is_file() else {}
            except (OSError, ValueError):
                t = {}
            hue = t.get('hue')
            out.append({'id': d.name, 'title': str(t.get('title') or d.name.replace('-', ' ').title())[:60], 'sub': str(t.get('sub') or '')[:140], 'hue': hue if isinstance(hue, (int, float)) and 0 <= hue <= 1 else 0.55})
        return out

    def record(self) -> dict:
        """What index.html carries (web/js/stone/world.js reads it)."""
        w, s = self.settings.all()['world'], self.settings.all()['support']
        return {'name': w['name'], 'framework': w['framework'], 'realms': w['realms'], 'own': self.realms(), 'started': bool(w['started']), 'support': {'link': s['link'], 'label': s['label']} if s['link'].startswith('https://') else {}}

    def quarry(self, pid='') -> list[dict]:
        """The sparks that wait for the person, in the form the browser knows; they lie in the quarry of the temple."""
        return [{'id': 'spark-' + s['id'], 'claim': s['claim'], 'source': {'talk': 'a talk', 'task': 'a task', 'dream': 'a dream', 'agent': s.get('by') or 'an agent'}.get(s['from'], ''), 'timestamp': s['at'], 'persona': s['persona'],
                 'assay': {'novelty': 0.5, 'usefulness': 0.5, 'hard_to_refute': 0.5}} for s in self.sparks.all(True, pid)]

    # ---- personas and their temples
    def rooms(self, p: dict) -> list[dict]:
        return p.get('rooms') or [ONE_ROOM]

    def _own(self, pid: str) -> list[dict]:
        return sorted((s for s in self.store.stones() if s['persona'] == pid), key=lambda s: (-s['value']['value'], s['id']))

    def _chapels(self, p: dict, own: list[dict]) -> list[dict]:
        rooms = self.rooms(p)
        ids, first = {r['id'] for r in rooms}, rooms[0]['id']
        out = []
        for r in rooms:
            here = [s for s in own[1:] if (s.get('room') if s.get('room') in ids else first) == r['id']]           # the strongest stands in the sanctum
            out.append({'id': r['id'], 'name': r['name'], 'discipline': r['id'], 'description': r.get('about', ''), 'motif': r.get('motif', 'library'), 'palette': None, 'art': None, 'altar': here[0]['id'] if here else None,
                        'niches': [s['id'] for s in here[1:]], 'altar_stone': public(here[0]) if here else None, 'niche_stones': [public(s) for s in here[1:]], 'created_at': 0, 'refined': 1})
        return out

    def _row(self, pid: str, name: str, title: str, hue: float, arch: str, own: list[dict], rooms: list[dict]) -> dict:
        vals, stages, now = [s['value']['value'] for s in own], {}, time.time()
        for s in own:
            stages[s['value']['stage']] = stages.get(s['value']['stage'], 0) + 1
        glory = lambda before: round(sum(s['value']['value'] ** 1.5 for s in own if s['timestamp'] <= before), 3)
        days = [glory(now - d * 86400) for d in range(13, -1, -1)]
        seen = lambda v: {'rose': sum(b > a + 0.0005 for a, b in zip(v, v[1:])), 'delta': round(v[-1] - v[0], 3)}
        return {'persona': pid, 'display_name': name, 'title': title or None, 'hue': hue, 'arch': arch, 'palette': palette(hue), 'stones': len(own), 'displayed': len(own), 'sparks': len(self.sparks.all(True, pid)) if pid != 'commons' else 0,
                'shattered': sum(s['persona'] == pid and s.get('state') == 'shattered' for s in self.store.stones(True)) if pid != 'commons' else 0, 'glory': days[-1], 'best': max(vals, default=0.0),
                'best_stage': own[0]['value']['stage'] if own else None, 'stages': stages, 'has_layout': True, 'example': False,
                'rooms': [{'motif': r['motif'], 'stones': [{'stage': s['value']['stage'], 'value': s['value']['value']} for s in [r['altar_stone'], *r['niche_stones']] if s]} for r in rooms],
                'growth': {'days': days, **seen(days), 'window': 14}}

    def personas(self) -> list[dict]:
        out = [self._row('commons', 'The Commons', 'The Commons', GOLD, 'dome', [], [])]
        for pid, p in self.people.all().items():
            own = self._own(pid)
            out.append(self._row(pid, p['name'], p.get('title', ''), p['look']['hue'], p['look']['arch'], own, self._chapels(p, own)))
        return out

    def strongest(self) -> dict | None:
        """The stone that stands in the middle of the world: the strongest of all."""
        return max(self.store.stones(), key=lambda s: (s['value']['value'], -s['id']), default=None)

    def temple(self, pid: str) -> dict | None:
        now, p = time.time(), self.people.get(pid)
        if pid == 'commons':
            best = self.strongest()
            p, own, rooms, name = {'title': 'The Commons', 'epithet': 'where the strongest stone of this world stands', 'look': {'hue': GOLD, 'arch': 'dome'}, 'sanctum': 'The Altar of the Commons'}, [best] if best else [], [], 'The Commons'
        elif p:
            own = self._own(pid)
            rooms, name = self._chapels(p, own), p['name']
        else:
            return None
        hue, mine = p['look']['hue'], [s for s in self.store.stones(True) if s['persona'] == pid]
        ps = [] if pid == 'commons' else self.places(pid)
        log = sorted(([e['at'], e['kind'], f'Stone {s["id"]}: {s["claim"]}'] for s in mine for e in s.get('events', [])), reverse=True)[:40]
        return {'persona': pid, 'title': 'Temple of ' + name, 'epithet': p.get('epithet', ''), 'display_name': name, 'hue': hue, 'arch': p['look']['arch'], 'palette': palette(hue), 'identity': palette(hue), 'generated': False, 'example': False,
                'avatar': {'portrait': None, 'greeting': p.get('greeting', ''), 'title': p.get('title', ''), 'color': None}, 'sanctum': {'name': p.get('sanctum') or 'Central Sanctum', 'altar': own[0]['id'] if own else None, 'art': None, 'stone': public(own[0]) if own else None},
                'rooms': rooms, 'reliquary': [{'id': s['id'], 'former_id': s['id'], 'claim': s['claim'], 'topic_tags': [], 'resistance': '', 'confidence': s['confidence'], 'source_debate': '', 'shattered_at': s['events'][-1]['at'],
                                              'reason': s['events'][-1]['detail'], 'persona': pid, 'example': False} for s in mine if s.get('state') == 'shattered'],
                'quarry': [] if pid == 'commons' else self.quarry(pid), 'links': [], 'link_proposals': [], 'placements': {}, 'stone_art': {}, 'missing_ids': [], 'example_stones': 0, 'dweller': {'room': 'sanctum', 'pose': 'contemplating'},
                'log': [{'ts': at, 'kind': kind, 'text': places.short(text, 110)} for at, kind, text in log], 'updated_at': max([s['timestamp'] for s in mine] + [t['visited_at'] for t in ps] or [0]),
                'lifecycle': {'cutoff': now - 72 * 3600, 'hours': 72.0, 'formed': [{'id': s['id'], 'ts': s['timestamp']} for s in own if s['timestamp'] > now - 72 * 3600], 'downshifted': [], 'modified': [], 'shattered': []},
                'usage': {str(s['id']): {'injected': 0, 'held': s['value']['held'], 'failed': 0, 'last_injected': None} for s in own}}

    def places(self, pid: str) -> list[dict]:
        return places.places(self.store.talks(pid), [s for s in self.store.stones() if s['persona'] == pid])

    def ground(self, pid: str) -> dict:
        ps = self.places(pid) if self.people.get(pid) else []
        return {'spec': 'temple/world@1', 'persona': pid, 'owner': True, 'rev': sum(p['visits'] for p in ps), 'r0': places.R0, 'extent': places.extent(ps), 'places': ps, 'forms': {k: {'label': v[0], 'hue': v[1]} for k, v in places.FORMS.items()}}

    # ---- stones
    def stone(self, sid) -> dict:
        s = self.store.stone(sid)
        state = s.get('state', 'stands')
        if state == 'shattered':
            last = s['events'][-1]
            return {'shattered': {'id': s['id'], 'former_id': s['id'], 'claim': s['claim'], 'persona': s['persona'], 'topic_tags': [], 'resistance': '', 'confidence': s['confidence'], 'source_debate': '', 'shattered_at': last['at'], 'reason': last['detail'], 'example': False}, 'events': []}
        name = (self.people.get(s['persona']) or {}).get('name', s['persona'])
        t = self.temple(s['persona']) or {'sanctum': {}, 'rooms': []}
        where = [t['sanctum'].get('name', '')] if t['sanctum'].get('altar') == s['id'] else [r['name'] for r in t['rooms'] if s['id'] in [r['altar'], *r['niches']]]
        return {**public(s), 'events': [], 'usage': {'injected': 0, 'held': s['value']['held'], 'failed': 0, 'last_injected': None, 'last_reinforced': None, 'by_persona': {}}, 'links': [],
                'appears_in': [{'persona': s['persona'], 'where': re.sub(r'^The ', '', w)} for w in where if w], 'state': state, 'into': s.get('into'), 'from': s.get('from', []),
                'lineage': [{'event': 'origin', 'detail': ('a talk with ' if s.get('session') else 'kept by hand, with ') + name}] + [{'event': e['kind'], 'detail': e['detail']} for e in s.get('events', []) if e['kind'] != 'kept']}

    def search(self, q: str, persona='', status='') -> dict:
        words = q.lower().split()
        hit = [s for s in self.store.stones(True) if (not persona or s['persona'] == persona) and all(w in s['claim'].lower() for w in words)]
        stand = sorted((s for s in hit if s.get('state', 'stands') == 'stands' and (status != 'unresolved' or s['unresolved'])), key=lambda s: -s['value']['value'])
        out = {'stones': [{k: public(s)[k] for k in ('id', 'claim', 'persona', 'value', 'disciplines', 'example', 'unresolved')} for s in stand[:50]]}
        if words:
            out['shattered'] = [{'id': s['id'], 'former_id': s['id'], 'claim': s['claim'], 'persona': s['persona']} for s in hit if s.get('state') == 'shattered'][:20]
            out['sparks'] = []
        return out

    # ---- signs of life, and the counts the Forge shows
    def pulse(self) -> dict:
        now, out = time.time(), {}
        for pid in self.people.all():
            at = [x for t in self.store.talks(pid) for x in t['stamps']]
            if at:
                out[pid] = {'last': max(at), 'd1': sum(x > now - 86400 for x in at), 'd7': sum(x > now - 7 * 86400 for x in at)}
        return {'at': now, 'personas': out}

    def counts(self, model: str, host: str) -> dict:
        talks = [t for pid in self.people.all() for t in self.store.talks(pid)]
        stones, stages = self.store.stones(), {}
        for s in stones:
            stages[s['value']['stage']] = stages.get(s['value']['stage'], 0) + 1
        return {'model_name': model, 'base_url_host': host, 'turns': sum(t['turns'] for t in talks), 'talks': len(talks), 'stones': len(stones), 'by_stage': stages, 'questions': sum(s['unresolved'] for s in stones),
                'pairs': len({s['session'] for s in stones if s.get('session')})}
