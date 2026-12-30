#!/usr/bin/env python3
"""Voices without a graphics card:   python3 tests/test_voice.py        (about ten seconds, nothing leaves the computer)

The real voice server with a stand-in for its models (standin_voice.py), and a real world that speaks and listens through it.  What the models themselves
do can only be tried on a card: docs/VOICE.md, "Trying it"."""
from __future__ import annotations

import base64
import http.client
import io
import json
import re
import shutil
import socket
import stat
import sys
import tempfile
import threading
import time
import tomllib
import unittest
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import standin_voice  # noqa: E402
from test_world import Running  # noqa: E402

from server import pack, settings, voice  # noqa: E402

vs = standin_voice.stack


def wav(seconds=3.0, rate=24000, channels=1) -> bytes:
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(channels), w.setsampwidth(2), w.setframerate(rate)
        w.writeframes(b'\x10\x00' * int(seconds * rate) * channels)
    return out.getvalue()


def ask(url, method, path, body=None, head=None):
    host = url.split('//')[1].split('/')[0]
    c = http.client.HTTPConnection(host, timeout=20)
    c.request(method, path, json.dumps(body) if isinstance(body, dict) else body, {'Content-Type': 'application/json', **(head or {})} if method == 'POST' else head or {})
    r = c.getresponse()
    data = r.read()
    c.close()
    return r.status, data, r.headers


def until(f, seconds=8):
    t = time.time()
    while time.time() - t < seconds:
        if x := f():
            return x
        time.sleep(0.05)
    raise AssertionError('it did not happen in time')


SAMPLE = 'data:audio/wav;base64,' + base64.b64encode(wav()).decode()


