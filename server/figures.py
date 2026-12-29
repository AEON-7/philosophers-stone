"""Living figures and temples of their own, both optional (docs/FIGURES.md, docs/REALMS.md).  They lie beside persona.toml:

    <the persona's folder>/figure/figure.json      which files belong to the figure, their sizes, who made it, what it may be used for
    <the persona's folder>/figure/*.glb, *.bin     the body, the walk, the hair, the clothes
    <the persona's folder>/temple.json             the building and the land of a temple of their own
    <the persona's folder>/LICENSE                 only for somebody who is not under the licence of the project

Only what figure.json names, with the size it says, is given out: a half copied figure is no figure, and the statue stays."""
from __future__ import annotations

import json
import re

NAME = re.compile(r'[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}')
KINDS = {'.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.json': 'application/json; charset=utf-8'}
CARD, MANIFEST, MOST = 16_384, 262_144, 64 * 1024 * 1024


def _read(f, most: int) -> dict:
    try:
        d = json.loads(f.read_text('utf-8')) if f.stat().st_size <= most else None
    except (OSError, ValueError, RecursionError):
        d = None
    return d if isinstance(d, dict) else {}


class Figures:
    def __init__(self, personas):
        self.personas, self._seen = personas, {}

    def label(self, pid: str) -> dict:
        """figure.json of one persona, read again when it changes; {} when there is none."""
        p = self.personas.get(pid)
        f = p and p['folder'] / 'figure' / 'figure.json'
        try:
            st = f.stat()
        except (OSError, AttributeError):
            return {}
        key, had = (str(f), st.st_mtime_ns, st.st_size), self._seen.get(pid)
        if not had or had[0] != key:
            had = self._seen[pid] = key, _read(f, MANIFEST)
        return had[1]

    def file(self, pid: str, name: str):
        """(path, kind) of one file of a figure, or None."""
        files, p = self.label(pid).get('files'), self.personas.get(pid)
        if not p or not isinstance(files, dict) or not NAME.fullmatch(name) or '..' in name:
            return None
        f = p['folder'] / 'figure' / name
        if name == 'figure.json':
            return f, KINDS['.json']
        said = files.get(name)
        try:
            whole = isinstance(said, dict) and not f.is_symlink() and f.is_file() and f.stat().st_size == said.get('bytes') <= MOST
        except (OSError, TypeError):
            whole = False
        return (f, KINDS[f.suffix]) if whole and f.suffix in KINDS else None

    def all(self) -> dict:
        """{id: {open: 'public'}} of everybody whose figure is whole."""
        return {pid: {'open': 'public'} for pid in self.personas.all() if (files := self.label(pid).get('files')) and 'figure.glb' in files and all(self.file(pid, n) for n in files)}

    def credits(self) -> list[tuple[str, dict]]:
        return [(self.personas.get(pid)['name'], {**self.label(pid), 'text': f'/licence/{pid}' if self.licence(pid) else ''}) for pid in self.all()]

    def licence(self, pid: str):
        """The file LICENSE beside a persona that has a licence of its own, or None."""
        p = self.personas.get(pid)
        f = p and p['folder'] / 'LICENSE'
        return f if f and f.is_file() and not f.is_symlink() and f.stat().st_size <= MANIFEST else None

    def temple(self, pid: str) -> dict | None:
        """The card of a temple of their own.  The page reads its words against its own vocabulary; here only the outline is checked."""
        p = self.personas.get(pid)
        d = _read(p['folder'] / 'temple.json', CARD) if p else {}
        return {**d, 'persona': pid} if d.get('spec') == 'temple-card/1' else None
