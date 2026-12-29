"""THE PROMPT a person gives to the AI agent of their choice, so that it sets everything up and connects itself.  The words are in prompt.txt; the README, the first
start and  python3 run.py prompt  all show the same ones.  The skills it points to are in skills/, the rules of the house in AGENTS.md."""
from __future__ import annotations

from pathlib import Path

from .settings import ROOT
from .update import base

HOME = 'https://github.com/AEON-7/philosophers-stone'
AWAY = f'If it is not on my computer yet: it lives at {HOME}. Ask me where to put it, and get it from there.'


def short(p: Path) -> str:
    """~/stone instead of the whole path: whoever shows their prompt to others does not show the name of their account with it."""
    p = p.resolve()
    try:
        inside = p.relative_to(Path.home().resolve())
    except (ValueError, RuntimeError):                                # not in the home folder, or there is none
        return str(p)
    return '~/' + inside.as_posix() if inside.parts else '~'


def shown(settings, p: Path) -> str:
    """A folder of the world, as the page names it: world/backups, seen from where the project was installed.  That is true in a container, too,
    whose /world is the folder of that name beside compose.yaml.  A world that lies somewhere else is named as `short` does it."""
    p, home, root = p.resolve(), settings.home.resolve(), base().resolve()
    if settings.inside and (p == home or home in p.parents):
        return '/'.join(('world', *p.relative_to(home).parts))
    return p.relative_to(root).as_posix() if root in p.parents else short(p)


def prompt(settings=None, at='') -> str:
    """Without settings: for somebody who has nothing yet.  With them: it says where this world is, and at which address it runs."""
    text = (Path(__file__).with_name('prompt.txt')).read_text('utf-8').strip()
    if not settings:
        return text.replace('{where}', AWAY)
    runs = f' It runs at {at}.' if at else ''
    if settings.inside:
        return text.replace('{where}', f'It is on my computer already, in Docker.{runs} Its folder is the one with its compose.yaml; ask me if you do not find it.')
    at_home = base()                                                  # a fetched version comes and goes; the folder that came along stays
    kept = '' if settings.home.resolve() == at_home.resolve() else f' What it keeps is in {short(settings.home)}.'
    if ROOT != at_home:
        kept += f' The version that runs was fetched later; the guides that fit it are in {short(ROOT)}.'
    tilde = ' (~ is my home folder.)' if '~' in short(at_home) + kept else ''
    return text.replace('{where}', f'It is on my computer already, in the folder {short(at_home)}.{kept}{tilde}{runs}')
