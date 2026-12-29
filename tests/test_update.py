#!/usr/bin/env python3
"""Updates, without GitHub and without a browser:   python3 tests/test_update.py        (under half a minute)

A whole older version runs as a program of its own, fetches a newer one from a stand-in, becomes it, and goes back.  The figures are left out: nothing here needs them."""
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
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
from server import update  # noqa: E402
from server.settings import Settings  # noqa: E402
from standin_github import Hub  # noqa: E402

BEGIN = "import sys; sys.path[0] = {root!r}; from server import realms; realms.API = realms.RAW = {url!r}; import run; sys.exit(run.main())"


def software(to: Path, number: str, **files) -> Path:
    mine = {'data', 'secrets', 'world', 'app', 'backups', '.git', 'settings.toml', 'docs', 'tests'}
    shutil.copytree(ROOT, to, ignore=lambda d, names: [n for n in names if Path(d) == ROOT and n in mine or n == '__pycache__' or n.endswith('.glb')])
    (to / 'CHANGES.md').write_text(f'# What is new\n\n## {number}, 2030-01-01\n\n- This is {number},\n  in two lines.\n\n## 0.9, 1 January 2029\n\n- Older.\n')
    for k, v in files.items():
        f = to / k.replace('__', '/').replace('_dot_', '.')
        f.write_text(v if isinstance(v, str) else v(f.read_text()))
    return to


class Words(unittest.TestCase):
    def test_the_page_of_changes_can_be_read(self):
        c = update.changes((ROOT / 'CHANGES.md').read_text('utf-8'))
        self.assertGreaterEqual(len(c), 4)
        self.assertEqual([x['number'] for x in c], sorted((x['number'] for x in c), key=update.order, reverse=True))
        self.assertTrue(all(x['date'] and x['words'] for x in c))

    def test_numbers(self):
        self.assertGreater(update.order('1.10'), update.order('1.9'))
        self.assertGreater(update.order('1.3.1'), update.order('1.3'))
        self.assertEqual(update.order('1.3'), update.order('1.3.0'))


