"""Local WeMM service. The world sends text. Media must be explicitly supplied inline."""
import base64
from http.server import BaseHTTPRequestHandler, HTTPServer
import hmac
import io
import json
import os
from pathlib import Path

from checkpoint import REPO, fetch

MODEL = 'wemm-embedding-omni-0.9b'
GIB = 1024 ** 3


def headroom():
    # /proc may show the host even when the Docker VM or a cgroup has less.
    available = int(Path('/proc/meminfo').read_text().split('MemAvailable:')[1].split()[0]) * 1024
    for limit, usage in [('memory.max', 'memory.current'),
                         ('memory/memory.limit_in_bytes', 'memory/memory.usage_in_bytes')]:
        root = Path('/sys/fs/cgroup')
        if (root / limit).exists():
            maximum = (root / limit).read_text().strip()
            if maximum != 'max':
                available = min(available, int(maximum) - int((root / usage).read_text()))
    return available


def media(sample):
    """Exactly one bounded media sample. Never pass URLs or file paths to the processor."""
    text = sample.get('text', '')
    if not isinstance(text, str) or len(text) > 512:
        raise ValueError('invalid caption')
    kinds = sample.keys() - {'text'}
    if len(kinds) != 1:
        raise ValueError('expected one media field')
    kind = next(iter(kinds))
    value = sample[kind]

    def unpack(s):
        if not isinstance(s, str):
            raise ValueError('expected base64')
        return base64.b64decode(s, validate=True)

    def picture(s, limit):
        from PIL import Image
        try:
            with Image.open(io.BytesIO(unpack(s)), formats=['JPEG', 'PNG']) as im:
                if min(im.size) < 32 or max(im.size) > limit or im.n_frames != 1:
                    raise ValueError('invalid image dimensions')
                return im.convert('RGB')
        except (OSError, Image.DecompressionBombError) as exc:
            raise ValueError('invalid image') from exc

    if kind == 'pcm16':
        import numpy as np
        pcm = unpack(value)
        if not 3200 <= len(pcm) <= 320000 or len(pcm) % 2:
            raise ValueError('expected 0.1 to 10 seconds of 16 kHz mono PCM')
        return dict(text=text, audio=(np.frombuffer(pcm, dtype='<i2').astype('float32') / 32768, 16000))
    if kind == 'image':
        return dict(text=text, image=picture(value, 768))
    if kind == 'frames' and isinstance(value, list) and len(value) in (2, 4, 6, 8):
        frames = [picture(s, 256) for s in value]
        if len({f.size for f in frames}) != 1:
            raise ValueError('inconsistent frames')
        return dict(text=text, video=frames)
    raise ValueError('unsupported media input')


def load(path):
    import torch
    from transformers import AutoModel, AutoProcessor

    torch.set_num_threads(int(os.environ.get('OMP_NUM_THREADS', '2')))
    torch.set_num_interop_threads(1)
    device = os.environ.get('STONE_DEVICE', 'cpu')
    token_budget = 4096 if device == 'cuda' else 2048
    kwargs = dict(trust_remote_code=True, local_files_only=True)
    processor = AutoProcessor.from_pretrained(str(path), **kwargs)
    model = AutoModel.from_pretrained(str(path), dtype=torch.bfloat16, attn_implementation='sdpa',
                                      **kwargs).eval().to(device)
    expand_media = False
    if device == 'cpu':
        # BF16 emulation on AVX2 can be slower than the entire request budget.
        flags = Path('/proc/cpuinfo').read_text().lower().split()
        if not {'avx512_bf16', 'amx_bf16', 'bf16'}.intersection(flags):
            model.model.language_model.float()
            expand_media = True

    def normalized(out, n):
        out = out.float()
        if out.shape != (n, 1024) or not torch.isfinite(out).all() or not out.norm(dim=1).all():
            raise RuntimeError('invalid vector')
        return torch.nn.functional.normalize(out).tolist()

    @torch.inference_mode()
    def encode(texts):
        nonlocal expand_media
        if isinstance(texts, dict):
            inputs = processor(**media(texts))
            if inputs['input_ids'].shape[-1] > 4096:
                raise ValueError('media input too long')
            if expand_media:
                # Avoid paying for full-precision audio and vision on text-only installs.
                model.float()
                expand_media = False
            return normalized(model(**inputs, dimension=1024).embeddings, 1)
        rows = [processor(text=text) for text in texts]
        lengths = [r['input_ids'].shape[-1] for r in rows]
        if max(lengths) > 4096:
            raise ValueError('input too long')
        order = sorted(range(len(rows)), key=lengths.__getitem__)
        result = [None] * len(rows)
        while order:
            # Right-pad similar lengths; bound temporary activations on small hosts.
            n = 1
            while n < min(len(order), 16) and lengths[order[n]] * (n + 1) <= token_budget:
                n += 1
            batch, order = order[:n], order[n:]
            width = lengths[batch[-1]]
            def padded(name, axis):
                return torch.cat([torch.nn.functional.pad(rows[i][name], (0, width - lengths[i]))
                                  for i in batch], dim=axis)
            out = model(input_ids=padded('input_ids', 0), attention_mask=padded('attention_mask', 0),
                        position_ids=padded('position_ids', 1), dimension=1024).embeddings
            for i, vector in zip(batch, normalized(out, n)):
                result[i] = vector
        return result

    encode(['Ready'])
    return encode


class API(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        pass  # No user content in logs.

    def reply(self, status, value):
        body = json.dumps(value, allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/health':
            self.reply(200, {'status': 'ready', 'model': MODEL})
        elif self.path == '/v1/models':
            self.reply(200, {'object': 'list', 'data': [{'id': MODEL, 'object': 'model'}]})
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path != '/v1/embeddings':
            return self.send_error(404)
        key = getattr(self.server, 'api_key', '')
        if key and not hmac.compare_digest(self.headers.get('Authorization', '').encode(), b'Bearer ' + key):
            return self.send_error(401)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 512 * 1024:
                return self.send_error(413)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict) or data.get('model') not in (MODEL, REPO):
                return self.send_error(400)
            texts = data.get('input')
            if isinstance(texts, str):
                texts = [texts]
            if not isinstance(texts, dict) and (not isinstance(texts, list) or not 1 <= len(texts) <= 32 or
                    any(not isinstance(t, str) or not t.strip() or len(t) > 16384 for t in texts)):
                return self.send_error(400)
            vectors = self.server.encode(texts)
        except (ValueError, RecursionError):
            return self.send_error(400)
        except Exception as exc:
            print('Inference failed:', type(exc).__name__)
            return self.send_error(503)
        self.reply(200, {'object': 'list', 'model': MODEL, 'data': [
            {'index': i, 'object': 'embedding', 'embedding': v} for i, v in enumerate(vectors)]})


if __name__ == '__main__':
    mode = os.environ.get('STONE_SEMANTIC', 'auto')
    if mode == '0' or (mode == 'auto' and headroom() < 5 * GIB):
        print('Semantic search off: disabled or less than 5 GiB available. Using keyword search.')
    else:
        key = os.environ.pop('EMBED_API_KEY', '').strip().strip('"\'').encode()
        if os.environ.get('STONE_REQUIRE_AUTH') == '1' and not key:
            raise SystemExit('Missing local service credential')
        encode = load(fetch())
        with HTTPServer(('0.0.0.0', 8000), API) as service:
            service.encode = encode
            service.api_key = key
            print('Ready:', MODEL)
            service.serve_forever()
