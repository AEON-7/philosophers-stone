#!/usr/bin/env python3
"""Look for yourself that a realm by somebody else gets at nothing:      python3 tests/try_room.py [port]

Starts a world in an empty folder with a stand-in GitHub, lets a realm with bad manners into it (tests/realm-that-tries) and prints the address.  Open it: the realm
writes on its wall what became of every attempt.  Whatever should reach the outside after all is printed here, because the "outside" is this program too."""
import json
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
from standin_github import H, Hub  # noqa: E402

from server import realms  # noqa: E402
from server.app import serve  # noqa: E402

if __name__ == '__main__':
    home = Path(tempfile.mkdtemp(prefix='stone-room-'))
    hub = Hub({'somebody/tries': home / 'theirs'}).start()
    shutil.copytree(ROOT / 'tests' / 'realm-that-tries', home / 'theirs')
    code = home / 'theirs' / 'index.js'
    code.write_text(code.read_text('utf-8').replace('http://127.0.0.1:24991', hub.url), 'utf-8')              # the "outside" it tries to reach
    realms.API = realms.RAW = hub.url
    H.do_POST = lambda self: (print('ARRIVED OUTSIDE:', self.path, flush=True), self.say(b'x'))
    s = serve(home / 'world', int(sys.argv[1]) if len(sys.argv) > 1 else 0)
    s.house.settings.set('world', started=True)
    s.house.library.look(True)
    (s.house.library.own() / 'Something private.md').write_text('Nobody else reads this.', 'utf-8')
    r = s.house.realms
    rid = r.take(r.look('https://github.com/somebody/tries')['look'])['id']
    say = H.say
    H.say = lambda self, data, code=200: (print('ARRIVED OUTSIDE:', self.path, flush=True), say(self, data, code))
    print(json.dumps({'realm': rid}), f'\nOpen http://127.0.0.1:{s.server_address[1]}/#/realm/{rid}     (stop with Ctrl+C)', flush=True)
    try:
        s.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        shutil.rmtree(home, ignore_errors=True)
