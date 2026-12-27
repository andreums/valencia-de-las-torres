/** Bordes de la carretera (EX-103 y travesía): quitamiedos, tapias, verjas, aceras, marcas y tres fachadas.
 *  APROXIMADO: tramos anotados mirando Street View (marzo de 2026), alturas y colores a ojo; nada copiado de Google. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
interface Eje { id: string; pts: number[][]; ancho: number }
interface Volumen { edificio: string; niveles: number[][][][][] }

const MARCA = "#e8e8e4";
const VIAS = [31357980, 218602978, 393330551, 1323603564, 393330545, 393330548, 393330546, 393330550, 393330547, 393330549, 393331036].map((n) => `way/${n}`);
type Tipo = "quitamiedos" | "baranda" | "azul" | "verja" | "amarillo" | "piedra" | "marron" | "ladrillo" | "muro" | "porton" | "cartel";
/** [desde, hasta, lado (1 derecha yendo al suroeste, -1 izquierda), tipo, distancia al eje]; metros medidos sobre el eje. */
export const TRAMOS: [number, number, 1 | -1, Tipo, number?][] = [
  [0, 70, -1, "azul"], [105, 150, -1, "verja"], [180, 250, 1, "baranda"], [262, 300, 1, "amarillo"],
  [395, 440, -1, "marron"], [440, 444, -1, "porton"], [412, 430, 1, "piedra"], [430, 434, 1, "porton"], [434, 456, 1, "piedra"],
  [488, 516, -1, "ladrillo"], [545, 850, 1, "quitamiedos", 4.6], [868, 890, 1, "quitamiedos", 4.6], [1180, 1360, 1, "quitamiedos", 4.6], [660, 718, -1, "baranda"], [810, 835, -1, "muro"], [890, 925, -1, "baranda", 6.6], [1140, 1147, -1, "cartel", 13],
];
const ACERAS: [number, number, 1 | -1][] = [[180, 540, 1], [95, 940, -1]];
/** Paseo de tierra rojiza del tramo sur. */
const PASEO: [number, number, 1 | -1] = [1160, 1350, -1];

