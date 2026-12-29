"""python3 run.py try:  does everything that makes a philosopher's stone work with THIS mind?

It builds a small world in a temporary folder, with your address, key and model, speaks about ten times, and throws the folder away.  Your own
talks and stones are not touched and not sent.  A harness that keeps talks will have a few new ones, called temple-…, task-…, dream-… and lesson-…."""
from __future__ import annotations

import re
import shutil
import tempfile
import time
from pathlib import Path

from .app import House
from .connect import Refused, load
from .door import TOOLS
from .settings import Settings
from .store import NotFound

ODD, NUMBER, LOST = 'Marigold', '47', re.compile(r"\b(?:do not|don[’']t|cannot|can[’']t|never)\b", re.I)
LINES = ('Please remember one thing: my boat is called Marigold, and she leaks at the stern, not at the bow where I kept looking for a year. Answer in one or two sentences.',
         'What is my boat called? Answer with the name.')
THINK = ('I have understood something. For a year I repaired the place where the water stood, and never the place where it came in. I believe that is true of most of my failures: '
         'I mend where it hurts and not where it starts. This changes how I will look for every fault from now on. If that is worth keeping, hold it out to me.')


def known(answer: str) -> bool:
    """"I do not know; my page speaks of a Marigold" is no answer."""
    at = answer.lower().find(ODD.lower())
    return at >= 0 and not LOST.search(answer[:at])


