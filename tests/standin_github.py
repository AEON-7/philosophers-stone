"""A stand-in for the questions server/realms.py and server/update.py ask GitHub: which commit, which files, each file, and the last commit of a folder.  It serves folders of this computer as repositories.

    hub = Hub({'ada/pond': Path('…/pond')}); hub.start();  then  realms.API = realms.RAW = hub.url          hub.asked: every path that was asked for"""
from __future__ import annotations

import hashlib
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote


class Hub(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, repos: dict[str, Path], port=0, host='127.0.0.1'):
        super().__init__((host, port), H)
        self.repos, self.asked, self.extra, self.spoil = dict(repos), [], [], ''          # extra: rows put into every tree; spoil: a file that arrives changed

    @property
    def url(self):
        return f'http://{self.server_address[0]}:{self.server_address[1]}'

    def start(self):
        threading.Thread(target=self.serve_forever, daemon=True).start()
        return self

    def tree(self, repo: str) -> list[dict]:
        base = self.repos[repo]
        return [{'path': f.relative_to(base).as_posix(), 'type': 'blob', 'mode': '100644', 'size': f.stat().st_size, 'sha': hashlib.sha1(b'blob %d\0' % f.stat().st_size + f.read_bytes()).hexdigest()} for f in sorted(base.rglob('*')) if f.is_file()] + self.extra

    def commit(self, repo: str) -> str:
        return hashlib.sha1(json.dumps(self.tree(repo)).encode()).hexdigest()


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        hub, path = self.server, unquote(self.path.partition('?')[0])
        hub.asked.append(self.path)
        p = path.strip('/').split('/')
        try:
            if p[0] == 'repos' and p[3] == 'commits' and len(p) == 4:                        # the last one that touched a folder, seen from ?sha=
                at = parse_qs(self.path.partition('?')[2])['sha'][0]
                return self.say(json.dumps([{'sha': hub.commit('/'.join(p[1:3])) if at == 'HEAD' else at}]).encode())
            if p[0] == 'repos' and p[3] == 'commits':
                return self.say(hub.commit('/'.join(p[1:3])).encode())
            if p[0] == 'repos' and p[3] == 'git':
                return self.say(json.dumps({'tree': hub.tree('/'.join(p[1:3])), 'truncated': False}).encode())
            data = (hub.repos['/'.join(p[:2])] / '/'.join(p[3:])).read_bytes()
            self.say(data if path.rpartition('/')[2] != hub.spoil else data[:-1] + b'!')
        except (KeyError, OSError, IndexError):
            self.say(b'{"message": "Not Found"}', 404)

    def say(self, data, code=200):
        self.send_response(code)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)
