/** Mandos de consola (API Gamepad, distribución «standard»: Xbox, PlayStation y similares). */
export const BOTON = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, vista: 8, menu: 9, palancaIzq: 10, palancaDer: 11, arriba: 12, abajo: 13, izquierda: 14, derecha: 15 } as const;
const MUERTA = 0.15;

/** Palanca con zona muerta circular: fuera de ella arranca desde cero, sin escalón, y nunca pasa de 1. */
export function palanca(x: number, y: number): [number, number] {
  const m = Math.hypot(x, y);
  if (!(m > MUERTA)) return [0, 0];
  const k = Math.min(1, (m - MUERTA) / (1 - MUERTA)) / m;
  return [x * k, y * k];
}

interface Pulsador { pressed: boolean; value: number }
export interface Mando { connected: boolean; mapping: string; axes: readonly number[]; buttons: readonly Pulsador[] }

/** Lee el primer mando estándar conectado. `nuevo` solo es cierto en el fotograma en que se pulsa el botón. */
export function crearMando() {
  let antes: boolean[] = [];
  return (lista: readonly (Mando | null)[]) => {
    const m = lista.find((p) => p?.connected && p.mapping === "standard");
    if (!m) { antes = []; return null; }
    const ahora = m.buttons.map((b) => b.pressed), previos = antes;
    antes = ahora;
    const [ix, iy] = palanca(m.axes[0] ?? 0, m.axes[1] ?? 0), [dx, dy] = palanca(m.axes[2] ?? 0, m.axes[3] ?? 0);
    return {
      /** Palanca izquierda: `adelante` y `lado`. */
      lado: ix, adelante: -iy || 0,
      /** Palanca derecha, con respuesta más fina cerca del centro. */
      giroX: dx * Math.abs(dx), giroY: dy * Math.abs(dy),
      lt: m.buttons[BOTON.lt]?.value ?? 0, rt: m.buttons[BOTON.rt]?.value ?? 0,
      pulsado: (i: number) => !!ahora[i],
      nuevo: (i: number) => !!ahora[i] && !previos[i],
    };
  };
}
