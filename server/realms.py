"""Realms: your own, and those that somebody else made (docs/REALMS.md).

    data/realms/<id>/realm.toml      the label: title, maker, licence, version, picture
    data/realms/<id>/index.js        the realm
    data/realms/<id>/from.json       only when it was fetched from a link: where from, at which commit, when

A realm is program code.  One without from.json is your own and runs in your world like any other part of it.  One that was fetched runs in a room
of its own (web/js/stone/apart.js): a page without an origin, whose rules (`room_rules`) let it load its own files and the world's building blocks and nothing
else.  It cannot ask this server for a talk, a stone or a setting, and it cannot send anything out.

Fetching asks github.com and nobody else, only when a person pastes a link or looks for new ones, and always for one fixed commit."""
from __future__ import annotations

import hashlib
import json
import re
import secrets
import shutil
import threading
import time
import tomllib
import unicodedata
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

from .settings import ROOT

ID = re.compile(r'[a-z0-9][a-z0-9-]{0,39}')
LINK = re.compile(r'(?:https?://)?(?:www\.)?github\.com/([A-Za-z0-9][A-Za-z0-9-]{0,38})/(?!\.{1,2}(?:/|$))([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:/(?:tree|blob)/([^/\s]{1,200})((?:/[^/\s]+)*))?/?(?:[?#].*)?')
KINDS = {'.js', '.mjs', '.json', '.glb', '.bin', '.png', '.jpg', '.jpeg', '.webp', '.ogg', '.mp3', '.woff2', '.txt', '.md', '.toml', ''}
PICTURES = {'.png', '.jpg', '.jpeg', '.webp'}
FILES, WHOLE, ONE, PICTURE, LABEL = 400, 100 * 1024 * 1024, 25 * 1024 * 1024, 1024 * 1024, 16 * 1024
API, RAW = 'https://api.github.com', 'https://raw.githubusercontent.com'
MEANS = (                                                                  # the usual licences in one sentence; the text itself is what counts
    (r"(philosophers stone )?realm licence( 1\.0)?", 'For your own world, for life. You may change it for yourself; its files may not be passed on or sold.'),
    (r'apache( license| licence)?( 2(\.0)?)?|mit( license| licence)?', 'You may use, change, pass on and sell it, as long as its licence and credit go along.'),
    (r'cc0( 1\.0)?', 'You may do with it what you like.'),
    (r'cc by( [34]\.0)?', 'You may use, change and pass it on, also for money, as long as its maker is named.'),
    (r'cc by sa( [34]\.0)?', 'You may use, change and pass it on, also for money, as long as its maker is named and the same licence stays on it.'),
    (r'cc by nc( [34]\.0)?', 'You may use, change and pass it on, but not for money, and its maker is named.'),
)
LIST = 'AEON-7/philosophers-stone/main/realms/list.json'            # the shared list, kept by the makers of this platform
WORDS = {'title': 60, 'sub': 140, 'maker': 60, 'licence': 60, 'version': 20, 'about': 600, 'link': 200, 'picture': 120, 'credits': 1200}
NEEDED = {'title': 'its name', 'maker': 'who made it', 'licence': 'what others may do with it, for example "CC BY 4.0" or "MIT"', 'version': 'for example "1.0"', 'picture': 'the name of a picture beside it'}


def line(v, most: int) -> str:
    """One line of somebody else's words: no marks that turn the writing round, nothing that cannot be seen."""
    v = ''.join(c if unicodedata.category(c) not in ('Cc', 'Cf', 'Cs', 'Co', 'Zl', 'Zp') else ' ' for c in str(v or ''))
    return ' '.join(v.split())[:most]


def label(text: str) -> dict:
    """realm.toml as far as it is used.  ValueError when it cannot be read."""
    try:
        t = tomllib.loads(text)
    except tomllib.TOMLDecodeError as e:
        raise ValueError(f'realm.toml could not be read: {e}') from None
    out = {k: line(t.get(k), n) for k, n in WORDS.items()}
    hue = t.get('hue')
    out['hue'] = hue if isinstance(hue, (int, float)) and not isinstance(hue, bool) and 0 <= hue <= 1 else 0.55
    out['id'] = t['id'] if isinstance(t.get('id'), str) and ID.fullmatch(t['id']) else ''
    if not out['link'].startswith('https://'):
        out['link'] = ''
    return out


def read(d: Path) -> dict:
    f = d / 'realm.toml'
    try:
        return label(f.read_text('utf-8')) if f.is_file() and f.stat().st_size <= LABEL else label('')
    except (OSError, ValueError, UnicodeDecodeError):
        return label('')


