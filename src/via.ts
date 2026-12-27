/** Firme y aceras continuos de una calle, ajustados a las fachadas del Catastro: cintas que siguen el terreno,
 *  con el canto del bordillo cerrado. En los cruces (sin muro cerca) la acera queda a ras del firme. */
import * as THREE from "three";

type P = [number, number];
type Volumen = { niveles: P[][][][] };
export interface Via {
  eje: P[];
  /** Ancho y altura sobre el terreno de la acera de cada lado: [derecha, izquierda] caminando por el eje. */
  acera: [number, number];
  alto: [number, number];
  firme: { alza: number; material: THREE.Material; metros: number };
  losa: THREE.Material;
  metrosLosa: number;
  bordillo: THREE.Material;
}

export function crearVia(volumenes: Volumen[], suelo: (x: number, z: number) => number, v: Via) {
  const grupo = new THREE.Group();
  const largos = v.eje.slice(1).map((b, i) => Math.hypot(b[0] - v.eje[i][0], b[1] - v.eje[i][1]));
  const largo = largos.reduce((n, l) => n + l, 0), n = Math.ceil(largo / 1);
  const en = (s: number) => {
    let i = 0;
    for (; i < largos.length - 1 && s > largos[i]; i++) s -= largos[i];
    const [ax, az] = v.eje[i], [bx, bz] = v.eje[i + 1], dx = (bx - ax) / largos[i], dz = (bz - az) / largos[i];
    return { x: ax + dx * s, z: az + dz * s, dx, dz };
  };
  const lados = volumenes.flatMap((w) => w.niveles[0].flatMap((pol) => pol[0].map((a, i) => [a, pol[0][(i + 1) % pol[0].length]] as [P, P])));
  const hastaMuro = (x: number, z: number, ux: number, uz: number) => {
    let mejor = Infinity;
    for (const [a, b] of lados) {
      const ex = b[0] - a[0], ez = b[1] - a[1], den = ux * ez - uz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - x) * ez - (a[1] - z) * ex) / den, w = ((a[0] - x) * uz - (a[1] - z) * ux) / den;
      if (t > 0 && t < mejor && w >= 0 && w <= 1) mejor = t;
    }
    return mejor;
  };
  // En cada muestra: punto, distancia a cada muro y si lo hay (derecha = +1).
  const muestras = Array.from({ length: n + 1 }, (_, k) => {
    const s = (k * largo) / n, p = en(s);
    const muro = [1, -1].map((l) => hastaMuro(p.x, p.z, -p.dz * l, p.dx * l));
    return { s, p, hay: muro.map((m) => m < 6), d: muro };
  });
  for (let i = 0; i < 2; i++) { // en los huecos se mantiene el ancho anterior
    let antes = muestras.find((m) => m.hay[i])?.d[i] ?? 3;
    for (const m of muestras) antes = m.d[i] = m.hay[i] ? m.d[i] : antes;
  }
  type Punto = { lado: number; alza: number; u: number };
  const cinta = (bordes: (m: (typeof muestras)[number]) => [Punto, Punto], mat: THREE.Material, metros: number) => {
    const pos: number[] = [], uv: number[] = [], indices: number[] = [];
    muestras.forEach((m, k) => {
      for (const q of bordes(m)) {
        const x = m.p.x - m.p.dz * q.lado, z = m.p.z + m.p.dx * q.lado;
        pos.push(x, suelo(x, z) + q.alza, z);
        uv.push(q.u / metros, m.s / metros);
      }
      if (k < n) indices.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    mat.side = THREE.DoubleSide;
    grupo.add(new THREE.Mesh(g, mat));
  };
  const alza = v.firme.alza;
  const borde = (m: (typeof muestras)[number], i: number) => (i ? -1 : 1) * (m.d[i] - v.acera[i]);
  const altoEn = (m: (typeof muestras)[number], i: number) => (m.hay[i] ? v.alto[i] : alza + 0.005);
  cinta((m) => [{ lado: borde(m, 1), alza, u: borde(m, 1) }, { lado: borde(m, 0), alza, u: borde(m, 0) }], v.firme.material, v.firme.metros);
  for (const i of [0, 1]) {
    const signo = i ? -1 : 1;
    cinta((m) => [{ lado: borde(m, i), alza: altoEn(m, i), u: 0 }, { lado: signo * (m.d[i] + 0.05), alza: altoEn(m, i), u: v.acera[i] }], v.losa, v.metrosLosa);
    cinta((m) => [{ lado: borde(m, i), alza: alza - 0.02, u: 0 }, { lado: borde(m, i), alza: altoEn(m, i), u: 0.2 }], v.bordillo, 2);
  }
  /** Altura pisable sobre el terreno en la calle (0 fuera). */
  const alzaEn = (x: number, z: number) => {
    let cerca: (typeof muestras)[number] | null = null, mejor = largo / n;
    for (const m of muestras) {
      const u = Math.abs((x - m.p.x) * m.p.dx + (z - m.p.z) * m.p.dz), l = -(x - m.p.x) * m.p.dz + (z - m.p.z) * m.p.dx;
      if (u <= mejor && l <= m.d[0] && l >= -m.d[1]) { cerca = m; mejor = u; }
    }
    if (!cerca) return 0;
    const l = -(x - cerca.p.x) * cerca.p.dz + (z - cerca.p.z) * cerca.p.dx;
    return l > borde(cerca, 0) ? altoEn(cerca, 0) : l < borde(cerca, 1) ? altoEn(cerca, 1) : alza;
  };
  return { grupo, alzaEn };
}
