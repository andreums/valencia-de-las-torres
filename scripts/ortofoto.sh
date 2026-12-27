#!/bin/sh
# Descarga la ortofoto PNOA (IGN) del recuadro del casco a 0,35 m/píxel.  uso: scripts/ortofoto.sh [INE]
set -e
cd "$(dirname "$0")/.."
ine=${1:-06139}
set -- $(python3 -I -c "
import json
e=json.load(open('public/datos/$ine/escena.json')); t=e['terreno']; oe,on=e['referencia']['origen']
w=(t['ancho']-1)*t['paso']; h=(t['alto']-1)*t['paso']; x0=oe+t['x0']; y1=on-t['z0']
print(f\"{x0},{y1-h},{x0+w},{y1}\", int(w/0.35), int(h/0.35), e['referencia']['epsg'])")
mkdir -p datos
nueva="datos/ortofoto-$ine.parcial"
trap 'rm -f "$nueva"' EXIT
curl -sS -f --max-time 180 -o "$nueva" \
  "https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:$4&BBOX=$1&WIDTH=$2&HEIGHT=$3&FORMAT=image/jpeg"
file "$nueva" | grep -q JPEG || { echo "El IGN no devolvió una imagen; se conserva la anterior:" >&2; head -c 400 "$nueva" >&2; exit 1; }
mv "$nueva" "datos/ortofoto-$ine.jpg"
echo "Ahora: npm run preparar"
