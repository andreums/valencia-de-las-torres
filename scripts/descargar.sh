#!/bin/sh
# Descarga capas de un municipio con replica.py.  uso: scripts/descargar.sh INE 'Nombre' [opciones de replica.py]
set -e
cd "$(dirname "$0")/.."
[ $# -ge 2 ] || { echo "uso: $0 INE 'Nombre' [opciones]" >&2; exit 1; }
ine=$1; nombre=$2; shift 2
docker image inspect replica-municipal >/dev/null 2>&1 || docker build -t replica-municipal .
mkdir -p "datos/descarga-$ine"
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/proyecto" replica-municipal \
  --ine "$ine" --nombre "$nombre" --salida "/proyecto/datos/descarga-$ine" "$@" \
  || echo "Aviso: alguna capa no se pudo descargar (ver datos/descarga-$ine/manifest.json)" >&2
echo "Prepara con: scripts/preparar.sh --paquete /proyecto/datos/descarga-$ine"
