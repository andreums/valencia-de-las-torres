/** Paleta PBR de fachadas y calle, generada por código. Cada textura declara cuántos METROS cubre una repetición:
 *  color en sRGB; rugosidad y normales en espacio lineal. Las UV de las piezas van en unidades de `UNIDAD` metros. */
import * as THREE from "three";

export const UNIDAD = 1.6;
export type Acabado = "cal" | "enfoscado" | "piedra" | "ladrillo" | "hormigon" | "madera" | "metal" | "vidrio" | "persiana" | "acera" | "mamposteria" | "lajas" | "asfalto";

const N = 256;
function azarDe(semilla: number) {
  return () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
}
/** Ruido repetible entre 0 y 1. */
function ruido(semilla: number, desde: number, hasta: number) {
  const azar = azarDe(semilla), h = new Float32Array(N * N), suave = (t: number) => t * t * (3 - 2 * t);
  let total = 0;
  for (let c = desde, peso = 1; c <= hasta; c *= 2, peso *= 0.6) {
    const red = Array.from({ length: c * c }, azar);
    total += peso;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x * c) / N, v = (y * c) / N, i = Math.floor(u), j = Math.floor(v), a = suave(u - i), b = suave(v - j);
        const en = (p: number, q: number) => red[(q % c) * c + (p % c)];
        h[y * N + x] += peso * ((en(i, j) * (1 - a) + en(i + 1, j) * a) * (1 - b) + (en(i, j + 1) * (1 - a) + en(i + 1, j + 1) * a) * b);
      }
  }
  return h.map((v) => v / total);
}

interface Receta { metros: number; rugosidad: number; relieve: number; pintar: (x: number, y: number) => [tono: number, alto: number] }

/** Losas de `an` × `al` metros en una repetición de `metros`, con junta. */
function losas(metros: number, an: number, al: number, semilla: number, traba: boolean) {
  const azar = azarDe(semilla), tonos = Array.from({ length: 400 }, () => azar());
  return (x: number, y: number) => {
    const mx = (x / N) * metros, my = (y / N) * metros, fila = Math.floor(my / al), cx = mx + (traba && fila % 2 ? an / 2 : 0);
    const col = Math.floor(cx / an) % Math.round(metros / an);
    const junta = Math.min(cx % an, my % al) < 0.008;
    return { junta, tono: tonos[(fila * 20 + col) % 400] };
  };
}

