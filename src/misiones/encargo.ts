/** «El encargo»: en coche y contrarreloj por tres puntos del pueblo. Ficticio. */
import * as THREE from "three";
import { cumplir, hecha, leerProgreso, nuevo, pendientes, type Progreso } from "./progreso.ts";
import type { Mision, Punto } from "./tipos.ts";

export const PARADAS = [
  { id: "carretera", x: -3482.5, z: 4108, nombre: "Recoge el paquete junto al bar de la carretera" },
  { id: "presa", x: -3107, z: 4271, nombre: "Llévalo a la entrada del Parque de la Presa" },
  { id: "plaza", x: -3560, z: 4420, nombre: "Termina en la Plaza de España" },
];
export const PASOS = PARADAS.map((q) => [q.id]);
const SALIDA = { x: -3429, z: 4076, rumbo: 2.22 }; // en la carretera, con sitio para maniobrar
const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export const encargo: Mision = {
  id: "encargo", titulo: "El encargo", fecha: "2026-10-03", coche: true,
  resumen: "En coche y contrarreloj: recoge un paquete, llévalo a la Presa y acaba en la plaza.",
  estado: (g) => { const p = leerProgreso(PASOS, g); return !p ? "nueva" : hecha(PASOS, p) ? "hecha" : p.hechos.length ? "a medias" : p.mejor ? "hecha" : "nueva"; },
  crear(o) {
    let p: Progreso = nuevo();
    // Una columna de luz sobre el siguiente punto.
    const luz = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 40, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffd36b", transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
    o.grupo.add(luz);
    const meta = () => PARADAS.find((q) => q.id === pendientes(PASOS, p)[0]) ?? null;
    const marcar = () => {
      const q: Punto | null = meta();
      luz.visible = !!q;
      if (q) luz.position.set(q.x, o.pisado(q.x, q.z) + 20, q.z);
    };
    const preparar = () => {
      marcar();
      if (!p.hechos.length) o.decir("(Un paquete, tres paradas. El reloj corre en cuanto te mueves; el mapa te ayuda con las calles.)");
    };
    return {
      empezar: (g) => {
        p = leerProgreso(PASOS, g) ?? nuevo();
        if (hecha(PASOS, p)) p = nuevo(p.mejor); // volver a entrar es otra carrera
        preparar();
      },
      reiniciar: () => { p = nuevo(p.mejor); preparar(); },
      guardar: () => JSON.stringify({ ...p, pos: { x: o.pie.x, z: o.pie.z, rumbo: o.pie.rumbo } }),
      salida: () => p.pos ?? SALIDA,
      objetivo: () => (hecha(PASOS, p) ? `Entregado en ${reloj(p.tiempo)} · mejor ${reloj(p.mejor ?? p.tiempo)}`
        : `${meta()!.nombre} · ${reloj(p.tiempo)}${p.mejor ? ` (mejor ${reloj(p.mejor)})` : ""}`),
      hora: () => 17.5,
      terminada: () => hecha(PASOS, p),
      aMano: () => null,
      actualizar: (dt) => {
        const q = meta();
        if (!q) return;
        if (p.tiempo > 0 || Math.hypot(o.pie.x - SALIDA.x, o.pie.z - SALIDA.z) > 2) p = { ...p, tiempo: p.tiempo + dt };
        if (Math.hypot(o.pie.x - q.x, o.pie.z - q.z) < 9) {
          p = cumplir(PASOS, p, q.id);
          o.decir(hecha(PASOS, p) ? `(Entregado en ${reloj(p.tiempo)}. Misión completada.)` : q.id === "carretera" ? "(Paquete a bordo.)" : "(Entregado. Ahora, a la plaza.)");
          marcar();
        }
      },
      guia: meta,
    };
  },
};
