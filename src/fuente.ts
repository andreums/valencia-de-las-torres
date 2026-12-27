/** Calle de la Fuente, del puente del arroyo hacia el suroeste: empedrado, aceras de barro, la portada del nº 11,
 *  el rótulo de la Casa de la Cultura y los banderines. APROXIMADO (Street View, septiembre 2025; a ojo). */
import * as THREE from "three";
import { marco } from "./hitos";
import { rotulo } from "./barsol";
import { cantos } from "./pilar";
import { crearPaleta } from "./materiales";
import { crearVia } from "./via";

type P = [number, number];
type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Volumen = { niveles: P[][][][] };
type Suelo = (x: number, z: number) => number;

export const FUENTE: P[] = [[-3494.6, 4250], [-3503.1, 4275.8], [-3521.2, 4321.2], [-3539.8, 4357.8], [-3549.7, 4377.4], [-3556.6, 4401.6]];

/** Punto a `s` metros del puente, con la dirección de avance. */
function enCalle(s: number) {
  let i = 0;
  for (; i < FUENTE.length - 2; i++) {
    const L = Math.hypot(FUENTE[i + 1][0] - FUENTE[i][0], FUENTE[i + 1][1] - FUENTE[i][1]);
    if (s <= L) break;
    s -= L;
  }
  const [ax, az] = FUENTE[i], [bx, bz] = FUENTE[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  return { x: ax + dx * s, z: az + dz * s, dx, dz };
}

export function crearFuente(volumenes: Volumen[], suelo: Suelo, material: Material) {
  const grupo = new THREE.Group();
  const largo = FUENTE.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - FUENTE[i][0], p[1] - FUENTE[i][1]), 0);

  // --- Empedrado y aceras, continuos y pegados a las fachadas ---
  const piedras = cantos();
  piedras.wrapS = piedras.wrapT = THREE.RepeatWrapping;
  piedras.anisotropy = 8;
  const losa = crearPaleta()("acera");
  const acera = material("#b7a595", { map: losa.map.clone(), normalMap: losa.normalMap.clone(), roughnessMap: losa.roughnessMap.clone() });
  for (const t of [acera.map!, acera.normalMap!, acera.roughnessMap!]) t.repeat.set(1, 1); // sus UV ya van en repeticiones de 1,2 m
  acera.userData.acabado = "acera";
  const via = crearVia(volumenes, suelo, { eje: FUENTE, acera: [0.85, 0.85], alto: [0.24, 0.24], firme: { alza: 0.2, material: material("#c9c6c0", { map: piedras }), metros: 1.3 }, losa: acera, metrosLosa: 1.2, bordillo: material("#a39a8e") });
  grupo.add(via.grupo);

  /** Fachada del Catastro que mira a la calle más cerca de `s`, en el lado dado (1 = oeste, al bajar desde el puente). */
  const fachadaEn = (s: number, lado: 1 | -1) => {
    const p = enCalle(s), nx = -p.dz * lado, nz = p.dx * lado;
    let mejor: [P, P] | null = null, cerca = 8;
    for (const v of volumenes) for (const pol of v.niveles[0]) pol[0].forEach((a, i) => {
      const b = pol[0][(i + 1) % pol[0].length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const mx = (a[0] + b[0]) / 2 - p.x, mz = (a[1] + b[1]) / 2 - p.z, fuera = mx * nx + mz * nz, avance = mx * p.dx + mz * p.dz;
      if (L < 3 || fuera < 1 || Math.abs((b[0] - a[0]) * p.dx + (b[1] - a[1]) * p.dz) / L < 0.85) return;
      const d = Math.hypot(avance, fuera * 0.6);
      if (d < cerca) { cerca = d; mejor = [a, b]; }
    });
    if (!mejor) return null;
    const [a, b] = mejor as [P, P];
    // Se ordena para que el +z del marco mire a la calle.
    const haciaCalle = -(b[1] - a[1]) * -nx + (b[0] - a[0]) * -nz > 0;
    return marco(haciaCalle ? a : b, haciaCalle ? b : a, suelo, material);
  };

  // --- Portada encalada del nº 11: arco, pilastras, cornisa y balcón corrido ---
  const portada = fachadaEn(96, 1);
  if (portada) {
    const L = portada.largo, u = L / 2, w = Math.min(2.3, L - 1), y = portada.piso(u);
    for (const x of [-1, 1]) {
      portada.caja("#ffffff", u + x * (w / 2 + 0.3), y - 0.3, 0.32, 0.42, 3.5, 0.3);
      portada.caja("#ffffff", u + x * (w / 2 + 0.3), y - 0.3, 0.36, 0.56, 0.8, 0.34);
    }
    portada.caja("#ffffff", u, y, 0.3, w + 0.2, 3.1, 0.1);
    portada.caja("#7a4a28", u, y, 0.37, w - 0.2, 2.35, 0.05);
    portada.poner(new THREE.CircleGeometry(w / 2 - 0.1, 28, 0, Math.PI).scale(1, 0.55, 1), portada.m("#7a4a28"), u, y + 2.35, 0.4);
    portada.poner(new THREE.TorusGeometry(w / 2, 0.13, 8, 28, Math.PI).scale(1, 0.58, 1), portada.m("#ffffff"), u, y + 2.36, 0.42);
    for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += 0.35)
      for (let h = 0.35; h < 2.3; h += 0.45) portada.caja("#2c2018", u + x, y + h, 0.41, 0.06, 0.06, 0.02);
    portada.caja("#ffffff", u, y + 3.2, 0.45, w + 1.5, 0.3, 0.7);
    // El alero medido queda a la altura de la losa: el balcón lleva detrás su propio cuerpo alto con puerta.
    portada.caja("#f4f2ec", u, y + 3.45, 0.14, w + 1.5, 2.05, 0.1);
    portada.caja("#ffffff", u, y + 3.5, 0.2, 1.15, 1.82, 0.04);
    portada.caja("#27323b", u, y + 3.5, 0.23, 0.95, 1.72, 0.02);
    portada.caja("#7a4a28", u, y + 3.5, 0.25, 0.05, 1.72, 0.02);
    portada.caja("#ffffff", u, y + 5.5, 0.18, w + 1.66, 0.14, 0.2);
    portada.caja("#232527", u, y + 4.5, 0.78, w + 1.4, 0.05, 0.05);
    for (let x = -(w + 1.4) / 2; x <= (w + 1.4) / 2; x += 0.14) portada.caja("#232527", u + x, y + 3.5, 0.78, 0.022, 1.02, 0.022);
    grupo.add(portada.grupo);
  }

  // --- Casa de la Cultura: portón de madera y su placa ---
  const cultura = fachadaEn(124, 1);
  if (cultura) {
    const L = cultura.largo, u = L / 2, w = Math.min(2.6, L - 0.6), y = cultura.piso(u);
    cultura.caja("#b8b6b0", u, y, 0.3, w + 0.3, 2.95, 0.08);
    cultura.caja("#a4672f", u, y, 0.36, w, 2.8, 0.05);
    for (let x = -w / 2 + 0.3; x < w / 2; x += 0.45) cultura.caja("#7c4b20", u + x, y + 0.05, 0.4, 0.03, 2.7, 0.02);
    const placa = material("#ffffff", { map: rotulo(640, 200, [["CASA DE LA CULTURA", 62, 54], ["ANTONIO FERNÁNDEZ CASTRO", 142, 40]], "#f4efe2", "#20315c") });
    cultura.poner(new THREE.PlaneGeometry(1.5, 0.47), placa, u, y + 3.35, 0.42);
    grupo.add(cultura.grupo);
  }

  // --- Banderines de lado a lado ---
  const colores = ["#d6453d", "#f0c330", "#3f6fb5", "#e9e6e0", "#4f9a5a"];
  [26, 52, 70, 92, 118, 142].forEach((s, n) => {
    const p = enCalle(s), y = suelo(p.x, p.z) + 4.6;
    for (let k = -8; k <= 8; k++) {
      const lado = k * 0.34, x = p.x - p.dz * lado, z = p.z + p.dx * lado, cae = y - 0.35 * (1 - (k / 8) ** 2);
      const t = new THREE.BufferGeometry();
      t.setAttribute("position", new THREE.Float32BufferAttribute([x + p.dz * 0.11, cae, z - p.dx * 0.11, x - p.dz * 0.11, cae, z + p.dx * 0.11, x, cae - 0.3, z], 3));
      t.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
      t.computeVertexNormals();
      grupo.add(new THREE.Mesh(t, material(colores[(k + 8 + n) % colores.length], { side: THREE.DoubleSide })));
    }
  });

  grupo.traverse((o) => (o.userData.hito = "fuente"));
  return { grupo, alzaEn: via.alzaEn, ficha: "Calle de la Fuente · fachadas y empedrado APROXIMADOS por tramos (Street View, a ojo)" };
}
