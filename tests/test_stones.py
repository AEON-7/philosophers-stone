#!/usr/bin/env python3
"""From a talk to a stone:   python3 tests/test_stones.py        (about ten seconds, nothing leaves the computer)

A thought is held out and kept, let go, doubted; a persona dreams and remembers; agents come to the door in both ways of the protocol; a harness keeps the talks itself."""
from __future__ import annotations

import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import tomllib
import unittest
import unittest.mock
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import standin_model  # noqa: E402
import test_world  # noqa: E402

from server import door, settings, trial  # noqa: E402
from server.prompt import prompt, short  # noqa: E402
from server.app import House  # noqa: E402
from server.dream import forms  # noqa: E402
from server.sparks import Marks, like  # noqa: E402

MODERN = {'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {}, 'io.modelcontextprotocol/clientInfo': {'name': 'ada', 'title': 'Ada'}}


class Lines(unittest.TestCase):
    def test_a_line_is_found_wherever_a_piece_ends(self):
        for text, shown, found in (
                ('A [note] and a[0], [[wiki]] stays.\n\n[[stone: A plan breaks at its roof.]]', 'A [note] and a[0], [[wiki]] stays.', [('stone', [], 'A plan breaks at its roof.')]),
                ('Yes.\n\n**[[Stone: Bold.]]**\nmore', 'Yes.\nmore', [('stone', [], 'Bold.')]),
                ('[[doubt 3: it may fail]]\n[[melt 3 and 5: both say so]]\n[[better #7: x y]]\n[[stone by the river: stays]] [[doubt 3 reasons are given]]', '\n[[stone by the river: stays]] [[doubt 3 reasons are given]]', [('doubt', [3], 'it may fail'), ('melt', [3, 5], 'both say so'), ('better', [7], 'x y')]),
                ('cut [[stone: never closed\nnext', 'cut\nnext', [('stone', [], 'never closed')]), ('[[stonework]] and [[stone]] stay', '[[stonework]] and [[stone]] stay', []), ('Ends with [', 'Ends with [', [])):
            for n in range(1, len(text) + 1):
                m = Marks()
                out = ''.join(m.feed(text[i:i + n]) for i in range(0, len(text), n)) + m.feed('', True)
                self.assertEqual((out, [(k, i, c.strip()) for k, i, c in m.found]), (shown, found), (text, n))

    def test_the_same_thought_is_noticed(self):
        self.assertTrue(like('A plan breaks at its roof, not at its flame.', 'A plan breaks at its roof and not at its flame'))
        self.assertFalse(like('A plan breaks at its roof, not at its flame.', 'A question is a roof for people who disagree.'))
        self.assertTrue(like('水が入る場所を直せ、溜まる場所ではない', '水が入る場所を直せ。溜まる場所ではない。'))
        self.assertFalse(like('水が入る場所を直せ、溜まる場所ではない', '問いは人々の屋根である'))


class Trial(unittest.TestCase):
    def test_a_wrong_answer_does_not_pass(self):
        for words, ok in (('Marigold.', True), ('She is called Marigold. I do not forget boats.', True), ('I don’t know that one. My page says the person is called Marigold.', False), ('You have not told me.', False)):
            self.assertEqual(trial.known(words), ok, words)


class Home(unittest.TestCase):
    """A house without a server around it."""

    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-test-'))
        self.addCleanup(shutil.rmtree, self.home, True)
        self.model = standin_model.start()
        self.addCleanup(self.model.server_close)
        self.addCleanup(self.model.shutdown)
        self.set('ai', base_url=self.model.url)
        self.set('world', packs=['starter'])
        self.h = House(self.home)

    def set(self, part, **values):
        settings.Settings(self.home).set(part, **values)

    def say(self, pid, text, sid=None):
        sid, out = sid or self.h.store.new_session(pid), []
        self.h.talks.turn(self.h.talks.begin(pid, sid), sid, text, lambda n, d: out.append((n, d)))
        return sid, out

    def test_who_keeps_a_stone(self):
        h = self.h
        sid, ev = self.say('tobren', 'Think of it #hold')
        self.assertNotIn('[[', json.dumps([d for n, d in ev if n in ('delta', 'done')]))
        self.assertNotIn('[[', json.dumps(h.store.history('tobren', sid)), 'the line is not kept in the talk')
        spark = next(d for n, d in ev if n == 'spark')
        self.assertEqual((spark['kind'], spark['from'], spark['session'], h.store.stones()), ('stone', 'talk', sid, []))
        self.assertEqual([q['claim'] for q in h.world.temple('tobren')['quarry']], [spark['claim']])
        r = h.sparks.decide(spark['id'], 'keep', words='We mend where it hurts, not where it starts.')
        self.assertEqual((r['stone']['claim'], r['stone']['persona'], r['stone']['events'][0]['detail']), ('We mend where it hurts, not where it starts.', 'tobren', 'held out in a talk by Tobren Ashlight, in your words'))
        fate = f'“{spark["claim"]}” (the person has kept it)'                       # the line itself is gone from the talk; whoever held it out must know
        self.assertIn('- ' + fate, h.talks.system(h.personas.get('tobren'), '', session=sid))
        self.assertNotIn(fate, h.talks.system(h.personas.get('tobren'), '', session=h.store.new_session('tobren')))
        self.assertIn('held this out to the person: ' + fate, h.dreams.said('tobren', 9000)[0])
        with self.assertRaisesRegex(ValueError, 'already'):
            h.sparks.decide(spark['id'], 'let go')
        self.assertEqual(h.sparks.hold_out('ivenna', 'stone', '問いは人々の屋根である')['state'], 'open', 'a language without spaces')
        with self.assertRaisesRegex(ValueError, 'a stone already'):
            h.sparks.hold_out('tobren', 'stone', 'We mend where it hurts and not where it starts')
        self.assertIn('(1) We mend where it hurts', self.h.talks.system(h.personas.get('tobren'), ''))
        self.set('stones', hold_out=False)
        self.assertNotIn('[[stone', self.h.talks.system(h.personas.get('tobren'), ''))
        self.assertFalse([d for n, d in self.say('tobren', 'Another #hold')[1] if n == 'spark'])

    def test_a_doubt_a_better_word_and_a_melting(self):
        h = self.h
        a, b = (h.store.add_stone(c, 'ivenna')['id'] for c in ('A question is a roof for people who disagree.', 'What nobody asks aloud decides the evening.'))
        x = h.sparks.hold_out('ivenna', 'doubt', 'Some questions drive people apart for good.', [a])
        self.assertEqual(h.sparks.decide(x['id'], 'held')['stone']['held'], 1)
        x = h.sparks.hold_out('ivenna', 'better', 'A shared question is a roof for people who disagree.', [a])
        self.assertEqual(h.sparks.decide(x['id'], 'keep')['stone']['claim'], 'A shared question is a roof for people who disagree.')
        x, y = h.sparks.hold_out('ivenna', 'melt', 'The unasked question is the house in which people disagree.', [a, b]), h.sparks.hold_out('ivenna', 'doubt', 'Evenings are decided by tiredness.', [b])
        made = h.sparks.decide(x['id'], 'keep')['stone']
        self.assertEqual((made['from'], made['held'], [s['id'] for s in h.store.stones()]), ([a, b], 2, [made['id']]))
        self.assertEqual({s['id']: s['state'] for s in h.sparks.all(False)}[y['id']], 'faded', 'a doubt goes with its stone')
        for bad in (('melt', 'Only one stone is named here.', [made['id']]), ('doubt', 'It speaks of nothing at all.', []), ('doubt', 'It speaks of an old stone.', [a]), ('stone', 'short', []), ('gift', 'This is no kind of spark.', [])):
            with self.assertRaises(ValueError):
                h.sparks.hold_out('ivenna', *bad)

    def test_the_person_is_not_buried(self):
        h, words = self.h, ('river', 'lantern', 'harbour', 'orchard', 'mountain', 'violin', 'window', 'candle', 'market', 'anchor', 'garden', 'bridge', 'thunder', 'mirror', 'blanket', 'compass', 'feather', 'whistle')
        for i, w in enumerate(words):
            h.sparks.hold_out('tobren', 'stone', f'{w} {w[::-1]} {w}s teach patience{i}')
        self.assertEqual(len(h.sparks.all()), 16)
        sid = h.store.new_session('ivenna')
        for i in range(4):
            took = h.sparks.take([('stone', [], f'{words[i]} {words[-i - 1]} number{i} holds')], 'ivenna', source='talk', session=sid)
            self.assertEqual(len(took), int(i < 3))

    def test_a_dream(self):
        h = self.h
        a = h.store.add_stone('Most broken lamps have a good flame.', 'tobren')['id']
        self.say('tobren', 'My boat is called Marigold and she leaks at the stern.')
        self.assertTrue(h.dreams.due('tobren', time.time()))
        x = h.dreams.dream('tobren')
        self.assertEqual((x['state'], x['talks']), ('done', 1), x)
        self.assertIn('Marigold', (self.home / 'data' / 'memory' / 'tobren.md').read_text())
        self.assertIn('Marigold', h.talks.system(h.personas.get('tobren'), ''))
        self.assertNotIn('Marigold', h.talks.system(h.personas.get('ivenna'), ''), 'a page belongs to one persona')
        self.assertEqual({(s['kind'], tuple(s['stones']), s['from'], s['dream']) for s in h.sparks.all()}, {('stone', (), 'dream', x['id']), ('doubt', (a,), 'dream', x['id'])})
        asked = forms(h.dreams.stones('tobren'))
        self.assertLess(asked.index(f'stone {a}: “' + h.store.stone(a)['claim']), asked.index(f'[[doubt {a}:'), 'the words of a stone stand beside its number')
        self.assertNotIn('[[', x['words'])
        self.assertEqual(len(h.store.stones()), 1, 'a dream makes no stone')
        self.assertFalse(h.dreams.due('tobren', time.time()))
        h.dreams.write_page('tobren', '- They like short sentences.')
        self.say('tobren', 'The second boat is called Juniper.')
        x = h.dreams.dream('tobren')
        self.assertEqual(x['memory_was'], '- They like short sentences.')
        self.assertIn('- They like short sentences.', self.model.seen[-2]['body']['messages'][-1]['content'])
        self.assertNotIn('Marigold', self.model.seen[-2]['body']['messages'][-1]['content'], 'what was dreamed over is not sent again')
        self.set('dream', memory=False)
        self.assertNotIn('Juniper', h.talks.system(h.personas.get('tobren'), ''))

    def test_what_the_person_writes_while_they_dream_stays(self):
        d = self.h.dreams
        self.say('tobren', 'My boat is called Marigold.')
        real = d._ask

        def ask(p, dream, words):
            if 'page' in dream:
                d.write_page('tobren', '- Written by hand just now.')
            return real(p, dream, words)
        d._ask = ask
        x = d.dream('tobren')
        self.assertEqual((x['state'], d.read_page('tobren')), ('done', '- Written by hand just now.'))
        self.assertNotIn('memory_was', x)

    def test_a_long_page_comes_back_whole(self):
        d, long = self.h.dreams, '- A line about boats.\n' * 900 + '- The end.'
        d.write_page('tobren', 'x')
        d._page('tobren').write_text(long)
        self.say('tobren', 'My boat is called Marigold.')
        x = d.dream('tobren')
        self.assertNotEqual(d.read_page('tobren'), long)
        d.page_back(x['id'])
        self.assertEqual(d.read_page('tobren'), long)

    def test_a_dream_that_fails_loses_nothing(self):
        self.say('tobren', 'My boat is called Marigold.')
        self.set('ai', base_url='http://127.0.0.1:9/v1')
        x = self.h.dreams.dream('tobren')
        self.assertEqual(x['state'], 'failed')
        self.assertIn('No model answers', x['error'])
        self.assertTrue(self.h.dreams.due('tobren', time.time()))
        self.set('ai', base_url=self.model.url)
        self.assertEqual(self.h.dreams.dream('tobren')['talks'], 1)

    def test_the_night_comes_once(self):
        d = self.h.dreams
        at = lambda day, hour: datetime.datetime(2030, 5, day, hour, 10).timestamp()
        began = []
        d.begin = lambda pids, night=False: began.append(pids) or pids
        self.say('tobren', 'Good evening')
        self.assertEqual(d.tick(at(1, 12), False), [])
        self.assertFalse((self.home / 'data' / 'dreams').exists(), 'switched off it leaves nothing behind')
        self.set('dream', at_night=True, hour=3)
        self.assertEqual(d.tick(at(1, 12), False), [], 'not in the middle of the day it was switched on')
        self.assertEqual(d.tick(at(2, 2), False), [])
        self.assertEqual(d.tick(at(2, 3), True), [], 'not while somebody talks')
        self.assertEqual(d.tick(at(2, 3), False), ['tobren'])
        self.assertEqual(d.tick(at(2, 4), False), [])
        self.assertEqual(d.tick(at(5, 9), False), ['tobren'], 'the computer slept through the night')
        self.assertEqual(len(began), 2)
        self.assertEqual(d.tick(at(20, 9), False), ['tobren'])
        self.assertEqual(d.tick(at(6, 9), False), [], 'the clock had run ahead ...')
        self.assertEqual(d.tick(at(7, 9), False), ['tobren'], '... and the nights go on all the same')

    def test_a_harness_that_keeps_the_talks(self):
        for how in ('hermes', 'user'):
            harness = standin_model.start(remembers=True)
            self.addCleanup(harness.server_close)
            self.addCleanup(harness.shutdown)
            self.set('ai', base_url=harness.url, session=how)
            sid, _ = self.say('tobren', 'My boat is called Marigold.')
            _, ev = self.say('tobren', 'What is my boat called?', sid)
            self.assertIn('Marigold', ev[-1][1]['content'], how)
            self.assertEqual([m['role'] for m in harness.seen[-1]['body']['messages']], ['system', 'user'], 'only who they are, and the new words')
            self.assertEqual(harness.seen[-1]['session'], sid)
            self.assertNotIn('Marigold', self.say('tobren', 'What is my boat called?')[1][-1][1]['content'], 'another talk is another talk')

    def test_a_mind_of_ones_own(self):
        other = standin_model.start(key='their-own-key')
        self.addCleanup(other.server_close)
        self.addCleanup(other.shutdown)
        self.set('ai', model='standin-2')
        settings.Settings.keep_secret(self.home / 'secrets' / 'ai.key', 'the-common-key')
        self.set('minds', ivenna=other.url)
        self.assertEqual(settings.Settings(self.home).faults(), [])
        self.assertIn('error', [n for n, _ in self.say('ivenna', 'Hello')[1]])
        self.assertFalse([s for s in other.seen if s['auth']], 'the common key is not shown to another server')
        settings.Settings.keep_secret(self.home / 'secrets' / 'ivenna.key', 'their-own-key')
        self.assertIn('Ivenna Moss here', self.say('ivenna', 'Hello')[1][-1][1]['content'])
        self.assertEqual((other.seen[-1]['auth'], other.seen[-1]['body']['model']), ('Bearer their-own-key', 'standin-1'))
        self.say('tobren', 'Hello')
        self.assertEqual((self.model.seen[-1]['auth'], self.model.seen[-1]['body']['model']), ('Bearer the-common-key', 'standin-2'))
        self.set('minds', ivenna='somewhere')
        self.assertIn('[minds] ivenna', ' '.join(settings.Settings(self.home).faults()))


class Union(unittest.TestCase):
    """The guide sees just the offerings. A draft and a decision are different calls."""

    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix='stone-union-'))
        self.addCleanup(shutil.rmtree, self.home, True)
        self.model = standin_model.start()
        self.addCleanup(self.model.server_close)
        self.addCleanup(self.model.shutdown)
        settings.Settings(self.home).set('ai', base_url=self.model.url, session='hermes')
        self.w = test_world.Running(self.home)
        self.addCleanup(self.w.stop)

    def test_draft_is_isolated_and_melting_requires_a_separate_decision(self):
        post, get = self.w.post, self.w.get
        pair = ['How can a bridge flex?', 'A reed yields to the current.']
        a, b = [post('/x/stones', {'persona': who, 'claim': claim}) for who, claim in zip(('plato', 'thoth'), pair)]
        post('/x/stones', {'persona': 'thoth', 'claim': 'A third stone must stay unseen.'})
        before = get('/x/stones')
        request = {'persona': 'thoth', 'pair': pair}
        draft = post('/x/union', request)
        self.assertIn('Thoth', draft['claim'])
        post('/x/union', request)
        first, second = self.model.seen[-2:]
        self.assertTrue(first['session'])
        self.assertNotEqual(first['session'], second['session'])
        system, words = first['body']['messages']
        self.assertNotIn('third stone must stay unseen', system['content'])
        self.assertEqual(json.loads(words['content']), pair)
        self.assertEqual(get('/x/stones'), before)
        self.assertEqual(get('/x/talks/thoth')['talks'], [])
        self.assertEqual(get('/x/sparks')['sparks'], [])
        saved = post('/x/stones', {'persona': 'thoth', 'claim': 'A flexible bridge borrows a reed’s strength.',
                                   'melt': [a['id'], b['id']], 'melt_claims': pair})
        self.assertEqual(saved['from'], [a['id'], b['id']])
        self.assertEqual([x['into'] for x in get('/x/stones?all=1')['stones'] if x['state'] == 'melted'], [saved['id']] * 2)

    def test_bad_input_failure_and_stale_stones(self):
        post = self.w.post
        for pair in (None, ['a'], ['a', 'b', 'c'], ['a', 1], [' ', 'b'], ['ONE', ' one '], ['x' * 2001, 'b']):
            post('/x/union', {'persona': 'plato', 'pair': pair}, want=400)
        post('/x/union', {'persona': 'absent', 'pair': ['a', 'b']}, want=404)
        self.assertEqual(self.model.seen, [])
        post('/x/union', {'persona': 'plato', 'pair': ['Light', '#busy']}, want=503)
        post('/x/union', {'persona': 'plato', 'pair': ['Light', 'Shade']})
        ids = [post('/x/stones', {'persona': 'plato', 'claim': text})['id'] for text in ('Light', 'Shade')]
        post('/x/stones/' + str(ids[0]), {'do': 'word', 'words': 'Sunlight'})
        post('/x/stones', {'persona': 'plato', 'claim': 'A shadow needs light.', 'melt': ids, 'melt_claims': ['Light', 'Shade']}, want=400)
        self.assertEqual([x['id'] for x in self.w.get('/x/stones')['stones']], ids)


