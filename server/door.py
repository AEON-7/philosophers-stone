"""THE DOOR.  Agents from outside come in by the Model Context Protocol (MCP), whatever harness they live in; docs/HARNESS.md shows how.

    http://127.0.0.1:24780/mcp                       while the world is running: one POST for each message
    http://127.0.0.1:24780/mcp?as=tobren&name=Ada     the same, for one persona, under a name of its own
    python3 run.py mcp --as tobren                    over stdin and stdout, for harnesses that start a program; it asks the running world

They look around, find stones, hold thoughts out, and do tasks that were given to the door.  Nothing they do makes or changes a stone: the person
decides.  This is a rule of the house and no lock: whoever may run programs on this computer can read `data/` as well.

Both ways of the protocol are spoken: the one without sessions (2026-07-28) and the older one that begins with `initialize`."""
from __future__ import annotations

import json
import re
import secrets
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import parse_qs, quote, unquote, urlencode

from .settings import ROOT
from .store import NotFound, put
from .update import number

NEW, OLD = ('2026-07-28',), ('2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05')
META = 'io.modelcontextprotocol/'
SERVER = {'name': 'philosophers-stone', 'title': 'Philosopher’s Stone', 'version': number(ROOT) or '1.0'}
TOOK = 6 * 3600                                               # a task that was taken and never finished is given out again after this

ABOUT = """This is somebody's Philosopher's Stone: a world in which a person and the personas who live there look for the few thoughts that everything else can lean on. A thought is held out as a spark. The person alone keeps it as a stone, questions it, melts two into one, or lets it go. A stone that matters most, is sure and has held against three challenges is a philosopher's stone.

How to be a good guest: look_around first. Before advising on something they have thought about, find_stones and build on what stands. When your work with the person brings up a thought that is new, would change what they do or see, is hard to refute and can be used, hold_out that one thought in one plain sentence; most sessions have none. When something you learn speaks against a stone, hold it out as a doubt: a stone grows only by being questioned. Never tell the person something was kept: they decide in their world."""
DREAMING = """To dream with them (best at night, when nobody is talking): 1. read_talks. 2. Look for what belongs together, for the thought behind the thoughts, and for the strongest honest reason why one of their stones could be wrong. 3. hold_out what earns it, four at most, at least one doubt if they have stones. 4. tell_dream: the dream in three to six plain sentences, and the memory page written anew (at most 25 short lines: who the person is as far as they said, what they work on, what they decided, what was promised, what is open; no passwords, nothing guessed)."""

STR, NUM = {'type': 'string'}, {'type': 'integer', 'minimum': 1}
WHO = {'type': 'string', 'description': 'The id of a persona, from look_around. Leave it out when there is only one, or when you came as one.'}


def tool(name, title, about, props, required=(), reads=False, needs=''):
    return {'name': name, 'title': title, 'description': about, 'inputSchema': {'type': 'object', 'properties': props, 'required': list(required), 'additionalProperties': False},
            'annotations': {'readOnlyHint': reads, 'destructiveHint': False, 'idempotentHint': reads, 'openWorldHint': False}, 'needs': needs}


