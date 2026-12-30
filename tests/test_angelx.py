"""No live world, Matrix account or model required."""
import http.client
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from angelx import bridge
from server import begin
from server.connect import load
from server.settings import Settings

plugin = runpy.run_path(str(ROOT / 'integrations/hermes/stone-angelx/__init__.py'))


class HarnessChoice(unittest.TestCase):
    def test_presets_keep_sessions_and_keys_separate(self):
        minds = {m['id']: m for m in json.loads((ROOT / 'web/js/stone/minds.json').read_text())['minds']}
        self.assertEqual(minds['angelx']['url'], begin.ANGELX)
        self.assertEqual(minds['angelx']['session'], '')
        self.assertEqual(minds['hermes']['session'], 'hermes')
        with tempfile.TemporaryDirectory() as tmp, patch.object(begin, 'state'):
            self.settings = Settings(Path(tmp))
            def choose(name, **extra):
                preset = minds[name]
                begin.ai(self, {'base_url': preset['url'], 'session': preset['session'], **extra})
                return self.settings.all()['ai']
            first = choose('hermes', key='synthetic')
            saved = self.settings.path(first['key_file'])
            self.assertTrue(load(self.settings).remembers)
            self.settings.set('ai', local_files=True)
            local = choose('angelx', session='hermes', key='stale')
            self.assertFalse(load(self.settings).remembers)
            self.assertEqual((local['key_file'], local['local_files'], local['timeout']), ('', False, 180))
            self.assertEqual(saved.read_text().strip(), 'synthetic')
            self.assertEqual(choose('hermes', key='replacement')['timeout'], 600)
            self.assertTrue(load(self.settings).remembers)


