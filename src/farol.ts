/** Farol de forja clásico: cristal de cuatro caras (más ancho arriba), aristas, tejadillo y remate.
 *  Todo centrado en el cristal. Se entregan copias, para trasladarlas o fundirlas donde haga falta. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const CRISTAL = "#efe6c8", FORJA = "#1d1f21";
const ARRIBA = 0.17, ABAJO = 0.1, ALTO = 0.36; // radios a las esquinas y altura del cristal

export const cristalFarol = () => new THREE.CylinderGeometry(ARRIBA, ABAJO, ALTO, 4, 1, true).rotateY(Math.PI / 4);

/** Armazón. Con `brazo`, cuelga de una pared situada a esa distancia en -z. */
export function forjaFarol(brazo = 0) {
  const piezas: THREE.BufferGeometry[] = [];
  const largo = Math.hypot(ARRIBA - ABAJO, ALTO);
  for (let k = 0; k < 4; k++) { // aristas
    const g = new THREE.BoxGeometry(0.022, largo, 0.022).rotateZ(-Math.atan2(ARRIBA - ABAJO, ALTO)).translate((ARRIBA + ABAJO) / 2, 0, 0);
    piezas.push(g.rotateY(Math.PI / 4 + (k * Math.PI) / 2));
  }
  const aro = (r: number, y: number) => new THREE.CylinderGeometry(r, r, 0.028, 4).rotateY(Math.PI / 4).translate(0, y, 0);
  piezas.push(aro(ARRIBA + 0.015, ALTO / 2), aro(ABAJO + 0.012, -ALTO / 2));
  piezas.push(new THREE.ConeGeometry(0.25, 0.15, 4).rotateY(Math.PI / 4).translate(0, ALTO / 2 + 0.085, 0));
  piezas.push(new THREE.CylinderGeometry(0.05, 0.07, 0.06, 8).translate(0, ALTO / 2 + 0.18, 0));
  piezas.push(new THREE.SphereGeometry(0.032, 8, 6).translate(0, ALTO / 2 + 0.235, 0));
  piezas.push(new THREE.ConeGeometry(0.075, 0.1, 4).rotateY(Math.PI / 4).rotateX(Math.PI).translate(0, -ALTO / 2 - 0.06, 0));
  if (brazo) {
    const y = ALTO / 2 + 0.34;
    piezas.push(new THREE.BoxGeometry(0.035, 0.035, brazo).translate(0, y, -brazo / 2));
    piezas.push(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6).translate(0, y - 0.05, 0));
    piezas.push(new THREE.BoxGeometry(0.07, 0.46, 0.02).translate(0, y - 0.18, -brazo + 0.01)); // pletina
    // Voluta: un cuarto de círculo entre la pletina y el brazo, con su rizo.
    const r = brazo * 0.72;
    piezas.push(new THREE.TorusGeometry(r, 0.013, 6, 16, Math.PI / 2).rotateY(-Math.PI / 2).translate(0, y - r, -brazo + 0.02).rotateX(0));
    piezas.push(new THREE.TorusGeometry(0.06, 0.011, 6, 14, Math.PI * 1.6).rotateY(Math.PI / 2).translate(0, y - 0.07, -brazo * 0.55));
  }
  return mergeGeometries(piezas)!;
}