class Whole(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.made = Path(tempfile.mkdtemp(prefix='stone-versions-'))
        cls.new = software(cls.made / 'new', '1.4', web__index_dot_html=lambda t: t.replace('<head>', '<head><!-- the newer page -->'))
        cls.addClassCleanup(shutil.rmtree, cls.made, True)

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix='stone-update-test-'))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.old = software(self.tmp / 'stone', '1.3')
        self.hub = Hub({update.SOURCE: self.new}).start()
        self.addCleanup(self.hub.server_close)
        self.addCleanup(self.hub.shutdown)
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            self.port = s.getsockname()[1]
        self.p, self.world = None, self.old / 'world'
        self.addCleanup(self.stop)

    def start(self, plain=False):
        env = {k: v for k, v in os.environ.items() if not k.startswith('STONE_')}
        begin = [str(self.old / 'run.py')] if plain else ['-c', BEGIN.format(root=str(self.old), url=self.hub.url)]
        self.log = open(self.tmp / 'log.txt', 'a+')
        self.p = subprocess.Popen([sys.executable, *begin, '--port', str(self.port)], cwd=self.tmp, env=env, stdout=self.log, stderr=subprocess.STDOUT, preexec_fn=lambda: signal.signal(signal.SIGINT, signal.default_int_handler))
        return self.wait(lambda d: True)

    def stop(self):
        if self.p and self.p.poll() is None:
            self.p.send_signal(signal.SIGINT)
            try:
                self.p.wait(10)
            except subprocess.TimeoutExpired:
                self.p.kill()
                self.p.wait()
        if self.p:
            self.log.close()

    def ask(self, method, path, body=None, want=200):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=20)
        c.request(method, path, json.dumps(body or {}) if method == 'POST' else None, {'Content-Type': 'application/json'} if method == 'POST' else {})
        r = c.getresponse()
        d = r.read().decode()
        c.close()
        self.assertEqual(r.status, want, d)
        return json.loads(d) if d[:1] in '{[' else d

    def wait(self, till, seconds=40):
        end, d = time.monotonic() + seconds, None
        while time.monotonic() < end:
            try:
                d = self.ask('GET', '/x/updates')
                if till(d):
                    return d
            except (OSError, http.client.HTTPException):
                if self.p.poll() is not None:
                    break
            time.sleep(0.1)
        self.fail(f'it did not come: {d}\n' + (self.tmp / 'log.txt').read_text()[-3000:])

    def fill(self):
        self.ask('POST', '/x/begin/world', {'name': 'The Trial', 'packs': ['starter']})
        self.ask('POST', '/x/stones', {'persona': 'tobren', 'claim': 'A bridge is a promise.'})
        (self.world / 'data' / 'art').mkdir()
        (self.world / 'data' / 'art' / 'big.png').write_bytes(b'x' * 1000)
        (self.world / 'secrets').mkdir(exist_ok=True)
        (self.world / 'secrets' / 'ai.key').write_text('an-invented-key')

    def everything(self):
        return {str(f.relative_to(self.world)): f.read_bytes() for f in self.world.rglob('*') if f.is_file() and 'backups' not in f.parts and f.name != 'version.json' and 'vault' not in f.parts and 'library' not in f.parts}

    def test_look_take_keep_and_go_back(self):
        self.assertEqual(self.start()['number'], '1.3')
        self.assertEqual(self.hub.asked, [], 'nobody is asked before the person presses the button')
        self.fill()
        before, pid = self.everything(), self.p.pid
        d = self.ask('POST', '/x/updates/look')
        n = d['newer']
        self.assertEqual((n['number'], n['date'], [c['words'] for c in n['changes']]), ('1.4', '2030-01-01', [['This is 1.4, in two lines.']]))
        self.assertLess(n['bytes'], 60_000, 'only what has changed is fetched')
        self.ask('POST', '/x/updates/take', {'commit': 'f' * 40}, want=400)
        self.ask('POST', '/x/updates/take', {'commit': n['commit']})
        d = self.wait(lambda d: d['number'] == '1.4')
        self.assertEqual((d['fetched'], d['back']['number'], d['newer']), (True, '1.3', None))
        self.assertEqual(self.p.pid, pid)
        self.assertIsNone(self.p.poll(), 'it is still the same process')
        self.assertIn('<!-- the newer page -->', self.ask('GET', '/'))
        self.assertEqual([s['claim'] for s in self.ask('GET', '/x/stones')['stones']], ['A bridge is a promise.'])
        self.assertEqual(self.everything(), before, 'nothing in the world has changed')
        self.assertNotIn('newer page', (self.old / 'web/index.html').read_text(), 'what came along stays as it was')
        self.assertEqual(sum('web' in p or 'server' in p for p in self.hub.asked), 1, self.hub.asked)

        self.assertEqual(len(d['copies']), 1)
        with zipfile.ZipFile(self.world / 'backups' / d['copies'][0]['name']) as z:
            names = z.namelist()
        self.assertIn('settings.toml', names)
        self.assertTrue(any(x.startswith('data/stones') for x in names), names)
        self.assertFalse([x for x in names if 'art' in x.split('/') or 'secret' in x or 'key' in x], 'no pictures and no keys')
        self.assertEqual((self.world / 'backups').stat().st_mode & 0o77, 0)

        self.wait(lambda d: json.loads((self.old / 'app/now.json').read_text())['state'] == 'good')
        self.stop()                                                      # and at the next start it is the newer one at once
        self.assertEqual(self.start(plain=True)['number'], '1.4')
        r = subprocess.run([sys.executable, str(self.old / 'run.py'), 'check'], capture_output=True, text=True, timeout=30)
        self.assertIn('version  1.4, fetched', r.stdout)
        self.assertIn('The Trial', r.stdout)
        self.ask('POST', '/x/updates/back')
        d = self.wait(lambda d: d['number'] == '1.3')
        self.assertFalse(d['fetched'])
        self.assertEqual(self.everything(), before)
        self.assertEqual(self.ask('GET', '/x/begin')['world']['name'], 'The Trial')

    def test_one_that_does_not_come_up_is_not_taken(self):
        self.hub.repos[update.SOURCE] = software(self.tmp / 'broken', '1.5', server__app_dot_py='raise SystemExit("no")\n')
        self.start()
        n = self.ask('POST', '/x/updates/look')['newer']
        self.ask('POST', '/x/updates/take', {'commit': n['commit']})
        d = self.wait(lambda d: not d['doing'])
        self.assertEqual(d['number'], '1.3')
        self.assertIn('did not come up', d['said'])
        self.assertIn('nothing has changed', d['said'])

    def test_one_that_falls_later_gives_way_to_the_one_before(self):
        # it comes up in the empty world of the trial, and not in this one
        self.hub.repos[update.SOURCE] = software(self.tmp / 'later', '1.5', run_dot_py=lambda t: t.replace('        s = serve(o.home, o.port)\n', "        if (o.home / 'data').exists():\n            sys.exit('it falls')\n        s = serve(o.home, o.port)\n"))
        self.start()
        self.fill()
        n = self.ask('POST', '/x/updates/look')['newer']
        self.ask('POST', '/x/updates/take', {'commit': n['commit']})
        self.p.wait(40)
        self.log.close()
        d = self.start(plain=True)
        self.assertEqual((d['number'], d['failed']), ('1.3', '1.5'))
        self.assertEqual([s['claim'] for s in self.ask('GET', '/x/stones')['stones']], ['A bridge is a promise.'])

    def test_damaged_or_strange_files_are_refused(self):
        self.start()
        self.hub.spoil = 'index.html'
        n = self.ask('POST', '/x/updates/look')['newer']
        self.ask('POST', '/x/updates/take', {'commit': n['commit']})
        d = self.wait(lambda d: not d['doing'])
        self.assertIn('arrived damaged', d['said'])
        self.assertEqual([x.name for x in (self.old / 'app').iterdir()], [], 'nothing half fetched stays')
        self.hub.spoil = ''
        for row in ({'path': '../../evil.py', 'mode': '100644'}, {'path': 'link', 'mode': '120000'}, {'path': '.git/hooks/x', 'mode': '100755'}, {'path': 'RUN.PY', 'mode': '100644'}, {'path': 'huge', 'mode': '100644', 'size': 10 ** 9}):
            self.hub.extra = [{'type': 'blob', 'size': 1, 'sha': 'a' * 40, **row}]
            self.assertIn('does not look right', self.ask('POST', '/x/updates/look', want=400)['error'], row)

    def test_the_newest_is_said_to_be_the_newest(self):
        self.hub.repos[update.SOURCE] = self.old
        self.start()
        self.assertIsNone(self.ask('POST', '/x/updates/look')['newer'])
        self.hub.shutdown()
        self.hub.server_close()
        self.assertIn('could not be reached', self.ask('POST', '/x/updates/look', want=400)['error'])

    def test_who_began_before_keeps_their_place(self):
        """Until 1.2 a world without Docker lay among the files of the project."""
        shutil.copyfile(ROOT / 'settings.example.toml', self.old / 'settings.toml')
        (self.old / 'data').mkdir()
        self.world = self.old
        d = self.start()
        self.assertFalse((self.old / 'world').exists())
        self.assertEqual(len(d['copies']), 1, 'which version it had is not known, so a copy is kept')


