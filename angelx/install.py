"""Build-time only: verify the official release before extracting two regular files."""
import hashlib
from pathlib import Path
import platform
import shutil
import tarfile
import tempfile
import urllib.request

VERSION = '0.2.11'
RELEASE = {
    'x86_64': ('x86_64', 'a501f4af6715531ab308563801d1b97bcce64cbe430ea45decd01bb2f437845c'),
    'aarch64': ('arm64', '809ba2f6c72de4731bd3cef3d4642ae971a4634b620adbadbed6b17fe16bca05'),
}


def install():
    arch, digest = RELEASE[platform.machine()]
    url = f'https://github.com/newjordan/angelX/releases/download/v{VERSION}/angelX-linux-{arch}.tar.gz'
    with tempfile.TemporaryFile() as archive:
        with urllib.request.urlopen(url, timeout=90) as r:
            shutil.copyfileobj(r, archive, 1024 * 1024)
        archive.seek(0)
        if hashlib.file_digest(archive, 'sha256').hexdigest() != digest:
            raise ValueError('angelX release digest mismatch')
        archive.seek(0)
        with tarfile.open(fileobj=archive, mode='r:gz') as tar:
            for entry, dest in [('LICENSE', 'LICENSE'), ('cockpit/target/release/angel', 'angel')]:
                member = tar.getmember(f'angelX-{VERSION}-linux-{arch}/{entry}')
                if not member.isfile():
                    raise ValueError('unexpected archive member')
                with tar.extractfile(member) as src, Path(dest).open('xb') as dst:
                    shutil.copyfileobj(src, dst)
        Path('angel').chmod(0o555)


if __name__ == '__main__':
    install()
