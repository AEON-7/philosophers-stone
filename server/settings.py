"""settings.toml: read it, check it, change single values without losing a comment."""
from __future__ import annotations

import json
import os
import re
import shutil
import threading
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXAMPLE = ROOT / 'settings.example.toml'
REALMS = ('library', 'forge', 'dojo', 'einstein', 'tesla', 'cave', 'thoth', 'musichall', 'celina')
HARNESS = {'hermes': 'X-Hermes-Session-Id', 'openclaw': 'x-openclaw-session-key'}      # [ai] session: the header in which each of them wants the name of a talk
LOCAL = ('127.0.0.1', 'localhost', '::1')
LOCK = threading.RLock()


def in_container() -> bool:
    """compose.yaml says so, and it is true.  Only then may the server listen beyond 127.0.0.1: the container has a network of its own."""
    return os.environ.get('STONE_CONTAINER') == '1' and any(Path(p).exists() for p in ('/.dockerenv', '/run/.containerenv'))


class Settings:
    """The settings of the world in `home` (the folder that holds settings.toml).  `get` reads the file again when it has changed."""

    def __init__(self, home: Path):
        self.home = Path(home).resolve()
        self.file = self.home / 'settings.toml'
        self.home.mkdir(parents=True, exist_ok=True)
        if not self.file.exists():
            shutil.copyfile(EXAMPLE, self.file)
        self.base = tomllib.loads(EXAMPLE.read_text('utf-8'))
        self.inside = in_container()
        self._seen, self._now, self.fault = None, None, ''
        self.all()

    def all(self) -> dict:
        with LOCK:
            try:
                st = self.file.stat()
                seen = (st.st_mtime_ns, st.st_size)
                if seen != self._seen:
                    given = tomllib.loads(self.file.read_text('utf-8'))
                    self._now = {k: {**v, **(given.get(k) if isinstance(given.get(k), dict) else {})} for k, v in self.base.items()}
                    self._seen, self.fault = seen, ''
            except (OSError, tomllib.TOMLDecodeError) as e:
                self.fault = f'settings.toml could not be read: {e}'
                if self._now is None:
                    self._now = self.base
            return self._now

    def get(self, part: str, key: str):
        return self.all()[part][key]

    def path(self, value: str) -> Path:
        p = Path(value).expanduser()
        return p if p.is_absolute() else self.home / p

    def reach(self, url: str) -> str:
        """Inside a container 127.0.0.1 is the container itself; a person who writes it means their computer."""
        return re.sub(r'^(https?://)(?:127\.0\.0\.1|localhost|\[::1\])(?=[:/]|$)', r'\1host.docker.internal', url) if self.inside else url

    @property
    def data(self) -> Path:
        return self.path(self.get('server', 'data'))

    def faults(self) -> list[str]:
        """What is wrong, in plain words; empty when all is well."""
        s, out = self.all(), [self.fault] if self.fault else []
        kinds = {'name': str, 'framework': str, 'realms': list, 'packs': list, 'started': bool, 'connector': str, 'base_url': str, 'model': str, 'key_file': str, 'temperature': (int, float),
                 'max_tokens': int, 'context_window': int, 'thinking': str, 'memory_chars': int, 'timeout': (int, float), 'host': str, 'port': int, 'data': str, 'link': str, 'label': str,
                 'session': str, 'local_files': bool, 'hold_out': bool, 'at_night': bool, 'hour': int, 'memory': bool, 'open': bool, 'talks': bool,
                 'speak': bool, 'listen': bool, 'speak_url': str, 'listen_url': str, 'design_url': str, 'speak_model': str, 'listen_model': str, 'language': str,
                 'folder': str, 'kept': bool, 'books': bool, 'make': bool, 'dreams': str, 'url': str, 'film_url': str, 'film_model': str, 'size': str, 'style': str,
                 'learn': bool, 'recall': bool, 'tidy': bool, 'tidy_mine': bool, 'every': str, 'place': str, 'keep': int, 'pictures': bool}
        out += [f'[minds] {k}: an address that begins with http:// or https://' for k, v in s['minds'].items() if not (isinstance(v, str) and re.match(r'^https?://[^\s/]+', v))]
        for part, values in s.items():
            for k, v in values.items() if part != 'minds' else ():
                if k not in kinds:
                    out.append(f'[{part}] {k}: nobody knows this setting')
                elif not isinstance(v, kinds[k]) or (isinstance(v, bool) and kinds[k] is not bool):
                    out.append(f'[{part}] {k}: this value has the wrong kind')
        if out:
            return out
        w, a, v = s['world'], s['ai'], s['server']
        if a['context_window'] and a['context_window'] <= max(0, a['max_tokens']):
            out.append('[ai] context_window must exceed max_tokens, or be 0 for automatic sizing')
        if w['framework'] not in ('realms', 'clean'):
            out.append('[world] framework: "realms" or "clean"')
        out += [f'[world] realms: there is no realm {r!r} here; choose from {", ".join(REALMS)}' for r in w['realms'] if r not in REALMS]
        if a['base_url'] and not re.match(r'^https?://[^\s/]+', a['base_url']):
            out.append('[ai] base_url: an address that begins with http:// or https://')
        if a['thinking'] and not re.fullmatch(r'[a-z]{2,12}', a['thinking']):
            out.append('[ai] thinking: "none", "low", "medium", "high", or empty')
        if a['session'] and not re.fullmatch(r'[A-Za-z][A-Za-z0-9-]{1,60}', a['session']):
            out.append('[ai] session: "hermes", "openclaw", "user", or the name of a header; empty for a plain model')
        if not 0 <= s['dream']['hour'] <= 23:
            out.append('[dream] hour: from 0 to 23')
        if not re.fullmatch(r'[a-z][a-z0-9_]*', a['connector']):
            out.append('[ai] connector: the name of a file in server/connect, without .py')
        out += [f'[voice] {k}: an address that begins with http:// or https://' for k in ('speak_url', 'listen_url', 'design_url') if s['voice'][k] and not re.match(r'^https?://[^\s/]+', s['voice'][k])]
        out += [f'[art] {k}: an address that begins with http:// or https://' for k in ('url', 'film_url') if s['art'][k] and not re.match(r'^https?://[^\s/]+', s['art'][k])]
        if s['art']['dreams'] not in ('', 'picture', 'film'):
            out.append('[art] dreams: "picture", "film", or empty')
        if not re.fullmatch(r'\d{3,4}x\d{3,4}', s['art']['size']):
            out.append('[art] size: for example "1024x1024"')
        if s['backup']['every'] not in ('', 'hour', 'day', 'week'):
            out.append('[backup] every: "hour", "day", "week", or empty for never')
        if not 1 <= s['backup']['keep'] <= 1000:
            out.append('[backup] keep: from 1 to 1000')
        if v['host'] not in LOCAL:
            out.append('[server] host: only this computer (127.0.0.1). There is no sign-in yet, so the world is not shown to others')
        if s['support']['link'] and not s['support']['link'].startswith('https://'):
            out.append('[support] link: an address that begins with https://')
        return out

    @staticmethod
    def keep_secret(f: Path, text: str) -> None:
        """Into a file that only its owner can read."""
        f.parent.mkdir(parents=True, exist_ok=True)
        os.chmod(f.parent, 0o700)
        with open(os.open(f, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w', encoding='utf-8') as out:
            out.write(text + '\n')

    def set(self, part: str, **values) -> None:
        """Changes single lines; every comment and every other line stays as it is."""
        with LOCK:
            lines, here, last = self.file.read_text('utf-8').split('\n'), '', None
            left = dict(values)
            for i, line in enumerate(lines):
                m = re.match(r'\s*\[([^\[\]]+)\]', line)
                if m:
                    here = m.group(1).strip()
                    last = i if here == part else last
                    continue
                m = re.match(r'\s*([A-Za-z_][\w-]*)\s*=', line)
                if here != part or not m:
                    continue
                last = i
                if m.group(1) in left:
                    note = comment_of(line)
                    text = f'{m.group(1)} = {toml(left.pop(m.group(1)))}'
                    lines[i] = f'{text:<31} {note}'.rstrip() if note else text
            if left:
                new = [f'{k} = {toml(v)}' for k, v in left.items()]
                if last is None:
                    while lines and not lines[-1].strip():
                        lines.pop()
                    lines += ['', f'[{part}]', *new, '']
                else:
                    lines[last + 1:last + 1] = new
            text = '\n'.join(lines)
            tomllib.loads(text)                                # never write a file that cannot be read again
            tmp = self.file.with_suffix('.new')
            tmp.write_text(text, 'utf-8')
            tmp.replace(self.file)
            self._seen = None


def toml(v) -> str:
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, (list, tuple)):
        return '[' + ', '.join(toml(x) for x in v) + ']'
    return json.dumps(str(v), ensure_ascii=False).replace('\x7f', '')


def comment_of(line: str) -> str:
    """The comment at the end of a line, or ''.  A # inside a text is none."""
    quote = ''
    for i, c in enumerate(line):
        if quote:
            if c == quote and (quote == "'" or line[i - 1] != '\\'):
                quote = ''
        elif c in '"\'':
            quote = c
        elif c == '#':
            return line[i:]
    return ''
