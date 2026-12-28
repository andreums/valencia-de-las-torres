/** Modo VR (WebXR) para Meta Quest: grupo de jugador, mandos, teletransporte, giro por pasos, marcha continua y medidas.
 *  La vista de escritorio no se toca: en VR se dibuja con `camara` (dentro de `jugador`) y el resto de sistemas reciben
 *  `ojo`, una cámara en coordenadas del mundo que sigue a la cabeza. `?vr=sim` usa la misma lógica sin visor. */
import * as THREE from "three";
import { VRButton } from "three/examples/jsm/webxr/VRButton.js";
import { XRControllerModelFactory } from "three/examples/jsm/webxr/XRControllerModelFactory.js";
import { XRHandModelFactory } from "three/examples/jsm/webxr/XRHandModelFactory.js";
import { formaMano, ANGULOS, ajustarNivel, apuntar, cabezaEn, grupoPara, pasoGiro, gestos, crearSalto, validarDestino, type EstadoCoche, type Motivo, type Terreno } from "./vr-logica.ts";

const PASO_ATRAS = 0.8; // m

export interface Mando { mano: string; origen: THREE.Vector3; direccion: THREE.Vector3; ejes: readonly number[]; botones: boolean[]; medio?: boolean; menu?: boolean; agarra?: boolean; palma?: boolean }
export interface Accion { texto: string; hacer?: () => void; ir?: { x: number; z: number; mirando: [number, number] } }
interface Opciones {
  renderer: THREE.WebGLRenderer; mundo: THREE.Scene; terreno: Terreno; simular: boolean; medir: boolean;
  inicio: { x: number; z: number; mirando: [number, number] };
  calle: (x: number, z: number) => string;
  andar: (desde: { x: number; z: number }, dx: number, dz: number) => { x: number; z: number };
  alEntrar: () => void; alSalir: (resumen: string) => void;
  acciones: Accion[];
  /** El coche del visitante, cuando lo conduce. */
  coche?: {
    readonly activo: boolean; estado: EstadoCoche; ojo: () => THREE.Vector3;
    conducir: (gas: number, volante: number, dt: number, freno?: number) => boolean;
    cambiarMarcha: () => void; readonly atras: boolean;
  };
  /** Objetos que se pueden coger (las alpacas). */
  cosas?: {
    elegir: (origen: THREE.Vector3, direccion: THREE.Vector3) => number | null;
    llevar: (i: number, origen: THREE.Vector3, direccion: THREE.Vector3, dt: number) => void;
    soltar: (i: number) => void;
  };
}
const NIVELES = [{ foveacion: 0.3, alcance: 100 }, { foveacion: 0.7, alcance: 80 }, { foveacion: 1, alcance: 60 }];
const guardado = (k: string, def: number) => Number(localStorage.getItem(k) ?? def);