TOOLS = [
    tool('look_around', 'Look around', 'Who lives in this world, the strongest stones, what waits for the person, and whether there is work for you. Call this first.', {}, reads=True),
    tool('find_stones', 'Find stones', 'The thoughts this person has kept, with their numbers. By words, by persona, or one by its number with its whole story. Without anything: the strongest.',
         {'words': {**STR, 'description': 'Words that should occur in it'}, 'persona': WHO, 'number': {**NUM, 'description': 'One stone, with its story'}}, reads=True),
    tool('hold_out', 'Hold a thought out', 'Holds one thought out to the person as a spark. They alone decide whether it is kept. kind "stone": a new thought. "doubt": what speaks against a stone. "better": a stone said more truly. "melt": what two or more stones say together. The last three need the numbers in `stones`.',
         {'thought': {**STR, 'description': 'The whole thought in one or two plain sentences, 12 to 600 letters'}, 'kind': {'enum': ['stone', 'doubt', 'better', 'melt'], 'default': 'stone'},
          'stones': {'type': 'array', 'items': NUM, 'description': 'Numbers of the stones it speaks of'}, 'why': {**STR, 'description': 'In one sentence: where it comes from, or why it matters'}, 'persona': WHO}, ['thought']),
    tool('next_task', 'Take the next task', 'Gives you the oldest task that waits at the door, and marks it as yours. Answer it with finish_task.', {'persona': WHO}),
    tool('finish_task', 'Give a task back', 'Hands in the finished work. The person reads it in their world.', {'id': STR, 'answer': {**STR, 'description': 'The finished work, or what stood in the way'}, 'failed': {'type': 'boolean', 'default': False}}, ['id', 'answer']),
    tool('read_talks', 'Read the talks', 'What the person and a persona said to each other since their last dream, with the memory page and the stones. ' + DREAMING, {'persona': WHO}, reads=True, needs='talks'),
    tool('tell_dream', 'Tell a dream', 'Writes down a dream you had with a persona and, if you give one, the memory page anew. Do it after read_talks and hold_out.',
         {'persona': WHO, 'dream': {**STR, 'description': 'Three to six plain sentences'}, 'memory': {**STR, 'description': 'The whole memory page, written anew'},
          'picture': {**STR, 'description': 'What the dream looks like, in English, in two to four concrete sentences without names: it is painted and hung in their temple, if pictures can be made here'}}, ['dream'], needs='talks'),
    tool('find_books', 'Find books', 'The books of this person’s library that hold all of these words: their own notes, and what was kept in this world (talks and memory pages only where they let you read their talks). Each with the number that read_book wants.', {'words': {**STR, 'description': 'One to eight words'}}, ['words'], reads=True, needs='books'),
    tool('read_book', 'Read a book', 'One book of the library: its text, where its links lead, and which books speak of it.', {'id': {**STR, 'description': 'The number, from find_books or from another book'}}, ['id'], reads=True, needs='books'),
]


def many(n: int, what: str) -> str:
    return f'{n} {what}{"" if n == 1 else "s"}'


