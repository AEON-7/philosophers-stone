"""The first thing that runs in the container (docs/DOCKER.md):   run | check | try | mcp | health

It begins as root, becomes the owner of the folder /world, so that every file there belongs to the person outside, and hands over to run.py."""
import os
import sys
import urllib.request

HOME, APP, PORT, FIRST = '/world', '/app', os.environ.get('STONE_PORT') or '24780', 1000


def become_owner() -> None:
    if os.getuid() != 0:
        return
    st = os.stat(HOME)
    uid, gid = st.st_uid, st.st_gid
    with open('/proc/self/uid_map') as f:
        mapped = f.read().split() != ['0', '0', '4294967295']
    if uid == 0 and not mapped and not os.listdir(HOME):         # Docker has just made the folder: give it to the first person of this computer
        uid = gid = FIRST
        os.chown(HOME, uid, gid)
    if uid and os.path.isdir(APP) and os.stat(APP).st_uid == 0 and not mapped and not os.listdir(APP):      # the folder for newer versions: the same person
        os.chown(APP, uid, gid)
    if uid:                                                      # a folder of root's, or a Docker without root: stay who we are
        os.setgroups([])
        os.setgid(gid)
        os.setuid(uid)


if __name__ == '__main__':
    do = sys.argv[1] if len(sys.argv) > 1 else 'run'
    if do == 'health':
        urllib.request.urlopen(f'http://127.0.0.1:{PORT}/license', timeout=4).read()
        sys.exit(0)
    become_owner()
    if os.path.isdir(APP):
        os.environ['STONE_APP'] = APP                            # newer versions are put there (docs/UPDATES.md)
    os.execv(sys.executable, [sys.executable, '/stone/run.py', do, '--home', HOME, *(['--port', PORT] if do in ('run', 'mcp') else []), *sys.argv[2:]])