def faults(names: dict[str, int], t: dict) -> list[str]:
    """What keeps a realm from being passed on, in plain words.  `names`: {path: size} of its files."""
    out = [] if 'index.js' in names else ['index.js is missing: that is the realm itself']
    out += [f'realm.toml, {k}: is missing. It says {why}' for k, why in NEEDED.items() if not t[k]]
    if t['picture'] and t['picture'] not in names:
        out.append(f'realm.toml, picture: there is no {t["picture"]} beside it')
    elif t['picture'] and (Path(t['picture']).suffix.lower() not in PICTURES or names[t['picture']] > PICTURE):
        out.append('realm.toml, picture: a .webp, .jpg or .png of at most 1 MB')
    odd = sorted(n for n in names if Path(n).suffix.lower() not in KINDS)
    if odd:
        out.append(f'files of a kind that is not taken: {", ".join(odd[:5])}{" …" if len(odd) > 5 else ""}')
    big = sorted(n for n, s in names.items() if s > ONE)
    if big:
        out.append(f'larger than 25 MB: {", ".join(big[:5])}')
    if len(names) > FILES:
        out.append(f'{len(names)} files; {FILES} at most')
    if sum(names.values()) > WHOLE:
        out.append(f'{sum(names.values()) // 1048576} MB together; {WHOLE // 1048576} MB at most')
    return out


def means(licence: str) -> str:
    """What somebody may do with it, in one sentence; empty for a licence that is not known here."""
    s = ' '.join(re.sub(r'[-_,]+', ' ', re.sub(r"['’]", '', licence.lower())).split()).replace('realm license', 'realm licence')
    return next((words for rx, words in MEANS if re.fullmatch(rx, s)), '')


def names(d: Path) -> dict[str, int]:
    return {f.relative_to(d).as_posix(): f.stat().st_size for f in sorted(d.rglob('*')) if f.is_file() and not f.is_symlink() and f.name != 'from.json' and not any(p.startswith('.') for p in f.relative_to(d).parts)}


def notes(d: Path) -> list[str]:
    """What a maker should look at before passing a realm on.  A help, no proof."""
    out = []
    for n in names(d):
        if Path(n).suffix.lower() not in ('.js', '.mjs'):
            continue
        text = (d / n).read_text('utf-8', 'replace')
        if re.search(r'''['"`](?:https?:)?//''', re.sub(r'(?m)(^|\s)//.*$', '', text)):
            out.append(f'{n}: loads something from the internet. In other people’s worlds nothing from there arrives: put it beside the realm')
        if re.search(r'''['"`]/(?:api|x)/|\bapi\.(?!ok)\w+''', text):
            out.append(f'{n}: asks for talks, personas or stones. In other people’s worlds it gets no answer')
        if re.search(r'''['"`]/realms/''', text):
            out.append(f'{n}: names its own folder with /realms/…; write new URL("picture.webp", import.meta.url) instead, it may lie elsewhere')
        if re.search(r'(?:/home/|/Users/|[A-Z]:\\\\Users)', text):
            out.append(f'{n}: names a folder of your computer')
    f = next((n for n in names(d) if n.upper().startswith('LICEN')), '')
    if not f:
        out.append('there is no LICENSE file; the licence named in realm.toml should lie beside it in full')
        return out
    said, text = read(d)['licence'].lower(), ' '.join((d / f).read_text('utf-8', 'replace').replace('’', "'").split()).lower()
    for word, title, where in (('realm licen', "philosopher's stone realm licence", 'realms/REALM-LICENCE.md'), ('apache', 'apache license', 'the file LICENSE of this project')):
        if (word in said) != (title in text[:4000]):
            out.append(f'realm.toml and {f} name different licences' + (f'; the text for "{read(d)["licence"]}" is {where}' if word in said else ''))
            break
    return out


