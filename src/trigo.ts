/** Trigales de los alrededores. AMBIENTACIÓN: las parcelas se DEDUCEN del color de la ortofoto (tonos pajizos,
 *  lejos de casas, caminos, arbolado y cauce); no es un registro de cultivos. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Rejilla } from "./terreno.ts";

export interface ConfigTrigo { activo: boolean; color: "dorado" | "verde"; altura: number; radio: number; excluir: [number, number, number][]; rastrojos?: number[][][] }
const CELDA = 3, MINIMO = 3000; // m²: las manchas menores no son parcelas
/** Cerca, matas densas con espigas a su tamaño; lejos, ralas y con la espiga engordada para que no parpadee. */
const CAPAS = [
  { paso: 0.55, desde: 0, hasta: 18, tallos: 12, medio: 0.006, largo: 0.09 },
  { paso: 1.25, desde: 18, hasta: 60, tallos: 9, medio: 0.02, largo: 0.14 },
];
const TONOS = { dorado: { tallo: "#d6bd78", espiga: "#eac66a", suelo: "#c9a558" }, verde: { tallo: "#6f8f3e", espiga: "#9bb14f", suelo: "#7f9a45" } };

/** Suelo pajizo o rastrojo: cálido, ni rojo de teja ni verde de copa. */
const pajizo = (r: number, g: number, b: number) => r > 105 && r < 240 && r - b > 28 && r - g >= 0 && r - g < 42 && g - b > 12;

