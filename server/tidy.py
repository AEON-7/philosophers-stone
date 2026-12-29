"""THE MEMORY GRAPH IS PUT IN ORDER, WITH A WAY BACK (docs/LIBRARY.md).  By plain rules; no model is asked for it.

    [library] tidy         at night, what belongs together is linked: a stone, a talk, a memory page, a gathering, a note of the person's.  The links stand
                           under "Related" in the notes this world writes itself (server/graph.py); switched off, they are gone again
              tidy_mine    the notes the person has put into data/vault are tidied as well: links for those that have none, links that led nowhere, one
                           spelling for one tag.  As long as it is false the person is only shown what would be done, and may press each one

    data/library/ties.json     which kept things belong together, and why; and what the person did not want
    data/tidy/<id>.json        one night, or one press: every change with the text before and after, written before the note is touched

Only data/vault is ever changed.  A folder the person named is read and never written to.  Two notes with the same words become one only when the
person says so.  Every change can be taken back, alone, with its night, or with every night since; what was taken back is not done again.  If the note
has been changed since, only what was done here is taken out of it; where both changed the same lines, it is left as it is."""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import threading
import time
from collections import Counter

from . import library, notes
from .store import NotFound, put

TOUCH, LINKS_IN, TIES, A_NIGHT, REST_S, LONGEST = 0.24, 6, 3, 40, 3600, 60000
KINDS = {'link': 'a link to what belongs with it', 'mend': 'a link that led nowhere', 'tag': 'one spelling for one tag', 'copy': 'two notes with the same words'}


def key_of(*parts) -> str:
    return hashlib.sha256('\x1f'.join(parts).encode('utf-8', 'surrogatepass')).hexdigest()[:16]


