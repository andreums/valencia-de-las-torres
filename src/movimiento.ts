/** Peatones y coches: solo lógica (sin Three.js), determinista y probada en pruebas/probar-movimiento.ts. */
export type P = [number, number];
export type Parada = { p: P; pausa?: number; accion?: "parado" | "portal" | "hablar"; mirar?: P; cruce?: string };
export type Cruce = { id: string; a: P; b: P; ancho: number; pintado?: boolean };
export type Tipo = "turismo" | "utilitario" | "furgoneta";
export type Config = {
  /** Coches aparcados y personas quietas repartidos al azar fuera de la zona animada. */
  reparto: { centro: P; radio: number; coches: number; personas: number; desvios: Record<string, number> };
  zona: { centro: P; radio: number };
  distancias: { detalle: number; simple: number; oculto: number };
  cruces: Cruce[];
  peatones: { ropa: string; velocidad?: number; bucle?: boolean; ruta: Parada[] }[];
  recorridos: { id: string; velocidad: number; puntos: P[]; paradas?: { cerca: P; segundos: number }[] }[];
  coches: { tipo: Tipo; color: string; recorrido: string; inicio: number }[];
  aparcados: { tipo: Tipo; color: string; en: P; rumbo: P }[];
};
/** Medidas en metros. `batalla` entre ejes; `trasero` del eje trasero al centro. */
export const TIPOS: Record<Tipo, { largo: number; ancho: number; alto: number; batalla: number; rueda: number }> = {
  turismo: { largo: 4.4, ancho: 1.8, alto: 1.46, batalla: 2.29, rueda: 0.34 },
  utilitario: { largo: 3.9, ancho: 1.7, alto: 1.5, batalla: 2.21, rueda: 0.36 },
  furgoneta: { largo: 4.9, ancho: 1.95, alto: 2.2, batalla: 2.71, rueda: 0.4 },
};

const resta = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const largoDe = (v: P) => Math.hypot(v[0], v[1]);
const mezcla = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ---------- Marcha ----------
/** Longitud de un ciclo (dos pasos), fracción del ciclo con el pie apoyado y altura de la cadera. */
export const MARCHA = { ciclo: 1.1, apoyo: 0.55, cadera: 0.82, muslo: 0.44, pierna: 0.44, alzado: 0.09 };
/** Posición del tobillo respecto a la cadera (adelante, arriba sobre el suelo) en la fase 0..1 del ciclo.
 *  Con el pie apoyado retrocede exactamente lo que avanza el cuerpo: no resbala. */
export function pie(fase: number) {
  const f = fase - Math.floor(fase), { ciclo, apoyo, alzado } = MARCHA, medio = (ciclo * apoyo) / 2;
  if (f < apoyo) return { x: medio - f * ciclo, y: 0, apoyado: true };
  const t = (f - apoyo) / (1 - apoyo), s = t * t * (3 - 2 * t);
  return { x: -medio + 2 * medio * s, y: Math.sin(Math.PI * t) * alzado, apoyado: false };
}
/** Cinemática inversa de la pierna: giro de cadera y de rodilla para poner el tobillo en (x, y). */
export function piernas(x: number, y: number, cadera = MARCHA.cadera) {
  const { muslo: a, pierna: b } = MARCHA, dy = cadera - y, d = Math.min(a + b - 1e-4, Math.hypot(x, dy));
  const rodilla = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
  const muslo = Math.atan2(x, dy) + Math.acos((a * a + d * d - b * b) / (2 * a * d));
  return { muslo, rodilla };
}

// ---------- Recorridos de los coches ----------
/** Recorrido cerrado con las esquinas redondeadas, muestreado cada `paso` metros. */
export function trazar(puntos: P[], radio = 5, paso = 0.5) {
  const denso: P[] = [], n = puntos.length;
  for (let i = 0; i < n; i++) {
    const a = puntos[(i + n - 1) % n], b = puntos[i], c = puntos[(i + 1) % n];
    const da = Math.min(radio, largoDe(resta(a, b)) / 2), dc = Math.min(radio, largoDe(resta(c, b)) / 2);
    const p = mezcla(b, a, da / largoDe(resta(a, b))), q = mezcla(b, c, dc / largoDe(resta(c, b)));
    for (let k = 0; k <= 16; k++) denso.push(mezcla(mezcla(p, b, k / 16), mezcla(b, q, k / 16), k / 16));
  }
  const acum = [0];
  for (let i = 1; i <= denso.length; i++) acum.push(acum[i - 1] + largoDe(resta(denso[i % denso.length], denso[i - 1])));
  const total = acum[acum.length - 1], cuantos = Math.round(total / paso), pts: P[] = [];
  for (let k = 0, i = 0; k < cuantos; k++) {
    const s = (k * total) / cuantos;
    while (acum[i + 1] < s) i++;
    pts.push(mezcla(denso[i], denso[(i + 1) % denso.length], (s - acum[i]) / (acum[i + 1] - acum[i] || 1)));
  }
  return { pts, total, paso: total / cuantos };
}
export type Trazado = ReturnType<typeof trazar>;
export const enTrazado = (t: Trazado, s: number): P => {
  const u = (((s % t.total) + t.total) % t.total) / t.paso, i = Math.floor(u) % t.pts.length;
  return mezcla(t.pts[i], t.pts[(i + 1) % t.pts.length], u - Math.floor(u));
};
const FRENADA = 1.8, ARRANQUE = 1.3, LATERAL = 1.6;
/** Velocidad máxima en cada muestra: limitada por la curva y por lo que se puede frenar antes de la siguiente. */
export function perfil(t: Trazado, maxima: number, paradas: number[]) {
  const n = t.pts.length, v = t.pts.map((_, i) => {
    const a = enTrazado(t, i * t.paso - 2), b = t.pts[i], c = enTrazado(t, i * t.paso + 2);
    const u = resta(b, a), w = resta(c, b), giro = Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]));
    return Math.min(maxima, giro < 1e-3 ? maxima : Math.sqrt((LATERAL * 2) / giro));
  });
  for (const s of paradas) v[Math.round(s / t.paso) % n] = 0;
  for (let k = 2 * n; k >= 0; k--) v[k % n] = Math.min(v[k % n], Math.sqrt(v[(k + 1) % n] ** 2 + 2 * FRENADA * t.paso));
  return v;
}

