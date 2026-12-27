// Peatones y coches de la zona animada: apariciones, rutas, cruces, pies y barrido de los coches.
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { ALTURA_MODELO, PERSONAS, animar, velocidadDe } from "../src/modelos.ts";
import { fabrica } from "../src/figuras.ts";
import { MARCHA, TIPOS, crearSimulacion, enCruce, enTrazado, pie, piernas, trazar, type Config, type P } from "../src/movimiento.ts";
import { dentro } from "../src/pisable.ts";

const leer = (r: string) => JSON.parse(readFileSync(r, "utf8"));
const config: Config = leer("public/ajustes/06139-movimiento.json"), escena = leer("public/datos/06139/escena.json");
const muebles: [number, number, number][] = JSON.parse("[" + readFileSync("src/plaza.ts", "utf8").match(/export const MUEBLES[^=]*= \[([\s\S]*?)\n\];/)![1].trim().replace(/,$/, "") + "]");
let fallos = 0;
const comprobar = (que: string, bien: boolean, detalle = "") => { console.log(`${bien ? "ok " : "FALLO"} ${que}${detalle ? ` · ${detalle}` : ""}`); if (!bien) fallos++; };

const huellas: P[][] = escena.envolventes.flatMap((v: any) => v.niveles[0].map((p: any) => p[0]))
  .filter((a: P[]) => Math.hypot(a[0][0] - config.zona.centro[0], a[0][1] - config.zona.centro[1]) < 150);
const enCasa = (p: P) => huellas.some((a) => dentro(a, p[0], p[1]));
const alSegmento = (p: P, a: P, b: P) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
};
const aCasa = (p: P) => Math.min(...huellas.flatMap((h) => h.map((a, i) => alSegmento(p, a, h[(i + 1) % h.length]))));
const sim = crearSimulacion(config);
const trazados = config.recorridos.map((r) => ({ r, t: trazar(r.puntos) }));
const aCarril = (p: P) => Math.min(...trazados.flatMap(({ t }) => t.pts.map((q, i) => alSegmento(p, q, t.pts[(i + 1) % t.pts.length]))));
const ANCHO_CARRIL = 1.25; // media calzada ocupada: el coche más ancho y un margen

// --- Peatones ---
const malas: string[] = [];
config.peatones.forEach((q, k) => q.ruta.forEach((a, i) => {
  const j = i + 1 < q.ruta.length ? i + 1 : q.bucle ? 0 : i;
  const b = q.ruta[j], largo = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
  for (let s = 0; s <= largo; s += 0.2) {
    const p: P = largo ? [a.p[0] + ((b.p[0] - a.p[0]) * s) / largo, a.p[1] + ((b.p[1] - a.p[1]) * s) / largo] : a.p;
    const donde = `peatón ${k} en ${p.map((n) => n.toFixed(1))}`;
    if (enCasa(p) || aCasa(p) < 0.3) malas.push(`${donde}: casa`);
    if (muebles.some(([x, z, r]) => Math.hypot(p[0] - x, p[1] - z) < r + 0.25)) malas.push(`${donde}: mueble`);
    if (aCarril(p) < ANCHO_CARRIL && !(a.cruce && enCruce(sim.cruces.get(a.cruce)!, p, 0.3))) malas.push(`${donde}: calzada fuera del cruce`);
  }
}));
comprobar("rutas peatonales libres de casas, muebles y trayectoria de los coches (salvo el cruce)", !malas.length, [...new Set(malas)].slice(0, 6).join(" | "));
comprobar("apariciones fuera de edificios y de la trayectoria de los coches", config.peatones.every((q) => !enCasa(q.ruta[0].p) && aCarril(q.ruta[0].p) >= ANCHO_CARRIL));

