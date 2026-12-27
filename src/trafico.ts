/** Tráfico INVENTADO de paso por la carretera: turismos, furgonetas y camiones articulados, en los dos sentidos.
 *  No representa vehículos reales. Frenan detrás de otro y si el visitante está delante en su carril. */
import type { Ocupante } from "./colisiones.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fabrica } from "./figuras.ts";
import { TIPOS, type Tipo } from "./movimiento.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
const CALZADA = 0.14, CARRIL = 1.65, OCULTO = 450;

/** Sentido 1 = en el orden del eje (hacia el suroeste); -1 = al revés. `s` se mide en el sentido de la marcha. */
const FLOTA: { sentido: 1 | -1; s: number; v: number; tipo: Tipo | "camion"; color: string }[] = [
  { sentido: 1, s: 80, v: 13, tipo: "turismo", color: "#b6bbc0" }, { sentido: 1, s: 420, v: 10.5, tipo: "camion", color: "#27508c" },
  { sentido: 1, s: 760, v: 14, tipo: "furgoneta", color: "#f1f2f0" }, { sentido: 1, s: 1100, v: 12.5, tipo: "utilitario", color: "#a8261f" },
  { sentido: -1, s: 200, v: 11, tipo: "camion", color: "#a8261f" }, { sentido: -1, s: 560, v: 13.5, tipo: "turismo", color: "#202226" },
  { sentido: -1, s: 900, v: 12, tipo: "utilitario", color: "#f1f2f0" }, { sentido: -1, s: 1230, v: 10, tipo: "camion", color: "#3f6b4a" },
  { sentido: 1, s: 250, v: 12, tipo: "utilitario", color: "#27508c" }, { sentido: 1, s: 590, v: 13, tipo: "turismo", color: "#f1f2f0" },
  { sentido: 1, s: 930, v: 10, tipo: "camion", color: "#d9a21b" }, { sentido: 1, s: 1270, v: 13.5, tipo: "turismo", color: "#5d636a" },
  { sentido: -1, s: 60, v: 12.5, tipo: "furgoneta", color: "#b6bbc0" }, { sentido: -1, s: 380, v: 13, tipo: "turismo", color: "#27508c" },
  { sentido: -1, s: 720, v: 11.5, tipo: "utilitario", color: "#5d636a" }, { sentido: -1, s: 1070, v: 14, tipo: "turismo", color: "#a8261f" },
];

