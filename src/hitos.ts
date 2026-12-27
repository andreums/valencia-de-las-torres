/** Gasolinera Repsol y silo. Modelos APROXIMADOS dibujados a mano: la planta sale de la ortofoto PNOA (IGN) y el aspecto
 *  de mirar Street View y la foto de la ficha. Sin imágenes ni medidas de Google; las alturas son a ojo. */
import * as THREE from "three";
import { rotulo } from "./barsol";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

/** Edificio del Catastro que es la marquesina de la gasolinera: no se dibuja como casa. */
export const MARQUESINA = { edificio: "1854701QC6515S", centro: [-3370, 4004] as P, radio: 8 };

/** Grupo con u a lo largo del lado a→b y z hacia su derecha mirando de a a b, apoyado en el terreno. */
export function marco(a: P, b: P, suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group(), largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
  grupo.position.set(a[0], Math.min(suelo(...a), suelo(...b)), a[1]);
  grupo.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string) => mats.get(color) ?? mats.set(color, material(color)).get(color)!;
  const poner = (g: THREE.BufferGeometry, mat: THREE.Material, u: number, y: number, z: number) => {
    const o = new THREE.Mesh(g, mat);
    o.position.set(u, y, z);
    grupo.add(o);
    return o;
  };
  const caja = (color: string, u: number, abajo: number, z: number, ancho: number, alto: number, fondo: number) =>
    poner(new THREE.BoxGeometry(ancho, alto, fondo), m(color), u, abajo + alto / 2, z);
  const cartel = (mapa: THREE.Texture, ancho: number, alto: number, u: number, y: number, z: number, vuelta = 0) =>
    (poner(new THREE.PlaneGeometry(ancho, alto), material("#ffffff", { map: mapa }), u, y, z).rotation.y = vuelta);
  /** Cota del terreno al pie del punto `u`, relativa al marco. */
  const piso = (u: number) => suelo(a[0] + ((b[0] - a[0]) * u) / largo, a[1] + ((b[1] - a[1]) * u) / largo) - grupo.position.y;
  return { piso, grupo, largo, poner, caja, cartel, m };
}

export function crearGasolinera(suelo: (x: number, z: number) => number, material: Material) {
  const F = marco([-3372.7, 4014.4], [-3360.2, 4004.8], suelo, material); // frente de la marquesina, hacia la carretera
  const L = F.largo, fondo = 12, alto = 5;
  F.caja("#c9c7c2", L / 2, -0.6, -fondo / 2, L + 3, 0.72, fondo + 4); // solera
  F.caja("#eceeef", L / 2, alto, -fondo / 2, L, 0.25, fondo);
  for (const [u, z, w, d] of [[L / 2, 0, L, 0.3], [L / 2, -fondo, L, 0.3], [0, -fondo / 2, 0.3, fondo], [L, -fondo / 2, 0.3, fondo]]) {
    F.caja("#2a2c30", u, alto, z, w, 0.95, d);
    F.caja("#c8322b", u, alto - 0.08, z, w + 0.02, 0.1, d + 0.02);
  }
  const nombre = rotulo(512, 100, [["REPSOL", 52, 84]], "#2a2c30");
  F.cartel(nombre, 3.6, 0.7, L / 2, alto + 0.48, 0.17);
  F.cartel(nombre, 3.6, 0.7, -0.17, alto + 0.48, -fondo / 2, -Math.PI / 2);
  for (const u of [L * 0.22, L * 0.78]) {
    for (const z of [-3, -9]) F.caja("#e9eaec", u, 0, z, 0.35, alto, 0.35);
    F.caja("#d8d6d0", u, 0.1, -6, 1.1, 0.18, 4.2); // isleta
    F.caja("#f2f2f0", u, 0.28, -6, 0.6, 1.45, 0.95);
    F.caja("#d9531e", u, 1.73, -6, 0.62, 0.22, 0.97);
    for (const z of [-5.51, -6.49]) F.caja("#2b3138", u, 1.1, z, 0.42, 0.45, 0.02);
  }
  // Tienda al fondo: paño blanco, cristalera y puerta.
  F.caja("#f1f0ec", L / 2, -0.2, -fondo - 1.6, L * 0.75, 3.8, 3);
  F.caja("#3a4750", L / 2 - 2, 0.1, -fondo - 0.08, 3.6, 2.5, 0.05);
  F.caja("#23292e", L / 2 + 1.6, 0.1, -fondo - 0.08, 1.2, 2.3, 0.05);
  for (let k = -1; k <= 1; k++) F.caja("#e9eaec", L / 2 - 2 + k * 1.2, 0.1, -fondo - 0.04, 0.06, 2.5, 0.04);
  F.cartel(rotulo(512, 100, [["TIENDA", 52, 70]], "#d9531e"), 3, 0.58, L / 2, 3.1, -fondo - 0.07);
  // Seto delante y monolito junto a la entrada.
  for (let k = 0; k <= 20; k++)
    F.poner(new THREE.IcosahedronGeometry(0.55, 0), F.m(k % 2 ? "#5d7440" : "#697f48"), 2 + k * 0.55, 0.35, 3.6);
  const mono = marco([-3375.6, 4022.6], [-3374, 4021.4], suelo, material);
  mono.caja("#383b40", 1, -0.3, 0, 2, 9, 0.45);
  const vertical = rotulo(160, 720, [["R", 180, 96], ["E", 280, 96], ["P", 380, 96], ["S", 480, 96], ["O", 580, 96], ["L", 680, 96]], "#383b40");
  for (const [z, vuelta] of [[0.24, 0], [-0.24, Math.PI]]) {
    mono.cartel(vertical, 1.25, 5.6, 1, 3.7, z, vuelta);
    for (const [color, y, r] of [["#e8781e", 7.55, 0.72], ["#c8322b", 7.32, 0.5]] as const)
      mono.poner(new THREE.CircleGeometry(r, 24), mono.m(color), 1, y, z * (color === "#c8322b" ? 1.04 : 1.02)).rotation.y = vuelta;
    mono.caja("#f4f4f2", 1, 7.55, z, 1.45, 0.13, 0.02);
  }
  const grupo = new THREE.Group();
  grupo.add(F.grupo, mono.grupo);
  grupo.traverse((o) => (o.userData.hito = "gasolinera"));
  return { grupo, ficha: "Estación de Servicio Repsol · Modelo APROXIMADO (planta según PNOA; aspecto según Google, a ojo)" };
}

