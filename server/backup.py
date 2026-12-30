"""BACKUPS OF THE WORLD, AND GOING BACK TO ONE (docs/BACKUP.md).

    [backup] every     "" | hour | day | week       by itself, once in each, and only when something has changed
             place     where they go: "" is backups/ in the folder of the world; or any other folder, on another disk or in one that is synced
             keep      how many of those made by the clock stay; one made by hand is never taken away
             pictures  true: pictures and films go along

A backup is one zip: settings.toml and everything in data/, as plain files, so that it can also be unpacked by hand.  Keys are never in it.  It is read
through once more before it counts.  In a folder that a person named lies a small page that says what the files are; when that page is not there, the disk
is not there, and nothing is written to where it should be.

Going back: everything of the chosen one is laid ready beside data/, a backup of now is made, then this program ends and begins again, and `finish`
changes the two before anything is opened.  It does so by renaming alone, one step after the other: whatever breaks it off, the next start goes on where it
stopped, and when a step cannot be done, everything is put back as it was."""
from __future__ import annotations

import hashlib
import json
import math
import os
import platform
import re
import secrets
import shutil
import threading
import time
import zipfile
import zlib
from pathlib import Path
from types import SimpleNamespace

from . import update
from .pack import Personas
from .prompt import short, shown
from .settings import ROOT, Settings
from .store import NotFound, Store, put

SPEC, EVERY = 'stone/backup@1', ('', 'hour', 'day', 'week')
NAME = re.compile(r'\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d, .+\.zip')
SIGN, KEEP_BACK, SHOWN, AGAIN_S = 'About these backups.txt', 3, 200, 600
ART = ('art',)                                                             # pictures and films, in data/
KEPT = ('data/chats/', 'data/personas/', 'data/vault/', 'data/memory/', 'data/stones/', 'data/realms/', 'data/stage/', 'data/promises/')      # whoever has something in there has something to lose
RESTLESS = {'dreams/night', 'version.json', 'library/places.json'}         # these change although nothing new was kept
ABOUT = """These files are backups of a world of the Philosopher's Stone. Each is a whole world on the day in its name: talks, stones, memories, notes and settings.

They are not encrypted: whoever can open them can read your talks. The keys to your AI and your voices are not in them.

To go back to one: in your world, open "Your world", then "Backup".
By hand, also on another computer: stop the world, and unpack the zip over its folder (the one with settings.toml in it).

This page also tells the world that the right disk is there. Leave it where it is.
"""