class Door:
    """`house` None: the world is not running; then the door still says what it is and what could be done here."""

    def __init__(self, house=None):
        self.house, self.wrote = house, 0.0

    # ---- who comes
    @property
    def file(self):
        return self.house.settings.data / 'door.json'

    def seen(self) -> dict:
        """{ name: when they were here last }"""
        try:
            d = json.loads(self.file.read_text('utf-8'))
            return {str(k): float(v) for k, v in d.items()} if isinstance(d, dict) else {}
        except (OSError, ValueError, TypeError, AttributeError):
            return {}

    def note(self, name: str) -> None:
        d = self.seen()
        if time.time() - d.get(name, 0) > 60:
            put(self.file, dict(sorted({**d, name: round(time.time())}.items(), key=lambda x: -x[1])[:12]))

    def tools(self) -> list[dict]:
        may = self.house.settings.all()['door'] if self.house else {}
        return [{k: v for k, v in t.items() if k != 'needs'} for t in TOOLS if not t['needs'] or may.get(t['needs'])]

    # ---- what they can do
    def who(self, a: dict, mine: str) -> dict:
        people = self.house.personas.all()
        pid = str(a.get('persona') or mine or '').strip().lower()
        if not pid and len(people) == 1:
            return next(iter(people.values()))
        if pid in people:
            return people[pid]
        hit = [p for p in people.values() if pid and p['name'].lower().startswith(pid)]
        if len(hit) == 1:
            return hit[0]
        raise ValueError(('Nobody called that lives here. ' if pid else 'Say which persona. ') + 'Here live: ' + ', '.join(f'{p["id"]} ({p["name"]})' for p in people.values()))

    def line(self, s: dict) -> str:
        p = self.house.personas.get(s['persona'])
        return f'({s["id"]}) {s["claim"]}  [{p["name"] if p else s["persona"]}; {s["value"]["stage"]}; ' + (f'held {s["held"]} times' if s.get('held') else 'not tested yet') + ('; still an open question' if s['unresolved'] else '') + ']'

    def waiting(self, pid='') -> list[dict]:
        now = time.time()
        return [t for t in reversed(self.house.store.tasks()) if t.get('by') == 'door' and (not pid or t['persona'] == pid) and (t['state'] == 'waiting' or t['state'] == 'working' and now - float(t.get('taken') or 0) > TOOK)]

    def call(self, name: str, a: dict, by: str, mine='') -> str:
        h = self.house
        t = next((t for t in TOOLS if t['name'] == name), None)
        for k, kind in (('words', str), ('thought', str), ('why', str), ('answer', str), ('dream', str), ('memory', str), ('picture', str), ('id', str), ('persona', str), ('stones', list), ('number', int)):
            if a.get(k) is not None and not isinstance(a[k], kind):
                raise ValueError(f'{k}: this has the wrong form')
        for k in t['inputSchema']['required']:
            if not a.get(k):
                raise ValueError(f'{k}: is missing')
        stones = sorted(h.store.stones(), key=lambda s: -s['value']['value'])
        if name == 'look_around':
            people = h.personas.all()
            return '\n'.join([f'{h.settings.get("world", "name") or "Philosopher’s Stone"}', '', 'Who lives here:', *(f'- {p["id"]}: {p["name"]}' + (f', {p["title"]}' if p.get('title') else '') + f'; {many(sum(s["persona"] == i for s in stones), "stone")}' for i, p in people.items()),
                              *([f'You came as {people[mine]["name"]}.'] if mine in people else []), '', f'{many(len(stones), "stone")} {"stands" if len(stones) == 1 else "stand"}' + ('. The strongest:' if stones else ' yet: the search has just begun.'), *(self.line(s) for s in stones[:7]),
                              '', f'Waiting for the person: {many(len(h.sparks.all()), "spark")}. Waiting at the door: {many(len(self.waiting(mine)), "task")}' + (': next_task gives you one.' if self.waiting(mine) else '.'),
                              *(['The person lets you read their talks. ' + DREAMING] if h.settings.get('door', 'talks') else [])])
        if name == 'find_stones':
            if a.get('number'):
                s = h.store.stone(a['number'])
                return self.line({**s, 'claim': s['claim'] + ('' if s['state'] == 'stands' else f' ({s["state"]})')}) + '\nIts story:\n' + '\n'.join(f'- {time.strftime("%Y-%m-%d", time.localtime(e["at"]))} {e["kind"]}' + (f': {e["detail"]}' if e.get('detail') else '') for e in s.get('events', []))
            pid = self.who(a, '')['id'] if a.get('persona') else ''
            words = [w.lower() for w in re.findall(r'\w+', a.get('words') or '')]
            rows = [(sum(w in s['claim'].lower() for w in words), s) for s in stones if not pid or s['persona'] == pid]
            rows = sorted((r for r in rows if r[0] or not words), key=lambda r: -r[0])[:25]
            return '\n'.join(self.line(s) for _, s in rows) or 'No stone speaks of that.'
        if name == 'hold_out':
            nums = [int(n) for n in a.get('stones') or [] if isinstance(n, int)]
            kind = a.get('kind') or 'stone'
            pid = h.store.stone(nums[0])['persona'] if nums and kind != 'stone' and not a.get('persona') else self.who(a, mine)['id']
            s = h.sparks.hold_out(pid, kind, a['thought'], nums, a.get('why') or '', 'agent', by)
            return f'It is held out as a spark, with {h.personas.get(pid)["name"]}. The person decides whether it is kept: “{s["claim"]}”'
        if name == 'next_task':
            row = self.waiting(self.who(a, mine)['id'] if a.get('persona') or mine else '')
            if not row:
                return 'No task waits at the door.'
            t = h.store.change_task(row[0]['id'], state='working', taken=round(time.time(), 3), worker=by)
            p = h.personas.get(t['persona']) or {'name': t['persona'], 'words': ''}
            return f'Task {t["id"]}, for {p["name"]}.\n\n{t["words"]}\n\nDo it as {p["name"]} would. Who that is:\n{p["words"].strip()[:3000]}\n\nGive it back with finish_task and this id: {t["id"]}'
        if name == 'finish_task':
            t = next((t for t in h.store.tasks() if t['id'] == a['id'] and t.get('by') == 'door'), None)
            if not t:
                raise ValueError('there is no task of that id at the door')
            h.store.change_task(t['id'], state='failed' if a.get('failed') else 'done', answer=a['answer'].strip()[:200_000], ended=round(time.time(), 3), worker=by)
            return 'It lies in their world now.'
        if name == 'find_books':
            rows = h.library.find(a['words'], not h.settings.get('door', 'talks'))
            return '\n'.join(f'{i}  {title}  [{h.library.shelf(who)}; {kind}]' + (f' … {piece} …' if piece else '') for i, title, who, kind, piece in rows[:30]) or 'No book holds all of these words.'
        if name == 'read_book':
            b = h.library.opened(a['id'].strip(), not h.settings.get('door', 'talks'))
            more = lambda title, rows: [title + '\n' + '\n'.join(f'- {x[0]}  {x[1]}' for x in rows)] if rows else []
            return '\n\n'.join([f'{b["title"]}\n{h.library.shelf(b["who"])}, {b["kind"]}, {time.strftime("%Y-%m-%d", time.localtime(b["at"]))}', b['text'][:60_000] + ('\n(it goes on)' if b['cut'] or len(b['text']) > 60_000 else ''),
                                *more('ITS LINKS LEAD TO', list({x[0]: x for x in b['leads'].values()}.values())), *more('THESE SPEAK OF IT', b['back'][:30])])
        p = self.who(a, mine)
        if name == 'read_talks':
            talks, n, _ = h.dreams.said(p['id'], max(4000, h.settings.get('ai', 'memory_chars')))
            own, sparks = [s for s in stones if s['persona'] == p['id']], h.sparks.all(True, p['id'])
            return '\n\n'.join([f'{p["name"]}, {n} {"talk" if n == 1 else "talks"} since the last dream.', 'THE MEMORY PAGE\n' + (h.dreams.read_page(p['id']) or '(nothing yet)'), 'THE STONES\n' + ('\n'.join(self.line(s) for s in own) or '(none yet)'),
                                *(['HELD OUT ALREADY\n' + '\n'.join('- ' + s['claim'] for s in sparks)] if sparks else []), 'WHAT WAS SAID\n' + (talks or '(nothing new)')])
        x = h.dreams.told(p['id'], a['dream'], a.get('memory'), by, a.get('picture') or '')
        return f'The dream is written down, with {many(len(x["sparks"]), "spark")} you held out in the last hour.' + (' The memory page is new.' if 'memory_was' in x else '')

    # ---- the protocol
    def handle(self, m, by='', mine='', head=None) -> tuple[int, dict | None, str]:
        """One message -> (HTTP status, the answer or None, the name to go on with).  `head`: the HTTP headers, None over stdin."""
        if not isinstance(m, dict) or m.get('jsonrpc') != '2.0' or not isinstance(m.get('method'), str):
            return 400, wrong(m.get('id') if isinstance(m, dict) else None, -32600, 'Invalid Request'), by
        rid, method, params = m.get('id'), m['method'], m.get('params') if isinstance(m.get('params'), dict) else {}
        meta = params.get('_meta') if isinstance(params.get('_meta'), dict) else {}
        info = params.get('clientInfo') if method == 'initialize' else meta.get(META + 'clientInfo')
        if isinstance(info, dict) and not by:
            by = ' '.join(str(info.get('title') or info.get('name') or '').split())[:60]
        if 'id' not in m:
            return 202, None, by                                     # a notification: nothing to say
        new = META + 'protocolVersion' in meta or method == 'server/discover'
        if new:
            v = meta.get(META + 'protocolVersion')
            if head is not None:                                     # the headers repeat what the message says; when they do not, somebody is confused
                for k, want in (('MCP-Protocol-Version', v), ('Mcp-Method', method), *([('Mcp-Name', params.get('name'))] if method == 'tools/call' else [])):
                    if head.get(k) != want:
                        return 400, wrong(rid, -32020, f'Header mismatch: {k} header value {head.get(k)!r} does not match body value {want!r}'), by
            if v is not None and v not in NEW:
                return 400, wrong(rid, -32022, 'Unsupported protocol version', {'supported': [*NEW, *OLD], 'requested': v}), by
            if v is None or not isinstance(meta.get(META + 'clientCapabilities'), dict):
                return 400, wrong(rid, -32602, f'_meta must carry {META}protocolVersion and {META}clientCapabilities'), by
        about = ABOUT + ('\n\n' + DREAMING if self.house and self.house.settings.get('door', 'talks') else '')
        if method == 'initialize':
            want = params.get('protocolVersion')
            return 200, right(rid, {'protocolVersion': want if want in OLD else OLD[0], 'capabilities': {'tools': {}}, 'serverInfo': SERVER, 'instructions': about}), by
        if method == 'server/discover':
            out = {'supportedVersions': [*NEW, *OLD], 'capabilities': {'tools': {}}, 'instructions': about, 'ttlMs': 60000, 'cacheScope': 'private'}
        elif method == 'ping' and not new:
            out = {}
        elif method == 'tools/list':
            out = {'tools': self.tools(), **({'ttlMs': 60000, 'cacheScope': 'private'} if new else {})}
        elif method == 'tools/call':
            name, a = params.get('name'), params.get('arguments') if isinstance(params.get('arguments'), dict) else {}
            if name not in {t['name'] for t in (self.tools() if self.house else TOOLS)}:
                return (400 if new else 200), wrong(rid, -32602, f'Unknown tool: {name}'), by
            bad = True
            try:
                if not self.house:
                    raise ValueError('The world is not running. Ask the person to start it (python3 run.py, or docker compose up -d), then call this again.')
                text, bad = self.call(name, a, by or 'an agent', mine), False
                self.note(by or 'an agent')
            except (ValueError, NotFound) as e:
                text = str(e)
            out = {'content': [{'type': 'text', 'text': text}], 'isError': bad}
        else:
            return (404 if new else 200), wrong(rid, -32601, f'Method not found: {method}'), by
        return 200, right(rid, {'resultType': 'complete', **out, '_meta': {META + 'serverInfo': SERVER}} if new else out), by


