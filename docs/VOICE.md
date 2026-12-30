# Voices

Your personas can say their answers aloud, each in a voice of their own, and you can speak to them instead of typing. Both are
optional, and both are off until you switch them on: **Your world → Voice**.

| | what it does | memory of the graphics card |
|---|---|---|
| **They speak** | says every answer aloud, sentence by sentence | about 3.5 GB, while it is switched on |
| **You speak** | a microphone in the talk: hold it, tap it, or let it listen | about 2 GB, while it is switched on |
| **The voice designer** | makes a new voice out of a description, once | about 6 GB, for a moment; the other two make room for it and come back |

This is what they took on the card they were tried on (below). As soon as a part is awake on yours, the page shows what it takes
there, and what is free. Switching a part off gives its memory back; with all of them off, the last few hundred megabytes follow
half a minute later.

Without a card, or without enough room on it: let the voices run on another computer, use one part only, or leave them off. The
world is whole without them.

## Beside your world

You need an NVIDIA card of the RTX series with a recent driver (580 or newer), Docker, and NVIDIA's container toolkit (on Windows, Docker Desktop with WSL 2 brings it along). In the folder `philosophers-stone`:

    docker compose --profile voice up -d --build

This starts the voice stack next to your world, on this computer only. It works as well when the world itself runs without Docker
(`python3 run.py`): start only the voices then, with `docker compose --profile voice up -d voice`. The first start builds a program
of about 7 GB, which takes some minutes. Each model is fetched when it is needed for the first time, about 8 GB for all three, and stays in a Docker
volume. After that nothing is fetched any more.

`STONE_VOICE_IDLE=30` in a file `.env` beside `compose.yaml` lets a part sleep after thirty quiet minutes; it wakes by itself.

## On another computer

Take the folder `voice/` to the computer with the larger card, and there:

    echo "STONE_VOICE_KEY=$(openssl rand -hex 24)" > .env
    docker compose up -d

Then open **Your world → Voice → Somewhere else** and give it `http://<that computer>:24785/v1` and the key. What you say travels
through your own network unencrypted: fine at home, not on the internet. Do not open that port to the outside.

## A voice server you already have

Any server will do that answers `/audio/speech` and `/audio/transcriptions` the way OpenAI's API does. Speaking and listening may
have different addresses. **Your world → Voice → Somewhere else → Look for it** finds such servers, on this computer first and then in your home
network; in a terminal it is `python3 run.py find voice`. The model "auto" is the first one there that can speak, or listen. What the search does and
does not do: [MIND.md](MIND.md).

- **Described and copied voices** need a server that takes a sample with every sentence (`task_type`, `ref_audio`, `ref_text`) and can
  design (`task_type: "VoiceDesign"`, `instructions`). vLLM-Omni has these calls. It holds one model per server, so designing has an
  address of its own there: "More, if that server needs it".
- **Voices with names** work with every other one: choose "By its name" and write what the voice is called there.

The sound has to come as `pcm`, 16 bit, one channel. The exact calls stand at the top of [`voice/stack.py`](../voice/stack.py).

## Giving somebody a voice

**Describe it.** "A man of about seventy, low and dry, slow, amused by small things." The designer says a sentence, you listen, change
a word, listen again. When you keep it, those ten seconds become the persona's sample, and from then on the small model speaks
from it. That is why the large one is needed only once.

**Einstein’s 1943 recording (optional).** Under **Your world → Voice**, enable **They speak** and save.
Choose **Albert Einstein → Give a voice** (or **Change**) **→ 1943 recording → Use the 1943 recording**.
This downloads [03 ALBERT EINSTEIN.ogg](https://commons.wikimedia.org/wiki/File:03_ALBERT_EINSTEIN.ogg)
from Wikimedia Commons. The world server needs `ffmpeg` on its PATH for this one step; the minimal Docker image does not include it.
The server checks the file before extracting 00:12.4–00:27.3 as 24 kHz mono PCM. It saves the excerpt and its credit in your world,
not in the pack. The recording by Radio Universidad Nacional de La Plata (noise reduction by Aavindraa) and the excerpt are
[CC BY-SA 3.0 Unported](https://creativecommons.org/licenses/by-sa/3.0/). Keep this attribution and licence with any shared copy.
Replies are AI-generated, not statements by Einstein or an endorsement. The chosen speech server receives the excerpt with each request.
Choose **Take this voice away** to remove it and return to the description.

**From your own recording.** Ten seconds of clear speech, recorded in the page or taken from a file. Only your own voice, or the voice of
somebody who agreed to it: the page asks, and notes your answer beside the sample. Copying the voice of a person who does not
know is a harm, and in many places a crime.

A voice is a folder, `data/voices/<persona>/`:

    voice.toml      kind = "designed", "cloned", "archive" or "named"; description, sample text or archive credit
    sample.wav

In a [pack](PERSONAS.md) the same folder is called `voice` and lies in the persona's own. With `kind = "described"` and `words` alone
it is a suggestion for the designer; each of the companions has one. Never put a copied voice into a pack
without the person's yes to exactly that.

## What is kept, and where it goes

Your recordings go from the browser to your world, and from there to the voice server you chose. Neither keeps or logs them; what
was understood appears in the talk like any typed words. A persona's sample goes along with each sentence. The browser itself
never learns the address or the key of the voice server.

## Trying it

    python3 tests/standin_voice.py        the real voice server with a hum instead of a model: to look at everything without a card
    python3 tests/test_voice.py           the checks

With the real models it was tried in December 2026, on one computer: an RTX 5090 under Windows (WSL 2), with other programs on the
card at the same time. The first sound came after a quarter to half a second, and speech was made two to three times as fast as it is
spoken. Writing down eight seconds took between one and three. A part needs four to nine seconds to wake. The
container was built and started on another computer, with Linux and an RTX 3000 Ada of 8 GB: it found the card, and with too little
room left on it said so. Not tried yet: speaking on a card that small. Cards of other makers are not supported.

## The models

[Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) speaks (0.6B Base) and designs (1.7B VoiceDesign), through
[faster-qwen3-tts](https://github.com/andimarafioti/faster-qwen3-tts); [Qwen3-ASR](https://github.com/QwenLM/Qwen3-ASR) listens (0.6B). They speak Chinese,
English, Japanese, Korean, German, French, Russian, Portuguese, Spanish and Italian, and understand many more. None of them is part
of this project; they are fetched from where their makers publish them, under licences of their own ([THIRD-PARTY.md](../THIRD-PARTY.md)).
To use others, name them in `STONE_VOICE_SPEAK_MODEL`, `STONE_VOICE_LISTEN_MODEL` or `STONE_VOICE_DESIGN_MODEL`, or write another
`voice/engine.py`.
