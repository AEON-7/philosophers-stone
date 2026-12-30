"""The first start: name the world, connect an AI, make a persona, choose a temple.  The page (web/js/stone/begin.js) and an agent use the same calls;
an agent may as well write the files (docs/FIRST-START.md)."""
from __future__ import annotations

import html
import re
from pathlib import Path

from .pack import PACKS, SCHEMA
from .settings import REALMS, ROOT

ANGELX = 'http://stone-angelx.invalid:8080/v1'


def state(h, fresh=False) -> dict:
    s = h.settings.all()
    f = h.settings.path(s['ai']['key_file']) if s['ai']['key_file'] else None
    return {'started': bool(s['world']['started']), 'world': {k: s['world'][k] for k in ('name', 'framework', 'realms', 'packs')}, 'ai': {'base_url': s['ai']['base_url'], 'model': s['ai']['model'], 'session': s['ai']['session'], 'has_key': bool(f and f.is_file() and f.stat().st_size)},
            'inside': h.settings.inside, 'hold_out': s['stones']['hold_out'], **{k: s['dream'][k] for k in ('at_night', 'learn', 'recall')}, 'check': h.check(fresh), 'personas': [{'id': p['id'], 'name': p['name'], 'title': p.get('title', ''), 'hue': p['look']['hue'], 'arch': p['look']['arch'], 'own': h.settings.data in Path(p['folder']).parents} for p in h.personas.all().values()],
            'packs': sorted(d.name for d in PACKS.iterdir() if (d / 'personas').is_dir()), 'realms': list(REALMS), 'archs': SCHEMA['properties']['look']['properties']['arch']['enum'], 'faults': h.settings.faults() + h.personas.faults}


def world(h, b: dict) -> dict:
    new = {}
    if 'name' in b:
        new['name'] = ' '.join(str(b['name']).split())[:60]
    if b.get('framework') in ('realms', 'clean'):
        new['framework'] = b['framework']
    if isinstance(b.get('realms'), list):
        new['realms'] = [r for r in REALMS if r in b['realms']]
    if isinstance(b.get('packs'), list):
        new['packs'] = [d.name for d in sorted(PACKS.iterdir()) if d.name in b['packs'] and (d / 'personas').is_dir()]
    if new:
        h.settings.set('world', **new)
    return state(h)


def ai(h, b: dict) -> dict:
    url = str(b.get('base_url') or '').strip().rstrip('/')
    if url and not re.match(r'^https?://[^\s/@]+(/\S*)?$', url):
        raise ValueError('The address should look like http://127.0.0.1:1234/v1')
    was = h.settings.get('ai', 'base_url')
    key_file = h.settings.get('ai', 'key_file')
    f = h.settings.path(key_file or 'secrets/ai.key')
    key = b.get('key')
    session = b.get('session')
    if isinstance(session, str) and session and not re.fullmatch(r'[A-Za-z][A-Za-z0-9-]{1,60}', session):
        raise ValueError('session: "hermes", "openclaw", "user", or the name of a header')
    options = {'session': session} if isinstance(session, str) else {}
    if url.lower() == ANGELX:
        # Never forward a previous gateway's key or session to the sidecar.
        # Leave the original file in place, detached from this connection.
        options.update(session='', key_file='', local_files=False, timeout=180, connector='openai_compatible')
    elif isinstance(key, str) and key.strip():
        if not key_file:
            h.settings.set('ai', key_file='secrets/ai.key')
        h.settings.keep_secret(f, key.strip())
    elif url != was and key_file and f.is_file():
        f.unlink()                                       # a key belongs to the address it was given for: it is never shown to another one
    if session == 'hermes' and url.lower() != ANGELX and h.settings.get('ai', 'session') != 'hermes':
        options.update(timeout=600, connector='openai_compatible')
    h.settings.set('ai', base_url=url, model=' '.join(str(b.get('model') or 'auto').split())[:200], **options)
    for part, k in (('stones', 'hold_out'), ('dream', 'at_night'), ('dream', 'learn'), ('dream', 'recall')):
        if isinstance(b.get(k), bool):
            h.settings.set(part, **{k: b[k]})
    return state(h, True)


