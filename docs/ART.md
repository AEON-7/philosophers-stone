# Pictures and films

Your personas can make pictures and short films. It is optional, and off until you switch it on in **Your world → Art**.

- **When you ask.** "Paint me the harbour we spoke of." They say what they will make, and the finished piece stands under the answer. The same goes for a
  render, a drawing, a design, and for a task in "The work".
- **When they dream.** A dream turns the day over ([STONES.md](STONES.md)). At its end it says what it looked like, that is painted, and the picture hangs in the
  temple of whoever dreamed it, in the frames that wait there. Choose a picture, a film, or only words.
- **By hand**, in "The work" → "Art". There you find all of them: save one, hang it in a temple, take it down, have it made once more, or let it go.

The eight newest that you want to see hang in each temple.

## Who paints

Press **Look for it**: it asks this computer first (127.0.0.1), then your home network. In a terminal: `python3 run.py find art`. What such a search does and does
not do: [MIND.md](MIND.md). Or choose one and write its address:

| | address | the key |
|---|---|---|
| ComfyUI | `http://127.0.0.1:8188` | none. For other computers to reach it: `--listen`. The older desktop app uses port 8000 |
| AUTOMATIC1111, Forge, SD.Next | `http://127.0.0.1:7860` | none, or `name:password` as after `--api-auth`. Start it with `--api` |
| LocalAI | `http://127.0.0.1:8080/v1` | none, or `LOCALAI_API_KEY` |
| vLLM-Omni | `http://127.0.0.1:8000/v1` | none, or the word after `--api-key`. Some of its models make films |
| OpenAI | `https://api.openai.com/v1` | <https://platform.openai.com/api-keys>. Pictures; its films ended in September 2026 |
| Gemini (Google) | `https://generativelanguage.googleapis.com/v1beta/openai` | <https://aistudio.google.com/apikey>. Pictures |
| OpenRouter | `https://openrouter.ai/api/v1` | <https://openrouter.ai/keys>. Pictures and films |
| Grok (xAI) | `https://api.grok.com/v1` | <https://console.x.ai>. Pictures and films |

Anything else that answers `/images/generations` the way OpenAI does will do as well. Read in the manuals of each in December 2026; tried by us with stand-ins only,
so please tell us what does not fit. Comfy Cloud speaks differently and is not supported yet.

A service on the internet costs money for each piece, and a dream makes one every time. "Auto" therefore never chooses a model there: you do.

## ComfyUI and your own workflow

Without one, a plain way is taken: the first checkpoint ComfyUI has, or the one you choose, with ordinary settings. That fits models of the Stable Diffusion family.
For everything else, and for films, give it a workflow of yours:

1. Build it in ComfyUI until it does what you like.
2. **File → Export Workflow (API)**. (The ordinary "Save" keeps another format, which cannot be run from outside.)
3. Drop the file into **Your world → Art**. An agent may lay it into `data/art/picture.workflow.json` or `data/art/film.workflow.json` instead.

The place for the words is found by itself: the text that leads to the sampler's "positive". If your workflow is made differently, write `{prompt}` where the words belong,
before you export it; more may stand around it, such as `{prompt}, oil on canvas`. The seed is new each time. Everything else stays as you built it, the size too.
The last node has to save or to show a picture or a film.

When your model and ComfyUI share one graphics card, they may crowd each other out. Then let them paint on another computer, or give the talks a smaller model.

## What is kept, and where it goes

Every piece is a file in `data/art/`, with a small `.json` beside it that says what was asked for. To the painter goes only the description that stands under
"What was to be seen", and your words for the manner. A persona writes it after a talk or a dream; dreams are told to use no names and nothing by which a stranger could tell who you
are, but no model keeps such a rule every time. If that matters, paint at home.

You are responsible for what you let them make: whose face, whose style, what for.

## The settings

```toml
[art]
make = true
dreams = "picture"              # "film", or "" for only words
url = "http://127.0.0.1:8188"
model = "auto"
film_url = ""                   # only if somebody else makes the films; its key: secrets/film.key
style = "oil on canvas, candlelight"
```

`python3 run.py check` says whether the painter answers. The calls: [API.md](API.md).
