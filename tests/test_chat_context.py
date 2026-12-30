"""Chat inputs, local compaction and transcript privacy. All model traffic is on loopback."""
import base64
import json
from pathlib import Path
import tempfile
import unittest

from test_world import Running, settings, standin_model
from server import chat_context, chat_files


class Budget(unittest.TestCase):
    def test_exact_boundary_and_no_history_mutation(self):
        # 14 fixed tokens, two message frames, 824 content tokens = 850/1000.
        history = [{'role': 'user', 'content': 'goal: ' + 'a' * 2394},
                   {'role': 'assistant', 'content': 'b' * 72}]
        snapshot = json.dumps(history)
        for limit, compressed in ((1001, False), (1000, True), (999, True)):
            messages, status = chat_context.prepare('s', history, 'q', limit)
            self.assertEqual(status['compressed'], compressed)
            self.assertIn('goal:', messages[1]['content'])
            self.assertTrue(messages[-1]['content'].endswith('q'))
            self.assertLess(status['used'], limit * .85)
        self.assertEqual(json.dumps(history), snapshot)

    def test_recent_turn_and_oversized_latest_input(self):
        rows = [{'role': 'user', 'content': 'a' * 6000}, {'role': 'assistant', 'content': 'ok'},
                {'role': 'user', 'content': 'last question'}, {'role': 'assistant', 'content': 'last answer'}]
        messages, stats = chat_context.prepare('instructions', rows, 'now', 1000)
        self.assertTrue(stats['compressed'])
        self.assertEqual(messages[-2:], [rows[-1], {'role': 'user', 'content': 'now'}])
        self.assertIn('last question', messages[-3]['content'])
        with self.assertRaises(chat_context.TooLong):
            chat_context.prepare('s', rows, 'q' * 3000, 1000)

    def test_inline_chunks_never_become_spoken_text(self):
        sample = 'before ![sample.txt](data:text/plain;base64,YWJj) after'
        for size in range(1, len(sample) + 1):
            media = chat_files.ReplyFiles()
            text = ''.join(media.feed(sample[i:i + size]) for i in range(0, len(sample), size)) + media.feed(final=True)
            self.assertEqual(text, 'before  after')
            self.assertEqual(media.files, [{'name': 'sample.txt', 'type': 'text/plain', 'data': 'YWJj'}])
        self.assertFalse(media.url('https://example.invalid/show'))
        self.assertFalse(media.url('file:///whatever'))

    def test_audio_and_context_are_separate_from_billing(self):
        data = base64.b64encode(b'RIFF' + bytes(4) + b'WAVE' + bytes(70)).decode()
        content = chat_files.user_content('Listen', chat_files.decode([{'name': 'clip.wav', 'type': 'audio/wav', 'data': data}]))
        self.assertEqual(content[1], {'type': 'input_audio', 'input_audio': {'data': data, 'format': 'wav'}})
        media = chat_files.ReplyFiles()
        for chunk in (data[:4], data[4:]):
            media.message({'audio': {'data': chunk}})
        media.feed(final=True)
        self.assertEqual(media.files[0]['data'], data)
        self.assertEqual(chat_files.context_event({'total_tokens': 500}), {})
        self.assertEqual(chat_files.context_event({'compressed': True, 'private': 'not forwarded'}), {'compressed': True})

    def test_sizes_and_formats(self):
        note = {'name': 'note', 'type': 'text/plain', 'data': 'YQ=='}
        for items in ([note] * 5, [dict(note, name='../a')], [dict(note, data='AA==')],
                      [dict(note, type='image/png')], [dict(note, data='x' * 90000)],
                      [dict(note, data='x' * 5600000)], [dict(note, data='https://example.invalid/a')]):
            with self.assertRaises(chat_files.Invalid):
                chat_files.decode(items)


class Chat(unittest.TestCase):
    def test_one_turn_only(self):
        with tempfile.TemporaryDirectory() as folder:
            model = standin_model.start()
            self.addCleanup(model.server_close)
            self.addCleanup(model.shutdown)
            config = settings.Settings(Path(folder))
            config.set('ai', base_url=model.url, model='standin-1', context_window=16000)
            game = Running(Path(folder))
            try:
                path = '/api/chat/plato/'
                sid = game.post(path + 'new')['session_id']
                files = [{'name': 'sample.md', 'type': 'text/plain', 'data': base64.b64encode(b'sample-content').decode()},
                         {'name': 'pixel.png', 'type': 'image/png', 'data': 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Z5kAAAAASUVORK5CYII='}]
                body = {'session_id': sid, 'text': '', 'attachments': files}
                status, data, _ = game.ask('POST', path + 'send', body, raw=True)
                self.assertEqual(status, 200)
                self.assertIn(b'event: context', data)
                self.assertIn(b'"limit": 12000', data)
                parts = model.seen[-1]['body']['messages'][-1]['content']
                self.assertIn('sample-content', parts[0]['text'])
                self.assertEqual(parts[1]['image_url']['url'], 'data:image/png;base64,' + files[1]['data'])
                saved = game.post(path + 'history', {'session_id': sid})['messages'][0]['content']
                self.assertIn('sample.md', saved)
                self.assertNotIn('sample-content', saved)
                game.say('plato', sid, 'Next question')
                self.assertNotIn(files[1]['data'], json.dumps(model.seen[-1]))
                game.post(path + 'send', {**body, 'attachments': files * 3}, want=400)
                # With a session-aware connector the same conversation is
                # identified, not replayed or compacted by the game.
                config.set('ai', session='hermes')
                events = game.say('plato', sid, 'Return [sample.txt](data:text/plain;base64,YWJj)')
                self.assertEqual(model.seen[-1]['session'], sid)
                self.assertEqual([m['role'] for m in model.seen[-1]['body']['messages']], ['system', 'user'])
                self.assertFalse(any(k == 'context' for k, _ in events))
                self.assertEqual([x['data'] for k, x in events if k == 'attachment'], ['YWJj'])
                self.assertNotIn('YWJj', ''.join(x['text'] for k, x in events if k == 'delta'))
            finally:
                game.stop()


if __name__ == '__main__':
    unittest.main()
