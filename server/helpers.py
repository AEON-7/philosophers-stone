"""What this world leans on, and how long each of them takes to answer: the clocks and lamps in Einstein's and Tesla's temples show it.

Measured is one knock: how long it takes until the door at that address opens.  Nothing is sent and nothing is asked."""
from __future__ import annotations

import re
import socket
import threading
import time
from urllib.parse import urlsplit

HERE = ('127.0.0.1', 'localhost', '::1', 'voice', 'host.docker.internal')
HOME = re.compile(r'(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cd]|fe80:).*|.*\.(local|lan|home|internal)|[^.:]+', re.I)


def knock(url: str, patience=1.5) -> float | None:
    """Milliseconds until the door opens, or None."""
    u = urlsplit(url)
    try:
        t = time.perf_counter()
        socket.create_connection((u.hostname, u.port or (443 if u.scheme == 'https' else 80)), patience).close()
        return round((time.perf_counter() - t) * 1000, 2)
    except (OSError, ValueError, TypeError):
        return None


def where(url: str) -> str:
    h = urlsplit(url).hostname or ''
    return 'on this computer' if h in HERE else 'in your home network' if HOME.fullmatch(h) else 'on the internet'


def helpers(h) -> dict:
    """{nodes: [{id, name, role, state, latency_ms, services}]}, this world itself first."""
    s, v, a = h.settings.all(), h.voice, h.art
    rows = [('mind', 'The mind', 'thinks and speaks for everybody who lives here', s['ai']['base_url'], s['ai']['model'])] if s['ai']['base_url'] else []
    rows += [(k, n, r, v.base(k), '') for k, n, r in (('speak', 'The voice', 'says aloud what they answer'), ('listen', 'The ear', 'writes down what you say')) if v.on(k)]
    rows += [('art', 'The painter', 'makes the pictures you ask for', a.base('picture'), '')] if a.may('picture') else []
    took: dict = {}
    crew = [threading.Thread(target=lambda i=i, u=u: took.__setitem__(i, knock(h.settings.reach(u))), daemon=True) for i, _, _, u, _ in rows]
    for t in crew:
        t.start()
    for t in crew:
        t.join(2)
    return {'at': time.time(), 'nodes': [{'id': 'house', 'name': s['world']['name'].strip() or 'This world', 'role': 'the world you are walking through', 'state': 'up', 'latency_ms': 0, 'services': []}]
            + [{'id': i, 'name': n, 'role': f'{r}, {where(u)}', 'state': 'up' if took.get(i) is not None else 'down', 'latency_ms': took.get(i),
                'services': [{'label': m, 'ok': took.get(i) is not None}] if m and m != 'auto' else []} for i, n, r, u, m in rows]}
