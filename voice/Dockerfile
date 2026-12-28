# The voice stack (docs/VOICE.md).  It needs an NVIDIA card.  The models are not in the image: each is fetched once, when it is first needed, into /models.
FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HOME=/models HF_HUB_DISABLE_TELEMETRY=1 HOME=/tmp STONE_VOICE_HOST=0.0.0.0
WORKDIR /voice
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && mkdir /models && chown 1000:1000 /models
COPY stack.py engine.py ./
USER 1000:1000
VOLUME /models
EXPOSE 24785
STOPSIGNAL SIGINT
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD ["python3", "/voice/stack.py", "health"]
CMD ["python3", "/voice/stack.py"]
