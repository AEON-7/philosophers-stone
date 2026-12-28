"""World packs: one folder for each persona, checked by packs/persona.schema.json.

    packs/<pack>/personas/<id>/persona.toml     the description         corpus/*.txt, *.md    what they know and wrote
    data/personas/<id>/...                      your own, the same form; one of the same name takes the place of a pack's
"""
from __future__ import annotations

import json
import re
import tomllib
from pathlib import Path

from .settings import ROOT, toml

PACKS = ROOT / 'packs'
ID = re.compile(r'^[a-z0-9][a-z0-9_-]{0,39}$')
SCHEMA = json.loads((PACKS / 'persona.schema.json').read_text('utf-8'))
ARCHS = SCHEMA['properties']['look']['properties']['arch']['enum']
TEXTS, MAX_TEXT = ('.txt', '.md'), 4_000_000
KINDS = {'object': dict, 'array': list, 'string': str, 'number': (int, float), 'integer': int, 'boolean': bool}


def faults(v, schema: dict, at='') -> list[str]:
    """What in `v` does not keep to the schema, in plain words.  The few words of JSON Schema that our file uses."""
    name, out = at or 'the file', []
    kind = schema.get('type')
    if kind and (not isinstance(v, KINDS[kind]) or (isinstance(v, bool) and kind != 'boolean')):
        return [f'{name}: should be {dict(object="a table", array="a list", string="text", number="a number", integer="a whole number", boolean="true or false")[kind]}']
    if 'enum' in schema and v not in schema['enum']:
        out.append(f'{name}: one of {", ".join(map(str, schema["enum"]))}')
    if isinstance(v, str):
        if len(v.strip()) < schema.get('minLength', 0):
            out.append(f'{name}: too short' if v.strip() else f'{name}: is empty')
        if len(v) > schema.get('maxLength', len(v)):
            out.append(f'{name}: longer than {schema["maxLength"]} characters')
        if 'pattern' in schema and not re.search(schema['pattern'], v):
            out.append(f'{name}: small letters, digits and - only')
    if isinstance(v, (int, float)) and not (schema.get('minimum', v) <= v <= schema.get('maximum', v)):
        out.append(f'{name}: from {schema["minimum"]} to {schema["maximum"]}')
    if isinstance(v, list):
        if len(v) > schema.get('maxItems', len(v)):
            out.append(f'{name}: {schema["maxItems"]} at most')
        for i, x in enumerate(v):
            out += faults(x, schema.get('items', {}), f'{at} {i + 1}'.strip())
    if isinstance(v, dict):
        known = schema.get('properties', {})
        out += [f'{at + "." if at else ""}{k}: is missing' for k in schema.get('required', []) if k not in v]
        for k, x in v.items():
            if k in known:
                out += faults(x, known[k], f'{at}.{k}' if at else k)
            elif schema.get('additionalProperties') is False:
                out.append(f'{at + "." if at else ""}{k}: nobody knows this word')
    return out


class Personas:
    """Everybody who lives here, read again when a file changes."""

    def __init__(self, settings):
        self.settings = settings
        self._seen, self._all, self.faults = None, {}, []

    def folders(self):
        for pack in self.settings.get('world', 'packs'):
            base = PACKS / str(pack)
            if ID.match(str(pack)) and (base / 'personas').is_dir():
                yield from sorted(p for p in (base / 'personas').iterdir() if p.is_dir())
        own = self.settings.data / 'personas'
        if own.is_dir():
            yield from sorted(p for p in own.iterdir() if p.is_dir())

    def all(self) -> dict[str, dict]:
        """{ id: persona } in the order in which they came."""
        folders = list(self.folders())
        seen = []
        for d in folders:
            for f in [d / 'persona.toml', *corpus_files(d)]:
                try:
                    st = f.stat()
                    seen.append((str(f), st.st_mtime_ns, st.st_size))
                except OSError:
                    seen.append((str(f), 0, 0))
        if seen != self._seen:
            found, wrong = {}, []
            for d in folders:
                p, bad = read(d)
                wrong += [f'{d.name}: {b}' for b in bad]
                if p:
                    found[p['id']] = p
            for i, p in enumerate(found.values()):
                look = p.setdefault('look', {})
                look.setdefault('hue', round((0.09 + i * 0.618034) % 1.0, 4))
                look.setdefault('arch', ARCHS[i % len(ARCHS)])
            self._seen, self._all, self.faults = seen, found, wrong
        return self._all

    def get(self, pid: str) -> dict | None:
        return self.all().get(pid)

    def add(self, given: dict, corpus: list[dict]) -> str:
        """Writes a new persona into data/personas and answers its id.  ValueError with plain words when something is wrong."""
        bad = faults(given, SCHEMA)
        if bad:
            raise ValueError('; '.join(bad))
        base = re.sub(r'[^a-z0-9]+', '-', given['name'].lower().translate(str.maketrans('äöüéèàáíóúñç', 'aoueeaaiounc'))).strip('-')[:32] or 'persona'
        pid, n = base, 1
        while pid in self.all() or pid == 'commons' or (self.settings.data / 'personas' / pid).exists():
            n += 1
            pid = f'{base}-{n}'
        files, total = [], 0
        for c in corpus:
            name = re.sub(r'[^\w .()-]+', '_', Path(str(c.get('name', ''))).name).strip(' .') or 'text.txt'
            text = str(c.get('text', ''))
            if Path(name).suffix.lower() not in TEXTS:
                raise ValueError(f'{name}: only .txt and .md files can be read as a corpus')
            total += len(text)
            files.append((name, text))
        if total > MAX_TEXT or len(files) > 60:
            raise ValueError('the corpus is too large: 60 files and 4 million letters at most')
        d = self.settings.data / 'personas' / pid
        (d / 'corpus').mkdir(parents=True)
        for name, text in files:
            (d / 'corpus' / name).write_text(text, 'utf-8')
        (d / 'persona.toml').write_text(write(given), 'utf-8')
        return pid


def corpus_files(d: Path) -> list[Path]:
    c = d / 'corpus'
    return sorted(f for f in c.rglob('*') if f.is_file() and not f.is_symlink() and f.suffix.lower() in TEXTS) if c.is_dir() else []


def read(d: Path) -> tuple[dict | None, list[str]]:
    if not ID.match(d.name) or d.name == 'commons':
        return None, ['the folder’s name is the id: small letters, digits, - and _']
    try:
        p = tomllib.loads((d / 'persona.toml').read_text('utf-8'))
    except OSError:
        return None, ['persona.toml is missing']
    except (tomllib.TOMLDecodeError, UnicodeDecodeError) as e:
        return None, [f'persona.toml could not be read: {e}']
    bad = faults(p, SCHEMA)
    if bad:
        return None, bad
    return {**p, 'id': d.name, 'folder': d, 'corpus': corpus_files(d)}, []


def write(p: dict) -> str:
    """A persona as a file that a person can go on writing."""
    long = lambda s: '"""\n' + s.replace('\\', '\\\\').replace('"""', '""\\"').strip() + '\n"""'
    out = [f'{k} = {long(p[k]) if k == "words" else toml(p[k])}' for k in ('name', 'short', 'called', 'title', 'epithet', 'greeting', 'words', 'sanctum', 'model', 'temperature') if p.get(k) not in (None, '')]
    for part in ('origin', 'look'):
        if p.get(part):
            out += ['', f'[{part}]', *(f'{k} = {toml(v)}' for k, v in p[part].items())]
    for r in p.get('rooms', []):
        out += ['', '[[rooms]]', *(f'{k} = {toml(v)}' for k, v in r.items())]
    return '\n'.join(out) + '\n'
