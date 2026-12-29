"""DREAMS.  At night a persona turns the day over: writes the memory page anew, looks for what belongs together, and questions the stones.

    data/memory/<persona>.md     the page they remember by; the person may read, change and empty it at any time
    data/dreams/<id>.json        { persona, at, ended, state: done | failed, words, sparks, talks, until, memory_was, by, error, art }

Nothing a dream finds becomes a stone by itself: it is held out as a spark, and the person decides (docs/STONES.md).  A dream asks the mind twice
(the page, then the dream), and only when there is something new since the last one.  Where pictures can be made, it leaves one behind (server/art.py)."""
from __future__ import annotations

import datetime
import json
import re
import secrets
import threading
import time

from .connect import Refused, load
from .sparks import KINDS, PIECES, Marks
from .store import NotFound, put

PAGE_MOST = 6000
REMEMBER = """It is night and the person is asleep. Write your memory page anew: what you will need to know when you meet again. The person can read it.

THE PAGE AS IT STANDS
{page}

WHAT WAS SAID SINCE THEN
{talks}

Now write the whole page, in the language the two of you speak, in at most 25 short lines that begin with "- ": who the person is as far as they told you, what they are working on, what they decided, what you promised, what is still open. Keep what still holds, correct what has changed, leave out what no longer matters. Write names out and say whose they are, so that every line can be understood alone: not "she" or "it". Only what was said; guess nothing. Do not copy your stones, you are given them anyway; write nothing about this task, about small questions that are answered, or about what was not said. No passwords, keys or account numbers. Answer with the page and nothing else."""
DREAM = """It is night and the person is asleep. You dream: you turn over what was said and what the two of you have kept, and look for the one thought that everything else could lean on.

WHAT WAS SAID SINCE YOUR LAST DREAM
{talks}
{waiting}
First tell the dream, in the language the two of you speak, in three to six plain sentences: what came up, what touched what, what would not let go of you.

Then hold out what you found, at most {most} thoughts, each on a line of its own, exactly in this form (the word before the colon stays as it is):
{forms}

Only what earns it: new, worth changing something for, hard to refute, of use. No line at all is better than a weak one."""


def forms(stones: list[dict]) -> str:
    """The lines a dream may use, with stones that are really there, those tested least first.  Their words stand beside the numbers: with numbers alone a
    model took "1" for the first thought of its own dream, and its doubt lay under the wrong stone (seen with a real one, December 2026)."""
    out = ['[[stone: a new thought from these talks, in one plain sentence]]']
    if stones:
        least = sorted(stones, key=lambda s: (s['value']['held'], s['id']))
        a = least[0]['id']
        out += ['', 'About the stones you have already. A number always means one of these, never a thought that you hold out now: that one has no number yet.', *(f'stone {s["id"]}: “{s["claim"]}”' for s in least[:5]), '',
                f'[[doubt {a}: the strongest honest reason why stone {a} could be wrong]]', f'[[better {a}: stone {a} said more truly or more simply, and still the same thought]]']
        if len(stones) > 1:
            b = least[1]['id']
            out.append(f'[[melt {a} {b}: the one thought that stones {a} and {b} say together]]')
        out += ['', 'The numbers in these lines are examples: write the number of the stone you mean, and read its words once more before you do. The person will see your line right under those words, and must understand it from them alone.',
                'A stone grows by being questioned. Question at least one of those above.']
    return '\n'.join(out)


