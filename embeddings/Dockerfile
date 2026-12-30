# Standalone inference service. No world, Docker socket or user configuration.
ARG BASE=python:3.12-slim-bookworm
FROM ${BASE}
ARG DEVICE=cpu
ENV STONE_DEVICE=${DEVICE}
RUN if [ "$DEVICE" = cpu ]; then python3 -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
    torch==2.10.0 torchvision==0.25.0 torchaudio==2.10.0; fi
RUN python3 -m pip install --no-cache-dir transformers==5.11.0 qwen-vl-utils==0.0.14 \
    soundfile==0.13.1 av==13.1.0 requests==2.32.5
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HOME=/tmp/hf HF_HUB_OFFLINE=1 \
    HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=2 \
    OPENBLAS_NUM_THREADS=1 HOME=/tmp USER=embeddings
WORKDIR /service
RUN mkdir -p /models && chown 10001:10001 /models
COPY checkpoint.py serve.py ./
USER 10001:10001
ENTRYPOINT ["python3", "-B", "serve.py"]
