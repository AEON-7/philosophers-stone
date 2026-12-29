"""The plain rules by which notes are put in order (server/tidy.py, docs/LIBRARY.md).  Texts in, texts out: no file, no network, no model.

    barred(rel, text)              why a note is never changed, or ''
    into_list(text, key, ...)      a list in the head of a note changes; everything else stays, byte for byte.  None when the head cannot be read with certainty
    link_lines, mend, pointer      lines under "## Links", a link that leads somewhere again, a note that leads on to another one
    Related                        what two notes speak of that few others do
    spellings(tags)                several spellings of one tag, and the one that stands for them
    unpick(before, after, now)     `now` without what was done between `before` and `after`; None where both changed the same lines
    rows(old, new)                 what is other, line by line, for the person to see"""
from __future__ import annotations

import difflib
import heapq
import json
import math
import os
import re
import unicodedata
from collections import Counter

from . import library
from .sparks import WIDE

NAMES = {'readme', 'agents', 'claude', 'soul', 'identity', 'license', 'licence'}            # who somebody is, or how a place works
# What looks like a key or a password.  Rather too often than once too seldom: such a note is only left alone.
SECRET = re.compile(r'''-----BEGIN[ A-Z0-9]*PRIVATE[ ]KEY|\b(?:gh[pousr]_|github_pat_|sk-|glpat-|xox[abprs]-|AKIA|hf_|AIza)[A-Za-z0-9_-]{12,}|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}
  |\b(?:pass(?:word|wd|phrase|code)|secret|token|api[ _-]?key|access[ _-]?key|private[ _-]?key|kennwort|passwort|pin|seed[ _-]?phrase)\b[^\S\n]{0,3}["'`*]{0,3}[^\S\n]{0,2}(?:[:=]|\bis\b)[^\S\n]{0,3}["'`*]{0,3}(?=[^\s"'`])''', re.I | re.X)


def barred(rel: str, text: str) -> str:
    if rel.rsplit('/', 1)[-1][:-3].casefold() in NAMES:
        return 'how a place works'
    return 'may hold a key' if SECRET.search(text) else ''


# ---- the head of a note, and the marks in it
PLAIN = re.compile(r'''[^\s\[\]{},:#&*!|>'"%@`-][^\[\]{},:#'"]*\Z''')
LINKS = re.compile(r'(?m)^## Links[ \t]*\r?$')


def eol(text: str) -> str:
    return '\r\n' if text.count('\r\n') * 2 > text.count('\n') else '\n'


def yaml_word(s: str) -> str:
    return s if PLAIN.match(s) and s.strip() == s and s.casefold() not in ('yes', 'no', 'true', 'false', 'null', 'on', 'off', 'y', 'n') and not re.fullmatch(r'[\d.eE+_-]+', s) else json.dumps(s, ensure_ascii=False)


