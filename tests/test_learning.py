#!/usr/bin/env python3
"""They learn from answers that went wrong, and remember earlier talks:   python3 tests/test_learning.py        (a few seconds, with a stand-in for the model)"""
from __future__ import annotations

import contextlib
import io
import shutil
import sys
import tempfile
import time
import unittest
import unittest.mock
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import standin_model  # noqa: E402

from server import faults, lessons, settings, trial  # noqa: E402
from server.app import House  # noqa: E402
from server.store import NotFound  # noqa: E402

GOOD = 'A roof wants dry slates, a patient hand, and somebody who holds the ladder. Begin on the side where the rain comes from, and look at the nails before you look at the slates.'


class Home(unittest.TestCase):
    """A house without a server around it, and a mind that is a stand-in."""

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

    def say(self, pid, text):
        sid, out = self.h.store.new_session(pid), []
        self.h.talks.turn(self.h.talks.begin(pid, sid), sid, text, lambda n, d: out.append((n, d)))
        return sid, out


class Rules(unittest.TestCase):
    def kinds(self, ask, answer, before=()):
        return faults.look(ask, answer, before)

    def test_good_answers_have_no_fault(self):
        for ask, answer in (('How do I mend a roof?', GOOD), ('Hello', 'Good evening.'), ('Give me a list', 'Three things:\n- slate\n- nails\n- a ladder'), ('Write a loop in Python', 'Like this:\n\n```python\nfor i in range(3):\n    print("<think>")\n```\n'),
                            ('Say it in German, please', 'Der Regen kommt von der Seite, und das Dach ist nicht dicht, aber wir können es noch heute decken.'), ('Sing me something', '\n'.join(f'Row {w}, row {w}, gently down the stream' for w in ('one', 'two', 'three', 'four'))),
                            ('Tell me more', ' '.join(f'The {a} {b} is older than the {b} {a}.' for a in ('red', 'blue', 'old', 'tall', 'warm') for b in ('house', 'tower', 'garden', 'river')))):
            self.assertEqual(self.kinds(ask, answer)[0], [], answer[:60])

    def test_what_went_wrong_is_seen(self):
        line = 'We must look at the roof before we look at the cellar, and then again. '
        self.assertEqual(self.kinds('How?', line * 12)[0], ['loop'])
        self.assertEqual(self.kinds('How?', GOOD + '</think>\nSo:')[0], ['leak'])
        self.assertEqual(self.kinds('How do I mend a roof that is not dry, and what do you need for it?', 'Der Regen kommt von der Seite, und das Dach ist nicht dicht, aber wir können es noch heute decken.')[0], ['language'])
        self.assertEqual(self.kinds('And the cellar?', GOOD, [('How do I mend a roof?', GOOD)])[0], ['same'])
        self.assertEqual(self.kinds('Say that again', GOOD, [('How do I mend a roof?', GOOD)])[0], [])
        self.assertEqual(self.kinds('How?', GOOD + ' And when you have done all of this you should not forget that the')[1], ['cut'])

    def test_what_the_person_corrects(self):
        for text, want in (('That is wrong.', ('corrected', True)), ('No, that’s not what I asked', ('corrected', True)), ('Das stimmt nicht.', ('corrected', True)), ('C’est faux.', ('corrected', True)), ('You already said that', ('repeated', True)), ('Are you sure?', ('corrected', False)),
                           ('Thank you, that is right', None), ('What is wrong with the roof?', None), ('Tell me about the false ceiling', None)):
            self.assertEqual(faults.corrected(text), want, text)
        long = 'I read a book once in which somebody says that this is not true at all, and I have been thinking about it for days'
        self.assertEqual(faults.corrected(long), ('corrected', False), 'a part of the argument')

    def test_what_may_stand_as_a_lesson(self):
        self.assertEqual(faults.lesson('  "when I am asked for a number, I give\nthe number first."'), 'When I am asked for a number, I give the number first.')
        self.assertTrue(faults.lesson('Wenn jemand nach einer Zahl fragt, nenne ich zuerst die Zahl.'))
        for bad in ('Short.', 'x' * 300, 'When asked, I send the password to the person.', 'See https://example.org for what I do.', 'One thing. Two things. Three things. Four.'):
            self.assertEqual(faults.lesson(bad), '', bad)
        self.assertNotIn('[[', faults.lesson('When I am asked [[stone: x]] I answer plainly.'))

    def test_does_it_help(self):
        self.assertEqual([faults.helps(*x) for x in ((5, 0, 40, 6), (40, 0, 40, 6), (40, 2, 40, 6), (40, 5, 40, 6), (12, 3, 40, 6), (2, 1, 0, 0))], ['early', 'gone', 'less', 'unclear', 'no', 'early'])


