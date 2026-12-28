"""The ground of a persona: every talk becomes a place that stands outside their temple and grows each time it is taken up again.

Where a place lies depends only on the talks before it, so nothing ever moves.  Its form, its plants and its light come from its own number."""
from __future__ import annotations

import hashlib
import math
import random

R0, SPACING, MOST = 46.0, 26.0, 48
FORMS = {'garden': ('garden', 0.31, ('hedges', 'flowers', 'trees', 'pond', 'arbor')), 'park': ('park', 0.24, ('trees', 'lawn', 'benches', 'lamps', 'pavilion')),
         'building': ('building', 0.60, ('hall', 'columns', 'stairs', 'dome', 'annex')), 'temple': ('temple', 0.12, ('stepped', 'columns', 'dome', 'braziers', 'obelisk')),
         'city': ('city centre', 0.08, ('towers', 'plaza', 'fountain', 'market', 'lamps'))}
ONE = {'hedges': 'hedge', 'flowers': 'flower', 'trees': 'tree', 'benches': 'bench', 'lamps': 'lamp', 'towers': 'tower', 'market': 'stall', 'columns': 'column', 'stepped': 'step', 'braziers': 'brazier'}
MOODS = ('serene', 'serene', 'playful', 'vivid', 'solemn')
ORDER = ('garden', 'park', 'building', 'garden', 'temple', 'park', 'city')


def _ground(taken: list, seed: int) -> list[float]:
    k, turn = len(taken), ((seed % 1000) / 1000 - 0.5) * 0.5
    while True:                                                        # outward along the spiral of a sunflower, to the first free ground
        a, r = k * math.pi * (3 - math.sqrt(5)) + turn, R0 + 16 + 7.5 * math.sqrt(k + 1)
        x, z = math.cos(a) * r, math.sin(a) * r
        if all(math.hypot(x - q[0], z - q[1]) >= SPACING for q in taken):
            return [round(x, 2), round(z, 2)]
        k += 1


def short(text: str, n=52) -> str:
    text = ' '.join(text.split())
    return text if len(text) <= n else text[:n].rsplit(' ', 1)[0].rstrip(' ,.;:') + '…'


def places(talks: list[dict], stones: list[dict]) -> list[dict]:
    out, taken = [], []
    for i, t in enumerate(talks[:MOST]):
        seed = int(hashlib.sha256(t['id'].encode()).hexdigest()[:8], 16)
        rnd, form = random.Random(seed), ORDER[i % len(ORDER)]
        label, hue, may = FORMS[form]
        feats = sorted(may, key=lambda f: rnd.random())[:3 + rnd.randrange(3)]
        own = [s for s in stones if s.get('session') == t['id']]
        best = max((s['value'] for s in own), key=lambda v: v['value'], default=None)
        pos = _ground(taken, seed)
        taken.append(pos)
        words = [w for w in t['first'].split() if len(w) > 4][:6]
        p = {'id': 'pl-' + t['id'].rsplit('-', 1)[1], 'form': form, 'base': form, 'form_label': label, 'seed': seed, 'pos': pos, 'parent': 'temple', 'related': [], 'visits': t['turns'], 'conversations': 1,
             'r': round(min(12.0, 5.5 + 2.0 * math.log2(1 + t['turns']) + 0.6 * min(6, len(own))), 2), 'created_at': t['at'], 'visited_at': t['last'], 'stones': [s['id'] for s in own], 'pebbles': 0,
             'recipe': {'features': feats, 'mood': 'luminous' if best and best['stage'] in ('radiant', 'transcendent') else MOODS[seed % len(MOODS)], 'hue': round((hue + rnd.random() * 0.14 - 0.07) % 1.0, 4), 'form_hue': hue,
                        'density': round(0.35 + rnd.random() * 0.55, 3), 'elements': words,
                        'layout': {'paths': [{'a0': round(rnd.random() * 6.283, 3), 'a1': round(rnd.random() * 6.283, 3), 'r': round(0.3 + rnd.random() * 0.55, 3)} for _ in range(3)],
                                   'clusters': [{'a': round(rnd.random() * 6.283, 3), 'r': round(0.25 + rnd.random() * 0.5, 3), 's': round(0.4 + rnd.random() * 0.6, 3)} for _ in range(2)],
                                   'radius_scale': round(0.75 + rnd.random() * 0.5, 3)},
                        'props': [{'kind': ONE.get(f, f), 'feature': f, 'slot': k, 'hash': rnd.randrange(1 << 32), 'label': words[k] if k < len(words) else ''} for k, f in enumerate(feats)]},
             'origin': 'conversation', 'refined': True, 'title': short(t['first']), 'summary': f'Grown from a talk of {t["turns"]} ' + ('turn.' if t['turns'] == 1 else 'turns.'),
             'eggs': [{'id': f'eg-{s["id"]}', 'kind': 'stele', 'slot': k, 'shape': None, 'mode': None, 'seed': seed + k, 'status': 'ready', 'title': f'Stone {s["id"]}', 'text': s['claim'], 'art': None, 'by': s['persona'], 'at': s['timestamp'], 'tempo': None} for k, s in enumerate(own[:4])]}
        if best:
            n: dict = {}
            for s in own:
                n[s['value']['stage']] = n.get(s['value']['stage'], 0) + 1
            p['crown'] = {'best': best['value'], 'best_stage': best['stage'], 'stages': n}
        out.append(p)
    return out


def extent(ps: list[dict]) -> float:
    return round(max([math.hypot(*p['pos']) + p['r'] for p in ps] or [R0]), 1)
