/** Entorno del Pilar de la plaza: empedrado, farola de tres brazos, poyo de piedra y la nave del portón verde.
 *  APROXIMADO, dibujado a mano mirando Street View (septiembre 2025); sin imágenes ni medidas de Google. */
import * as THREE from "three";
import { cristalFarol, forjaFarol, CRISTAL, FORJA } from "./farol.ts";
import type { Arbol } from "./arboles";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;

/** Árboles que rodean la pila, en las coordenadas (u, v) del Pilar. */
export function arbolesDelPilar(x: number, z: number, giro: number): Arbol[] {
  return ([[1.2, -7.5, 7.5, 5.5], [4, -9, 6.5, 4], [-9.5, 0.5, 5.5, 4.5]] as const).map(([u, v, altura, copa], i) => ({
    id: `vista/pilar-${i + 1}`, x: x + u * Math.cos(giro) + v * Math.sin(giro), z: z - u * Math.sin(giro) + v * Math.cos(giro),
    altura, copa, fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [],
  }));
}

export function cantos() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b4a78f"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = ["#cdc2ab", "#bfb29a", "#a99c85", "#d8cfbb"][i % 4];
    g.beginPath();
    g.ellipse((i * 97) % 256, (i * 57 + Math.floor(i / 8) * 13) % 256, 5 + (i % 4) * 2, 4 + (i % 3) * 2, i, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function crearPilar(x: number, z: number, giro: number, suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group();
  const cos = Math.cos(giro), sen = Math.sin(giro);
  const aMundo = (u: number, v: number): [number, number] => [x + u * cos + v * sen, z - u * sen + v * cos];

  // Empedrado: malla pegada al terreno.
  const suelos = new THREE.PlaneGeometry(16, 14, 32, 28).rotateX(-Math.PI / 2).translate(1.5, 0, -2.5);
  const p = suelos.getAttribute("position"), uv = suelos.getAttribute("uv");
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k), v = p.getZ(k), [px, pz] = aMundo(u, v);
    p.setXYZ(k, px, suelo(px, pz) + 0.17, pz);
    uv.setXY(k, u / 2.2, v / 2.2);
  }
  suelos.computeVertexNormals();
  grupo.add(new THREE.Mesh(suelos, material("#ffffff", { map: cantos() })));

  const poner = (g: THREE.BufferGeometry, color: string, u: number, alto: number, v: number) => {
    const [px, pz] = aMundo(u, v), o = new THREE.Mesh(g, material(color));
    o.position.set(px, suelo(px, pz) + alto, pz);
    o.rotation.y = giro;
    grupo.add(o);
  };
  // Farola de fundición con tres faroles, al oeste.
  const hierro = "#2b2d30";
  poner(new THREE.CylinderGeometry(0.06, 0.11, 3.6, 10), hierro, -5, 1.8, -1);
  poner(new THREE.BoxGeometry(1.2, 0.06, 0.06), hierro, -5, 3.45, -1);
  for (const [du, alto] of [[-0.6, 3.62], [0, 3.95], [0.6, 3.62]]) {
    poner(cristalFarol(), CRISTAL, -5 + du, alto, -1);
    poner(forjaFarol(), FORJA, -5 + du, alto, -1);
  }
  // Poyo de mampostería detrás del frontal.
  poner(new THREE.BoxGeometry(1.8, 0.55, 0.6), "#8f7a62", 4.2, 0.35, -4);

  // Nave de al lado (Catastro 1951213QC6515S): portón verde y dos ventanas sobre su fachada oeste.
  const a: [number, number] = [x + 11, z - 5.5], b: [number, number] = [x + 9.5, z + 9.9];
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]), rumbo = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  const nave = new THREE.Group();
  nave.position.set(a[0], Math.min(suelo(...a), suelo(...b)), a[1]); // u de norte a sur, z hacia la plaza
  nave.rotation.y = rumbo;
  const caja = (color: string, u: number, abajo: number, ancho: number, alto: number, fondo: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), material(color));
    o.position.set(u, abajo + alto / 2, fondo / 2 + 0.03);
    nave.add(o);
  };
  caja("#f3f2ee", largo / 2, -0.4, largo, 3.6, 0.04);
  caja("#b9b8b4", largo / 2, -0.4, largo, 1.5, 0.07);
  const porton = largo - 3; // al sur
  caja("#2f7a3a", porton, -0.1, 4.6, 2.9, 0.1); // portón
  for (let k = 0; k <= 18; k++) caja("#276630", porton - 2.3 + k * 0.256, -0.1, 0.04, 2.3, 0.12);
  caja("#276630", porton, 2.2, 4.6, 0.08, 0.13);
  for (const u of [largo - 9.2, largo - 12.4]) {
    caja("#6e3a28", u, 1, 0.9, 1.6, 0.1);
    for (let k = -2; k <= 2; k++) caja("#3b1f15", u + k * 0.18, 1, 0.03, 1.6, 0.12);
  }
  // Alero de teja, tubo verde, ventanuco y reja alta del portón (vistos en las mismas imágenes).
  caja("#c4a277", largo / 2, 3.2, largo, 0.14, 0.34);
  for (let k = 0; k < largo / 0.28; k++) caja("#b5784f", 0.14 + k * 0.28, 3.3, 0.17, 0.09, 0.4);
  caja("#2f7a3a", largo / 2 + 2, 2.95, largo - 4, 0.06, 0.16);
  caja("#8d8a84", largo - 6.4, 2, 0.42, 0.45, 0.09);
  caja("#2b2d30", largo - 6.4, 2.04, 0.34, 0.37, 0.11);
  for (let k = 0; k <= 14; k++) caja("#2f7a3a", porton - 2.3 + k * 0.328, 2.28, 0.05, 0.72, 0.13);
  caja("#2f7a3a", porton, 2.96, 4.6, 0.07, 0.14);
  grupo.add(nave);
  grupo.traverse((o) => (o.userData.pilar = true));
  return { grupo, ficha: "Plaza del Pilar · entorno APROXIMADO (Street View, a ojo): empedrado, farola, poyo y nave del portón verde" };
}
