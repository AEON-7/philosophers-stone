#!/usr/bin/env python3
"""A stand-in for whoever makes pictures and films: ComfyUI, a Stable Diffusion web UI, or a service like OpenAI's.  It paints a hill, a sky and a sun
out of the words it is given, and nothing more.

    python3 tests/standin_art.py --as comfyui --port 24795        then use http://127.0.0.1:24795 as the address"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import re
import struct
import threading
import time
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

FILM = b'\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom' + b'\x00' * 4000


def paint(words: str, n=96) -> bytes:
    h = hashlib.sha256(words.encode()).digest()
    sky, ground, sun = [60 + h[i] // 3 for i in range(3)], [20 + h[i] // 5 for i in range(3, 6)], (0.25 + h[6] / 512, 0.2 + h[7] / 900)
    rows = b''
    for y in range(n):
        rows += b'\0'
        for x in range(n):
            u, v = x / n, y / n
            hill = 0.62 + 0.08 * math.sin(u * 5 + h[8]) + 0.04 * math.sin(u * 13 + h[9])
            glow = max(0.0, 1 - math.hypot(u - sun[0], v - sun[1]) * 2.2) ** 2
            c = ground if v > hill else [a * (0.55 + 0.6 * v) + 190 * glow * k for a, k in zip(sky, (1, 0.8, 0.45))]
            rows += bytes(min(255, int(a)) for a in c)
    part = lambda kind, d: struct.pack('>I', len(d)) + kind + d + struct.pack('>I', zlib.crc32(kind + d))
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(rows)) + part(b'IEND', b'')


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def out(self, code, d, kind='application/json'):
        raw = d if isinstance(d, bytes) else json.dumps(d).encode()
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def ok(self, body=None):
        s = self.server
        s.seen.append({'path': self.path, 'auth': self.headers.get('Authorization'), 'body': body})
        if s.key and self.headers.get('Authorization') != f'Bearer {s.key}' and not self.path.startswith('/files/'):
            self.out(401, {'error': {'message': 'no'}})
            return False
        return True

    def do_GET(self):
        s, u = self.server, urlsplit(self.path)
        if not self.ok():
            return
        jobs = s.jobs
        if s.kind == 'comfyui':
            if u.path == '/system_stats':
                return self.out(200, {'system': {'comfyui_version': '0.9.0', 'os': 'posix'}, 'devices': [{'name': 'cuda:0', 'vram_total': 1, 'vram_free': 1}]})
            if u.path == '/models/checkpoints':
                return self.out(200, s.models)
            if u.path == '/queue':
                state = lambda run: [[1, k, {}, {}, []] for k, j in jobs.items() if not j['stopped'] and time.time() < j['ready'] and (k == min(jobs)) == run]
                return self.out(200, {'queue_running': state(True), 'queue_pending': state(False)})
            if u.path.startswith('/history/'):
                k = u.path[9:]
                j = jobs.get(k)
                if not j or j['stopped'] or time.time() < j['ready']:
                    return self.out(200, {})
                if '#fail' in j['words']:
                    return self.out(200, {k: {'outputs': {}, 'status': {'status_str': 'error', 'completed': False, 'messages': [['execution_start', {}], ['execution_error', {'node_type': 'KSampler', 'exception_message': 'out of memory\n'}]]}}})
                film = 'SaveVideo' in j['kinds']
                name = [{'filename': 'x.mp4' if film else 'x.png', 'subfolder': k, 'type': 'output' if film else 'temp'}]
                return self.out(200, {k: {'outputs': {'7': {'images': name, **({'animated': [True]} if film else {})}}, 'status': {'status_str': 'success', 'completed': True, 'messages': []}}})
            if u.path == '/view':
                q = parse_qs(u.query)
                j = jobs[q['subfolder'][0]]
                return self.out(200, s.film if q['filename'][0].endswith('.mp4') else paint(j['words'], s.size), 'image/png')
        if s.kind == 'webui' and u.path in ('/sdapi/v1/options', '/sdapi/v1/sd-models'):
            return self.out(200, {'x': 1} if u.path.endswith('options') else [{'title': m} for m in s.models])
        if s.kind == 'service':
            if u.path == '/v1/models':
                return self.out(200, {'data': [{'id': m} for m in s.models]})
            m = re.fullmatch(r'/v1/videos/(\w+)(/content)?', u.path)
            if m and m.group(1) in jobs:
                return self.out(200, s.film, 'video/mp4') if m.group(2) else self.out(200, {'id': m.group(1), 'status': 'completed' if time.time() > jobs[m.group(1)]['ready'] else 'in_progress'})
            if u.path.startswith('/files/'):
                return self.out(200, paint(u.path, s.size), 'image/png')
        self.out(404, {'error': 'nothing here'})

    def do_POST(self):
        s, raw = self.server, self.rfile.read(int(self.headers.get('Content-Length') or 0))
        form = dict(re.findall(r'name="(\w+)"\r\n\r\n(.*?)\r\n--', raw.decode('utf-8', 'replace'), re.S)) if 'multipart' in (self.headers.get('Content-Type') or '') else None
        b = form if form is not None else json.loads(raw or b'{}')
        if not self.ok(b):
            return
        k = f'{len(s.jobs):04d}job'
        if s.kind == 'comfyui':
            if self.path == '/prompt':
                flow = b['prompt']
                for n, x in flow.items():
                    if (c := x['inputs'].get('ckpt_name')) and c not in s.models:
                        return self.out(400, {'error': {'type': 'prompt_outputs_failed_validation', 'message': 'Prompt outputs failed validation'}, 'node_errors': {n: {'errors': [{'message': 'Value not in list', 'details': f"ckpt_name: '{c}' not in list"}], 'class_type': x['class_type']}}})
                words = ' '.join(v for x in flow.values() for v in x['inputs'].values() if isinstance(v, str))
                s.jobs[k] = {'words': words, 'ready': time.time() + (60 if '#long' in words else s.pace), 'stopped': False, 'kinds': [x['class_type'] for x in flow.values()], 'flow': flow}
                return self.out(200, {'prompt_id': k, 'number': 1, 'node_errors': {}})
            if self.path in ('/interrupt', '/queue'):
                for j in [b['prompt_id']] if self.path == '/interrupt' else b['delete']:
                    s.jobs[j]['stopped'] = True
                return self.out(200, {})
        if s.kind == 'webui' and self.path == '/sdapi/v1/txt2img':
            return self.out(200, {'images': [base64.b64encode(paint(b['prompt'], s.size)).decode()], 'info': ''})
        if s.kind == 'service' and self.path == '/v1/images/generations':
            time.sleep(s.pace)
            if '#sizeless' in b['prompt'] and 'size' in b:
                return self.out(400, {'error': {'message': "Unknown parameter: 'size'."}})
            if '#no' in b['prompt']:
                return self.out(400, {'error': {'message': 'Your request was rejected by the safety system. key sk-abcdefghijklmnop'}})
            if '#words' in b['prompt']:
                return self.out(200, {'data': [{'b64_json': base64.b64encode(b'<html>no picture').decode()}]})
            if '#where' in b['prompt']:
                return self.out(200, {'data': [{'url': b['prompt'].split('#where ')[1].split()[0]}]})
            if '#link' in b['prompt']:
                return self.out(200, {'data': [{'url': f'http://localhost:{s.server_address[1]}/files/one.png'}]})
            return self.out(200, {'data': [{'b64_json': base64.b64encode(paint(b['prompt'], s.size)).decode()}]})
        if s.kind == 'service' and self.path == '/v1/videos':
            s.jobs[k] = {'ready': time.time() + s.pace}
            return self.out(200, {'id': k, 'status': 'queued'})
        self.out(404, {'error': 'nothing here'})


def start(kind='comfyui', port=0, key='', pace=0.0, models=None, host='127.0.0.1', size=48):
    s = ThreadingHTTPServer((host, port), H)
    s.daemon_threads, s.kind, s.key, s.pace, s.jobs, s.seen, s.size, s.film = True, kind, key, pace, {}, [], size, FILM
    s.models = models if models is not None else {'comfyui': ['painter-xl.safetensors', 'sketch-turbo.safetensors'], 'webui': ['painter-xl'], 'service': ['talker-1', 'painter-image-1', 'house-video-1']}[kind]
    s.url = f'http://{host}:{s.server_address[1]}' + ('/v1' if kind == 'service' else '')
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--as', dest='kind', choices=('comfyui', 'webui', 'service'), default='comfyui')
    a.add_argument('--port', type=int, default=24795)
    a.add_argument('--pace', type=float, default=1.0)
    o = a.parse_args()
    s = start(o.kind, o.port, pace=o.pace, size=360)
    print('stand-in maker at', s.url, flush=True)
    threading.Event().wait()
