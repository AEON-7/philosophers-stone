#!/usr/bin/env python3
"""The books of the Grand Library:   python3 tests/test_library.py        (a few seconds; only made-up notes, nothing leaves the computer)"""
from __future__ import annotations

import hashlib
import http.client
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
import invented_vault  # noqa: E402
import standin_model  # noqa: E402
from test_world import Running  # noqa: E402

from server import library  # noqa: E402
from server.app import House  # noqa: E402
from server.store import NotFound  # noqa: E402


def picture_of(root: Path) -> dict:
    """Every file of a folder with its content and its times: is it still the same afterwards?"""
    return {str(f.relative_to(root)): (f.lstat().st_mtime_ns, f.lstat().st_mode, os.readlink(f) if f.is_symlink() else hashlib.sha256(f.read_bytes()).hexdigest() if f.is_file() else '') for f in sorted(root.rglob('*'))}


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name) / 'home'
        self.h = House(self.home)
        self.h.settings.set('world', packs=['starter'], started=True)
        self.h.library.look(True)

    def tearDown(self):
        self.tmp.cleanup()

    def notes(self, days=40) -> Path:
        d = Path(os.path.realpath(self.tmp.name)) / 'My notes'
        return invented_vault.make(d, days)

    def book(self, title):
        lib = self.h.library
        lib.look(True)
        got = [e for e in lib.books.values() if e.title == title]
        self.assertEqual(len(got), 1, (title, [e.title for e in lib.books.values()]))
        return got[0]

    def talk(self, pid='tobren', words='How do I mend a clock?', answer='Slowly.'):
        s = self.h.store
        sid = s.new_session(pid)
        s.say(pid, sid, 'user', words)
        s.say(pid, sid, 'assistant', answer)
        return sid


class OwnVault(Base):
    def test_nothing_is_made_before_the_world_has_begun(self):
        h = House(Path(self.tmp.name) / 'another')
        v = h.library.vault()
        self.assertEqual((v['own'], v['there'], v['notes'], v['words']), (True, True, 0, ''))
        self.assertFalse(h.settings.data.exists())

    def test_every_world_has_a_vault_of_its_own_and_it_is_empty(self):
        own = self.home / 'data' / 'vault'
        self.assertEqual(self.h.settings.get('library', 'folder'), '')
        self.assertTrue(own.is_dir())
        self.assertEqual(list(own.iterdir()), [])
        d, v = self.h.library.shown(), self.h.library.vault()
        self.assertEqual((d['there'], d['books'], d['cases']), (False, [], []))
        self.assertEqual((v['own'], v['there'], v['notes'], v['kept'], v['words']), (True, True, 0, 0, ''))

    def test_two_worlds_do_not_share_one(self):
        other = House(Path(self.tmp.name) / 'other')
        (self.home / 'data/vault/Mine.md').write_text('only here')
        self.h.library.look(True)
        other.library.look(True)
        self.assertEqual((len(self.h.library.books), len(other.library.books)), (1, 0))

    def test_a_note_laid_into_it_is_a_book(self):
        (self.home / 'data/vault/First thought.md').write_text('It begins.')
        e = self.book('First thought')
        self.assertEqual((e.who, e.kind), ('*', 'note'))
        self.assertEqual(self.h.library.opened(e.id)['text'], 'It begins.')

    def test_no_file_of_the_project_names_another_folder(self):
        import tomllib
        self.assertEqual(tomllib.loads((ROOT / 'settings.example.toml').read_text('utf-8'))['library'], {'folder': '', 'kept': True, 'tidy': False, 'tidy_mine': False})


