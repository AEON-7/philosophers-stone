"""Local search with synthetic data; no network, GPU or model required."""
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import semantic
from server.app import House


def stone(i, claim, **values):
    return dict({'id': i, 'claim': claim, 'value': {'value': i}, 'persona': 'a',
                 'confidence': 1, 'timestamp': i, 'unresolved': True}, **values)


class Search(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.home = Path(home.name)
        self.connection = self.enterContext(patch('server.semantic.http.client.HTTPConnection'))
        self.conn = self.connection.return_value
        self.response = self.conn.getresponse.return_value
        self.response.status = 200
        self.response.read.side_effect = self.reply
        self.enterContext(patch('server.app.in_container', return_value=True))
        self.enterContext(patch.dict(os.environ, STONE_SEMANTIC='auto', STONE_SEMANTIC_RECALL='0'))
        self.h = House(self.home)
        self.world = self.h.world
        self.stones = [stone(1, 'piano'), stone(2, 'oak'), stone(3, 'Music room')]
        self.h.store.stones = Mock(return_value=self.stones)
        self.batches = []

    def reply(self, size):
        method, path, body, _ = self.conn.request.call_args.args
        self.assertEqual((method, path), ('POST', '/v1/embeddings'))
        self.assertEqual(json.loads(body)['model'], 'wemm-embedding-omni-0.9b')
        texts = json.loads(body)['input']
        self.batches.append(texts)
        rows = []
        for i, text in enumerate(texts):
            v = [2, 0] if 'piano' in text or 'music' in text else [0, 4]
            rows.append({'index': i, 'embedding': v + [0] * (semantic.DIM - 2)})
        return json.dumps({'model': semantic.MODEL, 'data': rows[::-1]}).encode()

    def ids(self, **kw):
        return [s['id'] for s in self.world.search('music', **kw)['stones']]

    def test_auto_search_and_separate_recall(self):
        self.assertIsNotNone(self.world.semantic)
        self.assertIsNone(self.h.talks.recall.semantic)
        with patch.dict(os.environ, STONE_SEMANTIC='0', STONE_SEMANTIC_RECALL='1'):
            h = House(self.home)
            self.assertIsNone(h.world.semantic)
            self.assertIsNone(h.talks.recall.semantic)
            h.store.stones = self.h.store.stones
            self.assertEqual(len(h.world.search('music')['stones']), 1)
        self.world.search('')
        self.world.search('ab')
        self.connection.assert_not_called()

    def test_keyword_first_filters_cache_and_deletion(self):
        self.stones += [stone(4, 'piano elsewhere', persona='b'), stone(5, 'piano resolved', unresolved=False),
                        stone(6, 'piano lost', state='melted'), stone(7, 'music lost', state='shattered')]
        scope = {'persona': 'a', 'status': 'unresolved'}
        self.assertEqual(self.ids(**scope), [3, 1])
        self.assertEqual(self.batches, [['music', 'oak', 'piano']])
        self.assertEqual(self.world.search('music', **scope)['shattered'][0]['id'], 7)
        self.assertEqual(self.batches[-1], ['music'])
        self.stones[0]['claim'] = 'river'
        self.assertEqual(self.ids(**scope), [3])
        self.assertEqual(self.batches[-1], ['music', 'river'])
        self.stones.clear()
        self.assertEqual(self.ids(), [])
        self.assertEqual(len(self.batches), 3)

    def test_busy_or_offline_keeps_keyword_search(self):
        with self.world.semantic.lock:
            self.assertEqual(self.ids(), [3])
        self.connection.assert_not_called()
        self.conn.request.side_effect = TimeoutError()
        self.assertEqual(self.ids(), [3])
        self.conn.request.side_effect = None
        self.assertEqual(self.ids(), [3])
        self.connection.assert_called_once()
        self.conn.close.assert_called_once()
        self.world.semantic.retry_at = 0
        self.assertEqual(self.ids(), [3, 1])

    def test_slow_batch_finishes_with_no_queue(self):
        release = threading.Event()
        self.response.read.side_effect = lambda size: release.wait(3) and self.reply(size)
        try:
            with patch.object(semantic, 'SEARCH_WAIT', 0.01):
                self.assertEqual(self.ids(), [3])
                self.assertEqual(self.ids(), [3])
        finally:
            release.set()
        self.assertTrue(self.world.semantic.lock.acquire(timeout=3))
        self.world.semantic.lock.release()
        self.assertEqual(self.batches, [['music', 'oak', 'piano']])
        self.assertEqual(self.ids(), [3, 1])
        self.assertEqual(self.batches[-1], ['music'])

    def test_invalid_vectors_are_not_cached(self):
        self.response.read.side_effect = None
        valid = [1] * semantic.DIM
        for bad in ([], [1] * 2048, [0] * semantic.DIM, [float('nan')] * semantic.DIM, ['x'] * semantic.DIM):
            self.world.semantic.retry_at = 0
            self.response.read.return_value = json.dumps({'model': semantic.MODEL, 'data': [
                {'index': i, 'embedding': v} for i, v in enumerate([valid, valid, bad])]}).encode()
            self.assertEqual(self.ids(), [3])
            self.assertFalse(self.world.semantic.cache)

    def test_cold_batches_make_progress(self):
        self.stones.extend(stone(i, f'leaf {i}') for i in range(4, 4 + semantic.BATCH))
        self.assertEqual(self.ids(), [3])
        self.assertEqual(len(self.batches[0]), 1 + semantic.BATCH)
        self.assertEqual(self.ids(), [3, 1])
        self.assertEqual(self.batches[-1], ['music', 'oak', 'piano'])

    def test_recall_requires_both_choices_and_respects_persona_and_session(self):
        with patch.dict(os.environ, STONE_SEMANTIC_RECALL='1'):
            h = House(self.home)
        recall = h.talks.recall
        h.store.talks = lambda pid: [{'id': 'past'}, {'id': 'current'}]
        h.store.history = lambda pid, sid: [{'role': 'user', 'content': f'{pid} {sid} piano', 'ts': 1}]
        self.assertEqual(recall.find('a', 'music', 'current', 1000), [])
        self.connection.assert_not_called()
        h.settings.set('dream', recall=True)
        for pid in ('a', 'b'):
            result = recall.find(pid, 'music', 'current', 1000)
            self.assertEqual(len(result), 1)
            self.assertIn(pid + ' past piano', result[0])
            self.assertEqual(self.batches[-1], ['music', 'The person: ' + pid + ' past piano'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
