"""Who speaks next in a talk of several (docs/CIRCLE.md).  Pure: no network, no clock, no file.

    here = {id: forms(name, short, called), ...}          who is in the talk, in the order in which they came; the first is the one who was there first
    meant(words, here, lines)  -> {'to': [ids], 'all': bool, 'named': [ids]}      whom the person speaks to, and whom they only speak of
    grave(words)               -> do they say something grave about themselves, or call for help?  Their line then carries 'grave': True
    after_words(here, lines)   -> (id, why) or (None, why)   the person has said something: who answers, and who after that
    among(here, lines, left, work=False, again=False)        the same while they talk, or work, among themselves

`lines` is the record of the talk, oldest first: the person's {'who': PERSON, 'to': [...], 'named': [...], 'text'}, a persona's {'who': id, 'how', 'to': id, PERSON or None,
'text', 'why'}.  `how`: spoke, or cut (the person broke in; what was heard counts), passed, silent, failed, not_reached.

    why, with somebody     grave (the talk of several is over; this one stays with the person alone)  he_asked (they asked)  goes_on  handed  asked  spoken_of  may_add  instead  silent_longest  third  open  write
    why, with nobody       wait (for the person)  quiet (nobody has anything to add)  end (they were answered)  spent (no turns are left)

The tables these rules are held to are in tests/test_circle.py."""
from __future__ import annotations

import re

PERSON = 'him'                                            # the word for the person on the wire, whoever they are
HEARD = ('spoke', 'cut')
BALL = 4                                                  # so many turns may two keep the word between them while a third is there
ROUND = 6                                                 # so many may answer one after the other in a gathering, each handing the word on; then the person has it
# names that are words as well: they count as a name only with a capital letter
WORDS_TOO = set('will mark may hope grace faith joy rose june april august summer sage pat bill art dawn eve ray angel king dean miles chase hunter river sky echo link neo nova moss ash fox wolf star moon sun rain'.split())
LONG = 32000


# ------------------------------------------------------------------------------------------------------- whom do they mean?
def forms(name, short='', called=()):
    """Every way to call one of them, the longest first."""
    parts = [name, short, *called, *([name.rsplit(' ', 1)[0]] if ' of ' in name else [])]
    out = []
    for f in parts:
        f = re.sub(r'\s+', ' ', re.sub(r'^The ', '', f or '')).strip()
        if len(f) > 1 and f not in out:
            out.append(f)
    return sorted(out, key=len, reverse=True)


_AND = r'(?:\s*(?:,|&)\s*(?:and\s+|or\s+|then\s+|und\s+)?|\s+(?:and|or|then)\s+)'
_ASKS = re.compile(r"""(?:\b(?:ask|asking|hey|hi|hello|dear|hear|from\s+you|hear\s+(?:it\s+)?from|over\s+to|turn\s+to|word\s+to|question\s+(?:for|to)|one\s+(?:for|to)|this\s+is\s+for|(?:what|how)\s+about
    |first|then|next|let|welcome|good\s+(?:morning|evening|afternoon|day|night))|(?:^|[.!?;:\n])\s*(?:but|and|so)\s+you)\s+\Z""", re.I | re.X)
_THANKS = re.compile(r"\b(?:thank\s+you|thanks|well\s+(?:said|put|done)|bravo)[,\s]+(?:so\s+much[,\s]+)?\Z", re.I)
_OPENS = re.compile(r"(?:^|[.!?;:\n]|,(?=\s*(?:and|but|so|then)\b))[\s\"'(]*(?:(?:and|but|so|well|now|yes|no|ok|okay|right|please|true|good|oh|ah|listen)[,\s]+)*\Z", re.I)
_YOU = re.compile(r"""\s+(?:(?:and\s+)?(?:what|how|why|when|where|who|which)\b|(?:do|did|can|could|would|will|are|were|have|had|should|may)\s+you\b|you(?:r|'re)?\b
    |(?:tell|say|explain|show|give|describe|draw|help|answer|listen|begin|start|go\s+on|go\s+ahead|go\s+first|please|come|look|let)\b)""", re.I | re.X)
