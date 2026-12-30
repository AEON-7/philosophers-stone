"""Linux host companion for the standard Stone Compose project. See docs/UPDATES.md.

The world can signal a successful update or a retry. It never supplies a
command, Docker endpoint, Compose file, build context, model or credential.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'app'
HOST = ROOT / '.stone-services'
REPO = 'AEON-7/philosophers-stone'
API = f'https://api.github.com/repos/{REPO}'
FILES = {'embeddings': ('Dockerfile', 'checkpoint.py', 'serve.py'),
         'angelx': ('Dockerfile', 'install.py', 'bridge.py')}
UNIT = 'stone-services.service'


def save(path, data):
    tmp = path.with_name('.services-' + secrets.token_hex(12))
    with tmp.open('x', encoding='utf-8') as out:
        json.dump(data, out)
    tmp.replace(path)


def target():
    """Only a healthy release. A failed first launch falls back to the base."""
    try:
        fd = os.open(APP / 'now.json', os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return 'base'
    with os.fdopen(fd, 'rb') as source:
        note = json.loads(source.read(4096))
    if not isinstance(note, dict) or note.get('state') not in ('good', 'bad'):
        return None
    if note['state'] == 'bad' or note.get('use') == '':
        return 'base'
    sha = note.get('use')
    return sha if isinstance(sha, str) and re.fullmatch('[0-9a-f]{40}', sha) else None


def get(url, limit, accept='*/*'):
    request = urllib.request.Request(url, headers={'Accept': accept})
    with urllib.request.urlopen(request, timeout=25) as response:
        body = response.read(limit + 1)
    if len(body) > limit:
        raise ValueError('Oversize release file')
    return body


def sources(revision, service):
    """Independent of writable app/. Keep approved inputs for offline Go back."""
    if revision == 'base':
        return {name: (ROOT / service / name).read_bytes() for name in FILES[service]}
    dest = HOST / revision / service
    if not dest.exists():
        # Never accept an arbitrary commit (including an unmerged PR).
        if get(f'{API}/commits/main', 200, 'application/vnd.github.sha').decode().strip() != revision:
            raise ValueError('Not the public release')
        tree = json.loads(get(f'{API}/git/trees/{revision}?recursive=1', 20_000_000))
        blobs = {r['path']: r['sha'] for r in tree['tree'] if r['type'] == 'blob' and r['mode'] in ('100644', '100755')}
        dest.parent.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=HOST) as tmp:
            for name in FILES[service]:
                path = f'{service}/{name}'
                data = get(f'https://raw.githubusercontent.com/{REPO}/{revision}/{path}', 512 * 1024)
                if hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest() != blobs[path]:
                    raise ValueError('Release file did not match')
                (Path(tmp) / name).write_bytes(data)
            Path(tmp).rename(dest)
    return {name: (dest / name).read_bytes() for name in FILES[service]}


def run(*args, stdin='', timeout=60):
    return subprocess.run(args, input=stdin, capture_output=True, text=True, check=True,
                          cwd=ROOT, timeout=timeout, env={**os.environ, 'COMPOSE_REMOVE_ORPHANS': '0'}).stdout.strip()


def compose(service, *args, image=None, timeout=60):
    # Only installed host templates, never a file from app/ or an implicit override.
    files = ['-f', 'compose.yaml']
    if service == 'angelx':
        files += ['-f', 'compose.angelx.yaml']
    overlay = ''
    if image:
        files += ['-f', '-']
        overlay = json.dumps({'services': {service: {'image': image}}})
    return run('docker', 'compose', *files, *args, stdin=overlay, timeout=timeout)


def running(service):
    cid = compose(service, 'ps', '-a', '-q', service)
    if not cid:
        return None
    info = json.loads(run('docker', 'inspect', cid))[0]
    if info['Config']['Labels'].get('com.docker.compose.project.working_dir') != str(ROOT):
        raise ValueError('Different Compose checkout')
    return info


def mode():
    world = running('world')
    if not world or not world['State']['Running'] or world['HostConfig']['NetworkMode'] == 'host':
        raise ValueError('Start the standard Docker world first')
    if not os.access(APP, os.W_OK) or not any(m['Source'] == str(APP) and m['Destination'] == '/app' and m['RW'] for m in world['Mounts']):
        raise ValueError('The world needs this checkout’s app mount')
    if world['Config']['Labels'].get('com.docker.compose.project.config_files') not in (
            str(ROOT / 'compose.yaml'), f"{ROOT}/compose.yaml,{ROOT}/compose.angelx.yaml"):
        raise ValueError('Custom Compose stack: update manually')
    config = json.loads(compose('embeddings', 'config', '--format', 'json'))
    value = config['services']['embeddings']['environment']['STONE_SEMANTIC']
    return '0' if 'STONE_SEMANTIC=0' in world['Config']['Env'] else value


def enough_memory():
    return int(Path('/proc/meminfo').read_text().split('MemAvailable:')[1].split()[0]) >= 5 * 1024**2


def build(service, files):
    digest = hashlib.sha256()
    with tempfile.TemporaryDirectory(dir=HOST) as tmp:
        for name, data in files.items():
            digest.update(name.encode() + hashlib.sha256(data).digest())
            (Path(tmp) / name).write_bytes(data)
        tag = f'stone-managed-{service}:{digest.hexdigest()}'
        try:
            run('docker', 'image', 'inspect', '--format', '{{.Id}}', tag)
        except subprocess.CalledProcessError:
            run('docker', 'build', '-q', '-t', tag, tmp, timeout=2700)
        return tag


def activate(service, image):
    compose(service, 'up', '-d', '--no-deps', '--no-build', '--pull', 'never',
            '--wait', '--wait-timeout', '900', service, image=image, timeout=960)


def restore(service, journal):
    old = json.loads(journal.read_text())['previous']
    if old:
        activate(service, old)
    else:
        compose(service, 'rm', '-s', '-f', service)
    journal.unlink()


def sync(service, revision, status, semantic):
    journal = HOST / f'{service}.json'
    if journal.exists():  # interrupted after staging, before confirming health
        status[service] = 'recovering'
        restore(service, journal)
        return 'restored'
    if service == 'embeddings':
        if semantic not in ('1', 'auto'):
            return 'off'
        if semantic == 'auto' and not enough_memory():
            return 'low-memory'
    previous = running(service)
    if previous and previous['State']['Status'] != 'running':
        return 'stopped'
    status[service] = 'building'
    image = build(service, sources(revision, service))
    current = running(service)
    if target() != revision or (current or {}).get('Id') != (previous or {}).get('Id'):
        return 'waiting'
    if current and current['State']['Status'] != 'running':
        return 'stopped'
    old = None
    if previous:
        old = f"stone-managed-{service}:previous-{previous['Image'].split(':')[-1]}"
        run('docker', 'tag', previous['Image'], old)
    save(journal, {'previous': old})
    try:
        status[service] = 'starting'
        activate(service, image)
        if service == 'angelx':
            # /health checks the listener only. Verify the configured model too.
            compose(service, 'exec', '-T', service, 'python', '-IBc',
                    "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/v1/models',timeout=8).close()")
        if target() != revision:
            raise ValueError('World changed during activation')
    except Exception:
        status[service] = 'recovering'
        restore(service, journal)
        return 'restored' if old else 'failed'
    journal.unlink()
    return 'ready'


def watch(angelx):
    services = ['embeddings'] + (['angelx'] if angelx else [])
    status = dict.fromkeys(services, 'waiting')

    def heartbeat():
        while True:
            try:
                save(APP / 'services.json', dict(status, at=int(time.time())))
            except OSError:
                print('Cannot write companion status to app/.', flush=True)
            time.sleep(5 if any(s in ('checking', 'building', 'starting', 'recovering') for s in status.values()) else 12)

    threading.Thread(target=heartbeat, daemon=True).start()
    last = None
    while True:
        try:
            revision = target()
            retry = APP / 'services-retry'
            try:
                key = (revision, retry.lstat().st_mtime_ns)
            except FileNotFoundError:
                key = (revision, 0)
            if revision and key != last:
                semantic = mode()
                last = key
                for name in services:
                    status[name] = 'checking'
                    try:
                        status[name] = sync(name, revision, status, semantic)
                    except Exception as error:
                        print(name, status[name], type(error).__name__, flush=True)
                        status[name] = 'repair' if (HOST / f'{name}.json').exists() else 'failed'
                    if target() != revision:
                        break
        except Exception as error:
            print('Waiting for the Docker world:', type(error).__name__, flush=True)
            status.update(dict.fromkeys(services, 'waiting'))
            last = None
            time.sleep(25)
        time.sleep(5)


def install(angelx):
    mode()
    if angelx:
        try:
            compose('angelx', 'config', '--quiet')
        except subprocess.CalledProcessError:
            sys.exit('Check ANGEL_LOCAL_MODEL and ANGEL_LOCAL_URL in the host .env file. See docs/ANGELX.md.')
    directory = Path.home() / '.config/systemd/user'
    directory.mkdir(parents=True, exist_ok=True)
    script = str(Path(__file__).resolve())
    if not re.fullmatch(r'[/\w. -]+', script):
        raise ValueError('Use a simple checkout path')
    unit = directory / UNIT
    unit.write_text(f"""[Unit]
