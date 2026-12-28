"""A small house of made-up programs for the search (server/search.py): each answers a few paths the way the real one does, on an address of this computer
that begins with 127.  Nothing here thinks; tests/standin_model.py does the talking."""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

rows = lambda *names, by='', **more: {'object': 'list', 'data': [{'id': n, 'object': 'model', **({'owned_by': by} if by else {}), **more} for n in names]}
NO = (401, {'error': {'message': 'a key is needed'}})
PROGRAMS = {
    'ollama': {'/v1/models': (200, rows('nomic-embed-text:latest', 'qwen3:8b', 'gemma3:27b', by='library')), '/api/ps': (200, {'models': [{'name': 'gemma3:27b', 'model': 'gemma3:27b'}]})},
    'lmstudio': {'/v1/models': (200, rows('mistral-small', 'big-reasoner', by='organization_owner')), '/api/v0/models': (200, {'data': [{'id': 'mistral-small', 'state': 'not-loaded'}, {'id': 'big-reasoner', 'state': 'loaded'}]})},
    'vllm': {'/v1/models': (200, rows('house-model-35b', by='vllm'))},
    'hermes': {'/v1/models': NO, '/health': (200, {'status': 'ok'})},
    'openclaw-off': {'/health': (200, {'ok': True, 'status': 'live'})},
    'openwebui': {'/health': (200, {'status': True}), '/api/v1/models': NO, '/v1/models': (200, '<!doctype html><p>a page')},
    'airplay': {'/v1/models': (403, '')},
    'a-page': {'/v1/models': (200, '<!doctype html><p>a page')},
    'only-ears': {'/v1/models': (200, rows('Qwen3-ASR-0.6B')), '/health': (200, {'message': 'OK'})},
    'kokoro': {'/v1/models': (200, rows('tts-1', 'kokoro')), '/health': (200, {'status': 'healthy'})},
    'stone': {'/health': (200, {'stone_voice': 1, 'locked': True})},
    'moved': {'/v1/models': (302, '')},
}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        self.server.seen.append((self.path, self.headers.get('Authorization')))
        code, d = PROGRAMS[self.server.program].get(self.path, (404, {'error': 'nothing here'}))
        raw = d.encode() if isinstance(d, str) else json.dumps(d).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'text/html' if isinstance(d, str) else 'application/json')
        if code == 302:
            self.send_header('Location', 'http://192.0.2.7/')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


def start(program: str, host='127.0.0.1', port=0):
    s = ThreadingHTTPServer((host, port), H)
    s.daemon_threads, s.program, s.seen, s.port = True, program, [], s.server_address[1]
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s