class Backups:
    def __init__(self, house):
        self.house, self.settings, self.lock = house, house.settings, threading.Lock()
        self.doing, self.said, self.tried, self.read = None, '', 0.0, {}
        self.boot = secrets.token_hex(4)                                   # by this the page sees that the world has begun again

    # ---- where
    def own(self) -> Path:
        return self.settings.home / 'backups'

    def named(self) -> str:
        return self.settings.get('backup', 'place').strip()

    def place(self) -> Path:
        return self.settings.path(self.named()) if self.named() else self.own()

    def away(self) -> str:
        """Why nothing can be put there just now; empty when it can."""
        d = self.place()
        if not self.named():
            return ''
        if d.is_dir() and (no := self.wrong(d.resolve())):                 # it may have become so since: a folder with notes that was named later
            return no
        if not d.is_dir():
            return f'The folder {short(d)} is not there just now.' + (' In a container it has to be let in: docs/BACKUP.md.' if self.settings.inside else ' Is the disk connected?')
        if not (d / SIGN).is_file():
            return f'The folder {short(d)} is there, but not the page “{SIGN}” that was put into it. Another disk may be missing. Choose the folder once more if it is the right one.'
        return ''

    def choose(self, given: str) -> str:
        """Checks a folder the person names, and puts the page about it there.  -> what stands in settings.toml"""
        given = given.strip().strip('"\'')
        if not given:
            return ''
        d = self.settings.path(given)
        if not d.is_dir():
            if d.exists():
                raise ValueError('That is a file. Name a folder.')
            if not d.parent.is_dir():
                raise ValueError('There is no such folder' + (' in the container. docs/BACKUP.md says how to let one in.' if self.settings.inside else ' on this computer.'))
        real = d.resolve()
        if no := self.wrong(real):
            raise ValueError(no)
        if real == self.own().resolve():
            return ''
        try:
            real.mkdir(exist_ok=True)
            (real / SIGN).write_text(ABOUT, 'utf-8')
        except OSError as e:
            raise ValueError(f'Nothing can be written there: {e.strerror or type(e).__name__}.') from None
        return given

    def wrong(self, real: Path) -> str:
        """Why nothing may be written into this folder, or ''."""
        if real == Path(real.anchor):
            return 'That is the whole computer. Name a folder.'
        if within(real, self.settings.data):
            return 'That folder is a part of the world itself. A backup belongs outside of it, best on another disk.'
        if within(real, update.shelf()):
            return 'That folder belongs to the software and may be thrown away with it. Name another one.'
        notes = self.settings.get('library', 'folder').strip()
        if notes and within(real, self.settings.path(notes)):
            return 'That is the folder with your notes. The world has promised never to write there. Name another one.'
        return ''

    def offers(self) -> list[dict]:
        """Disks that are hung in, and the folders that well-known programs keep in step with somewhere else: only whether they are there, by their names."""
        if self.settings.inside:
            return [{'name': 'The folder you let in', 'path': '/backups'}] if Path('/backups').is_dir() else []
        try:
            home = Path.home()
            disks = [d for top in ('/media/' + home.name, '/run/media/' + home.name, '/Volumes') if Path(top).is_dir() for d in sorted(Path(top).iterdir()) if d.is_dir() and not d.is_symlink() and os.path.ismount(d) and os.access(d, os.W_OK)]
            synced = [home / n for n in ('Nextcloud', 'ownCloud', 'Dropbox', 'OneDrive', 'Google Drive', 'Syncthing', 'Sync') if (home / n).is_dir()]
        except (OSError, RuntimeError):
            return []
        return [{'name': d.name, 'path': f'{short(d)}/Stone backups'} for d in [*disks, *synced][:8]]

    def set(self, b: dict) -> dict:
        new = {}
        if 'place' in b:
            new['place'] = self.choose(str(b['place'] or ''))
        if b.get('every') in EVERY:
            new['every'] = b['every']
        if isinstance(b.get('keep'), int) and not isinstance(b['keep'], bool) and 1 <= b['keep'] <= 1000:
            new['keep'] = b['keep']
        if isinstance(b.get('pictures'), bool):
            new['pictures'] = b['pictures']
        if new:
            self.settings.set('backup', **new)
            self.tried, self.said = 0.0, ''
        return self.state()

    # ---- what goes in
    def files(self, pictures: bool):
        """(path, its name in the zip, size, time)"""
        for f, inside in update.kept_files(self.settings.data, pictures):
            try:
                st = f.stat()
            except FileNotFoundError:                                      # half a file of our own, finished at this very moment
                continue
            yield f, inside, st.st_size, st.st_mtime_ns

    def finger(self, files) -> str:
        """Is anything other than it was the last time?"""
        s = hashlib.sha256((str(self.place()) + self.settings.file.read_text('utf-8')).encode())
        for _, name, size, at in files:
            if name[5:] not in RESTLESS and not name.endswith('.new'):
                s.update(f'{name}\0{size}\0{at}\n'.encode('utf-8', 'surrogatepass'))
        return s.hexdigest()[:32]

    # ---- what is known from one time to the next
    def known(self) -> dict:
        try:
            d = json.loads((self.own() / '.state.json').read_text('utf-8'))
            return d if isinstance(d, dict) else {}
        except (OSError, ValueError):
            return {}

    def here(self) -> str:
        """Where this world lies, as a sign that says nothing to anybody else."""
        if self.settings.inside:                                           # there every world lies in /world, and nothing says on which computer
            return 'container'
        try:                                                               # only what never changes by itself: the name of a Mac does, from one network to the next
            machine = Path('/etc/machine-id').read_text().strip() if os.name != 'nt' else platform.node()
        except (OSError, ValueError):
            machine = ''
        return hashlib.sha256(f'{self.settings.home.resolve()}|{machine}'.encode('utf-8', 'surrogatepass')).hexdigest()[:16]

    def remember(self, **new) -> dict:
        d, here = {**self.known(), **new}, self.here()
        if not d.get('world') or d.get('home', here) != here:              # a copy of a world is a world of its own: it must not clear away the backups of the first one
            d.update(was=[*d.get('was', []), d['world']][-20:] if d.get('world') else [], world=secrets.token_hex(8))
        d['home'] = here
        self.own().mkdir(parents=True, exist_ok=True)
        os.chmod(self.own(), 0o700)
        put(self.own() / '.state.json', d)
        return d

    # ---- making one
    def make(self, why='hand', where: Path | None = None) -> Path:
        """why: clock | hand | back (before going back).  OSError or ValueError when it could not be made; then nothing half finished is left."""
        s, to = self.settings.all(), where or self.place()
        if not where and (no := self.away()):
            raise ValueError(no)
        pictures, mine = s['backup']['pictures'] and why != 'back', self.remember()['world']
        if to == self.own():
            to.mkdir(parents=True, exist_ok=True)
        files = list(self.files(pictures))
        whole = sum(f[2] for f in files)
        self.doing = {'step': 'copy', 'done': 0, 'whole': whole, 'why': why}
        name = ' '.join(re.sub(r'[\x00-\x1f\x7f\\/:*?"<>|]+', ' ', s['world']['name'] or 'Philosopher’s Stone').split())[:60].strip('. ') or 'World'
        at = time.time()
        f, tmp = to / f'{time.strftime("%Y-%m-%d %H.%M.%S", time.localtime(at))}, {name}.zip', to / f'.{secrets.token_hex(4)}.part'
        people = self.house.personas.all()
        about = {'spec': SPEC, 'world': mine, 'name': s['world']['name'], 'version': update.number(ROOT), 'at': round(at, 3), 'why': why, 'pictures': pictures, 'files': len(files), 'bytes': whole,
                 'talks': sum(len(self.house.store.talks(p)) for p in people), 'stones': len(self.house.store.stones()), 'people': len(people)}
        try:
            with open(tmp, 'xb') as raw:
                try:
                    os.chmod(tmp, 0o600)
                except OSError:
                    pass                                                   # a stick that knows no owners
                with zipfile.ZipFile(raw, 'w', zipfile.ZIP_DEFLATED, compresslevel=5, strict_timestamps=False) as z:
                    z.comment = json.dumps(about, ensure_ascii=False).encode('utf-8')
                    z.write(self.settings.file, 'settings.toml')
                    for g, inside, size, _ in files:
                        try:
                            z.write(g, inside)
                        except FileNotFoundError:                          # it was let go at this very moment
                            continue
                        self.doing = {**self.doing, 'done': self.doing['done'] + size}
                raw.flush()
                os.fsync(raw.fileno())
            self.doing = {**self.doing, 'step': 'read'}
            try:
                with zipfile.ZipFile(tmp) as z:
                    bad = z.testzip()
            except (zlib.error, zipfile.BadZipFile):
                bad = 'all of it'
            if bad:
                raise ValueError('The backup could not be read again, so it was thrown away. Something may be wrong with that disk.')
            while f.exists():                                              # two in one second
                f = f.with_name(f.stem + ' +.zip')
            tmp.replace(f)
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
        try:
            self.thin(f, mine)
        except Exception as e:                                             # it is made; whether old ones could be cleared away does not matter for that
            print(f'backup: {type(e).__name__}: {e}', flush=True)
        return f

    def thin(self, made: Path, mine: str) -> None:
        """Of those this world has made by itself the newest stay, and the one just made in any case.  One from the future, made when the clock was wrong,
        counts as the oldest.  Nothing else in that folder is ever touched."""
        d, soon = made.parent, time.time() + 60
        rows = sorted((r for r in self.found(d) if r['world'] == mine and r['file'] != made.name), key=lambda r: (r['at'] > soon, -r['at']))
        why = (self.about(made) or {}).get('why')
        for kind, most in (('clock', self.settings.get('backup', 'keep')), ('back', KEEP_BACK)):
            for r in [r for r in rows if r['why'] == kind][max(1, most) - (kind == why):]:
                try:
                    (d / r['file']).unlink()
                except OSError:
                    pass
        for f in d.glob('.*.part'):                                        # what was broken off by a power failure
            if re.fullmatch(r'\.[0-9a-f]{8}\.part', f.name) and time.time() - f.stat().st_mtime > 86400:
                f.unlink(missing_ok=True)

    # ---- which there are
    def about(self, f: Path) -> dict | None:
        """What a zip says of itself.  One that an update has made says nothing; its name does."""
        try:
            st = f.stat()
            seen, hit = (st.st_mtime_ns, st.st_size), self.read.get(f)
            if hit and hit[0] == seen:
                return hit[1]
            with zipfile.ZipFile(f) as z:
                d, names = z.comment, z.namelist()
            try:
                d = json.loads(d)
            except ValueError:
                d = {}
            old = update.COPY.fullmatch(f.name)
            ok = isinstance(d, dict) and d.get('spec') == SPEC or old and 'settings.toml' in names
            text = lambda k: str(d.get(k) or '')[:80]
            count = lambda k: d[k] if type(d.get(k)) in (int, float) and math.isfinite(d[k]) and 0 <= d[k] < 4e9 else None
            got = {'id': hashlib.sha256(str(f).encode('utf-8', 'surrogatepass')).hexdigest()[:16], 'file': f.name, 'at': count('at') or time.mktime(time.strptime(f.name[:19], '%Y-%m-%d %H.%M.%S')), 'bytes': st.st_size, 'world': text('world'),
                   'name': text('name'), 'version': text('version'), 'why': 'update' if old else text('why') or 'hand', 'pictures': d.get('pictures') is True, 'talks': count('talks'), 'stones': count('stones')} if ok else None
        except OSError:
            return None
        except Exception:                                                  # whatever somebody has put there: it is none of ours
            got = None
        self.read[f] = (seen, got)
        return got

    def found(self, d: Path) -> list[dict]:
        """The newest first."""
        try:
            names = sorted((f for f in d.iterdir() if (NAME.fullmatch(f.name) or update.COPY.fullmatch(f.name)) and f.is_file() and not f.is_symlink()), key=lambda f: f.name, reverse=True)
        except OSError:
            return []
        return sorted((r for f in names if (r := self.about(f))), key=lambda r: -r['at'])

    def all(self) -> list[tuple[Path, dict]]:
        places = [self.own()] + ([self.place()] if self.named() and not self.away() else [])
        return sorted(((d / r['file'], r) for d in places for r in self.found(d)), key=lambda x: -x[1]['at'])

    def state(self) -> dict:
        s, k, away = self.settings.all()['backup'], self.known(), self.away()
        rows, own, soon = self.all(), self.own(), time.time() + 60
        good = max((r['at'] for f, r in rows if r['why'] in ('clock', 'hand') and r['at'] < soon and (f.parent != own or not self.named())), default=0)
        return {'boot': self.boot, 'every': s['every'], 'place': s['place'], 'keep': s['keep'], 'pictures': s['pictures'], 'where': shown(self.settings, self.place()), 'own': shown(self.settings, own), 'away': away, 'trouble': away or str(k.get('trouble') or ''), 'last': good, 'checked': k.get('checked') or 0,
                'doing': self.doing, 'said': self.said, 'came': CAME, 'inside': self.settings.inside, 'can': bool(self.house.updates.stop), 'offers': self.offers(), 'late': self.late(good, s['every'], k),
                'copies': [{**r, 'here': f.parent == own, 'mine': r['world'] in ('', k.get('world'), *k.get('was', []))} for f, r in rows[:SHOWN]]}

    def late(self, good: float, every: str, k: dict) -> bool:
        """Has the clock found no way to make one for a while?  Then the person should be told without asking."""
        return bool(every and (k.get('trouble') or self.away()) and time.time() - max(good, float(k.get('since') or 0)) > {'hour': 6 * 3600, 'day': 2 * 86400, 'week': 9 * 86400}[every])

    # ---- by the clock
    @staticmethod
    def turn(every: str, at: float) -> str:
        return time.strftime({'hour': '%Y-%m-%d %H', 'day': '%Y-%m-%d', 'week': '%G-%V'}[every], time.localtime(at))

    def tick(self, now: float) -> bool:
        """Called twice a minute.  Once in each hour, day or week; what did not work is tried again after ten minutes."""
        every = self.settings.get('backup', 'every')
        if not every or not self.settings.get('world', 'started') or self.doing or 0 <= now - self.tried < AGAIN_S or not self.settings.data.is_dir():
            return False
        k = self.known()
        if not k.get('trouble') and k.get('checked') and k.get('every') == every and k.get('place') == str(self.place()) and self.turn(every, k['checked']) == self.turn(every, now):
            return False
        self.tried = now
        threading.Thread(target=self.by_clock, args=(now, every), daemon=True).start()
        return True

    def by_clock(self, now: float, every: str) -> str:
        """-> 'made', 'same' (nothing new since the last one) or 'trouble'"""
        with self.lock:
            k = {}
            try:
                k = self.remember()
                if no := self.away():
                    raise ValueError(no)
                finger = self.finger(self.files(self.settings.get('backup', 'pictures')))
                same = finger == k.get('finger') and any(r['why'] == 'clock' and r['world'] == k.get('world') for r in self.found(self.place()))
                if not same:
                    self.make('clock')
                self.remember(checked=round(now), every=every, place=str(self.place()), finger=finger, trouble='', since=round(now))
                return 'same' if same else 'made'
            except Exception as e:
                try:
                    self.remember(trouble=words(self.settings, e), since=k.get('since') or round(now))
                except OSError:                                            # not even that can be written: the page of the world says so in its own way
                    print(f'backup: {words(self.settings, e)}', flush=True)
                return 'trouble'
            finally:
                self.doing = None

    def now(self) -> dict:
        """By hand: it is made at once, and stays until the person takes it away."""
        if no := self.away():
            raise ValueError(no)
        if not self.lock.acquire(blocking=False):
            raise ValueError('One is being made just now.')
        self.doing, self.said = {'step': 'copy', 'done': 0, 'whole': 0, 'why': 'hand'}, ''

        def go():
            try:
                self.make('hand')
                self.said = 'It is made, and it can be read.'
                self.remember(trouble='')
            except Exception as e:
                self.said = words(self.settings, e)
            finally:
                self.doing = None
                self.lock.release()
        threading.Thread(target=go, daemon=True).start()
        return self.state()

    # ---- going back
    def back(self, which: str) -> dict:
        """The world becomes what it was in that backup.  It is under way when this answers; the page asks until the world is there again."""
        f = next((f for f, r in self.all() if r['id'] == which), None)
        if not f:
            raise NotFound('this backup is not there any more')
        if not self.house.updates.stop:
            raise ValueError('This world was not started with run.py. Unpack the backup by hand: docs/BACKUP.md.')
        if self.house.updates.doing:
            raise ValueError('An update is under way.')
        if not self.lock.acquire(blocking=False):
            raise ValueError('A backup is being made just now. Try it again in a moment.')
        self.doing, self.said = {'step': 'look', 'why': 'back'}, ''

        def go():
            ready = None
            try:
                begun, tell = self.settings.get('world', 'started'), lambda **d: setattr(self, 'doing', {'why': 'back', **d})
                ready = lay_ready(self.settings, f, tell, not begun)
                tell(step='wait')
                end = time.monotonic() + 900
                while not self.house.updates.quiet():
                    if time.monotonic() > end:
                        raise ValueError('Somebody has been speaking or dreaming all the time. Try it again later.')
                    time.sleep(0.5)
                finger = self.finger(self.files(False))
                if begun or any(x[1].startswith(KEPT) for x in self.files(False)):
                    self.make('back', self.own())                          # what is now can be had again
                tell(step='start')
                ready = agreed(ready, finger=finger, settings=not begun)   # something may still be said until the end; then `finish` makes one more
                time.sleep(0.8)                                            # the page asks once more and learns what comes
                self.house.updates.stop()
            except Exception as e:
                self.said, self.doing = words(self.settings, e), None
                if ready:                                                  # nothing of the world has been moved into it yet.  First its name goes, so that no start takes half of it for the whole
                    try:
                        ready = ready.rename(ready.with_name('.gone-' + ready.name.rsplit('-', 1)[1]))
                    except OSError:
                        pass
                    shutil.rmtree(ready, ignore_errors=True)
                self.lock.release()
        threading.Thread(target=go, daemon=True).start()
        return self.state()