def into_list(text: str, key: str, add=(), away=()) -> str | None:
    """`key: [a, b]`, or its lines with "- ", with `add` and without `away`."""
    m = library.HEAD.match(text)
    if not m:
        return None
    a, b = m.span(1)
    lines = text[a:b].split('\n')
    at = [i for i, ln in enumerate(lines) if re.match(re.escape(key) + r'[ \t]*:', ln)]
    if len(at) != 1 or any(re.match(r'\t|\s*<<:|\s*[&*]\w', ln) for ln in lines):
        return None
    i, was, low = at[0], library.head(text)[0].get(key), {x.casefold() for x in away}
    line = re.match(r'(%s[ \t]*:[ \t]*)(.*?)([ \t]*\r?)\Z' % re.escape(key), lines[i], re.S)
    v = line[2]
    if v.startswith('['):
        inner = re.fullmatch(r'\[((?:[^\[\]"\'#]|"(?:[^"\\]|\\.)*"|\'[^\']*\')*)\]', v)
        pieces = [p.strip() for p in re.findall(r'\s*((?:"(?:[^"\\]|\\.)*"|\'[^\']*\'|[^,"\'])+)\s*(?:,|\Z)', inner[1]) if p.strip()] if inner else []
        if not inner or not isinstance(was, list) or len(pieces) != len(was):
            return None
        keep = [p for p, w in zip(pieces, was) if w.casefold() not in low]
        have = {w.casefold() for w in was} - low
        lines[i] = line[1] + '[' + ', '.join(keep + [yaml_word(w) for w in dict.fromkeys(add) if w.casefold() not in have]) + ']' + line[3]
    elif v == '':
        j = i + 1
        while j < len(lines) and re.match(r'\s*-\s+\S', lines[j]):
            j += 1
        items = lines[i + 1:j]
        if not items or not isinstance(was, list) or len(was) != len(items) or j < len(lines) and re.match(r'\s+\S', lines[j]):
            return None
        cr, dent, have = '\r' if items[0].endswith('\r') else '', re.match(r'\s*', items[0])[0], {w.casefold() for w in was} - low
        grown = [x for x, w in zip(items, was) if w.casefold() not in low] + [dent + '- ' + yaml_word(w) + cr for w in dict.fromkeys(add) if w.casefold() not in have]
        if not grown:
            return None
        if j == len(lines):                                               # the line before `---` has its end behind the head
            grown = [x.rstrip('\r') + cr for x in grown[:-1]] + [grown[-1].rstrip('\r') + ('\r' if items[-1].endswith('\r') else '')]
        lines[i + 1:j] = grown
    else:                                                                 # words where a list belongs: "garden, clocks"
        if not isinstance(was, str) or v[0] in '{&*|>!"\'' or ' #' in v or ': ' in v:
            return None
        ws = library.words(was)
        have = {w.casefold() for w in ws} - low
        lines[i] = line[1] + ', '.join([w for w in ws if w.casefold() not in low] + [w for w in dict.fromkeys(add) if w.casefold() not in have]) + line[3]
    return text[:a] + '\n'.join(lines) + text[b:]


def clean(s: str, most=90) -> str:
    """A title as it may stand inside a link."""
    s = re.sub(r'\s+', ' ', re.sub(r'[\[\]|#^\\`*<>]+', ' ', str(s))).strip()
    return s if len(s) <= most else s[:most - 1].rsplit(' ', 1)[0].rstrip(' ,.;:') + '…'


def linkable(rel: str) -> bool:
    """Can a link lead to this file at all?  Not when its name has one of the marks that mean something in a link."""
    m = library.LINK.fullmatch(f'[[{rel[:-3]}]]')
    return bool(m and m[2] == rel[:-3] and not re.search(r'[\[\]|#^\\\n]', rel) and not rel[:-3].casefold().endswith('.md'))


def link_to(rel: str, title='') -> str:
    t = clean(title)
    return f'[[{rel[:-3]}{"|" + t if t else ""}]]'


def link_lines(text: str, new: list[str]) -> str | None:
    """Lines under `## Links` at the end of a note; the part is begun when there is none.  Nothing inside a block of code is taken for it."""
    nl, blocks = eol(text), [m.span() for m in library.CODE.finditer(text)]
    free = lambda at: not any(a <= at < b for a, b in blocks)
    heads = [m for m in LINKS.finditer(text) if free(m.start())]
    if heads:
        m = heads[-1]
        end = next((m.end() + x.start() for x in re.finditer(r'(?m)^#{1,2} ', text[m.end():]) if free(m.end() + x.start())), len(text))
        part = text[m.end():end]
        body = part.rstrip()
        return text[:m.end()] + (body if body.strip() else nl) + nl + nl.join(new) + (part[len(body):] or nl) + text[end:]
    if text.count('```') % 2 or text.count('~~~') % 2:                     # a block nobody closed would swallow it
        return None
    return text + ('' if text.endswith('\n') or not text else nl) + nl + '## Links' + nl + nl + nl.join(new) + nl


