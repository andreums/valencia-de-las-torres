import * as THREE from "three";
import type { Rejilla } from "./terreno";

export interface ElementoAgua {
  id: string; nombre: string; tipo: string; estado: string; fuente: string; nota?: string;
  x?: number; z?: number; modelo?: "pila" | "brocal" | "marcador"; orientacion?: number;
}
export interface Agua { elementos: ElementoAgua[]; tramos: (Rejilla & { id: string; cotas: number[]; orto?: string })[] }

type Mat = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;

/** Modelos y marcadores de los elementos localizados, apoyados con la cota de la escena. */
export function crearAgua(elementos: ElementoAgua[], suelo: (x: number, z: number) => number, mat: Mat) {
  const grupo = new THREE.Group();
  const paredes: [number, number, number, number][] = [];
  const piedra = mat("#b9ad98"), cal = mat("#f1ece0"), lamina = mat("#3f7f8c", { transparent: true, opacity: 0.85 });
  const hierro = mat("#4a4a48"), azul = mat("#1a6fa8"), oscuro = mat("#22343a"), verdin = mat("#6d8f35", { transparent: true, opacity: 0.92 });

  for (const e of elementos) {
    if (e.x === undefined) continue;
    const x = e.x, z = e.z!, giro = e.orientacion ?? 0, cos = Math.cos(giro), sen = Math.sin(giro);
    /** Coordenadas del modelo (u a lo ancho, v a lo largo) → escena. */
    const aMundo = (u: number, v: number): [number, number] => [x + u * cos + v * sen, z - u * sen + v * cos];
    const poner = (g: THREE.BufferGeometry, m: THREE.Material, u: number, y: number, v: number) => {
      const malla = new THREE.Mesh(g, m), [px, pz] = aMundo(u, v);
      malla.position.set(px, y, pz);
      malla.rotation.y = giro;
      malla.userData.agua = e;
      grupo.add(malla);
      return malla;
    };
    const caja = (m: THREE.Material, ancho: number, alto: number, largo: number, u: number, y: number, v: number) =>
      poner(new THREE.BoxGeometry(ancho, alto, largo), m, u, y + alto / 2, v);

    if (e.modelo === "pila") {
      const L = 7, A = 1.8, G = 0.22, H = 0.65;
      const ys = [[-A / 2, -L / 2], [A / 2, -L / 2], [A / 2, L / 2], [-A / 2, L / 2], [0, 0]].map(([u, v]) => suelo(...aMundo(u, v)));
      const abajo = Math.min(...ys) - 0.15, arriba = Math.max(...ys) + H; // la lámina queda horizontal
      for (const u of [-1, 1]) caja(cal, G, arriba - abajo, L, u * (A - G) / 2, abajo, 0);
      for (const v of [-1, 1]) caja(cal, A - 2 * G, arriba - abajo, G, 0, abajo, v * (L - G) / 2);
      caja(verdin, A - 2 * G, 0.02, L - 2 * G, 0, arriba - 0.14, 0);
      // Frontal en medio del lado este, con remate y dos caños hacia la pila (Street View; medidas a ojo).
      const frente = A / 2 + 0.05;
      caja(cal, 0.5, 1.75, 0.95, frente, abajo, 0);
      caja(cal, 0.66, 0.14, 1.15, frente, abajo + 1.75, 0);
      poner(new THREE.CylinderGeometry(0.17, 0.17, 0.56, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), cal, frente, abajo + 1.89, 0);
      for (const v of [-0.22, 0.22]) {
        poner(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8).rotateZ(Math.PI / 2), hierro, frente - 0.4, arriba + 0.1, v);
        poner(new THREE.CylinderGeometry(0.012, 0.02, 0.22, 6), lamina, frente - 0.57, arriba - 0.02, v).userData.chorro = true;
      }
      const esquinas = [[-A / 2, -L / 2], [A / 2 + 0.3, -L / 2], [A / 2 + 0.3, L / 2], [-A / 2, L / 2]].map(([u, v]) => aMundo(u, v));
      esquinas.forEach((p, i) => paredes.push([...p, ...esquinas[(i + 1) % 4]]));
    } else if (e.modelo === "brocal") {
      const y = suelo(x, z);
      poner(new THREE.CylinderGeometry(1.1, 1.15, 1, 20, 1, true), cal, 0, y + 0.4, 0);
      poner(new THREE.TorusGeometry(1.05, 0.12, 8, 24).rotateX(Math.PI / 2), piedra, 0, y + 0.9, 0);
      poner(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), oscuro, 0, y + 0.55, 0);
    } else if (e.nombre !== "Fuente sin nombre junto al Pilar") { // solo posición confirmada: marcador con nombre (esta la dibuja arroyo.ts)
      const y = suelo(x, z);
      caja(hierro, 0.12, 2.4, 0.12, 0, y - 0.1, 0);
      poner(new THREE.SphereGeometry(0.35, 14, 10), azul, 0, y + 2.6, 0);
    }
  }

  /** Lo breve a la vista (nombre, tipo, fuente); el resto, al pedir «Más». */
  const ficha = (e: ElementoAgua) => {
    const breve = document.createElement("div"), mas = document.createElement("details"), titulo = document.createElement("summary");
    breve.textContent = `${e.nombre} · ${e.tipo} · ${e.fuente}${e.x === undefined ? " · PENDIENTE DE UBICAR" : ""}`;
    titulo.textContent = "Más";
    mas.append(titulo, [`Estado: ${e.estado}`, e.x === undefined ? "No se dibuja" : e.modelo === "marcador" ? "Solo se marca el punto" : "Modelo APROXIMADO",
      e.nota, "Potabilidad: no consta en fuente oficial consultada"].filter(Boolean).join(" · "));
    return [breve, mas];
  };
  return { grupo, paredes, ficha };
}
