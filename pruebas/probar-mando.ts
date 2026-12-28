// Mando de consola: zona muerta, sentido de los ejes y pulsaciones de una sola vez.
import { BOTON, crearMando, palanca, type Mando } from "../src/mando.ts";

let fallos = 0;
const comprobar = (que: string, bien: boolean) => { console.log(`${bien ? "ok " : "FALLO"} ${que}`); if (!bien) fallos++; };
const mando = (axes: number[], pulsados: number[] = []): Mando => ({
  connected: true, mapping: "standard", axes,
  buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pulsados.includes(i), value: pulsados.includes(i) ? 1 : 0 })),
});
comprobar("la palanca en reposo no mueve", palanca(0.1, -0.08).every((v) => v === 0));
comprobar("a fondo llega a 1 sin pasarse", Math.abs(Math.hypot(...palanca(1, 1)) - 1) < 1e-9 && palanca(0, -1)[1] === -1);
comprobar("justo fuera de la zona muerta empieza casi en cero", Math.abs(palanca(0.16, 0)[0]) < 0.02);
const leer = crearMando();
comprobar("sin mando no hay lectura", leer([null]) === null);
const uno = leer([mando([0, -1, 0, 0], [BOTON.a, BOTON.rt])])!;
comprobar("empujar hacia arriba es andar hacia delante", uno.adelante === 1 && uno.lado === 0);
comprobar("el gatillo derecho acelera", uno.rt === 1 && uno.lt === 0);
comprobar("un botón recién pulsado cuenta una vez", uno.nuevo(BOTON.a));
const dos = leer([mando([0, 0, 0, 0], [BOTON.a])])!;
comprobar("mantenerlo no lo repite", dos.pulsado(BOTON.a) && !dos.nuevo(BOTON.a));
process.exit(fallos ? 1 : 0);
