/** Calles 1ª y 2ª del Castillo, Extremadura y plaza de la iglesia: fachadas con relieve. La cal, el zócalo rugoso y la placa salen de una foto del usuario;
 *  el resto (colores, puertas, ventanas, balcones) está dibujado a ojo mirando Street View de septiembre de 2025, por
 *  tramos de calle y no casa por casa. Sin imágenes ni medidas de Google. */
import * as THREE from "three";
import { cristalFarol, forjaFarol, CRISTAL, FORJA } from "./farol.ts";
import type { Arbol } from "./arboles";
import { acabados, type Acabado } from "./zocalos.ts";
import { balcon as balconVolado } from "./balcon.ts";
import { CALZADA } from "./calle.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
import { crearPaleta, type Acabado as Pbr } from "./materiales";
import { crearVia } from "./via";
import { rotulo } from "./barsol";
type Volumen = { edificio: string; niveles: P[][][][]; alturas: number[] };

interface Estilo { muro: string; zocalo?: string; alto?: number; rugoso?: boolean; raya?: string; franja?: string; puerta: string; marco?: string; reja?: boolean; balcon?: boolean; porton?: boolean; vieja?: boolean; revoco?: boolean; obra?: boolean; acabado?: Acabado; cerco?: Acabado; persiana?: string; ciego?: boolean; acera?: number; bordillo?: number; cocheras?: boolean; ladrillo?: boolean }
export type Tramos = [number, Estilo][];
/** `izq` y `der` caminando por el eje desde su primer punto; cada tramo llega hasta esos metros. */
interface Calle { eje: P[]; alcance: number; giro: number; izq: Tramos; der: Tramos }
const blanco = "#f7f5ef", madera = "#5a3424", verde = "#1f4a38", roble = "#8a5a2c";
export const casa = (cambios: Partial<Estilo> = {}): Estilo => ({ muro: blanco, puerta: madera, reja: true, ...cambios });
export const zocalo = (color: string, alto = 1.1, mas: Partial<Estilo> = {}) => casa({ zocalo: color, alto, ...mas });
const granito = (mas: Partial<Estilo> = {}) => zocalo("#8f9093", 1.25, { rugoso: true, marco: "#9a9b9d", ...mas });

