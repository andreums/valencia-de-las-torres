/** Ambientación INVENTADA: unos pocos coches aparcados y personas. No representan a nadie ni a ningún vehículo real.
 *  Las matrículas empiezan por Z, serie española aún sin asignar. Reparto al azar con semilla fija. */
import type { Ocupante } from "./colisiones.ts";
import * as THREE from "three";
import { fabrica } from "./figuras.ts";
import { TIPOS, crearSimulacion, enTrazado, type Config, type Tipo } from "./movimiento.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
type Eje = { ancho: number; pts: P[]; nombre?: string | null; tipo?: string };
type Volumen = { niveles: P[][][][] };

const POR_DEFECTO = { centro: [-3430, 4400] as P, radio: 420, coches: 18, personas: 4, desvios: {} as Record<string, number> };

const dentro = (anillo: P[], x: number, z: number) => {
  let si = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [ax, az] = anillo[i], [bx, bz] = anillo[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) si = !si;
  }
  return si;
};

/** `altura` es la cota pisable (terreno más calzada, acera o losa). */
export function crearVida(ejes: Eje[], volumenes: Volumen[], altura: (x: number, z: number) => number, material: Material, movimiento?: Config, modelos?: Pick<ReturnType<typeof fabrica>, "persona" | "coche">) {
  let semilla = 6139;
  const reparto = movimiento?.reparto ?? POR_DEFECTO, CENTRO = reparto.centro, RADIO = reparto.radio, COCHES = reparto.coches, QUIETOS = reparto.personas;
  const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
  const elegir = <T>(a: T[]) => a[Math.floor(azar() * a.length)];
  const plantas = volumenes.flatMap((v) => v.niveles[0].map((p) => p[0]))
    .filter((a) => Math.hypot(a[0][0] - CENTRO[0], a[0][1] - CENTRO[1]) < RADIO + 40);
  const libre = (x: number, z: number) => !plantas.some((a) => dentro(a, x, z));
  // Tramos de calle cercanos al centro, pesados por su longitud.
  const tramos = ejes.filter((e) => e.ancho >= 4 && !/path|footway|track|steps/.test(e.tipo ?? "")).flatMap((e) =>
    e.pts.slice(1).map((b, i) => ({ a: e.pts[i], b, ancho: e.ancho, nombre: e.nombre, largo: Math.hypot(b[0] - e.pts[i][0], b[1] - e.pts[i][1]) })),
  ).filter((t) => t.largo > 9 && Math.hypot(t.a[0] - CENTRO[0], t.a[1] - CENTRO[1]) < RADIO);
  const total = tramos.reduce((n, t) => n + t.largo, 0);
  const sitio = (margen: number) => {
    let r = azar() * total;
    const t = tramos.find((t) => (r -= t.largo) <= 0) ?? tramos[0];
    const ux = (t.b[0] - t.a[0]) / t.largo, uz = (t.b[1] - t.a[1]) / t.largo, lado = azar() < 0.5 ? -1 : 1;
    const s = margen + azar() * (t.largo - 2 * margen);
    return { t, ux, uz, lado, x: t.a[0] + ux * s, z: t.a[1] + uz * s };
  };

  const placa = () => {
    const c = document.createElement("canvas");
    c.width = 260; c.height = 56;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f6f6f4"; g.fillRect(0, 0, 260, 56);
    g.strokeStyle = "#222"; g.lineWidth = 2; g.strokeRect(1, 1, 258, 54);
    g.fillStyle = "#1c3f94"; g.fillRect(2, 2, 28, 52);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.font = "700 20px Arial, sans-serif"; g.fillText("E", 16, 46);
    g.fillStyle = "#f4d21f"; g.beginPath(); g.arc(16, 17, 7, 0, Math.PI * 2); g.fill();
    const letras = "BCDFGHJKLMNPRSTVWXYZ";
    const texto = `${String(Math.floor(azar() * 10000)).padStart(4, "0")} Z${elegir([...letras])}${elegir([...letras])}`;
    g.fillStyle = "#111"; g.font = "700 38px 'Arial Narrow', Arial, sans-serif"; g.fillText(texto, 145, 42, 220);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return material("#ffffff", { map: t });
  };

  const hechos = modelos ?? fabrica(material);
  // Sombra de contacto: una mancha suave bajo cada coche y persona, para que no parezcan flotar.
  const difusa = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!, d = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    d.addColorStop(0, "rgba(0,0,0,0.55)"); d.addColorStop(0.6, "rgba(0,0,0,0.35)"); d.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  })();
  const plano = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const sombrear = <T extends { grupo: THREE.Group }>(o: T, largo: number, ancho: number, x = 0): T => {
    const s = new THREE.Mesh(plano, difusa);
    s.scale.set(largo, 1, ancho);
    s.position.set(x, 0.03, 0);
    s.raycast = () => {};
    o.grupo.add(s);
    return o;
  };
  const persona: typeof hechos.persona = (...a) => sombrear(hechos.persona(...a), 0.8, 0.8);
  const coche: typeof hechos.coche = (tipo, ...a) => sombrear(hechos.coche(tipo, ...a), TIPOS[tipo].batalla + 2.1, TIPOS[tipo].ancho + 0.5, TIPOS[tipo].batalla / 2);

  const grupo = new THREE.Group(), puestos: P[] = [], fijos: (ReturnType<typeof coche> & { tipo: Tipo })[] = [], quietos: THREE.Object3D[] = [];
  const lejos = (x: number, z: number, d: number) => puestos.every(([a, b]) => Math.hypot(a - x, b - z) > d);

  const zona = movimiento?.zona;
  const fuera = (x: number, z: number) => !zona || Math.hypot(x - zona.centro[0], z - zona.centro[1]) > zona.radio;
  /** Coloca un coche con las cuatro ruedas apoyadas; `en` es su centro. */
  const apoyar = (c: ReturnType<typeof coche>, tipo: Tipo, en: P, rumbo: P) => {
    const { batalla, ancho } = TIPOS[tipo], l = Math.hypot(...rumbo), ux = rumbo[0] / l, uz = rumbo[1] / l;
    const x = en[0] - (ux * batalla) / 2, z = en[1] - (uz * batalla) / 2, v = ancho / 2 - 0.13;
    const [ti, td, di, dd] = ([[0, -v], [0, v], [batalla, -v], [batalla, v]] as const)
      .map(([a, b]) => altura(x + ux * a - uz * b, z + uz * a + ux * b));
    c.grupo.position.set(x, (ti + td) / 2, z);
    c.grupo.rotation.set(Math.atan2((ti + di - td - dd) / 2, 2 * v), Math.atan2(-uz, ux), Math.atan2((di + dd - ti - td) / 2, batalla), "YZX");
  };

  for (let i = 0, puestosYa = 0; i < 4000 && puestosYa < COCHES; i++) {
    const { t, ux, uz, lado, x, z } = sitio(3), off = lado * (reparto.desvios[t.nombre ?? ""] ?? t.ancho / 2 - 0.95); // donde las aceras estrechan la calzada, el desvío se fija a mano
    if (t.nombre === "Callejón del Pilar") continue; // paso de cocheras: no se aparca
    const px = x - uz * off, pz = z + ux * off;
    const huella: P[] = [[2.3, 1], [2.3, -1], [-2.3, 1], [-2.3, -1], [0, 1], [0, -1]].map(([l, a]) => [px + ux * l - uz * a, pz + uz * l + ux * a]);
    if (!fuera(px, pz) || !lejos(px, pz, 14) || !huella.every(([a, b]) => libre(a, b))) continue;
    const tipo = elegir<Tipo>(["turismo", "turismo", "utilitario", "furgoneta"]);
    const c = coche(tipo, elegir(["#f1f2f0", "#f1f2f0", "#b6bbc0", "#5d636a", "#202226", "#a8261f", "#27508c"]), placa());
    const s = lado > 0 ? 1 : -1; // cada acera mira hacia un sentido
    apoyar(c, tipo, [px, pz], [ux * s, uz * s]);
    grupo.add(c.grupo);
    fijos.push({ ...c, tipo });
    puestos.push([px, pz]);
    puestosYa++;
  }

  // Personas: unas quietas en la plaza o junto a las fachadas y otras paseando.
  const fijas: P[] = [[-3408, 4357], [-3486, 4099]];
  for (let i = 0, n = 0; i < 4000 && n < QUIETOS; i++) {
    let x: number, z: number;
    if (n < fijas.length) [x, z] = fijas[n];
    else {
      const l = sitio(2), off = l.lado * (l.t.ancho / 2 - 0.45);
      [x, z] = [l.x - l.uz * off, l.z + l.ux * off];
      if (!lejos(x, z, 12) || !libre(x, z)) continue;
    }
    if (!fuera(x, z)) continue;
    const p = persona(elegir(["#2f5d8a", "#8a3a34", "#3f6b4a", "#c9a14a", "#5b5f66", "#e4e0d6", "#6c4a7a"]), n + 3);
    p.grupo.position.set(x, altura(x, z), z);
    p.grupo.rotation.y = azar() * Math.PI * 2;
    grupo.add(p.grupo);
    quietos.push(p.grupo);
    puestos.push([x, z]);
    n++;
  }

  // --- Zona animada: peatones con ruta y coches en marcha (config en ajustes/{ine}-movimiento.json) ---
  const sim = movimiento ? crearSimulacion(movimiento) : null;
  const gente = (sim?.peatones ?? []).map((q, k) => { const f = persona(q.ropa, k); grupo.add(f.grupo); return { q, f, giro: Math.atan2(-q.rumbo[1], q.rumbo[0]) }; });
  const moviles = (sim?.coches ?? []).map((m) => { const c = coche(m.tipo, m.color, placa()); grupo.add(c.grupo); return { m, c: { ...c, tipo: m.tipo } }; });
  for (const a of movimiento?.aparcados ?? []) {
    const c = coche(a.tipo, a.color, placa());
    apoyar(c, a.tipo, a.en, a.rumbo);
    grupo.add(c.grupo);
    fijos.push({ ...c, tipo: a.tipo });
  }
  let reloj = 0, cuadro = 0;
  /** `camara` fija el nivel de detalle; `visitante` es la posición a pie (para no atropellarlo). */
  const actualizar = (dt: number, camara: { x: number; z: number }, visitante: P | null, estorbos: P[] = []) => {
    if (!sim) return;
    sim.avanzar(dt, visitante, estorbos);
    reloj += dt; cuadro++;
    const d = movimiento!.distancias;
    const lod = (c: ReturnType<typeof coche>, x: number, z: number) => {
      const lejos = Math.hypot(x - camara.x, z - camara.z);
      c.grupo.visible = lejos < d.oculto;
      c.detallar(lejos < d.simple);
    };
    for (const c of fijos) lod(c, c.grupo.position.x, c.grupo.position.z);
    gente.forEach((g, k) => {
      const { q, f } = g, lejos = Math.hypot(q.p[0] - camara.x, q.p[1] - camara.z);
      f.grupo.visible = lejos < d.oculto;
      f.detalle.visible = lejos < d.simple;
      f.simple.visible = !f.detalle.visible;
      let dif = Math.atan2(-q.rumbo[1], q.rumbo[0]) - g.giro;
      dif = Math.atan2(Math.sin(dif), Math.cos(dif));
      g.giro += dif * Math.min(1, dt * 8);
      f.grupo.position.set(q.p[0], altura(q.p[0], q.p[1]), q.p[1]);
      f.grupo.rotation.y = g.giro;
      if (lejos < d.detalle || (lejos < d.simple && (cuadro + k) % 4 === 0)) f.posar(q.recorrido, q.andando, q.accion === "hablar", reloj);
    });
    for (const { m, c } of moviles) {
      const { batalla, rueda } = TIPOS[m.tipo], t = enTrazado(m.trazado, m.s), delante = enTrazado(m.trazado, m.s + batalla);
      const ux = delante[0] - t[0], uz = delante[1] - t[1];
      apoyar(c, m.tipo, [(t[0] + delante[0]) / 2, (t[1] + delante[1]) / 2], [ux, uz]);
      const a = enTrazado(m.trazado, m.s + batalla - 0.4), b = enTrazado(m.trazado, m.s + batalla + 0.4);
      const volante = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) - Math.atan2(-uz, ux);
      for (const r of c.ruedas) {
        r.giro.rotation.z = -m.recorrido / rueda;
        if (r.delantera) r.direccion.rotation.y = Math.atan2(Math.sin(volante), Math.cos(volante));
      }
      lod(c, t[0], t[1]);
    }
  };
  actualizar(0, { x: CENTRO[0], z: CENTRO[1] }, null);
  grupo.traverse((o) => (o.userData.hito = "vida"));
    /** Quién hay ahora mismo y no se puede atravesar. */
  const solidos = (): Ocupante[] => [
    ...[...fijos, ...moviles.map((m) => m.c)].map((c) => ({ o: c.grupo, tipo: c.tipo })),
    ...[...quietos, ...gente.map((g) => g.f.grupo)].map((o) => ({ o, tipo: "persona" as const })),
  ];
  return { grupo, actualizar, sim, solidos, ficha: "Ambientación inventada: coches y personas no representan a nadie real" };
}
