/** «La cabra Lucera»: de noche, se la sigue por el cencerro y se la devuelve a su dueño. Ficticio. */
import * as THREE from "three";
import { cumplir, hecha, leerProgreso, nuevo, pendientes, type Progreso } from "./progreso.ts";
import type { Mision, Punto } from "./tipos.ts";

/** Por dónde se va escapando. */
export const ESCONDITES = [{ x: -3492.5, z: 4392 }, { x: -3404, z: 4368 }, { x: -3332, z: 4405.2 }];
export const DUENO = { x: -3566, z: 4418 };
export const PASOS = [["encargo"], ["vista"], ["huida"], ["cogida"], ["entrega"]];

export const cabra: Mision = {
  id: "cabra", titulo: "La cabra Lucera", fecha: "2026-07-11",
  resumen: "Es de noche y a Fermín se le ha escapado la cabra. Escucha el cencerro.",
  estado: (g) => { const p = leerProgreso(PASOS, g); return !p || !p.hechos.length ? "nueva" : hecha(PASOS, p) ? "hecha" : "a medias"; },
  crear(o) {
    let p: Progreso = nuevo();
    const fermin = o.persona("#4a5a68", 3); // semilla impar: un hombre
    fermin.simple.visible = false;
    fermin.detalle.visible = true;
    o.grupo.add(fermin.grupo);

    // Una cabra sencilla: cuerpo, cabeza, cuernos, patas y el cencerro. Mira hacia +x.
    const bicho = new THREE.Group(), pelo = o.mat("#e8e2d4", { roughness: 1 }), oscuro = o.mat("#4a3a2c"), bronce = o.mat("#c59a3d", { metalness: 0.7, roughness: 0.35 });
    const pieza = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => {
      const malla = new THREE.Mesh(g, m);
      malla.position.set(x, y, z);
      malla.castShadow = true;
      bicho.add(malla);
      return malla;
    };
    pieza(new THREE.SphereGeometry(0.26, 12, 10), pelo, 0, 0.62).scale.set(1.55, 1, 0.9);
    pieza(new THREE.CylinderGeometry(0.08, 0.11, 0.32, 8), pelo, 0.38, 0.8).rotation.z = -0.7;
    pieza(new THREE.SphereGeometry(0.13, 10, 8), pelo, 0.52, 0.94).scale.set(1.35, 1, 0.9);
    for (const z of [-0.06, 0.06]) pieza(new THREE.ConeGeometry(0.025, 0.2, 6), oscuro, 0.47, 1.12, z).rotation.z = 0.6;
    for (const [x, z] of [[-0.24, -0.13], [-0.24, 0.13], [0.24, -0.13], [0.24, 0.13]]) pieza(new THREE.CylinderGeometry(0.035, 0.03, 0.45, 6), oscuro, x, 0.22, z);
    pieza(new THREE.CylinderGeometry(0.04, 0.065, 0.11, 8), bronce, 0.42, 0.6);
    o.grupo.add(bicho);

    let donde: Punto = ESCONDITES[0], suena = 2, pista = 0, reloj = 0;
    let carrera: { t: number; ux: number; uz: number; a: Punto } | null = null;
    let rastro: Punto[] = [];
    const lejos = (q: Punto) => Math.hypot(o.pie.x - q.x, o.pie.z - q.z);
    const toca = () => pendientes(PASOS, p)[0];
    const colocar = (q: Punto, rumbo = 0) => {
      donde = { x: q.x, z: q.z };
      bicho.position.set(q.x, o.pisado(q.x, q.z), q.z);
      bicho.rotation.y = rumbo;
    };
    const preparar = () => {
      carrera = null; rastro = [];
      const t = toca();
      colocar(t === "huida" ? ESCONDITES[1] : t === "cogida" ? ESCONDITES[2] : t === "entrega" || !t ? (p.pos ?? DUENO) : ESCONDITES[0]);
      fermin.grupo.position.set(DUENO.x, o.pisado(DUENO.x, DUENO.z), DUENO.z);
      if (t === "encargo") o.decir("(Noche de julio en la plaza. Alguien llama a una cabra.)");
    };
    return {
      empezar: (g) => { p = leerProgreso(PASOS, g) ?? nuevo(); preparar(); },
      reiniciar: () => { p = nuevo(); preparar(); },
      guardar: () => JSON.stringify({ ...p, pos: { x: o.pie.x, z: o.pie.z, rumbo: o.pie.rumbo } }),
      salida: () => p.pos ?? { x: -3562, z: 4423, rumbo: 0.66 },
      objetivo: () => ({ encargo: "Habla con Fermín en la plaza", vista: "Busca a Lucera: sigue el cencerro", huida: "Se ha escapado otra vez. Escucha",
        cogida: "La tienes cerca. Acércate y cógela", entrega: "Devuelve a Lucera a la plaza" })[toca()] ?? "Lucera está en casa",
      hora: () => 22.3,
      terminada: () => hecha(PASOS, p),
      aMano: () => {
        const t = toca();
        if ((t === "encargo" || t === "entrega") && lejos(DUENO) < 3.5) return {
          texto: "Hablar con Fermín",
          hacer: () => {
            p = cumplir(PASOS, p, t);
            if (t === "encargo") o.decir("Fermín: ¡Menos mal! Lucera se ha ido calle abajo y yo ya no estoy para correr.", "Fermín: Lleva cencerro. Si te paras a escuchar, la encuentras.");
            else o.decir("Fermín: ¡Lucera, sinvergüenza! Gracias, de verdad. Esta noche duerme atada.", "(Misión completada.)");
          },
        };
        if (t === "cogida" && lejos(donde) < 3.2) return { texto: "Coger a Lucera", hacer: () => { p = cumplir(PASOS, p, "cogida"); o.decir("(Te mira, masticando, y echa a andar detrás de ti.)"); } };
        return null;
      },
      actualizar: (dt) => {
        reloj += dt;
        const t = toca();
        // Dos veces se escapa al acercarte.
        if (!carrera && (t === "vista" || t === "huida") && lejos(donde) < 7) {
          p = cumplir(PASOS, p, t);
          const d = lejos(donde) || 1;
          carrera = { t: 0, ux: (donde.x - o.pie.x) / d, uz: (donde.z - o.pie.z) / d, a: ESCONDITES[t === "vista" ? 1 : 2] };
          o.sonido.cencerro(0.5, o.oir(donde, 140, 1)[1]);
          o.decir("(Ahí está… y sale corriendo.)");
        }
        if (carrera) { // huye de ti un momento, a la vista, antes de perderse
          carrera.t += dt;
          const x = donde.x + carrera.ux * 6 * dt, z = donde.z + carrera.uz * 6 * dt;
          if (!o.ocupado(x, z)) colocar({ x, z }, Math.atan2(-carrera.uz, carrera.ux));
          bicho.position.y += Math.abs(Math.sin(carrera.t * 14)) * 0.12;
          if (carrera.t > 1.6) { colocar(carrera.a); carrera = null; }
        }
        if (t === "entrega") { // te sigue por donde has pasado, sin atajar por las esquinas
          const fin = rastro[rastro.length - 1] ?? donde;
          if (Math.hypot(o.pie.x - fin.x, o.pie.z - fin.z) > 0.8) rastro.push({ x: o.pie.x, z: o.pie.z });
          let avance = lejos(donde) > 1.8 ? (lejos(donde) > 10 ? 8 : 3.4) * dt : 0;
          while (avance > 0 && rastro.length) {
            const q = rastro[0], d = Math.hypot(q.x - donde.x, q.z - donde.z);
            if (d <= avance) { rastro.shift(); avance -= d; colocar(q, bicho.rotation.y); continue; }
            colocar({ x: donde.x + ((q.x - donde.x) / d) * avance, z: donde.z + ((q.z - donde.z) / d) * avance }, Math.atan2(-(q.z - donde.z), q.x - donde.x));
            avance = 0;
          }
        } else if (t && !carrera) bicho.rotation.y = Math.sin(reloj * 0.35) * 2.5; // mira a un lado y a otro
        fermin.grupo.rotation.y = Math.atan2(-(o.pie.z - DUENO.z), o.pie.x - DUENO.x);
        fermin.posar(0, false, false, reloj);
        if (t && t !== "encargo" && (suena -= dt) <= 0) {
          const [volumen, lado] = o.oir(donde, 140, 0.55);
          o.sonido.cencerro(Math.max(0.02, volumen), lado);
          suena = t === "entrega" ? 1.6 : 2.6;
          if (t !== "entrega" && (pista -= 2.6) <= 0 && o.callado()) {
            pista = 9;
            const d = lejos(donde);
            o.decir(`(Un cencerro ${d > 70 ? "a lo lejos, " : d < 25 ? "muy cerca, " : ""}${o.haciaDonde(donde)}.)`);
          }
        }
      },
      // Solo hasta la plaza: a la cabra se la encuentra de oído.
      guia: () => (toca() === "encargo" || toca() === "entrega" ? DUENO : null),
    };
  },
};