def mend(text: str, old: str, rel: str) -> str | None:
    """Every `[[old]]` outside of code leads to `rel`, and shows the words it showed before."""
    blocks, out, at = [m.span() for m in library.CODE.finditer(text)], [], 0
    for m in library.LINK.finditer(text):
        if m[2].strip().rstrip('\\').strip() != old or m[1] or any(a <= m.start() < b for a, b in blocks):
            continue
        bar = '\\|' if '\\|' in m[0] else '|'
        shown = m[4] if m[4] is not None else m[2].strip().rstrip('\\').rsplit('/', 1)[-1]
        out += [text[at:m.start()], f'[[{rel[:-3]}{(m[3] or "").rstrip(chr(92))}{bar}{shown}]]']
        at = m.end()
    return ''.join(out) + text[at:] if out else None


def pointer(text: str, title: str, to: str, to_title: str) -> str:
    """What stays of a note whose text lives on elsewhere: its head, its title, and where."""
    m, nl = library.HEAD.match(text), eol(text)
    return (text[:m.end()].rstrip('\r\n') + nl + nl if m else '') + nl.join([f'# {clean(title, 200)}', '', f'The same words stand in {link_to(to, to_title)}.', ''])


def unpick(before: str, after: str, now: str) -> str | None:
    a, b, n = after.splitlines(True), before.splitlines(True), now.splitlines(True)
    part = lambda x: [(i1, i2, x[j1:j2]) for t, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, x, autojunk=False).get_opcodes() if t != 'equal']
    ours, theirs = [(*h, 0) for h in part(b)], [(*h, 1) for h in part(n)]
    for i1, i2, *_ in ours:
        for k1, k2, *_ in theirs:
            if i1 < k2 and k1 < i2 or i1 == i2 == k1 == k2 or k1 == k2 and i1 < k1 < i2:
                return None
    out, at = [], 0
    for i1, i2, new, _ in sorted(ours + theirs, key=lambda h: (h[0], h[1], h[3])):
        out += a[at:i1]
        if new and out and not out[-1].endswith('\n'):
            out.append(eol(now))
        out += new
        at = max(at, i2)
    if a[at:] and out and not out[-1].endswith('\n'):
        out.append(eol(now))
    return ''.join(out + a[at:])


def rows(old: str, new: str, most=12, wide=240) -> list:
    """[['-' or '+' or ' ', words]]; [' ', ''] stands for a gap.  Of a long line, the part where it differs."""
    a, b, out = old.splitlines(), new.splitlines(), []

    def part(ln, at):
        lo = 0 if at < wide - 60 else ln.rfind(' ', 0, at - 60) + 1
        hi = len(ln) if len(ln) - lo <= wide else max(ln.rfind(' ', lo, lo + wide), lo + wide // 2)
        return ('… ' if lo else '') + ln[lo:hi] + (' …' if hi < len(ln) else '')
    for what, a0, a1, b0, b1 in difflib.SequenceMatcher(None, a, b, False).get_opcodes():
        if what == 'equal':
            continue
        pairs = [len(os.path.commonprefix([x, y])) for x, y in zip(a[a0:a1], b[b0:b1])]
        at = lambda i: pairs[i] if i < len(pairs) else 0
        out += ([[' ', '']] if out else []) + [['-', part(x, at(i))] for i, x in enumerate(a[a0:a1])] + [['+', part(x, at(i))] for i, x in enumerate(b[b0:b1])]
    out = [r for r in out if r[0] == ' ' or r[1].strip()]                  # an empty line says nothing here
    out = [r for i, r in enumerate(out) if r[0] != ' ' or 0 < i < len(out) - 1 and out[i - 1][0] != ' ']
    return out if len(out) <= most else out[:most] + [[' ', f'… {len(out) - most} more lines']]


# ---- words
WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)?")
STOP = frozenset('''the a an and or but if then so to of in on at by for from with without into onto over under about as is are am was were be been being do does did done have has had having will would shall should can could
    may might must not no yes i you he she it we they me him her us them my your his its our their this that these those there here what which who whom whose when where why how just very really more most some any all too also only
    than now one two such other same own up down out off again both each few nor while because until during before after above below between through something nothing anything everything someone somebody nobody every much many even still well like want
    know think make made take come goes going thing things good time said says tell talk talked thanks thank please maybe perhaps always never often
    nearly almost quite rather already ever once twice yet soon later first last next then together enough instead across against along around behind beside better best less least whole part back away far near
    got getting done being doing look looks looking need needs use used using let lets keep keeps kept put puts give gives given find finds found see seen saw way ways lot kind sort day days today year years
    der die das und oder ein eine einen einem einer ist sind war nicht mit von zu den dem des im auf für als auch es sie er ich wir ihr sich wie bei aus nach aber noch schon wenn dann dass weil kann muss haben hatte wird werden
    le la les et un une des est que qui dans pour pas sur avec plus mais comme cette sont être avoir fait nous vous
    el los las una del por para con que como pero más está son esto esta muy todo'''.split())