def words(settings, e: Exception) -> str:
    """What went wrong, for the person: with the file it is about."""
    if isinstance(e, ValueError) and not isinstance(e, UnicodeError):
        return str(e)
    if getattr(e, 'errno', 0) == 28:
        return 'The disk is full.'
    which = shown(settings, Path(os.fsdecode(e.filename))).encode('utf-8', 'replace').decode() if isinstance(e, OSError) and isinstance(e.filename, (str, bytes)) else ''
    return f'It did not work: {getattr(e, "strerror", "") or type(e).__name__}' + (f', at {which}.' if which else '.')


def within(real: Path, folder: Path) -> bool:
    """Is it this folder, or somewhere in it?  Asked of the disk itself: some know no difference between Data and data."""
    folder = folder.resolve()
    for p in (real, *real.parents):
        try:
            if p == folder or os.path.samefile(p, folder):
                return True
        except OSError:
            continue
    return False


def fits(part: str) -> str:
    """A name as this computer can write it.  Windows cannot write every name of the others."""
    if os.name != 'nt':
        return part
    part = re.sub(r'[\\/:*?"<>|\x00-\x1f]', '_', part).rstrip('. ') or '_'
    return '_' + part if re.fullmatch(r'(?i)(?:con|prn|aux|nul|com\d|lpt\d)(?:\..*)?', part) else part