// --- Coches: barrido del rectángulo a lo largo de todo el recorrido ---
const rectangulo = (atras: P, delante: P, largo: number, ancho: number, batalla: number): P[] => {
  const l = Math.hypot(delante[0] - atras[0], delante[1] - atras[1]), u = [(delante[0] - atras[0]) / l, (delante[1] - atras[1]) / l], v = (largo - batalla) / 2;
  return [-v, batalla / 2, batalla + v].flatMap((a) => [-ancho / 2, ancho / 2].map((b): P => [atras[0] + u[0] * a - u[1] * b, atras[1] + u[1] * a + u[0] * b]));
};
const choques: string[] = [];
for (const c of config.coches) {
  const { t } = trazados.find((q) => q.r.id === c.recorrido)!, m = TIPOS[c.tipo];
  for (let s = 0; s < t.total; s += 0.4)
    for (const p of rectangulo(enTrazado(t, s), enTrazado(t, s + m.batalla), m.largo, m.ancho, m.batalla))
      if (enCasa(p)) choques.push(`${c.tipo} ${p.map((n) => n.toFixed(1))}`);
}
comprobar("los coches no barren ninguna fachada", !choques.length, choques.slice(0, 5).join(" | "));
const mal: string[] = [];
for (const a of config.aparcados) {
  const m = TIPOS[a.tipo], l = Math.hypot(...a.rumbo), u = [a.rumbo[0] / l, a.rumbo[1] / l];
  for (let x = -m.largo / 2; x <= m.largo / 2; x += 0.35) for (const y of [-m.ancho / 2, 0, m.ancho / 2]) {
    const p: P = [a.en[0] + u[0] * x - u[1] * y, a.en[1] + u[1] * x + u[0] * y];
    const donde = `${a.tipo} en ${a.en}`;
    if (enCasa(p)) mal.push(`${donde}: casa`);
    if (aCarril(p) < 0.95) mal.push(`${donde}: carril (${aCarril(p).toFixed(2)})`);
    if (config.peatones.some((q) => q.ruta.some((r, i) => i + 1 < q.ruta.length && alSegmento(p, r.p, q.ruta[i + 1].p) < 0.3))) mal.push(`${donde}: paso peatonal`);
  }
}
comprobar("coches aparcados fuera de casas, del carril en marcha y de las rutas a pie", !mal.length, [...new Set(mal)].join(" | "));

const torcidos = config.aparcados.map((a) => {
  let mejor = 1e9, angulo = 0;
  for (const e of escena.ejes) for (let i = 0; i + 1 < e.pts.length; i++) {
    const d = alSegmento(a.en, e.pts[i], e.pts[i + 1]);
    if (d >= mejor) continue;
    const v = [e.pts[i + 1][0] - e.pts[i][0], e.pts[i + 1][1] - e.pts[i][1]];
    mejor = d;
    angulo = (Math.acos(Math.min(1, Math.abs(v[0] * a.rumbo[0] + v[1] * a.rumbo[1]) / (Math.hypot(...v) * Math.hypot(...a.rumbo)))) * 180) / Math.PI;
  }
  return angulo;
});
comprobar("coches aparcados paralelos a su calle (menos de 10°)", torcidos.every((a) => a < 10), torcidos.map((a) => a.toFixed(0) + "°").join(" "));

// Rectángulos (con su semiancho real) de los coches en marcha contra los aparcados.
const solapan = (a: P[], b: P[]) => [a, b].every((r) => [[0, 1], [0, 4]].every(([i, j]) => {
  const e = [r[j][0] - r[i][0], r[j][1] - r[i][1]], proy = (q: P[]) => q.map((p) => p[0] * e[0] + p[1] * e[1]);
  return Math.max(...proy(a)) > Math.min(...proy(b)) && Math.max(...proy(b)) > Math.min(...proy(a));
}));
const rozan: string[] = [];
for (const c of config.coches) {
  const { t } = trazados.find((q) => q.r.id === c.recorrido)!, m = TIPOS[c.tipo];
  for (let s = 0; s < t.total; s += 0.4) {
    const r = rectangulo(enTrazado(t, s), enTrazado(t, s + m.batalla), m.largo, m.ancho + 0.3, m.batalla);
    for (const a of config.aparcados) {
      const n = TIPOS[a.tipo], l = Math.hypot(...a.rumbo), u = [a.rumbo[0] / l, a.rumbo[1] / l];
      const atras: P = [a.en[0] - (u[0] * n.batalla) / 2, a.en[1] - (u[1] * n.batalla) / 2];
      if (solapan(r, rectangulo(atras, [atras[0] + u[0] * n.batalla, atras[1] + u[1] * n.batalla], n.largo, n.ancho, n.batalla))) rozan.push(`${c.tipo} con ${a.tipo} en ${a.en}`);
    }
  }
}
comprobar("los coches en marcha pasan a más de 15 cm de los aparcados", !rozan.length, [...new Set(rozan)].join(" | "));

