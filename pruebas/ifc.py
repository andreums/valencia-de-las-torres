"""Abre y valida un IFC exportado y devuelve sus vértices georreferenciados (JSON por la salida estándar)."""
import json
import logging
import sys

import ifcopenshell
import ifcopenshell.validate

errores = []


class Recoge(logging.Handler):
    def emit(self, r):
        errores.append(r.getMessage()[:300])


registro = logging.getLogger("validar")
registro.addHandler(Recoge())
registro.propagate = False
f = ifcopenshell.open(sys.argv[1])
ifcopenshell.validate.validate(f, registro, express_rules=True)
m = f.by_type("IfcMapConversion")[0]
edificios = {}
for b in f.by_type("IfcBuilding"):
    cuerpos = []
    for rel in b.ContainsElements:
        for el in rel.RelatedElements:
            malla = el.Representation.Representations[0].Items[0]
            pts = malla.Coordinates.CoordList
            volumen = 0.0
            area_base = 0.0
            zmin = min(p[2] for p in pts)
            for cara in malla.Faces:
                lazos = [cara.CoordIndex, *(getattr(cara, "InnerCoordIndices", None) or [])]
                for lazo in lazos:  # volumen con signo por abanico; los huecos restan solos
                    a = pts[lazo[0] - 1]
                    for i, j in zip(lazo[1:], lazo[2:]):
                        u, v = pts[i - 1], pts[j - 1]
                        volumen += (a[0] * (u[1] * v[2] - u[2] * v[1]) - a[1] * (u[0] * v[2] - u[2] * v[0])
                                    + a[2] * (u[0] * v[1] - u[1] * v[0])) / 6
                    if all(abs(pts[i - 1][2] - zmin) < 1e-6 for i in lazo):
                        ciclo = [pts[i - 1] for i in lazo]
                        area_base -= sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(ciclo, ciclo[1:] + ciclo[:1])) / 2
            cuerpos.append({
                "cerrada": bool(malla.Closed), "volumen": volumen, "areaBase": area_base,
                "puntos": [[m.Eastings + p[0], m.Northings + p[1], m.OrthogonalHeight + p[2]] for p in pts],
            })
    props = {}
    for rel in b.IsDefinedBy:
        for p in rel.RelatingPropertyDefinition.HasProperties:
            props[p.Name] = p.NominalValue.wrappedValue
    edificios[b.Name] = {"cuerpos": cuerpos, "propiedades": props}
print(json.dumps({"errores": errores, "crs": f.by_type("IfcProjectedCRS")[0].Name, "edificios": edificios}))
