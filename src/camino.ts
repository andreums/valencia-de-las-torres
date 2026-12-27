/** El camino de la pista de pádel a la presa, por el Barrio Nuevo: verja, muro de piedra, aceras, farolas y jardinería.
 *  APROXIMADO, mirando Street View (sept. 2025) como referencia; posiciones a ojo sobre el eje de cada calle. */
import * as THREE from "three";
import { crearPaleta, UNIDAD, type Acabado } from "./materiales";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

export function crearCamino(suelo: (x: number, z: number) => number, material: Material, ocupado: (x: number, z: number) => boolean) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [], farolas: P[] = [];
  const paleta = crearPaleta(), mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string, acabado?: Acabado) => {
    const clave = `${color}|${acabado ?? ""}`;
    return mats.get(clave) ?? mats.set(clave, material(color, acabado ? paleta(acabado) : {})).get(clave)!;
  };
  const series = new Map<string, { g: THREE.BufferGeometry; mat: THREE.Material; t: THREE.Matrix4[] }>();
  const o = new THREE.Object3D();
  const pieza = (clave: string, g: () => THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, lx = 1, ly = 1, lz = 1, giro = 0, inclina = 0) => {
    const k = `${clave}|${mat.uuid}`, s = series.get(k) ?? series.set(k, { g: g(), mat, t: [] }).get(k)!;
    o.position.set(x, y, z);
    o.rotation.set(0, giro, inclina, "YXZ");
    o.scale.set(lx, ly, lz);
    o.updateMatrix();
    s.t.push(o.matrix.clone());
  };
  const cubo = () => new THREE.BoxGeometry(1, 1, 1);
  const caja = (mat: THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number, giro = 0) => pieza("caja", cubo, mat, x, y, z, lx, ly, lz, giro);
  /** Caja suelta con textura en metros. */
  const obra = (mat: THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number, giro: number) => {
    const g = new THREE.BoxGeometry(lx, ly, lz), uv = g.getAttribute("uv"), caras = [[lz, ly], [lz, ly], [lx, lz], [lx, lz], [lx, ly], [lx, ly]];
    for (let i = 0; i < uv.count; i++) { const [a, b] = caras[Math.floor(i / 4)]; uv.setXY(i, (uv.getX(i) * a) / UNIDAD, (uv.getY(i) * b) / UNIDAD); }
    const malla = new THREE.Mesh(g, mat);
    malla.position.set(x, y, z);
    malla.rotation.y = giro;
    grupo.add(malla);
  };

  /** Recorre una polilínea cada `paso` metros, apartado `lejos` del eje (positivo: a la derecha según se avanza). */
  const alLado = (linea: P[], lejos: number, paso: number, hacer: (p: P, giro: number, k: number) => void) => {
    let k = 0, resto = paso / 2;
    for (let i = 1; i < linea.length; i++) {
      const [ax, az] = linea[i - 1], [bx, bz] = linea[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (; resto < L; resto += paso) {
        const p: P = [ax + ux * resto - uz * lejos, az + uz * resto + ux * lejos];
        if (!ocupado(...p)) hacer(p, Math.atan2(-uz, ux), k);
        k++;
      }
      resto -= L;
    }
  };
  const acera = (linea: P[], lejos: number, ancho: number) => alLado(linea, lejos, 2, (p, giro) => caja(m("#b9b2a6", "hormigon"), p[0], suelo(...p) + 0.06, p[1], 2.05, 0.12, ancho, giro));
  const choca = (p: P, giro: number, largo: number) => {
    const dx = (Math.cos(giro) * largo) / 2, dz = (-Math.sin(giro) * largo) / 2;
    paredes.push([p[0] - dx, p[1] - dz, p[0] + dx, p[1] + dz]);
  };
  const farola = (p: P) => {
    const y = suelo(...p);
    caja(m("#8d939a"), p[0], y + 2.6, p[1], 0.12, 5.2, 0.12);
    caja(m("#efe6c8"), p[0], y + 5.25, p[1], 0.5, 0.16, 0.26); // color de farol: se enciende de noche
    farolas.push(p);
  };

  // --- Bajada hacia la presa ---
  const verja: P[] = [[-3179, 4124], [-3166, 4167], [-3150, 4185]], muro: P[] = [[-3150, 4185], [-3139, 4197], [-3108, 4230], [-3106, 4278], [-3105, 4296]];
  // Zócalo de piedra, pilares de ladrillo y barrotes.
  alLado(verja, 3.6, 3, (p, giro) => {
    const y = suelo(...p);
    obra(m("#b08d70", "piedra"), p[0], y + 0.35, p[1], 3.02, 0.9, 0.35, giro);
    for (let s = -1.2; s <= 1.21; s += 0.2) caja(m("#24262a"), p[0] + Math.cos(giro) * s, y + 1.35, p[1] - Math.sin(giro) * s, 0.025, 1.1, 0.025, giro);
    caja(m("#24262a"), p[0], y + 1.85, p[1], 2.6, 0.04, 0.04, giro);
    const px = p[0] + Math.cos(giro) * 1.5, pz = p[1] - Math.sin(giro) * 1.5;
    obra(m("#b4603c", "ladrillo"), px, y + 0.95, pz, 0.55, 2.2, 0.55, giro);
    obra(m("#d8cdb8", "hormigon"), px, y + 2.12, pz, 0.68, 0.14, 0.68, giro);
    choca(p, giro, 3);
  });
  // Muro de piedra en seco: mampuestos instanciados de tamaños y tonos distintos.
  const tonos = ["#8a6a55", "#a08068", "#6f5a4d", "#b59a80"];
  const piedra = () => new THREE.DodecahedronGeometry(0.5, 0);
  alLado(muro, 3.6, 0.42, (p, giro, k) => {
    const y = suelo(...p);
    for (let h = 0; h < 3; h++) {
      const n = k * 3 + h, desvio = ((n * 7) % 5) * 0.025;
      pieza("piedra", piedra, m(tonos[(n * 5) % 4]), p[0] + desvio, y + 0.17 + h * 0.3, p[1] - desvio, 0.55 + (n % 3) * 0.08, 0.36 + (n % 2) * 0.07, 0.45, giro + (n % 7) * 0.4, (n % 5) * 0.2);
    }
    choca(p, giro, 0.45);
  });
  acera([...verja, ...muro.slice(1)], 2.75, 1.3);
  alLado([...verja, ...muro.slice(1)], 2.3, 24, (p) => farola(p));
  // Setos y matas grandes al otro lado, junto a la verja.
  const bola = () => new THREE.IcosahedronGeometry(1, 1);
  alLado(verja, -3.8, 2.4, (p, _g, k) => pieza("mata", bola, m(k % 2 ? "#4c6b3c" : "#5d7a46"), p[0], suelo(...p) + 0.8, p[1], 1.1 + (k % 3) * 0.2, 1 + (k % 2) * 0.4, 1.1));

  // --- Calle Barrio Nuevo: arbolitos en alcorque y farolas enfrente ---
  const barrio: P[] = [[-3257, 4020], [-3179, 4124]];
  acera(barrio, -3.2, 1.4); acera(barrio, 3.2, 1.4);
  alLado(barrio, -2.9, 7, (p, giro, k) => {
    const y = suelo(...p);
    caja(m("#c9c2b4"), p[0], y + 0.18, p[1], 0.9, 0.24, 0.9, giro);
    pieza("tronco", () => new THREE.CylinderGeometry(0.07, 0.1, 1, 8), m("#6b4f38"), p[0], y + 1.2, p[1], 1, 2.1, 1);
    pieza("mata", bola, m("#6f9a3e"), p[0], y + 2.75, p[1], 0.95 + (k % 3) * 0.1, 0.85, 0.95);
  });
  alLado(barrio, 2.6, 26, (p) => farola(p));

  // --- Jardín junto a la carretera de Maguilla: muro blanco, seto, palmeras, arbustos recortados y bancos ---
  const jardin: P[] = [[-3300, 4064], [-3263, 4083], [-3200, 4113]];
  alLado(jardin, -4.6, 2, (p, giro) => {
    const y = suelo(...p);
    caja(m("#f1efe8"), p[0], y + 0.4, p[1], 2.02, 0.8, 0.25, giro);
    caja(m("#b4603c"), p[0], y + 0.83, p[1], 2.04, 0.08, 0.32, giro);
    choca(p, giro, 2);
  });
  alLado(jardin, -5.4, 1.2, (p, giro, k) => caja(m(k % 2 ? "#3f5f34" : "#476a39"), p[0], suelo(...p) + 0.95, p[1], 1.25, 0.6, 0.7, giro));
  const hoja = () => new THREE.ConeGeometry(0.28, 2.4, 4).translate(0, 1.2, 0).scale(1, 1, 0.25);
  alLado(jardin, -6.6, 14, (p) => {
    const y = suelo(...p);
    pieza("estipe", () => new THREE.CylinderGeometry(0.2, 0.26, 1, 10), m("#7a5c3e"), p[0], y + 1.7, p[1], 1, 3.4, 1);
    for (let h = 0; h < 11; h++) pieza("hoja", hoja, m(h % 2 ? "#4f7d35" : "#629141"), p[0], y + 3.4, p[1], 1, 1, 1, (h * Math.PI * 2) / 11, 1.05 + (h % 3) * 0.3);
  });
  alLado(jardin, -6, 9, (p, _g, k) => { if (k % 2) pieza("mata", bola, m("#557a3a"), p[0] + 1.2, suelo(...p) + 0.65, p[1], 0.75, 0.75, 0.75); });
  acera(jardin, -3.3, 2);
  alLado(jardin, -3.9, 16, (p, giro) => {
    const y = suelo(...p);
    caja(m("#8a6a3c"), p[0], y + 0.55, p[1], 1.6, 0.08, 0.45, giro);
    caja(m("#8a6a3c"), p[0] - Math.sin(giro) * 0.2, y + 0.88, p[1] - Math.cos(giro) * 0.2, 1.6, 0.3, 0.06, giro);
    for (const s of [-0.65, 0.65]) caja(m("#33363a"), p[0] + Math.cos(giro) * s, y + 0.3, p[1] - Math.sin(giro) * s, 0.08, 0.5, 0.4, giro);
  });
  alLado(jardin, 2.8, 30, (p) => farola(p));

  for (const s of series.values()) {
    const malla = new THREE.InstancedMesh(s.g, s.mat, s.t.length);
    s.t.forEach((t, k) => malla.setMatrixAt(k, t));
    malla.computeBoundingSphere();
    grupo.add(malla);
  }
  grupo.traverse((x) => (x.userData.hito = "camino"));
  return { grupo, paredes, farolas, ficha: "Camino a la presa · APROXIMADO (según Street View; posiciones a ojo)" };
}
