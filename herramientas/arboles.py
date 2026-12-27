"""Fusiona árboles de OpenStreetMap y copas inferidas del LiDAR. Sin dependencias: recibe metros locales.

Prioridad de posición: ajuste manual > nodo OSM > hilera OSM (estimada) > copa LiDAR (inferida).
No se guarda la cota: el visor apoya cada tronco con su única función de cotas.
"""
import math


def numero(texto):
    try:
        v = float(str(texto).replace(",", ".").removesuffix("m").strip())
        return v if 0 < v < 60 else None
    except ValueError:
        return None


def en_anillos(anillos, x, z):
    """Par/impar sobre contorno y huecos: un punto en un patio queda fuera."""
    dentro = False
    for a in anillos:
        j = len(a) - 1
        for i in range(len(a)):
            (xi, zi), (xj, zj) = a[i], a[j]
            if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
                dentro = not dentro
            j = i
    return dentro


def distancia(a, b, x, z):
    (ax, az), (bx, bz) = a, b
    l2 = (bx - ax) ** 2 + (bz - az) ** 2 or 1
    t = min(1, max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2))
    return math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t)


def a_lo_largo(pts, paso):
    """Posiciones repartidas por el eje de una hilera, extremos incluidos."""
    tramos = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
    total = sum(tramos)
    n = max(1, round(total / paso))
    for k in range(n + 1):
        d, i = total * k / n, 0
        while i < len(tramos) - 1 and d > tramos[i]:
            d -= tramos[i]
            i += 1
        t = d / (tramos[i] or 1)
        yield [pts[i][j] + (pts[i + 1][j] - pts[i][j]) * t for j in (0, 1)]


def desde_osm(nodos, hileras, cfg):
    def registro(ident, x, z, etiquetas, fuente, certeza):
        altura, copa = numero(etiquetas.get("height")), numero(etiquetas.get("diameter_crown"))
        r = {"id": ident, "x": x, "z": z, "fuente": fuente, "certeza": certeza,
             "altura": altura or cfg["alturaEstimada"], "origenAltura": "osm" if altura else "estimada",
             "copa": copa or cfg["copaEstimada"], "origenCopa": "osm" if copa else "estimada", "revisar": []}
        especie = etiquetas.get("species") or etiquetas.get("genus") or etiquetas.get("species:es")
        if especie:
            r["especie"] = especie
        if etiquetas.get("leaf_type"):
            r["hoja"] = etiquetas["leaf_type"]
        return r

    arboles = [registro(f"node/{i}", x, z, t, "osm", "cartografiado") for i, x, z, t in nodos]
    for ident, pts, etiquetas in hileras:
        for k, (x, z) in enumerate(a_lo_largo(pts, cfg["espaciadoHilera"])):
            if not any(math.hypot(x - a["x"], z - a["z"]) < 2.5 for a in arboles):
                arboles.append(registro(f"way/{ident}/{k}", x, z, etiquetas, "osm_hilera", "estimado"))
    return arboles


def fusionar(nodos, hileras, copas, ejes, bloques, ajustes, modelados, cfg, origen):
    """`copas`: [{e, n, altura, copa}] en el CRS de la escena. `bloques`: polígonos (lista de anillos)."""
    oe, on = origen
    arboles = desde_osm(nodos, hileras, cfg)
    lidar = [{"id": f"lidar/{round(c['e'])}_{round(c['n'])}", "x": c["e"] - oe, "z": on - c["n"],
              "fuente": "lidar", "certeza": "inferido", "altura": c["altura"], "origenAltura": "lidar",
              "copa": c["copa"], "origenCopa": "lidar", "revisar": []} for c in copas]
    descartados = []

    # Emparejar de menor a mayor distancia: cada copa solo puede confirmar un árbol.
    pares = sorted((math.hypot(a["x"] - c["x"], a["z"] - c["z"]), i, j)
                   for i, a in enumerate(arboles) for j, c in enumerate(lidar))
    usados_a, usados_c, desfases = set(), set(), []
    for d, i, j in pares:
        if d > cfg["radioDuplicado"]:
            break
        if i in usados_a or j in usados_c:
            continue
        usados_a.add(i)
        usados_c.add(j)
        desfases.append(d)
        a, c = arboles[i], lidar[j]
        a["coincideLidar"] = c["id"]
        for medida, origen_m in (("altura", "origenAltura"), ("copa", "origenCopa")):
            if a[origen_m] == "estimada":
                a[medida], a[origen_m] = c[medida], "lidar"
        descartados.append({"id": c["id"], "motivo": "mismo árbol que " + a["id"]})
    arboles += [c for j, c in enumerate(lidar) if j not in usados_c]

    vistos = set()
    finales = []
    for a in arboles:
        aj = ajustes.get(a["id"])
        if aj is not None:
            vistos.add(a["id"])
            if aj.get("baja"):
                descartados.append({"id": a["id"], "motivo": "baja en ajustes"})
                continue
            if "x" in aj or "z" in aj:
                a["x"], a["z"], a["certeza"] = aj.get("x", a["x"]), aj.get("z", a["z"]), "ajustado"
            for medida, origen_m in (("altura", "origenAltura"), ("copa", "origenCopa")):
                if medida in aj:
                    a[medida], a[origen_m] = aj[medida], "ajustada"
        x, z = a["x"], a["z"]
        if any(math.hypot(x - mx, z - mz) < 3 for mx, mz in modelados):
            descartados.append({"id": a["id"], "motivo": "ya dibujado en un modelo propio"})
            continue
        if any(en_anillos(b, x, z) for b in bloques):
            if a["certeza"] == "inferido":
                descartados.append({"id": a["id"], "motivo": "copa dentro de un edificio"})
                continue
            a["revisar"].append("dentro de un edificio")
        if any(distancia(p, s, x, z) < e["ancho"] / 2 - 0.3 for e in ejes for p, s in zip(e["pts"], e["pts"][1:])):
            a["revisar"].append("en la calzada (anchura de calle estimada)")
        a["x"], a["z"] = round(x, 2), round(z, 2)
        finales.append(a)

    finales.sort(key=lambda a: a["id"])
    contar = lambda f: sum(1 for a in finales if f(a))
    motivos = {}
    for d in descartados:
        clave = "mismo árbol en dos fuentes" if d["motivo"].startswith("mismo árbol") else d["motivo"]
        motivos[clave] = motivos.get(clave, 0) + 1
    informe = {
        "total": len(finales), "osm": contar(lambda a: a["fuente"] == "osm"),
        "hileraEstimada": contar(lambda a: a["fuente"] == "osm_hilera"),
        "lidarInferidos": contar(lambda a: a["fuente"] == "lidar"),
        "confirmadosPorLidar": contar(lambda a: "coincideLidar" in a),
        "posicionesEstimadas": contar(lambda a: a["certeza"] in ("estimado", "inferido")),
        "medidasEstimadas": contar(lambda a: a["origenAltura"] == "estimada"),
        "porRevisar": contar(lambda a: a["revisar"]), "descartados": motivos,
        "desfaseMedioOsmLidar": round(sum(desfases) / len(desfases), 2) if desfases else None,
        "conLidar": bool(copas), "huerfanos": sorted(set(ajustes) - vistos),
    }
    return finales, descartados, informe
