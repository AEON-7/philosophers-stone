#!/usr/bin/env python3
"""The companions, their figures and temples, and what the new realms ask the server for:   python3 tests/test_companions.py"""
from __future__ import annotations

import hashlib
import http.client
import json
import re
import shutil
import sys
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import standin_model  # noqa: E402

from server import figures, pack  # noqa: E402
from server.app import serve  # noqa: E402

PEOPLE = ROOT / 'packs' / 'companions' / 'personas'
FIVE = ('celina', 'einstein', 'plato', 'tesla', 'thoth')
SHOW_HER = tuple(f'docs/pictures/{n}.webp' for n in ('celina', 'gathering', 'gathering-walk', 'stone-rough', 'guide/talk'))      # a new picture with her in it belongs here and into her licence


class InThePack(unittest.TestCase):
    def test_the_five_figures(self):
        self.assertEqual(tuple(sorted(d.name for d in PEOPLE.iterdir())), FIVE)
        for pid in FIVE:
            d = PEOPLE / pid
            p, bad = pack.read(d)
            self.assertEqual(bad, [], pid)
            self.assertEqual(p['origin']['kind'], 'invented' if pid in ('celina', 'thoth') else 'historical')
            self.assertEqual({f.name for f in d.iterdir()}, {'persona.toml', 'temple.json', 'voice', 'figure'} | ({'LICENSE'} if pid == 'celina' else set()), 'words, a described voice, a temple and a figure, and nothing else')
            self.assertEqual([f.name for f in (d / 'voice').iterdir()], ['voice.toml'], 'no recording of anybody')
            self.assertIn('kind = "described"', (d / 'voice' / 'voice.toml').read_text('utf-8'))

    def test_scribe_has_no_recordings_or_saved_world(self):
        d = PEOPLE / 'thoth'
        p, bad = pack.read(d)
        self.assertEqual(bad, [])
        self.assertEqual((p['name'], p['origin']['kind']), ('Thoth', 'invented'))
        self.assertEqual({f.relative_to(d).as_posix() for f in d.rglob('*') if f.is_file()},
                         {'persona.toml', 'temple.json', 'voice/voice.toml',
                          'figure/figure.json', 'figure/figure.glb', 'figure/motion.glb', 'figure/hair.bin',
                          'figure/linen.glb', 'figure/linen_far.glb', 'figure/contact.json', 'figure/look.json',
                          'figure/living.json', 'figure/living.bin'})
        self.assertIn('kind = "described"', (d / 'voice/voice.toml').read_text('utf-8'))

    def test_every_file_is_the_one_on_the_label(self):
        for pid in FIVE:
            d = PEOPLE / pid / 'figure'
            t = json.loads((d / 'figure.json').read_text('utf-8'))
            self.assertEqual({f.name for f in d.iterdir()}, {*t['files'], 'figure.json'}, pid)
            for n, said in t['files'].items():
                b = (d / n).read_bytes()
                self.assertEqual((len(b), hashlib.sha256(b).hexdigest()), (said['bytes'], said['sha256']), f'{pid}/{n}')
                self.assertLess(len(b), 26 * 1024 * 1024, 'GitHub warns from 50 MB on, and phones long before')
            for k in ('maker', 'licence', 'likeness', 'may_be_changed', 'may_be_sold'):
                self.assertIn(k, t)
            self.assertEqual({c['work'] for c in t['credits']}, {'The 100STYLE Dataset'} | (set() if pid == 'thoth' else {'ICT-FaceKit'}), pid)

    def test_celina_is_under_a_licence_of_her_own(self):
        """She is a character of a music group and belongs to AEON-7.  Nothing here may give her away under the licence of the project."""
        words = lambda f: ' '.join((ROOT / f).read_text('utf-8').split())
        own = 'packs/companions/personas/celina/LICENSE'
        for pid in FIVE:
            t = json.loads((PEOPLE / pid / 'figure' / 'figure.json').read_text('utf-8'))
            self.assertEqual((t['licence'], t['may_be_changed'], t['may_be_sold']), ('Celina Licence 1.0', False, False) if pid == 'celina' else ('Apache-2.0', True, True), pid)
        text = words(own)
        for f in ('persona.toml', 'voice/voice.toml'):
            self.assertRegex((PEOPLE / 'celina' / f).read_text('utf-8').split('\n')[0], r'^# Celina belongs to AEON-7 and is not under Apache 2\.0', f)
        for f in ('packs/companions/personas/celina', *SHOW_HER):
            self.assertIn(f, text, 'her licence names it')
            self.assertTrue((ROOT / f).exists(), f)
        self.assertEqual({Path(m).name for m in re.findall(r'docs/pictures/[\w/-]+\.webp', text)}, {Path(f).name for f in SHOW_HER})
        for f in ('NOTICE', 'README.md', 'THIRD-PARTY.md', 'AGENTS.md', 'packs/companions/README.md', 'docs/FIGURES.md', 'skills/stone-persona/SKILL.md'):
            self.assertRegex(words(f), r'(packs/companions/)?personas/celina/LICENSE', f)
        self.assertIn('Celina is not under the Apache License', words('NOTICE'))
        self.assertNotRegex(words('README.md') + words('packs/companions/README.md') + words('docs/FIGURES.md'), r'(?i)four figures[^.]{0,40}apache|licence of these four')

    def test_the_leak_check_guards_her(self):
        sys.path.insert(0, str(ROOT / 'tools'))
        import check_leaks as c
        self.addCleanup(setattr, c, 'ROOT', c.ROOT)
        her, d = 'packs/companions/personas/celina', Path(tempfile.mkdtemp(prefix='stone-guard-'))
        self.addCleanup(shutil.rmtree, d, True)
        self.assertEqual(c.guests([f.relative_to(ROOT).as_posix() for top in ('packs', 'docs', 'web') for f in (ROOT / top).rglob('*') if f.is_file()]), [])
        c.ROOT = d

        def put(name, text):
            (d / name).parent.mkdir(parents=True, exist_ok=True)
            (d / name).write_text(text)
            return name
        own, label = put(her + '/LICENSE', 'The Celina Licence\ndocs/pictures/celina.webp'), put(her + '/figure/figure.json', '{"persona": "celina", "licence": "Celina Licence 1.0"}')
        self.assertEqual(c.guests([own, label, put('docs/pictures/celina.webp', 'x')]), [])
        self.assertTrue(c.guests([put('web/assets/celina-face.webp', 'x')]))
        self.assertTrue(c.guests([put('packs/x/personas/ada/figure/figure.json', '{"persona": "celina"}')]))
        put(label, '{"persona": "celina", "licence": "Apache-2.0"}')
        self.assertTrue(c.guests([own, label]))
        put(own, 'Apache License')
        self.assertTrue(c.guests([own]))

    def test_nobody_wears_what_is_hers(self):
        hers = {hashlib.sha256(f.read_bytes()).hexdigest(): f.name for f in (PEOPLE / 'celina').rglob('*') if f.is_file()}
        for f in (*(ROOT / 'packs').rglob('*'), *(ROOT / 'web').rglob('*'), *(ROOT / 'realms').rglob('*')):
            if f.is_file() and PEOPLE / 'celina' not in f.parents and f.suffix in ('.glb', '.bin', '.json', '.toml', '.webp'):
                self.assertNotIn(hashlib.sha256(f.read_bytes()).hexdigest(), hers, f)

    def test_a_name_leads_nowhere_else(self):
        people = type('P', (), {'all': lambda s: {'x': 1}, 'get': lambda s, i: {'folder': self.tmp, 'name': 'X'} if i == 'x' else None})()
        self.tmp = Path(tempfile.mkdtemp(prefix='stone-figure-'))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        d = self.tmp / 'figure'
        d.mkdir()
        (self.tmp / 'persona.toml').write_text('secret')
        (d / 'figure.glb').write_bytes(b'glTF')
        (d / 'link.glb').symlink_to(self.tmp / 'persona.toml')
        (d / 'figure.json').write_text(json.dumps({'files': {'figure.glb': {'bytes': 4}, 'link.glb': {'bytes': 6}, '../persona.toml': {'bytes': 6}, 'odd.exe': {'bytes': 1}}}))
        f = figures.Figures(people)
        self.assertTrue(f.file('x', 'figure.glb'))
        for n in ('link.glb', '../persona.toml', '..', 'odd.exe', 'gone.glb', ''):
            self.assertIsNone(f.file('x', n), n)
        self.assertEqual(f.all(), {}, 'a figure that is not whole is none')
        (d / 'figure.json').write_text(json.dumps({'files': {'figure.glb': {'bytes': 4}}, 'v': 2}))
        self.assertEqual(list(f.all()), ['x'])
        (d / 'figure.glb').write_bytes(b'glT')
        self.assertEqual(f.all(), {}, 'nor is one that was cut short')