class Tidy:
    def __init__(self, settings, library_):
        self.settings, self.library, self.one = settings, library_, threading.Lock()
        self._ties, self._seen, self.now = None, None, False
        library_.graph.tidy = self

    def on(self) -> bool:
        return self.settings.get('library', 'tidy')

    # ---- what belongs together among the kept things
    @property
    def file(self):
        return self.settings.data / 'library' / 'ties.json'

    def book(self) -> dict:
        """{ties: {kept id: [[what, title, [words]]]}, no: [keys]}.  what: a kept id, '/path' in data/vault, or 'path' in the folder the person named."""
        try:
            st = self.file.stat()
            seen = (st.st_mtime_ns, st.st_size)
        except OSError:
            return {'ties': {}, 'no': []}
        if seen != self._seen:
            try:
                d = json.loads(self.file.read_text('utf-8'))
                self._ties = {'ties': {str(k): [[str(a), str(b), [str(w) for w in c]] for a, b, c in v] for k, v in d['ties'].items()}, 'no': [str(x) for x in d['no']]}
            except (OSError, ValueError, KeyError, TypeError, AttributeError):
                self._ties = {'ties': {}, 'no': []}
            self._seen = seen
        return self._ties

    def keep_book(self, d: dict) -> None:
        put(self.file, {'ties': {k: v for k, v in d['ties'].items() if v}, 'no': d['no'][-5000:]})

    def ties(self) -> dict:
        return self.book()['ties'] if self.on() else {}

    def stamp(self):
        """Changes whenever the ties do, or are switched on or off."""
        self.book()
        return self._seen if self.on() else None

    # ---- looking: everything as it is now
    def cards(self) -> dict:
        """{name: {title, words, kind, links}} of all there is.  A kept thing goes by its id and by what was really said, not by the note that is made of it."""
        lib = self.library
        with lib.lock:
            lib.look(True)
            items, entries = lib.graph.items(), dict(lib.notes)
            name = {e.id: e.kid or rel for rel, e in entries.items()}
            links = {name[i]: {name[x] for x in to.values()} for i, to in lib.to.items() if i in name}
            out = {}
            for kid, it in items.items():
                out[kid] = {'title': it.title, 'text': lib.graph.said(kid), 'mine': False, 'who': it.who, 'links': set(links.get(kid, ())), 'entry': None}
            for rel, e in entries.items():
                if not e.kid and (text := self.text(rel)) is not None:
                    out[rel] = {'title': e.title, 'text': library.head(text)[1][:LONGEST], 'mine': rel[0] == '/', 'who': e.who, 'links': links.get(rel, set()), 'entry': e}
            for kid, v in lib.graph.leads_to(items).items():               # also while kept = false and nothing is written
                out[kid]['links'] |= v & out.keys()
        return out

    def text(self, rel: str) -> str | None:
        raw = self.library._open(rel, library.MOST_FILE)
        try:
            return raw.decode('utf-8') if raw is not None else None
        except UnicodeDecodeError:                                         # what cannot be read with certainty is not written either
            return None

    def related(self, cards: dict) -> tuple:
        """What belongs together: (the ties that still hold, new ones for the kept things, links for the person's own notes)."""
        rel = notes.Related({k: (notes.words(c['title']), notes.words(notes.plain(c['text']))) for k, c in cards.items()})
        no, near, into, ties, links = set(self.book()['no']), {}, Counter(), {}, {}
        old = {k: [[b, cards[b]['title'], why] for b, _, why in v if b in cards] for k, v in self.book()['ties'].items() if k in cards}
        tied = {k: list(v) for k, v in old.items()}
        for v in tied.values():
            into.update(t[0] for t in v)

        def nearest(o):
            if o not in near:
                near[o] = {x for _, x in rel.near(o)}
            return near[o]
        joined = lambda a, b: b in cards[a]['links'] or a in cards[b]['links'] or any(t[0] == b for t in tied.get(a, ())) or any(t[0] == a for t in tied.get(b, ()))
        found = []
        for a, c in cards.items():
            kept = c['entry'] is None
            if not kept and (not c['mine'] or len(c['links']) > 1 or any(a in cards[o]['links'] for o in cards[a]['links'])):
                continue
            for s, b in rel.near(a, lambda b, a=a: not joined(a, b) and key_of('tie', *sorted((a, b))) not in no):
                if s >= TOUCH and len(why := rel.why(a, b)) == 3 and a in nearest(b):
                    found.append((-s, a, b, why))
        for _, a, b, why in sorted(found):
            if cards[a]['entry'] is None or cards[b]['entry'] is None:     # the note of a kept thing leads to the other; a note of the person's needs no change for it
                a, b = (a, b) if cards[a]['entry'] is None else (b, a)
                if joined(a, b) or len(tied.get(a, ())) >= TIES or into[b] >= LINKS_IN or cards[b]['entry'] is not None and not notes.linkable(b.lstrip('/')):
                    continue
                tied.setdefault(a, []).append([b, cards[b]['title'], why])
                ties.setdefault(a, []).append([b, cards[b]['title'], why])
            else:
                if any(x[0] == a for x in links.get(b, ())) or len(links.get(a, ())) >= 2 or into[b] >= LINKS_IN:
                    continue
                links.setdefault(a, []).append((b, cards[b]['title'], why))
            into[b] += 1
        return old, ties, links

    # ---- what would be done with the notes of the person
    def wanted(self, cards=None, links=None) -> list[dict]:
        """[{key, kind, rel, title, why, before, after}], each for one note.  Nothing is written by looking."""
        cards = cards or self.cards()
        links = self.related(cards)[2] if links is None else links
        no, out, lib, now = set(self.book()['no']), [], self.library, time.time()
        mine = {}
        for rel, c in cards.items():
            if c['mine'] and (text := self.text(rel)) is not None and not notes.barred(rel, text):
                try:
                    if now - os.stat(os.path.join(lib.home, rel[1:])).st_mtime > REST_S:       # somebody may be writing in it
                        mine[rel] = text
                except OSError:
                    continue

        def add(kind, rel, detail, why, after):
            k = key_of(kind, rel, detail)
            if after and after != mine[rel] and k not in no and self.sound(kind, mine[rel], after):
                out.append({'key': k, 'kind': kind, 'rel': rel, 'title': cards[rel]['title'], 'why': why, 'before': mine[rel], 'after': after})
        said = lambda text: ' '.join(library.head(text)[1].split())
        by_slug = {}
        for rel, e in lib.notes.items():
            for s in {notes.slug(rel.rsplit('/', 1)[-1][:-3]), notes.slug(e.title)} - {''}:
                by_slug.setdefault(s, set()).add(rel)
        used = Counter(t for rel in mine for t in lib.notes[rel].tags)
        one, bodies = notes.spellings(used), {}
        for rel, text in sorted(mine.items()):
            e = lib.notes.get(rel)
            if not e:
                continue
            for t in e.out:
                if '://' in t or lib.to.get(e.id, {}).get(t) or lib._lead(rel, t):
                    continue
                to = {r for r in by_slug.get(notes.slug(t.rsplit('/', 1)[-1].removesuffix('.md')), ()) if r != rel and r[0] == '/'}
                if len(to) == 1 and notes.linkable(next(iter(to))[1:]):
                    r = to.pop()
                    add('mend', rel, t, f'“{clean(t)}” led nowhere. There is one note of nearly that name: “{clean(lib.notes[r].title)}”.', notes.mend(text, t, r[1:]))
            for t in sorted({t for t in e.tags if t in one}):
                after = self.respell(text, t, one[t]) if t.casefold() == one[t].casefold() else notes.into_list(text, 'tags', [one[t]], [t])
                add('tag', rel, t, f'The tag “{t}” is written “{one[t]}” elsewhere.', after)
            body = said(text)
            ways = [w for w in links.get(rel, ()) if (w[0][0] == '/' or w[0] in lib.graph._load()) and said(mine.get(w[0], '')) != body]      # a copy is no neighbour
            for b, title, why in ways:
                to = b[1:] if b[0] == '/' else lib.graph._load()[b]['rel']
                if to and notes.linkable(to):
                    add('link', rel, b, f'Like “{clean(title)}”, it speaks of {three(why)}.', notes.link_lines(text, [f'- Related: {notes.link_to(to, title)} (both speak of {three(why)})']))
            if len(body) >= 200:
                bodies.setdefault((body, e.who if e.who[0] != '*' else ''), []).append(rel)      # two personas may each have the same words
        for rels in bodies.values():
            rels.sort(key=lambda r: (-len(lib.back.get(lib.notes[r].id, ())), lib.notes[r].at, r))
            for r in rels[1:] if notes.linkable(rels[0][1:]) else ():
                keep = rels[0]
                add('copy', r, keep, f'It says word for word the same as “{clean(cards[keep]["title"])}”, in {folder(keep)}. That one stays; this one would lead on to it.', notes.pointer(mine[r], cards[r]['title'], keep[1:], cards[keep]['title']))
        return sorted(out, key=lambda x: (list(KINDS).index(x['kind']), x['rel'], x['key']))

    @staticmethod
    def respell(text: str, old: str, new: str) -> str | None:
        """The same tag with other capital letters: the word itself changes in its place."""
        m = library.HEAD.match(text)
        n = re.subn(r'(?<![\w-])' + re.escape(old) + r'(?![\w-])', lambda _: new, m[0]) if m else ('', 0)
        got = n[0] + text[m.end():] if n[1] == 1 else None
        return got if got and set(library.head(got)[0]) == set(library.head(text)[0]) else None

    @staticmethod
    def sound(kind: str, before: str, after: str) -> bool:
        """Is everything still there?  Asked before a note is written, for each kind in its own way."""
        a, b = library.head(before)[1], library.head(after)[1]
        if kind == 'link':
            return all(line in after for line in before.splitlines()) and len(after) > len(before)
        if kind == 'mend':
            return library.HEAD.sub('', before) != '' and notes.words(notes.plain(a)) == notes.words(notes.plain(b)) and len(library.LINK.findall(a)) == len(library.LINK.findall(b))
        return a == b if kind == 'tag' else True

    # ---- the nights
    def nights(self) -> list[dict]:
        d, out = self.settings.data / 'tidy', []
        for f in d.glob('*.json') if d.is_dir() else ():
            try:
                x = json.loads(f.read_text('utf-8'))
                if isinstance(x, dict) and isinstance(x.get('changes'), list):
                    out.append({**x, 'id': f.stem})
            except (OSError, ValueError):
                continue
        return sorted(out, key=lambda x: (-float(x.get('at') or 0), x['id']))

    def save(self, x: dict) -> None:
        put(self.settings.data / 'tidy' / f'{x["id"]}.json', x)

    def write(self, rel: str, was: str, text: str) -> bool:
        """Sets a note in place, if it still says what it said.  It keeps its time and its rights."""
        lib = self.library
        with lib.lock:
            if self.text(rel) != was:
                return False
            path = os.path.join(lib.home, rel[1:])
            st = os.stat(path)
            lib.graph._write(lib.home, rel[1:], text)
            os.chmod(path, st.st_mode & 0o777)
            os.utime(path, ns=(st.st_atime_ns, st.st_mtime_ns))
            return True

    def carry_out(self, how: str, changes: list[dict], ties: dict, names: dict) -> dict | None:
        """how: night | hand.  First the whole of it is written down, then it is done, one note after the other."""
        rows = [{'kind': 'tie', 'key': key_of('tie', *sorted((a, b))), 'a': a, 'b': b, 'title': names[a], 'to': title, 'why': f'Both speak of {three(why)}.', 'words': why, 'state': 'done'} for a, v in ties.items() for b, title, why in v]
        if not rows and not changes:
            return None
        x = {'id': f'{int(time.time()):010d}-{secrets.token_hex(3)}', 'at': round(time.time(), 3), 'how': how, 'changes': rows + [{**c, 'state': 'planned'} for c in changes]}
        self.save(x)
        if rows:
            d = self.book()
            book = {'ties': {k: list(v) for k, v in d['ties'].items()}, 'no': d['no']}
            for r in rows:
                book['ties'].setdefault(r['a'], []).append([r['b'], r['to'], r['words']])
            self.keep_book(book)
        for c in x['changes']:
            if c['state'] == 'planned':
                try:
                    c['state'] = 'done' if self.write(c['rel'], c['before'], c['after']) else 'changed meanwhile'
                except OSError as e:
                    c['state'] = f'not written: {e.strerror or type(e).__name__}'
        self.save(x)
        if once := [c['key'] for c in x['changes'] if c['kind'] != 'tie' and c['state'] == 'done']:       # each thing once: whoever takes a link out of their note by hand does not find it there again
            d = self.book()
            self.keep_book({'ties': d['ties'], 'no': list(dict.fromkeys([*d['no'], *once]))})
        self.library.look(True)
        return x

    def night(self, how='night') -> dict | None:
        """One round.  -> its record, or None when there was nothing to do."""
        if not self.on() or not self.settings.get('world', 'started') or not self.library.own().is_dir():
            return None
        with self.one:
            self.now = True
            try:
                self.pick_up()
                cards = self.cards()
                old, new, links = self.related(cards)
                if old != self.book()['ties']:                             # what is gone leads nowhere any more, and what is called otherwise now is called so here
                    self.keep_book({'ties': old, 'no': self.book()['no']})
                do = []
                if self.settings.get('library', 'tidy_mine'):
                    seen = set()
                    for c in self.wanted(cards, links):                    # one change a night for each note: the next one is made from what it then says
                        if c['kind'] != 'copy' and c['rel'] not in seen and len(do) < A_NIGHT:
                            seen.add(c['rel'])
                            do.append(c)
                return self.carry_out(how, do, new, {k: c['title'] for k, c in cards.items()})
            finally:
                self.now = False

    def pick_up(self) -> None:
        """What a power failure broke off: a note either says what was planned, or what it said before."""
        for x in self.nights():
            left = [c for c in x['changes'] if c['state'] == 'planned']
            for c in left:
                c['state'] = 'done' if self.text(c['rel']) == c['after'] else 'not done'
            if left:
                self.save(x)

    # ---- what the person decides
    def do(self, keys: list[str]) -> dict:
        """Carries out what was shown, as long as it is still the same."""
        with self.one:
            left, done = set(keys), None
            while left:                                                    # several for one note: one after the other, each from what the note then says
                seen, now = set(), []
                for c in self.wanted():
                    if c['key'] in left and c['rel'] not in seen:
                        seen.add(c['rel'])
                        now.append(c)
                if not now:
                    break
                left -= {c['key'] for c in now}
                done = self.carry_out('hand', now, {}, {}) or done
            if not done:
                raise ValueError('These notes have changed meanwhile. Look once more.')
        return self.state()

    def no(self, keys: list[str]) -> dict:
        """Never propose this again."""
        with self.one:
            d = self.book()
            self.keep_book({'ties': d['ties'], 'no': list(dict.fromkeys([*d['no'], *(k for k in keys if re.fullmatch(r'[0-9a-f]{16}', k))]))})
        return self.state()

    def back(self, night='', key='', since='') -> dict:
        """Takes back one change of a night, the whole night, or every night from `since` on.  Nobody loses a word by it."""
        with self.one:
            all_ = self.nights()
            todo = [x for x in all_ if x['id'] == night] or [x for x in all_ if since and x['id'] >= since]
            if not todo:
                raise NotFound('there is no such night')
            left = []
            for x in todo:                                                 # the newest first
                for c in reversed(x['changes']):
                    if c['state'] == 'done' and (not key or c['key'] == key):
                        c['state'] = self.undo(c)
                        if c['state'] == 'left':
                            left.append(c['title'])
                self.save(x)
            self.library.look(True)
        return {**self.state(), 'left': left}

    def undo(self, c: dict) -> str:
        d = self.book()
        book = {'ties': {k: list(v) for k, v in d['ties'].items()}, 'no': list(dict.fromkeys([*d['no'], c['key']]))}
        if c['kind'] == 'tie':
            book['ties'][c['a']] = [t for t in book['ties'].get(c['a'], []) if t[0] != c['b']]
            self.keep_book(book)
            return 'back'
        now = self.text(c['rel'])
        if now is None:                                                    # the person has let the note go, or moved it: nothing to take back
            return 'gone'
        text = c['before'] if now == c['after'] else notes.unpick(c['before'], c['after'], now)
        if text is None or not self.write(c['rel'], now, text):
            return 'left'
        self.keep_book(book)
        return 'back'

    def set(self, b: dict) -> dict:
        new = {k: b[k] for k in ('tidy', 'tidy_mine') if isinstance(b.get(k), bool)}
        if new:
            self.settings.set('library', **new)
            self.library.look(True)
        return self.state()

    def state(self) -> dict:
        """For the page.  The texts themselves stay here; of each change only the lines that are other are shown."""
        s = self.settings.all()['library']
        show = lambda c: {**{k: c.get(k) for k in ('key', 'kind', 'title', 'why', 'to', 'state')}, 'where': folder(c['rel']) if c.get('rel') else '', 'rows': notes.rows(c['before'], c['after']) if c.get('rel') else []}
        return {'tidy': s['tidy'], 'tidy_mine': s['tidy_mine'], 'kept': s['kept'], 'now': self.now, 'nights': [{'id': x['id'], 'at': x['at'], 'how': x['how'], 'n': len(x['changes']), 'changes': [show(c) for c in x['changes'][:80]]} for x in self.nights()[:40]],
                'ties': sum(map(len, self.book()['ties'].values()))}

    def look(self) -> dict:
        """What would be done with the notes of the person, asked for by the page."""
        with self.one:
            rows = self.wanted()
        return {'wanted': [{**{k: c[k] for k in ('key', 'kind', 'title', 'why')}, 'where': folder(c['rel']), 'rows': notes.rows(c['before'], c['after'])} for c in rows[:200]], 'n': len(rows), 'kinds': KINDS}


def clean(t: str) -> str:
    return notes.clean(t, 80)


def folder(rel: str) -> str:
    up = rel.lstrip('/').rsplit('/', 1)
    return up[0] if len(up) > 1 else 'data/vault'


def three(ws: list[str]) -> str:
    return ', '.join(ws[:-1]) + ' and ' + ws[-1] if len(ws) > 1 else ''.join(ws)
