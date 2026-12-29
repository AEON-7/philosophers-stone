#!/usr/bin/env python3
"""Realms by others, without a browser and without GitHub:   python3 tests/test_realms.py        (a few seconds; what a browser does with the rules: tests/try_room.py)"""
from __future__ import annotations

import http.client
import json
import shutil
import sys
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
from standin_github import Hub  # noqa: E402

from server import realms  # noqa: E402
from server.app import serve  # noqa: E402

LABEL = 'title = "The Pond"\nmaker = "Ada"\nlicence = "MIT"\nversion = "1.0"\npicture = "picture.webp"\n'


def realm(d: Path, label=LABEL, **files) -> Path:
    d.mkdir(parents=True, exist_ok=True)
    (d / 'realm.toml').write_text(label)
    (d / 'index.js').write_text('export async function build() {}\n')
    (d / 'picture.webp').write_bytes(b'RIFF0000WEBP')
    for n, v in files.items():
        (d / n.replace('__', '.')).write_bytes(v)
    return d


class Label(unittest.TestCase):
    def test_words_are_cleaned(self):
        t = realms.label('title = "A\\u202eB\\nC\\u200b  D"\nhue = 7\nid = "../x"\nlink = "javascript:1"\nmaker = 5\n')
        self.assertEqual((t['title'], t['hue'], t['id'], t['link'], t['maker']), ('A B C D', 0.55, '', '', '5'))

    def test_what_is_missing_is_said(self):
        bad = ' '.join(realms.faults({'a.svg': 1, 'big.glb': 26 * 1024 * 1024}, realms.label('title = "x"\npicture = "p.png"\n')))
        for w in ('index.js is missing', 'maker', 'licence', 'version', 'no p.png', 'a.svg', '25 MB: big.glb'):
            self.assertIn(w, bad)

    def test_the_example_can_be_shared(self):
        d = ROOT / 'realms' / 'still-pond'
        self.assertEqual(realms.faults(realms.names(d), realms.read(d)), [])
        self.assertEqual(realms.notes(d), [])

    def test_the_maker_is_warned(self):
        with tempfile.TemporaryDirectory() as t:
            d = realm(Path(t) / 'r', index__js=b'const a = "https://cdn.example/x.js"; fetch("/x/stones"); load("/realms/r/a.glb"); // https://fine.example\n')
            said = ' '.join(realms.notes(d))
        for w in ('from the internet', 'asks for talks', 'its own folder', 'LICENSE'):
            self.assertIn(w, said)

    def test_the_shared_list(self):
        good = {'id': 'pond', 'title': 'Pond', 'repo': 'ada/pond', 'commit': 'a' * 40}
        self.assertEqual(len(realms.Realms._listed({'realms': [good, {**good, 'commit': 'main'}, {**good, 'repo': '../x'}, {**good, 'id': 'A B'}, 7]})), 1)
        self.assertEqual(realms.Realms._listed([1]), [])
        json.loads((ROOT / 'realms' / 'list.json').read_text('utf-8'))

    def test_links(self):
        for a, b in (('https://github.com/a/b', ('a', 'b', None)), ('github.com/a/b.git', ('a', 'b', None)), ('https://github.com/a/b/tree/main/x/y', ('a', 'b', 'main'))):
            self.assertEqual(realms.LINK.fullmatch(a).groups()[:3], b)
        for a in ('https://evil.com/a/b', 'https://github.com.evil/a/b', 'https://github.com/a/..', 'https://github.com/a', 'file:///etc/passwd', 'https://github.com' + '@evil.example/a/b'):
            self.assertIsNone(realms.LINK.fullmatch(a), a)


