#!/usr/bin/env python3
"""Descarga y prepara las capas geográficas de un municipio español."""
import argparse
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import re
import shutil
import sys
import tempfile
import time
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET
import zipfile

from osgeo import gdal, ogr, osr


OVERPASS = (
    "https://overpass.openstreetmap.fr/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
CATASTRO = "https://www.catastro.hacienda.gob.es"
WCS = "https://servicios.idee.es/wcs-inspire/mdt"
ATOM = "{http://www.w3.org/2005/Atom}"
OSM_CREDIT = "© colaboradores de OpenStreetMap · ODbL"
MDT_CREDIT = "Obra derivada de MDT05-cob1 2008-2015 CC-BY 4.0 scne.es"


def fetch(endpoint, params=None, target=None):
    url = endpoint
    if params:
        url += "?" + urlencode(params, doseq=True)
    req = Request(url, headers={"User-Agent": "ReplicaMunicipal/1.0"})
    for attempt in range(2):
        try:
            with urlopen(req, timeout=72) as response:
                if target is None:
                    return response.read()
                with target.open("wb") as stream:
                    shutil.copyfileobj(response, stream)
                return None
        except (URLError, TimeoutError) as error:
            retryable = not isinstance(error, HTTPError) or error.code in {502, 503, 504}
            if attempt or not retryable:
                raise ValueError(f"{urlsplit(endpoint).netloc}: {error}") from error
            time.sleep(2)


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def feature(geom, props):
    return {"type": "Feature", "geometry": geom, "properties": props}


def collection(features):
    return {"type": "FeatureCollection", "features": features}


def overpass(query, predicate, preferred=None):
    failures = []
    endpoints = (preferred, *OVERPASS) if preferred else OVERPASS
    for endpoint in dict.fromkeys(endpoints):
        try:
            data = json.loads(fetch(endpoint, {"data": query}))
            if data.get("remark") or not predicate(data):
                raise ValueError(data.get("remark") or "respuesta sin los elementos esperados")
            return data, endpoint
        except (ValueError, OSError) as error:
            failures.append(f"{urlsplit(endpoint).hostname}: {error}")
    raise ValueError(" | ".join(failures))


def coordinates(geometry):
    return [(point["lon"], point["lat"]) for point in geometry]


def make_rings(lines):
    pending = [list(line) for line in lines if len(line) > 1]
    result = []
    while pending:
        ring = pending.pop()
        while ring[0] != ring[-1]:
            end = ring[-1]
            for index, line in enumerate(pending):
                if line[0] == end or line[-1] == end:
                    if line[-1] == end:
                        line.reverse()
                    ring.extend(pending.pop(index)[1:])
                    break
            else:
                raise ValueError("una relación OSM tiene un anillo abierto")
        if len(ring) < 4:
            raise ValueError("un anillo OSM tiene menos de cuatro coordenadas")
        result.append(ring)
    return result


def polygon_geometry(ring):
    return ogr.CreateGeometryFromJson(json.dumps({"type": "Polygon", "coordinates": [ring]}))


def relation_polygon(element):
    members = element.get("members", [])
    shells = make_rings([coordinates(part["geometry"]) for part in members
                         if "geometry" in part and part.get("role") in ("outer", "")])
    holes = make_rings([coordinates(part["geometry"]) for part in members
                        if "geometry" in part and part.get("role") == "inner"])
    if not shells:
        raise ValueError("la relación OSM carece de contorno exterior")
    shell_geoms = [polygon_geometry(ring) for ring in shells]
    parts = [[ring] for ring in shells]
    for hole in holes:
        point = polygon_geometry(hole).PointOnSurface()
        containers = [index for index, geom in enumerate(shell_geoms) if geom.Contains(point)]
        if not containers:
            raise ValueError("una relación OSM tiene un hueco fuera del contorno")
        index = min(containers, key=lambda item: shell_geoms[item].GetArea())
        parts[index].append(hole)
    return {"type": "MultiPolygon", "coordinates": parts}


def read_boundary(args):
    if args.limite:
        payload = json.loads(args.limite.read_text(encoding="utf-8"))
        if payload["type"] == "FeatureCollection":
            features = payload["features"]
            if not features:
                raise ValueError("el GeoJSON del límite está vacío")
            geom = ogr.Geometry(ogr.wkbMultiPolygon)
            for item in features:
                part = ogr.CreateGeometryFromJson(json.dumps(item["geometry"]))
                if part.GetGeometryName() == "POLYGON":
                    geom.AddGeometry(part)
                elif part.GetGeometryName() == "MULTIPOLYGON":
                    for polygon in part:
                        geom.AddGeometry(polygon)
                else:
                    raise ValueError("el límite requiere polígonos GeoJSON en WGS84")
            geometry = json.loads(geom.UnionCascaded().ExportToJson())
            properties = features[0].get("properties") or {}
        else:
            geometry = payload["geometry"] if payload["type"] == "Feature" else payload
            properties = payload.get("properties") or {}
        name = args.nombre or properties.get("nameunit") or properties.get("nombre") or properties.get("name")
        return geometry, {"archivo": str(args.limite), "nombre": name}
    if args.relacion_osm:
        select = f"rel({args.relacion_osm});"
    else:
        select = (f'rel["boundary"="administrative"]["admin_level"="8"]'
                  f'[~"^ref:(ine|INE)$"~"^{args.ine}(000000)?$"];')
    data, endpoint = overpass(f"[out:json][timeout:45];{select}out geom;",
                              lambda result: len(result.get("elements", [])) == 1)
    element = data["elements"][0]
    tags = element.get("tags", {})
    if tags.get("boundary") != "administrative" or tags.get("admin_level") != "8":
        raise ValueError("la relación OSM elegida no es un límite municipal")
    return relation_polygon(element), {
        "nombre": args.nombre or tags.get("name"),
        "relacion": element["id"],
        "url": endpoint,
        "atribucion": OSM_CREDIT,
        "fecha_datos": data.get("osm3s", {}).get("timestamp_osm_base"),
    }


def download_osm(boundary, stage, source):
    west, east, south, north = boundary.GetEnvelope()
    bbox = f"({south:.7f},{west:.7f},{north:.7f},{east:.7f})"
    query = "[out:json][timeout:70];(" + "".join(
        f"{selector}{bbox};" for selector in (
            'way["highway"]', 'way["railway"]', 'node["highway"="crossing"]',
            'nwr["shop"]', 'nwr["amenity"]', 'nwr["leisure"]', 'nwr["tourism"]',
            'nwr["public_transport"]',
        )
    ) + ");out geom;"
    data, endpoint = overpass(query, lambda result: bool(result.get("elements")), source.get("url"))
    write_json(stage / "osm.overpass.json", data)
    features = []
    omitted = 0
    for item in data["elements"]:
        tags = item.get("tags", {})
        if item["type"] == "node":
            geom = {"type": "Point", "coordinates": [item["lon"], item["lat"]]}
        elif item["type"] == "way" and len(item.get("geometry", [])) > 1:
            points = coordinates(item["geometry"])
            is_area = (len(points) >= 4 and points[0] == points[-1] and tags.get("area") != "no"
                       and (tags.get("area") == "yes" or not {"highway", "railway"} & tags.keys()))
            geom = {"type": "Polygon", "coordinates": [points]} if is_area else {
                "type": "LineString", "coordinates": points,
            }
        elif item["type"] == "relation" and tags.get("type") == "multipolygon":
            try:
                geom = relation_polygon(item)
            except ValueError:
                omitted += 1
                continue
        else:
            omitted += 1
            continue
        shape = ogr.CreateGeometryFromJson(json.dumps(geom))
        if not shape.IsValid():
            shape = shape.MakeValid()
        if not shape.Intersects(boundary):
            continue
        if not boundary.Contains(shape):
            shape = shape.Intersection(boundary)
        if shape is not None and not shape.IsEmpty():
            props = {"osm_id": f"{item['type']}/{item['id']}", "tags": tags}
            features.append(feature(json.loads(shape.ExportToJson()), props))
    if not features:
        raise ValueError("no hay elementos OSM dentro del límite")
    write_json(stage / "osm.geojson", collection(features))
    return {"url": endpoint, "atribucion": OSM_CREDIT,
            "licencia": "https://www.openstreetmap.org/copyright", "elementos": len(features),
            "elementos_sin_conversion": omitted,
            "fecha_datos": data.get("osm3s", {}).get("timestamp_osm_base")}


def normal_name(name):
    latin = unicodedata.normalize("NFKD", name.casefold())
    return "".join(char for char in latin if char.isascii() and char.isalnum())


def catastro_link(args, name):
    if args.url_catastro:
        return args.url_catastro, None
    if not args.codigo_catastro and not name:
        raise ValueError("indica el nombre del municipio o su código catastral")
    offices = [args.ine[:2], *{"11": ["53"], "33": ["52"], "36": ["54"], "30": ["51"],
                              "51": ["55"], "52": ["56"]}.get(args.ine[:2], [])]
    matches = set()
    errors = []
    for office in offices:
        feed = f"{CATASTRO}/INSPIRE/buildings/{office}/ES.SDGC.bu.atom_{office}.xml"
        try:
            root = ET.fromstring(fetch(feed))
        except (ET.ParseError, ValueError) as error:
            errors.append(str(error))
            continue
        for entry in root.findall(f"{ATOM}entry"):
            title = entry.findtext(f"{ATOM}title", "")
            match = re.match(r"\s*(\d{5})\s*[-–]\s*(.*?)\s+(?:buildings|edificios)\s*$", title, re.I)
            if not match:
                continue
            code, cat_name = match.groups()
            if args.codigo_catastro:
                matches_entry = code == args.codigo_catastro
            else:
                matches_entry = normal_name(cat_name) == normal_name(name)
            if matches_entry:
                for link in entry.findall(f"{ATOM}link"):
                    href = link.get("href", "")
                    if urlsplit(href).path.lower().endswith(".zip"):
                        url = urljoin(feed, href).replace("http://www.catastro.", "https://www.catastro.")
                        updated = entry.findtext(f"{ATOM}updated")
                        matches.add((quote(url, safe=":/?=%&+#"), updated or ""))
    if len(matches) != 1:
        details = f" ({' | '.join(errors)})" if errors else ""
        raise ValueError(f"sin coincidencia catastral única para {name or args.codigo_catastro}"
                         f"{details}. Usa --codigo-catastro, --url-catastro o --zip-catastro.")
    return matches.pop()


def download_catastro(args, name, stage):
    archive = stage / "catastro-bu.zip"
    published_at = None
    if args.zip_catastro:
        shutil.copyfile(args.zip_catastro, archive)
        provenance = {"archivo": str(args.zip_catastro)}
    else:
        url, published_at = catastro_link(args, name)
        fetch(url, target=archive)
        provenance = {"url": url}
    if not zipfile.is_zipfile(archive):
        raise ValueError("Catastro no devolvió un ZIP válido")
    stats = {}
    with zipfile.ZipFile(archive) as zipped:
        for kind in ("building", "buildingpart"):
            members = [name for name in zipped.namelist()
                       if name.lower().endswith(f".{kind}.gml")]
            if len(members) != 1:
                if kind == "building":
                    raise ValueError("el ZIP debe contener un GML de edificios")
                continue
            gml = stage / f"{kind}.gml"
            with zipped.open(members[0]) as src, gml.open("wb") as dest:
                shutil.copyfileobj(src, dest)
            out = stage / f"catastro-{kind}.geojson"
            result = gdal.VectorTranslate(str(out), str(gml), format="GeoJSON",
                                          dstSRS="EPSG:4326",
                                          layerCreationOptions=["RFC7946=YES"])
            if result is None:
                raise ValueError(f"GDAL no convirtió {gml.name}")
            result = None
            gml.unlink()
            schema = gml.with_suffix(".gfs")
            schema.unlink(missing_ok=True)
            data = json.loads(out.read_text(encoding="utf-8"))
            with_floors = 0
            for item in data["features"]:
                props = item.get("properties") or {}
                floors = props.get("numberOfFloorsAboveGround")
                try:
                    floors = int(floors) if floors else 0
                except (TypeError, ValueError):
                    floors = 0
                with_floors += int(floors > 0)
                props["height_estimated_m"] = round(floors * args.metros_planta, 2) if floors > 0 else None
                item["properties"] = props
            write_json(out, data)
            stats[kind] = {"elementos": len(data["features"]), "con_plantas": with_floors}
    if not stats["building"]["elementos"]:
        raise ValueError("el GML de edificios no contiene entidades")
    return {**provenance, "fecha_publicacion": published_at, "capas": stats,
            "metros_por_planta": args.metros_planta,
            "atribucion": "Dirección General del Catastro",
            "condiciones": CATASTRO + "/webinspire/documentos/Licencia.pdf"}


def spatial_ref(code):
    ref = osr.SpatialReference()
    ref.ImportFromEPSG(code)
    ref.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return ref


def terrain_bounds(boundary, epsg, margin):
    projected = boundary.Clone()
    target = spatial_ref(epsg)
    if not target.IsProjected() or not math.isclose(target.GetLinearUnits(), 1):
        raise ValueError("el EPSG del proyecto debe ser una proyección en metros")
    projected.Transform(osr.CoordinateTransformation(spatial_ref(4326), target))
    x0, x1, y0, y1 = projected.GetEnvelope()
    return (5 * math.floor((x0 - margin) / 5), 5 * math.floor((y0 - margin) / 5),
            5 * math.ceil((x1 + margin) / 5), 5 * math.ceil((y1 + margin) / 5))


def download_terrain(args, bounds, stage):
    west, south, east, north = bounds
    tiles = list(args.mdt)
    if not tiles:
        coverage = args.cobertura or f"Elevacion{args.epsg}_5"
        # Una cuadrícula de 5 km limita el tamaño de las respuestas del WCS.
        for x in range(west, east, 5000):
            for y in range(south, north, 5000):
                params = {"service": "WCS", "version": "2.0.1", "request": "GetCoverage",
                          "coverageId": coverage, "format": "image/tiff",
                          "subset": [f"x({x},{min(x + 5000, east)})",
                                     f"y({y},{min(y + 5000, north)})"]}
                tile = stage / f"mdt-{len(tiles)}.tif"
                fetch(WCS, params, target=tile)
                src = gdal.Open(str(tile))
                if not src or src.GetDriver().ShortName != "GTiff":
                    raise ValueError("la respuesta del WCS no es un GeoTIFF")
                src = None
                tiles.append(tile)
        provenance = {"url": WCS, "cobertura": coverage}
    else:
        provenance = {"archivos": [str(path) for path in tiles]}
    out = stage / "terreno.tif"
    result = gdal.Warp(str(out), [str(path) for path in tiles], format="GTiff",
                       dstSRS=f"EPSG:{args.epsg}", outputBounds=bounds, xRes=5, yRes=5,
                       resampleAlg="bilinear", outputType=gdal.GDT_Float32, dstNodata=-9999,
                       creationOptions=["COMPRESS=DEFLATE", "TILED=YES"])
    if result is None:
        raise ValueError("GDAL no generó el GeoTIFF de terreno")
    band = result.GetRasterBand(1)
    min_z, max_z, _, _ = band.ComputeStatistics(False)
    valid = band.GetMetadataItem("STATISTICS_VALID_PERCENT")
    band = None
    result = None
    if not args.mdt:
        for tile in tiles:
            tile.unlink()
    return {**provenance, "malla_salida_m": 5, "elevacion_min_m": min_z,
            "elevacion_max_m": max_z, "porcentaje_marco_datos_validos": float(valid) if valid else None,
            "atribucion": MDT_CREDIT if not args.mdt else "Consultar el producto de los rásteres aportados"}


def publish_stage(out, label, action, manifest):
    with tempfile.TemporaryDirectory(prefix=f".{label}-", dir=out) as directory:
        stage = Path(directory)
        try:
            metadata = action(stage)
            output_files = sorted(path for path in stage.iterdir() if path.is_file())
            for path in output_files:
                path.replace(out / path.name)
            manifest["capas"][label] = {**metadata, "archivos_generados": [p.name for p in output_files]}
            print(f"{label}: descargado", flush=True)
        except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
            manifest["errores"][label] = str(error)
            print(f"{label}: {error}", file=sys.stderr, flush=True)


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ine", required=True, help="Código INE de cinco dígitos")
    parser.add_argument("--nombre", help="Nombre para identificar el municipio en el ATOM del Catastro")
    parser.add_argument("--salida", type=Path, required=True, help="Directorio nuevo o vacío")
    parser.add_argument("--epsg", type=int, default=25830, help="Proyección métrica del terreno")
    parser.add_argument("--margen", type=int, default=50, help="Margen del ráster de terreno en metros")
    parser.add_argument("--metros-planta", type=float, default=3.2)
    parser.add_argument("--relacion-osm", type=int, help="Identificador explícito del límite de OSM")
    parser.add_argument("--limite", type=Path, help="Límite municipal propio en GeoJSON WGS84")
    catastro = parser.add_mutually_exclusive_group()
    catastro.add_argument("--codigo-catastro", help="Código del ATOM del Catastro, distinto del INE en algunos municipios")
    catastro.add_argument("--url-catastro", help="Enlace oficial al ZIP BU")
    catastro.add_argument("--zip-catastro", type=Path, help="ZIP BU oficial ya descargado")
    parser.add_argument("--cobertura", help="Identificador alternativo de la cobertura WCS")
    parser.add_argument("--mdt", type=Path, action="append", default=[], help="GeoTIFF local; repetible para un mosaico")
    parser.add_argument("--capas", nargs="+", choices=("osm", "catastro", "terreno"),
                        default=["osm", "catastro", "terreno"])
    args = parser.parse_args()
    if not re.fullmatch(r"[0-9]{5}", args.ine):
        parser.error("--ine requiere cinco dígitos")
    if args.codigo_catastro and not re.fullmatch(r"[0-9]{5}", args.codigo_catastro):
        parser.error("--codigo-catastro requiere cinco dígitos")
    if args.margen < 0 or not math.isfinite(args.metros_planta) or args.metros_planta <= 0:
        parser.error("el margen debe ser no negativo y los metros por planta, positivos")
    args.salida.mkdir(parents=True, exist_ok=True)
    if any(args.salida.iterdir()):
        parser.error("usa un directorio de salida vacío")
    return args


def main():
    gdal.UseExceptions()
    ogr.UseExceptions()
    osr.UseExceptions()
    args = parse_args()
    out = args.salida
    manifest = {"codigo_ine": args.ine, "ejecutado_utc": datetime.now(timezone.utc).isoformat(),
                "capas": {}, "errores": {}}
    try:
        needs_catastro_name = "catastro" in args.capas and not any(
            (args.nombre, args.codigo_catastro, args.url_catastro, args.zip_catastro),
        )
        if {"osm", "terreno"} & set(args.capas) or needs_catastro_name:
            try:
                geometry, source = read_boundary(args)
                boundary = ogr.CreateGeometryFromJson(json.dumps(geometry))
                if boundary.GetGeometryName() not in ("POLYGON", "MULTIPOLYGON") or boundary.IsEmpty():
                    raise ValueError("el límite debe contener un polígono municipal")
                if not boundary.IsValid():
                    boundary = boundary.MakeValid()
                    if boundary.GetGeometryName() not in ("POLYGON", "MULTIPOLYGON"):
                        raise ValueError("la reparación del límite no produce un polígono")
                write_json(out / "limite.geojson", collection([
                    feature(json.loads(boundary.ExportToJson()), {"codigo_ine": args.ine, **source}),
                ]))
                manifest["limite"] = source
                manifest["nombre"] = source.get("nombre")
            except (OSError, ValueError, RuntimeError, KeyError) as error:
                manifest["errores"]["limite"] = str(error)
                print(f"limite: {error}", file=sys.stderr, flush=True)
                boundary, source = None, {}
        else:
            boundary, source = None, {}
        if "osm" in args.capas and boundary is not None:
            publish_stage(out, "osm", lambda stage: download_osm(boundary, stage, source), manifest)
        if "catastro" in args.capas:
            name = args.nombre or source.get("nombre")
            publish_stage(out, "catastro", lambda stage: download_catastro(args, name, stage), manifest)
        if "terreno" in args.capas and boundary is not None:
            try:
                bounds = terrain_bounds(boundary, args.epsg, args.margen)
                west, south, east, north = bounds
                manifest["proyecto"] = {
                    "epsg": args.epsg, "marco_m": bounds,
                    "origen_local_m": [(west + east) / 2, (south + north) / 2],
                    "orden_origen": ["este", "norte"],
                }
                publish_stage(out, "terreno", lambda stage: download_terrain(args, bounds, stage), manifest)
            except (ValueError, RuntimeError) as error:
                manifest["errores"]["terreno"] = str(error)
                print(f"terreno: {error}", file=sys.stderr, flush=True)
    finally:
        write_json(out / "manifest.json", manifest)
    return 2 if manifest["errores"] else 0


if __name__ == "__main__":
    sys.exit(main())
