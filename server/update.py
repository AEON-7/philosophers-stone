"""A newer version of the software: looked for, fetched, tried and put in place (docs/UPDATES.md).

Three things stay apart:
    what came along     the folder with run.py, or the container's image; never changed here
    app/<40 letters>/   newer versions that were fetched, each whole; may be thrown away at any time
    the world           settings.toml, data and secrets; an update only puts a copy beside them, in backups/

What came along starts first and hands over to the newest fetched version (`hand_over`).  A version that did not come up once is not taken again.

It asks github.com and nobody else, only when a person presses the button, and for one fixed commit; every file is checked against its sum."""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

from . import realms
from .settings import ROOT

SOURCE, BRANCH = 'AEON-7/philosophers-stone', 'main'                    # whoever passes on a version of their own puts their repository here
COMMIT, HEAD = re.compile(r'[0-9a-f]{40}'), re.compile(r'## (\d+(?:\.\d+){1,2})\s*,\s*(.+)')
FILES, WHOLE, ONE, COPIES = 5000, 800 * 1024 * 1024, 60 * 1024 * 1024, 3
COPY = re.compile(r'\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d, before \d+(?:\.\d+){1,2}\.zip')
FRESH = False                                                           # nothing was kept yet when it started
SAFE = re.compile(r'[\w ()+,.@-]+(?:/[\w ()+,.@-]+)*')
SERVICE_STATES = ('checking', 'building', 'starting', 'ready', 'off', 'low-memory',
                  'waiting', 'stopped', 'recovering', 'restored', 'failed', 'repair')


def order(number: str) -> tuple:
    n = [int(x) for x in re.findall(r'\d+', number or '')[:3]]
    return tuple(n + [0] * (3 - len(n)))


def changes(text: str) -> list[dict]:
    """CHANGES.md, newest first: [{number, date, words: [...]}]"""
    out = []
    for line in text.splitlines():
        m = HEAD.fullmatch(line.strip())
        if m:
            out.append({'number': m.group(1), 'date': m.group(2)[:60], 'words': []})
        elif out and line.startswith('- '):
            out[-1]['words'].append(line[2:].strip()[:400])
        elif out and out[-1]['words'] and line.startswith('  '):
            out[-1]['words'][-1] = (out[-1]['words'][-1] + ' ' + line.strip())[:400]
    return out


def number(folder: Path) -> str:
    try:
        return changes((folder / 'CHANGES.md').read_text('utf-8'))[0]['number']
    except (OSError, IndexError, UnicodeDecodeError):
        return ''


def base() -> Path:
    """The folder that came along, also when a fetched version runs."""
    if os.environ.get('STONE_BASE'):
        return Path(os.environ['STONE_BASE'])
    up = ROOT.parent
    return up.parent if COMMIT.fullmatch(ROOT.name) and up.name == 'app' and (up.parent / 'run.py').is_file() else ROOT


def shelf() -> Path:
    """Where fetched versions lie."""
    return Path(os.environ.get('STONE_APP') or base() / 'app')


def home() -> Path:
    """The folder of the world when nobody names one: `world`, or the project's own folder for whoever began before 1.3."""
    b = base()
    return b if (b / 'settings.toml').is_file() else b / 'world'


def note() -> dict:
    """app/now.json: {use, number, state: new | first | good | bad, was: {use, number}, failed}"""
    try:
        d = json.loads((shelf() / 'now.json').read_text('utf-8'))
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def write(d: dict) -> None:
    f = shelf() / 'now.json'
    tmp = f.with_name(f'.now-{secrets.token_hex(4)}')
    tmp.write_text(json.dumps(d, indent=1) + '\n', 'utf-8')
    tmp.replace(f)


def hand_over(do: str) -> None:
    """The first thing run.py does: if a newer version was fetched, that one goes on from here, under the same number of process."""
    if os.environ.get('STONE_BASE') or ROOT != base():
        return
    n = note()
    use = str(n.get('use') or '')
    there = shelf() / use / 'run.py'
    if not COMMIT.fullmatch(use) or n.get('state') not in ('new', 'first', 'good') or not there.is_file() or order(str(n.get('number'))) <= order(number(ROOT)):
        return
    if n['state'] != 'good':
        if do != 'run':
            return
        try:
            if n['state'] == 'first':                                   # it was started once and never said that it stands
                write({**n, 'state': 'bad', 'failed': n.get('number')})
                print(f'Version {n.get("number")} did not come up the last time. This is {number(ROOT)} again.', flush=True)
                return
            write({**n, 'state': 'first'})
        except OSError:
            return
    os.environ.update(STONE_BASE=str(ROOT), STONE_APP=str(shelf()))
    os.execv(sys.executable, [sys.executable, str(there), *sys.argv[1:]])


