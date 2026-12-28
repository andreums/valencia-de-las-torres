/** Geometría y relieve generados por código. AMBIENTACIÓN, no datos: las colinas y encinas de fuera del terreno son
 *  INVENTADAS (no es el relieve real de alrededor), y los surcos, terrones, piedras y matas tampoco están medidos. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Suelo = (x: number, z: number) => number;
export type Rect = { x0: number; z0: number; x1: number; z1: number };

const azar = (i: number, j: number, s: number) => {
  const n = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
/** Ruido de valor entre 0 y 1, siempre el mismo en el mismo sitio. */
function ruido(x: number, z: number, s: number) {
  const i = Math.floor(x), j = Math.floor(z), a = (x - i) ** 2 * (3 - 2 * (x - i)), b = (z - j) ** 2 * (3 - 2 * (z - j));
  return (azar(i, j, s) * (1 - a) + azar(i + 1, j, s) * a) * (1 - b) + (azar(i, j + 1, s) * (1 - a) + azar(i + 1, j + 1, s) * a) * b;
}
const inerte = <T extends THREE.Object3D>(o: T) => { o.raycast = () => {}; return o; };

/** Colinas de horizonte alrededor de las zonas con terreno real, que arrancan de la cota de su borde. */
export function crearColinas(o: { cotaEn: (x: number, z: number) => number | null; zonas: Rect[]; ligero: boolean }) {
  const paso = o.ligero ? 90 : 45, margen = 2400;
  const x0 = Math.min(...o.zonas.map((r) => r.x0)) - margen, x1 = Math.max(...o.zonas.map((r) => r.x1)) + margen;
  const z0 = Math.min(...o.zonas.map((r) => r.z0)) - margen, z1 = Math.max(...o.zonas.map((r) => r.z1)) + margen;
  const nx = Math.ceil((x1 - x0) / paso) + 1, nz = Math.ceil((z1 - z0) / paso) + 1;
  /** Punto del terreno real más próximo: su cota y la distancia. */
  const borde = (x: number, z: number) => {
    let mejor = { d: Infinity, y: 0 };
    for (const r of o.zonas) {
      const px = Math.min(r.x1, Math.max(r.x0, x)), pz = Math.min(r.z1, Math.max(r.z0, z)), d = Math.hypot(x - px, z - pz);
      if (d < mejor.d) mejor = { d, y: o.cotaEn(px, pz) ?? 0 };
    }
    return mejor;
  };
  const alturaEn = (x: number, z: number) => {
    const { d, y } = borde(x, z), t = THREE.MathUtils.smoothstep(d, 60, 900);
    return y - 0.5 + t * (ruido(x / 700, z / 700, 1) * 60 + ruido(x / 230, z / 230, 2) * 18 - 22);
  };
  const pos = new Float32Array(nx * nz * 3), color = new Float32Array(nx * nz * 3), hondo = new Uint8Array(nx * nz);
  const tonos = ["#bda46c", "#a89160", "#8f8a58", "#c4ae7c", "#9a7f58"].map((c) => new THREE.Color(c));
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * paso, z = z0 + j * paso, k = j * nx + i;
      const vecinas = [-1, 0, 1].flatMap((v) => [-1, 0, 1].map((u) => o.cotaEn(x + u * paso, z + v * paso)));
      const conCota = vecinas.filter((v): v is number => v !== null);
      let y: number;
      if (o.cotaEn(x, z) === null) y = alturaEn(x, z);
      else { // bajo el terreno detallado: muy hundido por dentro (no se dibuja), apenas en el borde
        hondo[k] = conCota.length === 9 ? 1 : 0;
        y = Math.min(...conCota) - (hondo[k] ? 3 : 0.5);
      }
      pos.set([x, y, z], k * 3);
      // Mosaico de parcelas: un tono por celda grande y algo de grano.
      const c = tonos[Math.floor(azar(Math.floor((x + z * 0.3) / 190), Math.floor((z - x * 0.2) / 150), 3) * tonos.length)];
      const g = 0.92 + ruido(x / 60, z / 60, 4) * 0.16;
      color.set([c.r * g, c.g * g, c.b * g], k * 3);
    }
  const idx: number[] = [];
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      for (const t of [[a, c, b], [b, c, d]]) if (!t.every((k) => hondo[k])) idx.push(...t);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const grupo = new THREE.Group();
  grupo.add(inerte(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))));

  // Encinas sueltas y en manchas.
  const copa = new THREE.IcosahedronGeometry(1, o.ligero ? 0 : 1).scale(1, 0.7, 1).translate(0, 0.8, 0);
  const cuantas = o.ligero ? 900 : 3200, obj = new THREE.Object3D();
  const encinas = inerte(new THREE.InstancedMesh(copa, new THREE.MeshStandardMaterial({ color: "#4f5c34", roughness: 1, flatShading: true }), cuantas));
  let n = 0;
  for (let k = 0; n < cuantas && k < cuantas * 8; k++) {
    const x = x0 + azar(k, 1, 5) * (x1 - x0), z = z0 + azar(k, 2, 5) * (z1 - z0);
    if (borde(x, z).d < 160 || o.cotaEn(x, z) !== null || ruido(x / 320, z / 320, 6) < 0.52) continue;
    const r = 2.5 + azar(k, 3, 5) * 2.5;
    obj.position.set(x, alturaEn(x, z) - 0.8, z);
    obj.rotation.set(0, azar(k, 4, 5) * 6.28, 0);
    obj.scale.setScalar(r);
    obj.updateMatrix();
    encinas.setMatrixAt(n++, obj.matrix);
  }
  encinas.count = n;
  grupo.add(encinas);
  return grupo;
}