class TheStack(unittest.TestCase):
    def up(self, **k):
        s = standin_voice.start(**k)
        self.addCleanup(s.server_close), self.addCleanup(s.shutdown)
        return s

    def test_it_speaks_in_pieces_and_whole(self):
        s = self.up()
        code, pcm, head = ask(s.url, 'POST', '/v1/audio/speech', {'input': 'A  plan\nbreaks.', 'ref_audio': SAMPLE, 'ref_text': 'one two', 'language': 'de', 'response_format': 'pcm', 'stream': True})
        self.assertEqual((code, head['X-Audio-Sample-Rate'], len(pcm) % 2), (200, '24000', 0))
        self.assertGreater(len(pcm), 24000)
        self.assertEqual(s.engine.said[-1], {'text': 'A plan breaks.', 'language': 'German', 'sample': 3.0, 'said': 'one two'})
        code, data, _ = ask(s.url, 'POST', '/v1/audio/speech', {'input': 'A plan breaks.', 'ref_audio': SAMPLE})
        self.assertEqual((code, data[:4]), (200, b'RIFF'))

    def test_it_says_plainly_what_is_wrong(self):
        s = self.up()
        for body, code, words in (({'input': ''}, 400, 'nothing to say'), ({'input': 'x'}, 400, 'no voices of its own'), ({'input': 'x' * 2000, 'ref_audio': SAMPLE}, 413, 'at most'),
                                  ({'input': 'x', 'ref_audio': 'http://127.0.0.1/a.wav'}, 400, 'the sample itself'), ({'input': 'x', 'ref_audio': 'file:///etc/passwd'}, 400, 'the sample itself'),
                                  ({'input': 'x', 'ref_audio': 'data:audio/wav;base64,' + base64.b64encode(wav(40)).decode()}, 413, 'seconds at most'),
                                  ({'input': 'x', 'ref_audio': 'data:audio/wav;base64,' + base64.b64encode(wav(channels=2)).decode()}, 400, 'one channel'),
                                  ({'input': 'x', 'task_type': 'VoiceDesign'}, 400, 'describe the voice'), ({'input': 'x', 'ref_audio': SAMPLE, 'response_format': 'mp3'}, 400, 'pcm or wav')):
            got, data, _ = ask(s.url, 'POST', '/v1/audio/speech', body)
            self.assertEqual(got, code, data)
            self.assertIn(words, json.loads(data)['error']['message'])

    def test_a_key_and_no_web_pages(self):
        s = self.up(key='hush-41')
        self.assertEqual(json.loads(ask(s.url, 'GET', '/health')[1]), {'stone_voice': 1, 'locked': True})
        self.assertEqual(ask(s.url, 'GET', '/v1/models')[0], 401)
        self.assertEqual(ask(s.url, 'POST', '/v1/parts', {}, {'Authorization': 'Bearer loud'})[0], 401)
        self.assertEqual(ask(s.url, 'GET', '/v1/models', head={'Authorization': 'Bearer hush-41'})[0], 200)
        self.assertEqual(ask(s.url, 'GET', '/health', head={'Authorization': 'Bearer hush-41', 'Origin': 'http://elsewhere.example'})[0], 403)

    def test_parts_wake_and_sleep_and_make_room(self):
        s = self.up(card_gb=8.0, others_gb=1.0)                                   # room for speaking and listening, not for the designer beside them
        health = lambda: json.loads(ask(s.url, 'GET', '/health')[1])
        self.assertEqual({p: v['state'] for p, v in health()['parts'].items()}, dict.fromkeys(vs.PARTS, 'asleep'))
        ask(s.url, 'POST', '/v1/parts', {'speak': True, 'listen': True})
        until(lambda: s.engine.awake == {'speak', 'listen'})
        h = until(lambda: (x := health())['parts']['listen']['state'] == 'awake' and x)
        self.assertEqual((h['parts']['speak']['mb'], h['parts']['listen']['mb'], h['card']['free_mb']), (3300, 1500, 8192 - 1024 - 4800))
        ask(s.url, 'POST', '/v1/audio/speech', {'input': 'Good evening.', 'ref_audio': SAMPLE})
        h = health()
        self.assertEqual((h['parts']['speak']['mb'], h['parts']['listen']['mb'], h['card']['free_mb']), (3500, 1500, 8192 - 1024 - 5000), 'it says what a part takes when it works')
        code, data, _ = ask(s.url, 'POST', '/v1/audio/speech', {'input': 'Good evening.', 'task_type': 'VoiceDesign', 'instructions': 'old and kind'})
        self.assertEqual((code, data[:4], s.engine.awake), (200, b'RIFF', {'design'}))
        ask(s.url, 'POST', '/v1/audio/speech', {'input': 'Good evening.', 'ref_audio': SAMPLE})
        self.assertEqual(s.engine.awake, {'speak'})                               # the designer went to sleep for it
        ask(s.url, 'POST', '/v1/parts', {'speak': False})
        self.assertEqual(s.engine.awake, set())

    def test_the_last_of_the_memory_is_given_back(self):
        with mock.patch.multiple(vs, TICK=0.05, RENEW=0.2):
            s, anew = self.up(), []
            s.stack.renew = lambda: anew.append(set(s.engine.awake))
            time.sleep(0.5)
            self.assertEqual(anew, [], 'nothing was awake yet, so there is nothing to give back')
            ask(s.url, 'POST', '/v1/audio/speech', {'input': 'Good evening.', 'ref_audio': SAMPLE})
            time.sleep(0.5)
            self.assertEqual(anew, [], 'not while a part is awake')
            ask(s.url, 'POST', '/v1/parts', {'speak': False})
            until(lambda: anew)
            self.assertEqual(anew[0], set())
            s.stack.renew = None

    def test_a_small_card_is_told_beforehand(self):
        s = self.up(card_gb=4.0, others_gb=0.5)
        code, data, _ = ask(s.url, 'POST', '/v1/audio/speech', {'input': 'Good evening.', 'task_type': 'VoiceDesign', 'instructions': 'old and kind'})
        self.assertEqual(code, 507)
        self.assertIn('needs about 6.0 GB, 3.5 GB are free', json.loads(data)['error']['message'])
        self.assertEqual(ask(s.url, 'POST', '/v1/audio/speech', {'input': 'Good evening.', 'ref_audio': SAMPLE})[0], 200)
        s = self.up(card_gb=0)
        self.assertIn('No NVIDIA card', json.loads(ask(s.url, 'POST', '/v1/audio/speech', {'input': 'x', 'ref_audio': SAMPLE})[1])['error']['message'])

    def test_whoever_leaves_stops_the_work(self):
        s = self.up(pace=0.05)
        c = http.client.HTTPConnection(s.url.split('//')[1].split('/')[0], timeout=5)
        c.request('POST', '/v1/audio/speech', json.dumps({'input': 'x' * 1000, 'ref_audio': SAMPLE, 'response_format': 'pcm', 'stream': True}), {'Content-Type': 'application/json'})
        c.getresponse().read(2000)
        c.sock and c.sock.shutdown(socket.SHUT_RDWR)
        c.close()
        until(lambda: s.engine.closed == 1)
        until(lambda: s.stack.worker.waiting == 0)

    def test_the_numbers_are_the_same_on_both_sides(self):
        self.assertEqual(vs.ABOUT_MB, voice.ABOUT_MB)
        text = (ROOT / 'docs/VOICE.md').read_text('utf-8') + (ROOT / 'settings.example.toml').read_text('utf-8')
        for mb in vs.ABOUT_MB.values():
            self.assertRegex(text, rf'\b{re.escape(f"{mb / 1024:g}")} GB')


