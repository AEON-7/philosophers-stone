"""What the ear writes down, with the names of this world's personas spelled as this world spells them.

Speech recognition hears a name rightly and writes it the way most people do: "Tobrin" for a Tobren, "Tezla" for a Tesla.  There is no list of names here: whoever
lives in the world is looked at each time, and a word is put right only when it SOUNDS like one of their names.  One that sounds different (Pluto for Plato, Christine
for Christina) is somebody else and stays, and so does a full name of somebody else (Marten Smith for a Martin).  Words that a person types are never touched."""
from __future__ import annotations

import re
import unicodedata

# letters -> how they sound, the longest first.  Coarse on purpose, and made for English and names; it only ever compares two spellings with each other.
SOUNDS = [('sch', 'S'), ('chr', 'kr'), ('tch', 'C'), ('sh', 'S'), ('ch', 'C'), ('ph', 'f'), ('th', 't'), ('gh', ''), ('ck', 'k'), ('wh', 'w'), ('qu', 'kw'), ('kn', 'n'), ('ce', 'se'), ('ci', 'si'), ('cy', 'si'), ('ge', 'je'), ('gi', 'ji'), ('gy', 'ji'),
          ('ee', 'i'), ('ea', 'i'), ('ie', 'i'), ('ei', 'e'), ('ey', 'e'), ('ai', 'e'), ('ay', 'e'), ('oo', 'u'), ('ou', 'u'), ('au', 'o'), ('aw', 'o'), ('oa', 'o'), ('c', 'k'), ('q', 'k'), ('x', 'ks'), ('z', 's'), ('v', 'v'), ('y', 'i')]
WORD = re.compile(r"(?<![\w-])([^\W\d_]{4,30})(?![\w-])")
KIN = ({'a', 'e', 'i'}, {'o', 'u'})                       # vowels that are easily taken for each other


def sound(word: str) -> str:
    w = ''.join(c for c in unicodedata.normalize('NFKD', word.lower()) if c.isalpha() and not unicodedata.combining(c))
    w = re.sub(r'([a-z])\1', lambda m: m[0] if m[1] in 'eo' else m[1], w)
    w = re.sub(r'(?<=[^aeiouy])e$', '', w)                # (a silent e at the end)
    w = re.sub(r'(?<=[aeiou])h$', '', w)                  # (Sarah)
    out, i = '', 0
    while i < len(w):
        a, b = next(((a, b) for a, b in SOUNDS if w.startswith(a, i)), (w[i], w[i]))
        if len(a) == 2 and a[0] in 'cg' and a[1] in 'eiy':       # only the first letter is spent: what follows still belongs to its own sound
            a, b = a[0], b[0]
        out, i = out + b, i + len(a)
    return re.sub(r'(.)\1', r'\1', out)


def alike(a: str, b: str) -> bool:
    """Do two sounds pass for one name?  The same consonants in the same places, and at most one vowel taken for its neighbour."""
    if len(a) != len(b):
        return False
    off = [(x, y) for x, y in zip(a, b) if x != y]
    return len(off) <= 1 and all(any(x in k and y in k for k in KIN) for x, y in off)


def names_of(personas) -> dict[str, str]:
    """{sound: the word as it is spelled here}: every word of their names that is long enough to be known by its sound.  Two that sound alike name nobody."""
    out: dict = {}
    for p in personas:
        for word in WORD.findall(' '.join([p['name'], p.get('short') or '', *(p.get('called') or ())])):
            s = sound(word)
            if len(word) >= 5 and len(re.findall('[^aeiou]', s)) >= 3 or len(word) >= 6 and len(re.findall('[^aeiou]', s)) >= 2:
                out[s] = word if out.get(s, word) == word else ''
    return {s: w for s, w in out.items() if w}


def names(text: str, personas) -> str:
    known = names_of(personas)
    spelled = {w.lower() for w in known.values()} | {w.lower() for p in personas for w in re.findall(r'[^\W\d_]+', p['name'])}
    plain = text == text.lower()                          # an ear that writes no capital letters at all

    def right(m):
        w = m[1]
        if w.lower() in spelled or not (plain or w[0].isupper()):
            return w
        after = re.match(r"\s+([A-Z][^\W\d_]+)", text[m.end():])
        if after and after[1].lower() not in spelled:     # the full name of somebody else
            return w
        for own, end in ((w, ''), *(((w[:-1], 's'),) if w.endswith('s') else ())):               # (Tobrins)
            s = sound(own)
            fit = {x for k, x in known.items() if alike(k, s)}
            if len(fit) == 1:
                name = fit.pop() + end
                return name.upper() if w.isupper() and len(w) > 1 else name
        return w
    return WORD.sub(right, text)
