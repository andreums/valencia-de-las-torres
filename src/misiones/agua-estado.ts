/** «El agua que recuerda»: estados de la misión, sin Three.js ni DOM. Personajes, diálogos e incidente son ficticios. */
export type Pista = "humedad" | "sonido";
export interface Partida {
  v: 1;
  activa: boolean;
  /** Ya se tiene la foto de la vecina. */
  foto: boolean;
  humedad: boolean;
  sonido: boolean;
  /** Se ha mirado la rejilla. */
  rejilla: boolean;
  /** Puñados de hojas y barro sacados de la rejilla. */
  retirado: number;
  fin: boolean;
  pos: { x: number; z: number; rumbo: number } | null;
}
export type Fase = "llegada" | "seguir" | "volver" | "libre";
export const PUNADOS = 3;

export const nueva = (): Partida => ({ v: 1, activa: true, foto: false, humedad: false, sonido: false, rejilla: false, retirado: 0, fin: false, pos: null });
export const abierta = (p: Partida) => p.retirado >= PUNADOS;
export const fase = (p: Partida): Fase => (p.fin ? "libre" : abierta(p) ? "volver" : p.foto ? "seguir" : "llegada");

export const examinar = (p: Partida, pista: Pista): Partida => ({ ...p, [pista]: true });

/** Una interacción con la rejilla: la primera la mira; las siguientes sacan un puñado. Abierta, no hace nada. */
export function rejilla(p: Partida): Partida {
  if (abierta(p)) return p;
  return p.rejilla ? { ...p, retirado: p.retirado + 1 } : { ...p, rejilla: true };
}

/** Hablar con la vecina entrega la foto; con el agua ya suelta, además cierra la misión. */
export const hablar = (p: Partida): Partida => ({ ...p, foto: true, fin: p.fin || abierta(p) });

/** La vecina recuerda algo que el visitante ha visto de verdad. */
export function detalle(p: Partida): string {
  if (p.humedad) return "Y te paraste en la mancha de la cal: esa solo sale cuando el agua se sale de su sitio.";
  if (p.sonido) return "Y la oíste correr por debajo antes de verla. Así la encontraba mi padre.";
  return "Y eran cuatro hojas y un puñado de barro. Lo tenías en la mano.";
}

export const OBJETIVO: Record<Fase, string> = {
  llegada: "Habla con Candela junto al pilar",
  seguir: "Sigue la atarjea Callejón del Pilar arriba y averigua dónde se corta el agua",
  volver: "Vuelve al pilar a ver si corre",
  libre: "El agua vuelve a correr. Pasea a tu aire",
};

/** Lee una partida guardada; cualquier cosa rara devuelve `null` (se empieza de cero). */
export function leer(texto: string | null): Partida | null {
  if (!texto) return null;
  let d: any;
  try { d = JSON.parse(texto); } catch { return null; }
  if (!d || d.v !== 1) return null;
  const si = (x: unknown) => x === true;
  const n = Number.isInteger(d.retirado) ? Math.min(PUNADOS, Math.max(0, d.retirado)) : 0;
  const pos = d.pos && [d.pos.x, d.pos.z, d.pos.rumbo].every(Number.isFinite) && d.pos.x > -3520 && d.pos.x < -3300 && d.pos.z > 4220 && d.pos.z < 4320
    ? { x: d.pos.x, z: d.pos.z, rumbo: d.pos.rumbo } : null;
  const p: Partida = { v: 1, activa: si(d.activa), foto: si(d.foto), humedad: si(d.humedad), sonido: si(d.sonido), rejilla: si(d.rejilla) || n > 0, retirado: n, fin: si(d.fin), pos };
  if (p.fin && !abierta(p)) p.fin = false;
  return p;
}
