/** Calles revisadas una a una con Street View (septiembre de 2025 salvo que se diga otra cosa). Solo datos: por cada
 *  lado, tramos de fachada caminando desde el primer punto del eje. Colores y huecos APROXIMADOS, anotados a ojo y
 *  dibujados en código; sin imágenes de Google. El estado de cada calle está en REVISION-CALLES.md. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { casa, zocalo, type Tramos } from "./castillo.ts";

/** [desde, hasta, lado, color]: muro de corral donde no hay casa. */
type Tapia = [number, number, "izq" | "der", string, number?];
const OCRE = "#c2a077", VIEJA = "#e4dccb";
const ladrillo = "#8f4f35";
/** Casas encaladas con el zócalo del color dado. */
const cal = (color: string, alto = 1.1, mas: Parameters<typeof zocalo>[2] = {}) => zocalo(color, alto, mas);
const ciego = (muro: string) => casa({ muro, ciego: true });

const LADRILLO = casa({ muro: "#e6c3a2", ladrillo: true, puerta: "#6e2624", marco: "#d9d2c4", balcon: false });
/** `eje` sustituye al de OpenStreetMap cuando el nombre tiene varios trozos sueltos. */
export const NUEVAS: { nombre: string; eje?: [number, number][]; izq: Tramos; der: Tramos; tapias?: Tapia[] }[] = [
  { nombre: "Calle Cáceres", eje: [[-3337, 4396], [-3348, 4403], [-3370, 4428]], // extremo este; el resto es la calle Centro de castillo.ts
    izq: [[999, casa({ balcon: false })]], der: [[999, casa({ balcon: false })]] },
  { nombre: "Calle Barrio Nuevo", izq: [[999, LADRILLO]], der: [[999, LADRILLO]] },
  { nombre: "Calle de La Fuente", eje: [[-3493, 4125], [-3493, 4179], [-3492, 4226], [-3495, 4250]], // junto a la plaza del Pilar, de norte a sur
    izq: [[999, casa({ muro: "#bbb7ad", porton: true, puerta: "#2f6b4a", balcon: false })]], der: [[999, casa({ balcon: false })]] },
  { nombre: "Calle Zurbarán", // de oeste a este
    izq: [[32, ciego(OCRE)], [46, casa({ muro: OCRE, porton: true, puerta: "#2a2d30", reja: false })], [999, ciego(OCRE)]],
    der: [[24, zocalo("#b3a089", 0.7, { muro: VIEJA, ciego: true })], [40, cal("#b9b2a4", 0.9, { porton: true, puerta: "#7a4a2a" })], [999, cal(ladrillo, 1.3, { puerta: "#2a2d30", marco: ladrillo })]],
    tapias: [[0, 83, "izq", OCRE], [0, 24, "der", VIEJA]] },
  { nombre: "Calle Grano de Oro", // de sur a norte (en Street View el tramo sur figura como C. los Regajillos)
    izq: [[45, ciego("#a8957c")], [100, cal("#b9b6ae", 0.7, { puerta: "#5a3424" })], [150, cal("#e0a04a", 1, { marco: "#e0a04a" })],
      [205, cal("#c9b48a", 1.3, { muro: "#eac2b8", rugoso: true })], [262, cal("#b08a6a", 1.2, { rugoso: true, puerta: "#7a3a22" })],
      [300, cal("#8fa9c9", 1.2, { porton: true, puerta: "#7a4a32" })], [375, casa({ muro: "#e8e1c4" })], [420, cal("#a98f70", 0.8, { rugoso: true })],
      [999, cal("#9a9a98", 1.2, { acabado: "granito", puerta: "#26343a" })]],
    der: [[150, ciego("#b6b1a6")], [205, cal("#bfa98a", 1.1)], [262, cal("#c08a5a", 1.3, { acabado: "azulejo" })],
      [300, casa({ muro: "#b9b2a4", porton: true, puerta: "#a04a30", reja: false })], [375, cal("#b5a083", 1.1, { raya: "#8a2f28" })],
      [420, cal("#a98f70", 0.8, { rugoso: true })], [999, cal("#a9a8a4", 1.1, { puerta: "#2f3436" })]],
    tapias: [[0, 45, "izq", "#a8957c"], [0, 150, "der", "#b6b1a6"]] },
  { nombre: "Calle de La Higuera", // de sur a norte
    izq: [[60, cal("#a89c88", 1.1, { acabado: "lajas" })], [120, cal("#8f9093", 1.1)], [999, casa({ muro: VIEJA, puerta: "#7a4a2a", porton: true })]],
    der: [[60, cal("#9a9b9d", 1.1, { acabado: "granito", raya: "#1f2f7a", porton: true, puerta: "#2a5d86" })], [130, cal("#b9543a", 1.1)],
      [999, cal("#a83a30", 1.1, { puerta: "#8a5a2c" })]] },
  { nombre: "Calle María Montalvo Gómez", // de norte a sur
    izq: [[50, cal("#9a9b9d", 1.1, { puerta: "#4a4d52" })], [999, cal("#8d9a8a", 1.2, { rugoso: true })]],
    der: [[999, cal("#9a9b9d", 1.1, { raya: "#6a2a24" })]] },
  { nombre: "Calle Loma del Castillo", // de noreste a suroeste: olivar a un lado y cocheras encaladas al otro
    izq: [[999, ciego("#f4f3ee")]],
    der: [[60, casa({ porton: true, cocheras: true, puerta: "#2f4a6a", reja: false, balcon: false })],
      [110, casa({ porton: true, puerta: "#3f3f55", reja: false, balcon: false })],
      [190, casa({ porton: true, cocheras: true, puerta: "#1f4a38", reja: false, balcon: false })],
      [999, casa({ muro: "#bbb7ad", porton: true, puerta: "#e8e6e0", reja: false, balcon: false })]],
    tapias: [[0, 293, "izq", "#b0a48c", 0.6], [190, 240, "der", "#bbb7ad"]] },
  { nombre: "Calle Carolina Coronado", // de norte a sur
    izq: [[999, cal("#9c9a92", 1.1, { puerta: "#6a3a28" })]],
    der: [[45, cal("#77772e", 1.3, { acabado: "azulejo", puerta: "#7a2f26" })], [999, cal("#b9ac96", 0.9, { puerta: "#7a5a3c" })]] },
  { nombre: "Calle de los Pozos", // de noroeste a sureste
    izq: [[90, cal("#a3322b", 1, { porton: true, puerta: "#1f4a38" })], [220, casa({ porton: true, puerta: "#2f3b36", reja: false, balcon: false })],
      [999, casa({ acabado: "gotele" })]],
    der: [[80, cal("#8f9093", 1.1, { acabado: "granito", raya: "#1f2f5a", puerta: "#3b2418" })],
      [200, casa({ porton: true, cocheras: true, puerta: "#4f8a5a", reja: false, balcon: false })], [999, ciego("#b9b2a4")]],
    tapias: [[100, 200, "izq", "#f4f3ee"], [225, 301, "der", "#b9b2a4", 1.8]] },
  { nombre: "Calle Luis Chamizo", // de oeste a este
    izq: [[999, cal("#a9a296", 1.1, { acabado: "lajas", balcon: false, puerta: "#6a3a28" })]],
    der: [[80, cal("#b7ab97", 1.1, { acabado: "lajas" })], [999, ciego("#f4f3ee")]],
    tapias: [[80, 145, "der", "#eeeae0"]] },
  { nombre: "Calle Cartuja", // de noreste a suroeste
    izq: [[40, cal("#8a7448", 1, { muro: "#e8d7a8", acabado: "azulejo" })], [999, cal("#b0a896", 0.8, {})]],
    der: [[50, cal("#9a968c", 1.1, { acabado: "lajas", porton: true, puerta: "#2f5a4a" })], [999, cal("#8f9093", 1.2, { acabado: "granito", puerta: "#5a2a20" })]] },
  { nombre: "Calle Hernán Cortés", // de norte a sur
    izq: [[999, cal("#9c9a92", 1.1, { porton: true, puerta: "#6a4428" })]],
    der: [[50, ciego("#b58a63")], [999, cal("#8f9093", 1)]], tapias: [[0, 50, "der", "#b58a63"]] },
  { nombre: "Calle Espronceda", // de oeste a este
    izq: [[100, cal("#a39a88", 1.1, { rugoso: true, puerta: "#2f6b4a" })], [999, cal("#6e8a35", 1.3, { acabado: "azulejo", raya: "#7a2f26" })]],
    der: [[90, casa({ porton: true, puerta: "#33302e", reja: false, balcon: false })], [999, cal("#8f2a28", 0.9, { puerta: "#6a2a20" })]] },
  { nombre: "Calle Sierpes", // de sur a norte
    izq: [[999, cal("#b9b8b2", 0.6, {})]],
    der: [[80, casa()], [999, cal("#8f9093", 1.1, { acabado: "granito", porton: true, puerta: "#4a2a1e" })]] },
  { nombre: "Calle Badajoz", // de oeste a este
    izq: [[999, casa({ puerta: "#2f7a45" })]], der: [[999, ciego("#eeeae0")]], tapias: [[0, 80, "der", "#e8e4da", 2]] },
  { nombre: "Calle Francisco Pizarro", // de sur a norte: paseo arbolado a un lado y cerca blanca al otro
    izq: [[999, casa()]], der: [[999, ciego("#eceae2")]], tapias: [[0, 82, "der", "#eceae2", 2]] },
  { nombre: "Calle Luis Zapata", // de sur a norte
    izq: [[999, cal("#b39a72", 1.3, { acabado: "azulejo", raya: "#5a3a2c", porton: true, puerta: "#6a3a22" })]],
    der: [[999, cal("#9a9b9d", 1, { puerta: "#4a3a30" })]] },
  { nombre: "Calle Colón", // de oeste a este, hasta la iglesia
    izq: [[999, cal("#8f9093", 0.9, { muro: "#e0c896", puerta: "#6a4428" })]], der: [[999, cal("#a9aaa8", 1)]] },
  { nombre: "Calle Cervantes", // de oeste a este
    izq: [[999, cal("#b9b0a0", 1.2, { acabado: "granito", raya: "#7a2a24" })]],
    der: [[999, cal("#d8c49a", 1.3, { acabado: "azulejo", raya: "#7a2a24", puerta: "#4f6a4a" })]] },
  { nombre: "Calle Núñez de Bálboa", // imágenes de febrero de 2009
    izq: [[999, cal("#b7a98c", 1.1, {})]], der: [[999, cal("#b7a98c", 1)]] },
  { nombre: "Calle de los Serranos", // de sur a norte
    izq: [[999, cal("#9a9b9d", 1.1, { balcon: false })]], der: [[999, cal("#a9a296", 1.1, { rugoso: true, balcon: false })]] },
  { nombre: "Calle Rascona", // de norte a sur
    izq: [[999, cal("#c0564a", 0.9)]],
    der: [[35, casa({ muro: "#c97b66", porton: true, puerta: "#8a2f28" })], [999, casa({ porton: true, puerta: "#8a2f28" })]],
    tapias: [[0, 40, "izq", "#e8e4da", 2.2]] },
  { nombre: "Calleja de la Malena", // de oeste a este
    izq: [[999, cal("#a9a296", 1, { rugoso: true, balcon: false })]],
    der: [[999, cal("#8f8a7a", 1.2, { rugoso: true, porton: true, puerta: "#26282c", reja: false, balcon: false })]] },
  { nombre: "Prolongación Colón", // de sur a norte
    izq: [[999, casa({ porton: true, puerta: "#7a4a32", balcon: false })]], der: [[999, casa({ muro: "#bfa176", ciego: true })]] },
  { nombre: "Plaza Constitución", // de sur a norte
    izq: [[999, casa({ porton: true, puerta: "#2f3a36", balcon: false })]], der: [[999, casa({ balcon: false })]] },
  { nombre: "Calleja del Perdón", izq: [[999, casa({ ciego: true })]], der: [[999, casa({ ciego: true })]] },
];

