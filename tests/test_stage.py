"""Music Hall recordings: loopback only, synthetic data, disposable worlds."""
import http.client
from pathlib import Path
import tempfile
import unittest

from test_world import Running, settings
from server.stage import Stage, Refused


class MusicHall(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.settings = settings.Settings(self.home)

    def start(self):
        self.world = Running(self.home)
        self.addCleanup(self.world.stop)
        return self.world

    def put(self, track, data, start=0, total=None, **extra):
        c = http.client.HTTPConnection('127.0.0.1', self.world.port, timeout=10)
        try:
            span = f'bytes {start}-{start + len(data) - 1}/{total or len(data)}'
            c.request('POST', track, data, {'Content-Type': 'application/octet-stream', 'Content-Range': span, **extra})
            r = c.getresponse()
            r.read()
            return r.status
        finally:
            c.close()

    def test_closed(self):
        self.settings.set('world', realms=['library'])
        w = self.start()
        self.assertFalse(w.get('/x/meta')['switches']['keys'])
        self.assertEqual(w.ask('GET', '/x/stage')[0], 404)
        w.post('/x/stage', {'do': 'lay', 'title': 'Test', 'seconds': 1}, want=404)
        self.assertEqual(self.put('/x/stage/rc-12345678/notes.json', b'{}'), 404)
        self.assertFalse((self.settings.data / 'stage').exists())

    def test_keep_play_rename_album_theme_drop(self):
        w = self.start()
        self.assertIn('musichall', w.get('/x/begin')['world']['realms'])
        self.assertTrue(w.get('/x/meta')['switches']['keys'])
        self.assertEqual(w.get('/x/stage')['records'], [])
        self.assertFalse((self.settings.data / 'stage').exists())
        rec = w.post('/x/stage', {'do': 'lay', 'title': 'Test', 'seconds': 1})['id']
        base = '/x/stage/' + rec + '/'
        track = base + 'sound.wav'
        wav = b'RIFF0000WAVE'
        self.assertEqual(self.put(track, wav, Origin='https://example.org'), 403)
        self.assertEqual(self.put(track, b'not WAV'), 415)
        self.assertEqual(self.put(track, wav, total=15), 200)
        self.assertEqual(self.put(track, b'x', 14, 15), 409)
        self.assertEqual(self.put(track, b'abc', 12, 15), 200)
        self.assertEqual(w.ask('GET', track)[0], 404)
        self.assertEqual(w.get('/x/stage')['records'], [])
        w.post('/x/stage', {'do': 'done', 'id': rec}, want=409)
        self.assertEqual(self.put(base + 'cover.jpg', b'\xff\xd8\xfftest'), 200)
        self.assertEqual(self.put(base + 'notes.json', b'{bad'), 400)
        self.assertEqual(self.put(base + 'notes.json', b'{"notes":[]}'), 200)
        w.post('/x/stage', {'do': 'done', 'id': rec})
        self.assertEqual(self.put(track, wav), 409)
        self.assertEqual(self.put(base + 'film.mp4', b'0000ftyp'), 200)
        code, data, headers = w.ask('GET', track, head={'Range': 'bytes=12-14'}, raw=True)
        self.assertEqual((code, data, headers['Content-Type']), (206, b'abc', 'audio/wav'))
        self.assertEqual(w.ask('GET', base + 'info.json')[0], 404)
        w.post('/x/stage', {'do': 'name', 'id': rec, 'title': 'Chords'})
        album = w.post('/x/stage', {'do': 'album', 'songs': [rec], 'title': 'One'})['id']
        w.post('/x/stage', {'do': 'theme', 'kind': 'album', 'place': 'plaza', 'id': album})
        kept = Stage(self.settings).all()
        self.assertEqual(kept['records'][0]['title'], 'Chords')
        self.assertEqual(kept['themes']['plaza']['id'], album)
        w.post('/x/stage', {'do': 'drop', 'id': rec})
        shelf = w.get('/x/stage')
        self.assertEqual((shelf['records'], shelf['albums'], shelf['themes']), ([], [], {}))
        self.assertEqual(w.ask('GET', track)[0], 404)

    def test_chunk_limits(self):
        stage = Stage(self.settings, spare=0, most=14)
        rec = stage.do({'do': 'lay', 'title': 'Notes', 'seconds': 1})['id']
        stage.most += stage.used()
        stage.upload(rec, 'sound.wav', 'bytes 0-11/14', b'RIFF0000WAVE')
        for span in ['bytes 12-13/14', 'bytes 12-12/15', 'bytes 12-12/12', '']:
            with self.assertRaises(Refused):
                stage.upload(rec, 'sound.wav', span, b'x')
