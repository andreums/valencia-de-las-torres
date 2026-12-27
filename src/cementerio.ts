/** Cementerio (Camino del Cementerio) y campo de fútbol con su pista, al norte del pueblo.
 *  Plantas a ojo sobre ortofoto y satélite; aspecto mirando Street View (sept. 2025). APROXIMADO.
 *  El cementerio queda unos metros fuera del terreno de la réplica: se le añade un suelo llano. */
import * as THREE from "three";
import { crearPaleta, UNIDAD, type Acabado } from "./materiales";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

/** Zona añadida al norte del terreno, con la cota de su borde. */
export const AMPLIACION = { x0: -3720, x1: -3600, z0: 3705, z1: 3777.5 };
export const enAmpliacion = (x: number, z: number) => x >= AMPLIACION.x0 && x <= AMPLIACION.x1 && z >= AMPLIACION.z0 && z < AMPLIACION.z1 + 0.5;

/** Recintos donde no crece ningún árbol del LiDAR: cementerio, campo de fútbol y pista. */
export const SIN_ARBOLES_NORTE: P[][] = [
  [[-3696.5, 3737.6], [-3662.4, 3723.2], [-3639.5, 3765.8], [-3675.5, 3785.4]],
  [[-3500, 3941], [-3419, 3902], [-3405, 3955], [-3487, 3993]],
  [[-3521, 3906], [-3483, 3889], [-3471, 3912], [-3508, 3927]],
];

