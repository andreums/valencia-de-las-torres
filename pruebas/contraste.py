"""Compara la envolvente de TODOS los edificios con las partes originales del Catastro (GDAL, sin ajustar vértices)."""
import json

from osgeo import ogr, osr


def srs(codigo):
    r = osr.SpatialReference()
    r.ImportFromEPSG(codigo)
    r.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return r


def poligonos(g):
    if g.GetGeometryName() == "POLYGON":
        return [g.Clone()]
    return [p for i in range(g.GetGeometryCount()) for p in poligonos(g.GetGeometryRef(i))]


def unir(geometrias):
    multi = ogr.Geometry(ogr.wkbMultiPolygon)
    for g in geometrias:
        for p in poligonos(g):
            multi.AddGeometry(p)
    return multi.UnionCascaded()


def poligono(anillos, oe, on):
    p = ogr.Geometry(ogr.wkbPolygon)
    for anillo in anillos:
        r = ogr.Geometry(ogr.wkbLinearRing)
        for x, z in anillo + anillo[:1]:
            r.AddPoint_2D(oe + x, on - z)
        p.AddGeometry(r)
    return p


def patios(g):
    n = 0
    for p in poligonos(g):
        for i in range(1, p.GetGeometryCount()):
            hueco = ogr.Geometry(ogr.wkbPolygon)
            hueco.AddGeometry(p.GetGeometryRef(i).Clone())
            n += hueco.GetArea() > 0.5
    return n


escena = json.load(open("/proyecto/public/datos/06139/escena.json"))
oe, on = escena["referencia"]["origen"]
tr = osr.CoordinateTransformation(srs(4326), srs(escena["referencia"]["epsg"]))
t = escena["terreno"]  # la escena recorta los edificios al borde de la rejilla del terreno
x0, z0 = oe + t["x0"], on - t["z0"]
x1, z1 = x0 + (t["ancho"] - 1) * t["paso"], z0 - (t["alto"] - 1) * t["paso"]
rejilla = ogr.CreateGeometryFromWkt(f"POLYGON(({x0} {z1},{x1} {z1},{x1} {z0},{x0} {z0},{x0} {z1}))")
# Mismos retranqueos que la preparación (ajustes).
franjas = [poligono([r["poligono"]], oe, on) for r in json.load(open("/proyecto/public/ajustes/06139.json")).get("retranqueos", [])]
originales = {}
for f in json.load(open("/proyecto/datos/catastro/catastro-buildingpart.geojson"))["features"]:
    g = ogr.CreateGeometryFromJson(json.dumps(f["geometry"]))
    g.Transform(tr)
    g.FlattenTo2D()
    plantas = f["properties"]["numberOfFloorsAboveGround"]
    g = g.Intersection(rejilla)
    for franja in franjas:
        g = g.Difference(franja)
    if plantas and g.GetArea() > 0.01:
        originales.setdefault(f["properties"]["localId"].split("_part")[0], []).append((f["properties"]["localId"], g))
cuerpos = {}
for c in escena["envolventes"]:
    cuerpos.setdefault(c["edificio"], []).append(c)

res = {"edificios": len(cuerpos), "niveles": 0, "totalPatios": 0, "superficie": [], "patios": [], "piezas": [], "unidas": []}
for ident, lista in cuerpos.items():
    alturas = {p["id"]: p["altura"] for c in lista for p in c["partes"]}
    for h in sorted(set(alturas.values())):
        res["niveles"] += 1
        fuente = unir(g for pid, g in originales[ident] if alturas.get(pid, 0) >= h)
        nueva = unir(poligono(pol, oe, on) for c in lista for k, nivel in enumerate(c["niveles"])
                     if c["alturas"][k] == min((a for a in c["alturas"] if a >= h), default=None) for pol in nivel)
        tolerancia = 0.05 * fuente.Boundary().Length() + 0.1
        if abs(fuente.GetArea() - nueva.GetArea()) > tolerancia:
            res["superficie"].append(f"{ident}@{h}")
    base = unir(g for _, g in originales[ident])
    res["totalPatios"] += patios(base)
    if patios(base) != sum(patios(poligono(pol, oe, on)) for c in lista for pol in c["niveles"][0]):
        res["patios"].append(ident)
    if len(poligonos(base)) != len(lista):
        # Aceptable solo si las piezas originales distan 5 cm o menos (engordadas 2,8 cm se tocan).
        juntas = len(poligonos(unir(p.Buffer(0.028) for p in poligonos(base))))
        res["unidas" if juntas <= len(lista) < len(poligonos(base)) else "piezas"].append(ident)
print(json.dumps(res))