export function crearSilo(suelo: (x: number, z: number) => number, material: Material) {
  // Lado largo oeste, de norte a sur; z local apunta al oeste (hacia la entrada).
  const F = marco([-3303.7, 4023.8], [-3289.1, 4040.5], suelo, material);
  const L = F.largo, ancho = 11, alto = 25, blanco = "#eeece4", ocre = "#cf9440";
  F.caja(blanco, L / 2, -0.5, -ancho / 2, L, alto + 0.5, ancho);
  const pilastras = 7;
  for (let k = 0; k <= pilastras; k++)
    for (const z of [0.12, -ancho - 0.12]) F.caja("#f8f6ef", (k * L) / pilastras, -0.5, z, 0.45, alto - 0.6, 0.25);
  for (let k = 0; k <= 3; k++)
    for (const u of [-0.12, L + 0.12]) F.caja("#f8f6ef", u, -0.5, -(k * ancho) / 3, 0.25, alto - 0.6, 0.45);
  F.caja(ocre, L / 2, alto - 1.1, -ancho / 2, L + 0.5, 1.1, ancho + 0.5);
  F.caja("#b98a55", L / 2, alto, -ancho / 2, L + 0.2, 0.3, ancho + 0.2);
  // Torre de elevadores en el extremo norte, algo más alta.
  F.caja(blanco, 3, alto, -ancho / 2, 6, 3.6, ancho);
  F.caja(ocre, 3, alto + 3.6, -ancho / 2, 6.5, 0.6, ancho + 0.5);
  for (const u of [0.2, 5.8]) F.caja(ocre, u, -0.5, 0.2, 0.4, alto + 4.1, 0.2);
  for (const y of [4, 12, 20, 26]) F.caja("#4d5a66", 3, y, 0.14, 0.9, 1.1, 0.04);
  for (const [u, z, h] of [[1.5, -3, 5], [4.5, -7, 3.5], [L - 2, -5, 2.5]]) {
    const base = u < 6 ? alto + 4.2 : alto + 0.3;
    F.caja("#8b9096", u, base, z, 0.08, h, 0.08);
    for (let k = 0; k < 3; k++) F.caja("#d5d7da", u, base + h - 0.4 - k * 0.5, z, 0.7, 0.3, 0.08);
  }
  // Porche de columnas blancas junto a la entrada.
  const porche = marco([-3310.5, 4025.8], [-3301.5, 4020], suelo, material);
  porche.caja("#f1efe8", porche.largo / 2, 3.6, 2.5, porche.largo, 0.4, 5);
  for (let k = 0; k <= 3; k++)
    for (const z of [0.4, 4.6]) porche.caja("#f1efe8", 0.2 + (k * (porche.largo - 0.4)) / 3, -0.4, z, 0.3, 4, 0.3);
  const grupo = new THREE.Group();
  grupo.add(F.grupo, porche.grupo);
  grupo.traverse((o) => (o.userData.hito = "silo"));
  return { grupo, ficha: "Silo de la carretera de Maguilla · Modelo APROXIMADO (planta según PNOA; altura y detalles a ojo)" };
}
