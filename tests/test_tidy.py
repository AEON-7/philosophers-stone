#!/usr/bin/env python3
"""The memory graph is put in order, and everything can be taken back:   python3 tests/test_tidy.py        (a few seconds; only made-up notes)"""
from __future__ import annotations

import json
import os
import sys
import time
import unittest
import unittest.mock
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
from test_library import Base, picture_of  # noqa: E402

from server import library, notes  # noqa: E402

SAIL = 'The mast of the dinghy cracked below the gooseneck, and the rigger scarfed it with spruce.'


class Rules(unittest.TestCase):
    def test_a_list_in_the_head_changes_and_nothing_else(self):
        for text, want in (('---\ntitle: "A: b"\ntags: [Clock, \'two words\', repair]   \n---\n\nBody [Clock]\n', '---\ntitle: "A: b"\ntags: [\'two words\', repair, clocks]   \n---\n\nBody [Clock]\n'),
                           ('---\r\ntags:\r\n  - Clock\r\n  - repair\r\nx: 1\r\n---\r\nBody\r\n', '---\r\ntags:\r\n  - repair\r\n  - clocks\r\nx: 1\r\n---\r\nBody\r\n'),
                           ('---\ntags:\n- Clock\n---\n', '---\ntags:\n- clocks\n---\n'), ('---\ntags: garden, Clock\n---\n', '---\ntags: garden, clocks\n---\n'),
                           ('no head', None), ('---\ntags: {a: 1}\n---\n', None), ('---\ntags: "Clock"\n---\n', None), ('---\ntags: [Clock]\ntags: [x]\n---\n', None), ('---\ntags: *x\n---\n', None)):
            self.assertEqual(notes.into_list(text, 'tags', ['clocks'], ['Clock']), want, text)

    def test_links(self):
        self.assertEqual(notes.link_lines('One.', ['- [[a]]']), 'One.\n\n## Links\n\n- [[a]]\n')
        self.assertEqual(notes.link_lines('One.\n\n## Links\n\n- [[a]]\n\n## More\n\nx\n', ['- [[b]]']), 'One.\n\n## Links\n\n- [[a]]\n- [[b]]\n\n## More\n\nx\n')
        self.assertIsNone(notes.link_lines('```\nnever closed', ['- [[a]]']))
        self.assertEqual(notes.link_lines('```\n## Links\n```\n', ['- [[b]]']), '```\n## Links\n```\n\n## Links\n\n- [[b]]\n')
        self.assertEqual(notes.mend('See [[old one]], [[old one|his]], [[Old one#Part]] and `[[old one]]`. | [[old one\\|x]] |', 'old one', 'A/Old One.md'),
                         'See [[A/Old One|old one]], [[A/Old One|his]], [[Old one#Part]] and `[[old one]]`. | [[A/Old One\\|x]] |')

    def test_one_spelling(self):
        self.assertEqual(notes.spellings(Counter({'clocks': 5, 'clock': 2, 'Clock': 1, 'glass': 1, 'glas': 1, 'two words': 1, 'two-words': 3})), {'clock': 'clocks', 'Clock': 'clocks', 'two words': 'two-words'})

    def test_taking_out_only_what_was_done(self):
        before = 'a\nb\nc\nd\n'
        self.assertEqual(notes.unpick(before, 'a\nB\nc\nd\n', 'a\nB\nc\nd\nmine\n'), 'a\nb\nc\nd\nmine\n')
        self.assertIsNone(notes.unpick(before, 'a\nB\nc\nd\n', 'a\nB!\nc\nd\n'))

    def test_what_may_hold_a_key_is_left_alone(self):
        for text in ('password: hunter2', 'My PIN is 4711', 'sk-abcdefghijklmnop'):
            self.assertTrue(notes.barred('/x.md', text), text)
        self.assertFalse(notes.barred('/x.md', 'The key to a garden is patience.'))

    def test_what_belongs_together(self):
        many = {f'n{i}': (['note'], notes.words(f'Day {i} was a day of rain and of the usual walk number{i} to the harbour{i}.')) for i in range(20)}
        many |= {'a': (['mast'], notes.words(SAIL)), 'b': (['rigging'], notes.words('A rigger looked at the mast: spruce, scarfed, and the gooseneck was new.'))}
        r = notes.Related(many)
        self.assertEqual(r.near('a')[0][1], 'b')
        self.assertGreater(r.near('a')[0][0], 0.24)
        self.assertEqual(r.near('n3'), [])
        ja = notes.Related({'a': ([], notes.words('水が入る場所を直せ')), 'b': ([], notes.words('屋根の水が入る場所')), 'c': ([], notes.words('問いは人々の家である'))})
        self.assertEqual(ja.near('a')[0][1], 'b')


