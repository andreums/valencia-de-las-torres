/** «Tres fotos»: repetir desde el mismo sitio tres vistas del recorrido guiado. */
import { cumplir, hecha, leerProgreso, nuevo, pendientes, type Progreso } from "./progreso.ts";
import type { Mision } from "./tipos.ts";

/** Puntos de vista ya comprobados en `recorrido.ts`. */
export const VISTAS = [
  { id: "plaza", x: -3569, z: 4416, mira: { x: -3575, z: 4437 }, pie: "La plaza del Ayuntamiento." },
  { id: "iglesia", x: -3404, z: 4368, mira: { x: -3422, z: 4337 }, pie: "La iglesia y su torre." },
  { id: "barsol", x: -3482.5, z: 4104, mira: { x: -3488.5, z: 4096 }, pie: "Un bar junto a la carretera." },
];
export const PASOS = [VISTAS.map((v) => v.id)];

export const fotos: Mision = {
  id: "fotos", titulo: "Tres fotos", fecha: "2026-05-16",
  resumen: "Encuentra desde dónde se tomaron tres fotos antiguas y repítelas.",
  estado: (g) => { const p = leerProgreso(PASOS, g); return !p || !p.hechos.length ? "nueva" : hecha(PASOS, p) ? "hecha" : "a medias"; },
  crear(o) {
    let p: Progreso = nuevo();
    let imagenes: string[] = [];
    const faltan = () => VISTAS.filter((v) => pendientes(PASOS, p).includes(v.id));
    const lejos = (v: { x: number; z: number }) => Math.hypot(o.pie.x - v.x, o.pie.z - v.z);
    const desvio = (v: (typeof VISTAS)[number]) => {
      const g = Math.atan2(-(v.mira.x - o.pie.x), -(v.mira.z - o.pie.z)) - o.pie.rumbo;
      return Math.abs(Math.atan2(Math.sin(g), Math.cos(g)));
    };
    const preparar = () => {
      imagenes = [];
      if (!p.hechos.length) o.decir("(En una caja hay tres fotos sin fecha. Ábrelas con «📷 Foto» y busca desde dónde se tomaron.)");
    };
    return {
      empezar: (g) => { p = leerProgreso(PASOS, g) ?? nuevo(); preparar(); },
      reiniciar: () => { p = nuevo(); preparar(); },
      guardar: () => JSON.stringify({ ...p, pos: { x: o.pie.x, z: o.pie.z, rumbo: o.pie.rumbo } }),
      salida: () => p.pos ?? { x: -3562, z: 4423, rumbo: 0.15 },
      objetivo: () => (hecha(PASOS, p) ? "Tienes las tres fotos" : `Repite las fotos: ${p.hechos.length}/3`),
      hora: () => 12.5,
      terminada: () => hecha(PASOS, p),
      aMano: () => {
        const v = faltan().find((v) => lejos(v) < 9);
        if (!v) return null;
        const bien = lejos(v) < 4.5 && desvio(v) < 0.55;
        return {
          texto: bien ? "Hacer la foto" : "Aquí cerca…",
          hacer: () => {
            if (!bien) return o.decir(lejos(v) >= 4.5 ? "(Es por aquí, pero no justo desde este sitio.)" : "(Este es el sitio. Gira hasta encuadrar como en la foto.)");
            p = cumplir(PASOS, p, v.id);
            o.decir(hecha(PASOS, p) ? "(Las tres. El pueblo sigue casi donde estaba.)" : `(¡Esa es! ${v.pie})`);
          },
        };
      },
      actualizar: () => {},
      // La flecha lleva a la zona; de cerca se quita, y el encuadre es cosa tuya.
      guia: () => {
        const v = faltan().sort((a, b) => lejos(a) - lejos(b))[0];
        return v && lejos(v) > 30 ? v : null;
      },
      hayFotos: () => true,
      fotos: () => {
        imagenes = imagenes.length ? imagenes : VISTAS.map((v) => o.fotografiar(v, v.mira));
        return VISTAS.map((v, i) => ({ url: imagenes[i], pie: `${p.hechos.includes(v.id) ? "✓ " : ""}Foto ${i + 1} de 3. ${v.pie} (Recreación.)` }));
      },
    };
  },
};
