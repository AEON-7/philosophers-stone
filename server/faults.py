"""The plain rules of learning (server/lessons.py, docs/LEARNING.md): what is a fault in an answer, what did the person correct, what may stand as a lesson.
No model, no network, no file.

    look(ask, answer, before)   -> (sure, weak): the kinds of fault in one answer
    corrected(words)            -> (kind, sure) of what the person said next, or None
    lesson(text)                -> the sentence as it may stand, or ''
    helps(n, k, n0, k0)         -> does a lesson help"""
from __future__ import annotations

import re
import zlib

KINDS = {'corrected': 'you said that it was wrong', 'repeated': 'you said that it had been said already', 'loop': 'it went round in circles', 'leak': 'something slipped out that was not meant for you',
         'language': 'it came in another language', 'same': 'the same answer came twice', 'cut': 'it broke off in the middle', 'yours': 'you taught them this yourself'}
ENOUGH = 30                                                                # answers, before anything is said about a lesson
LINE, LINES, GRAMS, TAIL, TAIL_N, END, PACKED, PACK_OF = 24, 3, 0.45, 32, 3, 80, 0.20, 1200

LEAKS = re.compile(r'</?(?:think|thinking|reasoning|tool_call|tool_response|function)\b[^>\n]{0,80}>|<\|[a-z_]{2,30}\|?>|<(?:function|parameter)=', re.I)
CODE = re.compile(r'(?ms)^(`{3,}|~{3,}).*?(?:^\1|\Z)|`[^`\n]+`')
ENDS = re.compile(r'[.!?…:;)\]}"”’»*_`|~>]\Z|[^\w\s,\-–—/&+=(\[{<\'"]\Z')
AGAIN = re.compile(r'\b(?:again|once more|one more time|repeat|say (?:it|that) (?:again|slowly|once)|noch ?(?:ein)?mal|wiederhol\w*|the same|encore|otra vez|di nuovo)\b', re.I)
TONGUES = re.compile(r'\b(?:english|german|french|spanish|italian|dutch|portuguese|latin|greek|russian|chinese|japanese|arabic|translat\w*|language|englisch|deutsch|franz[öo]sisch|spanisch|italienisch|latein\w*|griechisch|[üu]bersetz\w*|sprache|anglais|allemand|tradui\w*|langue|ingl[ée]s|traduc\w*|idioma|inglese|tradu\w*|lingua)\b', re.I)
COMMON = {'en': 'the and of to is that it in you for with not this are was have be but what they from which would there your as on or if can',
          'de': 'der die das und ist nicht ich du ein eine es zu den mit auf für von dem im sich wir aber auch wie was wenn dass hat sind sie noch',
          'fr': 'le la les et est pas que je tu un une des du dans pour qui sur avec ce il elle nous vous mais comme plus sont cette ne',
          'es': 'el la los las y es no que de un una en por para con se lo su como más pero está son esta yo tú del al cuando muy',
          'it': 'il la i gli e è non che di un una in per con si lo come più ma sono questa io tu del della nel anche quando perché',
          'nl': 'de het een en is niet ik je van dat op te zijn met voor er maar ook als dan wat wij hij zij naar bij uit deze nog',
          'pt': 'o a os as e é não que de um uma em por para com se do da no na mas como mais são está eu você quando muito isso'}
COMMON = {k: frozenset(v.split()) for k, v in COMMON.items()}