class Arrives(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-arrive-test-'))
        self.addCleanup(shutil.rmtree, self.home, True)
        self.s = Settings(self.home)
        (self.home / 'data' / 'stones').mkdir(parents=True)
        (self.home / 'data' / 'stones' / '1.json').write_text('{}')
        (self.home / 'data' / 'version.json').write_text('{"number": "0.1"}')

    def test_nothing_about_the_copy_keeps_the_world_from_beginning(self):
        for error in (UnicodeEncodeError('utf-8', 'x', 0, 1, 'surrogates not allowed'), OSError(28, 'No space left on device'), RuntimeError('x')):
            (self.home / 'data' / 'version.json').write_text('{"number": "0.1"}')
            with unittest.mock.patch.object(update, 'keep_copy', side_effect=error):
                self.assertIn('could not be kept', update.arrive(self.s))
        (self.home / 'data' / 'version.json').write_text('{"number": "0.1"}')
        with unittest.mock.patch.object(Path, 'write_text', side_effect=OSError(28, 'No space left on device')):
            self.assertIn('A copy of your world from before', update.arrive(self.s))

    @unittest.skipIf(os.name == 'nt', 'such names do not exist there')
    def test_a_name_that_is_no_text(self):
        with open(os.path.join(os.fsencode(self.home), b'data', b'caf\xe9.md'), 'wb') as f:
            f.write(b'x')
        self.assertIn('A copy of your world from before', update.arrive(self.s))
        with zipfile.ZipFile(next((self.home / 'backups').glob('*.zip'))) as z:
            self.assertEqual(sorted(z.namelist()), ['data/caf%E9.md', 'data/stones/1.json', 'data/version.json', 'settings.toml'])

    def test_a_clock_that_ran_ahead(self):
        (self.home / 'backups').mkdir()
        for i in range(4):
            (self.home / 'backups' / f'2099-01-0{i + 1} 00.00.00, before 9.{i}.zip').write_bytes(b'x')
        name = update.keep_copy(self.s, '1.5')
        self.assertTrue((self.home / 'backups' / name).exists())
        self.assertEqual(len(list((self.home / 'backups').iterdir())), 3)


if __name__ == '__main__':
    unittest.main(verbosity=1)
