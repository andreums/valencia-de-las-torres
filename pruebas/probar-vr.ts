// Lógica del recorrido en VR: destinos, arco, giro sobre la cabeza, giro por pasos y ajuste de calidad.
import { apartar, vehiculo } from "../src/colisiones.ts";
import { ajustarNivel, apuntar, gestos, formaMano, rodar, crearSalto, cabezaEn, grupoPara, pasoGiro, validarDestino, type Terreno } from "../src/vr-logica.ts";

let fallos = 0;
const comprobar = (ok: boolean, que: string) => { console.log(`${ok ? "ok  " : "FALLO"} ${que}`); if (!ok) fallos++; };

// Suelo llano con una casa cuadrada de x∈[5,9], z∈[-2,2]; una losa de 0,2 m en x∈[-9,-5]; un banco en (0,6).
const casa: [number, number, number, number][] = [[5, -2, 9, -2], [9, -2, 9, 2], [9, 2, 5, 2], [5, 2, 5, -2]];
const t: Terreno = {
  cota: (x, z) => (Math.abs(x) > 50 || Math.abs(z) > 50 ? null : z < -20 ? (-20 - z) * 0.5 : 0),
  apoyo: (x, z) => (t.cota(x, z) ?? 0) + (x > -9 && x < -5 ? 0.2 : 0),
  ocupado: (x, z) => x > 5 && x < 9 && Math.abs(z) < 2,
  paredes: () => casa,
  muebles: [[0, 6, 0.5]],
};
comprobar(validarDestino(t, 2, 0) === "", "suelo libre");
comprobar(validarDestino(t, 7, 0) === "dentro de un edificio", "rechaza dentro de un edificio");
comprobar(validarDestino(t, 4.8, 0) === "pegado a una pared", "rechaza pegado a la pared");
comprobar(validarDestino(t, 0.3, 6) === "sobre un obstáculo", "rechaza encima del banco");
comprobar(validarDestino(t, -7, 0) === "", "admite la losa de 0,2 m");
comprobar(validarDestino(t, 0, -30) === "pendiente excesiva", "rechaza una cuesta de 27°");
comprobar(validarDestino(t, 60, 0) === "fuera del terreno", "rechaza fuera del terreno");

const libre = apuntar(t, [0, 1.3, 0], [-1, 0.1, 0]);
comprobar(libre.motivo === "" && libre.x < -3, `el arco llega al suelo (x=${libre.x.toFixed(1)})`);
comprobar(apuntar(t, [0, 1.3, 0], [1, 0.2, 0]).motivo === "hay una pared en medio", "el arco no atraviesa la casa");
comprobar(apuntar(t, [0, 1.3, 0], [0, 1, 0]).motivo !== "", "hacia arriba no hay destino");

const local = { x: 0.6, z: -0.4 }, g = grupoPara({ x: 3, z: 4 }, 1.1, local), c = cabezaEn(g, 1.1, local);
comprobar(Math.hypot(c.x - 3, c.z - 4) < 1e-9, "teletransporte: la cabeza cae en el destino, aunque no esté en el centro del grupo");
const g2 = grupoPara(c, 1.1 + Math.PI / 6, local), c2 = cabezaEn(g2, 1.1 + Math.PI / 6, local);
comprobar(Math.hypot(c2.x - c.x, c2.z - c.z) < 1e-9, "el giro no desplaza la cabeza");

const e = { suelto: true };
comprobar([0, 0.9, 0.95, 0.5, 0.9, 0.1, -0.9].map((v) => pasoGiro(e, v)).join() === "0,1,0,0,0,0,-1", "un solo paso por empujón");

comprobar(ajustarNivel(0, Array(60).fill(20)).nivel === 1, "baja calidad si no llega a 72 FPS");
comprobar(ajustarNivel(1, Array(60).fill(13.9)).nivel === 1, "no vuelve a subir en la misma sesión");
comprobar(ajustarNivel(1, Array(60).fill(15)).nivel === 1, "se queda si va justo");

