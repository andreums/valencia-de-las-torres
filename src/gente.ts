/** Más vecinos INVENTADOS: paseantes por las aceras de la carretera y las calles, y gente esperando en las paradas.
 *  No representan a nadie. Van y vienen por un tramo y se paran si el visitante está justo delante. */
import type { Ocupante } from "./colisiones.ts";
import * as THREE from "three";
import { fabrica } from "./figuras.ts";
import { PARADAS } from "./parada.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];
interface Eje { pts: number[][]; ancho: number; tipo?: string }
interface Volumen { niveles: number[][][][][] }
const ROPA = ["#2f5d8a", "#8a3a34", "#3f6b4a", "#c9a14a", "#5b5f66", "#e4e0d6", "#6c4a7a", "#a85a32"];
const OCULTO = 220, DETALLE = 40, SIMPLE = 90;

export function crearGente(
  ejes: Eje[], volumenes: Volumen[], altura: (x: number, z: number) => number, borde: (s: number, lado: number, d: number) => P,
  material: Material, modelos: Pick<ReturnType<typeof fabrica>, "persona"> | undefined, pocas: boolean,
) {
  let semilla = 4242;
  const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
  const hechos = modelos ?? fabrica(material);
  const plantas = volumenes.flatMap((v) => v.niveles[0].map((p) => p[0]));
  const libre = ([x, z]: P) => !plantas.some((R) => {
    let si = false;
    for (let i = 0, j = R.length - 1; i < R.length; j = i++)
      if (R[i][1] > z !== R[j][1] > z && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) si = !si;
    return si;
  });
  const despejado = (ruta: P[]) => ruta.every((a, i) => {
    if (!i) return libre(a);
    const b = ruta[i - 1], n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 1.5);
    return Array.from({ length: n + 1 }, (_, k): P => [b[0] + ((a[0] - b[0]) * k) / n, b[1] + ((a[1] - b[1]) * k) / n]).every(libre);
  });

  const rutas: P[][] = [];
  // Aceras de la carretera (metros sobre el eje, lado).
  for (const [desde, hasta, lado] of [[190, 270, 1], [300, 390, 1], [455, 535, 1], [110, 200, -1], [230, 330, -1], [520, 600, -1], [660, 750, -1], [760, 880, -1], [890, 935, -1]]) {
    const ruta: P[] = [];
    for (let s = desde; s <= hasta; s += 4) ruta.push(borde(s, lado, 5.2));
    rutas.push(ruta);
  }
  // Orillas de las calles del centro del pueblo.
  const tramos = ejes.filter((e) => e.ancho >= 4 && !/primary|secondary|tertiary|path|track|steps/.test(e.tipo ?? ""))
    .flatMap((e) => e.pts.slice(1).map((b, i) => ({ a: e.pts[i], b, ancho: e.ancho })))
    .filter((t) => Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) > 22 && Math.hypot(t.a[0] + 3480, t.a[1] - 4380) < 260);
  for (let i = 0; i < 400 && rutas.length < (pocas ? 16 : 34) && tramos.length; i++) {
    const t = tramos[Math.floor(azar() * tramos.length)], L = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]), ux = (t.b[0] - t.a[0]) / L, uz = (t.b[1] - t.a[1]) / L;
    const off = (azar() < 0.5 ? -1 : 1) * (t.ancho / 2 - 0.5);
    const ruta = [2, L - 2].map((s): P => [t.a[0] + ux * s - uz * off, t.a[1] + uz * s + ux * off]);
    if (despejado(ruta)) rutas.push(ruta);
  }

  const grupo = new THREE.Group();
  const sombra = new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.25, depthWrite: false });
  const disco = new THREE.CircleGeometry(0.35, 12).rotateX(-Math.PI / 2);
  const nueva = () => {
    const k = grupo.children.length, f = hechos.persona(ROPA[Math.floor(azar() * ROPA.length)], k + 5);
    const s = new THREE.Mesh(disco, sombra);
    s.position.y = 0.02;
    s.raycast = () => {};
    f.grupo.add(s);
    grupo.add(f.grupo);
    return f;
  };
  const paseantes = rutas.map((ruta) => {
    const L = [0];
    for (let i = 1; i < ruta.length; i++) L.push(L[i - 1] + Math.hypot(ruta[i][0] - ruta[i - 1][0], ruta[i][1] - ruta[i - 1][1]));
    return { ruta, L, s: azar() * L.at(-1)!, sentido: azar() < 0.5 ? 1 : -1, v: 0.85 + azar() * 0.45, recorrido: 0, f: nueva() };
  });
  // En las paradas: un par de personas de pie, mirando a la calzada.
  const quietas = PARADAS.flatMap((p) => {
    const giro = Math.atan2(p.mira[0] - p.x, p.mira[1] - p.z);
    return [[-0.9, 0.35], [0.5, 0.2]].map(([x, z]) => {
      const f = nueva(), px = p.x + x * Math.cos(giro) + z * Math.sin(giro), pz = p.z - x * Math.sin(giro) + z * Math.cos(giro);
      f.grupo.position.set(px, altura(px, pz) + 0.1, pz);
      f.grupo.rotation.y = giro - Math.PI / 2 + (azar() - 0.5) * 0.8; // la figura mira hacia su +x
      return f;
    });
  });

  // Al acercarse, el vecino se vuelve hacia ti y saluda.
  const rotulo = document.createElement("canvas");
  rotulo.width = 256; rotulo.height = 96;
  const g = rotulo.getContext("2d")!;
  g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(4, 4, 248, 88, 30); g.fill();
  g.fillStyle = "#1e293b"; g.font = "600 46px system-ui"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("¡Buenas!", 128, 50);
  const textura = new THREE.CanvasTexture(rotulo);
  textura.colorSpace = THREE.SRGBColorSpace;
  const saludo = new THREE.Sprite(new THREE.SpriteMaterial({ map: textura, transparent: true }));
  saludo.scale.set(0.8, 0.3, 1);
  saludo.visible = false;
  saludo.raycast = () => {};
  const SALUDO = 3;

  let reloj = 0;
  const ver = (f: (typeof quietas)[number], lejos: number, oculto: number) => {
    f.grupo.visible = lejos < oculto;
    f.detalle.visible = lejos < SIMPLE;
    f.simple.visible = !f.detalle.visible;
  };
  const actualizar = (dt: number, camara: { x: number; z: number }, visitante: P | null, oculto = OCULTO, estorbos: P[] = []) => {
    reloj += dt;
    saludo.visible = false;
    for (const q of paseantes) {
      const total = q.L.at(-1)!;
      let i = 1;
      while (i < q.ruta.length - 1 && q.L[i] < q.s) i++;
      const a = q.ruta[i - 1], b = q.ruta[i], l = q.L[i] - q.L[i - 1], k = (q.s - q.L[i - 1]) / l;
      const x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k, ux = ((b[0] - a[0]) / l) * q.sentido, uz = ((b[1] - a[1]) / l) * q.sentido;
      const delante = (p: P, d: number) => Math.hypot(p[0] - x, p[1] - z) < d && (p[0] - x) * ux + (p[1] - z) * uz > 0;
      const estorba = (!!visitante && delante(visitante, 1.3)) || estorbos.some((e) => delante(e, 1.6));
      const saluda = !!visitante && Math.hypot(visitante[0] - x, visitante[1] - z) < SALUDO;
      if (!estorba && !saluda) {
        q.s += q.v * dt * q.sentido;
        q.recorrido += q.v * dt;
        if (q.s > total || q.s < 0) { q.sentido *= -1; q.s = THREE.MathUtils.clamp(q.s, 0, total); }
      }
      const lejos = Math.hypot(x - camara.x, z - camara.z);
      ver(q.f, lejos, oculto);
      if (!q.f.grupo.visible) continue;
      q.f.grupo.position.set(x, altura(x, z), z);
      q.f.grupo.rotation.y = saluda ? Math.atan2(z - visitante![1], visitante![0] - x) : Math.atan2(-uz, ux);
      if (saluda) { saludo.position.set(x, q.f.grupo.position.y + 2.1, z); saludo.visible = true; }
      if (lejos < DETALLE) q.f.posar(q.recorrido, !estorba && !saluda, false, reloj);
    }
    for (const f of quietas) {
      const lejos = Math.hypot(f.grupo.position.x - camara.x, f.grupo.position.z - camara.z);
      ver(f, lejos, oculto);
      if (lejos < DETALLE) f.posar(0, false, false, reloj);
    }
  };
  actualizar(0, { x: -3563, z: 4425 }, null);
  grupo.add(saludo);
  grupo.traverse((o) => (o.userData.hito = "gente"));
  const solidos = (): Ocupante[] => [...paseantes.map((q) => q.f), ...quietas].map((f) => ({ o: f.grupo, tipo: "persona" as const }));
  return { grupo, actualizar, solidos, paseantes, quietas, ficha: "Vecinos inventados: no representan a ninguna persona real" };
}
