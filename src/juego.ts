/** El juego: menú de misiones, paseo libre y todo lo que las misiones comparten (subtítulos, ajustes, foto,
 *  guardado, flecha de guía). Cada misión, en `misiones/`. Personajes, diálogos e incidentes son ficticios. */
import * as THREE from "three";
import { agua } from "./misiones/agua.ts";
import { cabra } from "./misiones/cabra.ts";
import { encargo } from "./misiones/encargo.ts";
import { fotos } from "./misiones/fotos.ts";
import type { Accion, Contexto, Foto, Material, Mision, Partida, Persona, Punto } from "./misiones/tipos.ts";

export const MISIONES: Mision[] = [agua, fotos, cabra, encargo];

export interface Entorno {
  mundo: THREE.Scene; renderer: THREE.WebGLRenderer; mat: Material;
  pisado: (x: number, z: number) => number;
  ocupado: (x: number, z: number) => boolean;
  persona: (ropa: string, semilla: number) => Persona;
  pie: { x: number; z: number; rumbo: number; inclina: number };
  /** Pone la vista a pie (y deja el coche o el vuelo). */
  aPie: () => void;
  alVolante: () => void;
  /** Coloca ya la cámara en `pie`, sin suavizar. */
  saltar: () => void;
  hora: () => number; ponerHora: (h: number) => void;
  fecha: () => string; ponerFecha: (f: string) => void;
  tiempo: () => string; ponerTiempo: (t: string) => void;
  sonido: Contexto["sonido"] & { activar: () => void; estado: { silencio: boolean } };
  silenciar: () => void;
  torre: Punto;
  chorros: THREE.Object3D[];
  /** Prepara las capas que solo se detallan cerca (balcones, obra) alrededor de un punto. */
  acercar: (x: number, z: number) => void;
  /** Gente y vehículos: se esconden al hacer las fotos antiguas. */
  moviles: () => (THREE.Object3D | undefined)[];
}

