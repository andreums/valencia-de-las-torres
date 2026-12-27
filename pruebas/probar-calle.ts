// Tramo a pie: superficie pisable (bordillo y vado), piezas sobre fachada y ajustes por ID.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { crearPisable, CALZADA } from "../src/calle.ts";

const ine = process.argv[2] ?? "06139";
let fallos = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre} ${detalle}`); if (!ok) fallos++; };
const json = (r: string) => JSON.parse(readFileSync(r, "utf8"));
const calle = json(`public/datos/${ine}/calle.json`), esc = json(`public/datos/${ine}/escena.json`);
const pisable = crearPisable(calle);

/** Alzas cada 5 cm al cruzar de la calzada a la acera en el metro s. */
function cruce(s: number, lado: number) {
  const p = calle.perfil.find((v: number[]) => v[0] >= s)!, h = p[6], w = p[lado > 0 ? 7 : 8], r: number[] = [];
  for (let d = -0.5; d <= Math.min(w, 1.2); d += 0.05) {
    const t = p[5] + lado * (h + d), v = pisable(p[1] + p[3] * t, p[2] + p[4] * t);
    r.push(v ? v.alza : NaN);
  }
  return r;
}
const salto = (v: number[]) => Math.max(...v.slice(1).map((a, i) => Math.abs(a - v[i])));
const vado = calle.vados[0], conVado = cruce(vado.s, vado.lado), sinVado = cruce(vado.s - 12, vado.lado);
comprobar("bordillo: se sube a la acera", Math.abs(sinVado.at(-1)! - CALZADA - calle.bordillo) < 0.005 && salto(sinVado) > 0.1, `escalón ${salto(sinVado).toFixed(3)} m`);
comprobar("vado: rampa sin salto", Math.abs(conVado.at(-1)! - CALZADA - calle.bordillo) < 0.005 && salto(conVado) < 0.03, `paso máx. ${salto(conVado).toFixed(3)} m cada 5 cm`);
comprobar("sin huecos al cruzar", [...conVado, ...sinVado].every((v) => !Number.isNaN(v)));

// Las dos aceras enteras, del bordillo al muro: no puede haber terreno a la vista (salvo cruces).
let huecos: string[] = [];
for (const p of calle.perfil)
  for (const lado of [1, -1]) {
    const w = p[lado > 0 ? 7 : 8];
    if (!w) continue; // sin acera por este lado (cruce o quiebro)
    for (let d = 0; d <= w; d += 0.1) {
      const t = p[5] + lado * (p[6] + d);
      if (!pisable(p[1] + p[3] * t, p[2] + p[4] * t)) { huecos.push(`s=${p[0]} lado ${lado} d=${d.toFixed(1)}`); break; }
    }
  }
comprobar("las dos aceras son pisables de bordillo a fachada", !huecos.length, huecos.slice(0, 5).join(" · "));
const muros = esc.envolventes.flatMap((c: any) => c.muros[0]);
const aMuro = (x: number, z: number) => Math.min(...muros.map(([ax, az, bx, bz]: number[]) => {
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
}));
comprobar("portales y placas sobre fachada", calle.fijos.every((f: any) => aMuro(f.x, f.z) < 0.03), `${calle.fijos.length} piezas`);
let libre = Infinity;
for (const p of calle.perfil) libre = Math.min(libre, aMuro(p[1] + p[3] * p[5], p[2] + p[4] * p[5]));
comprobar("el peatón (radio 0,35 m) pasa por el eje del tramo", libre > 0.35, `muro más cercano a ${libre.toFixed(2)} m`);

const prueba = "datos/.prueba-calle";
mkdirSync(prueba, { recursive: true });
const aj = json(`public/ajustes/${ine}.json`);
aj.calle = { [calle.id]: { bordillo: 0.1 }, "vado/1": { ancho: 4 }, "portal/1": { s: 52 }, "portal/2": { baja: true } };
writeFileSync(`${prueba}/ajustes.json`, JSON.stringify(aj));
execFileSync("scripts/preparar.sh", ["--ajustes", `/proyecto/${prueba}/ajustes.json`, "--salida", `/proyecto/${prueba}/salida`], { stdio: "ignore" });
const n = json(`${prueba}/salida/calle.json`), de = (id: string) => [...n.fijos, ...n.vados].find((f: any) => f.id === id);
comprobar("ajustes por ID sobreviven a la regeneración", n.bordillo === 0.1 && de("vado/1").ancho === 4 && de("portal/1").s === 52 && !de("portal/2"));
rmSync(prueba, { recursive: true, force: true });
process.exit(fallos ? 1 : 0);
