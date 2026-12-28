#!/usr/bin/env python3
"""Pictures and films, with stand-ins (tests/standin_art.py) and no real model:   python3 tests/test_art.py        a few seconds"""
from __future__ import annotations

import contextlib
import io
import json
import shutil
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import standin_art  # noqa: E402
import standin_house  # noqa: E402
import standin_model  # noqa: E402
from server import art, search  # noqa: E402
from server.app import House, serve  # noqa: E402
from server.connect import Refused, pictures  # noqa: E402
from server.sparks import Marks  # noqa: E402
from server.trial import trial  # noqa: E402
from test_world import Running  # noqa: E402

pictures.PACE[0] = 0.02
WAN = {'3': {'class_type': 'KSampler', 'inputs': {'seed': 5, 'steps': 20, 'positive': ['50', 0], 'negative': ['50', 1], 'latent_image': ['50', 2], 'model': ['1', 0]}},
       '50': {'class_type': 'WanImageToVideo', 'inputs': {'positive': ['6', 0], 'negative': ['7', 0], 'width': 832, 'length': 81}},
       '6': {'class_type': 'CLIPTextEncode', 'inputs': {'text': 'a fox', 'clip': ['38', 0]}, '_meta': {'title': 'What happens'}}, '7': {'class_type': 'CLIPTextEncode', 'inputs': {'text': 'ugly', 'clip': ['38', 0]}},
       '1': {'class_type': 'UNETLoader', 'inputs': {'unet_name': 'wan'}}, '38': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': 'umt5'}}, '9': {'class_type': 'SaveVideo', 'inputs': {'video': ['3', 0]}}}
FLUX = {'13': {'class_type': 'SamplerCustomAdvanced', 'inputs': {'noise': ['25', 0], 'guider': ['22', 0]}}, '25': {'class_type': 'RandomNoise', 'inputs': {'noise_seed': 7}}, '22': {'class_type': 'BasicGuider', 'inputs': {'conditioning': ['26', 0], 'model': ['12', 0]}},
        '26': {'class_type': 'FluxGuidance', 'inputs': {'conditioning': ['6', 0], 'guidance': 3.5}}, '6': {'class_type': 'CLIPTextEncode', 'inputs': {'text': ['40', 0], 'clip': ['11', 0]}}, '40': {'class_type': 'PrimitiveStringMultiline', 'inputs': {'value': 'old words'}},
        '12': {'class_type': 'UNETLoader', 'inputs': {'unet_name': 'flux'}}, '11': {'class_type': 'DualCLIPLoader', 'inputs': {'clip_name1': 'a'}}}


class Workflows(unittest.TestCase):
    def test_where_the_words_go(self):
        self.assertEqual(pictures.spots(WAN), [('6', 'text')])
        self.assertEqual(pictures.about(WAN)['words'], 'What happens')
        self.assertEqual(pictures.spots(FLUX), [('40', 'value')])
        both = {**WAN, '7': {'class_type': 'X', 'inputs': {'note': 'say {prompt} here'}}}
        self.assertEqual(pictures.spots(both), [('7', 'note')], 'where {prompt} stands counts more')
        self.assertEqual(pictures.filled(both, 'a lamp')['7']['inputs']['note'], 'say a lamp here')
        out = pictures.filled(FLUX, 'a lamp')
        self.assertEqual(out['40']['inputs']['value'], 'a lamp')
        self.assertNotEqual(out['25']['inputs']['noise_seed'], 7)
        self.assertEqual(FLUX['40']['inputs']['value'], 'old words')

    def test_what_is_no_workflow(self):
        for bad, words in (({'nodes': [], 'links': []}, 'File, Export Workflow'), ([], 'no ComfyUI workflow'), ({'1': 2}, 'no ComfyUI workflow'), ({'1': {'class_type': 'A', 'inputs': {}}}, '{prompt}')):
            with self.assertRaisesRegex(ValueError, words):
                pictures.about(bad)

    def test_what_a_file_is(self):
        self.assertEqual([pictures.suffix(x) for x in (standin_art.paint('a', 4), standin_art.FILM, b'\xff\xd8\xff\xe0', b'<svg onload=1>', b'')], ['.png', '.mp4', '.jpg', '', ''])

    def test_how_wide_a_film_is(self):
        head = lambda v, n: b'\x00\x00\x00\x18ftypmp42' + b'tkhd' + bytes([v]) + b'\0' * (n - 1) + (832 << 16).to_bytes(4, 'big') + (480 << 16).to_bytes(4, 'big')
        self.assertEqual([pictures.shape(x) for x in (head(0, 76), head(1, 88), b'\x1a\x45\xdf\xa3..\xb0\x82\x02\x80\xba\x82\x01\x68', standin_art.FILM, b'')], [(832, 480), (832, 480), (640, 360), None, None])

    def test_the_line_in_an_answer(self):
        for cut in range(1, 40, 3):
            m, text = Marks(), 'I will paint it.\n\n[[picture: a boat, at dusk]]'
            shown = ''.join(m.feed(text[i:i + cut]) for i in range(0, len(text), cut)) + m.feed('', True)
            self.assertEqual((shown, m.found), ('I will paint it.', [('picture', [], ' a boat, at dusk')]))
        m = Marks()
        self.assertEqual(m.feed('A [picture of you] and a film: nothing to take out.') + m.feed('', True), 'A [picture of you] and a film: nothing to take out.')


class Making(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-test-'))
        self.addCleanup(shutil.rmtree, self.home, True)
        pictures.KNOWN.clear()
        self.h = House(self.home)
        self.pid = next(iter(self.h.personas.all()))

    def maker(self, kind='comfyui', **more):
        m = standin_art.start(kind, **more)
        self.addCleanup(m.server_close)
        self.addCleanup(m.shutdown)
        return m

    def ends(self, x, seconds=15):
        t0 = time.time()
        while time.time() - t0 < seconds:
            y = self.h.art.one(x['id'])
            if y['state'] in ('done', 'failed') and not self.h.art.busy:
                return y
            time.sleep(0.02)
        raise AssertionError(('it never ended', y))

    def paint(self, words='a quiet harbour', kind='picture'):
        return self.ends(self.h.art.begin(self.pid, words, kind))

    def test_comfyui_the_plain_way(self):
        m = self.maker()
        s = self.h.art.set({'make': True, 'url': m.url})
        self.assertEqual((s['check']['picture']['ok'], s['check']['picture']['what'], s['may']), (True, 'ComfyUI 0.9.0', {'picture': True, 'film': False}))
        self.h.settings.set('art', style='oil on canvas')
        x = self.paint()
        self.assertEqual((x['state'], x['by']), ('done', 'ComfyUI'), x)
        f, kind = self.h.art.file(x['id'])
        self.assertEqual((f.read_bytes()[:4], kind), (b'\x89PNG', 'image/png'))
        flow = next(iter(m.jobs.values()))['flow']
        self.assertEqual((flow['1']['inputs']['ckpt_name'], flow['2']['inputs']['text']), ('painter-xl.safetensors', 'a quiet harbour\noil on canvas'))

    def test_comfyui_with_a_workflow(self):
        m = self.maker(models=[])
        s = self.h.art.set({'make': True, 'url': m.url})
        self.assertIn('workflow of yours', s['check']['picture']['words'])
        self.assertFalse(self.h.art.may('film'))
        self.assertEqual(self.h.art.take_flow('film', WAN)['flows']['film']['words'], 'What happens')
        self.assertTrue(self.h.art.may('film'))
        x = self.paint('a fox runs', 'film')
        self.assertEqual((x['state'], self.h.art.file(x['id'])[1]), ('done', 'video/mp4'), x)
        self.assertEqual(next(iter(m.jobs.values()))['flow']['6']['inputs']['text'], 'a fox runs')
        self.h.art.take_flow('film', None)
        self.assertFalse(self.h.art.may('film'))

    def test_what_goes_wrong_is_said(self):
        m = self.maker()
        self.h.art.set({'make': True, 'url': m.url})
        x = self.paint('#fail please')
        self.assertEqual(x['state'], 'failed')
        self.assertIn('KSampler: out of memory', x['error'])
        self.h.art.set({'model': 'nobody.safetensors'})
        self.assertIn('no checkpoint called nobody', self.paint()['error'])
        self.h.art.take_flow('picture', pictures.plain('gone.safetensors', '512x512'))
        self.assertIn('Value not in list', self.paint()['error'])

    def test_let_go_while_it_is_made(self):
        m = self.maker()
        self.h.art.set({'make': True, 'url': m.url})
        x = self.h.art.begin(self.pid, '#long and slow')
        t0 = time.time()
        while not m.jobs and time.time() - t0 < 5:
            time.sleep(0.02)
        self.h.art.do(x['id'], 'let go')
        while self.h.art.busy and time.time() - t0 < 5:
            time.sleep(0.02)
        self.assertEqual((self.h.art.all(), self.h.art.busy, next(iter(m.jobs.values()))['stopped']), ([], False, True))
        self.assertIn('/interrupt', [s['path'] for s in m.seen])

    def test_a_service(self):
        m = self.maker('service', key='a-long-word')
        with self.assertRaisesRegex(ValueError, 'address'):
            self.h.art.set({'make': True})
        s = self.h.art.set({'make': True, 'url': m.url})
        self.assertIn('wants a key', s['check']['picture']['words'])
        s = self.h.art.set({'key': 'a-long-word'})
        self.assertEqual((s['check']['picture']['ok'], s['check']['picture']['models'], s['has_key']), (True, ['painter-image-1'], True))
        self.assertNotIn('a-long-word', json.dumps(s))
        self.assertEqual((self.paint()['state'], self.paint('#sizeless')['state'], self.paint('#link')['state']), ('done', 'done', 'done'))
        sent = [x['body'] for x in m.seen if x['path'].endswith('/generations')]
        self.assertEqual((sent[0]['model'], sent[0]['size'], 'size' in sent[2]), ('painter-image-1', '1024x1024', False))
        no = self.paint('#no')['error']
        self.assertIn('safety system', no)
        self.assertNotIn('sk-abc', no)
        self.assertIn('no picture', self.paint('#words')['error'])
        for bad in ('http://192.0.2.7/x.png', 'https://127.0.0.2/x.png', 'file:///etc/passwd'):
            self.assertIn('not to be trusted', self.paint(f'#where {bad}')['error'], bad)
        self.h.art.set({'url': 'http://127.0.0.1:9/v1'})
        self.assertFalse(self.h.art.state()['has_key'], 'a key belongs to its address')

    def test_a_film_from_a_service_with_its_own_address(self):
        a, b = self.maker(), self.maker('service', key='film-word')
        s = self.h.art.set({'make': True, 'url': a.url, 'film_url': b.url, 'film_key': 'film-word'})
        self.assertEqual((s['may']['film'], s['check']['film']['models']), (True, ['house-video-1']))
        self.assertEqual(self.paint('waves', 'film')['file'][-4:], '.mp4')
        self.assertEqual(next(x['body'] for x in b.seen if x['path'] == '/v1/videos'), {'model': 'house-video-1', 'prompt': 'waves'})
        self.paint()
        self.assertFalse([x for x in a.seen if x['auth']], 'the key for films is not shown to the maker of pictures')

    def test_the_web_ui_and_a_stranger(self):
        self.h.art.set({'make': True, 'url': self.maker('webui').url})
        self.assertEqual(self.paint()['state'], 'done')
        p = standin_house.start('ollama')
        self.addCleanup(p.server_close)
        self.addCleanup(p.shutdown)
        self.assertIn('makes no pictures', self.h.art.set({'url': f'http://127.0.0.1:{p.port}'})['check']['picture']['words'])

    def test_a_service_on_the_internet_wants_a_name(self):
        m = self.maker('service')
        was, pictures.at_home = pictures.at_home, lambda url: False
        try:
            self.assertIn('Choose one', self.h.art.set({'make': True, 'url': m.url})['check']['picture']['words'])
            self.assertTrue(self.h.art.set({'model': 'painter-image-1'})['check']['picture']['ok'])
        finally:
            pictures.at_home = was

    def test_a_stop_in_the_middle(self):
        self.h.art.settings.set('art', make=True, url='http://127.0.0.1:9')
        self.h.art.busy = True                                                   # nobody works
        x = self.h.art.begin(self.pid, 'a harbour')
        h = House(self.home)
        h.art.pick_up()
        self.assertIn('stopped', h.art.one(x['id'])['error'])

    def test_the_search_finds_them(self):
        doors = {m.server_address[1]: '' for m in (self.maker(), self.maker('webui'), self.maker('service'), self.maker(models=[]))}
        p = standin_house.start('vllm')
        self.addCleanup(p.server_close)
        self.addCleanup(p.shutdown)
        got = search.find(self.h.settings, 'art', 'here', {**doors, p.port: ''}, [])['found']
        self.assertEqual([(f['who'], len(f['models'])) for f in got], [('comfyui', 2), ('webui', 1), ('', 2), ('comfyui', 0)])
        self.assertIn('workflow', got[3]['words'])


class InTheWorld(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        pictures.KNOWN.clear()
        cls.home, cls.model, cls.maker = Path(tempfile.mkdtemp(prefix='stone-test-')), standin_model.start(), standin_art.start()
        cls.web = serve(cls.home, 0)
        threading.Thread(target=cls.web.serve_forever, daemon=True).start()
        cls.h, cls.w = cls.web.house, Running.__new__(Running)
        cls.w.port = cls.web.server_address[1]
        cls.w.post('/x/begin/ai', {'base_url': cls.model.url})
        cls.pid = next(iter(cls.h.personas.all()))

    @classmethod
    def tearDownClass(cls):
        for s in (cls.web, cls.model, cls.maker):
            s.shutdown()
            s.server_close()
        shutil.rmtree(cls.home, True)

    def ended(self, aid):
        for _ in range(400):
            x = self.w.get('/x/art/' + aid)
            if x['state'] in ('done', 'failed'):
                return x
            time.sleep(0.02)
        self.fail('it never ended')

    def test_1_nothing_while_it_is_off(self):
        sid = self.h.store.new_session(self.pid)
        out = self.w.say(self.pid, sid, 'Please paint me: a boat')
        self.assertNotIn('art', [n for n, _ in out])
        self.assertNotIn('[[picture', self.model.seen[-1]['body']['messages'][0]['content'])
        self.assertIn('Your world, Art', self.w.post('/x/art/make', {'words': 'a boat'}, want=400)['error'])
        self.assertEqual(self.w.get('/x/overlay'), {'scopes': {}})

    def test_2_asked_for_in_a_talk(self):
        self.w.post('/x/art', {'make': True, 'url': self.maker.url})
        sid = self.h.store.new_session(self.pid)
        out = self.w.say(self.pid, sid, 'Please paint me: a boat called Marigold at dusk')
        x = next(d for n, d in out if n == 'art')
        done = next(d for n, d in out if n == 'done')
        self.assertNotIn('[[', done['content'])
        self.assertEqual((x['words'], x['from'], x['session'], x['hung']), ('a boat called Marigold at dusk', 'talk', sid, False))
        self.assertEqual(self.ended(x['id'])['state'], 'done')
        code, data, head = self.w.ask('GET', f'/x/art/{x["id"]}/file', raw=True)
        self.assertEqual((code, data[:4], head['Content-Type'], head['X-Content-Type-Options']), (200, b'\x89PNG', 'image/png', 'nosniff'))
        code, part, head = self.w.ask('GET', f'/x/art/{x["id"]}/file', head={'Range': 'bytes=0-3'}, raw=True)
        self.assertEqual((code, part, head['Content-Range']), (206, b'\x89PNG', f'bytes 0-3/{len(data)}'))
        self.assertEqual(self.w.ask('GET', f'/x/art/{x["id"]}/file', head={'Range': 'bytes=999999999-'}, raw=True)[0], 416)
        self.assertEqual([p['id'] for p in self.w.get('/x/art?session=' + sid)['pieces']], [x['id']])
        self.w.say(self.pid, sid, 'And now?')
        self.assertIn('a boat called Marigold at dusk', self.model.seen[-1]['body']['messages'][0]['content'].split(art.MADE)[1])
        # hung in the temple when the person wants it
        self.assertEqual(self.w.get('/x/overlay'), {'scopes': {}})
        self.w.post('/x/art/' + x['id'], {'do': 'hang'})
        e = self.w.get('/x/overlay')['scopes']['temple:' + self.pid]['exhibits'][0]
        self.assertEqual((e['kind'], e['media']), ('painting', f'/x/art/{x["id"]}/file'))
        again = self.w.post('/x/art/' + x['id'], {'do': 'again'})
        self.ended(again['id'])
        self.w.post('/x/art/' + x['id'], {'do': 'let go'})
        self.assertEqual(self.w.ask('GET', f'/x/art/{x["id"]}')[0], 404)
        self.assertFalse(list((self.h.store.data / 'art').glob(x['id'] + '*')))

    def test_3_a_task(self):
        t = self.w.post('/x/tasks', {'persona': self.pid, 'words': '#paint: the bridge over the weir'})
        for _ in range(300):
            t = next(x for x in self.w.get('/x/tasks')['tasks'] if x['id'] == t['id'])
            if t['state'] in ('done', 'failed'):
                break
            time.sleep(0.02)
        self.assertEqual(t['state'], 'done', t)
        self.assertEqual(self.ended(t['art'][0])['words'], 'the bridge over the weir')

    def test_4_a_dream_leaves_one_behind(self):
        self.w.post('/x/art', {'make': True, 'url': self.maker.url})
        self.w.say(self.pid, self.h.store.new_session(self.pid), 'The water came from above, and I looked for it below.')
        d = self.h.dreams.dream(self.pid)
        self.assertEqual(d['state'], 'done', d)
        self.assertNotIn('[[', d['words'])
        x = self.ended(d['art'])
        self.assertIn('one window is lit', x['words'])
        e = self.w.get('/x/overlay')['scopes']['temple:' + self.pid]['exhibits'][0]
        self.assertEqual((e['id'], e['title'][:8]), ('art-' + x['id'], 'A dream,'))
        self.assertTrue(all(s['kind'] in ('stone', 'doubt', 'better', 'melt') for s in self.w.get('/x/sparks')['sparks']))
        # an agent that dreamed with them may say what it looked like; without that the dream's own words must do
        t = self.h.dreams.told(self.pid, 'I dreamed of a bridge that nobody had built.', None, 'Ada', 'A bridge of light')
        self.assertEqual(self.ended(t['art'])['words'], 'A bridge of light')
        self.assertIn('nobody had built', self.ended(self.h.dreams.told(self.pid, 'I dreamed of a bridge that nobody had built.', None, 'Ada')['art'])['words'])
        self.w.post('/x/art', {'dreams': ''})
        self.assertNotIn('art', self.h.dreams.told(self.pid, 'I dreamed of nothing that one could see.', None, 'Ada'))

    def test_6_the_trial_asks_for_one_and_paints_nothing(self):
        self.w.post('/x/art', {'make': True, 'url': self.maker.url})
        n, said = len(self.maker.jobs), io.StringIO()
        with contextlib.redirect_stdout(said):
            trial(self.home, self.pid)
        self.assertIn('works    a picture is asked for: “a harbour in winter', said.getvalue())
        self.assertEqual((len(self.maker.jobs), len(self.w.get('/x/art')['pieces'])), (n, len(self.h.art.all())))

    def test_5_who_may_ask(self):
        self.assertEqual(self.w.ask('POST', '/x/art/make', {'words': 'a boat'}, {'Origin': 'http://somewhere.example'})[0], 403)
        self.assertEqual(self.w.ask('GET', '/x/art/../../settings.toml/file', raw=True)[0], 404)
        self.assertEqual(self.w.post('/x/art', {'url': 'javascript:1'}, want=400)['error'][:10], 'An address')
        self.assertIn('Export Workflow', self.w.post('/x/art/workflow', {'kind': 'picture', 'workflow': {'nodes': []}}, want=400)['error'])


class Papers(unittest.TestCase):
    def test_the_list_and_the_guide_say_the_same(self):
        d, guide = json.loads((ROOT / 'web/js/stone/minds.json').read_text('utf-8')), (ROOT / 'docs/ART.md').read_text('utf-8')
        for m in d['arts']:
            self.assertIn(f'`{m["url"]}`', guide, m['name'])


if __name__ == '__main__':
    unittest.main()
