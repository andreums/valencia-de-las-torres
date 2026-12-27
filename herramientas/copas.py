"""Detecta copas en el LiDAR del PNOA (LAZ clasificado) dentro del recorte de la escena.

uv run --no-project --python 3.12 --with 'laspy[lazrs]' --with numpy --with scipy --with pyproj \
    herramientas/copas.py 06139
Escribe datos/arboles-INE/lidar.json. Los centros son inferidos: el de la copa puede no ser el del tronco.
"""
import json
import re
import sys
from pathlib import Path

import laspy
import numpy as np
from pyproj import CRS, Transformer
from scipy import ndimage

RAIZ = Path(__file__).resolve().parents[1]


def leer(ruta, destino, caja):
    """Puntos (e, n, z, clase, ndvi) del archivo dentro de la caja, en el CRS de la escena."""
    las = laspy.read(ruta)
    crs = las.header.parse_crs()
    if crs is not None and crs.is_compound:
        crs = crs.sub_crs_list[0]
    huso = re.search(r"[-_]H(29|30)[-_]", ruta.name)
    if crs is None:
        if not huso:
            raise SystemExit(f"{ruta.name}: sin CRS en la cabecera ni huso en el nombre")
        crs = CRS.from_epsg(25800 + int(huso.group(1)))
    x, y = np.asarray(las.x), np.asarray(las.y)
    e, n = Transformer.from_crs(crs, CRS.from_epsg(destino), always_xy=True).transform(x, y)
    m = (e >= caja[0]) & (e < caja[2]) & (n >= caja[1]) & (n < caja[3])
    ndvi = np.full(len(x), np.nan)
    if "nir" in las.point_format.dimension_names:
        nir, rojo = np.asarray(las.nir, float), np.asarray(las.red, float)
        ndvi = (nir - rojo) / np.maximum(nir + rojo, 1)
    print(f"{ruta.name}: {int(m.sum())} de {len(x)} puntos en el recorte, {crs.to_string()}")
    return e[m], n[m], np.asarray(las.z)[m], np.asarray(las.classification)[m], ndvi[m]


def detectar(e, n, z, clase, ndvi, caja, cfg):
    c = cfg["celda"]
    ancho, alto = int((caja[2] - caja[0]) / c) + 1, int((caja[3] - caja[1]) / c) + 1
    i, j = ((e - caja[0]) / c).astype(int), ((caja[3] - n) / c).astype(int)

    # Suelo: el del propio LiDAR (clase 2), rellenando huecos con la celda conocida más próxima.
    suelo = np.full((alto, ancho), np.inf)
    s = clase == 2
    np.minimum.at(suelo, (j[s], i[s]), z[s])
    vacias = ~np.isfinite(suelo)
    if vacias.all():
        raise SystemExit("no hay puntos de suelo (clase 2) en el recorte")
    cerca = ndimage.distance_transform_edt(vacias, return_distances=False, return_indices=True)
    suelo = suelo[tuple(cerca)]

    veg = np.isin(clase, (3, 4, 5))
    h = z - suelo[j, i]
    veg &= (h >= cfg["alturaMin"]) & (h <= cfg["alturaMax"])
    veg &= np.isnan(ndvi) | (ndvi >= cfg["ndviMin"])
    chm = np.zeros((alto, ancho))
    np.maximum.at(chm, (j[veg], i[veg]), h[veg])
    chm = ndimage.grey_closing(chm, size=3)  # tapa huecos entre pulsos
    suave = ndimage.gaussian_filter(chm, 0.8)

    r = max(1, int(round(cfg["separacionMin"] / c)))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    picos = (suave == ndimage.maximum_filter(suave, footprint=xx ** 2 + yy ** 2 <= r * r)) & (chm >= cfg["alturaMin"])
    marcas, total = ndimage.label(picos, structure=np.ones((3, 3)))
    if not total:
        return []
    centros = np.array(ndimage.center_of_mass(picos, marcas, range(1, total + 1)))
    # Cada celda de vegetación va al pico más cercano (máx. 8 m): de su área sale el diámetro de copa.
    masa = chm >= cfg["alturaMin"]
    dist, idx = ndimage.distance_transform_edt(marcas == 0, return_indices=True)
    duenyo = np.where(masa & (dist * c <= 8), marcas[tuple(idx)], 0)
    areas = np.bincount(duenyo.ravel(), minlength=total + 1)[1:] * c * c
    cimas = ndimage.maximum(chm, duenyo, range(1, total + 1))
    salida = []
    for (fila, col), area, cima in zip(centros, areas, np.atleast_1d(cimas)):
        if area >= cfg["areaMin"] and caja[0] + (col + 0.5) * c <= caja[2] and caja[3] - (fila + 0.5) * c >= caja[1]:  # sin salirse del terreno
            salida.append({"e": round(float(caja[0] + (col + 0.5) * c), 2), "n": round(float(caja[3] - (fila + 0.5) * c), 2),
                           "altura": round(float(cima), 1), "copa": round(float(2 * (area / np.pi) ** 0.5), 1)})
    return salida


def main():
    ine = sys.argv[1] if len(sys.argv) > 1 else "06139"
    carpeta = Path(sys.argv[2]) if len(sys.argv) > 2 else RAIZ / "datos/fuentes/lidar"
    salida = Path(sys.argv[3]) if len(sys.argv) > 3 else RAIZ / f"datos/arboles-{ine}/lidar.json"
    esc = json.loads((RAIZ / f"public/datos/{ine}/escena.json").read_text(encoding="utf-8"))
    cfg = json.loads((RAIZ / "config/arboles.json").read_text(encoding="utf-8"))["lidar"]
    t, (oe, on) = esc["terreno"], esc["referencia"]["origen"]
    x0, y1 = oe + t["x0"], on - t["z0"]
    caja = (x0, y1 - (t["alto"] - 1) * t["paso"], x0 + (t["ancho"] - 1) * t["paso"], y1)
    archivos = sorted(p for p in carpeta.glob("*") if p.suffix.lower() in (".laz", ".las"))
    if not archivos:
        raise SystemExit(f"no hay archivos LAZ en {carpeta}")
    partes = [leer(p, esc["referencia"]["epsg"], caja) for p in archivos]
    e, n, z, clase, ndvi = (np.concatenate(v) for v in zip(*partes))
    if not len(e):
        raise SystemExit("ningún punto cae dentro del recorte")
    # Celdas sin ningún punto: avisa de teselas que faltan.
    cubierto = np.zeros((int((caja[3] - caja[1]) / 25) + 1, int((caja[2] - caja[0]) / 25) + 1), bool)
    cubierto[((caja[3] - n) / 25).astype(int), ((e - caja[0]) / 25).astype(int)] = True
    pct = round(100 * float(cubierto[:-1, :-1].mean()), 1)
    copas = detectar(e, n, z, clase, ndvi, caja, cfg)
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps({"epsg": esc["referencia"]["epsg"], "coberturaPct": pct, "parametros": cfg,
                                  "archivos": [p.name for p in archivos], "copas": copas}), encoding="utf-8")
    print(f"{len(copas)} copas; cobertura del recorte {pct} % → {salida}")


if __name__ == "__main__":
    main()
