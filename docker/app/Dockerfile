# Runtime image for the Next.js app.
#
# It intentionally contains NO application code: the repository is bind-mounted
# at /app by docker-compose.base44.yml so edits hot-reload. Only the system
# dependencies the app needs at runtime are installed here.
FROM node:22-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
