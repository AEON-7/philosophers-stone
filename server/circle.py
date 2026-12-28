"""A talk of several: the person and up to eight personas, or the personas among themselves while the person listens (docs/CIRCLE.md).

    GET  /x/circle                      who can join, the names of the places, and the talks that rest
    POST /x/circle/new                  {"with": [ids], "place", "from": {"who", "session_id"}}: `from` is the talk between two that it grows out of
    GET  /x/circle/<id>                 the record as the page shows it
    POST /x/circle/<id>/invite          {"who", "from"?}         /leave {"who"}         /close {"forget"?, "heard"?}
    POST /x/circle/<id>/say             {"text", "to"?: [ids], "notes"?, "heard"?} -> a stream: whoever answers, one after the other
    POST /x/circle/<id>/go              {"mode": "talk"|"work"|"page", "task"?, "notes"?, "heard"?} -> a stream: a number of turns (`turns_of`), or the write-up alone
    POST /x/circle/<id>/stop            {"heard"?}      everybody stops
    POST /x/circle/<id>/heard           {"n"}           the voice (or the reading) has come to the end of line n: the one after the next may begin to think

Events of a stream: next {n, who, why, left}, word {n, text}, tool {n, name, state}, end {n, who, how, to, odd, text}, busy {secs}, wait_for_you {who}, ask {n, who, tool},
page {n, who, at, text}, close {why, left}.

One after the other: at any moment one persona thinks and nobody else, so one small model at home that answers one request at a time is enough.  Who speaks next is said by
circle_rules.py, what each is told by circle_sheet.py.  What was said is kept in data/circles/<id>.json, forty of them.  The page sends ids, numbers, the person's words and its
notes of where everybody stands; it cannot say what a persona said: that comes from the record."""
from __future__ import annotations

import json
import queue
import re
import secrets
import threading
import time

from . import circle_rules as rules
from . import circle_sheet as told
from .circle_rules import PERSON
from .connect import Refused, load
from .graph import day
from .sparks import Marks
from .store import SESSION, NotFound, put

CID = re.compile(r'ci-[0-9]{10}-[0-9a-f]{8}\Z')
PLACE = re.compile(r'[a-z0-9][a-z0-9:/-]{0,59}\Z')
MOST_WITH, MOST_KEPT, MOST_LINES = 8, 40, 400
TURNS = {'talk': 8, 'work': 12}                           # spent, and never renewed by anybody but the person: for up to four of them; with more, everybody can come to speak twice
LETTERS = {'talk': 900, 'work': 1500, 'say': 900}         # after so many the turn ends with the sentence, unless the person asked for it
FREE = ('he_asked', 'goes_on', 'instead', 'grave')        # answers to the person's own words: as in a talk of two
SLOW_S, BEAT_S = 240, 2.0
END = re.compile(r'[.!?…]["”’)]*(?=\s|\Z)')
TITLES = {'the', 'a', 'dr', 'professor', 'prof', 'mr', 'mrs', 'ms', 'sir', 'saint', 'st', 'old', 'king', 'queen', 'master', 'mother', 'father', 'brother', 'sister', 'uncle', 'aunt', 'captain'}


class No(Exception):
    """`why`: nobody, empty, too_long, bad_mode, not_reached, ending, alone, nothing, full, last."""

    def __init__(self, code: int, why: str, words: str):
        super().__init__(words)
        self.code, self.why, self.words = code, why, words


def turns_of(mode: str, n: int) -> int:
    return max(TURNS[mode], 2 * n + (2 if mode == 'work' else 0))


def about(p: dict) -> dict:
    """How one of them is introduced to the others and may be called: out of persona.toml."""
    name = told.line(p['name'], 60)
    words = name.split()
    first = next((w for w in words if w.lower().strip('.') not in TITLES), name)
    says = [told.line(p.get(k), 160).rstrip('.') for k in ('title', 'epithet') if p.get(k)]
    return {'name': name, 'short': told.line(p.get('short'), 40) or first, 'called': [c for x in p.get('called') or () if (c := told.line(x, 40))][:6], 'who': '. '.join(says) + '.' if says else ''}


