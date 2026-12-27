#!/bin/sh
# Descarga direcciones y lugares de Overture Maps para el recuadro del casco (necesita uv y red).
# uso: scripts/overture.sh [INE]
set -e
cd "$(dirname "$0")/.."
ine=${1:-06139}
bbox=$(python3 -I -c "
import json; g=json.load(open('public/datos/$ine/escena.json'))['geo']; la=[p[0] for p in g]; lo=[p[1] for p in g]
print(f'{min(lo):.6f},{min(la):.6f},{max(lo):.6f},{max(la):.6f}')")
mkdir -p "datos/overture-$ine"
tmp=$(mktemp -d "datos/overture-$ine/.parcial.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
for t in address place; do
  uvx --from overturemaps overturemaps download --bbox="$bbox" -f geojson --type=$t -o "$tmp/$t.geojson"
  python3 -I -c "import json,sys; assert json.load(open(sys.argv[1]))['features']" "$tmp/$t.geojson" \
    || { echo "Descarga de $t vacía o incompleta; se conservan las capas anteriores" >&2; exit 1; }
done
mv "$tmp"/*.geojson "datos/overture-$ine/"
echo "Ahora: npm run preparar"
