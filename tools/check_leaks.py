#!/usr/bin/env python3
"""The leak check: does anything in this repository belong to somebody's private house?

    python3 tools/check_leaks.py                      the files as they stand, and every version git remembers
    python3 tools/check_leaks.py --no-history         the files only
    python3 tools/check_leaks.py --private DIR        also the private words in DIR/words.txt (never part of this repository)

General rules need no list: addresses of a home network, home folders, e-mail addresses, keys and tokens, file kinds that
have no business here, files over the size limit, and Celina without her own licence.  Ends with 0 when nothing was found, 1 when something was, 2 when
the check itself could not run.  A finding names the file, the line and the rule; it never repeats a key.
"""
import argparse, fnmatch, hashlib, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIMIT = 1024 * 1024
BIG = {'web/vendor/three/three.core.js': 2 * 1024 * 1024, 'web/vendor/three/three.module.js': 2 * 1024 * 1024}      # the 3D library, as its makers ship it
FIGURES, FIGURE = re.compile(r'packs/[a-z0-9-]+/personas/[a-z0-9_-]+/figure/[\w.-]+'), 26 * 1024 * 1024
KINDS = {'.js', '.mjs', '.cjs', '.css', '.html', '.json', '.md', '.txt', '.toml', '.yaml', '.yml', '.py', '.sh', '.svg', '.woff2', '.png', '.webp', '.jpg', '.glb', '.bin', ''}
BINARY = {'.woff2', '.png', '.webp', '.jpg', '.glb', '.bin'}
NAMES = re.compile(r'(^|/)(\.env[^/]*|\.token|\.chat-token|\.proxy-secret|config\.env|auth\.json|id_[a-z0-9]+|settings\.toml|[^/]*\.(key|pem|p12|sqlite|db|jsonl))$|(^|/)(secrets?|data)/', re.I)