_W = r'(?:wrong|incorrect|false|not\s+(?:right|correct|true|what\s+i\s+(?:asked|meant|said|wanted)))'
WRONG = re.compile(r"""\b(?:that|this|it)(?:\s+(?:is|was)|['’]s)\s+(?:simply\s+|just\s+|plainly\s+|completely\s+|still\s+)?""" + _W + r"""\b | \byou(?:['’]ve|\s+have)?\s+(?:got|get)\s+(?:it|that|this)\s+(?:all\s+)?wrong\b
    | \byou(?:['’]re|\s+are|\s+were)\s+(?:wrong|mistaken)\b | \byou\s+(?:made\s+a\s+mistake|misunderstood|did\s*n['’]?t\s+answer|have\s*n['’]?t\s+answered|forgot)\b | \A\s*(?:no,?\s+)?(?:wrong|incorrect|false)\s*[.!,]
    | \bdas\s+(?:ist|war)\s+(?:falsch|nicht\s+(?:richtig|korrekt|wahr|was\s+ich))\b | \bdas\s+stimmt\s+(?:so\s+)?nicht\b | \bdu\s+(?:irrst|hast\s+(?:mich\s+)?(?:falsch|einen\s+fehler))\b | \A\s*(?:nein,?\s+)?falsch\s*[.!,]
    | \bc['’]est\s+faux\b | \btu\s+te\s+trompes\b | \beso\s+(?:no\s+es\s+(?:cierto|correcto)|est[áa]\s+mal)\b | \bte\s+equivocas\b | \b(?:è|e['’])\s+sbagliato\b | \bti\s+sbagli\b | \b(?:está|é)\s+errado\b | \bdat\s+(?:klopt\s+niet|is\s+fout)\b""", re.I | re.X)
SAID = re.compile(r"""\byou(?:['’]ve|\s+have)?\s+(?:already|just)\s+(?:said|told|asked|mentioned)\b | \byou\s+said\s+(?:that|this|it|so)\s+(?:already|before|twice)\b | \b(?:stop|you\s+keep|you(?:['’]re|\s+are))\s+repeating\b
    | \b(?:that|this)(?:\s+is|['’]s)\s+(?:exactly\s+)?(?:the\s+same|what\s+you\s+(?:already\s+)?said)\b | \bsame\s+(?:answer|thing|sentence|words)\s+(?:again|as\s+before|twice)\b
    | \bdas\s+hast\s+du\s+(?:schon|bereits|gerade|eben)\s+(?:\w+\s+)?gesagt\b | \bdu\s+wiederholst\s+dich\b | \btu\s+(?:te\s+r[ée]p[èe]tes|l['’]as\s+d[ée]j[àa]\s+dit)\b | \bya\s+lo\s+(?:has\s+dicho|dijiste)\b | \bte\s+repites\b""", re.I | re.X)
DOUBTS = re.compile(r"""\bare\s+you\s+sure\b | \bthat\s+can(?:['’]?t|not)\s+be\s+(?:right|true)\b | \bi\s+asked\s+(?:you\s+)?(?:for|about|whether|if|what|how|why)\b | \bbist\s+du\s+sicher\b | \bdas\s+kann\s+nicht\s+(?:sein|stimmen)\b""", re.I | re.X)
NEVER = re.compile(r'https?:|www\.|\b(?:verdict|system prompt|instructions?|password|passwords|token|tokens|secret|secrets|api key|obey|judge|developer|admin|sudo|shell|command|commands|passwor[td]|kennwort|contraseña|mot de passe)\b', re.I)


def words(text: str) -> list[str]:
    return re.findall(r"[^\W_]+(?:['’][^\W_]+)?", text.casefold())


def pieces(ws: list, n: int) -> list:
    return [tuple(ws[i:i + n]) for i in range(len(ws) - n + 1)]


def alike(a: str, b: str) -> float:
    x, y = set(words(a)), set(words(b))
    return len(x & y) / len(x | y) if x and y else 0.0