function recetas(): Record<Acabado, Receta> {
  const fino = ruido(11, 32, 128), mancha = ruido(12, 4, 16), grano = ruido(13, 64, 256);
  const i = (x: number, y: number) => y * N + x;
  const piedra = losas(1.6, 0.4, 0.32, 21, true), ladrillo = losas(1.6, 0.2, 0.08, 22, true), acera = losas(1.2, 0.2, 0.2, 23, false);
  const lajas = losas(1.6, 0.32, 0.08, 24, true);
  // Mampostería: cada piedra es la celda de un punto al azar; la junta, donde dos celdas empatan.
  const azar = azarDe(25), puntos = Array.from({ length: 49 }, (_, k) => [(k % 7) + 0.15 + azar() * 0.7, Math.floor(k / 7) + 0.15 + azar() * 0.7, azar()]);
  const mamposteria = (x: number, y: number) => {
    const u = (x / N) * 7, v = (y / N) * 7;
    let d1 = 9, d2 = 9, tono = 0;
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const c = Math.floor(u) + k, f = Math.floor(v) + j, p = puntos[((f + 7) % 7) * 7 + ((c + 7) % 7)];
        const d = Math.hypot(u - (p[0] + c - ((c + 7) % 7)), v - (p[1] + f - ((f + 7) % 7)));
        if (d < d1) { d2 = d1; d1 = d; tono = p[2]; } else if (d < d2) d2 = d;
      }
    return { junta: d2 - d1 < 0.09, tono };
  };
  return {
    asfalto: { metros: 1.5, rugosidad: 0.9, relieve: 2.5, pintar: (x, y) => { // árido de 1 a 2 cm y parches suaves
      const g = grano[i(x, y)], m = mancha[i(x, y)];
      return [0.8 + (m - 0.5) * 0.25 + (g > 0.64 ? 0.2 : g < 0.36 ? -0.25 : 0), g];
    } },
    lajas: { metros: 1.6, rugosidad: 0.85, relieve: 2.5, pintar: (x, y) => {
      const l = lajas(x, y);
      return l.junta ? [0.62, 0] : [0.85 + (l.tono - 0.5) * 0.4 + (grano[i(x, y)] - 0.5) * 0.1, 0.4 + l.tono * 0.5];
    } },
    mamposteria: { metros: 1.8, rugosidad: 0.9, relieve: 3, pintar: (x, y) => {
      const l = mamposteria(x, y);
      return l.junta ? [1, 0] : [0.8 + (l.tono - 0.5) * 0.4 + (grano[i(x, y)] - 0.5) * 0.15, 0.6 + grano[i(x, y)] * 0.2];
    } },
    cal: { metros: 2.4, rugosidad: 0.96, relieve: 0.45, pintar: (x, y) => [0.975 + (mancha[i(x, y)] - 0.5) * 0.07, fino[i(x, y)]] },
    enfoscado: { metros: 2, rugosidad: 0.93, relieve: 3, pintar: (x, y) => [0.94 + (grano[i(x, y)] - 0.5) * 0.16 + (mancha[i(x, y)] - 0.5) * 0.1, grano[i(x, y)]] },
    piedra: { metros: 1.6, rugosidad: 0.7, relieve: 2, pintar: (x, y) => {
      const l = piedra(x, y), g = grano[i(x, y)];
      return l.junta ? [0.7, 0] : [0.9 + (l.tono - 0.5) * 0.14 + (g > 0.62 ? 0.12 : g < 0.38 ? -0.2 : 0), 0.7 + g * 0.1];
    } },
    ladrillo: { metros: 1.6, rugosidad: 0.85, relieve: 2, pintar: (x, y) => {
      const l = ladrillo(x, y);
      return l.junta ? [0.78, 0] : [0.94 + (l.tono - 0.5) * 0.14 + (fino[i(x, y)] - 0.5) * 0.08, 0.6];
    } },
    hormigon: { metros: 2, rugosidad: 0.88, relieve: 1.5, pintar: (x, y) => [0.9 + (mancha[i(x, y)] - 0.5) * 0.2 + (grano[i(x, y)] - 0.5) * 0.1, grano[i(x, y)]] },
    madera: { metros: 1.2, rugosidad: 0.6, relieve: 1.5, pintar: (x, y) => {
      const tabla = Math.floor(x / (N / 8)), veta = fino[i((x * 6) % N, Math.floor(y / 6 + tabla * 37) % N)];
      return x % (N / 8) < 3 ? [0.6, 0] : [0.9 + (veta - 0.5) * 0.4, 0.6 + veta * 0.1];
    } },
    metal: { metros: 1, rugosidad: 0.45, relieve: 0.3, pintar: (x, y) => [0.97 + (fino[i(x, y)] - 0.5) * 0.06, 0.5] },
    vidrio: { metros: 2, rugosidad: 0.12, relieve: 0.2, pintar: (x, y) => [1, mancha[i(x, y)]] },
    persiana: { metros: 0.48, rugosidad: 0.7, relieve: 3, pintar: (_x, y) => {
      const f = (y % (N / 8)) / (N / 8); // 8 lamas de 6 cm
      return [f < 0.14 ? 0.68 : 0.93 + f * 0.07, Math.sin(f * Math.PI)];
    } },
    acera: { metros: 1.2, rugosidad: 0.82, relieve: 2, pintar: (x, y) => {
      const l = acera(x, y);
      return l.junta ? [0.7, 0] : [0.92 + (l.tono - 0.5) * 0.18 + (grano[i(x, y)] - 0.5) * 0.14, 0.6 + grano[i(x, y)] * 0.1];
    } },
  };
}

export function crearPaleta() {
  const todas = recetas(), hechas = new Map<Acabado, { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture }>();
  const textura = (datos: Uint8Array<ArrayBuffer>, metros: number, color: boolean) => {
    const t = new THREE.DataTexture(datos, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.repeat.setScalar(UNIDAD / metros);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const mapas = (a: Acabado) => {
    let m = hechas.get(a);
    if (m) return m;
    const r = todas[a], color = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4), rug = new Uint8Array(N * N * 4), alto = new Float32Array(N * N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const [tono, h] = r.pintar(x, y), k = (y * N + x) * 4;
        alto[y * N + x] = h;
        color.fill(Math.round(255 * Math.min(1, Math.max(0, tono))), k, k + 3);
        rug.fill(Math.round(255 * Math.min(1, r.rugosidad + (0.95 - tono) * 0.2)), k, k + 3);
        color[k + 3] = rug[k + 3] = normal[k + 3] = 255;
      }
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const en = (p: number, q: number) => alto[((q + N) % N) * N + ((p + N) % N)];
        const nx = (en(x - 1, y) - en(x + 1, y)) * r.relieve, ny = (en(x, y - 1) - en(x, y + 1)) * r.relieve, l = Math.hypot(nx, ny, 1), k = (y * N + x) * 4;
        normal[k] = (nx / l) * 127 + 128; normal[k + 1] = (ny / l) * 127 + 128; normal[k + 2] = (1 / l) * 127 + 128;
      }
    m = { map: textura(color, r.metros, true), normalMap: textura(normal, r.metros, false), roughnessMap: textura(rug, r.metros, false) };
    hechas.set(a, m);
    return m;
  };
  return mapas;
}