RULES = [
    ('an address of a home network', re.compile(r'(?<![\d.])(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})(?![\d.])')),
    ('a home folder', re.compile(r'(?:/home/|/Users/|[A-Z]:\\Users\\)(?!you\b|name\b|\*|<)[A-Za-z0-9._-]+')),
    ('an e-mail address', re.compile(r'[A-Za-z0-9._%+-]+@(?!example\.)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}')),
    ('a private key', re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----')),
    ('a key or token', re.compile(r'\b(?:sk-(?:ant-|proj-|or-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|hf_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,})')),
    ('a value that looks like a secret', re.compile(r'''(?i)\b(?:api[_-]?key|token|secret|password|passwd)\b["']?\s*[:=]\s*["'][A-Za-z0-9+/_=-]{16,}["']''')),
]
# Addresses that are meant to be seen: the author line of the commits, and the credit in their last line.
MAIL_OK = re.compile(r'@users\.noreply\.github\.com$|^noreply@anthropic\.com$', re.I)


class Word:
    """A rule for one plain word.  Most files do not hold it at all, and to see that is a hundred times quicker than the pattern."""

    def __init__(self, rx, text):
        self.rx, self.text = rx, text.lower()

    def search(self, text, low=None):
        return self.rx.search(text) if self.text in (low or text.lower()) else None

    def finditer(self, text, low=None):
        return self.rx.finditer(text) if self.text in (low or text.lower()) else ()


def private_rules(folder):
    """DIR/words.txt: one rule a line. `i:text` anywhere, any case; `w:Text` as a whole word, case as written; `r:pattern`."""
    out = []
    for n, line in enumerate((Path(folder) / 'words.txt').read_text('utf-8').splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        kind, _, text = line.partition(':')
        if kind == 'i':
            rx = re.compile(re.escape(text), re.I)
        elif kind == 'w':
            rx = re.compile(r'(?<![A-Za-z0-9])' + re.escape(text) + r'(?![A-Za-z0-9])')
        elif kind == 'r':
            rx = re.compile(text)
        else:
            raise SystemExit(f'words.txt line {n}: begins with i:, w: or r:')
        rx = Word(rx, text) if kind in 'iw' else rx                 # (a plain word is looked for the quick way first)
        out.append((f'a private word (line {n} of the list)', rx))
    if not out:
        raise SystemExit('words.txt holds no rule')
    return out


def exceptions(folder):
    """DIR/exceptions.txt: `<path pattern>\t<text>`: this exact text may stand in this file, for a reason told in a comment there."""
    f = Path(folder) / 'exceptions.txt'
    rows = [ln.split('\t', 1) for ln in f.read_text('utf-8').splitlines() if ln.strip() and not ln.startswith('#')] if f.is_file() else []
    return [(a.strip(), b) for a, b in rows]


def scan(path, data, rules, allowed=()):
    """Findings in one file: [(line, rule, shown)]."""
    out, kind = [], os.path.splitext(path)[1].lower()
    if kind not in KINDS:
        out.append((0, f'a kind of file that is not on the list ({kind})', ''))
    if NAMES.search(path):
        out.append((0, 'a name that is kept for private things', ''))
    if len(data) > (FIGURE if FIGURES.fullmatch(path) else BIG.get(path, LIMIT)):
        out.append((0, f'larger than the limit ({len(data) // 1024} KiB)', ''))
    words = b''
    if kind == '.glb' and data[:4] == b'glTF':                            # what a figure says in words is read like any other text; the rest are numbers
        n = int.from_bytes(data[12:16], 'little')
        words, data = data[20:20 + n], data[20 + n:]
    if kind in BINARY:
        for m in re.finditer(rb'(?:/home/|/Users/)[A-Za-z0-9._-]+|<x:xmpmeta|\bExif\x00', data):
            out.append((0, 'text about its maker inside a picture or font', ''))
            break
        if not words:
            return out
        data = words
    text = data.decode('utf-8', 'replace')
    for who, okay in allowed:
        if fnmatch.fnmatch(path, who):
            text = text.replace(okay, '\u2426' * len(okay))
    for name, rx in [('a private word in a file name', r) for _, r in rules[len(RULES):]]:
        if rx.search(path):
            out.append((0, name, ''))
    low = text.lower()
    for name, rx in rules:
        for m in rx.finditer(text, low) if isinstance(rx, Word) else rx.finditer(text):
            hit = m.group(0)
            if name == 'an e-mail address' and MAIL_OK.search(hit):
                continue
            line = text.count('\n', 0, m.start()) + 1
            out.append((line, name, '' if 'key' in name or 'secret' in name else hit[:60]))
    return out


def guests(names):
    """Celina belongs to AEON-7 and is a guest here: she is in only with her own licence, and nothing of hers lies outside her folder and the pictures that licence names."""
    out, home = [], re.compile(r'(packs/[a-z0-9-]+/personas/celina)/(.+)')
    read = lambda n: (ROOT / n).read_text('utf-8', 'replace') if (ROOT / n).is_file() else ''
    folders = {m.group(1) for n in names if (m := home.fullmatch(n))}
    named = {m for d in folders for m in re.findall(r'[\w-]+(?:/[\w-]+)*\.webp', read(d + '/LICENSE'))}
    for d in sorted(folders):
        if not read(d + '/LICENSE').startswith('The Celina Licence'):
            out.append((d + '/LICENSE', 0, 'Celina without a licence of her own', ''))
        if (d + '/figure/figure.json') in names and not re.search(r'"licence": "Celina Licence', read(d + '/figure/figure.json')):
            out.append((d + '/figure/figure.json', 0, 'a label that gives Celina away under another licence', ''))
    for n in names:
        if 'celina' in n.lower() and not home.fullmatch(n) and n not in named:
            out.append((n, 0, 'something of Celina outside what her licence names', ''))
        elif n.endswith('figure.json') and not home.fullmatch(n) and re.search(r'"persona": "celina"', read(n)):
            out.append((n, 0, "Celina's figure in another place", ''))
    return out


def git(*a, **k):
    return subprocess.run(['git', '-C', str(ROOT), *a], check=True, capture_output=True, **k).stdout


def files():
    """Every file git holds or would take: tracked and new, never what .gitignore keeps out."""
    names = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').decode().split('\0')
    return sorted({n for n in names if n and (ROOT / n).is_file()})


def history(known=frozenset()):
    """Every version of every file, and every commit's own words: (id, name, bytes).  `known`: what was read a moment ago, as (id, name)."""
    if subprocess.run(['git', '-C', str(ROOT), 'rev-parse', '-q', '--verify', 'HEAD'], capture_output=True).returncode:
        return
    rows = {tuple(row.partition(' ')[::2]) for row in git('rev-list', '--objects', '--all').decode().splitlines()}
    rows = sorted((name, sha) for sha, name in rows if name and (sha, name) not in known)
    with subprocess.Popen(['git', '-C', str(ROOT), 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as p:
        for name, sha in rows:
            p.stdin.write(sha.encode() + b'\n')
            p.stdin.flush()
            _, kind, size = p.stdout.readline().split()
            data = p.stdout.read(int(size) + 1)[:-1]
            if kind == b'blob':
                yield sha[:10], name, data
        p.stdin.close()
    for sha in git('rev-list', '--all').decode().split():
        yield sha[:10], '(commit message)', git('show', '-s', '--format=%an%n%ae%n%cn%n%ce%n%B', sha)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--private', metavar='DIR', default=os.environ.get('TEMPLE_PRIVATE_WORDS'))
    ap.add_argument('--no-history', action='store_true')
    a = ap.parse_args()
    rules, allowed = list(RULES), []
    if a.private:
        rules += private_rules(a.private)
        allowed = exceptions(a.private)
    found, n, blobs, known = [], 0, 0, set()
    for name in files():
        n += 1
        data = (ROOT / name).read_bytes()
        known.add((hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest(), name))          # the id git gives to these very bytes
        found += [(name, *f) for f in scan(name, data, rules, allowed)]
    found += guests([name for name in files()])
    if not a.no_history:
        for sha, name, data in history(known):
            blobs += 1
            found += [(f'{name} in {sha}', *f) for f in scan(name, data, rules, allowed)]
    for name, line, rule, shown in found:
        print(f'{name}:{line}: {rule}{": " + shown if shown else ""}')
    print(f'{len(found)} found in {n} files' + ('' if a.no_history else f' and {blobs} older pieces of history') + f', {len(rules)} rules' + ('' if a.private else ' (the general ones only: no private list was given)') + '.')
    return 1 if found else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except subprocess.CalledProcessError as e:
        print('git did not answer:', e.stderr.decode()[:300], file=sys.stderr)
        sys.exit(2)
