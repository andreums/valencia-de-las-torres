"""Altura de alero de cada parte de edificio a partir del LiDAR (clase 6).

uv run --no-project --python 3.12 --with 'laspy[lazrs]' --with numpy --with pyproj herramientas/alturas.py 06139
Necesita escena.json preparada y el terreno de LiDAR (scripts/lidar.sh). Escribe datos/alturas-INE-lidar.json.
La altura es la que usa el visor: del apoyo del cuerpo (terreno más alto de su contorno) al alero.
"""
import json, re, sys
from collections import Counter
from pathlib import Path

import laspy
import numpy as np
from pyproj import CRS, Transformer

RAIZ = Path(__file__).resolve().parents[1]
ine = sys.argv[1] if len(sys.argv) > 1 else "06139"
esc = json.loads((RAIZ / f"public/datos/{ine}/escena.json").read_text(encoding="utf-8"))
(oe, on), base, t = esc["referencia"]["origen"], esc["referencia"]["cotaBase"], esc["terreno"]
cotas = np.fromfile(RAIZ / f"public/datos/{ine}/terreno.bin", np.float32).reshape(t["alto"], t["ancho"])
# Modelos hechos a mano sobre los volúmenes antiguos: conservan su altura.
EXCLUIDOS = {"1851401QC6515S", "1753303QC6515S", "1854701QC6515S", "1545901QC6514N", "1749701QC6514N",
             "1951213QC6515S", "1753201QC6515S", "1653801QC6515S", "1852001QC6515S"}
ZONAS = [(-3800, 4590, 14), (-3297, 4030, 40)]  # La Vieja Escuela y silo/gasolinera


def cota(x, z):  # mismo muestreo por triángulos que terreno.ts
    u, v = (x - t["x0"]) / t["paso"], (z - t["z0"]) / t["paso"]
    i, j = min(t["ancho"] - 2, max(0, int(u))), min(t["alto"] - 2, max(0, int(v)))
    u, v = u - i, v - j
    ne, so = cotas[j, i + 1], cotas[j + 1, i]
    if u + v <= 1:
        return cotas[j, i] + (ne - cotas[j, i]) * u + (so - cotas[j, i]) * v - base
    o = cotas[j + 1, i + 1]
    return o + (so - o) * (1 - u) + (ne - o) * (1 - v) - base


# Puntos de tejado en coordenadas locales.
X, Z, Y = [], [], []
for f in sorted((RAIZ / "datos/fuentes/lidar").glob("*.laz")):
    l = laspy.read(f)
    k = np.asarray(l.classification) == 6
    if not k.any():
        continue
    crs = CRS.from_epsg(25800 + int(re.search(r"[-_]H(29|30)[-_]", f.name).group(1)))
    e, n = Transformer.from_crs(crs, CRS.from_epsg(esc["referencia"]["epsg"]), always_xy=True).transform(np.asarray(l.x)[k], np.asarray(l.y)[k])
    X.append(e - oe); Z.append(on - n); Y.append(np.asarray(l.z)[k] - base)
X, Z, Y = (np.concatenate(a) for a in (X, Z, Y))
orden = np.argsort(X); X, Z, Y = X[orden], Z[orden], Y[orden]


def interiores(anillo, margen):
    """Alturas de los puntos dentro del anillo y a más de `margen` de su borde."""
    a = np.array(anillo)
    lo, hi = np.searchsorted(X, [a[:, 0].min(), a[:, 0].max()])
    m = (Z[lo:hi] >= a[:, 1].min()) & (Z[lo:hi] <= a[:, 1].max())
    x, z, y = X[lo:hi][m], Z[lo:hi][m], Y[lo:hi][m]
    dentro, dist = np.zeros(len(x), bool), np.full(len(x), np.inf)
    for (ax, az), (bx, bz) in zip(a, np.roll(a, -1, axis=0)):
        if az != bz:
            dentro ^= ((az > z) != (bz > z)) & (x < (bx - ax) * (z - az) / (bz - az) + ax)
        dx, dz = bx - ax, bz - az
        s = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1), 0, 1)
        dist = np.minimum(dist, np.hypot(x - ax - s * dx, z - az - s * dz))
    return y[dentro & (dist > margen)]


partes = {}
for e in esc["edificios"]:
    partes.setdefault(e["id"], []).append(e)

salida, recuento, cimas = {}, Counter(), []
for c in esc["envolventes"]:
    contorno = [p for pol in c["niveles"][0] for r in pol for p in r]
    apoyo = max(cota(*p) for p in contorno)
    cx, cz = np.mean(contorno, axis=0)
    if c["edificio"] in EXCLUIDOS or any(np.hypot(cx - x, cz - z) < r for x, z, r in ZONAS):
        recuento["modelados a mano (sin tocar)"] += len(c["partes"]); continue
    medidas = []
    for p in c["partes"]:
        trozos = [e["anillos"][0] for e in partes.get(p["id"], [])
                  if np.hypot(*(np.mean(e["anillos"][0], axis=0) - (cx, cz))) < 60]
        ys = np.concatenate([interiores(r, 0.4) for r in trozos] or [np.empty(0)])
        if len(ys) < 8:
            ys = np.concatenate([interiores(r, 0.0) for r in trozos] or [np.empty(0)])
        if len(ys) < 8:
            recuento["sin puntos suficientes"] += 1; continue
        h = float(np.percentile(ys, 20) - apoyo)  # percentil bajo: el alero, no la cumbrera
        plantas = p["plantas"] or 1
        if not 1.5 <= h <= plantas * 3.2 + 3:
            recuento["medida poco creíble"] += 1; continue
        medidas.append((p["id"], max(2.4, h), plantas, float(np.percentile(ys, 98) - apoyo)))
    # Partes casi a la misma altura se igualan, para no sembrar escalones de centímetros.
    medidas.sort(key=lambda m: m[1])
    grupo = []
    for m in medidas + [None]:
        if grupo and (m is None or m[1] - grupo[0][1] > 0.4):
            media = round(float(np.mean([g[1] for g in grupo])), 2)
            for g in grupo:
                salida[g[0]] = media
                recuento["medidas"] += 1
                cimas.append((g[2], media, g[3]))
            grupo = []
        if m:
            grupo.append(m)

(RAIZ / f"datos/alturas-{ine}-lidar.json").write_text(json.dumps(salida), encoding="utf-8")
print(dict(recuento))
a = np.array(cimas)
for n in (1, 2, 3):
    s = a[a[:, 0] == n]
    if len(s):
        print(f"{n} planta(s): {len(s)} partes · alero p10/p50/p90 = {np.percentile(s[:, 1], [10, 50, 90]).round(2)} · cumbrera LiDAR p50 = {np.median(s[:, 2]):.2f}")
