/** Vida en la calle, toda INVENTADA y según la fecha y la hora: vecinos al fresco las tardes de buen tiempo, gente en la
 *  terraza del Bar Sol, perros y gatos, y humo en las chimeneas en los meses fríos. No representa a nadie. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAR_SOL } from "./barsol";
import type { Ocupante } from "./colisiones.ts";
import { fabrica } from "./figuras.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
const ROPA = ["#2f5d8a", "#8a3a34", "#3f6b4a", "#c9a14a", "#5b5f66", "#e4e0d6", "#6c4a7a", "#1f2126"];
const VER = 90, PLAZA: P = [-3500, 4380];

export function crearVecindario(o: {
  ejes: { pts: number[][]; ancho: number; tipo?: string }[]; plantas: number[][][]; chimeneas: THREE.Vector3[];
  suelo: (x: number, z: number) => number; altura: (x: number, z: number) => number; material: Material; ligero: boolean;
  modelos?: Pick<ReturnType<typeof fabrica>, "persona">;
  ladrar: (volumen: number, lado: number) => void; maullar: (volumen: number, lado: number) => void;
}) {
  const { material, altura } = o;
  let semilla = 977;
  const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
  const hechos = fabrica(material);
  const grupo = new THREE.Group();

  // --- Sitios pegados a una fachada: desde el eje de la calle se busca el primer muro hacia un lado ---
  const muros = o.plantas.flatMap((R) => R.map((a, i) => [a, R[(i + 1) % R.length]]));
  const tramos = o.ejes.filter((e) => e.ancho >= 4 && !/primary|secondary|tertiary|path|track|steps/.test(e.tipo ?? ""))
    .flatMap((e) => e.pts.slice(1).map((b, i) => ({ a: e.pts[i], b })))
    .filter((t) => Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) > 12 && Math.hypot(t.a[0] - PLAZA[0], t.a[1] - PLAZA[1]) < 250);
  const junto = () => {
    for (let intento = 0; intento < 40; intento++) {
      const t = tramos[Math.floor(azar() * tramos.length)];
      const L = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]), ux = (t.b[0] - t.a[0]) / L, uz = (t.b[1] - t.a[1]) / L;
      const s = 2 + azar() * (L - 4), lado = azar() < 0.5 ? -1 : 1, nx = -uz * lado, nz = ux * lado; // hacia el muro
      const x = t.a[0] + ux * s, z = t.a[1] + uz * s;
      let d = 12;
      for (const [p, q] of muros) {
        const ex = q[0] - p[0], ez = q[1] - p[1], den = nx * ez - nz * ex;
        if (Math.abs(den) < 1e-6) continue;
        const r = ((p[0] - x) * ez - (p[1] - z) * ex) / den, k = ((p[0] - x) * nz - (p[1] - z) * nx) / den;
        if (r > 0 && r < d && k >= 0 && k <= 1) d = r;
      }
      if (d < 12 && d > 2) return { x: x + nx * (d - 0.55), z: z + nz * (d - 0.55), ux, uz, nx: -nx, nz: -nz };
    }
    return null;
  };

  // --- Gente sentada ---
  const silla = mergeGeometries([new THREE.BoxGeometry(0.42, 0.05, 0.42).translate(0, 0.45, 0), new THREE.BoxGeometry(0.05, 0.45, 0.42).translate(-0.2, 0.7, 0),
    ...[-0.18, 0.18].flatMap((x) => [-0.18, 0.18].map((z) => new THREE.BoxGeometry(0.04, 0.45, 0.04).translate(x, 0.22, z)))])!;
  const enea = material("#8a6a3c");
  const sentado = (x: number, y: number, z: number, giro: number, conSilla: boolean) => {
    const ropa = ROPA[Math.floor(azar() * ROPA.length)], k = grupo.children.length + 3;
    let f = (o.modelos ?? hechos).persona(ropa, k);
    if (!f.grupo.userData.sentar) f = hechos.persona(ropa, k); // los modelos sencillos no saben sentarse
    const g = new THREE.Group();
    f.grupo.userData.sentar();
    g.add(f.grupo);
    if (conSilla) g.add(new THREE.Mesh(silla, enea));
    g.position.set(x, y, z);
    g.rotation.y = giro; // la figura mira hacia su +x
    grupo.add(g);
    return g;
  };
  const alFresco: THREE.Group[] = [];
  for (let n = 0; n < (o.ligero ? 6 : 14) && tramos.length; n++) {
    const p = junto();
    if (!p) continue;
    const cuantos = 1 + Math.floor(azar() * 3);
    for (let k = 0; k < cuantos; k++) {
      const x = p.x + p.ux * k * 0.75, z = p.z + p.uz * k * 0.75;
      alFresco.push(sentado(x, altura(x, z), z, Math.atan2(-p.nz, p.nx) + (azar() - 0.5) * 0.7, true));
    }
  }
  // La terraza del bar: en las sillas de sus mesas.
  const [ax, az] = BAR_SOL.a, [bx, bz] = BAR_SOL.b, largo = Math.hypot(bx - ax, bz - az), g0 = Math.atan2(-(bz - az), bx - ax);
  const yBar = Math.max(o.suelo(ax, az), o.suelo(bx, bz)) + 0.04;
  const terraza = [[0.3, 2.1, -1], [0.3, 2.1, 1], [0.47, 1.5, -1], [0.7, 2.2, -1], [0.7, 2.2, 1], [0.84, 1.4, 1]].map(([k, v, lado]) => {
    const u = k * largo + lado * 0.62;
    return sentado(ax + u * Math.cos(g0) + v * Math.sin(g0), yBar, az - u * Math.sin(g0) + v * Math.cos(g0), g0 + (lado < 0 ? 0 : Math.PI), false);
  });

  // --- Perros y gatos ---
  const bestia = (color: string, esGato: boolean) => {
    const g = new THREE.Group(), m = material(color);
    const pieza = (geo: THREE.BufferGeometry, x: number, y: number, z: number, padre: THREE.Object3D = g) => {
      const p = new THREE.Mesh(geo, m);
      p.position.set(x, y, z);
      padre.add(p);
      return p;
    };
    pieza(new THREE.CapsuleGeometry(0.14, 0.36, 3, 8).rotateZ(Math.PI / 2), 0, 0.4, 0);
    pieza(new THREE.SphereGeometry(0.12, 10, 8), 0.36, 0.55, 0);
    pieza(new THREE.BoxGeometry(0.13, 0.08, 0.09), 0.47, 0.52, 0); // hocico
    for (const z of [-0.06, 0.06]) pieza(new THREE.ConeGeometry(0.04, 0.1, 5), 0.34, 0.68, z);
    const patas = [[0.2, -0.09], [0.2, 0.09], [-0.2, -0.09], [-0.2, 0.09]].map(([x, z]) => pieza(new THREE.CylinderGeometry(0.035, 0.03, 0.34, 6).translate(0, -0.17, 0), x, 0.34, z));
    pieza(new THREE.CylinderGeometry(0.025, 0.015, 0.34, 5).translate(0, 0.17, 0), -0.3, 0.45, 0).rotation.z = esGato ? 0.35 : 0.9;
    if (esGato) g.scale.setScalar(0.6);
    grupo.add(g);
    return { g, patas };
  };
  const perros = Array.from({ length: o.ligero ? 2 : 5 }, (_, k) => {
    const p = junto()!;
    return { ...bestia(["#6b4a2b", "#d8cbb0", "#2b2622", "#a8743f", "#8d8a86"][k], false), p, s: azar() * 6, sentido: 1, paso: 0, ladrado: 0 };
  }).filter((e) => e.p);
  const gatos = Array.from({ length: o.ligero ? 3 : 7 }, (_, k) => {
    const p = junto();
    if (!p) return null;
    const e = bestia(["#c77b30", "#1f1d1c", "#9a948c", "#e8e2d5"][k % 4], true);
    e.g.position.set(p.x, altura(p.x, p.z), p.z);
    e.g.rotation.y = Math.atan2(-p.nz, p.nx) + (azar() - 0.5) * 2;
    return { ...e, maullido: 0 };
  }).filter((e) => e !== null);

  // --- Humo: unas pocas chimeneas, bocanadas animadas en la tarjeta gráfica ---
  const encendidas = o.chimeneas.filter((_, i) => i % (o.ligero ? 12 : 4) === 0), N = 9;
  const base = new Float32Array(encendidas.length * N * 3), fase = new Float32Array(encendidas.length * N);
  encendidas.forEach((c, i) => {
    for (let k = 0; k < N; k++) {
      c.toArray(base, (i * N + k) * 3);
      fase[i * N + k] = (k + azar() * 0.4) / N + i * 0.37;
    }
  });
  const gHumo = new THREE.BufferGeometry();
  gHumo.setAttribute("position", new THREE.BufferAttribute(base, 3));
  gHumo.setAttribute("fase", new THREE.BufferAttribute(fase, 1));
  const matHumo = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 }, fuerza: { value: 0 }, alto: { value: 800 }, viento: { value: new THREE.Vector2() }, claro: { value: 1 } },
    vertexShader: `attribute float fase; uniform float t, alto; uniform vec2 viento; varying float vVida;
      void main() {
        float vida = fract(fase + t * 0.11); vVida = vida;
        vec3 p = position + vec3(viento.x * vida * 4.5 + sin(fase * 40.0 + t) * 0.15 * vida, 0.15 + vida * 3.2, viento.y * vida * 4.5);
        vec4 v = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * v;
        gl_PointSize = min(96.0, (0.5 + vida * 2.0) * projectionMatrix[1][1] * alto * 0.5 / -v.z);
      }`,
    fragmentShader: `uniform float fuerza, claro; varying float vVida;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = fuerza * (1.0 - smoothstep(0.3, 1.0, d)) * smoothstep(0.0, 0.12, vVida) * (1.0 - vVida);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.7) * claro, a * 0.85);
      }`,
  });
  const humo = new THREE.Points(gHumo, matHumo);
  humo.frustumCulled = false;
  humo.raycast = () => {};
  grupo.add(humo);
  grupo.traverse((m) => (m.userData.hito = "gente"));

  let reloj = 0, proximoLadrido = 6;
  const visibles: THREE.Object3D[] = [];
  const actualizar = (dt: number, e: {
    mes: number; hora: number; lluvia: number; noche: number; ojo: THREE.Vector3; derecha: P; visitante: P | null; viento: P; altoPx: number;
  }) => {
    reloj += dt;
    visibles.length = 0;
    const seco = e.lluvia < 0.25, verano = e.mes >= 5 && e.mes <= 9;
    const cerca = (p: THREE.Vector3) => Math.hypot(p.x - e.ojo.x, p.z - e.ojo.z);
    const poner = (g: THREE.Object3D, si: boolean, persona = false) => {
      g.visible = si && cerca(g.position) < VER;
      if (g.visible && persona) visibles.push(g);
    };
    // Al fresco: de mayo a septiembre, desde la caída de la tarde hasta medianoche.
    for (const g of alFresco) poner(g, seco && verano && e.hora >= 19.5, true);
    // Terraza: mediodía y tarde-noche; en invierno, media entrada y solo de día.
    const abierta = seco && (verano ? (e.hora >= 11 && e.hora < 15.5) || e.hora >= 19 : e.hora >= 11.5 && e.hora < 18);
    terraza.forEach((g, i) => poner(g, abierta && (verano || i % 2 === 0), true));
    const ladoDe = (p: THREE.Vector3) => Math.max(-1, Math.min(1, ((p.x - e.ojo.x) * e.derecha[0] + (p.z - e.ojo.z) * e.derecha[1]) / Math.max(cerca(p), 1)));

    for (const q of perros) {
      const x = q.p.x + q.p.ux * q.s + q.p.nx * 0.5, z = q.p.z + q.p.uz * q.s + q.p.nz * 0.5;
      const teVe = !!e.visitante && Math.hypot(e.visitante[0] - x, e.visitante[1] - z) < 4;
      if (!teVe) {
        q.s += dt * 0.8 * q.sentido;
        q.paso += dt * 9;
        if (q.s > 6 || q.s < 0) q.sentido *= -1;
      }
      q.g.position.set(x, altura(x, z), z);
      q.g.rotation.y = teVe ? Math.atan2(z - e.visitante![1], e.visitante![0] - x) : Math.atan2(-q.p.uz * q.sentido, q.p.ux * q.sentido);
      q.patas.forEach((p, k) => (p.rotation.z = teVe ? 0 : Math.sin(q.paso + (k === 0 || k === 3 ? 0 : Math.PI)) * 0.45));
      poner(q.g, seco);
      if (teVe && seco && (q.ladrado -= dt) <= 0) { q.ladrado = 2.5 + azar() * 4; o.ladrar(0.25, ladoDe(q.g.position)); }
    }
    for (const c of gatos) {
      poner(c.g, seco);
      if (c.g.visible && (c.maullido -= dt) <= 0 && cerca(c.g.position) < 6) { c.maullido = 6 + azar() * 10; o.maullar(0.1, ladoDe(c.g.position)); }
    }
    // Algún ladrido lejano, de vez en cuando.
    if (seco && (proximoLadrido -= dt) <= 0) { proximoLadrido = 12 + azar() * 35; o.ladrar(0.025 + azar() * 0.04, azar() * 2 - 1); }

    // Humo de noviembre a marzo, sobre todo por la mañana y al anochecer.
    const frio = e.mes >= 11 || e.mes <= 3, encendido = e.hora < 11 || e.hora >= 17 ? 1 : 0.45;
    humo.visible = frio;
    matHumo.uniforms.t.value = reloj % 3600;
    matHumo.uniforms.fuerza.value = encendido;
    matHumo.uniforms.claro.value = 1 - 0.75 * e.noche;
    matHumo.uniforms.alto.value = e.altoPx;
    (matHumo.uniforms.viento.value as THREE.Vector2).set(...e.viento);
  };
  const solidos = (): Ocupante[] => visibles.map((g) => ({ o: g, tipo: "persona" as const }));
  return { grupo, actualizar, solidos, alFresco, terraza, perros, gatos, chimeneas: encendidas.length };
}