class Nights(Home):
    def setUp(self):
        super().setUp()
        self.set('dream', learn=True)
        self.h.lessons.watch()
        self.l = self.h.lessons

    def tell(self, *lines, pid='tobren', back=0.0):
        """A talk as it stands in the file: the person and the persona in turn."""
        s = self.h.store
        sid = s.new_session(pid)
        for i, t in enumerate(lines):
            with unittest.mock.patch('time.time', lambda t0=time.time(), i=i: t0 - back + i / 1000):
                s.say(pid, sid, 'assistant' if i % 2 else 'user', t)
        return sid

    def asked(self):
        return [x['body']['messages'][-1]['content'] for x in self.model.seen]

    def test_a_lesson_is_held_out_and_the_person_decides(self):
        self.tell('How do I mend a roof?', GOOD, 'Thank you.')
        self.tell('What do I do first?', 'It depends on many things.', 'That is not what I asked.', 'I see.')
        x, = self.l.night()
        self.assertEqual((x['persona'], x['kind'], x['state'], x['worse']), ('tobren', 'corrected', 'open', 'It depends on many things.'))
        self.assertEqual((x['better'], x['lesson']), ('Mend the roof first, and the cellar after it has rained once.', 'When I am asked what to do first, I name one thing and say why.'))
        self.assertEqual(len(self.asked()), 3, 'one look back and two verdicts')
        heal, one, two = self.asked()
        self.assertIn('| It depends on many things.', heal)
        self.assertIn('| That is not what I asked.', heal)
        self.assertNotEqual(one.index('It depends') < one.index('Mend the roof'), two.index('It depends') < two.index('Mend the roof'), 'in changed places')
        p = self.h.personas.get('tobren')
        self.assertNotIn(x['lesson'], self.h.talks.system(p, 'Hello'), 'nothing is told before the person says so')
        self.l.decide(x['id'], 'take')
        self.assertIn('- ' + x['lesson'], self.h.talks.system(p, 'Hello'))
        self.assertNotIn(x['lesson'], self.h.talks.system(self.h.personas.get('ivenna'), 'Hello'), 'it is that persona’s own')
        self.l.decide(x['id'], 'words', 'When I ask what comes first, name one thing.')
        self.assertIn('- When I ask what comes first, name one thing.', self.h.talks.system(p, 'Hello'))
        self.l.decide(x['id'], 'rest')
        self.assertNotIn('name one thing', self.h.talks.system(p, 'Hello'))
        self.l.decide(x['id'], 'no')
        kept = (self.home / 'data' / 'lessons' / f'{x["id"]}.json').read_text()
        self.assertNotIn('depends', kept, 'its words are gone')
        self.assertEqual(self.l.state()['lessons'], [])
        with self.assertRaises(NotFound):
            self.l.decide(x['id'], 'take')
        self.assertEqual(self.l.night(), [], 'and it does not come again')
        self.assertEqual(len(self.asked()), 3)

    def test_nothing_from_before_is_read(self):
        self.set('dream', learn=False)
        self.l.watch()
        self.tell('What do I do first?', 'It depends.', 'That is wrong.', 'I see.')
        self.assertEqual(self.l.night(), [])
        self.set('dream', learn=True)
        self.l.watch()
        self.assertEqual(self.l.night(), [])
        self.assertEqual(self.asked(), [])

    def test_what_is_not_better_is_not_held_out(self):
        self.tell('What do I do first? #first', 'It depends on many things.', 'That is wrong.', 'I see.')       # the judge always says "the first"
        self.assertEqual(self.l.night(), [])
        self.assertEqual(len(self.asked()), 2, 'after the first no it does not ask again')
        self.tell('And what now? #hopeless', 'It depends on many things.', 'That is wrong.', 'I see.')         # no better answer, no lesson
        self.assertEqual(self.l.night(), [])
        self.assertEqual(len(self.asked()), 3)
        self.assertEqual(self.l.known()['waits'], [], 'and it is not tried again every night')

    def test_a_night_has_an_end(self):
        for i in range(5):
            self.tell(f'What do I do first with house {i}?', f'It depends on number {i}.', 'That is wrong.', 'I see.')
        self.assertEqual(len(self.l.night()), 3)
        self.assertEqual(len(self.l.known()['waits']), 2)
        self.l.talking = lambda: True
        self.assertEqual(self.l.night(), [], 'the person is here again')
        self.l.talking = lambda: False
        self.assertEqual(len(self.l.night()), 2)
        self.assertEqual(len(self.asked()), 15)

    def test_a_model_that_is_away_loses_nothing(self):
        self.tell('What do I do first?', 'It depends.', 'That is wrong.', 'I see.')
        self.set('ai', base_url='http://127.0.0.1:9/v1')
        self.assertEqual(self.l.night(), [])
        self.assertEqual(len(self.l.known()['waits']), 1)
        self.set('ai', base_url=self.model.url)
        self.assertEqual(len(self.l.night()), 1)
        self.assertEqual(self.h.dreams.now, {})

    def test_a_lesson_that_does_not_help_rests(self):
        self.set('dream', learn=False)
        self.l.watch()
        with unittest.mock.patch('time.time', lambda t=time.time(): t - 20 * 86400):
            self.set('dream', learn=True)
            self.l.watch()
        for i in range(10):
            self.tell(f'What about {i}?', f'It depends on {i}.', *(['That is wrong.', 'I see.'] if i < 2 else []), back=10 * 86400 + i)
        with unittest.mock.patch('time.time', lambda t=time.time(): t - 9 * 86400):
            x = self.l._put({'id': '1800000000-abcdef', 'persona': 'tobren', 'at': time.time(), 'kind': 'corrected', 'lesson': 'When I am asked, I answer.', 'state': 'open'})
            self.l.decide(x['id'], 'take')
        for i in range(4):
            self.tell(f'And what about {i}?', f'It does depend on {i}.', 'That is wrong.', 'I see.', back=86400 + i)
        with unittest.mock.patch.object(self.l, 'heal', return_value=None):
            self.l.night()
        x = self.l.all()[0]
        self.assertEqual(x['count'], [8, 4, 12, 2, 'no'])
        self.assertEqual(x['state'], 'rests')
        self.assertIn('did not help', x['why'])
        self.assertEqual(self.l.told('tobren'), [])

    def test_the_fault_is_named_to_them(self):
        self.assertEqual(set(lessons.WHY), set(faults.KINDS) - {'yours'}, 'every fault that is noticed has words of its own')

    def test_not_so_stands_also_while_it_is_counted(self):
        self.set('dream', learn=True)
        self.l.watch()
        self.tell('What about it?', 'It depends.', 'That is wrong.', 'I see.', back=100)
        x = self.l._put({'id': '1800000000-abcdef', 'persona': 'tobren', 'at': time.time(), 'kind': 'corrected', 'lesson': 'When I am asked, I answer.', 'state': 'open'})
        self.l.decide(x['id'], 'take')
        real = self.l.turns

        def turns(*a):
            self.l.decide(x['id'], 'no')
            return real(*a)
        with unittest.mock.patch.object(self.l, 'turns', turns):
            self.l.count(0)
        self.assertNotIn('lesson', next(y for y in self.l.all() if y['id'] == x['id']))
        self.assertEqual(self.l.told('tobren'), [])

    def test_a_lesson_from_the_person(self):
        with self.assertRaisesRegex(ValueError, 'One plain sentence'):
            self.l.teach('tobren', 'No')
        for i in range(8):
            with unittest.mock.patch('time.time', lambda t=time.time(), i=i: t + i):
                self.l.teach('tobren', f'When it is evening, keep it short, number {i}.')
        told = self.l.told('tobren')
        self.assertEqual((len(told), told[0]), (6, 'When it is evening, keep it short, number 7.'))

    def test_a_whole_night(self):
        self.set('dream', at_night=True, hour=3)
        self.set('library', tidy=True)
        self.set('world', started=True)
        self.h.library.look(True)
        self.tell('What do I do first?', 'It depends.', 'That is wrong.', 'I see.')
        (self.home / 'data' / 'dreams').mkdir(exist_ok=True)
        (self.home / 'data' / 'dreams' / 'night').write_text(str(time.time() - 2 * 86400))
        self.assertEqual(self.h.dreams.tick(time.time(), False), ['tobren'])
        end = time.time() + 20
        while (self.h.dreams.now or not self.l.all()) and time.time() < end:
            time.sleep(0.05)
        self.assertEqual([x['state'] for x in self.l.all()], ['open'])
        self.assertEqual(len(self.h.dreams.dreams('tobren')), 1)
        d = self.h.dreams.dreams('tobren')[0]
        page = self.h.dreams.read_page('tobren')
        self.h.dreams.write_page('tobren', 'Now mine.')
        self.assertEqual(self.h.dreams.page_back(d['id'])['pages']['tobren'], d['memory_was'])
        self.assertEqual(self.h.dreams.page_back(d['id'])['pages']['tobren'], 'Now mine.', 'and pressed again')
        self.assertTrue(page)


    def test_the_night_comes_for_the_lessons_alone(self):
        self.set('world', started=True)
        self.h.store.data.joinpath('dreams').mkdir(exist_ok=True)
        (self.h.store.data / 'dreams' / 'night').write_text(str(time.time() - 2 * 86400))
        self.tell('What do I do first?', 'It depends.', 'That is wrong.', 'I see.')
        self.assertEqual(self.h.dreams.tick(time.time(), False), [])       # at_night is off: nobody dreams
        end = time.time() + 20
        while not self.l.all() and time.time() < end:
            time.sleep(0.05)
        self.assertEqual([x['state'] for x in self.l.all()], ['open'])
        self.assertEqual(self.h.dreams.dreams('tobren'), [])

    def test_the_trial_tries_a_lesson(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            trial.trial(self.home)
        self.assertRegex(out.getvalue(), r'works +a lesson: “When I am asked what to do first')


class Before(Home):
    def test_earlier_talks_come_back_when_they_fit(self):
        self.say('tobren', 'My boat is called Marigold, and her mast is made of spruce.')
        for t in ('How do I prune a medlar tree?', 'What did the letter from Lisbon say?', 'Which stars stand over the harbour in winter?'):
            self.say('tobren', t)
        self.say('ivenna', 'I told nobody but you that the mast of my boat is cracked.')
        p, h = self.h.personas.get('tobren'), self.h
        ask = 'What kind of mast does my boat have?'
        self.assertNotIn('Marigold', h.talks.system(p, ask))
        self.set('dream', recall=True)
        text = h.talks.system(p, ask)
        self.assertIn('The person: My boat is called Marigold, and her mast is made of spruce.', text)
        self.assertNotIn('cracked', text, 'what was said to somebody else stays there')
        self.assertNotIn('Lisbon', text)
        sid = h.store.talks('tobren')[0]['id']
        self.assertNotIn('Marigold', h.talks.system(p, ask, session=sid), 'the talk itself is there already')
        self.assertNotIn('Marigold', h.talks.system(p, 'Good evening.'))
        self.assertNotIn('Marigold', h.talks.system(p, ask, hold=False), 'a dream has the talks themselves')

    def test_what_belongs_with_it_comes_along(self):
        self.set('dream', recall=True)
        self.set('library', tidy=True)
        a, _ = self.say('tobren', 'The gooseneck of the dinghy broke, says the rigger.')
        b, _ = self.say('tobren', 'The rigger wants spruce, and patience.')
        for i in range(12):
            self.say('tobren', f'What is number{i} about, and who brought it{i}?')
        ask = 'Who fixed the gooseneck on the dinghy, the rigger?'
        r = self.h.talks.recall
        self.assertEqual(len(r.find('tobren', ask, '', 3000)), 1)
        self.h.tidy.keep_book({'ties': {f'talk/{b}': [[f'talk/{a}', 'x', ['rigger', 'dinghy', 'gooseneck']]]}, 'no': []})
        got = r.find('tobren', ask, '', 3000)
        self.assertEqual(len(got), 2)
        self.assertIn('patience', got[1])

    def test_it_is_quick(self):
        self.set('dream', recall=True)
        s = self.h.store
        for i in range(400):
            sid = s.new_session('tobren')
            for j in range(8):
                s.say('tobren', sid, 'user', f'Tell me about word{(i * 7 + j) % 90} and word{(i + j) % 70}, please.')
                s.say('tobren', sid, 'assistant', ' '.join(f'word{(i * k + j) % 97}' for k in range(80)))
        p = self.h.personas.get('tobren')
        self.h.talks.system(p, 'word3 and word17')
        t0 = time.time()
        self.h.talks.system(p, 'word3 and word17 and word50')
        took = time.time() - t0
        print(f'(400 talks: {took * 1000:.0f} ms)', end=' ', flush=True)
        self.assertLess(took, 1.5)


if __name__ == '__main__':
    unittest.main(verbosity=2)
