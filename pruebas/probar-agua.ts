// Capa de agua: cotas de los tramos frente al MDT original, costura con el casco y ajustes por ID.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { crearMuestreo } from "../src/terreno.ts";

const ine = process.argv[2] ?? "06139";
let fallos = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre} ${detalle}`); if (!ok) fallos++; };
const json = (r: string) => JSON.parse(readFileSync(r, "utf8"));
const rutaAj = `public/ajustes/${ine}.json`;
const esc = json(`public/datos/${ine}/escena.json`), agua = json(`public/datos/${ine}/agua.json`);
const bin = readFileSync(`public/datos/${ine}/terreno.bin`);
const base = esc.referencia.cotaBase, [oe, on] = esc.referencia.origen;
const casco = crearMuestreo(esc.terreno, new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4), base);
const tramos = agua.tramos.map((t: any) => crearMuestreo(t, new Float32Array(t.cotas), base));
const cota = (x: number, z: number) => [casco, ...tramos].map((m) => m(x, z)).find((y) => y !== null) ?? null;

const situados = agua.elementos.filter((e: any) => e.x !== undefined);
comprobar("todo elemento localizado tiene terreno", situados.every((e: any) => cota(e.x, e.z) !== null), `${situados.length} elementos`);
comprobar("los pendientes no tienen posición", agua.elementos.filter((e: any) => e.estado.startsWith("pendiente")).every((e: any) => e.x === undefined));

const puntos = situados.map((e: any) => { const i = Math.round(e.x / 5) * 5, j = Math.round(e.z / 5) * 5; return [e.id, i, j]; });
const vertices = agua.tramos.map((t: any) => [t.id, t.x0 + 10 * t.paso, t.z0 + 10 * t.paso]);
const ref = JSON.parse(execFileSync("docker", ["run", "--rm", "--network", "none", "-v", `${process.cwd()}:/p:ro`, "--entrypoint", "/usr/bin/python3", "replica-municipal", "-c", `
from osgeo import gdal
import json
ds=gdal.Open('/p/capas/terreno.tif'); g=ds.GetGeoTransform(); b=ds.GetRasterBand(1)
print(json.dumps([float(b.ReadAsArray(int((${oe}+x-g[0])//g[1]), int((${on}-z-g[3])//g[5]),1,1)[0][0]) for _,x,z in ${JSON.stringify(vertices)}]))`]).toString());
vertices.forEach(([id, x, z]: any, i: number) => comprobar(`tramo ${id}: cota frente al MDT`, Math.abs(cota(x, z)! + base - ref[i]) < 0.05, `${(cota(x, z)! + base).toFixed(2)} · ${ref[i].toFixed(2)}`));

const sur = agua.tramos.find((t: any) => t.id === "sur"), t = esc.terreno;
const borde = t.z0 + (t.alto - 1) * t.paso;
let salto = 0;
for (let x = sur.x0; x <= sur.x0 + (sur.ancho - 1) * 5; x += 5)
  if (casco(x, borde) !== null) salto = Math.max(salto, Math.abs(casco(x, borde)! - tramos[agua.tramos.indexOf(sur)](x, borde)!));
comprobar("costura casco–tramo sur", sur.z0 === borde && salto < 0.02, `salto máx. ${salto.toFixed(3)} m`);

// Un ajuste por ID sobrevive a la regeneración. Se usa una copia: los ajustes reales no se tocan.
const prueba = "datos/.prueba";
mkdirSync(prueba, { recursive: true });
const aj = json(rutaAj);
const arbol = json(`public/datos/${ine}/arboles.json`).arboles[0].id;
aj.agua = { "agua/pilar-plaza": { x: -3470, z: 4250, orientacion: 1.2, modelo: "brocal" } };
aj.arboles = { [arbol]: { x: -3600, z: 4400, altura: 9 } };
writeFileSync(`${prueba}/ajustes.json`, JSON.stringify(aj));
execFileSync("scripts/preparar.sh", ["--ajustes", `/proyecto/${prueba}/ajustes.json`, "--salida", `/proyecto/${prueba}/salida`], { stdio: "ignore" });
const e = json(`${prueba}/salida/agua.json`).elementos.find((v: any) => v.id === "agua/pilar-plaza");
comprobar("agua: posición, orientación y modelo ajustados por ID", e.x === -3470 && e.z === 4250 && e.orientacion === 1.2 && e.modelo === "brocal");
const a = json(`${prueba}/salida/arboles.json`).arboles.find((v: any) => v.id === arbol);
comprobar("árboles: posición y altura ajustadas por ID", a.x === -3600 && a.z === 4400 && a.altura === 9, arbol);
rmSync(prueba, { recursive: true, force: true });
console.log(JSON.stringify(agua.informe));
process.exit(fallos ? 1 : 0);
