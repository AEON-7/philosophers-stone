"""Download the pinned public checkpoint only, before serving any user data."""
import hashlib
import os
from pathlib import Path
import shutil
import urllib.request

REPO = 'tencent/WeMM-Embedding-Omni-0.9B'
REV = '027287f57de3d701f73361bfd35a141c997ebd81'
SHA256 = '31da1f3998c44fb90a5bcd4ae3be6c99ccfbaa96f36fb33f928cc52b91d93e34'
FILES = (
    'LICENSE', 'chat_template.jinja', 'config.json', 'configuration_qwen3_5.py',
    'decode_worker.py', 'embedding_output.py', 'generation_config.json',
    'h5_modeling_bert.py', 'h5_modeling_whisper.py', 'media_loader.py',
    'modeling_qwen3_5.py', 'modeling_wemm_embedding.py', 'preprocessor_config.json',
    'processing_wemm_embedding.py', 'processor_config.json', 'tokenizer.json',
    'tokenizer_config.json', 'video_preprocessor_config.json', 'model.safetensors',
)


def fetch(root=Path('/models')):
    target = root / REV
    target.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        path = target / name
        if path.is_file():
            continue
        tmp = path.with_suffix('.part')
        print('Fetching', name, flush=True)
        with urllib.request.urlopen(f'https://huggingface.co/{REPO}/resolve/{REV}/{name}', timeout=90) as r:
            with tmp.open('wb') as out:
                shutil.copyfileobj(r, out, length=1024 * 1024)
        if name == 'model.safetensors':
            with tmp.open('rb') as f:
                if hashlib.file_digest(f, 'sha256').hexdigest() != SHA256:
                    tmp.unlink()
                    raise ValueError('checkpoint checksum mismatch')
        os.replace(tmp, path)
    return target


if __name__ == '__main__':
    print(fetch())
