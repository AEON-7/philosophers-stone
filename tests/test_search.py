#!/usr/bin/env python3
"""Looking for a mind and for a voice, with made-up programs (tests/standin_house.py):   python3 tests/test_search.py        a few seconds

It never knocks at the doors of real programs, neither here nor in the network."""
# Modified: cover failed and successful reverse lookups without a name service.
from __future__ import annotations

import contextlib
import io
import json
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import standin_house  # noqa: E402
import standin_model  # noqa: E402
from server import search  # noqa: E402
from server.app import House, serve  # noqa: E402
from server.connect import Refused, load  # noqa: E402
from server.connect.openai_compatible import FIT, LOADED  # noqa: E402
from server.settings import Settings  # noqa: E402
from test_world import Running  # noqa: E402


class Looking(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-test-'))
        self.addCleanup(shutil.rmtree, self.home, True)
        self.s, self.doors, self.on = Settings(self.home), {}, {}

    def open(self, program, host='127.0.0.1', guess='', port=0):
        p = standin_house.start(program, host, port)
        self.addCleanup(p.server_close)
        self.addCleanup(p.shutdown)
        self.doors[p.port], self.on[program] = guess, p
        return p

    def find(self, what='mind', place='here', homes=()):
        return search.find(self.s, what, place, self.doors, list(homes))

    def test_missing_computer_name_is_quiet(self):
        # An exception in a worker does not fail the calling test on its own.
        with patch.object(socket, 'gethostbyaddr', side_effect=socket.herror('no name')), \
                patch.object(threading, 'excepthook') as unhandled:
            self.assertEqual(search._called('127.0.0.1'), '')
            unhandled.assert_not_called()

    def test_computer_name_without_domain(self):
        with patch.object(socket, 'gethostbyaddr', return_value=('desk.example', [], [])):
            self.assertEqual(search._called('127.0.0.1'), 'desk')

    def test_who_is_on_this_computer(self):
        for program, guess in (('ollama', ''), ('vllm', ''), ('hermes', 'hermes'), ('openclaw-off', 'openclaw'), ('openwebui', 'openwebui'), ('airplay', ''), ('a-page', ''), ('only-ears', ''), ('moved', '')):
            self.open(program, guess=guess)
        r = self.find()
        got = {f['who']: f for f in r['found']}
        self.assertEqual(set(got), {'ollama', 'vllm', 'hermes', 'openclaw', 'openwebui'}, r)
        self.assertEqual(got['ollama']['models'], ['qwen3:8b', 'gemma3:27b'], 'a model that only sorts texts is no mind')
        self.assertEqual((got['ollama']['base_url'], got['ollama']['here']), (f'http://127.0.0.1:{self.on["ollama"].port}/v1', True))
        self.assertEqual((got['hermes']['key'], got['hermes']['session'], got['vllm']['key'], got['vllm']['session']), (True, 'hermes', False, ''))
        self.assertIn('switched off', got['openclaw']['words'])
        self.assertTrue(got['openwebui']['base_url'].endswith('/api/v1'))
        self.assertFalse([a for p in self.on.values() for _, a in p.seen if a], 'nobody is shown a key')

    def test_a_key_that_is_kept_stays_at_home(self):
        self.s.keep_secret(self.s.path('secrets/ai.key'), 'a-secret-word')
        self.open('vllm')
        self.find()
        self.assertTrue(self.on['vllm'].seen)
        self.assertFalse([a for _, a in self.on['vllm'].seen if a])

    @unittest.skipUnless(sys.platform == 'linux', 'only Linux gives every address that begins with 127 to this computer')
    def test_the_network(self):
        far, me = self.open('vllm', '127.0.0.9'), self.open('ollama', '127.0.0.5')
        twice = self.open('ollama', '127.0.0.1')
        standin = standin_house.start('ollama', '127.0.0.5', twice.port)               # the same program seen at this computer's address in the network
        self.addCleanup(standin.server_close)
        self.addCleanup(standin.shutdown)
        t0 = time.time()
        r = self.find(place='network', homes=['127.0.0.5'])
        self.assertLess(time.time() - t0, 8)
        self.assertEqual({f['base_url'] for f in r['found'] if not f['base_url'].startswith('http://127.0.0.1:')}, {f'http://127.0.0.9:{far.port}/v1', f'http://127.0.0.5:{me.port}/v1'}, r)
        self.assertEqual(r['looked'], '127.0.0.0/24')
        one = self.find(place=f'127.0.0.9:{far.port}')['found']
        self.assertEqual([(f['computer'] != '', f['here']) for f in one], [(True, False)])

    @unittest.skipUnless(sys.platform == 'linux', 'only Linux gives every address that begins with 127 to this computer')
    def test_as_large_as_the_network_is(self):
        near, far, next_door = self.open('vllm', '127.0.0.9'), self.open('vllm', '127.0.0.200'), self.open('vllm', '127.0.1.7')
        there = lambda home: sorted(f['base_url'].split('/')[2] for f in self.find(place='network', homes=[home])['found'])
        self.assertEqual(there('127.0.0.5/25'), [f'127.0.0.9:{near.port}'])
        self.assertEqual(there('127.0.0.5/23'), sorted([f'127.0.0.9:{near.port}', f'127.0.0.200:{far.port}', f'127.0.1.7:{next_door.port}']))
        r = self.find(place='network', homes=['127.0.0.5/8'])
        self.assertEqual((r['looked'], len(r['found'])), ('127.0.0.0/22', 3))
        self.assertIn('1024', r['words'])
        self.assertEqual(search._size('127.0.0.1'), 8, 'the netmask the system has for it')

    def test_where_it_may_look(self):
        self.assertEqual(len(search.where('127.0.7.0/24')[0]), 254)
        self.assertEqual(search.where('http://127.0.7.20:8000/v1'), (['127.0.7.20'], 8000))
        self.assertEqual(search.where('my-server'), (['my-server'], None))
        for bad in ('8.8.8.8', '8.8.8.0/24', '127.0.0.0/8', '127.0.0.0/99', '192.168.x.0/24', 'a b', '', 'http://', '-x', '127.0.0.1:99999'):
            with self.assertRaises(ValueError, msg=bad):
                search.where(bad)
        for a in search.own():
            self.assertRegex(a, r'^(10|172|192)\.[\d.]+/\d+$')

    def test_voices(self):
        for program, guess in (('kokoro', 'kokoro'), ('only-ears', ''), ('vllm', ''), ('stone', 'stone'), ('a-page', '')):
            self.open(program, guess=guess)
        got = {f['base_url'].split(':')[2].split('/')[0]: f for f in self.find('voice')['found']}
        port = lambda n: str(self.on[n].port)
        self.assertEqual(set(got), {port('kokoro'), port('only-ears'), port('stone')})
        self.assertEqual((got[port('kokoro')]['speak'], got[port('kokoro')]['listen']), (['tts-1', 'kokoro'], []))
        self.assertEqual((got[port('only-ears')]['speak'], got[port('only-ears')]['listen']), ([], ['Qwen3-ASR-0.6B']))
        self.assertEqual((got[port('stone')]['who'], got[port('stone')]['key']), ('stone', True))

    def test_the_first_voice_that_can(self):
        p = self.open('kokoro')
        self.s.set('voice', speak=True, listen=True, speak_url=f'http://127.0.0.1:{p.port}/v1', speak_model='auto', listen_url=f'http://127.0.0.1:{self.open("only-ears").port}/v1', listen_model='')
        v = House(self.home).voice
        self.assertEqual((v._model('speak'), v._model('listen')), ('tts-1', 'Qwen3-ASR-0.6B'))

    def test_the_words_in_the_terminal_in_any_order(self):
        for words in (['find', 'voice', '--in', '127.0.0.1:24999'], ['find', '--home', str(self.home), '--in', '127.0.0.1:24999', 'voice']):      # nobody is at that door
            r = subprocess.run([sys.executable, str(ROOT / 'run.py'), *words], capture_output=True, text=True, timeout=20)
            self.assertEqual((r.returncode, r.stderr), (1, ''), r.stdout)
            self.assertIn('nobody', r.stdout)

    def test_how_far_it_is(self):
        self.open('ollama')
        self.open('a-page')
        seen = []
        search.find(self.s, 'mind', '127.0.0.0/28', self.doors, [], on=seen.append)
        knocks = [n for n in seen if n['step'] == 'knocking']
        self.assertEqual((knocks[0]['done'], knocks[-1]['done'], knocks[-1]['all'], knocks[-1]['open']), (0, 14, 14, 2))
        self.assertEqual({k: seen[-1][k] for k in ('step', 'open', 'asked', 'found')}, {'step': 'asking', 'open': 2, 'asked': 2, 'found': 1})
        self.assertEqual(search.NOW, {}, 'nothing is left when it is over')

    def test_one_at_a_time(self):
        with search.BUSY, self.assertRaisesRegex(ValueError, 'already'):
            self.find()

    def test_inside_a_container(self):
        self.s.inside = True
        r = self.find(place='network')
        self.assertEqual(r['found'], [])
        self.assertIn('192.168.x.0/24', r['words'])

    def test_in_the_terminal_and_from_the_page(self):
        p, was, own = self.open('hermes', guess='hermes'), search.DOORS, search.own
        search.DOORS, search.own = {'mind': self.doors, 'voice': {}}, lambda: []
        try:
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(search.tell(self.s, 'mind', 'here'), 0)
            self.assertIn(f'http://127.0.0.1:{p.port}/v1   Hermes: wants a key first', out.getvalue())
            self.assertIn('API_SERVER_KEY', out.getvalue())
            web = serve(self.home, 0)
            threading.Thread(target=web.serve_forever, daemon=True).start()
            w = Running.__new__(Running)
            w.port = web.server_address[1]
            self.assertEqual([f['who'] for f in w.post('/x/find', {})['found']], ['hermes'])
            self.assertIn('internet', w.post('/x/find', {'where': '8.8.8.8'}, want=400)['error'])
            self.assertEqual(w.ask('POST', '/x/find', {}, {'Origin': 'http://somewhere.example'})[0], 403, 'no foreign page may have it look')
            web.shutdown()
            web.server_close()
        finally:
            search.DOORS, search.own = was, own


class Auto(unittest.TestCase):
    """[ai] model = "auto", and models that do not take every wish."""

    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-test-'))
        self.addCleanup(shutil.rmtree, self.home, True)
        FIT.clear()
        LOADED.clear()

    def at(self, program):
        p = standin_house.start(program)
        self.addCleanup(p.server_close)
        self.addCleanup(p.shutdown)
        s = Settings(self.home)
        s.set('ai', base_url=f'http://127.0.0.1:{p.port}/v1', model='auto')
        return load(s)

    def test_the_one_that_is_loaded(self):
        self.assertEqual(self.at('ollama').check()['model'], 'gemma3:27b')
        self.assertEqual(self.at('lmstudio').check()['model'], 'big-reasoner')
        self.assertEqual(self.at('vllm').check()['model'], 'house-model-35b')

    def test_a_service_wants_a_name(self):
        c = self.at('ollama')
        was, search.at_home = search.at_home, lambda url: False
        try:
            r = c.check()
            self.assertEqual((r['ok'], r['models']), (False, ['qwen3:8b', 'gemma3:27b']))
            self.assertIn('Choose one', r['words'])
            with self.assertRaises(Refused):
                next(iter(c.send({'id': 'x'}, 's', [{'role': 'user', 'content': 'hello'}], lambda: False)))
        finally:
            search.at_home = was

    def test_what_a_model_refuses_is_left_out(self):
        m = standin_model.start(fussy=True)
        self.addCleanup(m.server_close)
        self.addCleanup(m.shutdown)
        h = House(self.home)
        h.settings.set('ai', base_url=m.url, model='auto', thinking='low')
        pid = next(iter(h.personas.all()))
        for turn in (1, 2):
            out, sid = [], h.store.new_session(pid)
            m.seen.clear()
            h.talks.turn(h.talks.begin(pid, sid), sid, 'Good evening', lambda n, d: out.append((n, d)))
            self.assertFalse([d for n, d in out if n == 'error'], out)
            sent = [x['body'] for x in m.seen if x['path'].endswith('/completions')]
            self.assertEqual(len(sent), 4 if turn == 1 else 1, 'it remembers')
            self.assertEqual({'max_tokens', 'temperature', 'reasoning_effort'} & set(sent[-1]), set())
            self.assertEqual(sent[-1]['max_completion_tokens'], 4000)


class Papers(unittest.TestCase):
    def test_the_list_and_the_guide_say_the_same(self):
        d, guide = json.loads((ROOT / 'web/js/stone/minds.json').read_text('utf-8')), (ROOT / 'docs/MIND.md').read_text('utf-8')
        self.assertEqual(len({m['id'] for m in [*d['minds'], *d['voices']]}), len(d['minds']) + len(d['voices']))
        for m in d['minds']:
            self.assertIn(m['name'], guide)
            self.assertIn(f'`{m["url"]}`', guide, m['name'])
            self.assertTrue(m['key'] and re.match('https://', m['page']), m['name'])
        self.assertIn(d['checked'], guide)


if __name__ == '__main__':
    unittest.main()
