"""The models behind stack.py.  Everything that knows PyTorch or a model's name is in this file; whoever prefers other models writes another one with
the same names: rate, models, card, taken, load, unload, speak, design and listen."""
from __future__ import annotations

import gc
import hashlib
import os
import subprocess
import sys
import types
from collections import OrderedDict

os.environ.setdefault('CUDA_DEVICE_ORDER', 'PCI_BUS_ID')               # so that PyTorch and nvidia-smi mean the same card by the same number
sys.modules.setdefault('sox', types.ModuleType('sox'))                 # qwen_tts imports it for a part that is not used here, and it complains loudly when its program is missing
import numpy as np
import torch

MODELS = {'speak': 'Qwen/Qwen3-TTS-12Hz-0.6B-Base', 'listen': 'Qwen/Qwen3-ASR-0.6B-hf', 'design': 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign'}


def floats(pcm: bytes) -> np.ndarray:
    return np.frombuffer(pcm, '<i2').astype(np.float32) / 32768


def pcm16(x) -> bytes:
    x = x.detach().float().cpu().numpy() if hasattr(x, 'detach') else np.asarray(x, np.float32)
    return (np.clip(x.reshape(-1), -1, 1) * 32767).astype('<i2').tobytes()


class Engine:
    rate = 24000

    def __init__(self):
        self.models = {p: os.environ.get(f'STONE_VOICE_{p.upper()}_MODEL') or m for p, m in MODELS.items()}
        self.awake, self.voices = {}, OrderedDict()

    def card(self) -> dict | None:
        # NVIDIA's own tool first: under Windows (WSL, Docker Desktop) PyTorch does not see what other programs hold, and says far too much is free.
        # It also costs nothing: asking PyTorch would open the card and keep several hundred MB of it, with every part asleep.
        which = (os.environ.get('CUDA_VISIBLE_DEVICES') or '0').split(',')[0].strip()
        try:
            got = subprocess.run(['nvidia-smi', '--id=' + which, '--query-gpu=name,memory.total,memory.free', '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=8)
            name, total, free = (x.strip() for x in got.stdout.strip().split('\n')[0].rsplit(',', 2))
            return {'name': name, 'total_mb': int(total), 'free_mb': int(free)}
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
        if not torch.cuda.is_available():
            return None
        free, total = torch.cuda.mem_get_info()
        return {'name': torch.cuda.get_device_name(), 'total_mb': total // 2**20, 'free_mb': free // 2**20}

    def taken(self) -> int:
        """MB that the models here hold just now.  It grows a little with use."""
        return torch.cuda.memory_reserved() // 2**20 if torch.cuda.is_initialized() else 0

    def load(self, part: str) -> None:
        name = self.models[part]
        if part == 'listen':
            from transformers import AutoModelForMultimodalLM, AutoProcessor
            self.awake[part] = AutoProcessor.from_pretrained(name), AutoModelForMultimodalLM.from_pretrained(name, dtype=torch.bfloat16, device_map='cuda').eval()
        else:
            from faster_qwen3_tts import FasterQwen3TTS
            self.awake[part] = FasterQwen3TTS.from_pretrained(name, device='cuda', dtype=torch.bfloat16)

    def unload(self, part: str) -> None:
        self.awake.pop(part, None)
        if part == 'speak':
            self.voices.clear()
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    def _voice(self, model, pcm: bytes, rate: int, said: str):
        """What the model takes from a sample.  It is worked out once and remembered for the last few voices."""
        k = hashlib.sha256(pcm + said.encode('utf-8')).digest()
        if k not in self.voices:
            quiet = np.zeros(rate // 2, np.float32)                 # half a second of silence, so that the sample's last word does not run on into what is said
            self.voices[k] = model.model.create_voice_clone_prompt(ref_audio=(np.concatenate([floats(pcm), quiet]), rate), ref_text=said or None, x_vector_only_mode=not said)
            while len(self.voices) > 12:
                self.voices.popitem(last=False)
        self.voices.move_to_end(k)
        return self.voices[k]

    def speak(self, text: str, language: str, pcm: bytes, rate: int, said: str):
        model = self.awake['speak']
        voice = self._voice(model, pcm, rate, said)
        for chunk, _rate, _timing in model.generate_voice_clone_streaming(text=text, language=language, ref_audio=None, ref_text=said, voice_clone_prompt=voice, xvec_only=not said, chunk_size=8):
            yield pcm16(chunk)

    def design(self, text: str, language: str, words: str) -> bytes:
        sound, _rate = self.awake['design'].generate_voice_design(text=text, instruct=words, language=language)
        return pcm16(sound[0])

    def listen(self, pcm: bytes, rate: int, language: str) -> str:
        proc, model = self.awake['listen']
        x = floats(pcm)
        if rate != 16000:
            n = int(len(x) * 16000 / rate)
            x = np.interp(np.arange(n) * rate / 16000, np.arange(len(x)), x).astype(np.float32)
        given = proc.apply_transcription_request(audio=x, **({} if language == 'Auto' else {'language': language})).to(model.device, model.dtype)
        with torch.inference_mode():
            out = model.generate(**given, max_new_tokens=512)
        return proc.decode(out[:, given['input_ids'].shape[1]:], return_format='transcription_only')[0].strip()
