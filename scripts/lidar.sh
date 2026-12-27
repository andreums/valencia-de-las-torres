#!/bin/sh
# Terreno del casco y cauce del arroyo a partir del suelo (clase 2) del LiDAR PNOA. Uso: scripts/lidar.sh
# Necesita Python con numpy, laspy y lazrs (PY) y la imagen replica-municipal para las coordenadas.
set -e
cd "$(dirname "$0")/.."
PY=${PY:-$HOME/Documents/map-anything/.venv/bin/python}
T=$(mktemp -d)
docker run --rm --network none -v "$PWD/herramientas/lidar:/w:ro" --entrypoint /usr/bin/python3 replica-municipal /w/control.py > "$T/ctrl.txt"
"$PY" -I herramientas/lidar/suelo.py "$T"
"$PY" -I herramientas/lidar/ajusta.py "$T"
rm -rf "$T"
