/** Recorrido aéreo automático: la cámara sigue una curva suave por unos puntos del casco. */
import * as THREE from "three";

/** `p` = cámara y `m` = punto al que mira, como [x, altura sobre el terreno, z]. */
export interface Parada { p: [number, number, number]; m: [number, number, number]; s: number; texto: string }

export function crearVuelo(paradas: Parada[], suelo: (x: number, z: number) => number) {
  const punto = ([x, a, z]: number[]) => new THREE.Vector3(x, suelo(x, z) + a, z);
  const camino = new THREE.CatmullRomCurve3(paradas.map((v) => punto(v.p)), false, "centripetal");
  const mirada = new THREE.CatmullRomCurve3(paradas.map((v) => punto(v.m)), false, "centripetal");
  const total = paradas.slice(1).reduce((s, v) => s + v.s, 0);
  const objetivo = new THREE.Vector3();
  return {
    total,
    objetivo,
    /** Coloca la cámara en el instante t (s). Devuelve el rótulo, o null si el vuelo ha terminado. */
    mover(camara: THREE.PerspectiveCamera, t: number): string | null {
      let i = 0, resto = Math.min(t, total);
      while (i < paradas.length - 2 && resto > paradas[i + 1].s) resto -= paradas[++i].s;
      let f = Math.min(1, resto / paradas[i + 1].s);
      if (i === 0) f = f * f * (2 - f); // arranque suave
      if (i === paradas.length - 2) f = f + f * f - f * f * f; // frenada suave
      const u = (i + f) / (paradas.length - 1);
      camara.position.copy(camino.getPoint(u));
      camara.lookAt(objetivo.copy(mirada.getPoint(u)));
      return t >= total ? null : paradas[f < 0.5 ? i : i + 1].texto;
    },
  };
}