Description=Philosopher's Stone service updates
[Service]
ExecStart="{sys.executable}" -IB "{script}" watch{' --angelx' if angelx else ''}
Restart=on-failure
RestartSec=30
[Install]
WantedBy=default.target
""")
    run('systemctl', '--user', 'daemon-reload')
    run('systemctl', '--user', 'enable', UNIT)
    run('systemctl', '--user', 'restart', UNIT)
    print('Installed for this user. See Your world → Updates for progress.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('install', 'watch'))
    parser.add_argument('--angelx', action='store_true', help='also manage angelX; set ANGEL_LOCAL_MODEL in .env first')
    args = parser.parse_args()
    if not sys.platform.startswith('linux'):
        sys.exit('Use manual Compose updates on this host. See docs/UPDATES.md.')
    import fcntl
    if ROOT.parent.name == 'app' or APP.is_symlink() or HOST.is_symlink() or os.geteuid() == 0:
        sys.exit('Run without sudo from the trusted host checkout, not a downloaded app folder.')
    HOST.mkdir(mode=0o700, exist_ok=True)
    if args.command == 'install':
        try:
            install(args.angelx)
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            sys.exit(f'Not installed ({type(error).__name__}). Check Docker, .env and systemd --user. See docs/UPDATES.md.')
    else:
        with (HOST / 'lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            watch(args.angelx)