class NamedFolder(Base):
    def test_it_is_read_and_never_written_to(self):
        d = self.notes()
        was = picture_of(d)
        v = self.h.library.set({'folder': str(d)})
        self.assertEqual((v['own'], v['there'], v['notes'], v['pictures']), (False, True, 5 + 1 + 1 + 2 + 1 + 1 + 10 + 40 + 12 + 1, 1))
        lib = self.h.library
        for i in list(lib.books):
            lib.opened(i)
        lib.find('patience')
        for i in lib.pics:
            lib.picture(i)
        self.assertEqual(picture_of(d), was)

    def test_nothing_hidden_nothing_outside_no_templates(self):
        self.h.library.set({'folder': str(self.notes())})
        lib = self.h.library
        self.assertEqual(lib.find('mothglass'), [])
        for e in lib.books.values():
            self.assertFalse(e.rel.startswith(('.', 'Templates', 'Elsewhere')) or 'borrowed' in e.rel, e.rel)

    def test_a_link_laid_there_later_is_not_followed(self):
        d = self.notes()
        self.h.library.set({'folder': str(d)})
        e = self.book('Beds')
        (d / 'Garden/Beds.md').unlink()
        (d / 'Garden/Beds.md').symlink_to(d.parent / 'My notes-outside/out.md')
        self.assertIsNone(self.h.library._open(e.rel, 1000))
        self.assertIsNone(self.h.library._open('Elsewhere/out.md', 1000))
        self.assertIsNone(self.h.library._open('../My notes-outside/out.md', 1000))

    def test_links_lead_on(self):
        self.h.library.set({'folder': str(self.notes())})
        lib, one = self.h.library, lambda t: lib.opened(self.book(t).id)
        d = one('Start here')
        self.assertEqual({k: v[1] for k, v in d['leads'].items()}, {'The garden in one page': 'The garden, in one page', 'Clocks': 'Clocks'})
        d = one('The garden, in one page')
        self.assertEqual({v[1] for v in d['leads'].values()}, {'Beds', 'The log of the garden'})               # of two notes called Log the nearer one; the code names none
        self.assertEqual(len(d['pics']), 1)
        self.assertNotIn('https://example.org/far.png', d['pics'])
        self.assertIn('<script>', d['text'])                                                                     # it is given as text; the page makes no code of it
        self.assertIn('Start here', [b[1] for b in d['back']])
        self.assertEqual({v[1] for v in one('Beds')['leads'].values()}, {'Medlar', 'Lovage'})
        raw, kind = lib.picture(next(iter(d['pics'].values())))
        self.assertEqual((raw[:4], kind), (b'\x89PNG', 'image/png'))

    def test_a_series_stands_in_order(self):
        self.h.library.set({'folder': str(self.notes())})
        d = self.h.library.opened(self.book('The slow repair, 11').id)
        self.assertEqual((d['set'], d['before'][1], d['after'][1]), ({'name': 'The slow repair', 'n': 11, 'of': 12}, 'The slow repair, 10', 'The slow repair, 12'))

    def test_shelves(self):
        self.h.library.set({'folder': str(self.notes())})
        e = self.book('To somebody who lives here')
        self.assertEqual(e.who, 'tobren')
        self.assertEqual(self.book('Start here').who, '*')
        self.assertEqual(self.book('Quince').who, '*Garden')
        self.assertEqual((self.book('Quince').part, self.book('Quince').kind, self.book('Quince').tags), ('Plants', 'plant', ['garden', 'quince']))
        spots = [tuple(x) for x in self.h.library.places['at'].values()]
        self.assertEqual(len(spots), len(set(spots)))

    def test_a_book_keeps_its_place(self):
        d = self.notes()
        lib = self.h.library
        lib.set({'folder': str(d)})
        was = {i: list(p) for i, p in lib.places['at'].items()}
        (d / 'Garden/A new note.md').write_text('new')
        (d / 'Clocks.md').write_text('# Clocks\n\nwritten anew')
        lib.look(True)
        self.assertEqual({i: lib.places['at'][i] for i in was}, was)
        self.assertEqual(len(lib.places['at']), len(was) + 1)
        again = House(self.home).library
        again.look(True)
        self.assertEqual(again.places['at'], lib.places['at'])

    def test_a_folder_that_goes_away_for_a_moment(self):
        d = self.notes()
        lib = self.h.library
        lib.set({'folder': str(d)})
        n = len(lib.books)
        d.rename(d.with_name('away'))
        lib.look(True)
        self.assertEqual(len(lib.books), n)
        self.assertFalse(lib.vault()['there'])
        d.with_name('away').rename(d)
        self.assertTrue(lib.vault()['there'])

    def test_changing_it_and_going_back(self):
        lib = self.h.library
        (self.home / 'data/vault/Mine.md').write_text('mine')
        self.assertEqual(lib.vault()['notes'], 1)
        lib.set({'folder': str(self.notes())})
        self.assertEqual((lib.vault()['mine'], self.book('Mine').who), (1, '*'))       # the own one stays beside it
        v = lib.set({'folder': ''})
        self.assertEqual((v['own'], v['notes'], [e.title for e in lib.books.values()]), (True, 1, ['Mine']))

    def test_what_cannot_be_a_vault(self):
        f = Path(self.tmp.name) / 'a file'
        f.write_text('x')
        for given, says in ((str(Path(self.tmp.name) / 'nowhere'), 'no such folder'), (str(f), 'is a file'), ('/', 'whole computer')):
            with self.assertRaisesRegex(ValueError, says):
                self.h.library.set({'folder': given})
        self.assertEqual(self.h.settings.get('library', 'folder'), '')

    def test_a_folder_around_the_world_does_not_show_the_files_of_the_world(self):
        self.talk()
        (self.home / 'data/memory').mkdir()
        (self.home / 'data/memory/tobren.md').write_text('- remembers clocks')
        (self.home / 'A note beside it.md').write_text('x')
        self.h.library.set({'folder': str(self.home)})
        self.assertEqual(sorted(r for r in self.h.library.notes if r[0] != '/'), ['A note beside it.md'])
        self.assertEqual(self.h.library.vault()['kept'], 2)


