"""Optional text retrieval through the local Compose sidecar, never the chat provider.

Callers supply only documents already visible to this search. The vector cache
is not a list of candidates: deleting a document removes it from results at once.
"""
from __future__ import annotations

import hashlib
import http.client
import json
import math
import threading
import time
from array import array
from collections import OrderedDict
from itertools import islice
from operator import mul

MODEL = 'wemm-embedding-omni-0.9b'
DIM = 1024
WINDOW, CACHE, BATCH = 512, 2048, 8
MIN_SIMILARITY = 0.50
SEARCH_WAIT = 1.5


def _embed(texts):
    # Direct HTTP: no system proxy, redirects, host ports or user-supplied URLs.
    conn = http.client.HTTPConnection('stone-embeddings.invalid', 8000, timeout=60)
    try:
        body = json.dumps({'model': MODEL, 'input': texts, 'encoding_format': 'float'})
        conn.request('POST', '/v1/embeddings', body, {'Content-Type': 'application/json'})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError('embedding service unavailable')
        payload = json.loads(response.read(1024 * 1024))
        if payload['model'] != MODEL:
            raise ValueError('unexpected embedding model')
        rows = payload['data']
    finally:
        conn.close()

    vectors = [None] * len(texts)
    if not isinstance(rows, list) or len(rows) != len(texts):
        raise ValueError('incomplete embeddings')
    for row in rows:
        i, v = row['index'], row['embedding']
        if type(i) is not int or not 0 <= i < len(texts) or vectors[i] is not None:
            raise ValueError('invalid embedding index')
        if not isinstance(v, list) or len(v) != DIM or not all(type(x) in (int, float) for x in v):
            raise ValueError('invalid embedding')
        norm = math.hypot(*v)
        if not math.isfinite(norm) or not norm:
            raise ValueError('invalid embedding length')
        vectors[i] = array('f', (x / norm for x in v))
    return vectors


class Semantic:
    """One small batch per request. Busy or cold sidecars never queue up chats."""

    def __init__(self):
        self.cache = OrderedDict()
        self.lock = threading.Lock()
        self.retry_at = 0

    def best(self, query, candidates, limit):
        """Return matching objects from (object, text) pairs, preserving ties."""
        if limit < 1 or len(query.strip()) < 3 or time.monotonic() < self.retry_at or not self.lock.acquire(False):
            return []
        result = []

        def run():
            try:
                result.extend(self._rank(query, candidates, limit))
            finally:
                self.lock.release()

        # One worker at most. On a slow CPU finish filling the cache for next
        # time, without blocking this search or building a queue of keystrokes.
        worker = threading.Thread(target=run, name='stone-search', daemon=True)
        try:
            worker.start()
        except RuntimeError:
            self.lock.release()
            return []
        worker.join(SEARCH_WAIT)
        return [] if worker.is_alive() else result

    def _rank(self, query, candidates, limit):
        docs, missing = {}, {}
        for item, text in islice(candidates, WINDOW):
            text = text.strip()[:1400]
            if not text:
                continue
            key = hashlib.sha256(text.encode(errors='replace')).digest()
            if key in self.cache:
                self.cache.move_to_end(key)
            elif len(missing) < BATCH:
                missing[key] = text
            else:
                continue
            docs.setdefault(key, item)
        if not docs:
            return []
        try:
            q, *new = _embed([query[:1000], *missing.values()])
        except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, OverflowError, RecursionError):
            self.retry_at = time.monotonic() + 15
            return []
        self.cache.update(zip(missing, new))
        while len(self.cache) > CACHE:
            self.cache.popitem(last=False)
        scores = [(sum(map(mul, q, self.cache[k])), item) for k, item in docs.items()]
        scores.sort(key=lambda row: -row[0])
        return [item for score, item in scores[:limit] if score >= MIN_SIMILARITY]
