/** «El agua que recuerda»: la escena, la interfaz y el sonido de la misión. Los estados están en `mision.ts`.
 *  La atarjea, la rejilla, la vecina y el incidente son FICTICIOS; el pilar y el Callejón del Pilar son los del proyecto.
 *  Todo va en un grupo propio, fuera de los lotes: sin misión, el paseo libre no cambia. */
import * as THREE from "three";
import { abierta, detalle, examinar, fase, hablar, leer, nueva, rejilla, OBJETIVO, PUNADOS, type Fase, type Partida } from "./mision.ts";

type P = [number, number];
type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
interface Persona {
  grupo: THREE.Group; detalle: THREE.Group; simple: THREE.Object3D;
  posar: (recorrido: number, andando: boolean, hablando: boolean, reloj: number) => void;
}
export interface Entorno {
  mundo: THREE.Scene; renderer: THREE.WebGLRenderer; mat: Material;
  suelo: (x: number, z: number) => number;
  pisado: (x: number, z: number) => number;
  ocupado: (x: number, z: number) => boolean;
  persona: (ropa: string, semilla: number) => Persona;
  pie: { x: number; z: number; rumbo: number; inclina: number };
  /** Pone la vista a pie (y deja el coche o el vuelo). */
  aPie: () => void;
  /** Coloca ya la cámara en `pie`, sin suavizar. */
  saltar: () => void;
  hora: () => number; ponerHora: (h: number) => void;
  fecha: () => string; ponerFecha: (f: string) => void;
  tiempo: () => string; ponerTiempo: (t: string) => void;
  sonido: {
    activar: () => void; estado: { silencio: boolean };
    chorro: (tono: number) => (volumen: number, lado: number) => void;
    crotorar: (volumen: number, lado: number) => void;
  };
  silenciar: () => void;
  torre: { x: number; z: number };
  /** Chorros de los caños del pilar. */
  chorros: THREE.Object3D[];
  /** Gente y vehículos: se esconden al hacer la foto antigua. */
  moviles: () => (THREE.Object3D | undefined)[];
}

const CLAVE = "vt-agua", CLAVE_AJUSTES = "vt-agua-ajustes";
const FECHA = "2026-09-20";
const HORAS: Record<Fase, number> = { llegada: 18.75, seguir: 19.1, volver: 19.6, libre: 19.75 };
const SALIDA = { x: -3483, z: 4249.5, rumbo: -1.68 };
/** Del pilar a la rejilla, por el eje del Callejón del Pilar (el agua baja en sentido contrario). */
const EJE: P[] = [[-3467.3, 4254.6], [-3461.8, 4263.1], [-3445.8, 4271.8], [-3428.4, 4278.8], [-3413.3, 4284], [-3391.6, 4288.8], [-3373, 4293.2], [-3364.2, 4294.2]];

const guardar = (clave: string, valor: unknown) => { try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacén: no se guarda */ } };
const traer = (clave: string) => { try { return localStorage.getItem(clave); } catch { return null; } };

