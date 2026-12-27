/** Hostal Campo Abierto. APROXIMADO: planta del Catastro (1545901QC6514N) y aspecto de la foto de su ficha de Google,
 *  dibujado a mano y a ojo; sin imágenes ni medidas de Google. */
import * as THREE from "three";
import type { Arbol } from "./arboles";
import { marco } from "./hitos";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
export const HOSTAL = "1545901QC6514N";

/** Mampostería de piedra de varios tonos; 512 px = 3 m. */
export function texturaPiedra() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#cfc3ae"; g.fillRect(0, 0, 512, 512); // mortero
  const tonos = ["#8f8678", "#a89c88", "#b7a58a", "#7d766c", "#9d8a73", "#c0ae90", "#8a7b69"];
  let s = 1545;
  const azar = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let fila = 0; fila < 13; fila++)
    for (let x = -30 + (fila % 3) * 17; x < 512; ) {
      const w = 30 + azar() * 46, y = fila * 40 + azar() * 6;
      g.fillStyle = tonos[Math.floor(azar() * tonos.length)];
      g.beginPath();
      g.moveTo(x + 4 + azar() * 8, y + 2); g.lineTo(x + w - 3 - azar() * 8, y + 3 + azar() * 6);
      g.lineTo(x + w - 2, y + 24 + azar() * 10); g.lineTo(x + w - 10 - azar() * 10, y + 37);
      g.lineTo(x + 6, y + 34 + azar() * 4); g.lineTo(x + 1, y + 14 + azar() * 8);
      g.fill();
      x += w + 2;
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Frente oeste, de norte a sur.
const A: [number, number] = [-3768.7, 4835.5], B: [number, number] = [-3767.2, 4851.25];

export const arbolesDelHostal = (): Arbol[] =>
  ([[-3785, 4830, 7], [-3790, 4836, 6], [-3782, 4860, 6.5], [-3789, 4856, 7], [-3794, 4842, 6], [-3776, 4866, 5.5], [-3795, 4850, 6.5]] as const)
    .map(([x, z, altura], i) => ({ id: `vista/hostal-${i + 1}`, x, z, altura, copa: altura * 0.75, fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [] }));

export function crearHostal(suelo: (x: number, z: number) => number, material: Material) {
  const F = marco(A, B, suelo, material), L = F.largo;
  const piedra = material("#ffffff", { map: texturaPiedra() }), ladrillo = "#ad5f42", oscuro = "#2c3338", madera = "#6e3f26";
  const bloque = (u: number, abajo: number, z: number, w: number, h: number, d: number) => {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute("uv"), n = g.getAttribute("normal");
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * (Math.abs(n.getX(k)) > 0.5 ? d : w)) / 3, (uv.getY(k) * (Math.abs(n.getY(k)) > 0.5 ? d : h)) / 3);
    F.poner(g, piedra, u, abajo + h / 2, z);
  };
  /** Hueco con arco de medio punto y rosca de ladrillo, sobre el plano z. */
  const arco = (u: number, abajo: number, z: number, ancho: number, alto: number, fondo: string, grueso = 0.28) => {
    const forma = (a: number, h: number, base: number) => {
      const s = new THREE.Shape(), r = a / 2;
      s.moveTo(-r, base); s.lineTo(r, base); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, base);
      return s;
    };
    F.poner(new THREE.ShapeGeometry(forma(ancho, alto, 0), 16), F.m(fondo), u, abajo, z + 0.04);
    const rosca = forma(ancho + grueso * 2, alto + grueso, 0);
    rosca.holes.push(forma(ancho, alto, 0.02) as unknown as THREE.Path);
    F.poner(new THREE.ExtrudeGeometry(rosca, { depth: 0.14, bevelEnabled: false, curveSegments: 16 }), F.m(ladrillo), u, abajo, z);
  };

  // Torre, adelantada en el extremo norte.
  const torre = 4.6, alto = 10.4, z = 0.7;
  bloque(torre / 2, -0.6, z - 2.2, torre, alto + 0.6, 4.4);
  for (const u of [0.12, torre - 0.12]) F.caja(ladrillo, u, -0.6, z + 0.03, 0.26, alto + 0.6, 0.08);
  for (const y of [3.5, 6.6, 7.4, alto - 0.2]) F.caja(ladrillo, torre / 2, y, z - 2.2, torre + 0.12, 0.16, 4.52);
  for (const y of [4.1, 7.55]) for (const du of [-0.42, 0.42]) arco(torre / 2 + du, y, z + 0.02, 0.55, y > 6 ? 1.1 : 1.4, oscuro, 0.16);
  // Rótulo en letra inglesa y la H de alojamiento.
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#15161a"; g.textAlign = "center"; g.font = "italic 700 112px 'Snell Roundhand', 'Brush Script MT', cursive";
  g.fillText("Campo", 236, 108); g.fillText("Abierto", 276, 214);
  const mapa = new THREE.CanvasTexture(c);
  mapa.colorSpace = THREE.SRGBColorSpace;
  F.poner(new THREE.PlaneGeometry(2.9, 1.45), material("#ffffff", { map: mapa, transparent: true }), torre / 2, 9.65, z + 0.2);
  const verde = "#1fa34a";
  for (const du of [-0.55, 0.55]) F.caja(verde, torre / 2 + du, alto + 0.5, z - 1, 0.35, 2, 0.15);
  F.caja(verde, torre / 2, alto + 1.35, z - 1, 1.1, 0.35, 0.15);
  for (const du of [-0.7, 0.7]) F.caja("#55595e", torre / 2 + du, alto, z - 1.1, 0.07, 2.4, 0.07);

  // Cuerpo principal: paño de piedra, imposta de ladrillo con tejaroz, arcos abajo y tres ventanas arriba.
  const resto = L - torre;
  bloque(torre + resto / 2, -0.6, -0.1, resto, 7, 0.4);
  F.caja(ladrillo, torre + resto / 2, 3.25, 0.16, resto, 0.22, 0.14);
  const tejaroz = F.caja("#a9543a", torre + resto / 2, 3.5, 0.45, resto, 0.1, 0.75);
  tejaroz.rotation.x = 0.35;
  F.caja(ladrillo, torre + resto / 2, 6.25, 0.16, resto, 0.25, 0.18);
  for (const f of [0.2, 0.47, 0.78]) {
    const u = torre + f * resto;
    F.caja(ladrillo, u, 4.15, 0.14, 1.25, 1.65, 0.08);
    F.caja(oscuro, u, 4.3, 0.19, 0.9, 1.35, 0.04);
    F.caja("#8a5a3c", u, 4.3, 0.22, 0.05, 1.35, 0.02);
  }
  arco(torre + 0.16 * resto, 0, 0.12, 1.6, 2.8, "#3b2a1f");
  arco(torre + 0.5 * resto, 0.7, 0.12, 1.5, 2.1, oscuro);
  arco(torre + 0.83 * resto, 0, 0.12, 1.9, 2.85, madera);
  for (const f of [0.34, 0.67]) F.caja("#22252a", torre + f * resto, 2.4, 0.2, 0.22, 0.34, 0.2); // faroles

  // Terraza: solera, mesas, sillas, macetones y dos palmeras.
  F.caja("#bfb4a2", L / 2, -0.55, 2.6, L + 1, 0.6, 4.6);
  for (const f of [0.5, 0.7, 0.92]) {
    const u = f * L;
    F.poner(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 18), F.m("#c3c8cd"), u, 0.8, 2.8);
    F.caja("#8d939a", u, 0.05, 2.8, 0.07, 0.75, 0.07);
    for (const du of [-0.68, 0.68]) {
      F.caja("#b6bcc2", u + du, 0.48, 2.8, 0.44, 0.05, 0.44);
      F.caja("#b6bcc2", u + du * 1.3, 0.5, 2.8, 0.05, 0.42, 0.44);
      F.caja("#9aa0a6", u + du, 0.05, 2.8, 0.36, 0.43, 0.04);
    }
  }
  for (const u of [torre + 1.9, torre + 0.62 * resto]) {
    F.caja("#b5643f", u, 0.05, 1.1, 0.55, 0.55, 0.55);
    for (let k = 0; k < 9; k++) F.poner(new THREE.IcosahedronGeometry(0.28, 0), F.m(k % 2 ? "#4f7338" : "#628a45"), u + ((k % 3) - 1) * 0.22, 0.85 + Math.floor(k / 3) * 0.28, 1.1);
  }
  for (const [u, h] of [[L + 1.2, 5.5], [L - 2.2, 4.2]]) {
    F.poner(new THREE.CylinderGeometry(0.2, 0.3, h, 10), F.m("#7a6248"), u, h / 2, 4.4);
    for (let k = 0; k < 11; k++) {
      const hoja = new THREE.ConeGeometry(0.28, 2.4, 4).scale(1, 1, 0.12).translate(0, 1.2, 0).rotateZ(1.25 + (k % 3) * 0.25).rotateY((k / 11) * Math.PI * 2);
      F.poner(hoja, F.m(k % 2 ? "#4c7436" : "#5d8a41"), u, h, 4.4);
    }
  }
  F.grupo.traverse((o) => (o.userData.hito = "hostal"));
  return { grupo: F.grupo, ficha: "Hostal Campo Abierto · Modelo APROXIMADO (planta del Catastro 1545901QC6514N; aspecto según foto de Google, a ojo)" };
}
