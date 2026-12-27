#!/bin/sh
# Prepara los recursos del visor con las capas ya descargadas. Sin red.
set -e
cd "$(dirname "$0")/.."
docker image inspect replica-municipal >/dev/null 2>&1 || docker build -t replica-municipal .
docker run --rm --network none --user "$(id -u):$(id -g)" -v "$PWD:/proyecto" \
  --entrypoint /usr/bin/python3 replica-municipal -B /proyecto/herramientas/preparar.py "$@"
