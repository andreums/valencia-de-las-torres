// Misiones sencillas: acciones en cualquier orden y repetidas llegan siempre al final; recargar conserva lo hecho.
import { cumplir, hecha, leerProgreso, nuevo, paso, pendientes, type Pasos } from "../src/misiones/progreso.ts";
import { PASOS as FOTOS } from "../src/misiones/fotos.ts";
import { PASOS as CABRA } from "../src/misiones/cabra.ts";
import { PASOS as ENCARGO } from "../src/misiones/encargo.ts";

let fallos = 0;
const comprobar = (nombre: string, ok: boolean) => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre}`); if (!ok) fallos++; };
let semilla = 5;
const azar = (n: number) => (semilla = (semilla * 16807) % 2147483647) % n;

for (const [nombre, pasos] of [["fotos", FOTOS], ["cabra", CABRA], ["encargo", ENCARGO]] as [string, Pasos][]) {
  const todas = pasos.flat();
  let p = nuevo(), recargas = true;
  for (let i = 0; i < 400 && !hecha(pasos, p); i++) {
    p = cumplir(pasos, p, todas[azar(todas.length)]);
    const q = leerProgreso(pasos, JSON.stringify(p))!;
    recargas &&= [...q.hechos].sort().join() === [...p.hechos].sort().join() && paso(pasos, q) === paso(pasos, p);
  }
  comprobar(`${nombre}: al azar se llega al final`, hecha(pasos, p) && !pendientes(pasos, p).length);
  comprobar(`${nombre}: recargar en cualquier punto conserva lo hecho`, recargas);
  comprobar(`${nombre}: repetir no cambia nada`, todas.every((m) => cumplir(pasos, p, m) === p));
  comprobar(`${nombre}: sin saltarse pasos`, pasos.length < 2 || cumplir(pasos, nuevo(), todas[todas.length - 1]).hechos.length === 0);
  comprobar(`${nombre}: basura, de cero`, leerProgreso(pasos, "{") === null && leerProgreso(pasos, '{"v":1}') === null);
}
comprobar("un guardado amañado no salta pasos", leerProgreso(CABRA, '{"v":1,"hechos":["entrega"]}')!.hechos.length === 0);
const carrera = ENCARGO.flat().reduce((p, m) => cumplir(ENCARGO, p, m), { ...nuevo(90), tiempo: 120 });
comprobar("la mejor marca solo mejora", carrera.mejor === 90 && ENCARGO.flat().reduce((p, m) => cumplir(ENCARGO, p, m), { ...nuevo(90), tiempo: 40 }).mejor === 40);

if (fallos) process.exit(1);