// La plaza va primero: una fachada que sirva para dos calles se queda con la primera.
const CALLES: Calle[] = [
  { eje: [[-3432, 4357], [-3392, 4355]], alcance: 17, giro: 0.55, // plaza de la iglesia
    izq: [[999, zocalo("#b4553c", 0.9, { balcon: true })]],
    der: [[999, zocalo("#a9aaa8", 1.1, { balcon: true, puerta: roble })]] },
  { eje: [[-3297.21, 4473.76], [-3336.61, 4395.99], [-3338.05, 4391.5], [-3364.71, 4335.67]], alcance: 8, giro: 0.75, // 2ª del Castillo, de sur a norte
    izq: [
      [20, casa({ muro: "#e6e0d2", puerta: "#7a5a3c", vieja: true })],
      [32, zocalo("#d9a02c", 0.9, { franja: "#d9a02c" })],
      [70, casa()],
      [95, zocalo("#a8957c", 1.1, { rugoso: true, franja: "#a9543a" })],
      [122, zocalo("#b9bab8", 1, { rugoso: true })],
      [999, granito({ muro: "#e8d3a6" })],
    ],
    der: [
      [28, casa({ puerta: "#6a4a30", porton: true, reja: false })],
      [68, zocalo("#e3d9c6", 1.15, { franja: "#9c3f2e", balcon: true })],
      [85, zocalo("#a5543a")],
      [112, zocalo("#c3c4c2", 0.45, { puerta: verde, reja: false })],
      [999, zocalo("#b08a6c", 1.2, { balcon: true })],
    ] },
  { eje: [[-3328.4, 4499.2], [-3351.7, 4460.1], [-3370.3, 4427.6], [-3389.5, 4387.7], [-3402.7, 4362.2]], alcance: 8, giro: 0.75, // 1ª del Castillo, de sur a norte
    izq: [
      [30, granito({ balcon: true })],
      [70, granito({ muro: "#e8d8b4" })],
      [110, zocalo("#c9bda6", 1.15, { rugoso: true })],
      [999, zocalo("#e6e4de", 1.1, { balcon: true })],
    ],
    der: [
      [30, casa({ porton: true, reja: false })],
      [70, granito()],
      [110, zocalo("#b9bab8", 1, { balcon: true })],
      [140, zocalo("#8a5a36", 1.35, { balcon: true })],
      [999, { muro: "#b9694a", puerta: "#2a2d30", obra: true }],
    ] },
  // Extremadura, de oeste a este. Acabados y colores mirados casa a casa en Street View (septiembre de 2025) y dibujados a mano.
  { eje: [[-3381.5, 4339.7], [-3364.7, 4335.7], [-3327.6, 4329.5], [-3266.5, 4331.7], [-3182.8, 4314.6], [-3145.1, 4306.6]], alcance: 8.5, giro: 0.75,
    izq: ([ // lado norte, acera casi a ras
      [28, zocalo("#c99d92", 1.2, { acabado: "granito", balcon: true })],
      [40, zocalo("#c4b4b0", 1, { acabado: "granito" })],
      [60, zocalo("#d9a893", 1.1, { marco: "#d9a893" })],
      [72, zocalo("#d89a35", 1, { marco: "#d89a35" })],
      [88, zocalo("#c9c8c4", 0.9, { acabado: "gotele", raya: "#27303f" })],
      [97, zocalo("#e2cdb6", 1.1, { acabado: "chino", raya: "#7a3328" })],
      [113, zocalo("#e6dccb", 0.6, { acabado: "lajas", cerco: "lajas", puerta: "#e8e6e0", reja: false })],
      [132, zocalo("#e2cdb6", 1.2, { acabado: "chino", raya: "#7a3328" })],
      [150, zocalo("#f4f2ec", 1.1, { acabado: "gotele", puerta: "#8a5a2c", porton: true })],
      [999, casa({ ciego: true })], // tapia
    ] as Tramos).map(([hasta, e]): [number, Estilo] => [hasta, { acera: 0.8, bordillo: 0.04, ...e }]),
    der: ([ // lado sur, acera sobre bordillo de piedra, a distinta altura según el tramo
      [15, casa({ muro: "#b59466", ciego: true })], // medianera sin huecos
      [38, zocalo("#b9bab8", 1.2, { persiana: "#2f6b4a" })],
      [46, zocalo("#b9bab8", 1.1, { reja: false })],
      [55, zocalo("#b5573c", 1, { marco: "#b5573c", porton: true, puerta: "#eeeae0" })],
      [62, zocalo("#a9aaa8", 1.1, { acabado: "granito", marco: "#a9aaa8", balcon: true })],
      [72, zocalo("#d3ab45", 1.3, { muro: "#e9dcb9", acabado: "azulejo", raya: "#7a3328", puerta: "#5a2a20", marco: "#d3ab45" })],
      [82, zocalo("#8f97a8", 1.2, { acabado: "granito", marco: "#8f97a8" })],
      [89, zocalo("#b98f6a", 1.2, { acabado: "azulejo", marco: "#8a6244" })],
      [98, zocalo("#d9bfae", 1.2, { acabado: "chino", raya: "#5a3a2c", persiana: "#2f6b4a", puerta: "#9a6a3c" })],
      [104, casa({ porton: true, puerta: "#8d9093", reja: false })],
      [118, zocalo("#f1f0ec", 1.1, { acabado: "azulejo", raya: "#2a2d33" })],
      [132, zocalo("#cdb59a", 1.2, { muro: "#d9857c", acabado: "chino" })],
      [140, casa({ porton: true, puerta: "#2f6b4a", reja: false })],
      [148, zocalo("#a39a8c", 1.1, { muro: "#dad7d0", reja: false })],
      [158, zocalo("#8f9093", 1.1, { porton: true, puerta: "#4a4d52", balcon: true })],
      [169, casa({ muro: "#b9a58a", puerta: "#8a6a48", reja: false })],
      [188, zocalo("#b9c3cc", 1.1, { muro: "#d9a73c", reja: false })],
      [999, zocalo("#a9a7a2", 0.9, { muro: "#cdbb98", porton: true, puerta: "#2f6b4a" })],
    ] as Tramos).map(([hasta, e]): [number, Estilo] => [hasta, { acera: hasta > 188 ? 1.5 : 0.9, bordillo: hasta <= 38 ? 0.15 : hasta <= 62 ? 0.2 : hasta <= 118 ? 0.35 : hasta <= 169 ? 0.3 : 0.12, ...e }]) },
  { eje: [[-3402.7, 4362.2], [-3420, 4371.4], [-3444.9, 4383.9], [-3456.9, 4386.6], [-3479.1, 4389.4], [-3505.5, 4393.5], [-3519.9, 4397.2], [-3536.7, 4401.6], [-3554.4, 4401.9]], alcance: 9, giro: 0.75, // de la Iglesia, hacia la plaza de España
    izq: [[999, casa()]], der: [[999, casa()]] },
  { eje: [[-3370.3, 4427.6], [-3414.9, 4444.7], [-3450.1, 4460.5], [-3487.2, 4477.1], [-3521.3, 4492.4]], alcance: 9.5, giro: 0.75, // Calle Centro (en OSM, Cáceres)
    izq: [[999, casa()]], der: [[999, casa()]] },
  { eje: [[-3494.6, 4250], [-3503.1, 4275.8], [-3521.2, 4321.2], [-3539.8, 4357.8], [-3549.7, 4377.4], [-3556.6, 4401.6]], alcance: 8, giro: 0.75, // de la Fuente, desde el puente
    izq: [ // lado este
      [10, zocalo("#8fa84a", 1.5, { balcon: true })],
      [30, zocalo("#d8cdb8", 1.1, { rugoso: true, balcon: true })],
      [55, casa()],
      [85, zocalo("#cfc4ad", 1, { muro: "#e8d3a8", marco: "#b9a88f", puerta: "#3b2418" })],
      [115, zocalo("#b9a890", 1.25, { rugoso: true, balcon: true })],
      [145, casa({ muro: "#ece7da", puerta: "#6a4a30" })],
      [999, zocalo("#c9bda6", 0.9, { muro: "#e9d9ad", balcon: true })],
    ],
    der: [
      [20, casa({ porton: true })],
      [55, casa({ balcon: true })],
      [80, granito({ balcon: true })],
      [105, casa({ balcon: true })],
      [140, zocalo("#aeb0b2", 1, { puerta: roble })],
      [999, casa({ balcon: true })],
    ] },
];