def lay_ready(settings, f: Path, tell, take=False) -> Path:
    """Unpacks a backup into a folder of its own beside what is there: data/.back-…/new.  Everything is checked; nothing of the world is changed yet.
    take: its settings are wanted, too; they are made ready with the place, the backups and the port of this world."""
    data = settings.data
    data.mkdir(parents=True, exist_ok=True)
    to = data / f'.back-{secrets.token_hex(4)}'
    try:
        with zipfile.ZipFile(f) as z:
            rows = [i for i in z.infolist() if not i.is_dir()]
            for i in rows:
                parts = i.filename.split('/')
                if i.filename != 'settings.toml' and (parts[0] != 'data' or len(parts) < 2) or any(p in ('', '.', '..') or '\0' in p for p in parts) or (i.external_attr >> 16) & 0o170000 not in (0, 0o100000):
                    raise ValueError('This is no backup of a world.')
            whole, done = sum(i.file_size for i in rows), 0
            if not any(i.filename == 'settings.toml' for i in rows) or len(rows) > 1_000_000:
                raise ValueError('This is no backup of a world.')
            if whole > shutil.disk_usage(data).free - (64 << 20):
                raise ValueError('There is not enough room on the disk to unpack it.')
            to.mkdir(mode=0o700)
            for i in rows:
                out = to.joinpath('new', *map(fits, i.filename.split('/')))
                out.parent.mkdir(parents=True, exist_ok=True)
                while os.path.lexists(out):                                # two names that are one here, such as Letter.md and letter.md
                    out = out.with_name(f'{out.stem} +{out.suffix}')
                with z.open(i) as src, open(out, 'xb') as dst:             # (each part is held against its sum while it is read)
                    shutil.copyfileobj(src, dst, 1 << 20)
                if (mode := (i.external_attr >> 16) & 0o777) and not mode & 0o077 and os.name != 'nt':
                    os.chmod(out, 0o600)                                   # what was for one person alone stays so
                at = time.mktime((*i.date_time, 0, 0, -1))
                os.utime(out, (at, at))
                done += i.file_size
                tell(step='unpack', done=done, whole=whole)
        (to / 'new' / 'data').mkdir(exist_ok=True)
        for d in [d for d in (to / 'new' / 'data').rglob('*') if d.is_dir()]:
            twin = data / d.relative_to(to / 'new' / 'data')
            if os.name != 'nt' and twin.is_dir() and not twin.stat().st_mode & 0o077:
                os.chmod(d, 0o700)
        (to / 'old').mkdir()
        if take:
            try:
                fresh = Settings(to / 'new')
                for k in ('backup', 'server'):
                    fresh.set(k, **settings.all()[k])
                if fresh.fault:
                    raise ValueError
            except (ValueError, TypeError, KeyError, AttributeError):
                raise ValueError('The settings in this backup cannot be read, so the world was not brought in.') from None
        return to
    except BaseException as e:
        shutil.rmtree(to, ignore_errors=True)
        if isinstance(e, (zipfile.BadZipFile, zlib.error, EOFError, RuntimeError, NotImplementedError)):
            raise ValueError('This backup cannot be read any more.') from None
        if isinstance(e, OSError):
            raise ValueError(words(settings, e)) from None
        raise