class Realms:
    def __init__(self, settings):
        self.settings, self.token, self._lock, self._waiting = settings, secrets.token_urlsafe(9), threading.Lock(), {}

    @property
    def base(self) -> Path:
        return self.settings.data / 'realms'

    # ---- what is here
    def all(self) -> list[dict]:
        out = []
        for d in sorted(self.base.iterdir()) if self.base.is_dir() else ():
            if ID.fullmatch(d.name) and (d / 'index.js').is_file():
                t, came = read(d), self.came(d)
                out.append({**t, 'means': means(t['licence']), 'id': d.name, 'title': t['title'] or d.name.replace('-', ' ').title(), 'apart': bool(came), 'from': came, 'picture': f'/x/realms/{d.name}/picture' if self._picture(d, t) else ''})
        return out

    @staticmethod
    def came(d: Path) -> dict | None:
        """Where a fetched realm came from.  Also a file that cannot be read says: it came from somewhere."""
        f = d / 'from.json'
        if not f.exists():
            return None
        try:
            return {**{'repo': '', 'path': '', 'commit': '', 'at': 0}, **{k: v for k, v in json.loads(f.read_text('utf-8')).items() if k in ('repo', 'path', 'commit', 'at')}}
        except (OSError, ValueError, AttributeError):
            return {'repo': '', 'path': '', 'commit': '', 'at': 0}

    def rows(self) -> list[dict]:
        """For the gates and lists of the page (web/js/stone/world.js)."""
        return [{k: r[k] for k in ('id', 'title', 'sub', 'hue', 'apart', 'maker', 'licence', 'means')} for r in self.all()]

    @staticmethod
    def _picture(d: Path, t: dict) -> Path | None:
        f = (d / t['picture']).resolve() if t['picture'] else None
        return f if f and f.is_relative_to(d.resolve()) and f.suffix.lower() in PICTURES and f.is_file() and f.stat().st_size <= PICTURE else None

    def picture(self, rid: str) -> Path | None:
        d = self._waiting.get(rid, {}).get('folder') or (self.base / rid if ID.fullmatch(rid) else None)
        return self._picture(d, read(d)) if d and d.is_dir() else None

    # ---- the room of its own
    def room(self, rid: str) -> Path | None:
        """The folder of a fetched realm; None for your own ones, which need no such room."""
        d = self.base / rid
        return d if ID.fullmatch(rid) and (d / 'index.js').is_file() and self.came(d) else None

    def any_apart(self) -> bool:
        return self.base.is_dir() and any((d / 'from.json').exists() for d in self.base.iterdir())

    def room_rules(self, origin: str, rid: str) -> str:
        mine, blocks = f'{origin}/apart/{self.token}/{rid}/', f'{origin}/assets/'
        return (f"sandbox allow-scripts; default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors {origin}; script-src {origin}/js/ {origin}/vendor/ {mine}; style-src {origin}/style.css {origin}/js/stone/ 'unsafe-inline'; "
                f"img-src {blocks} {mine} data: blob:; font-src {blocks} {mine}; media-src {blocks} {mine} blob:; connect-src {blocks} {mine} data: blob:; worker-src blob:; require-trusted-types-for 'script'; trusted-types 'none'")

    # ---- fetching
    @staticmethod
    def _ask(url: str, most: int, accept='application/vnd.github+json') -> bytes:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'philosophers-stone', 'Accept': accept}), timeout=30) as r:
                data = r.read(most + 1)
        except urllib.error.HTTPError as e:
            with e:
                pass
            raise ValueError({404: 'GitHub finds nothing there. Is the link right, and is it public?', 403: 'GitHub answers no more questions for a while. Try again in an hour.', 429: 'GitHub answers no more questions for a while. Try again in an hour.'}
                             .get(e.code, f'GitHub answered with an error ({e.code}).')) from None
        except (urllib.error.URLError, OSError):
            raise ValueError('GitHub could not be reached.') from None
        if len(data) > most:
            raise ValueError('That is larger than it said it was.')
        return data

    def look(self, link: str) -> dict:
        """Fetches a realm to be looked at.  Nothing of it runs, and nothing is in the world, until `take`."""
        m = LINK.fullmatch(link.strip())
        if not m:
            raise ValueError('A link like https://github.com/somebody/their-realm')
        owner, repo, ref, path = m.group(1), m.group(2), m.group(3) or 'HEAD', (m.group(4) or '').strip('/')
        if path.endswith('realm.toml') or path.endswith('index.js'):
            path = path.rpartition('/')[0]
        commit = self._ask(f'{API}/repos/{owner}/{repo}/commits/{quote(ref, safe="")}', 200, 'application/vnd.github.sha').decode('ascii', 'replace').strip()
        if not re.fullmatch(r'[0-9a-f]{40}', commit):
            raise ValueError('GitHub did not say which version that is.')
        tree = json.loads(self._ask(f'{API}/repos/{owner}/{repo}/git/trees/{commit}?recursive=1', 20_000_000))
        if tree.get('truncated'):
            raise ValueError('That repository is too large. A realm wants one of its own, or a small one.')
        rows = {x['path']: x for x in tree.get('tree', []) if isinstance(x, dict) and x.get('type') == 'blob' and x.get('mode') in ('100644', '100755')}
        if path == '' and 'realm.toml' not in rows:
            found = [p[:-11] for p in rows if p.endswith('/realm.toml')]
            if len(found) != 1:
                raise ValueError('There is no realm.toml there.' if not found else 'There are several realms: ' + ', '.join(sorted(found)[:8]) + '. Take the link of one folder.')
            path = found[0]
        at = path + '/' if path else ''
        mine = {p[len(at):]: x for p, x in rows.items() if p.startswith(at) and not any(s.startswith('.') for s in p[len(at):].split('/'))}
        if 'realm.toml' not in mine:
            raise ValueError('There is no realm.toml in that folder.')
        sizes = {p: int(x.get('size') or 0) for p, x in mine.items()}
        if len({p.casefold() for p in mine}) < len(mine) or any(p.split('/')[0].casefold() == 'from.json' for p in mine) or any(not re.fullmatch(r'[\w ()+,.@-]+(?:/[\w ()+,.@-]+)*', p) or '..' in p for p in mine):
            raise ValueError('It has files with names that cannot be kept safely.')

        def fetch(p):
            data = self._ask(f'{RAW}/{owner}/{repo}/{commit}/{quote(at + p)}', sizes[p], '*/*')
            if hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest() != mine[p]['sha']:
                raise ValueError(f'{p} arrived damaged.')
            return data
        if sizes['realm.toml'] > LABEL:
            raise ValueError('realm.toml is too long.')
        first = fetch('realm.toml')
        t = label(first.decode('utf-8', 'replace'))
        bad = faults(sizes, t)
        if bad:
            raise ValueError('This realm is not ready to be shared yet. ' + '. '.join(bad) + '.')
        name = 'look-' + secrets.token_hex(6)
        d = self.base / '.waiting' / name
        d.mkdir(parents=True)
        with ThreadPoolExecutor(6) as crew:
            for p, data in zip(sizes, crew.map(lambda p: first if p == 'realm.toml' else fetch(p), sizes)):
                f = d / p
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(data)
        here = {'repo': f'{owner}/{repo}', 'path': path, 'commit': commit}
        with self._lock:
            for old in d.parent.iterdir():                            # what nobody wanted is thrown away after an hour
                if time.time() - old.stat().st_mtime > 3600:
                    self._waiting.pop(old.name, None)
                    shutil.rmtree(old, ignore_errors=True)
            self._waiting[name] = {'folder': d, 'from': here, 'at': time.time()}
        known = next((r['id'] for r in self.all() if r['from'] and (r['from']['repo'].lower(), r['from']['path']) == (here['repo'].lower(), path)), '')
        return {**t, 'means': means(t['licence']), 'look': name, 'from': here, 'files': len(sizes), 'bytes': sum(sizes.values()), 'picture': f'/x/realms/{name}/picture', 'known': known, 'listed': any(self._same(r, here) for r in self.shared()['realms'])}

    @staticmethod
    def _same(r: dict, here: dict) -> bool:
        return (r['repo'].lower(), r['path'], r['commit']) == (here['repo'].lower(), here['path'], here['commit'])

    def take(self, name: str) -> dict:
        """The person has looked at it and wants it."""
        with self._lock:
            w = self._waiting.pop(name, None)
            if not w:
                raise ValueError('Look at it once more, please: it waited too long.')
            t, (owner, _, repo) = read(w['folder']), w['from']['repo'].partition('/')
            want = t['id'] or re.sub(r'[^a-z0-9]+', '-', (w['from']['path'].rpartition('/')[2] or repo).lower()).strip('-')[:32] or 'realm'
            old = next((d for d in (self.base.iterdir() if self.base.is_dir() else ()) if ID.fullmatch(d.name) and (c := self.came(d)) and (c['repo'].lower(), c['path']) == (w['from']['repo'].lower(), w['from']['path'])), None)
            rid, n = old.name if old else want, 1
            while not old and (self.base / rid).exists():
                n += 1
                rid = f'{want[:36]}-{n}'
            (w['folder'] / 'from.json').write_text(json.dumps({**w['from'], 'at': round(time.time())}, indent=1) + '\n', 'utf-8')
            if old:                                                   # a newer version of the same realm: the old one makes room
                old.rename(w['folder'].with_name(name + '-old'))
            w['folder'].rename(self.base / rid)
            shutil.rmtree(w['folder'].with_name(name + '-old'), ignore_errors=True)
        return {'id': rid}

    def drop(self, rid: str) -> dict:
        """Takes a fetched realm out again.  Your own are never deleted here."""
        d = self.room(rid)
        if not d:
            raise ValueError('Only a realm that was added from a link can be taken out here. Your own lie in data/realms.')
        shutil.rmtree(d)
        return {'gone': rid}

    # ---- the shared list
    def shared(self) -> dict:
        """The list that came with this copy, or the newer one that was fetched since."""
        for f in (self.base / '.list.json', ROOT / 'realms' / 'list.json'):
            try:
                return {'realms': self._listed(json.loads(f.read_text('utf-8'))), 'at': f.stat().st_mtime, 'fresh': f.name == '.list.json'}
            except (OSError, ValueError):
                continue
        return {'realms': [], 'at': 0, 'fresh': False}

    @staticmethod
    def _listed(d) -> list[dict]:
        out = []
        for r in d.get('realms', []) if isinstance(d, dict) else ():
            if isinstance(r, dict) and (m := LINK.fullmatch('https://github.com/' + str(r.get('repo')))) and not m.group(3) and re.fullmatch(r'[0-9a-f]{40}', str(r.get('commit'))) and ID.fullmatch(str(r.get('id'))):
                path = line(r.get('path'), 200)
                out.append({**{k: line(r.get(k), WORDS[k]) for k in ('title', 'sub', 'maker', 'licence', 'version')}, 'id': r['id'], 'repo': r['repo'], 'commit': r['commit'], 'path': path, 'megabytes': r['megabytes'] if isinstance(r.get('megabytes'), (int, float)) else None,
                            'link': f'https://github.com/{r["repo"]}/tree/{r["commit"]}' + ('/' + path if path else '')})
        return out[:500]

    def ask_list(self) -> dict:
        raw = self._ask(f'{RAW}/{LIST}', 2_000_000, '*/*')
        try:
            d = json.loads(raw)
        except ValueError:
            raise ValueError('The list could not be read.') from None
        if not isinstance(d, dict) or not isinstance(d.get('realms'), list):
            raise ValueError('The list could not be read.')
        self.base.mkdir(parents=True, exist_ok=True)
        (self.base / '.list.json').write_bytes(raw)
        return self.shared()

    def state(self) -> dict:
        return {'realms': [{**r, 'room': f'/apart/{self.token}/{r["id"]}/' if r['apart'] else ''} for r in self.all()], 'shared': self.shared()}


