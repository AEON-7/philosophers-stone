# A mind for your personas

Your personas think with a model that you choose: one on this computer, one on another computer at home, the harness your agents live in, or a service
on the internet. In the world it is **Your world → Mind**; in the file it is `[ai]` in `settings.toml`.

## Let it look

The button **Look for it** finds what is there and fills the address in. While it scans you see how many addresses it has tried and how many services listen there. In a terminal:

    python3 run.py find                            # this computer first (127.0.0.1), then your home network
    python3 run.py find --in 192.168.x.0/24        # another network (put its number for x), or one computer: --in my-server
    python3 run.py find voice                      # the same for a voice server: VOICE.md
    python3 run.py find art                        # and for somebody who paints: ART.md

It knocks at the doors that the programs below use, and asks whoever opens for the list of models. It sends no key and nothing of yours, it looks only at
private addresses, never on the internet, and your home network only when you ask for it. That network is the one this computer is in, exactly as large as
your system says it is (of a very large one, the 1024 addresses around this computer). Do that in a network that is yours: elsewhere it may
be seen as an attack. A program on another computer is found only when it is allowed to listen in the network; most of them listen to their own computer until you
change that. From inside a container only this computer and what you name can be searched: [DOCKER.md](DOCKER.md).

## The model: "auto"

`model = "auto"` takes the model that is loaded there, or the first one that can hold a conversation; models that only speak, listen, draw or sort texts are
passed over. When you load another one, your personas follow. A service on the internet has many models at different prices: there you choose a name from
the list, which appears as soon as your key is accepted. At OpenRouter "auto" means its own choice, `openrouter/auto`.

## The key

It is kept in `secrets/ai.key`, readable only by you, and sent to this one address. Give your world a key of its own where you can, with a limit on what it may spend.

**On your own computers**

| | address | the key |
|---|---|---|
| Ollama | `http://127.0.0.1:11434/v1` | none. For other computers to reach it: `OLLAMA_HOST=0.0.0.0:11434` |
| LM Studio | `http://127.0.0.1:1234/v1` | none, unless Require Authentication is on; then Developer, Server Settings, Manage Tokens, Create Token. For other computers: Serve on Local Network |
| llama.cpp | `http://127.0.0.1:8080/v1` | none, or the word after `--api-key`. Newer versions use port 9931. For other computers: `--host 0.0.0.0` |
| vLLM | `http://127.0.0.1:8000/v1` | none, or the word after `--api-key` or `VLLM_API_KEY` |
| LocalAI | `http://127.0.0.1:8080/v1` | none, or `LOCALAI_API_KEY` |
| LiteLLM | `http://127.0.0.1:4000/v1` | `master_key` in its `config.yaml` or `LITELLM_MASTER_KEY`; better a virtual key, made at `/ui` on the same port |
| Open WebUI | `http://127.0.0.1:3000/api/v1` | an administrator allows keys under Settings, Authentication, API Keys; then your picture, Settings, Profile, API keys, Create new secret key |

**The harness your agents live in** (more in [HARNESS.md](HARNESS.md))

| | address | the key |
|---|---|---|
| angelX | `http://stone-angelx.invalid:8080/v1` | [Start the bundled Compose service](ANGELX.md) with your local model. No key; Stone manages history. This address works inside the Compose network only. |
| Hermes | `http://127.0.0.1:8642/v1` | connect an existing gateway with `API_SERVER_KEY` in `~/.hermes/.env`, beside `API_SERVER_ENABLED=true` |
| OpenClaw | `http://127.0.0.1:18789/v1` | `gateway.auth.token` in `~/.openclaw/openclaw.json`; its chat address must be switched on there |

**Services on the internet.** What you say to your personas, and what they remember of you, is sent there.

| | address | where the key is made |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | <https://platform.openai.com/api-keys>; paid apart from ChatGPT |
| Claude (Anthropic) | `https://api.anthropic.com/v1` | <https://platform.claude.com/keys/api-keys>; as its scope choose one workspace. Anthropic means this way in for trying Claude out, not for good |
| Gemini (Google) | `https://generativelanguage.googleapis.com/v1beta/openai` | <https://aistudio.google.com/apikey>; some models are free within limits, and what you write there may then be used to improve Google's products |
| OpenRouter | `https://openrouter.ai/api/v1` | <https://openrouter.ai/keys>; you can set how much it may spend |
| Mistral | `https://api.mistral.ai/v1` | <https://console.mistral.ai/api-keys> |
| Groq | `https://api.groq.com/openai/v1` | <https://console.groq.com/keys>; a free plan with limits |
| DeepSeek | `https://api.deepseek.com` | <https://platform.deepseek.com/api_keys>; paid in advance |
| Grok (xAI) | `https://api.grok.com/v1` | <https://console.x.ai>; paid in advance |
| Hugging Face | `https://router.huggingface.co/v1` | <https://huggingface.co/settings/tokens>, with "Make calls to Inference Providers"; needs credits |

Read in the manuals of each in December 2026. The services were not tried by us: they cost money. If something has moved, please tell us.

Some of the newest models refuse a wish that others need, such as `temperature`. Your world notices that, leaves it out and asks again.
