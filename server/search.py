"""FINDING a mind, a voice or a maker of pictures: which programs on this computer, or in the network it is in, could be of use?

Only when somebody asks for it: the button in "Your world", or  python3 run.py find [voice | art].  It always looks on this computer first.  It knocks at the doors
that the known programs use and asks whoever opens which models there are (GET /models).  It sends no key and no word of yours, and changes nothing.
The network is the one this computer is in, as large as the system says it is.  Never the internet: every address must be a private one."""
# Modified: treat a missing reverse DNS name as an ordinary lookup result.
from __future__ import annotations

import asyncio
import ipaddress
import json
import re
import socket
import struct
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

from .connect.openai_compatible import OPEN
from .settings import ROOT

KNOWN = json.loads((ROOT / 'web/js/stone/minds.json').read_text('utf-8'))
NAMES = {m['id']: m for m in [*KNOWN['voices'], *KNOWN['minds'], *KNOWN['arts']]}
DOORS = {'mind': {11434: 'ollama', 1234: 'lmstudio', 8080: '', 9931: 'llamacpp', 8000: '', 8001: '', 30000: '', 4000: 'litellm', 1337: '', 5000: '', 5001: '', 3000: 'openwebui', 8642: 'hermes', 18789: 'openclaw'},
         'voice': {24785: 'stone', 8880: 'kokoro', 8000: '', 8001: '', 8080: '', 8091: ''},
         'art': {8188: '', 8000: '', 7860: '', 7861: '', 8080: '', 8368: '', 5001: '', 4000: '', 30000: '', 8091: ''}}
OWNERS = {'library': 'ollama', 'llamacpp': 'llamacpp', 'vllm': 'vllm'}                    # what some of them write into "owned_by"
part = lambda words: re.compile(rf'(?:^|[^a-z])(?:{words})(?:[^a-z]|$)', re.I)
SPEAK, LISTEN = part('tts|speech|kokoro|piper|bark|orpheus|chatterbox|voicedesign|customvoice'), part('asr|stt|whisper|transcribe|transcription|parakeet|canary')
SILENT = part('embed|embedding|embeddings|rerank|reranker|bge|gte|minilm|moderation|clip|siglip|realtime|audio')
DRAW = part('image|images|imagen|imagine|flux|diffusion|sdxl|sd|dall|seedream|hidream|chroma|pixart|kolors|recraft|ideogram')
FILM = part('video|videos|wan|sora|veo|ltx|ltxv|kling|seedance|cogvideox|hunyuanvideo|mochi|runway')
BUSY, MOST = threading.Lock(), 22                    # the largest network that is searched whole: /22, 1024 addresses
NOW: dict = {}                                        # how far the search is that runs now: { what, looked, step: knocking | asking, done, all, open, asked, found }


def talks(model: str) -> bool:
    """Could one hold a conversation with a model of this name?  Not with one that only speaks, listens, draws or sorts."""
    return not any(x.search(model) for x in (SPEAK, LISTEN, SILENT, DRAW, FILM))


def at_home(url: str) -> bool:
    """Is this address on this computer or in a private network?"""
    host = urlsplit(url if '//' in url else '//' + url).hostname or ''
    if host in ('localhost', 'host.docker.internal'):
        return True
    try:
        return all(not ipaddress.ip_address(a[4][0].split('%')[0]).is_global for a in socket.getaddrinfo(host, None))
    except (OSError, ValueError):
        return '.' not in host


