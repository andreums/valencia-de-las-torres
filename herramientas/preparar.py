#!/usr/bin/env python3
"""Convierte un paquete de capas (salida de replica.py) en recursos estáticos para el visor.

Unidades de salida: metros locales, x = este - origenE, z = origenN - norte.
Las cotas NO se calculan aquí: el visor usa una única función de muestreo sobre terreno.bin.
"""
import argparse
import array
import json
import math
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path

from osgeo import gdal, ogr, osr

sys.path.insert(0, str(Path(__file__).resolve().parent))
from agua import preparar_agua  # noqa: E402
from arboles import fusionar  # noqa: E402
from calle import preparar_calle  # noqa: E402
from envolvente import cuerpos  # noqa: E402

gdal.UseExceptions()
ogr.UseExceptions()
osr.UseExceptions()

RAIZ = Path(__file__).resolve().parents[1]
# De mayor a menor prioridad: cada superficie resta las anteriores para no solaparse.
CLASES = ("asfalto", "calle", "plaza", "peatonal", "camino", "piscina", "pista", "parque")


def leer_json(ruta):
    return json.loads(ruta.read_text(encoding="utf-8"))


def escribir(ruta, valor):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(json.dumps(valor, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def srs(codigo):
    ref = osr.SpatialReference()
    ref.ImportFromEPSG(codigo)
    ref.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return ref


def simples(geom):
    """Descompone multigeometrías y colecciones en geometrías simples."""
    if geom is None or geom.IsEmpty():
        return
    if geom.GetGeometryCount() and geom.GetGeometryName() not in ("POLYGON", "LINESTRING"):
        for i in range(geom.GetGeometryCount()):
            yield from simples(geom.GetGeometryRef(i))
    else:
        yield geom.Clone()  # las referencias OGR mueren con su geometría madre


def poligonos(geom):
    return [g for g in simples(geom) if g.GetGeometryName() == "POLYGON" and g.GetArea() > 0.05]


def palabras(nombre):
    return frozenset(nombre.lower().split()) - {"de", "del", "la", "el", "los", "las"}


def cargar(ruta, transformacion):
    for f in leer_json(ruta)["features"]:
        if not f.get("geometry"):
            continue
        g = ogr.CreateGeometryFromJson(json.dumps(f["geometry"]))
        g.Transform(transformacion)
        g.FlattenTo2D()
        props = f.get("properties") or {}
        if "id" in f:
            props.setdefault("id", f["id"])  # Overture lo pone fuera de properties
        yield g, props


def rectangulo(x0, y0, x1, y1):
    return ogr.CreateGeometryFromWkt(f"POLYGON(({x0} {y0},{x1} {y0},{x1} {y1},{x0} {y1},{x0} {y0}))")


def capa(paquete, nombre):
    """replica.py deja las capas en la raíz de --salida; el paquete entregado, en capas/."""
    return next((r for r in (paquete / "capas" / nombre, paquete / nombre) if r.exists()), None)


def recortar_casco(paquete, destino, epsg):
    """Si el paquete no trae casco-urbano/: envolvente de vías residenciales + 200 m, ajustada a 5 m."""
    a_metros = osr.CoordinateTransformation(srs(4326), srs(epsg))
    if not capa(paquete, "osm.geojson") or not capa(paquete, "terreno.tif"):
        raise SystemExit("sin casco-urbano/ se necesitan osm.geojson y terreno.tif para recortarlo")
    elementos = list(cargar(capa(paquete, "osm.geojson"), a_metros))
    cajas = [g.GetEnvelope() for g, p in elementos if p.get("tags", {}).get("highway") == "residential"]
    if not cajas:
        raise ValueError("no hay vías residenciales para delimitar el casco urbano")
    x0 = 5 * math.floor((min(c[0] for c in cajas) - 200) / 5)
    x1 = 5 * math.ceil((max(c[1] for c in cajas) + 200) / 5)
    y0 = 5 * math.floor((min(c[2] for c in cajas) - 200) / 5)
    y1 = 5 * math.ceil((max(c[3] for c in cajas) + 200) / 5)
    destino.mkdir(parents=True, exist_ok=True)
    gdal.Translate(str(destino / "terreno.tif"), str(capa(paquete, "terreno.tif")), projWin=[x0, y1, x1, y0])
    a_grados = osr.CoordinateTransformation(srs(epsg), srs(4326))
    caja, feats = rectangulo(x0, y0, x1, y1), []
    for g, p in elementos:
        parte = g.Intersection(caja)
        if not parte.IsEmpty():
            parte.Transform(a_grados)
            feats.append({"type": "Feature", "geometry": json.loads(parte.ExportToJson()), "properties": p})
    escribir(destino / "osm.geojson", {"type": "FeatureCollection", "features": feats})


def convertir_catastro(args, ine, errores):
    """Devuelve la carpeta con los GeoJSON catastrales, convirtiéndolos con replica.py si hace falta."""
    carpeta = RAIZ / "datos/catastro" if ine == "06139" else RAIZ / f"datos/catastro-{ine}"
    for hecha in (args.paquete, carpeta):
        if (hecha / "catastro-building.geojson").exists():
            return hecha
    zips = [args.zip_catastro] if args.zip_catastro else sorted((RAIZ / "datos/fuentes").glob(f"*BU*{ine}*.zip"))
    if not zips:
        errores["catastro"] = f"falta el ZIP BU de {ine} en datos/fuentes/ (o indícalo con --zip-catastro)"
        return None
    if carpeta.exists() and any(carpeta.iterdir()):
        errores["catastro"] = f"{carpeta.name} está incompleta; vacíala y repite"
        return None
    r = subprocess.run([sys.executable, str(RAIZ / "replica.py"), "--ine", ine, "--salida", str(carpeta),
                        "--zip-catastro", str(zips[0]), "--capas", "catastro"])
    if r.returncode:
        errores["catastro"] = "replica.py no pudo convertir el ZIP BU"
        return None
    return carpeta


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--paquete", type=Path, default=RAIZ, help="Carpeta con manifest.json, capas/ y replica.py")
    ap.add_argument("--zip-catastro", type=Path, help="ZIP BU, si su código catastral no coincide con el INE")
    ap.add_argument("--ajustes", type=Path, help="otro archivo de ajustes (para pruebas)")
    ap.add_argument("--salida", type=Path, help="otra carpeta de salida (para pruebas)")
    args = ap.parse_args()
    manifiesto = leer_json(args.paquete / "manifest.json")
    ine = manifiesto["codigo_ine"]
    errores, avisos = {}, []

    # La referencia (CRS, origen y cota base) se fija la primera vez y no se vuelve a calcular:
    # así una descarga posterior o el resto del término no desplazan lo ya colocado.
    ruta_ref = RAIZ / f"config/{ine}.json"
    if ruta_ref.exists():
        ref = leer_json(ruta_ref)
    else:
        proyecto = manifiesto["proyecto"]
        ref = {"epsg": proyecto["epsg"], "origen": proyecto["origen_local_m"],
               "cotaBase": math.floor(manifiesto["capas"]["terreno"]["elevacion_min_m"])}
        ruta_ref.parent.mkdir(parents=True, exist_ok=True)
        ruta_ref.write_text(json.dumps(ref, indent=2) + "\n", encoding="utf-8")
    epsg, (oe, on) = ref["epsg"], ref["origen"]
    metros = ref.get("metrosPorPlanta", 3.2)  # configurable en config/{ine}.json
    ruta_aj = args.ajustes or RAIZ / f"public/ajustes/{ine}.json"
    ajustes_edif = (leer_json(ruta_aj).get("edificios") or {}) if ruta_aj.exists() else {}
    ruta_alturas = RAIZ / f"datos/alturas-{ine}-lidar.json"  # aleros medidos (herramientas/alturas.py)
    medidas = leer_json(ruta_alturas) if ruta_alturas.exists() else {}
    anchuras = leer_json(RAIZ / "config/anchuras.json")

    casco = args.paquete / "casco-urbano"
    if not (casco / "terreno.tif").exists():
        casco = RAIZ / f"datos/casco-{ine}"
        recortar_casco(args.paquete, casco, epsg)

    # --- Terreno: un vértice en el centro de cada píxel ---
    ds = gdal.Open(str(casco / "terreno.tif"))
    gt = ds.GetGeoTransform()
    if gt[2] or gt[4] or gt[5] >= 0:
        raise ValueError("se espera un ráster con el norte arriba y sin rotación")
    ancho, alto = ds.RasterXSize, ds.RasterYSize
    banda = ds.GetRasterBand(1)
    nodata = banda.GetNoDataValue()
    valores = array.array("f", banda.ReadRaster(0, 0, ancho, alto, buf_type=gdal.GDT_Float32))
    for i, v in enumerate(valores):
        if (nodata is not None and v == nodata) or not math.isfinite(v):
            valores[i] = -9999.0
    px, py = gt[1], -gt[5]
    e0, n0 = gt[0] + px / 2, gt[3] - py / 2  # centro del píxel noroeste
    salida = args.salida or RAIZ / f"public/datos/{ine}"
    salida.mkdir(parents=True, exist_ok=True)
    (salida / "terreno.bin").write_bytes(valores.tobytes())
    dentro = rectangulo(e0, n0 - (alto - 1) * py, e0 + (ancho - 1) * px, n0)

    def local(anillo):
        return [[round(anillo.GetX(i) - oe, 2), round(on - anillo.GetY(i), 2)] for i in range(anillo.GetPointCount())]

    def anillos(poligono):
        return [local(poligono.GetGeometryRef(i))[:-1] for i in range(poligono.GetGeometryCount())]

    a_metros = osr.CoordinateTransformation(srs(4326), srs(epsg))

    # --- OpenStreetMap ---
    superficies = {c: ogr.Geometry(ogr.wkbMultiPolygon) for c in CLASES}
    ejes, puentes, cruces, lugares, sin_tunel = [], [], [], [], 0
    lineas_viarias = []
    elementos_osm = []
    if (casco / "osm.geojson").exists():
        elementos_osm = cargar(casco / "osm.geojson", a_metros)
    else:
        errores["osm"] = "falta casco-urbano/osm.geojson"
    for g, props in elementos_osm:
        tags, oid = props.get("tags", {}), props.get("osm_id")
        via = tags.get("highway")
        tipo = g.GetGeometryName()
        if via and "LINESTRING" in tipo:
            try:
                w = float(str(tags["width"]).replace(",", ".").removesuffix("m").strip())
                estimada = False
            except (KeyError, ValueError):
                w, estimada = anchuras.get(via, anchuras["_defecto"]), True
            clase = ("asfalto" if via.split("_")[0] in ("motorway", "trunk", "primary", "secondary", "tertiary")
                     else "camino" if via == "track"
                     else "peatonal" if via in ("footway", "path", "pedestrian", "steps", "cycleway") else "calle")
            for tramo in simples(g.Intersection(dentro)):
                if tramo.GetGeometryName() != "LINESTRING":
                    continue
                eje = {"id": oid, "nombre": tags.get("name"), "tipo": via, "ancho": w,
                       "anchoEstimado": estimada, "pts": local(tramo)}
                if tags.get("tunnel", "no") != "no":
                    sin_tunel += 1  # un túnel no se dibuja sobre el terreno
                    continue
                ejes.append(eje)
                if tags.get("bridge", "no") != "no":
                    puentes.append(eje)
                    continue
                lineas_viarias.append(tramo.Clone())
                for p in poligonos(tramo.Buffer(w / 2, 6)):
                    superficies[clase].AddGeometry(p)
        elif "POLYGON" in tipo:
            ocio = tags.get("leisure")
            clase = ("plaza" if via or tags.get("place") == "square" else
                     "piscina" if ocio == "swimming_pool" else "pista" if ocio == "pitch" else
                     "parque" if ocio in ("park", "garden") else None)
            if clase:
                for p in poligonos(g.Intersection(dentro)):
                    superficies[clase].AddGeometry(p)
        if via == "crossing" and tipo == "POINT":
            cruces.append({"id": oid, "x": round(g.GetX() - oe, 2), "z": round(on - g.GetY(), 2)})
        nombre = tags.get("name")
        if not via and (nombre or tags.get("amenity") or tags.get("shop")):
            c = g.Centroid()
            if dentro.Contains(c):
                lugares.append({"id": oid, "nombre": nombre, "clase": tags.get("amenity") or tags.get("shop")
                                or tags.get("leisure") or tags.get("tourism"),
                                "x": round(c.GetX() - oe, 2), "z": round(on - c.GetY(), 2)})

    # Unir por clase, restar las prioritarias y trocear por los triángulos del terreno.
    ocupado, piezas = None, {}
    for clase in CLASES:
        if superficies[clase].IsEmpty():
            continue
        union = superficies[clase].UnionCascaded().Intersection(dentro)
        resto = union if ocupado is None else union.Difference(ocupado)
        ocupado = union if ocupado is None else ocupado.Union(union)
        lista = []
        for poli in poligonos(resto):
            xa, xb, ya, yb = poli.GetEnvelope()
            i0, i1 = max(0, int((xa - e0) // px)), min(ancho - 2, int((xb - e0) // px))
            j0, j1 = max(0, int((n0 - yb) // py)), min(alto - 2, int((n0 - ya) // py))
            for tj in range(j0, j1 + 1, 8):  # bloques de 8 celdas para abaratar las intersecciones
                for ti in range(i0, i1 + 1, 8):
                    bloque = poli.Intersection(rectangulo(e0 + ti * px, n0 - (tj + 8) * py,
                                                          e0 + (ti + 8) * px, n0 - tj * py))
                    if bloque.IsEmpty():
                        continue
                    for j in range(tj, min(tj + 8, j1 + 1)):
                        for i in range(ti, min(ti + 8, i1 + 1)):
                            w, n, e, s = e0 + i * px, n0 - j * py, e0 + (i + 1) * px, n0 - (j + 1) * py
                            for tri in (((w, n), (e, n), (w, s)), ((e, n), (e, s), (w, s))):
                                t = ogr.CreateGeometryFromWkt("POLYGON((%s))" % ",".join(
                                    f"{x} {y}" for x, y in (*tri, tri[0])))
                                if not bloque.Intersects(t):
                                    continue
                                for trozo in poligonos(bloque.Intersection(t)):
                                    lista.append(anillos(trozo))
        piezas[clase] = lista

    # --- Catastro ---
    edificios, volumenes, recuento = [], [], Counter()
    envolventes, total_bu = [], {}
    carpeta = convertir_catastro(args, ine, errores)
    if carpeta:
        # Retranqueos documentados en los ajustes: franjas que se quitan a huellas y partes.
        quitar = []
        for r in (leer_json(ruta_aj).get("retranqueos") or []) if ruta_aj.exists() else []:
            anillo = ogr.Geometry(ogr.wkbLinearRing)
            for x, z in r["poligono"] + r["poligono"][:1]:
                anillo.AddPoint_2D(oe + x, on - z)
            franja = ogr.Geometry(ogr.wkbPolygon)
            franja.AddGeometry(anillo)
            quitar.append(franja)

        def retranquear(g):
            for franja in quitar:
                if g.Intersects(franja):
                    g = g.Difference(franja)
            return g

        partes = {}
        for g, p in cargar(carpeta / "catastro-buildingpart.geojson", a_metros):
            g = retranquear(g)
            partes.setdefault(p["localId"].split("_part")[0], []).append((g, p))
        def a_local(g):
            """Polígonos en metros locales (x, z), listos para la envolvente."""
            multi = ogr.Geometry(ogr.wkbMultiPolygon)
            for pol in poligonos(g):
                nuevo = ogr.Geometry(ogr.wkbPolygon)
                for i in range(pol.GetGeometryCount()):
                    anillo = ogr.Geometry(ogr.wkbLinearRing)
                    for x, z in local(pol.GetGeometryRef(i)):
                        anillo.AddPoint_2D(x, z)
                    nuevo.AddGeometry(anillo)
                multi.AddGeometry(nuevo)
            return multi

        total_bu = {"huellas": 0, "partes": sum(len(v) for v in partes.values()),
                    "edificiosConDistintasPlantas": sum(1 for v in partes.values() if len(
                        {q["numberOfFloorsAboveGround"] for _, q in v if q["numberOfFloorsAboveGround"]}) > 1)}
        for huella, p in cargar(carpeta / "catastro-building.geojson", a_metros):
            total_bu["huellas"] += 1
            huella = retranquear(huella)
            if not dentro.Contains(huella.Centroid()):
                continue
            ident = p["localId"]
            recuento["huellas"] += 1
            trozos = partes.get(ident, [])
            recuento["partes"] += len(trozos)
            entero = lambda v: None if v in (None, "") else int(v)
            if len({entero(q.get("numberOfFloorsAboveGround")) for _, q in trozos} - {None, 0}) > 1:
                recuento["edificiosConDistintasPlantas"] += 1
            propios = cuerpos(
                ident, a_local(huella.Intersection(dentro)),
                [(q["localId"], entero(q.get("numberOfFloorsAboveGround")), a_local(g.Intersection(dentro))) for g, q in trozos],
                p.get("currentUse"), metros, ajustes_edif, recuento, entero(p.get("numberOfFloorsAboveGround")), medidas)
            if huella.Difference(dentro).GetArea() > 0.5:  # se sale de la rejilla del terreno: queda incompleto
                recuento["edificiosRecortadosPorElBorde"] += 1
                for c in propios:
                    c["recortado"] = True
            envolventes += propios
            if not trozos:
                recuento["huellasSinPartes"] += 1
                trozos = [(huella, {**p, "localId": ident})]
            else:  # superficie de la huella que ninguna parte cubre (las de 0 plantas también cuentan)
                union = ogr.Geometry(ogr.wkbMultiPolygon)
                for g, _ in trozos:
                    for pol in poligonos(g):
                        union.AddGeometry(pol)
                resto = huella.Difference(union.UnionCascaded())
                if not resto.IsEmpty() and resto.Buffer(-0.3).GetArea() > 4:
                    recuento["restosSinParte"] += 1
                    trozos = trozos + [(resto, {"localId": ident})]
            for g, q in trozos:
                plantas = q.get("numberOfFloorsAboveGround")
                plantas = None if plantas in (None, "") else int(plantas)
                if plantas == 0:
                    recuento["partesSinPlantasSobreRasante"] += 1
                    continue
                if plantas:
                    altura, origen = round(plantas * metros, 2), f"estimada: plantas x {metros:g} m".replace(".", ",")
                else:
                    altura, origen = metros, "estimada: reserva sin dato de plantas"
                    recuento["volumenesConAlturaDeReserva"] += 1
                if q["localId"] in medidas:
                    altura, origen = medidas[q["localId"]], "medida: alero en LiDAR PNOA 2023"
                for pol in poligonos(g.Intersection(dentro)):
                    volumenes.append(pol.Clone())
                    edificios.append({"id": q["localId"], "edificio": ident, "plantas": plantas,
                                      "altura": altura, "origenAltura": origen,
                                      "uso": p.get("currentUse"), "anillos": anillos(pol)})
        recuento["volumenes"] = len(edificios)

    # --- Comprobación de alineación OSM / Catastro ---
    total = sum(l.Length() for l in lineas_viarias)
    masa = ogr.Geometry(ogr.wkbMultiPolygon)
    for v in volumenes:
        masa.AddGeometry(v)
    masa = masa.UnionCascaded() if volumenes else None
    invadido = sum(l.Intersection(masa).Length() for l in lineas_viarias) if masa else 0

    # --- Inicio a pie: calle con nombre, fuera de edificios y lo más cerca posible del ayuntamiento ---
    ancla = next(((l["x"], l["z"]) for l in lugares if l["clase"] == "townhall"), None)
    centro = (round(e0 - oe + (ancho - 1) * px / 2, 2), round(on - n0 + (alto - 1) * py / 2, 2))
    if ancla is None:
        ancla = ((sum(l["x"] for l in lugares) / len(lugares), sum(l["z"] for l in lugares) / len(lugares))
                 if lugares else centro)
    candidatos = []
    for eje in ejes:
        if eje["tipo"] != "residential" or not eje["nombre"]:
            continue
        for (ax, az), (bx, bz) in zip(eje["pts"], eje["pts"][1:]):
            largo = math.hypot(bx - ax, bz - az)
            if largo < 8:
                continue
            mx, mz = (ax + bx) / 2, (az + bz) / 2
            punto = ogr.Geometry(ogr.wkbPoint)
            punto.AddPoint_2D(mx + oe, on - mz)
            if masa is None or masa.Distance(punto) > 1.2:
                candidatos.append((math.hypot(mx - ancla[0], mz - ancla[1]),
                                   {"x": round(mx, 2), "z": round(mz, 2), "calle": eje["nombre"],
                                    "rumbo": round(math.atan2(-(bx - ax), -(bz - az)), 3)}))
    inicio = min(candidatos, key=lambda c: c[0])[1] if candidatos else {"x": ancla[0], "z": ancla[1], "rumbo": 0, "calle": None}

    # --- Overture Maps (opcional, ver scripts/overture.sh): portales y lugares que OSM no tiene ---
    direcciones, overture = [], RAIZ / f"datos/overture-{ine}"
    if (overture / "address.geojson").exists():
        for g, p in cargar(overture / "address.geojson", a_metros):
            if dentro.Contains(g) and p.get("street") and p.get("number"):
                direcciones.append([round(g.GetX() - oe, 2), round(on - g.GetY(), 2), p["street"], str(p["number"])])
    if (overture / "place.geojson").exists():
        previos = [(palabras(l["nombre"] or ""), l["x"], l["z"]) for l in lugares]
        for g, p in cargar(overture / "place.geojson", a_metros):
            nombre = (p.get("names") or {}).get("primary")
            fuentes = {s.get("dataset") for s in p.get("sources", [])}
            # Solo Meta: en este casco BrightQuery situaba empresas de Valencia capital y Foursquare, bancos cerrados.
            if not (nombre and "meta" in fuentes and p.get("confidence", 0) >= 0.45 and dentro.Contains(g)):
                continue
            if p.get("operating_status") == "permanently_closed" or p.get("basic_category") == "b2b_service":
                continue
            x, z, clave = round(g.GetX() - oe, 2), round(on - g.GetY(), 2), palabras(nombre)
            if any(math.hypot(x - a, z - b) < 30 or (n and (n <= clave or clave <= n)) for n, a, b in previos):
                continue
            lugares.append({"id": "overture/" + p["id"], "nombre": nombre, "clase": p.get("basic_category"),
                            "x": x, "z": z, "sinVerificar": True})

    ids_osm = {e["id"] for e in ejes} | {l["id"] for l in lugares}
    ids_edif = {e["id"] for e in edificios} | {e["edificio"] for e in edificios}
    if ruta_aj.exists():  # solo se lee: la importación nunca escribe los ajustes
        aj = leer_json(ruta_aj)
        huerfanos = [i for i in aj.get("edificios", {}) if i not in ids_edif]
        huerfanos += [c["via"] for c in aj.get("cruces", []) + aj.get("mobiliario", []) if c["via"] not in ids_osm]
        huerfanos += [i for i in aj.get("lugares", {}) if i not in ids_osm]
        if huerfanos:
            avisos.append(f"ajustes con ID sin correspondencia: {huerfanos}")

    creditos = []
    for nombre, prefijo in (("osm", ""), ("terreno", "IGN/CNIG · ")):
        if nombre in manifiesto["capas"]:
            creditos.append(prefijo + manifiesto["capas"][nombre]["atribucion"])
    if edificios:
        creditos.append("Dirección General del Catastro")
    if direcciones or any(l.get("sinVerificar") for l in lugares):
        creditos.append("Overture Maps Foundation")
    info = {"recuentos": dict(recuento), "ejes": len(ejes), "puentes": len(puentes), "tunelesOmitidos": sin_tunel,
            "crucesOSM": len(cruces), "lugares": len(lugares),
            "lugaresOverture": sum(1 for l in lugares if l.get("sinVerificar")), "portales": len(direcciones),
            "longitudViariaDentroDeEdificiosPct": round(100 * invadido / total, 3) if total else None,
            "errores": errores, "avisos": avisos, "metrosPorPlanta": metros, "catastroTotal": total_bu,
            "cuerpos": len(envolventes), "cuerposConEscalon": sum(1 for c in envolventes if len(c["alturas"]) > 1)}
    # Lat/lon de las cuatro esquinas de la rejilla (NO, NE, SO, SE) para enlazar con mapas externos.
    a_grados = osr.CoordinateTransformation(srs(epsg), srs(4326))
    geo = []
    for n in (n0, n0 - (alto - 1) * py):
        for e in (e0, e0 + (ancho - 1) * px):
            lon, lat, _ = a_grados.TransformPoint(e, n)
            geo.append([round(lat, 7), round(lon, 7)])

    orto = RAIZ / f"datos/ortofoto-{ine}.jpg"  # opcional, ver scripts/ortofoto.sh
    if orto.exists():
        shutil.copyfile(orto, salida / "orto.jpg")
        creditos.append("Obra derivada de PNOA máxima actualidad CC-BY 4.0 scne.es")
    else:
        (salida / "orto.jpg").unlink(missing_ok=True)

    # --- Terreno desde LiDAR (opcional, ver scripts/lidar.sh): sustituye al MDT, que viene en metros enteros ---
    fino = RAIZ / f"datos/terreno-{ine}-lidar.bin"
    if fino.exists() and fino.stat().st_size == (salida / "terreno.bin").stat().st_size:
        shutil.copyfile(fino, salida / "terreno.bin")
        creditos.append("Obra derivada de LiDAR-PNOA 2023 CC-BY 4.0 scne.es")

    # --- Árboles (opcional, ver scripts/arboles.sh) ---
    carpeta_arb = RAIZ / f"datos/arboles-{ine}"
    aj_todo = leer_json(ruta_aj) if ruta_aj.exists() else {}
    if (carpeta_arb / "osm.json").exists() or (carpeta_arb / "lidar.json").exists():
        nodos, hileras = [], []

        def punto(lat, lon):
            e_, n_, _ = a_metros.TransformPoint(lon, lat)
            return [e_ - oe, on - n_]

        def sobre_terreno(x, z):
            return dentro.Contains(ogr.CreateGeometryFromWkt(f"POINT({x + oe} {on - z})"))

        if (carpeta_arb / "osm.json").exists():
            for el in leer_json(carpeta_arb / "osm.json")["elements"]:
                if el["type"] == "node":
                    x, z = punto(el["lat"], el["lon"])
                    if sobre_terreno(x, z):
                        nodos.append((el["id"], x, z, el.get("tags", {})))
                elif el["type"] == "way":
                    pts = [punto(p["lat"], p["lon"]) for p in el["geometry"]]
                    if all(sobre_terreno(x, z) for x, z in pts):
                        hileras.append((el["id"], pts, el.get("tags", {})))
        lidar = leer_json(carpeta_arb / "lidar.json") if (carpeta_arb / "lidar.json").exists() else {}
        cfg = leer_json(RAIZ / "config/arboles.json")
        modelados = [p for i, l in cfg["yaModelados"].items() if i in (aj_todo.get("modelos") or {}) for p in l]
        arboles, descartados, informe = fusionar(
            nodos, hileras, lidar.get("copas", []), ejes, [b for c in envolventes for b in c["niveles"][0]],
            aj_todo.get("arboles") or {}, modelados, cfg, (oe, on))
        informe["coberturaLidarPct"] = lidar.get("coberturaPct")
        if informe["huerfanos"]:
            avisos.append(f"ajustes de árboles sin correspondencia: {informe['huerfanos']}")
        escribir(salida / "arboles.json", {"informe": informe, "arboles": arboles, "descartados": descartados})
        info["arboles"] = informe
        if informe["conLidar"]:
            if not any("LiDAR-PNOA" in c for c in creditos):
                creditos.append("Obra derivada de LiDAR-PNOA 2023 CC-BY 4.0 scne.es")
    else:
        (salida / "arboles.json").unlink(missing_ok=True)

    # --- Patrimonio del agua (opcional: config/agua-INE.json) ---
    ruta_agua, dem = RAIZ / f"config/agua-{ine}.json", capa(args.paquete, "terreno.tif")
    if ruta_agua.exists() and dem:
        def agua_local(lat, lon):
            e_, n_, _ = a_metros.TransformPoint(lon, lat)
            return e_ - oe, on - n_
        agua = preparar_agua(leer_json(ruta_agua), aj_todo.get("agua") or {}, agua_local, dem,
                             {"ancho": ancho, "alto": alto, "paso": px, "x0": e0 - oe, "z0": on - n0},
                             ref, RAIZ / f"datos/agua-{ine}", salida)
        if agua["informe"]["huerfanos"]:
            avisos.append(f"ajustes de agua sin correspondencia: {agua['informe']['huerfanos']}")
        escribir(salida / "agua.json", agua)
        info["agua"] = agua["informe"]
        if any(e["fuente"].startswith("IGN") for e in agua["elementos"]):
            creditos.append("IGN · nomenclátor y BTN25 CC-BY 4.0 scne.es")
    else:
        (salida / "agua.json").unlink(missing_ok=True)

    # --- Tramo a pie con aceras y portales (opcional: config/calle-INE.json) ---
    ruta_calle = RAIZ / f"config/calle-{ine}.json"
    if ruta_calle.exists() and envolventes:
        muros = [m[:4] for c in envolventes for m in c["muros"][0]]
        duenos = [c["edificio"] for c in envolventes for _ in c["muros"][0]]
        tramo_pie = preparar_calle(leer_json(ruta_calle), aj_todo.get("calle") or {}, muros, duenos)
        if tramo_pie["informe"]["huerfanos"]:
            avisos.append(f"ajustes de calle sin correspondencia: {tramo_pie['informe']['huerfanos']}")
        escribir(salida / "calle.json", tramo_pie)
        info["calle"] = tramo_pie["informe"]
    else:
        (salida / "calle.json").unlink(missing_ok=True)

    escribir(salida / "escena.json", {"orto": orto.exists(),
        "nombre": manifiesto["nombre"], "ine": ine, "referencia": ref, "geo": geo,
        "terreno": {"ancho": ancho, "alto": alto, "paso": px, "x0": e0 - oe, "z0": on - n0},
        "superficies": piezas, "ejes": ejes, "puentes": puentes, "cruces": cruces,
        "lugares": lugares, "direcciones": direcciones, "edificios": edificios, "envolventes": envolventes, "inicio": inicio, "creditos": creditos, "info": info})
    print(json.dumps(info, ensure_ascii=False, indent=2))
    print("inicio:", inicio)
    if errores:
        print(f"AVISO: escena generada sin alguna fuente: {errores}", file=sys.stderr)
    return 0  # las capas disponibles se conservan y el visor puede arrancar


if __name__ == "__main__":
    sys.exit(main())