def again() -> None:
    """The server has stopped: what came along starts, and hands over."""
    os.environ.pop('STONE_BASE', None)
    b = Path(base_was)
    os.execv(sys.executable, [sys.executable, str(b / 'run.py'), *sys.argv[1:]])


base_was = str(base())                                                    # read once: `again` takes the note out of the environment


def kept_files(data: Path, pictures=False):
    """(path, its name in a zip) of everything in data/.  No link is followed, and what is hidden at the top is left out.  A folder that cannot be read is an error, not a silence."""
    def no(e):
        if not isinstance(e, FileNotFoundError):                             # it was let go at this very moment
            raise e
    for d, dirs, names in os.walk(data, onerror=no):
        here = Path(d)
        dirs[:] = sorted(x for x in dirs if not (here / x).is_symlink() and not (here == data and (x.startswith('.') or x == 'lost+found' or x == 'art' and not pictures)))
        for n in sorted(names):
            f = here / n
            if (here == data and n.startswith('.')) or f.is_symlink() or not f.is_file():
                continue
            yield f, 'data/' + in_zip(f.relative_to(data).as_posix())


def in_zip(name: str) -> str:
    """A zip knows only names that can be written down: a letter from an old disk that is none becomes %E9."""
    return ''.join(f'%{ord(c) - 0xdc00:02X}' if '\udc80' <= c <= '\udcff' else '_' if '\ud800' <= c <= '\udfff' else c for c in name)


def keep_copy(settings, new: str) -> str:
    """settings.toml and data as one zip in backups/, without pictures, films and keys.  The newest three stay."""
    root, to = settings.home, settings.home / 'backups'
    to.mkdir(exist_ok=True)
    os.chmod(to, 0o700)
    f = to / (time.strftime('%Y-%m-%d %H.%M.%S') + f', before {new}.zip')
    tmp = to / f'.{secrets.token_hex(4)}'
    data = settings.data
    try:
        with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=5, strict_timestamps=False) as z:
            os.chmod(tmp, 0o600)
            z.write(settings.file, 'settings.toml')
            for g, inside in kept_files(data):
                try:
                    z.write(g, inside)
                except FileNotFoundError:                                 # it was replaced at this very moment
                    continue
        tmp.replace(f)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    for old in sorted(x for x in to.iterdir() if COPY.fullmatch(x.name) and x != f)[:1 - COPIES]:          # the new one stays in any case, also when a clock ran ahead once
        old.unlink(missing_ok=True)
    return f.name


def arrive(settings) -> str:
    """At every start.  Another version than last time: first a copy of the world is kept.  Says what happened, or nothing."""
    global FRESH
    f, mine, was = settings.data / 'version.json', number(ROOT), ''
    FRESH = not settings.data.is_dir()
    try:
        was = str(json.loads(f.read_text('utf-8')).get('number') or '')
    except (OSError, ValueError, AttributeError):
        pass
    if was == mine or not mine:
        return ''
    words = ''
    if settings.data.is_dir():
        try:
            words = f'This is version {mine}' + (f', it was {was}' if was else '') + f'. A copy of your world from before is in backups: {keep_copy(settings, mine)}'
        except Exception as e:                                               # whatever it is: the world begins all the same
            words = f'This is version {mine}. A copy of your world could not be kept ({getattr(e, "strerror", "") or type(e).__name__}); your world itself is untouched.'
        try:
            f.write_text(json.dumps({'number': mine, 'was': was, 'at': round(time.time())}) + '\n', 'utf-8')
        except OSError:
            pass
    return words


def remember(settings) -> None:
    """A new world has kept something for the first time: from now on it is known which version it belongs to."""
    global FRESH
    if FRESH and settings.data.is_dir():
        FRESH = False
        (settings.data / 'version.json').write_text(json.dumps({'number': number(ROOT), 'was': '', 'at': round(time.time())}) + '\n', 'utf-8')


def sums(folder: Path, wanted: set[int]) -> dict[str, Path]:
    """Files of a folder by their sum, as git counts it; only sizes somebody asks for are read."""
    out = {}
    for d, dirs, files in os.walk(folder):
        dirs[:] = [x for x in dirs if x not in ('.git', '__pycache__') and not (Path(d) == folder and x in ('world', 'app', 'data', 'secrets', 'backups'))]
        for name in files:
            f = Path(d, name)
            if not f.is_symlink() and f.stat().st_size in wanted:
                out[blob(f.read_bytes())] = f
    return out