def agreed(ready: Path, **what) -> Path:
    """From here on the next start goes back.  It is on the disk before anything else happens."""
    with open(ready / 'what.json', 'x', encoding='utf-8') as out:
        json.dump(what, out)
        out.flush()
        os.fsync(out.fileno())
    (ready / 'step.keep').mkdir()
    if hasattr(os, 'sync'):                                                # and so is everything that was unpacked
        os.sync()
    else:
        for f in ready.rglob('*'):
            if f.is_file():
                with open(f, 'rb+') as g:
                    os.fsync(g.fileno())
    return ready.rename(ready.with_name('.going-' + ready.name[6:]))


# ---- at the start, before anything of the world is opened
CAME = ''                                                                  # why the world could not go back, until the program ends


def settle(d: Path) -> None:
    """What was renamed in this folder is on the disk before the next step begins."""
    if os.name != 'nt':
        fd = os.open(d, os.O_RDONLY)
        try:
            os.fsync(fd)
        except OSError:
            pass                                                           # some disks cannot say
        finally:
            os.close(fd)


def movable(data: Path) -> list[Path]:
    """What changes places: all of the world but its pictures, what is hidden, and what is only a link.  Those stay where they are."""
    return [x for x in data.iterdir() if not x.name.startswith('.') and x.name not in ART and x.name != 'lost+found' and not x.is_symlink()]