export function crearCarretera(ejes: Eje[], volumenes: Volumen[], suelo: (x: number, z: number) => number, material: Material) {
  const F: P[] = [];
  for (const id of VIAS) for (const p of ejes.find((e) => e.id === id)?.pts ?? []) {
    const u = F.at(-1);
    if (!u || Math.hypot(p[0] - u[0], p[1] - u[1]) > 0.5) F.push([p[0], p[1]]);
  }
  const otras = ejes.filter((e) => !VIAS.includes(e.id));
  /** Punto a `s` metros por el eje y `d` metros hacia el lado. */
  const en = (s: number, lado: number, d: number): P => {
    let i = 1, L = 0;
    for (; i < F.length; i++) {
      L = Math.hypot(F[i][0] - F[i - 1][0], F[i][1] - F[i - 1][1]);
      if (s <= L || i === F.length - 1) break;
      s -= L;
    }
    const dx = (F[i][0] - F[i - 1][0]) / L, dz = (F[i][1] - F[i - 1][1]) / L;
    return [F[i - 1][0] + dx * s - dz * d * lado, F[i - 1][1] + dz * s + dx * d * lado];
  };
  const dentro = (x: number, z: number, R: number[][]) => {
    let si = false;
    for (let i = 0, j = R.length - 1; i < R.length; j = i++)
      if (R[i][1] > z !== R[j][1] > z && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) si = !si;
    return si;
  };
  const edificio = (x: number, z: number) => volumenes.find((v) => v.niveles[0].some((pol) => dentro(x, z, pol[0])));
  /** Las bocacalles quedan abiertas. */
  const enCalle = (x: number, z: number, propia = "") => otras.some((e) => e.id !== propia && e.pts.some((b, i) => {
    if (!i) return false;
    const a = e.pts[i - 1], vx = b[0] - a[0], vz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1)));
    return Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t) < e.ancho / 2 + 0.4;
  }));

  const lotes = new Map<string, THREE.BufferGeometry[]>();
  const guardar = (color: string, g: THREE.BufferGeometry) => {
    const plana = g.index ? g.toNonIndexed() : g;
    plana.deleteAttribute("uv");
    plana.computeBoundingBox();
    const o = plana.boundingBox!.min, clave = `${color}|${Math.floor(o.x / 100)},${Math.floor(o.z / 100)}`; // por zonas, para ocultar lo lejano
    (lotes.get(clave) ?? lotes.set(clave, []).get(clave)!).push(plana);
  };
  /** Caja alineada con a→b: `u` a lo largo desde a, de `abajo` a `abajo+alto` sobre el suelo, `z` hacia la derecha de a→b. */
  const tramo = (a: P, b: P) => {
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / largo, dz = (b[1] - a[1]) / largo;
    const base = Math.min(suelo(...a), suelo(...b));
    const caja = (color: string, u: number, abajo: number, alto: number, ancho: number, fondo: number, z = 0) =>
      guardar(color, new THREE.BoxGeometry(ancho, alto, fondo).rotateY(Math.atan2(-dz, dx))
        .translate(a[0] + dx * u - dz * z, base + abajo + alto / 2, a[1] + dz * u + dx * z));
    return { largo, caja };
  };

  const paredes: [number, number, number, number][] = [];
  const barrotes = (c: ReturnType<typeof tramo>, color: string, abajo: number, alto: number, paso = 0.14) => {
    for (let u = paso / 2; u < c.largo; u += paso) c.caja(color, u, abajo, alto, 0.025, 0.025);
    for (const y of [abajo + 0.08, abajo + alto - 0.05]) c.caja(color, c.largo / 2, y, 0.04, c.largo, 0.04);
  };
  const DIBUJO: Record<Tipo, (c: ReturnType<typeof tramo>, n: number) => void> = {
    quitamiedos: (c) => { c.caja("#8d9297", 0, 0, 0.75, 0.09, 0.12); c.caja("#b9bec2", c.largo / 2, 0.42, 0.3, c.largo, 0.05, 0.08); c.caja("#8d9297", c.largo / 2, 0.54, 0.06, c.largo, 0.03, 0.11); },
    baranda: (c) => barrotes(c, "#4a4d50", 0, 1, 0.16),
    azul: (c) => { c.caja("#2f4a7a", 0, 0, 1.1, 0.07, 0.07); for (const y of [0.55, 1.02]) c.caja("#2f4a7a", c.largo / 2, y, 0.07, c.largo, 0.07); },
    verja: (c) => { c.caja("#eeece6", c.largo / 2, -0.3, 0.9, c.largo, 0.22); c.caja("#eeece6", 0, -0.3, 1.9, 0.35, 0.3); barrotes(c, "#222428", 0.6, 1.1); },
    amarillo: (c) => { c.caja("#e2b23c", c.largo / 2, -0.3, 1.4, c.largo, 0.22); c.caja("#b9822a", 0, -0.3, 2.4, 0.45, 0.35); barrotes(c, "#222428", 1.1, 1.1); },
    piedra: (c, n) => {
      for (let f = 0; f < 6; f++) for (let u = 0, k = 0; u < c.largo - 0.05; k++) {
        const w = Math.min(c.largo - u, 0.35 + ((n * 7 + f * 5 + k * 3) % 5) * 0.09);
        c.caja(["#a8957a", "#8f7d66", "#b9a88c", "#9c8a70"][(n + f * 3 + k) % 4], u + w / 2, f * 0.34 - 0.04, 0.33, w - 0.02, 0.3 + ((k + f) % 3) * 0.015);
        u += w;
      }
      c.caja("#7d6e5a", c.largo / 2, 2, 0.12, c.largo, 0.4);
    },
    marron: (c) => { c.caja("#8a7058", c.largo / 2, -0.3, 2.45, c.largo, 0.28); c.caja("#6f5a47", c.largo / 2, 2.15, 0.1, c.largo, 0.36); },
    ladrillo: (c) => { c.caja("#c8703f", c.largo / 2, -0.3, 0.85, c.largo, 0.24); c.caja("#c8703f", 0, -0.3, 2.1, 0.42, 0.42); c.caja("#a85a32", 0, 1.8, 0.12, 0.52, 0.52); barrotes(c, "#2b2d30", 0.55, 1.05); },
    muro: (c) => { c.caja("#a9a9a4", c.largo / 2, -0.3, 1.9, c.largo, 0.3); barrotes(c, "#4a4d50", 1.6, 0.9, 0.18); },
    cartel: (c) => { c.caja("#eeece6", c.largo / 2, -0.3, 1.9, c.largo, 0.3); c.caja("#24333f", c.largo / 2, 0.55, 0.75, c.largo * 0.8, 0.34); },
    porton: (c) => { for (const u of [0, c.largo]) c.caja("#8a7a66", u, 0, 2.5, 0.4, 0.4); c.caja("#2f6b4a", c.largo / 2, 0.05, 2.1, c.largo - 0.4, 0.07); for (let u = 0.45; u < c.largo - 0.3; u += 0.4) c.caja("#255a3d", u, 0.05, 2.1, 0.04, 0.09); },
  };
  for (const [desde, hasta, lado, tipo, d = 6.8] of TRAMOS) {
    const paso = tipo === "porton" ? hasta - desde : 2;
    for (let s = desde, n = 0; s < hasta - 0.3; s += paso, n++) {
      let a = en(s, lado, d), b = en(Math.min(hasta, s + paso), lado, d);
      if (lado < 0) [a, b] = [b, a]; // la cara delantera mira siempre a la carretera
      const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if ([a, m, b].some((p) => edificio(...p) || enCalle(...p))) continue;
      DIBUJO[tipo](tramo(a, b), n);
      paredes.push([a[0], a[1], b[0], b[1]]);
    }
  }

  // Aceras de baldosa gris con bordillo, y marcas: líneas de borde continuas y eje discontinuo.
  const cinta = (color: string, desde: number, hasta: number, lado: number, d0: number, d1: number, alza: number, salta?: (s: number) => boolean, propia = "") => {
    for (let s = desde; s < hasta; s += 2) {
      if (salta?.(s)) continue;
      const q = [en(s, lado, d0), en(s + 2, lado, d0), en(s + 2, lado, d1), en(s, lado, d1)];
      if (color === MARCA ? d0 > 1 && q.some((p) => enCalle(p[0], p[1], propia)) : q.some((p) => edificio(...p) || enCalle(...p))) continue;
      const v = q.map(([x, z]) => [x, suelo(x, z) + alza, z]);
      const orden = lado > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(orden.flatMap((i) => v[i]), 3));
      g.computeVertexNormals();
      guardar(color, g);
    }
  };
  cinta("#b98c7e", ...PASEO, 4.4, 6.6, 0.15);
  for (const [desde, hasta, lado] of ACERAS) {
    cinta("#b7b2a8", desde, hasta, lado, 4.1, 6.5, 0.15);
    cinta("#d6d2c8", desde, hasta, lado, 3.85, 4.1, 0.17);
  }
  for (const lado of [1, -1]) cinta(MARCA, 0, 1360, lado, 3.05, 3.18, 0.165);
  cinta(MARCA, 0, 1360, 1, -0.07, 0.07, 0.165, (s) => s % 6 >= 2);
  // Las dos carreteras que salen del pueblo (BA-131 y EX-202): solo marcas; a los lados, campo sin vallas.
  for (const [id, largo] of [["way/42653262", 516], ["way/212397699", 202]] as const) {
    const otra = (ejes.find((e) => e.id === id)?.pts ?? []) as P[];
    if (otra.length < 2) continue;
    const principal = F.splice(0, F.length, ...otra); // `en` mide sobre F
    for (const lado of [1, -1]) cinta(MARCA, 8, largo, lado, 2.6, 2.73, 0.165, undefined, id);
    cinta(MARCA, 8, largo, 1, -0.06, 0.06, 0.165, (s) => s % 6 >= 2);
    F.splice(0, F.length, ...principal);
  }

  // Fachadas: la primera pared que se encuentra mirando desde la carretera.
  const fachada = (s: number, lado: number) => {
    const o = en(s, lado, 0), fin = en(s, lado, 30), rx = fin[0] - o[0], rz = fin[1] - o[1];
    let mejor: { t: number; a: P; b: P } | null = null;
    for (const v of volumenes) for (const pol of v.niveles[0]) pol[0].forEach((p, i) => {
      const q = pol[0][(i + 1) % pol[0].length], ex = q[0] - p[0], ez = q[1] - p[1], den = rx * ez - rz * ex;
      if (Math.abs(den) < 1e-9) return;
      const t = ((p[0] - o[0]) * ez - (p[1] - o[1]) * ex) / den, k = ((p[0] - o[0]) * rz - (p[1] - o[1]) * rx) / den;
      if (t > 0 && t < 1 && k >= 0 && k <= 1 && (!mejor || t < mejor.t)) mejor = { t, a: [p[0], p[1]], b: [q[0], q[1]] };
    });
    if (!mejor) return null;
    let { a, b } = mejor as { a: P; b: P };
    if (-(b[1] - a[1]) * (o[0] - a[0]) + (b[0] - a[0]) * (o[1] - a[1]) < 0) [a, b] = [b, a];
    return tramo(a, b);
  };
  const nave = (s: number, lado: number, pared: string, porton: string, remate: string) => {
    const c = fachada(s, lado);
    if (!c || c.largo < 6) return;
    c.caja(pared, c.largo / 2, -0.3, 4, c.largo, 0.08, 0.12);
    c.caja("#8b8c88", c.largo / 2, -0.3, 1.2, c.largo, 0.04, 0.17);
    c.caja(remate, c.largo / 2, 3.65, 0.28, c.largo, 0.5, 0.2);
    const n = Math.max(1, Math.min(3, Math.floor(c.largo / 4)));
    for (let k = 0; k < n; k++) {
      const u = ((k + 0.5) * c.largo) / n, w = Math.min(3, c.largo / n - 0.8);
      c.caja(porton, u, 0, 2.9, w, 0.05, 0.2);
      for (let x = -w / 2 + 0.3; x < w / 2; x += 0.3) c.caja("#1f2123", u + x, 0, 2.9, 0.025, 0.02, 0.23);
    }
  };
  nave(500, 1, "#f1efe8", "#2e3033", "#b9bab5"); // nave blanca con tres portones
  const gris = fachada(735, -1); // nave de remate verde: un portón grande y dos ventanas
  if (gris && gris.largo > 6) {
    const L = gris.largo;
    gris.caja("#c9c8c2", L / 2, -0.3, 4, L, 0.08, 0.12);
    gris.caja("#3f6b4c", L / 2, 3.6, 0.22, L, 0.14, 0.17);
    gris.caja("#8b9094", L / 2, 0, 3, Math.min(3.6, L * 0.4), 0.05, 0.2);
    for (const u of [L * 0.14, L * 0.86]) gris.caja("#2b3238", u, 1.2, 1, 0.9, 0.05, 0.2);
  }
  /** Paño liso que tapa puertas y ventanas genéricas. */
  const pano = (s: number, lado: number, alto: number) => {
    const c = fachada(s, lado);
    if (!c || c.largo < 4) return null;
    c.caja("#f2f1ec", c.largo / 2, -0.3, alto, c.largo, 0.08, 0.14);
    c.caja("#6f7377", c.largo / 2, -0.3, 1.1, c.largo, 0.04, 0.19);
    return c;
  };
  pano(902, -1, 3.1); // muro blanco ciego tras la barandilla
  const reja = pano(358, 1, 4.3); // fachada blanca con una ventana enrejada
  if (reja) {
    const u = reja.largo / 2;
    reja.caja("#39434a", u, 0.95, 1.4, 1.1, 0.04, 0.21);
    for (let x = -0.5; x <= 0.5; x += 0.14) reja.caja("#1f2123", u + x, 0.9, 1.5, 0.025, 0.025, 0.27);
  }
  const casa = fachada(358, -1); // casa de dos plantas con carpintería verde
  if (casa && casa.largo > 5) {
    casa.caja("#eceae3", casa.largo / 2, -0.3, 5.9, casa.largo, 0.08, 0.14);
    casa.caja("#c8c6bf", casa.largo / 2, 2.85, 0.14, casa.largo, 0.12, 0.17);
    const n = Math.max(2, Math.floor(casa.largo / 2.8));
    for (let k = 0; k < n; k++) {
      const u = ((k + 0.5) * casa.largo) / n, puerta = k === 0;
      casa.caja(puerta ? "#6a3f28" : "#2f6b4a", u, puerta ? 0 : 0.6, puerta ? 2.4 : 1.7, 1.05, 0.05, 0.2);
      casa.caja("#2f6b4a", u, 3.5, 1.45, 0.95, 0.05, 0.2);
      for (const y of [3.5, ...(puerta ? [] : [0.6])]) casa.caja("#1f4a33", u, y, puerta || y > 3 ? 1.45 : 1.7, 0.04, 0.02, 0.23);
    }
  }

  /** Lo que la acera levanta sobre el terreno, para pisarla. */
  const alzaEn = (x: number, z: number) => {
    let ac = 0, mejor = { d: Infinity, s: 0, lado: 1 };
    for (let i = 1; i < F.length; i++) {
      const [ax, az] = F[i - 1], vx = F[i][0] - ax, vz = F[i][1] - az, L = Math.hypot(vx, vz);
      const t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (L * L))), d = Math.hypot(x - ax - vx * t, z - az - vz * t);
      if (d < mejor.d) mejor = { d, s: ac + t * L, lado: vx * (z - az) - vz * (x - ax) > 0 ? 1 : -1 };
      ac += L;
    }
    const { d, s, lado } = mejor, en_ = ([desde, hasta, l]: [number, number, 1 | -1]) => lado === l && s >= desde && s <= hasta;
    const sobre = (d >= 3.85 && d <= 6.5 && ACERAS.some(en_)) || (d >= 4.4 && d <= 6.6 && en_(PASEO));
    return sobre && !edificio(x, z) && !enCalle(x, z) ? 0.15 : 0;
  };

  // Señales de orientación del cruce con la EX-202: textos copiados de las reales, dibujados aquí.
  const rotulos: THREE.Mesh[] = [];
  const panel = (lineas: { via: string; fondo: string; nombres: string[]; km?: string }, punta: 1 | -1) => {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 160;
    const g = c.getContext("2d")!;
    const forma = () => { g.beginPath(); const P = [[4, 4], [440, 4], [508, 80], [440, 156], [4, 156]]; P.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](punta > 0 ? x : 512 - x, y)); g.closePath(); };
    forma(); g.fillStyle = "#fbfbf8"; g.fill(); g.lineWidth = 8; g.strokeStyle = "#111"; g.stroke();
    const cx = punta > 0 ? 232 : 280;
    g.fillStyle = lineas.fondo; g.fillRect(cx - 70, 14, 140, 42);
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.font = "700 34px Arial, sans-serif"; g.fillText(lineas.via, cx, 36);
    g.fillStyle = "#111";
    const [uno, dos] = lineas.nombres;
    g.font = `700 ${dos ? 36 : 56}px Arial, sans-serif`;
    g.fillText(uno, cx - (lineas.km ? 30 : 0), dos ? 88 : 108, 340);
    if (dos) { g.font = "700 48px Arial, sans-serif"; g.fillText(dos, cx, 130, 400); }
    if (lineas.km) { g.font = "700 44px Arial, sans-serif"; g.fillText(lineas.km, punta > 0 ? 420 : 470, 108); }
    const mapa = new THREE.CanvasTexture(c);
    mapa.colorSpace = THREE.SRGBColorSpace;
    mapa.anisotropy = 8;
    return material("#ffffff", { map: mapa, transparent: true, alphaTest: 0.5, emissive: new THREE.Color("#ffffff"), emissiveMap: mapa, emissiveIntensity: 0.18, side: THREE.FrontSide });
  };
  /** Cartel en (x, z) cuya cara mira hacia (mx, mz). */
  const cartel = (x: number, z: number, mx: number, mz: number, texto: THREE.Material, u: number, alto: number) => {
    const giro = Math.atan2(mx - x, mz - z), y = suelo(x, z);
    const ex = Math.cos(giro), ez = -Math.sin(giro); // derecha de quien lo mira
    const px = x + ex * u, pz = z + ez * u;
    const cara = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), texto);
    cara.position.set(px, y + alto, pz);
    cara.rotation.y = giro;
    rotulos.push(cara);
    guardar("#8d9297", new THREE.PlaneGeometry(1.86, 0.56).rotateY(giro + Math.PI).translate(px - Math.sin(giro) * 0.01, y + alto, pz - Math.cos(giro) * 0.01));
    for (const d of [-0.6, 0.6]) guardar("#8d9297", new THREE.CylinderGeometry(0.045, 0.045, alto, 8).translate(px + ex * d - Math.sin(giro) * 0.06, y + alto / 2, pz + ez * d - Math.cos(giro) * 0.06));
  };
  const [ex1, ez1] = en(930, -1, 7.2), [mx1, mz1] = en(930, 1, 20); // frente a la salida de la EX-202
  cartel(ex1, ez1, mx1, mz1, panel({ via: "EX-103", fondo: "#d8641c", nombres: ["LLERA", "CASTUERA"] }, -1), -0.97, 1.5);
  cartel(ex1, ez1, mx1, mz1, panel({ via: "EX-103", fondo: "#d8641c", nombres: ["HIGUERA DE LLERENA", "LLERENA"] }, 1), 0.97, 1.5);
  const [ex2, ez2] = en(948, 1, 11), [mx2, mz2] = en(905, -1, 3); // esquina de la EX-202, mirando a quien sale del pueblo
  cartel(ex2, ez2, mx2, mz2, panel({ via: "EX-202", fondo: "#1f7a4d", nombres: ["USAGRE"], km: "16" }, 1), 0, 2.6);
  cartel(ex2, ez2, mx2, mz2, panel({ via: "N-432", fondo: "#c02a20", nombres: ["BADAJOZ"], km: "115" }, 1), 0, 1.95);

  const grupo = new THREE.Group();
  const materiales = new Map<string, THREE.MeshStandardMaterial>();
  for (const [clave, formas] of lotes) {
    const color = clave.split("|")[0];
    grupo.add(new THREE.Mesh(mergeGeometries(formas)!, materiales.get(color) ?? materiales.set(color, material(color)).get(color)!));
  }
  if (rotulos.length) grupo.add(...rotulos);
  grupo.traverse((o) => (o.userData.hito = "carretera"));
  return { grupo, paredes, alzaEn, borde: en, eje: F, ficha: "Bordes de la carretera · Tapias, verjas, quitamiedos y fachadas APROXIMADOS, mirando Street View de marzo de 2026, a ojo" };
}
