/** Callejón del Pilar: cocheras. Paredes encaladas con zócalo gris, portones metálicos verdes y marrones y tapias de
 *  los corrales. APROXIMADO: tramos anotados mirando Street View (septiembre de 2025), posiciones y medidas a ojo; sin
 *  imágenes de Google. `s` son metros desde la plaza del Pilar; N es el lado del arroyo. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
interface Volumen { alturas: number[]; niveles: P[][][][] }
type Lado = "N" | "S";

const CAL = "#f4f3ee", ZOCALO = "#9b9a95", BARRO = "#b39a77", BLOQUE = "#bbb7ad", PIEDRA = "#8c7a63", TEJA = "#a85a3c";
const VERDE = "#2f7d4a", OSCURO = "#2c5c40", MARRON = "#5e3f30", CREMA = "#e6e2d4";

/** [s, lado, ancho, color] */
const PORTONES: [number, Lado, number, string][] = [
  [47, "N", 2.6, VERDE], [55, "S", 2.6, CREMA], [56, "N", 2.4, VERDE], [64, "N", 2.4, VERDE], [76, "N", 3.2, VERDE],
  [86, "N", 2.4, OSCURO], [94, "N", 2.6, VERDE], [95, "S", 2.6, OSCURO], [103, "N", 2.9, VERDE], [107, "S", 2.8, MARRON],
  [113, "S", 2.6, VERDE], [115, "N", 2.6, VERDE], [120, "S", 2.6, OSCURO], [131, "S", 2.4, VERDE], [137, "N", 2.4, OSCURO],
  [152, "S", 2.4, VERDE], [166, "S", 2.2, VERDE], [181, "S", 2.4, OSCURO], [206, "S", 2.4, VERDE], [226, "S", 2.8, CREMA],
  [240, "S", 2.4, VERDE], [256, "S", 2.4, VERDE],
];
/** Fachadas que no van encaladas. [desde, hasta, lado, color] */
const SIN_ENCALAR: [number, number, Lado, string][] = [[68, 90, "S", BARRO], [96, 101, "S", BARRO]];
/** Tapias donde no hay casa. [desde, hasta, lado, color del alzado] */
const TAPIAS: [number, number, Lado, string][] = [
  [10, 44, "S", BARRO], [10, 40, "N", BLOQUE], [62, 72, "S", BLOQUE], [88, 93, "S", BLOQUE], [126, 130, "N", BLOQUE],
  [138, 150, "S", BLOQUE], [144, 152, "N", BARRO], [190, 202, "S", BLOQUE],
];
const RETIRO = 2.8, ALTO_TAPIA = 2.4;

