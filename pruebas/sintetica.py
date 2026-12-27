"""Casos controlados de la envolvente. Se ejecuta dentro del contenedor con GDAL."""
import sys
from collections import Counter

from osgeo import ogr

sys.path.insert(0, "/proyecto/herramientas")
from envolvente import cuerpos, dentro_de, poligonos, unir  # noqa: E402

fallos = 0


def comprobar(nombre, ok):
    global fallos
    print("OK   " if ok else "FALLO", nombre)
    fallos += not ok


def caja(x0, z0, x1, z1):
    return ogr.CreateGeometryFromWkt(f"POLYGON(({x0} {z0},{x1} {z0},{x1} {z1},{x0} {z1},{x0} {z0}))")


def hacer(huella, partes, ajustes={}, plantas_huella=None):
    n = Counter()
    return cuerpos("E", huella, partes, None, 3.2, ajustes, n, plantas_huella), n


def muro(c, k, x0, z0, x1, z1):
    """¿Hay muro del nivel k sobre el segmento?"""
    return any({(m[0], m[1]), (m[2], m[3])} == {(x0, z0), (x1, z1)} for m in c["muros"][k])


# Patio: el hueco se conserva y tiene muros.
anillo = caja(0, 0, 10, 10).Difference(caja(3, 3, 7, 7))
[c], _ = hacer(anillo, [("E_part1", 1, anillo)])
comprobar("patio conservado", len(c["niveles"][0][0]) == 2 and muro(c, 0, 3, 3, 3, 7))

# Dos partes contiguas a distinta altura, con un vértice a media arista.
[c], _ = hacer(caja(0, 0, 10, 6), [("E_part1", 1, caja(0, 0, 5, 6)), ("E_part2", 2, caja(5, 0, 10, 4)),
                                   ("E_part3", 1, caja(5, 4, 10, 6))])
comprobar("sin cara interna entre partes", not muro(c, 0, 5, 0, 5, 6) and not muro(c, 0, 5, 0, 5, 4))
comprobar("escalón visible", muro(c, 1, 5, 0, 5, 4) and c["alturas"] == [3.2, 6.4])
comprobar("cubiertas: nivel menos el superior", sorted(round(unir([ogr.CreateGeometryFromWkt(
    "POLYGON((%s))" % ",".join(f"{x} {z}" for x, z in r + r[:1])) for r in q["anillos"]]).GetArea()) for q in c["cubiertas"]) == [20, 40])

# Cero plantas: sin volumen y sin reserva. Dato ausente: reserva de una planta.
r, n = hacer(caja(0, 0, 4, 4), [("E_part1", 0, caja(0, 0, 4, 4))])
comprobar("cero plantas no genera volumen ni reserva", r == [] and n["edificiosSinVolumenSobreRasante"] == 1
          and not n["edificiosConHuellaDeReserva"])
[c], n = hacer(caja(0, 0, 8, 4), [("E_part1", 1, caja(0, 0, 4, 4)), ("E_part2", 0, caja(4, 0, 8, 4))])
comprobar("parte con cero plantas excluida", muro(c, 0, 4, 0, 4, 4) and len(c["partes"]) == 1)
[c], n = hacer(caja(0, 0, 4, 4), [("E_part1", None, caja(0, 0, 4, 4))])
comprobar("dato ausente: reserva registrada", c["partes"][0]["reserva"] and n["partesSinDatoDePlantas"] == 1)
[c], n = hacer(caja(0, 0, 4, 4), [])
comprobar("sin partes: huella de reserva", c["partes"][0]["id"] == "E" and n["edificiosConHuellaDeReserva"] == 1)

# Huella de reserva en dos piezas: un cuerpo por pieza, sin duplicar.
dos = unir([caja(0, 0, 2, 2), caja(5, 0, 7, 2)])
r, _ = hacer(dos, [])
comprobar("reserva en dos piezas sin duplicados", len(r) == 2 and all(len(c["niveles"][0]) == 1 and len(c["cubiertas"]) == 1
          and len(c["muros"][0]) == 4 for c in r))
[c], _ = hacer(caja(0, 0, 8, 4), [("E_part1", 1, caja(0, 0, 4, 4)), ("E_part2", 0, caja(4, 0, 8, 4))])
comprobar("la parte con cero plantas queda registrada", c["sinVolumen"] == ["E_part2"])

# Piezas separadas y altura manual.
r, _ = hacer(unir([caja(0, 0, 2, 2), caja(5, 0, 7, 2)]), [("E_part1", 1, caja(0, 0, 2, 2)), ("E_part2", 1, caja(5, 0, 7, 2))])
comprobar("piezas separadas", len(r) == 2)
[c], _ = hacer(caja(0, 0, 4, 4), [("E_part1", 1, caja(0, 0, 4, 4))], {"E_part1": {"altura": 5}})
comprobar("altura manual por ID de parte", c["alturas"] == [5] and c["partes"][0]["manual"])
sys.exit(1 if fallos else 0)
