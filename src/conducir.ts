/** Coche para conducir por el pueblo: física sencilla, choques con las paredes e interior visto desde el asiento. */
import * as THREE from "three";
import type { fabrica } from "./figuras.ts";
import { rodar, type EstadoCoche } from "./vr-logica.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Segmento = [number, number, number, number];
interface Opciones {
  material: Material; modelos: Pick<ReturnType<typeof fabrica>, "coche">;
  suelo: (x: number, z: number) => number; dentro: (x: number, z: number) => boolean;
  paredes: (x: number, z: number) => Segmento[];
  empujar?: (x: number, z: number, r: number) => [number, number];
  ejes: { ancho: number; pts: number[][] }[];
}
const RADIO = 0.9, OJO = { x: 0.95, y: 1.22, z: -0.36 }; // asiento del conductor (volante a la izquierda)

export function crearCoche(o: Opciones) {
  const coche = o.modelos.coche("turismo", "#a8261f");
  const grupo = new THREE.Group(), inclinado = new THREE.Group();
  grupo.add(inclinado);
  inclinado.add(coche.grupo);
  grupo.visible = false;

  // Interior: lo que se ve desde el asiento (la carrocería de fuera se oculta).
  const cabina = new THREE.Group();
  const pintura = o.material("#a8261f", { roughness: 0.35, metalness: 0.35 }), negro = o.material("#1c1e22", { roughness: 0.8 }), gris = o.material("#3b3f46", { roughness: 0.7 });
  const caja = (m: THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number, inclina = 0, en: THREE.Object3D = cabina) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), m);
    c.position.set(x, y, z);
    c.rotation.z = inclina;
    en.add(c);
    return c;
  };
  caja(pintura, 2.55, 0.8, 0, 1.25, 0.12, 1.6, -0.08); // capó
  caja(negro, 1.75, 0.82, 0, 0.45, 0.22, 1.66); // salpicadero
  caja(negro, 0.9, 0.3, 0, 2.2, 0.08, 1.66); // suelo
  caja(gris, 0.45, 0.55, OJO.z, 0.2, 0.75, 0.5); caja(gris, 0.45, 0.55, -OJO.z, 0.2, 0.75, 0.5); // respaldos
  for (const z of [-0.82, 0.82]) {
    caja(pintura, 0.95, 0.62, z, 1.9, 0.56, 0.07); // puertas
    caja(negro, 1.68, 1.18, z * 0.97, 0.07, 0.82, 0.07, 0.62); // montantes delanteros
    caja(negro, 0.1, 1.18, z * 0.97, 0.09, 0.62, 0.07); // montantes traseros
    caja(pintura, 1.93, 1.0, z * 1.14, 0.1, 0.11, 0.2); // retrovisores
  }
  caja(negro, 0.75, 1.52, 0, 1.35, 0.06, 1.66); // techo
  const volante = new THREE.Group(), aro = new THREE.Group();
  volante.position.set(1.47, 0.92, OJO.z);
  volante.rotation.z = 0.35;
  const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 10, 28).rotateY(Math.PI / 2), negro);
  aro.add(anillo);
  caja(negro, 0, 0, 0, 0.02, 0.03, 0.34, 0, aro); caja(negro, 0, -0.09, 0, 0.02, 0.17, 0.03, 0, aro);
  volante.add(aro);
  cabina.add(volante);
  // Cuentakilómetros.
  const lienzo = document.createElement("canvas");
  lienzo.width = 256; lienzo.height = 128;
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  const reloj = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: textura, toneMapped: false }));
  reloj.position.set(1.52, 0.98, OJO.z + 0.26);
  reloj.rotation.y = -Math.PI / 2;
  cabina.add(reloj);
  let marcado = -1;
  const marcar = (kmh: number, atras = false) => {
    const clave = atras ? -kmh - 1 : kmh;
    if (clave === marcado) return;
    marcado = clave;
    const g = lienzo.getContext("2d")!;
    g.fillStyle = "#0f172a"; g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 72px system-ui"; g.fillText(String(kmh), 100, 68);
    g.font = "600 28px system-ui"; g.fillStyle = "#94a3b8"; g.fillText("km/h", 200, 80);
    g.fillStyle = atras ? "#fbbf24" : "#94a3b8"; g.fillText(atras ? "R" : "D", 200, 36);
    textura.needsUpdate = true;
  };
  marcar(0);
  cabina.visible = false;
  inclinado.add(cabina);

  const estado: EstadoCoche = { x: 0, z: 0, rumbo: 0, v: 0 };
  let activo = false, dentroDelCoche = true, giradas = 0, atras = false;

  const colocar = () => {
    const fx = -Math.sin(estado.rumbo), fz = -Math.cos(estado.rumbo);
    const atras = o.suelo(estado.x, estado.z), delante = o.suelo(estado.x + fx * 2.6, estado.z + fz * 2.6);
    grupo.position.set(estado.x, atras, estado.z);
    grupo.rotation.y = estado.rumbo + Math.PI / 2; // el modelo mira hacia su +x
    inclinado.rotation.z = Math.atan2(delante - atras, 2.6);
    grupo.updateMatrixWorld(true);
  };
  /** Sube al coche en la calle más cercana a (x, z), mirando en el sentido que menos obligue a girar. */
  const subir = (x: number, z: number, rumbo: number) => {
    let mejor = Infinity;
    for (const e of o.ejes) {
      if (e.ancho < 4) continue;
      for (let i = 1; i < e.pts.length; i++) {
        const a = e.pts[i - 1], b = e.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        if (l < 5) continue;
        const t = Math.min(1 - 2 / l, Math.max(2 / l, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l)));
        const px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
        if (d >= mejor) continue;
        mejor = d;
        const sentido = -Math.sin(rumbo) * dx - Math.cos(rumbo) * dz >= 0 ? 1 : -1;
        Object.assign(estado, { x: px, z: pz, rumbo: Math.atan2((-dx * sentido) / l, (-dz * sentido) / l), v: 0 });
      }
    }
    activo = grupo.visible = true;
    atras = false;
    marcar(0);
    colocar();
  };
  const bajar = () => {
    activo = false;
    estado.v = 0;
    ver(false); // el coche se queda aparcado donde estaba
    colocar();
  };
  /** Desde el asiento se ve el interior; desde fuera, la carrocería. */
  const ver = (desdeDentro: boolean) => {
    dentroDelCoche = desdeDentro;
    cabina.visible = desdeDentro;
    coche.carroceria.visible = !desdeDentro;
    for (const r of coche.ruedas) r.direccion.visible = !desdeDentro;
  };

  /** Separa de las paredes las dos esquinas de círculo del coche; devuelve cuánto ha habido que corregir. */
  const chocar = () => {
    let empuje = 0;
    for (let it = 0; it < 2; it++) for (const s of [0.1, 2.5]) {
      const fx = -Math.sin(estado.rumbo), fz = -Math.cos(estado.rumbo);
      let x = estado.x + fx * s, z = estado.z + fz * s;
      const x0 = x, z0 = z;
      for (const [ax, az, bx, bz] of o.paredes(x, z)) {
        const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
        const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t, d = Math.hypot(x - cx, z - cz);
        if (d < RADIO && d > 1e-6) { x = cx + ((x - cx) / d) * RADIO; z = cz + ((z - cz) / d) * RADIO; }
      }
      if (o.empujar) [x, z] = o.empujar(x, z, RADIO);
      estado.x += x - x0;
      estado.z += z - z0;
      empuje += Math.hypot(x - x0, z - z0);
    }
    return empuje;
  };
  /** `gas` de −1 (atrás) a 1; `mando` de −1 (izquierda) a 1; `freno` de 0 a 1. Devuelve true si ha chocado. */
  const conducir = (gas: number, mando: number, dt: number, freno = 0) => {
    let golpe = false;
    const pasos = Math.max(1, Math.ceil((Math.abs(estado.v) * dt) / 0.3)); // subpasos: no atravesar muros
    for (let k = 0; k < pasos; k++) {
      const antes = { ...estado };
      const angulo = rodar(estado, gas, mando, dt / pasos, freno);
      if (!o.dentro(estado.x, estado.z)) Object.assign(estado, antes, { v: 0 });
      const empuje = chocar();
      if (empuje > 0.01) { golpe ||= Math.abs(estado.v) > 2; estado.v *= Math.max(0, 1 - empuje * 2); }
      for (const r of coche.ruedas) if (r.delantera) r.direccion.rotation.y = -angulo;
      giradas += (estado.v * dt) / pasos / 0.31;
      for (const r of coche.ruedas) r.giro.rotation.z = -giradas;
    }
    aro.rotation.x += (mando * 2 - aro.rotation.x) * Math.min(1, dt * 10);
    marcar(Math.round(Math.abs(estado.v) * 3.6), atras);
    colocar();
    return golpe;
  };
  /** Punto del coche (en sus propios ejes) en coordenadas del mundo. */
  const punto = (x: number, y: number, z: number) => inclinado.localToWorld(new THREE.Vector3(x, y, z));
  grupo.traverse((x) => (x.raycast = () => {}));
  return {
    grupo, estado, subir, bajar, conducir, ver, punto,
    ojo: () => punto(OJO.x, OJO.y, OJO.z),
    /** Sitio donde queda el visitante al bajar: junto a la puerta del conductor. */
    puerta: () => punto(0.9, 0, -1.8),
    /** Marcha puesta: con la marcha atrás, el acelerador empuja hacia atrás. */
    cambiarMarcha: () => { atras = !atras; marcar(Math.round(Math.abs(estado.v) * 3.6), atras); },
    get atras() { return atras; },
    get activo() { return activo; }, get desdeDentro() { return dentroDelCoche; },
  };
}