def words(s: str) -> list[str]:
    """In small letters.  Of scripts that put no space between their words, every two letters side by side."""
    wide = WIDE.findall(s)
    return [w.casefold() for w in WORD.findall(WIDE.sub(' ', s))] + [a + b for a, b in zip(wide, wide[1:])]


def plain(body: str) -> str:
    """A body without its marks: links show what they show, code counts as words."""
    s = library.LINK.sub(lambda m: ' ' + (m[4] or m[2].rsplit('/', 1)[-1]) + ' ', body)
    return re.sub(r'\]\([^)\s]*\)', '] ', s)


class Related:
    """The weight of a word grows with its rareness.  `notes`: {name: (words of the title, words of the body)}"""
    HEAVY = 28

    def __init__(self, notes: dict):
        n, seen = max(1, len(notes)), Counter()
        tells = lambda w: (len(w) > 3 or WIDE.match(w)) and w not in STOP and not w.isdigit()
        for t, b in notes.values():
            seen.update(set(t) | set(b))
        self.of, self.by, most = {}, {}, min(200, max(6, n // 25))          # a word in more than four of a hundred notes says nothing about one
        for name, (t, b) in notes.items():
            c = Counter(w for w in b if tells(w))
            for w in t:
                c[w] += 3 if tells(w) else 0
            v = {w: (1 + math.log(k)) * math.log((n + 1) / seen[w]) for w, k in c.items() if k and 2 <= seen[w] <= most}
            v = dict(heapq.nlargest(self.HEAVY, v.items(), key=lambda x: (x[1], x[0])))
            size = math.sqrt(sum(x * x for x in v.values())) or 1
            self.of[name] = {w: x / size for w, x in v.items()}
            for w in v:
                self.by.setdefault(w, []).append(name)

    def near(self, name: str, may=lambda other: True, most=3) -> list:
        """[(how near, other)], the nearest first."""
        got = Counter()
        for w, x in self.of.get(name, {}).items():
            for o in self.by[w]:
                if o != name:
                    got[o] += x * self.of[o][w]
        return [(round(s, 4), o) for o, s in sorted(got.items(), key=lambda x: (-x[1], x[0])) if may(o)][:most]

    def why(self, a: str, b: str, most=3) -> list[str]:
        """The words that weigh most in both."""
        x, y = self.of[a], self.of[b]
        return [w for w, _ in sorted(((w, x[w] * y[w]) for w in x if w in y), key=lambda p: (-p[1], p[0]))[:most]]


# ---- names and tags
def slug(s: str) -> str:
    s = unicodedata.normalize('NFKD', s.replace('ß', 'ss')).casefold()
    return re.sub(r'[\W_]+', '-', re.sub(r"['’\u0300-\u036f]", '', s)).strip('-')


def spellings(tags: Counter) -> dict:
    """{a spelling: the one that stands for it}.  The most used wins; `waves` and `wave` are one when both are in use."""
    groups = {}
    for t in tags:
        groups.setdefault(re.sub(r'[\s_]+', '-', unicodedata.normalize('NFKC', t).strip().casefold()), []).append(t)
    for f in [f for f in groups if len(f) > 4 and f.endswith('s') and not f.endswith('ss') and f[:-1] in groups]:
        groups[f[:-1]] += groups.pop(f)
    out = {}
    for ts in groups.values():
        best = min(ts, key=lambda t: (-tags[t], t != t.casefold(), t))
        out.update({t: best for t in ts if t != best})
    return out