/** Suelo de campo cerca de la cámara: surcos y terrones DESPLAZADOS en la geometría, piedras y matas secas. */
export function crearCampo(o: {
  suelo: Suelo; abierto: (x: number, z: number) => boolean; sembrado: (x: number, z: number) => boolean;
  terreno: THREE.MeshStandardMaterial; uv: (g: THREE.BufferGeometry) => void; ligero: boolean;
}) {
  const grupo = new THREE.Group(), cache = new Map<number, boolean>();
  const abierto = (x: number, z: number) => { // la prueba es cara: una vez por metro cuadrado
    const k = Math.floor(x) * 100000 + Math.floor(z);
    let v = cache.get(k);
    if (v === undefined) cache.set(k, (v = o.abierto(Math.floor(x) + 0.5, Math.floor(z) + 0.5)));
    return v;
  };

  // --- Desplazamiento: rejilla densa pegada a la cámara (en las Quest no: triángulos y tirones) ---
  const PASO = 0.3, RADIO = 24, N = Math.round((RADIO * 2) / PASO) + 1;
  let parche: THREE.Mesh | null = null, indices: Uint32Array, vale: Uint8Array;
  if (!o.ligero) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * N * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(N * N * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(N * N * 2), 2));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * N * 3).fill(0.7), 3));
    indices = new Uint32Array((N - 1) * (N - 1) * 6);
    g.setIndex(new THREE.BufferAttribute(indices, 1));
    vale = new Uint8Array(N * N);
    parche = inerte(new THREE.Mesh(g, o.terreno));
    parche.frustumCulled = false;
    grupo.add(parche);
  }
  /** Surcos cada 1,5 m, algo torcidos, y terrones encima. Entre 0 y unos 14 cm. */
  const desplazamiento = (x: number, z: number) => {
    const surco = (0.5 + 0.5 * Math.cos(((x * 0.82 + z * 0.57 + ruido(x / 6, z / 6, 7) * 0.8) * Math.PI * 2) / 1.5)) ** 1.6;
    return surco * 0.085 + ruido(x / 0.75, z / 0.75, 8) ** 2 * 0.045 + ruido(x / 0.33, z / 0.33, 9) * 0.015;
  };
  const rehacer = (cx: number, cz: number) => {
    const g = parche!.geometry, pos = g.getAttribute("position") as THREE.BufferAttribute;
    const ox = Math.round(cx / PASO) * PASO - RADIO, oz = Math.round(cz / PASO) * PASO - RADIO;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = ox + i * PASO, z = oz + j * PASO, k = j * N + i, lejos = Math.hypot(x - cx, z - cz);
        vale[k] = lejos < RADIO && abierto(x, z) ? 1 : 0;
        // En el borde (de la rejilla o de la parcela) baja hasta el terreno.
        const orilla = vale[k] && abierto(x + 1, z) && abierto(x - 1, z) && abierto(x, z + 1) && abierto(x, z - 1) ? 1 : 0;
        const apagar = 1 - THREE.MathUtils.smoothstep(lejos, RADIO * 0.55, RADIO);
        pos.setXYZ(k, x, o.suelo(x, z) + 0.006 + (vale[k] ? desplazamiento(x, z) * apagar * orilla : 0), z);
      }
    let n = 0;
    for (let j = 0; j < N - 1; j++)
      for (let i = 0; i < N - 1; i++) {
        const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
        if (vale[a] && vale[b] && vale[c] && vale[d]) { indices.set([a, c, b, b, c, d], n); n += 6; }
      }
    g.setDrawRange(0, n);
    g.index!.needsUpdate = pos.needsUpdate = true;
    o.uv(g);
    g.computeVertexNormals();
  };

  // --- Piedras y matas secas, generadas y repetidas por instancias ---
  const piedra = (semilla: number) => {
    const g = new THREE.IcosahedronGeometry(1, o.ligero ? 0 : 1), p = g.getAttribute("position"), v = new THREE.Vector3();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      // El ruido depende de la posición: los vértices repetidos se mueven igual y la piedra no se abre.
      v.multiplyScalar(0.65 + ruido(v.x * 2.3 + v.y * 1.7, v.z * 2.3 - v.y, semilla) * 0.7);
      p.setXYZ(k, v.x, v.y * 0.55, v.z);
    }
    g.computeVertexNormals();
    return g;
  };
  const mata = mergeGeometries(Array.from({ length: 14 }, (_, i) => {
    const a = i * 2.4, r = 0.45 * Math.sqrt((i + 0.5) / 14), x = Math.cos(a) * r, z = Math.sin(a) * r, ux = -Math.sin(a) * 0.05, uz = Math.cos(a) * 0.05;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([x - ux, 0, z - uz, x + ux, 0, z + uz, x * 2, 0.6 + (i % 4) * 0.14, z * 2], 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    return g;
  }))!;
  const roca = new THREE.MeshStandardMaterial({ color: "#a39a8a", roughness: 1, flatShading: true });
  const seco = new THREE.MeshStandardMaterial({ color: "#8d8a52", roughness: 1, side: THREE.DoubleSide });
  const radio = o.ligero ? 16 : 34, celda = 1.7, capacidad = Math.ceil((radio * 2) / celda) ** 2;
  const capas = [
    { g: piedra(11), m: roca, desde: 0, hasta: 0.05, alto: [0.04, 0.11] },
    { g: piedra(12), m: roca, desde: 0.05, hasta: 0.09, alto: [0.06, 0.2] },
    ...(o.ligero ? [] : [{ g: mata, m: seco, desde: 0.09, hasta: 0.13, alto: [0.15, 0.35] }]),
  ].map((c) => {
    const malla = inerte(new THREE.InstancedMesh(c.g, c.m, capacidad));
    malla.frustumCulled = false;
    malla.count = 0;
    grupo.add(malla);
    return { ...c, malla };
  });
  const obj = new THREE.Object3D();
  const sembrar = (cx: number, cz: number) => {
    const cuenta = capas.map(() => 0);
    for (let j = Math.floor((cz - radio) / celda); j <= (cz + radio) / celda; j++)
      for (let i = Math.floor((cx - radio) / celda); i <= (cx + radio) / celda; i++) {
        const suerte = azar(i, j, 13), c = capas.findIndex((c) => suerte >= c.desde && suerte < c.hasta);
        if (c < 0) continue;
        const x = (i + azar(i, j, 14)) * celda, z = (j + azar(i, j, 15)) * celda;
        if (Math.hypot(x - cx, z - cz) >= radio || cuenta[c] >= capacidad || !abierto(x, z) || o.sembrado(x, z)) continue;
        const [min, max] = capas[c].alto, t = min + (max - min) * azar(i, j, 16) ** 2;
        obj.position.set(x, o.suelo(x, z) + 0.04, z);
        obj.rotation.set(0, azar(i, j, 17) * 6.28, 0);
        obj.scale.setScalar(t);
        obj.updateMatrix();
        capas[c].malla.setMatrixAt(cuenta[c]++, obj.matrix);
      }
    capas.forEach((c, k) => { c.malla.count = cuenta[k]; c.malla.instanceMatrix.needsUpdate = true; });
  };

  let x = Infinity, z = Infinity;
  /** Se rehace al avanzar unos metros; desde el aire no hace falta. */
  const acercar = (camara: THREE.Vector3) => {
    grupo.visible = camara.y - o.suelo(camara.x, camara.z) < 25;
    if (parche) parche.visible = !!o.terreno.map; // sin ortofoto el terreno va por colores: no se superpone
    if (!grupo.visible || Math.hypot(camara.x - x, camara.z - z) < 4) return;
    x = camara.x; z = camara.z;
    if (cache.size > 200000) cache.clear();
    if (parche) rehacer(x, z);
    sembrar(x, z);
  };
  return { grupo, acercar };
}