class InTheWorld(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix='stone-four-'))
        cls.model = standin_model.start()
        cls.s = serve(cls.tmp, 0)
        cls.s.house.settings.set('ai', base_url=cls.model.url)
        cls.s.house.settings.set('world', started=True)
        threading.Thread(target=cls.s.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.s.shutdown()
        cls.s.server_close()
        cls.model.shutdown()
        cls.model.server_close()
        shutil.rmtree(cls.tmp, True)

    def ask(self, method, path, body=None, **head):
        c = http.client.HTTPConnection('127.0.0.1', self.s.server_address[1], timeout=30)
        c.request(method, path, json.dumps(body or {}) if method == 'POST' else None, {**({'Content-Type': 'application/json'} if method == 'POST' else {}), **{k.replace('_', '-'): v for k, v in head.items()}})
        r = c.getresponse()
        d = r.read()
        c.close()
        return r.status, d, r.headers

    def get(self, path):
        code, d, _ = self.ask('GET', path)
        self.assertEqual(code, 200, path)
        return json.loads(d)

    def test_who_is_there_in_person(self):
        m = self.get('/x/meta')
        self.assertEqual(sorted(m['figures']), sorted(FIVE))
        self.assertTrue(m['switches']['temples'])
        for pid in FIVE:
            self.assertEqual(self.get('/x/temples/' + pid)['card']['persona'], pid)
        self.assertEqual(self.get('/x/temples/celina')['card']['doors'][0]['to'], 'house/celina')
        self.assertEqual(self.get('/x/figures/thoth/figure.json')['wears'], 'linen')
        self.assertIsNone(self.get('/x/temples/tobren')['card'])

    def test_scribe_can_speak_without_the_river(self):
        self.assertEqual(self.get('/x/temples/thoth')['card']['doors'][0]['to'], 'house/thoth')
        realms = self.s.house.settings.get('world', 'realms')
        self.s.house.settings.set('world', realms=[])
        try:
            self.assertEqual(self.get('/x/temples/celina')['card']['doors'], [])
            self.assertEqual(self.get('/x/temples/thoth')['card']['doors'], [])
            self.assertEqual(self.get('/x/talks/thoth')['talks'], [])
            code, d, _ = self.ask('POST', '/x/alive/thoth/send', {'text': 'How would a scribe measure time?'})
            self.assertEqual(code, 200)
            self.assertIn(b'Thoth', d)
        finally:
            self.s.house.settings.set('world', realms=realms)

    def test_the_credits_say_whose_she_is(self):
        code, text, head = self.ask('GET', '/licence/celina')
        self.assertEqual((code, text), (200, (PEOPLE / 'celina' / 'LICENSE').read_bytes()))
        self.assertTrue(head['Content-Type'].startswith('text/plain'))
        for who in ('plato', 'tobren', 'nobody', '..', '%2e%2e%2fplato'):
            self.assertIn(self.ask('GET', '/licence/' + who)[0], (400, 404), who)
        rows = {m[0]: m[1] for m in re.findall(r'<li><b>([^<]+)</b>: (.*?)</li>', self.ask('GET', '/credits')[1].decode(), re.S)}
        self.assertIn('<a href="/licence/celina">Celina Licence 1.0</a>; free to meet in your own worlds; not to be taken out or used for money', rows['Celina'])
        self.assertNotIn('Apache', rows['Celina'])
        self.assertIn('Apache-2.0; may be changed', rows['Plato'])

    def test_files_in_pieces(self):
        p, whole = '/x/figures/celina/motion.glb', (PEOPLE / 'celina' / 'figure' / 'motion.glb').read_bytes()
        code, d, head = self.ask('GET', p)
        self.assertEqual((code, d == whole), (200, True))
        self.assertEqual(self.ask('GET', p, If_None_Match=head['ETag'])[0], 304)
        code, d, h2 = self.ask('GET', p, Range='bytes=10-19')
        self.assertEqual((code, d, h2['Content-Range']), (206, whole[10:20], f'bytes 10-19/{len(whole)}'))
        self.assertEqual(self.ask('GET', p, Range='bytes=10-19', If_Range='"another"')[0], 200)
        self.assertEqual(self.ask('GET', p, Range=f'bytes={len(whole)}-')[0], 416)
        for bad in ('/x/figures/celina/persona.toml', '/x/figures/celina/..%2fpersona.toml', '/x/figures/celina/../persona.toml', '/x/figures/tobren/figure.glb', '/x/figures/nobody/figure.json'):
            self.assertIn(self.ask('GET', bad)[0], (400, 404), bad)

    def test_the_breath_is_told_only_when_allowed(self):
        say = lambda **b: json.loads(self.ask('POST', '/x/breath', b)[1])
        self.assertEqual(say(do='keep', rhythm='box', seconds=10)['rounds'], 0, 'too short to count')
        self.assertEqual(say(do='keep', rhythm='box', seconds=90)['today'], 90)
        self.assertEqual(self.ask('POST', '/x/breath', {'do': 'keep', 'rhythm': 'nonsense', 'seconds': 90})[0], 400)
        self.assertEqual(self.s.house.breath.told(), '')
        self.assertTrue(say(do='tell', tell=True)['tell'])
        self.assertIn('breathed', self.s.house.breath.told())
        self.assertEqual(say(do='forget')['seconds'], 0)
        self.assertEqual(self.s.house.breath.told(), '')

    def test_a_word_outside_every_talk_leaves_nothing(self):
        code, d, head = self.ask('POST', '/x/alive/plato/send', {'text': 'Count with me.'})
        self.assertEqual(code, 200)
        self.assertIn('event: ', d.decode())
        self.assertIn(b'Count with me', json.dumps(self.model.seen[-1]).encode())
        self.assertFalse(list(self.tmp.glob('data/**/plato/*.jsonl')) + list(self.tmp.glob('data/talks/plato/*')), 'it is written down nowhere')
        self.assertEqual(self.ask('POST', '/x/alive/nobody/send', {'text': 'x'})[0], 404)

    def test_the_lamps_name_no_computer(self):
        d = json.dumps(self.get('/api/realm/network'))
        for w in ('127.0.0.1', 'http', '192.168'):
            self.assertNotIn(w, d)

    def test_one_can_live_without_them(self):
        self.s.house.settings.set('world', packs=['starter'])
        try:
            self.assertEqual(self.get('/x/meta')['figures'], {})
            self.assertEqual(self.ask('GET', '/x/figures/celina/figure.glb')[0], 404)
            self.assertEqual({p['persona'] for p in self.get('/api/personas')['personas'] if p['persona'] != 'commons'}, {'tobren', 'ivenna'})
        finally:
            self.s.house.settings.set('world', packs=['companions'])

    def test_a_figure_can_be_given_to_somebody_else(self):
        d = self.tmp / 'data' / 'personas' / 'ada'
        shutil.copytree(PEOPLE / 'plato' / 'figure', d / 'figure')
        (d / 'persona.toml').write_text('name = "Ada"\nwords = "You are Ada, and you listen first."\n[origin]\nkind = "invented"\n')
        self.assertIn('ada', self.get('/x/meta')['figures'])
        shutil.rmtree(d)


if __name__ == '__main__':
    unittest.main()
