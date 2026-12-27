/** Plantas altas del resto del pueblo en relieve: balcones y ventanas en las fachadas que dan a la calle. Posiciones INVENTADAS. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { balcon, type Caja } from "./balcon.ts";

type Material = (color: string) => THREE.Material;
type P = number[];
export interface Pared { a: P; b: P; techo: number; nx: number; nz: number; n: number }

const CELDA = 90; // una malla por celda y color: la cámara descarta las que no ve

export function crearBalcones(paredes: Pared[], suelo: (x: number, z: number) => number, material: Material) {
  const celdas = new Map<string, Map<string, THREE.BufferGeometry[]>>(), mats = new Map<string, THREE.Material>();
  let balcones = 0, ventanas = 0;
  for (const { a: p, b: q, techo, nx, nz, n } of paredes) {
    const largo = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // a→b de forma que la z local mire hacia fuera.
    const [a, b] = -(q[1] - p[1]) * nx + (q[0] - p[0]) * nz > 0 ? [p, q] : [q, p];
    const base = Math.min(suelo(a[0], a[1]), suelo(b[0], b[1]));
    const marco = new THREE.Matrix4().makeRotationY(Math.atan2(-(b[1] - a[1]), b[0] - a[0])).setPosition(a[0], base, a[1]);
    const clave = `${Math.floor(a[0] / CELDA)},${Math.floor(a[1] / CELDA)}`;
    const piezas = celdas.get(clave) ?? celdas.set(clave, new Map()).get(clave)!;
    const caja: Caja = (color, u, abajo, z, w, h, d) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(u, abajo + h / 2, z).applyMatrix4(marco);
      if (!piezas.has(color)) piezas.set(color, []);
      piezas.get(color)!.push(g);
    };
    const huecos = Math.max(1, Math.round(largo / 4));
    for (let k = 0; k < huecos; k++) {
      const u = ((k + 0.5) * largo) / huecos;
      const y = suelo(a[0] + ((b[0] - a[0]) * u) / largo, a[1] + ((b[1] - a[1]) * u) / largo);
      const disponible = techo - y;
      if (disponible < 4.6) continue;
      const f = Math.min(3.1, disponible - 2.1), alto = y - base + f;
      if ((n + k) % 2 === 0) { // un balcón sí y otro no
        balcon(caja, u, alto, Math.min(1.6, largo / huecos - 0.3), Math.min(1.9, disponible - f - 0.15), "#5a3424", "#f1eee6", true);
        balcones++;
      } else {
        const h = Math.min(1.1, disponible - f - 0.75);
        caja("#f1eee6", u, alto + 0.36, 0.06, 1.05, h + 0.18, 0.1);
        caja("#27323c", u, alto + 0.45, 0.12, 0.85, h, 0.02); // este tono se enciende de noche
        caja("#cfcac0", u, alto + 0.31, 0.14, 1.15, 0.07, 0.18);
        caja("#23262a", u, alto + 0.45, 0.15, 0.03, h, 0.02);
        ventanas++;
      }
    }
  }
  const grupo = new THREE.Group();
  for (const piezas of celdas.values()) {
    const celda = new THREE.Group();
    for (const [color, gs] of piezas) celda.add(new THREE.Mesh(mergeGeometries(gs), mats.get(color) ?? mats.set(color, material(color)).get(color)!));
    celda.userData.centro = new THREE.Box3().setFromObject(celda).getCenter(new THREE.Vector3());
    grupo.add(celda);
  }
  /** De lejos no se distinguen: se ocultan para ahorrar. */
  const acercar = (x: number, z: number) => { for (const c of grupo.children) c.visible = Math.hypot(c.userData.centro.x - x, c.userData.centro.z - z) < 260; };
  return { grupo, acercar, balcones, ventanas };
}
