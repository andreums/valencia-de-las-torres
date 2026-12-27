/** Piscina municipal y su bar (calle de la Fuente). Planta calcada de la ortofoto PNOA (CC-BY 4.0 scne.es);
 *  muro, portada y terraza, APROXIMADOS a partir de capturas de Street View (septiembre 2025). Alturas estimadas. */
import * as THREE from "three";
import { marco } from "./hitos";
import type { Arbol } from "./arboles";

type P = [number, number];
type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;

/** Píxel de la ortofoto de trabajo (12 px/m) a coordenadas de la escena. */
const o = (px: number, py: number): P => [-3490.5 + px / 12, 4167 + py / 12];

const PLAYA = [o(378, 318), o(742, 383), o(742, 425), o(890, 455), o(865, 610), o(712, 580), o(700, 605), o(340, 530)];
const VASO = [o(415, 355), o(702, 410), o(672, 562), o(382, 503)];
const CHAPOTEO = [o(770, 470), o(842, 482), o(830, 553), o(760, 545)];
// Cierre, de la esquina del bar (oeste) por el sur, el este y el norte. La portada queda en el primer tramo.
const PORTADA: [P, P] = [[-3486.9, 4208], [-3486.6, 4210.6]];
const MURO: P[][] = [
  [[-3487.4, 4200], PORTADA[0]],
  [PORTADA[1], [-3485, 4219], [-3468.4, 4225.3]],
  [[-3443, 4225], [-3432, 4229]],
  [[-3424, 4231], o(1080, 870), o(1195, 600), o(1190, 250), o(305, 80), [-3473, 4171]],
];
const SOMBRILLAS = [[528, 178], [517, 236], [900, 290], [802, 357], [1044, 428], [1023, 512], [958, 552], [1068, 573], [929, 636], [855, 680]];

export function arbolesDeLaPiscina(): Arbol[] {
  const planta: [number, number, number, number][] = [
    ...([[640, 170, 7, 6], [730, 200, 7, 6], [790, 220, 6, 5], [682, 310, 5, 5], [1040, 290, 8, 7], [1130, 320, 8, 7],
      [300, 570, 5, 5], [805, 750, 7, 5], [790, 820, 6, 5], [1150, 780, 7, 5], [1000, 880, 6, 4]] as const)
      .map(([px, py, alto, copa]): [number, number, number, number] => [...o(px, py), alto, copa]),
    [-3490.2, 4218, 5, 3.5], [-3488.5, 4222.5, 6, 3.5], [-3478, 4226.5, 6.5, 4], // junto al arroyo
  ];
  return planta.map(([x, z, altura, copa], i) => ({
    id: `vista/piscina-${i + 1}`, x, z, altura, copa, fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [],
  }));
}