class Dreams:
    def __init__(self, settings, personas, store, sparks):
        self.settings, self.personas, self.store, self.sparks = settings, personas, store, sparks
        self.talks = self.art = None                          # the talks know how a persona is told who they are, and the art how a dream is painted; app.py ties them together
        self.one, self.now = threading.Lock(), {}             # one dream at a time; { persona: what they are doing }
        self.after = []                                       # what else is done in the night when the dreams are over: work(personas, night)

    # ---- the memory page
    def _page(self, pid: str):
        return self.store.data / 'memory' / f'{pid}.md'

    def page(self, pid: str) -> str:
        if not self.settings.get('dream', 'memory'):
            return ''
        return self.read_page(pid)

    def read_page(self, pid: str) -> str:
        try:
            return self._page(pid).read_text('utf-8').strip()
        except OSError:
            return ''

    def write_page(self, pid: str, text: str, most=PAGE_MOST) -> str:
        if not self.personas.get(pid):
            raise NotFound('nobody of that name lives here')
        text = re.sub(r'^```\w*\n|\n```$', '', str(text).strip()).strip()[:most]
        f = self._page(pid)
        f.parent.mkdir(parents=True, exist_ok=True)
        tmp = f.with_name(f.name + '.new')
        tmp.write_text(text + '\n' if text else '', 'utf-8')
        tmp.replace(f)
        return text

    # ---- what there is to dream about
    def dreams(self, pid='') -> list[dict]:
        d, out = self.store.data / 'dreams', []
        for f in d.glob('*.json') if d.is_dir() else ():
            try:
                x = self.store._read(f, json.loads)
                if isinstance(x, dict) and x.get('persona') and (not pid or x['persona'] == pid):
                    out.append({**x, 'id': f.stem})
            except (OSError, ValueError, TypeError):
                continue
        return sorted(out, key=lambda x: (-float(x.get('at') or 0), x['id']))

    def since(self, pid: str) -> float:
        return max((float(x.get('until') or 0) for x in self.dreams(pid) if x.get('state') == 'done'), default=0.0)

    def said(self, pid: str, letters: int) -> tuple[str, int, float]:
        """(what was said since the last dream, in how many talks, the time of the last word).  When it is too long, the newest words stay."""
        since, talks, last = self.since(pid), [], 0.0
        for t in self.store.talks(pid):
            if t['last'] > since:
                ms = [m for m in self.store.history(pid, t['id']) if float(m.get('ts') or 0) > since]
                if any(m['role'] == 'user' for m in ms):
                    talks.append((t['id'], ms))
                    last = max(last, *(float(m.get('ts') or 0) for m in ms))
        name, out = self.personas.get(pid)['name'], []
        for sid, ms in reversed(talks):
            lines = [f'({name} held this out to the person: {w})' for w in reversed(self.sparks.in_talk(sid))]
            letters -= sum(map(len, lines))
            for m in reversed(ms):
                line = f'{"The person" if m["role"] == "user" else name}: {m["content"].strip()}'
                line = line if len(line) <= 3000 else line[:3000] + ' …'
                letters -= len(line)
                if letters < 0:
                    break
                lines.append(line)
            if lines:
                out.append('\n\n'.join(reversed(lines)))
            if letters < 0:
                break
        return '\n\n--- another talk ---\n\n'.join(reversed(out)), len(talks), last

    def stones(self, pid: str) -> list[dict]:
        return sorted((s for s in self.store.stones() if s['persona'] == pid), key=lambda s: -s['value']['value'])

    def due(self, pid: str, now: float) -> bool:
        """Is there anything new?  A talk or a stone since the last dream; or, once a week, a stone that has not been tested enough."""
        since, stones, last = self.since(pid), self.stones(pid), max((float(x['at']) for x in self.dreams(pid) if x.get('state') == 'done'), default=0.0)
        if any(t['last'] > since for t in self.store.talks(pid)) or any(s['timestamp'] > last for s in stones):
            return True
        asked = {i for s in self.sparks.all(True, pid) if s['kind'] == 'doubt' for i in s['stones']}
        return now - last > 7 * 86400 and any(s['value']['held'] < 3 and s['id'] not in asked for s in stones)

    # ---- dreaming
    def _ask(self, p: dict, dream: str, words: str) -> tuple[str, list]:
        messages, marks, said = [{'role': 'system', 'content': self.talks.system(p, words[-4000:], hold=False)}, {'role': 'user', 'content': words}], Marks(), []
        for kind, what in load(self.settings).send(p, dream, messages, lambda: False):
            if kind == 'text':
                said.append(marks.feed(str(what)))
        return ''.join([*said, marks.feed('', True)]).strip(), marks.found

    def dream(self, pid: str, night=False) -> dict:
        """One dream, from the beginning to the end.  What goes wrong stands in the record; the talks are then dreamed over the next time."""
        p = self.personas.get(pid)
        if not p:
            raise NotFound('nobody of that name lives here')
        with self.one:
            x = {'id': f'{int(time.time()):010d}-{secrets.token_hex(3)}', 'persona': pid, 'at': round(time.time(), 3), 'night': bool(night), 'state': 'failed', 'words': '', 'sparks': [], 'talks': 0, 'until': self.since(pid), 'by': ''}
            try:
                self.now[pid] = 'gathering the day'
                talks, x['talks'], last = self.said(pid, max(4000, self.settings.get('ai', 'memory_chars')) // 2)
                stones = self.stones(pid)
                if self.settings.get('dream', 'memory') and talks:
                    was = self.read_page(pid)
                    page, _ = self._ask(p, 'dream-page-' + x['id'], REMEMBER.format(page=was or '(nothing yet)', talks=talks))
                    if len(page) > 2 and self.read_page(pid) == was:                 # unless the person has written on it meanwhile: theirs stays
                        x['memory_was'] = was
                        self.write_page(pid, page)
                self.now[pid] = 'looking for what belongs together'
                waiting = [s['claim'] for s in self.sparks.all(True, pid)][:8]
                words, found = self._ask(p, 'dream-' + x['id'], DREAM.format(talks=talks or '(nothing new; look at your stones)', forms=forms(stones), most=4 if stones else 3,
                                         waiting='\nTHESE THOUGHTS ARE HELD OUT ALREADY; DO NOT REPEAT THEM\n' + '\n'.join('- ' + w for w in waiting) + '\n' if waiting else '') + (self.art.dream_line() if self.art else ''))
                x['words'] = words[:4000]
                x['sparks'] = [s['id'] for s in self.sparks.take([m for m in found if m[0] in KINDS][:4], pid, source='dream', dream=x['id'])]
                self._paint(x, next((w for k, _, w in found if k in PIECES), ''))
                x.update(state='done', until=max(last, x['until']))
            except Refused as e:
                x['error'] = e.words
            except Exception as e:
                print(f'dream: {type(e).__name__}: {e}', flush=True)
                x['error'] = f'It failed ({type(e).__name__}).'
            finally:
                self.now.pop(pid, None)
            return self._put(x)

    def _paint(self, x: dict, seen='') -> None:
        """The picture of a dream.  When the dream did not say what it looks like, its own words must do."""
        kind = self.art.after_dream() if self.art else ''
        if kind and (seen.strip() or x['words']):
            try:
                x['art'] = self.art.begin(x['persona'], seen if seen.strip() else 'A dream, painted. ' + x['words'][:900], kind, 'dream', dream=x['id'])['id']
            except ValueError:
                pass

    def page_back(self, did: str) -> dict:
        """The memory page as it stood before that dream; pressed again, as it stood until then."""
        x = next((x for x in self.dreams() if x['id'] == did), None)
        if not x or not isinstance(x.get('memory_was'), str):
            raise NotFound('this dream wrote no page')
        now = self.read_page(x['persona'])
        self.write_page(x['persona'], x['memory_was'], None)
        put(self.store.data / 'dreams' / f'{did}.json', {**{k: v for k, v in x.items() if k != 'id'}, 'memory_was': now, 'page_back': not x.get('page_back')})
        return self.state()

    def _put(self, x: dict) -> dict:
        x['ended'] = round(time.time(), 3)
        put(self.store.data / 'dreams' / f'{x["id"]}.json', x)
        return x

    def begin(self, pids: list[str], night=False) -> list[str]:
        """Lets them dream one after the other, without anybody waiting."""
        pids = [p for p in pids if self.personas.get(p) and p not in self.now]
        for p in pids:
            self.now[p] = 'falling asleep'

        def run():
            for p in pids:
                try:
                    self.dream(p, night)
                finally:
                    self.now.pop(p, None)
            for work in self.after:
                try:
                    work(pids, night)
                except Exception as e:
                    print(f'night: {type(e).__name__}: {e}', flush=True)
        if pids or night:
            threading.Thread(target=run, daemon=True).start()
        return pids

    def told(self, pid: str, words: str, memory: str | None, by: str, seen='') -> dict:
        """A dream that an agent from outside dreamed with them (server/door.py)."""
        words = str(words).strip()
        if len(words) < 12:
            raise ValueError('tell the dream in a few sentences')
        if not self.one.acquire(timeout=1):
            raise ValueError('they are dreaming just now; try again in a few minutes')
        try:
            _, talks, last = self.said(pid, 1)
            now = round(time.time(), 3)
            x = {'id': f'{int(now):010d}-{secrets.token_hex(3)}', 'persona': pid, 'at': now, 'night': False, 'state': 'done', 'words': words[:4000], 'talks': talks, 'until': max(last, self.since(pid)), 'by': by,
                 'sparks': [s['id'] for s in self.sparks.all(True, pid) if s['from'] == 'agent' and s['by'] == by and s['at'] > now - 3600]}
            if memory is not None and self.settings.get('dream', 'memory') and len(memory.strip()) > 2:
                x['memory_was'] = self.read_page(pid)
                self.write_page(pid, memory)
            self._paint(x, seen)
            return self._put(x)
        finally:
            self.one.release()

    # ---- the night
    def tick(self, now: float, talking: bool) -> list[str]:
        """Called twice a minute.  Once after each [dream] hour everybody who has something to dream about does; a night the computer slept through is made up for."""
        f = self.store.data / 'dreams' / 'night'
        dreaming = self.settings.get('dream', 'at_night')
        if not dreaming and not self.settings.get('dream', 'learn') and not self.settings.get('library', 'tidy'):
            return []
        t = datetime.datetime.fromtimestamp(now)
        night = t.replace(hour=self.settings.get('dream', 'hour'), minute=0, second=0, microsecond=0)
        night = (night if night <= t else night - datetime.timedelta(days=1)).timestamp()
        try:
            last = float(f.read_text())
        except (OSError, ValueError):
            last = None
        if last is not None and last > now + 60:                             # a clock that ran ahead: the nights count from now
            f.write_text(str(now))
            return []
        if last is not None and (last >= night or talking or self.now):
            return []
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(str(now))
        return self.begin([p for p in self.personas.all() if dreaming and self.due(p, now)], True) if last is not None else []       # just switched on: the first night is the next one

    def state(self) -> dict:
        s = self.settings.all()['dream']
        return {'at_night': s['at_night'], 'hour': s['hour'], 'memory': s['memory'], 'learn': s['learn'], 'recall': s['recall'], 'now': dict(self.now), 'clock': time.strftime('%H:%M'), 'pages': {p: self.read_page(p) for p in self.personas.all()},
                'due': [p for p in self.personas.all() if self.due(p, time.time())], 'dreams': self.dreams()[:40]}

    def set(self, b: dict) -> dict:
        new = {k: b[k] for k in ('at_night', 'memory', 'learn', 'recall') if isinstance(b.get(k), bool)}
        if isinstance(b.get('hour'), int) and not isinstance(b['hour'], bool) and 0 <= b['hour'] <= 23:
            new['hour'] = b['hour']
        if new:
            self.settings.set('dream', **new)
        return self.state()

    def presence(self) -> dict:
        who = next(iter(self.now), None)
        return {'dream': {'active': bool(who), **({'persona': who, 'phase': self.now.get(who, '')} if who else {})},
                'recent': [{'at': x['ended'], 'persona': x['persona'], 'scope': 'temple:' + x['persona'], 'title': '', 'kind': 'painting' if x.get('art') else 'dream'} for x in self.dreams()[:12] if x['state'] == 'done']}