const ALZA_FUENTE = 0.24; // altura de las aceras de la calle de la Fuente (fuente.ts)
const FUENTE_I = 6; // posición fija: las calles que se añaden van detrás
/** Índice en CALLES de las calles que admiten fachadas medidas. */
const CALLE_DE = { fuente: FUENTE_I, castillo1: 2, castillo2: 1, iglesia: 4, centro: 5 };
/** En estas calles `s` reparte la fachada entre sus medianeras, aunque vaya sesgada respecto al eje. */
const PROPORCIONAL = ["castillo1", "iglesia", "centro"];
/** Altura de las aceras de 2ª del Castillo: [derecha, izquierda]. */
const ALTO_CASTILLO2: [number, number] = [0.3, 0.22];
const ALTO_CASTILLO1: [number, number] = [0.28, 0.14]; // [der, izq]: la acera este va sobre un bordillo alto

/** Punto del eje a `s` metros de su primer extremo. */
function enEje(eje: P[], s: number): P {
  let i = 0;
  for (; i < eje.length - 2; i++) {
    const L = Math.hypot(eje[i + 1][0] - eje[i][0], eje[i + 1][1] - eje[i][1]);
    if (s <= L) break;
    s -= L;
  }
  const L = Math.hypot(eje[i + 1][0] - eje[i][0], eje[i + 1][1] - eje[i][1]);
  return [eje[i][0] + ((eje[i + 1][0] - eje[i][0]) * s) / L, eje[i][1] + ((eje[i + 1][1] - eje[i][1]) * s) / L];
}

const dentro = (anillo: P[], x: number, z: number) => {
  let si = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [ax, az] = anillo[i], [bx, bz] = anillo[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) si = !si;
  }
  return si;
};

/** Punto del eje más cercano: distancia, metros desde el extremo sur, lado (+1 derecha) y vector hacia el eje. */
function alEje(EJE: P[], x: number, z: number) {
  let mejor = { d: Infinity, s: 0, lado: 1, hacia: [0, 0] as P }, andado = 0;
  for (let k = 0; k < EJE.length - 1; k++) {
    const [ax, az] = EJE[k], vx = EJE[k + 1][0] - ax, vz = EJE[k + 1][1] - az, L = Math.hypot(vx, vz);
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (L * L)));
    const hx = ax + t * vx - x, hz = az + t * vz - z, d = Math.hypot(hx, hz);
    if (d < mejor.d) mejor = { d, s: andado + t * L, lado: vx * (z - az) - vz * (x - ax) > 0 ? 1 : -1, hacia: [hx / d, hz / d] };
    andado += L;
  }
  return mejor;
}

