"""Build the offline sky from the public-domain BSC.json edition (see THIRD-PARTY.md).

    python3 -I tools/bake-stars.py < BSC.json

No network or world data is needed by the game. Only numerical measurements and
an estimated colour enter the GPU data; the labels and constellation lines are local.
"""
import hashlib
import json
import math
from pathlib import Path
import re
import struct
import sys

OUT = Path(__file__).resolve().parents[1] / 'web/assets/thoth'
SHA = 'f2a09b88b55d1d6159b510fdbf378e4ca1705944c6a78599682b0c89e985d5ab'


def angle(text):
    a, b, c = map(float, text.lstrip('+-').split(':'))
    return (-1 if text.startswith('-') else 1) * (a + b / 60 + c / 3600)


def colour(spectral):
    # Approximate B-V by spectral class; 255 is the renderer's unknown colour.
    m = re.search(r'([OBAFGKM])(\d?)', spectral)
    if not m:
        return 255
    i = 'OBAFGKM'.index(m[1])
    scale = [-0.33, -0.30, 0, 0.30, 0.58, 0.82, 1.42, 1.95]
    bv = scale[i] + (scale[i + 1] - scale[i]) * int(m[2] or 0) / 10
    return round((1 + bv) * 50)


def point(ra, dec):
    a, d = math.radians(ra), math.radians(dec)
    return math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d)


def bake(raw):
    raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError('Unexpected star catalogue. Check the pinned edition in THIRD-PARTY.md.')
    rows = []
    for r in json.loads(raw):
        ra, dec = angle(r['RA']) * 15, angle(r['DEC'])
        mag = float(r['MAG'])
        if r['Epoch'] != 2000 or not (0 <= ra < 360 and -90 <= dec <= 90 and -2 <= mag <= 8.2):
            raise ValueError('Unexpected star coordinates or magnitude')
        rows.append((mag, ra, dec, float(r['RA PM']), float(r['DEC PM']), colour(r['Title HD'])))
    rows.sort()
    named = []
    for name, ra, dec, *_ in json.loads((OUT / 'stars.json').read_text())['stars']:
        p = point(ra, dec)
        i = next((i for i, s in enumerate(rows) if abs(s[2] - dec) < .2 and
                  math.dist(p, point(s[1], s[2])) < 2 * math.sin(math.radians(.06))), None)
        if i is None or i in named:
            raise ValueError('Unmatched or duplicate star: ' + name)
        named.append(i)

    # STAR header and column order read by star-list.js. The low tier reads the bright prefix.
    mag, ra, dec, east, north, bv = zip(*rows)
    n = len(rows)
    out = struct.pack('<4sIII', b'STAR', n, sum(m <= 5 for m in mag), len(named))
    out += struct.pack(f'<{n}H', *(round(a / 360 * 65536) % 65536 for a in ra))
    out += struct.pack(f'<{n}h', *(round(d / 90 * 32767) for d in dec))
    for motion in (east, north):
        out += struct.pack(f'<{n}h', *(round(v * 1000) for v in motion))
    out += bytes(round((m + 2) * 25) for m in mag) + bytes(bv)
    out += struct.pack(f'<{len(named)}H', *named)
    (OUT / 'stars-all.bin').write_bytes(out)
    print(f'{n} stars, {len(named)} named, {len(out)} bytes')


if __name__ == '__main__':
    bake(sys.stdin.buffer.read())
