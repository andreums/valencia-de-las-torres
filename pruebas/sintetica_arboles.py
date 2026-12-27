"""Casos controlados de la capa de árboles (fusión, sin dependencias)."""
import sys

sys.path.insert(0, sys.path[0] + "/../herramientas")
from arboles import fusionar  # noqa: E402

fallos = 0


def comprobar(nombre, ok):
    global fallos
    print("OK   " if ok else "FALLO", nombre)
    fallos += not ok


cfg = {"alturaEstimada": 6, "copaEstimada": 4, "espaciadoHilera": 6, "radioDuplicado": 4}
casa = [[[0, 0], [20, 0], [20, 20], [0, 20]], [[8, 8], [12, 8], [12, 12], [8, 12]]]  # con patio
copa = lambda x, z, h=9: {"e": x, "n": -z, "altura": h, "copa": 5}
calle = [{"ancho": 6, "pts": [[-50, 50], [50, 50]]}]


def f(copas=(), ajustes={}, nodos=((1, 40, 0, {}),), hileras=(), modelados=()):
    arboles, descartados, info = fusionar(list(nodos), list(hileras), list(copas), calle, [casa], ajustes, modelados, cfg, (0, 0))
    return {a["id"]: a for a in arboles}, descartados, info


a, d, i = f([copa(41.5, 0.5), copa(60, 0)])
comprobar("OSM y LiDAR del mismo árbol: uno solo, con posición OSM y medidas LiDAR",
          len(a) == 2 and a["node/1"]["x"] == 40 and a["node/1"]["altura"] == 9 and a["node/1"]["origenCopa"] == "lidar")
comprobar("copa sin pareja: posición inferida", a["lidar/60_0"]["certeza"] == "inferido" and i["posicionesEstimadas"] == 1)
a, d, i = f([copa(10, 10), copa(4, 4)])
comprobar("copa en el patio se conserva; copa dentro del edificio se descarta", "lidar/10_-10" in a and "lidar/4_-4" not in a)
a, d, i = f(nodos=[(1, 4, 4, {}), (2, 0, 50, {"height": "7,5 m"})])
comprobar("nodo OSM en edificio o calzada: se conserva y se marca",
          a["node/1"]["revisar"] and a["node/2"]["revisar"] and a["node/2"]["altura"] == 7.5)
a, d, i = f([copa(60, 0)], {"node/1": {"baja": True}, "lidar/60_0": {"x": 70, "altura": 4}, "node/99": {"baja": True}})
comprobar("baja, desplazamiento y tamaño por ID; huérfanos avisados",
          "node/1" not in a and a["lidar/60_0"]["x"] == 70 and a["lidar/60_0"]["certeza"] == "ajustado"
          and a["lidar/60_0"]["altura"] == 4 and i["huerfanos"] == ["node/99"])
a, d, i = f(nodos=[], hileras=[(7, [[0, 30], [18, 30]], {})])
comprobar("hilera: posiciones repartidas y marcadas como estimadas",
          sorted(v["x"] for v in a.values()) == [0, 6, 12, 18] and all(v["certeza"] == "estimado" for v in a.values()))
a, d, i = f(modelados=[[41, 0]])
comprobar("no se repite un árbol ya dibujado en un modelo", not a)
comprobar("dos preparaciones dan los mismos ID", list(f([copa(60, 0)])[0]) == list(f([copa(60, 0)])[0]))
sys.exit(1 if fallos else 0)
