#!/usr/bin/env python3
"""The real voice server (voice/stack.py) with a stand-in for its models, so that everything can be tried without a graphics card: it hums instead of speaking,
each voice on a note of its own, and writes down how long it listened.

    python3 tests/standin_voice.py                then switch the voice on in "Your world"; it is found at http://127.0.0.1:24785/v1
    python3 tests/standin_voice.py --card 4       the same with a card of 4 GB, on which not everything has room"""
from __future__ import annotations

import argparse
import hashlib
import math
import struct
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'voice'))
import stack  # noqa: E402

TAKES, GROWS = {'speak': 3300, 'listen': 1500, 'design': 5500}, 200       # MB when just loaded, and what comes on top with the first use: close to what was measured


class Humming:
    rate = 24000

    def __init__(self, card_gb=12.0, others_gb=1.5, wake=0.0, pace=0.0):
        self.models = {p: f'standin-{p}' for p in stack.PARTS}
        self.total, self.others, self.awake, self.wake, self.pace, self.said, self.closed, self.grown = int(card_gb * 1024), int(others_gb * 1024), set(), wake, pace, [], 0, set()

    def card(self):
        return {'name': 'Stand-in card', 'total_mb': self.total, 'free_mb': max(0, self.total - self.others - self.taken())} if self.total else None

    def taken(self):
        return sum(TAKES[p] + GROWS * (p in self.grown) for p in self.awake)

    def load(self, part):
        time.sleep(self.wake)
        self.awake.add(part)

    def unload(self, part):
        self.awake.discard(part)
        self.grown.discard(part)

    def _hum(self, note, seconds):
        for i in range(0, int(self.rate * seconds), 4800):
            n = min(4800, int(self.rate * seconds) - i)
            yield struct.pack(f'<{n}h', *(int(5000 * math.sin((i + k) * note * math.tau / self.rate) * (0.6 + 0.4 * math.sin((i + k) / 2600))) for k in range(n)))

    hears = ''                                                # what it thinks it heard, when a test says so

    def speak(self, text, language, pcm, rate, said):
        assert 'speak' in self.awake
        self.grown.add('speak')
        self.said.append({'text': text, 'language': language, 'sample': len(pcm) / 2 / rate, 'said': said})
        try:
            for x in self._hum(140 + hashlib.sha256(pcm).digest()[0], 0.4 + len(text) / 16):
                yield x
                time.sleep(self.pace)
        except GeneratorExit:
            self.closed += 1
            raise

    def design(self, text, language, words):
        assert 'design' in self.awake
        self.grown.add('design')
        self.said.append({'text': text, 'language': language, 'words': words})
        return b''.join(self._hum(140 + hashlib.sha256(words.encode()).digest()[0], 3.0))

    def listen(self, pcm, rate, language):
        assert 'listen' in self.awake
        self.grown.add('listen')
        self.said.append({'heard': len(pcm) / 2 / rate, 'rate': rate, 'language': language})
        return self.hears or f'I spoke for {len(pcm) / 2 / rate:.1f} seconds.'


def start(port=0, key='', **more):
    s = stack.start(Humming(**more), '127.0.0.1', port, key)
    s.engine, s.url = s.stack.engine, f'http://127.0.0.1:{s.server_address[1]}/v1'
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--port', type=int, default=24785)
    a.add_argument('--card', type=float, default=12.0, help='memory of the card in GB; 0: no card')
    a.add_argument('--key', default='')
    o = a.parse_args()
    print('stand-in voices at', start(o.port, o.key, card_gb=o.card, wake=1.5, pace=0.05).url, flush=True)
    threading.Event().wait()
