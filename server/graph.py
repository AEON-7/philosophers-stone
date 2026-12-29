"""THE MEMORY GRAPH THAT THIS WORLD WRITES (docs/LIBRARY.md).  What is kept here, stones, talks, gatherings and memory pages, becomes notes in the
world's own vault, data/vault: plain Markdown files that link to each other, for the Grand Library, for Obsidian and for every other editor.

    Stones/<the claim>.md     Talks/<persona>/<day> <first words>.md     Memory/What <persona> remembers.md     Gatherings/<day> <title>.md

It writes there and nowhere else, never into a folder that the person named ([library] folder), and through no link of the file system.  The things
themselves stay where they were, in data/: a note is their copy to read and to link to, and changing it changes no stone and no memory.

A note the person has changed is theirs.  It is not touched again; when there is something new to say, a new note is written beside it.  A note they
have moved or renamed is found again by the line `kept:` at its head, and one they have deleted stays away.  When a thing is forgotten here, or with
[library] kept = false, its note goes too, if it is still as it was written.  data/library/written.json remembers which note is whose."""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import time
import unicodedata
from pathlib import Path

from .store import SESSION, put

SPEC, MOST = 'temple/graph@1', 1_800_000
PRIVATE = ('talk', 'memory', 'gathering')                 # what a guest at the door reads only where the person lets them read their talks
FOLDERS = ('Stones', 'Talks', 'Memory', 'Gatherings')
RESERVED = {'con', 'prn', 'aux', 'nul', *(f'{a}{n}' for a in ('com', 'lpt') for n in range(1, 10))}


def day(at: float) -> str:
    t = time.localtime(at)
    return f'{t.tm_mday} {time.strftime("%B %Y", t)}'


def line(text: str, most: int) -> str:
    text = ' '.join(re.sub(r'[\[\]|#*_`]+', ' ', re.sub(r'<(?=[A-Za-z/!?%])', '‹', text)).split())
    return text if len(text) <= most else text[:most].rsplit(' ', 1)[0].rstrip(' ,;:.') + ' …'


def safe(name: str, most=90) -> str:
    """A name that every file system takes, and that a link can hold."""
    name = ' '.join(re.sub(r'[\x00-\x1f\x7f\\/:*?"<>|#^\[\]%]+|\.{2,}', ' ', unicodedata.normalize('NFC', name)).split()).lstrip('. ')
    while len(name.encode('utf-8', 'ignore')) > most:
        name = name[:-1]
    name = name.encode('utf-8', 'ignore').decode('utf-8').rstrip('. …')
    return (name + ' -' if name.split('.')[0].strip().casefold() in RESERVED else name) or 'Without a name'


def tame(text: str) -> str:
    """What was said, for a file that other programs open as well: it shows no picture from the net there, is no page and runs nothing."""
    out, inside = [], ''
    for x in text.replace('\r\n', '\n').split('\n'):
        m = re.match(r'\s*(`{3,}|~{3,})\s*(\w*)', x)
        if inside:
            inside = '' if m and x.strip().startswith(inside) and not m[2] else inside
        elif m:
            inside = m[1]
            x = re.sub(r'(?i)(`{3,}|~{3,})\s*(dataview|dataviewjs|tasks|query|templater|button)\b.*', r'\1', x)
        else:
            x = ''.join(re.sub(r'^`(\$?=)', r'` \1', p) if i % 2 else re.sub(r'(?<!\\)<(?=[A-Za-z/?%])', r'\\<', p.replace('![', '!\\[').replace('<!', '\\<\\!')) for i, p in enumerate(re.split(r'(`[^`]+`)', x)))
        out.append(x)
    return '\n'.join(out + ([inside] if inside else []))


def plain(text: str) -> str:
    """A note without the places its links lead to: an editor that corrects them after a move has not changed what it says."""
    return re.sub(r'\[\[[^\]\n|]*\|', '[[|', text.replace('\r\n', '\n')).rstrip()


def sum_of(text: str) -> str:
    return hashlib.sha256(plain(text).encode('utf-8', 'surrogatepass')).hexdigest()[:24]


class Item:
    __slots__ = ('kid', 'who', 'kind', 'title', 'at', 'key', 'name', 'body')

    def __init__(self, kid, who, kind, title, at, key, name, body):
        self.kid, self.who, self.kind, self.title, self.at, self.key, self.name, self.body = kid, who, kind, title or kind, int(at), key, name, body


