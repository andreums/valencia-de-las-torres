// Sol: mediodía, salida y puesta en los solsticios (38,4° N, 6° O), y cambio de hora.
import { desfaseOficial, posicionSol } from "../src/sol.ts";

let fallos = 0;
const comprobar = (que: string, bien: boolean, detalle = "") => { console.log(`${bien ? "ok " : "FALLO"} ${que}${detalle ? ` · ${detalle}` : ""}`); if (!bien) fallos++; };
const reloj = (h: number) => `${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
for (const [fecha, altura, sale, pone] of [["2026-12-21", 28.2, 8 + 37 / 60, 18 + 7 / 60], ["2026-06-21", 75, 7 + 3 / 60, 21 + 49 / 60]] as const) {
  let salida = 0, puesta = 0, mayor = -90, antes = posicionSol(fecha, 0, 38.4, -6).elevacion;
  for (let m = 1; m < 1440; m++) {
    const e = posicionSol(fecha, m / 60, 38.4, -6).elevacion;
    if (antes < -0.833 && e >= -0.833) salida = m / 60;
    if (antes >= -0.833 && e < -0.833) puesta = m / 60;
    mayor = Math.max(mayor, e); antes = e;
  }
  comprobar(`${fecha}: altura al mediodía`, Math.abs(mayor - altura) < 0.5, mayor.toFixed(1));
  comprobar(`${fecha}: sale`, Math.abs(salida - sale) < 0.1, reloj(salida));
  comprobar(`${fecha}: se pone`, Math.abs(puesta - pone) < 0.1, reloj(puesta));
}
const tarde = posicionSol("2026-12-21", 17, 38.4, -6);
comprobar("por la tarde el sol está al suroeste", tarde.dir[0] < 0 && tarde.dir[2] > 0 && tarde.dir[1] > 0);
comprobar("horario de verano", desfaseOficial(2026, 3, 28) === 1 && desfaseOficial(2026, 3, 29) === 2 && desfaseOficial(2026, 10, 24) === 2 && desfaseOficial(2026, 10, 25) === 1);
process.exit(fallos ? 1 : 0);
