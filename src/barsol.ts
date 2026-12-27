/** Restaurante – Bar Sol (EX-103, 8). Modelo APROXIMADO, dibujado a mano mirando Street View (marzo 2026) y la foto
 *  de la ficha (2025). No usa imágenes de Google como textura ni toma medidas de ellas: el frente sale del Catastro
 *  (ref. 1753303QC6515S) y el resto está estimado a ojo. */
import * as THREE from "three";

export const BAR_SOL = { edificio: "1753303QC6515S", a: [-3491.5, 4100.8], b: [-3483.4, 4094.6] };

export function rotulo(ancho: number, alto: number, lineas: [string, number, number][], fondo = "#17181a", tinta?: string) {
  const c = document.createElement("canvas");
  c.width = ancho; c.height = alto;
  const g = c.getContext("2d")!;
  g.fillStyle = fondo; g.fillRect(0, 0, ancho, alto);
  g.fillStyle = tinta ?? "#f2f2ee"; g.textAlign = "center"; g.textBaseline = "middle";
  for (const [texto, y, cuerpo] of lineas) { g.font = `700 ${cuerpo}px Arial, sans-serif`; g.fillText(texto, ancho / 2, y, ancho - 20); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function crearBarSol(suelo: (x: number, z: number) => number, material: (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial) {
  const [ax, az] = BAR_SOL.a, [bx, bz] = BAR_SOL.b;
  const largo = Math.hypot(bx - ax, bz - az), giro = Math.atan2(-(bz - az), bx - ax);
  const y = Math.max(suelo(ax, az), suelo(bx, bz));
  const grupo = new THREE.Group(); // u a lo largo del frente, z hacia la calle
  grupo.position.set(ax, y, az);
  grupo.rotation.y = giro;
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string) => mats.get(color) ?? mats.set(color, material(color)).get(color)!;
  const poner = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, yy: number, z: number) => {
    const o = new THREE.Mesh(g, mat);
    o.position.set(x, yy, z);
    grupo.add(o);
    return o;
  };
  const caja = (color: string, u: number, abajo: number, z: number, ancho: number, alto: number, fondo: number) =>
    poner(new THREE.BoxGeometry(ancho, alto, fondo), m(color), u, abajo + alto / 2, z);
  const L = largo, medio = L / 2;

  // Frente: paño blanco, pilastras y franja grises, cornisa saliente en el centro.
  caja("#f1f0ec", medio, -0.6, 0.06, L, 7.6, 0.12);
  caja("#a9abae", medio, 3.55, 0.13, L, 0.35, 0.06);
  for (const u of [0.1, 0.27 * L, 0.73 * L, L - 0.1]) caja("#a9abae", u, 3.9, 0.14, 0.2, 2.6, 0.06);
  caja("#a9abae", medio, 6.15, 0.14, L, 0.4, 0.08);
  caja("#c4c5c4", medio, 6.55, 0.28, L * 0.5, 0.3, 0.4);
  caja("#dddcd7", medio, 7, 0.1, L, 0.12, 0.3);
  // Planta alta: ventanas con persiana bajo arco en los extremos y dos puertas con balcón en el centro.
  const persiana = (u: number, abajo: number, alto: number) => {
    caja("#c9c9c6", u, abajo - 0.1, 0.15, 1.15, alto + 0.2, 0.06);
    caja("#38302b", u, abajo, 0.19, 0.95, alto, 0.04);
    for (let k = 1; k < alto / 0.155; k++) caja("#241f1c", u, abajo + k * 0.155, 0.22, 0.95, 0.02, 0.02);
  };
  for (const u of [0.15 * L, 0.85 * L]) {
    persiana(u, 4.45, 1.4);
    poner(new THREE.CircleGeometry(0.66, 20, 0, Math.PI), m("#e4e3de"), u, 5.95, 0.19);
  }
  for (const u of [0.39 * L, 0.61 * L]) {
    persiana(u, 3.95, 2);
    caja("#cfcec9", u, 3.75, 0.42, 1.75, 0.14, 0.6); // losa del balcón
    caja("#26282b", u, 4.85, 0.7, 1.7, 0.05, 0.05);
    for (let k = 0; k <= 12; k++) caja("#26282b", u - 0.84 + k * 0.14, 3.89, 0.7, 0.025, 0.98, 0.025);
  }
  // Medallón oscuro y repisa en el paño derecho.
  poner(new THREE.CircleGeometry(0.42, 24), m("#232426"), 0.93 * L, 2.75, 0.2);
  caja("#b8705a", 0.86 * L, 3.55, 0.24, 1.3, 0.1, 0.25);
  // Bajo: cristalera oscura con carpintería y puerta.
  caja("#23282c", medio, 0, 0.13, L * 0.86, 3, 0.06);
  for (let k = 0; k <= 6; k++) caja("#101214", medio + (k / 6 - 0.5) * L * 0.86, 0, 0.18, 0.07, 3, 0.05);
  caja("#101214", medio, 2.35, 0.18, L * 0.86, 0.07, 0.05);

  // Toldo negro inclinado, faldón con el nombre y tres postes blancos.
  const vuelo = 2.9, alto = 3.95, borde = 3.2, ancho = L * 0.98;
  const lona = new THREE.MeshStandardMaterial({ color: "#1b1c1f", side: THREE.DoubleSide });
  const techo = poner(new THREE.PlaneGeometry(ancho, Math.hypot(vuelo, alto - borde)), lona, medio, (alto + borde) / 2, vuelo / 2 + 0.15);
  techo.rotation.x = -Math.PI / 2 + Math.atan2(alto - borde, vuelo);
  const nombre = material("#ffffff", { map: rotulo(1600, 110, [["RESTAURANTE – BAR SOL", 58, 82]]) });
  poner(new THREE.PlaneGeometry(ancho, 0.62), nombre, medio, borde - 0.3, vuelo + 0.16);
  caja("#d9d9d6", medio, borde - 0.04, vuelo + 0.15, ancho, 0.07, 0.05);
  for (const u of [0.22 * L, 0.56 * L, L - 0.25]) caja("#e6e6e3", u, 0, vuelo, 0.11, borde - 0.6, 0.11);

  // Terraza: solera, mesas y sillas de aluminio, jardineras y contenedores.
  caja("#bcb9b2", medio, -0.5, 2, L + 1.2, 0.54, 3.8);
  const silla = (u: number, z: number, vuelta: number) => {
    const s = new THREE.Group();
    const pieza = (w: number, h: number, f: number, x: number, yy: number, zz: number) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, f), m("#aeb4ba"));
      o.position.set(x, yy, zz);
      s.add(o);
    };
    pieza(0.44, 0.04, 0.44, 0, 0.46, 0);
    pieza(0.44, 0.3, 0.04, 0, 0.74, -0.21);
    for (const x of [-0.19, 0.19]) for (const zz of [-0.19, 0.19]) pieza(0.035, 0.46, 0.035, x, 0.23, zz);
    s.position.set(u, 0.04, z);
    s.rotation.y = vuelta;
    grupo.add(s);
  };
  for (const [u, z] of [[0.3 * L, 2.1], [0.47 * L, 1.5], [0.7 * L, 2.2], [0.84 * L, 1.4]]) {
    poner(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 20), m("#c3c8cd"), u, 0.76, z);
    poner(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), m("#8d939a"), u, 0.4, z);
    silla(u - 0.62, z, Math.PI / 2);
    silla(u + 0.62, z, -Math.PI / 2);
  }
  for (const u of [0.26 * L, 0.99 * L]) {
    caja("#b9ab8e", u, 0, 3.6, 1.1, 0.42, 0.42);
    for (let k = 0; k < 14; k++)
      poner(new THREE.IcosahedronGeometry(0.17 + (k % 3) * 0.04, 0), m(k % 2 ? "#5c7a3c" : "#6f8f47"), u + ((k % 7) - 3) * 0.14, 0.55 + (k % 4) * 0.1, 3.6 + ((k % 3) - 1) * 0.1);
  }
  for (const u of [0.1 * L, 0.9 * L]) caja("#1d1e20", u, 0.04, 3, 0.8, 0.95, 0.55);
  for (let k = 0; k < 3; k++) caja(k === 2 ? "#d8b91e" : "#c02a22", L - 0.45, 0.04 + k * 0.32, 0.5, 0.5, 0.3, 0.35);

  // Pilar izquierdo de la terraza y segundo rótulo, bajo el toldo.
  caja("#d4d3ce", -0.35, -0.5, 2.9, 0.55, 4, 0.4);
  caja("#a9abae", -0.35, -0.5, 2.9, 0.58, 1.5, 0.43);
  caja("#a9abae", L + 0.55, -0.5, 2.9, 0.58, 1.5, 0.43);
  const segundo = material("#ffffff", { map: rotulo(1200, 120, [["RESTAURANTE BAR SOL", 62, 84]]) });
  poner(new THREE.PlaneGeometry(L * 0.6, 0.55), segundo, L * 0.52, 2.55, 1.9);
  caja("#101214", L * 0.52, 2.23, 1.87, L * 0.6 + 0.1, 0.66, 0.04);

  // Poste blanco a la derecha con el rótulo vertical.
  caja("#d4d3ce", L + 0.55, -0.5, 2.9, 0.55, 4.9, 0.4);
  caja("#3a3c40", L + 0.55, 4.4, 2.9, 0.1, 0.7, 0.1);
  const vertical = material("#ffffff", { map: rotulo(160, 384, [["BAR", 120, 66], ["SOL", 230, 66]]) });
  for (const cara of [0, Math.PI]) {
    const o = poner(new THREE.PlaneGeometry(0.75, 1.8), vertical, L + 0.55, 6, 2.9 + (cara ? -0.02 : 0.02));
    o.rotation.y = cara;
  }

  grupo.traverse((o) => (o.userData.barSol = true));
  const ficha = "Restaurante – Bar Sol · EX-103, 8 · Modelo APROXIMADO (Street View y foto de la ficha, a ojo) · frente según Catastro 1753303QC6515S";
  return { grupo, ficha };
}
