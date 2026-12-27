"""LiDAR sintético en huso 29: dos árboles, un tejado y un poste. Ejecutar con uv (ver probar-arboles.ts)."""
import sys
from pathlib import Path

import laspy
import numpy as np
from pyproj import Transformer

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "herramientas"))
from copas import detectar, leer  # noqa: E402

destino = Path(sys.argv[1]) / "PRUEBA-H29-.laz"
rng = np.random.default_rng(1)
e0, n0 = 237900.0, 4254500.0  # EPSG:25830
pts = [(rng.uniform(0, 40, 20000), rng.uniform(0, 40, 20000), np.full(20000, 400.0), 2)]
for cx, cn, r, h in ((10, 10, 3, 8), (28, 25, 2, 5)):
    u, a = np.sqrt(rng.uniform(0, 1, 1500)), rng.uniform(0, 2 * np.pi, 1500)
    pts.append((cx + r * u * np.cos(a), cn + r * u * np.sin(a), 400 + h - 2 * u ** 2, 5))
pts.append((rng.uniform(15, 22, 800), rng.uniform(2, 8, 800), np.full(800, 406.0), 6))  # tejado
pts.append((np.full(5, 35.0), np.full(5, 5.0), np.full(5, 409.0), 5))  # poste o cable
x = np.concatenate([p[0] for p in pts]) + e0
y = np.concatenate([p[1] for p in pts]) + n0
z = np.concatenate([p[2] for p in pts])
x29, y29 = Transformer.from_crs(25830, 25829, always_xy=True).transform(x, y)
las = laspy.create(point_format=8, file_version="1.4")
las.header.offsets, las.header.scales = [x29.min(), y29.min(), 0], [0.01] * 3
las.x, las.y, las.z = x29, y29, z
las.classification = np.concatenate([np.full(len(p[0]), p[3]) for p in pts])
las.nir, las.red = np.full(len(x), 40000), np.full(len(x), 10000)
las.write(destino)

caja = (e0, n0, e0 + 40, n0 + 40)
cfg = {"celda": 0.5, "alturaMin": 2.5, "alturaMax": 30, "separacionMin": 2.0, "areaMin": 3, "ndviMin": 0.15}
copas = detectar(*leer(destino, 25830, caja), caja, cfg)
fallos = 0
for nombre, ok in (
    ("dos árboles; ni el tejado ni el poste", len(copas) == 2),
    ("posición a menos de 1 m tras reproyectar del huso 29", all(min(
        np.hypot(c["e"] - e0 - x_, c["n"] - n0 - n_) for c in copas) < 1 for x_, n_ in ((10, 10), (28, 25)))),
    ("altura sobre el suelo y diámetro de copa", sorted(round(c["altura"]) for c in copas) == [5, 8]
        and sorted(round(c["copa"]) for c in copas) == [4, 6]),
):
    print("OK   " if ok else "FALLO", nombre, "" if ok else copas)
    fallos += not ok
sys.exit(1 if fallos else 0)