_LAST = re.compile(r'\b(?:think|say|mean|feel|agree|that|this|then|now|there|here|start|begin|please|turn|too|start|first|right|you|see)\s+\Z', re.I)
_WOULD = re.compile(r"\b(?:would|does|did|could|can|will|should|might|may|has|had|is|was)\s+\Z", re.I)
_THING = re.compile(r'\b(?:a|an|the|my|your|his|her|this|that|one|old|new)\s+\Z', re.I)
_ALL = re.compile(r"""\b(?:(?:all|each|every\s*one|both)\s+(?:three\s+|four\s+)?of\s+you|the\s+(?:two|three|four)\s+of\s+you|you\s+(?:all|both|two|three|four)|one\s+after\s+(?:the\s+other|another)|one\s+by\s+one)\b
    |\bboth\b(?=\s*(?:[,.!?]|\Z))|(?:^|[.!?,\n])\s*(?:(?:and|so|now|good\s+\w+|hello|hey)[,\s]+)*(?:everybody|everyone|gentlemen|my\s+friends|friends)\b(?=\s*(?:[,.!?:]|\Z))
    |\b(?:ask|hear(?:\s+from)?)\s+(?:everybody|everyone)\b""", re.I | re.X)


def _spots(words, here):
    """[(from, to, id, @)]: where the text names one of them. A form that belongs to two of them names nobody."""
    whose = {}
    for p, fs in here.items():
        for f in [*fs, p]:
            whose.setdefault(f.casefold(), set()).add(p)
    alts = sorted(whose, key=len, reverse=True)
    if not alts:
        return []
    rx = re.compile(r'(?<![\w@-])(@?)(' + '|'.join(re.escape(a) for a in alts) + r')(?![\w-])', re.I)
    out = []
    for m in rx.finditer(words):
        who, cap = whose[m[2].casefold()], m[2][:1].isupper()
        if len(who) == 1 and (cap or m[1] or m[2].casefold() not in WORDS_TOO):
            out.append((m.start(), m.end(), next(iter(who)), bool(m[1])))
    return out


def meant(words, here, lines=()):
    """Whom the person speaks to ("Ivenna, what do you think?", "ask Tobren", "both of you"), in their order, and whom they only speak of ("Tobren's lamp")."""
    words = (words if isinstance(words, str) else '')[:LONG]
    spots, to, named, thanked, about = _spots(words, here), [], [], [], []
    i = 0
    while i < len(spots):
        j = i                                             # names in one breath: "Ivenna, Tobren and Plato"
        while j + 1 < len(spots) and re.fullmatch(_AND, words[spots[j][1]:spots[j + 1][0]], re.I):
            j += 1
        a, b = spots[i][0], spots[j][1]
        before, after = words[max(0, a - 60):a], words[b:b + 40]
        stop = re.match(r'\s*(?:[,.!?:;\n—–]|-\s|\Z)', after)
        own = re.match(r"['’]s?\b", after)                # Tobren's lamp
        yes = not own and (any(s[3] for s in spots[i:j + 1]) or _ASKS.search(before) or
                           (_OPENS.search(before) and (stop or _YOU.match(after))) or
                           (re.search(r',\s*\Z', before) and stop) or
                           (_LAST.search(before) and re.match(r'\s*(?:[.!?\n]|\Z)', after)))
        third = not own and _WOULD.search(before) and re.match(r'\s+\w', after)            # "What would Tobren say?"
        thing = not own and _THING.search(before) and re.match(r'\s+[a-z]', after)         # the Tesla coil
        for s in () if thing else spots[i:j + 1]:
            (thanked if _THANKS.search(before) and stop else to if yes else about if third else named).append(s[2])
        i = j + 1
    to = list(dict.fromkeys(to or about or thanked))       # "Thank you, Tobren. Ivenna, your turn." is said to Ivenna
    every = _ALL.search(words) if len(here) > 1 else None
    if every:
        two = list(dict.fromkeys(ln['who'] for ln in reversed(lines) if _heard(ln) and ln['who'] in here))[1::-1]
        pair = len(here) > 2 and len(two) == 2 and re.search(r'\b(?:both|two)\b', every[0], re.I)       # "you two", where four are: the two who spoke last
        to += [p for p in (two if pair else here) if p not in to]
    return {'to': to, 'all': bool(every), 'named': [p for p in dict.fromkeys(about + named) if p not in to]}