export function crearCallejon(
  eje: number[][], volumenes: Volumen[], suelo: (x: number, z: number) => number, material: Material, otrasCalles: number[][][],
  yaVestidas: [P, P][] = [],
) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [], vestidas: [P, P][] = [];
  const lotes = new Map<string, THREE.BufferGeometry[]>();
  const acum = [0];
  for (let i = 1; i < eje.length; i++) acum.push(acum[i - 1] + Math.hypot(eje[i][0] - eje[i - 1][0], eje[i][1] - eje[i - 1][1]));
  /** Punto del eje a `s` metros y su dirección. */
  const en = (s: number) => {
    let i = 1;
    while (i < eje.length - 1 && acum[i] < s) i++;
    const L = acum[i] - acum[i - 1], ux = (eje[i][0] - eje[i - 1][0]) / L, uz = (eje[i][1] - eje[i - 1][1]) / L, k = s - acum[i - 1];
    return { x: eje[i - 1][0] + ux * k, z: eje[i - 1][1] + uz * k, ux, uz };
  };
  /** Punto del eje más cercano a (x, z): metros recorridos, distancia y lado. */
  const proyectar = (x: number, z: number) => {
    let mejor = { s: 0, d: Infinity, lado: "N" as Lado, px: 0, pz: 0 };
    for (let i = 1; i < eje.length; i++) {
      const a = eje[i - 1], dx = eje[i][0] - a[0], dz = eje[i][1] - a[1], l = acum[i] - acum[i - 1];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l))), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < mejor.d) mejor = { s: acum[i - 1] + t * l, d, lado: dx * (z - pz) - dz * (x - px) < 0 ? "N" : "S", px, pz };
    }
    return mejor;
  };
  const dentro = ([x, z]: P, R: P[]) => {
    let si = false;
    for (let i = 0, j = R.length - 1; i < R.length; j = i++)
      if (R[i][1] > z !== R[j][1] > z && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) si = !si;
    return si;
  };
  const plantas = volumenes.flatMap((v) => v.niveles[0].map((p) => p[0]));
  const ocupado = (p: P) => plantas.some((R) => dentro(p, R));

  /** Tramo de pared de `a` a `b` mirando hacia (nx, nz): devuelve cómo colocar cajas sobre él (u a lo largo, z hacia fuera). */
  const tramo = (a: P, b: P, nx: number, nz: number) => {
    const [p, q] = -(b[1] - a[1]) * nx + (b[0] - a[0]) * nz > 0 ? [a, b] : [b, a];
    const largo = Math.hypot(q[0] - p[0], q[1] - p[1]), base = Math.min(suelo(...p), suelo(...q));
    const marco = new THREE.Matrix4().makeRotationY(Math.atan2(-(q[1] - p[1]), q[0] - p[0])).setPosition(p[0], base, p[1]);
    const piso = (u: number) => suelo(p[0] + ((q[0] - p[0]) * u) / largo + nx * 0.4, p[1] + ((q[1] - p[1]) * u) / largo + nz * 0.4) - base;
    const caja = (color: string, u: number, abajo: number, z: number, w: number, h: number, d: number) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(u, abajo + h / 2, z).applyMatrix4(marco);
      (lotes.get(color) ?? lotes.set(color, []).get(color)!).push(g);
    };
    /** Banda que sigue la pendiente. */
    const banda = (color: string, alto: number, z: number) => {
      const g = new THREE.BoxGeometry(largo, 1, 0.05, Math.max(1, Math.ceil(largo / 0.8)), 1, 1), pos = g.getAttribute("position");
      for (let k = 0; k < pos.count; k++) {
        const u = pos.getX(k) + largo / 2;
        pos.setXYZ(k, u, pos.getY(k) > 0 ? piso(u) + alto : -0.5, z + pos.getZ(k));
      }
      g.computeVertexNormals();
      g.applyMatrix4(marco);
      (lotes.get(color) ?? lotes.set(color, []).get(color)!).push(g);
    };
    return { p, q, largo, piso, caja, banda };
  };
  type Tramo = ReturnType<typeof tramo>;
  const frentes: { t: Tramo; lado: Lado; desde: number; hasta: number }[] = [];
  const apuntar = (t: Tramo, lado: Lado) => {
    const a = proyectar(...t.p).s, b = proyectar(...t.q).s;
    frentes.push({ t, lado, desde: Math.min(a, b), hasta: Math.max(a, b) });
  };

  // Fachadas de las casas que dan al callejón: pared lisa por delante de las ventanas genéricas.
  for (const v of volumenes) for (const [anillo] of v.niveles[0]) anillo.forEach((a, i) => {
    const b = anillo[(i + 1) % anillo.length], largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (largo < 1.2 || yaVestidas.some(([p, q]) => Math.hypot((p[0] + q[0]) / 2 - (a[0] + b[0]) / 2, (p[1] + q[1]) / 2 - (a[1] + b[1]) / 2) < 0.5)) return;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, cerca = proyectar(mx, mz);
    if (cerca.d > 9 || cerca.s < 6 || cerca.s > acum.at(-1)! - 2) return;
    let nx = -(b[1] - a[1]) / largo, nz = (b[0] - a[0]) / largo;
    if (dentro([mx + nx * 0.2, mz + nz * 0.2], anillo)) { nx = -nx; nz = -nz; }
    if ((nx * (cerca.px - mx) + nz * (cerca.pz - mz)) / cerca.d < 0.6 || ocupado([mx + nx * 0.6, mz + nz * 0.6])) return;
    const t = tramo(a, b, nx, nz), apoyo = Math.max(...v.niveles[0].flat(2).map(([x, z]) => suelo(x, z)));
    const altura = v.alturas[0] + apoyo - Math.min(suelo(...a), suelo(...b));
    const otro = SIN_ENCALAR.find(([d, h, l]) => l === cerca.lado && cerca.s >= d && cerca.s < h);
    t.caja(otro?.[3] ?? CAL, t.largo / 2, -0.5, 0.05, t.largo, altura + 0.5, 0.05);
    t.banda(otro ? PIEDRA : ZOCALO, otro ? 0.55 : 0.95, 0.08);
    vestidas.push([a, b]);
    apuntar(t, cerca.lado);
  });

  // Tapias de los corrales, a trozos de dos metros.
  for (const [desde, hasta, lado, color] of TAPIAS) for (let s = desde; s < hasta - 0.5; s += 2) {
    const fin = Math.min(hasta, s + 2), punto = (m: number): P => {
      const e = en(m), k = lado === "N" ? 1 : -1;
      return [e.x + e.uz * RETIRO * k, e.z - e.ux * RETIRO * k];
    };
    const a = punto(s), b = punto(fin), m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], eje0 = en((s + fin) / 2);
    const enCruce = otrasCalles.some((c) => c.slice(1).some((q, i) => {
      const p = c[i], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((m[0] - p[0]) * dx + (m[1] - p[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(m[0] - p[0] - dx * t, m[1] - p[1] - dz * t) < 3;
    }));
    if (enCruce || ocupado(m) || frentes.some((f) => f.lado === lado && (s + fin) / 2 > f.desde && (s + fin) / 2 < f.hasta)) continue;
    const l = Math.hypot(eje0.x - m[0], eje0.z - m[1]) || 1, t = tramo(a, b, (eje0.x - m[0]) / l, (eje0.z - m[1]) / l);
    t.caja(color, t.largo / 2, -0.5, 0, t.largo + 0.05, ALTO_TAPIA + 0.5, 0.3);
    t.banda(PIEDRA, color === CAL ? 0 : 0.8, 0.18);
    t.caja(color === BARRO ? TEJA : BLOQUE, t.largo / 2, ALTO_TAPIA, 0, t.largo + 0.05, 0.12, 0.42);
    paredes.push([a[0], a[1], b[0], b[1]]);
    apuntar(t, lado);
  }

  // Portones, sobre la fachada o la tapia que haya a esa altura.
  let puestos = 0;
  for (const [s, lado, ancho, color] of PORTONES) {
    const cerca = frentes.filter((f) => f.lado === lado && s > f.desde - 2.5 && s < f.hasta + 2.5 && f.t.largo > 1.8)
      .sort((a, b) => Math.max(0, a.desde - s, s - a.hasta) - Math.max(0, b.desde - s, s - b.hasta))[0];
    if (!cerca) continue;
    const { t } = cerca, e = en(s), w = Math.min(ancho, t.largo - 0.2);
    const u0 = ((e.x - t.p[0]) * (t.q[0] - t.p[0]) + (e.z - t.p[1]) * (t.q[1] - t.p[1])) / t.largo;
    const u = Math.min(t.largo - w / 2 - 0.1, Math.max(w / 2 + 0.1, u0)), y = t.piso(u), alto = 2.45;
    t.caja(ZOCALO, u, y - 0.1, 0.14, w + 0.16, alto + 0.22, 0.04); // cerco
    t.caja(color, u, y, 0.18, w, alto, 0.04);
    for (let x = -w / 2 + 0.18; x < w / 2 - 0.1; x += 0.2) t.caja(color, u + x, y + 0.05, 0.21, 0.07, alto - 0.1, 0.02); // chapa acanalada
    t.caja("#1d2a22", u, y, 0.225, 0.02, alto, 0.01); // junta de las hojas
    for (const x of [0.12, 0.87]) t.caja("#1d2a22", u + x * Math.min(1, w / 2.4), y + 0.12, 0.225, 0.015, 1.85, 0.01); // postigo
    t.caja("#1d2a22", u + 0.5 * Math.min(1, w / 2.4), y + 1.97, 0.225, 0.77 * Math.min(1, w / 2.4), 0.015, 0.01);
    if (ancho >= 3) t.caja(color, u, y + alto + 0.08, 0.22, w + 0.9, 0.09, 0.1); // guía de corredera
    puestos++;
  }
  for (const [color, gs] of lotes) grupo.add(new THREE.Mesh(mergeGeometries(gs), material(color)));
  return { grupo, paredes, vestidas, puestos, pedidos: PORTONES.length, ficha: "Callejón del Pilar: cocheras APROXIMADAS (tramos según Street View; posiciones y medidas a ojo)" };
}
