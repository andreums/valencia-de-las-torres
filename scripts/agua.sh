#!/bin/sh
# Ortofoto PNOA de los tramos de la capa de agua que quedan fuera del casco.  uso: scripts/agua.sh [INE]
set -e
cd "$(dirname "$0")/.."
ine=${1:-06139}
dir="datos/agua-$ine"
mkdir -p "$dir"
python3 -I -c "
import json
for t in json.load(open('public/datos/$ine/agua.json'))['tramos']:
    b=t['bbox']; print(t['id'], ','.join(str(v) for v in b), round((b[2]-b[0])/0.5), round((b[3]-b[1])/0.5))" |
while read -r id bbox w h; do
  nueva="$dir/$id.parcial"
  curl -sS -f --max-time 180 -o "$nueva" \
    "https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:25830&BBOX=$bbox&WIDTH=$w&HEIGHT=$h&FORMAT=image/jpeg"
  file "$nueva" | grep -q JPEG || { echo "El IGN no devolvió una imagen para $id" >&2; rm -f "$nueva"; exit 1; }
  mv "$nueva" "$dir/$id.jpg"
  echo "tramo $id"
done
echo "Ahora: npm run preparar"
