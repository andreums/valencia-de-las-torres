/** Rejilla de cotas (un vértice por centro de píxel). Fila 0 = norte; x crece al este, z al sur. */
export interface Rejilla { ancho: number; alto: number; paso: number; x0: number; z0: number }
export const NODATA = -9999;

/** ÚNICA función de cotas: interpola sobre los mismos triángulos que dibuja la malla
 *  (diagonal NE-SO). Devuelve y = cota - cotaBase, o null fuera de la rejilla o en NoData. */
export function crearMuestreo(r: Rejilla, cotas: Float32Array, cotaBase: number) {
  return (x: number, z: number): number | null => {
    let u = (x - r.x0) / r.paso, v = (z - r.z0) / r.paso;
    const e = 1e-3; // tolerancia al redondeo de centímetros en los bordes
    if (u < -e || v < -e || u > r.ancho - 1 + e || v > r.alto - 1 + e) return null;
    const i = Math.min(r.ancho - 2, Math.max(0, Math.floor(u)));
    const j = Math.min(r.alto - 2, Math.max(0, Math.floor(v)));
    u -= i; v -= j;
    const k = j * r.ancho + i;
    const ne = cotas[k + 1], so = cotas[k + r.ancho];
    const otro = u + v <= 1 ? cotas[k] : cotas[k + r.ancho + 1];
    if (ne === NODATA || so === NODATA || otro === NODATA) return null;
    const y = u + v <= 1
      ? otro + (ne - otro) * u + (so - otro) * v
      : otro + (so - otro) * (1 - u) + (ne - otro) * (1 - v);
    return y - cotaBase;
  };
}

/** Nombre de la vía más cercana (medido desde el borde de la calzada), o null si ninguna está a menos de `max` m. */
export function calleEn(ejes: { nombre: string | null; ancho: number; pts: number[][] }[], x: number, z: number, max = 12) {
  let nombre: string | null = null, mejor = max;
  for (const e of ejes) {
    if (!e.nombre) continue;
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i];
      const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
      const d = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) - e.ancho / 2;
      if (d < mejor) { mejor = d; nombre = e.nombre; }
    }
  }
  return nombre;
}

/** Lat/lon de un punto local, interpolando las esquinas NO, NE, SO, SE (error despreciable en pocos km). */
export function aGrados(r: Rejilla, geo: number[][], x: number, z: number): [number, number] {
  const u = (x - r.x0) / ((r.ancho - 1) * r.paso), v = (z - r.z0) / ((r.alto - 1) * r.paso);
  const m = (k: number) => (geo[0][k] * (1 - u) + geo[1][k] * u) * (1 - v) + (geo[2][k] * (1 - u) + geo[3][k] * u) * v;
  return [m(0), m(1)];
}

/** "CALLE PRIMER CASTILLO" y "Calle Primera del Castillo" deben considerarse la misma vía. */
export function claveCalle(nombre: string) {
  return nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/)
    .filter((p) => p && !["calle", "de", "del", "la", "el", "los", "las"].includes(p))
    .map((p) => ({ ma: "maria", fco: "francisco", calleja: "callejon" }[p] ?? p))
    .map((p) => p.replace(/^(primer|segund|tercer)[oa]?$/, "$1").replace(/(?<=.{4})s$/, "")).join(" ");
}

/** Tolera abreviaturas y nombres acortados: igual clave, o una contenida en la otra con dos palabras o más. */
export function mismaCalle(a: string, b: string) {
  const x = new Set(claveCalle(a).split(" ")), y = new Set(claveCalle(b).split(" "));
  const [corto, largo] = x.size <= y.size ? [x, y] : [y, x];
  return [...corto].every((p) => largo.has(p)) && (corto.size >= 2 || corto.size === largo.size);
}

/** Número del portal más cercano de ESA calle (a menos de `max` m), o null. */
export function portalEn(portales: [number, number, string, string][], calle: string, x: number, z: number, max = 18) {
  let numero: string | null = null, mejor = max;
  for (const [px, pz, c, n] of portales) {
    const d = Math.hypot(px - x, pz - z);
    if (d < mejor && mismaCalle(c, calle)) { mejor = d; numero = n; }
  }
  return numero;
}

/** Puntos del perímetro cada `cada` metros. Sirve para apoyar los volúmenes y para comprobarlo. */
export function perimetro(anillos: number[][][], cada = 1): [number, number][] {
  return anillos.flatMap((a) => a.flatMap((p, i) => {
    const s = a[(i + 1) % a.length];
    const n = Math.max(1, Math.ceil(Math.hypot(s[0] - p[0], s[1] - p[1]) / cada));
    return Array.from({ length: n }, (_, k): [number, number] => [p[0] + ((s[0] - p[0]) * k) / n, p[1] + ((s[1] - p[1]) * k) / n]);
  }));
}

/** Muro a-b entre las alturas h0 y h1 sobre el terreno (h0 = 0: arranca en la base), y su parte. */
export interface Muro { a: [number, number]; b: [number, number]; h0: number; h1: number; parte: number }

/** Muros de un cuerpo de la envolvente. Los de h0 = 0 son también los de colisión. */
export function murosDe(c: { alturas: number[]; muros: number[][][] }): Muro[] {
  return c.muros.flatMap((nivel, k) => nivel.map(([ax, az, bx, bz, parte]): Muro =>
    ({ a: [ax, az], b: [bx, bz], h0: k ? c.alturas[k - 1] : 0, h1: c.alturas[k], parte })));
}

/** Cota inferior y superior de apoyo de un volumen. */
export function apoyo(anillos: number[][][], cota: (x: number, z: number) => number | null) {
  const ys = perimetro(anillos).map(([x, z]) => cota(x, z)).filter((y): y is number => y !== null);
  return ys.length ? { base: Math.min(...ys) - 0.2, suelo: Math.max(...ys) } : { base: 0, suelo: 0 };
}
