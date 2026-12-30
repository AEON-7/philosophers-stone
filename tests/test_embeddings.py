"""Sidecar tests; set STONE_TEST_WEMM=1 for the real Compose build and model."""
import http.client
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'embeddings'))
import serve


class Service(unittest.TestCase):
    def test_memory_guard(self):
        files = {'/proc/meminfo': 'MemAvailable: 12582912 kB\n',
                 '/sys/fs/cgroup/memory.max': str(6 * serve.GIB),
                 '/sys/fs/cgroup/memory.current': str(2 * serve.GIB)}
        with patch.object(Path, 'read_text', lambda p: files[str(p)]), \
             patch.object(Path, 'exists', lambda p: str(p) in files):
            self.assertEqual(serve.headroom(), 4 * serve.GIB)
            files['/sys/fs/cgroup/memory.max'] = 'max'
            self.assertEqual(serve.headroom(), 12 * serve.GIB)
            files['/proc/meminfo'] = 'MemAvailable: 1048576 kB\n'
            self.assertEqual(serve.headroom(), serve.GIB)

    def test_media_is_inline_and_bounded(self):
        for sample in [{'url': 'https://example.invalid'}, {'audio': 'file:///tmp/sample'},
                       {'frames': ['one']}, {'frames': ['one'] * 10},
                       {'text': 'a' * 513, 'image': 'x'}, {'image': '', 'pcm16': ''},
                       {'text': 'missing media'}]:
            with self.subTest(fields=list(sample)), self.assertRaises(ValueError):
                serve.media(sample)

    def test_local_contract(self):
        with serve.HTTPServer(('127.0.0.1', 0), serve.API) as api:
            api.encode = lambda texts: [[len(t)] for t in texts]
            thread = threading.Thread(target=api.serve_forever, daemon=True)
            thread.start()
            try:
                for model, texts, expected in [(serve.MODEL, ['a', 'bc'], 200),
                                               ('other', 'hello', 400), (serve.MODEL, [], 400),
                                               (serve.MODEL, [{'url': 'file:///tmp'}], 400),
                                               (serve.MODEL, ['x'] * 33, 400)]:
                    conn = http.client.HTTPConnection(*api.server_address, timeout=3)
                    conn.request('POST', '/v1/embeddings', json.dumps({'model': model, 'input': texts}))
                    response = conn.getresponse()
                    self.assertEqual(response.status, expected)
                    if expected == 200:
                        data = json.loads(response.read())
                        self.assertEqual(data['model'], serve.MODEL)
                        self.assertEqual([r['embedding'] for r in data['data']], [[1], [2]])
                    conn.close()
                api.api_key = b'synthetic'
                for headers, expected in [({}, 401), ({'Authorization': 'Bearer synthetic'}, 200)]:
                    conn = http.client.HTTPConnection(*api.server_address, timeout=3)
                    body = json.dumps({'model': serve.MODEL, 'input': 'example'})
                    conn.request('POST', '/v1/embeddings', body, headers)
                    self.assertEqual(conn.getresponse().status, expected)
                    conn.close()
            finally:
                api.shutdown()
                thread.join()


@unittest.skipUnless(shutil.which('docker'), 'needs Compose')
class Deployment(unittest.TestCase):
    def compose(self, *args, extra=None):
        cmd = ['docker', 'compose', '-f', 'compose.yaml', '-p', f'wemm-test-{os.getpid()}']
        if extra:
            cmd += ['-f', '-']
        return subprocess.check_output(cmd + list(args), cwd=ROOT, text=True, input=extra,
                                       env={**os.environ, 'STONE_SEMANTIC': 'auto', 'STONE_SEMANTIC_RECALL': '0'})

    def test_defaults(self):
        services = json.loads(self.compose('config', '--format', 'json'))['services']
        self.assertEqual(services['world']['environment']['STONE_SEMANTIC'], 'auto')
        self.assertEqual(services['world']['environment']['STONE_SEMANTIC_RECALL'], '0')
        model = services['embeddings']
        self.assertEqual(model['environment']['STONE_SEMANTIC'], 'auto')
        self.assertFalse(model.get('ports') or model.get('gpus'))
        self.assertEqual(model['mem_limit'], model['memswap_limit'])
        self.assertEqual([(v['type'], v['target']) for v in model['volumes']], [('volume', '/models')])

    @unittest.skipUnless(os.environ.get('STONE_TEST_WEMM') == '1', 'downloads 2 GB, opt in explicitly')
    def test_real_model(self):
        # Only the model runs continuously. No real world, user data or host ports.
        override = '''services:
  world:
    image: wemm-world-test-''' + str(os.getpid()) + '''
    volumes: !reset []
    ports: !reset []
'''
        try:
            self.compose('up', '-d', '--wait', '--wait-timeout', '600', '--build', 'embeddings', extra=override)
            self.compose('build', 'world', extra=override)
            code = """from server.semantic import _embed
from math import dist
q, a, b = _embed(['melody', 'piano', 'oak'])
assert len(q) == 1024 and dist(q, a) < dist(q, b)
assert dist(q, _embed(['melody'])[0]) < 0.05
"""
            self.compose('run', '--rm', '--no-deps', '--entrypoint', 'python3', 'world', '-c', code, extra=override)
            media = """import base64, http.client, io, json, math, struct
from PIL import Image
from serve import MODEL
buf = io.BytesIO()
Image.new('RGB', (96, 96), 'orange').save(buf, 'PNG')
image = base64.b64encode(buf.getvalue()).decode()
tone = struct.pack('<16000h', *(int(8000*math.sin(math.tau*440*i/16000)) for i in range(16000)))
for item, expected in [({'image': image}, 200), ({'frames': [image, image]}, 200),
                       ({'pcm16': base64.b64encode(tone).decode()}, 200),
                       ({'image': '/tmp/file'}, 400), ({'pcm16': 'AA=='}, 400),
                       ({'url': 'https://example.invalid'}, 400)]:
    conn = http.client.HTTPConnection('127.0.0.1', 8000, timeout=180)
    conn.request('POST', '/v1/embeddings', json.dumps({'model': MODEL, 'input': item}))
    response = conn.getresponse()
    assert response.status == expected
    if expected == 200:
        vector = json.load(response)['data'][0]['embedding']
        assert len(vector) == 1024 and abs(math.hypot(*vector)-1) < 0.001
    conn.close()
"""
            self.compose('exec', '-T', 'embeddings', 'python3', '-c', media, extra=override)
        finally:
            self.compose('down', '--volumes', '--rmi', 'local', extra=override)


if __name__ == '__main__':
    unittest.main(verbosity=2)