class WhatWasKept(Base):
    def test_talks_stones_and_memory_are_books(self):
        sid = self.talk(words='How do I mend a clock that nobody winds?')
        a = self.h.store.add_stone('A clock is a promise that somebody has to keep.', 'tobren', session=sid)
        b = self.h.store.add_stone('A promise nobody asks about is forgotten.', 'tobren')
        c = self.h.store.add_stone('Keep the promises that somebody asks about.', 'tobren', melt=[a['id'], b['id']])
        self.h.dreams.write_page('tobren', '- They mend clocks.')
        lib = self.h.library
        lib.look(True)
        self.assertEqual(sorted(e.kind for e in lib.books.values()), ['memory page', 'stone', 'stone', 'stone', 'talk'])
        self.assertEqual({e.who for e in lib.books.values()}, {'tobren'})
        t = lib.opened(self.book('How do I mend a clock that nobody winds?').id)
        self.assertIn('**You**', t['text'])
        self.assertIn('**Tobren Ashlight**', t['text'])
        self.assertEqual([x[1] for x in t['leads'].values()], ['What Tobren Ashlight remembers', 'A clock is a promise that somebody has to keep.'])
        s = lib.opened(self.book(c['claim']).id)
        self.assertEqual({x[1] for x in s['leads'].values()}, {a['claim'], b['claim'], 'What Tobren Ashlight remembers'})
        s = lib.opened(self.book(a['claim']).id)
        self.assertEqual({x[1] for x in s['leads'].values()}, {t['title'], c['claim'], 'What Tobren Ashlight remembers'})
        self.assertIn('melted into another', s['text'])
        self.assertIn('They mend clocks', lib.opened(self.book('What Tobren Ashlight remembers').id)['text'])
        self.assertEqual([x[1] for x in lib.find('forgotten')], [b['claim'], c['claim']])        # (the second one names the first)

    def test_a_talk_without_an_answer_is_no_book_yet(self):
        s = self.h.store
        s.say('tobren', s.new_session('tobren'), 'user', 'Hello?')
        self.assertEqual(self.h.library.vault()['kept'], 0)

    def test_a_note_cannot_pass_itself_off_as_a_talk(self):
        self.talk()
        d = self.home / 'data/vault/talks'
        d.mkdir()
        (d / 'x.md').write_text('[[/stones/9]] [[/talks/../../secrets]]')
        e = self.book('x')
        self.assertEqual(self.h.library.opened(e.id)['leads'], {})


