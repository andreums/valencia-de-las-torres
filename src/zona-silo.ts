/** Junto al silo: tanatorio, nave de detrás, gimnasio, pistas y parque tapiado.
 *  Plantas: pistas de OpenStreetMap; gimnasio y tanatorio, Catastro; nave y parque, ortofoto PNOA.
 *  Aspecto a ojo mirando Street View (sept. 2025; la nave, feb. 2009). APROXIMADO. Cuál es el tanatorio es una suposición. */
import * as THREE from "three";
import { rotulo } from "./barsol";
import { marco } from "./hitos";
import { crearPaleta, UNIDAD, type Acabado } from "./materiales";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

const TANATORIO = "2053402QC6525S", GIMNASIO = "1953704QC6515S", NAVE = "2054901QC6525S";
/** Edificios del Catastro que sustituye este módulo. */
export const ZONA_SILO = [TANATORIO, GIMNASIO, NAVE];
/** ¿Este cuerpo del Catastro no se dibuja aquí? (incluye la pista de fútbol sala, registrada como construcción). */
export function sustituido(c: { edificio: string; niveles: number[][][][][] }) {
  if (ZONA_SILO.includes(c.edificio)) return true;
  const r = c.niveles[0][0][0];
  return c.edificio === "1953701QC6515S" && Math.hypot(r.reduce((s, p) => s + p[0], 0) / r.length + 3342, r.reduce((s, p) => s + p[1], 0) / r.length - 4099) < 15;
}

/** Plantas de lo que sí se levanta aquí (no se puede estar dentro) y recintos donde no crece ningún árbol del LiDAR. */
export const HUELLAS_SILO: P[][] = [
  [[-3263.5, 4006.6], [-3243.1, 3993.4], [-3255, 3974.7], [-3275.4, 3987.9]], // nave
  [[-3311.6, 4055.5], [-3302, 4047.8], [-3305, 4044.1], [-3314.6, 4051.8]], // tanatorio
  [[-3285, 4091.1], [-3300.3, 4082.9], [-3304, 4089.8], [-3288.7, 4098]], // gimnasio
  [[-3270, 4108], [-3256, 4101], [-3252.4, 4108.2], [-3266.4, 4115.2]], // caseta
];
export const SIN_ARBOLES_SILO: P[][] = [
  ...HUELLAS_SILO,
  [[-3314, 4066.3], [-3302, 4082.5], [-3310.1, 4088.5], [-3321.8, 4072]],
  [[-3366.2, 4096.5], [-3327.6, 4081.2], [-3319, 4102.6], [-3358.5, 4117.1]],
  [[-3383.1, 4095.8], [-3369.2, 4091.8], [-3360.5, 4117.1], [-3373.6, 4121.7]],
];

