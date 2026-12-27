/** Entrada del Parque de la Presa y el paso del arroyo Riscal junto a ella: badén, pasarela, muro blanco,
 *  cañaveral, vallado de madera, carteles y armarios. Dibujado A OJO sobre Street View (septiembre de 2025);
 *  el cauce (trazado, ancho y fondo) sí está medido en LiDAR (cauce.ts). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { enCauce } from "./arroyo.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Suelo = (x: number, z: number) => number;
type P = [number, number];

/** Donde el camino cruza el arroyo (sin puente) y eje de la pasarela, 5 m al oeste. */
export const VADO: P = [-3105.5, 4275.5];
export const PASARELA = { x: -3110.6, z0: 4272.5, z1: 4287.5, medio: 0.85 };

export function crearPresa(suelo: Suelo, material: Material) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [];
  const poner = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z); grupo.add(o);
    return o;
  };
  /** Barra entre dos puntos. */
  const barra = (m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, alto: number, grueso = alto) => {
    const d = b.clone().sub(a), o = poner(new THREE.BoxGeometry(d.length(), alto, grueso), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
    return o;
  };
  const en = (x: number, z: number, h = 0) => new THREE.Vector3(x, suelo(x, z) + h, z);
  const caja = (color: string, x: number, z: number, ancho: number, alto: number, fondo: number, base = 0) =>
    poner(new THREE.BoxGeometry(ancho, alto, fondo), material(color), x, suelo(x, z) + base + alto / 2, z);

  // --- Badén: losa sobre el cauce, a ras de camino, con la lámina de agua que la rebosa ---
  const hormigon = material("#bdb6a6"), agua = material("#5d6f66", { roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.75 });
  const franja = (m: THREE.Material, x: number, ancho: number, z0: number, z1: number, h: number) => {
    const n = Math.ceil(z1 - z0), pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      pos.push(x - ancho / 2, suelo(x - ancho / 2, z) + h, z, x + ancho / 2, suelo(x + ancho / 2, z) + h, z);
      if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    grupo.add(new THREE.Mesh(g, m));
  };
  franja(hormigon, VADO[0], 5.2, VADO[1] - 7, VADO[1] + 7, 0.15);
  franja(agua, VADO[0] - 0.2, 4.9, VADO[1] - 1.8, VADO[1] + 1.6, 0.175);

  // --- Pasarela peatonal: tablero algo elevado, muretes de piedra y barandilla con cruces de San Andrés ---
  const { x: px, z0, z1, medio } = PASARELA, L = z1 - z0, y0 = suelo(px, z0), y1 = suelo(px, z1);
  const cota = (z: number) => {
    const s = THREE.MathUtils.clamp(z - z0, 0, L);
    return y0 + ((y1 - y0) * s) / L + 0.55 * Math.min(1, s / 3, (L - s) / 3);
  };
  const piedra = material("#b3a48d", { flatShading: true }), tubo = material("#8f979c", { metalness: 0.6, roughness: 0.35 });
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = z0 + (L * i) / n, b = z0 + (L * (i + 1)) / n;
    barra(hormigon, new THREE.Vector3(px, cota(a) - 0.09, a), new THREE.Vector3(px, cota(b) - 0.09, b), 0.18, medio * 2);
    for (const lado of [-medio, medio]) {
      const x = px + lado, pa = new THREE.Vector3(x, cota(a), a), pb = new THREE.Vector3(x, cota(b), b), h = new THREE.Vector3(0, 1, 0);
      barra(tubo, pa, pa.clone().add(h), 0.05);
      barra(tubo, pa.clone().add(h), pb.clone().add(h), 0.06);
      barra(tubo, pa.clone().addScaledVector(h, 0.15), pb.clone().add(h).addScaledVector(h, -0.12), 0.02);
      barra(tubo, pa.clone().addScaledVector(h, 0.88), pb.clone().addScaledVector(h, 0.15), 0.02);
      // Muretes solo en los arranques, donde hay tierra debajo.
      if (i < 2 || i >= n - 2) {
        const zm = (a + b) / 2, abajo = suelo(x, zm) - 0.6, arriba = cota(zm) - 0.05;
        caja("#b3a48d", x, zm, 0.3, arriba - abajo, L / n, abajo - suelo(x, zm)).material = piedra;
      }
    }
  }
  for (const lado of [-medio, medio]) paredes.push([px + lado, z0, px + lado, z1]);

  // Muro encalado al oeste del camino, pasado el badén, con barandilla encima.
  const blanco = material("#eeece4");
  for (let z = 4250; z < VADO[1] - 5; z += 3) {
    barra(blanco, en(-3109, z, 0.35), en(-3109, z + 3, 0.35), 0.8, 0.3);
    barra(tubo, en(-3109, z, 1.15), en(-3109, z + 3, 1.15), 0.05);
    barra(tubo, en(-3109, z, 0.7), en(-3109, z, 1.15), 0.04);
  }
  paredes.push([-3109, 4250, -3109, VADO[1] - 5]);

  // Barandilla verde de la orilla, aguas abajo (suroeste).
  const verde = material("#6f9a55");
  const orilla: P[] = [[-3112.5, 4287.5], [-3118, 4293.5], [-3126, 4298.5], [-3136, 4303]];
  for (let i = 1; i < orilla.length; i++) {
    const a = orilla[i - 1], b = orilla[i];
    for (const h of [0.55, 1]) barra(verde, en(...a, h), en(...b, h), 0.06);
    for (let k = 0; k < 4; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / 4, z = a[1] + ((b[1] - a[1]) * k) / 4;
      barra(verde, en(x, z), en(x, z, 1), 0.05);
    }
    paredes.push([...a, ...b]);
  }

  // --- Vallado de troncos del parque (poste cada 2 m y dos travesaños) ---
  const tronco = material("#8a6a48", { flatShading: true });
  const valla = (puntos: P[]) => {
    for (let i = 1; i < puntos.length; i++) {
      const [ax, az] = puntos[i - 1], [bx, bz] = puntos[i], l = Math.hypot(bx - ax, bz - az), trozos = Math.max(1, Math.round(l / 2));
      for (let k = 0; k <= trozos; k++) {
        const x = ax + ((bx - ax) * k) / trozos, z = az + ((bz - az) * k) / trozos;
        barra(tronco, en(x, z, -0.1), en(x, z, 1.1), 0.14);
        if (!k) continue;
        const xa = ax + ((bx - ax) * (k - 1)) / trozos, za = az + ((bz - az) * (k - 1)) / trozos;
        for (const h of [0.5, 0.9]) barra(tronco, en(xa, za, h), en(x, z, h), 0.1);
      }
      paredes.push([ax, az, bx, bz]);
    }
  };
  // Pasa por DETRÁS de los armarios, el panel y la caseta; el hueco es la entrada.
  valla([[-3097, 4272], [-3093, 4278.5]]);
  valla([[-3089.5, 4280], [-3078, 4284.5], [-3072, 4290.5], [-3030, 4293]]);

  // --- Junto a la entrada: armarios, torre metálica, señales, panel, caseta de madera y contenedor ---
  for (const [x, z] of [[-3092.4, 4284.6], [-3091, 4287]] as P[]) {
    caja("#c9bca0", x, z, 1.25, 1.45, 0.6);
    caja("#d9d9d4", x - 0.1, z + 0.32, 0.45, 0.45, 0.04, 0.75);
  }
  const acero = material("#9ea6ab", { metalness: 0.7, roughness: 0.35 }), [tx, tz] = [-3090.5, 4282.5];
  const pata = (i: number) => [(i & 1 ? 1 : -1) * 0.25, (i & 2 ? 1 : -1) * 0.25];
  for (let i = 0; i < 4; i++) { const [dx, dz] = pata(i); barra(acero, en(tx + dx, tz + dz), en(tx + dx, tz + dz, 9), 0.05); }
  for (let h = 0; h < 9; h += 0.7) for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) {
    const a = pata(i), b = pata(j);
    barra(acero, en(tx + a[0], tz + a[1], h), en(tx + b[0], tz + b[1], h + 0.7), 0.025);
  }
  const letrero = (lineas: string[], fondo: string, tinta: string, w: number, h: number, x: number, y: number, z: number) => {
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    c.width = Math.round(w * 200); c.height = Math.round(h * 200);
    g.fillStyle = fondo; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = tinta; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `700 ${Math.floor((c.height / (lineas.length + 0.6)) * 0.6)}px system-ui`;
    lineas.forEach((t, i) => g.fillText(t, c.width / 2, (c.height * (i + 0.8)) / (lineas.length + 0.6), c.width - 6));
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const o = poner(new THREE.PlaneGeometry(w, h), material("#ffffff", { map }), x, suelo(x, z) + y, z);
    o.rotation.y = -0.35; // hacia el cruce
    return o;
  };
  const poste = (x: number, z: number, alto: number) => barra(acero, en(x, z), en(x, z, alto), 0.07);
  // Aviso de badén.
  poste(-3090.6, 4288.4, 2);
  const triangulo = (r: number, color: string, y: number, z: number) => {
    const o = poner(new THREE.CircleGeometry(r, 3), material(color), -3090.6, suelo(-3090.6, 4288.4) + y, 4288.4 + z);
    o.rotation.set(0, 0, Math.PI / 2);
  };
  triangulo(0.5, "#c0392b", 2.2, 0.045);
  triangulo(0.36, "#f7f5ef", 2.2, 0.052);
  letrero(["PROHIBIDO EL PASO", "CON BADÉN INUNDADO"], "#f7f5ef", "#1b1b1b", 0.75, 0.32, -3090.6, 1.65, 4288.46);
  // Panel informativo (sin reproducir escudos ni su texto).
  for (const dx of [-0.75, 0.75]) poste(-3082.4 + dx, 4286.7 - dx * 0.35, 3);
  letrero(["", "", "", ""], "#f4f4f0", "#1b1b1b", 1.8, 2, -3082.4, 2.1, 4286.75);
  letrero([" "], "#2b4a9a", "#ffffff", 1.8, 0.55, -3082.39, 1.4, 4286.77);
  // Caseta de listones con tejadillo y contenedor verde.
  const [bx, bz] = [-3078.4, 4287.2];
  for (const [dx, dz] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]]) barra(tronco, en(bx + dx, bz + dz), en(bx + dx, bz + dz, 2.2), 0.1);
  for (let k = 0; k < 9; k++) caja("#6f4a2c", bx - 0.8 + k * 0.2, bz - 0.6, 0.14, 1.7, 0.04);
  caja("#5a3b28", bx, bz, 2.1, 0.1, 1.7, 2.2).rotation.z = 0.12;
  caja("#2f7d46", bx + 0.2, bz + 1.2, 1.3, 1, 0.8, 0.18);
  caja("#25663a", bx + 0.2, bz + 1.2, 1.35, 0.12, 0.85, 1.18);
  paredes.push([bx - 0.9, bz - 0.6, bx + 0.9, bz - 0.6]);
  // Límite de 20 junto al badén y farola.
  const disco = (r: number, color: string, z: number) => {
    const o = poner(new THREE.CircleGeometry(r, 20), material(color), -3101.8, suelo(-3101.8, 4281) + 2.1, 4281 + z);
    o.rotation.y = 0;
  };
  poste(-3101.8, 4281, 2);
  disco(0.34, "#c0392b", 0.045);
  disco(0.27, "#f7f5ef", 0.052);
  letrero(["20"], "#f7f5ef", "#111111", 0.34, 0.26, -3101.8, 2.1, 4281.06).rotation.y = 0;
  barra(acero, en(-3112.8, 4288.5), en(-3112.8, 4288.5, 6.5), 0.12);
  for (const dx of [-0.35, 0.35]) caja("#e8e8e2", -3112.8 + dx, 4288.5, 0.45, 0.16, 0.22, 6.45);

  // --- Cañaveral: cañas altas en las orillas, aguas abajo del badén ---
  const hoja = (giro: number, incl: number, alto: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.012, 0, 0, 0.012, 0, 0, incl, alto, 0, incl * 0.5, alto * 0.55, 0, incl * 0.5 + 0.22, alto * 0.72, 0, incl * 0.55, alto * 0.64, 0], 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    return g.rotateY(giro);
  };
  const piezas = Array.from({ length: 16 }, (_, i) => {
    const g = hoja(i * 2.4, 0.05 + (i % 4) * 0.05, 0.75 + (i % 5) * 0.06);
    g.translate(Math.cos(i * 1.7) * 0.18 * (i % 3), 0, Math.sin(i * 1.7) * 0.18 * (i % 3));
    return g;
  });
  const pos = piezas.flatMap((g) => Array.from(g.getAttribute("position").array)), nor = piezas.flatMap((g) => Array.from(g.getAttribute("normal").array));
  const mata = new THREE.BufferGeometry();
  mata.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  mata.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  const matCana = material("#86a94e");
  let semilla = 7;
  const azar = () => ((semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296);
  const sitios: P[] = [];
  for (let intento = 0; intento < 20000 && sitios.length < 220; intento++) {
    const x = -3136 + azar() * 24.5, z = 4264 + azar() * 40;
    if (enCauce(x, z, 0.3) && !enCauce(x, z, -2) && !(Math.abs(x - px) < 2)) sitios.push([x, z]);
  }
  // Juncos al este del badén, donde acaba la traza medida (a ojo).
  for (let i = 0; i < 90; i++) sitios.push([-3101.5 + azar() * 6, 4264 + azar() * 9]);
  const canas = new THREE.InstancedMesh(mata, matCana, sitios.length), o = new THREE.Object3D();
  sitios.forEach(([x, z], i) => {
    o.position.set(x, suelo(x, z) - 0.5, z);
    o.rotation.y = azar() * 6.28;
    o.scale.set(1.6, x > -3102 ? 1.1 + azar() * 0.9 : 3 + azar() * 1.8, 1.6);
    o.updateMatrix();
    canas.setMatrixAt(i, o.matrix);
  });
  canas.raycast = () => {};
  grupo.add(canas);

  // Una malla por color: las barras sueltas serían cientos de llamadas de dibujo.
  const porColor = new Map<string, { material: THREE.Material; formas: THREE.BufferGeometry[] }>();
  for (const m of [...grupo.children]) {
    if (!(m instanceof THREE.Mesh) || m instanceof THREE.InstancedMesh) continue;
    const mm = m.material as THREE.MeshStandardMaterial;
    if (mm.map || mm.transparent) continue;
    m.updateMatrix();
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    g.deleteAttribute("uv");
    const clave = `${mm.color.getHexString()}|${mm.metalness}|${mm.flatShading}`;
    (porColor.get(clave) ?? porColor.set(clave, { material: mm, formas: [] }).get(clave)!).formas.push(g);
    grupo.remove(m);
  }
  for (const { material: m, formas } of porColor.values()) grupo.add(new THREE.Mesh(mergeGeometries(formas)!, m));
  grupo.traverse((m) => (m.userData.hito = "presa"));
  /** Lo que la pasarela levanta sobre el terreno, para pisarla. */
  const alzaEn = (x: number, z: number) => (Math.abs(x - px) < medio && z >= z0 && z <= z1 ? Math.max(0, cota(z) - suelo(x, z)) : 0);
  return { grupo, paredes, alzaEn, canas: matCana as THREE.Material,
    ficha: "Parque de la Presa y badén del arroyo Riscal · entrada, pasarela, vallado y carteles dibujados A OJO (Street View, septiembre de 2025); cauce medido en LiDAR PNOA 2023" };
}