// --- Marcha ---
let desliz = 0;
for (let f = 0; f < 3; f += 0.01) {
  const a = pie(f), b = pie(f + 0.01);
  if (a.apoyado && b.apoyado && b.x < a.x) desliz = Math.max(desliz, Math.abs((f + 0.01) * MARCHA.ciclo + b.x - (f * MARCHA.ciclo + a.x)));
}
comprobar("el pie apoyado no resbala", desliz < 1e-9, `${(desliz * 100).toFixed(4)} cm`);
let error = 0;
for (let f = 0; f < 1; f += 0.02) {
  const t = pie(f), { muslo, rodilla } = piernas(t.x, t.y);
  const x = MARCHA.muslo * Math.sin(muslo) + MARCHA.pierna * Math.sin(muslo - rodilla), y = MARCHA.cadera - MARCHA.muslo * Math.cos(muslo) - MARCHA.pierna * Math.cos(muslo - rodilla);
  error = Math.max(error, Math.hypot(x - t.x, y - t.y));
}
comprobar("la pierna llega donde debe pisar", error < 0.01, `${(error * 100).toFixed(2)} cm`);

// --- Suela en coordenadas de mundo sobre la figura real, con su escala ---
const { persona } = fabrica(((color: string) => new THREE.MeshStandardMaterial({ color })) as any);
let bajo = 1e9, alto = -1e9, patina = 0;
for (let semilla = 0; semilla < 5; semilla++) {
  const f = persona("#335577", semilla), suelas: THREE.Mesh[] = [];
  f.grupo.traverse((o) => { if (o.name === "zapato") suelas.push(o as THREE.Mesh); });
  const escala = f.grupo.scale.x, anterior: (number | null)[] = [null, null];
  for (let s = 0; s < 3; s += 0.01) {
    f.grupo.position.x = s;
    f.posar(s, true, false, 0);
    f.grupo.updateMatrixWorld(true);
    suelas.forEach((o, k) => {
      const caja = new THREE.Box3().setFromObject(o), apoyada = pie(s / (MARCHA.ciclo * escala) + k / 2).apoyado, x = caja.getCenter(new THREE.Vector3()).x;
      if (apoyada) { bajo = Math.min(bajo, caja.min.y); alto = Math.max(alto, caja.min.y); if (anterior[k] !== null) patina = Math.max(patina, Math.abs(x - anterior[k]!)); }
      anterior[k] = apoyada ? x : null;
    });
  }
}
comprobar("la suela apoyada toca el suelo (±2 cm)", bajo > -0.02 && alto < 0.02, `${(bajo * 100).toFixed(1)} a ${(alto * 100).toFixed(1)} cm`);
comprobar("la suela apoyada no resbala (menos de 3 mm por cada cm avanzado)", patina < 0.003, `${(patina * 100).toFixed(2)} cm por cm`);

// --- Los modelos GLB: el pie apoyado de «Walk», sincronizado con la distancia ---
(globalThis as any).self = globalThis;
const leerGlb = (n: string) => new Promise<any>((bien, mal) => {
  const b = readFileSync(`public/modelos/gente/${n}.glb`);
  new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "", bien, mal);
});
for (const nombre of PERSONAS) {
  const modelo = await leerGlb(nombre), figura = SkeletonUtils.clone(modelo.scene), escala = 1.72 / ALTURA_MODELO, grupo = new THREE.Group();
  figura.scale.setScalar(escala); figura.rotation.y = Math.PI / 2; grupo.add(figura);
  const posar = animar(figura, modelo.animations, escala, 0, velocidadDe(nombre)), pies = ["FootL", "FootR"].map((n) => figura.getObjectByName(n)!);
  const pasos: THREE.Vector3[][] = [];
  for (let s = 0; s <= 6; s += 0.02) {
    grupo.position.x = s; posar(s, true, false, 0); grupo.updateMatrixWorld(true);
    pasos.push(pies.map((p) => p.getWorldPosition(new THREE.Vector3())));
  }
  const suelo = Math.min(...pasos.flat().map((v) => v.y)), techo = Math.max(...pasos.flat().map((v) => v.y));
  const corre: number[] = [];
  for (let i = 1; i < pasos.length; i++) for (const k of [0, 1])
    if (pasos[i][k].y < suelo + (techo - suelo) * 0.12 && pasos[i - 1][k].y < suelo + (techo - suelo) * 0.12) corre.push(Math.abs(pasos[i][k].x - pasos[i - 1][k].x) / 0.02);
  corre.sort((a, b) => a - b);
  const medio = corre[corre.length >> 1];
  let hundido = 1e9, flota = -1e9; // suela: punto más bajo de la malla deformada
  for (const [andando, s] of [...Array.from({ length: 20 }, (_, i) => [true, i * 0.09] as const), ...Array.from({ length: 6 }, (_, i) => [false, i * 0.7] as const)]) {
    grupo.position.x = 0; posar(andando ? s : 0, andando, false, andando ? 0 : s); grupo.updateMatrixWorld(true);
    const y = new THREE.Box3().setFromObject(figura, true).min.y;
    hundido = Math.min(hundido, y); flota = Math.max(flota, y);
  }
  comprobar(`GLB ${nombre}: la suela ni se hunde ni flota más de 3 cm`, hundido > -0.03 && flota < 0.03, `${(hundido * 100).toFixed(1)} a ${(flota * 100).toFixed(1)} cm`);
  comprobar(`GLB ${nombre}: el pie apoyado casi no resbala`, medio < 0.15, `${(medio * 100).toFixed(0)} % de lo avanzado (mediana)`);
}

