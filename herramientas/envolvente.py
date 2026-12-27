"""Envolvente por niveles a partir de Building y BuildingPart (Catastro INSPIRE BU).

Trabaja en metros locales (x = este, z = sur). No calcula cotas: las alturas son
relativas al terreno de cada cuerpo, que el visor y el exportador resuelven con terreno.ts.

Cada CUERPO es una pieza conexa en planta de UN edificio. Para cada altura H_k se une
todo lo que la alcanza (U_k): sus contornos son muros y U_k - U_{k+1} es cubierta.
"""
import math

from osgeo import ogr

TOL = 0.05  # m: la mitad de la precisión declarada por el Catastro (0,1 m); más cerca se considera coincidente


def poligonos(g):
    if g is None or g.IsEmpty():
        return []
    if g.GetGeometryName() == "POLYGON":
        return [g.Clone()] if g.GetArea() > 0.01 else []
    return [p for i in range(g.GetGeometryCount()) for p in poligonos(g.GetGeometryRef(i))]


def unir(geometrias):
    multi = ogr.Geometry(ogr.wkbMultiPolygon)
    for g in geometrias:
        for p in poligonos(g):
            multi.AddGeometry(p)
    return multi.UnionCascaded() if multi.GetGeometryCount() else multi


def anillos(poligono):
    """Anillos sin repetir el primer punto: exterior antihorario y huecos horarios en (este, norte)."""
    salida = []
    for i in range(poligono.GetGeometryCount()):
        r = poligono.GetGeometryRef(i)
        pts = []
        for k in range(r.GetPointCount() - 1):
            p = (round(r.GetX(k), 2), round(r.GetY(k), 2))
            if not pts or pts[-1] != p:
                pts.append(p)
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts.pop()
        if len(pts) < 3:
            continue
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
        # z crece al sur, así que antihorario en (este, norte) es área NEGATIVA en (x, z)
        if (area > 0) == (i == 0):
            pts.reverse()
        salida.append(pts)
    return salida


def anodar(anillo, vertices):
    """Inserta en cada arista los vértices vecinos que caen sobre ella (evita uniones en T)."""
    nuevo = []
    for a, b in zip(anillo, anillo[1:] + anillo[:1]):
        nuevo.append(a)
        dx, dz = b[0] - a[0], b[1] - a[1]
        l2 = dx * dx + dz * dz
        dentro = []
        for v in vertices:
            if v == a or v == b:
                continue
            t = ((v[0] - a[0]) * dx + (v[1] - a[1]) * dz) / l2
            if 0 < t < 1 and math.hypot(v[0] - a[0] - t * dx, v[1] - a[1] - t * dz) < TOL:
                dentro.append((t, v))
        nuevo += [v for _, v in sorted(dentro)]
    return nuevo


def dentro_de(x, z, geom):
    p = ogr.Geometry(ogr.wkbPoint)
    p.AddPoint_2D(x, z)
    return geom.Contains(p)


