"""THE BOOKS OF THE GRAND LIBRARY (docs/LIBRARY.md).  Every note of this world's vault is a book on a shelf, and so is what was kept here: stones,
talks, gatherings and memory pages.

    GET  /x/library                 every book: title, whose, kind, date, and where it stands (no text)
    GET  /x/library/pulse           has anything changed?
    GET  /x/library/book/<book>     one book opened: its text, where its links lead, what speaks of it, the parts before and after
    GET  /x/library/pic/<book>      a picture that a note shows
    POST /x/library/find            {"q": words}: the books that hold all of them
    GET  /x/library/vault           which folders they are, and what was found there
    POST /x/library/vault           {"folder": path or "", "kept": true | false}

The vault is a folder of Markdown files: a memory graph, for its notes link to each other.  Each world has its own, data/vault, which begins empty; what
is kept in the world is written there as notes (server/graph.py).  A person may name a folder of theirs beside it ([library] folder).  That one is only
ever READ: nothing is written there.  In both, no link in the file system is followed, nothing hidden is looked at, and nothing outside is opened.  What
the page asks for is a number this program gave out itself, never a path.  data/library/places.json holds where each book stands.  A book keeps its
place; a new one gets the next free place among the books of the same shelf.

Inside this file, a note of the own vault has a path that begins with '/', and one of the named folder has not."""
from __future__ import annotations

import hashlib
import json
import os
import re
import stat
import threading
import time
from pathlib import Path

from . import graph
from .prompt import short, shown
from .store import NotFound, put

SPEC = 'temple/library@1'
CASE = 48                                                 # books in one case (web/js/world/places/library/cases.js counts on it)
SPARE = 1.12                                              # a new shelf is begun with this much room to grow
LOOK_S, FORGET_S = 8, 30 * 86400                          # how often the folder is looked at, at most; how long the place of a lost book is kept
MOST, MOST_FOLDERS, MOST_FILE, MOST_PIC, SHOWN, FOUND = 40000, 20000, 2 << 20, 12 << 20, 400000, 60
APART = {'templates', 'node_modules', '__pycache__'}      # no notes
PICS = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif'}
HEAD = re.compile(r'\A\ufeff?---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|\Z)', re.S)
LINK = re.compile(r'(!?)\[\[([^\[\]\n|#]*)(#[^\[\]\n|]*)?(?:\\?\|([^\[\]\n]*))?\]\]')
LOCAL = re.compile(r'(!?)\[[^\]\n]*\]\((?![a-z][a-z0-9+.-]*:)<?([^()\s<>#]+)(?:#[^()\s<>]*)?>?\)', re.I)
CODE = re.compile(r'(?ms)^(`{3,}|~{3,}).*?(?:^\1|\Z)|`[^`\n]+`')
DAY = re.compile(r'(\d{4})-(\d{2})-(\d{2})')


# ---- one note
def head(text):
    """The few lines at the top of a note, and the rest.  Only plain words and lists: this is no YAML reader and needs none."""
    m = HEAD.match(text)
    if not m:
        return {}, text
    out, key = {}, None
    for line in m[1].splitlines():
        a = re.match(r'([A-Za-z_][\w-]*):[ \t]*(.*)$', line)
        if a:
            key, v = a[1].lower(), a[2].strip()
            out[key] = words(v[1:-1]) if v[:1] == '[' and v[-1:] == ']' and v[:2] != '[[' else plain(v)
        elif key and re.match(r'\s*-\s+', line):
            v = plain(re.sub(r'^\s*-\s+', '', line))
            out[key] = (out[key] if isinstance(out[key], list) else []) + ([v] if v else [])
    return out, text[m.end():]


def plain(v):
    v = v.strip()
    if len(v) > 1 and v[0] == v[-1] and v[0] in '"\'':
        v = v[1:-1].replace('\\"', '"').replace("''", "'")
    return v


def words(v):
    return [w for w in (plain(x) for x in re.findall(r'"(?:[^"\\]|\\.)*"|\'[^\']*\'|[^,]+', v)) if w]


