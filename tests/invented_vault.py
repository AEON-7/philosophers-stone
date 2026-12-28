#!/usr/bin/env python3
"""A folder of notes for the tests of the Grand Library:   python3 tests/invented_vault.py FOLDER [HOW MANY DAYS]

Everything in it is made up: the notes of somebody who keeps a garden and repairs clocks.  It holds what a real folder may hold: names with spaces,
heads and none, a series in parts, links by name, by path, with other words and to nowhere, pictures, code that looks like a page, a hidden folder,
templates, two notes of one name, and links in the file system that lead out of it."""
from __future__ import annotations

import struct
import sys
import zlib
from pathlib import Path

PLANTS = ('Quince', 'Sea holly', 'Black kale', 'Winter savory', 'Medlar', 'Lovage', 'Teasel', 'Salsify', 'Good King Henry', 'Skirret')
CLOCKS = ('The clock with one hand', 'The clock that runs backwards', 'The kitchen clock', 'The station clock', 'The clock without a face')


def png(w=48, h=32) -> bytes:
    raw = b''.join(b'\0' + bytes(v for x in range(w) for v in (60 + x * 3, 120 + y * 3, 70)) for y in range(h))
    part = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(raw)) + part(b'IEND', b'')


def make(root, days=40) -> Path:
    root = Path(root)

    def note(rel, text):
        f = root / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, 'utf-8')
    note('Start here.md', 'Two things I look after: [[The garden in one page|the garden]] and [[Clocks]]. What I wanted to write about is [[A note that was never written]].\n')
    note('Clocks.md', '# Clocks\n\n' + '\n'.join(f'- [[{c}]]' for c in CLOCKS) + '\n')
    for i, c in enumerate(CLOCKS):
        note(f'Workshop/{c}.md', f'---\ntags: [clock, repair]\ncreated: 2026-0{i + 3}-11\n---\n\nIt came in on a wet morning. What was wrong with it is told in [[Log#{c}|the log]].\n\n> A clock is a promise that somebody has to keep winding.\n')
    note('Workshop/Log.md', '# The log of the workshop\n\n' + '\n\n'.join(f'## {c}\n\nCleaned, oiled, and it went.' for c in CLOCKS))
    note('Garden/Log.md', '# The log of the garden\n\nFrost until April. See [[Quince]] and [the beds](../Garden/Beds.md).\n')
    note('Garden/Beds.md', '| Bed | What grows there |\n|---|---|\n| north | [[Medlar]] |\n| south | [[Lovage\\|lovage, too much of it]] |\n\nThe watering can hangs where `[[it always hangs]]`.\n')
    note('Garden/The garden in one page.md', '---\ntitle: "The garden, in one page"\ntype: map\nrelated: ["[[Beds]]", "[[Log]]"]\n---\n\n![[plan of the beds.png]]\n\n*North* is where the wall is. **South** is where the cat is.\n\n1. Look first.\n2. Then water.\n\n'
         '```\n<b>plain</b> [[Quince]]\n```\n\n<img src=x onerror="window.__broken=1"><script>window.__broken=2</script> [bad](javascript:window.__broken=3) [far](https://example.org/far) ![far](https://example.org/far.png)\n')
    for i, p in enumerate(PLANTS):
        note(f'Garden/Plants/{p}.md', f'---\ntype: plant\ntags: garden, {p.split()[0].lower()}\ndate: 2026-05-{i + 1:02d}\n---\n\n{p} wants patience' + (' and nothing else' if i % 2 else f', and stands beside [[{PLANTS[(i + 3) % 10]}]]') + f'. {"The word is quillfrost. " if i == 4 else ""}\n')
    for i in range(1, days + 1):
        note(f'Days/{2026}-{(i - 1) // 28 + 1:02d}-{(i - 1) % 28 + 1:02d}.md', f'---\ncreated: 2026-{(i - 1) // 28 + 1:02d}-{(i - 1) % 28 + 1:02d}\n---\n\nDay {i}. ' + ('Rain; the workshop. [[' + CLOCKS[i % 5] + ']]' if i % 3 else 'Sun; the garden. [[' + PLANTS[i % 10] + ']]') + '\n')
    for i in range(1, 13):
        note(f'Reading/The slow repair {i}.md', f'---\ntitle: "The slow repair, {i}"\nseries: "The slow repair"\npart: {i}\n---\n\nPart {i} of a book that nobody wrote. It goes on about springs.\n')
    note('Letters/To somebody who lives here.md', '---\npersona: tobren\n---\n\nThis one belongs on a shelf of its own.\n')
    (root / 'Garden/pictures').mkdir(parents=True, exist_ok=True)
    (root / 'Garden/pictures/plan of the beds.png').write_bytes(png())
    note('Templates/Day.md', '---\ncreated: {{date}}\n---\n')
    note('.obsidian/workspace.md', 'hidden word: mothglass\n')
    outside = root.parent / (root.name + '-outside')
    outside.mkdir(exist_ok=True)
    (outside / 'out.md').write_text('outside word: mothglass\n', 'utf-8')
    for name, to in (('Elsewhere', outside), ('Garden/borrowed.md', outside / 'out.md')):
        if not (root / name).is_symlink():
            (root / name).symlink_to(to)
    return root


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    print(make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 40))
