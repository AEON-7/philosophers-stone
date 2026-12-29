#!/usr/bin/env python3
"""Backups, and going back to one:   python3 tests/test_backup.py        (under half a minute; only made-up worlds in a folder that is thrown away)"""
from __future__ import annotations

import http.client
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import unittest.mock
import warnings
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
from server import backup, prompt, update  # noqa: E402
from server.app import House  # noqa: E402
from server.settings import Settings  # noqa: E402

DAY = 86400


class Made(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(os.path.realpath(tempfile.mkdtemp(prefix='stone-backup-test-')))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.home, self.disk = self.tmp / 'home', self.tmp / 'disk'
        self.disk.mkdir()
        self.h = House(self.home)
        self.h.settings.set('world', name='The Trial: a / b', packs=['starter'], started=True)
        self.h.store.add_stone('A bridge is a promise.', 'tobren')
        self.h.settings.keep_secret(self.home / 'secrets' / 'ai.key', 'an-invented-key')
        (self.home / 'data' / 'art').mkdir()
        (self.home / 'data' / 'art' / 'big.png').write_bytes(b'x' * 1000)
        self.b = self.h.backups

    def by_clock(self, now=None):
        return self.b.by_clock(now or time.time(), self.h.settings.get('backup', 'every') or 'day')

    def names(self, f):
        with zipfile.ZipFile(f) as z:
            self.assertIsNone(z.testzip())
            return z.namelist()

    def test_what_is_in_it(self):
        (self.home / 'data' / 'vault').mkdir(exist_ok=True)
        (self.home / 'data' / 'vault' / 'Plan.new').write_text('x')         # a note may be called what it likes
        os.symlink('/etc', self.home / 'data' / 'elsewhere')
        f = self.b.make('hand')
        got = self.names(f)
        self.assertIn('settings.toml', got)
        self.assertIn('data/stones/1.json', got)
        self.assertFalse([n for n in got if 'secret' in n or 'art/' in n or 'elsewhere' in n], got)
        self.assertIn('data/vault/Plan.new', got)
        with zipfile.ZipFile(f) as z:
            self.assertNotIn('an-invented-key', ''.join(z.read(n).decode('utf-8', 'replace') for n in got))
        self.assertEqual((f.parent, f.stat().st_mode & 0o777), (self.home / 'backups', 0o600))
        self.assertRegex(f.name, r', The Trial a b\.zip$')
        self.b.set({'pictures': True})
        self.assertIn('data/art/big.png', self.names(self.b.make('hand')))
        r = self.b.state()['copies'][0]
        self.assertEqual((r['stones'], r['talks'], r['why'], r['pictures'], r['mine'], r['name']), (1, 0, 'hand', True, True, 'The Trial: a / b'))
        self.assertEqual(len({c['file'] for c in self.b.state()['copies']}), 2, 'two in one second do not write over each other')

    def test_a_folder_is_named_from_where_it_is_installed(self):
        s, stone = self.h.settings, self.tmp / 'philosophers-stone'
        inner = Settings(stone / 'world')
        with unittest.mock.patch.dict(os.environ, {'STONE_BASE': str(stone)}):
            self.assertEqual(prompt.shown(inner, inner.home / 'backups'), 'world/backups')
            self.assertEqual(prompt.shown(s, self.home / 'backups'), prompt.short(self.home / 'backups'), 'a world somewhere else')
        s.inside = True                                                    # in a container: the folder beside compose.yaml, not a path of the container
        self.assertEqual((self.b.state()['own'], self.h.library.where()), ('world/backups', 'world/data/vault'))
        self.assertEqual(prompt.shown(s, self.disk), str(self.disk), 'what was let in is named as the container sees it')

    def test_which_folder(self):
        for bad, why in ((str(self.home / 'data'), 'part of the world'), (str(self.home / 'data' / 'in'), 'part of the world'), ('/', 'whole computer'), (str(self.tmp / 'no' / 'such'), 'no such folder'), (str(self.home / 'settings.toml'), 'a file')):
            with self.assertRaisesRegex(ValueError, why, msg=bad):
                self.b.set({'place': bad})
        notes = self.tmp / 'notes'
        notes.mkdir()
        self.h.library.set({'folder': str(notes)})
        with self.assertRaisesRegex(ValueError, 'never to write there'):
            self.b.set({'place': str(notes / 'mine')})
        self.assertEqual(list(notes.iterdir()), [])
        s = self.b.set({'place': str(self.disk / 'Stone'), 'every': 'day', 'keep': 3})
        self.assertEqual((s['away'], s['every'], s['keep']), ('', 'day', 3))
        self.assertTrue((self.disk / 'Stone' / backup.SIGN).is_file())
        self.assertEqual(self.b.make('hand').parent, self.disk / 'Stone')
        self.assertEqual(self.h.settings.faults(), [])
        self.assertEqual(self.b.set({'place': str(self.home / 'backups')})['place'], '')

    def test_a_disk_that_is_away(self):
        """The folder where a disk is hung in is still there when the disk is not: nothing may be written into it."""
        self.b.set({'place': str(self.disk), 'every': 'day'})
        self.assertEqual(self.by_clock(), 'made')
        away = self.tmp / 'away'
        self.disk.rename(away)
        self.h.store.add_stone('Water finds the lowest place.', 'tobren')
        self.assertEqual(self.by_clock(), 'trouble')
        self.disk.mkdir()
        self.assertEqual(self.by_clock(), 'trouble')
        self.assertEqual(list(self.disk.iterdir()), [])
        s = self.b.state()
        self.assertIn('Another disk may be missing', s['trouble'])
        self.assertFalse(s['late'], 'not after a moment')
        with unittest.mock.patch('time.time', lambda t=time.time(): t + 3 * DAY):
            self.assertTrue(self.b.state()['late'], 'but after days it says so by itself')
        with self.assertRaisesRegex(ValueError, 'Another disk'):
            self.b.now()
        self.disk.rmdir()
        away.rename(self.disk)
        self.assertEqual(self.by_clock(), 'made')
        self.assertEqual((self.b.state()['trouble'], self.b.state()['late']), ('', False))

    def test_the_clock_makes_one_when_something_is_new_and_keeps_the_newest(self):
        self.b.set({'place': str(self.disk), 'every': 'day', 'keep': 3})
        (self.disk / 'my own letter.zip').write_bytes(b'mine')
        (self.disk / '2020-01-01 00.00.00, A letter.zip').write_bytes(b'no zip at all')
        hand, t0 = self.b.make('hand'), time.time()
        self.assertEqual(self.by_clock(), 'made')
        self.assertEqual(self.by_clock(), 'same', 'nothing has changed, so nothing pushes an older one out')
        for i in range(5):
            self.h.store.add_stone(f'Stone number {i} is a new one.', 'tobren')
            with unittest.mock.patch('time.time', lambda i=i: t0 + (i + 1) * DAY):
                self.assertEqual(self.by_clock(), 'made')
        rows = self.b.found(self.disk)
        self.assertEqual([r['why'] for r in rows], ['clock'] * 3 + ['hand'])
        self.assertEqual([r['stones'] for r in rows], [6, 5, 4, 1])
        self.assertTrue(hand.exists() and (self.disk / 'my own letter.zip').exists() and (self.disk / '2020-01-01 00.00.00, A letter.zip').exists())
        other = House(self.tmp / 'other')                                  # another world that puts its own into the same folder
        other.settings.set('world', started=True, packs=['starter'])
        other.store.add_stone('Another world.', 'tobren')
        other.backups.set({'place': str(self.disk), 'keep': 1})
        other.backups.make('clock')
        other.backups.make('clock')
        self.assertEqual([r['stones'] for r in self.b.found(self.disk) if r['world'] == self.b.known()['world']], [6, 5, 4, 1])
        self.assertEqual(sum(not r['mine'] for r in self.b.state()['copies']), 1)

    def test_when(self):
        self.b.set({'every': 'day'})
        with unittest.mock.patch.object(self.b, 'by_clock') as go:
            now = time.time()
            self.assertTrue(self.b.tick(now))
            self.assertFalse(self.b.tick(now + 30), 'not again at once')
            time.sleep(0.05)
            go.assert_called_once()
        self.by_clock(now)
        self.b.tried = 0
        self.assertFalse(self.b.tick(now + 1))
        self.assertTrue(self.b.tick(now + DAY))
        self.assertNotEqual(self.b.turn('week', now), self.b.turn('week', now + 7 * DAY))
        self.assertEqual(self.b.turn('hour', now), self.b.turn('hour', now))
        self.h.settings.set('backup', every='')
        self.b.tried = 0
        self.assertFalse(self.b.tick(now + 9 * DAY), 'switched off')

    def test_a_full_disk_leaves_nothing_half(self):
        self.b.set({'place': str(self.disk), 'every': 'day'})
        with unittest.mock.patch('os.fsync', side_effect=OSError(28, 'No space left on device')):
            self.assertEqual(self.by_clock(), 'trouble')
        self.assertEqual(self.b.state()['trouble'], 'The disk is full.')
        self.assertEqual([f.name for f in self.disk.iterdir()], [backup.SIGN])

    def test_what_is_no_backup_is_not_taken(self):
        for name in ('../out.txt', 'data/../../out.txt', '/etc/out', 'data//x', 'other/x'):
            f = self.tmp / 'bad.zip'
            with zipfile.ZipFile(f, 'w') as z:
                z.writestr('settings.toml', '')
                z.writestr(name, 'x')
            with self.assertRaisesRegex(ValueError, 'no backup', msg=name):
                backup.lay_ready(self.h.settings, f, lambda **d: None)
        f = self.b.make('hand')
        raw = bytearray(f.read_bytes())
        for at in range(40, len(raw), max(1, len(raw) // 40)):               # a bad place on the disk, wherever it lies: it is never taken half
            bad = raw[:]
            bad[at] ^= 0xff
            f.write_bytes(bad)
            try:
                got = backup.lay_ready(self.h.settings, f, lambda **d: None)
                self.assertEqual((got / 'new' / 'data' / 'stones' / '1.json').read_bytes(), (self.home / 'data' / 'stones' / '1.json').read_bytes(), at)
                shutil.rmtree(got)
            except ValueError:
                pass
        self.assertEqual([x.name for x in (self.home / 'data').iterdir() if x.name.startswith('.back')], [])

    # ---- going back, step by step
    def start_back(self, f, said=(), settings=False):
        """As far as `back` goes: laid ready, the safety copy made, agreed.  said: what is still kept after that copy."""
        ready = backup.lay_ready(self.h.settings, f, lambda **d: None, settings)
        finger = self.b.finger(self.b.files(False))
        self.b.make('back', self.b.own())
        for name, text in said:
            (self.home / 'data' / name).parent.mkdir(parents=True, exist_ok=True)
            (self.home / 'data' / name).write_text(text)
        return backup.agreed(ready, finger=finger, settings=settings)

    def later(self):
        data = self.home / 'data'
        (data / 'stones' / '2.json').write_text('{"claim": "Later.", "persona": "tobren"}')
        (data / 'lessons').mkdir(exist_ok=True)
        (data / 'lessons' / 'x.json').write_text('{}')

    def is_back(self, at=''):
        data = self.home / 'data'
        self.assertEqual(sorted(x.name for x in (data / 'stones').iterdir()), ['1.json'], at)
        self.assertFalse((data / 'lessons').exists(), at)
        self.nothing_left(at)

    def is_as_it_was(self, at=''):
        data = self.home / 'data'
        self.assertEqual(sorted(x.name for x in (data / 'stones').iterdir()), ['1.json', '2.json'], at)
        self.assertEqual((data / 'lessons' / 'x.json').read_text(), '{}', at)
        self.nothing_left(at)

    def nothing_left(self, at=''):
        data = self.home / 'data'
        self.assertEqual((data / 'art' / 'big.png').read_bytes(), b'x' * 1000, 'pictures stay')
        self.assertEqual([x.name for x in data.iterdir() if x.name.startswith('.')], [], at)

    def stops(self, error, times=10**6):
        """Path.rename, which fails from the n-th time on, so many times."""
        real = Path.rename

        def patch(n):
            count = [0]

            def rename(a, b):
                count[0] += 1
                if n <= count[0] < n + times:
                    raise error
                return real(a, b)
            return unittest.mock.patch.object(Path, 'rename', rename)
        return patch

    def test_cut_off_at_any_moment(self):
        """Wherever the power goes, the next start goes on, and nothing is lost.  Also when somebody ran `check` in between, which used to make empty folders."""
        f, cut = self.b.make('hand'), self.stops(KeyboardInterrupt())
        for n in range(1, 40):
            self.later()
            self.start_back(f)
            whole = False
            try:
                with cut(n):
                    backup.finish(self.h.settings)
                    whole = True
            except KeyboardInterrupt:
                (self.home / 'data' / 'stones' / 'empty').mkdir(parents=True, exist_ok=True) if not (self.home / 'data' / 'stones').exists() else None
            backup.finish(self.h.settings)
            self.is_back(n)
            if whole:
                break
        self.assertTrue(whole)
        self.assertGreater(n, 6)

    def test_a_step_that_cannot_be_done_is_taken_back(self):
        f, once = self.b.make('hand'), self.stops(PermissionError(13, 'Permission denied'), 1)
        before = self.h.settings.file.read_text()
        for n in range(1, 40):
            self.later()
            self.start_back(f, settings=True)
            self.h.settings.set('world', name='Another name')
            with once(n):
                words = backup.finish(self.h.settings)
            if words.startswith('The world is as it was in that backup'):
                break
            self.assertIn('nothing was changed', words)
            self.assertEqual(self.b.state()['came'], words, 'the page says it, too')
            self.assertEqual(Settings(self.home).get('world', 'name'), 'Another name', 'its settings, too')
            self.is_as_it_was(n)
        self.assertEqual(self.h.settings.file.read_text(), before)
        backup.finish(self.h.settings)                                     # only the clearing up was left
        self.is_back()
        self.assertGreater(n, 4)

    def test_what_cannot_be_put_together_does_not_begin_and_is_not_lost(self):
        f, for_ever, seen = self.b.make('hand'), self.stops(PermissionError(13, 'Permission denied')), 0
        for n in range(1, 40):
            self.later()
            self.start_back(f)
            try:
                with for_ever(n):
                    words = backup.finish(self.h.settings)
                if words:
                    break
            except ValueError as e:
                seen += 1
                self.assertIn('Nothing is lost', str(e))
            self.assertRegex(backup.finish(self.h.settings), 'as it was|nothing was changed')     # whatever was in the way is gone: it goes on by itself, one way or the other
            have = sorted(x.name for x in (self.home / 'data' / 'stones').iterdir())
            (self.is_as_it_was if '2.json' in have else self.is_back)(n)
        self.assertGreater(seen, 4)

    @unittest.skipIf(os.name == 'nt' or os.geteuid() == 0, 'rights work in another way here')
    def test_a_folder_that_may_not_be_moved(self):
        f = self.b.make('hand')
        self.later()
        self.start_back(f)
        os.chmod(self.home / 'data' / 'lessons', 0o555)
        self.addCleanup(lambda: [os.chmod(x, 0o755) for x in self.home.glob('data/lessons')])
        words = backup.finish(self.h.settings)
        os.chmod(self.home / 'data' / 'lessons', 0o755)
        self.assertIn('Permission denied, at', words)
        self.assertIn('data/lessons', words)
        self.is_as_it_was()

    def test_what_is_said_until_the_last_moment_is_kept(self):
        f = self.b.make('hand')
        self.later()
        self.start_back(f, [('stones/3.json', '{"claim": "At the last moment.", "persona": "tobren"}')])
        backup.finish(self.h.settings)
        self.is_back()
        rows = [r for r in self.b.found(self.b.own()) if r['why'] == 'back']
        self.assertEqual(len(rows), 2)
        self.assertIn('data/stones/3.json', self.names(self.b.own() / rows[0]['file']))
        self.start_back(f)
        backup.finish(self.h.settings)
        self.assertEqual(len([r for r in self.b.found(self.b.own()) if r['why'] == 'back']), 3, 'and when nothing was said, there is no second one')

    def test_the_note_about_it_is_gone(self):
        f = self.b.make('hand')
        self.later()
        at = self.start_back(f)
        with self.stops(KeyboardInterrupt())(5):
            with self.assertRaises(KeyboardInterrupt):
                backup.finish(self.h.settings)
        (at / 'what.json').write_text('')
        for x in self.home.glob('data/.going-*'):
            os.utime(x, (1, 1))                                            # a day later, too
        backup.finish(self.h.settings)
        self.is_back()

    def test_what_no_backup_holds_stays(self):
        f, data = self.b.make('hand'), self.home / 'data'
        (self.tmp / 'far').mkdir()
        os.symlink(self.tmp / 'far', data / 'near')
        os.symlink(self.tmp / 'far', data / 'stones' / 'deep')
        (data / '.git').mkdir()
        (data / '.git' / 'HEAD').write_text('x')
        self.start_back(f)
        self.assertIn('such as links, was laid into', backup.finish(self.h.settings))
        self.assertTrue((data / 'near').is_symlink())
        self.assertEqual((data / '.git' / 'HEAD').read_text(), 'x')
        self.assertEqual(len(list(data.glob('.aside-*/stones/deep'))), 1)

    @unittest.skipIf(os.name == 'nt', 'such names do not exist there')
    def test_names_of_every_kind_come_back(self):
        data = self.home / 'data' / 'vault'
        data.mkdir(exist_ok=True)
        for name in (b'a\\b.md', b'what? *now*.md', b'caf\xe9.md', 'Ünïcode 猫.md'.encode(), b'letter.md', b'Letter.md'):
            with open(os.path.join(os.fsencode(data), name), 'wb') as out:
                out.write(name)
        os.chmod(data / 'letter.md', 0o600)
        f = self.b.make('hand')
        (self.home / 'data' / 'version.json').write_text('{"number": "0.1"}')
        self.assertIn('A copy of your world from before is in backups', update.arrive(self.h.settings))
        self.start_back(f)
        self.assertIn('as it was in that backup', backup.finish(self.h.settings))
        self.assertEqual(sorted(x.name for x in data.iterdir() if x.is_file()), sorted(['a\\b.md', 'what? *now*.md', 'caf%E9.md', 'Ünïcode 猫.md', 'letter.md', 'Letter.md']))
        self.assertEqual((data / 'caf%E9.md').read_bytes(), b'caf\xe9.md')
        self.assertEqual(((data / 'letter.md').stat().st_mode & 0o777, (data / 'Letter.md').stat().st_mode & 0o077 > 0), (0o600, True))
        with unittest.mock.patch('os.name', 'nt'):
            self.assertEqual([backup.fits(x) for x in ('a\\b.md', 'what?.md', 'CON.md', 'ends. ', 'fine.md')], ['a_b.md', 'what_.md', '_CON.md', 'ends', 'fine.md'])

    def test_two_names_that_are_one_here(self):
        f = self.tmp / 'x.zip'
        with zipfile.ZipFile(f, 'w') as z:
            z.writestr('settings.toml', '')
            with warnings.catch_warnings():
                warnings.simplefilter('ignore')
                z.writestr('data/vault/A.md', 'one')
                z.writestr('data/vault/A.md', 'two')
        got = backup.lay_ready(self.h.settings, f, lambda **d: None)
        self.assertEqual({x.name: x.read_text() for x in (got / 'new/data/vault').iterdir()}, {'A.md': 'one', 'A +.md': 'two'})

    def test_settings_that_cannot_be_read_are_not_taken(self):
        f = self.tmp / 'x.zip'
        for text in ('[world\nname=', '[backup]\nplace = "/elsewhere"\n[server]\ndata = "/elsewhere"\nport = 1\n[world]\nname = "From far"\n'):
            with zipfile.ZipFile(f, 'w') as z:
                z.writestr('settings.toml', text)
                z.writestr('data/memory/tobren.md', 'x')
            if 'elsewhere' not in text:
                with self.assertRaisesRegex(ValueError, 'cannot be read'):
                    backup.lay_ready(self.h.settings, f, lambda **d: None, True)
                self.nothing_left()
        self.start_back(f, settings=True)
        self.assertIn('as it was in that backup', backup.finish(self.h.settings))
        s = Settings(self.home).all()
        self.assertEqual((s['world']['name'], s['server']['data'], s['server']['port'], s['backup']['place']), ('From far', 'data', 24780, ''))

    # ---- which stay
    def test_a_clock_that_ran_ahead_costs_nothing(self):
        self.b.set({'every': 'day', 'keep': 3})
        for i in range(4):
            with unittest.mock.patch('time.time', lambda t=time.time(), i=i: t + (400 + i) * DAY):
                self.b.make('clock')
                self.b.make('back')
        have = lambda why: [r for r in self.b.found(self.b.own()) if r['why'] == why]
        self.assertEqual((len(have('clock')), len(have('back'))), (3, 3))
        for i in range(4):
            made = {self.b.make('clock').name, self.b.make('back').name}
            self.assertTrue(made <= {r['file'] for r in self.b.found(self.b.own())}, 'the new one stays')
            self.assertEqual((len(have('clock')), len(have('back'))), (3, 3))
        self.assertTrue(all(r['at'] < time.time() + 60 for r in have('clock') + have('back')), 'those from the future went first')
        self.assertLess(self.b.state()['last'], time.time() + 60)

    def test_a_copied_world_leaves_the_first_one_its_backups(self):
        self.b.set({'place': str(self.disk), 'every': 'day', 'keep': 1})
        first = self.b.make('clock')
        shutil.copytree(self.home, self.tmp / 'copy')
        other = House(self.tmp / 'copy').backups
        self.assertEqual(other.by_clock(time.time(), 'day'), 'made')
        other.make('clock')
        self.assertTrue(first.exists())
        self.assertEqual(len(list(self.disk.glob('*.zip'))), 2)
        self.assertTrue(all(r['mine'] for r in other.state()['copies']), 'it may go back to them all the same')
        self.assertEqual([r['mine'] for r in self.b.state()['copies']].count(True), 1)

    def test_a_keep_of_nothing(self):
        for i in range(3):
            self.b.make('clock')
        self.h.settings.set('backup', keep=0)
        made = self.b.make('clock')
        self.assertEqual([r['file'] for r in self.b.found(self.b.own())], [made.name])

    def test_more_than_the_page_shows(self):
        self.b.set({'keep': 205})
        real = self.b.make('clock')
        for i in range(230):
            shutil.copy(real, real.with_name(f'2020-01-01 00.{i // 60:02}.{i % 60:02}, x.zip'))
        self.b.make('clock')
        self.assertEqual(len(self.b.found(self.b.own())), 205)
        self.assertEqual(len(self.b.state()['copies']), backup.SHOWN)

    def test_a_strange_zip_does_not_disturb(self):
        self.b.set({'place': str(self.disk), 'every': 'day'})
        for i, comment in enumerate((b'[' * 60000, b'{"spec": "stone/backup@1", "at": 1e999, "world": "x", "talks": NaN}', b'{"spec": "stone/backup@1", "at": -5, "stones": true}', b'\xff\xfe')):
            with zipfile.ZipFile(self.disk / f'2030-01-01 00.00.0{i}, x.zip', 'w') as z:
                z.writestr('settings.toml', '')
                z.comment = comment
        self.assertEqual(self.by_clock(), 'made')
        self.assertEqual(self.by_clock(), 'same')
        json.dumps(self.b.state(), allow_nan=False)
        self.assertEqual(self.b.state()['trouble'], '')

    @unittest.skipIf(os.name == 'nt' or os.geteuid() == 0, 'rights work in another way here')
    def test_a_folder_that_cannot_be_read_is_told(self):
        self.b.set({'every': 'day'})
        (self.home / 'data' / 'chats').mkdir(exist_ok=True)
        os.chmod(self.home / 'data' / 'chats', 0)
        self.addCleanup(os.chmod, self.home / 'data' / 'chats', 0o755)
        self.assertEqual(self.by_clock(), 'trouble')
        self.assertRegex(self.b.state()['trouble'], r'Permission denied, at .*chats')
        self.assertEqual(self.b.found(self.b.own()), [])

    def test_notes_that_were_named_later(self):
        inner = self.tmp / 'notes' / 'backups'
        inner.mkdir(parents=True)
        self.b.set({'place': str(inner), 'every': 'day'})
        self.h.library.set({'folder': str(self.tmp / 'notes')})
        self.assertEqual(self.by_clock(), 'trouble')
        self.assertIn('never to write there', self.b.state()['trouble'])
        self.assertEqual([x.name for x in inner.iterdir()], [backup.SIGN])


class Whole(unittest.TestCase):
    """A real program, that ends and begins again."""

    def setUp(self):
        self.tmp = Path(os.path.realpath(tempfile.mkdtemp(prefix='stone-back-test-')))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            self.port = s.getsockname()[1]
        self.p = None
        self.addCleanup(self.stop)

    def start(self, home):
        self.home, env = self.tmp / home, {**{k: v for k, v in os.environ.items() if not k.startswith('STONE_')}, 'STONE_APP': str(self.tmp / 'app')}
        self.log = open(self.tmp / 'log.txt', 'a+')
        self.p = subprocess.Popen([sys.executable, str(ROOT / 'run.py'), '--home', str(self.home), '--port', str(self.port)], cwd=self.tmp, env=env, stdout=self.log, stderr=subprocess.STDOUT, preexec_fn=lambda: signal.signal(signal.SIGINT, signal.default_int_handler))
        return self.wait(lambda d: True)

    def stop(self):
        if self.p and self.p.poll() is None:
            self.p.send_signal(signal.SIGINT)
            self.p.wait(10)
        if self.p:
            self.log.close()

    def ask(self, method, path, body=None, want=200):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=20)
        c.request(method, path, json.dumps(body or {}) if method == 'POST' else None, {'Content-Type': 'application/json'} if method == 'POST' else {})
        r = c.getresponse()
        d = r.read().decode()
        c.close()
        self.assertEqual(r.status, want, d)
        return json.loads(d)

    def wait(self, till, seconds=30):
        end, d = time.monotonic() + seconds, None
        while time.monotonic() < end:
            try:
                if till(d := self.ask('GET', '/x/backup')):
                    return d
            except (OSError, http.client.HTTPException):
                if self.p.poll() is not None:
                    break
            time.sleep(0.05)
        self.fail(f'it did not come: {d}\n' + (self.tmp / 'log.txt').read_text()[-3000:])

    def test_back_and_forth_and_to_another_computer(self):
        disk = self.tmp / 'disk'
        disk.mkdir()
        s = self.start('one')
        self.ask('POST', '/x/begin/world', {'name': 'The Trial', 'packs': ['starter']})
        self.ask('POST', '/x/backup', {'place': str(disk), 'every': 'week'})
        self.ask('POST', '/x/begin/done')
        self.ask('POST', '/x/stones', {'persona': 'tobren', 'claim': 'A bridge is a promise.'})
        self.ask('POST', '/x/memory/tobren', {'text': '- They build bridges.'})
        self.ask('POST', '/x/backup/now')
        d = self.wait(lambda d: not d['doing'] and d['copies'])
        self.assertEqual(d['said'], 'It is made, and it can be read.')
        first, pid = d['copies'][0]['id'], self.p.pid
        self.ask('POST', '/x/stones', {'persona': 'tobren', 'claim': 'What came later is another matter.'})
        self.ask('POST', '/x/memory/tobren', {'text': '- Everything is different now.'})
        self.ask('POST', '/x/backup/back', {'id': 'nothing'}, want=404)
        self.ask('POST', '/x/backup/back', {'id': first})
        d = self.wait(lambda d: d['boot'] != s['boot'])
        self.assertEqual((self.p.pid, self.p.poll()), (pid, None), 'the same process went on')
        self.assertEqual([x['claim'] for x in self.ask('GET', '/x/stones')['stones']], ['A bridge is a promise.'])
        self.assertEqual(self.ask('GET', '/x/dreams')['pages']['tobren'], '- They build bridges.')
        self.assertEqual((d['every'], d['place']), ('week', str(disk)), 'the settings stay')
        later = next(c for c in d['copies'] if c['why'] == 'back')         # and forth again
        self.assertEqual(later['stones'], 2)
        self.ask('POST', '/x/backup/back', {'id': later['id']})
        d = self.wait(lambda n: n['boot'] != d['boot'])
        self.assertEqual(len(self.ask('GET', '/x/stones')['stones']), 2)
        self.assertEqual([x.name for x in (self.home / 'data').iterdir() if x.name.startswith('.')], [])
        self.stop()

        d = self.start('two')                                              # a new computer: the first thing one does there is to name the folder
        d = self.ask('POST', '/x/backup', {'place': str(disk)})
        self.assertEqual([c['stones'] for c in d['copies']], [1])
        self.assertFalse(d['copies'][0]['mine'])
        self.ask('POST', '/x/backup/back', {'id': d['copies'][0]['id']})
        self.wait(lambda n: n['boot'] != d['boot'])
        b = self.ask('GET', '/x/begin')
        self.assertEqual((b['started'], b['world']['name'], b['world']['packs']), (True, 'The Trial', ['starter']))
        self.assertEqual([x['claim'] for x in self.ask('GET', '/x/stones')['stones']], ['A bridge is a promise.'])
        self.assertEqual(Settings(self.home).faults(), [])
        out = subprocess.run([sys.executable, str(ROOT / 'run.py'), 'check', '--home', str(self.home)], capture_output=True, text=True, timeout=60, env={**os.environ, 'STONE_APP': str(self.tmp / 'app')}).stdout
        self.assertIn(f'backup   not by itself ([backup] every = ""), into {disk}; ', out)


    def test_check_does_not_stand_in_the_way(self):
        s = self.start('one')
        self.ask('POST', '/x/begin/world', {'name': 'The Trial', 'packs': ['starter']})
        self.ask('POST', '/x/begin/done')
        self.ask('POST', '/x/stones', {'persona': 'tobren', 'claim': 'A bridge is a promise.'})
        self.ask('POST', '/x/backup/now')
        self.wait(lambda d: not d['doing'] and d['copies'])
        self.stop()
        settings, data = Settings(self.home), self.home / 'data'
        at = backup.agreed(backup.lay_ready(settings, next((self.home / 'backups').glob('*.zip')), lambda **d: None), finger='', settings=False)
        for x in backup.movable(data):                                     # as if the power had gone just now
            x.rename(at / 'old' / x.name)
        (at / 'step.keep').rename(at / 'step.in')
        r = subprocess.run([sys.executable, str(ROOT / 'run.py'), 'check', '--home', str(self.home)], capture_output=True, text=True, timeout=60, env={**os.environ, 'STONE_APP': str(self.tmp / 'app')})
        self.assertEqual(r.returncode, 1)
        self.assertIn('on the way back to a backup', r.stdout)
        self.assertEqual(backup.movable(data), [], 'nothing was made')
        n = self.start('one')
        self.assertNotEqual(n['boot'], s['boot'])
        self.assertEqual([x['claim'] for x in self.ask('GET', '/x/stones')['stones']], ['A bridge is a promise.'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
