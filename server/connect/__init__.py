"""The connectors: how the world speaks with whatever thinks behind it.  One file each; settings.toml names the one in use ([ai] connector).
docs/CONNECTOR.md describes the verbs on one page."""
from __future__ import annotations

import importlib

from .base import Connector, Refused


def load(settings) -> Connector:
    name = settings.get('ai', 'connector')
    try:
        return importlib.import_module(f'.{name}', __name__).connect(settings)
    except ImportError as e:
        raise Refused('not configured', f'there is no connector called {name!r}: {e}') from e


__all__ = ['Connector', 'Refused', 'load']
