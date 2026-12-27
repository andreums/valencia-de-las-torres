/** Lógica del recorrido en VR sin Three.js ni DOM, para poder probarla en Node. Unidades: metros y radianes. */
export const ANGULOS = [30, 45, 15];
export type Pared = [number, number, number, number];
export interface Terreno {
  cota: (x: number, z: number) => number | null; // terreno; null fuera de él
  apoyo: (x: number, z: number) => number; // lo que se pisa: terreno, acera o losa
  ocupado: (x: number, z: number) => boolean; // dentro de un edificio
  paredes: (x: number, z: number) => Iterable<Pared>; // las que pasan cerca del punto
  muebles: [number, number, number][]; // x, z, radio
}
export type Motivo = "" | "fuera del terreno" | "dentro de un edificio" | "pegado a una pared" | "sobre un obstáculo" | "pendiente excesiva" | "demasiado lejos" | "hay una pared en medio" | "no apunta al suelo";

const aSegmento = (x: number, z: number, [ax, az, bx, bz]: Pared) => {
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
};
const lado = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));

export function cruzaPared(t: Terreno, ax: number, az: number, bx: number, bz: number) {
  for (const [px, pz, qx, qz] of t.paredes((ax + bx) / 2, (az + bz) / 2))
    if (lado(ax, az, bx, bz, px, pz) * lado(ax, az, bx, bz, qx, qz) < 0 && lado(px, pz, qx, qz, ax, az) * lado(px, pz, qx, qz, bx, bz) < 0) return true;
  return false;
}

/** ¿Se puede estar de pie ahí? */
export function validarDestino(t: Terreno, x: number, z: number, radio = 0.35): Motivo {
  if (t.cota(x, z) === null) return "fuera del terreno";
  if (t.ocupado(x, z)) return "dentro de un edificio";
  for (const p of t.paredes(x, z)) if (aSegmento(x, z, p) < radio) return "pegado a una pared";
  if (t.muebles.some(([mx, mz, r]) => Math.hypot(x - mx, z - mz) < r + radio)) return "sobre un obstáculo";
  // La pendiente se mide en el terreno (un bordillo no es una cuesta) y el escalón aparte.
  const h = (dx: number, dz: number) => t.cota(x + dx, z + dz) ?? t.cota(x, z)!;
  if (Math.hypot(h(0.4, 0) - h(-0.4, 0), h(0, 0.4) - h(0, -0.4)) / 0.8 > Math.tan((15 * Math.PI) / 180)) return "pendiente excesiva";
  if (t.apoyo(x, z) - t.cota(x, z)! > 0.6) return "sobre un obstáculo";
  return "";
}

/** Arco del teletransporte desde un mando: hasta dónde llega y si vale como destino. */
export function apuntar(t: Terreno, origen: [number, number, number], dir: [number, number, number], alcance = 20) {
  const puntos: [number, number, number][] = [origen], L = Math.hypot(...dir) || 1, v = 10;
  let [px, py, pz] = origen;
  if (dir[1] / L > 0.9) return { puntos: [origen, origen], x: px, z: pz, motivo: "no apunta al suelo" as Motivo };
  for (let k = 1; k <= 120; k++) {
    const s = k * 0.025;
    const x = origen[0] + (dir[0] / L) * v * s, y = origen[1] + (dir[1] / L) * v * s - 4.9 * s * s, z = origen[2] + (dir[2] / L) * v * s;
    if (cruzaPared(t, px, pz, x, z)) return { puntos: [...puntos, [x, y, z] as [number, number, number]], x, z, motivo: "hay una pared en medio" as Motivo };
    const suelo = t.cota(x, z) === null ? null : t.apoyo(x, z);
    if (suelo !== null && y <= suelo) {
      puntos.push([x, suelo, z]);
      const motivo: Motivo = Math.hypot(x - origen[0], z - origen[2]) > alcance ? "demasiado lejos" : validarDestino(t, x, z);
      return { puntos, x, z, motivo };
    }
    puntos.push([x, y, z]);
    [px, py, pz] = [x, y, z];
  }
  return { puntos, x: px, z: pz, motivo: "no apunta al suelo" as Motivo };
}

/** Posición del grupo del jugador (girado `giro`) para que la cabeza, en `local`, caiga sobre `destino`. */
export function grupoPara(destino: { x: number; z: number }, giro: number, local: { x: number; z: number }) {
  const c = Math.cos(giro), s = Math.sin(giro);
  return { x: destino.x - (local.x * c + local.z * s), z: destino.z - (-local.x * s + local.z * c) };
}
export const cabezaEn = (grupo: { x: number; z: number }, giro: number, local: { x: number; z: number }) => ({
  x: grupo.x + local.x * Math.cos(giro) + local.z * Math.sin(giro), z: grupo.z - local.x * Math.sin(giro) + local.z * Math.cos(giro),
});

/** Giro por pasos: un paso al empujar el joystick y no otro hasta soltarlo. Devuelve -1, 0 o 1. */
export function pasoGiro(estado: { suelto: boolean }, eje: number) {
  if (Math.abs(eje) < 0.3) estado.suelto = true;
  if (!estado.suelto || Math.abs(eje) < 0.7) return 0;
  estado.suelto = false;
  return Math.sign(eje);
}

