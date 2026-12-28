/** Cubiertas inclinadas a dos aguas con teja árabe. Forma APROXIMADA: el Catastro no describe las cubiertas. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type P = [number, number];
const ANCHO_CRUJIA = 11, PENDIENTE = 0.36, SUBIDA_MAX = 1.5, ALERO = 0.28;
const TINTES = ["#ffffff", "#f3ded0", "#e4c3b0", "#d5b4a2", "#ffe6d2", "#eed2c0"].map((c) => new THREE.Color(c));

/** Teja árabe: canales verticales y solapes; 256 px = 2 m. */
export function texturaTejas() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const tonos = ["#b9573a", "#c4633f", "#a94f36", "#cf7048", "#b05a40"];
  for (let col = 0; col < 8; col++)
    for (let fila = 0; fila < 5; fila++) {
      const x = col * 32, y = fila * 51.2;
      g.fillStyle = tonos[(col * 7 + fila * 3) % tonos.length];
      g.fillRect(x, y, 32, 52);
      const luz = g.createLinearGradient(x, 0, x + 32, 0); // lomo de la teja y canal en sombra
      luz.addColorStop(0, "rgba(40,10,0,.55)"); luz.addColorStop(0.35, "rgba(255,220,190,.28)");
      luz.addColorStop(0.7, "rgba(0,0,0,0)"); luz.addColorStop(1, "rgba(40,10,0,.55)");
      g.fillStyle = luz; g.fillRect(x, y, 32, 52);
      g.fillStyle = "rgba(35,10,0,.5)"; g.fillRect(x + 2, y + 47, 28, 4); // solape
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.channel = 1; // usa uv1: uv queda para la ortofoto
  return t;
}

