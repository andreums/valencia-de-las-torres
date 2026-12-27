import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface Arbol {
  id: string; x: number; z: number; altura: number; copa: number; especie?: string; coincideLidar?: string;
  fuente: "osm" | "osm_hilera" | "lidar" | "vista"; certeza: "cartografiado" | "estimado" | "inferido" | "ajustado";
  origenAltura: string; origenCopa: string; revisar: string[];
}
export type ModoArboles = "cartografiados" | "todos" | "origen" | "no";

/** Color por procedencia en el modo de depuración. */
const ORIGEN = { cartografiado: "#2f7de1", estimado: "#e1a32f", inferido: "#c24fd0", ajustado: "#e14b3b" };

/** Número 0–1 reproducible a partir del ID (FNV-1a). */
function azar(id: string, sal: number) {
  let h = 2166136261 ^ sal;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** Generador reproducible para dibujar texturas y formas (mulberry32). */
function semilla(s: number) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function textura(lado: number, pintar: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = lado;
  pintar(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ramillete de hojas en tonos claros: el color del árbol lo pone la instancia. */
const hojas = () => textura(256, (g) => {
  const r = semilla(7);
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 108;
    const tono = 150 + Math.floor(r() * 105);
    g.fillStyle = `rgb(${tono - 18},${tono},${tono - 34})`;
    g.beginPath();
    g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 7 + r() * 8, 3 + r() * 4, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
});

const corteza = () => textura(128, (g) => {
  const r = semilla(3);
  g.fillStyle = "#7d6750";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = r() < 0.55 ? "rgba(40,28,18,.45)" : "rgba(190,170,140,.35)";
    g.fillRect(r() * 128, r() * 128, 1 + r() * 3, 6 + r() * 22);
  }
});

const sombra = () => textura(128, (g) => {
  const d = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  d.addColorStop(0, "rgba(0,0,0,.55)");
  d.addColorStop(0.65, "rgba(0,0,0,.3)");
  d.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
});

/** Copa de planos con hojas repartidos en varios grupos; cabe aproximadamente en una caja de lado 1. */
function geometriaCopa(sal: number, grupos: number, porGrupo: number, achatar: number) {
  const r = semilla(sal), planos: THREE.BufferGeometry[] = [];
  const centros = Array.from({ length: grupos }, (_, k) => {
    const a = k * 2.4 + r(), y = (k / (grupos - 1) - 0.5) * 0.62, radio = 0.27 * Math.sqrt(1 - (y / 0.45) ** 2);
    return new THREE.Vector3(Math.cos(a) * radio, y * achatar, Math.sin(a) * radio);
  });
  centros.push(new THREE.Vector3(0, 0, 0));
  const v = new THREE.Vector3(), fuera = new THREE.Vector3();
  for (const c of centros)
    for (let i = 0; i < porGrupo; i++) {
      const p = new THREE.PlaneGeometry(0.34, 0.34);
      p.rotateX((r() - 0.5) * Math.PI * 0.45).rotateY(r() * Math.PI * 2);
      v.set(r() - 0.5, (r() - 0.5) * achatar, r() - 0.5).multiplyScalar(0.3).add(c);
      p.translate(v.x, v.y, v.z);
      // Normales hacia fuera desde el centro de la copa: luz suave de volumen, no de cartones.
      const pos = p.getAttribute("position"), n = p.getAttribute("normal"), sombreado = new Float32Array(pos.count * 3);
      for (let k = 0; k < pos.count; k++) {
        fuera.fromBufferAttribute(pos, k);
        const luz = Math.min(1, Math.max(0.55, 0.82 + fuera.y * 0.55 + Math.hypot(fuera.x, fuera.z) * 0.25));
        sombreado.set([luz, luz, luz], k * 3); // interior y bajos más oscuros
        fuera.y += 0.25;
        fuera.normalize();
        n.setXYZ(k, fuera.x, fuera.y, fuera.z);
      }
      p.setAttribute("color", new THREE.BufferAttribute(sombreado, 3));
      planos.push(p);
    }
  return mergeGeometries(planos);
}

/** Tronco de altura 1 y radio 1 en la base, con tres ramas que se abren hacia la copa. */
function geometriaTronco() {
  const tronco = new THREE.CylinderGeometry(0.62, 1, 1, 7, 1, true).translate(0, 0.5, 0);
  const ramas = [0, 1, 2].map((k) => new THREE.CylinderGeometry(0.16, 0.42, 0.5, 5, 1, true)
    .translate(0, 0.25, 0).rotateZ(0.5 + k * 0.08).scale(2.6, 1, 2.6).rotateY((k * Math.PI * 2) / 3).translate(0, 0.7 + k * 0.07, 0));
  return mergeGeometries([tronco, ...ramas]);
}

/** Tres siluetas genéricas. NO representan especies: se reparten por ID para que no se repitan. */
const FORMAS = [
  { grupos: 7, porGrupo: 15, achatar: 1 },
  { grupos: 6, porGrupo: 16, achatar: 0.75 },
  { grupos: 9, porGrupo: 12, achatar: 1.15 },
];

/** Árboles instanciados: un tronco, tres copas y las sombras. */
export function crearArboles(lista: Arbol[], cota: (x: number, z: number) => number | null) {
  const validos = lista.filter((a) => cota(a.x, a.z) !== null);
  const grupo = new THREE.Group();
  const n = Math.max(1, validos.length);
  const troncos = new THREE.InstancedMesh(geometriaTronco(), new THREE.MeshStandardMaterial({ map: corteza() }), n);
  const matCopa = new THREE.MeshStandardMaterial({ map: hojas(), alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true });
  // Sin esto, el reverso de cada plano invierte la normal y media copa queda a oscuras.
  matCopa.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n  normal *= gl_FrontFacing ? 1.0 : -1.0;");
  };
  const copas = FORMAS.map((f, k) => new THREE.InstancedMesh<THREE.BufferGeometry>(geometriaCopa(11 + k, f.grupos, f.porGrupo, f.achatar), matCopa, n));
  const sombras = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: sombra(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), n);
  sombras.raycast = () => {}; // tocar la sombra es tocar el suelo
  grupo.add(troncos, ...copas, sombras);
  let visibles: Arbol[] = [];
  let porCopa: Arbol[][] = copas.map(() => []);
  const o = new THREE.Object3D(), color = new THREE.Color(), arriba = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3();

  const modo = (m: ModoArboles) => {
    visibles = m === "no" ? [] : validos.filter((a) => m !== "cartografiados" || a.certeza !== "inferido");
    porCopa = copas.map(() => []);
    visibles.forEach((a, i) => {
      const y = cota(a.x, a.z)!;
      const ancho = a.copa * (0.9 + azar(a.id, 1) * 0.2);
      const altoCopa = Math.min(a.altura * 0.72, Math.max(a.altura * 0.5, ancho));
      const base = a.altura - altoCopa; // donde arranca la copa
      const radio = Math.min(0.4, 0.06 + a.altura * 0.022);
      o.quaternion.setFromAxisAngle(arriba, azar(a.id, 2) * Math.PI * 2);
      o.position.set(a.x, y - 0.1, a.z); // 10 cm enterrado: sin luz bajo el tronco en pendiente
      o.scale.set(radio, base + altoCopa * 0.25 + 0.1, radio);
      o.updateMatrix();
      troncos.setMatrixAt(i, o.matrix);

      const k = Math.floor(azar(a.id, 5) * copas.length) % copas.length;
      o.position.set(a.x, y + base + altoCopa / 2, a.z);
      o.scale.set(ancho, altoCopa, ancho);
      o.updateMatrix();
      const j = porCopa[k].push(a) - 1;
      copas[k].setMatrixAt(j, o.matrix);
      if (m === "origen") color.set(ORIGEN[a.certeza]);
      else color.setHSL(0.2 + azar(a.id, 3) * 0.09, 0.28 + azar(a.id, 6) * 0.14, 0.25 + azar(a.id, 4) * 0.1);
      copas[k].setColorAt(j, color);

      // Sombra tumbada sobre la pendiente local.
      const d = 1.5, h = (x: number, z: number) => cota(x, z) ?? y;
      normal.set(h(a.x - d, a.z) - h(a.x + d, a.z), 2 * d, h(a.x, a.z - d) - h(a.x, a.z + d)).normalize();
      o.quaternion.setFromUnitVectors(arriba, normal);
      o.position.set(a.x, y + 0.16, a.z); // sobre calzadas (máx. 0,14)
      o.scale.set(ancho * 1.15, 1, ancho * 1.15);
      o.updateMatrix();
      sombras.setMatrixAt(i, o.matrix);
    });
    const cuantos = [visibles.length, ...porCopa.map((l) => l.length), visibles.length];
    [troncos, ...copas, sombras].forEach((malla, k) => {
      malla.count = cuantos[k];
      malla.visible = cuantos[k] > 0;
      malla.instanceMatrix.needsUpdate = true;
      if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
      malla.computeBoundingSphere();
    });
  };

  const en = (objeto: THREE.Object3D, i?: number) => {
    if (i === undefined) return undefined;
    if (objeto === troncos) return visibles[i];
    const k = copas.indexOf(objeto as THREE.InstancedMesh<THREE.BufferGeometry>);
    return k < 0 ? undefined : porCopa[k][i];
  };
  const num = (v: number) => v.toLocaleString("es-ES");
  const POSICION = { cartografiado: "cartografiada en OpenStreetMap, sin verificar en campo", estimado: "ESTIMADA a lo largo de una hilera de OpenStreetMap",
    inferido: "INFERIDA del LiDAR (centro de la copa, no del tronco)", ajustado: "fijada a mano en los ajustes" };
  const ficha = (a: Arbol) => `Árbol${a.especie ? ` · ${a.especie}` : ""} · posición ${a.fuente === "vista" ? "ESTIMADA a ojo (Street View)" : POSICION[a.certeza]} · altura ${num(a.altura)} m (${a.origenAltura}) · copa ${num(a.copa)} m (${a.origenCopa})${a.revisar.length ? ` · REVISAR: ${a.revisar.join(", ")}` : ""} · ${a.id}`;

  return { grupo, modo, en, ficha, materialCopa: matCopa as THREE.Material, todos: validos, get visibles() { return visibles; } };
}
