/** Coches dibujados en código: carrocería por secciones (curva, con pasos de rueda), cristales inclinados y llantas.
 *  Ejes de aquí: x adelante, origen en el eje trasero, y desde el suelo. No copian ningún modelo comercial. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TIPOS, type Tipo } from "./movimiento.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

/** Interpola una línea dada por puntos [x, y] de x creciente. */
const linea = (puntos: P[], x: number) => {
  const k = puntos.findIndex((p) => p[0] >= x);
  if (k <= 0) return puntos[k === 0 ? 0 : puntos.length - 1][1];
  const [a, b] = [puntos[k - 1], puntos[k]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
};

/** Une secciones (z, y) sucesivas a lo largo de x. `clase(k, x)` dice el material de cada franja. */
function tender(xs: number[], seccion: (x: number) => P[], clases: number, clase: (k: number, x: number) => number) {
  const secciones = xs.map(seccion), n = secciones[0].length, puntos: number[] = [], caras: number[][] = Array.from({ length: clases }, () => []);
  secciones.forEach((s, i) => s.forEach(([z, y]) => puntos.push(xs[i], y, z)));
  for (let i = 0; i < xs.length - 1; i++)
    for (let k = 0; k < n; k++) {
      const a = i * n + k, b = i * n + ((k + 1) % n), c = a + n, d = b + n;
      caras[clase(k, (xs[i] + xs[i + 1]) / 2)].push(a, c, b, b, c, d);
    }
  for (const [i, giro] of [[0, false], [xs.length - 1, true]] as const) // tapas
    for (let k = 1; k < n - 1; k++) caras[0].push(i * n, i * n + (giro ? k + 1 : k), i * n + (giro ? k : k + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(puntos, 3));
  g.setIndex(caras.flat());
  caras.reduce((desde, lista, k) => (g.addGroup(desde, lista.length, k), desde + lista.length), 0);
  g.computeVertexNormals();
  return g;
}

/** Media sección dada de abajo arriba, reflejada para cerrar el contorno. */
const espejo = (media: P[]): P[] => [...media, ...[...media].reverse().slice(1, -1).map(([z, y]): P => [-z, y])];

interface Formas { casco: THREE.BufferGeometry; cabina: THREE.BufferGeometry; negro: THREE.BufferGeometry; cromo: THREE.BufferGeometry; faros: THREE.BufferGeometry; pilotos: THREE.BufferGeometry; delante: number; detras: number }

function formas(tipo: Tipo): Formas {
  const { largo, ancho, alto, batalla, rueda } = TIPOS[tipo];
  const vuelo = (largo - batalla) / 2, x0 = -vuelo, x1 = batalla + vuelo, medio = ancho / 2, R = rueda + 0.07, furgo = tipo === "furgoneta";
  const cintura = furgo ? 1.1 : tipo === "turismo" ? 0.88 : 0.93;
  const perfil: P[] = furgo
    ? [[x0, cintura - 0.02], [batalla + 0.15, cintura], [x1 - 0.3, cintura - 0.2], [x1 - 0.08, cintura - 0.3], [x1, cintura - 0.45]]
    : tipo === "turismo"
      ? [[x0, cintura - 0.14], [x0 + 0.12, cintura - 0.02], [x0 + 0.8, cintura + 0.03], [batalla - 0.3, cintura], [x1 - 0.4, cintura - 0.13], [x1 - 0.08, cintura - 0.22], [x1, cintura - 0.36]]
      : [[x0, cintura - 0.08], [x0 + 0.15, cintura + 0.02], [batalla - 0.25, cintura - 0.02], [x1 - 0.3, cintura - 0.16], [x1 - 0.07, cintura - 0.25], [x1, cintura - 0.4]];
  const anchoEn = (x: number) => medio * (1 - 0.16 * Math.max(0, 1 - (x - x0) / 0.45) ** 2 - 0.2 * Math.max(0, 1 - (x1 - x) / 0.55) ** 2);
  const bajoEn = (x: number) => {
    let y = 0.26 + 0.12 * Math.max(0, 1 - (x - x0) / 0.25, 1 - (x1 - x) / 0.25);
    for (const cx of [0, batalla]) if (Math.abs(x - cx) < R) y = Math.max(y, rueda + Math.sqrt(R * R - (x - cx) ** 2) - 0.02);
    return y;
  };
  const cortes = new Set<number>([x0, x1, ...perfil.map((p) => p[0])]);
  for (let k = 1; k < 40; k++) cortes.add(x0 + (largo * k) / 40);
  for (const cx of [0, batalla]) for (let k = 0; k <= 12; k++) cortes.add(cx - R * Math.cos((k * Math.PI) / 12));
  const casco = tender([...cortes].sort((a, b) => a - b), (x) => {
    const w = anchoEn(x), alta = linea(perfil, x), baja = Math.min(bajoEn(x), alta - 0.1), m = baja + (alta - baja) * 0.55;
    return espejo([[0, baja], [w * 0.93, baja], [w * 0.99, baja + 0.05], [w, m], [w * 0.965, alta - 0.07], [w * 0.88, alta - 0.01], [0, alta + 0.025]]);
  }, 1, () => 0);

  // Cabina: luneta, techo y parabrisas. La franja de la esquina va pintada y hace de montantes.
  const techo = alto - 0.02;
  const cubierta: P[] = furgo
    ? [[x0 + 0.04, techo - 0.12], [x0 + 0.16, techo], [batalla - 0.35, techo], [batalla - 0.1, techo - 0.12], [batalla + 0.5, cintura + 0.01]]
    : tipo === "turismo"
      ? [[x0 + 0.62, cintura + 0.04], [x0 + 1.15, techo - 0.05], [batalla * 0.4, techo], [batalla - 0.95, techo - 0.05], [batalla - 0.22, cintura + 0.01]]
      : [[x0 + 0.08, cintura + 0.04], [x0 + 0.34, techo - 0.08], [x0 + 0.75, techo], [batalla - 0.85, techo - 0.04], [batalla - 0.12, cintura]];
  const [ini, fin] = [cubierta[0][0], cubierta[cubierta.length - 1][0]], pilar = furgo ? batalla - 0.95 : batalla * 0.4;
  const cx = new Set<number>([...cubierta.map((p) => p[0]), pilar - 0.045, pilar + 0.045]);
  for (let k = 1; k < 24; k++) cx.add(ini + ((fin - ini) * k) / 24);
  const cabina = tender([...cx].sort((a, b) => a - b), (x) => {
    const y = linea(cubierta, x), base = linea(perfil, x) - 0.04, h = Math.max(0, Math.min(1, (y - cintura) / (techo - cintura)));
    const abajo = anchoEn(x) * 0.91, arriba = abajo - medio * (furgo ? 0.07 : 0.2) * h;
    return espejo([[0, base], [abajo, base], [arriba, y - 0.07], [arriba - 0.09, y - 0.005], [0, y + 0.02]]);
  }, 2, (k, x) => {
    const n = 8, franja = Math.min(k, n - 1 - k); // simétrica: 1 = lateral, 2 = esquina, 3 = techo
    if (franja === 2) return 0;
    if (franja === 3) return linea(cubierta, x) > techo - 0.09 ? 0 : 1;
    return (furgo && x < pilar) || Math.abs(x - pilar) < 0.046 ? 0 : 1;
  });

  const caja = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const bola = (rx: number, ry: number, rz: number, x: number, y: number, z: number) => new THREE.SphereGeometry(1, 10, 6).scale(rx, ry, rz).translate(x, y, z);
  const morro = linea(perfil, x1 - 0.12), cola = linea(perfil, x0 + 0.08), lados = [-1, 1];
  const negro = mergeGeometries([
    caja(batalla - 2 * R + 0.05, 0.1, ancho - 0.01, batalla / 2, 0.31, 0), // estribos
    caja(largo - 0.3, 0.3, ancho - 0.5, batalla / 2, rueda + 0.04, 0), // interior de los pasos de rueda
    caja(0.1, 0.17, ancho * 0.72, x1 - 0.03, 0.42, 0), caja(0.1, 0.17, ancho * 0.76, x0 + 0.03, 0.42, 0), // paragolpes
    caja(0.04, 0.13, ancho * 0.34, x1 + 0.005, morro - 0.17, 0), // rejilla
    ...lados.flatMap((s) => [
      bola(0.09, 0.075, 0.11, (furgo ? batalla + 0.42 : fin - 0.08), cintura + 0.11, s * (medio + 0.06)), // retrovisores
      caja(0.06, 0.03, medio * 0.24, (furgo ? batalla + 0.42 : fin - 0.08), cintura + 0.08, s * medio * 0.93), // y su pie
      ...[pilar, furgo ? batalla + 0.3 : fin - 0.2].map((x) => caja(0.012, cintura - 0.46, 0.008, x, (cintura + 0.34) / 2, s * anchoEn(x) * 0.997)), // juntas de puerta
    ]),
  ]);
  const cromo = mergeGeometries(lados.map((s) => caja(0.14, 0.03, 0.02, pilar + 0.18, cintura - 0.13, s * medio))); // tiradores
  const faros = mergeGeometries(lados.map((s) => bola(0.035, 0.06, 0.17, x1 - 0.008, morro - 0.09, s * anchoEn(x1) * 0.62)));
  const pilotos = mergeGeometries(lados.map((s) => bola(0.035, 0.11, 0.13, x0 + 0.008, cola - 0.14, s * anchoEn(x0) * 0.74)));
  return { casco, cabina, negro, cromo, faros, pilotos, delante: x1 + 0.03, detras: x0 - 0.03 };
}

function ruedas(r: number) {
  const perfil = ([[r * 0.66, -0.1], [r - 0.045, -0.115], [r, -0.07], [r, 0.07], [r - 0.045, 0.115], [r * 0.66, 0.1]] as P[]).map(([x, y]) => new THREE.Vector2(x, y));
  const goma = new THREE.LatheGeometry(perfil, 22).rotateX(Math.PI / 2);
  const fondo = new THREE.CylinderGeometry(r * 0.67, r * 0.67, 0.14, 20).rotateX(Math.PI / 2);
  const llanta = mergeGeometries([-1, 1].flatMap((s) => [
    new THREE.TorusGeometry(r * 0.62, r * 0.05, 6, 22).translate(0, 0, s * 0.095),
    new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.03, 10).rotateX(Math.PI / 2).translate(0, 0, s * 0.092),
    ...Array.from({ length: 5 }, (_, k) => new THREE.BoxGeometry(r * 0.13, r * 0.52, 0.022).translate(0, r * 0.37, s * 0.086).rotateZ((k * Math.PI * 2) / 5)),
  ]));
  return { goma, fondo, llanta };
}

export function fabricaCoches(material: Material) {
  const mats = new Map<string, THREE.MeshStandardMaterial>(), hechas = new Map<Tipo, Formas>(), hechasRuedas = new Map<number, ReturnType<typeof ruedas>>();
  const mat = (color: string, roughness: number, metalness = 0) =>
    mats.get(color + roughness) ?? mats.set(color + roughness, material(color, { roughness, metalness })).get(color + roughness)!;

  return function coche(tipo: Tipo, color: string, matricula?: THREE.Material) {
    const { ancho, batalla, rueda } = TIPOS[tipo];
    const f = hechas.get(tipo) ?? hechas.set(tipo, formas(tipo)).get(tipo)!;
    const w = hechasRuedas.get(rueda) ?? hechasRuedas.set(rueda, ruedas(rueda)).get(rueda)!;
    const g = new THREE.Group(), carroceria = new THREE.Group();
    const pintura = mat(color, 0.3, 0.3), cristal = mat("#1d2a36", 0.08, 0.6), negro = mat("#202225", 0.7), cromo = mat("#b9bdc2", 0.3, 0.8);
    carroceria.add(new THREE.Mesh(f.casco, pintura), new THREE.Mesh(f.cabina, [pintura, cristal]), new THREE.Mesh(f.negro, negro),
      new THREE.Mesh(f.cromo, cromo), new THREE.Mesh(f.faros, mat("#eef2f4", 0.1, 0.4)), new THREE.Mesh(f.pilotos, mat("#b3241f", 0.25)));
    if (matricula) {
      const placa = new THREE.PlaneGeometry(0.52, 0.112);
      for (const [x, giro] of [[f.delante, Math.PI / 2], [f.detras, -Math.PI / 2]] as const) {
        const o = new THREE.Mesh(placa, matricula);
        o.position.set(x, 0.44, 0);
        o.rotation.y = giro;
        carroceria.add(o);
      }
    }
    g.add(carroceria);
    const cuatro = [0, batalla].flatMap((x) => [-1, 1].map((z) => {
      const direccion = new THREE.Group(), giro = new THREE.Group(); // padre dirige, hijo rueda
      direccion.position.set(x, rueda, z * (ancho / 2 - 0.13));
      giro.add(new THREE.Mesh(w.goma, mat("#141516", 0.95)), new THREE.Mesh(w.fondo, negro), new THREE.Mesh(w.llanta, cromo));
      direccion.add(giro);
      g.add(direccion);
      return { direccion, giro, delantera: x > 0 };
    }));
    return { grupo: g, carroceria, ruedas: cuatro };
  };
}