export function crearCementerioYCampo(suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [];
  const paleta = crearPaleta(), mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string, acabado?: Acabado) => {
    const clave = `${color}|${acabado ?? ""}`;
    return mats.get(clave) ?? mats.set(clave, material(color, acabado ? { ...paleta(acabado), side: THREE.DoubleSide } : {})).get(clave)!;
  };
  const largo = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const entre = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const rumbo = (a: P, b: P) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  const series = new Map<THREE.Material, THREE.Matrix4[]>();
  /** Caja instanciada: una sola llamada de dibujo por material. */
  const caja = (mat: THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number, giro = 0) => {
    const t = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), giro), new THREE.Vector3(lx, ly, lz));
    (series.get(mat) ?? series.set(mat, []).get(mat)!).push(t);
  };
  /** Caja suelta con textura PBR en metros. */
  const obra = (mat: THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number, giro = 0) => {
    const g = new THREE.BoxGeometry(lx, ly, lz), uv = g.getAttribute("uv"), caras = [[lz, ly], [lz, ly], [lx, lz], [lx, lz], [lx, ly], [lx, ly]];
    for (let i = 0; i < uv.count; i++) { const [a, b] = caras[Math.floor(i / 4)]; uv.setXY(i, (uv.getX(i) * a) / UNIDAD, (uv.getY(i) * b) / UNIDAD); }
    const o = new THREE.Mesh(g, mat);
    o.position.set(x, y, z);
    o.rotation.y = giro;
    grupo.add(o);
  };
  /** Tramo de muro entre dos puntos, a trozos de 3 m para seguir el terreno; `capas` de abajo arriba. */
  const muro = (a: P, b: P, grueso: number, capas: [THREE.Material, number, number, number?][], choca = true) => {
    const n = Math.max(1, Math.ceil(largo(a, b) / 3));
    for (let k = 0; k < n; k++) {
      const p = entre(a, b, k / n), q = entre(a, b, (k + 1) / n), c = entre(p, q, 0.5), y = suelo(...c);
      for (const [mat, desde, alto, mas] of capas) obra(mat, c[0], y + desde + alto / 2, c[1], largo(p, q) + 0.02, alto, grueso + (mas ?? 0), rumbo(p, q));
    }
    if (choca) paredes.push([...a, ...b]);
  };
  const malla = (pts: P[], color: THREE.Material, alza: number) => { // cuadrilátero amoldado al terreno
    const [a, b, c, d] = pts, n = 12, pos: number[] = [], uvs: number[] = [], idx: number[] = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const [x, z] = entre(entre(a, b, i / n), entre(d, c, i / n), j / n);
      pos.push(x, suelo(x, z) + alza, z);
      uvs.push(x / UNIDAD, z / UNIDAD);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    grupo.add(new THREE.Mesh(g, color));
  };
  const blanco = m("#f4f2ec", "cal"), gris = m("#b9bbb8", "enfoscado"), teja = m("#b4603c", "ladrillo"), roja = m("#9c3a2c"), hierro = m("#24262a"), vano = m("#27323c");

  { // Suelo añadido y camino de tierra hasta la puerta.
    const { x0, x1, z0, z1 } = AMPLIACION;
    malla([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], m("#c2a577", "hormigon"), 0);
    const camino: P[] = [[-3614, 3780], [-3636, 3760], [-3650, 3740], [-3668, 3708]];
    for (let i = 0; i + 1 < camino.length; i++) {
      const a = camino[i], b = camino[i + 1], L = largo(a, b), n: P = [(-(b[1] - a[1]) / L) * 2.2, ((b[0] - a[0]) / L) * 2.2];
      malla([[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]], m("#d9c9a8", "asfalto"), 0.08);
    }
  }

  { // Cementerio.
    const A: P = [-3696.5, 3737.6], B: P = [-3662.4, 3723.2], C: P = [-3639.5, 3765.8], D: P = [-3675.5, 3785.4];
    const lienzo: [THREE.Material, number, number, number?][] = [[gris, -0.6, 1.8, 0.06], [blanco, 1.2, 1.5], [teja, 2.7, 0.14, 0.1], [blanco, 2.84, 0.35]];
    muro(A, B, 0.45, lienzo); muro(C, D, 0.45, lienzo); muro(D, A, 0.45, lienzo);
    // Fachada al camino: dos alas con alero de teja y la portada en el centro.
    const fachada: [THREE.Material, number, number, number?][] = [[gris, -0.6, 1.5, 0.06], [blanco, 0.9, 3], [teja, 3.9, 0.22, 0.5]];
    const L = largo(B, C), en = (s: number, fuera = 0): P => {
      const p = entre(B, C, s / L), n: P = [(C[1] - B[1]) / L, -(C[0] - B[0]) / L];
      return [p[0] + n[0] * fuera, p[1] + n[1] * fuera];
    };
    const medio = L / 2, giro = rumbo(B, C), y = suelo(...en(medio));
    muro(B, en(medio - 1.3), 0.6, fachada);
    muro(en(medio + 1.3), C, 0.6, fachada);
    const pon = (mat: THREE.Material, s: number, alto: number, fuera: number, ancho: number, h: number, fondo: number) => caja(mat, en(s, fuera)[0], y + alto, en(s, fuera)[1], ancho, h, fondo, giro);
    // Portada: jambas y arco rojos, reja y cuerpo superior con espadaña y cruz.
    pon(blanco, medio - 2, 2.4, 0.06, 1.5, 5.4, 0.66); pon(blanco, medio + 2, 2.4, 0.06, 1.5, 5.4, 0.66);
    pon(blanco, medio, 4.55, 0.06, 2.6, 1.1, 0.66);
    for (const s of [-1.3, 1.3]) pon(roja, medio + s, 1.35, 0.4, 0.28, 2.7, 0.1);
    for (let k = 0; k <= 16; k++) { // arco de medio punto
      const a = (Math.PI * k) / 16, o = en(medio - Math.cos(a) * 1.3, 0.4);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.1), roja);
      t.position.set(o[0], y + 2.7 + Math.sin(a) * 1.3, o[1]);
      t.rotation.set(0, giro, Math.PI / 2 - a, "YXZ");
      grupo.add(t);
    }
    for (let s = -1.1; s <= 1.11; s += 0.2) pon(hierro, medio + s, (2.7 + Math.sqrt(1.69 - s * s) - 0.1) / 2, 0, 0.035, 2.7 + Math.sqrt(1.69 - s * s) - 0.1, 0.035);
    for (const h of [0.2, 1.1, 2.7]) pon(hierro, medio, h, 0, 2.4, 0.07, 0.05);
    pon(teja, medio, 5.15, 0.06, 6, 0.18, 1);
    for (const s of [-0.75, 0.75]) pon(blanco, medio + s, 6, 0, 0.55, 1.6, 0.5);
    pon(blanco, medio, 6.95, 0, 2.2, 0.4, 0.55); pon(roja, medio, 7.2, 0, 2.4, 0.12, 0.65);
    pon(hierro, medio, 7.75, 0, 0.06, 1, 0.06); pon(hierro, medio, 7.95, 0, 0.5, 0.06, 0.06);
    for (const s of [-6.5, -4, 4, 6.5]) {
      pon(gris, medio + s, 1.75, 0.34, 1.1, 1.85, 0.06); pon(vano, medio + s, 1.75, 0.38, 0.95, 1.7, 0.04);
      for (let k = -2; k <= 2; k++) pon(hierro, medio + s + k * 0.22, 1.75, 0.44, 0.03, 1.75, 0.03);
    }
    paredes.push([...en(medio - 1.3), ...en(medio - 0.7)], [...en(medio + 0.7), ...en(medio + 1.3)]); // se pasa por el centro de la puerta

    // Galerías de nichos paralelas al camino, con tejadillo y lápidas en las dos caras.
    const dentro = (s: number, hondo: number): P => en(s, -hondo);
    for (const [hondo, desde, hasta] of [[12, 6, 30], [20, 6, 40], [28, 8, 38]] as const) {
      const a = dentro(desde, hondo), b = dentro(hasta, hondo);
      muro(a, b, 2.2, [[blanco, -0.3, 2.9], [teja, 2.6, 0.16, 0.5]]);
      for (let s = desde + 0.6; s < hasta - 0.4; s += 0.95) for (const h of [0.45, 1.2, 1.95]) for (const lado of [-1.13, 1.13]) {
        const p = dentro(s, hondo + lado), base = suelo(...p);
        caja(m((Math.round(s * 7 + h * 3) % 3) === 0 ? "#3a3d40" : "#d9d4c8"), p[0], base + h, p[1], 0.8, 0.62, 0.05, giro);
        if (Math.round(s * 3 + h) % 4 === 0) caja(m("#b0323a"), p[0], base + h - 0.18, p[1], 0.16, 0.16, 0.14, giro);
      }
    }
    // Cipreses (instanciados).
    const cipreses: P[] = [dentro(3, 5), dentro(45, 5), dentro(3, 34), dentro(45, 34), dentro(18, 5), dentro(32, 5)];
    const copa = new THREE.InstancedMesh(new THREE.ConeGeometry(0.8, 6, 10).translate(0, 3.6, 0), m("#33513a"), cipreses.length);
    cipreses.forEach((p, k) => { copa.setMatrixAt(k, new THREE.Matrix4().makeTranslation(p[0], suelo(...p), p[1])); caja(m("#5a4030"), p[0], suelo(...p) + 0.35, p[1], 0.2, 0.7, 0.2); });
    grupo.add(copa);
    for (const s of [8, 8.9]) { const p = en(medio + s, 1.2); caja(m("#2b5fa8"), p[0], suelo(...p) + 0.55, p[1], 0.7, 1.1, 0.8, giro); } // contenedores, lado sur
  }

  const foco = (p: P) => {
    const y = suelo(...p);
    caja(m("#8d939a"), p[0], y + 4, p[1], 0.16, 8, 0.16);
    const luz = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.4), m("#efe6c8")); // color de farol: se enciende de noche
    luz.position.set(p[0], y + 8, p[1]);
    grupo.add(luz);
  };
  const raya = (a: P, b: P) => {
    const n = Math.max(1, Math.ceil(largo(a, b) / 2));
    for (let k = 0; k < n; k++) {
      const p = entre(a, b, k / n), q = entre(a, b, (k + 1) / n), c = entre(p, q, 0.5);
      caja(m("#efece2"), c[0], suelo(...c) + 0.16, c[1], largo(p, q) + 0.04, 0.02, 0.1, rumbo(p, q));
    }
  };
  const porteria = (a: P, b: P, alto: number) => {
    for (const p of [a, b]) caja(m("#f4f4f0"), p[0], suelo(...p) + alto / 2, p[1], 0.12, alto, 0.12);
    const c = entre(a, b, 0.5);
    caja(m("#f4f4f0"), c[0], suelo(...c) + alto, c[1], largo(a, b) + 0.12, 0.12, 0.12, rumbo(a, b));
  };

  { // Campo de fútbol de tierra, con muro de bloque y árboles hacia el camino.
    const A: P = [-3500, 3941], B: P = [-3419, 3902], C: P = [-3405, 3955], D: P = [-3487, 3993];
    malla([A, B, C, D], m("#c39a66", "hormigon"), 0.1);
    const bloque = m("#cfc9ba", "hormigon");
    for (const [a, b] of [[A, B], [B, C], [C, D], [D, entre(D, A, 0.55)], [entre(D, A, 0.65), A]] as const) muro(a, b, 0.3, [[bloque, -0.4, 1.7]]); // el hueco es la entrada
    const en = (u: number, v: number): P => entre(entre(A, B, u), entre(D, C, u), v);
    for (const [a, b] of [[[0.05, 0.07], [0.95, 0.07]], [[0.95, 0.07], [0.95, 0.93]], [[0.95, 0.93], [0.05, 0.93]], [[0.05, 0.93], [0.05, 0.07]], [[0.5, 0.07], [0.5, 0.93]],
      [[0.05, 0.25], [0.21, 0.25]], [[0.21, 0.25], [0.21, 0.75]], [[0.21, 0.75], [0.05, 0.75]], [[0.95, 0.25], [0.79, 0.25]], [[0.79, 0.25], [0.79, 0.75]], [[0.79, 0.75], [0.95, 0.75]]])
      raya(en(a[0], a[1]), en(b[0], b[1]));
    for (let k = 0; k < 32; k++) raya(en(0.5 + 0.1 * Math.cos((k * Math.PI) / 16), 0.5 + 0.17 * Math.sin((k * Math.PI) / 16)), en(0.5 + 0.1 * Math.cos(((k + 1) * Math.PI) / 16), 0.5 + 0.17 * Math.sin(((k + 1) * Math.PI) / 16)));
    for (const u of [0.05, 0.95]) porteria(en(u, 0.43), en(u, 0.57), 2.44);
    for (const [u, v] of [[0.02, 0.03], [0.98, 0.03], [0.02, 0.97], [0.98, 0.97]]) foco(en(u, v));
  }

  { // Pista pintada al norte del campo, vallada.
    const A: P = [-3521, 3906], B: P = [-3483, 3889], C: P = [-3471, 3912], D: P = [-3508, 3927];
    malla([A, B, C, D], m("#6f9a78", "hormigon"), 0.14);
    const en = (u: number, v: number): P => entre(entre(A, B, u), entre(D, C, u), v);
    for (const u of [0.04, 0.5, 0.96]) raya(en(u, 0.05), en(u, 0.95));
    for (const v of [0.05, 0.95]) raya(en(0.04, v), en(0.96, v));
    for (const u of [0.04, 0.96]) porteria(en(u, 0.4), en(u, 0.6), 2.1);
    for (const [a, b] of [[A, B], [B, C], [C, D], [D, entre(D, A, 0.6)], [entre(D, A, 0.75), A]] as const) {
      const n = Math.ceil(largo(a, b) / 2.5);
      for (let k = 0; k <= n; k++) { const p = entre(a, b, k / n); caja(m("#9aa0a6"), p[0], suelo(...p) + 1.5, p[1], 0.07, 3, 0.07); }
      for (let k = 0; k < n; k++) {
        const p = entre(a, b, k / n), q = entre(a, b, (k + 1) / n), c = entre(p, q, 0.5);
        for (const h of [0.5, 1.1, 1.7, 2.3, 2.95]) caja(m("#9aa0a6"), c[0], suelo(...c) + h, c[1], largo(p, q), 0.025, 0.025, rumbo(p, q));
      }
      paredes.push([...a, ...b]);
    }
    for (const [u, v] of [[0.05, -0.05], [0.95, -0.05], [0.05, 1.05], [0.95, 1.05]]) foco(en(u, v));
  }

  const unidad = new THREE.BoxGeometry(1, 1, 1);
  for (const [mat, matrices] of series) {
    const serie = new THREE.InstancedMesh(unidad, mat, matrices.length);
    matrices.forEach((t, k) => serie.setMatrixAt(k, t));
    serie.computeBoundingSphere();
    grupo.add(serie);
  }
  grupo.traverse((o) => (o.userData.hito = "camposanto"));
  return { grupo, paredes, ficha: "Cementerio y campo de fútbol · APROXIMADO (plantas a ojo sobre satélite y aspecto según Street View; las sepulturas son genéricas)" };
}
