"""Kept blackboard pages, in temporary worlds only: python3 tests/test_study.py"""
import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from test_world import Running
from server import backup, study
from server.app import House

URL = '/x/study'
PUT = {'do': 'page.put', 'lines': ['write First words']}


class Study(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.folder = self.home / 'data' / 'study'

    def start(self):
        world = Running(self.home)
        self.addCleanup(world.stop)
        return world

    def test_empty_then_keep(self):
        w = self.start()
        self.assertIs(w.get('/x/meta')['switches']['study'], True)
        empty = w.get(URL)
        self.assertEqual(empty, {'pages': [], 'forms': [], 'walls': [], 'rev': empty['rev']})
        self.assertEqual(w.ask('GET', URL + '/bp-12345678')[0], 404)
        self.assertEqual(w.ask('POST', URL, PUT, {'Origin': 'https://example.org'})[0], 403)
        self.assertFalse(self.folder.exists())
        lines = ['write  Hello\tworld', '  # A\u200b test (blue)', '  ', 'arrow 2 3', 'image missing', 'math: x²', 'label 3 4']
        stroke = {'col': 'b', 'pts': [-5, 20.16, 310, 150], 'extra': 'not kept'}
        saved = w.post(URL, {'do': 'page.put', 'by': 'agent', 'who': 'guide', 'lines': lines, 'hand': [stroke],
                             'from': {'persona': 'guide', 'at': 12.8, 'session': 'not kept'}, 'session': 'not kept'})
        self.assertTrue(saved['ok'])
        self.assertEqual(saved['left_out'], 3)
        item = saved['page']
        self.assertRegex(item['id'], r'^bp-[0-9a-f]{8}$')
        self.assertEqual(item, {'id': item['id'], 'at': item['at'], 'name': 'A test', 'rev': 1, 'by': 'human', 'who': 'guide',
                                'lines': 3, 'hand': 1, 'from': {'persona': 'guide', 'at': 12}})
        index = w.get(URL)
        self.assertEqual(index['pages'], [item])
        self.assertNotEqual(index['rev'], empty['rev'])
        self.assertEqual(index, w.get(URL))
        page = w.get(URL + '/' + item['id'])
        self.assertEqual(page, {**item, 'spec': study.SPEC, 'lines': ['write Hello world', '# A test (blue)', 'math: x²'],
                                'hand': [{'col': 'b', 'pts': [0, 20.2, 300, 100]}]})
        path = self.folder / (item['id'] + '.json')
        self.assertEqual(json.loads(path.read_bytes()), page)
        if os.name != 'nt':
            self.assertEqual(self.folder.stat().st_mode & 0o777, 0o700)
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)

    def test_edit_rename_remove(self):
        w = self.start()
        first = w.post(URL, PUT)['page']
        self.assertEqual(first['name'], 'First words')
        pid = first['id']
        edit = {'do': 'page.put', 'id': pid, 'lines': [], 'hand': [{'col': 'x', 'pts': [1, 2, 3, 4]}]}
        w.post(URL, edit, want=409)
        w.post(URL, {**edit, 'rev': True}, want=409)
        with ThreadPoolExecutor(2) as pool:
            replies = list(pool.map(lambda _: w.ask('POST', URL, {**edit, 'rev': 1})[0], range(2)))
        self.assertEqual(sorted(replies), [200, 409])
        second = w.get(URL)['pages'][0]
        self.assertEqual(second, {**first, 'rev': 2, 'at': second['at'], 'lines': 0, 'hand': 1})
        rename = {'do': 'page.name', 'id': pid, 'name': '  \x00\u202e\t'}
        w.post(URL, rename, want=400)
        named = w.post(URL, {**rename, 'name': ' \u202e' + 'A' * 80})['page']
        self.assertEqual(named, {**second, 'name': 'A' * 60, 'rev': 3})
        self.assertEqual(w.get(URL)['pages'], [named])
        self.assertEqual(w.get(URL + '/' + pid)['hand'], edit['hand'])
        remove = {'do': 'page.remove', 'id': pid}
        self.assertEqual(w.post(URL, remove), {'ok': True, 'removed': pid})
        w.post(URL, remove, want=404)
        self.assertEqual(w.ask('GET', URL + '/' + pid)[0], 404)
        self.assertEqual(w.get(URL)['pages'], [])
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_limits_and_invalid_input(self):
        w = self.start()
        for bad in ({'do': 'unknown'}, {'lines': []}, {'lines': ['math', 'arrow']}, {'lines': [1]}, {'lines': 'hello'},
                    {'who': '../x'}, {'from': {'persona': 'test', 'at': False}}, {'from': {'persona': '?', 'at': 12}},
                    {'hand': [{'pts': [0, 0, 1, 1], 'col': 'other'}]}, {'hand': [{'pts': [0, 1, 2], 'col': 'r'}]},
                    {'hand': [{'pts': [0, True, 1, 2], 'col': 'w'}]}, {'hand': [{'pts': [0, 1, 2, float('inf')], 'col': 'y'}]}):
            with self.subTest(bad=bad):
                w.post(URL, {**PUT, **bad}, want=400)
        w.post(URL, {**PUT, 'lines': ['x'] * 481}, want=413)
        w.post(URL, {**PUT, 'hand': [{}] * 401}, want=413)
        w.post(URL, {**PUT, 'name': 'x' * study.BODY}, want=413)
        self.assertEqual(w.ask('GET', URL + '/..%2Fother')[0], 404)
        w.post(URL, {'do': 'page.remove', 'id': '../other'}, want=404)
        self.assertFalse(self.folder.exists())
        saved = w.post(URL, {**PUT, 'lines': ['a' * 170] * 122})
        self.assertEqual(saved['left_out'], 2)
        self.assertEqual(w.get(URL + '/' + saved['page']['id'])['lines'], ['a' * 160] * 120)

    def test_corruption_and_links(self):
        w = self.start()
        pid = w.post(URL, PUT)['page']['id']
        page = w.get(URL + '/' + pid)
        self.assertEqual(len(w.get(URL)['pages']), 1)
        path = self.folder / (pid + '.json')
        for raw in (b'broken', json.dumps({**page, 'session': 'unexpected'}).encode(), b'x' * (study.FILE + 1)):
            path.write_bytes(raw)
            self.assertEqual(w.get(URL)['unread'], 1)
            self.assertEqual(w.get(URL)['pages'], [])
            self.assertEqual(w.ask('GET', URL + '/' + pid)[0], 500)
            w.post(URL, {**PUT, 'id': pid, 'rev': 1}, want=500)
            self.assertEqual(path.read_bytes(), raw)
        if os.name != 'nt':
            target = self.home / 'outside'
            target.write_text(json.dumps(page))
            path.unlink()
            path.symlink_to(target)
            self.assertEqual(w.get(URL)['unread'], 1)
            self.assertEqual(w.ask('GET', URL + '/' + pid)[0], 500)
            self.folder.rename(self.home / 'other')
            self.folder.symlink_to(self.home / 'other', target_is_directory=True)
            w.post(URL, PUT, want=500)
            self.assertEqual(list((self.home / 'other').iterdir()), [self.home / 'other' / path.name])

    def test_storage_limits_and_failed_write(self):
        store = study.Store(self.folder)
        pid = store.act(PUT)['page']['id']
        before = store.get(pid)
        with patch.object(study, 'PAGES', 1):
            with self.assertRaises(study.Refused) as full:
                store.act(PUT)
            self.assertEqual(full.exception.code, 409)
        with self.assertRaises(study.Refused) as big:
            store.act({**PUT, 'id': pid, 'rev': 1, 'lines': ['🌱' * 160] * 120})
        self.assertEqual(big.exception.code, 413)
        with patch('server.study.os.replace', side_effect=OSError):
            with self.assertRaises(OSError):
                store.act({'do': 'page.name', 'id': pid, 'name': 'Changed'})
        self.assertEqual(store.get(pid), before)
        self.assertEqual(list(self.folder.parent.glob('.study-*')), [])

    def test_world_and_backup(self):
        h = House(self.home)
        with patch.object(h.study, 'clock', side_effect=[10, 20]):
            first = h.study.act(PUT)['page']
            second = h.study.act({**PUT, 'lines': ['arrow from (2, 3) to (4, 5)', 'picture wave']})['page']
        self.assertEqual(h.study.heads()['pages'], [second, first])
        other = House(self.home / 'other')
        self.assertEqual(other.study.heads()['pages'], [])
        with self.assertRaises(study.Refused):
            other.study.get(first['id'])
        archive = h.backups.make()
        ready = backup.lay_ready(other.settings, archive, lambda **kw: None)
        restored = study.Store(ready / 'new' / 'data' / 'study')
        self.assertEqual(restored.heads(), h.study.heads())
        self.assertEqual(restored.get(second['id']), h.study.get(second['id']))


if __name__ == '__main__':
    unittest.main()
