"""What the two of you have said to each other before (docs/LEARNING.md).  [dream] recall

In a talk the persona is given the few passages of their earlier talks with the person that share the rare words of what is said now, and the same of a talk
that belongs to it in the memory graph (server/tidy.py). Plain counting unless local semantic recall was also enabled. Only their own talks: what was said
to somebody else stays there."""
from __future__ import annotations

import math
import threading
from collections import Counter

from . import graph, notes

LONGEST, MOST = 1400, 3


class Recall:
    def __init__(self, settings, store, tidy=None):
        self.settings, self.store, self.tidy, self.made, self.lock = settings, store, tidy, {}, threading.Lock()
        self.semantic = None

    def pieces(self, pid: str, sid: str) -> tuple:
        """([(time, what was said, its words)], how often each word is in it); made once until the talk goes on."""
        ms = self.store.history(pid, sid)
        with self.lock:
            hit = self.made.get((pid, sid))
        if hit and hit[0] == len(ms):
            return hit[1]
        out = []
        for i, m in enumerate(ms):
            if m['role'] == 'user':
                answer = ms[i + 1]['content'] if i + 1 < len(ms) and ms[i + 1]['role'] == 'assistant' else ''
                cut = lambda t, n: t if len(t) <= n else t[:n].rsplit(' ', 1)[0] + ' …'
                said = f'The person: {cut(m["content"].strip(), 500)}' + (f'\nYou: {cut(answer.strip(), 800)}' if answer else '')
                out.append((float(m.get('ts') or 0), said, Counter(w for w in notes.words(m['content'][:4000] + ' ' + answer[:4000]) if len(w) > 1 and w not in notes.STOP)))
        made = out, Counter(w for _, _, c in out for w in c)
        with self.lock:
            if len(self.made) > 5000:
                self.made.clear()
            self.made[pid, sid] = (len(ms), made)
        return made

    def find(self, pid: str, question: str, session: str, letters: int) -> list[str]:
        if not self.settings.get('dream', 'recall') or letters < 200:
            return []
        want = {w for w in notes.words(question) if len(w) > 1 and w not in notes.STOP and (len(w) > 3 or notes.WIDE.match(w) or w.isdigit())}
        talks = {t['id']: self.pieces(pid, t['id']) for t in self.store.talks(pid) if t['id'] != session} if want else {}
        n = sum(len(p) for p, _ in talks.values())
        if not n:
            return []
        rare = {w: math.log(1 + (n - k + 0.5) / (k + 0.5)) for w in want if (k := sum(o.get(w, 0) for _, o in talks.values()))}
        mean, rows = sum(sum(c.values()) for p, _ in talks.values() for *_, c in p) / n or 1, []
        for sid, (ps, _) in talks.items():
            for at, said, c in ps:
                both = rare.keys() & c.keys()
                if len(both) > 1 or both and len(want) < 3:                # one word in common says little, unless the question has no more
                    size = sum(c.values()) or 1
                    rows.append((sum(rare[w] * c[w] * 2.2 / (c[w] + 1.2 * (0.25 + 0.75 * size / mean)) for w in both), at, sid, said))
        rows.sort(key=lambda r: (-r[0], -r[1]))
        rows, first = [r for r in rows if r[0] >= 0.5 * rows[0][0] and r[0] > 1.0] if rows else [], rows[:1]
        if rows and self.tidy:                                             # what belongs with the talk that fits best comes along, if it has something to say to this at all
            near = self.tied(first[0][2])
            rows += [r for r in sorted((r for r in self.scored(talks, near, rare, mean)), key=lambda r: -r[0])[:1] if r[3] not in {x[3] for x in rows}]
        if self.semantic and len(rows) < MOST:
            found = {r[3] for r in rows}
            candidates = (((0, at, sid, said), said) for sid in reversed(talks)
                          for at, said, _ in reversed(talks[sid][0]) if said not in found and len(said) <= letters)
            rows.extend(self.semantic.best(question, candidates, MOST - len(rows)))
        out, seen = [], set()
        for _, at, sid, said in rows:
            if len(out) == MOST or letters < len(said) or said in seen:
                continue
            seen.add(said)
            out.append((at, f'[{graph.day(at)}]\n{said}'))
            letters -= len(said)
        return [t for _, t in sorted(out)]

    def tied(self, sid: str) -> set:
        me, ties = 'talk/' + sid, self.tidy.ties()
        return {x[5:] for x in [t[0] for t in ties.get(me, ())] + [k for k, v in ties.items() if any(t[0] == me for t in v)] if x.startswith('talk/')}

    @staticmethod
    def scored(talks, sids, rare, mean):
        for sid in sids & talks.keys():
            for at, said, c in talks[sid][0]:
                if both := rare.keys() & c.keys():
                    yield sum(rare[w] for w in both), at, sid, said
