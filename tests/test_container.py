#!/usr/bin/env python3
"""The container, really built and started:   python3 tests/test_container.py        (needs Docker with compose; under a minute)

It uses a port, a name and a folder of its own; your world is not touched.  Left behind is only the image `philosophers-stone`."""
from __future__ import annotations

import http.client
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import invented_vault  # noqa: E402
import standin_model  # noqa: E402
from server import update  # noqa: E402
from standin_github import Hub  # noqa: E402
from test_update import software  # noqa: E402


def docker(*a, **k):
    return subprocess.run(['docker', *map(str, a)], capture_output=True, text=True, timeout=120, **k)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


@unittest.skipUnless(shutil.which('docker') and docker('compose', 'version').returncode == 0, 'there is no Docker with compose here')
class Container(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix='stone-container-'))
        cls.home, cls.port, cls.name = cls.tmp / 'world', free_port(), f'stone-test-{os.getpid()}'
        cls.notes = invented_vault.make(cls.tmp / 'notes', 5)   # as docs/LIBRARY.md says: somebody's own notes, only to be read
        (cls.tmp / 'test.yaml').write_text(f'services:\n  embeddings:\n    profiles: [model-test]\n  world:\n    volumes: ["{cls.home}:/world", "{cls.tmp}/app:/app", "{cls.notes}:/notes:ro", "{cls.tmp}/disk:/backups"]\n    restart: "no"\n')
        (cls.tmp / 'disk').mkdir()                              # as docs/BACKUP.md says: another disk for the backups
        cls.env = {**os.environ, 'STONE_PORT': str(cls.port), 'STONE_SEMANTIC': '0'}
        cls.good('build')
        cls.good('up', '-d', '--wait')                          # waits for the health check: it is part of the test

    @classmethod
    def tearDownClass(cls):
        cls.compose('down', '--timeout', '5')
        shutil.rmtree(cls.tmp, ignore_errors=True)

    @classmethod
    def compose(cls, *a):
        return docker('compose', '-p', cls.name, '-f', ROOT / 'compose.yaml', '-f', cls.tmp / 'test.yaml', *a, env=cls.env)

    @classmethod
    def good(cls, *a):
        r = cls.compose(*a)
        if r.returncode:
            raise AssertionError(f'docker compose {" ".join(a)}: {r.stdout[-600:]} {r.stderr[-1200:]}')
        return r.stdout

    def ask(self, method, path, body=None, **head):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=20)
        c.request(method, path, json.dumps(body) if body is not None else None, {**({'Content-Type': 'application/json'} if method == 'POST' else {}), **head})
        r = c.getresponse()
        data = r.read().decode()
        c.close()
        return r.status, data

    def begin(self, what, body):
        code, d = self.ask('POST', '/x/begin/' + what, body)
        self.assertEqual(code, 200, d)
        return json.loads(d)

    def test_1_the_world_answers_here_and_nowhere_else(self):
        self.assertEqual(self.ask('GET', '/')[0], 200)
        self.assertEqual(self.ask('GET', '/api/personas', Host='evil.example')[0], 403)
        self.assertEqual(self.good('port', 'world', str(self.port)).strip(), f'127.0.0.1:{self.port}')

    def test_2_it_has_no_rights_and_writes_only_into_its_folder(self):
        st = self.good('exec', '-T', 'world', 'cat', '/proc/1/status')
        uid = self.home.stat().st_uid
        self.assertRegex(st, rf'Uid:\s+{uid}\s')
        self.assertRegex(st, r'CapEff:\s+0+\n')
        self.assertNotEqual(self.compose('exec', '-T', 'world', 'touch', '/stone/x').returncode, 0)
        self.assertEqual((self.home / 'settings.toml').stat().st_uid, uid)

    def test_3_nothing_private_comes_into_the_image(self):
        got = docker('run', '--rm', '--entrypoint', 'ls', 'philosophers-stone', '-A', '/stone').stdout.split()
        self.assertEqual(sorted(got), ['CHANGES.md', 'LICENSE', 'NOTICE', 'THIRD-PARTY.md', 'docker', 'packs', 'realms', 'run.py', 'server', 'settings.example.toml', 'web'])

    def test_4_a_talk_with_a_model_on_this_computer_survives_a_new_container(self):
        gate = docker('network', 'inspect', 'bridge', '-f', '{{(index .IPAM.Config 0).Gateway}}').stdout.strip()
        host = gate if sys.platform.startswith('linux') and re.fullmatch(r'[\d.]+', gate) else '127.0.0.1'
        model = standin_model.start(host=host)
        self.addCleanup(model.server_close)
        self.addCleanup(model.shutdown)
        s = self.begin('ai', {'base_url': f'http://127.0.0.1:{model.server_address[1]}/v1'})
        self.assertTrue(s['check']['ok'], s['check'])
        self.begin('world', {'name': 'The Trial', 'packs': ['starter']})
        self.begin('done', {})
        sid = json.loads(self.ask('POST', '/api/chat/tobren/new', {})[1])['session_id']
        code, said = self.ask('POST', '/api/chat/tobren/send', {'session_id': sid, 'text': 'What is a stone?'})
        self.assertEqual(code, 200, said)
        self.assertIn('event: ', said)
        t = time.monotonic()
        self.good('down')
        self.assertLess(time.monotonic() - t, 8, 'it did not go to sleep when it was asked to')
        self.good('up', '-d', '--wait')
        self.assertIn('The Trial', self.ask('GET', '/')[1])
        self.assertTrue(any('What is a stone?' in f.read_text('utf-8') for f in (self.home / 'data').rglob('*.json*')), 'the talk is not in the folder')

    def test_5_a_model_that_cannot_be_reached_is_explained(self):
        c = self.begin('ai', {'base_url': 'http://localhost:9/v1'})['check']
        self.assertEqual(c['why'], 'unreachable')
        self.assertIn('docs/DOCKER.md', c['words'])

    def test_5b_an_agent_comes_in_and_the_clock_is_theirs(self):
        code, d = self.ask('POST', '/mcp', {'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-11-25', 'capabilities': {}, 'clientInfo': {'name': 'x', 'version': '1'}}})
        self.assertEqual((code, json.loads(d)['result']['protocolVersion']), (200, '2025-11-25'))
        call = json.dumps({'jsonrpc': '2.0', 'id': 7, 'method': 'tools/call', 'params': {'name': 'look_around', 'arguments': {}}}) + '\n'
        r = docker('compose', '-p', self.name, '-f', ROOT / 'compose.yaml', '-f', self.tmp / 'test.yaml', 'exec', '-T', 'world', 'python3', 'docker/start.py', 'mcp', env=self.env, input=call)
        self.assertIn('Tobren Ashlight', json.loads(r.stdout)['result']['content'][0]['text'], r.stderr)
        r = docker('run', '--rm', '-e', 'TZ=Asia/Tokyo', '--entrypoint', 'python3', 'philosophers-stone', '-c', 'import time; print(time.strftime("%z"))')
        self.assertEqual(r.stdout.strip(), '+0900')

    def test_5c_their_own_notes_become_books(self):
        v = json.loads(self.ask('GET', '/x/library/vault')[1])
        self.assertEqual((v['path'], json.loads(self.ask('GET', '/x/backup')[1])['own']), ('world/data/vault', 'world/backups'), 'as it lies beside compose.yaml')
        self.assertEqual((v['own'], v['there'], v['inside'], (self.home / 'data/vault').is_dir()), (True, True, True, True))
        code, d = self.ask('POST', '/x/library/vault', {'folder': '/nowhere'})
        self.assertEqual(code, 400)
        self.assertIn('docs/LIBRARY.md', d)
        self.assertGreater(json.loads(self.ask('POST', '/x/library/vault', {'folder': '/notes'})[1])['notes'], 10)
        self.assertIn('The garden, in one page', self.ask('GET', '/x/library')[1])
        self.assertNotEqual(self.compose('exec', '-T', 'world', 'touch', '/notes/x').returncode, 0)

    def test_5d_a_backup_goes_outside_and_the_world_goes_back_to_it(self):
        look = lambda: json.loads(self.ask('GET', '/x/backup')[1])

        def until(ok):
            end = time.time() + 30
            while time.time() < end:
                try:
                    if ok(d := look()):
                        return d
                except (OSError, ValueError, http.client.HTTPException):
                    pass                                         # it begins again just now
                time.sleep(0.2)
            self.fail(f'it did not come: {look()}')
        self.assertEqual([o['path'] for o in look()['offers']], ['/backups'])
        d = json.loads(self.ask('POST', '/x/backup', {'place': '/backups'})[1])
        self.assertEqual((d['place'], d['trouble']), ('/backups', ''))
        self.ask('POST', '/x/memory/tobren', {'text': 'From before.'})
        self.ask('POST', '/x/backup/now', {})
        d = until(lambda d: d['copies'] and not d['doing'])
        self.assertTrue((self.tmp / 'disk' / d['copies'][0]['file']).is_file())
        self.assertEqual((self.tmp / 'disk' / d['copies'][0]['file']).stat().st_uid, self.home.stat().st_uid)
        self.ask('POST', '/x/memory/tobren', {'text': 'From afterwards.'})
        self.ask('POST', '/x/backup/back', {'id': d['copies'][0]['id']})
        until(lambda n: n['boot'] != d['boot'])
        self.assertEqual((self.home / 'data' / 'memory' / 'tobren.md').read_text('utf-8').strip(), 'From before.')
        self.assertIn('back', [c['why'] for c in look()['copies']])

    def test_7_it_fetches_a_newer_version_and_becomes_it(self):
        gate = docker('network', 'inspect', 'bridge', '-f', '{{(index .IPAM.Config 0).Gateway}}').stdout.strip()
        if not sys.platform.startswith('linux') or not re.fullmatch(r'[\d.]+', gate):
            self.skipTest('the stand-in for GitHub cannot be reached from the container here')
        hub = Hub({update.SOURCE: software(self.tmp / 'newer', '9.4')}, host=gate).start()
        self.addCleanup(hub.server_close)
        self.addCleanup(hub.shutdown)
        begin = ("import os, sys; sys.path[:0] = ['/stone', '/stone/docker']; import start; start.become_owner(); os.environ['STONE_APP'] = '/app'; sys.argv = ['run.py', 'run', '--home', '/world', '--port', '%d']; "
                 "from server import realms; realms.API = realms.RAW = '%s'; import run; sys.exit(run.main())") % (self.port, hub.url)
        (self.tmp / 'begin.yaml').write_text(json.dumps({'services': {'world': {'entrypoint': ['python3', '-c', begin], 'command': []}}}))
        with_it = lambda *a: docker('compose', '-p', self.name, '-f', ROOT / 'compose.yaml', '-f', self.tmp / 'test.yaml', '-f', self.tmp / 'begin.yaml', *a, env=self.env)
        before = (self.home / 'settings.toml').read_bytes()
        r = with_it('up', '-d', '--wait')
        self.assertEqual(r.returncode, 0, r.stderr[-800:])
        d = json.loads(self.ask('GET', '/x/updates')[1])
        self.assertEqual((d['can'], d['inside'], d['fetched']), (True, True, False), d)
        n = json.loads(self.ask('POST', '/x/updates/look', {})[1])['newer']
        self.assertEqual(self.ask('POST', '/x/updates/take', {'commit': n['commit']})[0], 200)
        for _ in range(150):
            try:
                d = json.loads(self.ask('GET', '/x/updates')[1])
            except (OSError, http.client.HTTPException, ValueError):
                d = {}
            if d.get('number') == '9.4' or d.get('said'):
                break
            time.sleep(0.2)
        self.assertEqual((d.get('number'), d.get('fetched')), ('9.4', True), d)
        self.good('up', '-d', '--wait')                                  # the usual start: a new container goes on with it
        self.assertEqual(json.loads(self.ask('GET', '/x/updates')[1])['number'], '9.4')
        self.assertEqual((self.home / 'settings.toml').read_bytes(), before)
        self.assertEqual((self.tmp / 'app').stat().st_uid, self.home.stat().st_uid)

    def test_6_a_folder_of_somebody_else_stays_theirs(self):
        r = docker('run', '--rm', '--tmpfs', '/world:uid=1234,gid=1235', '--entrypoint', 'sh', 'philosophers-stone', '-c',
                   'python3 /stone/docker/start.py check; stat -c "%u:%g" /world/settings.toml')
        self.assertIn('1234:1235', r.stdout, r.stderr)


