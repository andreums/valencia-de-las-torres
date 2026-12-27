// Envolvente por niveles e IFC, con casos reales del casco (06139) contrastados con los GeoJSON originales.
import { readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { apoyo, crearMuestreo, murosDe, perimetro } from "../src/terreno.ts";

let fallos = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre} ${detalle}`); if (!ok) fallos++; };
const docker = (args: string[], codigo: string) => execFileSync("docker", ["run", "-i", "--rm", "--network", "none",
  "-v", `${process.cwd()}:/proyecto:ro`, "--entrypoint", "/usr/bin/python3", "replica-municipal", "-B", ...args], { input: codigo, maxBuffer: 1e8 }).toString();

console.log("--- casos sintéticos");
try { process.stdout.write(docker(["/proyecto/pruebas/sintetica.py"], "")); }
catch (e: any) { process.stdout.write(String(e.stdout)); fallos++; }

console.log("--- casco urbano");
const esc = JSON.parse(readFileSync("public/datos/06139/escena.json", "utf8"));
const bin = readFileSync("public/datos/06139/terreno.bin");
const cota = crearMuestreo(esc.terreno, new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4), esc.referencia.cotaBase);
const en = (anillos: number[][][], x: number, z: number) => anillos.reduce((d, a) => {
  for (let i = 0, j = a.length - 1; i < a.length; j = i++)
    if (a[i][1] > z !== a[j][1] > z && x < ((a[j][0] - a[i][0]) * (z - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
  return d;
}, false);
const area = (anillos: number[][][]) => anillos.reduce((s, a, k) => {
  const v = Math.abs(a.reduce((t, p, i) => t + p[0] * a[(i + 1) % a.length][1] - a[(i + 1) % a.length][0] * p[1], 0)) / 2;
  return s + (k ? -v : v);
}, 0);
// Las alturas fijadas a mano mandan también aquí, como al construir las envolventes.
const manuales = JSON.parse(readFileSync("public/ajustes/06139.json", "utf8")).edificios ?? {};
const partesDe = Map.groupBy((esc.edificios as any[]).map((p) => ({ ...p, altura: manuales[p.id]?.altura ?? manuales[p.edificio]?.altura ?? p.altura })), (p) => p.edificio as string);
const cuerposDe = Map.groupBy(esc.envolventes as any[], (c) => c.edificio as string);

const dudosos: string[] = [];
let muros = 0, malArea = 0, flotando = 0, peor = 0;
for (const c of esc.envolventes) {
  const cubre = (x: number, z: number, h: number) => partesDe.get(c.edificio)!.some((p) => p.altura >= h - 1e-6 && en(p.anillos, x, z));
  for (const m of murosDe(c)) {
    const dx = m.b[0] - m.a[0], dz = m.b[1] - m.a[1], L = Math.hypot(dx, dz);
    if (L < 0.3) continue;
    muros++;
    const lado = (s: number) => cubre((m.a[0] + m.b[0]) / 2 - (dz / L) * s, (m.a[1] + m.b[1]) / 2 + (dx / L) * s, m.h1);
    if (lado(0.07) === lado(-0.07)) dudosos.push(c.edificio);
  }
  const planta = c.niveles[0].reduce((s: number, p: number[][][]) => s + area(p), 0);
  const tapas = c.cubiertas.reduce((s: number, t: any) => s + area(t.anillos), 0);
  if (Math.abs(planta - tapas) > 1) malArea++;
  const { base, suelo } = apoyo(c.niveles[0].flat(), cota);
  peor = Math.max(peor, suelo - base);
  if (perimetro(c.niveles[0].flat(), 0.25).some(([x, z]) => { const y = cota(x, z); return y === null || base > y; })) flotando++;
}
comprobar("cada muro separa interior y exterior de las partes originales", !dudosos.length,
  `${muros} tramos · ${dudosos.length} dudosos ${[...new Set(dudosos)].join(" ")}`);
comprobar("las cubiertas suman la superficie en planta", !malArea, `${malArea} cuerpos con diferencia > 1 m²`);
comprobar("cuerpos apoyados en el terreno", !flotando, `${esc.envolventes.length} cuerpos · mayor desnivel bajo uno: ${peor.toFixed(1)} m`);

// Todos los edificios, nivel a nivel, contra la unión GDAL de las partes ORIGINALES que alcanzan cada altura.
const contraste = JSON.parse(docker(["/proyecto/pruebas/contraste.py"], ""));
comprobar("superficie por nivel igual que el Catastro original", !contraste.superficie.length,
  `${contraste.edificios} edificios · ${contraste.niveles} niveles · fuera de tolerancia: ${contraste.superficie.slice(0, 5).join(" ") || "ninguno"}`);
comprobar("patios iguales que el Catastro original", !contraste.patios.length, `${contraste.totalPatios} patios · distintos: ${contraste.patios.join(" ") || "ninguno"}`);
comprobar("piezas separadas por menos de 5 cm, unidas", !contraste.piezas.length,
  `unidas: ${contraste.unidas.join(" ") || "ninguna"} · sin explicar: ${contraste.piezas.join(" ") || "ninguna"}`);

console.log("--- cuatro casos reales");
const PATIO = "1750504QC6515S", CERO = "1750505QC6515S", VECINO = "1750503QC6515S", JUNTO = "1750502QC6515S";
const clave = (m: { a: number[]; b: number[] }) => [m.a.join(), m.b.join()].sort().join("|");
const bajos = (id: string) => cuerposDe.get(id)!.flatMap(murosDe).filter((m) => !m.h0);
// patio
const conPatio = cuerposDe.get(PATIO)!.flatMap((c) => c.niveles[0]).find((p: number[][][]) => p.length > 1);
const hueco = conPatio?.[1] ?? [];
comprobar(`patio de ${PATIO} conservado`, !!conPatio && hueco.every((p: number[], i: number) =>
  bajos(PATIO).some((m) => { const s = hueco[(i + 1) % hueco.length], mx = (p[0] + s[0]) / 2, mz = (p[1] + s[1]) / 2;
    const t = ((mx - m.a[0]) * (m.b[0] - m.a[0]) + (mz - m.a[1]) * (m.b[1] - m.a[1])) / ((m.b[0] - m.a[0]) ** 2 + (m.b[1] - m.a[1]) ** 2);
    return t >= 0 && t <= 1 && Math.hypot(mx - m.a[0] - t * (m.b[0] - m.a[0]), mz - m.a[1] - t * (m.b[1] - m.a[1])) < 0.05; })),
  `${area([hueco]).toFixed(1)} m² con muros en todo el contorno`);
// escalón: con alturas medidas, dos partes pueden igualarse aunque difieran en plantas; se exige en todo cuerpo con alturas distintas
const conEscalon = [...cuerposDe.values()].flat().filter((c) => c.alturas.length > 1);
const sinMuro = conEscalon.filter((c) => !murosDe(c).some((m) => m.h0));
comprobar("escalón con muro entre partes de distinta altura", conEscalon.length > 0 && !sinMuro.length,
  `${conEscalon.length} cuerpos con escalón · sin muro: ${sinMuro.map((c) => c.edificio).slice(0, 5).join(" ") || "ninguno"}`);
// cero plantas
const original = JSON.parse(readFileSync("datos/catastro/catastro-buildingpart.geojson", "utf8")).features;
comprobar(`parte con cero plantas ${CERO}_part1`, original.find((f: any) => f.properties.localId === `${CERO}_part1`)?.properties.numberOfFloorsAboveGround === 0
  && !cuerposDe.get(CERO)!.some((c) => c.partes.some((p: any) => p.id === `${CERO}_part1`)), "sin volumen");
// colindantes
const comunes = new Set(bajos(JUNTO).map(clave));
const medianera = bajos(VECINO).filter((m) => comunes.has(clave(m)));
comprobar(`colindantes ${VECINO} y ${JUNTO} separados`, medianera.length > 0, `${medianera.length} muro(s) medianero(s), uno por edificio`);

console.log("--- IFC");
const ids = [PATIO, CERO, VECINO, JUNTO], ifc = "datos/ifc/prueba.ifc";
execFileSync("node", ["--experimental-strip-types", "herramientas/exportar.ts", ...ids, "--salida", ifc], { stdio: "ignore" });
const r = JSON.parse(execFileSync("uv", ["run", "--no-project", "--python", "3.12", "--with", "ifcopenshell==0.9.0.post1",
  "--with", "pytest", "python", "-I", "pruebas/ifc.py", ifc], { maxBuffer: 1e8 }).toString());
comprobar("IFC válido contra el esquema", !r.errores.length, r.errores.slice(0, 3).join(" | "));
comprobar("georreferencia", r.crs === `EPSG:${esc.referencia.epsg}`, r.crs);
const [oe, on] = esc.referencia.origen;
for (const id of ids) {
  const cuerpos = r.edificios[id].cuerpos, propios = cuerposDe.get(id)!;
  const planta = propios.flatMap((c) => c.niveles[0]).reduce((s: number, p: number[][][]) => s + area(p), 0);
  comprobar(`IFC ${id}: cerrado, hacia fuera y con la planta de la escena`, cuerpos.length === propios.length
    && cuerpos.every((c: any) => c.cerrada && c.volumen > 0)
    && Math.abs(cuerpos.reduce((s: number, c: any) => s + c.areaBase, 0) - planta) < 0.5,
    `${planta.toFixed(1)} m²`);
  const ceros = original.filter((f: any) => f.properties.localId.startsWith(`${id}_part`) && f.properties.numberOfFloorsAboveGround === 0);
  const texto = r.edificios[id].propiedades.PlantasSobreRasantePorParte as string;
  comprobar(`IFC ${id}: plantas de todas las partes`, ceros.every((f: any) => texto.includes(`${f.properties.localId}=0`)), ceros.length ? `${ceros.length} con cero` : "");
  const vertices = propios.flatMap((c) => c.niveles[0].flat(2));
  const { base } = apoyo(propios[0].niveles[0].flat(), cota);
  const puntos = cuerpos.flatMap((c: any) => c.puntos);
  comprobar(`IFC ${id}: coincide con la escena`, vertices.every(([x, z]: number[]) => puntos.some((p: number[]) => Math.hypot(p[0] - oe - x, on - p[1] - z) < 0.02))
    && Math.abs(Math.min(...cuerpos[0].puntos.map((p: number[]) => p[2])) - esc.referencia.cotaBase - base) < 0.002);
}
const lejos = JSON.parse(docker(["-"], `
import json
from osgeo import ogr, osr
def srs(c):
    r = osr.SpatialReference(); r.ImportFromEPSG(c); r.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER); return r
tr = osr.CoordinateTransformation(srs(4326), srs(${esc.referencia.epsg}))
bordes = {}
for f in json.load(open('/proyecto/datos/catastro/catastro-buildingpart.geojson'))['features']:
    g = ogr.CreateGeometryFromJson(json.dumps(f['geometry'])); g.Transform(tr); g.FlattenTo2D()
    bordes.setdefault(f['properties']['localId'].split('_part')[0], []).append(g.Boundary())
salida = {}
for ref, e in json.loads(${JSON.stringify(JSON.stringify(r.edificios))}).items():
    peor = 0
    for c in e['cuerpos']:
        for x, y, z in c['puntos']:
            p = ogr.Geometry(ogr.wkbPoint); p.AddPoint_2D(x, y)
            peor = max(peor, min(b.Distance(p) for b in bordes[ref]))
    salida[ref] = peor
print(json.dumps(salida))`));
comprobar("IFC frente al Catastro original (GDAL)", Object.values(lejos).every((d: any) => d < 0.08),
  Object.entries(lejos).map(([k, d]: any) => `${k}: ${(d * 100).toFixed(1)} cm`).join(" · "));
rmSync(ifc);
process.exit(fallos ? 1 : 0);