def clear(x: Path, aside: Path) -> None:
    """Takes away what somebody has made meanwhile: folders without a single file in them, such as another command makes, go; anything else is laid aside."""
    if x.is_dir() and not x.is_symlink() and not any(names or any(os.path.islink(os.path.join(d, n)) for n in dirs) for d, dirs, names in os.walk(x)):
        for d, _, _ in os.walk(x, topdown=False):
            os.rmdir(d)
        return
    aside.mkdir(exist_ok=True)
    n = 0
    while os.path.lexists(aside / f'{n}-{x.name}'):
        n += 1
    x.rename(aside / f'{n}-{x.name}')


def lay(x: Path, to: Path, aside: Path) -> None:
    """Moves x to its place."""
    if os.path.lexists(to):
        clear(to, aside)
    x.rename(to)


class Going:
    """One way back, in steps: keep (one more backup, if something was said meanwhile), out, in, done; or, when a step cannot be done, off, home, undone."""

    def __init__(self, settings, at: Path):
        self.settings, self.data, self.at = settings, settings.data, at
        self.new, self.old, self.aside = at / 'new' / 'data', at / 'old', at / 'aside'
        try:
            self.what = json.loads((at / 'what.json').read_text('utf-8'))
            self.what = self.what if isinstance(self.what, dict) else {}
        except (OSError, ValueError):
            self.what = {}

    def step(self) -> str:
        return next((x.name[5:] for x in self.at.glob('step.*')), 'keep')

    def next(self, step: str) -> None:
        """The step is the name of an empty folder: that needs no room on a full disk."""
        settle(self.data)
        settle(self.old)
        now = next(self.at.glob('step.*'), None)
        now.rename(self.at / f'step.{step}') if now else (self.at / f'step.{step}').mkdir()
        settle(self.at)

    def away(self, x: Path, to: Path) -> None:
        """Out of the world.  Is one of that name there already?  Then that is the real one, and this was made after a step was broken off."""
        if os.path.lexists(to / x.name):
            clear(x, self.aside)
        else:
            x.rename(to / x.name)

    def take(self, f: Path) -> None:
        tmp = self.settings.file.with_suffix('.new')
        shutil.copyfile(f, tmp)
        os.chmod(tmp, self.settings.file.stat().st_mode & 0o777)
        tmp.replace(self.settings.file)
        self.settings._seen = None

    def go(self) -> None:
        if self.step() == 'keep':
            b = Backups(SimpleNamespace(settings=self.settings, personas=Personas(self.settings), store=Store(self.settings), updates=None))
            files = list(b.files(False))
            if b.finger(files) != self.what.get('finger') and any(x[1].startswith(KEPT) for x in files):
                b.make('back', b.own())
            self.next('out')
        if self.step() == 'out':
            for x in movable(self.data):
                self.away(x, self.old)
            self.next('in')
        if self.step() == 'in':
            for x in list(self.new.iterdir()):
                to = self.data / x.name
                if x.name in ART and to.is_dir():                          # pictures made since then stay beside the older ones
                    for g in [g for g in x.rglob('*') if g.is_file()]:
                        if not (h := to / g.relative_to(x)).exists():
                            h.parent.mkdir(parents=True, exist_ok=True)
                            g.rename(h)
                else:
                    lay(x, to, self.aside)
            if self.what.get('settings') and (s := self.at / 'new' / 'settings.toml').is_file():       # a world that has not begun yet, perhaps on a new computer, takes the settings as well
                if not (was := self.at / 'settings.toml').exists():
                    shutil.copyfile(self.settings.file, self.at / 'settings.new')
                    (self.at / 'settings.new').replace(was)
                self.take(s)
            self.next('done')
        if self.step() == 'off':                                           # it cannot be done.  What came out of the backup leaves again ...
            (self.at / 'unused').mkdir(exist_ok=True)
            for x in movable(self.data):
                self.away(x, self.at / 'unused')
            self.next('home')
        if self.step() == 'home':                                          # ... and what was there comes home
            for x in list(self.old.iterdir()):
                lay(x, self.data / x.name, self.aside)
            if (was := self.at / 'settings.toml').is_file():
                self.take(was)
            self.next('undone')

    def turn(self) -> None:
        """A step could not be done: everything as it was."""
        step = self.step()
        if step == 'in':
            self.next('off')
        elif step in ('keep', 'out'):
            self.next('home')
        self.go()

    def end(self) -> str:
        """-> where something was laid that is in no backup, or ''"""
        odd = [d for d in (self.old, self.aside) if d.is_dir() and any(p.is_symlink() or not (p.is_dir() or p.is_file()) or d == self.aside for p in d.rglob('*'))]
        kept = ''
        for d in odd:
            to = self.data / f'.aside-{self.at.name[7:]}-{d.name}'
            d.rename(to)
            kept = kept or shown(self.settings, to)
        gone = self.at.rename(self.data / ('.gone-' + self.at.name[7:]))
        settle(self.data)
        shutil.rmtree(gone, ignore_errors=True)
        return kept