export function crearVR(o: Opciones) {
  const { renderer, mundo, terreno } = o;
  const jugador = new THREE.Group(), camara = new THREE.PerspectiveCamera(75, 1, 0.1, 9000);
  const ojo = new THREE.PerspectiveCamera(75, 1, 0.1, 9000);
  jugador.add(camara);
  mundo.add(jugador);
  renderer.xr.enabled = true;

  let activo = false, colocar = false, nivel = 0, continua = false;
  let angulo = guardado("vr-giro", ANGULOS[0]);
  if (!ANGULOS.includes(angulo)) angulo = ANGULOS[0];
  const giro = { suelto: true }, pulsados = new Set<string>(), salto = crearSalto();
  let apuntando: { mano: string; destino: ReturnType<typeof apuntar> } | null = null;

  // --- Rayo, marca de destino y placa ---
  // Búfer fijo (el arco tiene como mucho 122 puntos): setFromPoints no lo agranda después de la primera vez.
  const trazo = new THREE.BufferAttribute(new Float32Array(128 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const arco = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", trazo), new THREE.LineBasicMaterial({ color: "#2dd4bf" }));
  const marca = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#2dd4bf", depthTest: false }));
  arco.frustumCulled = false;
  const lienzo = document.createElement("canvas");
  lienzo.width = 512; lienzo.height = 128;
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  const placa = new THREE.Sprite(new THREE.SpriteMaterial({ map: textura, depthTest: false, transparent: true }));
  let escrito = "";
  const escribir = (texto: string, aviso = "") => {
    if (escrito === texto + aviso) return;
    escrito = texto + aviso;
    const g = lienzo.getContext("2d")!;
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = "rgba(30,41,59,.88)"; g.beginPath(); g.roundRect(4, 4, 504, 120, 18); g.fill();
    g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "600 34px system-ui";
    g.fillText(texto, 256, aviso ? 56 : 76, 480);
    if (aviso) { g.fillStyle = "#fbbf24"; g.font = "28px system-ui"; g.fillText(aviso, 256, 98, 480); }
    textura.needsUpdate = true;
  };
  let mensaje = 0; // segundos que la placa sigue delante mostrando un aviso
  for (const x of [arco, marca, placa]) { x.visible = false; x.raycast = () => {}; x.renderOrder = 10; mundo.add(x); }

  // --- Menú de acciones: un panel flotante con botones en tres columnas; «Cerrar» va siempre el último. ---
  const botones: Accion[] = [...o.acciones, { texto: "Saltar", hacer: () => salto.saltar() }, { texto: "Cerrar" }], filas = Math.ceil(botones.length / 3);
  const hoja = document.createElement("canvas");
  hoja.width = 768; hoja.height = filas * 128;
  const dibujo = new THREE.CanvasTexture(hoja);
  dibujo.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.9, (0.9 * hoja.height) / hoja.width), new THREE.MeshBasicMaterial({ map: dibujo, transparent: true, depthTest: false, toneMapped: false }));
  panel.visible = false; panel.renderOrder = 11; panel.raycast = THREE.Mesh.prototype.raycast;
  mundo.add(panel);
  let marcado = -2;
  const pintar = (sobre: number) => {
    if (sobre === marcado) return;
    marcado = sobre;
    const g = hoja.getContext("2d")!;
    g.clearRect(0, 0, hoja.width, hoja.height);
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = "600 36px system-ui";
    botones.forEach((b, i) => {
      const x = (i % 3) * 256, y = Math.floor(i / 3) * 128;
      g.fillStyle = i === sobre ? "#2dd4bf" : "rgba(30,41,59,.92)";
      g.beginPath(); g.roundRect(x + 6, y + 6, 244, 116, 18); g.fill();
      g.fillStyle = i === sobre ? "#0f172a" : "#fff";
      g.fillText(b.texto, x + 128, y + 66, 228);
    });
    dibujo.needsUpdate = true;
  };
  const abrirMenu = (si: boolean) => {
    panel.visible = si;
    if (!si) return;
    const d = ojo.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    panel.position.copy(ojo.position).addScaledVector(d, 1.3);
    panel.position.y -= 0.2;
    panel.lookAt(ojo.position);
    panel.updateMatrixWorld(true);
    marcado = -2; pintar(-1);
  };
  const rayo = new THREE.Raycaster(), bloqueado = new Set<string>(); // gatillo usado en el menú: hasta soltarlo no apunta

  // --- Mandos físicos y manos ---
  // Modelos articulados de mano y del mando, servidos con la app (public/modelos/xr).
  const manos3d = new XRHandModelFactory(null, (modelo) => modelo.traverse((x) => {
    if (x instanceof THREE.Mesh) x.material = new THREE.MeshStandardMaterial({ color: "#d9a07e", roughness: 0.65 });
  })).setPath("modelos/xr/generic-hand/");
  const mandos3d = new XRControllerModelFactory().setPath("modelos/xr");
  const mandos = [0, 1].map((i) => {
    const c = renderer.xr.getController(i), mano = renderer.xr.getHand(i);
    let fuente: XRInputSource | null = null, gesto = { pinza: false, medio: false, menu: false };
    const agarre = renderer.xr.getControllerGrip(i);
    agarre.add(mandos3d.createControllerModel(agarre));
    mano.add(manos3d.createHandModel(mano, "mesh"));
    let forma = { punyo: false, palma: false }, abierta = 0;
    c.addEventListener("connected", (e) => {
      fuente = e.data;
      gesto = { pinza: false, medio: false, menu: false };
      if (fuente.hand) { avisar("Pellizco: ir · Puño: coger · Palma a la cara: menú"); mensaje = 6; }
    });
    c.addEventListener("disconnected", () => (fuente = null));
    jugador.add(c, mano, agarre);
    const leerMano = () => {
      const junta = (n: string) => mano.joints[n as XRHandJoint];
      const [p, ind, med, anu, men, muneca, bi, bm] = ["thumb-tip", "index-finger-tip", "middle-finger-tip", "ring-finger-tip", "pinky-finger-tip",
        "wrist", "index-finger-phalanx-proximal", "pinky-finger-phalanx-proximal"].map(junta);
      forma = [ind, med, anu, men, muneca, bi, bm].every((j) => j?.visible)
        ? formaMano(muneca!.position.toArray(), [ind, med, anu, men].map((j) => j!.position.toArray()), bi!.position.toArray(), bm!.position.toArray(), camara.position.toArray(), fuente?.handedness === "left", forma.punyo)
        : { punyo: false, palma: false };
      gesto = !forma.punyo && p?.visible && ind?.visible && med?.visible ? gestos(p.position.toArray(), ind.position.toArray(), med.position.toArray(), gesto, anu?.visible ? anu.position.toArray() : undefined) : { pinza: false, medio: false, menu: false };
      return gesto;
    };
    const vibrar = (fuerza: number, ms: number) => { (fuente?.gamepad as any)?.hapticActuators?.[0]?.pulse(fuerza, ms)?.catch?.(() => {}); };
    return { c, vibrar, mano: () => fuente?.handedness, palmaSostenida: (dt: number) => {
      abierta = fuente?.hand && forma.palma ? abierta + dt : 0;
      return abierta >= 0.7 && abierta - dt < 0.7; // una sola vez cada vez que se enseña la palma
    }, leer: (): Mando | null => {
      if (!fuente) return null;
      const g = fuente.hand ? leerMano() : null;
      return {
        mano: fuente.handedness, origen: c.getWorldPosition(new THREE.Vector3()),
        direccion: new THREE.Vector3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())),
        ejes: g ? [] : fuente.gamepad?.axes ?? [], botones: g ? [g.pinza] : fuente.gamepad?.buttons.map((b) => b.pressed) ?? [], medio: g?.medio, menu: g?.menu,
        agarra: g ? forma.punyo : !!fuente.gamepad?.buttons[1]?.pressed, palma: g ? forma.palma : false,
      };
    } };
  });
  /** En `?vr=sim` las pruebas escriben aquí lo que harían los mandos. */
  const simulados: Mando[] = [];
  const cogidas = new Map<string, number>(); // qué lleva cada mano
  const vibrar = (mano: string, fuerza = 0.6, ms = 40) => mandos.find((m) => m.mano() === mano)?.vibrar(fuerza, ms);
  const soltarTodo = () => { for (const i of cogidas.values()) o.cosas?.soltar(i); cogidas.clear(); };

  const cabeza = () => cabezaEn(jugador.position, jugador.rotation.y, camara.position);
  const ponerCabeza = (x: number, z: number) => {
    const g = grupoPara({ x, z }, jugador.rotation.y, camara.position);
    jugador.position.set(g.x, terreno.apoyo(x, z) + salto.alto, g.z);
  };
  /** Lleva la cabeza a un punto y la deja mirando hacia otro. */
  const situar = ({ x, z, mirando }: { x: number; z: number; mirando: [number, number] }) => {
    jugador.updateMatrixWorld(true);
    const d = camara.getWorldDirection(new THREE.Vector3());
    jugador.rotation.y += Math.atan2(-(mirando[0] - x), -(mirando[1] - z)) - Math.atan2(-d.x, -d.z);
    ponerCabeza(x, z);
  };
  const teletransportar = () => {
    if (!apuntando || apuntando.destino.motivo) return false;
    ponerCabeza(apuntando.destino.x, apuntando.destino.z);
    return true;
  };
  const girar = (sentido: number) => { // sobre la cabeza, no sobre el centro del grupo
    const c = cabeza();
    jugador.rotation.y -= (sentido * angulo * Math.PI) / 180;
    ponerCabeza(c.x, c.z);
  };
  const avisar = (t: string) => { escribir(t); mensaje = 2; };
  const fijarAngulo = (a: number) => { angulo = a; localStorage.setItem("vr-giro", String(a)); };
  const fijarContinua = (v: boolean) => (continua = v);

  // --- Medidas y ajuste ---
  let tiempos: number[] = [], llamadas = 0, triangulos = 0, anterior = 0, desde = 0;
  const medidas: string[] = [];
  const medirFotograma = (ahora: number) => {
    if (anterior) tiempos.push(ahora - anterior);
    anterior = ahora;
    llamadas = Math.max(llamadas, renderer.info.render.calls); // del fotograma anterior
    triangulos = Math.max(triangulos, renderer.info.render.triangles);
    if (ahora - desde < 3000) return;
    const r = ajustarNivel(nivel, tiempos);
    if (r.mediana) {
      const linea = `${r.mediana.toFixed(1)} ms (p95 ${r.p95.toFixed(1)}) · ${llamadas} llamadas · ${(triangulos / 1000).toFixed(0)} k triángulos · nivel ${nivel}`;
      medidas.push(linea);
      if (o.medir) console.log(`[vr] ${linea}`);
      if (!o.simular) nivel = r.nivel; // en simulación manda la pantalla del ordenador, no el visor
      renderer.xr.setFoveation(NIVELES[nivel].foveacion);
      try { localStorage.setItem("vr-medidas", JSON.stringify(medidas.slice(-100))); } catch { /* sin almacenamiento */ }
    }
    tiempos = []; llamadas = triangulos = 0; desde = ahora;
  };

  const entrar = () => {
    activo = colocar = true;
    salto.cortar();
    jugador.rotation.set(0, 0, 0);
    anterior = 0; desde = performance.now(); tiempos = []; apuntando = null;
    if (o.simular) { camara.position.set(0, 1.65, 0); camara.rotation.set(0, 0, 0); camara.aspect = innerWidth / innerHeight; camara.updateProjectionMatrix(); }
    o.alEntrar();
  };
  const salir = () => {
    activo = false;
    soltarTodo();
    for (const x of [arco, marca, placa, panel]) x.visible = false;
    // La resolución solo se puede cambiar fuera de la sesión: vale para la siguiente, sin recargar.
    if (!o.simular) setTimeout(() => renderer.xr.setFramebufferScaleFactor([1, 0.9, 0.8][nivel]));
    o.alSalir(medidas.at(-1) ?? "");
  };

  // --- Al volante: el visitante va sentado y gira con el coche; puede mirar alrededor libremente. ---
  let sentado: { cabeza: THREE.Vector3; rumbo: number } | null = null;
  const conducir = (lista: Mando[], dt: number) => {
    const coche = o.coche!;
    if (!sentado) { // al subir: la cabeza, donde esté ahora, pasa a ser la del asiento, mirando al frente
      soltarTodo();
      const d = camara.getWorldDirection(new THREE.Vector3());
      jugador.rotation.y += coche.estado.rumbo - Math.atan2(-d.x, -d.z);
      sentado = { cabeza: camara.position.clone(), rumbo: coche.estado.rumbo };
      avisar("Gatillo dcho. acelera · izdo. frena · A: marcha atrás");
      mensaje = 6;
    }
    let gas = 0, volante = 0, freno = 0;
    for (const m of lista) {
      // Cambiar de marcha: botón A / X, o pulgar y corazón con las manos.
      const k = `${m.mano}r`, pide = !!(m.botones[4] || m.medio);
      if (pide && !pulsados.has(k) && !panel.visible) { coche.cambiarMarcha(); avisar(coche.atras ? "Marcha atrás" : "Marcha adelante"); vibrar(m.mano); }
      if (pide) pulsados.add(k); else pulsados.delete(k);
      const x = m.ejes[2] ?? 0;
      if (Math.abs(x) > 0.12) volante = x;
      if (m.botones[0] && !panel.visible && !bloqueado.has(m.mano)) { if (m.mano === "right") gas = 1; else freno = 1; }
    }
    const dos = lista.filter((m) => m.agarra);
    if (dos.length === 2) { // como un volante de verdad: la mano derecha baja y el coche va a la derecha
      const [d, i] = dos[0].mano === "right" ? dos : [dos[1], dos[0]];
      volante = THREE.MathUtils.clamp(Math.atan2(i.origen.y - d.origen.y, Math.hypot(d.origen.x - i.origen.x, d.origen.z - i.origen.z)) / 0.9, -1, 1);
      // Con las manos no quedan dedos para acelerar: sujetar el volante avanza despacio.
      if (!gas && !freno && d.palma !== undefined) gas = Math.abs(coche.estado.v) < (coche.atras ? 2 : 6) ? 0.5 : 0;
    }
    if (panel.visible) freno = 1; // con el menú abierto, el coche se para
    const desde = jugador.position.clone();
    if (coche.conducir(coche.atras ? -gas : gas, volante, dt, freno)) for (const m of lista) vibrar(m.mano, 1, 90);
    jugador.rotation.y += coche.estado.rumbo - sentado.rumbo;
    sentado.rumbo = coche.estado.rumbo;
    const ojos = coche.ojo(), g = grupoPara({ x: ojos.x, z: ojos.z }, jugador.rotation.y, sentado.cabeza);
    jugador.position.set(g.x, ojos.y - sentado.cabeza.y, g.z);
    if (panel.visible) { panel.position.add(desde.subVectors(jugador.position, desde)); panel.updateMatrixWorld(true); }
    jugador.updateMatrixWorld(true);
  };

  const actualizar = (dt: number, ahora: number) => {
    if (renderer.xr.isPresenting) renderer.xr.updateCamera(camara); // la pose de la cabeza de este fotograma
    medirFotograma(ahora);
    if (colocar && (o.simular || camara.position.lengthSq() > 0)) { // primera pose: sobre la plaza, mirando al ayuntamiento
      colocar = false;
      situar(o.inicio);
    }
    jugador.updateMatrixWorld(true);
    const lista = o.simular ? simulados : mandos.map((m) => m.leer()).filter((m): m is Mando => !!m);
    let quiere: { mano: string; m: Mando } | null = null;
    let sobre = -1, punta: [THREE.Vector3, THREE.Vector3] | null = null;
    const alVolante = !!o.coche?.activo;
    if (!alVolante) sentado = null;
    for (const m of lista) {
      const ex = m.ejes[2] ?? 0, ey = m.ejes[3] ?? 0;
      const pulso = (b: number) => { // flanco de subida
        const k = `${m.mano}${b}`, ya = pulsados.has(k);
        if (m.botones[b]) pulsados.add(k); else pulsados.delete(k);
        return m.botones[b] && !ya;
      };
      const derecha = m.mano === "right";
      { // Coger: botón lateral del mando o puño cerrado. Mientras tanto, esa mano no apunta ni teletransporta.
        const k = `${m.mano}a`, ya = pulsados.has(k);
        if (m.agarra) pulsados.add(k); else pulsados.delete(k);
        if (m.agarra && !ya && !panel.visible && !alVolante) {
          const i = o.cosas?.elegir(m.origen, m.direccion) ?? null;
          if (i !== null) { cogidas.set(m.mano, i); vibrar(m.mano, 0.8, 60); }
        }
        const i = cogidas.get(m.mano);
        if (i !== undefined) {
          if (m.agarra) o.cosas!.llevar(i, m.origen, m.direccion, dt);
          else { o.cosas!.soltar(i); cogidas.delete(m.mano); vibrar(m.mano, 0.4, 30); }
        }
        if (m.agarra) { bloqueado.add(m.mano); if (apuntando?.mano === m.mano) apuntando = null; }
      }
      { // Saltar: pulsar el joystick derecho.
        const k = `${m.mano}s`, ya = pulsados.has(k);
        if (derecha && m.botones[3]) pulsados.add(k); else pulsados.delete(k);
        if (derecha && m.botones[3] && !ya && !alVolante) salto.saltar();
      }
      { // Menú: botón B / Y, o pulgar y anular.
        const k = `${m.mano}n`, ya = pulsados.has(k), ahoraMenu = !!(m.menu || m.botones[5]);
        if (ahoraMenu) pulsados.add(k); else pulsados.delete(k);
        if (ahoraMenu && !ya) abrirMenu(!panel.visible);
      }
      const gatillo = pulso(0);
      if (!m.botones[0] && !m.agarra) bloqueado.delete(m.mano);
      if (panel.visible) {
        rayo.set(m.origen, m.direccion);
        const golpe = rayo.intersectObject(panel)[0];
        if (golpe?.uv) {
          const i = Math.floor((1 - golpe.uv.y) * filas) * 3 + Math.min(2, Math.floor(golpe.uv.x * 3));
          if (i < botones.length) {
            sobre = i; punta = [m.origen, golpe.point];
            if (gatillo) {
              bloqueado.add(m.mano);
              const b = botones[i];
              abrirMenu(false);
              if (b.ir) situar(b.ir);
              b.hacer?.();
              if (b.ir || b.hacer) avisar(b.texto);
            }
          }
        }
        if (m.botones[0]) bloqueado.add(m.mano);
      }
      { // Gesto de girar con la mano: un paso por cada vez que se juntan pulgar y corazón.
        const k = `${m.mano}m`, ya = pulsados.has(k);
        if (m.medio) pulsados.add(k); else pulsados.delete(k);
        if (m.medio && !ya && !alVolante) girar(derecha ? 1 : -1);
      }
      if (alVolante) continue; // los joysticks y gatillos son del coche
      if (derecha) { const s = pasoGiro(giro, ex); if (s) girar(s); }
      if (pulso(4)) {
        if (derecha) { fijarAngulo(ANGULOS[(ANGULOS.indexOf(angulo) + 1) % ANGULOS.length]); avisar(`Giro de ${angulo}°`); }
        else { fijarContinua(!continua); avisar(continua ? "Marcha continua (joystick izquierdo)" : "Solo teletransporte"); }
      }
      if (!derecha && continua && Math.hypot(ex, ey) > 0.15) {
        const d = camara.getWorldDirection(new THREE.Vector3()), L = Math.hypot(d.x, d.z) || 1, v = 1.6 * dt;
        const c = cabeza(), n = o.andar(c, ((d.x / L) * -ey - (d.z / L) * ex) * v, ((d.z / L) * -ey + (d.x / L) * ex) * v);
        if (Math.hypot(n.x - c.x, n.z - c.z) < 0.4 * v * Math.hypot(ex, ey)) vibrar(m.mano, 0.3, 20); // topa con algo
        ponerCabeza(n.x, n.z);
      }
      { // Paso atrás: tirar del joystick. Con marcha continua, el izquierdo ya retrocede solo.
        const k = `${m.mano}r`;
        if (ey < 0.3) pulsados.delete(k);
        else if (ey > 0.7 && Math.abs(ex) < 0.5 && (derecha || !continua) && !panel.visible && !pulsados.has(k)) {
          pulsados.add(k);
          const d = camara.getWorldDirection(new THREE.Vector3()), L = Math.hypot(d.x, d.z) || 1, c = cabeza();
          const n = o.andar(c, (-d.x / L) * PASO_ATRAS, (-d.z / L) * PASO_ATRAS);
          if (Math.hypot(n.x - c.x, n.z - c.z) < 0.4 * PASO_ATRAS) vibrar(m.mano, 0.3, 20); // topa con algo
          ponerCabeza(n.x, n.z);
        }
      }
      // Apuntar: gatillo, o joystick derecho hacia delante. Al soltar, salta.
      if (!panel.visible && !bloqueado.has(m.mano) && (m.botones[0] || (derecha && ey < -0.7 && Math.abs(ex) < 0.5)) && (!quiere || apuntando?.mano === m.mano)) quiere = { mano: m.mano, m };
    }
    if (quiere) {
      apuntando = { mano: quiere.mano, destino: apuntar(terreno, quiere.m.origen.toArray(), quiere.m.direccion.toArray()) };
    } else if (apuntando) { // si el mando que apuntaba desaparece, no se salta
      if (lista.some((m) => m.mano === apuntando!.mano) && teletransportar()) vibrar(apuntando.mano);
      apuntando = null;
    }

    // Enseñar la palma abre el menú.
    for (const m of mandos) if (m.palmaSostenida(dt) && !panel.visible) abrirMenu(true);

    if (o.coche?.activo) { apuntando = null; conducir(lista, dt); }

    // El suelo bajo la cabeza, también al andar por la habitación; suavizado para los bordillos.
    const c = cabeza(), y = terreno.apoyo(c.x, c.z);
    const base = jugador.position.y - salto.alto, suave = Math.abs(y - base) > 0.6 ? y : base + (y - base) * Math.min(1, dt * 12);
    if (!o.coche?.activo) jugador.position.y = suave + salto.avanzar(dt);
    jugador.updateMatrixWorld(true);
    camara.getWorldPosition(ojo.position);
    camara.getWorldQuaternion(ojo.quaternion);
    ojo.updateMatrixWorld(true);

    arco.visible = marca.visible = !!apuntando;
    mensaje = Math.max(0, mensaje - dt);
    if (apuntando) {
      const { puntos, x, z, motivo } = apuntando.destino, color = motivo ? "#ef4444" : "#2dd4bf";
      puntos.forEach((p, i) => trazo.setXYZ(i, ...p));
      trazo.needsUpdate = true;
      arco.geometry.setDrawRange(0, puntos.length);
      (arco.material as THREE.LineBasicMaterial).color.set(color);
      (marca.material as THREE.MeshBasicMaterial).color.set(color);
      const alto = puntos[puntos.length - 1][1];
      marca.position.set(x, alto + 0.03, z);
      escribir(o.calle(x, z) || "Sin nombre de calle", motivo);
      placa.position.set(x, alto + 1.1, z);
    } else if (mensaje > 0) {
      const d = ojo.getWorldDirection(new THREE.Vector3());
      placa.position.copy(ojo.position).addScaledVector(d, 1.6);
      placa.position.y -= 0.35;
    }
    if (panel.visible) {
      pintar(sobre);
      if (punta) { // rayo recto hasta el botón señalado
        punta.forEach((v, i) => trazo.setXYZ(i, v.x, v.y, v.z));
        trazo.needsUpdate = true;
        arco.geometry.setDrawRange(0, 2);
        (arco.material as THREE.LineBasicMaterial).color.set("#2dd4bf");
        arco.visible = true;
      }
    }
    placa.visible = !!apuntando || mensaje > 0;
    const dist = placa.position.distanceTo(ojo.position), h = Math.min(0.9, Math.max(0.14, dist * 0.09));
    placa.scale.set(h * 4, h, 1);
  };

  // --- Botón de entrada: solo si el navegador admite immersive-vr ---
  renderer.xr.addEventListener("sessionstart", () => {
    renderer.xr.setFoveation(NIVELES[nivel].foveacion);
    const s = renderer.xr.getSession();
    if (s?.supportedFrameRates?.includes(72)) s.updateTargetFrameRate(72).catch(() => {});
    entrar();
  });
  renderer.xr.addEventListener("sessionend", salir);
  const disponible = o.simular ? Promise.resolve(true) : (navigator.xr?.isSessionSupported("immersive-vr").catch(() => false) ?? Promise.resolve(false));
  disponible.then((si) => {
    if (!si) return;
    let boton: HTMLElement;
    if (o.simular) {
      boton = document.createElement("button");
      boton.textContent = "Simular VR";
      boton.onclick = () => (activo ? salir() : entrar());
    } else {
      boton = VRButton.createButton(renderer, { optionalFeatures: ["hand-tracking"] });
      // VRButton escribe en inglés: se traduce cada vez que cambia.
      const traducir = () => {
        const t = boton.textContent === "ENTER VR" ? "Entrar en VR" : boton.textContent === "EXIT VR" ? "Salir de VR" : null;
        if (t) boton.textContent = t;
      };
      new MutationObserver(traducir).observe(boton, { childList: true, characterData: true, subtree: true });
      traducir();
    }
    boton.id = "vr";
    document.body.appendChild(boton);
    document.body.classList.add("con-vr");
  });

  return {
    situar, camara, ojo, jugador, actualizar, entrar, salir, teletransportar, girar, cabeza, simulados, medidas, panel,
    fijarAngulo, fijarContinua,
    validar: (x: number, z: number): Motivo => validarDestino(terreno, x, z),
    get activo() { return activo; }, get angulo() { return angulo; }, get continua() { return continua; }, get apuntando() { return apuntando; }, get nivel() { return nivel; },
    get alcance() { return NIVELES[nivel].alcance; },
  };
}