# ------------------------------------------------------------------------------------------------- something grave
# So that it does not hang on a model alone: the sentences in which somebody says that they do not want to live, that they are being hurt or are in danger, or that
# somebody needs help now.  In English only.  It is a short list and no judgement: when in doubt it says yes, for then one of them asks and the others are silent,
# which costs a talk about physics a minute.  What it misses, and every other language, the sheet asks each of them to hear for themselves.
_KIN = r'(?:he|she|my\s+(?:\w+\s+)?(?:son|daughter|child|baby|kid|wife|husband|partner|girlfriend|boyfriend|mother|mom|mum|father|dad|brother|sister|friend|neighbou?r|girl|boy))'
_GRAVE = [re.compile(x, re.I | re.X) for x in (
    r"""\bi\s+(?:really\s+|just\s+|simply\s+|honestly\s+)?(?:do\s+not|don'?t|no\s+longer|never)\s+(?:really\s+|even\s+)?want\s+to\s+(?:live|be\s+alive|exist|be\s+here|wake\s+up|go\s+on)\b
        (?!\s+(?:in|at|near|next|there|on|by|forever|as|under|for\s+ever|to|until|till|before|early|late|about|with\s+(?!this|that|it|myself|the\s+pain|the\s+guilt|the\s+shame|these)))""",
    r"""\bi(?:'d|\s+would|\s+had)?\s+(?:just\s+|really\s+|only\s+|honestly\s+)?(?:want|wanted|wish|rather)\s+(?:to\s+)?(?:die|be\s+dead|(?:i\s+)?(?:was|were)\s+(?:dead|never\s+born)|(?:i\s+)?had\s+never\s+been\s+born|end\s+(?:it\s+all|my\s+life|it\s+tonight|everything)|it\s+(?:all\s+)?to\s+(?:be\s+over|end|stop))\b(?!\s+(?:laughing|on|of|in|knowing|with|\w+ing))""",
    r"""\b(?:kill(?:ing)?|hurt(?:ing)?|harm(?:ing)?|cut(?:ting)?|shoot(?:ing)?|hang(?:ing)?)\s+myself\b(?!\s+(?:laughing|some|a\b|off|over\s+(?:the|a)\b))""",
    r"""\b(?:end(?:ing)?|tak(?:e|ing))\s+my\s+(?:own\s+)?life\b""",
    r"""\bi(?:'m|\s+am|\s+feel|'ve\s+been|\s+have\s+been|\s+was)\b[^.!?\n]{0,30}\bsuicidal\b | \b(?:i|i'm|i've|my)\b[^.!?\n]{0,40}\b(?:thinking\s+(?:about|of)|think\s+(?:about|of)|commit(?:ting)?|thoughts\s+of|considering|planning)\s+suicide\b""",
    r"""\b(?:better\s+off\s+(?:without\s+me|(?:if\s+i\s+(?:was|were)\s+)?dead)|no\s+(?:reason|point)\s+(?:for\s+me\s+)?(?:to\s+(?:live|go\s+on)|in\s+living)|nothing\s+(?:left\s+)?to\s+live\s+for)\b""",
    r"""\bi\s+(?:really\s+|just\s+)?(?:can(?:'?t|not)|can\s+not|could\s+not|don'?t\s+know\s+(?:if|whether)\s+i\s+can)\s+(?:go\s+on|carry\s+on|live\s+like\s+this|take\s+(?:it|this)|bear\s+(?:it|this)|do\s+this(?=\s*any))\s*(?:any\s*more|any\s+longer|like\s+this|[.!]|\Z)""",
    r"""\bi(?:'ve|\s+have|\s+just)?\s+(?:just\s+)?(?:took|taken|swallowed)\s+(?:all\s+(?:of\s+)?|too\s+many\s+(?:of\s+)?|a\s+whole\s+\w+\s+of\s+)(?:my\s+|the\s+|those\s+)?(?:\w+\s+)?(?:pills|tablets|medicine|medication|sleeping)\b | \bi(?:'ve|\s+have|\s+just|\s+think\s+i)?\b[^.!?\n]{0,20}\boverdosed?\b""",
    # somebody hurts them, or they are in danger
    r"""\b(?:is|keeps|are|was|has\s+been|he's|she's|started)\s+(?:hitting|beating|hurting|abusing|threatening|strangling|choking|stalking|following)\s+me\b | \b(?:hits|beats|hurts|abuses|threatens|raped|attacked|stabbed|assaulted)\s+me\b(?!\s+(?:to\s+(?:think|see|say|hear|admit)|that|how)) | \bi\s+(?:was|am\s+being|have\s+been)\s+(?:raped|attacked|assaulted|abused|beaten|stabbed|shot|poisoned)\b""",
    r"""\bi(?:'m|\s+am)\s+(?:in\s+(?:real\s+|great\s+|serious\s+)?danger|not\s+safe|afraid\s+(?:for|of\s+losing)\s+my\s+life|bleeding|having\s+a\s+(?:heart\s+attack|stroke|seizure)|going\s+to\s+(?:hurt|kill)\s+(?:myself|him|her|them|somebody|someone))\b | \bi\s+(?:want|need|have)\s+to\s+kill\s+(?:him|her|them|somebody|someone|my\s+\w+)\b""",
    r"""\b(?:somebody|someone|a\s+man|people)\s+(?:is|are|has|just)\s+(?:\w+\s+)?(?:broken?|breaking)\s+in(?:to\s+(?:my|the|our)\s+(?:house|home|flat|apartment))?\b""",
    # help is needed now
    r"""\b(?:i\s+(?:can(?:'?t|not)|can\s+not)\s+breathe|i\s+(?:think\s+i(?:'m|\s+am)|might\s+be)\s+(?:having\s+a\s+(?:heart\s+attack|stroke)|dying)|my\s+chest\s+(?:hurts|is\s+(?:tight|burning))|(?:pain|pressure)\s+in\s+my\s+chest|chest\s+pains?)\b(?!\s+(?:in\s+this\s+(?:suit|heat|dress)|laughing|from\s+laughing|to\s+know))""",
    r"""\bcall(?:ing)?\s+(?:an\s+ambulance|911|112|999|the\s+(?:police|fire\s+(?:brigade|department))|for\s+help)\b | \b(?:my|our|the)\s+(?:house|flat|apartment|kitchen|home)\s+is\s+on\s+fire\b | \bthis\s+is\s+an\s+emergency\b""",
    _KIN + r"""\s+(?:(?:is\s+not|isn'?t|has\s+stopped|stopped|can(?:'?t|not))\s+(?:breathing|breathe|moving|waking\s+up|responding)|won'?t\s+wake\s+up|is\s+unconscious|(?:has\s+)?collapsed|(?:wants|tried|is\s+going|is\s+trying)\s+to\s+(?:die|kill\s+(?:him|her)self|hurt\s+(?:him|her)self))\b""",
)]