@unittest.skipUnless(shutil.which('docker') and shutil.which('git') and shutil.which('bash') and docker('compose', 'version').returncode == 0, 'Docker, git and bash are needed for this')
class QuickStart(unittest.TestCase):
    """The blocks of the README, copied out of it word for word and run in an empty folder.  Only the address of the project leads to the files here instead of GitHub,
    and the figures are left out."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix='stone-start-'))
        cls.blocks = re.findall(r'```bash\n(.*?)```', (ROOT / 'README.md').read_text('utf-8').split('## Quick start')[1].split('\n## ')[0], re.S)
        origin = cls.tmp / 'origin'
        mine = {'data', 'secrets', 'world', '.git', 'settings.toml'}                                  # a person's own things stay out of it
        shutil.copytree(ROOT, origin, ignore=lambda d, names: [n for n in names if Path(d) == ROOT and n in mine or n == '__pycache__' or n.endswith('.glb')])       # the figures are 170 MB, and nothing here needs them
        for a in (('init', '-q'), ('add', '-A'), ('-c', 'user.name=t', '-c', 'user.email=t@localhost', 'commit', '-q', '-m', 'x')):
            subprocess.run(['git', *a], cwd=origin, check=True, capture_output=True)
        cls.env = {**os.environ, 'GIT_CONFIG_COUNT': '1', 'GIT_CONFIG_KEY_0': f'url.{origin.as_uri()}.insteadOf', 'GIT_CONFIG_VALUE_0': 'https://github.com/AEON-7/philosophers-stone'}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def answers(self, port, tries=60):
        for _ in range(tries):
            try:
                c = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
                c.request('GET', '/x/begin')
                r = c.getresponse()
                d = json.loads(r.read())
                c.close()
                return r.status, d['started']
            except (OSError, http.client.HTTPException, ValueError):
                time.sleep(0.5)
        return None

    def test_with_docker(self):
        here, port = self.tmp / 'docker', free_port()
        here.mkdir()
        env = {**self.env, 'STONE_PORT': str(port), 'COMPOSE_PROJECT_NAME': f'stone-start-{os.getpid()}', 'STONE_SEMANTIC': '0'}
        try:
            r = subprocess.run(['bash', '-c', self.blocks[0]], cwd=here, env=env, capture_output=True, text=True, timeout=600)
            self.assertEqual(r.returncode, 0, r.stderr[-1500:])
            self.assertEqual(self.answers(port), (200, False))
            self.assertTrue((here / 'philosophers-stone/world/settings.toml').is_file())
        finally:
            if (here / 'philosophers-stone').is_dir():
                docker('compose', 'down', '--volumes', '--timeout', '3', cwd=here / 'philosophers-stone', env=env)

    def test_without_docker(self):
        here, port = self.tmp / 'python', free_port()
        here.mkdir()
        self.assertTrue(self.blocks[1].endswith('python3 run.py\n'))
        p = subprocess.Popen(['bash', '-c', self.blocks[1].strip().replace('python3 run.py', f'exec {sys.executable} run.py --port {port}')], cwd=here, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        try:
            self.assertEqual(self.answers(port), (200, False))
        finally:
            p.terminate()
            p.communicate(timeout=20)

    def test_the_one_for_a_fresh_ubuntu_is_the_first_one_and_what_it_needs(self):
        lines = [x.removesuffix(' &&').removeprefix('sudo ') for x in self.blocks[2].strip().split('\n')]
        self.assertEqual(lines[1:], self.blocks[0].strip().split('\n'))
        self.assertIn('apt install -y git docker.io docker-compose-v2', lines[0])
        self.assertEqual((ROOT / 'docs/DOCKER.md').read_text('utf-8').split('```bash\n')[1].split('```')[0], self.blocks[0])


if __name__ == '__main__':
    unittest.main(verbosity=1)