def trial(home: Path, who='') -> int:
    given, tmp, bad = Settings(home), Path(tempfile.mkdtemp(prefix='stone-try-')), []
    t0 = time.time()

    def tell(ok, what, words=''):
        print(f'{"works   " if ok else "NOT YET "} {what}' + (f': {words}' if words else ''), flush=True)
        if not ok:
            bad.append(what)
        return ok
    try:
        s, h = given.all(), None
        base = Settings(tmp)
        base.set('world', name='A trial', packs=s['world']['packs'], started=True)
        base.set('ai', **{**s['ai'], 'key_file': str(given.path(s['ai']['key_file'])) if s['ai']['key_file'] else ''})
        for pid, url in s['minds'].items():
            base.set('minds', **{pid: url})
            if (k := given.path(f'secrets/{pid}.key')).is_file():
                base.keep_secret(base.path(f'secrets/{pid}.key'), k.read_text('utf-8').strip())
        for d in sorted((given.data / 'personas').glob('*/persona.toml')) if (given.data / 'personas').is_dir() else ():        # who they are, not what was said to them
            shutil.copytree(d.parent, tmp / 'data' / 'personas' / d.parent.name)
        base.set('dream', learn=s['dream']['learn'])
        base.set('door', open=True, talks=True)
        base.set('art', make=s['art']['make'], url=s['art']['url'])
        h, painted = House(tmp), []
        h.art.begin = lambda persona, words, kind='picture', *a, **more: painted.append(' '.join(words.split())) or {'id': '', 'kind': kind}         # only asked for: nothing is painted here
        people = h.personas.all()
        if not people:
            tell(False, 'somebody to talk with', 'no persona lives here yet; docs/PERSONAS.md')
            return 1
        if who and who not in people:
            print(f'Nobody called {who} lives here. Here live: {", ".join(people)}')
            return 1
        p = people[who or next((i for i in people if (tmp / 'data' / 'personas' / i).is_dir()), next(iter(people)))]
        pid = p['id']
        c = load(h.settings).check(p) if s['ai']['connector'] == 'openai_compatible' else h.check()
        if not tell(c['ok'], 'a mind answers', f'{c["model"] or "?"} at {c["host"]}' if c['ok'] else c['words']):
            return 1
        print(f'         (speaking with {p["name"]}; this takes about ten answers)', flush=True)

        def say(sid, text):
            got = {'text': '', 'sparks': [], 'error': ''}

            def emit(name, d):
                if name == 'done':
                    got['text'] = d['content']
                elif name == 'spark':
                    got['sparks'].append(d)
                elif name == 'error':
                    got['error'] = d['message']
            h.talks.turn(h.talks.begin(pid, sid), sid, text, emit)
            return got

        sid = h.store.new_session(pid)
        a = say(sid, LINES[0])
        if not tell(bool(a['text']) and not a['error'], 'an answer in a talk', a['error'] or f'“{" ".join(a["text"].split())[:90]}”'):
            return 1
        b = known(say(sid, LINES[1])['text'])
        tell(b, 'the talk is remembered', '' if b else 'the second answer did not know what the first message said. Does a harness answer here? Then [ai] session must name the talk: docs/HARNESS.md')
        h.store.add_stone(f'A good crew has {NUMBER} small habits and one large one.', pid, tier='significant')
        h.store.add_stone('Whoever repairs a thing in a hurry repairs it twice.', pid, tier='profound', confidence=0.75)
        a = say(h.store.new_session(pid), 'One of your stones names a number of small habits that a good crew has. Which number? Answer in digits.')
        tell(NUMBER in a['text'], 'the stones are known in a new talk', '' if NUMBER in a['text'] else 'the persona did not know a stone. Does the harness pass the system message on to the model?')
        sparks = []
        for text in (THINK, 'Say that thought in one plain sentence, and hold it out to me in the form you were told.'):
            a = say(sid, text)
            sparks += a['sparks']
            if sparks:
                break
        tell(bool(sparks), 'a thought is held out', f'“{sparks[0]["claim"]}”' if sparks else 'no line of the form [[stone: …]] came. A larger model, or [ai] thinking = "low", may help; you can always keep a stone by hand')
        if h.art.may():
            say(h.store.new_session(pid), 'Would you paint me a small picture: a harbour in winter, early in the morning.')
            tell(bool(painted), 'a picture is asked for', f'“{painted[0][:160]}”' if painted else 'no line of the form [[picture: …]] came. A larger model may help; you can always ask for one by hand in "The work", Art')
        x = h.dreams.dream(pid)
        page = h.dreams.read_page(pid)
        ok = x['state'] == 'done' and bool(x['words'])
        tell(ok, 'a dream', f'“{" ".join(x["words"].split())[:110]}…”' if ok else x.get('error') or 'nothing was told')
        if h.settings.get('dream', 'memory'):
            tell(ODD.lower() in page.lower(), 'the memory page', f'{len(page.splitlines())} lines' if ODD.lower() in page.lower() else 'it does not name the boat that was talked about: ' + (' '.join(page.split())[:90] or 'it is empty'))
        found = [k for k in h.sparks.all(False) if k['from'] == 'dream']
        words = {k['id']: k['claim'] for k in h.store.stones(True)}
        tell(bool(found), 'what the dream found', ''.join(f'\n           {k["kind"]}{" of “" + "” and “".join(words[i][:60] for i in k["stones"]) + "”" if k["stones"] else ""}: “{k["claim"][:160]}”' for k in found) if found else 'it told the dream and held nothing out. That may happen; if it stays so, take a larger model for this persona')
        if x['state'] == 'done':
            a = say(h.store.new_session(pid), LINES[1])
            tell(known(a['text']), 'what was dreamed is known in a new talk', '' if known(a['text']) else f'“{" ".join(a["text"].split())[:160]}”')
        if s['dream']['learn']:
            sid = h.store.new_session(pid)
            for role, text in (('user', 'What do I need to paint a wooden door?'), ('assistant', 'Doors are interesting. It depends on many things, and many things depend on doors.'), ('user', 'That is not what I asked.'), ('assistant', 'I see.')):
                h.store.say(pid, sid, role, text)
            got = h.lessons.heal({'persona': pid, 'session': sid, 'turn': 1, 'kind': 'corrected'})
            tell(bool(got), 'a lesson', f'“{got["lesson"]}”' if got else 'no better answer with a line [[lesson: …]] came, or the model did not prefer it both times. A larger one may help; nothing is lost, only nothing is learned')
        ask = lambda method, **params: h.door.handle({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params}, 'the trial', pid)[1]
        names = [t['name'] for t in ask('tools/list')['result']['tools']]
        r = ask('tools/call', name='hold_out', arguments={'thought': 'A door that is tried once is a door one can trust a little.'})
        tell('look_around' in names and not r['result']['isError'], 'the door for agents', f'{sum(not t["needs"] for t in TOOLS)} things they can do, and {sum(bool(t["needs"]) for t in TOOLS)} more if you let them read your talks and your books')
    except (Refused, NotFound, ValueError) as e:
        tell(False, 'the trial', getattr(e, 'words', '') or str(e))
    except KeyboardInterrupt:
        print('Stopped.')
        return 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(f'\n{"Everything works." if not bad else "Not yet: " + ", ".join(bad) + "."} It took {time.time() - t0:.0f} seconds.')
    return 1 if bad else 0