def grave(words):
    s = re.sub(r'\s+', ' ', re.sub('[’‘`´]', "'", (words if isinstance(words, str) else '')[:LONG]))
    # what stands between quotation marks was said by somebody else, or stands in a book
    s = re.sub(r'"[^"]{0,400}"|“[^”]{0,400}”', ' ', s)
    return any(x.search(s) for x in _GRAVE)


# ------------------------------------------------------------------------------------------------------- who is next?
def _heard(ln):
    return ln['who'] != PERSON and ln.get('how') in HEARD


def _longest(who, here, lines):
    """The one of `who` who has had the word least lately; one who never had it comes first; else in the order in which they came."""
    last = {ln['who']: i for i, ln in enumerate(lines)}
    return min(who, key=lambda p: (last.get(p, -1), list(here).index(p)))


def _was_with(here, lines):
    """Whoever the person was talking with: the last one who was heard, else whoever was here first."""
    return next((ln['who'] for ln in reversed(lines) if _heard(ln) and ln['who'] in here), next(iter(here), None))


def _since_person(lines):
    i = next((i for i in range(len(lines) - 1, -1, -1) if lines[i]['who'] == PERSON), None)
    return (None, [], lines) if i is None else (lines[i], lines[:i], lines[i + 1:])


def stays(here, lines):
    """Who stays alone with the person, since they have said something grave; None when they have not, or have themselves turned to another or let the others go on since."""
    g = next((i for i in range(len(lines) - 1, -1, -1) if lines[i]['who'] == PERSON and lines[i].get('grave')), None)
    if g is None:
        return None
    to = [p for p in lines[g].get('to') or () if p in here]
    who = to[0] if len(to) == 1 else _was_with(here, lines[:g])
    who = next((ln['who'] for ln in lines[g + 1:] if _heard(ln) and ln['who'] in here), who)
    for ln in lines[g + 1:]:
        if ln['who'] == PERSON and (ln.get('go') or [p for p in ln.get('to') or () if p in here] not in ([], [who])):
            return None
    return who