class Other(BaseHTTPRequestHandler):
    """A voice server of somebody else's: voices with names, no /health, and it sends a WAV although pcm was asked for."""
    seen: list = []

    def log_message(self, *a):
        pass

    def out(self, code, body, kind='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.out(200, b'{"data": [{"id": "tiny-voice"}]}') if self.path == '/v1/models' else self.out(404, b'no')

    def do_POST(self):
        raw = self.rfile.read(int(self.headers['Content-Length']))
        self.seen.append((self.path, raw))
        if self.path.endswith('speech'):
            return self.out(200, wav(1), 'audio/wav')
        self.out(200, json.dumps({'text': 'language English<asr_text> Hello  there.'}).encode())


class ArchiveVoice(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        config = settings.Settings(Path(tmp.name))
        config.set('world', packs=['companions'])
        self.v = voice.Voice(config, pack.Personas(config))
        self.choice = {'kind': 'archive', 'source': voice.ARCHIVE['source']}
        self.v.check = lambda *args: {}

    def test_only_the_shipped_einstein_can_select_the_fixed_recording(self):
        with mock.patch.object(voice, 'einstein_sample') as fetch:
            rows = self.v.state()['personas']
            self.assertEqual([p['id'] for p in rows if 'archive' in p], ['einstein'])
            for who, extra in [('tesla', {}), ('einstein', {'source': 'another'}), ('einstein', {'wav': SAMPLE})]:
                with self.assertRaises(ValueError):
                    self.v.keep(who, {**self.choice, **extra})
            with mock.patch.object(self.v.personas, 'get', return_value={'folder': Path('custom/einstein')}):
                with self.assertRaises(ValueError):
                    self.v.keep('einstein', self.choice)
            fetch.assert_not_called()

    def test_source_change_keeps_the_previous_voice(self):
        self.v.keep('einstein', {'kind': 'named', 'name_there': 'custom'})
        with mock.patch.object(voice.shutil, 'which', return_value='ffmpeg'), \
                mock.patch.object(voice.OPEN, 'open', return_value=io.BytesIO(b'wrong version')), \
                mock.patch.object(voice.subprocess, 'run') as decode:
            with self.assertRaisesRegex(ValueError, 'changed'):
                self.v.keep('einstein', self.choice)
            decode.assert_not_called()
        self.assertEqual(self.v.of('einstein')['name_there'], 'custom')

    def test_archive_sample_and_credit_stay_in_the_world(self):
        with mock.patch.object(voice, 'einstein_sample', return_value=wav(14.9)):
            self.v.keep('einstein', self.choice)
        v = self.v.of('einstein')
        self.assertTrue(self.v.has('einstein'))
        self.assertEqual(v['kind'], 'archive')
        self.assertEqual(v['sample'].read_bytes(), wav(14.9))
        label = tomllib.loads((self.v.folder('einstein') / 'voice.toml').read_text('utf-8'))
        self.assertEqual({k: label[k] for k in voice.ARCHIVE}, voice.ARCHIVE)
        self.assertNotIn('said', label)
        self.v.forget('einstein')
        self.assertFalse(v['sample'].exists())
        self.assertEqual(self.v.of('einstein')['kind'], 'described')


class TheWorld(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-voice-'))
        self.addCleanup(shutil.rmtree, self.home, True)
        self.voice = standin_voice.start()
        self.addCleanup(self.voice.server_close), self.addCleanup(self.voice.shutdown)
        self.w = Running(self.home)
        self.addCleanup(self.w.stop)
        self.w.post('/x/begin/world', {'packs': ['starter']})

    def hear(self, data, kind='audio/wav', who='tobren'):
        code, raw, _ = ask(f'http://127.0.0.1:{self.w.port}', 'POST', f'/api/voice/{who}/listen', data, {'Content-Type': kind})
        return code, json.loads(raw)

    def test_from_silence_to_a_talk(self):
        w, e = self.w, self.voice.engine
        self.assertEqual(w.get('/api/voice/persona/tobren'), {'enabled': False, 'listen': {'enabled': False}})
        w.post('/api/voice/tobren/speak', {'text': 'Hello'}, want=503)
        self.assertEqual(self.hear(wav(1, 16000))[0], 503)
        s = w.get('/x/voice')
        self.assertEqual((s['speak'], s['listen'], [p['name'] for p in s['personas']], s['start']), (False, False, [p['name'] for p in w.get('/x/begin')['personas']], voice.START))
        s = w.post('/x/voice', {'speak': True, 'listen': True, 'speak_url': self.voice.url, 'listen_url': self.voice.url + '/'})
        self.assertTrue(s['parts']['speak']['ours'] and s['parts']['design']['ok'])
        self.assertEqual(s['card']['name'], 'Stand-in card')
        until(lambda: e.awake == {'speak', 'listen'})
        i = w.get('/api/voice/persona/tobren')
        self.assertEqual((i['enabled'], i['voice'], i['listen']['enabled']), (False, None, True))                           # one may speak to them, but they have no voice yet

        made = w.post('/x/voice/tobren/design', {'words': 'An old lampwright, low and slow.', 'text': 'Good evening. I have been thinking about your lamp.'})
        self.assertFalse((self.home / 'data/voices').exists(), 'nothing is kept before somebody says so')
        w.post('/x/voice/tobren/keep', {'kind': 'designed', **made})
        self.assertEqual({p.name for p in (self.home / 'data/voices/tobren').iterdir()}, {'voice.toml', 'sample.wav'})
        code, sample, head = ask(f'http://127.0.0.1:{w.port}', 'GET', '/x/voice/tobren/sample')
        self.assertEqual((code, head['Content-Type'], sample), (200, 'audio/wav', base64.b64decode(made['wav'])))
        i = w.get('/api/voice/persona/tobren')
        self.assertEqual((i['enabled'], i['voice']['mode']), (True, 'designed'))

        code, pcm, head = w.ask('POST', '/api/voice/tobren/speak', {'text': 'A plan breaks at its roof.\n'}, raw=True)
        self.assertEqual((code, head['X-Audio-Sample-Rate'], len(pcm) > 20000), (200, '24000', True))
        self.assertEqual((e.said[-1]['text'], e.said[-1]['said']), ('A plan breaks at its roof.', made['text']))
        self.assertEqual(self.hear(wav(2, 16000)), (200, {'text': 'I spoke for 2.0 seconds.', 'secs': 2.0}))
        e.hears = 'Tobrin, is Ivena at home?'                                                                               # the names of those who live here, as they are written here
        self.assertEqual(self.hear(wav(2, 16000))[1]['text'], 'Tobren, is Ivenna at home?')
        e.hears = ''

        w.post('/x/voice', {'speak': False, 'listen': False})
        until(lambda: e.awake == set())                                                                                     # switched off means: the memory is free again
        self.assertFalse(w.get('/api/voice/persona/tobren')['enabled'])

    def test_a_copied_voice_needs_a_yes(self):
        w = self.w
        b = {'kind': 'cloned', 'wav': base64.b64encode(wav(5)).decode(), 'text': 'what I said'}
        self.assertIn('agreed', w.post('/x/voice/ivenna/keep', b, want=400)['error'])
        s = w.post('/x/voice/ivenna/keep', {**b, 'said': 'myself'})
        self.assertEqual(next((p['kind'], p['said']) for p in s['personas'] if p['id'] == 'ivenna'), ('cloned', 'myself'))
        for bad, words in ((wav(0.5), 'too short'), (wav(45), 'too long'), (wav(5, channels=2), 'one channel'), (b'ID3 not a wav', 'could not be read')):
            self.assertIn(words, w.post('/x/voice/ivenna/keep', {**b, 'said': 'myself', 'wav': base64.b64encode(bad).decode()}, want=400)['error'])
        w.post('/x/voice/nobody/keep', {**b, 'said': 'myself'}, want=400)
        s = w.post('/x/voice/ivenna/forget')
        self.assertNotEqual(next(p.get('kind') for p in s['personas'] if p['id'] == 'ivenna'), 'cloned')
        self.assertEqual(list((self.home / 'data/voices/ivenna').iterdir()), [])

    def test_a_server_of_somebody_elses(self):
        Other.seen = []
        o = ThreadingHTTPServer(('127.0.0.1', 0), Other)
        threading.Thread(target=o.serve_forever, daemon=True).start()
        self.addCleanup(o.server_close), self.addCleanup(o.shutdown)
        url, w = f'http://127.0.0.1:{o.server_address[1]}/v1', self.w
        s = w.post('/x/voice', {'speak': True, 'listen': True, 'speak_url': url, 'listen_url': url, 'language': 'German'})
        self.assertEqual((s['parts']['speak']['ok'], s['parts']['speak']['ours'], s['card']), (True, False, s['card']))
        w.post('/x/voice/tobren/keep', {'kind': 'named', 'name_there': 'af_heart'})
        code, pcm, _ = w.ask('POST', '/api/voice/tobren/speak', {'text': 'Hello there'}, raw=True)
        self.assertEqual((code, len(pcm)), (200, 48000), 'the head of the WAV is no sound')
        sent = json.loads(Other.seen[-1][1])
        self.assertEqual((sent['voice'], sent['model'], sent['language'], 'ref_audio' in sent), ('af_heart', 'tiny-voice', 'German', False))
        self.assertEqual(self.hear(wav(1, 16000))[1]['text'], 'Hello there.')
        self.assertIn(b'name="language"\r\n\r\nde\r\n', Other.seen[-1][1])
        self.assertIn(b'tiny-voice', Other.seen[-1][1])
        self.assertFalse([p for p, _ in Other.seen if p.endswith('parts')], 'only our own stack is told what to wake')

    def test_the_key_stays_with_its_address(self):
        locked, w, f = standin_voice.start(key='hush-41'), self.w, self.home / 'secrets/voice.key'
        self.addCleanup(locked.server_close), self.addCleanup(locked.shutdown)
        s = w.post('/x/voice', {'speak': True, 'speak_url': locked.url, 'listen_url': locked.url})
        self.assertIn('wants a key', s['parts']['speak']['words'])
        s = w.post('/x/voice', {'speak': True, 'speak_url': locked.url, 'listen_url': locked.url, 'key': 'hush-41'})
        self.assertEqual((s['parts']['speak']['ok'], s['has_key'], stat.S_IMODE(f.stat().st_mode)), (True, True, 0o600))
        self.assertNotIn('hush-41', json.dumps(s) + (self.home / 'settings.toml').read_text('utf-8'))
        s = w.post('/x/voice', {'speak_url': self.voice.url})
        self.assertEqual((s['has_key'], f.exists()), (False, False))
        self.assertIn('should look like', w.post('/x/voice', {'speak_url': 'ftp://x'}, want=400)['error'])

    def test_who_may_ask(self):
        w = self.w
        w.post('/x/voice', {'listen': True, 'listen_url': self.voice.url, 'speak_url': self.voice.url})
        self.assertEqual(self.hear(b'{}', 'application/json')[0], 415)
        self.assertEqual(self.hear(wav(1), 'text/plain')[0], 415)
        code, _, _ = ask(f'http://127.0.0.1:{w.port}', 'POST', '/api/voice/tobren/listen', None, {'Content-Type': 'audio/wav', 'Content-Length': '3000000'})
        self.assertEqual(code, 413, 'refused by its size alone, before it is read')
        self.assertEqual(self.hear(b'not a wav at all')[0], 400)
        code, _, _ = ask(f'http://127.0.0.1:{w.port}', 'POST', '/api/voice/tobren/listen', wav(1), {'Content-Type': 'audio/wav', 'Origin': 'http://elsewhere.example'})
        self.assertEqual(code, 403)

    def test_an_empty_address_means_the_stack_beside_it(self):
        s = settings.Settings(self.home)
        v = voice.Voice(s, None)
        self.assertEqual({v.base(p) for p in voice.PARTS}, {'http://127.0.0.1:24785/v1'})
        s.inside = True                                                           # in the container the stack is a neighbour with a name: compose.yaml
        self.assertEqual({v.base(p) for p in voice.PARTS}, {'http://voice:24785/v1'})
        s.set('voice', speak_url='http://127.0.0.1:9000/v1/', design_url='http://elsewhere.example/v1')
        self.assertEqual((v.base('speak'), v.base('listen'), v.base('design')), ('http://127.0.0.1:9000/v1', 'http://voice:24785/v1', 'http://elsewhere.example/v1'))

    def test_an_older_settings_file_goes_on(self):
        t = (self.home / 'settings.toml').read_text('utf-8')
        f = self.home / 'old' / 'settings.toml'
        f.parent.mkdir()
        f.write_text(t[:t.index('[voice]')] + t[t.index('[server]'):], 'utf-8')
        s = settings.Settings(f.parent)
        self.assertEqual((s.faults(), s.get('voice', 'speak')), ([], False))
        s.set('voice', speak=True)
        self.assertEqual((s.faults(), s.get('voice', 'speak')), ([], True))


if __name__ == '__main__':
    unittest.main()
