#!/usr/bin/env python3
"""Bring the platform over from the house where it is built, like for like, and nothing else.

    python3 tools/export/export.py --source REPO --tag vX.Y.Z --private DIR            look: what would change here
    python3 tools/export/export.py --source REPO --tag vX.Y.Z --private DIR --apply    write the files, run the checks, show the difference, stop

It reads one tag of the source with `git cat-file` (never its working tree, never a checkout there), takes only what
`allow.txt` names, applies the change list, and writes.  It commits nothing and sends nothing: a person reads the
difference and decides.

DIR stays outside this repository, because its lists name private things:
    words.txt       what may never appear here            (tools/check_leaks.py reads it)
    exceptions.txt  single texts that may, each in one file
    changes.toml    [[change]] file, count, from, to: what must read differently here.  A change that does not fit the
                    source any more stops the tool: that is how one learns that the original moved on.

Every line in changes.toml is a debt: when the source itself no longer needs it, take it out.
"""
import argparse, difflib, fnmatch, hashlib, json, posixpath, re, subprocess, sys, tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
MANIFEST = HERE / 'manifest.json'
IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|new URL\(\s*)(['"`])(\.{1,2}/[^'"`$]+)\1""")
# Parts the platform asks for only where the server has them switched on, which this edition's does not (talks of several, the workshop, the great table of missions).  Each asks first and does without.
LATER = {'web/js/ui/circle.js', 'web/js/ui/dreams.js', 'web/js/ui/reader.js', 'web/js/ui/workshop.js', 'web/js/ui/warroom-page.js', 'web/js/figure/circle.js', 'web/js/figure/circle-rules.js',
         'web/js/world/places/proof/sample.js'}


def die(msg):
    print('STOPPED: ' + msg, file=sys.stderr)
    sys.exit(1)


class Source:
    def __init__(self, repo, tag):
        self.repo, self.tag = str(repo), tag
        self.commit = self.git('rev-parse', '--verify', tag + '^{commit}').decode().strip()
        self.blobs = {}
        for row in self.git('ls-tree', '-r', '-z', self.commit).decode().split('\0'):
            if row:
                meta, name = row.split('\t', 1)
                mode, kind, sha = meta.split()
                if kind == 'blob' and mode in ('100644', '100755'):            # no links, no submodules
                    self.blobs[name] = sha

    def git(self, *a):
        r = subprocess.run(['git', '-C', self.repo, *a], capture_output=True)
        if r.returncode:
            die('the source does not answer: ' + r.stderr.decode()[:200])
        return r.stdout

    def read(self, name):
        return self.git('cat-file', 'blob', self.blobs[name])


def allow(src):
    copy, own = [], []
    for n, line in enumerate((HERE / 'allow.txt').read_text('utf-8').splitlines(), 1):
        line = line.split('#')[0].strip()
        if not line:
            continue
        word, _, pat = line.partition(' ')
        pat = pat.strip()
        if word == 'own':
            own.append(pat)
            continue
        if word != 'copy':
            die(f'allow.txt line {n}: begins with copy or own')
        rx = re.compile(re.escape(pat).replace(r'\*', '[^/]*') + r'\Z')
        hit = [f for f in src.blobs if rx.match(f)]
        if not hit:
            die(f'allow.txt line {n}: nothing in {src.tag} is called {pat}')
        copy += hit
    twice = set(copy) & set(own)
    if twice:
        die('both copied and our own: ' + ', '.join(sorted(twice)))
    return sorted(set(copy)), sorted(set(own))


def changes(private):
    rows = tomllib.loads((private / 'changes.toml').read_text('utf-8')).get('change', [])
    out = {}
    for r in rows:
        out.setdefault(r['file'], []).append(r)
    return out


def changed(name, text, rows):
    for r in rows:
        a, b, want = r['from'].strip('\n'), r['to'].strip('\n'), r.get('count', 1)
        n = text.count(a)
        if n != want:
            die(f'{name}: a change expects its text {want} times and finds it {n} times. It begins: {a[:90]!r}')
        text = text.replace(a, b)
    return text


def missing(names):
    """Imports that lead to nothing here."""
    out = []
    for f in names:
        if f.endswith('.js') and not f.startswith('web/vendor/'):
            for m in IMPORT.finditer((ROOT / f).read_text('utf-8')):
                to = posixpath.normpath(posixpath.join(posixpath.dirname(f), m.group(2).split('?')[0]))
                if not (ROOT / to).exists() and to not in LATER:
                    out.append(f'{f} asks for {to}')
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--source', required=True, type=Path)
    ap.add_argument('--tag', required=True)
    ap.add_argument('--private', required=True, type=Path)
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--diff', action='store_true', help='print every changed line, not only the names')
    a = ap.parse_args()
    if ROOT in [a.private.resolve(), *a.private.resolve().parents]:
        die('the private lists may not lie inside this repository')
    if not re.fullmatch(r'v\d+\.\d+\.\d+', a.tag):
        die('a release tag is wanted, like v1.2.3')
    src = Source(a.source, a.tag)
    copy, own = allow(src)
    todo = changes(a.private)
    # A former copy now maintained here no longer receives source rewrites.
    # Report obsolete entries without printing any of their private text.
    for f in sorted(set(todo).intersection(own)):
        print(f'  locally maintained; remove the obsolete changes.toml entry for {f}')
        del todo[f]
    stray = [f for f in todo if f not in copy]
    if stray:
        die('changes.toml names files that are not copied: ' + ', '.join(stray))
    old = json.loads(MANIFEST.read_text()) if MANIFEST.is_file() else {'copied': {}, 'own': {}}
    sha = lambda b: hashlib.sha256(b).hexdigest()[:16]

    new, record = {}, {}
    for f in copy:
        data = src.read(f)
        from_ = sha(data)
        if f in todo:
            data = changed(f, data.decode('utf-8'), todo[f]).encode('utf-8')
        new[f] = data
        record[f] = {'from': from_, 'here': sha(data)}

    # a file that somebody edited here by hand would be lost: say so and stop
    edited = [f for f, r in old['copied'].items() if f not in own and (ROOT / f).is_file() and sha((ROOT / f).read_bytes()) != r['here']]
    if edited:
        die('edited here since the last time (put the change at the source, or into the change list): ' + ', '.join(edited))
    gone = [f for f in old['copied'] if f not in new and f not in own and (ROOT / f).is_file()]
    fresh = [f for f in new if not (ROOT / f).is_file()]
    other = [f for f in new if (ROOT / f).is_file() and (ROOT / f).read_bytes() != new[f]]
    moved = []
    owns = {}
    for f in own:
        now = sha(src.read(f)) if f in src.blobs else None
        was = old['own'].get(f)
        owns[f] = now
        if f in old['own'] and was != now:
            moved.append(f)
        if not (ROOT / f).is_file():
            print(f'  our own file is still to be written: {f}')

    print(f'{src.tag}: {len(copy)} files allowed ({sum(map(len, new.values())) // 1024} KiB), {len(todo)} of them changed on the way by {sum(map(len, todo.values()))} entries.')
    for word, names in (('new', fresh), ('changed', other), ('no longer allowed', gone)):
        if names:
            print(f'{word}: {len(names)}')
            for f in names[:400]:
                print('  ' + f)
    if moved:
        print('The originals of files we keep our own version of have changed; look whether ours should follow:')
        for f in moved:
            print('  ' + f)
    if a.diff:
        for f in other:
            try:
                sys.stdout.writelines(difflib.unified_diff((ROOT / f).read_text('utf-8').splitlines(1), new[f].decode('utf-8').splitlines(1), 'here/' + f, 'new/' + f, n=1))
            except UnicodeDecodeError:
                print(f'  (not text: {f})')
    if not a.apply:
        print('Nothing was written. Add --apply to write.')
        return 0

    for f in gone:
        (ROOT / f).unlink()
    for f, data in new.items():
        p = ROOT / f
        p.parent.mkdir(parents=True, exist_ok=True)
        if not p.is_file() or p.read_bytes() != data:
            p.write_bytes(data)
    MANIFEST.write_text(json.dumps({'tag': src.tag, 'copied': record, 'own': owns}, indent=1, sort_keys=True) + '\n')

    bad = 0
    lost = missing([f for f in new] + [f for f in own if (ROOT / f).is_file()])
    if lost:
        bad = 1
        print(f'IMPORTS THAT LEAD NOWHERE: {len(lost)}')
        for x in lost:
            print('  ' + x)
    r = subprocess.run([sys.executable, str(ROOT / 'tools/check_leaks.py'), '--private', str(a.private)])
    bad = bad or r.returncode
    subprocess.run(['git', '-C', str(ROOT), 'status', '--short', '--untracked-files=normal'])
    print('CHECKS FAILED: do not commit this.' if bad else 'Checks passed. Read `git diff` before you commit; this tool never does.')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
