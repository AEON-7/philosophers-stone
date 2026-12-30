FROM python:3.12-slim-bookworm AS release
WORKDIR /opt/angelx
COPY install.py ./
RUN python -B install.py

FROM python:3.12-slim-bookworm
WORKDIR /opt/angelx
COPY --from=release /opt/angelx/angel /opt/angelx/LICENSE ./
COPY bridge.py ./
USER 10001:10001
ENTRYPOINT ["python", "-IB", "/opt/angelx/bridge.py"]
