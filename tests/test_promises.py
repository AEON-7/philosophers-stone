"""Test the river with isolated worlds only."""
from pathlib import Path
import tempfile
import unittest

from test_world import Running, settings
from server.promises import Store


class River(unittest.TestCase):
    def start(self, enabled=True):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home = Path(tmp.name)
        config = settings.Settings(home)
        if not enabled:
            config.set('world', realms=['library'])
        w = Running(home)
        self.addCleanup(w.stop)
        return w, config.data / 'promises'

    def test_disabled(self):
        w, folder = self.start(False)
        self.assertEqual(w.ask('GET', '/x/promises')[0], 404)
        w.post('/x/promises', {'do': 'give', 'column': 0, 'text': 'Example'}, want=404)
        self.assertFalse(folder.exists())

    def test_local_only_and_corruption(self):
        w, folder = self.start()
        url = '/x/promises'
        empty = w.get(url)
        self.assertEqual(empty['columns'], [None] * 12)
        self.assertFalse(folder.exists())
        give = {'do': 'give', 'column': 2, 'text': 'Test sentence'}
        w.post(url, {**give, 'column': 12}, want=400)
        w.post(url, give)
        w.post(url, give, want=409)
        w.post(url, {'do': 'again'}, want=409)
        kept = w.post(url, {'do': 'keep', 'column': 2})
        self.assertTrue(kept['columns'][2]['kept'])
        self.assertEqual(Store(folder).said(), kept)
        self.assertEqual(Store(folder.parent / 'separate').said(), empty)
        path = folder / 'kept.json'
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(w.post(url, {'do': 'release', 'column': 2}), empty)
        path.write_bytes(b'broken')
        w.post(url, give, want=500)
        self.assertEqual(path.read_bytes(), b'broken')

    def test_assets(self):
        w, _ = self.start()
        for name in ('stars-all', 'lion-body', 'lion-head', 'lion-face', 'lion-low', 'lion-far'):
            status, data, headers = w.ask('GET', '/assets/thoth/' + name + '.bin', raw=True)
            self.assertEqual(status, 200)
            self.assertEqual(headers['Content-Type'], 'application/octet-stream')
            self.assertEqual(data[:4], b'STAR' if name == 'stars-all' else b'LION')
            self.assertLess(len(data), 1024 * 1024)
