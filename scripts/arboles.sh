#!/bin/sh
# Árboles: descarga los de OpenStreetMap y, si hay LiDAR en datos/fuentes/lidar/, detecta copas.
# uso: scripts/arboles.sh [INE]
set -e
cd "$(dirname "$0")/.."
ine=${1:-06139}
dir="datos/arboles-$ine"
mkdir -p "$dir" datos/fuentes/lidar
bbox=$(python3 -I -c "
import json; g=json.load(open('public/datos/$ine/escena.json'))['geo']; la=[p[0] for p in g]; lo=[p[1] for p in g]
print(f'{min(la):.6f},{min(lo):.6f},{max(la):.6f},{max(lo):.6f}')")
nuevo="$dir/osm.parcial"
trap 'rm -f "$nuevo"' EXIT
ok=
for url in https://overpass-api.de/api/interpreter https://overpass.openstreetmap.fr/api/interpreter; do
  if curl -sS -f --max-time 90 -A replica-municipal/1.0 -o "$nuevo" \
      --data-urlencode "data=[out:json][timeout:60];(node[natural=tree]($bbox);way[natural=tree_row]($bbox););out geom;" "$url" &&
     python3 -I -c "import json,sys; assert 'remark' not in (d:=json.load(open(sys.argv[1]))) and 'elements' in d" "$nuevo"; then
    ok=1; break
  fi
done
[ -n "$ok" ] || { echo "Overpass no respondió; se conserva la copia anterior" >&2; exit 1; }
mv "$nuevo" "$dir/osm.json"
echo "OSM: $(python3 -I -c "import json;print(len(json.load(open('$dir/osm.json'))['elements']))") elementos"
if ls datos/fuentes/lidar/*.[lL][aA][zZ] >/dev/null 2>&1; then
  uv run --no-project --python 3.12 --with 'laspy[lazrs]' --with numpy --with scipy --with pyproj herramientas/copas.py "$ine"
else
  echo "Sin LiDAR en datos/fuentes/lidar/: solo OpenStreetMap (ver README, «Árboles»)."
fi
echo "Ahora: npm run preparar"