// ---------- Simulación ----------
export type Coche = { tipo: Tipo; color: string; trazado: Trazado; v: number[]; paradas: { s: number; segundos: number }[]; s: number; rapidez: number; recorrido: number; espera: number; hecha: number };
export type Peaton = { ropa: string; velocidad: number; bucle: boolean; ruta: Parada[]; i: number; sentido: 1 | -1; p: P; rumbo: P; espera: number; recorrido: number; andando: boolean; cruzando: string | null; accion: Parada["accion"] };

/** ¿Está el punto dentro de la franja del cruce (con `margen` más)? */
export function enCruce(c: Cruce, p: P, margen = 0) {
  const d = resta(c.b, c.a), L = largoDe(d), u = resta(p, c.a);
  const a = (u[0] * d[0] + u[1] * d[1]) / L, l = Math.abs(u[0] * d[1] - u[1] * d[0]) / L;
  return a >= -margen && a <= L + margen && l <= c.ancho / 2 + margen;
}

export function crearSimulacion(config: Config) {
  const trazados = new Map(config.recorridos.map((r) => {
    const t = trazar(r.puntos);
    const paradas = (r.paradas ?? []).map((q) => {
      let mejor = 0;
      t.pts.forEach((p, i) => { if (largoDe(resta(p, q.cerca)) < largoDe(resta(t.pts[mejor], q.cerca))) mejor = i; });
      return { s: mejor * t.paso, segundos: q.segundos };
    });
    return [r.id, { t, paradas, v: perfil(t, r.velocidad, paradas.map((p) => p.s)) }];
  }));
  const coches: Coche[] = config.coches.map((c) => {
    const r = trazados.get(c.recorrido)!;
    return { tipo: c.tipo, color: c.color, trazado: r.t, v: r.v, paradas: r.paradas, s: c.inicio * r.t.total, rapidez: 0, recorrido: 0, espera: 0, hecha: -1 };
  });
  const peatones: Peaton[] = config.peatones.map((q) => ({
    ropa: q.ropa, velocidad: q.velocidad ?? 1, bucle: !!q.bucle, ruta: q.ruta, i: 0, sentido: 1, p: [...q.ruta[0].p] as P,
    rumbo: q.ruta[0].mirar ? resta(q.ruta[0].mirar, q.ruta[0].p) : resta(q.ruta[1 % q.ruta.length].p, q.ruta[0].p),
    espera: 0, recorrido: 0, andando: false, cruzando: null, accion: q.ruta.length === 1 ? q.ruta[0].accion : undefined,
  }));
  const cruces = new Map(config.cruces.map((c) => [c.id, c]));

  /** Metros que le faltan al coche para que su morro llegue al cruce; 0 si ya lo está ocupando. */
  const hastaCruce = (coche: Coche, c: Cruce, alcance: number) => {
    const { largo, ancho, batalla } = TIPOS[coche.tipo], morro = batalla + (largo - batalla) / 2, cola = (largo - batalla) / 2;
    for (let d = -cola; d <= morro + alcance; d += 0.4)
      if (enCruce(c, enTrazado(coche.trazado, coche.s + d), ancho / 2)) return Math.max(0, d - morro);
    return Infinity;
  };
  /** Un peatón no puede entrar si hay un coche dentro o tan cerca que no le da tiempo a parar. */
  const ocupado = (id: string) => coches.some((c) => hastaCruce(c, cruces.get(id)!, 20) <= (c.rapidez * c.rapidez) / (2 * FRENADA) + (c.rapidez > 0.1 ? 4 : 0.3));

  function avanzarCoche(c: Coche, dt: number, jugador: P | null, estorbos: P[]) {
    if (c.espera > 0) { c.espera -= dt; c.rapidez = 0; return; }
    const { largo, batalla } = TIPOS[c.tipo], morro = batalla + (largo - batalla) / 2;
    let libre = Infinity; // metros que puede avanzar antes de un obstáculo
    for (const q of peatones) if (q.cruzando) libre = Math.min(libre, hastaCruce(c, cruces.get(q.cruzando)!, 25) - 0.8);
    for (const o of coches) {
      if (o === c || o.trazado !== c.trazado) continue;
      const hueco = (((o.s - c.s) % c.trazado.total) + c.trazado.total) % c.trazado.total;
      libre = Math.min(libre, hueco - morro - 2);
    }
    if (jugador) for (let d = morro; d < morro + 12; d += 0.5)
      if (largoDe(resta(enTrazado(c.trazado, c.s + d), jugador)) < 1.4) { libre = Math.min(libre, d - morro - 1); break; }
    for (const e of estorbos) for (let d = morro - 1; d < morro + 12; d += 0.5) // el coche del visitante
      if (largoDe(resta(enTrazado(c.trazado, c.s + d), e)) < 2) { libre = Math.min(libre, d - morro - 0.5); break; }
    const i = Math.floor((((c.s % c.trazado.total) + c.trazado.total) % c.trazado.total) / c.trazado.paso) % c.v.length;
    let meta = Math.min(c.v[(i + 1) % c.v.length], Math.sqrt(2 * FRENADA * Math.max(0, libre)));
    const parada = c.paradas.findIndex((p) => {
      const falta = (((p.s - c.s) % c.trazado.total) + c.trazado.total) % c.trazado.total;
      return falta < 0.6 || falta > c.trazado.total - 0.3;
    });
    if (parada >= 0 && c.hecha !== parada && c.rapidez < 1.6) { c.espera = c.paradas[parada].segundos; c.hecha = parada; c.rapidez = 0; return; }
    if (parada < 0) c.hecha = -1; else if (c.hecha === parada) meta = Math.max(meta, 1); // arranca tras la parada
    if (libre <= 0.05) meta = 0;
    c.rapidez = meta > c.rapidez ? Math.min(meta, c.rapidez + ARRANQUE * dt) : Math.max(meta, c.rapidez - 2 * FRENADA * dt);
    if (c.rapidez > 0 && meta > 0) c.rapidez = Math.max(c.rapidez, 0.25);
    const paso = Math.min(c.rapidez * dt, Math.max(0, libre));
    c.s += paso; c.recorrido += paso;
  }

  function avanzarPeaton(q: Peaton, dt: number, jugador: P | null, estorbos: P[]) {
    q.andando = false;
    if (q.ruta.length < 2) return;
    if (q.espera > 0) { q.espera -= dt; if (q.espera <= 0) q.accion = undefined; return; }
    const n = q.ruta.length;
    let j = q.i + q.sentido;
    if (q.bucle) j = (j + n) % n;
    else if (j < 0 || j >= n) { q.sentido = -q.sentido as 1 | -1; j = q.i + q.sentido; }
    const desde = q.ruta[q.i], hasta = q.ruta[j];
    const cruce = (q.sentido > 0 ? desde.cruce : hasta.cruce) ?? null;
    if (cruce && !q.cruzando) {
      if (ocupado(cruce)) return; // espera en el bordillo
      q.cruzando = cruce;
    }
    const d = resta(hasta.p, q.p), L = largoDe(d);
    if (jugador && L > 0.01) { // no atraviesa al visitante
      const u = resta(jugador, q.p);
      if (largoDe(u) < 0.8 && u[0] * d[0] + u[1] * d[1] > 0) return;
    }
    if (L > 0.01) for (const e of estorbos) {
      const u = resta(e, q.p);
      if (largoDe(u) < 1.4 && u[0] * d[0] + u[1] * d[1] > 0) return;
    }
    const paso = Math.min(L, q.velocidad * dt);
    if (L > 0.001) { q.p = mezcla(q.p, hasta.p, paso / L); q.rumbo = d; q.recorrido += paso; q.andando = true; }
    if (L - paso <= 0.001) {
      q.i = j; q.cruzando = null;
      if (hasta.pausa) { q.espera = hasta.pausa; q.accion = hasta.accion; if (hasta.mirar) q.rumbo = resta(hasta.mirar, hasta.p); }
    }
  }

  return {
    coches, peatones, cruces, ocupado, hastaCruce,
    avanzar(dt: number, jugador: P | null = null, estorbos: P[] = []) {
      for (let resto = Math.min(dt, 0.25); resto > 1e-6; resto -= 0.05) {
        const h = Math.min(0.05, resto);
        for (const q of peatones) avanzarPeaton(q, h, jugador, estorbos);
        for (const c of coches) avanzarCoche(c, h, jugador, estorbos);
      }
    },
  };
}
