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
import standin_model  # noqa: E402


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
        (cls.tmp / 'test.yaml').write_text(f'services:\n  world:\n    volumes: ["{cls.home}:/world"]\n    restart: "no"\n')
        cls.env = {**os.environ, 'STONE_PORT': str(cls.port)}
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
        self.assertEqual(sorted(got), ['LICENSE', 'NOTICE', 'THIRD-PARTY.md', 'docker', 'packs', 'realms', 'run.py', 'server', 'settings.example.toml', 'web'])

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

    def test_6_a_folder_of_somebody_else_stays_theirs(self):
        r = docker('run', '--rm', '--tmpfs', '/world:uid=1234,gid=1235', '--entrypoint', 'sh', 'philosophers-stone', '-c',
                   'python3 /stone/docker/start.py check; stat -c "%u:%g" /world/settings.toml')
        self.assertIn('1234:1235', r.stdout, r.stderr)


if __name__ == '__main__':
    unittest.main(verbosity=1)
