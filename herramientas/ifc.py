"""Escribe un IFC4 georreferenciado con la envolvente exterior. Lo llama herramientas/exportar.ts.

Ejes: X = este, Y = norte, Z = cota - cotaBase, en metros desde el origen de la escena.
"""
import json
import sys
import uuid

import ifcopenshell
import ifcopenshell.guid

ALCANCE = ("Envolvente exterior por niveles derivada solo de Catastro INSPIRE BU. Altura ESTIMADA "
           "a partir del número de plantas; cubierta plana provisional. Sin forjados, huecos, "
           "particiones, materiales ni espesores.")


def guid(*claves):
    return ifcopenshell.guid.compress(uuid.uuid5(uuid.NAMESPACE_URL, "/".join(map(str, claves))).hex)


def caras(cuerpo):
    """Caras (lista de lazos de puntos XYZ) con la normal hacia fuera."""
    base, mayor, alturas = cuerpo["base"], cuerpo["suelo"], cuerpo["alturas"]

    def lazo(anillo, z):
        return [(round(x, 3), round(-y, 3), round(z, 3)) for x, y in anillo]

    for pol in cuerpo["niveles"][0]:  # base, mirando hacia abajo
        yield [lazo(r, base)[::-1] for r in pol]
    for k, nivel in enumerate(cuerpo["niveles"]):
        z0 = mayor + alturas[k - 1] if k else base
        z1 = mayor + alturas[k]
        for pol in nivel:
            for r in pol:
                bajo, alto = lazo(r, z0), lazo(r, z1)
                for i in range(len(r)):
                    j = (i + 1) % len(r)
                    yield [[bajo[i], bajo[j], alto[j], alto[i]]]
    for c in cuerpo["cubiertas"]:
        yield [lazo(r, mayor + c["h"]) for r in c["anillos"]]


def cerrada(lista):
    """Cada arista se recorre las mismas veces en un sentido que en el otro."""
    saldo = {}
    for cara in lista:
        for lazo in cara:
            for a, b in zip(lazo, lazo[1:] + lazo[:1]):
                k, s = ((a, b), 1) if a < b else ((b, a), -1)
                saldo[k] = saldo.get(k, 0) + s
    return not any(saldo.values())