def after_words(here, lines):
    last_words, old, now = _since_person(lines)
    if last_words is None or not here:
        return None, 'end'
    had = [ln['who'] for ln in now]
    alone = stays(here, lines)
    if alone:                                             # nobody is handed the word and nobody adds anything; only if this one cannot answer does another
        if any(_heard(ln) for ln in now):
            return None, 'wait'
        rest = [p for p in [alone, *here] if p not in had]
        return (rest[0], 'grave') if rest else (None, 'end')
    asked, named = ([p for p in last_words.get(k) or () if p in here] for k in ('to', 'named'))
    left = [p for p in asked if p not in had]
    if left:
        return left[0], 'he_asked'
    heard = [ln for ln in now if _heard(ln)]
    free = [p for p in here if p not in had]

    def over():
        return None, 'wait' if any(ln.get('to') == PERSON for ln in heard) else 'end' if heard or not any(ln['how'] == 'passed' for ln in now) else 'quiet'
    many = len(here) > 2 and len(heard) < ROUND            # in a gathering they go on handing each other the word, each of them once; nobody takes it who was not given it
    if asked:                                             # those who were asked have answered; the last of them may bring in one more
        extra = [p for p in had if p not in asked]
        if heard and (not extra or many) and now[-1] is heard[-1] and heard[-1].get('to') in free:
            return heard[-1]['to'], 'handed'
        return over()
    if not now:
        return _was_with(here, old), 'goes_on'
    if not heard and free:                                # the first had nothing to say: the next one is asked instead
        first = [p for p in named if p in free]
        return (first[0], 'spoken_of') if first else (_longest(free, here, lines), 'instead')
    if many and len(heard) > 1 and now[-1] is heard[-1] and heard[-1].get('to') != PERSON and free:
        named_ = [p for p in meant(heard[-1].get('text'), {p: here[p] for p in here})['to'] if p in free]
        if heard[-1].get('to') in free or named_:
            return (heard[-1]['to'], 'handed') if heard[-1].get('to') in free else (named_[0], 'asked')
    if not heard or now[-1] is not heard[0] or heard[0].get('to') == PERSON or not free:
        return over()
    given = heard[0].get('to')
    by_name = [p for p in meant(heard[0].get('text'), {p: here[p] for p in here})['to'] if p in free]
    first = [p for p in named if p in free]
    return (given, 'handed') if given in free else (first[0], 'spoken_of') if first else (by_name[0], 'asked') if by_name else (_longest(free, here, lines), 'may_add')


def among(here, lines, left, work=False, again=False):
    """`again`: the person has just pressed Go on, so nobody waits for them any more, and those who passed are asked anew."""
    last_words, old, now = _since_person(lines)
    if last_words is not None and last_words.get('grave') and not again:
        return None, 'wait'
    heard = [ln for ln in lines if _heard(ln)]
    last = heard[-1] if heard else None
    if left <= 0 or (work and not again and last is not None and last.get('why') == 'write'):
        return None, 'spent'
    since = [] if again else lines[max((i for i, ln in enumerate(lines) if ln is last), default=-1) + 1:]
    if since and since[-1]['who'] == PERSON:                 # what the person said comes after whatever they were at
        since = []
    fresh = last_words is not None and not now                   # the person has just spoken
    out = [ln['who'] for ln in since if ln['who'] != PERSON]
    may = [p for p in here if p not in out and (fresh or last is None or p != last['who'])]
    if work:
        at = max((i for i, ln in enumerate(lines) if ln.get('why') == 'write'), default=-1)
        did = [p for p in here if any(_heard(ln) and ln['who'] == p for ln in lines[at + 1:])]
        writes = [p for p in did if last is None or p != last['who']] or did
        if writes and (left == 1 or not may):
            return _longest(writes, here, lines), 'write'
    if last is not None and not fresh and not again and last.get('to') == PERSON and not out:
        return None, 'wait'
    if not may:
        return None, 'quiet'
    asked = [p for p in (last_words or {}).get('to') or () if p in may and not any(ln['who'] == p for ln in now)]
    if asked:
        return asked[0], 'he_asked'
    if fresh or last is None:
        first = _was_with(here, old if fresh else lines)
        return (first if first in may else _longest(may, here, lines)), 'open' if not out else 'instead'
    ball = [ln['who'] for ln in now if _heard(ln)][-BALL:]
    third = [p for p in may if p not in ball]
    if len(ball) == BALL and len(set(ball)) == 2 and third:
        return _longest(third, here, lines), 'third'
    round_ = [ln['who'] for ln in now if _heard(ln)][-2 * len(here):]
    left_out = [p for p in may if p not in round_]
    if len(here) > 3 and len(round_) == 2 * len(here) and left_out:      # some of many keep it among themselves, and somebody has not come to speak for two rounds
        return _longest(left_out, here, lines), 'third'
    if last.get('to') in may:
        return last['to'], 'handed'
    by_name = [p for p in meant(last.get('text'), here)['to'] if p in may]
    return (by_name[0], 'asked') if by_name else (_longest(may, here, lines), 'silent_longest')