const CLAVE = "vt-juego", CLAVE_AJUSTES = "vt-agua-ajustes";
/** La del agua se guarda donde siempre: ya hay partidas publicadas. */
const claveDe = (id: string) => (id === "agua" ? "vt-agua" : `${CLAVE}:${id}`);
const guardar = (clave: string, valor: string) => { try { localStorage.setItem(clave, valor); } catch { /* sin almacén: no se guarda */ } };
const traer = (clave: string) => { try { return localStorage.getItem(clave); } catch { return null; } };
/** Las completadas alguna vez: repetir una no le quita la marca. */
const completadas = (): string[] => { try { const v = JSON.parse(traer(`${CLAVE}:completadas`) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const completar = (id: string) => guardar(`${CLAVE}:completadas`, JSON.stringify([...new Set([...completadas(), id])]));

const CSS = `
body.mision:not(.al-volante) > *:not(canvas):not(#joystick):not(#correr):not(.mis):not(#cargando){display:none!important}
body.mision.al-volante > *:not(canvas):not(#joystick):not(.coche):not(#marcha):not(.mis):not(#cargando){display:none!important}
.mis{position:fixed;z-index:6;font-family:system-ui,sans-serif;color:#fdf8ee}
.mis[hidden],body.mision #minimapa{display:none!important}
body.mision.al-volante #minimapa{display:block!important;top:64px}
.mis button{font:inherit;cursor:pointer;border:0;border-radius:999px;padding:9px 16px;background:#fdf8ee;color:#2a2118}
#mis-objetivo{top:max(10px,env(safe-area-inset-top));left:10px;max-width:min(380px,calc(100vw - 130px));background:rgba(30,22,14,.72);padding:8px 12px;border-radius:12px;font-size:14px;line-height:1.35}
#mis-guia{top:62px;left:50%;transform:translateX(-50%);background:rgba(30,22,14,.6);padding:4px 12px;border-radius:999px;font-size:14px;display:flex;gap:8px;align-items:center}
#mis-guia b{display:inline-block;color:#ffd36b;font-size:18px}
#mis-botones{top:max(10px,env(safe-area-inset-top));right:10px;display:flex;gap:6px}
#mis-botones button{padding:8px 12px;background:rgba(30,22,14,.72);color:#fdf8ee}
#mis-accion{left:50%;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 150px);transform:translateX(-50%);white-space:nowrap}
#mis-accion button{font-size:16px;padding:12px 20px;box-shadow:0 3px 14px rgba(0,0,0,.35)}
#mis-subs{left:50%;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 214px);transform:translateX(-50%);width:min(620px,calc(100vw - 24px));text-align:center;font-size:17px;line-height:1.4;cursor:pointer}
#mis-subs span{background:rgba(20,14,8,.78);padding:4px 10px;border-radius:8px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
@media (pointer:fine){#mis-accion{bottom:40px}#mis-subs{bottom:104px}}
@media (max-width:600px){#mis-objetivo{top:calc(max(10px,env(safe-area-inset-top)) + 46px);max-width:calc(100vw - 130px)}#mis-guia{top:124px}#mis-accion{bottom:calc(max(14px,env(safe-area-inset-bottom)) + 226px)}#mis-subs{bottom:calc(max(14px,env(safe-area-inset-bottom)) + 290px);font-size:15px}}
#mis-panel{right:10px;top:62px;width:240px;background:rgba(30,22,14,.92);padding:12px;border-radius:14px;font-size:14px;display:flex;flex-direction:column;gap:10px}
#mis-panel label{display:flex;gap:8px;align-items:center;justify-content:space-between}
#mis-foto,#mis-menu,#mis-fin{inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(15,10,6,.74);padding:16px;overflow:auto;z-index:8}
#mis-foto img{max-width:min(720px,100%);max-height:62vh;border:12px solid #f3ecdc;border-bottom-width:34px;box-shadow:0 8px 30px rgba(0,0,0,.5);transform:rotate(-1deg)}
#mis-foto p,#mis-fin p{margin:0;text-align:center;max-width:560px}
#mis-foto div,#mis-fin div{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
#mis-menu{justify-content:safe center}
#mis-menu h2,#mis-fin h2{margin:0;font-size:22px}
#mis-menu .fichas{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));width:min(560px,100%)}
#mis-menu .fichas button{border-radius:14px;text-align:left;padding:14px;display:flex;flex-direction:column;gap:4px}
#mis-menu small{opacity:.75}
#mis-elegir{left:50%;bottom:calc(var(--pie-creditos,40px) + 14px);transform:translateX(-50%);display:flex;gap:8px;background:rgba(30,22,14,.82);padding:10px;border-radius:999px;white-space:nowrap}
`;

export function crearJuego(o: Entorno) {
  const estilo = document.createElement("style");
  estilo.textContent = CSS;
  document.head.append(estilo);
  const el = <K extends keyof HTMLElementTagNameMap>(tipo: K, id: string) => {
    const e = document.createElement(tipo);
    e.id = id;
    e.className = "mis";
    e.hidden = true;
    document.body.append(e);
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
  const poner = <K extends keyof HTMLElementTagNameMap>(tipo: K, texto: string, padre: HTMLElement) => {
    const e = document.createElement(tipo);
    e.textContent = texto;
    padre.append(e);
    return e;
  };
  const objetivo = el("div", "mis-objetivo"), guia = el("div", "mis-guia"), arriba = el("div", "mis-botones"), accion = el("div", "mis-accion");
  const subs = el("div", "mis-subs"), panel = el("div", "mis-panel"), marcoFoto = el("div", "mis-foto"), menu = el("div", "mis-menu");
  const final = el("div", "mis-fin"), elegir = el("div", "mis-elegir");
  subs.setAttribute("aria-live", "polite");
  const flecha = poner("b", "▲", guia), metros = poner("span", "", guia);
  const bAccion = boton("", accion, () => interactuar());
  const bFoto = boton("📷 Foto", arriba, () => verFoto());
  boton("☰ Misiones", arriba, () => abrirMenu());
  boton("⚙", arriba, () => { panel.hidden = !panel.hidden; }, "Ajustes");

  // --- Ajustes. ---
  let ajustes = { sensibilidad: 1, sinBalanceo: matchMedia("(prefers-reduced-motion: reduce)").matches, voz: true };
  try { ajustes = { ...ajustes, ...JSON.parse(traer(CLAVE_AJUSTES) ?? "{}") }; } catch { /* ajustes estropeados: los de fábrica */ }
  if (!(ajustes.sensibilidad >= 0.3 && ajustes.sensibilidad <= 2.5)) ajustes.sensibilidad = 1;
  const fila = (texto: string, atributos: Record<string, unknown>, cambiar: (i: HTMLInputElement) => void) => {
    const l = document.createElement("label"), i = Object.assign(document.createElement("input"), atributos);
    i.oninput = () => { cambiar(i); guardar(CLAVE_AJUSTES, JSON.stringify(ajustes)); };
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
    if (!actual) return;
    limpiar();
    actual.partida.reiniciar();
    colocar();
  });
  boton("✕ Paseo libre", panel, () => salir());

  // --- Subtítulos, con lectura opcional. ---
  let cola: string[] = [], hasta = 0, reloj = 0;
  const siguiente = () => {
    const t = cola.shift();
    subs.hidden = !t;
    if (!t) return;
    subs.replaceChildren();
    poner("span", t, subs);
    hasta = reloj + Math.max(3, t.length * 0.065);
    if (ajustes.voz && !o.sonido.estado.silencio && window.speechSynthesis && !t.startsWith("(")) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t.replace(/^[^:]{1,20}: /, ""));
      u.lang = "es-ES";
      speechSynthesis.speak(u);
    }
  };
  const decir = (...lineas: string[]) => { cola = lineas; siguiente(); };
  subs.onclick = siguiente;

  // --- Lo que las misiones piden al juego. ---
  const derecha = () => [Math.cos(o.pie.rumbo), -Math.sin(o.pie.rumbo)] as const;
  const oir = (q: Punto, radio: number, maximo: number): [number, number] => {
    const dx = q.x - o.pie.x, dz = q.z - o.pie.z, d = Math.hypot(dx, dz), [rx, rz] = derecha();
    return [maximo * Math.max(0, 1 - d / radio) ** 1.4, d > 0.5 ? (dx * rx + dz * rz) / d : 0];
  };
  const haciaDonde = (q: Punto) => {
    const [, lado] = oir(q, 1e4, 1), delante = (q.x - o.pie.x) * -Math.sin(o.pie.rumbo) + (q.z - o.pie.z) * -Math.cos(o.pie.rumbo);
    return lado > 0.45 ? "a tu derecha" : lado < -0.45 ? "a tu izquierda" : delante > 0 ? "delante de ti" : "a tu espalda";
  };
  /** Captura de la escena desde `desde` mirando a `hacia`, virada a sepia. Sin gente, coches ni la misión en marcha que sobre. */
  const fotografiar = (desde: Punto, hacia: Punto) => {
    const r = o.renderer, fuera = o.moviles().filter((g): g is THREE.Object3D => !!g && g.visible);
    for (const g of fuera) g.visible = false;
    const c = document.createElement("canvas");
    c.width = 720; c.height = 540;
    const lona = r.domElement, camara = new THREE.PerspectiveCamera(62, lona.width / lona.height, 0.2, 40000);
    camara.position.set(desde.x, o.pisado(desde.x, desde.z) + 1.7, desde.z);
    camara.lookAt(hacia.x, o.pisado(hacia.x, hacia.z) + 1.9, hacia.z);
    o.acercar(desde.x, desde.z);
    r.render(o.mundo, camara);
    o.acercar(o.pie.x, o.pie.z);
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
    for (const x of fuera) x.visible = true;
    return c.toDataURL("image/jpeg", 0.85);
  };

  // --- Foto. ---
  let album: Foto[] = [], hoja = 0;
  const imagen = document.createElement("img"), leyenda = document.createElement("p"), bajo = document.createElement("div");
  marcoFoto.append(imagen, leyenda, bajo);
  const pintarHoja = () => {
    imagen.src = album[hoja].url;
    imagen.alt = `Fotografía antigua. ${album[hoja].pie}`;
    leyenda.textContent = album[hoja].pie;
  };
  const bOtra = boton("Siguiente ▶", bajo, () => { hoja = (hoja + 1) % album.length; pintarHoja(); });
  const cerrarFoto = () => { marcoFoto.hidden = true; subs.style.visibility = ""; };
  boton("Cerrar", bajo, cerrarFoto);
  const verFoto = () => {
    if (!actual) return;
    if (!marcoFoto.hidden) return cerrarFoto();
    album = actual.partida.fotos?.() ?? [];
    if (!album.length) return;
    if (!(hoja < album.length)) hoja = 0;
    bOtra.hidden = album.length < 2;
    pintarHoja();
    marcoFoto.hidden = false;
    subs.style.visibility = "hidden";
  };

  // --- Misión en marcha. ---
  interface EnMarcha { mision: Mision; partida: Partida; grupo: THREE.Group }
  const creadas = new Map<string, EnMarcha>();
  let actual: EnMarcha | null = null;
  /** Hora, fecha y tiempo del paseo, apuntados una sola vez aunque se salte de misión en misión. */
  let antes: { hora: number; fecha: string; tiempo: string } | null = null;
  let guardado = 0, cambioHora = 0, estabaHecha = false, avisarFin = false;

  const crear = (m: Mision) => {
    let c = creadas.get(m.id);
    if (c) return c;
    const grupo = new THREE.Group();
    grupo.visible = false;
    o.mundo.add(grupo);
    const partida = m.crear({
      grupo, mat: o.mat, pisado: o.pisado, ocupado: o.ocupado, persona: o.persona, pie: o.pie, chorros: o.chorros, torre: o.torre,
      decir, callado: () => subs.hidden === true, oir, haciaDonde, fotografiar, sonido: o.sonido,
    });
    creadas.set(m.id, (c = { mision: m, partida, grupo }));
    return c;
  };
  const anotar = () => { if (actual) guardar(claveDe(actual.mision.id), actual.partida.guardar()); };
  const limpiar = () => { cola = []; subs.hidden = panel.hidden = marcoFoto.hidden = final.hidden = menu.hidden = true; subs.style.visibility = ""; album = []; hoja = 0; };
  /** Lleva al jugador a la salida de la misión (a pie o al volante) y ajusta el cielo. */
  const colocar = () => {
    const { mision, partida } = actual!, s = partida.salida();
    o.aPie();
    o.pie.x = s.x; o.pie.z = s.z; o.pie.rumbo = s.rumbo; o.pie.inclina = -0.05;
    o.saltar();
    if (mision.coche) o.alVolante();
    document.body.classList.toggle("al-volante", !!mision.coche);
    o.ponerHora(partida.hora());
    estabaHecha = partida.terminada();
    avisarFin = false;
    anotar();
  };
  const desmontar = () => {
    if (!actual) return;
    anotar();
    actual.partida.salir?.();
    actual.grupo.visible = false;
    actual = null;
    window.speechSynthesis?.cancel();
    limpiar();
  };
  const entrar = (id: string) => {
    const m = MISIONES.find((x) => x.id === id);
    if (!m) return;
    o.sonido.activar();
    elegir.hidden = true;
    desmontar();
    o.aPie(); // deja el coche o el vuelo antes de montar nada
    antes ??= { hora: o.hora(), fecha: o.fecha(), tiempo: o.tiempo() };
    actual = crear(m);
    actual.grupo.visible = true;
    document.body.classList.add("mision");
    objetivo.hidden = arriba.hidden = false;
    o.ponerFecha(m.fecha);
    o.ponerTiempo("despejado");
    actual.partida.empezar(traer(claveDe(id)));
    if (actual.partida.terminada()) { completar(id); actual.partida.reiniciar(); } // otra vez desde el principio
    guardar(CLAVE, JSON.stringify({ actual: id }));
    colocar();
  };
  const salir = () => {
    limpiar();
    if (!actual) return;
    desmontar();
    guardar(CLAVE, JSON.stringify({ actual: null }));
    o.aPie();
    o.saltar();
    for (const e of [objetivo, guia, arriba, accion] as HTMLElement[]) e.hidden = true;
    document.body.classList.remove("mision", "al-volante");
    if (antes) { o.ponerFecha(antes.fecha); o.ponerHora(antes.hora); o.ponerTiempo(antes.tiempo); }
    antes = null;
  };

  // --- Menú, fin de misión y la pregunta al entrar. ---
  const MARCA = { nueva: "Nueva", "a medias": "A medias", hecha: "✓ Completada" };
  function abrirMenu() {
    anotar();
    elegir.hidden = final.hidden = panel.hidden = true;
    menu.replaceChildren();
    poner("h2", "Misiones", menu);
    const fichas = poner("div", "", menu);
    fichas.className = "fichas";
    for (const m of MISIONES) {
      const b = boton("", fichas, () => { menu.hidden = true; if (actual?.mision.id !== m.id) entrar(m.id); });
      poner("strong", m.titulo, b);
      poner("span", m.resumen, b);
      const estado = m.estado(traer(claveDe(m.id))), vez = completadas().includes(m.id) || estado === "hecha";
      const marca = estado === "a medias" ? (vez ? "✓ Completada · otra vez a medias" : MARCA[estado]) : vez ? "✓ Completada · jugar otra vez" : MARCA[estado];
      poner("small", `${actual?.mision.id === m.id ? "Jugando ahora · " : ""}${marca}`, b);
    }
    const pie = poner("div", "", menu);
    boton("🚶 Paseo libre", pie, () => { menu.hidden = true; salir(); });
    if (actual) boton("Volver a la misión", pie, () => (menu.hidden = true));
    pie.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
    menu.hidden = false;
  }
  const mostrarFin = () => {
    final.replaceChildren();
    poner("h2", "Misión completada", final);
    poner("p", `${actual!.mision.titulo}. ${actual!.partida.objetivo()}.`, final);
    const pie = poner("div", "", final);
    boton("Otra misión", pie, () => { final.hidden = true; abrirMenu(); });
    boton("Seguir paseando", pie, () => salir());
    final.hidden = false;
  };
  boton("🎮 Misiones", elegir, () => abrirMenu());
  boton("🚶 Paseo libre", elegir, () => (elegir.hidden = true));
  /** Al entrar por la portada: ofrece las dos formas de jugar, sin tapar el pueblo. */
  const ofrecer = () => { if (!actual) elegir.hidden = false; };
  // Si se toca cualquier otra cosa (andar, volar, conducir…), la elección se quita de en medio.
  addEventListener("pointerdown", (e) => { if (!elegir.contains(e.target as Node)) elegir.hidden = true; }, { capture: true });
  addEventListener("keydown", () => (elegir.hidden = true));

  // --- Interacción. ---
  const aMano = (): Accion | null => (actual && marcoFoto.hidden && menu.hidden && final.hidden ? actual.partida.aMano() : null);
  let ultima = 0;
  const interactuar = () => {
    if (performance.now() - ultima < 350) return;
    const a = aMano();
    if (!a) return;
    ultima = performance.now();
    a.hacer();
    anotar();
  };
  addEventListener("keydown", (e) => {
    if (e.code === "Escape") { cerrarFoto(); panel.hidden = menu.hidden = true; return; }
    if (!actual || e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.code === "KeyF") interactuar();
    if (e.code === "KeyG") verFoto();
  });

  let fasePaso = 0, amplitud = 0;
  /** Cuánto sube la vista al andar (0 fuera de las misiones o si se pide reducirlo). */
  const balanceo = (andado: number) => {
    if (!actual || ajustes.sinBalanceo) return 0;
    fasePaso += (Math.min(andado, 0.5) / 0.75) * Math.PI;
    amplitud += ((andado > 0.004 ? 0.03 : 0) - amplitud) * 0.12;
    return Math.abs(Math.sin(fasePaso)) * amplitud;
  };

  const actualizar = (dt: number) => {
    if (!actual) return;
    reloj += dt;
    if (!subs.hidden && reloj > hasta) siguiente();
    const { partida } = actual;
    partida.actualizar(menu.hidden && final.hidden ? dt : 0);
    if (!actual) return;
    objetivo.textContent = partida.objetivo();
    bFoto.hidden = !partida.hayFotos?.();
    const a = aMano();
    accion.hidden = !a;
    if (a) {
      const texto = matchMedia("(pointer:fine)").matches ? `F · ${a.texto}` : a.texto;
      if (bAccion.textContent !== texto) bAccion.textContent = texto;
    }
    const q = partida.guia();
    guia.hidden = !q;
    if (q) {
      const g = Math.atan2(-(q.x - o.pie.x), -(q.z - o.pie.z)) - o.pie.rumbo;
      flecha.style.transform = `rotate(${-g}rad)`;
      metros.textContent = `${Math.round(Math.hypot(q.x - o.pie.x, q.z - o.pie.z))} m`;
    }
    const hecha = partida.terminada();
    if (hecha && !estabaHecha) { avisarFin = true; completar(actual.mision.id); anotar(); }
    estabaHecha = hecha;
    if (avisarFin && subs.hidden) { avisarFin = false; mostrarFin(); }
    // La luz avanza poco a poco con la historia.
    if ((cambioHora -= dt) <= 0) {
      cambioHora = 0.5;
      const falta = partida.hora() - o.hora();
      if (Math.abs(falta) > 0.02) o.ponerHora(o.hora() + Math.sign(falta) * Math.min(Math.abs(falta), 0.025));
    }
    if ((guardado -= dt) <= 0) { guardado = 2; anotar(); }
  };
  /** Misión que quedó en marcha, para retomarla al volver a la portada. */
  const pendiente = () => {
    const texto = traer(CLAVE);
    let id: string | null = null;
    try { id = texto ? JSON.parse(texto).actual : traer("vt-agua") && JSON.parse(traer("vt-agua")!).activa ? "agua" : null; } catch { /* guardado estropeado */ }
    const m = MISIONES.find((x) => x.id === id);
    return m && m.estado(traer(claveDe(m.id))) !== "hecha" ? m.id : null;
  };

  return {
    entrar, salir, abrirMenu, ofrecer, pendiente, actualizar, interactuar, verFoto, balanceo,
    get activa() { return !!actual; },
    get sensibilidad() { return actual ? ajustes.sensibilidad : 1; },
    /** Para las comprobaciones. */
    estado: () => (actual ? { id: actual.mision.id, ...JSON.parse(actual.partida.guardar()), objetivo: actual.partida.objetivo(), hecha: actual.partida.terminada() } : null),
  };
}
