/** Vuelo de las aves: lógica pura y con semilla (la dibuja ambiente.ts; la comprueba pruebas/probar-aves.ts). */
export type P2 = [number, number];
export type P3 = [number, number, number];
export interface ConfigAmbiente {
  viento: { hacia: number; intensidad: number; rafagas: number };
  nubes: { cobertura: number; velocidad: number; sombras: number };
  aves: {
    pajaros: number; frecuencia: number; canto: number; huertas: [number, number, number][];
    /** `nido`: [x, z, metros sobre el suelo], solo si está documentado. */
    ciguena: { centro: P2; radio: number; altura: number; visible: number; ausente: number; nido: P3 | null };
  };
  trigo?: import("./trigo.ts").ConfigTrigo;
  altos: { nombre: string; x: number; z: number; radio: number; alto: number }[];
}
export type Techo = (x: number, z: number) => number;
export interface Caja { anillos: number[][][]; techo: number }

/** Margen sobre el alero para el tejado inclinado, que sube hacia dentro. */
export const MARGEN_TEJADO = 1.6;
const CELDA = 20;

const dentro = (a: number[][], x: number, z: number) => {
  let si = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++)
    if (a[i][1] > z !== a[j][1] > z && x < ((a[j][0] - a[i][0]) * (z - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) si = !si;
  return si;
};

/** Cota del obstáculo más alto en cada punto (-Infinity en campo abierto). */
export function crearTecho(cajas: Caja[], altos: ConfigAmbiente["altos"], suelo: (x: number, z: number) => number): Techo {
  const rejilla = new Map<string, Caja[]>();
  for (const c of cajas) {
    const xs = c.anillos.flat().map((p) => p[0]), zs = c.anillos.flat().map((p) => p[1]);
    for (let i = Math.floor(Math.min(...xs) / CELDA); i <= Math.floor(Math.max(...xs) / CELDA); i++)
      for (let j = Math.floor(Math.min(...zs) / CELDA); j <= Math.floor(Math.max(...zs) / CELDA); j++) {
        const k = `${i},${j}`;
        (rejilla.get(k) ?? rejilla.set(k, []).get(k)!).push(c);
      }
  }
  const torres = altos.map((a) => ({ ...a, y: suelo(a.x, a.z) + a.alto }));
  return (x, z) => {
    let y = -Infinity;
    for (const c of rejilla.get(`${Math.floor(x / CELDA)},${Math.floor(z / CELDA)}`) ?? [])
      if (c.techo > y && c.anillos.some((a) => dentro(a, x, z))) y = c.techo;
    for (const t of torres) if (t.y > y && Math.hypot(x - t.x, z - t.z) < t.radio) y = t.y;
    return y;
  };
}

/** Puntos de alero donde posarse: en el borde de la planta y sin otra construcción más alta encima. */
export function perchasDeTejado(cajas: Caja[], techo: Techo): P3[] {
  const salida: P3[] = [];
  cajas.forEach((c, n) => {
    for (const a of c.anillos) a.forEach((p, i) => {
      if ((i + n) % 3) return;
      const q = a[(i + 1) % a.length], x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
      if (techo(x, z) <= c.techo + 0.05) salida.push([x, c.techo + 0.04, z]);
    });
  });
  return salida;
}

export function azarDe(semilla: number) {
  return () => {
    semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Vuelo { a: P3; b: P3; arco: number; lado: number; dura: number; t: number }
export interface Pajaro { pos: P3; rumbo: number; vuelo: Vuelo | null; espera: number; grupo: number }

/** Punto del vuelo a la fracción `s`: parábola con una ondulación lateral. */
export function enVuelo(v: Vuelo, s: number): P3 {
  const dx = v.b[0] - v.a[0], dz = v.b[2] - v.a[2], l = Math.hypot(dx, dz) || 1, w = Math.sin(Math.PI * s) * v.lado;
  return [v.a[0] + dx * s - (dz / l) * w, v.a[1] + (v.b[1] - v.a[1]) * s + 4 * v.arco * s * (1 - s), v.a[2] + dz * s + (dx / l) * w];
}

/** ¿Pasa por encima de todo? A menos de 2 m de cada extremo basta con no bajar de ese posadero. */
export function libre(v: Vuelo, techo: Techo, suelo: (x: number, z: number) => number) {
  const n = Math.max(12, Math.ceil(Math.hypot(v.b[0] - v.a[0], v.b[2] - v.a[2], v.arco * 4) / 0.2));
  for (let i = 1; i < n; i++) {
    const [x, y, z] = enVuelo(v, i / n);
    const deA = Math.hypot(x - v.a[0], z - v.a[2]), deB = Math.hypot(x - v.b[0], z - v.b[2]);
    if (deA < 1.8) { if (y < v.a[1] - 0.05) return false; }
    else if (deB < 1.8) { if (y < v.b[1] - 0.05) return false; }
    else if (y < Math.max(techo(x, z) + MARGEN_TEJADO, suelo(x, z) + 0.8) + 0.2) return false;
  }
  return true;
}

const lejos = (a: P3, b: P2) => Math.hypot(a[0] - b[0], a[2] - b[1]);

export function crearBandadas(opciones: { perchas: () => P3[]; techo: Techo; suelo: (x: number, z: number) => number; total: number; frecuencia: number; foco: P2; semilla?: number; enArbol?: (p: P3) => boolean }) {
  const { techo, suelo } = opciones, azar = azarDe(opciones.semilla ?? 6139);
  const elegir = <T>(a: T[]) => a[Math.floor(azar() * a.length)];
  const POR_GRUPO = 6, pajaros: Pajaro[] = [], relojes: number[] = [];
  let foco = opciones.foco, perchas = opciones.perchas(), cerca: P3[] = [], cercaDe: P2 = [Infinity, Infinity], version = perchas.length;
  const entorno = () => {
    if (Math.hypot(foco[0] - cercaDe[0], foco[1] - cercaDe[1]) < 30 && version === perchas.length) return;
    if (version !== perchas.length) // se han quitado o puesto árboles: nadie se queda en el aire
      for (const p of pajaros) if (!p.vuelo && !perchas.some((q) => Math.hypot(q[0] - p.pos[0], q[1] - p.pos[1], q[2] - p.pos[2]) < 0.6))
        posar(p, perchas.reduce((a, b) => (lejos(b, [p.pos[0], p.pos[2]]) < lejos(a, [p.pos[0], p.pos[2]]) ? b : a)));
    cercaDe = [...foco]; version = perchas.length;
    cerca = perchas.filter((p) => lejos(p, foco) < 130);
    if (cerca.length < 20) cerca = perchas;
  };
  const volar = (p: Pajaro, destino: P3) => {
    const l = Math.hypot(destino[0] - p.pos[0], destino[2] - p.pos[2]);
    if (l < 0.5) return false;
    let arco = 1 + l * (0.06 + azar() * 0.1);
    const lado = (azar() - 0.5) * Math.min(8, l * 0.3);
    for (let i = 0; i < 4 && arco <= 14; i++, arco += 3) {
      const v: Vuelo = { a: [...p.pos], b: destino, arco, lado, dura: Math.max(0.6, (l + arco) / (5.5 + azar() * 3)), t: 0 };
      if (libre(v, techo, suelo)) { p.vuelo = v; return true; }
    }
    return false;
  };
  /** Posadero junto a `ancla`, sin compartir sitio. */
  const junto = (ancla: P3, radio: number) => {
    const opcion = cerca.filter((q) => lejos(q, [ancla[0], ancla[2]]) < radio);
    const q = opcion.length ? elegir(opcion) : ancla;
    return [q[0] + (azar() - 0.5) * 0.5, q[1], q[2] + (azar() - 0.5) * 0.5] as P3;
  };
  const posar = (p: Pajaro, donde: P3) => { p.pos = [...donde]; p.vuelo = null; p.espera = 1 + azar() * 12; p.rumbo = azar() * Math.PI * 2; };
  entorno();
  for (let i = 0; i < opciones.total && cerca.length; i++) {
    const g = Math.floor(i / POR_GRUPO);
    const p: Pajaro = { pos: [0, 0, 0], rumbo: 0, vuelo: null, espera: 0, grupo: g };
    const copas = opciones.enArbol ? cerca.filter(opciones.enArbol) : [];
    posar(p, i % POR_GRUPO ? junto(pajaros[g * POR_GRUPO].pos, 12) : elegir(copas.length && g % 3 ? copas : cerca));
    pajaros.push(p);
    relojes[g] ??= 2 + azar() * 25;
  }

  return {
    pajaros,
    avanzar(dt: number, ojo: P2, deDia: boolean) {
      foco = ojo;
      perchas = opciones.perchas();
      if (!perchas.length) return;
      entorno();
      const ritmo = Math.max(0, opciones.frecuencia);
      // Despegue en grupo: cada uno sale con su propio retraso.
      relojes.forEach((t, g) => {
        relojes[g] = t - (deDia ? dt * ritmo : 0);
        if (relojes[g] > 0) return;
        relojes[g] = 14 + azar() * 30;
        const suyos = pajaros.filter((p) => p.grupo === g);
        if (!suyos.length) return;
        // Vuelos cortos: a 15–50 m, y más de la mitad de las veces a una copa.
        const [px, , pz] = suyos[0].pos, alcance = cerca.filter((q) => { const d = lejos(q, [px, pz]); return d > 15 && d < 50; });
        const copas = opciones.enArbol ? alcance.filter(opciones.enArbol) : [];
        const ancla = junto(elegir(copas.length && azar() < 0.65 ? copas : alcance.length ? alcance : cerca), 1);
        let retraso = azar() * 0.4;
        for (const p of suyos) if (!p.vuelo) { p.espera = retraso; retraso += 0.15 + azar() * 0.6; (p as Pajaro & { hacia?: P3 }).hacia = junto(ancla, 14); }
      });
      for (const p of pajaros as (Pajaro & { hacia?: P3 })[]) {
        if (p.vuelo) {
          p.vuelo.t += dt;
          const s = Math.min(1, p.vuelo.t / p.vuelo.dura), sig = enVuelo(p.vuelo, s);
          if (Math.hypot(sig[0] - p.pos[0], sig[2] - p.pos[2]) > 1e-4) p.rumbo = Math.atan2(sig[2] - p.pos[2], sig[0] - p.pos[0]);
          p.pos = sig;
          if (s >= 1) posar(p, p.vuelo.b);
          continue;
        }
        // Lejos del visitante: la bandada reaparece cerca, fuera de su vista directa.
        if (lejos(p.pos, ojo) > 200) { posar(p, junto(elegir(cerca), 1)); continue; }
        if (!deDia) continue;
        p.espera -= dt * (p.hacia ? 1 : ritmo);
        if (p.espera > 0) continue;
        const destino = p.hacia ?? junto(p.pos, 9); // sin orden de grupo: un salto corto
        p.hacia = undefined;
        if (!volar(p, destino)) p.espera = 1 + azar() * 3;
      }
    },
  };
}

export interface Ciguena { pos: P3; rumbo: number; alabeo: number; aleteo: number; visible: boolean; posada: boolean }

/** Planeo en círculos amplios; aletea a ratos. Sin nido entra y sale desde lejos; con nido, parte de él y vuelve. */
export function crearCiguena(c: ConfigAmbiente["aves"]["ciguena"], techo: Techo, suelo: (x: number, z: number) => number, semilla = 39) {
  const azar = azarDe(semilla);
  const estado: Ciguena = { pos: [0, 0, 0], rumbo: 0, alabeo: 0, aleteo: 0, visible: true, posada: false };
  let fase: "vuelo" | "fuera" = "vuelo", t = 0, dura = c.visible * (0.8 + azar() * 0.4), ang = azar() * 6.28, proximo = 4 + azar() * 8, batiendo = 0, alto = 0, sentido = 1;
  const TRANSICION = 18;
  const nido = c.nido ? ([c.nido[0], suelo(c.nido[0], c.nido[1]) + c.nido[2], c.nido[1]] as P3) : null;
  const avanzar = (dt: number, deDia: boolean) => {
    t += dt;
    if (fase === "fuera") {
      estado.visible = !!nido;
      estado.posada = !!nido;
      if (nido) { estado.pos = [...nido]; estado.aleteo = 0; estado.alabeo = 0; }
      if (deDia && t > dura) { fase = "vuelo"; t = 0; dura = c.visible * (0.8 + azar() * 0.4); sentido = azar() < 0.5 ? -1 : 1; ang = azar() * 6.28; alto = 0; }
      return estado;
    }
    estado.visible = deDia;
    estado.posada = false;
    const radio = c.radio * (0.8 + 0.3 * Math.sin(t * 0.047) + 0.12 * Math.sin(t * 0.11));
    const entrada = Math.max(0, 1 - t / TRANSICION), salida = Math.max(0, 1 - (dura - t) / TRANSICION), fuera = Math.max(entrada, salida);
    const m = fuera * fuera * (3 - 2 * fuera);
    const r = radio * (nido ? 1 : 1 + 2.2 * m);
    ang += (sentido * 9 * dt) / r;
    let x = c.centro[0] + Math.cos(ang) * r + Math.sin(t * 0.023) * 25, z = c.centro[1] + Math.sin(ang) * r + Math.cos(t * 0.031) * 25;
    if (nido) { x += (nido[0] - x) * m; z += (nido[2] - z) * m; }
    // Altura: la de planeo, y nunca a menos de 8 m de lo que tenga debajo o delante.
    const debajo = Math.max(techo(x, z), suelo(x, z));
    const y = Math.max(suelo(c.centro[0], c.centro[1]) + c.altura + 7 * Math.sin(t * 0.06), debajo + 8);
    alto = alto ? alto + Math.max(-4 * dt, Math.min(6 * dt, y - alto)) : y;
    let yy = Math.max(alto, debajo + 6);
    if (nido) yy = alto + (nido[1] - alto) * m; // baja al nido a la vez que se acerca
    const giro = Math.atan2(z - estado.pos[2], x - estado.pos[0]);
    if (t > dt) estado.rumbo = giro;
    estado.pos = [x, yy, z];
    estado.alabeo = -sentido * Math.min(0.45, (9 * 9) / (r * 9.8) * 4);
    proximo -= dt;
    if (proximo <= 0) { batiendo = 0.95 * (3 + Math.floor(azar() * 2)); proximo = 9 + azar() * 12; }
    if (nido && fuera > 0.8) batiendo = Math.max(batiendo, dt); // despegue y aterrizaje
    if (batiendo > 0) { batiendo -= dt; estado.aleteo += (dt * 6.28) / 0.95; } else estado.aleteo = 0;
    if (t > dura) { fase = "fuera"; t = 0; dura = c.ausente * (0.7 + azar() * 0.6); }
    return estado;
  };
  avanzar(0, true);
  return { estado, avanzar };
}
