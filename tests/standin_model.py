#!/usr/bin/env python3
"""A stand-in for a model server, so that everything can be tried without one: it answers /v1/models and /v1/chat/completions with made-up words.

    python3 tests/standin_model.py --port 24790        then use http://127.0.0.1:24790/v1 as the address

It says back what it was told, so a test can see what reached it.  `srv.seen` holds every request.  A message that contains one of these words
makes it behave badly:  #busy (429)  #wrong (500)  #nothing (an empty answer)  #cut (the line breaks in the middle)  #think (thoughts before the answer)  #whole (not streamed)  #slow
#reason (thoughts in a field of their own)  #length (the answer is too long and stops)  #lost (nothing but thoughts, until the length is used up)
and with  #hold (or "hold it out")  it holds a thought out in the form it was told, with  #paint (or "paint me")  and  #film  it asks for a picture or a film.  It dreams, too: made-up dreams, over what was really said.
--remembers  makes it behave like a harness that keeps the talks: it goes by the session's name and ignores the talk it is sent."""
from __future__ import annotations

import argparse
import json
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODEL = 'standin-1'
THOUGHTS = ('We mend where it hurts and not where it starts.', 'A question that nobody dares to ask is the roof of the whole house.', 'What you repeat without looking is what really steers you.')


def night(said: str) -> str:
    """The two things a dream asks for (server/dream.py), made up from what was said."""
    lines = [' '.join(x.split()) for x in re.findall(r'^The person: (.+)$', said, re.M)]
    if 'Write your memory page anew' in said:
        return '\n'.join('- They said: ' + x[:120] for x in lines[-6:]) or '- Nothing was said yet.'
    held, n = re.findall(r'^\[\[(doubt|melt)([\d ]+):', said, re.M), len(said)
    out = ['I walked through a house in which every room was one of our talks. ' + (f'In the largest of them somebody kept saying: “{lines[-1][:90]}”. ' if lines else '') + 'The water stood in the cellar, but it had come in at the roof. I woke before I found the ladder.',
           f'[[stone: {THOUGHTS[n % 3]}]]']
    out += [f'[[doubt{k}: It may be true only of things that somebody else has made.]]' if kind == 'doubt' else f'[[melt{k}: Look for the beginning of a thing before you touch its end.]]' for kind, k in held]
    out += [f'[[{kind}: A long house at night, seen from the garden; one window is lit and water stands on the cellar steps. Oil on canvas.]]' for kind in re.findall(r'^\[\[(picture|film): what is to be seen', said, re.M)]
    return '\n'.join(out)


