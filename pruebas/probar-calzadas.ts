// Alisado de calles sobre el terreno real: respeta huecos y cauce, y quita baches sin crear otros.
import { readFileSync } from "node:fs";
import { crearMuestreo, NODATA } from "../src/terreno.ts";
import { suavizarCalles } from "../src/calzadas.ts";
import { enCauce } from "../src/arroyo.ts";

let fallos = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre} ${detalle}`); if (!ok) fallos++; };
const esc = JSON.parse(readFileSync("public/datos/06139/escena.json", "utf8"));
const bin = readFileSync("public/datos/06139/terreno.bin");
const antes = new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4), r = esc.terreno, base = esc.referencia.cotaBase;
const cota = crearMuestreo(r, antes, base);
const intocable = (x: number, z: number) => (enCauce(x, z, 4) ? 1 : enCauce(x, z, 9) ? 0.5 : 0);
const despues = suavizarCalles(r, antes, esc.ejes, cota, base, intocable);
const lisa = crearMuestreo(r, despues, base);

comprobar("los huecos sin dato siguen igual", antes.every((v, i) => (v === NODATA) === (despues[i] === NODATA)));
comprobar("el cauce no se toca", despues.every((v, i) => !enCauce(r.x0 + (i % r.ancho) * r.paso, r.z0 + Math.floor(i / r.ancho) * r.paso, 4) || v === antes[i]));

/** Mayor desvío respecto a la recta entre los puntos 8 m antes y después, por calle del casco. */
const bache = (h: typeof cota, pts: number[][]) => {
  const p: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2));
    for (let k = i > 1 ? 1 : 0; k <= n; k++) p.push(h(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n) ?? NaN);
  }
  let m = 0;
  for (let i = 4; i < p.length - 4; i++) m = Math.max(m, Math.abs(p[i] - (p[i - 4] + p[i + 4]) / 2) || 0);
  return m;
};
const calles = esc.ejes.filter((e: any) => Math.hypot(e.pts[0][0] + 3450, e.pts[0][1] - 4300) < 700);
const peores = calles.map((e: any) => [e.nombre ?? "(sin nombre)", bache(cota, e.pts), bache(lisa, e.pts)]).filter(([, a, d]: any) => d > a + 0.15);
comprobar("ninguna calle del casco gana un bache de más de 15 cm", !peores.length, peores.map(([n, a, d]: any) => `${n} ${a.toFixed(2)}→${d.toFixed(2)}`).join(", "));
const suma = (h: typeof cota) => calles.reduce((s: number, e: any) => s + bache(h, e.pts), 0);
comprobar("en conjunto los baches bajan a la mitad o menos", suma(lisa) < suma(cota) / 2, `${suma(cota).toFixed(1)} → ${suma(lisa).toFixed(1)} m`);

if (fallos) process.exit(1);
