/** La obra sin terminar de 1ª del Castillo, junto a la plaza: estructura hueca de hormigón y ladrillo sobre la planta
 *  del Catastro. APROXIMADA, dibujada a ojo sobre Street View (septiembre de 2025). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { crearPaleta, UNIDAD } from "./materiales";

type P = [number, number];
type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Volumen = { edificio: string; niveles: P[][][][]; alturas: number[] };
export const OBRA = "1950820QC6515S";
/** Frente a la calle: de la esquina norte a la sur. */
const FRENTE: [P, P] = [[-3397.03, 4356.28], [-3393.24, 4365.62]];

/** La parcela tiene un cuerpo bajo y otro alto: la estructura sustituye al alto. */
export const cuerpoObra = <T extends Volumen>(volumenes: T[]) =>
  volumenes.filter((q) => q.edificio === OBRA).sort((a, b) => b.alturas[0] - a.alturas[0])[0];

const TAPIAS: [P, P, number, string, boolean][] = [
  [[-3357.51, 4459.05], [-3359.96, 4455.0], 2.4, "#b7b2a8", false],
  [[-3389.51, 4397.8], [-3394.15, 4389.53], 2.6, "#d9d3c4", true],
];

export function crearObra(volumenes: Volumen[], suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group(), v = cuerpoObra(volumenes);
  if (!v) return { grupo, ficha: "" };
  const paleta = crearPaleta(), piezas = new Map<THREE.Material, THREE.BufferGeometry[]>(), hechos = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (color: string, a: "ladrillo" | "hormigon" | "metal") => {
    let m = hechos.get(color);
    if (!m) { m = material(color, paleta(a)); m.userData.acabado = a; hechos.set(color, m); }
    return m;
  };
  const ladrillo = mat("#bd6a48", "ladrillo"), hormigon = mat("#aaa69d", "hormigon"), hierro = mat("#3a3c3e", "metal");
  // Lo de dentro está en sombra: más oscuro, para que los huecos se lean como huecos.
  const fondoL = mat("#1c100c", "ladrillo"), fondoH = mat("#2b2926", "hormigon");
  const poner = (m: THREE.Material, g: THREE.BufferGeometry) => (piezas.get(m) ?? piezas.set(m, []).get(m)!).push(g.index ? g.toNonIndexed() : g);
  const [a, b] = FRENTE, L = Math.hypot(b[0] - a[0], b[1] - a[1]), base = Math.min(suelo(...a), suelo(...b)), alto = v.alturas[0];
  /** Caja en el marco de una pared p→q: u a lo largo, z hacia fuera; textura a escala real. */
  const pared = (p: P, q: P) => {
    const marco = new THREE.Matrix4().makeRotationY(Math.atan2(-(q[1] - p[1]), q[0] - p[0])).setPosition(p[0], base, p[1]);
    return (m: THREE.Material, u: number, abajo: number, z: number, w: number, h: number, d: number) => {
      const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute("uv"), n = g.getAttribute("normal");
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * (Math.abs(n.getX(k)) > 0.5 ? d : w) + u) / UNIDAD, (uv.getY(k) * (Math.abs(n.getY(k)) > 0.5 ? d : h) + abajo) / UNIDAD);
      poner(m, g.translate(u, abajo + h / 2, z).applyMatrix4(marco));
    };
  };

  // --- Forjados con la forma de la parcela, medianeras de ladrillo y pilares en las esquinas ---
  const anillo = v.niveles[0][0][0];
  const forma = new THREE.Shape(anillo.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const [y, grueso] of [[0, 0.08], [2.95, 0.25], [alto - 0.25, 0.25]]) {
    const g = new THREE.ExtrudeGeometry(forma, { depth: grueso, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, base + y, 0);
    const uv = g.getAttribute("uv");
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / UNIDAD, uv.getY(k) / UNIDAD);
    poner(hormigon, g);
  }
  const enFrente = ([x, z]: P) => Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / L < 0.6;
  anillo.forEach((p, i) => {
    const q = anillo[(i + 1) % anillo.length], largo = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (largo < 0.3) return;
    pared(p, q)(enFrente(p) ? ladrillo : hormigon, 0, 0, 0, 0.3, alto, 0.3);
    if (!(enFrente(p) && enFrente(q))) pared(p, q)(fondoL, largo / 2, 0, 0, largo, alto - 0.25, 0.12);
  });
  // Pilares interiores, para que por los huecos se vea la estructura.
  const F = pared(a, b);
  for (const u of [3.9, 6.1]) for (const z of [-0.02, -3.2]) F(z < -1 ? fondoH : ladrillo, u, 0, z, 0.3, alto - 0.25, 0.3);
  for (const u of [1.4, 8.6]) F(fondoH, u, 0, -3.2, 0.3, alto - 0.25, 0.3);
  F(fondoL, L / 2, 0, -4.2, L - 0.3, alto - 0.25, 0.12); // tabique del fondo
  F(ladrillo, 0.2, 0, -0.02, 0.3, alto, 0.3);
  F(ladrillo, L - 0.2, 0, -0.02, 0.3, alto, 0.3);

  // --- Frente: paños de ladrillo entre huecos ---
  const paño = (desde: number, hasta: number, y0: number, y1: number, z = 0) => F(ladrillo, (desde + hasta) / 2, y0, z, hasta - desde, y1 - y0, 0.14);
  // Planta baja: dos paños cerrados y la entrada con reja.
  paño(0.35, 3.75, 0, 2.6);
  paño(4.05, 4.5, 0, 2.95);
  paño(5.6, 5.95, 0, 2.95);
  paño(6.25, 6.8, 0, 2.95);
  paño(6.8, 9.8, 0, 2.45, -0.06);
  for (const [u, w, y] of [[2.05, 3.4, 2.6], [5.05, 1.5, 2.5], [8.3, 3.2, 2.45]]) F(hormigon, u, y, 0.02, w, 0.18, 0.18);
  paño(0.35, 3.75, 2.78, 2.95);
  paño(6.8, 9.8, 2.63, 2.95);
  for (let u = 4.6; u <= 5.55; u += 0.16) F(hierro, u, 0, -0.1, 0.025, 2.2, 0.025);
  for (const y of [0.15, 1.1, 2.18]) F(hierro, 5.05, y, -0.1, 1.05, 0.03, 0.03);
  // Planta alta: antepecho bajo, huecos sin carpintería, dinteles y peto.
  const huecos: [number, number, number][] = [[1.8, 3.2, 3.2], [4.8, 5.6, 3.2], [7.2, 9.3, 3.2]];
  let antes = 0.35;
  for (const [d, h, y0] of huecos) {
    paño(antes, d, 3.2, 5.35);
    F(hormigon, (d + h) / 2, 5.35, 0.02, h - d + 0.45, 0.16, 0.18);
    if (y0 > 3.2) paño(d, h, 3.2, y0);
    antes = h;
  }
  paño(antes, L - 0.35, 3.2, 5.35);
  paño(0.35, L - 0.35, 5.5, alto - 0.25);
  F(hormigon, L / 2, alto - 0.3, 0.03, L, 0.3, 0.2);
  // Losas de los balcones, todavía sin barandilla, con escombro encima de una.
  F(hormigon, L / 2, 2.95, 0.02, L, 0.25, 0.2);
  for (const [u, w] of [[2.25, 3.9], [7.5, 2.4]]) F(hormigon, u, 2.97, 0.4, w, 0.18, 0.65);
  let semilla = 820;
  const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < 45; k++) {
    const g = 0.06 + azar() * 0.16;
    F(k % 3 ? hormigon : ladrillo, 0.6 + azar() * 2.6, 3.13, 0.15 + azar() * 0.45, g * 1.6, g * 0.7, g);
  }
  // Carteles de obra (sin texto: no se copia lo que pone).
  F(mat("#e9e9e4", "metal"), 9.2, 1.45, 0.12, 1.3, 0.9, 0.04);
  F(mat("#2f8a56", "metal"), 6.45, 1.55, 0.12, 0.45, 0.65, 0.04);
  F(mat("#d9a520", "metal"), 8.75, 2.08, 0.145, 0.22, 0.18, 0.01);

  // Solares de 1ª del Castillo, acera oeste: tapia de bloque y tapia vieja con portón (sin los teléfonos pintados).
  const tapia = (p: P, q: P, alto2: number, color: string, porton: boolean) => {
    const largo = Math.hypot(q[0] - p[0], q[1] - p[1]), y = Math.min(suelo(...p), suelo(...q)) - base, T = pared(p, q);
    T(mat(color, "hormigon"), largo / 2, y - 0.4, -0.1, largo, alto2 + 0.4, 0.22);
    if (porton) T(mat("#4a3a30", "metal"), largo / 2, y, 0.03, 2.3, 2.2, 0.05);
  };
  for (const t of TAPIAS) tapia(t[0], t[1], t[2], t[3], t[4]);
  for (const [m, gs] of piezas) grupo.add(new THREE.Mesh(mergeGeometries(gs), m));
  grupo.traverse((o) => (o.userData.hito = "obra"));
  return { grupo, ficha: "Obra sin terminar (1ª del Castillo) · APROXIMADA (Street View, a ojo)" };
}
