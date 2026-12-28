# Python and the files of this project; nothing is installed.  What may come in is listed in .dockerignore.
FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /stone
COPY . .
VOLUME /world
EXPOSE 24780
STOPSIGNAL SIGINT
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["python3", "/stone/docker/start.py", "health"]
ENTRYPOINT ["python3", "/stone/docker/start.py"]
CMD ["run"]