def main(entrada, salida):
    d = json.load(open(entrada, encoding="utf-8"))
    f = ifcopenshell.file(schema="IFC4")
    punto = lambda p: f.createIfcCartesianPoint([float(v) for v in p])
    ejes = f.createIfcAxis2Placement3D(punto((0, 0, 0)), None, None)
    metro = f.createIfcSIUnit(None, "LENGTHUNIT", None, "METRE")
    unidades = f.createIfcUnitAssignment([metro, f.createIfcSIUnit(None, "PLANEANGLEUNIT", None, "RADIAN")])
    contexto = f.createIfcGeometricRepresentationContext(None, "Model", 3, 1e-5, ejes, f.createIfcDirection([float(v) for v in d["norte"]]))
    proyecto = f.createIfcProject(guid("proyecto"), None, "Envolvente catastral", ALCANCE, None, None, None, [contexto], unidades)
    crs = f.createIfcProjectedCRS(f"EPSG:{d['epsg']}", "ETRS89 / UTM zona 30N" if d["epsg"] == 25830 else None,
                                  "ETRS89", "Altitud ortométrica del MDT05 (IGN)", "UTM", None, metro)
    f.createIfcMapConversion(contexto, crs, float(d["origen"][0]), float(d["origen"][1]), float(d["cotaBase"]), 1.0, 0.0, 1.0)

    def colocacion(relativa=None):
        return f.createIfcLocalPlacement(relativa, ejes)

    lugar_sitio = colocacion()
    sitio = f.createIfcSite(guid("sitio"), None, "Casco urbano", None, None, lugar_sitio, None, None, "ELEMENT")
    f.createIfcRelAggregates(guid("rel", "sitio"), None, None, None, proyecto, [sitio])

    def texto(valor):
        if isinstance(valor, bool):
            return f.create_entity("IfcBoolean", valor)
        if isinstance(valor, float):
            return f.create_entity("IfcReal", valor)
        return f.create_entity("IfcText", str(valor))

    edificios, abiertas = [], 0
    for e in d["edificios"]:
        ref, partes = e["ref"], {}
        for c in e["cuerpos"]:
            partes.update({p["id"]: p for p in c["partes"]})
        lugar = colocacion(lugar_sitio)
        edificio = f.createIfcBuilding(guid(ref), None, ref, ALCANCE, None, lugar, None, None, "ELEMENT", None, None, None)
        edificios.append(edificio)
        elementos = []
        for n, c in enumerate(e["cuerpos"]):
            indice, lista = {}, list(caras(c))
            es_cerrada = cerrada(lista)
            abiertas += not es_cerrada
            poligonales = []
            for cara in lista:
                lazos = [[indice.setdefault(p, len(indice) + 1) for p in lazo] for lazo in cara]
                poligonales.append(f.createIfcIndexedPolygonalFaceWithVoids(lazos[0], lazos[1:]) if len(lazos) > 1
                                   else f.createIfcIndexedPolygonalFace(lazos[0]))
            puntos = f.createIfcCartesianPointList3D([list(p) for p in indice])
            malla = f.createIfcPolygonalFaceSet(puntos, es_cerrada, poligonales, None)
            forma = f.createIfcShapeRepresentation(contexto, "Body", "Tessellation", [malla])
            elementos.append(f.createIfcBuildingElementProxy(
                guid(ref, n), None, f"Envolvente exterior {n + 1}", None, "EnvolventeExterior", colocacion(lugar),
                f.createIfcProductDefinitionShape(None, None, [forma]), None, None))
        f.createIfcRelContainedInSpatialStructure(guid("contiene", ref), None, None, None, elementos, edificio)
        plantas = {i: "sin dato" if p["plantas"] is None else str(p["plantas"]) for i, p in partes.items()}
        plantas.update({i: "0" for c in e["cuerpos"] for i in c["sinVolumen"]})  # cero no es "sin dato"
        usos = sorted({c["uso"] for c in e["cuerpos"] if c["uso"]})
        datos = {
            "ReferenciaCatastral": ref,
            "PlantasSobreRasantePorParte": "; ".join(f"{i}={v}" for i, v in sorted(plantas.items())),
            "AlturaPorParte_m": "; ".join(f"{i}={p['altura']:g}" for i, p in sorted(partes.items())),
            "MetrosPorPlanta": float(d["metros"]),
            "MetodoAltura": "plantas sobre rasante x metros por planta; apoyo en la cota más alta del contorno",
            "AlturaEstimada": True,
            "PartesConReserva": ", ".join(i for i, p in sorted(partes.items()) if p["reserva"]) or "ninguna",
            "PartesConAlturaManual": ", ".join(i for i, p in sorted(partes.items()) if p["manual"]) or "ninguna",
            "Fuente": "Dirección General del Catastro, INSPIRE BU",
            "RecortadoPorElBordeDelTerreno": any(c.get("recortado") for c in e["cuerpos"]),
            "Alcance": ALCANCE,
        }
        if usos:
            datos["UsoDominante"] = ", ".join(usos)
        conjunto = f.createIfcPropertySet(guid("pset", ref), None, "Catastro_BU", None,
                                          [f.createIfcPropertySingleValue(k, None, texto(v), None) for k, v in datos.items()])
        f.createIfcRelDefinesByProperties(guid("define", ref), None, None, None, [edificio], conjunto)
    f.createIfcRelAggregates(guid("rel", "edificios"), None, None, None, sitio, edificios)
    f.write(salida)
    print(f"{salida}: {len(edificios)} edificios, {len(f.by_type('IfcBuildingElementProxy'))} cuerpos, "
          f"{abiertas} mallas sin cerrar")
    return 1 if abiertas else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:3]))