def own() -> list[str]:
    """The private IPv4 address of this computer and the size of its network, "address/24", where it goes out.  Nothing is sent: "connecting" a datagram socket only asks the
    system which way it would take, here to an address that is kept for examples."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(('192.0.2.1', 9))
            a = ipaddress.ip_address(s.getsockname()[0])
        except (OSError, ValueError):
            return []
    return [f'{a}/{_size(str(a))}'] if a.is_private and not a.is_loopback and not a.is_link_local else []


def _size(address: str) -> int:
    """How large the network around one of our own addresses is: the netmask, as the system has it.  24, the usual one, when it does not tell."""
    try:
        if sys.platform == 'win32':
            r = subprocess.run(['powershell', '-NoProfile', '-Command', f'(Get-NetIPAddress -IPAddress {address}).PrefixLength'], capture_output=True, text=True, timeout=10)
            return min(32, max(8, int(r.stdout.strip())))
        import fcntl
        which, mask = (0xc0206921, 0xc0206925) if sys.platform == 'darwin' else (0x8915, 0x891b)             # SIOCGIFADDR, SIOCGIFNETMASK
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            for _, name in socket.if_nameindex():
                q = struct.pack('256s', name.encode()[:15])
                try:
                    if socket.inet_ntoa(fcntl.ioctl(s, which, q)[20:24]) == address:
                        return ipaddress.ip_network('0.0.0.0/' + socket.inet_ntoa(fcntl.ioctl(s, mask, q)[20:24])).prefixlen
                except OSError:                                         # an interface without an address
                    continue
    except (ImportError, OSError, ValueError, subprocess.SubprocessError):
        pass
    return 24


def where(text: str) -> tuple[list[str], int | None]:
    """What a person wrote, "192.168.x.0/24", "my-server.local", "my-server", "my-server:8000" or a whole address -> (hosts, port).  ValueError in plain words."""
    t = text.strip()
    if re.fullmatch(r'[\dx.]*x[\dx.]*(/\d+)?', t, re.I):
        raise ValueError('Put the number of your own network in the place of x.')
    if re.fullmatch(r'[\d.]+/\d+', t):
        try:
            net = ipaddress.ip_network(t, strict=False)
        except ValueError:
            raise ValueError('A network looks like 192.168.x.0/24.') from None
        if net.is_global or not net.is_private:
            raise ValueError('That is not a private network. Only at home is searched.')
        if net.num_addresses > 256:
            raise ValueError('At most 256 addresses at once, such as 192.168.x.0/24.')
        return [str(a) for a in (net.hosts() if net.num_addresses > 2 else net)], None
    try:
        u = urlsplit(t if '//' in t else '//' + t)
        host, port = u.hostname or '', u.port
    except ValueError:
        host, port = '', None
    if not re.fullmatch(r'[A-Za-z0-9]([A-Za-z0-9.-]{0,250}[A-Za-z0-9])?', host):
        raise ValueError('Write a computer or a network, for example my-server, my-server.local or 192.168.x.0/24.')
    if not at_home(host):
        raise ValueError('That address is on the internet, and only at home is searched. Write it into the address field instead.')
    return [host], port


async def _knock(doors: list[tuple[str, int]], wait: float, on=lambda n: None) -> list[tuple[str, int]]:
    """on(how many doors have opened so far) is called for every computer whose doors have all been tried."""
    try:
        import resource
        many = min(200, max(32, resource.getrlimit(resource.RLIMIT_NOFILE)[0] // 2))
    except (ImportError, ValueError, OSError):
        many = 200
    room, opened, left = asyncio.Semaphore(many), [], Counter(h for h, _ in doors)

    async def one(host, port):
        async with room:
            try:
                _, w = await asyncio.wait_for(asyncio.open_connection(host, port), wait)
                opened.append((host, port))
            except (OSError, asyncio.TimeoutError):
                return
            finally:
                left[host] -= 1
                if not left[host]:
                    on(len(opened))
            w.close()
            try:
                await w.wait_closed()
            except OSError:
                pass
    await asyncio.gather(*(one(*d) for d in doors))
    return opened


def _get(url: str, wait=2.5):
    """(status, JSON or None).  Without a key; other addresses are not followed."""
    try:
        with OPEN.open(urllib.request.Request(url, headers={'Accept': 'application/json', 'User-Agent': 'philosophers-stone'}), timeout=wait) as r:
            raw, code = r.read(2_000_000), r.status
    except urllib.error.HTTPError as e:
        with e:
            try:
                raw, code = e.read(100_000), e.code
            except OSError:
                return e.code, None
    except (OSError, ValueError, urllib.error.URLError):
        return 0, None
    except Exception:                                                  # whatever stands there does not speak HTTP
        return 0, None
    try:
        return code, json.loads(raw)
    except ValueError:
        return code, None


def _models(d) -> list[dict]:
    rows = d.get('data') if isinstance(d, dict) else None
    return [m for m in rows if isinstance(m, dict) and isinstance(m.get('id'), str) and m['id']] if isinstance(rows, list) else []


def _ask(host: str, port: int, guess: str, what: str) -> dict | None:
    """Who opened?  None when it is nobody one could speak with."""
    root = f'http://{host}:{port}'
    if what == 'voice':
        _, d = _get(root + '/health')
        if isinstance(d, dict) and d.get('stone_voice'):
            shut = bool(d.get('locked'))
            return {'id': 'stone', 'path': '/v1', 'models': [], 'speak': ['ours'], 'listen': ['ours'], 'key': shut}
        if guess == 'stone':
            return None
    if what == 'art':
        code, d = _get(root + '/system_stats')
        if isinstance(d, dict) and isinstance(d.get('system'), dict):
            got = _get(root + '/models/checkpoints')[1]
            names = [x for x in got if isinstance(x, str)][:200] if isinstance(got, list) else []
            return {'id': 'comfyui', 'path': '', 'models': names, 'key': False, 'draws': True, 'words': '' if names else 'It has no checkpoint for the plain way; give it a workflow of yours.'}
        code, d = _get(root + '/sdapi/v1/sd-models')
        if code in (401, 403) or code == 200 and isinstance(d, list):
            return {'id': 'webui', 'path': '', 'models': [str(x.get('title')) for x in d or [] if isinstance(x, dict)][:200], 'key': code != 200, 'draws': True}
    path = '/api/v1' if guess == 'openwebui' else '/v1'
    code, d = _get(root + path + '/models')
    if code == 404 and port == 8080 or code == 200 and not _models(d) and port == 8080:        # Open WebUI without a container stands at the same door as llama.cpp
        guess, path = 'openwebui', '/api/v1'
        code, d = _get(root + path + '/models')
    if guess == 'openclaw' and code == 404:
        ok, h = _get(root + '/health')
        return {'id': 'openclaw', 'path': '/v1', 'models': [], 'key': True, 'words': 'It is there, but its chat address is switched off.'} if ok == 200 and isinstance(h, dict) and h.get('status') == 'live' else None
    rows = _models(d)
    if what == 'art' and code != 200:
        return None
    if code in (401, 403) and (d is not None or guess in ('hermes', 'openclaw', 'lmstudio')):       # it wants a key first; whoever does not answer in JSON is no such program (a Mac's AirPlay stands at 5000)
        if guess == 'openwebui' and not (isinstance((h := _get(root + '/health')[1]), dict) and h.get('status') is True):
            return None
        return {'id': guess, 'path': path, 'models': [], 'key': True}
    if code != 200 or not rows:
        return None
    names = [m['id'] for m in rows][:200]
    who = next((OWNERS[o] for m in rows if (o := str(m.get('owned_by') or '').lower()) in OWNERS), '') or guess
    if port == 1234 and _get(root + '/api/v0/models')[0] != 200:
        who = ''
    out = {'id': who, 'path': path, 'models': names, 'key': False}
    if what == 'art':
        out['models'] = [n for n in names if DRAW.search(n) or FILM.search(n)]
        return {**out, 'id': 'localai' if port == 8080 else ''} if out['models'] else None
    if what == 'voice':
        out |= {'speak': [n for n in names if SPEAK.search(n)], 'listen': [n for n in names if LISTEN.search(n)]}
        return out if out['speak'] or out['listen'] else None
    out['models'] = [n for n in names if talks(n)]
    return out if out['models'] else None


def _called(host: str) -> str:
    """The name of a computer in the network, when the network knows one."""
    got = []

    def lookup():
        try:
            got.append(socket.gethostbyaddr(host)[0])
        except OSError:
            pass  # no reverse record, or the name service is unavailable

    t = threading.Thread(target=lookup, daemon=True)
    try:
        t.start()
        t.join(1.0)
    except RuntimeError:
        return ''
    name = str(got[0]) if got else ''
    return name.split('.')[0][:60] if name and not re.fullmatch(r'[\d.]+', name) else ''


def find(settings, what='mind', place='here', doors=None, homes=None, on=lambda now: None) -> dict:
    """How far it is stands in NOW meanwhile, and on(NOW) is called at every change.
    place: "here", "network" (the one this computer is in), or what a person wrote.  -> { found: [...], looked: in words, words: what stands in the way }"""
    doors, local = doors or DOORS[what if what in DOORS else 'mind'], 'host.docker.internal' if settings.inside else '127.0.0.1'
    port, homes, words, note = None, [ipaddress.ip_interface(a if '/' in a else a + '/24') for a in (own() if homes is None else homes)], '', ''
    if place == 'here':
        hosts, looked = [local], 'this computer'
        if settings.inside:
            words = 'Your world runs in a container. On Linux it sees only programs that listen beyond 127.0.0.1: docs/DOCKER.md says how.'
    elif place == 'network':
        if settings.inside or not homes:
            return {'found': [], 'looked': '', 'words': 'From inside a container your home network cannot be recognised. Write down which one it is, for example 192.168.x.0/24.' if settings.inside else 'This computer is in no private network.'}
        nets = list(dict.fromkeys(a.network if a.network.prefixlen >= MOST else ipaddress.ip_network(f'{a.ip}/{MOST}', strict=False) for a in homes))[:2]
        hosts, looked = [str(h) for n in nets for h in n.hosts()], ' and '.join(map(str, nets))
        if any(a.network.prefixlen < MOST for a in homes):
            note = 'Your network is very large. Only the 1024 addresses around this computer were searched.'
    else:
        hosts, port = where(place)
        looked = place.strip()
        if hosts in (['localhost'], ['127.0.0.1']):
            hosts = [local]
    if not BUSY.acquire(timeout=0.2):
        raise ValueError('It is looking already. One moment.')
    tick, lock = {'found': 0}, threading.Lock()

    def tell_(**more):
        with lock:
            for k, v in more.items():
                tick[k] = tick.get(k, 0) + v if k in ('done', 'asked', 'found') else v
            NOW.update(tick)
            on(dict(tick))

    def ask_(d):
        a = _ask(*d, ports[d[1]], what)
        tell_(asked=1, found=1 if a else 0)
        return a
    try:
        tell_(what=what, looked=looked, step='knocking', done=0, all=len(hosts), open=0, asked=0)
        ports = {port: doors.get(port, '')} if port else doors
        far = hosts != [local]
        opened = []
        for i in range(0, len(hosts), 256):                             # in pieces, so that the system need not remember too many neighbours at once
            opened += asyncio.run(_knock([(h, p) for h in hosts[i:i + 256] for p in ports], 0.6 if len(hosts) > 1 else 1.5, lambda n, before=len(opened): tell_(done=1, open=before + n)))
        if far and place == 'network':                                                          # this computer's own address: what also answers at 127.0.0.1 was found there
            us = {str(a.ip) for a in homes}
            mine = [d for d in opened if d[0] in us]
            twice = {p for _, p in asyncio.run(_knock([(local, p) for _, p in mine], 1.0))} if mine else set()
            opened = [d for d in opened if d[0] not in us or d[1] not in twice]
        opened.sort(key=lambda d: (hosts.index(d[0]), list(ports).index(d[1])))
        opened = opened[:400]
        tell_(step='asking', open=len(opened))
        with ThreadPoolExecutor(16) as pool:
            asked = list(pool.map(ask_, opened))
            hit = [(h, p, a) for (h, p), a in zip(opened, asked) if a]
            names = dict(zip(there := list(dict.fromkeys(h for h, _, _ in hit)), pool.map(lambda h: '' if h == local else _called(h) if re.fullmatch(r'[\d.]+', h) else h, there)))
    finally:
        NOW.clear()
        BUSY.release()
    found = []
    for h, p, a in hit:
        known, here = NAMES.get(a.pop('id'), {}), h == local
        found.append({**a, 'base_url': f'http://{"127.0.0.1" if here else h}:{p}{a.pop("path")}', 'who': known.get('id', ''), 'name': known.get('name', ''), 'session': known.get('session', ''), 'here': here, 'computer': '' if here else names.get(h) or h})
    for f in found:
        f.pop('path', None)
    return {'found': found, 'looked': looked, 'words': note or ('' if found else words)}


def tell(settings, what: str, place: str) -> int:
    """python3 run.py find [voice] [--in 192.168.x.0/24]: for the terminal, and for an agent that sets up a world."""
    n = 0

    def bar(now):
        print(f'\r         {now["done"]} of {now["all"]} addresses, {now["open"]} that listen  ' if now['step'] == 'knocking' else f'\r         asking what they are: {now["asked"]} of {now["open"]}          ', end='' if now['step'] == 'knocking' or now['asked'] < now['open'] else '\r' + ' ' * 60 + '\r', flush=True)
    for spot in (['here', 'network'] if not place else [place]):
        print({'here': 'On this computer …', 'network': 'In the home network …'}.get(spot, f'In {spot} …'), flush=True)
        try:
            r = find(settings, what, spot, on=bar if sys.stdout.isatty() else lambda now: None)
        except ValueError as e:
            print('         ' + str(e))
            continue
        for f in r['found']:
            n += 1
            can = ', '.join(w for k, w in (('speak', 'speaks'), ('listen', 'listens')) if f.get(k)) if what == 'voice' else ', '.join(f['models'][:4]) + (' …' if len(f['models']) > 4 else '')
            print(f'found    {f["base_url"]}   {f["name"] or "a program that names itself no further"}{" on " + f["computer"] if f["computer"] else ""}: {f.get("words") or can or "wants a key first"}' + (f'\n         key: {NAMES[f["who"]]["key"]}' if f['key'] and f['who'] else ''))
        if spot == 'network' and r['looked']:
            print(f'         (searched {r["looked"]})')
        if not r['found']:
            print('         nobody' + (f'. {r["words"]}' if r['words'] else ''))
    return 0 if n else 1
