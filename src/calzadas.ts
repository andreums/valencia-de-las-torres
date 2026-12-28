/** Alisa el terreno bajo las calles. La rejilla del LiDAR es de 5 m y en calles estrechas mezcla la calzada con
 *  taludes, tapias y escalones: salían baches de más de un metro y peraltes del 50 %. Cada calle recibe un perfil
 *  longitudinal suavizado y queda a nivel de lado a lado; a partir de 14 m del eje no se toca nada.
 *  Es una corrección APROXIMADA, no una medida. */
import { NODATA } from "./terreno.ts";

type Rejilla = { x0: number; z0: number; paso: number; ancho: number; alto: number };
type Eje = { pts: number[][] };

const PASO = 2, VENTANA = 9, SIGMA = 24, LLANO = 6.5, FIN = 14; // m (VENTANA: semiancho de la mediana, en muestras)
const CRUCE = 6; // m: a esta distancia, dos calles deben ir a la misma cota

/** Gaussiana a lo largo de una calle; más allá de cada extremo se prolonga la pendiente (reflexión impar). */
function gauss(v: number[], sigma: number) {
  const n = v.length, radio = Math.ceil((2.5 * sigma) / PASO);
  const en = (i: number) => (i < 0 ? 2 * v[0] - v[Math.min(n - 1, -i)] : i >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - i)] : v[i]);
  return v.map((_, i) => {
    let suma = 0, peso = 0;
    for (let k = -radio; k <= radio; k++) {
      const w = Math.exp(-((k * PASO) ** 2) / (2 * sigma * sigma));
      suma += w * en(i + k); peso += w;
    }
    return suma / peso;
  });
}

/** Cada calle trae su perfil y en los cruces no coinciden: se acercan entre sí y se vuelven a suavizar. */
function conciliar(calles: [number, number, number][][]) {
  const celdas = new Map<string, { calle: number; m: [number, number, number] }[]>();
  calles.forEach((c, calle) => c.forEach((m) => {
    const k = `${Math.floor(m[0] / CRUCE)},${Math.floor(m[1] / CRUCE)}`;
    if (!celdas.has(k)) celdas.set(k, []);
    celdas.get(k)!.push({ calle, m });
  }));
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    const nuevas = calles.map((c, calle) => c.map(([x, z, y]) => {
      let suma = y, peso = 1;
      const cx = Math.floor(x / CRUCE), cz = Math.floor(z / CRUCE);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const o of celdas.get(`${cx + a},${cz + b}`) ?? []) {
            if (o.calle === calle) continue;
            const w = Math.max(0, 1 - Math.hypot(o.m[0] - x, o.m[1] - z) / CRUCE);
            suma += w * o.m[2]; peso += w;
          }
      return suma / peso;
    }));
    calles.forEach((c, i) => gauss(nuevas[i], 5).forEach((y, k) => (c[k][2] = y)));
  }
}

export function suavizarCalles(r: Rejilla, cotas: Float32Array, ejes: Eje[], cota: (x: number, z: number) => number | null, base: number, intocable: (x: number, z: number) => number) {
  const muestras: [number, number, number][] = [];
  const calles: [number, number, number][][] = [];
  for (const e of ejes) {
    const pts: [number, number][] = [];
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / PASO));
      for (let k = i > 1 ? 1 : 0; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    const y = pts.map(([x, z]) => cota(x, z));
    if (y.length < 2 || y.some((v) => v === null)) continue;
    const n = y.length;
    // Más allá de cada extremo se prolonga la pendiente (reflexión impar): los cruces no se hunden ni suben.
    const en = (v: number[], i: number) => (i < 0 ? 2 * v[0] - v[Math.min(n - 1, -i)] : i >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - i)] : v[i]);
    const crudo = y as number[];
    const sinPicos = crudo.map((_, i) => Array.from({ length: 2 * VENTANA + 1 }, (_, k) => en(crudo, i + k - VENTANA)).sort((a, b) => a - b)[VENTANA]);
    const calle = gauss(sinPicos, SIGMA).map((y, i): [number, number, number] => [pts[i][0], pts[i][1], y]);
    calles.push(calle);
    muestras.push(...calle);
  }
  conciliar(calles);
  // Muestras por celdas de FIN metros, para mirar solo las vecinas.
  const celdas = new Map<string, [number, number, number][]>();
  for (const m of muestras) {
    const k = `${Math.floor(m[0] / FIN)},${Math.floor(m[1] / FIN)}`;
    if (!celdas.has(k)) celdas.set(k, []);
    celdas.get(k)!.push(m);
  }
  const salida = cotas.slice();
  for (let j = 0; j < r.alto; j++)
    for (let i = 0; i < r.ancho; i++) {
      const x = r.x0 + i * r.paso, z = r.z0 + j * r.paso, cx = Math.floor(x / FIN), cz = Math.floor(z / FIN);
      let suma = 0, peso = 0, cerca = Infinity;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const [px, pz, y] of celdas.get(`${cx + a},${cz + b}`) ?? []) {
            const d = Math.hypot(px - x, pz - z);
            if (d >= FIN) continue;
            const w = 1 / (d * d + 1) ** 2;
            suma += w * y; peso += w; cerca = Math.min(cerca, d);
          }
      if (!peso || cotas[j * r.ancho + i] === NODATA) continue;
      const k = Math.min(1, (FIN - cerca) / (FIN - LLANO)) * (1 - intocable(x, z));
      salida[j * r.ancho + i] += k * (suma / peso + base - salida[j * r.ancho + i]); // `cota` va referida a `base`
    }
  return salida;
}
