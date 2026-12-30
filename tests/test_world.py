#!/usr/bin/env python3
"""The whole way without a browser:   python3 tests/test_world.py        (about ten seconds, nothing leaves the computer)

An empty folder becomes a world; somebody talks with a stand-in model; a stone is kept from the talk; the server stops and starts again; both are still there."""
from __future__ import annotations

import hashlib
import html
import http.client
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import tomllib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import standin_model  # noqa: E402

from server import pack, places, settings, store  # noqa: E402
from server.connect.openai_compatible import Thoughts  # noqa: E402


class Running:
    """The world as a person starts it: python3 run.py, in a process of its own."""

    def __init__(self, home: Path):
        self.home = home
        self.p = subprocess.Popen([sys.executable, str(ROOT / 'run.py'), '--home', str(home), '--port', '0'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        line = self.p.stdout.readline()
        if 'http://' not in line:
            raise AssertionError('it did not start: ' + line + self.p.stdout.read())
        self.port = int(line.split('127.0.0.1:')[1].split('/')[0])

    def stop(self):
        self.p.send_signal(signal.SIGINT)
        self.p.wait(10)
        self.p.stdout.close()

    def ask(self, method, path, body=None, head=None, raw=False):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=20)
        h = {'Content-Type': 'application/json'} if method == 'POST' else {}
        c.request(method, path, json.dumps(body or {}) if method == 'POST' else None, {**h, **(head or {})})
        r = c.getresponse()
        data = r.read()
        c.close()
        return (r.status, data, r.headers) if raw else (r.status, json.loads(data))

    def get(self, path):
        code, d = self.ask('GET', path)
        assert code == 200, (path, code, d)
        return d

    def post(self, path, body=None, want=200):
        code, d = self.ask('POST', path, body)
        assert code == want, (path, code, d)
        return d

    def say(self, who, sid, text):
        """One turn; the events as [(name, data)]."""
        code, data, _ = self.ask('POST', f'/api/chat/{who}/send', {'session_id': sid, 'text': text}, raw=True)
        assert code == 200, data
        out = []
        for frame in data.decode().strip().split('\n\n'):
            name, line = frame.split('\n', 1)
            out.append((name[7:], json.loads(line[6:])))
        return out


class Pieces(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-test-'))
        self.addCleanup(shutil.rmtree, self.home, True)

    def test_settings_keep_their_comments(self):
        s = settings.Settings(self.home)
        s.set('world', name='A "quiet" place # really', realms=['forge'], started=True)
        s.set('ai', temperature=0.2, something='new')
        text = s.file.read_text('utf-8')
        t = tomllib.loads(text)
        self.assertEqual((t['world']['name'], t['world']['realms'], t['world']['started'], t['ai']['temperature'], t['ai']['something']), ('A "quiet" place # really', ['forge'], True, 0.2, 'new'))
        self.assertEqual(text.count('#'), settings.EXAMPLE.read_text('utf-8').count('#') + 1)
        self.assertIn('nobody knows this setting', ' '.join(s.faults()))

    def test_settings_refuse_other_computers(self):
        s = settings.Settings(self.home)
        s.set('server', host='0.0.0.0')
        self.assertIn('only this computer', ' '.join(s.faults()))

    def test_only_a_real_container_listens_further(self):
        s = settings.Settings(self.home)
        self.assertFalse(s.inside)
        self.assertEqual(s.reach('http://127.0.0.1:1234/v1'), 'http://127.0.0.1:1234/v1')
        os.environ['STONE_CONTAINER'] = '1'
        self.addCleanup(os.environ.pop, 'STONE_CONTAINER')
        self.assertEqual(settings.in_container(), any(Path(p).exists() for p in ('/.dockerenv', '/run/.containerenv')))
        s.inside = True
        for given, asked in (('http://127.0.0.1:1234/v1', 'http://host.docker.internal:1234/v1'), ('http://localhost/v1', 'http://host.docker.internal/v1'), ('http://[::1]:80', 'http://host.docker.internal:80'),
                             ('https://localhost.example/v1', 'https://localhost.example/v1'), ('http://model.example:8000/v1', 'http://model.example:8000/v1')):
            self.assertEqual(s.reach(given), asked)

    def test_every_shipped_persona_keeps_to_the_schema(self):
        found = [d for d in (ROOT / 'packs').glob('*/personas/*') if d.is_dir()]
        self.assertGreaterEqual(len(found), 2)
        for d in found:
            p, bad = pack.read(d)
            self.assertEqual(bad, [], d)
            self.assertEqual(bool(p['corpus']), d.parts[-3] == 'starter', 'the companions come without texts: theirs are for you to choose')
            self.assertEqual(pack.faults(tomllib.loads(pack.write({k: v for k, v in p.items() if k not in ('id', 'folder', 'corpus')})), pack.SCHEMA), [])

    def test_schema_speaks_plainly(self):
        bad = ' '.join(pack.faults({'name': '', 'words': 'x' * 30, 'origin': {'kind': 'stolen'}, 'look': {'hue': 3}, 'wings': 2}, pack.SCHEMA))
        for w in ('name: is empty', 'origin.kind: one of', 'look.hue: from 0 to 1', 'wings: nobody knows'):
            self.assertIn(w, bad)

    def test_value_rises_with_weight_and_holding(self):
        v = lambda **k: store.value({'tier': 'ordinary', 'confidence': 0.6, **k})
        self.assertEqual(v()['stage'], 'ore')
        self.assertEqual(v(tier='transcendent', confidence=0.98, held=3)['stage'], 'transcendent')
        self.assertEqual(v(tier='transcendent', confidence=0.98, held=2)['stage'], 'radiant', 'a philosopher’s stone has held against three challenges')
        self.assertGreater(v(held=2)['value'], v()['value'])
        self.assertLess(v(unresolved=True)['value'], v()['value'])

    def test_ground_never_moves(self):
        talks = [{'id': f'temple-a-{1700000000 + i}-{i:08x}', 'at': i, 'last': i, 'turns': 1 + i % 4, 'first': f'talk number {i}'} for i in range(20)]
        few, many = places.places(talks[:7], []), places.places(talks, [])
        self.assertEqual([p['pos'] for p in few], [p['pos'] for p in many[:7]])
        gaps = [((a['pos'][0] - b['pos'][0]) ** 2 + (a['pos'][1] - b['pos'][1]) ** 2) ** 0.5 for i, a in enumerate(many) for b in many[:i]]
        self.assertGreaterEqual(min(gaps), places.SPACING - 0.02)

    def test_own_realms_name_only_materials_that_exist(self):
        web = ROOT / 'web' / 'js'
        there = set(re.findall(r'^  ([a-z]+): +\[0x', (web / 'core' / 'materials.js').read_text('utf-8'), re.M))
        self.assertIn('travertine', there)
        for f in [*(web / 'stone').glob('*.js'), ROOT / 'docs' / 'REALMS.md']:
            text = f.read_text('utf-8')
            for name in re.findall(r"stone: '([a-z]+)'|(?:mesh|flat)\(.*?, '([a-z]+)'[,)]", text):
                self.assertIn(name[0] or name[1], there, f.name)

    def test_every_link_in_the_documents_leads_somewhere(self):
        for f in [*ROOT.glob('*.md'), *(ROOT / 'docs').glob('*.md'), *(ROOT / 'packs').rglob('*.md'), *(ROOT / 'skills').rglob('*.md')]:
            for to in re.findall(r'\]\(([^)\s]+)\)|<img src="([^"]+)"', f.read_text('utf-8')):
                to = (to[0] or to[1]).split('#')[0]
                if to and not to.startswith(('http://', 'https://', 'mailto:')):
                    self.assertTrue((f.parent / to).exists(), f'{f.name} points at {to}, which is not there')

    def test_the_shelves_stand_still(self):
        """The number of a shelf is rounded at the corners and handed over flat; rounded in the picture, two sets of books flicker on some graphics cards."""
        for f in ('library/books.js', 'library-parts.js'):
            s = (ROOT / 'web/js/world/places' / f).read_text('utf-8')
            self.assertEqual(s.count('flat varying float vShelf;'), 2, f)
            self.assertIn('vShelf = floor( vB.z * 3.0 + 0.01 );', s); self.assertIn('seed = vShelf + row * 17.0;', s)
            self.assertNotIn('floor( vB.z * 3.0 )', s)

    def test_thoughts_are_left_out(self):
        for cut in range(1, 9):
            t, text = Thoughts(), '<think>a < b </think>\n\nHello <b>x</b>'
            self.assertEqual(''.join(t.feed(text[i:i + cut]) for i in range(0, len(text), cut)) + t.feed('', True), 'Hello <b>x</b>')


class WholeWay(unittest.TestCase):
    """In this order: an empty folder, the first start, a talk, a stone, a restart."""

    @classmethod
    def setUpClass(cls):
        cls.home = Path(tempfile.mkdtemp(prefix='stone-test-'))
        cls.model = standin_model.start(key='a-test-key')
        cls.w = Running(cls.home)

    @classmethod
    def tearDownClass(cls):
        cls.w.stop()
        cls.model.shutdown()
        cls.model.server_close()
        shutil.rmtree(cls.home, True)

    def test_01_blank(self):
        self.assertFalse((self.home / 'data').exists())
        b = self.w.get('/x/begin')
        self.assertFalse(b['started'])
        self.assertEqual(b['world']['packs'], ['companions'])
        self.assertEqual({p['id'] for p in b['personas']}, {'celina', 'plato', 'einstein', 'tesla', 'thoth'})
        self.assertIn('thoth', b['world']['realms'])
        self.assertEqual(b['check']['why'], 'not configured')
        self.assertEqual(self.w.get('/x/stones')['stones'], [])
        self.assertEqual(self.w.get('/api/world/thoth')['places'], [])
        self.assertIsNone(self.w.get('/api/temple/commons')['sanctum']['stone'])
        code, page, head = self.w.ask('GET', '/', raw=True)
        self.assertEqual(code, 200)
        self.assertIn('Philosopher’s Stone', page.decode())
        self.assertIn("frame-ancestors 'none'", head['Content-Security-Policy'])
        self.assertFalse((self.home / 'data').exists(), 'looking alone must leave nothing behind')

    def test_02_first_start(self):
        w = self.w
        self.assertEqual(w.post('/x/begin/world', {'name': 'Test </script><b>World', 'framework': 'realms', 'realms': ['library', 'forge', 'nonsense']})['world']['realms'], ['library', 'forge'])
        page = w.ask('GET', '/', raw=True)[1].decode()
        self.assertNotIn('</script><b>', page)
        self.assertEqual(w.post('/x/begin/ai', {'base_url': self.model.url})['check']['why'], 'refused')
        self.assertNotIn('abcdefghij', json.dumps(w.get('/x/begin')), 'a key in an error of the model’s server is not passed on')
        s = w.post('/x/begin/ai', {'base_url': self.model.url, 'key': 'a-test-key', 'model': 'standin-1'})
        self.assertTrue(s['check']['ok'], s['check'])
        self.assertTrue(s['ai']['has_key'])
        self.assertNotIn('a-test-key', json.dumps(s))
        self.assertEqual(os.stat(self.home / 'secrets' / 'ai.key').st_mode & 0o777, 0o600)
        self.assertNotIn('a-test-key', (self.home / 'settings.toml').read_text())
        made = w.post('/x/begin/persona', {'name': 'Ōren of the Test', 'title': 'The Third', 'words': 'You are a persona made by a test, and you like short sentences.', 'origin': {'kind': 'invented'}, 'look': {'hue': 0.8, 'arch': 'pagoda'},
                                           'corpus': [{'name': '../../sneaky.txt', 'text': 'The zeppelin garden opens at dusk.\n\nNothing else is written here about marmalade.'}]})['made']
        d = self.home / 'data' / 'personas' / made
        self.assertTrue((d / 'corpus' / 'sneaky.txt').is_file())
        self.assertIn(made, {p['persona'] for p in w.get('/api/personas')['personas']})
        w.post('/x/begin/persona', {'name': 'X', 'words': 'short', 'origin': {'kind': 'invented'}}, want=400)
        self.assertTrue(w.post('/x/begin/done')['started'])
        type(self).made = made

    def test_03_talk_and_stone(self):
        w = self.w
        w.post('/x/begin/world', {'packs': ['companions', 'starter']})  # the examples remain available to older worlds
        sid = type(self).sid = w.post('/api/chat/tobren/new')['session_id']
        ev = w.say('tobren', sid, 'What does a broken lamp teach about plans?')
        names = [n for n, _ in ev]
        self.assertEqual((names[0], names[1], names[-1]), ('place', 'typing', 'done'))
        whole = ''.join(d['text'] for n, d in ev if n == 'delta').strip()
        self.assertEqual(ev[-1][1]['content'], whole)
        self.assertIn('Tobren Ashlight here', whole)
        sent = self.model.seen[-1]
        self.assertEqual(sent['auth'], 'Bearer a-test-key')
        self.assertIn('Most broken lamps have a good flame', sent['body']['messages'][0]['content'], 'the fitting passage of the corpus goes along')
        w.say('tobren', sid, 'And the second one?')
        self.assertEqual([m['role'] for m in self.model.seen[-1]['body']['messages']], ['system', 'user', 'assistant', 'user'])
        s = w.post('/x/stones', {'persona': 'tobren', 'session': sid, 'claim': 'A plan breaks at its roof, not at its flame.', 'tier': 'profound', 'confidence': 0.8, 'room': 'craft'})
        self.assertEqual((s['id'], s['strongest'], s['value']['stage']), (1, True, 'crystal'))
        self.assertEqual(w.get('/api/temple/commons')['sanctum']['stone']['id'], 1)
        self.assertEqual(w.get('/api/temple/tobren')['sanctum']['stone']['claim'], 'A plan breaks at its roof, not at its flame.')
        g = w.get('/api/world/tobren')['places']
        self.assertEqual((len(g), g[0]['visits'], g[0]['stones']), (1, 2, [1]))
        w.say('tobren', w.post('/api/chat/tobren/new')['session_id'], 'Hello again')
        self.assertIn('A plan breaks at its roof', self.model.seen[-1]['body']['messages'][0]['content'], 'a stone is remembered in the next talk')
        f = w.get('/x/forge/status')['models'][0]
        self.assertEqual((f['turns'], f['talks'], f['stones'], f['pairs']), (3, 2, 1, 1))

    def test_03b_the_credit_travels(self):
        self.assertEqual(hashlib.sha256((ROOT / 'LICENSE').read_bytes()).hexdigest(), 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30', 'the text of the Apache License 2.0 was changed')
        notice = (ROOT / 'NOTICE').read_text('utf-8')
        links = re.findall(r'https://github\.com/\S+', notice)[:2]          # whoever builds on this may add links of their own below
        self.assertEqual(len(links), 2, 'NOTICE names the project and its maker, each with a link')
        code, page, _ = self.w.ask('GET', '/credits', raw=True)
        page = page.decode()
        self.assertEqual(code, 200)
        self.assertIn(html.escape(notice.split('\n')[0]), page)
        for link in links:
            self.assertIn(f'href="{link}"', page)
        for text in (' '.join(notice.split()), page):
            self.assertIn('fictional depictions of well-known historic figures, or entirely fictional characters', text, 'what the figures are travels with every copy')
            self.assertIn(f"'{link}'", (ROOT / 'web/js/ui/codex.js').read_text('utf-8'), 'the codex does not say what this is and who made it')
        self.assertIn('three.js', page)
        self.assertIn('END OF TERMS AND CONDITIONS', self.w.ask('GET', '/license', raw=True)[1].decode())

    def test_04_stones_are_worked(self):
        w = self.w
        a = w.post('/x/stones', {'persona': 'ivenna', 'claim': 'Two questions are neighbours when one answer moves the other.', 'tier': 'significant', 'unresolved': True})
        self.assertGreater(w.post(f'/x/stones/{a["id"]}', {'do': 'held', 'words': 'a counter-example failed'})['value']['value'], a['value']['value'])
        self.assertFalse(w.post(f'/x/stones/{a["id"]}', {'do': 'settle'})['unresolved'])
        b = w.post('/x/stones', {'persona': 'ivenna', 'claim': 'A plan and a question both need a roof.', 'tier': 'life_changing', 'confidence': 0.9, 'melt': [1, a['id']]})
        self.assertEqual((b['held'], b['from']), (2, [1, a['id']]))
        self.assertEqual([s['id'] for s in w.get('/x/stones')['stones']], [b['id']])
        w.post('/x/stones', {'persona': 'ivenna', 'claim': 'again', 'melt': [1]}, want=400)
        c = w.post('/x/stones', {'persona': 'tobren', 'claim': 'This one will not last.'})
        w.post(f'/x/stones/{c["id"]}', {'do': 'shatter', 'words': 'it did not'})
        self.assertEqual(w.get(f'/api/stone/{c["id"]}')['shattered']['reason'], 'it did not')
        self.assertEqual(len(w.get('/api/temple/tobren')['reliquary']), 1)
        self.assertEqual(len(w.get('/api/search?q=roof')['stones']), 1)

    def test_05_things_go_wrong(self):
        w, new = self.w, lambda: self.w.post('/api/chat/ivenna/new')['session_id']
        for word, why in (('#busy', 'busy'), ('#wrong', 'bad answer'), ('#nothing', 'bad answer'), ('#cut', 'bad answer'), ('#length', 'cut short'), ('#lost', 'cut short'), ('#whole #length', 'cut short')):
            ev = w.say('ivenna', new(), word + ' please')
            self.assertEqual([d['why'] for n, d in ev if n == 'error'], [why], word)
            self.assertEqual(ev[-1][1]['outcome'], 'error')
        self.assertNotIn('nobody should see', w.say('ivenna', new(), '#think now')[-1][1]['content'])
        ev = w.say('ivenna', new(), '#reason now')
        self.assertEqual([d['state'] for n, d in ev if n == 'tool'], ['started', 'completed'])
        self.assertNotIn('nobody should see', json.dumps(ev))
        self.assertIn('Ivenna Moss here', w.say('ivenna', new(), '#length now')[-1][1]['content'])          # what was said until then stays
        self.assertIn('turn 1', w.say('ivenna', new(), '#whole now')[-1][1]['content'])
        self.assertEqual(w.ask('POST', '/api/chat/ivenna/send', {'session_id': 'temple-tobren-1700000000-00000000', 'text': 'x'})[0], 404)
        self.assertEqual(w.ask('POST', '/api/chat/ivenna/send', {'session_id': '../../etc', 'text': 'x'})[0], 404)
        c = http.client.HTTPConnection('127.0.0.1', w.port, timeout=10)              # somebody leaves in the middle: what was said is kept, and the talk is free again
        sid = new()
        c.request('POST', '/api/chat/ivenna/send', json.dumps({'session_id': sid, 'text': '#slow one'}), {'Content-Type': 'application/json'})
        # Place and context events can fill a fixed byte count before the
        # first word. Disconnect only once an actual reply has arrived.
        with c.getresponse() as stream:
            for line in stream:
                if line.strip() == b'event: delta':
                    self.assertTrue(stream.readline().startswith(b'data: '))
                    break
            else:
                self.fail('no assistant delta before disconnect')
        c.close()
        c.sock = None
        for _ in range(60):
            code, d = w.ask('POST', '/api/chat/ivenna/history', {'session_id': sid})
            if len(d['messages']) == 2:
                break
            time.sleep(0.1)
        self.assertEqual([m['role'] for m in d['messages']], ['user', 'assistant'])
        self.assertLess(len(d['messages'][1]['content']), 200)

    def test_06_doors_are_closed(self):
        w = self.w
        self.assertEqual(w.ask('GET', '/api/personas', head={'Host': 'evil.example'})[0], 403)
        self.assertEqual(w.ask('POST', '/x/begin/world', {'name': 'x'}, {'Origin': 'https://evil.example'})[0], 403)
        self.assertEqual(w.ask('POST', '/x/begin/world', {'name': 'x'}, {'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(w.ask('GET', '/x/stones', head={'Sec-Fetch-Site': 'cross-site'})[0], 403)
        for path in ('/../settings.toml', '/%2e%2e/settings.toml', '/js/../../secrets/ai.key', '/realms/../personas/x/persona.toml', '/.git/config', '/js', '/x/nothing'):
            self.assertEqual(w.ask('GET', path)[0], 404, path)

    def test_07_a_task(self):
        t = self.w.post('/x/tasks', {'persona': 'ivenna', 'words': 'Draw the map of one small question.'})
        for _ in range(60):
            t = next(x for x in self.w.get('/x/tasks')['tasks'] if x['id'] == t['id'])
            if t['state'] in ('done', 'failed'):
                break
            time.sleep(0.05)
        self.assertEqual(t['state'], 'done')
        self.assertIn('Ivenna Moss here', t['answer'])

    def test_08_a_realm_of_ones_own(self):
        d = self.home / 'data' / 'realms' / 'pond'
        d.mkdir(parents=True)
        (d / 'index.js').write_text('export async function build() {}')
        (d / 'realm.toml').write_text('title = "The Pond"\nhue = 0.5\n')
        self.assertIn('"title": "The Pond"', self.w.ask('GET', '/', raw=True)[1].decode())
        self.assertEqual(self.w.ask('GET', '/realms/pond/index.js', raw=True)[0], 200)

    def test_09_restart_keeps_everything(self):
        before = {p: self.w.ask('GET', p)[1] for p in ('/x/stones?all=1', '/api/world/tobren', '/x/tasks')}
        talk = self.w.post('/api/chat/tobren/history', {'session_id': self.sid})
        self.w.stop()
        type(self).w = Running(self.home)
        for p, was in before.items():
            self.assertEqual(self.w.get(p), was, p)
        self.assertEqual(self.w.post('/api/chat/tobren/history', {'session_id': self.sid}), talk)
        self.assertEqual(len(talk['messages']), 4)
        self.assertTrue(self.w.get('/x/begin')['started'])
        self.assertIn(self.made, {p['id'] for p in self.w.get('/x/begin')['personas']})

    def test_05b_how_much_a_model_thinks(self):
        house = settings.Settings(self.home)
        self.assertNotIn('reasoning_effort', self.model.seen[-1]['body'])
        house.set('ai', thinking='low')
        self.w.say('ivenna', self.w.post('/api/chat/ivenna/new')['session_id'], 'Think a little')
        self.assertEqual(self.model.seen[-1]['body']['reasoning_effort'], 'low')
        house.set('ai', thinking='')

    def test_10_a_new_address_forgets_the_key(self):
        s = self.w.post('/x/begin/ai', {'base_url': 'http://127.0.0.1:9/v1'})
        self.assertFalse(s['ai']['has_key'])
        self.assertFalse((self.home / 'secrets' / 'ai.key').exists())
        self.assertEqual(s['check']['why'], 'unreachable')


if __name__ == '__main__':
    unittest.main(verbosity=1)
