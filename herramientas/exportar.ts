// Exporta a IFC la envolvente de uno o varios edificios. Las cotas salen de la misma función que usa el visor.
// Uso: npm run exportar -- <referencia o ID de parte>... [--todo] [--municipio 06139] [--salida fichero.ifc]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname } from "node:path";
import { apoyo, crearMuestreo } from "../src/terreno.ts";

const args = process.argv.slice(2);
const opcion = (nombre: string, defecto: string) => {
  const i = args.indexOf(nombre);
  if (i < 0) return defecto;
  const [, valor] = args.splice(i, 2);
  if (!valor) { console.error(`Falta el valor de ${nombre}`); process.exit(2); }
  return valor;
};
const ine = opcion("--municipio", "06139");
let salida = opcion("--salida", "");
const todo = args.includes("--todo");
const pedidos = args.filter((a) => a !== "--todo");
if (!todo && !pedidos.length) { console.error("Indica referencias catastrales o --todo"); process.exit(2); }

const esc = JSON.parse(readFileSync(`public/datos/${ine}/escena.json`, "utf8"));
const bin = readFileSync(`public/datos/${ine}/terreno.bin`);
const cota = crearMuestreo(esc.terreno, new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4), esc.referencia.cotaBase);

/** Dirección del norte geográfico en los ejes de la cuadrícula UTM (la convergencia ronda los 2°). */
function norteVerdadero() {
  const [no, , so] = esc.geo as number[][];
  const az = Math.atan2((no[1] - so[1]) * Math.cos((no[0] * Math.PI) / 180), no[0] - so[0]); // rumbo del norte de cuadrícula
  return [-Math.sin(az), Math.cos(az)];
}

const porEdificio = Map.groupBy(esc.envolventes as any[], (c) => c.edificio as string);
const elegidos = todo ? [...porEdificio.keys()] : [...new Set(pedidos.map((p) => p.replace(/_part\d+$/, "")))];
const desconocidos = elegidos.filter((id) => !porEdificio.has(id));
if (desconocidos.length) {
  console.error(`Sin envolvente en la escena (ID desconocido, fuera del casco o sin plantas sobre rasante): ${desconocidos.join(", ")}`);
  process.exit(1);
}
salida ||= `datos/ifc/${todo ? `casco-${ine}` : elegidos.length === 1 ? elegidos[0] : `seleccion-${elegidos.length}`}.ifc`;
mkdirSync(dirname(salida), { recursive: true });
const entrada = `${salida}.entrada.json`;
writeFileSync(entrada, JSON.stringify({
  ...esc.referencia, metros: esc.info.metrosPorPlanta, norte: norteVerdadero(),
  edificios: elegidos.map((id) => ({
    ref: id,
    cuerpos: porEdificio.get(id)!.map((c) => ({ ...c, ...apoyo(c.niveles[0].flat(), cota) })),
  })),
}));
const r = spawnSync("uv", ["run", "--no-project", "--python", "3.12", "--with", "ifcopenshell==0.9.0.post1",
  "python", "-I", "herramientas/ifc.py", entrada, salida], { stdio: "inherit" });
rmSync(entrada);
if (r.status !== 0) process.exit(r.status ?? 1);