def dueno(a, b, partes, altura):
    """Índice de la parte (que alcance `altura`) situada justo detrás del muro a-b."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    largo = math.hypot(dx, dz)
    for t in (0.5, 0.25, 0.75):
        for d in (0.03, -0.03):
            x, z = a[0] + dx * t - dz / largo * d, a[1] + dz * t + dx / largo * d
            for i, p in enumerate(partes):
                if p["altura"] >= altura - 1e-6 and dentro_de(x, z, p["geom"]):
                    return i
    return 0


def fundir(anillo_muros):
    """Une tramos consecutivos, alineados y de la misma parte (para no trocear huecos de fachada)."""
    def alineados(s, t):
        ax, az, bx, bz = s[0], s[1], t[2], t[3]
        l = math.hypot(bx - ax, bz - az)
        return s[4] == t[4] and l > 0 and abs((s[2] - ax) * (bz - az) - (s[3] - az) * (bx - ax)) / l < TOL
    salida = []
    for s in anillo_muros:
        if salida and alineados(salida[-1], s):
            salida[-1] = salida[-1][:2] + s[2:]
        else:
            salida.append(list(s))
    if len(salida) > 2 and alineados(salida[-1], salida[0]):
        salida[0] = salida[-1][:2] + salida[0][2:]
        salida.pop()
    return salida


def ajustar(geometrias):
    """Hace coincidir vértices y aristas de partes contiguas antes de unirlas, sin dejar rendijas."""
    todos = []
    def canonico(p):
        for v in todos:
            if abs(v[0] - p[0]) <= TOL and abs(v[1] - p[1]) <= TOL:
                return v
        todos.append(p)
        return p
    crudas = [[[[canonico(v) for v in r] for r in anillos(q)] for q in poligonos(g)] for g in geometrias]
    salida = []
    for pols in crudas:
        multi = ogr.Geometry(ogr.wkbMultiPolygon)
        for pol in pols:
            nuevo = ogr.Geometry(ogr.wkbPolygon)
            for r in pol:
                r = [v for i, v in enumerate(r) if v != r[i - 1]]  # el ajuste puede juntar vértices
                if len(r) < 3:
                    continue
                r = anodar(r, todos)
                anillo = ogr.Geometry(ogr.wkbLinearRing)
                for x, z in r + r[:1]:
                    anillo.AddPoint_2D(x, z)
                nuevo.AddGeometry(anillo)
            multi.AddGeometry(nuevo)
        salida.append(multi)
    return salida


def cuerpos(ident, huella, partes, uso, metros, ajustes, recuento, plantas_huella=None, medidas=None):
    """partes: [(id, plantas|None, geom)]. Devuelve la lista de cuerpos de un edificio."""
    utiles, reserva = [], set()
    sin_volumen = sorted(pid for pid, plantas, _ in partes if plantas == 0)
    for pid, plantas, geom in partes:
        if plantas == 0:
            recuento["partesConCeroPlantas"] += 1  # sin volumen sobre rasante: no es un dato ausente
            continue
        if plantas is None:
            recuento["partesSinDatoDePlantas"] += 1
            reserva.add(pid)
        fuera = geom.Difference(huella)
        if fuera.GetArea() > 0.5:  # nada que la huella no respalde
            recuento["partesRecortadasPorLaHuella"] += 1
            geom = geom.Intersection(huella)
        utiles.append((pid, plantas, geom))
    if not partes:
        if plantas_huella == 0:
            return []
        recuento["edificiosConHuellaDeReserva"] += 1
        utiles, reserva = [(ident, plantas_huella, huella)], {ident}
    elif not utiles:
        recuento["edificiosSinVolumenSobreRasante"] += 1
        return []

    lista = []
    for pid, plantas, geom in utiles:
        manual = (ajustes.get(pid) or {}).get("altura", (ajustes.get(ident) or {}).get("altura"))
        medida = (medidas or {}).get(pid)
        altura = manual if manual is not None else medida if medida is not None else (plantas or 1) * metros
        lista.append({"id": pid, "plantas": plantas, "altura": round(altura, 2), "manual": manual is not None,
                      "reserva": pid in reserva, "geom": geom})

    for p, g in zip(lista, ajustar([p["geom"] for p in lista])):
        p["geom"] = g

    salida = []
    for pieza in poligonos(unir(p["geom"] for p in lista)):
        # Solo lo que cae en ESTA pieza: una huella de reserva puede tener varias separadas.
        mias = [{**p, "geom": unir(q for q in poligonos(p["geom"]) if q.Intersection(pieza).GetArea() > 0.01)} for p in lista]
        mias = [p for p in mias if not p["geom"].IsEmpty()]
        alturas = sorted({p["altura"] for p in mias})
        niveles = [[anillos(q) for q in poligonos(unir(p["geom"] for p in mias if p["altura"] >= h))] for h in alturas]
        topes = [unir(p["geom"] for p in mias if p["altura"] >= h) for h in alturas]
        cubiertas = []
        for k, h in enumerate(alturas):
            resto = topes[k] if k + 1 == len(alturas) else topes[k].Difference(topes[k + 1])
            cubiertas += [{"h": h, "anillos": anillos(q)} for q in poligonos(resto)]
        vertices = {v for nivel in niveles for pol in nivel for r in pol for v in r}
        vertices |= {v for c in cubiertas for r in c["anillos"] for v in r}
        vertices |= {v for p in mias for q in poligonos(p["geom"]) for r in anillos(q) for v in r}
        niveles = [[[anodar(r, vertices) for r in pol] for pol in nivel] for nivel in niveles]
        for c in cubiertas:
            c["anillos"] = [anodar(r, vertices) for r in c["anillos"]]
        muros = []
        for h, nivel in zip(alturas, niveles):
            tramos = []
            for pol in nivel:
                for r in pol:
                    tramos += fundir([[*a, *b, dueno(a, b, mias, h)] for a, b in zip(r, r[1:] + r[:1])])
            muros.append(tramos)
        salida.append({
            "edificio": ident, "uso": uso, "sinVolumen": sin_volumen,
            "partes": [{k: v for k, v in p.items() if k != "geom"} for p in mias],
            "alturas": alturas, "niveles": niveles, "muros": muros, "cubiertas": cubiertas,
        })
    return salida