def persona(h, b: dict) -> dict:
    corpus = b.get('corpus') if isinstance(b.get('corpus'), list) else []
    given = {k: v for k, v in b.items() if k != 'corpus' and v not in (None, '', [], {})}
    for k in ('name', 'title', 'epithet', 'greeting', 'words'):
        if k in given:
            given[k] = str(given[k]).strip()
    pid = h.personas.add(given, [c for c in corpus if isinstance(c, dict)])
    return {**state(h), 'made': pid}


def done(h, b: dict) -> dict:
    h.settings.set('world', started=b.get('started') is not False)
    h.lessons.watch()
    h.library.look(True)                                      # the vault of this world is there from now on
    return state(h)


def credits(settings, figures=()) -> str:
    """The page /credits, made out of NOTICE, THIRD-PARTY.md, the labels of the figures that live here and the one support line of the settings."""
    link = lambda t: re.sub(r'(https://[^\s&<]+)', r'<a href="\1" rel="noopener noreferrer">\1</a>', t)
    title, _, rest = (ROOT / 'NOTICE').read_text('utf-8').strip().partition('\n')          # whoever builds on this may add paragraphs of their own there
    out = [f'<h1>Built with {html.escape(title.strip())}</h1>', *(f'<p>{link(html.escape(" ".join(t.split())))}</p>' for t in re.split(r'\n\s*\n', rest) if t.strip()),
           '<p>Licensed under the <a href="/license">Apache License 2.0</a>, except what names another licence on this page.</p>']
    for block in re.split(r'\n\s*\n', (ROOT / 'THIRD-PARTY.md').read_text('utf-8')):
        t = html.escape(block.strip())
        t = re.sub(r'&lt;(https://[^\s&]+)&gt;', r'<a href="\1" rel="noopener noreferrer">\1</a>', t)
        t = re.sub(r'\[([^\]]+)\]\((?!https://)[^)]*\)', r'\1', re.sub(r'\[([^\]]+)\]\((https://[^\s)]+)\)', r'<a href="\2" rel="noopener noreferrer">\1</a>', t))
        t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', re.sub(r'`([^`]+)`', r'<code>\1</code>', t), flags=re.S)
        if t.startswith('#'):
            n = len(t) - len(t.lstrip('#'))
            out.append(f'<h{n}>{t[n:].strip()}</h{n}>')
        elif t.startswith('- '):
            out.append('<ul>' + ''.join(f'<li>{" ".join(x.split())}</li>' for x in re.split(r'^- ', t, flags=re.M) if x.strip()) + '</ul>')
        elif t:
            out.append(f'<p>{t}</p>')
    rows = []
    for name, t in figures:
        w = lambda k, d=t: html.escape(' '.join(str(d.get(k) or '').split()))[:300]
        rights = ', '.join(('may' if t.get(k) else 'may not') + ' be ' + v for k, v in (('may_be_changed', 'changed'), ('may_be_sold', 'used for something one sells')))
        rights, licence = w('may') or rights, w('licence') or 'no licence named'
        if t.get('text'):
            licence = f'<a href="{html.escape(t["text"], quote=True)}">{licence}</a>'
        others = '; '.join(f'{w("work", c)} by {w("by", c)}, {w("licence", c)}' for c in (t.get('credits') or [])[:20] if isinstance(c, dict))
        rows.append(f'<li><b>{html.escape(name)}</b>: made by {w("maker") or "nobody said whom"}, {licence}; {rights}. Whose likeness: {w("likeness") or "not said"}{"" if w("likeness").endswith(".") else "."}{" In it: " + others + "." if others else ""}</li>')
    if rows:
        out.append('<h2>The figures who live here</h2><ul>' + ''.join(rows) + '</ul>')
    s = settings.all()['support']
    if s['link'].startswith('https://'):
        out.append(f'<p class="support"><a href="{html.escape(s["link"], quote=True)}" rel="noopener noreferrer">{html.escape(s["label"] or s["link"])}</a></p>')
    return ('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Credits</title><link rel="stylesheet" href="/js/stone/stone.css">'
            f'<body class="paper"><main>{"".join(out)}<p><a href="/">Back to the world</a></p></main></body></html>')