class Fetched(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix='stone-realms-'))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        realm(self.tmp / 'ada', model__glb=b'glTF')
        realm(self.tmp / 'two' / 'one')
        realm(self.tmp / 'two' / 'other')
        realm(self.tmp / 'bare', label='title = "Bare"\n')
        self.hub = Hub({'ada/pond': self.tmp / 'ada', 'ada/two': self.tmp / 'two', 'ada/bare': self.tmp / 'bare'}).start()
        self.addCleanup(self.hub.server_close)
        self.addCleanup(self.hub.shutdown)
        was = realms.API, realms.RAW
        self.addCleanup(lambda: (setattr(realms, 'API', was[0]), setattr(realms, 'RAW', was[1])))
        realms.API = realms.RAW = self.hub.url
        self.home = self.tmp / 'home'
        self.s = serve(self.home, 0)
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        self.addCleanup(self.s.server_close)
        self.addCleanup(self.s.shutdown)

    def ask(self, method, path, body=None, **head):
        c = http.client.HTTPConnection('127.0.0.1', self.s.server_address[1], timeout=20)
        c.request(method, path, json.dumps(body or {}) if method == 'POST' else None, {**({'Content-Type': 'application/json'} if method == 'POST' else {}), **head})
        r = c.getresponse()
        d = r.read()
        c.close()
        return r.status, d, r.headers

    def post(self, path, body=None, want=200):
        code, d, _ = self.ask('POST', path, body)
        self.assertEqual(code, want, d)
        return json.loads(d)

    def let_in(self, link='https://github.com/ada/pond'):
        return self.post('/x/realms/take', {'look': self.post('/x/realms/look', {'link': link})['look']})

    def test_what_a_licence_allows_is_said_in_plain_words(self):
        for name, word in (('Realm Licence 1.0', 'for life'), ("Philosopher’s Stone Realm License", 'for life'), ('Apache-2.0', 'sell'), ('MIT', 'sell'), ('CC BY 4.0', 'named'), ('CC-BY-NC-4.0', 'not for money'), ('CC0', 'like')):
            self.assertIn(word, realms.means(name), name)
        for name in ('', 'My own rules', 'CC BY-NC-ND 4.0', 'All rights reserved', 'not MIT'):
            self.assertEqual(realms.means(name), '', name)
        self.assertIn('sell', self.post('/x/realms/look', {'link': 'https://github.com/ada/pond'})['means'])
        code, text, head = self.ask('GET', '/realm-licence')
        self.assertEqual((code, head['Content-Type']), (200, 'text/plain; charset=utf-8'))
        self.assertIn('for as long as you live', ' '.join(text.decode().split()))

    def test_a_label_and_a_text_that_do_not_fit_are_told(self):
        d = self.tmp / 'mine'
        shutil.copytree(ROOT / 'realms' / 'still-pond', d)
        self.assertEqual(realms.notes(d), [])
        toml = (d / 'realm.toml').read_text('utf-8')
        (d / 'realm.toml').write_text(toml.replace('"Apache-2.0"', '"Realm Licence 1.0"'), 'utf-8')
        self.assertIn('realms/REALM-LICENCE.md', ' '.join(realms.notes(d)))
        shutil.copyfile(ROOT / 'realms' / 'REALM-LICENCE.md', d / 'LICENSE')
        self.assertEqual(realms.notes(d), [])
        (d / 'realm.toml').write_text(toml, 'utf-8')
        self.assertIn('different licences', ' '.join(realms.notes(d)))

    def test_a_changed_realm_is_seen_and_taken_only_on_a_yes(self):
        self.let_in()
        r = self.post('/x/updates/realms')['realms']
        self.assertEqual([(x['title'], x['link']) for x in r], [('The Pond', '')])
        (self.tmp / 'ada' / 'more.txt').write_text('new')
        r = self.post('/x/updates/realms')['realms'][0]
        self.assertTrue(r['link'].startswith('https://github.com/ada/pond/tree/'))
        self.assertFalse((self.home / 'data/realms/pond/more.txt').exists())
        self.assertEqual(self.post('/x/realms/look', {'link': r['link']})['known'], 'pond')

    def test_looking_lets_nothing_in(self):
        r = self.post('/x/realms/look', {'link': 'https://github.com/ada/pond'})
        self.assertEqual((r['title'], r['maker'], r['licence'], r['files'], r['listed']), ('The Pond', 'Ada', 'MIT', 4, False))
        self.assertEqual(self.ask('GET', r['picture'])[:2], (200, b'RIFF0000WEBP'))
        state = json.loads(self.ask('GET', '/x/realms')[1])
        self.assertEqual(state['realms'], [])
        self.assertEqual(self.ask('GET', f'/realms/.waiting/{r["look"]}/index.js')[0], 404)
        self.assertNotIn(b'The Pond', self.ask('GET', '/')[1])

    def test_let_in_and_out_again(self):
        d = self.let_in()
        self.assertEqual(d['id'], 'pond')
        r = d['realms'][0]
        self.assertTrue(r['apart'])
        self.assertEqual(r['from']['commit'], self.hub.commit('ada/pond'))
        self.assertIn(b'"apart": true', self.ask('GET', '/')[1].replace(b'&quot;', b'"'))
        self.post('/x/realms/look', {'link': 'https://github.com/ada/pond'})
        self.assertEqual(self.post('/x/realms/pond/drop')['realms'], [])
        self.assertFalse((self.home / 'data' / 'realms' / 'pond').exists())

    def test_the_room(self):
        room = self.let_in()['realms'][0]['room']
        code, page, head = self.ask('GET', room)
        rules = head['Content-Security-Policy']
        self.assertEqual(code, 200)
        self.assertIn(b'apart-inside.js', page)
        for w in ('sandbox allow-scripts;', "default-src 'none'", "form-action 'none'", "trusted-types 'none'", "require-trusted-types-for 'script'"):
            self.assertIn(w, rules)
        for w in ('allow-same-origin', 'unsafe-eval', 'https:', ' * ', "'self'"):
            self.assertNotIn(w, rules)
        connect = next(p for p in rules.split(';') if p.strip().startswith('connect-src')).split()[1:]
        self.assertTrue(all(c in ('data:', 'blob:') or '/assets/' in c or c.endswith(room) for c in connect), connect)
        code, _, head = self.ask('GET', room + 'model.glb', Origin='null')
        self.assertEqual((code, head['Access-Control-Allow-Origin']), (200, 'null'))
        for p in ('/realms/pond/index.js', '/apart/wrong/pond/', room + '../../../settings.toml', room + '%2e%2e/%2e%2e/x', room + 'from.html'):
            self.assertEqual(self.ask('GET', p)[0], 404, p)

    def test_nobody_without_an_origin_is_answered(self):
        self.assertIsNone(self.ask('GET', '/js/core/engine.js', Origin='null')[2]['Access-Control-Allow-Origin'], 'before there is such a realm, nothing is given out')
        self.let_in()
        self.assertEqual(self.ask('GET', '/js/core/engine.js', Origin='null')[2]['Access-Control-Allow-Origin'], 'null')
        for method, p in (('GET', '/x/stones'), ('GET', '/api/personas'), ('GET', '/x/realms'), ('GET', '/x/begin'), ('POST', '/x/door'), ('POST', '/x/realms/pond/drop')):
            code, _, head = self.ask(method, p, Origin='null')
            self.assertEqual((code, head['Access-Control-Allow-Origin']), (403, None), p)

    def test_your_own_stay_as_they_are(self):
        realm(self.home / 'data' / 'realms' / 'pond')
        self.assertEqual(self.ask('GET', '/realms/pond/index.js')[0], 200)
        self.assertEqual(self.let_in()['id'], 'pond-2')
        self.assertIn('your own', self.post('/x/realms/pond/drop', want=400)['error'].lower())
        self.assertTrue((self.home / 'data' / 'realms' / 'pond' / 'index.js').exists())

    def test_a_newer_version_takes_the_place(self):
        self.let_in()
        (self.tmp / 'ada' / 'realm.toml').write_text(LABEL.replace('1.0', '2.0'))
        r = self.post('/x/realms/look', {'link': 'https://github.com/ada/pond'})
        self.assertEqual(r['known'], 'pond')
        d = self.post('/x/realms/take', {'look': r['look']})
        self.assertEqual([(x['id'], x['version']) for x in d['realms']], [('pond', '2.0')])

    def test_one_folder_of_several(self):
        self.assertIn('one, other', self.post('/x/realms/look', {'link': 'https://github.com/ada/two'}, 400)['error'])
        self.assertEqual(self.let_in('https://github.com/ada/two/tree/main/other')['id'], 'other')

    def test_what_is_refused(self):
        look = lambda link='https://github.com/ada/pond': self.post('/x/realms/look', {'link': link}, 400)['error']
        self.assertIn('licence', look('https://github.com/ada/bare'))
        self.assertIn('finds nothing', look('https://github.com/nobody/here'))
        self.assertIn('link like', look('https://example.com/a/b'))
        self.hub.spoil = 'index.js'
        self.assertIn('damaged', look())
        self.hub.spoil = ''
        row = {'type': 'blob', 'mode': '100644', 'size': 3, 'sha': 'x'}
        for path, more, says in (('a\\b.js', {}, 'names'), ('INDEX.js', {}, 'names'), ('from.json', {}, 'names'), ('x.html', {}, 'kind'), ('x.exe', {}, 'kind'), ('x.glb', {'size': 26 * 1024 * 1024}, '25 MB')):
            self.hub.extra = [{**row, 'path': path, **more}]
            self.assertIn(says, look(), path)
        self.hub.extra = [{**row, 'path': f'{i}.txt'} for i in range(400)]
        self.assertIn('400 at most', look())
        # a pointer to somewhere else is not a file, and what begins with a point is nobody's business: both are left out
        self.hub.extra = [{**row, 'path': 'link.js', 'mode': '120000'}, {**row, 'path': '../../out.js'}, {**row, 'path': '.github/x.js'}]
        self.assertEqual(self.post('/x/realms/look', {'link': 'https://github.com/ada/pond'})['files'], 4)
        self.assertEqual(json.loads(self.ask('GET', '/x/realms')[1])['realms'], [])

    def test_a_from_that_cannot_be_read_still_keeps_apart(self):
        realm(self.home / 'data' / 'realms' / 'odd', from__json=b'{{{')
        self.assertTrue(json.loads(self.ask('GET', '/x/realms')[1])['realms'][0]['apart'])
        self.assertEqual(self.ask('GET', '/realms/odd/index.js')[0], 404)

    def test_the_list_is_asked_only_on_a_click(self):
        self.ask('GET', '/x/realms')
        self.ask('GET', '/')
        self.assertEqual(self.hub.asked, [])
        self.assertIn('finds nothing', self.post('/x/realms/list', want=400)['error'])


if __name__ == '__main__':
    unittest.main()