export function crearPiscina(suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group();
  const paredes: [number, number, number, number][] = [];
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string) => mats.get(color) ?? mats.set(color, material(color, { side: THREE.DoubleSide })).get(color)!;
  const malla = (g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0) => {
    const n = new THREE.Mesh(g, m(color));
    n.position.set(x, y, z);
    grupo.add(n);
    return n;
  };

  // --- Playa y vasos, a un mismo nivel ---
  const cotas = PLAYA.map((p) => suelo(...p));
  const nivel = Math.max(...cotas) + 0.25, fondo = Math.min(...cotas) - 0.2;
  const forma = (puntos: P[]) => new THREE.Shape(puntos.map(([x, z]) => new THREE.Vector2(x, -z)));
  const playa = forma(PLAYA);
  for (const vaso of [VASO, CHAPOTEO]) playa.holes.push(forma(vaso));
  malla(new THREE.ExtrudeGeometry(playa, { depth: nivel - fondo, bevelEnabled: false }).rotateX(-Math.PI / 2), "#d5d2c9", 0, fondo);
  for (const vaso of [VASO, CHAPOTEO]) malla(new THREE.ShapeGeometry(forma(vaso)).rotateX(-Math.PI / 2), "#4fb4dd", 0, nivel - 0.14);

  // --- Césped: rejilla de 2 m que sigue el terreno, dentro del cierre ---
  const cierre = [...MURO.flat()];
  const dentro = (x: number, z: number, poligono: P[]) => poligono.reduce((d, [ax, az], i) => {
    const [bx, bz] = poligono[(i + 1) % poligono.length];
    return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !d : d;
  }, false);
  const vertices: number[] = [];
  for (let x = -3488; x < -3390; x += 2)
    for (let z = 4170; z < 4240; z += 2) {
      if (!dentro(x + 1, z + 1, cierre) || dentro(x + 1, z + 1, PLAYA)) continue;
      for (const [dx, dz] of [[0, 0], [0, 2], [2, 0], [2, 0], [0, 2], [2, 2]]) vertices.push(x + dx, suelo(x + dx, z + dz) + 0.19, z + dz);
    }
  const cesped = new THREE.BufferGeometry();
  cesped.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  cesped.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((vertices.length / 3) * 2).fill(0), 2));
  cesped.computeVertexNormals();
  malla(cesped, "#6d8a48");

  // --- Muro de bloque visto (unos 2,3 m), en trozos de 2 m para seguir la pendiente ---
  for (const linea of MURO)
    for (let i = 1; i < linea.length; i++) {
      const [ax, az] = linea[i - 1], [bx, bz] = linea[i];
      const largo = Math.hypot(bx - ax, bz - az), trozos = Math.ceil(largo / 2), giro = Math.atan2(-(bz - az), bx - ax);
      for (let k = 0; k < trozos; k++) {
        const x = ax + ((bx - ax) * (k + 0.5)) / trozos, z = az + ((bz - az) * (k + 0.5)) / trozos, y = suelo(x, z);
        malla(new THREE.BoxGeometry(largo / trozos + 0.02, 2.7, 0.22), "#d9cfb6", x, y + 0.95, z).rotation.y = giro;
        for (let h = 0.3; h < 2.3; h += 0.4)
          malla(new THREE.BoxGeometry(largo / trozos + 0.02, 0.025, 0.24), "#b3a892", x, y + h, z).rotation.y = giro;
      }
      paredes.push([ax, az, bx, bz]);
    }

  // --- Portada: dos hojas verdes (abiertas, para poder entrar), cartel rojo y muretes blancos delante ---
  const portada = marco(PORTADA[0], PORTADA[1], suelo, material);
  for (const [u, vuelta] of [[0, 1], [portada.largo, -1]]) {
    const hoja = new THREE.Group();
    hoja.position.set(u, 0, 0);
    hoja.rotation.y = vuelta * 1.35;
    const tabla = new THREE.Mesh(new THREE.BoxGeometry(portada.largo / 2, 2.2, 0.06), m("#3f6b45"));
    tabla.position.set((vuelta * portada.largo) / 4, 1.2, 0);
    hoja.add(tabla);
    portada.grupo.add(hoja);
  }
  portada.caja("#b9282b", -1.2, 0.7, 0.16, 1.1, 1.6, 0.03);
  portada.caja("#f4f1ea", -1.2, 1.55, 0.18, 0.8, 0.06, 0.01);
  portada.caja("#f4f1ea", -1.2, 1.35, 0.18, 0.65, 0.05, 0.01);
  for (const [u, largo] of [[-4.5, 6], [6, 6.4]]) portada.caja("#f2f1ec", u, -0.6, 2.4, largo, 1.2, 0.25);
  grupo.add(portada.grupo);

  // --- Sombrillas de paja del césped ---
  for (const [px, py] of SOMBRILLAS) {
    const [x, z] = o(px, py), y = suelo(x, z);
    malla(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 8), "#6b4a2b", x, y + 1.1, z);
    malla(new THREE.ConeGeometry(1.15, 0.65, 14, 1, true), "#b99d62", x, y + 2.35, z);
  }

  // --- Bar: fachada oeste, terraza elevada con barandilla, sombrillas blancas y escalera ---
  for (const [a, b] of [[[-3475.3, 4172.1], [-3481.8, 4187.2]], [[-3481.8, 4187.2], [-3487.4, 4200]]] as [P, P][]) {
    const f = marco(a, b, suelo, material), L = f.largo;
    const y = Math.max(suelo(...a), suelo(...b)) - f.grupo.position.y;
    f.caja("#f1f0eb", L / 2, -0.4, 0.06, L, y + 4, 0.1);
    f.caja("#a7a9ab", L / 2, -0.4, 0.09, L, y + 1.9, 0.1);
    for (const u of [0.18 * L, 0.5 * L, 0.82 * L]) {
      f.caja("#27323c", u, y + 1.7, 0.14, 1.7, 1.1, 0.06);
      for (let k = -5; k <= 5; k++) f.caja("#222426", u + k * 0.16, y + 1.65, 0.19, 0.03, 1.2, 0.03);
    }
    if (a[1] > 4180) { // tramo sur: el de la puerta y la terraza
      f.caja("#e9e8e2", 0.34 * L, y + 0.6, 0.15, 1.6, 2.2, 0.05);
      for (const du of [-0.4, 0.4]) f.caja("#27323b", 0.34 * L + du, y + 0.75, 0.19, 0.6, 1.9, 0.03);
      const piso = y + 0.6;
      f.caja("#cbc7bd", L / 2, -0.4, 2.1, L, piso + 0.4, 4);
      for (let k = 0; k <= 4; k++) f.caja("#cbc7bd", 0.34 * L, -0.4, 4.25 + k * 0.3, 1.8, piso + 0.4 - k * 0.12, 0.3);
      const hueco = (u: number) => Math.abs(u - 0.34 * L) < 1;
      for (let u = 0; u <= L; u += 0.5) {
        if (hueco(u)) continue;
        f.caja("#1f2022", u, piso, 4.05, 0.05, 1, 0.05);
        if (u + 0.5 <= L && !hueco(u + 0.5)) for (const h of [0.55, 1]) f.caja("#1f2022", u + 0.25, piso + h, 4.05, 0.5, 0.05, 0.05);
      }
      for (const u of [0.1 * L, 0.55 * L, 0.72 * L, 0.89 * L]) {
        f.caja("#3f6b45", u, piso, 2.3, 0.08, 2.4, 0.08);
        f.poner(new THREE.ConeGeometry(1.4, 0.45, 4, 1, true).rotateY(Math.PI / 4), f.m("#f4f3ee"), u, piso + 2.55, 2.3);
        f.caja("#ecebe6", u, piso + 0.68, 2.3, 0.7, 0.04, 0.7);
        for (const lado of [-0.6, 0.6]) {
          f.caja("#ecebe6", u + lado, piso + 0.4, 2.3, 0.42, 0.05, 0.42);
          f.caja("#ecebe6", u + lado * 1.33, piso + 0.45, 2.3, 0.05, 0.45, 0.42);
          f.caja("#d8d6d0", u + lado, piso, 2.3, 0.3, 0.4, 0.3);
        }
      }
    }
    grupo.add(f.grupo);
  }

  grupo.traverse((n) => (n.userData.hito = "piscina"));
  return { grupo, paredes, ficha: "Piscina municipal y su bar · planta según PNOA · muro y terraza APROXIMADOS (Street View) · alturas estimadas" };
}
