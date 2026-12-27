/** Altura pisable sobre el terreno: la mayor de las capas que cubren el punto (calzadas, áreas, losas de la plaza). */
type P = [number, number];
export type Capa = { anillos: P[][]; alza: number };

export const dentro = (anillo: P[], x: number, z: number) => {
  let si = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [ax, az] = anillo[i], [bx, bz] = anillo[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) si = !si;
  }
  return si;
};

export function crearPisableCapas(capas: Capa[]) {
  const lista = capas.map((c) => {
    const xs = c.anillos[0].map((p) => p[0]), zs = c.anillos[0].map((p) => p[1]);
    return { ...c, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  return (x: number, z: number) => lista.reduce((n, c) =>
    c.alza > n && x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && dentro(c.anillos[0], x, z) && !c.anillos.slice(1).some((h) => dentro(h, x, z)) ? c.alza : n, 0);
}