class Nights(Base):
    def setUp(self):
        super().setUp()
        self.t, self.own = self.h.tidy, self.home / 'data' / 'vault'
        self.h.settings.set('library', tidy=True)

    def lay(self, rel, text, age=7200):
        f = self.own / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(text.encode())
        os.utime(f, (time.time() - age,) * 2)
        return f

    def fill(self):
        """Some talks about different things, two of them about the same one."""
        for i, w in enumerate(('How do I prune a medlar?', 'Why does bread rise slowly in winter?', 'Which stars are above the harbour?', 'What did the letter from Lisbon say?')):
            self.talk(words=w, answer=f'Slowly, and with patience number{i}.')
        a = self.talk(words='The mast of my dinghy cracked.', answer=SAIL)
        b = self.talk('ivenna', 'Tell me about spruce for a mast.', 'A rigger scarfed one below the gooseneck; the dinghy never cracked again.')
        self.h.store.add_stone('A cracked mast wants spruce, a patient rigger and a dinghy that may wait.', 'ivenna')
        return a, b

    def test_kept_things_are_tied_and_everything_goes_back(self):
        a, b = self.fill()
        self.h.library.look(True)
        before = picture_of(self.own)
        x = self.t.night()
        pairs = {frozenset((c['a'], c['b'])) for c in x['changes']}
        self.assertIn(frozenset((f'talk/{a}', f'talk/{b}')), pairs)
        self.assertTrue(all('stone/1' in p or p == {f'talk/{a}', f'talk/{b}'} for p in pairs), pairs)
        text = next(f for f in self.own.rglob('*.md') if '## Related' in f.read_text())
        self.assertRegex(text.read_text(), r'- \[\[[^\]]+\|[^\]]+\]\] \(both speak of \w+, \w+ and \w+\)')
        tied = self.h.library.vault()
        self.assertEqual((tied['loose'], tied['notes']), (0, 0), 'every new link leads somewhere, and the notes are still those of the world')
        self.assertIsNone(self.t.night(), 'the second night has nothing to do')
        self.h.settings.set('library', tidy=False)
        self.h.library.look(True)
        self.assertEqual({k: v[2] for k, v in picture_of(self.own).items()}, {k: v[2] for k, v in before.items()}, 'switched off, every note says what it said')
        self.h.settings.set('library', tidy=True)
        one = x['changes'][0]
        self.t.back(x['id'], one['key'])
        self.assertEqual(sum(map(len, self.t.ties().values())), len(x['changes']) - 1)
        self.assertIsNone(self.t.night(), 'what was taken back does not come again')
        self.t.back(x['id'])
        self.h.library.look(True)
        self.assertEqual({k: v[2] for k, v in picture_of(self.own).items()}, {k: v[2] for k, v in before.items()})

    def test_a_tie_goes_with_what_it_led_to(self):
        a, b = self.fill()
        self.t.night()
        self.h.store.chat_file('ivenna', b).unlink()
        self.t.night()
        self.assertFalse([1 for k, v in self.t.ties().items() for t in v if f'talk/{b}' in (k, t[0])])
        self.assertFalse([f for f in self.own.rglob('*.md') if 'spruce for a mast' in f.read_text()])

    def notes_of_mine(self):
        self.lay('Boats.md', '# Boats\n\nThe [[Mast repairs]] came first, then [[the-winter-cover|the cover]].\n')
        self.lay('Boat/Mast repair.md', f'---\ntags: [Boat, wood]\n---\n\n{SAIL}\n')
        self.lay('Boat/Mast repairs 2026.md', '---\ntags: [boat]\n---\n\nPaid the rigger.\n')
        self.lay('Boat/The winter cover.md', '---\ntags: [boat, canvas]\n---\n\nCanvas, brass eyes, and a rope.\n')
        long = 'What the old rigger said about ropes. ' * 8
        self.lay('Boat/Ropes.md', f'# Ropes\n\n{long}\n')
        self.lay('Copies/Ropes again.md', f'# Ropes\n\n{long}\n')
        self.lay('Bees/The swarm.md', 'The swarm hung in the hawthorn; I shook it into a skep and carried it to the orchard.\n')
        self.lay('Bees/A skep.md', 'How to weave a skep of straw, for the day when a swarm hangs in the hawthorn.\n')
        self.lay('Keys.md', 'The password: hunter2, see [[the winter covér]].\n')
        self.lay('Fresh.md', 'I write this just now, see [[the-winter-cover]].\n', age=5)
        for i in range(8):
            self.lay(f'Days/{i}.md', f'Day{i}, rain{i}. See [[Boats]].\n')
        self.fill()
        self.h.library.look(True)

    def test_the_persons_notes_are_only_shown_until_they_say_so(self):
        self.notes_of_mine()
        before = picture_of(self.own)
        w = self.t.look()['wanted']
        self.assertEqual(picture_of(self.own), before, 'looking writes nothing')
        kinds = Counter(x['kind'] for x in w)
        self.assertEqual((kinds['mend'], kinds['tag'], kinds['copy']), (1, 1, 1), w)
        self.assertGreaterEqual(kinds['link'], 1)
        self.assertFalse([x for x in w if x['title'] in ('Keys', 'Fresh')])
        self.assertIn(['+', 'The [[Mast repairs]] came first, then [[Boat/The winter cover|the cover]].'], next(x for x in w if x['kind'] == 'mend')['rows'])
        x = self.t.night()                                                 # tidy_mine is off: ties are drawn, and no note of theirs is touched
        self.assertTrue(all(c['kind'] == 'tie' for c in x['changes']))
        mine = {k: v for k, v in before.items() if not k.startswith(('Talks', 'Stones', 'Memory')) and k.endswith('.md')}
        self.assertEqual({k: v for k, v in picture_of(self.own).items() if k in mine}, mine)
        copy = next(x for x in w if x['kind'] == 'copy')
        self.t.do([copy['key']])
        moved = [f for f in ('Boat/Ropes.md', 'Copies/Ropes again.md') if 'The same words stand in [[' in (self.own / f).read_text()]
        self.assertEqual(len(moved), 1)
        self.assertEqual(os.stat(self.own / moved[0]).st_mtime_ns, before[moved[0]][0], 'it keeps its time')
        self.t.no([next(x for x in self.t.look()['wanted'] if x['kind'] == 'tag')['key']])
        self.assertFalse([x for x in self.t.look()['wanted'] if x['kind'] in ('tag', 'copy')])
        with self.assertRaisesRegex(ValueError, 'changed meanwhile'):
            self.t.do([copy['key']])
        self.t.back(self.t.nights()[0]['id'])
        self.assertEqual({k: v for k, v in picture_of(self.own).items() if k in mine}, mine)

    def test_a_night_in_the_persons_notes(self):
        self.notes_of_mine()
        self.h.settings.set('library', tidy_mine=True)
        before = {k: v[2] for k, v in picture_of(self.own).items()}
        x = self.t.night()
        done = [c for c in x['changes'] if c['kind'] != 'tie']
        self.assertEqual({c['kind'] for c in done} - {'link'}, {'mend', 'tag'}, 'two notes never become one by themselves')
        self.assertTrue(all(c['state'] == 'done' for c in done))
        self.assertIn('tags: [boat, wood]', (self.own / 'Boat/Mast repair.md').read_text())
        lib, v = self.h.library, self.h.library.vault()
        self.assertEqual(sorted(t for e in lib.books.values() for t in e.out if t not in lib.to.get(e.id, {})), ['Mast repairs', 'the winter covér', 'the-winter-cover'], v)
        (self.own / 'Boats.md').write_text((self.own / 'Boats.md').read_text() + '\nA line of mine.\n')       # and now the person writes on
        f = self.own / 'Boat/Mast repair.md'
        f.write_text(f.read_text().replace('[boat, wood]', '[boat, spruce]'))
        s = self.t.back(since=x['id'])
        self.assertEqual((self.own / 'Boats.md').read_text(), '# Boats\n\nThe [[Mast repairs]] came first, then [[the-winter-cover|the cover]].\n\nA line of mine.\n')
        self.assertIn('Mast repair', s['left'])
        self.assertIn('[boat, spruce]', f.read_text(), 'where both changed the same line it stays as the person has it')
        after = {k: v[2] for k, v in picture_of(self.own).items()}
        self.assertEqual({k for k in before if after.get(k) != before[k] and k.endswith('.md')}, {'Boats.md', 'Boat/Mast repair.md'})

    def test_nothing_is_written_twice(self):
        """A link that nobody can follow would be missing again the next night, and be written again."""
        self.notes_of_mine()
        self.h.settings.set('library', tidy_mine=True)
        for i, name in enumerate(('Hive #1', 'Hive [old]', 'Hive.md', 'Hive ^x')):
            self.lay(f'Bees/{name}.md', f'Another skep of straw, number{i}, for the swarm in the hawthorn and the orchard.\n')
        self.lay('Points.md', 'See [[hive 1]] and [[Hive-old]].\n')
        nights = [x for x in (self.t.night() for _ in range(12)) if x]
        self.assertLess(len(nights), 12, 'it comes to an end')
        said = lambda: {g.name: g.read_text() for g in self.own.rglob('*.md') if g.parent.name in ('Bees', 'Boat', 'vault')}
        self.assertFalse([t for t in said().values() if '[[Bees/Hive' in t], said())
        for name, text in said().items():
            lines = [x for x in text.splitlines() if x.startswith('- Related: ')]
            self.assertEqual(len(lines), len(set(lines)), name)
        done = next(c for x in nights for c in x['changes'] if c['kind'] == 'link')       # and one the person takes out by hand stays out
        g = self.own / done['rel'][1:]
        without = g.read_text().replace(next(x for x in done['after'].splitlines() if x not in done['before'].splitlines() and x.startswith('- ')) + '\n', '')
        self.assertNotEqual(without, g.read_text())
        g.write_text(without)
        os.utime(g, (time.time() - 7200,) * 2)
        for _ in range(3):
            self.t.night()
        self.assertEqual(g.read_text(), without)
        for rel, can in (('A/Old One.md', True), ('a#b.md', False), ('a[b].md', False), ('a|b.md', False), ('x.md.md', False), ('Was, ist das?.md', True)):
            self.assertEqual(notes.linkable(rel), can, rel)

    def test_a_folder_the_person_named_is_never_written(self):
        theirs = self.notes()
        (theirs / 'Rigging.md').write_text('# Rigging\n\nThe rigger, the mast, spruce and a scarfed gooseneck on the dinghy.\n')
        (theirs / 'Broken.md').write_text('---\ntags: [Garden]\n---\nSee [[the garden in one-page]].\n')
        for f in theirs.rglob('*.md'):
            if not f.is_symlink():
                os.utime(f, (time.time() - 9000,) * 2)
        self.h.library.set({'folder': str(theirs)})
        self.h.settings.set('library', tidy_mine=True)
        before = picture_of(theirs)
        self.fill()
        self.assertEqual(self.t.look()['wanted'], [])
        x = self.t.night()
        self.assertIn('Rigging.md', {c['b'] for c in x['changes']})
        self.assertEqual(picture_of(theirs), before)
        self.assertFalse([f for f in self.own.rglob('*.md') if 'Rigging' in f.read_text()], 'a link that would lead nowhere in Obsidian is not written')
        names = lambda t: {b[1] for b in self.h.library.opened(self.book(t).id)['back']}
        self.assertIn('Rigging', {n for c in x['changes'] if c['b'] == 'Rigging.md' for n in names(c['title'])}, 'but the library shows it in both books')
        self.assertTrue(names('Rigging'))

    def test_a_night_that_was_broken_off(self):
        self.notes_of_mine()
        self.h.settings.set('library', tidy_mine=True)
        real, n = self.t.write, [0]

        def write(*a):
            n[0] += 1
            if n[0] == 2:
                raise KeyboardInterrupt
            return real(*a)
        with unittest.mock.patch.object(self.t, 'write', write), self.assertRaises(KeyboardInterrupt):
            self.t.night()
        x = self.t.nights()[0]
        self.assertIn('planned', {c['state'] for c in x['changes']})
        self.t.pick_up()
        states = Counter(c['state'] for c in self.t.nights()[0]['changes'] if c['kind'] != 'tie')
        self.assertEqual(states['done'], 1)
        self.assertGreaterEqual(states['not done'], 1)
        before = json.dumps(sorted(k for k in picture_of(self.own)))
        self.t.back(x['id'])
        self.assertEqual(json.dumps(sorted(k for k in picture_of(self.own))), before)

    def test_what_a_change_must_not_do(self):
        s = self.t.sound
        self.assertFalse(s('mend', 'See [[a]].', 'See [[b|c]].'))
        self.assertTrue(s('mend', 'See [[a]].', 'See [[X/a|a]].'))
        self.assertFalse(s('tag', '---\ntags: [a]\n---\nx', '---\ntags: [b]\n---\ny'))
        self.assertFalse(s('link', 'one\ntwo', 'one\n## Links'))

    def test_many_notes(self):
        words = [f'{a}{b}' for a in ('harbour', 'lantern', 'orchard', 'granite', 'thistle', 'copper', 'willow', 'marble') for b in ('light', 'stone', 'keeper', 'song', 'gate', 'house', 'field', 'mill')]
        for i in range(1500):
            self.lay(f'Many/{i // 100}/Note {i}.md', f'# Note {i}\n\n' + ' '.join(words[(i * k + k) % 64] for k in range(1, 40)) + '\n')
        t0 = time.time()
        self.t.look()
        self.assertLess(time.time() - t0, 25)
        print(f'(1500 notes: {time.time() - t0:.1f} s)', end=' ', flush=True)


class Shown(unittest.TestCase):
    def test_a_long_line_shows_where_it_differs(self):
        far = 'word ' * 200
        r = notes.rows(f'A\n{far}see [[old]] and so on {far}\nB', f'A\n{far}see [[new]] and so on {far}\nB')
        self.assertEqual([m for m, _ in r], ['-', '+'])
        self.assertIn('[[old]]', r[0][1])
        self.assertIn('[[new]]', r[1][1])
        self.assertTrue(all(len(t) < 260 and t.startswith('… ') and t.endswith(' …') for _, t in r), r)
        self.assertEqual(notes.rows('a\nb\nc\nd', 'a\nB\nc\nD'), [['-', 'b'], ['+', 'B'], [' ', ''], ['-', 'd'], ['+', 'D']])
        self.assertEqual(notes.rows('a\n\nb\n\nc', 'a\nb\n\nC'), [['-', 'c'], ['+', 'C']], 'an empty line that went is no gap')


if __name__ == '__main__':
    unittest.main(verbosity=2)