/** Añade las coordenadas de teja y el tinte a una geometría de cubierta ya hecha (la iglesia). */
export function vestir(g: THREE.BufferGeometry) {
  const p = g.getAttribute("position"), uv = new Float32Array(p.count * 2);
  for (let k = 0; k < p.count; k++) { uv[k * 2] = p.getX(k) / 2; uv[k * 2 + 1] = p.getZ(k) / 2; }
  g.setAttribute("uv1", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  return g;
}

/** Corta un polígono convexo por v = corte. */
function partir(poligono: P[], v: (p: P) => number, corte: number): P[][] {
  const bajo: P[] = [], alto: P[] = [];
  poligono.forEach((a, i) => {
    const b = poligono[(i + 1) % poligono.length], da = v(a) - corte, db = v(b) - corte;
    if (da <= 0) bajo.push(a);
    if (da >= 0) alto.push(a);
    if (da * db < 0) {
      const k = da / (da - db), m: P = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      bajo.push(m); alto.push(m);
    }
  });
  return [bajo, alto].filter((q) => q.length > 2);
}

/** `eje` es la dirección del caballete (la de la calle más próxima). Devuelve la cubierta y los hastiales. */
export interface Obra {
  /** ¿El lado con punto medio (x,z) y normal (nx,nz) hacia fuera da a la calle? */
  daACalle: (x: number, z: number, nx: number, nz: number) => boolean;
  suelo: (x: number, z: number) => number;
}

export function tejado(anillos: P[][], y: number, eje: P, semilla: number, obra: Obra) {
  const [ux, uz] = eje, u = (p: P) => p[0] * ux + p[1] * uz, v = (p: P) => -p[0] * uz + p[1] * ux;
  const vs = anillos[0].map(v), v0 = Math.min(...vs), fondo = Math.max(...vs) - v0;
  const area = Math.abs(THREE.ShapeUtils.area(anillos[0].map((p) => new THREE.Vector2(...p))));
  const crujias = Math.max(1, Math.ceil(fondo / ANCHO_CRUJIA)), ancho = fondo / crujias;
  const subida = area < 12 || fondo < 2.5 ? 0 : Math.min(SUBIDA_MAX, (ancho / 2) * PENDIENTE);
  const cortes = subida ? Array.from({ length: crujias * 2 - 1 }, (_, i) => v0 + ((i + 1) * ancho) / 2) : [];
  /** Altura sobre el alero: sube hasta el centro de cada crujía. */
  const h = (p: P) => {
    if (!subida) return 0;
    const d = Math.min(fondo, Math.max(0, v(p) - v0)) % ancho;
    return (subida * Math.min(d, ancho - d)) / (ancho / 2);
  };

  const pos: number[] = [], uv: number[] = [], apoyosAdorno: [number, number, number][] = [];
  const punto = (p: P, alto: number, t = v(p)) => { pos.push(p[0], alto, p[1]); uv.push(u(p) / 2, t / 2); };
  const [contorno, ...huecos] = anillos.map((a) => a.map((p) => new THREE.Vector2(...p)));
  const todos = [contorno, ...huecos].flat();
  for (const tri of THREE.ShapeUtils.triangulateShape(contorno, huecos)) {
    let trozos: P[][] = [tri.map((i) => [todos[i].x, todos[i].y] as P)];
    for (const corte of cortes) trozos = trozos.flatMap((t) => partir(t, v, corte));
    for (const t of trozos) { // centro de cada trozo: seguro que está sobre la cubierta
      const c: P = [t.reduce((s, p) => s + p[0], 0) / t.length, t.reduce((s, p) => s + p[1], 0) / t.length];
      apoyosAdorno.push([c[0], y + h(c), c[1]]);
    }
    for (const t of trozos)
      for (let i = 2; i < t.length; i++) for (const p of [t[0], t[i - 1], t[i]]) punto(p, y + h(p));
  }

  const hastiales: number[] = [], tubos: Tubo[] = [];
  let bajante = false;
  anillos.forEach((anillo, n) => {
    const giro = Math.sign(THREE.ShapeUtils.area(anillo.map((p) => new THREE.Vector2(...p)))) * (n ? -1 : 1);
    anillo.forEach((a, i) => {
      const b = anillo[(i + 1) % anillo.length];
      const largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (largo < 0.05) return;
      const ks = [0, ...cortes.map((c) => (c - v(a)) / (v(b) - v(a))).filter((k) => k > 0 && k < 1), 1].sort((x, z) => x - z);
      for (let j = 1; j < ks.length; j++) {
        const p: P = [a[0] + (b[0] - a[0]) * ks[j - 1], a[1] + (b[1] - a[1]) * ks[j - 1]];
        const q: P = [a[0] + (b[0] - a[0]) * ks[j], a[1] + (b[1] - a[1]) * ks[j]];
        if (h(p) > 0.02 || h(q) > 0.02)
          hastiales.push(p[0], y, p[1], q[0], y, q[1], q[0], y + h(q), q[1], p[0], y, p[1], q[0], y + h(q), q[1], p[0], y + h(p), p[1]);
      }
      // Alero: solo en los lados paralelos al caballete que quedan a la altura del muro.
      if (subida && h(a) < 0.25 && h(b) < 0.25) {
        const fx = ((b[1] - a[1]) / largo) * giro * ALERO, fz = (-(b[0] - a[0]) / largo) * giro * ALERO;
        const c: P = [a[0] + fx, a[1] + fz], d: P = [b[0] + fx, b[1] + fz];
        for (const [p, alto] of [[a, y + h(a)], [b, y + h(b)], [d, y - 0.09], [a, y + h(a)], [d, y - 0.09], [c, y - 0.09]] as [P, number][]) punto(p, alto);
        // Canalón de zinc en los aleros de la calle, con una bajante por paño.
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        if (largo > 1.5 && h(a) < 0.05 && h(b) < 0.05 && obra.daACalle(mx, mz, fx / ALERO, fz / ALERO)) {
          tubos.push({ de: [c[0], y - 0.13, c[1]], a: [d[0], y - 0.13, d[1]], radio: 0.075 });
          if (!bajante) {
            bajante = true;
            const x = a[0] + fx * 0.3 + ((b[0] - a[0]) / largo) * 0.15, z = a[1] + fz * 0.3 + ((b[1] - a[1]) / largo) * 0.15;
            tubos.push({ de: [x, obra.suelo(x, z) + 0.15, z], a: [x, y - 0.13, z], radio: 0.05 });
          }
        }
      }
    });
  });

  const geometria = (datos: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(datos, 3));
    g.computeVertexNormals();
    return g;
  };
  const cubierta = geometria(pos), tinte = TINTES[semilla % TINTES.length];
  cubierta.setAttribute("uv1", new THREE.Float32BufferAttribute(uv, 2));
  cubierta.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => tinte.toArray()).flat(), 3));
  const muro = hastiales.length ? geometria(hastiales) : null;
  muro?.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((hastiales.length / 3) * 2).fill(0.1), 2));
  // Como mucho una chimenea, una antena y una parabólica por paño grande, siempre en el mismo sitio.
  const adornos: Adorno[] = [];
  const azar = (n: number) => { const s = Math.sin(semilla * 12.9898 + n * 78.233) * 43758.5453; return s - Math.floor(s); };
  if (area > 25)
    ([["chimenea", 0.4], ["antena", 0.5], ["parabolica", 0.22]] as const).forEach(([tipo, prob], n) => {
      if (azar(n) < prob) adornos.push({ tipo, en: apoyosAdorno[Math.floor(azar(n + 10) * apoyosAdorno.length)], azar: azar(n + 20) });
    });
  return { cubierta, muro, adornos, tubos };
}

