/** Autoservicio Garay, calle Iglesia 4: dibujado a ojo mirando Street View (septiembre de 2025). Sin imágenes ni medidas de Google. */
import * as THREE from "three";
import { marco } from "./hitos";
import { rotulo } from "./barsol";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
type Volumen = { edificio: string; niveles: P[][][][]; alturas: number[] };
export const GARAY = "1750507QC6515S";

export function crearGaray(volumenes: Volumen[], suelo: (x: number, z: number) => number, material: Material) {
  const v = volumenes.find((c) => c.edificio === GARAY);
  if (!v) return null;
  // Fachada a la calle Iglesia, de este a oeste (la z del marco mira al norte, hacia la calle).
  const F = marco([-3535.39, 4403.65], [-3543.41, 4404.19], suelo, material), L = F.largo;
  const techo = Math.max(...v.niveles[0].flat(2).map((p) => suelo(...p))) + v.alturas[0] - F.grupo.position.y;
  F.caja("#f6f4ee", L / 2, -0.4, 0.06, L, techo + 0.4, 0.08);
  F.caja("#d6d2c8", L / 2, techo - 0.12, 0.14, L, 0.14, 0.1);
  const vidrio = "#3a4a52", carpinteria = "#e9e7e1";
  const hueco = (u: number, abajo: number, w: number, h: number, hojas: number) => {
    F.caja(carpinteria, u, abajo - 0.07, 0.13, w + 0.14, h + 0.14, 0.06);
    F.caja(vidrio, u, abajo, 0.17, w, h, 0.02);
    for (let k = 1; k < hojas; k++) F.caja(carpinteria, u - w / 2 + (k * w) / hojas, abajo, 0.19, 0.05, h, 0.02);
    F.caja("#cfcac0", u, abajo - 0.13, 0.19, w + 0.3, 0.07, 0.16);
  };
  const y = F.piso(4.4);
  hueco(2, y + 0.85, 2.5, 1.35, 2); // escaparate
  hueco(6.3, y + 1.1, 1.15, 1.1, 2);
  // Puerta con cortina de tiras.
  F.caja(carpinteria, 4.4, y, 0.13, 1.66, 2.6, 0.06);
  F.caja("#2a2622", 4.4, y, 0.17, 1.46, 2.48, 0.02);
  for (let k = 0; k < 24; k++) F.caja(["#8d8477", "#b7ad9c", "#6f685e"][k % 3], 4.4 - 0.7 + (k * 1.4) / 23, y + 0.04, 0.2, 0.042, 2.4, 0.015);
  F.caja("#b9b4aa", 4.4, y - 0.2, 0.3, 1.9, 0.22, 0.4); // escalón
  // Rótulo.
  F.caja("#f2f2f4", 4.1, y + 2.85, 0.14, 3.75, 0.72, 0.06);
  F.cartel(rotulo(768, 140, [["Autoservicio GARAY", 74, 74]], "#eef0f6", "#1d2a6b"), 3.6, 0.62, 4.1, y + 3.21, 0.18);
  // Planta alta: dos ventanas con persiana y el aparato de aire.
  for (const u of [2.1, 5.9]) {
    const alto = Math.min(1.2, techo - y - 4.1);
    hueco(u, y + 3.9, 1.05, alto, 2);
    F.caja("#dedbd3", u, y + 3.9 + alto * 0.3, 0.21, 1.03, alto * 0.7, 0.02);
  }
  F.caja("#d9d8d3", 3.5, y + 3.75, 0.28, 0.85, 0.6, 0.34);
  F.caja("#9a9a96", 3.5, y + 3.83, 0.46, 0.5, 0.44, 0.02);
  F.caja("#d8d6d0", 0.7, y + 1, 0.14, 0.5, 0.36, 0.05); // cuadro de luz
  F.grupo.traverse((o) => (o.userData.hito = "garay"));
  return { grupo: F.grupo, ficha: "Autoservicio Garay, calle Iglesia 4 · Fachada APROXIMADA, a ojo" };
}