/** Nivel de calidad (0 la mejor, 2 la más ligera). Solo baja: con la imagen sincronizada a 72 Hz, ir a tiempo se mide
 *  siempre como 13,9 ms y no dice cuánto sobra; volver a subir haría aparecer y desaparecer cosas sin parar. */
export function ajustarNivel(nivel: number, ms: number[], objetivo = 72) {
  if (ms.length < 30) return { nivel, mediana: 0, p95: 0 };
  const o = [...ms].sort((a, b) => a - b), mediana = o[o.length >> 1], p95 = o[Math.floor(o.length * 0.95)];
  return { nivel: mediana > (1000 / objetivo) * 1.15 ? Math.min(2, nivel + 1) : nivel, mediana, p95 };
}

/** Gestos de una mano a partir de las puntas de los dedos (metros). Con histéresis: se cierra a menos de 1,8 cm y se
 *  suelta a más de 3,5 cm, para que el temblor no dispare dos veces. El índice manda sobre el corazón. */
export function gestos(pulgar: number[], indice: number[], medio: number[], antes: { pinza: boolean; medio: boolean; menu?: boolean }, anular?: number[]) {
  const a = (q: number[]) => Math.hypot(q[0] - pulgar[0], q[1] - pulgar[1], q[2] - pulgar[2]);
  const di = a(indice), dm = a(medio);
  const pinza = antes.medio ? false : di < (antes.pinza ? 0.035 : 0.018);
  const gira = !pinza && dm < (antes.medio ? 0.035 : 0.018) && dm < di, dn = anular ? a(anular) : Infinity;
  return { pinza, medio: gira, menu: !pinza && !gira && dn < (antes.menu ? 0.035 : 0.018) && dn < di && dn < dm };
}

/** Salto: medio metro escaso y poco más de medio segundo. No se puede saltar otra vez en el aire. */
export function crearSalto() {
  let alto = 0, v = 0;
  return {
    saltar() { if (alto === 0 && v === 0) v = 3; },
    avanzar(dt: number) {
      if (v === 0 && alto === 0) return 0;
      alto += v * dt - 4.9 * dt * dt;
      v -= 9.8 * dt;
      if (alto <= 0) alto = v = 0;
      return alto;
    },
    cortar() { alto = v = 0; },
    get alto() { return alto; },
  };
}

/** Forma de la mano, con posiciones relativas a cualquier origen común: puño cerrado (para agarrar) o palma abierta
 *  vuelta hacia la cara (para el menú). `puntas` son índice, corazón, anular y meñique. */
export function formaMano(
  muneca: number[], puntas: number[][], baseIndice: number[], baseMenique: number[], cabeza: number[], izquierda: boolean, antes = false,
) {
  const resta = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const largo = (v: number[]) => Math.hypot(v[0], v[1], v[2]);
  const lejos = puntas.map((p) => largo(resta(p, muneca)));
  const punyo = lejos.every((d) => d < (antes ? 0.12 : 0.1));
  const a = resta(baseIndice, muneca), b = resta(baseMenique, muneca), k = izquierda ? -1 : 1;
  const n = [(a[1] * b[2] - a[2] * b[1]) * k, (a[2] * b[0] - a[0] * b[2]) * k, (a[0] * b[1] - a[1] * b[0]) * k];
  const c = resta(cabeza, muneca);
  const palma = lejos.every((d) => d > 0.135) && (n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) / (largo(n) * largo(c) || 1) > 0.75;
  return { punyo, palma };
}

/** Coche del visitante. `rumbo` como el del peatón (avance = −sen, −cos); `volante` positivo gira a la derecha. */
export interface EstadoCoche { x: number; z: number; rumbo: number; v: number }
/** `gas` de −1 a 1 (el signo dice hacia dónde empuja el motor); `freno` de 0 a 1 solo detiene, nunca mueve. */
export function rodar(c: EstadoCoche, gas: number, volante: number, dt: number, freno = 0) {
  const TOPE = 14, ATRAS = -3.5; // m/s: unos 50 km/h hacia delante
  if (freno > 0) c.v = Math.sign(c.v) * Math.max(0, Math.abs(c.v) - 9 * freno * dt);
  else if (gas > 0) c.v = c.v < 0 ? Math.min(0, c.v + 9 * dt) : Math.min(TOPE * gas, Math.max(c.v - 4 * dt, c.v + 4.5 * gas * dt));
  else if (gas < 0) c.v = c.v > 0 ? Math.max(0, c.v + 9 * gas * dt) : Math.max(ATRAS, c.v + 2.5 * gas * dt);
  else c.v = Math.sign(c.v) * Math.max(0, Math.abs(c.v) - 1.8 * dt);
  const angulo = 0.6 / (1 + Math.abs(c.v) / 9); // a más velocidad, menos giran las ruedas
  c.rumbo -= (c.v / 2.6) * Math.tan(volante * angulo) * dt;
  c.x -= Math.sin(c.rumbo) * c.v * dt;
  c.z -= Math.cos(c.rumbo) * c.v * dt;
  return angulo * volante;
}