export function crearTrigo(o: {
  config: ConfigTrigo; rejilla: Rejilla; foto: CanvasImageSource; suelo: (x: number, z: number) => number;
  ligero?: boolean; casas: number[][][]; ejes: { ancho: number; pts: number[][] }[]; arboles: { x: number; z: number }[]; enCauce: (x: number, z: number) => boolean;
}) {
  const { config, rejilla: rej } = o;
  const ancho = Math.ceil(((rej.ancho - 1) * rej.paso) / CELDA), alto = Math.ceil(((rej.alto - 1) * rej.paso) / CELDA);
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho; lienzo.height = alto;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(o.foto, 0, 0, ancho, alto);
  const px = ctx.getImageData(0, 0, ancho, alto).data;
  const veto = new Uint8Array(ancho * alto), arbolado = new Uint8Array(ancho * alto);
  const celdas = (x: number, z: number, r: number, f: (k: number) => void) => {
    for (let j = Math.max(0, Math.floor((z - r - rej.z0) / CELDA)); j <= Math.min(alto - 1, Math.floor((z + r - rej.z0) / CELDA)); j++)
      for (let i = Math.max(0, Math.floor((x - r - rej.x0) / CELDA)); i <= Math.min(ancho - 1, Math.floor((x + r - rej.x0) / CELDA)); i++)
        if (Math.hypot(rej.x0 + (i + 0.5) * CELDA - x, rej.z0 + (j + 0.5) * CELDA - z) <= r) f(j * ancho + i);
  };
  const vetar = (x: number, z: number, r: number) => celdas(x, z, r, (k) => (veto[k] = 1));
  const alLargo = (a: number[], b: number[], r: number) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s <= l; s += CELDA) vetar(a[0] + ((b[0] - a[0]) * s) / (l || 1), a[1] + ((b[1] - a[1]) * s) / (l || 1), r);
  };
  for (const a of o.casas) a.forEach((p, i) => { vetar(p[0], p[1], 14); alLargo(p, a[(i + 1) % a.length], 14); });
  for (const e of o.ejes) e.pts.slice(1).forEach((b, i) => alLargo(e.pts[i], b, e.ancho / 2 + 2.5));
  for (const a of o.arboles) { vetar(a.x, a.z, 3.5); celdas(a.x, a.z, 12, (k) => (arbolado[k] = Math.min(9, arbolado[k] + 1))); }
  for (const [x, z, r] of config.excluir) vetar(x, z, r);
  const bruto = Uint8Array.from({ length: ancho * alto }, (_, k) => {
    const x = rej.x0 + ((k % ancho) + 0.5) * CELDA, z = rej.z0 + (Math.floor(k / ancho) + 0.5) * CELDA;
    return !veto[k] && arbolado[k] < 3 && pajizo(px[k * 4], px[k * 4 + 1], px[k * 4 + 2]) && !o.enCauce(x, z) ? 1 : 0;
  });
  // Sin motas sueltas: una celda es trigal si lo es la mayoría de su entorno.
  const mascara = new Uint8Array(ancho * alto);
  for (let j = 1; j < alto - 1; j++) for (let i = 1; i < ancho - 1; i++) {
    let n = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) n += bruto[(j + v) * ancho + i + u];
    if (bruto[j * ancho + i] && n >= 6) mascara[j * ancho + i] = 255;
  }
  const visto = new Uint8Array(ancho * alto);
  for (let k = 0; k < mascara.length; k++) {
    if (!mascara[k] || visto[k]) continue;
    const zona = [k];
    visto[k] = 1;
    for (let n = 0; n < zona.length; n++) for (const v of [zona[n] - 1, zona[n] + 1, zona[n] - ancho, zona[n] + ancho])
      if (mascara[v] && !visto[v]) { visto[v] = 1; zona.push(v); }
    if (zona.length * CELDA * CELDA < MINIMO) for (const v of zona) mascara[v] = 0;
  }
  // Parcelas en rastrojo (foto del pueblo): no llevan espigas, aunque el color de la ortofoto las confunda con trigal.
  const segado = new Uint8Array(ancho * alto);
  const enParcela = (x: number, z: number) => (config.rastrojos ?? []).some((R) => R.reduce((dentro, [ax, az], i) => {
    const [bx, bz] = R[(i + 1) % R.length];
    return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !dentro : dentro;
  }, false));
  for (let k = 0; k < segado.length; k++) {
    const x = rej.x0 + ((k % ancho) + 0.5) * CELDA, z = rej.z0 + (Math.floor(k / ancho) + 0.5) * CELDA;
    if (!enParcela(x, z)) continue;
    mascara[k] = 0;
    if (!veto[k] && !o.enCauce(x, z)) segado[k] = 1;
  }

  const es = (x: number, z: number) => {
    const i = Math.floor((x - rej.x0) / CELDA), j = Math.floor((z - rej.z0) / CELDA);
    return i >= 0 && j >= 0 && i < ancho && j < alto && mascara[j * ancho + i] > 0;
  };

  // Mata de espigas de 1 m de alto (la escala da la altura real).
  const tonos = TONOS[config.color] ?? TONOS.dorado;
  const tri = (pts: number[], color: string) => {
    const g = new THREE.BufferGeometry(), c = new THREE.Color(color), n = pts.length / 3;
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 1, 0]).flat(), 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  const mata = (c: (typeof CAPAS)[number]) => mergeGeometries(Array.from({ length: c.tallos }, (_, i) => {
    const a = i * 2.4, r = c.paso * 0.65 * Math.sqrt((i + 0.5) / c.tallos), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = 0.82 + (i % 4) * 0.06, dx = x * 0.12, dz = z * 0.12, m = c.medio, l = c.largo / 0.75;
    const tx = x + dx, tz = z + dz, ux = -Math.sin(a) * m, uz = Math.cos(a) * m;
    return mergeGeometries([
      tri([x - ux * 0.7, 0, z - uz * 0.7, x + ux * 0.7, 0, z + uz * 0.7, tx, h, tz], tonos.tallo),
      tri([tx - ux, h + l * 0.4, tz - uz, tx, h - l * 0.1, tz, tx + ux, h + l * 0.4, tz + uz,
        tx - ux, h + l * 0.4, tz - uz, tx + ux, h + l * 0.4, tz + uz, tx + dx * 0.4, h + l, tz + dz * 0.4], tonos.espiga),
    ])!;
  }))!;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => { // sin esto, el reverso de cada hoja sale negro
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal *= gl_FrontFacing ? 1.0 : -1.0;");
  };
  const obj = new THREE.Object3D(), matas = new THREE.Group();
  const capas = CAPAS.map((c) => {
    const hasta = Math.min(c.hasta, config.radio), capacidad = Math.ceil((Math.PI * (hasta + c.paso) ** 2) / c.paso ** 2);
    const malla = new THREE.InstancedMesh(mata(c), material, capacidad);
    malla.count = 0;
    malla.frustumCulled = false;
    malla.raycast = () => {};
    matas.add(malla);
    return { ...c, hasta, capacidad, malla };
  });

  const azar = (i: number, j: number, s: number) => {
    const n = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  let cx = Infinity, cz = Infinity;
  /** Solo hay espigas cerca de la cámara; desde el aire basta el color del suelo. */
  const acercar = (camara: THREE.Vector3) => {
    matas.visible = camara.y - o.suelo(camara.x, camara.z) < 60;
    if (!matas.visible || Math.hypot(camara.x - cx, camara.z - cz) < 6) return;
    cx = camara.x; cz = camara.z;
    for (const c of capas) {
      let n = 0;
      for (let j = Math.floor((cz - c.hasta) / c.paso); j <= (cz + c.hasta) / c.paso; j++)
        for (let i = Math.floor((cx - c.hasta) / c.paso); i <= (cx + c.hasta) / c.paso; i++) {
          const x = (i + azar(i, j, 1) * 0.8) * c.paso, z = (j + azar(i, j, 2) * 0.8) * c.paso, d = Math.hypot(x - cx, z - cz);
          if (d >= c.hasta || d < c.desde || n >= c.capacidad || !es(x, z)) continue;
          // En el borde exterior bajan, para que no aparezcan de golpe.
          const h = config.altura * (0.85 + azar(i, j, 3) * 0.3) * (c.hasta === config.radio ? Math.min(1, (c.hasta - d) / 12 + 0.25) : 1);
          obj.position.set(x, o.suelo(x, z), z);
          obj.rotation.set(0, azar(i, j, 4) * 6.28, 0);
          obj.scale.set(1, h, 1);
          obj.updateMatrix();
          c.malla.setMatrixAt(n++, obj.matrix);
        }
      c.malla.count = n;
      c.malla.instanceMatrix.needsUpdate = true;
    }
  };

  /** Rastrojo: cañas cortas sin espiga, fijas, en teselas para descartar las que no se miran. */
  const campo = new THREE.Group();
  const paso = o.ligero ? 1.7 : 0.85, TESELA = 40, teselas = new Map<string, THREE.Matrix4[]>();
  for (let j = 0; j < alto; j++) for (let i = 0; i < ancho; i++) {
    if (!segado[j * ancho + i]) continue;
    const x0 = rej.x0 + i * CELDA, z0 = rej.z0 + j * CELDA;
    for (let v = Math.ceil(z0 / paso); v * paso < z0 + CELDA; v++) for (let u = Math.ceil(x0 / paso); u * paso < x0 + CELDA; u++) {
      const x = (u + azar(u, v, 5) * 0.8) * paso, z = (v + azar(u, v, 6) * 0.8) * paso;
      obj.position.set(x, o.suelo(x, z), z);
      obj.rotation.set(0, azar(u, v, 7) * 6.28, 0);
      obj.scale.set(1, 0.1 + azar(u, v, 8) * 0.1, 1);
      obj.updateMatrix();
      const clave = `${Math.floor(x / TESELA)},${Math.floor(z / TESELA)}`;
      (teselas.get(clave) ?? teselas.set(clave, []).get(clave)!).push(obj.matrix.clone());
    }
  }
  const cana = mergeGeometries(Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4, r = 0.5 * Math.sqrt((i + 0.5) / 9), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const ux = -Math.sin(a) * 0.025, uz = Math.cos(a) * 0.025;
    return tri([x - ux, 0, z - uz, x + ux, 0, z + uz, x * 1.3, 0.7 + (i % 3) * 0.3, z * 1.3], i % 3 ? "#b59f83" : "#cdbb98");
  }))!;
  for (const matrices of teselas.values()) {
    const malla = new THREE.InstancedMesh(cana, material, matrices.length);
    matrices.forEach((m, k) => malla.setMatrixAt(k, m));
    malla.computeBoundingSphere();
    malla.raycast = () => {};
    campo.add(malla);
  }

  /** Tiñe el terreno bajo los trigales, también visibles desde el aire. */
  const textura = new THREE.DataTexture(mascara, ancho, alto, THREE.RedFormat);
  textura.magFilter = textura.minFilter = THREE.LinearFilter;
  textura.needsUpdate = true;
  const tenir = (m: THREE.Material) => {
    const antes = m.onBeforeCompile, clave = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => {
      antes.call(m, s, r);
      Object.assign(s.uniforms, { trigal: { value: textura }, pajizo: { value: new THREE.Color(tonos.suelo) } });
      s.vertexShader = "varying vec2 vTrigal;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vTrigal = ((modelMatrix * vec4(position, 1.0)).xz - vec2(${rej.x0.toFixed(1)}, ${rej.z0.toFixed(1)})) / vec2(${(ancho * CELDA).toFixed(1)}, ${(alto * CELDA).toFixed(1)});`);
      s.fragmentShader = "uniform sampler2D trigal;\nuniform vec3 pajizo;\nvarying vec2 vTrigal;\n" + s.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, pajizo, texture2D(trigal, vTrigal).r * 0.45);");
    };
    m.customProgramCacheKey = () => "trigo|" + clave;
    m.needsUpdate = true;
  };
  /** Campo abierto: lejos de casas, caminos, arbolado y cauce, sea cual sea su color. */
  const abierto = (x: number, z: number) => {
    const i = Math.floor((x - rej.x0) / CELDA), j = Math.floor((z - rej.z0) / CELDA), k = j * ancho + i;
    return i >= 0 && j >= 0 && i < ancho && j < alto && !veto[k] && arbolado[k] < 3;
  };
  return { abierto, matas, campo, material: material as THREE.Material, acercar, tenir, es, hectareas: (mascara.reduce((n, v) => n + (v ? 1 : 0), 0) * CELDA * CELDA) / 10000 };
}