function lienzo(lado: number, pintar: (g: CanvasRenderingContext2D, azar: () => number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = lado;
  let s = 7;
  pintar(c.getContext("2d")!, () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const CSS = `
body.mision > *:not(canvas):not(#joystick):not(#correr):not(.mis):not(#cargando){display:none!important}
.mis{position:fixed;z-index:6;font-family:system-ui,sans-serif;color:#fdf8ee}
.mis[hidden],body.mision #minimapa{display:none!important}
.mis button{font:inherit;cursor:pointer;border:0;border-radius:999px;padding:9px 16px;background:#fdf8ee;color:#2a2118}
#mis-objetivo{top:max(10px,env(safe-area-inset-top));left:10px;max-width:min(360px,calc(100vw - 130px));background:rgba(30,22,14,.72);padding:8px 12px;border-radius:12px;font-size:14px;line-height:1.35}
#mis-botones{top:max(10px,env(safe-area-inset-top));right:10px;display:flex;gap:6px}
#mis-botones button{padding:8px 12px;background:rgba(30,22,14,.72);color:#fdf8ee}
#mis-accion{left:50%;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 150px);transform:translateX(-50%);white-space:nowrap}
#mis-accion button{font-size:16px;padding:12px 20px;box-shadow:0 3px 14px rgba(0,0,0,.35)}
#mis-subs{left:50%;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 214px);transform:translateX(-50%);width:min(620px,calc(100vw - 24px));text-align:center;font-size:17px;line-height:1.4;cursor:pointer}
#mis-subs span{background:rgba(20,14,8,.78);padding:4px 10px;border-radius:8px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
@media (pointer:fine){#mis-accion{bottom:40px}#mis-subs{bottom:104px}}
@media (max-width:600px){#mis-objetivo{max-width:calc(100vw - 160px)}#mis-accion{bottom:calc(max(14px,env(safe-area-inset-bottom)) + 226px)}#mis-subs{bottom:calc(max(14px,env(safe-area-inset-bottom)) + 290px);font-size:15px}}
#mis-panel{right:10px;top:62px;width:240px;background:rgba(30,22,14,.92);padding:12px;border-radius:14px;font-size:14px;display:flex;flex-direction:column;gap:10px}
#mis-panel label{display:flex;gap:8px;align-items:center;justify-content:space-between}
#mis-foto{inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(15,10,6,.72);padding:16px}
#mis-foto img{max-width:min(720px,100%);max-height:66vh;border:12px solid #f3ecdc;border-bottom-width:34px;box-shadow:0 8px 30px rgba(0,0,0,.5);transform:rotate(-1deg)}
#mis-foto p{margin:0;text-align:center;max-width:560px}
`;

export function crearAventura(o: Entorno) {
  const { mundo, mat, suelo } = o;
  const grupo = new THREE.Group();
  grupo.visible = false;
  mundo.add(grupo);
  const guardada = leer(traer(CLAVE));
  let partida: Partida = guardada ?? { ...nueva(), activa: false };
  let activa = false;

  // --- Trazado: muestras cada metro a lo largo del eje, y la atarjea un poco al sur. ---
  const tramos: { a: P; b: P; s: number; l: number }[] = [];
  let total = 0;
  for (let i = 1; i < EJE.length; i++) {
    const a = EJE[i - 1], b = EJE[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    tramos.push({ a, b, s: total, l });
    total += l;
  }
  const enEje = (s: number) => {
    const t = tramos.find((t) => s <= t.s + t.l) ?? tramos[tramos.length - 1], k = Math.min(1, Math.max(0, (s - t.s) / t.l));
    const dx = (t.b[0] - t.a[0]) / t.l, dz = (t.b[1] - t.a[1]) / t.l;
    return { x: t.a[0] + dx * t.l * k, z: t.a[1] + dz * t.l * k, dx, dz, nx: -dz, nz: dx }; // n: hacia el sur
  };
  /** Distancia recorrida del punto del eje más cercano a (x, z). */
  const proyectar = (x: number, z: number) => {
    let mejor = 0, d = Infinity;
    for (let s = 0; s <= total; s += 1) {
      const p = enEje(s), e = Math.hypot(p.x - x, p.z - z);
      if (e < d) { d = e; mejor = s; }
    }
    return mejor;
  };
  const N = Math.ceil(total);
  const paso = total / N;
  // Junto al pilar va por el eje; después se arrima al sur sin meterse en las casas, y sin zigzags.
  const libre = Array.from({ length: N + 1 }, (_, i) => {
    const p = enEje(i * paso);
    return [1.1, 0.8, 0.5, 0.2].find((d) => !o.ocupado(p.x + p.nx * (d + 0.35), p.z + p.nz * (d + 0.35))) ?? 0;
  });
  const ventana = (v: number[], i: number) => v.slice(Math.max(0, i - 6), i + 7);
  const estrecho = libre.map((_, i) => Math.min(...ventana(libre, i)));
  const atarjea = estrecho.map((_, i) => {
    const s = i * paso, p = enEje(s), v = ventana(estrecho, i);
    const lado = (v.reduce((a, b) => a + b, 0) / v.length) * Math.min(1, s / 10);
    return { x: p.x + p.nx * lado, z: p.z + p.nz * lado, nx: p.nx, nz: p.nz, s };
  });

  /** Cinta apoyada en el suelo, del extremo alto (la rejilla) al pilar, para poder revelarla con `drawRange`. */
  const cinta = (desde: number, hasta: number, alzado: number, m: THREE.Material) => {
    const pos: number[] = [], uv: number[] = [], indices: number[] = [];
    for (let i = atarjea.length - 1; i >= 0; i--) {
      const q = atarjea[i];
      for (const d of [desde, hasta]) {
        const x = q.x + q.nx * d, z = q.z + q.nz * d;
        pos.push(x, o.pisado(x, z) + alzado, z);
        uv.push(d * 2, q.s / 1.6);
      }
    }
    for (let i = 0; i < atarjea.length - 1; i++) indices.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const malla = new THREE.Mesh(g, m);
    malla.receiveShadow = true;
    grupo.add(malla);
    return malla;
  };
  const losas = lienzo(128, (g, azar) => {
    g.fillStyle = "#a89c88"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { g.fillStyle = ["#b9ae99", "#968b79", "#c4baa6", "#857b6c"][i % 4]; g.fillRect(azar() * 128, azar() * 128, 1 + azar() * 4, 1 + azar() * 3); }
    g.fillStyle = "#6d6455";
    for (const y of [0, 47, 90]) g.fillRect(0, y, 128, 2 + azar() * 2);
  });
  const piedra = mat("#ffffff", { map: losas, roughness: 0.92, side: THREE.DoubleSide });
  const lecho = mat("#6b6152", { roughness: 0.95, side: THREE.DoubleSide });
  const humedo = mat("#2f2a22", { roughness: 0.25, side: THREE.DoubleSide });
  cinta(-0.34, -0.17, 0.055, piedra);
  cinta(0.17, 0.34, 0.055, piedra);
  cinta(-0.17, 0.17, 0.012, lecho);
  // La humedad desborda las losas: un velo oscuro que avanza con el agua.
  const mojado = cinta(-0.6, 0.6, 0.062, new THREE.MeshStandardMaterial({ color: "#1d1a14", roughness: 0.15, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  const ondas = lienzo(128, (g, azar) => {
    g.fillStyle = "#4d8591"; g.fillRect(0, 0, 128, 128);
    g.lineWidth = 2;
    for (let i = 0; i < 70; i++) {
      const x = azar() * 128, y = azar() * 128;
      g.strokeStyle = azar() < 0.5 ? "rgba(225,245,245,.5)" : "rgba(20,60,70,.45)";
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y + 5, x + 3 + azar() * 6, y + 14 + azar() * 14); g.stroke();
    }
  });
  const agua = cinta(-0.16, 0.16, 0.032, mat("#cfe9ee", { map: ondas, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));

  const enAtarjea = (s: number) => atarjea[Math.max(0, Math.min(N, Math.round(s / paso)))];
  const poner = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, padre: THREE.Object3D = grupo) => {
    const malla = new THREE.Mesh(g, m);
    malla.position.set(x, y, z);
    malla.castShadow = malla.receiveShadow = true;
    padre.add(malla);
    return malla;
  };
  /** Metros libres desde el eje hacia el sur hasta la pared. */
  const hastaPared = (s: number) => {
    const p = enEje(s);
    for (let d = 0.6; d < 6; d += 0.15) if (o.ocupado(p.x + p.nx * d, p.z + p.nz * d)) return { d, p };
    return null;
  };

  // --- La rejilla, atascada con hojas y barro. ---
  const reja = enAtarjea(total - 1.2);
  const yReja = o.pisado(reja.x, reja.z), hierro = mat("#33322f", { roughness: 0.55, metalness: 0.6 });
  const marco = new THREE.Group();
  marco.position.set(reja.x, yReja, reja.z);
  marco.rotation.y = Math.atan2(reja.nx, reja.nz);
  grupo.add(marco);
  for (let k = -4; k <= 4; k++) poner(new THREE.BoxGeometry(0.035, 0.5, 0.035), hierro, 0, 0.25, k * 0.1, marco);
  for (const y of [0.06, 0.5]) poner(new THREE.BoxGeometry(0.06, 0.05, 0.92), hierro, 0, y, 0, marco);
  for (const z of [-0.55, 0.55]) poner(new THREE.BoxGeometry(0.34, 0.66, 0.2), piedra, 0, 0.3, z, marco);
  const hoja = new THREE.IcosahedronGeometry(0.1, 0);
  const secas = ["#7a5a2c", "#8d6b30", "#5e4a2a", "#6f6a2e"].map((c) => mat(c, { roughness: 1 }));
  const punados = Array.from({ length: PUNADOS }, (_, n) => {
    const g = new THREE.Group();
    for (let i = 0; i < 22; i++) {
      const h = poner(hoja, secas[(i + n) % 4], -0.16 + ((i * 37) % 10) / 70, 0.05 + ((i * 13) % 7) / 40 + n * 0.02, -0.34 + n * 0.28 + ((i * 29) % 10) / 45, g);
      h.scale.set(1.3, 0.25, 0.8);
      h.rotation.set(i, i * 2.1, i * 0.7);
    }
    poner(new THREE.SphereGeometry(0.14, 10, 6), mat("#453524", { roughness: 0.6 }), -0.1, 0.02, -0.3 + n * 0.3, g).scale.y = 0.5;
    marco.add(g);
    return g;
  });
  // El agua remansada al otro lado.
  const remanso = poner(new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2), mat("#3d6a70", { roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.85 }), 0.55, 0.045, 0, marco);
  remanso.castShadow = false;

  // --- Marca de humedad: en el suelo y en la cal. ---
  const mancha = lienzo(128, (g, azar) => {
    for (let i = 0; i < 160; i++) {
      const r = 6 + azar() * 16, a = azar() * Math.PI * 2, d = azar() * azar() * 46;
      const grad = g.createRadialGradient(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r);
      grad.addColorStop(0, "rgba(46,40,26,.45)"); grad.addColorStop(1, "rgba(52,46,30,0)");
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    }
  });
  const calcar = new THREE.MeshStandardMaterial({ map: mancha, transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });
  const sHumedad = total * 0.46;
  const q = enAtarjea(sHumedad);
  const marcaSuelo = poner(new THREE.PlaneGeometry(2.2, 1.8, 6, 6).rotateX(-Math.PI / 2), calcar, q.x, 0, q.z);
  {
    const p = marcaSuelo.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setY(i, o.pisado(q.x + p.getX(i), q.z + p.getZ(i)) + 0.07);
    marcaSuelo.castShadow = false;
  }
  const pared = hastaPared(sHumedad);
  if (pared) {
    const x = pared.p.x + pared.p.nx * (pared.d - 0.22), z = pared.p.z + pared.p.nz * (pared.d - 0.22);
    const m = poner(new THREE.PlaneGeometry(2.4, 1.3), calcar, x, o.pisado(x, z) + 0.5, z);
    m.rotation.y = Math.atan2(-pared.p.nx, -pared.p.nz);
    m.castShadow = false;
  }

  // --- Macetas: dan escala y fondo a la calle y acompañan el camino. ---
  const barro = mat("#a5532f"), verde = mat("#4d7a35"), flor = mat("#c2302f");
  for (const s of [9, 13, 33, 36, 61, 84, 88, 103]) {
    const w = hastaPared(s);
    if (!w || w.d < 1.6) continue;
    const x = w.p.x + w.p.nx * (w.d - 0.35), z = w.p.z + w.p.nz * (w.d - 0.35), y = o.pisado(x, z);
    poner(new THREE.CylinderGeometry(0.19, 0.13, 0.32, 12), barro, x, y + 0.16, z);
    poner(new THREE.IcosahedronGeometry(0.23, 1), verde, x, y + 0.47, z);
    for (let k = 0; k < 5; k++) poner(new THREE.IcosahedronGeometry(0.045, 0), flor, x + Math.cos(k * 2.4) * 0.17, y + 0.52 + (k % 3) * 0.07, z + Math.sin(k * 2.4) * 0.17);
  }

  // --- El pilar vuelve a correr: un hilo grueso por caño y ondas donde cae. ---
  const vivo = mat("#d5f1f6", { map: ondas, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85 });
  const onda = new THREE.MeshBasicMaterial({ color: "#eafbff", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const ondasPila: THREE.Mesh[] = [];
  const caida = new THREE.Group();
  grupo.add(caida);
  if (o.chorros.length) { // lámina viva sobre la pila mientras dura la misión
    const [a, b] = [o.chorros[0].position, o.chorros[o.chorros.length - 1].position], giro = o.chorros[0].rotation.y;
    const x = (a.x + b.x) / 2 - 0.38 * Math.cos(giro), z = (a.z + b.z) / 2 + 0.38 * Math.sin(giro);
    const lamina = poner(new THREE.PlaneGeometry(1.34, 6.54).rotateX(-Math.PI / 2), mat("#6fa3ac", { map: ondas, roughness: 0.04, metalness: 0.55, transparent: true, opacity: 0.8 }), x, a.y - 0.095, z);
    lamina.rotation.y = giro;
    lamina.castShadow = false;
    lamina.renderOrder = 1;
  }
  for (const c of o.chorros) {
    const y = c.position.y; // centro del chorro fino: la lámina de la pila queda unos 12 cm por debajo del caño
    poner(new THREE.CylinderGeometry(0.035, 0.07, 0.26, 10), vivo, c.position.x, y - 0.01, c.position.z, caida);
    for (let k = 0; k < 3; k++) {
      const a = poner(new THREE.RingGeometry(0.08, 0.11, 24).rotateX(-Math.PI / 2), onda, c.position.x, y - 0.09, c.position.z, caida);
      a.castShadow = a.receiveShadow = false;
      a.userData.desfase = k / 3;
      a.renderOrder = 2; // por encima de la lámina de la pila, que también es transparente
      ondasPila.push(a);
    }
  }

  // --- La vecina. ---
  const vecina = o.persona("#6d4c7d", 4); // semilla 4: una mujer
  vecina.simple.visible = false;
  vecina.detalle.visible = true;
  grupo.add(vecina.grupo);
  let sVecina = 0, andados = 0, reloj = 0, hablando = 0;

  // --- Interfaz. ---
  const estilo = document.createElement("style");
  estilo.textContent = CSS;
  document.head.append(estilo);
  const el = <K extends keyof HTMLElementTagNameMap>(tipo: K, id: string, padre: HTMLElement = document.body) => {
    const e = document.createElement(tipo);
    e.id = id;
    if (padre === document.body) e.className = "mis";
    padre.append(e);
    return e;
  };
  const boton = (texto: string, padre: HTMLElement, accion: () => void, etiqueta?: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = texto;
    if (etiqueta) b.setAttribute("aria-label", etiqueta);
    b.onclick = () => { b.blur(); accion(); };
    padre.append(b);
    return b;
  };
  const objetivo = el("div", "mis-objetivo"), arriba = el("div", "mis-botones"), accion = el("div", "mis-accion"), subs = el("div", "mis-subs");
  const panel = el("div", "mis-panel"), marcoFoto = el("div", "mis-foto");
  subs.setAttribute("aria-live", "polite");
  const bAccion = boton("", accion, () => interactuar());
  const bFoto = boton("📷 Foto", arriba, () => verFoto());
  boton("⚙", arriba, () => { panel.hidden = !panel.hidden; }, "Ajustes de la misión");

  let ajustes = { sensibilidad: 1, sinBalanceo: matchMedia("(prefers-reduced-motion: reduce)").matches, voz: true };
  try { ajustes = { ...ajustes, ...JSON.parse(traer(CLAVE_AJUSTES) ?? "{}") }; } catch { /* ajustes estropeados: los de fábrica */ }
  if (!(ajustes.sensibilidad >= 0.3 && ajustes.sensibilidad <= 2.5)) ajustes.sensibilidad = 1;
  const fila = (texto: string, atributos: Record<string, unknown>, cambiar: (i: HTMLInputElement) => void) => {
    const l = document.createElement("label"), i = Object.assign(document.createElement("input"), atributos);
    i.oninput = () => { cambiar(i); guardar(CLAVE_AJUSTES, ajustes); };
    l.append(texto, i);
    panel.append(l);
  };
  fila("Sensibilidad", { type: "range", min: "0.3", max: "2.5", step: "0.1", value: String(ajustes.sensibilidad) }, (i) => (ajustes.sensibilidad = Number(i.value)));
  fila("Reducir balanceo", { type: "checkbox", checked: ajustes.sinBalanceo }, (i) => (ajustes.sinBalanceo = i.checked));
  fila("Voz leída", { type: "checkbox", checked: ajustes.voz }, (i) => { ajustes.voz = i.checked; window.speechSynthesis?.cancel(); });
  boton("🔊 Sonido sí/no", panel, () => { o.silenciar(); if (o.sonido.estado.silencio) window.speechSynthesis?.cancel(); });
  let seguro = 0;
  const bReiniciar = boton("↺ Empezar de nuevo", panel, () => {
    if (performance.now() - seguro > 4000) { seguro = performance.now(); bReiniciar.textContent = "Pulsa otra vez para borrar"; return; }
    seguro = 0;
    bReiniciar.textContent = "↺ Empezar de nuevo";
    partida = nueva();
    imagen = "";
    preparar();
  });
  boton("✕ Salir de la misión", panel, () => salir());
  const imgFoto = document.createElement("img"), pie2 = document.createElement("p");
  imgFoto.alt = "Fotografía antigua: la calle con el agua corriendo por la atarjea, las puertas verdes y la tapia con remate de teja";
  pie2.textContent = "«El agua bajaba por aquí.» Busca las puertas (son verdes) y la tapia con remate de teja. (Recreación: no es una fotografía histórica.)";
  marcoFoto.append(imgFoto, pie2);
  boton("Cerrar", marcoFoto, () => { marcoFoto.hidden = true; subs.style.visibility = ""; });
  for (const e of [objetivo, arriba, accion, subs, panel, marcoFoto]) e.hidden = true;

  // --- Subtítulos, con lectura opcional. ---
  let cola: string[] = [], hasta = 0;
  const siguiente = () => {
    const t = cola.shift();
    subs.hidden = !t;
    if (!t) return;
    const span = document.createElement("span");
    span.textContent = t;
    subs.replaceChildren(span);
    hasta = reloj + Math.max(3, t.length * 0.065);
    hablando = t.startsWith("Candela:") ? hasta : 0;
    if (ajustes.voz && !o.sonido.estado.silencio && window.speechSynthesis && !t.startsWith("(")) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t.replace(/^Candela: /, ""));
      u.lang = "es-ES";
      speechSynthesis.speak(u);
    }
  };
  const decir = (...lineas: string[]) => { cola = lineas; siguiente(); };
  subs.onclick = siguiente;

  // --- La foto antigua: una captura de la propia escena, virada a sepia. ---
  let imagen = "";
  const fotografiar = () => {
    const r = o.renderer, fuera = o.moviles().filter((g): g is THREE.Object3D => !!g && g.visible);
    for (const g of fuera) g.visible = false;
    const estaba = { agua: agua.visible, hojas: punados.map((h) => h.visible), vecina: vecina.grupo.visible, rango: agua.geometry.drawRange.count };
    agua.visible = true;
    agua.geometry.setDrawRange(0, Infinity);
    vecina.grupo.visible = false;
    const c = document.createElement("canvas");
    c.width = 720; c.height = 540;
    const lona = r.domElement, camara = new THREE.PerspectiveCamera(62, lona.width / lona.height, 0.2, 40000);
    camara.position.set(-3392, o.pisado(-3392, 4289) + 1.7, 4289);
    camara.lookAt(-3412, o.pisado(-3412, 4284.6) + 1.9, 4284.6);
    r.render(mundo, camara);
    const ancho = Math.min(lona.width, (lona.height * 4) / 3), alto = (ancho * 3) / 4, g = c.getContext("2d")!;
    g.drawImage(lona, (lona.width - ancho) / 2, (lona.height - alto) / 2, ancho, alto, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const n = (i >> 2) % c.width, m = Math.floor((i >> 2) / c.width);
      const borde = 1 - 0.55 * Math.min(1, ((n / c.width - 0.5) ** 2 + (m / c.height - 0.5) ** 2) * 1.9);
      const l = ((0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) * 0.82 + 40 + ((i * 2654435761) % 23) - 11) * borde;
      px[i] = l * 1.08; px[i + 1] = l * 0.95; px[i + 2] = l * 0.74;
    }
    g.putImageData(d, 0, 0);
    agua.visible = estaba.agua;
    agua.geometry.setDrawRange(0, estaba.rango);
    punados.forEach((h, i) => (h.visible = estaba.hojas[i]));
    vecina.grupo.visible = estaba.vecina;
    for (const x of fuera) x.visible = true;
    return c.toDataURL("image/jpeg", 0.85);
  };
  const verFoto = () => {
    if (!activa || !partida.foto) return;
    imagen ||= fotografiar();
    imgFoto.src = imagen;
    marcoFoto.hidden = !marcoFoto.hidden;
    subs.style.visibility = marcoFoto.hidden ? "" : "hidden";
  };

  // --- El agua: `frente` es hasta dónde ha llegado, en metros desde el pilar (total = aún en la rejilla). ---
  let frente = total;
  const pintarAgua = () => {
    const corre = abierta(partida);
    agua.visible = mojado.visible = corre && frente < total;
    const cuantos = Math.max(0, Math.ceil((total - frente) / paso)) * 6;
    agua.geometry.setDrawRange(0, cuantos);
    mojado.geometry.setDrawRange(0, cuantos);
    for (const c of o.chorros) c.visible = !activa || (corre && frente <= 0);
    punados.forEach((h, i) => (h.visible = i >= partida.retirado));
    remanso.visible = !corre;
    caida.visible = corre && frente <= 0;
  };

  const pintar = () => {
    const f = fase(partida);
    objetivo.textContent = OBJETIVO[f];
    bFoto.hidden = !partida.foto;
    pintarAgua();
  };
  const anotar = () => { if (activa) guardar(CLAVE, partida); };
  const cambiar = (p: Partida) => { partida = p; pintar(); anotar(); };

  /** Lo que se puede hacer aquí: las pistas mandan sobre la vecina, que suele andar al lado. */
  const aMano = (): { texto: string; hacer: () => void } | null => {
    const cerca = (p: { x: number; z: number }, r: number) => Math.hypot(o.pie.x - p.x, o.pie.z - p.z) < r;
    if (cerca(reja, 2.6) && !abierta(partida)) return {
      texto: partida.rejilla ? `Sacar hojas y barro (${partida.retirado + 1}/${PUNADOS})` : "Mirar la rejilla",
      hacer: () => {
        const antes = partida.rejilla;
        cambiar(rejilla(partida));
        if (abierta(partida)) { frente = total - 0.01; decir("(La rejilla queda libre. El agua se abre paso calle abajo, hacia el pilar.)"); }
        else if (!antes) decir("(Una rejilla atascada de hojas y barro. Detrás, el agua está detenida.)");
      },
    };
    if (cerca(enAtarjea(sHumedad), 2.6)) return {
      texto: "Mirar la mancha",
      hacer: () => { cambiar(examinar(partida, "humedad")); decir("(Una mancha oscura en el suelo y en la cal. Aquí el agua se ha estado saliendo: viene de más arriba.)"); },
    };
    if (cerca(enAtarjea(total - 22), 3) && !abierta(partida)) return {
      texto: "Escuchar",
      hacer: () => { cambiar(examinar(partida, "sonido")); decir("(Un borboteo apagado, calle arriba. El agua sigue ahí, pero no pasa.)"); },
    };
    if (cerca(vecina.grupo.position, 3.5)) return {
      texto: "Hablar con Candela",
      hacer: () => {
        const antes = fase(partida);
        if (antes === "volver" && sVecina > 6) return decir("Candela: Vamos al pilar, que eso quiero verlo yo."); // el final, en el pilar
        cambiar(hablar(partida));
        if (antes === "llegada") {
          imagen ||= fotografiar();
          decir("Candela: ¡Anda, tú por aquí! ¿A hacerle fotos al pilar? Pues ha dejado de correr.",
            "Candela: Toma esta foto. El agua bajaba por la atarjea desde arriba: fíjate en las puertas verdes y en la tapia con remate de teja.",
            "Candela: Acompáñame hasta donde se la oía correr.", "(Tienes la foto. Ábrela con «📷 Foto» o con la tecla G.)");
        } else if (antes === "volver") decir("Candela: ¡Mírala! Corre otra vez.", `Candela: ${detalle(partida)}`, "(Misión completada. Sigue paseando, o sal de la misión desde ⚙.)");
        else if (antes === "libre") decir(`Candela: ${detalle(partida)}`);
        else decir("Candela: Calle arriba, pegado a la atarjea. Yo voy contigo.");
      },
    };
    return null;
  };
  let ultima = 0;
  const interactuar = () => {
    if (!activa || !marcoFoto.hidden || performance.now() - ultima < 350) return;
    const a = aMano();
    if (!a) return;
    ultima = performance.now();
    a.hacer();
  };
  addEventListener("keydown", (e) => {
    if (!activa || e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.code === "KeyF") interactuar();
    if (e.code === "KeyG") verFoto();
    if (e.code === "Escape") { marcoFoto.hidden = true; panel.hidden = true; subs.style.visibility = ""; }
  });

  // --- Entrar, preparar y salir. ---
  let antes: { hora: number; fecha: string; tiempo: string } | null = null;
  let oido = false, guardado = 0, cambioHora = 0, ciguena = 8;
  const preparar = () => {
    const corre = abierta(partida);
    frente = corre ? 0 : total;
    sVecina = partida.pos ? Math.max(0, Math.min(total - 4, proyectar(partida.pos.x, partida.pos.z) + (fase(partida) === "seguir" ? 2.5 : -2.5))) : 0;
    if (fase(partida) === "llegada") sVecina = 0;
    const p = partida.pos ?? SALIDA;
    o.pie.x = p.x; o.pie.z = p.z; o.pie.rumbo = p.rumbo; o.pie.inclina = -0.05;
    o.saltar();
    o.ponerHora(HORAS[fase(partida)]);
    oido = false;
    cola = [];
    subs.hidden = panel.hidden = marcoFoto.hidden = true;
    subs.style.visibility = "";
    pintar();
    if (fase(partida) === "llegada") decir("(Vienes a fotografiar el pilar al atardecer. No se oye el agua.)");
    anotar();
  };
  const entrar = () => {
    if (activa) return;
    o.sonido.activar();
    o.aPie();
    antes = { hora: o.hora(), fecha: o.fecha(), tiempo: o.tiempo() };
    activa = true;
    partida = { ...partida, activa: true };
    o.ponerFecha(FECHA);
    o.ponerTiempo("despejado");
    grupo.visible = true;
    document.body.classList.add("mision");
    objetivo.hidden = arriba.hidden = false;
    preparar();
  };
  const manantial = o.sonido.chorro(520), corriente = o.sonido.chorro(1500), canos = o.sonido.chorro(2600);
  const salir = () => {
    if (!activa) return;
    partida = { ...partida, activa: false };
    guardar(CLAVE, partida);
    activa = false;
    grupo.visible = false;
    for (const c of o.chorros) c.visible = true;
    for (const e of [objetivo, arriba, accion, subs, panel, marcoFoto]) e.hidden = true;
    document.body.classList.remove("mision");
    window.speechSynthesis?.cancel();
    manantial(0, 0); corriente(0, 0); canos(0, 0);
    if (antes) { o.ponerFecha(antes.fecha); o.ponerHora(antes.hora); o.ponerTiempo(antes.tiempo); }
  };

  let fasePaso = 0, amplitud = 0;
  /** Cuánto sube la vista al andar (0 fuera de la misión o si se pide reducirlo). */
  const balanceo = (andado: number) => {
    if (!activa || ajustes.sinBalanceo) return 0;
    fasePaso += (Math.min(andado, 0.5) / 0.75) * Math.PI;
    amplitud += ((andado > 0.004 ? 0.03 : 0) - amplitud) * 0.12;
    return Math.abs(Math.sin(fasePaso)) * amplitud;
  };

  const actualizar = (dt: number) => {
    if (!activa) return;
    reloj += dt;
    if (!subs.hidden && reloj > hasta) siguiente();
    const corre = abierta(partida);
    if (corre && frente > 0) { frente = Math.max(0, frente - 11 * dt); pintarAgua(); }
    if (corre) ondas.offset.y = (ondas.offset.y + dt * 0.9) % 1;
    for (const a of ondasPila) a.scale.setScalar(1 + ((reloj * 0.9 + a.userData.desfase) % 1) * 3.2);

    const f = fase(partida), mio = proyectar(o.pie.x, o.pie.z);
    // Al subir va un poco por delante; al bajar tira hacia el pilar y allí espera, sin volver atrás.
    const meta = f === "llegada" ? 0 : f === "seguir" ? Math.min(total - 4, mio + 2.5) : Math.min(sVecina, Math.max(0, mio - 2.5));
    const hueco = Math.abs(meta - sVecina), anda = hueco > 0.3, v = Math.min(hueco, (hueco > 14 ? 7 : hueco > 5 ? 3.4 : 1.6) * dt);
    if (anda) { sVecina += Math.sign(meta - sVecina) * v; andados += v; }
    const p = enEje(sVecina), x = p.x - p.nx * 0.5 * Math.min(1, sVecina / 4), z = p.z - p.nz * 0.5 * Math.min(1, sVecina / 4);
    const mira = anda ? Math.atan2(-p.dz * Math.sign(meta - sVecina), p.dx * Math.sign(meta - sVecina)) : Math.atan2(-(o.pie.z - z), o.pie.x - x);
    vecina.grupo.position.set(x, o.pisado(x, z), z);
    vecina.grupo.rotation.y = mira;
    vecina.simple.visible = false;
    vecina.detalle.visible = true;
    vecina.posar(andados, anda, reloj < hablando, reloj);

    const a = marcoFoto.hidden ? aMano() : null;
    accion.hidden = !a;
    if (a) {
      const texto = matchMedia("(pointer:fine)").matches ? `F · ${a.texto}` : a.texto;
      if (bAccion.textContent !== texto) bAccion.textContent = texto;
    }

    // Sonido del agua: apagado tras la rejilla; suelta, sigue al frente y luego al punto mojado más cercano.
    const derecha: P = [Math.cos(o.pie.rumbo), -Math.sin(o.pie.rumbo)];
    const oir = (q: { x: number; z: number }, radio: number, maximo: number): [number, number] => {
      const dx = q.x - o.pie.x, dz = q.z - o.pie.z, d = Math.hypot(dx, dz);
      return [maximo * Math.max(0, 1 - d / radio) ** 1.4, d > 0.5 ? (dx * derecha[0] + dz * derecha[1]) / d : 0];
    };
    manantial(...(corre ? [0, 0] as [number, number] : oir(reja, 30, 0.6)));
    corriente(...(corre ? oir(enAtarjea(frente > 0 ? frente : mio), 16, frente > 0 ? 0.5 : 0.22) : [0, 0] as [number, number]));
    canos(...(corre && frente <= 0 ? oir(atarjea[0], 18, 0.3) : [0, 0] as [number, number]));
    if (!corre && !oido && !partida.sonido && Math.hypot(reja.x - o.pie.x, reja.z - o.pie.z) < 26 && subs.hidden) {
      oido = true;
      const [, lado] = oir(reja, 40, 1), delante = (reja.x - o.pie.x) * -Math.sin(o.pie.rumbo) + (reja.z - o.pie.z) * -Math.cos(o.pie.rumbo);
      decir(`(Se oye agua ${lado > 0.45 ? "a tu derecha" : lado < -0.45 ? "a tu izquierda" : delante > 0 ? "delante de ti" : "a tu espalda"}.)`);
    }
    if ((ciguena -= dt) <= 0) {
      ciguena = 22 + Math.random() * 25;
      const [, lado] = oir(o.torre, 1e4, 1);
      o.sonido.crotorar(0.35, lado);
      if (subs.hidden) decir("(Una cigüeña castañetea sobre los tejados.)");
    }

    // La tarde avanza con la historia.
    if ((cambioHora -= dt) <= 0) {
      cambioHora = 0.5;
      const falta = HORAS[f] - o.hora();
      if (Math.abs(falta) > 0.02) o.ponerHora(o.hora() + Math.sign(falta) * Math.min(Math.abs(falta), 0.025));
    }
    if ((guardado -= dt) <= 0) {
      guardado = 2;
      partida = { ...partida, pos: { x: o.pie.x, z: o.pie.z, rumbo: o.pie.rumbo } };
      anotar();
    }
  };

  pintarAgua();
  return {
    entrar, salir, actualizar, interactuar, verFoto, balanceo,
    get activa() { return activa; },
    /** La partida guardada estaba a medias y en marcha: se retoma al cargar. */
    pendiente: !!guardada?.activa && !guardada.fin,
    get sensibilidad() { return activa ? ajustes.sensibilidad : 1; },
    /** Para las comprobaciones. */
    cotas: () => atarjea.filter((_, i) => i % 8 === 0).map((q) => +o.pisado(q.x, q.z).toFixed(2)),
    estado: () => ({ fase: fase(partida), partida, frente, reja: { x: reja.x, z: reja.z }, humedad: enAtarjea(sHumedad), escucha: enAtarjea(total - 22), vecina: vecina.grupo.position, total }),
  };
}