class Stop:
    """`stopped()` for a connector; `stopped.on(fn)`: what hangs up, called at the moment of the stop."""

    def __init__(self):
        self.set, self.ways, self.lock = False, [], threading.Lock()

    def __call__(self):
        return self.set

    def on(self, fn):
        with self.lock:
            if not self.set:
                return self.ways.append(fn)
        self._do(fn)

    @staticmethod
    def _do(fn):
        try:
            fn()
        except Exception:                                 # it has hung up by itself
            pass

    def now(self):
        with self.lock:
            self.set, ways, self.ways = True, self.ways, []
        for fn in ways:
            self._do(fn)


class Turn:
    """One answer, fetched by a thread of its own: so that a stop is heard at once, also while the model has not said a word yet."""

    def __init__(self, connector, p, session, messages):
        self.over, self.box = Stop(), queue.Queue()

        def fetch():
            try:
                for item in connector.send(p, session, messages, self.over):
                    self.box.put(item)
                    if self.over():
                        break
                self.box.put(('end', None))
            except Refused as e:
                self.box.put(('refused', e))
            except Exception as e:                        # a connector of somebody's own may fail in any way
                print(f'connector: {type(e).__name__}: {e}', flush=True)
                self.box.put(('refused', Refused('bad answer', f'The connector failed ({type(e).__name__}).')))
        threading.Thread(target=fetch, daemon=True).start()

    def cut(self):
        self.over.now()
        self.box.put(('cut', None))

    def __iter__(self):
        while not self.over():
            try:
                kind, what = self.box.get(timeout=BEAT_S)
            except queue.Empty:
                yield 'beat', None
                continue
            if kind == 'refused':
                raise what
            if kind in ('end', 'cut'):
                return
            yield kind, what


class Run:
    """One stream: the person has said something, or they talk among themselves."""

    def __init__(self, cid):
        self.cid, self.stopping, self.heard, self.turn = cid, False, -1, None
        self.cond, self.over = threading.Condition(), threading.Event()

    def halt(self):
        with self.cond:
            self.stopping, turn = True, self.turn
            self.cond.notify_all()
        if turn:
            turn.cut()

    def begins(self, turn):
        with self.cond:
            self.turn, late = turn, self.stopping
        if late and turn:
            turn.cut()

    def hears(self, n):
        with self.cond:
            self.heard = max(self.heard, n)
            self.cond.notify_all()