export interface Tubo { de: [number, number, number]; a: [number, number, number]; radio: number }
export interface Adorno { tipo: "chimenea" | "antena" | "parabolica"; en: [number, number, number]; azar: number }

/** Chimeneas, antenas y parabólicas instanciadas. INVENTADAS: dan el aspecto de los tejados, no el de cada casa. */
export function crearAdornos(lista: Adorno[], tubos: Tubo[], material: (color: string) => THREE.MeshStandardMaterial) {
  const barra = (r: number, largo: number, x: number, y: number, z: number, tumbada = false) => {
    const g = new THREE.CylinderGeometry(r, r, largo, 6);
    if (tumbada) g.rotateZ(Math.PI / 2);
    return g.translate(x, y, z);
  };
  const caja = (a: number, b: number, c: number, y: number) => new THREE.BoxGeometry(a, b, c).translate(0, y, 0);
  // Cada modelo arranca algo por debajo de su apoyo para no flotar sobre el faldón.
  const mastil: THREE.BufferGeometry[] = [barra(0.025, 2.4, 0, 1, 0), barra(0.015, 1.2, 0, 2.1, 0, true)];
  for (let k = 0; k < 7; k++) mastil.push(new THREE.BoxGeometry(0.02, 0.02, 0.55 - k * 0.04).translate(-0.55 + k * 0.18, 2.1, 0));
  // Parabólica mirando a +z (sur), inclinada hacia arriba.
  const plato = new THREE.CylinderGeometry(0.38, 0.38, 0.04, 20).rotateX(Math.PI / 2).rotateX(-0.6).translate(0, 0.75, 0.05);
  const modelos: [Adorno["tipo"], THREE.BufferGeometry, string][] = [
    ["chimenea", caja(0.55, 1, 0.55, 0.25), "#eceae4"],
    ["chimenea", mergeGeometries([caja(0.72, 0.12, 0.72, 0.8), caja(0.3, 0.3, 0.3, 0.98)]), "#a9563a"],
    ["antena", mergeGeometries(mastil), "#5b5f66"],
    ["parabolica", plato, "#e8e8e6"],
    ["parabolica", mergeGeometries([barra(0.025, 1.1, 0, 0.3, -0.06), barra(0.012, 0.5, 0, 0.62, 0.28)]), "#5b5f66"],
  ];
  const grupo = new THREE.Group(), o = new THREE.Object3D();
  for (const [tipo, geometria, color] of modelos) {
    const suyos = lista.filter((a) => a.tipo === tipo);
    if (!suyos.length) continue;
    const malla = new THREE.InstancedMesh(geometria, material(color), suyos.length);
    suyos.forEach((a, i) => {
      o.position.set(...a.en);
      o.rotation.y = tipo === "parabolica" ? (a.azar - 0.5) * 0.3 : a.azar * Math.PI;
      o.scale.setScalar(tipo === "antena" ? 0.8 + a.azar * 0.5 : 1);
      o.updateMatrix();
      malla.setMatrixAt(i, o.matrix);
    });
    grupo.add(malla);
  }
  grupo.userData.chimeneas = lista.filter((a) => a.tipo === "chimenea").map((a) => new THREE.Vector3(a.en[0], a.en[1] + 0.9, a.en[2]));
  if (tubos.length) { // canalones y bajantes: un cilindro de largo 1, estirado entre sus extremos
    const malla = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), material("#9aa0a6"), tubos.length);
    const arriba = new THREE.Vector3(0, 1, 0), de = new THREE.Vector3(), a = new THREE.Vector3();
    tubos.forEach((t, i) => {
      de.set(...t.de); a.set(...t.a);
      o.position.copy(de).add(a).multiplyScalar(0.5);
      a.sub(de);
      o.scale.set(t.radio, a.length(), t.radio);
      o.quaternion.setFromUnitVectors(arriba, a.normalize());
      o.updateMatrix();
      malla.setMatrixAt(i, o.matrix);
    });
    grupo.add(malla);
  }
  return grupo;
}
