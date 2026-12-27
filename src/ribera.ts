/** Franja de árboles entre el rastrojo y el arroyo, A OJO según una foto del pueblo tomada desde el trigal:
 *  copas grandes a los lados y más bajas en el hueco por el que se ve la iglesia. */
import type { Arbol } from "./arboles.ts";

export function arbolesDeLaRibera(): Arbol[] {
  const orilla = [[-3360, 4252], [-3323, 4264], [-3299, 4278], [-3271, 4292], [-3242, 4290], [-3232, 4264], [-3219, 4250], [-3196, 4258], [-3174, 4268], [-3150, 4270]];
  const lista: Arbol[] = [];
  for (let k = 0; k + 1 < orilla.length; k++) {
    const [ax, az] = orilla[k], [bx, bz] = orilla[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4.5);
    for (let i = 0; i < n; i++) {
      const m = lista.length, x = ax + ((bx - ax) * i) / n + ((m * 7) % 5) - 2, z = az + ((bz - az) * i) / n + ((m * 3) % 6) - 1;
      const hueco = x > -3310 && x < -3282;
      const altura = hueco ? 3 + (m % 3) : 7 + ((m * 5) % 6);
      lista.push({ id: `vista/ribera-${m + 1}`, x, z, altura, copa: hueco ? 3 : 4.5 + (m % 3), fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [] });
    }
    // Matorral al pie, para que la franja llegue hasta el suelo.
    for (let i = 0; i < n * 2; i++) {
      const m = k * 20 + i, x = ax + ((bx - ax) * (i + 0.5)) / (n * 2), z = az + ((bz - az) * (i + 0.5)) / (n * 2) + ((m * 3) % 4) - 3;
      lista.push({ id: `vista/matorral-${m + 1}`, x, z, altura: 1.6 + (m % 3) * 0.4, copa: 2.8 + (m % 2), fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [] });
    }
  }
  return lista;
}