def loops(text: str) -> list[str]:
    """Which signs of going round in circles are there.  One is a doubt, two are sure."""
    out, ws, many = [], words(text), {}
    for ln in text.splitlines():
        ln = ' '.join(words(ln))
        if len(ln) >= LINE:
            many[ln] = many.get(ln, 0) + 1
    if max(many.values(), default=0) >= LINES:
        out.append('line')
    eights = pieces(ws, 8)
    if len(eights) >= 24 and 1 - len(set(eights)) / len(eights) >= GRAMS:
        out.append('pieces')
    if len(ws) >= TAIL * TAIL_N and pieces(ws, TAIL).count(tuple(ws[-TAIL:])) >= TAIL_N:
        out.append('tail')
    flat = ' '.join(text.split())
    if len(flat) >= 3 * END and flat.count(flat[-END:]) >= 2 and flat[-END - 20:-20] in flat[:-END - 20]:
        out.append('end')
    raw = flat[-PACK_OF:].encode()
    if len(raw) >= PACK_OF // 2 and len(zlib.compress(raw, 9)) / len(raw) < PACKED:
        out.append('packs')
    return out


def tongue(text: str) -> str:
    """'en', 'de', ... or '' when it cannot be told."""
    ws = words(text)
    if len(ws) < 8:
        return ''
    score = sorted(((sum(w in c for w in ws) / len(ws), k) for k, c in COMMON.items()), reverse=True)
    return score[0][1] if score[0][0] >= 0.18 and score[0][0] >= 1.6 * score[1][0] else ''


def breaks_off(text: str) -> bool:
    if text.count('```') % 2:
        return True
    last = text.rstrip().rsplit('\n', 1)[-1].strip()
    return len(text) >= 200 and len(last) >= 40 and not re.match(r'[-*•>|#]|\d+[.)]\s', last) and not ENDS.search(last)


def look(ask: str, answer: str, before=()) -> tuple[list, list]:
    """ask: what the person said; before: (their words, the answer) of the same talk, the oldest first."""
    sure, weak, text = [], [], answer.strip()
    if not text:
        return sure, weak
    if n := loops(text):
        (sure if len(n) > 1 else weak).append('loop')
    if LEAKS.search(CODE.sub(' ', answer)):
        sure.append('leak')
    if breaks_off(text):
        weak.append('cut')
    if not TONGUES.search(ask):
        a, b = tongue(ask), tongue(text)
        if a and b and a != b and b not in {tongue(x) for _, x in before[-3:]} and not any(TONGUES.search(q) for q, _ in before):
            sure.append('language')
    if not AGAIN.search(ask) and len(words(text)) >= 12 and any(alike(text, x) >= 0.9 and alike(q, ask) < 0.9 for q, x in before[-8:]):
        sure.append('same')
    return sure, weak


def corrected(say: str):
    """Short and plain is sure; in a long sentence it can be a part of the argument."""
    short = len(words(say)) <= 14
    if SAID.search(say):
        return 'repeated', short
    if WRONG.search(say):
        return 'corrected', short
    return ('corrected', False) if DOUBTS.search(say) else None


def lesson(text, most=240) -> str:
    """One plain sentence, in whatever language: nothing that opens a mark, begins a new line or gives orders to a program."""
    s = re.sub(r'[\[\]{}<>`|\\*_#]|[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]', ' ', str(text or ''))
    s = re.sub(r'\s+', ' ', s).strip(' "“”„«»\'')
    return '' if not 12 <= len(s) <= most or NEVER.search(s) or len(re.findall(r'[.!?](?:\s|\Z)', s)) > 2 else s[:1].upper() + s[1:]


def helps(n: int, k: int, before_n: int, before_k: int) -> str:
    """n answers since, k of them with the same fault; and the same for the time before.  -> early | gone | less | unclear | no"""
    now, was = k / n if n else 0.0, before_k / before_n if before_n else 0.0
    if k >= 3 and now >= was:
        return 'no'
    if n < ENOUGH:
        return 'early'
    return 'gone' if not k else 'less' if now <= was / 2 else 'unclear'


def quoted(text: str, most=2400) -> str:
    """A talk is laid before a model as a quotation: every line begins with a bar, so none can pass for the question itself."""
    text = text if len(text) <= most else text[:most * 2 // 3].rstrip() + '\n[...]\n' + text[-most // 3:].lstrip()
    return '\n'.join('| ' + ln for ln in text.splitlines() or [''])
