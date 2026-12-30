"""One-to-one navigation through the normal SSE endpoint, in a disposable world."""
import json
import tempfile
import unittest
from pathlib import Path

from test_world import Running, settings, standin_model
from angelx.bridge import prompts
from server.companion import sheet
from server.circle_sheet import place


class Navigation(unittest.TestCase):
    def test_chat_and_harness(self):
        with tempfile.TemporaryDirectory() as folder:
            model = standin_model.start()
            self.addCleanup(model.server_close)
            self.addCleanup(model.shutdown)
            config = settings.Settings(Path(folder))
            config.set('ai', base_url=model.url, model='standin-1', context_window=16000)
            config.set('world', realms=['einstein', 'tesla', 'thoth'])
            game = Running(Path(folder))
            try:
                meta = game.get('/x/meta')
                self.assertEqual(meta['caller'], 'here')
                self.assertTrue(meta['switches']['companions'])
                self.assertFalse(meta['switches'].get('alive'))
                self.assertEqual(meta['alive']['names']['einstein-office'], 'house:einstein/room')
                path = '/api/chat/einstein/'
                sid = game.post(path + 'new')['session_id']
                note = {'spec': 'temple/here@1', 'place': 'temple:einstein', 'destination': 'house:einstein/room',
                        'can': {'places': ['hall', 'house:einstein', 'house:tesla', 'house:celina', 'house:thoth', 'cave']}}

                def send(text):
                    code, data, _ = game.ask('POST', path + 'send', {'text': text, 'session_id': sid, 'here': note}, raw=True)
                    self.assertEqual(code, 200)
                    events = data.decode().strip().split('\n\n')
                    self.assertTrue(events[0].startswith('event: here\n'))
                    self.assertIn('event: typing', data.decode())
                    sent = model.seen[-1]['body']['messages']
                    context = json.loads(events[0].split('data: ')[1])['text']
                    self.assertTrue(sent[0]['content'].endswith(context))
                    self.assertEqual(sent[-1]['content'], text)
                    return context, sent

                context, messages = send('Take me to your office')
                self.assertIn('your own temple', context)
                self.assertIn('already taking you both to Einstein’s office', context)
                self.assertNotIn('celina-palace', context)
                self.assertNotIn('cave', context)
                self.assertNotIn('tesla-workshop', context)
                system, transcript = prompts(messages)
                self.assertIn(context, system)
                self.assertNotIn(context, transcript)
                note.pop('destination')
                note.update(place='house:einstein', half='room', me={'body': True},
                            near=[{'id': 'board', 'side': 'left', 'title': 'untrusted title'}],
                            since=[{'do': 'go', 'target': 'desk', 'ok': False, 'why': 'no_way'}])
                note['can'].update(board=True, gestures=['nod'], look=True, show=True, spots=['desk'])
                config.set('ai', session='hermes')
                context, messages = send('Where are we?')
                self.assertEqual(model.seen[-1]['session'], sid)
                self.assertEqual([m['role'] for m in messages], ['system', 'user'])
                for fragment in ['Professor’s Room', 'blackboard', 'board (on your left)', '[[go ID]]', '[[do GESTURE]]',
                                 '[[show ID]]', 'no_way', 'tesla-laboratory']:
                    self.assertIn(fragment, context)
                self.assertNotIn('untrusted title', context)
                self.assertNotIn('already taking', context)
                note.update(view={'center': 'forms', 'right': 'desk'},
                            form={'kind': 'bulb', 'set': {'n': 8, 'twist': 0, 'cut': 0}})
                context, messages = send('What’s on the table in the corner?')
                system, transcript = prompts(messages)
                self.assertIn('On the corner table NOW: Mandelbulb', system)
                self.assertIn('center: forms', system)
                self.assertIn('n=8', system)
                self.assertNotIn('Mandelbulb', transcript)
                saved = game.post(path + 'history', {'session_id': sid})['messages']
                self.assertNotIn('CURRENT GAME WORLD', json.dumps(saved))
                self.assertNotIn('Mandelbulb', json.dumps(saved))
                self.assertFalse(any(k == 'here' for k, _ in game.say('einstein', sid, 'Ordinary chat')))
            finally:
                game.stop()

    def test_guests_can_use_the_board_but_do_not_get_the_table_or_saved_pages(self):
        note = {'spec': 'temple/here@1', 'place': 'house:einstein', 'half': 'room',
                'can': {'board': True}, 'page': 'never send this'}
        def prompt(who):
            return sheet(who, note, ['einstein'], ['einstein', 'guest'])
        self.assertIn('use it by default', prompt('einstein'))
        self.assertIn('```board', prompt('guest'))
        self.assertNotIn('3D forms table', prompt('guest'))
        self.assertNotIn('never send this', prompt('guest'))
        note['half'] = 'square'
        self.assertNotIn('```board', prompt('guest'))

    def test_view_and_live_form_are_bounded_in_solo_and_group(self):
        note = {'spec': 'temple/here@1', 'place': 'house:einstein', 'half': 'room',
                'can': {'board': True}, 'view': {'left': 'forms', 'above': 'ex-12345678', 'right': 'private name', 'below': []},
                'form': {'kind': 'menger', 'name': 'private name', 'varying': 'cut',
                         'set': {'cut': 0.65, 'step': 300, 'turn': False, 'extra': 'private name'}}}
        for render in (lambda who: sheet(who, note, ['einstein'], ['einstein', 'guest']),
                       lambda who: '\n'.join(place(who, {}, note))):
            for who in ('einstein', 'guest'):
                text = render(who)
                self.assertIn('left: forms', text)
                for word in ('ex-12345678', 'private', 'step=300', 'turn='):
                    self.assertNotIn(word, text)
                self.assertEqual('Menger sponge' in text, who == 'einstein')
                self.assertEqual('cut=0.65 (varying)' in text, who == 'einstein')
            note['half'] = 'square'
            self.assertNotIn('Menger sponge', render('einstein'))
            note['half'] = 'room'
            saved = note['form']
            note['form'] = {'kind': ['private name']}
            self.assertNotIn('private', render('einstein'))
            note['form'] = saved

    def test_invalid_or_unavailable_place(self):
        invalid = {'spec': 'temple/here@1', 'place': 'house:einstein'}
        for note in (None, [], invalid, {**invalid, 'place': []}, {'place': 'hall'}):
            self.assertEqual(sheet('einstein', note, [], ['einstein']), '')
        junk = {'spec': 'temple/here@1', 'place': 'hall', 'me': {'body': True}, 'destination': [],
                'can': {'places': [{}], 'gestures': [[]]}, 'near': [{'side': [], 'id': 'object'}], 'since': [None]}
        self.assertNotIn('[[', sheet('einstein', junk, [], ['einstein']))


if __name__ == '__main__':
    unittest.main()