/** Ladrillo visto; 256 px = 1,6 m. */
function ladrillos() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e8e2da"; g.fillRect(0, 0, 256, 256);
  for (let f = 0; f < 20; f++)
    for (let k = -1; k < 8; k++) {
      g.fillStyle = ["#ffffff", "#e6d8d0", "#d8c6bd", "#f2e8e2"][(f * 3 + k + 8) % 4];
      g.fillRect(k * 34 + (f % 2) * 17, f * 12.8, 31, 10);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export const arbolesDeExtremadura = (): Arbol[] =>
  ([[-3185, 4319.5], [-3176, 4318], [-3167, 4316.5], [-3181, 4308.5], [-3170, 4306], [-3158, 4303.5], [-3428.6, 4346.5]] as const)
    .map(([x, z], i) => ({ id: `vista/extremadura-${i + 1}`, x, z, altura: 7, copa: 5, fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [] }));

export interface Hueco { tipo: "ventana" | "puerta" | "porton" | "balcon" | "contador" | "buzon" | "macetas" | "numero" | "postigo" | "mirador"; s: number; ancho: number; bajo: number; alto: number; bajada?: number; color?: string; reja?: boolean; sinReja?: boolean; liso?: boolean; marco?: string }
export interface Ficha { calle?: "fuente" | "castillo1" | "castillo2" | "iglesia" | "centro"; altura?: number; edificio: string; rumbo: number; numero?: string; muro: string; acabado?: Pbr; zocalo?: { color: string; alto: number; acabado: Pbr; raya?: string }; marco?: { color: string; acabado: Pbr; ancho: number }; reja: string; puerta: string; persiana: string; cornisa?: boolean; cables?: number; mensulas?: boolean; baranda?: boolean; huecos: Hueco[] }

/** Quita los vértices en los que el contorno casi no gira (menos de 6°). */
const sinAlineados = (anillo: P[]) => anillo.filter((p, i) => {
  const a = anillo[(i + anillo.length - 1) % anillo.length], b = anillo[(i + 1) % anillo.length];
  const giro = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
  return Math.abs(Math.atan2(Math.sin(giro), Math.cos(giro))) > 0.1;
});

export function crearCastillo(volumenes: Volumen[], suelo: (x: number, z: number) => number, material: Material, omitir: string[], fichas: Ficha[] = [],
  /** Calles revisadas después: solo visten lo que no tenga ya fachada, y respetan los edificios modelados aparte. */
  nuevas: (Calle & { omitir?: string[] })[] = []) {
  const cargar = (nombre: string) => {
    const t = new THREE.TextureLoader().load(`./texturas/${nombre}.jpg`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const cal = cargar("cal"), rugoso = cargar("zocalo"), ladrillo = ladrillos(), acabado = acabados();
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const piezas = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  const mat = (color: string, map?: THREE.Texture) => {
    const clave = `${color}|${map?.uuid ?? ""}`;
    return mats.get(clave) ?? mats.set(clave, material(color, map ? { map } : {})).get(clave)!;
  };
  const paleta = crearPaleta();
  const pbr = (color: string, a: Pbr) => {
    const clave = `pbr|${color}|${a}`;
    let m = mats.get(clave);
    if (!m) {
      const mapas = paleta(a);
      // Como los muros base: un poco de luz propia para que la cal se vea blanca también en sombra.
      const luz = a === "cal" || a === "enfoscado" ? { emissive: new THREE.Color(color).multiplyScalar(0.09), emissiveMap: mapas.map } : {};
      m = material(color, { ...mapas, ...luz, normalScale: new THREE.Vector2(0.6, 0.6) });
      m.userData.acabado = a; // detalle.ts no le añade su propio grano
      mats.set(clave, m);
    }
    return m;
  };
  const todos = volumenes.flatMap((v) => v.niveles[0].map((pol) => pol[0]));
  let fachadas = 0, balcones = 0, conBalconFicha = false;
  const aceras: { x: number; z: number; ux: number; uz: number; nx: number; nz: number; largo: number; ancho: number; alza: number }[] = [];

  const colocados = new Set<string>();
  const sueltos: THREE.Mesh[] = [];
  const hechas = new Set<string>(), faroles: THREE.Mesh[] = [], vestidas: [P, P][] = [];
  for (const calle of [...CALLES, ...nuevas]) for (const v of volumenes) {
    if (omitir.includes(v.edificio) || (calle as { omitir?: string[] }).omitir?.includes(v.edificio)) continue;
    for (const [entero] of v.niveles[0]) {
      // En las casas medidas, los tramos casi alineados del Catastro son una sola fachada (una puerta no se parte en dos).
      const anillo = fichas.some((f) => f.edificio === v.edificio && PROPORCIONAL.includes(f.calle!)) ? sinAlineados(entero) : entero;
      anillo.forEach((p, i) => {
        const q = anillo[(i + 1) % anillo.length];
        const largo = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (largo < (fichas.some((f) => f.edificio === v.edificio) ? 1.2 : 1.4)) return; // las casas medidas tienen tramos cortos
        const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
        let nx = -(q[1] - p[1]) / largo, nz = (q[0] - p[0]) / largo;
        if (dentro(anillo, mx + nx * 0.2, mz + nz * 0.2)) { nx = -nx; nz = -nz; }
        const eje = alEje(calle.eje, mx, mz), clave = `${mx.toFixed(1)}|${mz.toFixed(1)}`;
        // Las casas medidas pueden estar retranqueadas respecto a su calle (las de la plaza en la de la Iglesia).
        const medida = fichas.some((f) => PROPORCIONAL.includes(f.calle!) && f.edificio === v.edificio && calle === CALLES[CALLE_DE[f.calle ?? "fuente"]]);
        if (hechas.has(clave) || eje.d > (medida ? 17 : calle.alcance) || nx * eje.hacia[0] + nz * eje.hacia[1] < calle.giro) return;
        if (todos.some((a) => dentro(a, mx + nx * 0.6, mz + nz * 0.6))) return; // fachada tapada
        // Alero del cuerpo (desde su apoyo, el terreno más alto) visto desde el pie de esta fachada.
        const k = v.niveles.reduce((n, nivel, i2) => (nivel.some((pol) => dentro(pol[0], mx - nx * 0.5, mz - nz * 0.5)) ? i2 : n), 0);
        const apoyo = Math.max(...v.niveles[0].flat(2).map(([x, z]) => suelo(x, z)));
        const altura = v.alturas[k] + apoyo - Math.min(suelo(...p), suelo(...q));
        hechas.add(clave);
        vestidas.push([p, q]);
        let estilo = calle[eje.lado > 0 ? "der" : "izq"].find(([hasta]) => eje.s < hasta)![1];
        const ficha = fichas.find((f) => f.edificio === v.edificio && calle === CALLES[CALLE_DE[f.calle ?? "fuente"]] && nx * Math.sin((f.rumbo * Math.PI) / 180) - nz * Math.cos((f.rumbo * Math.PI) / 180) > 0.85);
        // La fachada medida desde otra calle se deja para esa calle.
        if (!ficha && fichas.some((f) => f.edificio === v.edificio && CALLE_DE[f.calle ?? "fuente"] > CALLES.indexOf(calle) && nx * Math.sin((f.rumbo * Math.PI) / 180) - nz * Math.cos((f.rumbo * Math.PI) / 180) > 0.85)) { hechas.delete(clave); vestidas.pop(); return; }
        // a→b de forma que la z local mire a la calle.
        const [a, b] = -(q[1] - p[1]) * nx + (q[0] - p[0]) * nz > 0 ? [p, q] : [q, p];
        const base = Math.min(suelo(...a), suelo(...b));
        const marco = new THREE.Matrix4().makeRotationY(Math.atan2(-(b[1] - a[1]), b[0] - a[0])).setPosition(a[0], base, a[1]);
        // Donde hay acera, puertas, ventanas y zócalo arrancan sobre ella.
        const alza = estilo.acera ? CALZADA + estilo.bordillo! : calle === CALLES[FUENTE_I] ? ALZA_FUENTE : calle === CALLES[1] ? ALTO_CASTILLO2[eje.lado > 0 ? 0 : 1] : calle === CALLES[2] ? ALTO_CASTILLO1[eje.lado > 0 ? 0 : 1] : calle === CALLES[4] || calle === CALLES[5] ? 0.14 : 0;
        const piso = (u: number) => suelo(a[0] + ((b[0] - a[0]) * u) / largo + nx * 0.4, a[1] + ((b[1] - a[1]) * u) / largo + nz * 0.4) - base + alza;
        const caja = (m: THREE.MeshStandardMaterial, u: number, abajo: number, z: number, w: number, h: number, d: number) => {
          const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute("uv"), nor = g.getAttribute("normal");
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * (Math.abs(nor.getX(k)) > 0.5 ? d : w) + u) / 1.6, (uv.getY(k) * (Math.abs(nor.getY(k)) > 0.5 ? d : h) + abajo) / 1.6);
          g.translate(u, abajo + h / 2, z).applyMatrix4(marco);
          if (!piezas.has(m)) piezas.set(m, []);
          piezas.get(m)!.push(g);
        };
        const hierro = mat("#23262a"), cristal = mat("#27323b"), piedra = mat("#cfcac0");

        const ponerAcera = () => {
        if (estilo.acera) { // acera sobre bordillo, a trozos para seguir la pendiente
          const ancho = estilo.acera;
          aceras.push({ x: a[0], z: a[1], ux: (b[0] - a[0]) / largo, uz: (b[1] - a[1]) / largo, nx, nz, largo, ancho, alza });
          for (let k = 0, n = Math.ceil(largo / 1.5); k < n; k++) {
            const u = ((k + 0.5) * largo) / n, y = piso(u) - alza;
            caja(mat("#b9b4aa"), u, y - 0.3, ancho / 2, largo / n, 0.3 + alza, ancho);
            caja(mat("#8f8a80"), u, y - 0.3, ancho + 0.04, largo / n, 0.3 + alza - 0.07, 0.08); // canto de piedra
            caja(mat("#d6d2c8"), u, y + alza - 0.07, ancho + 0.03, largo / n, 0.08, 0.16);
          }
        }
        };
        if (ficha) { // fachada medida: materiales y huecos en metros
          ponerAcera();
          const muro = pbr(ficha.muro, ficha.acabado ?? "cal"), cerco = ficha.marco ? pbr(ficha.marco.color, ficha.marco.acabado) : muro;
          const vidrio = pbr("#27323b", "vidrio"), reja = pbr(ficha.reja, "metal"), canto = pbr("#cfcac0", "hormigon");
          caja(muro, largo / 2, -0.5, 0.07, largo, altura + 0.5, 0.08);
          const z = ficha.zocalo;
          const huecos = ficha.huecos.map((h) => {
            const s = enEje(calle.eje, h.s);
            let u = ((s[0] - a[0]) * (b[0] - a[0]) + (s[1] - a[1]) * (b[1] - a[1])) / largo;
            if (PROPORCIONAL.includes(ficha.calle!)) {
              const sa = alEje(calle.eje, a[0], a[1]).s, sb = alEje(calle.eje, b[0], b[1]).s;
              u = ((h.s - sa) / (sb - sa)) * largo;
            }
            return { ...h, u };
          }).filter((h) => h.u > h.ancho / 2 - 0.1 && h.u < largo - h.ancho / 2 + 0.1);
          if (z) // a trozos, para seguir la pendiente, y cortado en las puertas
            for (let k = 0, n = Math.ceil(largo / 0.16); k < n; k++) { // fino: en cuesta no se notan los saltos
              const u = ((k + 0.5) * largo) / n;
              if (huecos.some((h) => h.bajo === 0 && Math.abs(u - h.u) < h.ancho / 2)) continue;
              caja(pbr(z.color, z.acabado), u, -0.5, 0.13, largo / n, piso(u) + 0.5 + z.alto, 0.05);
              if (z.raya && !huecos.some((h) => h.bajo < z.alto + 0.06 && h.bajo + h.alto > z.alto && Math.abs(u - h.u) < h.ancho / 2 + (ficha.marco?.ancho ?? 0.07))) caja(pbr(z.raya, "cal"), u, piso(u) + z.alto, 0.165, largo / n, 0.06, 0.02);
            }
          for (const h of huecos) {
            colocados.add(`${ficha.edificio}|${h.tipo}|${h.s}|${h.bajo}`);
            const u = h.u, y = piso(u) + h.bajo, w = h.ancho, al = h.alto, b2 = ficha.marco?.ancho ?? 0.07;
            if (h.tipo !== "macetas" && piso(u) + h.bajo + h.alto > altura) console.warn(`Hueco por encima del muro: nº ${ficha.numero}, s=${h.s}, ${(piso(u) + h.bajo + h.alto - altura).toFixed(2)} m`);
            if (h.tipo === "balcon") {
              conBalconFicha = true;
              balcones++;
              balconVolado((color, ...m) => caja(color === "#27323b" ? vidrio : pbr(color === "#23262a" ? ficha.reja : color, "metal"), ...m), u, y, w, h.alto, ficha.puerta, ficha.marco?.color ?? ficha.muro, ficha.mensulas !== false);
              continue;
            }
            if (h.tipo === "numero") { // azulejo con el número del portal
              const azulejo = new THREE.Mesh(new THREE.PlaneGeometry(w, al).translate(u, y + al / 2, 0.175).applyMatrix4(marco), material("#ffffff", { map: rotulo(96, 128, [[ficha.numero ?? "", 66, 84]], "#f6f5f0", "#1c2f66") }));
              sueltos.push(azulejo);
              continue;
            }
            if (h.tipo === "postigo") { // media hoja blanca por delante de la puerta
              caja(pbr("#eeede8", "cal"), u, y, 0.2, w, al, 0.02);
              caja(pbr("#b9b8b2", "metal"), u, y + 0.02, 0.215, 0.02, al - 0.04, 0.008);
              continue;
            }
            if (h.tipo === "mirador") { // cuerpo volado y acristalado
              caja(muro, u, y - 0.55, 0.33, w, 0.55, 0.5);
              caja(vidrio, u, y, 0.33, w - 0.12, al, 0.48);
              for (let k = 0; k <= 4; k++) caja(pbr("#f2f2ee", "metal"), u - w / 2 + 0.04 + (k * (w - 0.08)) / 4, y, 0.585, 0.07, al, 0.03);
              caja(muro, u, y + al, 0.36, w + 0.1, 0.3, 0.56);
              continue;
            }
            if (h.tipo === "macetas") {
              for (let x = -w / 2; x <= w / 2; x += 0.34) {
                const y2 = y + (Math.abs(Math.round(x * 3)) % 2) * al; // dos alturas de la barandilla
                caja(pbr("#b4603c", "hormigon"), u + x, y2, 0.68, 0.17, 0.16, 0.17);
                caja(pbr("#4c7a3a", "enfoscado"), u + x, y2 + 0.15, 0.68, 0.22, 0.12, 0.22);
              }
              continue;
            }
            if (h.tipo === "contador" || h.tipo === "buzon") {
              caja(pbr(h.tipo === "buzon" ? "#2f6b45" : "#c9cbc8", "metal"), u, y, 0.17, w, al, 0.06);
              if (h.tipo === "contador") caja(pbr("#d8a321", "metal"), u, y + al * 0.35, 0.205, 0.09, 0.09, 0.005);
              continue;
            }
            if (h.tipo !== "ventana") {
              caja(cerco, u, y - 0.02, 0.135, w + 2 * b2, al + b2, 0.06);
              caja(pbr(h.color ?? ficha.puerta, "madera"), u, y, 0.175, w, al, 0.02);
              if (!h.liso) {
                for (const x of h.tipo === "porton" ? [-w / 4, 0, w / 4] : [0]) caja(pbr("#2e1c12", "madera"), u + x, y + 0.05, 0.19, 0.025, al - 0.1, 0.01);
                caja(reja, u + 0.1, y + 1.05, 0.2, 0.06, 0.16, 0.03); // tirador
              }
              caja(canto, u, y - 0.12, 0.2, w + 0.2, 0.13, 0.2); // umbral, a ras de la acera
              continue;
            }
            caja(h.marco ? pbr(h.marco, "piedra") : cerco, u, y - b2, 0.135, w + 2 * b2, al + 2 * b2, 0.06);
            caja(vidrio, u, y, 0.17, w, al, 0.01);
            caja(pbr("#e9e7e0", "metal"), u, y, 0.178, 0.05, al, 0.01);
            const bajada = (h.bajada ?? 0) * al;
            if (bajada > 0) caja(pbr(h.color ?? ficha.persiana, "persiana"), u, y + al - bajada, 0.185, w - 0.03, bajada, 0.012);
            caja(canto, u, y - 0.07, 0.19, w + 0.16, 0.06, 0.14);
            if (ficha.cornisa && h.bajo < 1) {
              caja(muro, u, y + al + 0.07, 0.2, w + 0.3, 0.09, 0.2);
              caja(muro, u, y + al + 0.16, 0.16, w * 0.7, 0.1, 0.08);
            }
            if (h.sinReja || (h.bajo > 2 && !h.reja)) continue;
            const barras = Math.round(w / 0.13);
            for (let k = 0; k <= barras; k++) caja(reja, u - w / 2 + (k * w) / barras, y - 0.04, 0.27, 0.018, al + 0.1, 0.018);
            for (let k = 0; k <= 3; k++) caja(reja, u, y - 0.04 + (k * (al + 0.08)) / 3, 0.27, w + 0.05, 0.028, 0.028);
          }
          if (ficha.baranda) { // barandilla en el borde de la acera alta
            const n = Math.ceil(largo / 0.13);
            for (let k = 0; k <= n; k++) {
              const u = (k * largo) / n, y = piso(u);
              caja(reja, u, y - 0.05, 1.12, k % 12 ? 0.016 : 0.04, 1, k % 12 ? 0.016 : 0.04);
              if (k < n) caja(reja, u + largo / n / 2, piso(u + largo / n / 2) + 0.95, 1.12, largo / n + 0.01, 0.045, 0.045);
            }
          }
          if (ficha.cables) { // mazo de cables grapado a la fachada, con caídas desiguales
            const cable = pbr("#8d8f8c", "metal"), n = Math.max(1, Math.round(largo / 1.1));
            for (let k = 0; k < n; k++) {
              const u = ((k + 0.5) * largo) / n, y = Math.min(piso(largo / 2) + ficha.cables, altura - 0.2); // tendido recto, bajo el alero
              caja(cable, u, y, 0.15, largo / n + 0.12, 0.022, 0.02);
              caja(cable, u, y - 0.05, 0.14, largo / n + 0.12, 0.016, 0.015);
              if (k % 2) caja(pbr("#4a4c4e", "metal"), u - largo / n / 2 + 0.05, y - 0.08, 0.14, 0.03, 0.12, 0.02);
            }
          }
          fachadas++;
          return;
        }

        if (!ficha) ponerAcera();
        caja(mat(estilo.muro, estilo.obra || estilo.ladrillo ? ladrillo : cal), largo / 2, -0.5, 0.07, largo, altura + 0.5, 0.08);
        if (estilo.franja) caja(mat(estilo.franja), largo / 2, altura - 0.22, 0.13, largo, 0.2, 0.08);
        if (estilo.zocalo) { // una sola cinta que sigue la pendiente
          const cinta = (m: THREE.MeshStandardMaterial, abajo: (u: number) => number, arriba: (u: number) => number, z: number, d: number) => {
            const n = Math.max(1, Math.ceil(largo / 0.8)), g = new THREE.BoxGeometry(largo, 1, d, n, 1, 1), pos = g.getAttribute("position"), uv = g.getAttribute("uv"), nor = g.getAttribute("normal");
            for (let k = 0; k < pos.count; k++) {
              const u = pos.getX(k) + largo / 2, y = pos.getY(k) > 0 ? arriba(u) : abajo(u);
              pos.setXYZ(k, u, y, z + pos.getZ(k));
              uv.setXY(k, (Math.abs(nor.getX(k)) > 0.5 ? pos.getZ(k) : u) / 1.6, (Math.abs(nor.getY(k)) > 0.5 ? pos.getZ(k) : y) / 1.6);
            }
            g.computeVertexNormals();
            g.applyMatrix4(marco);
            if (!piezas.has(m)) piezas.set(m, []);
            piezas.get(m)!.push(g);
          };
          cinta(mat(estilo.zocalo, estilo.acabado ? acabado(estilo.acabado) : estilo.rugoso ? rugoso : cal), () => -0.5, (u) => piso(u) + estilo.alto!, 0.13, 0.05);
          if (estilo.raya) cinta(mat(estilo.raya), (u) => piso(u) + estilo.alto! - 0.06, (u) => piso(u) + estilo.alto! + 0.06, 0.165, 0.02);
        }

        const huecos = estilo.ciego ? 0 : largo < 2.4 ? 1 : Math.max(2, Math.round(largo / 2.7));
        const puerta = huecos === 1 ? 0 : (Math.abs(Math.round(mx)) % huecos);
        const porton = (k: number) => estilo.porton && (k === puerta || (estilo.cocheras && k % 2 === puerta % 2));
        const borde = estilo.cerco ? mat("#efe8dc", acabado(estilo.cerco)) : mat(estilo.marco ?? "#f1eee6");
        const ventana = (u: number, abajo: number, w: number, h: number, reja: boolean) => {
          caja(borde, u, abajo - 0.09, 0.14, w + 0.2, h + 0.18, 0.06);
          // Una de cada cuatro tiene un tono casi igual, que de noche se enciende.
          caja(Math.floor(u * 7 + Math.abs(a[0] + a[1])) % 4 ? cristal : mat("#27323c"), u, abajo, 0.165, w, h, 0.02);
          caja(mat(estilo.puerta), u, abajo, 0.18, 0.05, h, 0.02);
          if (estilo.persiana) caja(mat(estilo.persiana), u, abajo + h * 0.35, 0.19, w - 0.04, h * 0.65, 0.02);
          caja(piedra, u, abajo - 0.14, 0.2, w + 0.3, 0.07, 0.18);
          if (!reja) return;
          for (let k = 0; k <= 5; k++) caja(hierro, u - w / 2 + (k * w) / 5, abajo - 0.05, 0.29, 0.022, h + 0.12, 0.022);
          for (const y of [abajo - 0.05, abajo + h / 2, abajo + h + 0.07]) caja(hierro, u, y, 0.29, w + 0.06, 0.03, 0.03);
        };
        let conBalcon = false;
        for (let k = 0; k < huecos; k++) {
          const u = ((k + 0.5) * largo) / huecos, y = piso(u);
          if (estilo.obra) { // obra sin terminar: huecos sin carpintería
            for (let y2 = y; y2 < y + altura - 2; y2 += 3.2) caja(mat("#2a2420"), u, y2 + (y2 > y ? 0.4 : 0), 0.125, Math.min(1.6, largo / huecos - 0.4), 2.2, 0.02);
            continue;
          }
          if (k === puerta || porton(k)) {
            const w = porton(k) ? Math.min(2.6, largo / (estilo.cocheras ? huecos : 1) - 0.3) : 1.05, h = porton(k) ? 2.5 : 2.25;
            caja(borde, u, y, 0.14, w + 0.24, h + 0.12, 0.07);
            caja(mat(estilo.puerta), u, y, 0.18, w, h, 0.03);
            for (let j = 1; j < (porton(k) ? 9 : 4); j++) caja(mat("#2e1c12"), u - w / 2 + (j * w) / (porton(k) ? 9 : 4), y + 0.08, 0.2, 0.02, h - 0.16, 0.01);
            caja(piedra, u, y - 0.2, 0.28, w + 0.4, 0.26, 0.34); // escalón
          } else ventana(u, y + 1.05, Math.min(0.85, largo / huecos - 0.5), 1.05, !!estilo.reja);
          // Planta alta: hace falta alero para una puerta de balcón (las alturas medidas rondan los 5 m).
          const disponible = altura - y; // en cuesta, el suelo de cada hueco queda más cerca del alero
          if (disponible < 4.6) continue;
          const f = Math.min(3.1, disponible - 2.1), alto = y + f;
          // Balcones: en las casas que los llevan, y alguno suelto sobre la puerta de otras.
          const balcon = (estilo.balcon ?? (k === puerta && fachadas % 3 === 0)) && !(k === puerta && estilo.porton && f < 2.8 /* el portón llega a 2,62 m */);
          if (!balcon) {
            ventana(u, alto + 0.45, 0.85, 1.1, false);
            caja(mat("#e4e2dc"), u, alto + 1.15, 0.2, 0.87, 0.4, 0.03);
            continue;
          }
          conBalcon = true;
          balcones++;
          balconVolado((color, ...m) => caja(color === "#27323b" ? cristal : mat(color), ...m), u, alto, Math.min(1.7, largo / huecos - 0.15), Math.min(1.9, disponible - f - 0.15),
            estilo.puerta, estilo.marco ?? "#f1eee6", !(k === puerta && f < (estilo.porton ? 3.05 : 2.8))); // sin ménsulas si pisan la puerta
        }
        // Un farol de pared cada pocas fachadas (posición inventada). Va suelto, no fundido, para poder encenderlo.
        if (fachadas % 6 === 2 && largo > 3 && !conBalcon) { // no chocar con los balcones
          for (const [g, color] of [[forjaFarol(0.5), FORJA], [cristalFarol(), CRISTAL]] as const) {
            const o = new THREE.Mesh(g.applyMatrix4(new THREE.Matrix4().makeTranslation(0.55, 2.7, 0.62)).applyMatrix4(marco), mat(color));
            faroles.push(o);
          }
        }
        fachadas++;
      });
    }
  }
  for (const f of fichas) for (const h of f.huecos)
    if (!colocados.has(`${f.edificio}|${h.tipo}|${h.s}|${h.bajo}`)) console.warn(`Hueco sin colocar: ${f.edificio.slice(0, 7)} ${h.tipo} s=${h.s}`);

  const grupo = new THREE.Group();
  const conPaleta = (color: string, a: Pbr) => { // UV de la cinta ya en repeticiones: sin escala propia
    const m = paleta(a), t = [m.map.clone(), m.normalMap.clone(), m.roughnessMap.clone()];
    for (const x of t) x.repeat.set(1, 1);
    const r = material(color, { map: t[0], normalMap: t[1], roughnessMap: t[2] });
    r.userData.acabado = a;
    return r;
  };
  const via2 = crearVia(volumenes, suelo, { eje: CALLES[1].eje, acera: [1, 0.9], alto: ALTO_CASTILLO2, firme: { alza: CALZADA + 0.03, material: conPaleta("#77777a", "asfalto"), metros: 1.5 }, losa: conPaleta("#c4bfb4", "hormigon"), metrosLosa: 2, bordillo: material("#9a958b") });
  grupo.add(via2.grupo);
  const via1 = crearVia(volumenes, suelo, { eje: CALLES[2].eje, acera: [1.2, 0.9], alto: ALTO_CASTILLO1, firme: { alza: CALZADA + 0.02, material: conPaleta("#8d8a84", "hormigon"), metros: 2.5 }, losa: conPaleta("#cbc7bd", "acera"), metrosLosa: 1.6, bordillo: material("#a7a299") });
  grupo.add(via1.grupo);
  const vias = [4, 5].map((i) => crearVia(volumenes, suelo, { eje: CALLES[i].eje, acera: [0.9, 0.9], alto: [0.14, 0.14], firme: { alza: CALZADA + 0.025, material: conPaleta("#8d8a84", "hormigon"), metros: 2.5 }, losa: conPaleta("#c6c2b8", "acera"), metrosLosa: 1.6, bordillo: material(i === 5 ? "#d2a92e" : "#a29d93") })); // en Centro el bordillo va pintado de amarillo
  for (const q of vias) grupo.add(q.grupo);
  if (faroles.length) grupo.add(...faroles);
  if (sueltos.length) grupo.add(...sueltos);
  for (const [m, gs] of piezas) grupo.add(new THREE.Mesh(mergeGeometries(gs), m));
  // Placa cerámica real, en la primera esquina de la acera derecha (posición estimada).
  const placa = new THREE.TextureLoader().load(`./texturas/placa-2-castillo.jpg`);
  placa.colorSpace = THREE.SRGBColorSpace;
  const EJE = CALLES[1].eje;
  let sitio: { x: number; z: number; nx: number; nz: number; s: number } | null = null;
  for (const a of todos)
    a.forEach((p, i) => {
      const q = a[(i + 1) % a.length], x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const eje = alEje(EJE, x, z);
      let nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l;
      if (dentro(a, x + nx * 0.2, z + nz * 0.2)) { nx = -nx; nz = -nz; }
      if (l > 2 && eje.d < 7 && eje.lado > 0 && eje.s > 3 && nx * eje.hacia[0] + nz * eje.hacia[1] > 0.75 && (!sitio || eje.s < sitio.s)) sitio = { x, z, nx, nz, s: eje.s };
    });
  if (sitio) {
    const { x, z, nx, nz } = sitio as { x: number; z: number; nx: number; nz: number };
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.39), material("#ffffff", { map: placa }));
    o.position.set(x + nx * 0.24, suelo(x, z) + 2.75, z + nz * 0.24);
    o.rotation.y = Math.atan2(nx, nz);
    grupo.add(o);
  }
  grupo.traverse((o) => (o.userData.hito = "castillo"));
  /** Altura pisable sobre el terreno en las aceras de estas calles (0 fuera de ellas). */
  const alzaEn = (x: number, z: number) => Math.max(via2.alzaEn(x, z), via1.alzaEn(x, z), ...vias.map((q) => q.alzaEn(x, z)), aceras.reduce((n, q) => {
    const u = (x - q.x) * q.ux + (z - q.z) * q.uz, d = (x - q.x) * q.nx + (z - q.z) * q.nz;
    return u >= 0 && u <= q.largo && d >= 0 && d <= q.ancho + 0.1 ? Math.max(n, q.alza) : n;
  }, 0));
  return { grupo, alzaEn, vestidas, fachadas, balcones, ficha: "Calles del Castillo, Extremadura, de la Fuente y plaza de la iglesia · Fachadas APROXIMADAS por tramos (a ojo); cal, zócalo y placa de tus fotos" };
}
