"""Rehearse a release with two trusted public git trees, without a network or real world.

    python3 -B tests/check_upgrade.py PREVIOUS_RELEASE CANDIDATE

Run from a source checkout. Unlike test_update.py the older program, settings,
release notes and updater are the actual ones distributed to users.
"""
import json
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest

from test_update import ROOT, Settings, Whole, update
import standin_model


def unpack(revision, folder):
    tree = subprocess.check_output(['git', 'rev-parse', '--verify', '--end-of-options', revision + '^{tree}'],
                                   cwd=ROOT, text=True).strip()
    with subprocess.Popen(['git', 'archive', tree], cwd=ROOT, stdout=subprocess.PIPE) as archive:
        with tarfile.open(fileobj=archive.stdout, mode='r|') as files:
            files.extractall(folder, filter='data')
        if archive.wait():
            raise RuntimeError('Could not read the release.')


class Upgrade(Whole):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory(prefix='stone-release-')
        cls.addClassCleanup(tmp.cleanup)
        cls.new = Path(tmp.name) / 'new'
        unpack(sys.argv[2], cls.new)

    def test_release(self):
        # Whole provides the mock host, isolated port, server and rollback helpers.
        # Substitute the actual previous software before starting its process.
        self.old = self.tmp / 'installed'
        unpack(sys.argv[1], self.old)
        self.world = self.old / 'world'
        previous, target = update.number(self.old), update.number(self.new)
        self.assertGreater(update.order(target), update.order(previous))
        self.assertEqual(self.start()['number'], previous)
        self.fill()
        # Realm defaults changed in 1.6. Keep a genuine user selection
        # (one disabled room) and compare with the old server's own result.
        old_realms = self.ask('GET', '/x/begin')['world']['realms']
        selected = [r for r in old_realms if r != 'celina']
        saved_realms = self.ask('POST', '/x/begin/world', {'realms': selected})['world']['realms']
        self.assertEqual(saved_realms, selected)
        model = standin_model.start()
        self.addCleanup(model.server_close)
        self.addCleanup(model.shutdown)
        # Change only settings known by the previous release.
        Settings(self.world).set('ai', base_url=model.url, model='standin-1')
        path = '/api/chat/tobren/'
        sid = self.ask('POST', path + 'new')['session_id']
        self.assertIn('event: done', self.ask('POST', path + 'send', {'session_id': sid, 'text': 'Before the upgrade'}))
        before = self.everything()
        offered = self.ask('POST', '/x/updates/look')['newer']
        self.assertEqual(offered['number'], target)
        self.ask('POST', '/x/updates/take', {'commit': offered['commit']})
        result = self.wait(lambda d: d['number'] == target or d['said'])
        self.assertEqual(result['number'], target, result['said'])
        self.assertTrue(result['fetched'] and result['copies'])
        self.assertEqual(result['back']['number'], previous)
        self.assertEqual(self.everything(), before)
        self.wait(lambda d: json.loads((self.old / 'app/now.json').read_text())['state'] == 'good')
        self.stop()
        self.assertEqual(self.start(plain=True)['number'], target)
        self.assertIn('prepareAttachments', self.ask('GET', '/js/ui/attachments.js'))
        self.assertIn('attachments.js', self.ask('GET', '/js/ui/chat.js'))
        self.assertTrue(self.ask('GET', '/x/meta')['switches']['study'])
        self.assertEqual(self.ask('GET', '/x/study')['pages'], [])
        self.assertIn('function createBoard(', self.ask('GET', '/js/ui/board.js'))
        self.assertIn('function createStudy(', self.ask('GET', '/js/ui/study.js'))
        self.assertIn('.bd-pages', self.ask('GET', '/js/ui/board.css'))
        self.assertIn('.sd-kinds', self.ask('GET', '/js/ui/study.css'))
        self.assertIn('Hieros Gamos', self.ask('GET', '/js/stone/union.js'))
        self.assertIn('extend(ctx, def)', self.ask('GET', '/js/world/places/thoth/index.js'))
        self.assertIn('stars-all.bin', self.ask('GET', '/js/world/places/thoth/stars.js'))
        upgraded = self.ask('GET', '/x/begin')
        self.assertEqual(upgraded['world']['realms'], saved_realms, 'keep the existing choice of realms')
        self.assertIn('thoth', upgraded['realms'])
        self.assertIn('buildApproach', self.ask('GET', '/js/world/places/palace/index.js'))
        self.assertIn('celina', upgraded['realms'])
        self.assertIn('musichall', upgraded['realms'])
        self.assertEqual(upgraded['ai']['base_url'], model.url)
        self.assertEqual(upgraded['ai']['session'], '')
        minds = self.ask('GET', '/js/stone/minds.json')['minds']
        self.assertEqual({m['id']: m['session'] for m in minds if m['id'] in ('angelx', 'hermes')},
                         {'angelx': '', 'hermes': 'hermes'})
        self.assertEqual(self.ask('GET', '/x/meta')['switches']['keys'], 'musichall' in saved_realms)
        self.assertIn('createPlay', self.ask('GET', '/js/world/places/musichall/play.js'))
        self.assertIn('registerProcessor', self.ask('GET', '/js/music/worklet.js'))
        draft = self.ask('POST', '/x/union', {'persona': 'tobren', 'pair': ['A bridge is a promise.', 'How does trust grow?']})
        self.assertTrue(draft['claim'])
        self.assertEqual(self.everything(), before, 'the draft did not change the world')
        note = {'name': 'example.txt', 'type': 'text/plain', 'data': 'YWJj'}
        reply = self.ask('POST', path + 'send', {'session_id': sid, 'text': 'After the upgrade', 'attachments': [note]})
        self.assertIn('event: context', reply)
        self.assertIn('"outcome": "completed"', reply)
        self.assertIn('Before the upgrade', json.dumps(model.seen[-1]['body']['messages']))
        self.assertIn('abc', model.seen[-1]['body']['messages'][-1]['content'])
        lines = ['math y = x^2']
        page = self.ask('POST', '/x/study', {'do': 'page.put', 'lines': lines})['page']
        self.ask('POST', '/x/updates/back')
        self.assertFalse(self.wait(lambda d: d['number'] == previous)['fetched'])
        self.assertEqual(json.loads((self.world / 'data' / 'study' / (page['id'] + '.json')).read_bytes())['lines'], lines)
        self.assertEqual((self.world / 'settings.toml').read_bytes(), before['settings.toml'])
        self.assertEqual(self.ask('GET', '/x/stones')['stones'][0]['claim'], 'A bridge is a promise.')
        history = self.ask('POST', path + 'history', {'session_id': sid})['messages']
        self.assertIn('example.txt', history[-2]['content'])
        self.assertNotIn('YWJj', history[-2]['content'])
        print(f'{previous} → {target} → {previous}, {offered["bytes"]:,} bytes fetched; backup, restart, union preview and chat checked.')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    suite = unittest.TestSuite([Upgrade('test_release')])
    raise SystemExit(not unittest.TextTestRunner().run(suite).wasSuccessful())