class Graph:
    def __init__(self, store, personas, dreams):
        self.store, self.personas, self.dreams, self.circles = store, personas, dreams, None      # circles: server/circle.py, tied in by app.py
        self.tidy = None                                  # server/tidy.py: what belongs together
        self.state, self.done, self.trouble, self.old = None, {}, '', set()       # old: made room for newer ones; the note stays, as one of the person's

    @property
    def file(self) -> Path:
        return self.store.data / 'library' / 'written.json'

    # ---- what there is to write
    def items(self) -> dict:
        """{ kept id: Item }.  A body is a function: it is asked only when something has changed, and gets `to(kept id, words)`, which makes a link."""
        out, people, stones, of = {}, self.personas.all(), self.store.stones(True), {}
        stones = [s for s in stones if s['persona'] in people]
        claims = {s['id']: line(s['claim'], 200) for s in stones}
        for s in stones:
            if s.get('session'):
                of.setdefault(s['session'], []).append(s)

        def add(*a):
            out[a[0]] = Item(*a)
        date = lambda at: time.strftime('%Y-%m-%d', time.localtime(at))
        for pid, p in people.items():
            for t in self.store.talks(pid):
                mine = of.get(t['id'], [])
                if t['answers']:
                    add(f'talk/{t["id"]}', pid, 'talk', line(t['first'], 90), t['at'], (t['last'], t['turns'], t['answers'], p['name'], *(s['id'] for s in mine)),
                        f'Talks/{safe(p["name"], 60)}/{safe(date(t["at"]) + " " + line(t["first"], 60))}', lambda to, p=p, sid=t['id'], mine=mine: self.talk(to, p, sid, mine))
            page = self.dreams.read_page(pid)
            if page:
                f, mine = self.dreams._page(pid), [s for s in stones if s['persona'] == pid and s.get('state', 'stands') == 'stands']
                add(f'memory/{pid}', pid, 'memory page', f'What {p["name"]} remembers', f.stat().st_mtime if f.is_file() else time.time(), (page, p['name'], *(s['id'] for s in mine)),
                    'Memory/' + safe(f'What {p["name"]} remembers'), lambda to, page=page, mine=mine: tame(page) + self.list('What you kept together', mine, to))
        for s in stones:
            add(f'stone/{s["id"]}', s['persona'], 'stone', line(s['claim'], 160), s['timestamp'], (s['claim'], s.get('state'), len(s.get('events', [])), s['value']['stage'], people[s['persona']]['name']),
                'Stones/' + safe(line(s['claim'], 80)), lambda to, i=s['id']: self.stone(to, i, claims))
        for c in self.circles.kept() if self.circles else ():
            add(f'gathering/{c["id"]}', '*gatherings', 'gathering', c['title'] or 'A gathering', c['made'], (c['at'], c['next']), 'Gatherings/' + safe(date(c['made']) + ' ' + line(c['title'] or 'A gathering', 60)),
                lambda to, c=c: tame(self.circles.as_text(c['id'])) + '\n\nWith ' + ', '.join(to(f'memory/{p}', name) for p, name in c['with']) + '.')
        for kid, rows in self.tidy.ties().items() if self.tidy else ():
            if (it := out.get(kid)) and (rows := [r for r in rows if r[0][0] == '/' or r[0] in out]):       # (what lies in a folder the person named is shown in the library only)
                it.key, it.body = (*it.key, json.dumps(rows)), lambda to, body=it.body, rows=rows: body(to) + self.related(rows, to)
        return out

    @staticmethod
    def related(rows, to) -> str:
        out = []
        for what, title, why in rows:
            t = f'[[{what[1:-3]}|{line(title, 90)}]]' if what[0] == '/' else to(what, line(title, 90))
            if t.startswith('[['):
                out.append(f'- {t} (both speak of {", ".join(why[:-1])} and {why[-1]})')
        return '\n\n## Related\n\n' + '\n'.join(out) if out else ''

    def said(self, kid: str) -> str:
        """What a kept thing really says, without the words that this program puts around it."""
        kind, _, i = kid.partition('/')
        if kind == 'stone':
            return self.store.stone(int(i))['claim']
        if kind == 'memory':
            return self.dreams.read_page(i)
        if kind == 'talk':
            return '\n'.join(m['content'] for m in self.store.history(SESSION.match(i)[1], i))
        return self.circles.as_text(i) if self.circles else ''

    def leads_to(self, items: dict) -> dict:
        """{ kept id: the kept ids its note leads to by itself }"""
        out, talks = {k: set() for k in items}, {k[5:] for k in items if k.startswith('talk/')}
        for s in self.store.stones(True):
            if f'stone/{s["id"]}' in out:
                out[f'stone/{s["id"]}'] |= {f'memory/{s["persona"]}', *(f'stone/{n}' for n in s.get('from', ())), *([f'stone/{s["into"]}'] if s.get('into') else ()), *([f'talk/{s["session"]}'] if s.get('session') in talks else ())}
        for k, it in items.items():
            if k.startswith('talk/'):
                out[k].add('memory/' + it.who)
        return out

    @staticmethod
    def list(title, stones, to):
        return f'\n\n## {title}\n\n' + '\n'.join('- ' + to(f'stone/{s["id"]}', line(s['claim'], 200)) for s in stones) if stones else ''

    def talk(self, to, p, sid, stones) -> str:
        out, last = [f'With {to("memory/" + p["id"], p["name"])}.'], ''
        for m in self.store.history(p['id'], sid):
            t = day(float(m.get('ts') or 0))
            if t != last:
                out.append(f'*{t}*')
                last = t
            out.append(f'**{"You" if m["role"] == "user" else p["name"]}**\n\n{tame(m["content"].strip())}')
        return '\n\n'.join(out) + self.list('What you kept of it', stones, to)

    def stone(self, to, i: int, claim: dict) -> str:
        s = self.store.stone(i)
        name, state = (self.personas.get(s['persona']) or {}).get('name', s['persona']), s.get('state', 'stands')
        held = int(s.get('held', 0))
        told = [f'Stone {s["id"]}, kept with {to("memory/" + s["persona"], name)} on {day(s["timestamp"])}.',
                {'stands': f'It stands as {s["value"]["stage"]}' + (f', and has held against {held} {"challenge" if held == 1 else "challenges"}' if held else ', and nothing has tested it yet') + ('. It is still an open question.' if s['unresolved'] else '.'),
                 'melted': 'It was melted into another one.', 'shattered': 'It broke.'}.get(state, '')]
        if s.get('session'):
            first = next((m['content'] for m in self.store.history(s['persona'], s['session']) if m['role'] == 'user'), '') if s['session'].startswith(f'temple-{s["persona"]}-') else ''
            if first:
                told.append(f'It comes from the talk {to("talk/" + s["session"], line(first, 90))}.')
        if s.get('into'):
            told.append(f'It lives on in {to("stone/" + str(s["into"]), claim.get(s["into"]) or "stone " + str(s["into"]))}.')
        if s.get('from'):
            told.append('It was made of:\n\n' + '\n'.join('- ' + to(f'stone/{n}', claim.get(n) or f'stone {n}') for n in s['from']))
        story = '\n'.join(f'- {day(e["at"])}: {e["kind"]}' + (f', {tame(e["detail"])}' if e.get('detail') else '') for e in s.get('events', []))
        return '> ' + tame(s['claim']).replace('\n', '\n> ') + '\n\n' + '\n\n'.join(t for t in told if t) + (f'\n\n## Its story\n\n{story}' if story else '')

    def note(self, it: Item, to) -> str:
        """The whole file: a head that Obsidian and this library read, and the text."""
        title = it.title.replace('\\', ' ').replace('"', "'")
        body = it.body(to)
        if len(body.encode('utf-8', 'replace')) > MOST:
            body = body.encode('utf-8', 'replace')[:MOST].decode('utf-8', 'ignore') + '\n\n(It goes on.)'
        return '\n'.join(['---', f'title: "{title}"', f'type: {it.kind}', *([] if it.who.startswith('*') else [f'persona: {it.who}']), f'date: {time.strftime("%Y-%m-%d", time.localtime(it.at))}', f'kept: {it.kid}', '---', '', body, ''])

    # ---- the notes themselves
    def _load(self):
        if self.state is None:
            try:
                d = json.loads(self.file.read_text('utf-8'))['notes']
                self.state = {str(k): {'rel': str(v['rel']), 'sum': str(v['sum'])} for k, v in d.items()}
            except (OSError, ValueError, KeyError, TypeError, AttributeError):       # none yet, or spoilt: notes that are still as written are recognised by their text
                self.state = {}
        return self.state

    @staticmethod
    def _write(root: str, rel: str, text: str) -> None:
        path = os.path.join(root, *rel.split('/'))
        up = os.path.dirname(path)
        if os.path.realpath(up) != up:                    # a link lies on the way: this would be another place than it seems
            raise OSError('a link lies on the way to ' + rel.split('/')[0])
        os.makedirs(up, exist_ok=True)
        new = os.path.join(up, f'.{secrets.token_hex(6)}.new')
        try:
            with open(new, 'x', encoding='utf-8', errors='replace', newline='\n') as f:
                f.write(text)
            os.replace(new, path)
        except OSError:
            try:
                os.unlink(new)
            except OSError:
                pass
            raise

    def _remove(self, root: str, rel: str) -> None:
        path = os.path.join(root, *rel.split('/'))
        os.unlink(path)
        parts = rel.split('/')[:-1]
        while parts and parts[0] in FOLDERS:              # a folder it has made itself goes when nothing lies in it
            try:
                os.rmdir(os.path.join(root, *parts))
            except OSError:
                return
            parts.pop()

    def shown(self) -> dict:
        """What is written now: { path in the vault: Item }.  Looks, and writes nothing."""
        items = self.items()
        return {r['rel']: items[k] for k, r in self._load().items() if r['rel'] and k in items}

    def sync(self, root: str, on: bool, files: dict, read) -> bool:
        """Brings the notes up to date.  files: { path in the vault: (its `kept:` line or '', a stamp that changes with it) }, just looked at; read(path) -> text or None.  True: something was written."""
        items, state = self.items() if on else {}, self._load()
        was, wrote, self.trouble = json.dumps(state, sort_keys=True), False, ''
        while self.old:
            state.pop(self.old.pop(), None)
        found = {}
        for rel, (kid, _) in sorted(files.items()):
            if kid:
                found.setdefault(kid, []).append(rel)
        try:
            for kid in [k for k in state if k not in items]:
                for rel in {state[kid]['rel'], *found.get(kid, ())} - {''}:
                    text = read(rel)
                    if text is not None and sum_of(text) == state[kid]['sum']:
                        self._remove(root, rel)
                        files.pop(rel, None)
                        wrote = True
                del state[kid]
                self.done.pop(kid, None)
            taken = {rel.casefold() for rel in files}

            def free(name):
                for n in range(1, 10_000):
                    rel = name + (f' {n}' if n > 1 else '') + '.md'
                    if rel.casefold() not in taken and not os.path.lexists(os.path.join(root, *rel.split('/'))):
                        taken.add(rel.casefold())
                        return rel
                raise OSError('no free name for ' + name)
            for kid, it in items.items():
                r = state.get(kid)
                if r is None:
                    old = found.get(kid, [])
                    state[kid] = {'rel': old[0] if old else free(it.name), 'sum': ''}
                elif r['rel'] and r['rel'] not in files:
                    r['rel'] = next(iter(found.get(kid, ())), '')       # moved by the person, or deleted: then it stays away
            for _ in range(3):
                again = False
                for kid, it in items.items():
                    r = state.get(kid)
                    if not r or not r['rel']:
                        continue
                    d = self.done.get(kid)
                    if d and d[0] == it.key and d[1] == r['rel'] and all(state.get(k, {}).get('rel', '') == x for k, x in d[2].items()) and d[3] is not None and d[3] == files.get(r['rel'], ('', None))[1]:
                        continue
                    leads = {}

                    def to(k, words):
                        leads[k] = rel = state.get(k, {}).get('rel', '')
                        return f'[[{rel[:-3]}|{words}]]' if rel else words
                    text = self.note(it, to)
                    there, new = read(r['rel']) if r['rel'] in files else None, sum_of(text)
                    if there is not None and there != text and sum_of(there) != r['sum']:       # changed by the person
                        if new != r['sum'] and sum_of(there) != new:
                            r['rel'], there, again = free(it.name), None, True
                    if there is None or there != text and sum_of(there) == r['sum']:
                        try:
                            self._write(root, r['rel'], text)
                        except OSError as e:              # this one waits for the next time; the others are written all the same
                            self.trouble = f'Not every note could be written into the vault of this world: {e.strerror or e}.'
                            if r['rel'] not in files:
                                del state[kid]
                            continue
                        files[r['rel']], r['sum'], wrote = (kid, None), new, True
                    elif sum_of(there) == new:
                        r['sum'] = new
                    self.done[kid] = (it.key, r['rel'], leads, files[r['rel']][1])
                if not again:
                    break
        except OSError as e:
            self.trouble = f'The vault of this world could not be written: {e.strerror or e}.'
        if json.dumps(state, sort_keys=True) != was:
            put(self.file, {'spec': SPEC, 'notes': state})
        return wrote