def going(data: Path) -> Path | None:
    """Is a world on the way back just now?  Then nobody but `finish` may open it."""
    return next((x for x in sorted(data.glob('.going-*')) if x.is_dir()), None) if data.is_dir() else None


def finish(settings) -> str:
    """At every start.  Says what happened, or nothing.  A ValueError when the world cannot be put together: then it must not begin."""
    global CAME
    data, CAME = settings.data, ''
    for x in [*data.glob('.gone-*'), *data.glob('.back-*')] if data.is_dir() else ():      # what is over, and what was laid ready once and never used
        if x.name.startswith('.gone-') or time.time() - x.stat().st_mtime > 86400:
            shutil.rmtree(x, ignore_errors=True)
    at = going(data)
    if not at:
        return ''
    g, why = Going(settings, at), ''
    try:
        g.go()
    except Exception as e:
        why = words(settings, e)
        try:
            g.turn()
        except Exception as e2:
            raise ValueError(f'Your world was on the way back to a backup, and it could not be put together again: {words(settings, e2)} Nothing is lost: all of it is in {shown(settings, at)}. See what stands in the way there, and start again; it goes on by itself.') from None
    back = g.step() == 'undone'
    try:
        kept = g.end()
    except OSError as e:                                                   # the world itself is whole; only the clearing up waits for the next start
        print(f'backup: {words(settings, e)}', flush=True)
        kept = ''
    if back:
        CAME = 'It could not go back to that backup, so nothing was changed.' + (' ' + why if why else '')
    told = CAME if back else 'The world is as it was in that backup. How it was before lies in backups.'
    return told + (f' Something that no backup holds, such as links, was laid into {kept}.' if kept else '')