def number(v):
    return int(v) if isinstance(v, str) and v.isdigit() and len(v) < 7 else None


def when(v, other):
    m = DAY.match(v) if isinstance(v, str) else None
    try:
        return int(time.mktime((int(m[1]), int(m[2]), int(m[3]), 12, 0, 0, 0, 0, -1))) if m else int(other)
    except (ValueError, OverflowError):
        return int(other)


class Entry:
    __slots__ = ('id', 'rel', 'key', 'title', 'who', 'part', 'kind', 'set', 'vol', 'at', 'tags', 'out', 'pics', 'kept', 'kid')


def number_of(rel: str) -> str:
    return hashlib.sha256(rel.encode('utf-8', 'surrogatepass')).hexdigest()[:12]


def leads(body: str) -> tuple[list, list]:
    """Where the links of a text point, and the pictures it shows; what stands in code is no link."""
    bare, out, pics = CODE.sub(' ', body), [], []
    for m in LINK.finditer(bare):
        t = m[2].strip().rstrip('\\').strip()
        if t:
            (pics if m[1] and os.path.splitext(t)[1].lower() in PICS else out).append(t)
    for m in LOCAL.finditer(bare):
        ext = os.path.splitext(m[2])[1].lower()
        if ext in PICS:
            pics.append(m[2])
        elif ext == '.md':
            out.append(m[2])
    return out, pics


def daily(name):
    """A note of one day is called 2026-06-19 in many vaults: "19 June 2026"."""
    m = DAY.fullmatch(name)
    try:
        return graph.day(time.mktime((int(m[1]), int(m[2]), int(m[3]), 12, 0, 0, 0, 0, -1))) if m and 1 <= int(m[2]) <= 12 and 1 <= int(m[3]) <= 31 else ''
    except (ValueError, OverflowError):
        return ''


def entry(rel, text, mtime, people=()):
    """What the catalogue has to know of one note; its text is not kept.  It stands on the shelf of its folder, or of the persona it names at its head."""
    h, body = head(text)
    e, parts = Entry(), rel.split('/')
    one = lambda k: h[k] if isinstance(h.get(k), str) else ''
    e.rel, e.id, e.kept, e.kid = rel, number_of(rel), one('kept')[:120], ''
    first, name = re.search(r'(?m)^#[ \t]+(.+?)[ \t#]*$', body), parts[-1][:-3]
    e.title = (one('title') or (first[1] if first else '') or daily(name) or (name if ' ' in name else name.replace('-', ' ').replace('_', ' '))).strip()[:200]
    e.who = '*gatherings' if e.kept.startswith('gathering/') else one('persona').lower() if one('persona').lower() in people else '*' + parts[0] if len(parts) > 1 else '*'
    e.part = parts[1] if len(parts) > 2 else ''
    e.kind = (one('type') or e.part or 'note').lower()[:40]
    e.set = one('series')[:200]
    e.vol = number(h.get('part')) if e.set else None
    e.set = e.set if e.vol is not None else ''
    e.at = when(h.get('created') or h.get('date'), mtime)
    tags = h.get('tags')
    e.tags = [str(t).lstrip('#')[:60] for t in (tags if isinstance(tags, list) else words(tags) if isinstance(tags, str) else [])][:12]
    e.out, e.pics = leads(body)
    rel_ = h.get('related')
    for t in rel_ if isinstance(rel_, list) else [rel_] if isinstance(rel_, str) else []:
        t = re.sub(r'^\[\[|\]\]$', '', str(t)).split('|')[0].split('#')[0].strip()
        if t:
            e.out.append(t)
    e.out, e.pics = list(dict.fromkeys(e.out))[:400], list(dict.fromkeys(e.pics))[:60]
    return e