class WrittenNotes(Base):
    """What was kept becomes linked notes in the world's own vault, and the person may do with them what they like."""

    def setUp(self):
        super().setUp()
        self.vault = self.home / 'data/vault'

    def files(self):
        self.h.library.look(True)
        return sorted(f.relative_to(self.vault).as_posix() for f in self.vault.rglob('*') if f.is_file())

    def one(self, folder):
        got = [f for f in self.files() if f.startswith(folder + '/')]
        self.assertEqual(len(got), 1, got)
        return self.vault / got[0]

    def test_they_are_plain_files_that_link_to_each_other(self):
        sid = self.talk(words='How do I mend a clock?')
        self.h.store.add_stone('A clock is a promise: keep it.', 'tobren', session=sid)
        self.h.dreams.write_page('tobren', '- They mend clocks.')
        day = time.strftime('%Y-%m-%d')
        talk = f'Talks/Tobren Ashlight/{day} How do I mend a clock.md'
        self.assertEqual(self.files(), ['Memory/What Tobren Ashlight remembers.md', 'Stones/A clock is a promise keep it.md', talk])
        text = (self.vault / 'Stones/A clock is a promise keep it.md').read_text('utf-8')
        self.assertTrue(text.startswith(f'---\ntitle: "A clock is a promise: keep it."\ntype: stone\npersona: tobren\ndate: {day}\nkept: stone/1\n---\n\n> A clock is a promise: keep it.\n'), text)
        self.assertIn(f'[[{talk[:-3]}|How do I mend a clock?]]', text)
        for f in self.files():                            # every link leads to a file that is there, by its path from the root, as Obsidian reads it
            links = [m[2] for m in library.LINK.finditer((self.vault / f).read_text('utf-8'))]
            self.assertTrue(links, f)
            for to in links:
                self.assertTrue((self.vault / (to + '.md')).is_file(), to)
        again = {f: (self.vault / f).stat().st_mtime_ns for f in self.files()}
        House(self.home).library.look(True)               # a new start writes nothing anew
        self.assertEqual({f: (self.vault / f).stat().st_mtime_ns for f in self.files()}, again)

    def test_a_folder_of_theirs_is_not_written_to_and_both_lead_to_each_other(self):
        d = self.notes()
        before = picture_of(d)
        self.h.library.set({'folder': str(d)})
        self.talk(words='What does [[Quince]] want?')
        v = self.h.library.vault()
        self.assertEqual((v['own'], v['kept'], v['mine']), (False, 1, 0))
        self.assertEqual(len(self.files()), 1)
        t = self.h.library.opened(next(e.id for e in self.h.library.books.values() if e.kind == 'talk'))
        self.assertEqual([x[1] for x in t['leads'].values()], ['Quince'])
        q = self.h.library.opened(self.book('Quince').id)
        self.assertIn(t['id'], [x[0] for x in q['back']])
        self.assertEqual(picture_of(d), before)

    def test_a_note_they_changed_is_theirs(self):
        sid = self.talk()
        f = self.one('Talks')
        mine = f.read_text('utf-8') + '\nI think this is not the whole truth.\n'
        f.write_text(mine, 'utf-8')
        self.assertEqual(self.files(), [f.relative_to(self.vault).as_posix()])
        self.h.store.say('tobren', sid, 'user', 'And then?')
        self.h.store.say('tobren', sid, 'assistant', 'Then you wait.')
        got = self.files()
        self.assertEqual(len(got), 2)
        self.assertEqual(f.read_text('utf-8'), mine)
        other = self.vault / next(g for g in got if g != f.relative_to(self.vault).as_posix())
        self.assertIn('Then you wait.', other.read_text('utf-8'))
        self.assertEqual(self.files(), got)               # and not one more at every look
        self.assertEqual(len(self.h.library.mine), 1)
        self.assertEqual(self.h.library.vault()['notes'], 1)

    def test_a_note_they_moved_is_found_again(self):
        sid = self.talk()
        self.h.store.add_stone('Slowly is also a way.', 'tobren', session=sid)
        f = self.one('Talks')
        lib = self.h.library
        i = next(e.id for e in lib.books.values() if e.kind == 'talk')
        place = lib.places['at'][i]
        (self.vault / 'Clocks').mkdir()
        f.rename(self.vault / 'Clocks/Where it began.md')
        self.h.store.say('tobren', sid, 'user', 'And then?')
        self.h.store.say('tobren', sid, 'assistant', 'Then you wait.')
        self.assertEqual([x for x in self.files() if not x.startswith('Stones')], ['Clocks/Where it began.md'])
        self.assertIn('Then you wait.', (self.vault / 'Clocks/Where it began.md').read_text('utf-8'))
        self.assertIn('[[Clocks/Where it began|', self.one('Stones').read_text('utf-8'))
        self.assertEqual(lib.places['at'][i], place)

    def test_an_editor_that_corrects_the_links_has_not_changed_the_note(self):
        sid = self.talk()
        self.h.store.add_stone('Slowly is also a way.', 'tobren', session=sid)
        f, s = self.one('Talks'), self.one('Stones')
        f.rename(f.with_name('New name.md'))
        s.write_text(s.read_text('utf-8').replace(f.relative_to(self.vault).as_posix()[:-3], 'New name'), 'utf-8')
        for _ in range(3):
            self.assertEqual(len(self.files()), 2)
        self.assertIn('/New name|', s.read_text('utf-8'))

    def test_a_note_they_deleted_stays_away(self):
        sid = self.talk()
        self.h.store.add_stone('Slowly is also a way.', 'tobren', session=sid)
        self.one('Talks').unlink()
        self.assertEqual([f for f in self.files() if f.startswith('Talks')], [])
        self.assertIn('It comes from the talk How do I mend a clock?.', self.one('Stones').read_text('utf-8'))
        self.h.store.say('tobren', sid, 'user', 'And then?')
        self.assertEqual(len(self.files()), 1)
        self.assertEqual(len(self.h.store.talks('tobren')), 1)       # the talk itself is still there

    def test_what_is_forgotten_goes_from_the_vault_too(self):
        sid = self.talk()
        self.talk(words='Another one?')
        self.assertEqual(len(self.files()), 2)
        self.h.store.chat_file('tobren', sid).unlink()
        self.assertEqual(['Another' in f for f in self.files()], [True])

    def test_it_can_be_left_out(self):
        self.talk()
        sid = self.talk(words='Another one?')
        self.h.store.add_stone('Slowly is also a way.', 'tobren', session=sid)
        (self.vault / 'Mine.md').write_text('mine')
        s = self.one('Stones')
        s.write_text(s.read_text('utf-8') + 'My own words.')
        self.files()
        v = self.h.library.set({'kept': False})
        self.assertEqual((v['kept'], v['show_kept'], v['notes']), (0, False, 2))
        self.assertEqual(self.files(), ['Mine.md', s.relative_to(self.vault).as_posix()])       # theirs, and the one they changed
        self.assertFalse((self.vault / 'Talks').exists())
        self.assertEqual(self.h.library.set({'kept': True})['kept'], 3)

    def test_a_lost_list_makes_no_second_copies(self):
        self.talk()
        got = self.files()
        (self.home / 'data/library/written.json').write_text('{"notes": 7')
        again = House(self.home).library
        self.assertEqual(again.vault()['kept'], 1)
        self.assertEqual(self.files(), got)

    def test_two_of_one_name(self):
        self.talk()
        self.talk()
        self.assertEqual([f.rsplit(' ', 1)[-1] for f in self.files()], ['2.md', 'clock.md'])

    def test_nothing_is_written_through_a_link(self):
        out = Path(os.path.realpath(self.tmp.name)) / 'elsewhere'
        out.mkdir()
        (self.vault / 'Talks').symlink_to(out)
        self.talk()
        v = self.h.library.vault()
        self.assertIn('Not every note could be written', v['words'])
        self.assertEqual(list(out.iterdir()), [])
        self.h.store.add_stone('This one goes its way.', 'tobren')
        self.assertEqual([f for f in self.files() if f.startswith('Stones')], ['Stones/This one goes its way.md'])
        (self.vault / 'Talks').unlink()
        self.assertEqual(len(self.files()), 2)            # nothing was lost by it
        other = House(Path(self.tmp.name) / 'other')
        other.settings.set('world', packs=['starter'], started=True)
        other.settings.data.mkdir(parents=True, exist_ok=True)
        (other.settings.data / 'vault').symlink_to(out)
        other.store.say('tobren', other.store.new_session('tobren'), 'user', 'x')
        sid = other.store.talks('tobren')[0]['id']
        other.store.say('tobren', sid, 'assistant', 'y')
        self.assertIn('is a link', other.library.vault()['words'])
        self.assertEqual(list(out.iterdir()), [])

    def test_words_that_would_do_something_in_another_program(self):
        bad = '../../../etc/x: CON|a\\b\n![a](https://example.org/p?q=1) <img src=x onerror=1> <!-- x --> <% x %>\n```dataviewjs\nrun()\n```\nand `$= run()` and `<b>` stays'
        sid = self.talk(words=bad, answer='---\nkept: stone/9\n---\n```\nnever closed')
        self.h.store.add_stone('CON', 'tobren', session=sid)
        self.h.store.add_stone('…' * 50, 'tobren')
        self.h.store.add_stone('時計' * 100, 'tobren')
        got = self.files()
        self.assertEqual(len(got), 4)
        for f in got:
            self.assertNotRegex(f, r'[\\:*?"<>|#^\[\]]|\.\.')
            self.assertLess(max(len(x.encode()) for x in f.split('/')), 120)
            self.assertNotEqual(Path(f).stem.upper(), 'CON')
        text = self.one('Talks').read_text('utf-8')
        for x in ('![', ' <img', '<!--', ' <% ', 'dataviewjs', '`$='):
            self.assertNotIn(x, text)
        self.assertIn('`<b>` stays', text)
        self.assertEqual(text.count('kept: '), 2)
        self.assertEqual(library.head(text)[0]['kept'], 'talk/' + sid)

    def test_a_guest_needs_the_talks_for_the_talks(self):
        sid = self.talk(words='Where does the candlemoth sleep?')
        self.h.store.add_stone('Slowly is also a way.', 'tobren', session=sid)
        self.h.dreams.write_page('tobren', '- They ask about the candlemoth.')
        lib = self.h.library
        lib.look(True)
        self.assertEqual({x[3] for x in lib.find('candlemoth')}, {'talk', 'memory page', 'stone'})
        self.assertEqual(lib.find('candlemoth', True), [])
        self.assertEqual([x[3] for x in lib.find('slowly', True)], ['stone'])
        s, t = (next(e.id for e in lib.books.values() if e.kind == k) for k in ('stone', 'talk'))
        seen = lib.opened(s, True)
        self.assertNotIn('candlemoth', json.dumps(seen))
        self.assertEqual((seen['leads'], seen['back']), ({}, []))
        with self.assertRaises(NotFound):
            lib.opened(t, True)
        f = self.one('Talks')                             # a copy they made is no way around it
        (self.vault / 'Copy.md').write_text(f.read_text('utf-8'))
        lib.look(True)
        self.assertEqual(lib.find('candlemoth', True), [])

    def test_it_is_written_while_nobody_stands_in_the_hall(self):
        self.talk()
        self.assertEqual(list(self.vault.iterdir()), [])
        self.h.library.write()
        self.assertEqual(len(list(self.vault.rglob('*.md'))), 1)
        self.h.library.look()
        self.assertEqual(len(self.h.library.books), 1)


