#!/bin/bash
# Runs Docker Compose inside WSL. If the Compose plugin is missing, the official docker:cli image provides it.
tries=0
until docker info >/dev/null 2>&1; do
  tries=$((tries + 1))
  [ "$tries" -ge 60 ] && { echo "Docker did not start inside WSL." >&2; exit 1; }
  sleep 1
done
docker compose version >/dev/null 2>&1 && exec docker compose "$@"
exec docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD:$PWD" -w "$PWD" docker:cli docker compose "$@"