def again(said: str) -> str:
    """What learning asks for (server/lessons.py): a better answer with a lesson, or which of two answers is the better one."""
    if 'You look back at one of your own answers' in said:
        if '#hopeless' in said:
            return 'I would say the same once more.'
        return 'Mend the roof first, and the cellar after it has rained once.\n\n[[lesson: when I am asked what to do first, I name one thing and say why.]]'
    first, second = said.split('THE FIRST ANSWER')[1].split('THE SECOND ANSWER')
    a, b, none = re.search(r'single word: (\w+) for the first, (\w+) for the second, (\w+) if', said).groups()
    return a if '#first' in said or 'Mend the roof first' in first else b if 'Mend the roof first' in second else none


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, d, **more):
        b = json.dumps(d).encode()
        self.send_response(code)
        for k, v in {'Content-Type': 'application/json', 'Content-Length': str(len(b)), **more}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(b)

    def _key(self):
        if self.server.key and self.headers.get('Authorization') != f'Bearer {self.server.key}':
            self._json(401, {'error': {'message': 'wrong key: sk-' + 'abcdefghijklmnopqrstuvwxyz0123456789'}})
            return False
        return True

    def do_GET(self):
        if self._key():
            self._json(200, {'object': 'list', 'data': [{'id': MODEL}, {'id': 'standin-2'}]}) if self.path == '/v1/models' else self._json(404, {'error': 'no'})

    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        self.server.seen.append({'path': self.path, 'body': b, 'auth': self.headers.get('Authorization')})
        if not self._key():
            return
        if self.path != '/v1/chat/completions':
            return self._json(404, {'error': 'no'})
        for no, words in (('max_tokens', "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead."), ('temperature', '`temperature` is deprecated for this model.'), ('reasoning_effort', 'reasoning_effort: not known here')) if self.server.fussy else ():
            if no in b:                                           # like the newest models of some services
                return self._json(400, {'error': {'message': words}})
        ms = b['messages']
        name_of = self.headers.get('X-Hermes-Session-Id') or b.get('user') or ''
        self.server.seen[-1]['session'] = name_of
        if self.server.remembers and name_of:                     # a harness: the talk is what it remembers under this name, and nothing else counts
            kept = self.server.kept.setdefault(name_of, [])
            kept.append(ms[-1])
            ms = [*ms[:1], *kept] if ms[0]['role'] == 'system' else list(kept)
        said = ms[-1]['content']
        if isinstance(said, list):
            said = ' '.join(part['text'] for part in said if part['type'] == 'text')
        if '#busy' in said:
            return self._json(429, {'error': {'message': 'too many'}}, **{'Retry-After': '7'})
        if '#wrong' in said:
            return self._json(500, {'error': {'message': 'broken inside'}})
        name = ms[0]['content'].split(',')[0].removeprefix('You are ').split('.')[0] if ms[0]['role'] == 'system' else 'somebody'
        n = sum(m['role'] == 'user' for m in ms)
        text = '' if '#nothing' in said else (f'{name} here, a stand-in and no real model. This is turn {n} of our talk. You said: “{" ".join(said.split())[:160]}”.\n\n'
                                              'Let me hold it to the light once. *What would have to be true for this to fail?*\n\nA good question is a lamp that does not go out when you look away.')
        if 'It is night and the person is asleep' in said:
            text = again(said) if 'You look back at one of your own answers' in said else night(said)
        elif 'Which one is the better answer' in said:
            text = again(said)
        elif text:
            system, before = ms[0]['content'] if ms[0]['role'] == 'system' else '', ' '.join(m['content'] for m in ms[1:-1])
            if 'What is my boat called' in said:
                text = 'She is called Marigold.' if 'Marigold' in before + system else 'You have not told me.'
            if 'Which number' in said:
                text = (re.findall(r'has (\d+) small habits', system) or ['I do not know.'])[0]
            if '#hold' in said or 'hold it out' in said:
                text += f'\n\n[[stone: {THOUGHTS[n % 3]}]]' if '[[stone:' in system else ''
        for kind, asks in (('picture', ('#paint', 'paint me')), ('film', ('#film',))):
            if text and any(w in said for w in asks) and f'[[{kind}:' in (ms[0]['content'] if ms[0]['role'] == 'system' else ''):
                text += f'\n\n[[{kind}: {said.split(":", 1)[-1].strip()[:300]}]]'
        if self.server.remembers and name_of:
            self.server.kept[name_of].append({'role': 'assistant', 'content': text})
        if '#whole' in said:
            return self._json(200, {'choices': [{'message': {'role': 'assistant', 'content': text}, 'finish_reason': 'length' if '#length' in said else 'stop'}]})
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.end_headers()
        if '#think' in said:
            text = '<think>nobody should see this </think>\n\n' + text
        words, short = text.split(' '), '#length' in said or '#lost' in said
        if short:
            words = [] if '#lost' in said else words[:9]
        send = lambda c: (self.wfile.write(f'data: {json.dumps({"choices": [{"index": 0, **c}]})}\n\n'.encode()), self.wfile.flush())
        try:
            if '#reason' in said or '#lost' in said:
                for w in ('nobody ', 'should ', 'see ', 'this'):
                    send({'delta': {'reasoning': w}})
            for i, w in enumerate(words):
                if '#cut' in said and i == 12:
                    self.wfile.write(b'data: {"choices": [{"del')
                    return
                self.wfile.write(f'data: {json.dumps({"choices": [{"index": 0, "delta": {"content": w + (" " if i < len(words) - 1 else "")}}]})}\n\n'.encode())
                self.wfile.flush()
                time.sleep(0.2 if '#slow' in said else self.server.pace)
            send({'delta': {}, 'finish_reason': 'length' if short else 'stop'})
            self.wfile.write(b'data: [DONE]\n\n')
        except OSError:
            self.server.left += 1                    # whoever asked went away


def start(port=0, key='', pace=0.0, host='127.0.0.1', remembers=False, fussy=False):
    s = ThreadingHTTPServer((host, port), H)
    s.daemon_threads, s.seen, s.key, s.pace, s.left, s.remembers, s.kept, s.fussy = True, [], key, pace, 0, remembers, {}, fussy
    s.url = f'http://{host}:{s.server_address[1]}/v1'
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--port', type=int, default=24790)
    a.add_argument('--pace', type=float, default=0.03)
    a.add_argument('--host', default='127.0.0.1', help='where it listens (docs/DOCKER.md)')
    a.add_argument('--remembers', action='store_true', help='like a harness that keeps the talks itself')
    o = a.parse_args()
    s = start(o.port, pace=o.pace, host=o.host, remembers=o.remembers)
    print('stand-in model at', s.url, flush=True)
    threading.Event().wait()