class Circles:
    def __init__(self, house):
        self.house, self.settings, self.personas, self.talks = house, house.settings, house.personas, house.talks
        self._lock, self._run, self._docs, self._alone, self._going, self._seen = threading.RLock(), None, {}, {}, threading.Lock(), {}

    # ---- who can be there
    def can(self) -> dict:
        return {pid: about(p) for pid, p in self.personas.all().items()}

    def near(self, ids, wait=0.8) -> set:
        """Whose mind answers?  Most share one; those with a mind of their own are asked side by side, and again after twenty seconds."""
        minds, ids = self.settings.all()['minds'], list(ids)
        own = [p for p in ids if str(minds.get(p) or '').strip()]
        now = time.time()

        def look(pid):
            try:
                ok = bool(load(self.settings).check(self.personas.get(pid))['ok'])
            except TypeError:                             # a connector that knows one mind only
                ok = bool(self.house.check()['ok'])
            except Exception:
                ok = False
            self._seen[pid] = time.time(), ok
        ask = [threading.Thread(target=look, args=(p,), daemon=True) for p in own if now - self._seen.get(p, (0, 0))[0] > 20]
        for t in ask:
            t.start()
        for t in ask:
            t.join(wait)
        all_ = bool(self.house.check()['ok']) if len(own) < len(ids) else False
        return {p for p in ids if (self._seen.get(p, (0, False))[1] if p in own else all_)}

    # ---- the record
    @property
    def dir(self):
        return self.settings.data / 'circles'

    def _read(self, cid):
        """The record.  Only what this file wrote is read back."""
        with self._lock:
            if cid in self._docs:
                return self._docs[cid]
            try:
                if not CID.match(cid or ''):
                    raise ValueError
                doc = json.loads((self.dir / f'{cid}.json').read_text('utf-8'))
                if doc['id'] != cid or not doc['here'] or not all(p in doc['about'] for p in doc['here']) or not all(isinstance(ln['text'], str) and isinstance(ln['n'], int) for ln in doc['lines']):
                    raise ValueError
            except (OSError, ValueError, KeyError, TypeError):
                raise NotFound('there is no such talk') from None
            self._docs[cid] = doc
            return doc

    def _save(self, doc):
        with self._lock:
            doc['at'] = int(time.time())
            self._docs[doc['id']] = doc
            try:
                put(self.dir / f'{doc["id"]}.json', doc)
            except OSError as e:
                print(f'a talk of several could not be written ({type(e).__name__})', flush=True)

    def _ids(self):
        """The talks that rest, newest first; whatever is beyond forty goes."""
        try:
            files = sorted((f for f in self.dir.iterdir() if CID.match(f.stem) and f.suffix == '.json'), key=lambda f: f.stat().st_mtime, reverse=True)
        except OSError:
            return []
        for f in files[MOST_KEPT:]:
            f.unlink(missing_ok=True)
            self._docs.pop(f.stem, None)
            self.house.library.graph.old.add('gathering/' + f.stem)       # its note stays in the vault
        return [f.stem for f in files[:MOST_KEPT]]

    def _rest(self):
        for cid in self._ids():
            try:
                yield self._read(cid)
            except NotFound:
                continue

    def show(self, doc):
        """What the page gets."""
        with self._lock:
            who = {p: {k: a[k] for k in ('name', 'short', 'called')} for p, a in doc['about'].items()}
            return {'ok': True, 'id': doc['id'], 'made': doc['made'], 'at': doc['at'], 'place': doc['place'], 'here': list(doc['here']), 'people': who, 'mode': doc['mode'], 'left': doc['left'],
                    'turns': {m: turns_of(m, len(doc['here'])) for m in TURNS}, 'topic': doc['topic'], 'alone': rules.stays(doc['here'], doc['lines']),
                    'lines': [{k: ln[k] for k in ('n', 'who', 'at', 'text', 'how', 'to', 'why', 'odd', 'broke', 'grave', 'noted') if k in ln} for ln in doc['lines']], 'pages': list(doc['pages'])}

    @staticmethod
    def _first(doc):
        return next((ln['text'] for ln in doc['lines'] if ln['who'] == PERSON and ln['text']), '')

    # ---- as books of the Grand Library (server/library.py)
    def kept(self):
        for doc in self._rest():
            if any(ln.get('how') in rules.HEARD for ln in doc['lines']):
                yield {'id': doc['id'], 'at': doc['at'], 'next': doc['next'], 'title': told.line(self._first(doc), 80) or 'With ' + ', '.join(a['short'] for a in doc['about'].values()), 'made': doc['made'], 'with': [(p, a['name']) for p, a in doc['about'].items()]}

    def as_text(self, cid):
        doc = self._read(cid)
        name = lambda p: 'You' if p == PERSON else doc['about'][p]['name']                         # noqa: E731
        rows = ['*' + day(doc['made']) + ', with ' + ', '.join(a['name'] for a in doc['about'].values()) + '*']
        rows += [f'**{name(ln["who"])}**\n\n{ln["text"] if ln["who"] == PERSON else told.for_others(ln["text"], page=True)}' for ln in doc['lines'] if ln['text'] and (ln['who'] == PERSON or ln.get('how') in rules.HEARD) and ln.get('why') != 'write']
        rows += [f'## Written up by {p["who"]}\n\n{p["text"]}' for p in doc['pages']]
        return '\n\n'.join(rows)

    # ---- the calls
    def all(self):
        who = self.can()
        near = self.near(who)
        return {'people': [{'id': p, 'name': a['name'], 'short': a['short'], 'called': a['called'], 'near': p in near} for p, a in who.items()], 'names': told.names(), 'most': MOST_WITH,
                'resting': [{'id': d['id'], 'at': d['at'], 'place': d['place'], 'who': [d['about'][p]['short'] for p in d['here']], 'title': told.line(self._first(d), 80), 'left': d['left'], 'lines': len(d['lines'])} for d in self._rest()]}

    def get(self, cid):
        return self.show(self._read(cid))

    def new(self, body):
        ids, can = body.get('with'), self.can()
        ids = list(dict.fromkeys(ids)) if isinstance(ids, list) and all(isinstance(p, str) for p in ids) else []
        if not 1 <= len(ids) <= MOST_WITH or not all(p in can for p in ids):
            raise No(400, 'nobody', 'nobody of that name can come')
        self._halt()
        self._answers(ids, can)
        now = int(time.time())
        doc = {'id': f'ci-{now:010d}-{secrets.token_hex(4)}', 'made': now, 'at': now, 'place': body['place'] if isinstance(body.get('place'), str) and PLACE.match(body['place']) else '',
               'here': ids, 'about': {p: can[p] for p in ids}, 'came': {}, 'lines': [], 'next': 1, 'from_n': 1, 'mode': 'say', 'left': 0, 'topic': '', 'pages': []}
        self._remember(doc, body.get('from'))
        self._save(doc)
        self._ids()
        return self.show(doc)

    def _answers(self, ids, can):
        near = self.near(ids, 3.0)
        for p in ids:
            if p not in near:
                raise No(503, 'not_reached', f'{can[p]["name"]} cannot be reached now')

    def _remember(self, doc, frm):
        """The last lines the two said alone.  Kept in memory and nowhere else, for this one's sheet and nobody else's."""
        frm = frm if isinstance(frm, dict) else {}
        who, sid = frm.get('who'), frm.get('session_id')
        if who in doc['here'] and isinstance(sid, str) and SESSION.match(sid):
            try:
                rows = [(PERSON if m['role'] == 'user' else who, m['content']) for m in self.talks.history(who, sid)[-6:]]
            except (NotFound, Refused, KeyError, OSError):
                return
            if rows:
                self._alone.setdefault(doc['id'], {})[who] = rows

    def invite(self, cid, body):
        doc, p, can = self._read(cid), body.get('who'), self.can()
        if not isinstance(p, str) or p not in can:
            raise No(400, 'nobody', 'nobody of that name can come')
        if p not in doc['here']:
            if len(doc['here']) >= MOST_WITH:
                raise No(409, 'full', 'eight at most: send somebody home first')
            self._answers([p], can)
            with self._lock:
                doc['about'][p] = can[p]
                doc['here'].append(p)
                doc['came'][p] = doc['next']
            self._remember(doc, body.get('from'))
            self._save(doc)
        return self.show(doc)

    def leave(self, cid, body):
        doc, p = self._read(cid), body.get('who')
        if p not in doc['here']:
            raise No(400, 'nobody', 'nobody of that name is here')
        if len(doc['here']) == 1:
            raise No(409, 'last', 'the last one stays until the talk is over')
        with self._lock:
            doc['here'].remove(p)
        self._save(doc)
        return self.show(doc)

    def close(self, cid, body):
        doc = self._read(cid)
        self._halt(cid)
        self._settle(doc, body.get('heard'))
        self._alone.pop(cid, None)
        if body.get('forget') is True:
            with self._lock:
                self._docs.pop(cid, None)
                (self.dir / f'{cid}.json').unlink(missing_ok=True)
            return {'ok': True, 'forgotten': True}
        self._save(doc)
        return self.show(doc)

    def stop(self, cid, body):
        doc = self._read(cid)
        self._halt(cid)
        self._settle(doc, body.get('heard'))
        self._save(doc)
        return self.show(doc)

    def heard(self, cid, body):
        run, n = self._run, body.get('n')
        if run and run.cid == cid and type(n) is int:
            run.hears(n)
        return {'ok': True}

    def _halt(self, cid=None):
        """Whoever is speaking stops now.  One talk of several at a time in the whole house."""
        run = self._run
        if run and (cid is None or run.cid == cid):
            run.halt()
            if not run.over.wait(6.0):
                raise No(409, 'ending', 'they are just coming to an end: a moment, please')

    def _settle(self, doc, heard):
        """What the person heard of it, when they broke in: later lines nobody has heard, and of the one they broke into only its beginning.  `heard`: {'n', 'letters'} from the page's voice."""
        if not isinstance(heard, dict) or type(heard.get('n')) is not int:
            return
        letters = heard.get('letters') if type(heard.get('letters')) is int and heard['letters'] >= 0 else None
        with self._lock:
            for ln in doc['lines']:
                if ln['who'] == PERSON or ln['n'] < doc['from_n'] or ln.get('how') not in rules.HEARD or ln['n'] < heard['n']:
                    continue
                if ln['n'] > heard['n'] or letters == 0:
                    ln['how'] = 'unheard'
                elif letters is not None:
                    text = told.for_others(ln['text'])
                    if letters < len(text) - 2:
                        end = END.search(text, max(0, letters - 3))                  # the page counts a little differently: to the end of that sentence
                        ln.update(text=text[:end.end()] if end else text, how='cut', broke=True, to=None)

    # ---- the streams
    def _said(self, doc, text, tapped=None, **more):
        """The person's words, into the record: to whom they go is found out here."""
        people = {p: doc['about'][p] for p in doc['here']}
        m = rules.meant(text, {p: rules.forms(a['name'], a['short'], a['called']) for p, a in people.items()}, doc['lines'])
        to = [p for p in tapped if p in people] if isinstance(tapped, list) and any(isinstance(p, str) and p in people for p in tapped) else m['to']
        ln = {'n': doc['next'], 'who': PERSON, 'at': int(time.time()), 'text': text, 'to': list(dict.fromkeys(to)), 'all': len(to) > 1 and (m['all'] or len(to) == len(people)), 'named': [p for p in m['named'] if p not in to], **more}
        if rules.grave(text):
            ln['grave'] = True
        self._add(doc, ln)

    def _add(self, doc, ln):
        with self._lock:
            doc['lines'].append(ln)
            doc['next'] = ln['n'] + 1
            del doc['lines'][:-MOST_LINES]
        self._save(doc)

    @staticmethod
    def _words(body, key, must):
        text = body.get(key)
        if text is None and not must:
            return ''
        if not isinstance(text, str) or (must and not text.strip()):
            raise No(400, 'empty', 'say something first')
        if len(text) > rules.LONG:
            raise No(413, 'too_long', f'that is too long: {rules.LONG} letters at most')
        return text.strip()

    def say(self, cid, body):
        """-> play(emit, beat), once the person has the word; what is wrong with the call is raised before."""
        doc, text = self._read(cid), self._words(body, 'text', True)
        return self._floor(doc, body, lambda: self._said(doc, text, body.get('to')), 'say')

    def go(self, cid, body):
        doc, mode, task = self._read(cid), body.get('mode'), self._words(body, 'task', False)
        if mode not in ('talk', 'work', 'page'):
            raise No(400, 'bad_mode', 'talk, work or page')
        if task and rules.grave(task):                    # that is no task
            return self._floor(doc, body, lambda: self._said(doc, task), 'say')
        if len(doc['here']) < 2 and mode != 'page':
            raise No(409, 'alone', 'one alone has nobody to talk with: invite somebody first')
        if mode == 'page' and not any(ln.get('how') in rules.HEARD for ln in doc['lines']):
            raise No(409, 'nothing', 'nothing was said yet')

        def begin():
            going = not task and doc['left'] > 0 and doc['mode'] == mode
            if task:
                self._said(doc, task, go=True)
            elif rules.stays(doc['here'], doc['lines']):      # the person lets them go on after a grave word: only they can
                self._add(doc, {'n': doc['next'], 'who': PERSON, 'at': int(time.time()), 'text': '', 'to': [], 'named': [], 'go': True})
            if mode == 'page':
                return True
            if not going:
                doc['left'], doc['mode'] = turns_of(mode, len(doc['here'])), mode
                last = next((ln['text'] for ln in reversed(doc['lines']) if ln['who'] == PERSON and ln['text']), '')
                doc['topic'] = told.line(task or last or doc['topic'], told.TOPIC)
            return not task
        return self._floor(doc, body, begin, mode)

    def _floor(self, doc, body, begin, mode):
        """The person has the word: whoever is speaking stops; then what they asked for begins."""
        with self._going:                                 # (two windows at once: one after the other)
            self._halt()
            self._settle(doc, body.get('heard'))
            again = begin() is True
            with self._lock:
                doc['from_n'] = doc['next']
                run = self._run = Run(doc['id'])
        notes = body.get('notes') if isinstance(body.get('notes'), dict) else {}

        def play(emit, beat):
            slot = 'circle-' + doc['id']
            try:
                self.talks.now.add(slot)                  # (nobody dreams meanwhile)
                self.house.spoke = time.time()
                why = self._stream(emit, beat, run, doc, mode, notes, again)
                emit('close', {'why': why, 'left': doc['left']})
            except OSError:                               # nobody listens any more
                pass
            finally:
                self.talks.now.discard(slot)
                run.halt()
                self._save(doc)
                with self._lock:
                    if self._run is run:
                        self._run = None
                run.over.set()
        return play

    def _next(self, doc, mode, again):
        forms = {p: rules.forms(a['name'], a['short'], a['called']) for p in doc['here'] for a in (doc['about'][p],)}
        lines = [ln for ln in doc['lines'] if ln['who'] == PERSON or ln['who'] in forms or ln.get('how') in rules.HEARD]
        if mode == 'say':
            return rules.after_words(forms, lines)
        return rules.among(forms, lines, 1 if mode == 'page' else doc['left'], work=mode != 'talk', again=again)

    def _stream(self, emit, beat, run, doc, mode, notes, again):
        """One turn after the other, until the rules, the person or a tool end it.  Returns why it ended."""
        aloud, first = [], doc['next']
        while True:
            who, why = self._next(doc, mode, again)
            again = False
            if who is None:
                mine = [ln for ln in doc['lines'] if ln['n'] >= first and ln['who'] != PERSON]
                if why == 'wait':
                    emit('wait_for_you', {'who': next((ln['who'] for ln in reversed(doc['lines']) if ln.get('how') in rules.HEARD), None)})
                return 'not_reached' if why in ('end', 'quiet') and mine and not any(ln['how'] in (*rules.HEARD, 'passed', 'silent') for ln in mine) else why
            if len(aloud) > 1 and not self._until_heard(beat, run, aloud[-2]):
                return 'stopped' if run.stopping else 'slow'
            if run.stopping:
                return 'stopped'
            ln, end = self._turn(emit, beat, run, doc, mode, who, why, notes)
            if ln['how'] in rules.HEARD:
                aloud.append(ln['n'])
            if mode in TURNS and ln['how'] != 'not_reached':
                doc['left'] = max(0, doc['left'] - 1)
            if why == 'write' and ln['how'] == 'spoke':
                page = {'n': ln['n'], 'who': doc['about'][who]['short'], 'at': ln['at'], 'text': told.for_others(ln['text'], page=True)}
                doc['pages'] = [*doc['pages'], page][-12:]
                doc['left'] = 0 if mode == 'work' else doc['left']
                self._save(doc)
                emit('page', page)
                end = end or 'spent'
            if end:
                return end

    def _until_heard(self, beat, run, n):
        """One voice speaks, one may think, and no more: the next waits until the voice has come to the end of line n."""
        t0 = time.monotonic()
        while time.monotonic() - t0 < SLOW_S:
            with run.cond:
                run.cond.wait_for(lambda: run.stopping or run.heard >= n, BEAT_S)
                if run.stopping or run.heard >= n:
                    return not run.stopping
            beat()
        return False

    def _told(self, doc, mode, who, why, notes):
        """(the sheet `who` is given, the whole messages for the connector)."""
        lines, all_, connector = doc['lines'], doc['about'], load(self.settings)
        note = {p: n for p, n in notes.items() if p in doc['here'] and isinstance(n, dict)}
        people = {p: {**all_[p], 'body': bool(isinstance(note.get(p, {}).get('me'), dict) and note[p]['me'].get('body') is True)} for p in doc['here']}
        last = next((ln for ln in reversed(lines) if ln['who'] == PERSON and ln['text']), None)
        now = [ln for ln in lines if last and ln['n'] > last['n'] and ln['who'] != PERSON]
        spoke = [ln for ln in lines if ln.get('how') in rules.HEARD]
        name = lambda p: all_[p]['short'] if p in all_ else ''                                    # noqa: E731
        they = [x for x in now if x.get('how') in rules.HEARD] if why == 'he_asked' else now if why == 'instead' else spoke[-2 * len(doc['here']):] if why == 'third' and len(doc['here']) > 3 else spoke[-2:] if why == 'third' else ()
        mine, had = [ln for ln in lines if ln['who'] == who], {ln['who'] for ln in now}
        alone = self._alone.get(doc['id'], {}).get(who, ()) if sum(ln.get('how') in rules.HEARD for ln in mine) < 2 else ()
        since = doc['came'].get(who)
        if connector.remembers:
            text, cut = told.message(who, lines, all_)
            rows = [{'role': 'user', 'content': text}]
        else:
            rows, cut = told.whole(who, lines, all_, max(4000, self.settings.get('ai', 'memory_chars')) // 2)
        sheet = told.compose(who, people, why, mode='work' if mode == 'page' else mode, topic=doc['topic'], left=1 if mode == 'page' else doc['left'] if mode in TURNS else None, last=name(spoke[-1]['who']) if spoke else '',
                             before=list(dict.fromkeys(name(ln['who']) for ln in they)), all_=bool(last and last.get('all')), pages=[(p['who'], p['text']) for p in doc['pages']], alone=alone, came=bool(since and not any(ln['n'] >= since for ln in mine)),
                             unheard=bool(mine and mine[-1].get('how') == 'unheard'), cut=cut, still=[name(p) for p in doc['here'] if p != who and p not in had] if mode == 'say' and len(doc['here']) > 2 else [], note=note.get(who))
        p = self.personas.get(who)
        if not p:
            raise Refused('unreachable', 'This persona does not live here any more.')
        question = ' '.join(x for x in (doc['topic'] if mode != 'say' else '', last['text'] if last else '', told.for_others(spoke[-1]['text']) if spoke else '') if x)
        system = self.talks.system(p, question, hold=False)
        return connector, p, sheet, [{'role': 'system', 'content': system + '\n\n' + sheet}, *rows]

    def _open(self, emit, run, doc, who, asked):
        """The persona's own turn.  When the model is busy with something else, a moment's patience, and the page is told."""
        connector, p, _, messages = asked
        for i in range(5):
            turn = Turn(connector, p, f'circle-{who}-{doc["id"][3:]}', messages)
            run.begins(turn)
            it = iter(turn)
            try:
                return turn, next(it, None), it
            except Refused as e:
                if e.why != 'busy' or i == 4 or run.stopping:
                    raise
                secs = min(e.retry_after or 3, 5)
                emit('busy', {'secs': secs})
                with run.cond:
                    run.cond.wait_for(lambda: run.stopping, secs)
        return None

    def _turn(self, emit, beat, run, doc, mode, who, why, notes):
        """One turn of one of them.  Returns its line in the record, and why everything ends with it, or None."""
        free, write, n = mode == 'say' and why in FREE, why == 'write', doc['next']
        ln = {'n': n, 'who': who, 'at': int(time.time()), 'text': '', 'how': 'failed', 'to': None, 'why': why}
        emit('next', {'n': n, 'who': who, 'why': why, 'left': doc['left'] if mode in TURNS else None})
        end = turn = tool = reply = None
        marks = Marks()

        def word(text):
            if text:
                emit('word', {'n': n, 'text': text})
        try:
            asked = self._told(doc, mode, who, why, notes)
            reply = told.Reply(who, {p: doc['about'][p] for p in doc['here']}, asked[2], None if free else 4000 if write else LETTERS[mode if mode != 'page' else 'work'], page=write)
            turn, first, rest = self._open(emit, run, doc, who, asked)
            whole, items = False, [first] if first else []
            while not run.stopping:
                kind, what = items.pop() if items else next(rest, ('end', None))
                if kind == 'end':
                    whole = not run.stopping
                    break
                if kind == 'beat':
                    beat()
                elif kind == 'text':
                    word(reply.push(marks.feed(str(what))))
                elif kind == 'tool' and isinstance(what, dict):
                    tool = str(what.get('name', 'a tool'))[:80]
                    is_ = 'look' if tool == 'thinking' else told.tool_kind(tool)
                    if is_ == 'note':
                        ln['noted'] = True
                    elif is_ == 'does' and not free:
                        end = 'tool'
                        break
                    emit('tool', {'n': n, 'name': tool, 'state': str(what.get('state', 'started')), **({'note': True} if is_ == 'note' else {})})
                if reply.stop:
                    break
            if whole:
                word(reply.push(marks.feed('', True)))
                word(reply.end())
            ln['text'] = reply.said.rstrip()
            if run.stopping or end:                       # to the end of the last whole sentence
                cut = [m.end() for m in END.finditer(ln['text'])]
                ln['text'] = ln['text'][:cut[-1]] if cut else ln['text']
                ln['how'] = ('cut' if run.stopping else 'spoke') if ln['text'].strip() else 'stopped'
            else:
                ln['how'] = 'spoke' if ln['text'].strip() else 'passed' if reply.passed else 'silent'
            ln['to'] = reply.to if ln['how'] == 'spoke' and not write else None
            if reply.odd:
                ln['odd'] = reply.odd
            if reply.odd == 'him':                        # words in the person's name: they went to nobody, and all of them stop until the person says go on
                end = 'odd'
            if ln['how'] == 'spoke' and marks.found and self.settings.get('stones', 'hold_out'):
                self.house.sparks.take(marks.found, who, source='talk')
        except Refused as e:
            said = reply.said.rstrip() if reply else ''
            ln.update(text=said, how='cut' if said else 'stopped' if run.stopping else 'failed' if e.why in ('bad answer', 'cut short', 'too long') else 'busy' if e.why == 'busy' else 'not_reached')
            if ln['how'] == 'busy':
                ln['how'], end = 'failed', 'busy'
            ln['say'] = e.words
        except OSError:
            said = reply.said.rstrip() if reply else ''
            ln.update(text=said, how='cut' if said else 'stopped')
            raise
        finally:
            run.begins(None)
            if turn:
                turn.over.now()
            self._add(doc, {k: v for k, v in ln.items() if k != 'say'})
            self.house.spoke = time.time()
        emit('end', {k: ln[k] for k in ('n', 'who', 'how', 'to', 'odd', 'noted', 'text', 'say') if ln.get(k) is not None})
        if end == 'tool':
            emit('ask', {'n': n, 'who': who, 'tool': tool})
        return ln, end or ('stopped' if run.stopping else None)
