# What was made by others

Everything here that others made, under its own licence. The licence texts lie beside the files.

- **three.js** 0.187.0, and the parts of its examples used here. MIT licence, copyright 2010 to 2026 three.js authors. <https://threejs.org/> Files: `web/vendor/three`, licence `web/vendor/three/LICENSE`. In the example parts only the import paths were changed, so that they work without a build step.
- **Cinzel**, a typeface. SIL Open Font License 1.1, copyright 2020 The Cinzel Project Authors. <https://github.com/NDISCOVER/Cinzel> Files: `web/assets/fonts/cinzel-*`, licence `web/assets/fonts/LICENSE-cinzel.txt`.
- **Cormorant Garamond**, a typeface. SIL Open Font License 1.1, copyright 2015 The Cormorant Project Authors. <https://github.com/CatharsisFonts/Cormorant> Files: `web/assets/fonts/cormorant-garamond-*`, licence `web/assets/fonts/LICENSE-cormorant-garamond.txt`.

**The Chamber of the Whole Sky** uses factual measurements from *The Bright Star Catalogue*, 5th revised edition, D. Hoffleit and W. H. Warren Jr. (1991), via [aduboisforge’s JSON conversion](https://github.com/aduboisforge/Bright-Star-Catalog-JSON/tree/704675ce4981e3b7ca8c7b8530165a83f9a454cc). The converter dedicates the JSON edition to the public domain; this is not a separate licence from the original catalogue authors. `python3 -I tools/bake-stars.py < BSC.json` checks that revision’s checksum and packs the 9,096 positions, proper motions, magnitudes and estimated colours into `web/assets/thoth/stars-all.bin`. Colours are approximations from spectral classes.

**Not part of this project**, but fetched when somebody switches the voices on (`voice/`): [faster-qwen3-tts](https://github.com/andimarafioti/faster-qwen3-tts) (MIT), PyTorch (BSD) with NVIDIA's CUDA libraries (their own terms), Transformers (Apache 2.0), and the models Qwen3-TTS and Qwen3-ASR by the Qwen team (Apache 2.0).

**Local semantic search, not shipped:** Docker builds the separate `embeddings/` service with PyTorch, TorchVision and TorchAudio (BSD), Transformers and qwen-vl-utils (Apache 2.0), PyAV and SoundFile (BSD, bundled libraries have their own terms). When memory permits it downloads [WeMM-Embedding-Omni-0.9B](https://huggingface.co/tencent/WeMM-Embedding-Omni-0.9B) by Tencent ([Apache 2.0 with third-party notices](https://huggingface.co/tencent/WeMM-Embedding-Omni-0.9B/blob/main/LICENSE)) on the target machine.

**Optional angelX runtime, not shipped:** the separate [angelX integration](docs/ANGELX.md) downloads the official binary at build time. Copyright 2026 Jordan Newman / OmniSpace Technologies LLC. Its [MIT + NO CLAUDE licence (MITNC-1.0)](https://github.com/newjordan/angelX/blob/v0.2.11/LICENSE) is not standard MIT or Apache 2.0. The image retains the upstream notice and exclusion in `/opt/angelx/LICENSE`.

**In the figures** of the pack `companions`, under licences of their own that travel with them ([packs/companions/README.md](packs/companions/README.md)):

- **The 100STYLE Dataset** by Ian Mason. CC BY 4.0 <https://creativecommons.org/licenses/by/4.0/>. <https://www.ianxmason.com/100style/> Celina's walks are made from recorded walks of it, those of the others were shaped by measurements of them; changed: laid on another body, feet planted again, led into loops, softened. Files: `packs/companions/personas/*/figure/motion.glb`.
- **ICT-FaceKit**. MIT licence, copyright 2020 USC Institute for Creative Technologies. <https://github.com/ICT-VGL/ICT-FaceKit> The heads began as its light template and were shaped by our own code. Files: `packs/companions/personas/*/figure/figure.glb`, licence `packs/companions/LICENSE-ict-facekit.txt`.

The server uses Python's standard library only. No voices, music or AI models are shipped. The people of the two packs and their texts were written for them; Plato, Albert Einstein and Nikola Tesla are portraits, and nobody has endorsed them.

**Optional download, not shipped:** [03 ALBERT EINSTEIN.ogg](https://commons.wikimedia.org/wiki/File:03_ALBERT_EINSTEIN.ogg) (1943), Radio Universidad Nacional de La Plata, noise reduction by Aavindraa. Philosopher’s Stone uses a separately installed FFmpeg to extract 00:12.4–00:27.3 as 24 kHz mono PCM. The source and this excerpt are licensed under [CC BY-SA 3.0 Unported](https://creativecommons.org/licenses/by-sa/3.0/), not Apache 2.0. See [Voices](docs/VOICE.md).

The pictures in `docs/pictures` and `web/assets/previews` were made for this project, under its own licence, except the five that show Celina: they are under hers, `packs/companions/personas/celina/LICENSE`. Most were photographed in this edition; the temple at the top of the README and the five stones are stills from the project's film.