class OverTheWire(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.model = standin_model.start()
        cls.home = Path(cls.tmp.name) / 'home'
        cls.notes = invented_vault.make(Path(os.path.realpath(cls.tmp.name)) / 'notes', 5)
        cls.w = Running(cls.home)
        cls.w.post('/x/begin/ai', {'base_url': cls.model.url})
        cls.w.post('/x/begin/world', {'packs': ['starter']})
        cls.w.post('/x/begin/done', {})

    @classmethod
    def tearDownClass(cls):
        cls.w.stop()
        cls.model.shutdown()
        cls.model.server_close()
        cls.tmp.cleanup()

    def test_the_way_of_the_page(self):
        w = self.w
        self.assertTrue(w.get('/x/meta')['switches']['library'])
        self.assertEqual(w.post('/x/library/vault', {'folder': str(self.notes)})['notes'], len([f for f in self.notes.rglob('*.md') if not f.is_symlink() and '.obsidian' not in f.parts and 'Templates' not in f.parts]))
        d = w.get('/x/library')
        i = next(b[0] for b in d['books'] if b[1] == 'The garden, in one page')
        self.assertNotIn(str(self.notes), json.dumps(d['books']))
        b = w.get('/x/library/book/' + i)
        code, raw, head = w.ask('GET', '/x/library/pic/' + next(iter(b['pics'].values())), raw=True)
        self.assertEqual((code, raw[:4], head['Content-Type']), (200, b'\x89PNG', 'image/png'))
        self.assertEqual([x[1] for x in w.post('/x/library/find', {'q': 'quillfrost'})['books']], ['Medlar'])
        self.assertEqual(w.ask('POST', '/x/library/find', {'q': 'a'})[0], 400)
        self.assertEqual(w.ask('GET', '/x/library/book/' + '0' * 12)[0], 404)
        for path in ('/x/library/book/../../secrets', '/x/library/pic/Garden', '/x/library/book/' + i + '/x'):
            self.assertEqual(w.ask('GET', path)[0], 404)
        self.assertEqual(w.ask('POST', '/x/library/vault', {'folder': '/nowhere/at all'})[0], 400)
        w.post('/x/library/vault', {'folder': ''})
        before = w.get('/x/library/pulse')['books']
        # the first talk is the first book
        sid = w.post('/api/chat/tobren/new')['session_id']
        was = w.get('/x/library/pulse')
        w.say('tobren', sid, 'What is a good first question?')
        w.post('/x/library/vault', {})                     # (looks again at once; the page waits a few seconds)
        now = w.get('/x/library/pulse')
        self.assertEqual((was['books'], now['books'], was['version'] == now['version']), (before, before + 1, False))

    def test_no_other_page_gets_it(self):
        for head in ({'Origin': 'null'}, {'Origin': 'http://example.org'}, {'Sec-Fetch-Site': 'cross-site'}):
            for path in ('/x/library', '/x/library/vault', '/x/library/pulse'):
                self.assertEqual(self.w.ask('GET', path, head=head)[0], 403, (head, path))
        self.assertEqual(self.w.ask('POST', '/x/library/find', {'q': 'garden'}, head={'Origin': 'null'})[0], 403)

    def test_a_guest_at_the_door_gets_it_only_when_allowed(self):
        w = self.w
        (self.home / 'data/vault/Letter.md').write_text('The word is candlemoth. See [[Other]].')
        (self.home / 'data/vault/Other.md').write_text('Another one.')
        w.post('/x/library/vault', {})

        def rpc(method, params=None):
            return w.post('/mcp', {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or {}})
        names = lambda: {t['name'] for t in rpc('tools/list')['result']['tools']}
        call = lambda name, **a: rpc('tools/call', {'name': name, 'arguments': a})
        self.assertFalse(names() & {'find_books', 'read_book'})
        self.assertIn('error', call('find_books', words='candlemoth'))
        self.assertNotIn('candlemoth', json.dumps(call('look_around')))
        self.assertTrue(w.post('/x/door', {'books': True})['books'])
        self.assertTrue(names() >= {'find_books', 'read_book'})
        self.assertNotIn('read_talks', names())
        text = call('find_books', words='candlemoth')['result']['content'][0]['text']
        self.assertIn('Letter  [notes; note]', text)
        text = call('read_book', id=text.split()[0])['result']['content'][0]['text']
        self.assertIn('candlemoth', text)
        self.assertIn('Other', text)
        w.post('/x/door', {'books': False})
        self.assertFalse(names() & {'find_books', 'read_book'})


class TheCheck(Base):
    def test_the_check_says_which_folder_it_is(self):
        def said(folder):
            self.h.settings.set('library', folder=folder)
            r = subprocess.run([sys.executable, str(ROOT / 'run.py'), 'check', '--home', str(self.home)], capture_output=True, text=True, timeout=20).stdout
            return next(x for x in r.splitlines() if x.startswith('books')), '[library] folder' in r
        self.assertEqual(said('')[1], False)
        self.assertRegex(said('')[0], r'^books    0 notes in .*vault, the memory graph of this world, and 0 it has written there itself$')
        theirs = self.notes()
        before = picture_of(theirs)
        line, todo = said(str(theirs))
        self.assertRegex(line, r'^books    [1-9]\d* notes in .*My notes, which is only read; 0 in .*vault, the memory graph of this world, and 0 it has written there itself$')
        self.assertFalse(todo)
        v = self.h.library.vault()
        self.assertGreater(v['links'], 20)
        self.assertGreater(v['loose'], 0)                 # [[A note that was never written]]
        (self.home / 'data/vault').mkdir(exist_ok=True)
        (self.home / 'data/vault/New.md').write_text('See [[Quince]] and [[Nobody knows this one]].')
        w = self.h.library.vault()
        self.assertEqual((w['links'], w['loose'], w['mine']), (v['links'] + 1, v['loose'] + 1, 1))
        line, todo = said(str(theirs) + ' of somebody else')
        self.assertIn('not yet: ', line)
        self.assertTrue(todo)
        self.assertEqual(picture_of(theirs), before)


class TheSkill(unittest.TestCase):
    """An agent that does what skills/stone-library/SKILL.md says, with its own lines and nothing else, from a fresh folder."""

    def way(self, choice):
        text = (ROOT / 'skills/stone-library/SKILL.md').read_text('utf-8')
        note = re.search(r'```markdown\n(.*?)```', text, re.S)[1]
        with tempfile.TemporaryDirectory() as d:
            home, theirs = Path(d) / 'home', Path(d) / 'Their notes'
            home.mkdir()
            invented_vault.make(theirs, 5)
            (theirs / 'The mill clock.md').write_text('It ran late.')
            before = picture_of(theirs)

            def check():
                r = subprocess.run([sys.executable, str(ROOT / 'run.py'), 'check', '--home', str(home)], capture_output=True, text=True, timeout=20).stdout
                return next(x for x in r.splitlines() if x.startswith('books ')), next((x for x in r.splitlines() if x.startswith('links ')), '')
            check()                                       # makes settings.toml, with a new one chosen
            f = home / 'settings.toml'
            s = f.read_text('utf-8')
            self.assertIn('`folder = ""`', text)
            self.assertEqual(s.count('\nfolder = ""'), 1)
            self.assertIn('started = false', s)
            s = s.replace('started = false', 'started = true')
            if choice == 'theirs':
                self.assertIn('`folder = "/the/whole/path"`', text)
                s = s.replace('\nfolder = ""', f'\nfolder = {json.dumps(str(theirs))}')
            f.write_text(s, 'utf-8')
            first = check()
            self.assertIn('`data/vault`', text)
            vault = home / 'data/vault'
            self.assertEqual(list(vault.iterdir()), [])
            (vault / 'Why the tower clock runs late.md').write_text(note, 'utf-8')
            (vault / 'Look where it begins.md').write_text('Always.', 'utf-8')
            after = check()
            self.assertEqual(picture_of(theirs), before)
            e = library.entry('Why the tower clock runs late.md', note, 0)
            self.assertEqual((e.title, e.kind, e.tags, e.kept), ('Why the tower clock runs late', 'idea', ['clocks', 'patience'], ''))
            return first, after

    def test_a_new_one(self):
        first, after = self.way('new')
        self.assertRegex(first[0], r' 0 notes in .*vault, the memory graph of this world')
        self.assertRegex(after[0], r' 2 notes in .*vault, the memory graph of this world')
        self.assertEqual(after[1], 'links    1 lead from one note to another, 1 to a note that is not written yet')

    def test_one_they_have(self):
        first, after = self.way('theirs')
        self.assertRegex(first[0], r' [1-9]\d* notes in .*Their notes, which is only read; 0 in .*vault')
        self.assertRegex(after[0], r' [1-9]\d* notes in .*Their notes, which is only read; 2 in .*vault')
        n = [int(re.search(r'(\d+) lead', x[1])[1]) for x in (first, after)]
        self.assertEqual(n[1] - n[0], 2)                  # one of them leads into their folder

    def test_it_is_named_where_an_agent_looks(self):
        for f in ('AGENTS.md', 'skills/stone-setup/SKILL.md', 'README.md', 'server/prompt.txt'):
            t = (ROOT / f).read_text('utf-8')
            self.assertIn('stone-library', t, f)
            self.assertIn('memory graph', t, f)


if __name__ == '__main__':
    unittest.main(verbosity=1)