class AtTheDoor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.home = Path(tempfile.mkdtemp(prefix='stone-test-'))
        cls.model = standin_model.start()
        settings.Settings(cls.home).set('ai', base_url=cls.model.url)
        settings.Settings(cls.home).set('world', packs=['starter'])
        cls.w = test_world.Running(cls.home)

    @classmethod
    def tearDownClass(cls):
        cls.w.stop()
        cls.model.shutdown()
        cls.model.server_close()
        shutil.rmtree(cls.home, True)

    def mcp(self, method, params=None, head=None, query='', rid=1):
        m = {'jsonrpc': '2.0', 'method': method, **({'id': rid} if rid else {}), **({'params': params} if params is not None else {})}
        code, data, headers = self.w.ask('POST', '/mcp' + query, m, head, raw=True)
        return code, json.loads(data) if data else None, headers

    def modern(self, method, head=None, meta=None, **params):
        h = {'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': method, **({'Mcp-Name': params['name']} if 'name' in params else {}), **(head or {})}
        return self.mcp(method, {**params, '_meta': MODERN if meta is None else meta}, {k: v for k, v in h.items() if v})

    def use(self, name, **a):
        r = self.modern('tools/call', name=name, arguments=a)[1]['result']
        return r['content'][0]['text'], r['isError']

    def test_1_the_older_way(self):
        code, d, head = self.mcp('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'claude-code', 'version': '2'}})
        self.assertEqual((code, d['result']['protocolVersion'], d['result']['capabilities']), (200, '2025-06-18', {'tools': {}}))
        self.assertIn('hold_out', d['result']['instructions'])
        s = {'Mcp-Session-Id': head['Mcp-Session-Id'], 'MCP-Protocol-Version': '2025-06-18'}
        self.assertEqual(self.mcp('notifications/initialized', {}, s, rid=None)[:2], (202, None))
        self.assertEqual(self.mcp('ping', None, s)[1]['result'], {})
        tools = self.mcp('tools/list', None, s)[1]['result']['tools']
        self.assertEqual({t['name'] for t in tools}, {'look_around', 'find_stones', 'hold_out', 'next_task', 'finish_task'}, 'the talks stay shut until the person opens them')
        self.assertTrue(all(t['inputSchema']['type'] == 'object' and set(t) == {'name', 'title', 'description', 'inputSchema', 'annotations'} for t in tools))
        r = self.mcp('tools/call', {'name': 'look_around', 'arguments': {}}, s)[1]['result']
        self.assertIn('tobren: Tobren Ashlight', r['content'][0]['text'])
        self.assertIn('claude-code', self.w.get('/x/door')['seen'])
        self.assertEqual(self.mcp('resources/list', None, s)[1]['error']['code'], -32601)
        self.assertEqual(self.mcp('initialize', {'protocolVersion': '1999-01-01'})[1]['result']['protocolVersion'], '2025-11-25')

    def test_2_the_new_way(self):
        code, d, _ = self.modern('server/discover')
        self.assertEqual((code, d['result']['resultType'], d['result']['supportedVersions'][0]), (200, 'complete', '2026-07-28'))
        self.assertEqual(d['result']['_meta']['io.modelcontextprotocol/serverInfo']['name'], 'philosophers-stone')
        self.assertEqual(self.modern('tools/list')[1]['result']['resultType'], 'complete')
        for want, call in (((400, -32020), lambda: self.modern('tools/list', {'Mcp-Method': 'tools/call'})), ((400, -32020), lambda: self.modern('tools/call', {'Mcp-Name': None}, name='look_around')),
                           ((400, -32022), lambda: self.modern('tools/list', {'MCP-Protocol-Version': '2031-01-01'}, {**MODERN, 'io.modelcontextprotocol/protocolVersion': '2031-01-01'})),
                           ((400, -32602), lambda: self.modern('tools/list', meta={'io.modelcontextprotocol/protocolVersion': '2026-07-28'})), ((404, -32601), lambda: self.modern('ping')), ((400, -32602), lambda: self.modern('tools/call', name='sing'))):
            code, d, _ = call()
            self.assertEqual((code, d['error']['code']), want, d)

    def test_3_what_a_guest_can_do(self):
        w = self.w
        self.assertEqual(self.use('hold_out', thought='A guest sees the crack that the owner walks past.')[1], True, 'two people live here: which one?')
        text, bad = self.use('hold_out', thought='A guest sees the crack that the owner walks past.', persona='Tobren', why='It came up in the review.')
        self.assertFalse(bad, text)
        x = w.get('/x/sparks')['sparks'][0]
        self.assertEqual((x['by'], x['from'], x['persona'], w.get('/x/stones')['stones']), ('Ada', 'agent', 'tobren', []), 'a guest makes no stone')
        n = w.post(f'/x/sparks/{x["id"]}', {'do': 'keep', 'tier': 'profound'})['stone']['id']
        self.assertIn(f'({n}) A guest sees', self.use('find_stones', words='crack owner')[0])
        self.assertIn('held out by Ada', self.use('find_stones', number=n)[0])
        self.assertEqual(self.use('hold_out', thought='Owners who look often see it first.', kind='doubt', stones=[n])[1], False)
        self.assertEqual(w.get('/x/sparks')['sparks'][0]['of'][0]['id'], n)
        self.assertEqual(self.use('hold_out', thought='short')[1], True)
        self.assertEqual(self.use('find_stones', number='1')[1], True)

    def test_4_a_task_waits_at_the_door(self):
        w = self.w
        self.assertIn('No task', self.use('next_task')[0])
        t = w.post('/x/tasks', {'persona': 'ivenna', 'words': 'Draw the map of a small question.', 'by': 'door'})
        time.sleep(0.3)
        self.assertEqual(w.get('/x/tasks')['tasks'][0]['state'], 'waiting')
        text, _ = self.use('next_task')
        self.assertIn('Draw the map', text)
        self.assertIn(t['id'], text)
        self.assertIn('No task', self.use('next_task')[0], 'nobody gets it twice')
        self.assertFalse(self.use('finish_task', id=t['id'], answer='Here it is.')[1])
        t = w.get('/x/tasks')['tasks'][0]
        self.assertEqual((t['state'], t['answer'], t['worker']), ('done', 'Here it is.', 'Ada'))

    def test_5_dreaming_with_them(self):
        w = self.w
        w.say('tobren', w.post('/api/chat/tobren/new')['session_id'], 'My boat is called Marigold.')
        self.assertEqual(self.modern('tools/call', name='read_talks', arguments={})[1]['error']['code'], -32602)
        w.post('/x/door', {'talks': True})
        text, _ = self.use('read_talks', persona='tobren')
        self.assertIn('My boat is called Marigold.', text)
        self.use('hold_out', persona='tobren', thought='The name of a boat is the first promise made to her.')
        text, bad = self.use('tell_dream', persona='tobren', dream='The boat was called by her name and turned round.', memory='- Their boat is called Marigold.')
        self.assertFalse(bad, text)
        d = w.get('/x/dreams')
        self.assertEqual((d['dreams'][0]['by'], d['pages']['tobren'], len(d['dreams'][0]['sparks']) >= 1), ('Ada', '- Their boat is called Marigold.', True))
        self.assertIn('nothing new', self.use('read_talks', persona='tobren')[0])
        self.assertEqual(w.post('/x/memory/tobren', {'text': ''})['page'], '')
        w.post('/x/door', {'talks': False})

    def test_6_who_may_not_come_in(self):
        self.assertEqual(self.mcp('tools/list', head={'Origin': 'https://evil.example'})[0], 403)
        self.assertEqual(self.mcp('tools/list', head={'Host': 'evil.example'})[0], 403)
        self.assertEqual(self.mcp('tools/list', head={'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(self.w.ask('GET', '/mcp')[0], 405)
        self.assertEqual(self.w.ask('DELETE', '/mcp')[0], 405)
        self.w.post('/x/door', {'open': False})
        self.assertEqual(self.mcp('tools/list')[0], 404)
        self.w.post('/x/door', {'open': True})

    def program(self, port, lines, *more):
        p = subprocess.run([sys.executable, str(ROOT / 'run.py'), 'mcp', '--home', str(self.home), '--port', str(port), *more], input='\n'.join(json.dumps(x) if not isinstance(x, str) else x for x in lines) + '\n', capture_output=True, text=True, timeout=30)
        self.assertEqual((p.returncode, p.stderr), (0, ''))
        return [json.loads(x) for x in p.stdout.splitlines()]

    def test_7_as_a_program(self):
        call = lambda rid, name, **a: {'jsonrpc': '2.0', 'id': rid, 'method': 'tools/call', 'params': {'name': name, 'arguments': a}}
        old = [{'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-11-25', 'capabilities': {}, 'clientInfo': {'name': 'goose'}}}, {'jsonrpc': '2.0', 'method': 'notifications/initialized'},
               call('two', 'hold_out', thought='What is said by a stranger is often heard first.'), 'no json', {'jsonrpc': '2.0', 'id': 3, 'method': 'tools/list'}]
        a = self.program(self.w.port, old, '--as', 'ivenna')
        self.assertEqual([x.get('id') for x in a], [1, 'two', None, 3])
        self.assertIn('with Ivenna Moss', a[1]['result']['content'][0]['text'])
        self.assertEqual(self.w.get('/x/sparks')['sparks'][0]['by'], 'goose')
        new = [{'jsonrpc': '2.0', 'id': 1, 'method': 'server/discover', 'params': {'_meta': MODERN}}, {**call(2, 'look_around'), 'params': {'name': 'look_around', 'arguments': {}, '_meta': MODERN}}]
        a = self.program(self.w.port, new, '--name', 'Büro Ada')
        self.assertEqual([x['result']['resultType'] for x in a], ['complete', 'complete'])
        self.assertIn('Büro Ada', self.w.get('/x/door')['seen'])
        a = self.program(9, old)                                     # the world sleeps: the door still says what it is
        self.assertEqual(a[0]['result']['protocolVersion'], '2025-11-25')
        self.assertEqual((a[1]['result']['isError'], 'not running' in a[1]['result']['content'][0]['text']), (True, True))
        self.assertGreater(len(a[3]['result']['tools']), 3)

    def test_8_the_trial(self):
        before = sorted(str(p) for p in self.home.rglob('*'))
        p = subprocess.run([sys.executable, str(ROOT / 'run.py'), 'try', '--home', str(self.home)], capture_output=True, text=True, timeout=60)
        self.assertEqual((p.returncode, p.stdout.count('NOT YET')), (0, 0), p.stdout + p.stderr)
        self.assertEqual(p.stdout.count('works  '), 10, p.stdout)
        self.assertEqual(sorted(str(p) for p in self.home.rglob('*')), before, 'the trial leaves the world as it was')


class Papers(unittest.TestCase):
    def test_the_prompt_is_the_same_everywhere(self):
        self.assertIn('```text\n' + prompt() + '\n```', (ROOT / 'README.md').read_text('utf-8'))
        with tempfile.TemporaryDirectory() as d:
            s = settings.Settings(Path(d))
            here = prompt(s, 'http://127.0.0.1:24780')
            self.assertIn(short(ROOT), here)
            self.assertIn(short(Path(d)), here)
            self.assertNotIn('{', here + prompt())
            said = subprocess.run([sys.executable, str(ROOT / 'run.py'), 'prompt', '--home', d], capture_output=True, text=True, timeout=20).stdout.strip()
            self.assertEqual(said, prompt(s))
        for path in re.findall(r'(?:skills/)[\w/-]+\.md|AGENTS\.md', prompt()):
            self.assertTrue((ROOT / path).is_file(), path)

    def test_a_shown_prompt_does_not_name_the_account(self):
        with tempfile.TemporaryDirectory() as d, unittest.mock.patch.object(Path, 'home', return_value=Path(d)):
            for given, told in ((Path(d) / 'a' / 'my stone', '~/a/my stone'), (Path(d), '~'), (Path(d + '-other'), str(Path(d + '-other').resolve()))):
                self.assertEqual(short(given), told)
            here = prompt(settings.Settings(Path(d) / 'world'), 'http://127.0.0.1:24780')
            self.assertIn('What it keeps is in ~/world. (~ is my home folder.) It runs at', here)
            self.assertNotIn(str(Path(d).resolve()), here)
        with unittest.mock.patch.object(Path, 'home', side_effect=RuntimeError):
            self.assertEqual(short(ROOT), str(ROOT))

    def test_the_skills(self):
        there = {d.parent.name: d.read_text('utf-8') for d in (ROOT / 'skills').glob('*/SKILL.md')}
        self.assertEqual(set(there), set(re.findall(r'stone-(?:setup|harness|persona|library|guest|realm)', prompt())))
        known = tomllib.loads((ROOT / 'settings.example.toml').read_text('utf-8'))
        commands = re.search(r"nargs='\?', choices=\(([^)]*)\), default='run'", (ROOT / 'run.py').read_text('utf-8')).group(1)
        for name, text in there.items():
            head = dict(line.split(': ', 1) for line in text.split('---')[1].strip().splitlines())
            self.assertEqual(head['name'], name, 'the name is the folder')
            self.assertTrue(40 < len(head['description']) <= 1024 and ': ' not in head['description'], name)
            for path in re.findall(r'`((?:docs|skills|packs)/[\w./-]+)`', text):
                self.assertTrue((ROOT / path).exists(), f'{name}: {path}')
            for part, key in re.findall(r'`\[(\w+)\] (\w+)', text):
                self.assertIn(key, known[part], f'{name}: [{part}] {key}')
            for do in re.findall(r'run\.py (\w+)', text):
                self.assertIn(f"'{do}'", commands, name)
        for t in door.TOOLS:
            self.assertIn(t['name'], there['stone-guest'])

    def test_every_tool_and_setting_is_explained(self):
        text = (ROOT / 'docs' / 'HARNESS.md').read_text('utf-8') + (ROOT / 'docs' / 'STONES.md').read_text('utf-8')
        for t in door.TOOLS:
            self.assertIn(f'`{t["name"]}`', text)
        for part, keys in (('ai', ('session', 'timeout')), ('minds', ()), ('stones', ('hold_out',)), ('dream', ('at_night', 'hour', 'memory', 'learn', 'recall')), ('door', ('open', 'talks'))):
            self.assertIn(f'[{part}]', text)
            for k in keys:
                self.assertRegex(text, rf'\b{re.escape(k)}\b')


if __name__ == '__main__':
    os.environ.setdefault('PYTHONDONTWRITEBYTECODE', '1')
    unittest.main(verbosity=2)
