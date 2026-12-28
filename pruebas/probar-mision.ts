// Estados de «El agua que recuerda»: cualquier orden, repeticiones, guardado y recarga.
import { abierta, detalle, examinar, fase, hablar, leer, nueva, rejilla, PUNADOS, type Partida } from "../src/misiones/agua-estado.ts";

let fallos = 0;
const comprobar = (nombre: string, ok: boolean) => { console.log(`${ok ? "OK   " : "FALLO"} ${nombre}`); if (!ok) fallos++; };
const veces = (p: Partida, n: number) => { for (let i = 0; i < n; i++) p = rejilla(p); return p; };

let p = nueva();
comprobar("empieza sin foto", fase(p) === "llegada");
p = hablar(p);
comprobar("con la foto toca seguir el agua", fase(p) === "seguir" && !p.fin);
p = examinar(examinar(p, "sonido"), "humedad");
const q = examinar(examinar(hablar(nueva()), "humedad"), "sonido");
comprobar("las pistas, en cualquier orden", JSON.stringify(p) === JSON.stringify(q));
p = veces(p, 1);
comprobar("mirar la rejilla no la limpia", p.rejilla && p.retirado === 0);
p = veces(p, PUNADOS);
comprobar("tres puñados la abren", abierta(p) && fase(p) === "volver");
comprobar("repetir no cambia nada", veces(p, 5) === p);
p = hablar(p);
comprobar("volver al pilar cierra la misión", fase(p) === "libre" && hablar(p).fin);

const atajo = veces(nueva(), 1 + PUNADOS);
comprobar("limpiar antes de hablar no bloquea", fase(atajo) === "volver" && fase(hablar(atajo)) === "libre");
comprobar("el detalle final sale de lo visto", detalle(examinar(nueva(), "humedad")).includes("mancha") && detalle(nueva()).includes("hojas"));

const guardada = leer(JSON.stringify(veces(hablar(nueva()), 1 + PUNADOS)));
comprobar("recargar tras abrir conserva el agua", !!guardada && abierta(guardada) && fase(guardada) === "volver");
comprobar("basura o versión ajena: de cero", leer("{") === null && leer("null") === null && leer('{"v":2}') === null && leer(null) === null);
comprobar("posición fuera del recorrido, descartada", leer(JSON.stringify({ ...nueva(), pos: { x: 0, z: 0, rumbo: 0 } }))!.pos === null);
comprobar("fin sin agua no vale", leer(JSON.stringify({ ...nueva(), fin: true }))!.fin === false);
comprobar("contador disparatado, acotado", leer(JSON.stringify({ ...nueva(), retirado: 99 }))!.retirado === PUNADOS);

if (fallos) process.exit(1);
