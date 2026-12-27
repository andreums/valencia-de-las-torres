"""Capa de patrimonio del agua: posiciones locales y tramos de terreno fuera del casco, con el mismo origen."""
import array
import math
import shutil

from osgeo import gdal

MARGEN = 100  # m de terreno alrededor de un elemento aislado


def preparar_agua(registro, ajustes, a_local, ruta_dem, rejilla, referencia, datos_orto, salida):
    """`a_local(lat, lon)` → (x, z). `rejilla`: la del casco (ancho, alto, paso, x0, z0)."""
    oe, on = referencia["origen"]
    elementos, huerfanos = [], sorted(set(ajustes) - {e["id"] for e in registro["elementos"]})
    for e in registro["elementos"]:
        e = dict(e)
        if "e" in e:
            e["x"], e["z"] = e.pop("e") - oe, on - e.pop("n")
        elif "lat" in e:
            e["x"], e["z"] = a_local(e.pop("lat"), e.pop("lon"))
        aj = ajustes.get(e["id"]) or {}
        for k in ("x", "z", "orientacion", "modelo"):
            if k in aj:
                e[k] = aj[k]
        if "x" in e:
            e["x"], e["z"] = round(e["x"], 2), round(e["z"], 2)
            if "x" in aj or "z" in aj:
                e["estado"] = "ajustado a mano"
        if "x" in e:
            e.setdefault("modelo", "marcador")
        elementos.append(e)

    ds = gdal.Open(str(ruta_dem))
    gt = ds.GetGeoTransform()
    banda, paso = ds.GetRasterBand(1), rejilla["paso"]
    nodata = banda.GetNoDataValue()
    x0, z0 = rejilla["x0"], rejilla["z0"]
    x1, z1 = x0 + (rejilla["ancho"] - 1) * paso, z0 + (rejilla["alto"] - 1) * paso

    def dentro(x, z, c):
        return c[0] <= x <= c[2] and c[1] <= z <= c[3]

    # Cajas en coordenadas locales (xmin, zmin, xmax, zmax): los tramos declarados y, si hace falta, uno por elemento.
    cajas = [(t["id"], (t["caja"][0] - oe, on - t["caja"][3], t["caja"][2] - oe, on - t["caja"][1])) for t in registro.get("tramos", [])]
    for e in elementos:
        if "x" in e and not dentro(e["x"], e["z"], (x0, z0, x1, z1)) and not any(dentro(e["x"], e["z"], c) for _, c in cajas):
            cajas.append((e["id"].split("/")[1], (e["x"] - MARGEN, e["z"] - MARGEN, e["x"] + MARGEN, e["z"] + MARGEN)))

    tramos = []
    for ident, (a, b, c, d) in cajas:
        # Vértices en la misma retícula que el casco: un tramo contiguo comparte la fila de borde.
        i0, i1 = math.floor((a - x0) / paso), math.ceil((c - x0) / paso)
        j0, j1 = math.floor((b - z0) / paso), math.ceil((d - z0) / paso)
        if a < x1 and c > x0 and abs(b - z1) < 2 * paso:  # contiguo por el sur: arranca en la última fila del casco
            j0 = rejilla["alto"] - 1
        tx, tz = x0 + i0 * paso, z0 + j0 * paso
        col = int(round((oe + tx - gt[0]) / gt[1] - 0.5))
        fila = int(round((on - tz - gt[3]) / gt[5] - 0.5))
        ancho, alto = i1 - i0 + 1, j1 - j0 + 1
        if col < 0 or fila < 0 or col + ancho > ds.RasterXSize or fila + alto > ds.RasterYSize:
            raise ValueError(f"el tramo {ident} se sale del modelo de terreno")
        v = array.array("f", banda.ReadRaster(col, fila, ancho, alto, buf_type=gdal.GDT_Float32))
        cotas = [-9999 if (nodata is not None and q == nodata) or not math.isfinite(q) else round(q, 2) for q in v]
        t = {"id": ident, "ancho": ancho, "alto": alto, "paso": paso, "x0": tx, "z0": tz, "cotas": cotas}
        # Recuadro exacto de la ortofoto (bordes de píxel en los vértices extremos).
        t["bbox"] = [oe + tx, on - tz - (alto - 1) * paso, oe + tx + (ancho - 1) * paso, on - tz]
        orto = datos_orto / f"{ident}.jpg"
        destino = salida / f"agua-{ident}.jpg"
        if orto.exists():
            shutil.copyfile(orto, destino)
            t["orto"] = destino.name
        else:
            destino.unlink(missing_ok=True)
        tramos.append(t)
    informe = {"localizados": sum(1 for e in elementos if "x" in e),
               "conModelo": sum(1 for e in elementos if e.get("modelo") in ("pila", "brocal") and "x" in e),
               "pendientes": sum(1 for e in elementos if "x" not in e), "tramos": len(tramos), "huerfanos": huerfanos}
    return {"elementos": elementos, "tramos": tramos, "informe": informe}