export function crearTrafico(eje: P[], suelo: (x: number, z: number) => number, material: Material, modelos?: Pick<ReturnType<typeof fabrica>, "coche">) {
  const acumulado = [0];
  for (let i = 1; i < eje.length; i++) acumulado.push(acumulado[i - 1] + Math.hypot(eje[i][0] - eje[i - 1][0], eje[i][1] - eje[i - 1][1]));
  const largo = acumulado.at(-1)!;
  /** Punto del carril a `s` metros en el sentido dado. */
  const carril = (s: number, sentido: number): P => {
    const e = THREE.MathUtils.clamp(sentido > 0 ? s : largo - s, 0, largo);
    let i = 1;
    while (i < eje.length - 1 && acumulado[i] < e) i++;
    const L = acumulado[i] - acumulado[i - 1], k = (e - acumulado[i - 1]) / L, dx = ((eje[i][0] - eje[i - 1][0]) / L) * sentido, dz = ((eje[i][1] - eje[i - 1][1]) / L) * sentido;
    return [eje[i - 1][0] + (eje[i][0] - eje[i - 1][0]) * k - dz * CARRIL, eje[i - 1][1] + (eje[i][1] - eje[i - 1][1]) * k + dx * CARRIL];
  };
  const hechos = modelos ?? fabrica(material);
  const grupo = new THREE.Group(), matricula = material("#f4f4f2"), oscuro = material("#17181a"), cristal = material("#2b3a44", { metalness: 0.4, roughness: 0.25 });
  const chapa = material("#d9dadb"), piloto = material("#a3231d");

  /** Junta las cajas y ruedas de una parte del camión en una malla por material. */
  const montar = (piezas: [THREE.Material, THREE.BufferGeometry][]) => {
    const g = new THREE.Group(), lotes = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const [m, f] of piezas) (lotes.get(m) ?? lotes.set(m, []).get(m)!).push(f.toNonIndexed());
    for (const [m, f] of lotes) g.add(new THREE.Mesh(mergeGeometries(f)!, m));
    return g;
  };
  const caja = (m: THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number): [THREE.Material, THREE.BufferGeometry] => [m, new THREE.BoxGeometry(lx, ly, lz).translate(x, y, z)];
  const ruedas = (xs: number[]) => xs.flatMap((x) => [-1.05, 1.05].map((z): [THREE.Material, THREE.BufferGeometry] => [oscuro, new THREE.CylinderGeometry(0.52, 0.52, 0.36, 14).rotateX(Math.PI / 2).translate(x, 0.52, z)]));
  /** Cabeza tractora (origen en su eje trasero) y remolque (origen en sus ejes). */
  const camion = (color: string) => {
    const pintura = material(color, { roughness: 0.45 });
    const cabeza = montar([
      caja(pintura, 2.9, 2.05, 0, 2.2, 2.5, 2.45), caja(cristal, 4.02, 2.55, 0, 0.04, 1.05, 2.2), caja(cristal, 3.35, 2.55, 0, 1, 0.9, 2.47),
      caja(oscuro, 1.2, 0.95, 0, 4.6, 0.3, 1.3), caja(oscuro, 4.05, 0.85, 0, 0.12, 0.55, 2.4), caja(matricula, 4.12, 0.8, 0, 0.02, 0.14, 0.52),
      ...ruedas([0, 3.4]),
    ]);
    const remolque = montar([
      caja(chapa, 2.4, 2.45, 0, 9.6, 2.55, 2.5), caja(pintura, 2.4, 1.32, 0, 9.62, 0.2, 2.52), caja(oscuro, 2.4, 1.05, 0, 9.6, 0.24, 1.2),
      caja(piloto, -2.42, 1.05, -0.9, 0.04, 0.16, 0.34), caja(piloto, -2.42, 1.05, 0.9, 0.04, 0.16, 0.34), ...ruedas([-1.3, 0, 1.3]),
    ]);
    return { cabeza, remolque };
  };

  // Faros y pilotos emisivos, instanciados: se encienden al anochecer.
  const faro = material("#f3f0e2", { emissive: new THREE.Color("#fff1c4"), emissiveIntensity: 0 });
  const trasero = material("#8a1f1a", { emissive: new THREE.Color("#ff2a1a"), emissiveIntensity: 0 });
  const pieza = new THREE.BoxGeometry(0.06, 0.13, 0.26);
  const delanteros = new THREE.InstancedMesh(pieza, faro, FLOTA.length * 2), pilotos = new THREE.InstancedMesh(pieza, trasero, FLOTA.length * 2);
  for (const l of [delanteros, pilotos]) { l.frustumCulled = false; l.raycast = () => {}; l.visible = false; grupo.add(l); }
  const sitio = new THREE.Matrix4();
  const encender = (noche: number) => {
    delanteros.visible = pilotos.visible = noche > 0.05;
    faro.emissiveIntensity = 2 * noche;
    trasero.emissiveIntensity = 1.4 * noche;
  };

  const vehiculos = FLOTA.map((d) => {
    if (d.tipo === "camion") {
      const c = camion(d.color);
      grupo.add(c.cabeza, c.remolque);
      return { ...d, actual: d.v, camion: c, coche: null, cola: 9.5 };
    }
    const coche = hechos.coche(d.tipo, d.color, matricula);
    grupo.add(coche.grupo);
    return { ...d, actual: d.v, camion: null, coche, cola: 3 };
  });

  /** Coloca una parte con el eje trasero en `s - batalla` y el delantero en `s`. */
  const poner = (o: THREE.Object3D, s: number, sentido: number, batalla: number) => {
    const a = carril(s - batalla, sentido), b = carril(s, sentido), ya = suelo(...a), yb = suelo(...b);
    o.position.set(a[0], ya + CALZADA, a[1]);
    o.rotation.set(0, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), Math.atan2(yb - ya, batalla), "YZX");
  };
  const actualizar = (dt: number, camara: { x: number; z: number }, visitante: P | null, oculto = OCULTO, estorbos: P[] = []) => {
    for (const v of vehiculos) {
      // Hueco hasta lo que tiene delante en su carril: otro vehículo o el visitante.
      let hueco = Infinity;
      for (const o of vehiculos) if (o !== v && o.sentido === v.sentido) hueco = Math.min(hueco, ((o.s - v.s + largo) % largo) - o.cola - 2);
      if (visitante) for (let d = 0; d < Math.min(30, hueco); d += 1.5) {
        const p = carril(v.s + d, v.sentido);
        if (Math.hypot(p[0] - visitante[0], p[1] - visitante[1]) < 2) { hueco = d - 3; break; }
      }
      for (const e of estorbos) for (let d = -1; d < Math.min(30, hueco); d += 1.5) { // el coche del visitante
        const p = carril(v.s + d, v.sentido);
        if (Math.hypot(p[0] - e[0], p[1] - e[1]) < 2.4) { hueco = d - 3; break; }
      }
      const quiere = Math.min(v.v, Math.max(0, hueco - 3) * 0.7);
      v.actual += THREE.MathUtils.clamp(quiere - v.actual, -9 * dt, 2.5 * dt);
      v.s = (v.s + v.actual * dt) % largo;
      const p = carril(v.s, v.sentido), lejos = Math.hypot(p[0] - camara.x, p[1] - camara.z);
      if (v.camion) {
        v.camion.cabeza.visible = v.camion.remolque.visible = lejos < oculto;
        poner(v.camion.cabeza, v.s, v.sentido, 3.4);
        poner(v.camion.remolque, v.s - 4.4, v.sentido, 4);
      } else if (v.coche) {
        v.coche.grupo.visible = lejos < oculto;
        v.coche.detallar(lejos < 90);
        poner(v.coche.grupo, v.s, v.sentido, TIPOS[v.tipo as Tipo].batalla);
        for (const r of v.coche.ruedas) r.giro.rotation.z -= (v.actual * dt) / TIPOS[v.tipo as Tipo].rueda;
      }
    }
    if (!delanteros.visible) return;
    vehiculos.forEach((v, i) => {
      const morro = v.camion ? v.camion.cabeza : v.coche!.grupo, cola = v.camion ? v.camion.remolque : v.coche!.grupo;
      const t = v.camion ? null : TIPOS[v.tipo as Tipo], vuelo = t ? (t.largo - t.batalla) / 2 : 0;
      const xm = t ? t.batalla + vuelo : 4.14, xc = t ? -vuelo : -2.45, ancho = t ? t.ancho * 0.33 : 0.9, alto = t ? 0.68 : 1.05;
      morro.updateMatrix(); cola.updateMatrix();
      [-ancho, ancho].forEach((z, k) => {
        delanteros.setMatrixAt(i * 2 + k, sitio.makeTranslation(xm, alto, z).premultiply(morro.matrix));
        pilotos.setMatrixAt(i * 2 + k, sitio.makeTranslation(xc, alto + 0.05, z).premultiply(cola.matrix));
        if (!morro.visible) { delanteros.setMatrixAt(i * 2 + k, sitio.makeScale(0, 0, 0)); pilotos.setMatrixAt(i * 2 + k, sitio.makeScale(0, 0, 0)); }
      });
    });
    delanteros.instanceMatrix.needsUpdate = pilotos.instanceMatrix.needsUpdate = true;
  };
  actualizar(0, { x: eje[0][0], z: eje[0][1] }, null);
  grupo.traverse((o) => (o.userData.hito = "trafico"));
  const solidos = (): Ocupante[] => vehiculos.flatMap<Ocupante>((v) => v.camion
    ? [{ o: v.camion.cabeza, tipo: "cabeza" as const }, { o: v.camion.remolque, tipo: "remolque" as const }]
    : [{ o: v.coche!.grupo, tipo: v.tipo as Tipo }]);
  return { grupo, actualizar, encender, vehiculos, solidos, ficha: "Tráfico inventado: coches y camiones no representan a ninguno real" };
}