// Manos: pulgar en el origen; la distancia de cada dedo decide el gesto.
const P = [0, 0, 0], a = (d: number) => [d, 0, 0], nada = { pinza: false, medio: false };
comprobar(gestos(P, a(0.01), a(0.08), nada).pinza, "pellizco con el índice");
comprobar(!gestos(P, a(0.03), a(0.08), nada).pinza && gestos(P, a(0.03), a(0.08), { pinza: true, medio: false }).pinza, "el pellizco no se suelta por un temblor");
comprobar(gestos(P, a(0.08), a(0.01), nada).medio, "pulgar y corazón: girar");
comprobar(!gestos(P, a(0.012), a(0.012), nada).medio, "con el puño cerrado no gira a la vez que apunta");

comprobar(gestos(P, a(0.08), a(0.06), nada, a(0.01)).menu && !gestos(P, a(0.01), a(0.06), nada, a(0.012)).menu, "pulgar y anular: menú, salvo si ya está pellizcando");

const s = crearSalto();
s.saltar();
let cima = 0, t2 = 0;
do { cima = Math.max(cima, s.avanzar(1 / 72)); t2 += 1 / 72; if (t2 < 0.3) s.saltar(); } while (s.alto > 0 && t2 < 3);
comprobar(cima > 0.4 && cima < 0.5 && t2 > 0.5 && t2 < 0.7 && s.alto === 0, `salto de ${cima.toFixed(2)} m en ${t2.toFixed(2)} s, sin doble salto`);

// Forma de la mano: puño y palma vuelta a la cara (mano derecha delante, cabeza en +z).
const abierta = [[0.02, 0.18, 0], [0, 0.19, 0], [-0.015, 0.18, 0], [-0.035, 0.155, 0]], cerrada = [[0.02, 0.07, 0.04], [0, 0.07, 0.04], [-0.015, 0.065, 0.04], [-0.03, 0.06, 0.03]];
const forma = (puntas: number[][], cara: number[], izq = false) => formaMano([0, 0, 0], puntas, [0.02, 0.09, 0], [-0.03, 0.08, 0], cara, izq);
comprobar(forma(cerrada, [0, 0.2, 0.4]).punyo && !forma(cerrada, [0, 0.2, 0.4]).palma, "puño cerrado");
comprobar(!forma(abierta, [0, 0.2, 0.4]).punyo && forma(abierta, [0, 0.2, 0.4]).palma, "palma abierta hacia la cara");
comprobar(!forma(abierta, [0, 0.2, -0.4]).palma, "de espaldas no abre el menú");
comprobar(!forma(abierta, [0, 0.2, 0.4], true).palma, "la mano izquierda es el espejo");

// Coche: acelera, frena, da marcha atrás y gira hacia el lado del volante.
const auto = { x: 0, z: 0, rumbo: 0, v: 0 };
for (let i = 0; i < 180; i++) rodar(auto, 1, 0, 1 / 60);
comprobar(auto.v > 12 && auto.v <= 14 && auto.z < -15 && Math.abs(auto.x) < 1e-6, "acelera recto sin pasar del tope");
for (let i = 0; i < 60; i++) rodar(auto, 1, 1, 1 / 60);
comprobar(auto.rumbo < -0.3 && auto.x > 0, "volante a la derecha, gira a la derecha");
for (let i = 0; i < 120; i++) rodar(auto, -1, 0, 1 / 60);
comprobar(auto.v < 0 && auto.v >= -3.5, "frena y después va marcha atrás, despacio");

for (let i = 0; i < 180; i++) rodar(auto, 0, 0, 1 / 60, 1);
comprobar(auto.v === 0, "el freno detiene y no mueve, ni yendo hacia atrás");
for (let i = 0; i < 180; i++) rodar(auto, 1, 0, 1 / 60);
for (let i = 0; i < 180; i++) rodar(auto, 1, 0, 1 / 60, 1);
comprobar(auto.v === 0, "el freno manda sobre el acelerador");

const persona = [{ x: 0, z: 0, r: 0.3 }];
comprobar(Math.hypot(...apartar(0.1, 0, 0.35, persona)) >= 0.65 - 1e-9, "no se atraviesa a una persona");
const turismo = vehiculo(0, 0, 0, -1.05, 3.35, 1.8);
comprobar(turismo[0].x - 0.9 <= -1.05 + 1e-9 && turismo.at(-1)!.x + 0.9 >= 3.35 - 1e-9 && apartar(1, 0.2, 0.35, turismo)[1] > 0.9, "el coche ocupa todo su largo y no se atraviesa");

if (fallos) process.exit(1);
console.log("vr: todo correcto");
