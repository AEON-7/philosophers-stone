#!/usr/bin/env python3
"""Names as the ear should write them:   python3 tests/test_heard.py        (made-up names only)"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT)]
from server import heard  # noqa: E402

FOLK = [{'name': 'Tobren Ashlight'}, {'name': 'Ivenna Moss'}, {'name': 'Plato'}, {'name': 'Nikola Tesla', 'short': 'Tesla'}, {'name': 'Doctor Kristoff Marlin', 'called': ['Doctor K']}]


class Heard(unittest.TestCase):
    def test_a_name_that_sounds_the_same(self):
        for ear, us in (('Tobrin, are you there?', 'Tobren, are you there?'), ('Evenna and Tobran, hello.', 'Ivenna and Tobren, hello.'), ('Playto said so.', 'Plato said so.'), ("Tezla's lamp", "Tesla's lamp"),
                        ('Nicola, lead the way', 'Nikola, lead the way'), ('TOBRIN!', 'TOBREN!'), ('tobrin can you hear me', 'Tobren can you hear me'), ('Christoph, come', 'Kristoff, come')):
            self.assertEqual(heard.names(ear, FOLK), us)

    def test_somebody_else_stays_somebody_else(self):
        for text in ('Take us to Pluto.', 'A plate, a pilot, a plateau.', 'Nicola Smith was here.', 'The marlin is a fish.', 'I like the toast. Tooth ache.', 'Tobren is right.', 'a tobrin of mine', ''):
            self.assertEqual(heard.names(text, FOLK), text if text != 'a tobrin of mine' else 'a Tobren of mine')

    def test_two_that_sound_alike_name_nobody(self):
        two = [{'name': 'Katrin'}, {'name': 'Catrin'}]
        self.assertEqual(heard.names('Kattrin, hello', two), 'Kattrin, hello')

    def test_only_who_lives_here(self):
        self.assertEqual(heard.names('Tobrin, are you there?', FOLK[1:]), 'Tobrin, are you there?')
        self.assertEqual(heard.names('Tobrin, are you there?', []), 'Tobrin, are you there?')

    def test_no_name_stands_in_the_code(self):
        code = (ROOT / 'server/heard.py').read_text('utf-8').split('from __future__')[1]
        for n in ('Celina', 'Einstein', 'Tesla', 'Plato'):
            self.assertNotIn(n, code)


if __name__ == '__main__':
    unittest.main(verbosity=1)