def tell(folder: str, link='') -> int:
    """python3 run.py realm <folder> [link]: is it ready to be passed on, and the line for the shared list."""
    d = Path(folder).expanduser()
    if not d.is_dir():
        print(f'There is no folder {folder}.')
        return 1
    n = names(d)
    try:
        t = label((d / 'realm.toml').read_text('utf-8'))
    except (OSError, ValueError, UnicodeDecodeError) as e:
        print(e if isinstance(e, ValueError) else 'realm.toml is missing: the label with title, maker, licence, version and picture.')
        return 1
    bad, look = faults(n, t), notes(d)
    print(f'{t["title"] or d.name}: {len(n)} files, {sum(n.values()) / 1048576:.1f} MB\n')
    for b in bad:
        print('  missing:', b)
    for b in look:
        print('  look at:', b)
    if t['licence']:
        print(f'  licence: {t["licence"]}. {means(t["licence"]) or "What it allows stands in its text."}')
    if bad:
        return 1
    print('\nIt can be shared.' if not look else '\nIt can be shared, once you have looked at the points above.')
    m = LINK.fullmatch(link.strip()) if link else None
    print('Try it as others will see it: put it on GitHub and add the link in your own world under Realms.')
    entry = {'id': t['id'] or re.sub(r'[^a-z0-9]+', '-', t['title'].lower()).strip('-')[:32], **{k: t[k] for k in ('title', 'sub', 'maker', 'licence', 'version')}, 'repo': f'{m.group(1)}/{m.group(2)}' if m else 'you/your-realm',
             'path': (m.group(4) or '').strip('/') if m else '', 'commit': m.group(3) if m and re.fullmatch(r'[0-9a-f]{40}', m.group(3) or '') else 'the 40 letters of the commit', 'megabytes': max(0.1, round(sum(n.values()) / 1048576, 1))}
    print('\nIts line for the shared list (realms/README.md):\n\n' + json.dumps(entry, ensure_ascii=False, indent=2))
    return 0