export function crearZonaSilo(suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [];
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string) => mats.get(color) ?? mats.set(color, material(color)).get(color)!;
  // Materiales PBR (color, relieve y rugosidad generados) para muros, cubiertas y suelos.
  const paleta = crearPaleta();
  const pbr = (color: string, acabado: Acabado, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const clave = `${color}|${acabado}`;
    return mats.get(clave) ?? mats.set(clave, material(color, { ...paleta(acabado), metalness: acabado === "metal" ? 0.35 : 0, ...extra })).get(clave)!;
  };
  /** Las UV de una caja van de 0 a 1 por cara: se pasan a metros para que el ladrillo no se estire. */
  const enMetros = (g: THREE.BoxGeometry) => {
    const { width: x, height: y, depth: z } = g.parameters, uv = g.getAttribute("uv");
    const caras = [[z, y], [z, y], [x, z], [x, z], [x, y], [x, y]];
    for (let i = 0; i < uv.count; i++) { const [a, b] = caras[Math.floor(i / 4)]; uv.setXY(i, (uv.getX(i) * a) / UNIDAD, (uv.getY(i) * b) / UNIDAD); }
    return g;
  };
  const vestir = (F: ReturnType<typeof marco>, color: string, acabado: Acabado, u: number, abajo: number, z: number, ancho: number, alto: number, fondo: number) =>
    F.poner(enMetros(new THREE.BoxGeometry(ancho, alto, fondo)), pbr(color, acabado), u, abajo + alto / 2, z);
  // Instanciado en la GPU: todo lo repetido (postes, rejas, pilares, rayas, bancos) es una caja unidad por material.
  const series = new Map<THREE.Material, THREE.Matrix4[]>();
  const caja = (color: string | THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number, giro = 0, inclinaX = 0, inclinaZ = 0) => {
    const mat = typeof color === "string" ? m(color) : color;
    const t = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(inclinaX, giro, inclinaZ, "YXZ")), new THREE.Vector3(lx, ly, lz));
    (series.get(mat) ?? series.set(mat, []).get(mat)!).push(t);
  };
  const rumbo = (a: P, b: P) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  const entre = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const largo = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  /** Muros de una planta rectangular: cuentan como pared al andar. */
  const planta = (a: P, b: P, fondo: number) => {
    const L = largo(a, b), n: P = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
    const c: P = [b[0] + n[0] * fondo, b[1] + n[1] * fondo], d: P = [a[0] + n[0] * fondo, a[1] + n[1] * fondo];
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) paredes.push([...p, ...q]);
  };
  const ventana = (F: ReturnType<typeof marco>, u: number, y: number, ancho: number, alto: number, reja = true, z = 0.02) => {
    F.caja("#e9e6de", u, y - 0.07, z, ancho + 0.14, alto + 0.14, 0.05);
    F.caja("#27323c", u, y, z + 0.03, ancho, alto, 0.03); // este color se ilumina de noche
    if (reja) for (let k = 0; k <= 4; k++) F.caja("#2b2d30", u - ancho / 2 + (ancho * k) / 4, y, z + 0.1, 0.03, alto, 0.03);
  };

  { // Tanatorio: cuerpo de ladrillo claro en la esquina, junto al silo. El frente largo mira a la carretera de Maguilla.
    const a: P = [-3311.6, 4055.5], b: P = [-3302, 4047.8], F = marco(a, b, suelo, material), L = F.largo, alto = 6.4;
    vestir(F, "#e3cfa2", "ladrillo", L / 2, -0.6, -2.4, L, alto + 0.6, 4.8);
    F.caja("#b59a6c", L / 2, alto, -2.4, L + 0.15, 0.18, 4.95);
    const y = F.piso(2.6);
    vestir(F, "#8a6a48", "madera", 2.6, y, 0.04, 1.3, 2.35, 0.05);
    F.caja("#e9e6de", 2.6, y + 2.55, 0.4, 2, 0.12, 0.8);
    for (let k = 0; k < 8; k++) F.caja("#4a4038", 6.6 + k * 0.28, y + 2.1, 0.03, 0.09, 0.9, 0.04);
    ventana(F, 2.6, y + 4.2, 0.8, 0.9, false);
    F.cartel(rotulo(700, 100, [["TANATORIO", 50, 62]]), 2.6, 0.38, 5.9, y + 3.3, 0.07);
    grupo.add(F.grupo);
    planta(a, b, -4.8);
  }

  { // Nave de tejado rojo detrás del silo, con el portón en el hastial sureste.
    const a: P = [-3263.5, 4006.6], b: P = [-3243.1, 3993.4], F = marco(a, b, suelo, material), L = F.largo, fondo = 22, muro = 5, cumbre = 2.4;
    vestir(F, "#eeebe0", "enfoscado", L / 2, -1.5, -fondo / 2, L, muro + 1.5, fondo);
    const forma = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(L, 0), new THREE.Vector2(L / 2, cumbre)]);
    for (const z of [0.02, -fondo - 0.02]) F.poner(new THREE.ShapeGeometry(forma), material("#b8414a", { side: THREE.DoubleSide }), 0, muro, z);
    F.caja("#b8414a", L / 2, muro - 0.35, 0.03, L, 0.35, 0.04);
    const faldon = Math.hypot(L / 2 + 0.3, cumbre), giro = Math.atan2(cumbre, L / 2);
    for (const lado of [-1, 1]) {
      const o = F.poner(new THREE.BoxGeometry(faldon, 0.12, fondo + 0.5), F.m("#a2353d"), L / 2 + (lado * L) / 4, muro + cumbre / 2 + 0.08, -fondo / 2);
      o.rotation.z = -lado * giro;
      for (let z = 0; z <= fondo; z += 1.1) { // nervios de la chapa
        const n = F.poner(new THREE.BoxGeometry(faldon, 0.07, 0.09), F.m("#8c2b33"), L / 2 + (lado * L) / 4, muro + cumbre / 2 + 0.17, -z);
        n.rotation.z = -lado * giro;
      }
    }
    const y = F.piso(L / 2);
    F.caja("#8c8f7c", L / 2, y, 0.06, 6, muro - y - 0.35, 0.06);
    for (let k = 0; k <= 12; k++) F.caja("#6f7363", L / 2 - 3 + k * 0.5, y, 0.1, 0.04, muro - y - 0.35, 0.03);
    for (const u of [4.2, L - 4.2]) ventana(F, u, F.piso(u) + 1.5, 1.2, 1.3);
    F.caja("#2f6b45", L / 2 + 6, F.piso(L / 2 + 6) + 0.15, 0.9, 1.5, 1.1, 0.9);
    grupo.add(F.grupo);
    planta(a, b, -fondo);
  }

  { // Gimnasio: una planta de ladrillo visto, con un ala blanca hacia las pistas.
    const a: P = [-3285, 4091.1], b: P = [-3300.3, 4082.9], F = marco(a, b, suelo, material), L = F.largo, alto = 3.9;
    vestir(F, "#c06a46", "ladrillo", L / 2, -0.8, -3.9, L, alto + 0.8, 7.8);
    F.caja("#8e3f2c", L / 2, alto, -3.9, L + 0.4, 0.22, 8.2);
    for (const u of [3, 8.6, 14]) ventana(F, u, F.piso(u) + 1.2, 1.3, 1.2);
    F.cartel(rotulo(700, 100, [["GIMNASIO", 50, 64]]), 2.8, 0.4, L / 2, alto - 0.55, 0.06);
    grupo.add(F.grupo);
    planta(a, b, -7.8);
    const c: P = [-3300.3, 4082.9], d: P = [-3304, 4089.8], G = marco(c, d, suelo, material), y = G.piso(2);
    vestir(G, "#f4f2ec", "cal", G.largo / 2, -0.8, 2.1, G.largo, alto + 0.7, 4.2);
    G.caja("#8a8f95", 2.4, y, -0.03, 1.2, 2.2, 0.05); // puerta, del lado del pádel
    grupo.add(G.grupo);
    planta(c, d, 4.2);
  }

  // --- Pistas: el suelo se amolda al terreno. `en(u, v)` recorre el rectángulo de 0 a 1. ---
  const malla = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    g.strokeStyle = "#8b9298"; g.lineWidth = 3;
    for (let k = 0; k <= 64; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.moveTo(0, k); g.lineTo(64, k); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return (ancho: number, alto: number) => {
      const mapa = t.clone();
      mapa.repeat.set(ancho * 2, alto * 2);
      return material("#ffffff", { map: mapa, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
    };
  })();
  const vidrio = material("#bfe0e8", { transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const pista = (p0: P, p1: P, p3: P, p2: P, color: string) => {
    const en = (u: number, v: number): P => entre(entre(p0, p1, u), entre(p3, p2, u), v);
    const L = largo(p0, p1), A = largo(p0, p3), nu = Math.ceil(L / 2), nv = Math.ceil(A / 2), pos: number[] = [], indices: number[] = [], uvs: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [x, z] = en(i / nu, j / nv); pos.push(x, suelo(x, z) + 0.12, z); uvs.push(x / UNIDAD, z / UNIDAD); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * (nu + 1) + i;
      indices.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    grupo.add(new THREE.Mesh(g, pbr(color, "hormigon", { side: THREE.DoubleSide })));
    /** Raya blanca entre dos puntos en coordenadas 0-1. */
    const raya = (u1: number, v1: number, u2: number, v2: number) => {
      const a = en(u1, v1), b = en(u2, v2), n = Math.max(1, Math.ceil(largo(a, b) / 1.5));
      for (let k = 0; k < n; k++) {
        const p = entre(a, b, k / n), q = entre(a, b, (k + 1) / n), c = entre(p, q, 0.5);
        caja("#f2f2ee", c[0], suelo(...c) + 0.15, c[1], largo(p, q) + 0.04, 0.02, 0.08, rumbo(p, q));
      }
    };
    /** Valla entre dos puntos: paños de 2 m con postes; `cristal` para los fondos de pádel. */
    const valla = (u1: number, v1: number, u2: number, v2: number, alto: number, cristal = false) => {
      const a = en(u1, v1), b = en(u2, v2), n = Math.max(1, Math.round(largo(a, b) / 2));
      for (let k = 0; k < n; k++) {
        const p = entre(a, b, k / n), q = entre(a, b, (k + 1) / n), c = entre(p, q, 0.5), w = largo(p, q), y = suelo(...c);
        const paño = new THREE.Mesh(new THREE.PlaneGeometry(w, cristal ? alto - 3 : alto), malla(w, cristal ? alto - 3 : alto));
        paño.position.set(c[0], y + (cristal ? (alto + 3) / 2 : alto / 2), c[1]);
        paño.rotation.y = rumbo(p, q);
        grupo.add(paño);
        if (cristal) caja(vidrio, c[0], y + 1.5, c[1], w, 2.9, 0.03, rumbo(p, q));
        caja("#9aa0a6", p[0], suelo(...p) + alto / 2, p[1], 0.08, alto, 0.08);
      }
      caja("#9aa0a6", b[0], suelo(...b) + alto / 2, b[1], 0.08, alto, 0.08);
      paredes.push([...a, ...b]);
    };
    const foco = (u: number, v: number) => {
      const p = en(u, v), y = suelo(...p);
      caja("#8d939a", p[0], y + 3.5, p[1], 0.14, 7, 0.14);
      // Pantalla como malla suelta y color de farol: noche.ts la enciende (emisivo) y le pone halo y haz.
      const pantalla = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.4), m("#efe6c8"));
      pantalla.position.set(p[0], y + 7, p[1]);
      pantalla.rotation.y = rumbo(p0, p1);
      grupo.add(pantalla);
    };
    return { en, raya, valla, foco, L, A };
  };

  { // Pádel: 20 × 10 m (en OpenStreetMap figura como tenis).
    const c = pista([-3314, 4066.3], [-3302, 4082.5], [-3321.8, 4072], [-3310.1, 4088.5], "#4f8a4a");
    for (const u of [0.02, 0.98]) c.raya(u, 0.02, u, 0.98);
    for (const v of [0.02, 0.98]) c.raya(0.02, v, 0.98, v);
    for (const u of [0.15, 0.85]) c.raya(u, 0.02, u, 0.98);
    c.raya(0.15, 0.5, 0.85, 0.5);
    c.valla(0, 0, 0, 1, 4, true);
    c.valla(1, 0, 1, 1, 4, true);
    c.valla(0, 0, 1, 0, 3);
    c.valla(0, 1, 0.42, 1, 3);
    c.valla(0.58, 1, 1, 1, 3); // hueco de la puerta
    const red = c.en(0.5, 0.5), a = c.en(0.5, 0), b = c.en(0.5, 1);
    caja(malla(10, 0.9), red[0], suelo(...red) + 0.57, red[1], largo(a, b), 0.9, 0.02, rumbo(a, b));
    caja("#f2f2ee", red[0], suelo(...red) + 1.04, red[1], largo(a, b), 0.07, 0.05, rumbo(a, b));
    for (const [u, v] of [[0.2, -0.04], [0.8, -0.04], [0.2, 1.04], [0.8, 1.04]]) c.foco(u, v);
  }
  { // Fútbol sala.
    const c = pista([-3366.2, 4096.5], [-3327.6, 4081.2], [-3358.5, 4117.1], [-3319, 4102.6], "#5f8660");
    for (const u of [0.03, 0.5, 0.97]) c.raya(u, 0.04, u, 0.96);
    for (const v of [0.04, 0.96]) c.raya(0.03, v, 0.97, v);
    for (const [u, s] of [[0.03, 1], [0.97, -1]]) {
      c.raya(u, 0.3, u + 0.14 * s, 0.3); c.raya(u + 0.14 * s, 0.3, u + 0.14 * s, 0.7); c.raya(u + 0.14 * s, 0.7, u, 0.7);
      for (const v of [0.43, 0.57]) { const p = c.en(u, v); caja("#f2f2ee", p[0], suelo(...p) + 1.05, p[1], 0.1, 2.1, 0.1); }
      const t = c.en(u, 0.5);
      caja("#f2f2ee", t[0], suelo(...t) + 2.1, t[1], 0.1, 0.1, largo(c.en(u, 0.43), c.en(u, 0.57)) + 0.1, rumbo(c.en(0, 0), c.en(1, 0)));
    }
    c.valla(0, 0, 1, 0, 4);
    c.valla(1, 0, 1, 1, 4);
    c.valla(1, 1, 0, 1, 4);
    c.valla(0, 1, 0, 0.62, 4);
    c.valla(0, 0.38, 0, 0, 4);
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) c.foco(u, v);
  }
  { // Pista polideportiva roja, con dos canastas.
    const c = pista([-3373.6, 4121.7], [-3383.1, 4095.8], [-3360.5, 4117.1], [-3369.2, 4091.8], "#a9594a");
    for (const u of [0.04, 0.5, 0.96]) c.raya(u, 0.05, u, 0.95);
    for (const v of [0.05, 0.95]) c.raya(0.04, v, 0.96, v);
    for (const u of [0.02, 0.98]) {
      const p = c.en(u, 0.5), y = suelo(...p), giro = rumbo(c.en(0, 0), c.en(1, 0));
      caja("#44494f", p[0], y + 1.55, p[1], 0.14, 3.1, 0.14);
      caja("#f4f4f0", p[0], y + 3.3, p[1], 0.06, 1.05, 1.8, giro);
      const aro = c.en(u + (u < 0.5 ? 0.014 : -0.014), 0.5), o = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 6, 20), m("#e0641e"));
      o.position.set(aro[0], y + 3.05, aro[1]);
      o.rotation.x = Math.PI / 2;
      grupo.add(o);
    }
  }

  { // Parque: zócalo de mampostería, pilares de ladrillo con remate redondo y reja. Los huecos son las entradas.
    const vertices: P[] = [[-3266, 4089.5], [-3210, 4118], [-3208, 4156], [-3335, 4133], [-3325, 4123.5], [-3305, 4116.5]];
    const puertas: P[] = [[-3230, 4107.8], [-3270, 4092]];
    const remates: THREE.Matrix4[] = [];
    vertices.forEach((a, i) => {
      const b = vertices[(i + 1) % vertices.length], n = Math.max(1, Math.round(largo(a, b) / 4));
      for (let k = 0; k < n; k++) {
        const p = entre(a, b, k / n), q = entre(a, b, (k + 1) / n), c = entre(p, q, 0.5), w = largo(p, q), y = suelo(...c), giro = rumbo(p, q);
        caja("#a4432f", p[0], suelo(...p) + 0.75, p[1], 0.55, 1.9, 0.55, giro);
        remates.push(new THREE.Matrix4().compose(new THREE.Vector3(p[0], suelo(...p) + 1.7, p[1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, giro, Math.PI / 2, "YXZ")), new THREE.Vector3(1, 1, 1)));
        if (puertas.some((g) => largo(g, c) < 2.5)) continue;
        const zocalo = new THREE.Mesh(enMetros(new THREE.BoxGeometry(w - 0.5, 1.1, 0.34)), pbr("#b7a382", "mamposteria"));
        zocalo.position.set(c[0], y + 0.3, c[1]);
        zocalo.rotation.y = giro;
        grupo.add(zocalo);
        caja("#a4432f", c[0], y + 0.9, c[1], w - 0.5, 0.12, 0.42, giro);
        for (const h of [1.05, 1.72]) caja("#26282b", c[0], y + h, c[1], w - 0.5, 0.04, 0.04, giro);
        for (let u = 0.45; u < w - 0.3; u += 0.22) { const t = entre(p, q, u / w); caja("#26282b", t[0], suelo(...t) + 1.4, t[1], 0.025, 0.95, 0.025); }
        paredes.push([...p, ...q]);
      }
    });
    const gorros = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.29, 0.29, 0.55, 12, 1, false, 0, Math.PI), pbr("#b04a35", "ladrillo"), remates.length);
    remates.forEach((t, k) => gorros.setMatrixAt(k, t));
    grupo.add(gorros);

    // Paseos de tierra clara, seto, bancos y juegos.
    const paseo = (a: P, b: P) => {
      const n = Math.ceil(largo(a, b) / 3);
      for (let k = 0; k < n; k++) {
        const p = entre(a, b, k / n), q = entre(a, b, (k + 1) / n), c = entre(p, q, 0.5);
        caja("#d8c7a4", c[0], suelo(...c) + 0.05, c[1], largo(p, q) + 0.3, 0.05, 2, rumbo(p, q));
      }
    };
    paseo([-3230, 4108], [-3244, 4128]); paseo([-3244, 4128], [-3268, 4122]); paseo([-3268, 4122], [-3300, 4125]); paseo([-3270, 4092], [-3268, 4122]); paseo([-3244, 4128], [-3214, 4140]);
    for (const [x, z, g] of [[-3240, 4123, 0.6], [-3258, 4126.5, -0.2], [-3284, 4121.5, 0.1], [-3226, 4137, 0.4]]) {
      const y = suelo(x, z);
      caja("#6d4a2f", x, y + 0.45, z, 1.7, 0.07, 0.45, g);
      caja("#6d4a2f", x - Math.sin(g) * 0.22, y + 0.75, z - Math.cos(g) * 0.22, 1.7, 0.35, 0.06, g);
      caja("#2b2d30", x, y + 0.22, z, 1.5, 0.44, 0.08, g);
      caja("#3f6b32", x - Math.sin(g) * 1.1, y + 0.35, z - Math.cos(g) * 1.1, 4, 0.7, 0.6, g);
    }
    const [sx, sz] = [-3228, 4128], y = suelo(sx, sz); // columpio y tobogán
    for (const dx of [-1.8, 1.8]) for (const dz of [-0.6, 0.6]) { caja("#2f6fb0", sx + dx, y + 1.15, sz + dz / 2, 0.09, 2.45, 0.09, 0, -dz * 0.45); }
    caja("#2f6fb0", sx, y + 2.33, sz, 3.8, 0.09, 0.09);
    for (const dx of [-0.8, 0.8]) { for (const k of [-0.22, 0.22]) caja("#555a60", sx + dx + k, y + 1.45, sz, 0.02, 1.75, 0.02); caja("#d0432f", sx + dx, y + 0.55, sz, 0.5, 0.06, 0.22); }
    const tx = -3221, tz = 4133, ty = suelo(tx, tz);
    caja("#d8a21f", tx, ty + 0.8, tz, 2.8, 0.08, 0.6, 0, 0, -0.55);
    caja("#2f7a4a", tx - 1.35, ty + 0.78, tz, 0.5, 1.56, 0.65);

    // Caseta de tejado granate que se ve en la ortofoto, con su terraza.
    const a: P = [-3270, 4108], b: P = [-3256, 4101], F = marco(a, b, suelo, material), L = F.largo;
    vestir(F, "#f2efe6", "cal", L / 2, -0.6, 4.2, L, 3.6, 8);
    F.caja("#7d2c31", L / 2, 3, 4.2, L + 0.8, 0.35, 8.8);
    for (const u of [3, 8, 12.5]) ventana(F, u, 1.1, 1.3, 1.1, true, 8.2);
    F.caja("#e4e0d6", L / 2, -0.5, -4, L - 3, 0.62, 7);
    grupo.add(F.grupo);
    planta(a, b, -8);
  }

  const unidad = new THREE.BoxGeometry(1, 1, 1);
  for (const [mat, matrices] of series) {
    const serie = new THREE.InstancedMesh(unidad, mat, matrices.length);
    matrices.forEach((t, k) => serie.setMatrixAt(k, t));
    serie.computeBoundingSphere();
    grupo.add(serie);
  }
  grupo.traverse((o) => (o.userData.hito = "zonasilo"));
  return { grupo, paredes, ficha: "Tanatorio, nave, gimnasio, pistas y parque junto al silo · APROXIMADO (a ojo sobre Street View y ortofoto; cuál es el tanatorio es una suposición)" };
}
