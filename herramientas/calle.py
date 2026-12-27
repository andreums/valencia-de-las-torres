"""Tramo a pie: perfil de calzada y aceras medido contra las fachadas del Catastro. Sin dependencias."""
import math

PASO = 0.5
HOLGURA = 0.6
ALCANCE = 8  # m: más lejos se considera abierto (plaza o cruce): sin acera por ese lado


def rayo(muros, px, pz, dx, dz):
    """Distancia al primer muro en la dirección dada y el índice del muro, o (ALCANCE, None)."""
    mejor, cual = ALCANCE, None
    for i, (ax, az, bx, bz) in enumerate(muros):
        rx, rz = bx - ax, bz - az
        den = dx * rz - dz * rx
        if abs(den) < 1e-9:
            continue
        t = ((ax - px) * rz - (az - pz) * rx) / den
        u = ((ax - px) * dz - (az - pz) * dx) / den
        if 0 < t < mejor and 0 <= u <= 1:
            mejor, cual = t, i
    return mejor, cual


def puntos(eje):
    """(s, x, z, nx, nz) cada PASO metros; (nx, nz) es la normal a la izquierda del sentido de avance."""
    s = 0.0
    for (ax, az), (bx, bz) in zip(eje, eje[1:]):
        largo = math.hypot(bx - ax, bz - az)
        dx, dz = (bx - ax) / largo, (bz - az) / largo
        k = -s % PASO
        while k < largo:
            yield s + k, ax + dx * k, az + dz * k, dz, -dx
            k += PASO
        s += largo


def curvas(eje, giro=30, radio=5):
    """(s, lado interior) de los quiebros del eje: ahí la acera interior se plegaría sobre sí misma."""
    s = 0.0
    for a, b, c in zip(eje, eje[1:], eje[2:]):
        s += math.hypot(b[0] - a[0], b[1] - a[1])
        ux, uz, vx, vz = b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]
        angulo = math.degrees(math.atan2(ux * vz - uz * vx, ux * vx + uz * vz))
        if abs(angulo) > giro:
            yield s, (1 if angulo < 0 else -1), radio


def suavizar(v, n=4):
    return [sum(v[max(0, i - n):i + n + 1]) / len(v[max(0, i - n):i + n + 1]) for i in range(len(v))]


def preparar_calle(cfg, ajustes, muros, duenos):
    """`muros`: segmentos de planta baja; `duenos`: edificio de cada muro."""
    cfg = {**cfg, **(ajustes.get(cfg["id"]) or {})}
    medidos = []
    for s, x, z, nx, nz in puntos(cfg["eje"]):
        izq, _ = rayo(muros, x, z, nx, nz)
        der, _ = rayo(muros, x, z, -nx, -nz)
        medidos.append((s, x, z, nx, nz, izq, der))
    centro, media = [], []
    for *_, izq, der in medidos:
        cerrado = izq < ALCANCE and der < ALCANCE
        centro.append((izq - der) / 2 if cerrado else 0)  # calzada centrada entre fachadas
        media.append(max(1.2, min(cfg["calzada"] / 2, (izq + der) / 2 - cfg["aceraMax"])) if cerrado else 2.1)
    centro, media = suavizar(centro), suavizar(media)
    perfil, quiebros = [], list(curvas(cfg["eje"]))
    for (s, x, z, nx, nz, izq, der), c, h in zip(medidos, centro, media):
        def acera(hasta_muro, lado):
            if hasta_muro >= ALCANCE or any(l == lado and abs(s - q) <= r for q, l, r in quiebros):
                return 0
            hueco = hasta_muro - lado * c - h
            # Si la fachada queda poco más allá del ancho máximo, la acera llega hasta ella: sin franjas de terreno.
            w = hueco if hueco <= cfg["aceraMax"] + HOLGURA else cfg["aceraMax"]
            return round(w, 2) if w >= 0.2 else 0
        perfil.append([round(s, 2), round(x, 3), round(z, 3), round(nx, 4), round(nz, 4), round(c, 2), round(h, 2), acera(izq, 1), acera(der, -1)])

    def con_ajuste(lista):
        for e in lista:
            e = {**e, **(ajustes.get(e["id"]) or {})}
            if not e.get("baja"):
                yield e

    def en_eje(s):
        return min(perfil, key=lambda p: abs(p[0] - s))

    fijos, sin_sitio = [], []
    for e in con_ajuste(cfg["portales"] + cfg["placas"] + cfg.get("faroles", [])):
        _, x, z, nx, nz, *_resto = en_eje(e["s"])
        dx, dz = nx * e["lado"], nz * e["lado"]
        d, i = rayo(muros, x, z, dx, dz)
        if i is None:
            sin_sitio.append(e["id"])
            continue
        ax, az, bx, bz = muros[i]
        largo = math.hypot(bx - ax, bz - az)
        mx, mz = -(bz - az) / largo, (bx - ax) / largo  # normal del muro, hacia la calle
        if mx * dx + mz * dz > 0:
            mx, mz = -mx, -mz
        fijos.append({**e, "tipo": e.get("tipo", "placa"), "x": round(x + dx * d, 2), "z": round(z + dz * d, 2),
                      "giro": round(math.atan2(mx, mz), 4), "edificio": duenos[i]})
    vados = list(con_ajuste(cfg["vados"]))
    anchos = [w for p in perfil for w in p[7:9] if w]
    ids = {cfg["id"]} | {e["id"] for e in cfg["portales"] + cfg["placas"] + cfg["vados"] + cfg.get("faroles", [])}
    return {"id": cfg["id"], "bordillo": cfg["bordillo"], "perfil": perfil, "vados": vados, "fijos": fijos,
            "tapas": cfg["tapas"], "parches": cfg["parches"],
            "informe": {"largoM": round(perfil[-1][0] + PASO), "aceraMediaM": round(sum(anchos) / len(anchos), 2) if anchos else 0,
                        "vados": len(vados), "portales": sum(1 for f in fijos if f["tipo"] in ("portal", "cochera")),
                        "faroles": sum(1 for f in fijos if f["tipo"] == "farol"),
                        "placas": sum(1 for f in fijos if f["tipo"] == "placa"), "sinSitio": sin_sitio,
                        "huerfanos": sorted(set(ajustes) - ids)}}