class BridgeTest(unittest.TestCase):
    def setUp(self):
        server = bridge.ThreadingHTTPServer(('127.0.0.1', 0), bridge.Bridge)
        server.url, server.model = 'http://model.invalid/v1', 'local-test'
        self.address = server.server_address
        thread = threading.Thread(target=server.serve_forever, args=(0.02,), daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)

    def post(self, **data):
        conn = http.client.HTTPConnection(*self.address, timeout=3)
        try:
            conn.request('POST', '/v1/chat/completions', json.dumps({'model': 'local-test', **data}))
            response = conn.getresponse()
            return response.status, json.load(response)
        finally:
            conn.close()

    def test_stone_owns_history_and_personas(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(bridge, 'task', return_value='Hello') as run, \
                patch.object(bridge, 'model_info', return_value={'id': 'local-test', 'max_model_len': 32768}):
            (Path(tmp) / 'settings.toml').write_text(
                f'[ai]\nbase_url="http://127.0.0.1:{self.address[1]}/v1"\nkey_file=""\nsession=""\nthinking="none"\n')
            settings = Settings(Path(tmp))
            settings.inside = False
            client = load(settings)
            self.assertFalse(client.remembers)
            self.assertTrue(client.check()['ok'])
            for persona in ('north', 'south'):
                messages = [{'role': 'system', 'content': f'role: {persona}'},
                            {'role': 'user', 'content': 'old question'},
                            {'role': 'assistant', 'content': 'old answer'},
                            {'role': 'user', 'content': '--task\nnew question'}]
                self.assertEqual(list(client.send({'id': persona}, 'same-id', messages, lambda: False)),
                                 [('text', 'Hello')])
                url, model, system, transcript, effort = run.call_args.args
                self.assertEqual(effort, 'none')
                self.assertEqual((url, model), ('http://model.invalid/v1', 'local-test'))
                self.assertTrue(system.startswith('role: ' + persona))
                self.assertNotIn('old answer', system)
                self.assertEqual(json.loads(transcript), messages[1:])

    def test_invalid_or_unsupported_input_never_launches(self):
        user = {'role': 'user', 'content': 'hello'}
        with patch.object(bridge, 'task') as run:
            for bad in [[], [user, {'role': 'system', 'content': 'x'}, user],
                        [{'role': 'user', 'content': [{'type': 'image_url'}]}],
                        [{'role': 'assistant', 'content': 'x'}]]:
                self.assertEqual(self.post(messages=bad)[0], 400)
            self.assertEqual(self.post(messages=[user], model='other')[0], 400)
            self.assertEqual(self.post(messages=[user], tools=[{}])[0], 400)
            self.assertEqual(self.post(messages=[user], reasoning_effort='--driver')[0], 400)
            with bridge.TURN:
                self.assertEqual(self.post(messages=[user])[0], 429)
            run.assert_not_called()

    def test_no_diagnostics_or_silent_fallback(self):
        for error, status in [(RuntimeError('sensitive'), 502), (subprocess.TimeoutExpired('sensitive', 1), 504)]:
            with patch.object(bridge, 'task', side_effect=error):
                code, error_reply = self.post(messages=[{'role': 'user', 'content': 'hello'}])
                self.assertEqual(code, status)
                self.assertNotIn('sensitive', str(error_reply))

    def test_task_envelope_and_disposable_workspace(self):
        with patch.dict(os.environ, OPENAI_API_KEY='sensitive'), patch.object(subprocess, 'Popen') as start:
            proc = start.return_value.__enter__.return_value
            proc.returncode = 0
            proc.communicate.return_value = (b'{"version":1,"kind":"angel.task_result","status":"completed",'
                                              b'"answer":"yes","diagnostics":"not part of answer"}', None)
            self.assertEqual(bridge.task('http://model.invalid/v1', 'test', 'guide', 'private question', 'none'), 'yes')
            argv, options = start.call_args.args[0], start.call_args.kwargs
            self.assertEqual(argv[-3:], ['--reasoning-effort', 'none', '-'])
            self.assertNotIn('private question', str(argv))
            self.assertNotIn('sensitive', str(options['env']))
            self.assertEqual(argv[argv.index('--tools') + 1], 'handle_read')
            self.assertFalse(Path(options['env']['HOME']).exists())
            proc.communicate.return_value = (b'{"status":"completed","answer":"yes"}', None)
            with self.assertRaises(RuntimeError):
                bridge.task('http://model.invalid/v1', 'test', 'guide', 'question')

    def test_matrix_command_is_opt_in_and_text_only(self):
        handlers = {}
        class Context:
            def register_command(self, name, handler, **kwargs):
                handlers[name] = handler
        plugin['register'](Context())
        ask = handlers['angelx']
        real = http.client.HTTPConnection
        with patch.dict(os.environ, STONE_ANGELX_MODEL='local-test', STONE_ANGELX_ROLE='Guest'), \
                patch.object(http.client, 'HTTPConnection', side_effect=lambda h, p, timeout: real(*self.address, timeout=3)), \
                patch.object(bridge, 'task', return_value='plain text') as run:
            self.assertIn('Matrix only', ask('hello', platform='cli'))
            run.assert_not_called()
            self.assertEqual(ask('question', platform='matrix'), 'plain text')
            self.assertEqual(json.loads(run.call_args.args[3]), [{'role': 'user', 'content': 'question'}])
            run.return_value = 'MEDIA:/tmp/report.pdf'
            self.assertNotIn('/tmp/', ask('question', platform='matrix'))

    @unittest.skipUnless(shutil.which('docker'), 'needs Compose')
    def test_optional_deployment(self):
        def config(*extra):
            cmd = ['docker', 'compose', '-f', 'compose.yaml']
            for f in extra:
                cmd.extend(['-f', f])
            return json.loads(subprocess.check_output(cmd + ['config', '--format', 'json'], cwd=ROOT,
                              env={**os.environ, 'ANGEL_LOCAL_MODEL': 'test'}))['services']
        self.assertNotIn('angelx', config())
        service = config('compose.angelx.yaml')['angelx']
        self.assertFalse(service.get('volumes') or service.get('ports') or service.get('gpus'))
        self.assertTrue(service['read_only'])
        self.assertEqual(service['mem_limit'], service['memswap_limit'])
        host = config('compose.angelx.yaml', 'compose.angelx.host.yaml')['angelx']
        self.assertEqual([p['host_ip'] for p in host['ports']], ['127.0.0.1'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
