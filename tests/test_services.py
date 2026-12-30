"""Host updates with invented releases and disposable Docker services; no model downloads."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import update
from tools import stone_services as host


class Services(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        self.app = self.root / 'app'
        self.app.mkdir()
        cache = self.root / '.stone-services'
        cache.mkdir()
        for obj, key, value in [(host, 'ROOT', self.root), (host, 'APP', self.app), (host, 'HOST', cache),
                                (update, 'shelf', lambda: self.app)]:
            mock = patch.object(obj, key, value)
            mock.start()
            self.addCleanup(mock.stop)

    def test_healthy_updates_only(self):
        self.assertEqual(host.target(), 'base')
        note = self.app / 'now.json'
        for state, sha, expected in [('new', 'a'*40, None), ('first', 'a'*40, None), ('bad', 'a'*40, 'base'),
                                     ('good', 'a'*40, 'a'*40), ('good', '', 'base'), ('good', '../other', None)]:
            host.save(note, dict(state=state, use=sha))
            self.assertEqual(host.target(), expected)

    def test_watcher_waits_for_success_handles_retry_and_go_back(self):
        sha = 'a'*40
        def tick(seconds):
            self.assertEqual(seconds, 5)
            step = next(steps)
            if step == 'retry':
                (self.app / 'services-retry').touch()
            else:
                host.save(self.app / 'now.json', step)

        good = dict(use=sha, state='good')
        steps = iter([dict(use=sha, state='first'), good, good, 'retry', dict(use='', state='good')])
        with patch.object(host.threading, 'Thread'), patch.object(host.time, 'sleep', tick), \
                patch.object(host, 'mode', return_value='auto'), patch.object(host, 'sync', return_value='ready') as sync:
            with self.assertRaises(StopIteration):
                host.watch(False)
            self.assertEqual([call.args[:2] for call in sync.call_args_list],
                             [('embeddings', rev) for rev in ('base', sha, sha, 'base')])

    def test_install_uses_user_unit_and_only_opt_in_angel(self):
        with patch.object(Path, 'home', return_value=self.root), patch.object(host, 'mode'), \
                patch.object(host, 'run') as run, patch('builtins.print'):
            unit = self.root / '.config/systemd/user' / host.UNIT
            host.install(False)
            self.assertNotIn('--angelx', unit.read_text())
            host.install(True)
            self.assertIn('watch --angelx', unit.read_text())
            self.assertNotIn('ANGEL_LOCAL_', unit.read_text())
            self.assertEqual(run.call_args.args, ('systemctl', '--user', 'restart', host.UNIT))

    def test_status_is_fresh_docker_only_and_retry_carries_no_options(self):
        manager = update.Updates(SimpleNamespace(settings=SimpleNamespace(inside=False)))
        status = self.app / 'services.json'
        data = dict(at=int(time.time()), embeddings='ready', angelx='some diagnostic', other='private')
        host.save(status, data)
        self.assertEqual(manager.services(), {})
        manager.settings.inside = True
        self.assertEqual(manager.services(), {'embeddings': 'ready'})
        self.assertTrue(manager.retry_services()['requested'])
        self.assertEqual((self.app / 'services-retry').read_bytes(), b'')
        with self.assertRaises(ValueError):
            manager.retry_services()
        host.save(status, dict(data, at=data['at'] - 120))
        self.assertEqual(manager.services(), {})
        with self.assertRaises(ValueError):
            manager.retry_services()

    def test_only_approved_sources_and_offline_rollback(self):
        sha = 'a'*40
        raw = {name: name.encode() for name in host.FILES['angelx']}
        tree = {'tree': [dict(type='blob', path='angelx/' + name, mode='100644', sha=update.blob(data))
                         for name, data in raw.items()]}
        with patch.object(host, 'get', return_value=b'b'*40), self.assertRaises(ValueError):
            host.sources(sha, 'angelx')
        with patch.object(host, 'get', side_effect=[sha.encode(), json.dumps(tree), b'wrong']), self.assertRaises(ValueError):
            host.sources(sha, 'angelx')
        (self.app / sha / 'angelx').mkdir(parents=True)
        (self.app / sha / 'angelx/Dockerfile').write_text('not a trusted build context')
        with patch.object(host, 'get', side_effect=[sha.encode(), json.dumps(tree), *raw.values()]):
            self.assertEqual(host.sources(sha, 'angelx'), raw)
        with patch.object(host, 'get', side_effect=AssertionError):
            self.assertEqual(host.sources(sha, 'angelx'), raw)

    def test_skip_disabled_low_memory_and_changed_world(self):
        with patch.object(host, 'enough_memory', return_value=False), patch.object(host, 'running', side_effect=AssertionError):
            self.assertEqual(host.sync('embeddings', 'base', {}, '0'), 'off')
            self.assertEqual(host.sync('embeddings', 'base', {}, 'auto'), 'low-memory')
        with patch.object(host, 'running', return_value=None), patch.object(host, 'sources', return_value={}), \
                patch.object(host, 'build', return_value='image'), patch.object(host, 'activate') as activate:
            self.assertEqual(host.sync('embeddings', 'a'*40, {}, '1'), 'waiting')
            activate.assert_not_called()

    def test_angel_requires_model_and_recovers_interrupted_install(self):
        with patch.object(host, 'running', return_value=None), patch.object(host, 'sources', return_value={}), \
                patch.object(host, 'build', return_value='image'), patch.object(host, 'activate'), \
                patch.object(host, 'compose', side_effect=[ValueError(), None]) as compose:
            self.assertEqual(host.sync('angelx', 'base', {}, 'auto'), 'failed')
            self.assertIn('/v1/models', compose.call_args_list[0].args[-1])
            self.assertEqual(compose.call_args.args, ('angelx', 'rm', '-s', '-f', 'angelx'))
        journal = host.HOST / 'angelx.json'
        host.save(journal, {'previous': 'saved'})
        with patch.object(host, 'activate') as activate:
            self.assertEqual(host.sync('angelx', 'base', {}, 'auto'), 'restored')
            activate.assert_called_once_with('angelx', 'saved')
        self.assertFalse(journal.exists())

    @unittest.skipUnless(os.environ.get('STONE_TEST_SERVICES') == '1', 'opt in to the isolated Docker rehearsal')
    def test_real_compose_preserves_world_and_restores_previous_image(self):
        name = f'stone-rehearsal-{os.getpid()}'
        env = patch.dict(os.environ, COMPOSE_PROJECT_NAME=name)
        env.start()
        self.addCleanup(env.stop)
        # Use an existing local Python image. No ports, world folder, credentials or model.
        (self.root / 'compose.yaml').write_text('''services:
  world:
    image: philosophers-stone
    volumes: ["./app:/app"]
    entrypoint: ["python3", "-c", "import time; time.sleep(300)"]
    healthcheck: {disable: true}
  embeddings:
    build: ./embeddings
    environment: {STONE_SEMANTIC: "auto"}
    healthcheck:
      test: ["CMD", "python3", "-c", "import os; assert os.environ['GOOD']=='1'"]
      interval: 1s
      retries: 2
''')
        service = self.root / 'embeddings'
        service.mkdir()
        for filename in host.FILES['embeddings']:
            (service / filename).touch()
        self.addCleanup(host.compose, 'world', 'down', '-v', '--timeout', '1')
        host.compose('world', 'up', '-d', '--pull', 'never', 'world')
        self.assertEqual(host.mode(), 'auto')
        world = host.running('world')['Id']
        images = []
        original = host.build

        def build(*args):
            tag = original(*args)
            images.append(tag)
            return tag

        def cleanup():
            for tag in images:
                subprocess.run(['docker', 'image', 'rm', tag], capture_output=True)

        self.addCleanup(cleanup)
        self.addCleanup(host.compose, 'world', 'rm', '-sfv', 'embeddings')
        with patch.object(host, 'build', build):
            for good, expected in [(1, 'ready'), (0, 'restored')]:
                (service / 'Dockerfile').write_text(f'''FROM philosophers-stone
LABEL trial={name}
ENV GOOD={good}
ENTRYPOINT ["python3", "-c", "import time; time.sleep(300)"]
''')
                self.assertEqual(host.sync('embeddings', 'base', {}, '1'), expected)
                info = host.running('embeddings')
                if good:
                    initial = info['Image']
                    images.append('stone-managed-embeddings:previous-' + initial.split(':')[-1])
                self.assertEqual(info['Image'], initial)
                self.assertEqual(info['State']['Health']['Status'], 'healthy')
                self.assertEqual(host.running('world')['Id'], world)
