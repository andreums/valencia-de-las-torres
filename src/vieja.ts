/** La Vieja Escuela (Av. José Campillo, 43). APROXIMADO: marquesina según PNOA y aspecto según Street View (sept. 2025),
 *  dibujado a mano y a ojo; sin imágenes ni medidas de Google. No se pone la marca de cerveza del toldo real. */
import * as THREE from "three";
import type { Arbol } from "./arboles";
import { rotulo } from "./barsol";
import { marco } from "./hitos";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;

export const arbolesDeLaVieja = (): Arbol[] =>
  ([[-3807, 4586, 7], [-3794.5, 4571, 6.5]] as const)
    .map(([x, z, altura], i) => ({ id: `vista/vieja-${i + 1}`, x, z, altura, copa: altura * 0.75, fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [] }));

export function crearViejaEscuela(suelo: (x: number, z: number) => number, material: Material) {
  const F = marco([-3795.8, 4584.9], [-3805.2, 4593.5], suelo, material), L = F.largo, fondo = 6, alto = 2.7;
  const blanco = "#f2f1ec", negro = "#1b1d20";
  F.caja("#a9a59d", L / 2, -0.5, -fondo / 2 + 0.5, L + 1, 0.55, fondo + 1);
  F.caja("#8f9498", L / 2, alto + 0.45, -fondo / 2, L, 0.1, fondo);
  for (let k = 0; k <= 3; k++)
    for (const z of [-0.1, -fondo / 2]) F.caja(blanco, 0.15 + (k * (L - 0.3)) / 3, 0, z, 0.14, alto, 0.14);
  F.caja(negro, L / 2, alto - 0.1, 0.02, L, 0.65, 0.08);
  F.caja(negro, 0, alto - 0.1, -fondo / 2, 0.08, 0.65, fondo);
  F.caja(negro, L, alto - 0.1, -fondo / 2, 0.08, 0.65, fondo);
  const faja = rotulo(512, 64, [["LA VIEJA ESCUELA", 34, 46]], negro);
  for (const u of [L * 0.27, L * 0.73]) F.cartel(faja, 4, 0.5, u, alto + 0.22, 0.07);
  // Paño blanco del fondo con el portón, la ventana enrejada y el rótulo grande encima.
  F.caja(blanco, L / 2, -0.4, -fondo - 0.1, L, 6.2, 0.25);
  F.caja("#8d9094", L / 2, 0, -fondo + 0.04, L, 0.8, 0.02);
  F.caja("#4a2f22", L * 0.3, 0.05, -fondo + 0.07, 1.2, 2.2, 0.04);
  F.caja("#2c3338", L * 0.62, 1, -fondo + 0.07, 1.3, 1.1, 0.04);
  for (let k = -2; k <= 2; k++) F.caja("#15171a", L * 0.62 + k * 0.26, 1, -fondo + 0.11, 0.04, 1.1, 0.02);
  F.cartel(rotulo(512, 300, [["LVE", 160, 190], ["LA VIEJA ESCUELA", 250, 42]], "#f2f1ec", "#14161a"), 3.6, 2.1, L / 2, 4.55, -fondo + 0.06);
  // Sillas rojas apiladas.
  for (const u of [1.1, 1.9, 2.7])
    for (let k = 0; k < 5; k++) {
      F.caja("#c22a26", u, 0.42 + k * 0.16, -0.9, 0.5, 0.05, 0.5);
      F.caja("#c22a26", u, 0.45 + k * 0.16, -1.14, 0.5, 0.45, 0.04);
    }
  for (const u of [1.1, 1.9, 2.7])
    for (const du of [-0.2, 0.2]) F.caja("#b9bdc2", u + du, 0, -0.9, 0.04, 0.42, 0.4);
  // Bidones negros con el rótulo. El terreno sube hacia la esquina: se apoyan donde toca.
  F.grupo.updateMatrixWorld();
  const piso = (u: number, z: number) => {
    const p = F.grupo.localToWorld(new THREE.Vector3(u, 0, z));
    return suelo(p.x, p.z) - F.grupo.position.y;
  };
  const marca = rotulo(128, 128, [["LVE", 84, 56]], negro);
  for (const [u, z] of [[L - 2.4, 1.1], [L - 1.6, 1.25], [L - 0.8, 1.15], [L, 1.3]]) {
    F.poner(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 18), F.m(negro), u, piso(u, z) + 0.48, z);
    F.cartel(marca, 0.4, 0.4, u, piso(u, z) + 0.55, z + 0.345);
  }
  // Señales junto a la esquina: parada de autobús y «centro urbano».
  F.caja("#8a9096", L + 2.2, -0.3, 1.2, 0.08, 4.6, 0.08);
  F.caja("#2e8b57", L + 2.2, 2.4, 1.2, 0.9, 2, 0.06);
  F.caja("#8a9096", L + 0.9, -0.3, 2.4, 0.07, 1.9, 0.07);
  F.cartel(rotulo(512, 96, [["centro urbano", 66, 60]], "#f4f4f2", "#1c1e22"), 1.5, 0.28, L + 0.9, 1.6, 2.45);
  F.grupo.traverse((o) => (o.userData.hito = "vieja"));
  return { grupo: F.grupo, ficha: "La Vieja Escuela · Modelo APROXIMADO (marquesina según PNOA; aspecto según Street View, a ojo)" };
}
