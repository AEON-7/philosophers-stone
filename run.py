#!/usr/bin/env python3
"""Starts your world:           python3 run.py            then open the address it prints
Says what is still missing:  python3 run.py check
Looks for a model:           python3 run.py find         on this computer and in your home network;  find voice  and  find art  look for those
Tries every part once:       python3 run.py try          talks to your model a few times, in a world of its own that is thrown away
Lets your agent set it up:   python3 run.py prompt       prints what to say to the AI agent of your choice
The door for agents (MCP):   python3 run.py mcp          for a harness that starts a program; docs/HARNESS.md
Needs Python 3.11 or newer and nothing else."""
import argparse
import os
import sys
import threading
import time
from pathlib import Path

if sys.version_info < (3, 11):
    sys.exit('Python 3.11 or newer is needed; this is ' + sys.version.split()[0])

from server import backup, update  # noqa: E402
from server.app import House, serve  # noqa: E402
from server.settings import Settings  # noqa: E402


def check(home: Path) -> int:
    """For a person and for an agent: every fault in the files, and the next thing to do."""
    if backup.going(Settings(home).data):                 # to open it now would be to stand in the way
        print('This world is on the way back to a backup. Start it once with  python3 run.py ; it goes on by itself. Then check again.')
        return 1
    h = House(home)
    s, people = h.settings.all(), h.personas.all()
    bad = h.settings.faults() + h.personas.faults
    for b in bad:
        print('WRONG    ' + b)
    print(f'version  {update.number(update.ROOT)}' + (', fetched' if update.ROOT != update.base() else '') + f'; the world lies in {home}')
    print(f'world    {s["world"]["name"] or "(no name yet)"}, framework {s["world"]["framework"]}, realms: {", ".join(s["world"]["realms"]) or "none"}')
    for p in people.values():
        print(f'persona  {p["name"]} ({p["id"]}), {len(p["corpus"])} texts')
    c = h.check()
    print(f'model    {c["model"] or "?"} at {c["host"]}: answers' if c['ok'] else f'model    not yet: {c["words"]}')
    v = h.voice.check() if h.voice.on('speak') or h.voice.on('listen') else None
    for k, name in (('speak', 'speaking'), ('listen', 'listening')) if v else ():
        print(f'voice    {name}: ' + ('off' if not h.voice.on(k) else 'answers' if v['parts'][k]['ok'] else 'not yet: ' + v['parts'][k]['words']))
    if v and h.voice.on('speak') and (silent := [p['name'] for i, p in people.items() if not h.voice.has(i)]):
        print('voice    nobody gave a voice to ' + ', '.join(silent) + ' yet')
    if h.settings.get('art', 'make'):
        c2 = h.art.look()
        print('art      ' + (f'{c2["what"]} makes pictures' + (' and films' if h.art.may('film') else '') + (f'; a dream leaves a {h.art.after_dream()} behind' if h.art.after_dream() else '') if c2['ok'] else 'not yet: ' + (c2['words'] or 'an address is missing')))
    s = h.settings.all()
    print('stones   ' + ('they may hold a thought out to you in a talk' if s['stones']['hold_out'] else 'nobody holds a thought out; only you keep one by hand ([stones] hold_out = false)'))
    print('dreams   ' + (f'at night, after {s["dream"]["hour"]}:00' if s['dream']['at_night'] else 'not at night ([dream] at_night = false); you can let them dream in "The work"') + (', with a memory page' if s['dream']['memory'] else ', without a memory page'))
    on = [w for k, v, w in (('dream', 'learn', 'from answers that went wrong they learn at night'), ('dream', 'recall', 'they look up earlier talks'), ('library', 'tidy', 'what belongs together is linked at night')) if s[k][v]]
    print('learning ' + ('; '.join(on) or 'off ([dream] learn, recall; [library] tidy)'))
    h.library.writes = False                              # a world may be running beside this one: only that one writes
    b = h.library.vault()
    print('books    ' + (f'{b["notes"]} notes in {b["path"]}, ' + ('the memory graph of this world' if b['own'] else f'which is only read; {b["mine"]} in {b["graph"]}, the memory graph of this world') + f', and {b["kept"]} it has written there itself' if b['there'] else f'not yet: {b["path"]}. {b["words"]}'))
    if b['links'] or b['loose']:
        print(f'links    {b["links"]} lead from one note to another, {b["loose"]} to a note that is not written yet')
    seen, port = h.door.seen(), h.settings.inside and os.environ.get('STONE_PORT') or s['server']['port']
    print('door     ' + ('shut' if not s['door']['open'] else f'open for agents at http://127.0.0.1:{port}/mcp' + (', who may read your talks' if s['door']['talks'] else '') + (f'; here last: {next(iter(seen))}' if seen else '; nobody has come yet')))
    print(f'kept     {sum(len(h.store.talks(p)) for p in people)} talks, {len(h.store.stones())} stones, {len(h.sparks.all())} sparks that wait for you, {len(h.store.tasks())} tasks in {h.settings.data}')
    k = h.backups.state()
    print('backup   ' + ({'hour': 'every hour', 'day': 'every day', 'week': 'every week'}.get(k['every'], 'not by itself ([backup] every = "")') + f', into {k["where"]}' + (f'; {len(k["copies"])} there, the newest of {time.strftime("%Y-%m-%d %H:%M", time.localtime(k["copies"][0]["at"]))}' if k['copies'] else '; none yet')))
    if k['trouble'] and k['every']:
        print('WRONG    backup: ' + k['trouble'])
    todo = [w for w, open_ in (('name the world: [world] name', not s['world']['name']), ('connect a model: [ai] base_url and model', not c['ok']), ('make a persona: data/personas/<id>/persona.toml, or packs = ["starter"]', not people),
                               ('point to the folder of notes that is there, or to none for a new one: [library] folder', not b['there']), ('say that the first start is done: [world] started = true', not s['world']['started'])) if open_]
    print('\n'.join('to do    ' + t for t in todo) if todo else 'All is ready.')
    return 1 if bad else 0


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('do', nargs='?', choices=('run', 'check', 'find', 'try', 'mcp', 'prompt', 'realm'), default='run')
    a.add_argument('what', nargs='?', default='mind', help='find: mind, voice or art; realm: the folder of a realm')
    a.add_argument('link', nargs='?', default='', help='realm: its link on GitHub, for its line in the shared list')
    a.add_argument('--in', dest='place', default='', metavar='WHERE', help='find: only there: here, network, a computer, or a network such as 192.168.x.0/24')
    a.add_argument('--home', type=Path, default=update.home(), help='the folder with settings.toml, data and secrets (default: world)')
    a.add_argument('--port', type=int, help='another port than the one in settings.toml')
    a.add_argument('--as', dest='mine', default='', metavar='PERSONA', help='mcp and try: the id of a persona')
    a.add_argument('--name', default='', help='mcp: under which name your agent comes')
    a.add_argument('--world', default='', help='mcp: where the world runs, if it is not at the port of settings.toml')
    o = a.parse_intermixed_args()
    update.hand_over(o.do)                                # a newer version was fetched: it goes on from here
    if o.do == 'check':
        return check(o.home)
    if o.do == 'realm':
        from server.realms import tell
        return tell(o.what if Path(o.what).expanduser().is_dir() else str(o.home / o.what), o.link)
    if o.do == 'find':
        if o.what not in ('mind', 'voice', 'art'):
            a.error('find: mind, voice or art')
        from server.search import tell
        return tell(Settings(o.home), o.what, o.place)
    if o.do == 'prompt':
        from server.prompt import prompt
        print(prompt(Settings(o.home)))
        return 0
    if o.do == 'mcp':
        from server.door import stdio
        return stdio(o.world or f'http://127.0.0.1:{o.port or Settings(o.home).get("server", "port")}', o.mine, o.name)
    if o.do == 'try':
        from server.trial import trial
        return trial(o.home, o.mine)
    try:
        words = '\n'.join(w for w in (backup.finish(Settings(o.home)), update.arrive(Settings(o.home))) if w)
    except (ValueError, OSError) as e:
        print(e)
        return 1
    try:
        s = serve(o.home, o.port)
    except ValueError as e:
        print(e)
        return 1
    except OSError as e:
        print(f'The port is taken or closed ({e}). Choose another one and write it into settings.toml, [server] port, for example 24781. Only for this time: python3 run.py --port 24781')
        return 1
    print(f'Your world stands at http://127.0.0.1:{s.server_address[1]}/   (stop it with Ctrl+C)', flush=True)
    if words:
        print(words, flush=True)
    went = []
    s.house.updates.stop = lambda: (went.append(1), s.shutdown())
    threading.Thread(target=update.stands, args=(s.server_address[1],), daemon=True).start()
    try:
        s.serve_forever()
    except KeyboardInterrupt:
        print('\nThe world sleeps. Everything is kept.')
    if went:
        print('Another version goes on from here.' if s.house.updates.doing else 'The world begins again.', flush=True)
        s.server_close()
        update.again()
    return 0


if __name__ == '__main__':
    sys.exit(main())