// --- Convivencia: diez minutos simulados ---
let atropellos = 0, cruzados = 0, esperas = 0, juntos = 1e9;
const antes = sim.peatones.map(() => false);
for (let n = 0; n < 12000; n++) {
  sim.avanzar(0.05);
  sim.peatones.forEach((a, i) => sim.peatones.slice(i + 1).forEach((b) => (juntos = Math.min(juntos, Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])))));
  sim.peatones.forEach((q, i) => {
    if (q.cruzando && !antes[i]) cruzados++;
    antes[i] = !!q.cruzando;
    if (!q.andando && q.espera <= 0 && q.ruta.length > 1) esperas++;
    for (const c of sim.coches) {
      const m = TIPOS[c.tipo], a = enTrazado(c.trazado, c.s), b = enTrazado(c.trazado, c.s + m.batalla);
      const u = [(b[0] - a[0]) / m.batalla, (b[1] - a[1]) / m.batalla], x = (q.p[0] - a[0]) * u[0] + (q.p[1] - a[1]) * u[1], y = Math.abs((q.p[0] - a[0]) * u[1] - (q.p[1] - a[1]) * u[0]);
      const v = (m.largo - m.batalla) / 2;
      if (x > -v - 0.2 && x < m.batalla + v + 0.2 && y < m.ancho / 2 + 0.2) atropellos++;
    }
  });
}
comprobar("los peatones no se atraviesan entre sí (10 minutos)", juntos > 0.45, `mínimo ${juntos.toFixed(2)} m`);
comprobar("ningún coche alcanza a un peatón en 10 minutos", !atropellos, `${atropellos}`);
comprobar("se cruza la calle y los coches siguen circulando (sin bloqueos)", cruzados >= 6 && sim.coches.every((c) => c.recorrido > 500),
  `${cruzados} cruces, ${esperas} pasos de espera, ${sim.coches.map((c) => Math.round(c.recorrido) + " m").join(" y ")}`);

// --- Un coche ocupando el cruce detiene al peatón ---
const prueba = crearSimulacion(config), cruce = config.cruces[0], coche = prueba.coches[0], q = prueba.peatones[0];
for (let s = 0; s < coche.trazado.total; s += 0.5) { coche.s = s; if (prueba.hastaCruce(coche, cruce, 0.5) === 0) break; }
coche.espera = 30; prueba.coches[1].espera = 30;
const orilla = q.ruta.findIndex((r) => r.cruce);
q.i = orilla; q.p = [...q.ruta[orilla].p] as P; q.sentido = 1;
prueba.avanzar(0.25);
comprobar("el peatón espera con un coche en el cruce", !q.andando && !q.cruzando);
const enMedio = coche.s; // los dos se apartan a la otra punta del recorrido
prueba.coches.forEach((c, k) => { c.espera = 30; c.s = (enMedio + coche.trazado.total * (0.4 + k * 0.15)) % coche.trazado.total; });
for (let n = 0; n < 8; n++) prueba.avanzar(0.25);
comprobar("y cruza cuando queda libre", q.cruzando === cruce.id || q.i > orilla);

if (fallos) { console.error(`${fallos} fallos`); process.exit(1); }