# ---- all of them
class Library:
    def __init__(self, settings, personas, store, dreams, clock=time.time):
        self.settings, self.clock, self.personas = settings, clock, personas
        self.graph = graph.Graph(store, personas, dreams)
        self.writes = True                                # one program writes; `run.py check` beside a running world only looks
        self.lock = threading.RLock()
        self.root, self.home, self.notes, self.mine, self.pics = '', '', {}, {}, {}
        self.books, self.by_name, self.low, self.back, self.to = {}, {}, {}, {}, {}
        self.version, self.looked, self.places, self.said, self.about = 0, -1e9, None, None, None
        self.boot = '%x' % int(clock() * 1000)

    # ---- which folder
    def own(self) -> Path:
        """The vault that every world has of its own."""
        return self.settings.data / 'vault'

    def named(self) -> str:
        return self.settings.get('library', 'folder').strip()

    def folder(self) -> str:
        """The folder the person named, with every link on the way to it resolved; '' when there is none, or it is not there."""
        f = os.path.realpath(self.settings.path(self.named())) if self.named() else ''
        return f if f and os.path.isdir(f) else ''

    def where(self) -> str:
        return short(self.settings.path(self.named())) if self.named() else shown(self.settings, self.own())

    def vault(self) -> dict:
        """notes: those of the person in the folder that counts, theirs or the own one; mine: more of them in the own one beside theirs; kept: written by this world;
        links: those that lead to another book, and loose: those whose note is not written yet."""
        given = self.named()
        with self.lock:
            self.look(True)
            there, own = not given or bool(self.folder()), sum(r[0] == '/' for r in self.notes) - len(self.mine)
            theirs = sum(r[0] != '/' for r in self.notes)
            return {'folder': given, 'path': self.where(), 'own': not given, 'there': there, 'notes': theirs if given else own, 'mine': own if given else 0, 'kept': len(self.mine), 'graph': shown(self.settings, self.own()),
                    'links': sum(map(len, self.to.values())), 'loose': sum(t not in self.to.get(e.id, {}) and '://' not in t for e in self.books.values() for t in e.out),
                    'show_kept': self.settings.get('library', 'kept'), 'pictures': len(self.pics), 'inside': self.settings.inside,
                    'words': self.graph.trouble if there else 'There is no such folder' + (' in the container. docs/LIBRARY.md says how to let it in.' if self.settings.inside else ' on this computer.')}

    def set(self, b: dict) -> dict:
        """Names another folder, or goes back to the own one with ''.  Nothing is moved, copied or written there."""
        new = {}
        if 'folder' in b:
            given = str(b['folder'] or '').strip().strip('"\'')
            if given:
                f = self.settings.path(given)
                if not f.is_dir():
                    raise ValueError('That is a file; name the folder it lies in.' if f.exists() else 'There is no such folder' + (' in the container. docs/LIBRARY.md says how to let it in.' if self.settings.inside else ' on this computer.'))
                real = f.resolve()
                if real == Path(real.anchor):
                    raise ValueError('That is the whole computer. Name the folder with your notes.')
                if not os.access(real, os.R_OK | os.X_OK):
                    raise ValueError('This folder may not be read by the world.')
                given = '' if real == self.own().resolve() else given
            new['folder'] = given
        if isinstance(b.get('kept'), bool):
            new['kept'] = b['kept']
        if new:
            self.settings.set('library', **new)
        return self.vault()

    # ---- reading: never a link, never outside
    def _open(self, rel, most):
        root, rel = (self.home, rel[1:]) if rel[:1] == '/' else (self.root, rel)
        path = os.path.normpath(os.path.join(root, rel))
        if not root or os.path.commonpath((root, path)) != root or os.path.realpath(path) != path:       # outside, or a link somewhere on the way, laid there since the last look
            return None
        try:
            fd = os.open(path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0) | getattr(os, 'O_CLOEXEC', 0) | getattr(os, 'O_BINARY', 0))
        except OSError:
            return None
        with os.fdopen(fd, 'rb') as f:
            st = os.fstat(f.fileno())
            if not stat.S_ISREG(st.st_mode) or st.st_size > most:
                return None
            return f.read(most + 1)

    def _files(self, root, leave):
        """Every note and picture below `root`; the folders in `leave` are passed by."""
        todo, n, seen = [''], 0, 0
        while todo and seen < MOST_FOLDERS:
            d, seen = todo.pop(), seen + 1
            try:
                with os.scandir(os.path.join(root, d)) as it:
                    for x in it:
                        if x.name.startswith('.') or x.name.lower() in APART or '\\' in x.name:
                            continue
                        rel = d + '/' + x.name if d else x.name
                        if x.is_dir(follow_symlinks=False):
                            if os.path.join(root, rel) not in leave:
                                todo.append(rel)
                        elif x.is_file(follow_symlinks=False):
                            ext = os.path.splitext(x.name)[1].lower()
                            if ext == '.md' or ext in PICS:
                                n += 1
                                if n > MOST:
                                    return
                                yield rel, ext, x.stat(follow_symlinks=False)
            except OSError:
                continue

    def _read(self, root, mark, leave, people) -> tuple[dict, dict]:
        """What stands in one folder now: { path: Entry }, { number: path of a picture }.  What has not changed is not read again."""
        notes, pics = {}, {}
        for rel, ext, st in self._files(root, leave) if root else ():
            key = (st.st_size, st.st_mtime_ns, st.st_ino)
            if ext != '.md':
                pics[number_of(mark + rel)] = mark + rel
                continue
            e = self.notes.get(mark + rel)
            if e is None or e.key != key:
                raw = self._open(mark + rel, MOST_FILE)
                if raw is None:
                    continue
                e = entry(rel, raw.decode('utf-8', 'replace'), st.st_mtime, people)
                e.key, e.rel, e.id = key, mark + rel, number_of(mark + rel)
            notes[mark + rel] = e
        return notes, pics

    def _own(self, people) -> tuple[dict, dict, dict]:
        """The own vault: what lies there is read, what was kept since is written, and what was written is read again."""
        self.home = os.path.realpath(self.own()) if self.own().is_dir() else ''
        leave = {os.path.realpath(self.settings.path(self.named()))} if self.named() else set()
        notes, pics = self._read(self.home, '/', leave, people)
        if not self.home:
            return notes, pics, {}
        if self.writes and self.settings.get('world', 'started'):
            if self.own().is_symlink():                   # laid there by hand: it leads to somebody's own folder, and those are only read
                self.graph.trouble = 'data/vault is a link, and the world writes through none. Name that folder under [library] folder instead.'
            else:
                text = lambda rel: None if (raw := self._open('/' + rel, MOST_FILE)) is None else raw.decode('utf-8', 'replace')
                if self.graph.sync(self.home, self.settings.get('library', 'kept'), {rel[1:]: (e.kept, e.key) for rel, e in notes.items()}, text):
                    notes, pics = self._read(self.home, '/', leave, people)
        mine = {}
        for rel, it in self.graph.shown().items() if self.settings.get('library', 'kept') else ():
            e = notes.get('/' + rel)
            if e:                                         # it stands with whom it was kept, at its hour, and in its place also under another name
                e.who, e.at, e.part, e.id, e.kid = it.who, it.at, it.kind + 's', number_of('/kept/' + it.kid), it.kid
                mine['/' + rel] = it.kid
        for rel, e in notes.items():
            if e.kid and rel not in mine:                 # the person has made it theirs: from now on it is a note like the others
                raw = self._open(rel, MOST_FILE)
                if raw is not None:
                    new = notes[rel] = entry(rel[1:], raw.decode('utf-8', 'replace'), e.at, people)
                    new.key, new.rel, new.id = e.key, rel, number_of(rel)
        return notes, pics, mine

    def write(self) -> None:
        """Now and then, also while nobody stands in the hall: what was kept becomes a note."""
        with self.lock:
            if self.settings.get('world', 'started') and self.settings.get('library', 'kept') and self.own().is_dir():
                self._own(self.personas.all())
                self.looked = -1e9

    def look(self, now=False):
        """Read what has changed since the last look."""
        with self.lock:
            if self.settings.get('world', 'started') and not self.own().is_dir():       # its own vault is made on its first evening, and not before
                self.own().mkdir(parents=True, exist_ok=True)
            t, people = self.clock(), self.personas.all()
            about = (self.named(), self.settings.get('library', 'kept'), tuple(people), self.graph.tidy and self.graph.tidy.stamp())
            other = about != self.about
            if not now and not other and 0 <= t - self.looked < LOOK_S:
                return
            self.looked = t
            if other:
                self.notes, self.pics = {}, {}
            root = self.folder()
            if root or other:
                self.root = root
            notes, pics, mine = self._own(people)
            if root or not self.named():
                leave = {os.path.realpath(self.settings.data), self.home}       # whoever names a folder with this world in it does not find its files among the notes
                theirs, shots = self._read(root, '', leave, people) if root != self.home else ({}, {})
            else:                                         # the disk is away for a moment: what was known stays, and no place is given up
                theirs, shots = {r: e for r, e in self.notes.items() if r[0] != '/'}, {i: r for i, r in self.pics.items() if r[0] != '/'}
            notes.update(theirs)
            pics.update(shots)
            if len(notes) == len(self.notes) and all(self.notes.get(r) is e for r, e in notes.items()) and mine == self.mine and pics == self.pics and self.places is not None and not other:
                return
            self.about, self.notes, self.mine, self.pics = about, notes, mine, pics
            self.books = {e.id: e for e in notes.values()}
            self._join()
            self._stand(t)
            self.version += 1
            self.said = None

    # ---- where a link leads
    def _join(self):
        self.by_name, self.low = {True: {}, False: {}}, {True: {}, False: {}}       # True: the own vault
        for rel in self.notes:
            own = rel[0] == '/'
            self.by_name[own].setdefault(rel.rsplit('/', 1)[-1][:-3].casefold(), []).append(rel)
            self.low[own][rel[own:-3].casefold()] = rel
        self.back, self.to = {}, {}
        for e in self.books.values():
            for t in e.out:
                to = self._lead(e.rel, t)
                if to and to.id != e.id:
                    self.to.setdefault(e.id, {})[t] = to.id
                    self.back.setdefault(to.id, {})[e.id] = 1
        kept = {e.kid: e.id for e in self.books.values() if e.kid}
        for kid, rows in self.graph.tidy.ties().items() if self.graph.tidy else ():       # what belongs with a note of a folder that is only read: each of the two books names the other
            for what, *_ in rows:
                a, b = kept.get(kid), self.notes[what].id if what in self.notes else None
                if a and b and what[0] != '/':
                    self.back.setdefault(a, {})[b] = self.back.setdefault(b, {})[a] = 1

    def _lead(self, here, target):
        """As in Obsidian: a path from the root or from here, else a name; of several with one name, the nearest.  First in the same vault, then in the other."""
        t = os.path.normpath(target.replace('\\', '/').strip().lstrip('/')).replace('\\', '/').casefold()
        t, home = t[:-3] if t.endswith('.md') else t, here[0] == '/'
        inner = here[home:]
        up = inner.rsplit('/', 1)[0] if '/' in inner else ''
        for own in (home, not home):
            for p in (t, os.path.normpath((up + '/' + t) if up and own == home else t).replace('\\', '/').casefold()):
                if p in self.low[own]:
                    return self.notes[self.low[own][p]]
            end = '/' + t
            found = [r for r in self.by_name[own].get(t.rsplit('/', 1)[-1], ()) if ('/' + r[own:-3].casefold()).endswith(end)]
            if found:
                mine = here.split('/')

                def near(r):
                    o, n = r.split('/'), 0
                    while n < min(len(o), len(mine)) - 1 and o[n] == mine[n]:
                        n += 1
                    return (-n, len(o), r)                # the longest way in common, then the one that lies highest
                return self.notes[min(found, key=near)]
        return None

    # ---- where a book stands
    def _stand(self, t):
        path = self.settings.data / 'library' / 'places.json'
        if self.places is None:
            try:
                p = json.loads(path.read_text('utf-8'))
                self.places = {'cases': [[str(a), str(b)] for a, b in p['cases']], 'at': {str(k): [int(c), int(n)] for k, (c, n) in p['at'].items()}, 'gone': {str(k): float(v) for k, v in p['gone'].items()}}
            except FileNotFoundError:
                self.places = {'cases': [], 'at': {}, 'gone': {}}
            except (OSError, ValueError, KeyError, TypeError, AttributeError):       # spoilt: put aside, not overwritten
                try:
                    os.replace(path, path.with_name(f'places.spoilt-{int(t)}.json'))
                except OSError:
                    pass
                self.places = {'cases': [], 'at': {}, 'gone': {}}
        p, was = self.places, json.dumps(self.places, sort_keys=True)
        for i in list(p['at']):
            if i in self.books:
                p['gone'].pop(i, None)
            elif t - p['gone'].setdefault(i, t) > FORGET_S:
                del p['at'][i], p['gone'][i]
        groups, sort = {}, lambda e: (e.set == '', e.set, e.vol or 0, e.part != '', e.part, e.at, e.rel)
        for e in sorted(self.books.values(), key=sort):
            groups.setdefault((e.who, 'works' if e.set else 'notes'), []).append(e)
        taken = {}
        for c, n in p['at'].values():
            taken.setdefault(c, set()).add(n)
        for g in sorted(groups, key=lambda g: (not g[0].startswith('*'), g[0], g[1])):
            new = [e for e in groups[g] if e.id not in p['at']]
            mine = [i for i, c in enumerate(p['cases']) if tuple(c) == g]
            if not mine and new:
                for _ in range(-(-int(len(new) * SPARE + 3) // CASE)):
                    mine.append(len(p['cases']))
                    p['cases'].append(list(g))
            free = ((c, n) for c in mine for n in range(CASE) if n not in taken.get(c, ()))
            for e in new:
                spot = next(free, None)
                if spot is None:                          # its shelves are full: one more case, after all the others
                    p['cases'].append(list(g))
                    c = len(p['cases']) - 1
                    free, spot = iter([(c, n) for n in range(1, CASE)]), (c, 0)
                p['at'][e.id] = list(spot)
                taken.setdefault(spot[0], set()).add(spot[1])
        if json.dumps(p, sort_keys=True) != was and self.writes:
            put(path, {'spec': SPEC, **p})

    # ---- what is said
    def stamp(self):
        return f'{self.boot}-{self.version}'

    def pulse(self) -> dict:
        with self.lock:
            self.look()
            return {'version': self.stamp(), 'books': len(self.books)}

    def shown(self) -> dict:
        with self.lock:
            self.look()
            if self.said is None:
                who, kinds, sets = {}, {}, {}
                num = lambda d, k: d.setdefault(k, len(d))
                rows = [[e.id, e.title, num(who, e.who), num(kinds, e.kind), *self.places['at'][e.id], e.at, num(sets, (e.who, e.set)) if e.set else -1, e.vol if e.vol is not None else -1, e.part] for e in self.books.values()]
                cases = [[num(who, a), b] for a, b in self.places['cases']]
                self.said = {'spec': SPEC, 'version': self.stamp(), 'there': bool(self.books), 'case': CASE, 'who': list(who), 'kinds': list(kinds), 'sets': [s for _, s in sets], 'cases': cases, 'books': rows}
            return {**self.said, 'vault': {'path': self.where(), 'own': not self.named(), 'there': not self.named() or bool(self.folder())}}

    def short(self, i):
        e = self.books[i]
        return [e.id, e.title, e.who, e.kind]

    def shelf(self, who: str) -> str:
        return 'notes' if who == '*' else 'gatherings' if who == '*gatherings' else 'notes, ' + who[1:] if who[0] == '*' else (self.personas.get(who) or {}).get('name', who)

    def hidden(self, e) -> bool:
        """Talks, gatherings and memory pages, also as a copy the person has made: a guest at the door needs the talks for them."""
        return (e.kid or e.kept).split('/')[0] in graph.PRIVATE

    def text(self, e, guest=False) -> str | None:
        """The whole text of a book, without the lines at its head.  guest: the first words of a talk do not stand in the links to it."""
        raw = self._open(e.rel, MOST_FILE)
        if raw is None:
            return None
        body, to = head(raw.decode('utf-8', 'replace'))[1].strip('\n'), self.to.get(e.id, {})
        if guest:
            body = LINK.sub(lambda m: '(not for guests)' if (i := to.get(m[2].strip().rstrip('\\').strip())) and self.hidden(self.books[i]) else m[0], body)
        return body

    def opened(self, i: str, guest=False) -> dict:
        with self.lock:
            self.look()
            e = self.books.get(i)
            may = lambda b: not guest or not self.hidden(self.books[b])                                 # noqa: E731
            body = self.text(e, guest) if e and may(i) else None
            if body is None:
                raise NotFound('this book is not in the library')
            to = {t: self.short(x) for t, x in self.to.get(i, {}).items() if may(x)}
            pics = {t: got for t in e.pics if (got := self._pic(e.rel, t))}
            row = sorted((x for x in self.books.values() if e.set and x.set == e.set and x.who == e.who), key=lambda x: (x.vol, x.rel))
            k = row.index(e) if e in row else -1
            back = sorted(filter(may, self.back.get(i, ())), key=lambda b: (self.books[b].who != e.who, -self.books[b].at))
            return {'id': e.id, 'title': e.title, 'who': e.who, 'kind': e.kind, 'part': e.part, 'at': e.at, 'tags': e.tags, 'text': body[:SHOWN], 'cut': len(body) > SHOWN, 'leads': to, 'pics': pics,
                    'back': [self.short(b) for b in back[:80]], 'backs': len(back), 'set': {'name': e.set, 'n': k + 1, 'of': len(row)} if k >= 0 else None,
                    'before': self.short(row[k - 1].id) if k > 0 else None, 'after': self.short(row[k + 1].id) if 0 <= k < len(row) - 1 else None, 'place': self.places['at'][i]}

    def _pic(self, here, t):
        """The picture a note shows: from the same vault, never from the other."""
        mark, t = '/' if here[0] == '/' else '', t.replace('%20', ' ').replace('\\', '/').lstrip('/')
        inner = here[len(mark):]
        up = inner.rsplit('/', 1)[0] if '/' in inner else ''
        all_ = {rel[len(mark):]: i for i, rel in self.pics.items() if (rel[0] == '/') == bool(mark)}
        for p in (t, os.path.normpath((up + '/' + t) if up else t).replace('\\', '/')):
            if p in all_:
                return all_[p]
        same = sorted(r for r in all_ if r.rsplit('/', 1)[-1].casefold() == t.rsplit('/', 1)[-1].casefold())
        return all_[same[0]] if same else None

    def picture(self, i: str) -> tuple[bytes, str]:
        with self.lock:
            self.look()
            rel = self.pics.get(i)
        raw = self._open(rel, MOST_PIC) if rel else None
        if not raw:
            raise NotFound('this picture is not in the library')
        return raw, PICS[os.path.splitext(rel)[1].lower()]

    def find(self, q: str, guest=False) -> list:
        """The books that hold every one of the words; a title counts more than a text."""
        want = [w for w in q.casefold().split() if w][:8]
        if len(q.strip()) < 2 or len(q) > 200:
            raise ValueError('two to two hundred letters')
        with self.lock:
            self.look()
            todo = [e for e in self.books.values() if not guest or not self.hidden(e)]
        got = []
        for e in todo:
            title = (e.title + ' ' + ' '.join(e.tags) + ' ' + e.set).casefold()
            inside, piece = all(w in title for w in want), ''
            if not inside:
                body = self.text(e, guest)
                low = (body or '').casefold()
                if not all(w in low or w in title for w in want):
                    continue
                at = min((low.find(w) for w in want if w in low), default=0)
                if len(low) == len(body):
                    piece = ' '.join(re.sub(r'\[\[[^\]|]*\||[*_`#>|\[\]]+', ' ', body[max(0, at - 50):at + 110]).split())
            got.append((not inside, -e.at, e.id, piece))
        got.sort()
        return [[*self.short(i), piece] for _, _, i, piece in got[:FOUND] if i in self.books]
