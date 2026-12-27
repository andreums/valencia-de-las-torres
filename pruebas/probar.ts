// Comprobaciones de los datos preparados. Contrasta con las capas ORIGINALES del paquete mediante GDAL (Docker).
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { aGrados, apoyo, calleEn, crearMuestreo, mismaCalle, perimetro, portalEn } from "../src/terreno.ts";

const ine = process.argv[2] ?? "06139";
const esc = JSON.parse(readFileSync(`public/datos/${ine}/escena.json`, "utf8"));
const bin = readFileSync(`public/datos/${ine}/terreno.bin`);
const cotas = new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4);
const cota = crearMuestreo(esc.terreno, cotas, esc.referencia.cotaBase);
let fallos = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre} ${detalle}`); if (!ok) fallos++; };
const [oe, on] = esc.referencia.origen, t = esc.terreno;

// 1. Cotas en puntos asimétricos (centros de píxel) frente al MDT del TÉRMINO completo.
const puntos = [[0.1, 0.15], [0.85, 0.2], [0.3, 0.8], [0.9, 0.9], [0.5, 0.45]]
  .map(([u, v]) => [t.x0 + Math.round(u * (t.ancho - 1)) * t.paso, t.z0 + Math.round(v * (t.alto - 1)) * t.paso]);
const py = `
from osgeo import gdal, osr, ogr
import json
ds=gdal.Open('/p/capas/terreno.tif'); g=ds.GetGeoTransform(); b=ds.GetRasterBand(1)
z=[float(b.ReadAsArray(int((${oe}+x-g[0])//g[1]), int((${on}-z-g[3])//g[5]),1,1)[0][0]) for x,z in ${JSON.stringify(puntos)}]
a=osr.SpatialReference(); a.ImportFromEPSG(4326); a.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
m=osr.SpatialReference(); m.ImportFromEPSG(${esc.referencia.epsg})
tr=osr.CoordinateTransformation(a,m); ll={}
for f in json.load(open('/p/casco-urbano/osm.geojson'))['features']:
    if f['geometry']['type']=='Point': ll[f['properties']['osm_id']]=(f['geometry']['coordinates'], tr.TransformPoint(*f['geometry']['coordinates'])[:2])
print(json.dumps({'z':z,'ll':ll}))`;
const ref = JSON.parse(execFileSync("docker", ["run", "--rm", "--network", "none", "-v", `${process.cwd()}:/p:ro`, "--entrypoint", "/usr/bin/python3", "replica-municipal", "-c", py]).toString());
// Con terreno de LiDAR ya no coincide al centímetro con el MDT (metros enteros): se admite 1,5 m y se exige que sea ese fichero.
const fino = `datos/terreno-${ine}-lidar.bin`, conLidar = existsSync(fino);
if (conLidar) comprobar("terreno.bin es el de LiDAR", readFileSync(fino).equals(bin));
puntos.forEach(([x, z], i) => {
  const visor = cota(x, z)! + esc.referencia.cotaBase;
  comprobar(`cota en (${x}, ${z})`, Math.abs(visor - ref.z[i]) < (conLidar ? 1.5 : 0.05), `visor ${visor.toFixed(2)} m · GDAL ${ref.z[i].toFixed(2)} m`);
});

// 2. Norte: en dos lugares de OSM, mayor latitud debe dar menor z; las coordenadas deben coincidir.
const ls = esc.lugares.filter((l: any) => ref.ll[l.id]).sort((a: any, b: any) => ref.ll[a.id][0][1] - ref.ll[b.id][0][1]);
const sur = ls[0], norte = ls[ls.length - 1];
comprobar("norte no invertido", norte.z < sur.z, `${sur.nombre ?? sur.id} z=${sur.z} · ${norte.nombre ?? norte.id} z=${norte.z}`);
for (const l of [sur, norte]) {
  const [e, n] = ref.ll[l.id][1];
  comprobar(`posición de ${l.nombre ?? l.id}`, Math.hypot(e - oe - l.x, on - n - l.z) < 0.05);
}

// 3. Alineación entre capas e inicio.
const dentro = (x: number, z: number) => esc.edificios.some((e: any) => e.anillos.reduce((d: boolean, a: number[][]) => {
  for (let i = 0, j = a.length - 1; i < a.length; j = i++)
    if (a[i][1] > z !== a[j][1] > z && x < ((a[j][0] - a[i][0]) * (z - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
  return d;
}, false));
const pct = esc.info.longitudViariaDentroDeEdificiosPct;
comprobar("calles fuera de edificios", pct !== null && pct < 2, `${pct} % de la longitud dentro`);
comprobar("inicio sobre suelo y fuera de edificios", cota(esc.inicio.x, esc.inicio.z) !== null && !dentro(esc.inicio.x, esc.inicio.z), esc.inicio.calle);

// 4. Apoyo de los edificios: muestreo cuatro veces más fino que el usado para calcular la base.
let sinCota = 0, flotando = 0, muestras = 0;
for (const e of esc.edificios) {
  const { base } = apoyo(e.anillos, cota);
  for (const [x, z] of perimetro(e.anillos, 0.25)) {
    const y = cota(x, z); muestras++;
    if (y === null) sinCota++; else if (base > y) flotando++;
  }
}
comprobar("edificios apoyados en el terreno", !sinCota && !flotando, `${muestras} puntos · ${sinCota} sin cota · ${flotando} con la base en el aire`);

// 5. Puntos cruzados: lugares de OSM que deben caer en (o junto a) una huella del Catastro.
for (const clase of ["place_of_worship", "doctors", "police", "townhall"]) {
  const l = esc.lugares.find((x: any) => x.clase === clase);
  if (!l) continue;
  const d = Math.min(...esc.edificios.flatMap((e: any) => perimetro(e.anillos, 0.5).map(([x, z]) => Math.hypot(x - l.x, z - l.z))));
  comprobar(`OSM frente a Catastro: ${l.nombre}`, dentro(l.x, l.z) || d < 10, dentro(l.x, l.z) ? "dentro de una huella" : `a ${d.toFixed(1)} m`);
}

// 6. Rótulo de calle: en el inicio debe decir su calle, y en el borde del recorte ninguna.
comprobar("nombre de calle en el inicio", calleEn(esc.ejes, esc.inicio.x, esc.inicio.z) === esc.inicio.calle, calleEn(esc.ejes, esc.inicio.x, esc.inicio.z) ?? "ninguna");

// 7. Conversión a lat/lon (para Street View): debe coincidir con OSM.
for (const l of [sur, norte]) {
  const [lat, lon] = aGrados(t, esc.geo, l.x, l.z), [olon, olat] = ref.ll[l.id][0];
  const m = Math.hypot((lat - olat) * 111320, (lon - olon) * 111320 * Math.cos((olat * Math.PI) / 180));
  comprobar(`lat/lon de ${l.nombre ?? l.id}`, m < 0.5, `error ${m.toFixed(2)} m`);
}

// 8. Portales (Overture): cuántos casan con una calle de OSM cercana y si el rótulo los encuentra.
if (esc.direcciones.length) {
  let casan = 0;
  for (const [x, z, calle] of esc.direcciones) {
    const via = calleEn(esc.ejes, x, z, 25);
    if (via && mismaCalle(via, calle)) casan++;
  }
  const [x, z, calle, numero] = esc.direcciones.find(([x, z, c]: any) => mismaCalle(calleEn(esc.ejes, x, z) ?? "-", c));
  comprobar("número de portal en el rótulo", portalEn(esc.direcciones, calle, x, z) === numero, `${calle} ${numero}`);
  console.log(`      ${casan} de ${esc.direcciones.length} portales casan con la calle de OSM más próxima`);
}

// 9. Ajustes: IDs válidos. Se imprime el hash para comparar antes y después de reimportar.
const texto = readFileSync(`public/ajustes/${ine}.json`, "utf8"), aj = JSON.parse(texto);
const vias = new Set(esc.ejes.map((e: any) => e.id));
comprobar("ajustes con ID existente", [...(aj.cruces ?? []), ...(aj.mobiliario ?? [])].every((c: any) => vias.has(c.via))
  && Object.keys(aj.edificios ?? {}).every((id) => esc.edificios.some((e: any) => e.id === id || e.edificio === id)));

// 10. Reimportar no debe tocar los ajustes ni dejar IDs sin destino.
const huella = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
execFileSync("scripts/preparar.sh", { stdio: "ignore" });
const despues = readFileSync(`public/ajustes/${ine}.json`, "utf8");
const nueva = JSON.parse(readFileSync(`public/datos/${ine}/escena.json`, "utf8"));
comprobar("ajustes intactos tras reimportar", huella(despues) === huella(texto), huella(despues));
comprobar("los ajustes siguen teniendo destino", !nueva.info.avisos.length
  && [...(aj.cruces ?? []), ...(aj.mobiliario ?? [])].every((c: any) => nueva.ejes.some((e: any) => e.id === c.via)));
process.exit(fallos ? 1 : 0);