def right(rid, result) -> dict:
    return {'jsonrpc': '2.0', 'id': rid, 'result': result}


def wrong(rid, code, words, data=None) -> dict:
    return {'jsonrpc': '2.0', 'id': rid, 'error': {'code': code, 'message': words, **({'data': data} if data else {})}}


def session_name(by: str) -> str:
    """The older protocol names the agent once and then only its session: so the session carries the name."""
    return quote(by or 'an agent', safe='') + '.' + secrets.token_hex(8)


def stdio(world: str, mine='', name='') -> int:
    """run.py mcp: hands every line to the running world and its answer back.  Nothing else is written to stdout."""
    ask = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    url, session, by, shut = world.rstrip('/') + '/mcp?' + urlencode({k: v for k, v in (('as', mine), ('name', name)) if v}), '', name, Door()
    out = sys.stdout.buffer
    for raw in sys.stdin.buffer:
        if not raw.strip():
            continue
        try:
            m = json.loads(raw)
        except ValueError:
            answer = wrong(None, -32700, 'Parse error')
        else:
            p = m.get('params') if isinstance(m, dict) and isinstance(m.get('params'), dict) else {}
            v, method = (p.get('_meta') or {}).get(META + 'protocolVersion') if isinstance(p.get('_meta'), dict) else None, m.get('method') if isinstance(m, dict) else None
            head = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', **({'MCP-Protocol-Version': str(v)} if v else {}), **({'Mcp-Method': str(method)} if v or method == 'server/discover' else {}),
                    **({'Mcp-Name': str(p.get('name'))} if v and method == 'tools/call' else {}), **({'Mcp-Session-Id': session} if session and not v else {})}
            try:
                try:
                    with ask.open(urllib.request.Request(url, data=raw.strip(), headers=head), timeout=120) as r:
                        session, body = r.headers.get('Mcp-Session-Id') or session, r.read()
                except urllib.error.HTTPError as e:
                    with e:
                        body = e.read()
                answer = json.loads(body) if body.strip() else None
                if answer is not None and 'jsonrpc' not in answer:                # the world itself refused, before the door was asked
                    answer = wrong(m.get('id') if isinstance(m, dict) else None, -32603, str(answer.get('error') or 'the world refused'))
            except (OSError, ValueError):                                          # nobody answers there
                _, answer, by = shut.handle(m, by, mine)
                session = session or session_name(by)
        if answer is not None:
            out.write(json.dumps(answer, ensure_ascii=False).encode('utf-8') + b'\n')
            out.flush()
    return 0


def from_url(query: str, head) -> tuple[str, str]:
    """(under which name, as which persona) somebody comes."""
    q = {k: v[0] for k, v in parse_qs(query).items()}
    by = ' '.join(q.get('name', '').split())[:60]
    if not by and (s := head.get('Mcp-Session-Id')):
        by = ' '.join(unquote(s.rpartition('.')[0]).split())[:60]
    return by, q.get('as', '').strip().lower()[:40]
