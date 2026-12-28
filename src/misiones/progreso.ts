/** Estados de las misiones sencillas, sin Three.js ni DOM. Los personajes y lo que les pasa son ficticios. */
export interface Progreso {
  v: 1;
  /** Metas ya cumplidas, por nombre. */
  hechos: string[];
  pos: { x: number; z: number; rumbo: number } | null;
  /** Segundos acumulados (la del coche va contrarreloj) y mejor marca. */
  tiempo: number;
  mejor: number | null;
}
/** Pasos en orden; dentro de un paso, las metas se cumplen en cualquier orden. */
export type Pasos = readonly (readonly string[])[];

export const nuevo = (mejor: number | null = null): Progreso => ({ v: 1, hechos: [], pos: null, tiempo: 0, mejor });
export const paso = (pasos: Pasos, p: Progreso) => pasos.findIndex((m) => m.some((x) => !p.hechos.includes(x)));
export const hecha = (pasos: Pasos, p: Progreso) => paso(pasos, p) < 0;
export const pendientes = (pasos: Pasos, p: Progreso) => (pasos[paso(pasos, p)] ?? []).filter((x) => !p.hechos.includes(x));

/** Cumple una meta si toca ahora; repetirla o adelantarse no cambia nada. Al acabar, apunta la marca. */
export function cumplir(pasos: Pasos, p: Progreso, meta: string): Progreso {
  if (!pendientes(pasos, p).includes(meta)) return p;
  const q = { ...p, hechos: [...p.hechos, meta] };
  if (hecha(pasos, q) && q.tiempo > 0) q.mejor = Math.min(q.mejor ?? Infinity, q.tiempo);
  return q;
}

/** Lee lo guardado; cualquier cosa rara devuelve `null` (se empieza de cero). */
export function leerProgreso(pasos: Pasos, texto: string | null): Progreso | null {
  if (!texto) return null;
  let d: any;
  try { d = JSON.parse(texto); } catch { return null; }
  if (!d || d.v !== 1 || !Array.isArray(d.hechos)) return null;
  let p = nuevo(Number.isFinite(d.mejor) && d.mejor > 0 ? d.mejor : null);
  // Se rehace en orden: nada de metas de un paso al que no se ha llegado.
  for (const metas of pasos) for (const m of metas) if (d.hechos.includes(m)) p = cumplir(pasos, p, m);
  p.tiempo = Number.isFinite(d.tiempo) && d.tiempo > 0 ? d.tiempo : 0;
  if (d.pos && [d.pos.x, d.pos.z, d.pos.rumbo].every(Number.isFinite)) p.pos = { x: d.pos.x, z: d.pos.z, rumbo: d.pos.rumbo };
  return p;
}
