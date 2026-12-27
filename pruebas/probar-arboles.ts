// Comprobaciones de la capa de árboles: casos sintéticos y datos preparados.
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crearMuestreo } from "../src/terreno.ts";

const ine = process.argv[2] ?? "06139";
let fallos = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre} ${detalle}`); if (!ok) fallos++; };
const ejecutar = (cmd: string, args: string[]) => {
  try { process.stdout.write(execFileSync(cmd, args, { stdio: ["ignore", "pipe", "inherit"] })); }
  catch (e: any) { process.stdout.write(e.stdout ?? ""); fallos++; }
};

ejecutar("python3", ["pruebas/sintetica_arboles.py"]);
const tmp = mkdtempSync(join(tmpdir(), "copas-"));
ejecutar("uv", ["run", "--no-project", "--python", "3.12", "--with", "laspy[lazrs]", "--with", "numpy", "--with", "scipy", "--with", "pyproj", "pruebas/sintetica_copas.py", tmp]);
rmSync(tmp, { recursive: true, force: true });

const ruta = `public/datos/${ine}/arboles.json`;
if (!existsSync(ruta)) comprobar("hay capa de árboles (scripts/arboles.sh && npm run preparar)", false);
else {
  const leer = () => readFileSync(ruta, "utf8");
  const sha = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const antes = leer(), ajustes = sha(`public/ajustes/${ine}.json`);
  execFileSync("npm", ["run", "preparar"], { stdio: "ignore" });
  comprobar("dos preparaciones dan la misma capa", leer() === antes);
  comprobar("la preparación no toca los ajustes", sha(`public/ajustes/${ine}.json`) === ajustes);
  const { arboles, informe } = JSON.parse(antes);
  const esc = JSON.parse(readFileSync(`public/datos/${ine}/escena.json`, "utf8"));
  const bin = readFileSync(`public/datos/${ine}/terreno.bin`);
  const cota = crearMuestreo(esc.terreno, new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4), esc.referencia.cotaBase);
  comprobar("todos los árboles tienen cota de apoyo", arboles.every((a: any) => cota(a.x, a.z) !== null), `${arboles.length} árboles`);
  comprobar("ID únicos", new Set(arboles.map((a: any) => a.id)).size === arboles.length);
  const cerca = arboles.flatMap((a: any, i: number) => arboles.slice(i + 1).filter((b: any) => Math.hypot(a.x - b.x, a.z - b.z) < 1.5).map((b: any) => `${a.id}~${b.id}`));
  comprobar("ningún par a menos de 1,5 m", !cerca.length, cerca.slice(0, 5).join(" "));
  console.log(JSON.stringify(informe));
}
process.exit(fallos ? 1 : 0);