/** Muros de corral de las calles revisadas, solo donde no hay ya una fachada. */
export function crearTapias(
  ejes: { nombre?: string | null; ancho: number; pts: number[][] }[], plantas: number[][][], suelo: (x: number, z: number) => number,
  material: (color: string) => THREE.MeshStandardMaterial,
) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [];
  const lotes = new Map<string, THREE.BufferGeometry[]>();
  const dentro = (x: number, z: number) => plantas.some((R) => {
    let si = false;
    for (let i = 0, j = R.length - 1; i < R.length; j = i++)
      if (R[i][1] > z !== R[j][1] > z && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) si = !si;
    return si;
  });
  const aSegmento = (x: number, z: number, p: number[], q: number[]) => {
    const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t);
  };
  for (const n of NUEVAS) {
    const eje = ejes.filter((e) => e.nombre === n.nombre).sort((a, b) => b.pts.length - a.pts.length)[0]; // las tapias van sobre el tramo principal
    if (!eje || !n.tapias) continue;
    const otros = ejes.filter((e) => e.nombre !== n.nombre);
    for (const [desde, hasta, lado, color, alto = 2.5] of n.tapias) {
      const k = lado === "der" ? 1 : -1, retiro = eje.ancho / 2 + 0.3;
      let andado = 0;
      for (let i = 1; i < eje.pts.length; i++) {
        const a = eje.pts[i - 1], b = eje.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        for (let s = Math.max(0, desde - andado); s < Math.min(l, hasta - andado) - 0.3; s += 2) {
          const fin = Math.min(s + 2, l, hasta - andado), m = (s + fin) / 2, nx = -uz * k, nz = ux * k;
          const x = a[0] + ux * m + nx * retiro, z = a[1] + uz * m + nz * retiro;
          // Ni encima de una casa o justo delante de una, ni cortando otra calle.
          if ([-1.2, 0, 1, 2].some((d) => dentro(x + nx * d, z + nz * d)) || otros.some((e) => e.pts.slice(1).some((q, j) => aSegmento(x, z, e.pts[j], q) < e.ancho / 2 + 0.8))) continue;
          const largo = fin - s, y = suelo(x, z);
          const caja = (c: string, abajo: number, w: number, h: number, d: number) => {
            const g = new THREE.BoxGeometry(w, h, d).rotateY(Math.atan2(-uz, ux)).translate(x, y + abajo + h / 2, z);
            (lotes.get(c) ?? lotes.set(c, []).get(c)!).push(g);
          };
          caja(color, -0.8, largo + 0.05, alto + 0.8, 0.3);
          if (alto > 1.5) { // los altos llevan basamento de piedra y remate de teja
            caja("#8c7a63", -0.8, largo + 0.05, 1.3, 0.36);
            caja("#a85a3c", alto, largo + 0.05, 0.12, 0.42);
          }
          paredes.push([x - (ux * largo) / 2, z - (uz * largo) / 2, x + (ux * largo) / 2, z + (uz * largo) / 2]);
        }
        andado += l;
      }
    }
  }
  for (const [color, gs] of lotes) grupo.add(new THREE.Mesh(mergeGeometries(gs), material(color)));
  return { grupo, paredes };
}