def blob(data: bytes) -> str:
    return hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()


class Updates:
    def __init__(self, house):
        self.house, self.settings, self.lock = house, house.settings, threading.Lock()
        self.newer, self.doing, self.said, self.looked = None, None, '', 0.0
        self.stop = None                                                   # set by run.py: ends the server, so that the new version can begin

    # ---- what there is
    def can(self) -> str:
        """Why it cannot be done from here; empty when it can."""
        if not self.stop:
            return 'This world was not started with run.py.'
        at = shelf() if shelf().is_dir() else shelf().parent
        if not os.access(at, os.W_OK):
            return 'compose.yaml gives this world no folder for newer versions: the line ./app:/app is missing.' if self.settings.inside else f'Nothing can be written into {at}.'
        return ''

    def own_changes(self) -> int:
        """How many files of the software this person has changed (only where git can say so)."""
        try:
            r = subprocess.run(['git', '-C', str(base()), 'status', '--porcelain', '--untracked-files=no'], capture_output=True, text=True, timeout=5) if (base() / '.git').exists() else None
        except (OSError, subprocess.TimeoutExpired):
            return 0
        return len(r.stdout.splitlines()) if r and r.returncode == 0 else 0

    def copies(self) -> list[dict]:
        d = self.settings.home / 'backups'
        return [{'name': f.name, 'bytes': f.stat().st_size} for f in sorted(d.iterdir(), reverse=True) if COPY.fullmatch(f.name)] if d.is_dir() else []

    def services(self) -> dict:
        """Display only known states, never Docker output or host settings."""
        if not self.settings.inside:
            return {}
        try:
            with (shelf() / 'services.json').open('rb') as f:
                data = json.loads(f.read(1024))
            if not isinstance(data, dict) or type(data.get('at')) is not int or abs(time.time() - data['at']) > 30:
                return {}
            return {k: data[k] for k in ('embeddings', 'angelx') if data.get(k) in SERVICE_STATES}
        except (OSError, ValueError):
            return {}

    def retry_services(self) -> dict:
        with self.lock:
            states = self.services()
            if not states or self.doing or any(s in ('checking', 'building', 'starting', 'recovering') for s in states.values()):
                raise ValueError('Wait for the host companion or check its installation.')
            marker = shelf() / 'services-retry'
            if marker.exists() and time.time() - marker.stat().st_mtime < 30:
                raise ValueError('A check was just requested. Give it a moment.')
            tmp = marker.with_name('.retry-' + secrets.token_hex(8))
            tmp.touch(exist_ok=False)
            tmp.replace(marker)
            return {'requested': True}

    def state(self) -> dict:
        n, own = note(), changes((ROOT / 'CHANGES.md').read_text('utf-8'))[0]
        why = self.can()
        return {'number': own['number'], 'date': own['date'], 'fetched': ROOT != base(), 'inside': self.settings.inside, 'can': not why, 'why': why, 'doing': self.doing, 'said': self.said, 'looked': self.looked,
                'newer': {k: v for k, v in self.newer.items() if k not in ('files',)} if self.newer else None, 'back': self.before(n), 'failed': str(n.get('failed') or ''),
                'copies': self.copies(), 'changed': self.own_changes(), 'services': self.services()}

    def before(self, n: dict) -> dict | None:
        """The version one can go back to: the fetched one before this, or what came along."""
        if ROOT == base():
            return None
        was = n.get('was') if isinstance(n.get('was'), dict) else {}
        use = str(was.get('use') or '')
        if COMMIT.fullmatch(use) and use != ROOT.name and (shelf() / use / 'run.py').is_file() and order(str(was.get('number'))) > order(number(base())):
            return {'use': use, 'number': str(was['number'])}
        return {'use': '', 'number': number(base()) or 'the one that came along'}

    # ---- looking
    def look(self) -> dict:
        ask, self.said = realms.Realms._ask, ''
        commit = ask(f'{realms.API}/repos/{SOURCE}/commits/{BRANCH}', 200, 'application/vnd.github.sha').decode('ascii', 'replace').strip()
        if not COMMIT.fullmatch(commit):
            raise ValueError('GitHub did not say which version that is.')
        self.looked, mine = time.time(), number(ROOT)
        new = [c for c in changes(ask(f'{realms.RAW}/{SOURCE}/{commit}/CHANGES.md', 1024 * 1024, '*/*').decode('utf-8', 'replace')) if order(c['number']) > order(mine)]
        if not new:
            self.newer = None
            return self.state()
        tree = json.loads(ask(f'{realms.API}/repos/{SOURCE}/git/trees/{commit}?recursive=1', 20_000_000))
        rows = [x for x in tree.get('tree', []) if isinstance(x, dict) and x.get('type') == 'blob']
        files = {str(x['path']): {'sha': str(x['sha']), 'size': int(x.get('size') or 0)} for x in rows if x.get('mode') in ('100644', '100755')}
        if tree.get('truncated') or len(files) != len(rows) or len(files) > FILES or sum(f['size'] for f in files.values()) > WHOLE or any(f['size'] > ONE for f in files.values()) or not {'run.py', 'CHANGES.md', 'server/app.py'} <= files.keys() \
                or len({p.casefold() for p in files}) < len(files) or any(not SAFE.fullmatch(p) or any(s in ('.', '..', '.git') for s in p.split('/')) for p in files):
            raise ValueError('That version does not look right, so it is not taken.')
        have = self.have(files)
        self.newer = {'commit': commit, 'number': new[0]['number'], 'date': new[0]['date'], 'changes': new[:6], 'files': files, 'bytes': sum(f['size'] for f in files.values() if f['sha'] not in have)}
        return self.state()

    @staticmethod
    def have(files: dict) -> dict[str, Path]:
        sizes, out = {f['size'] for f in files.values()}, {}
        there = [d for d in shelf().iterdir() if COMMIT.fullmatch(d.name)] if shelf().is_dir() else []
        for folder in dict.fromkeys((base(), *there, ROOT)):               # the fetched ones last: from there files are shared instead of copied
            out.update(sums(folder, sizes))
        return out

    # ---- fetching
    def take(self, commit: str) -> dict:
        why = self.can()
        if why:
            raise ValueError(why)
        with self.lock:
            if self.doing:
                raise ValueError('It is under way already.')
            if not self.newer or self.newer['commit'] != commit:
                raise ValueError('Look for a newer version once more, please.')
            shelf().mkdir(exist_ok=True)
            self.doing, self.said = {'step': 'fetch', 'done': 0, 'whole': self.newer['bytes']}, ''
        threading.Thread(target=self.run, args=(self.newer,), daemon=True).start()
        return self.state()

    def run(self, new: dict) -> None:
        try:
            self.fetch(new)
            self.doing = {'step': 'try'}
            self.trial(shelf() / new['commit'])
            self.switch(new['commit'], new['number'])
        except Exception as e:
            self.doing, self.said = None, str(e) if isinstance(e, ValueError) else 'There is not enough room on the disk.' if isinstance(e, OSError) and e.errno == 28 else f'It did not work ({type(e).__name__}).'
            self.said += f' You still have {number(ROOT)}, and nothing has changed.'

    def fetch(self, new: dict) -> None:
        to, files, have, lock = shelf() / new['commit'], new['files'], self.have(new['files']), threading.Lock()
        if shutil.disk_usage(shelf()).free < sum(f['size'] for f in files.values()) + 200 * 1024 * 1024:
            raise ValueError('There is not enough room on the disk.')
        for old in shelf().glob('.new-*'):                                 # left behind by a try that was cut off
            shutil.rmtree(old, ignore_errors=True)
        tmp = shelf() / f'.new-{secrets.token_hex(6)}'
        tmp.mkdir()

        def one(path: str) -> None:
            f, want = tmp / path, files[path]
            f.parent.mkdir(parents=True, exist_ok=True)
            here = have.get(want['sha'])
            if here:
                if here.is_relative_to(shelf()):
                    try:
                        os.link(here, f)
                        return
                    except OSError:
                        pass
                shutil.copyfile(here, f)
                return
            data = realms.Realms._ask(f'{realms.RAW}/{SOURCE}/{new["commit"]}/{quote(path)}', want['size'], '*/*')
            if blob(data) != want['sha']:
                raise ValueError(f'{path} arrived damaged.')
            f.write_bytes(data)
            with lock:
                self.doing = {**self.doing, 'done': self.doing['done'] + len(data)}
        try:
            with ThreadPoolExecutor(6) as crew:
                for _ in crew.map(one, files):
                    pass
            shutil.rmtree(to, ignore_errors=True)
            tmp.rename(to)
        except BaseException:
            shutil.rmtree(tmp, ignore_errors=True)
            raise

    @staticmethod
    def trial(folder: Path) -> None:
        """It has to come up once, in an empty world of its own, before it may have this one."""
        env = {k: v for k, v in os.environ.items() if k != 'STONE_CONTAINER'}
        with tempfile.TemporaryDirectory(prefix='stone-update-') as d:
            p = subprocess.Popen([sys.executable, str(folder / 'run.py'), '--home', d, '--port', '0'], env={**env, 'STONE_BASE': str(folder), 'STONE_APP': str(shelf()), 'PYTHONDONTWRITEBYTECODE': '1'}, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
            late = threading.Timer(25, p.kill)
            late.daemon = True
            late.start()
            try:
                at = next((m.group() for line in p.stdout if (m := re.search(r'http://127\.0\.0\.1:\d+', line))), '')
                for path in ('/', '/x/begin', '/x/updates') if at else ():
                    with urllib.request.urlopen(at + path, timeout=10) as r:
                        r.read()
            except OSError:
                at = ''
            finally:
                late.cancel()
                p.kill()
                p.wait(10)
                p.stdout.close()
        if not at:
            raise ValueError('The newer version did not come up on this computer.')

    # ---- putting in place
    def quiet(self) -> bool:
        h = self.house
        return not (h.talks.now or h.dreams.now or h.tidy.now or h.art.busy)                # (a talk of several has its place in talks.now too)

    def switch(self, use: str, new: str) -> None:
        """Waits until nobody speaks or dreams, notes what comes next, and ends this server; run.py goes on from there."""
        self.doing = {'step': 'wait', 'number': new}
        end = time.monotonic() + 900
        while not self.quiet() or self.house.backups.lock.locked():
            if time.monotonic() > end:
                raise ValueError('Somebody has been speaking or dreaming all the time. Try it again later.')
            time.sleep(0.5)
        mine = {'use': ROOT.name if ROOT != base() else '', 'number': number(ROOT)}
        write({'use': use, 'number': new, 'state': 'new' if use else 'good', 'was': mine, 'at': round(time.time())})
        for d in shelf().iterdir():                                        # this one and the one before stay
            if COMMIT.fullmatch(d.name) and d.name not in (use, mine['use']):
                shutil.rmtree(d, ignore_errors=True)
        self.doing = {'step': 'start', 'number': new}
        time.sleep(0.8)                                                    # the page asks once more and learns what comes
        self.stop()

    def back(self) -> dict:
        to = self.before(note())
        if not to or self.can():
            raise ValueError('There is no earlier version here.')
        with self.lock:
            if self.doing:
                raise ValueError('It is under way already.')
            self.doing = {'step': 'wait', 'number': to['number']}

        def go():
            try:
                self.switch(to['use'], to['number'])
            except Exception as e:
                self.doing, self.said = None, str(e) if isinstance(e, ValueError) else f'It did not work ({type(e).__name__}).'
        threading.Thread(target=go, daemon=True).start()
        return self.state()

    # ---- the realms of others
    def realms(self) -> dict:
        """For each realm that came from a link: has its maker changed it since?"""
        out = []
        for r in self.house.realms.all():
            c = r['from']
            if not c or not COMMIT.fullmatch(str(c['commit'])) or not re.fullmatch(r'[\w.-]+/[\w.-]+', c['repo']):
                continue
            x = {'id': r['id'], 'title': r['title'], 'version': r['version'], 'link': '', 'words': ''}
            try:
                now, then = (self.last(c, s) for s in ('HEAD', c['commit']))
                if now and now != then:
                    x['link'] = f'https://github.com/{c["repo"]}/tree/{now}' + (f'/{c["path"]}' if c['path'] else '')
            except ValueError as e:
                x['words'] = str(e)
            out.append(x)
        return {'realms': out}

    @staticmethod
    def last(c: dict, at: str) -> str:
        got = json.loads(realms.Realms._ask(f'{realms.API}/repos/{c["repo"]}/commits?sha={at}&per_page=1' + (f'&path={quote(c["path"], safe="")}' if c['path'] else ''), 2_000_000))
        sha = str(got[0].get('sha')) if isinstance(got, list) and got and isinstance(got[0], dict) else ''
        return sha if COMMIT.fullmatch(sha) else ''


def stands(port: int) -> None:
    """Beside the server: it answers, so this version may stay."""
    for _ in range(40):
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/x/meta', timeout=5) as r:
                r.read()
            break
        except OSError:
            time.sleep(0.25)
    else:
        return
    n = note()
    if ROOT != base() and n.get('use') == ROOT.name and n.get('state') != 'good':
        write({**{k: v for k, v in n.items() if k != 'failed'}, 'state': 'good'})
