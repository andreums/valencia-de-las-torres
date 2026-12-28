import * as THREE from "three";
import { crearMinimapa } from "./minimapa";
import { crearBalcones, type Pared } from "./balcones";
import { crearPisableCapas } from "./pisable";
import { cargarModelos } from "./modelos";
import { LOSAS } from "./plaza";
import type { Config as Movimiento } from "./movimiento";
import { crearGaray, GARAY } from "./garay";
import { crearPresa } from "./presa";
import { crearBaresPlaza, COMERCIOS } from "./comercios";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { crearAgua, type Agua, type ElementoAgua } from "./agua";
import { crearCalle, crearPisable, type Calle } from "./calle";
import { crearAdornos, type Adorno, type Tubo, tejado, texturaTejas, vestir } from "./tejados";
import { arbolesDelPilar, crearPilar } from "./pilar";
import { crearGasolinera, crearSilo, MARQUESINA } from "./hitos";
import { arbolesDelHostal, crearHostal, HOSTAL, texturaPiedra } from "./hostal";
import { arbolesDeLaVieja, crearViejaEscuela } from "./vieja";
import { crearPlaza, MUEBLES } from "./plaza";
import { crearVR } from "./vr";
import { crearCarretera } from "./carretera";
import { crearTrafico } from "./trafico";
import { crearParadas, EDIFICIO_PARADA } from "./parada";
import { arbolesDeLaRibera } from "./ribera";
import { crearAlpacas } from "./alpacas";
import { crearCoche } from "./conducir";
import { crearCamino } from "./camino";
import { NUEVAS, crearTapias } from "./calles";
import { crearCallejon } from "./callejon";
import { TIPOS, type Tipo } from "./movimiento";
import { apartar, rejillaSolidos, vehiculo, type Ocupante, type Solido } from "./colisiones";
import { sinConexion } from "./sin-conexion";
import { fabrica } from "./figuras";
import { crearCementerioYCampo, enAmpliacion, SIN_ARBOLES_NORTE } from "./cementerio";
import { ZONA_SILO, crearZonaSilo, sustituido, HUELLAS_SILO, SIN_ARBOLES_SILO } from "./zona-silo";
import { crearGente } from "./gente";
import { agrupar, recortarInstancias } from "./vr-grupos";
import { crearJuego } from "./juego.ts";
import { suavizarCalles } from "./calzadas.ts";
import { crearRecorrido, PARADAS_06139 } from "./recorrido";
import { arbolesDeLaPiscina, crearPiscina } from "./piscina";
import { crearFuente } from "./fuente";
import { crearObra, cuerpoObra, OBRA } from "./obra";
import { crearArroyo, enCauce, recortador } from "./arroyo";
import { arbolesDePublicos, crearConsultorio, crearCuartel } from "./publicos";
import { crearVida } from "./vida";
import { arbolesDeExtremadura, crearCastillo } from "./castillo";
import { BAR_SOL, crearBarSol } from "./barsol";
import { crearSonido, type Motor } from "./sonido";
import { crearSalto } from "./vr-logica";
import { enTrazado } from "./movimiento";
import { crearArboles, type Arbol, type ModoArboles } from "./arboles";
import { crearCielo } from "./cielo";
import { crearRayos, crearSiluetas } from "./rayos";
import { clima, crearTiempo, esTiempo, type Tiempo } from "./tiempo";
import { colorNiebla, DENSIDAD, NIEBLA_POR_CANAL } from "./atmosfera";
import { crearAmbiente, uniformsNubes } from "./ambiente";
import { crearTrigo } from "./trigo";
import { crearCampo, crearColinas } from "./relieve";
import type { ConfigAmbiente } from "./aves";
import { aplicarDetalle } from "./detalle";
import { crearNoche } from "./noche";
import { IGLESIA, TORRE, iglesia, materiales, type Material } from "./iglesia";
import { crearSombras } from "./sombras";
import { BOTON, crearMando } from "./mando";
import { crearVecindario } from "./vecindario";
import { crearVuelo, type Parada } from "./vuelo";
import { texturaFirme, texturasFachada } from "./fachadas";
import { aGrados, apoyo, calleEn, crearMuestreo, NODATA, murosDe, portalEn, type Rejilla } from "./terreno";

type P = [number, number];
interface Eje { id: string; nombre: string | null; tipo: string; ancho: number; pts: P[] }
interface Cuerpo {
  edificio: string; uso: string | null; alturas: number[]; niveles: P[][][][]; sinVolumen: string[]; muros: number[][][];
  partes: { id: string; plantas: number | null; altura: number; manual: boolean; reserva: boolean }[];
  cubiertas: { h: number; anillos: P[][] }[];
}
interface Escena {
  envolventes: Cuerpo[]; info: { metrosPorPlanta: number };
  orto?: boolean; nombre: string; referencia: { cotaBase: number }; terreno: Rejilla; geo: number[][];
  superficies: Record<string, P[][][]>; ejes: Eje[]; puentes: Eje[];
  cruces: { id: string; x: number; z: number }[];
  lugares: { id: string; nombre: string | null; clase: string | null; x: number; z: number; sinVerificar?: boolean }[];
  direcciones: [number, number, string, string][];
  edificios: { id: string; edificio: string; altura: number; origenAltura: string; uso?: string; plantas: number | null; anillos: P[][] }[];
  inicio: { x: number; z: number; rumbo: number; calle: string | null }; creditos: string[];
}
interface Ajustes {
  modelos?: Record<string, string>; // edificios con modelo propio en lugar de la envolvente
  edificios?: Record<string, { color?: string; altura?: number }>;
  lugares?: Record<string, { nombre?: string }>;
  cruces?: { via: string; fraccion: number }[];
  mobiliario?: { via: string; fraccion: number; lado: number; tipo: "farola" | "banco" }[];
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const q = new URLSearchParams(location.search);
const ine = /^\d{5}$/.test(q.get("municipio") ?? "") ? q.get("municipio")! : "06139";
const RADIO = 0.35, OJOS = 1.65;
/** Arranque del paseo en VR: en la Plaza de España, mirando al ayuntamiento. */
const PLAZA_VR = { x: -3561, z: 4422, mirando: [-3569, 4434] as [number, number] };

async function pedir(ruta: string) {
  const r = await fetch(ruta, { cache: "no-store" });
  if (!r.ok) throw new Error(`${ruta}: ${r.status}`);
  return r;
}

async function iniciar() {
  const escena: Escena = await (await pedir(`datos/${ine}/escena.json`)).json();
  const cotas = new Float32Array(await (await pedir(`datos/${ine}/terreno.bin`)).arrayBuffer());
  const ajustes: Ajustes = await pedir(`ajustes/${ine}.json`).then((r) => r.json())
    .catch((e) => (console.warn("Sin ajustes manuales:", e.message), {}));
  if (q.get("ejemplos") !== "1") { // las entradas de muestra de los ajustes son inventadas: no se enseñan como reales
    const real = (v: unknown) => !String((v as { nota?: string }).nota ?? "").startsWith("EJEMPLO");
    ajustes.edificios = Object.fromEntries(Object.entries(ajustes.edificios ?? {}).filter(([, v]) => real(v)));
    ajustes.cruces = ajustes.cruces?.filter(real);
    ajustes.mobiliario = ajustes.mobiliario?.filter(real);
  }
  const rej = escena.terreno;
  // Capa de agua (opcional): trae además el terreno de los puntos que quedan fuera del casco.
  const agua: Agua = await pedir(`datos/${ine}/agua.json`).then((r) => r.json()).catch(() => ({ elementos: [], tramos: [] }));
  const casco = crearMuestreo(rej, cotas, escena.referencia.cotaBase);
  // El LiDAR, a 5 m, deja baches y peraltes que las calles no tienen: se alisan (?llano=0 enseña el original).
  if (ine === "06139" && q.get("llano") !== "0")
    cotas.set(suavizarCalles(rej, cotas, escena.ejes, casco, escena.referencia.cotaBase, (x, z) => (enCauce(x, z, 4) ? 1 : enCauce(x, z, 9) ? 0.5 : 0)));
  const muestreos = [casco, ...agua.tramos.map((t) => crearMuestreo(t, new Float32Array(t.cotas), escena.referencia.cotaBase))];
  const cotaEn = (x: number, z: number) => {
    for (const m of muestreos) { const y = m(x, z); if (y !== null) return y; }
    return null;
  };
  // Al norte del terreno se añade un suelo llano hasta el cementerio, con la cota del borde.
  if (ine === "06139") muestreos.push((x, z) => (enAmpliacion(x, z) ? casco(x, 3778) : null));
  const suelo = (x: number, z: number) => cotaEn(x, z) ?? 0;

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: q.has("captura") });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  let avisarVisto = () => {};
  const puebloVisto = new Promise<void>((r) => (avisarVisto = r));
  const esQuest = q.get("perfil") === "quest" || q.get("vr") === "sim" || /OculusBrowser/.test(navigator.userAgent);
  document.body.appendChild(renderer.domElement);
  const mundo = new THREE.Scene();
  // Aves, viento y nubes (ambientación). ?viento=, ?nubes= y ?aves= sustituyen a los ajustes para probar.
  const cfgAmbiente: ConfigAmbiente | null = await fetch(`ajustes/${ine}-ambiente.json`).then((r) => r.json()).catch(() => null);
  if (cfgAmbiente?.trigo && esQuest) cfgAmbiente.trigo.radio = Math.min(cfgAmbiente.trigo.radio, 35); // el trigo eran casi un millón de triángulos
  if (cfgAmbiente) {
    const poner = (k: string, f: (v: number) => void) => { if (q.has(k) && Number.isFinite(+q.get(k)!)) f(+q.get(k)!); };
    poner("viento", (v) => (cfgAmbiente.viento.intensidad = v));
    poner("nubes", (v) => (cfgAmbiente.nubes.cobertura = v));
    poner("aves", (v) => (cfgAmbiente.aves.frecuencia = v));
  }
  const nubes = uniformsNubes(cfgAmbiente?.nubes ?? { cobertura: 0.4, velocidad: 6, sombras: 0.3 });
  // Dispersión atmosférica: cielo y calima de distancia; ?atmosfera=0 deja el degradado anterior.
  const conAtmosfera = q.get("atmosfera") !== "0";
  if (conAtmosfera) {
    THREE.ShaderChunk.fog_fragment = NIEBLA_POR_CANAL;
    mundo.fog = new THREE.FogExp2("#ffffff", DENSIDAD);
  }
  const cielo = crearCielo(nubes, conAtmosfera);
  if (mundo.fog) {
    const s = cielo.material.uniforms.sol.value as THREE.Vector3;
    mundo.fog.color.setRGB(...colorNiebla([s.x, s.y, s.z], 0), THREE.SRGBColorSpace);
  }
  mundo.add(cielo);
  const ambiente = new THREE.HemisphereLight("#ffffff", "#a3a29e", 1.7);
  mundo.add(ambiente);
  const sol = new THREE.DirectionalLight("#fff8ec", 1.6);
  sol.position.set(-400, 600, 300);
  mundo.add(sol);
  const camara = new THREE.PerspectiveCamera(65, 1, 0.3, 9000);
  const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, ...extra });

  const geom = (pos: number[], idx?: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    if (idx) g.setIndex(idx);
    const plana = idx ? g.toNonIndexed() : g;
    plana.computeVertexNormals();
    return plana;
  };
  const unir = (lista: THREE.BufferGeometry[], material: THREE.Material) => {
    if (!lista.length) return;
    mundo.add(new THREE.Mesh(mergeGeometries(lista), material));
  };

  // Coordenadas sobre la ortofoto, que cubre exactamente la rejilla del terreno.
  const conOrto = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute("position"), uv = new Float32Array(p.count * 2);
    for (let k = 0; k < p.count; k++) {
      uv[k * 2] = (p.getX(k) - rej.x0) / ((rej.ancho - 1) * rej.paso);
      uv[k * 2 + 1] = 1 - (p.getZ(k) - rej.z0) / ((rej.alto - 1) * rej.paso);
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return g;
  };
  let orto: THREE.Texture | null = null;
  if (escena.orto) {
    orto = await new THREE.TextureLoader().loadAsync(`datos/${ine}/orto.jpg`).catch(() => null);
    if (orto) { orto.colorSpace = THREE.SRGBColorSpace; orto.anisotropy = 8; }
  }
  const matTerreno = mat("#ffffff", { vertexColors: true }), matTejado = mat("#b5603f");
  const calzadas: THREE.Object3D[] = [];
  const firmes: { m: THREE.MeshStandardMaterial; color: string; tinte?: string }[] = [];
  const grano = texturaFirme();
  /** Multiplica el color (o la foto) del firme por un grano que se repite cada 2,5 m del terreno. */
  const conGrano = (m: THREE.MeshStandardMaterial, gris = false) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.grano = { value: grano };
      s.vertexShader = "varying vec2 vSuelo;\n" + s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n  vSuelo = (modelMatrix * vec4(position, 1.0)).xz / 2.5;");
      s.fragmentShader = "uniform sampler2D grano;\nvarying vec2 vSuelo;\n" + s.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n" + (gris // la foto da sombras y parches; el color de los tejados que se cuela, no
          ? "  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.12);\n" : "") +
        "  diffuseColor.rgb *= texture2D(grano, vSuelo).rgb * 1.12;");
    };
    m.customProgramCacheKey = () => (gris ? "firme-gris" : "firme");
    return m;
  };
  let conFoto = !!orto && q.get("foto") !== "0";
  const suelosExtra: { m: THREE.MeshStandardMaterial; foto: THREE.Texture | null; color: string }[] = [];
  for (const t of agua.tramos) {
    const foto = t.orto ? await new THREE.TextureLoader().loadAsync(`datos/${ine}/${t.orto}`).catch(() => null) : null;
    if (foto) { foto.colorSpace = THREE.SRGBColorSpace; foto.anisotropy = 8; }
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j < t.alto; j++)
      for (let i = 0; i < t.ancho; i++) {
        const v = t.cotas[j * t.ancho + i];
        pos.push(t.x0 + i * t.paso, v === NODATA ? 0 : v - escena.referencia.cotaBase, t.z0 + j * t.paso);
        uv.push(i / (t.ancho - 1), 1 - j / (t.alto - 1));
      }
    for (let j = 0; j < t.alto - 1; j++)
      for (let i = 0; i < t.ancho - 1; i++) {
        const a = j * t.ancho + i, b = a + 1, c = a + t.ancho, d = c + 1;
        for (const tri of [[a, c, b], [b, c, d]]) if (tri.every((k) => t.cotas[k] !== NODATA)) idx.push(...tri);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = mat("#b3a878");
    suelosExtra.push({ m, foto, color: "#b3a878" });
    mundo.add(new THREE.Mesh(g, m));
  }
  const ASFALTO = "#85878c"; // a pie, el firme es gris oscuro (fotos del pueblo); la ortofoto sale quemada
  const tejas = texturaTejas();
  /** Dirección de la calle más próxima: los caballetes van paralelos a la fachada. */
  const rumboCalle = (x: number, z: number): P => {
    let mejor = Infinity, dir: P = [1, 0];
    for (const e of escena.ejes)
      for (let i = 1; i < e.pts.length; i++) {
        const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d < mejor) { mejor = d; dir = [dx / Math.sqrt(l2), dz / Math.sqrt(l2)]; }
      }
    return dir;
  };
  const aCalle = (x: number, z: number) => Math.min(...escena.ejes.map((e) => {
    let d = Infinity;
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i], dx = bx - ax, dz = bz - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return d;
  }));
  const daACalle = (x: number, z: number, nx: number, nz: number) => {
    const d = aCalle(x, z);
    return d < 9 && aCalle(x + nx, z + nz) < d - 0.5;
  };
  const aplicarFoto = (aPie: boolean) => {
    matTerreno.map = conFoto ? orto : null; matTerreno.vertexColors = !conFoto;
    // Cerca del suelo, teja; desde el aire con foto, la ortofoto sobre los mismos faldones.
    const conTejas = aPie || !conFoto;
    matTejado.map = conTejas ? tejas : orto; matTejado.vertexColors = conTejas; matTejado.color.set("#ffffff");
    matTerreno.needsUpdate = matTejado.needsUpdate = true;
    for (const { m, color, tinte } of firmes) {
      m.map = conFoto ? orto : null; m.color.set(conFoto ? (aPie ? tinte ?? "#ffffff" : "#ffffff") : color); m.needsUpdate = true;
    }
    for (const c of calzadas) c.visible = !conFoto || aPie; // desde el aire la foto ya trae las calles
    for (const { m, foto, color } of suelosExtra) { m.map = conFoto ? foto : null; m.color.set(conFoto && foto ? "#ffffff" : color); m.needsUpdate = true; }
  };

  // --- Terreno ---
  {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j < rej.alto; j++)
      for (let i = 0; i < rej.ancho; i++) {
        const v = cotas[j * rej.ancho + i];
        pos.push(rej.x0 + i * rej.paso, v === NODATA ? 0 : v - escena.referencia.cotaBase, rej.z0 + j * rej.paso);
      }
    for (let j = 0; j < rej.alto - 1; j++)
      for (let i = 0; i < rej.ancho - 1; i++) {
        const a = j * rej.ancho + i, b = a + 1, c = a + rej.ancho, d = c + 1;
        for (const t of [[a, c, b], [b, c, d]]) if (t.every((k) => cotas[k] !== NODATA)) idx.push(...t);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Tinta hipsométrica y sombreado desde el noroeste para que el relieve se lea desde el aire.
    const validas = pos.filter((_, i) => i % 3 === 1 && cotas[(i - 1) / 3] !== NODATA);
    const min = validas.reduce((a, b) => Math.min(a, b)), max = validas.reduce((a, b) => Math.max(a, b));
    const bajo = new THREE.Color("#8fa36c"), alto = new THREE.Color("#d9c08a"), luz = new THREE.Vector3(-1, 1.1, -1).normalize();
    const n = g.getAttribute("normal"), tinta = new Float32Array(pos.length), c = new THREE.Color(), v = new THREE.Vector3();
    for (let k = 0; k < pos.length / 3; k++) {
      c.lerpColors(bajo, alto, (pos[k * 3 + 1] - min) / (max - min || 1));
      c.multiplyScalar(Math.min(1.25, Math.max(0.6, 1 + (v.fromBufferAttribute(n, k).dot(luz) - luz.y) * 2.5)));
      c.toArray(tinta, k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(tinta, 3));
    mundo.add(new THREE.Mesh(conOrto(g), matTerreno));
  }

  // --- Calzadas y áreas, ya troceadas por triángulo de terreno ---
  const colores: Record<string, [string, number]> = {
    asfalto: ["#4b4d52", 0.14], calle: ["#8d8a86", 0.12], plaza: ["#cbb89b", 0.1], peatonal: ["#d8cbb0", 0.1],
    camino: ["#9c7c55", 0.08], piscina: ["#4ca9d8", 0.1], pista: ["#c4764f", 0.09], parque: ["#6f9a54", 0.06],
  };
  const triangular = (anillos: P[][], y: (p: THREE.Vector2) => number) => {
    const [contorno, ...huecos] = anillos.map((a) => a.map((p) => new THREE.Vector2(p[0], p[1])));
    const puntos = [contorno, ...huecos].flat();
    return geom(puntos.flatMap((p) => [p.x, y(p), p.y]), THREE.ShapeUtils.triangulateShape(contorno, huecos).flat());
  };
  for (const [clase, piezas] of Object.entries(escena.superficies)) {
    const [color, alza] = colores[clase];
    const antes = mundo.children.length;
    const esFirme = !["piscina", "pista", "parque"].includes(clase);
    const material = mat(color);
    if (esFirme) firmes.push({ m: conGrano(material, clase === "asfalto" || clase === "calle"), color, tinte: clase === "asfalto" || clase === "calle" ? ASFALTO : undefined });
    unir(piezas.map((a) => conOrto(triangular(a, (p) => suelo(p.x, p.y) + alza))), esFirme ? material : mat(color));
    calzadas.push(...mundo.children.slice(antes));
  }

  // --- Tramo a pie (opcional): aceras, bordillos, portales y placas ---
  const calle: Calle | null = await pedir(`datos/${ine}/calle.json`).then((r) => r.json()).catch(() => null);
  const obraCalle = calle && crearCalle(calle, suelo, mat, conOrto);
  const pisable = calle ? crearPisable(calle) : () => null;
  if (obraCalle) {
    mundo.add(obraCalle.grupo);
    firmes.push({ m: conGrano(obraCalle.matFirme, true), color: "#6c6d70", tinte: ASFALTO });
    calzadas.push(obraCalle.grupo); // como las calzadas: desde el aire manda la foto
  }
  const sonido = crearSonido();
  for (const tipo of ["pointerdown", "keydown"]) addEventListener(tipo, () => sonido.activar(), { capture: true });
  // Con la pestaña oculta se para el bucle de dibujo: el sonido también.
  document.addEventListener("visibilitychange", () => { if (!renderer.xr.isPresenting) sonido.dormir(document.hidden); });
  const botonSonido = $<HTMLButtonElement>("sonido");
  botonSonido.onclick = () => {
    sonido.silenciar(!sonido.estado.silencio);
    botonSonido.textContent = sonido.estado.silencio ? "🔇" : "🔊";
    botonSonido.setAttribute("aria-pressed", String(sonido.estado.silencio));
  };

  // --- Puentes: tablero recto entre las cotas de sus extremos ---
  unir((ine === "06139" ? [] : escena.puentes).flatMap((e) => { // en este pueblo los tableros van en arroyo.ts
    const a = e.pts[0], b = e.pts[e.pts.length - 1];
    const ya = suelo(a[0], a[1]), yb = suelo(b[0], b[1]);
    const largos = e.pts.map((p, i) => (i ? Math.hypot(p[0] - e.pts[i - 1][0], p[1] - e.pts[i - 1][1]) : 0));
    const total = largos.reduce((s, v) => s + v, 0) || 1;
    let acum = 0;
    const pos: number[] = [], idx: number[] = [];
    e.pts.forEach((p, i) => {
      acum += largos[i];
      const s = e.pts[Math.min(i + 1, e.pts.length - 1)], r = e.pts[Math.max(i - 1, 0)];
      const l = Math.hypot(s[0] - r[0], s[1] - r[1]) || 1;
      const nx = (-(s[1] - r[1]) / l) * (e.ancho / 2), nz = ((s[0] - r[0]) / l) * (e.ancho / 2);
      const y = ya + (yb - ya) * (acum / total) + 0.25;
      pos.push(p[0] + nx, y, p[1] + nz, p[0] - nx, y, p[1] - nz);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    return [geom(pos, idx)];
  }), mat("#5d5f66"));

  const fachadasMedidas = ine === "06139" ? await fetch(`ajustes/${ine}-fachadas.json`).then((r) => r.json()).then((j) => j.fachadas).catch(() => []) : [];
  // Donde la foto a pie de calle enseña más altura que el LiDAR, manda la ficha.
  for (const f of fachadasMedidas as { edificio: string; altura?: number }[]) {
    const cuerpo = f.altura ? escena.envolventes.filter((v) => v.edificio === f.edificio).sort((a, b) => b.alturas[0] - a.alturas[0])[0] : null;
    if (cuerpo) cuerpo.alturas = cuerpo.alturas.map(() => f.altura!);
  }

  // --- Edificios: envolvente por niveles y, para comparar, la extrusión anterior por partes ---
  const M = escena.info.metrosPorPlanta;
  // Cal blanca, como en las fotos del pueblo; alguna casa en crema.
  const tonos = ["#fbfaf7", "#f4f3ef", "#fdfdfb", "#f8f7f3", "#fbfaf7", "#ece4d0"];
  const fachada = { ...texturasFachada(), piedra: texturaPiedra() };
  /** Acumula muros y cubiertas de una geometría; devuelve sus mallas y sus paredes de colisión. */
  const obra = () => {
    const muros = new Map<string, THREE.BufferGeometry[]>(), tejados: THREE.BufferGeometry[] = [];
    const paredes: [number, number, number, number][] = [], adornos: Adorno[] = [], tubos: Tubo[] = [];
    /** Muro p-s desde `desde` hasta `techo`; `planta` es la cota hasta la que llega la planta baja. */
    const muro = (p: number[], s: number[], desde: number, techo: number, planta: number, color: string, vivienda: boolean, n: number, relieve = false) => {
      const pano = (tipo: string, ya: number, yb: number, u: number[], v: number[]) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute([p[0], ya, p[1], s[0], ya, s[1], s[0], yb, s[1],
          p[0], ya, p[1], s[0], yb, s[1], p[0], yb, p[1]], 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute([u[0], v[0], u[1], v[2], u[1], v[3], u[0], v[0], u[1], v[3], u[0], v[1]], 2));
        g.computeVertexNormals();
        const clave = `${tipo}|${color}`;
        if (!muros.has(clave)) muros.set(clave, []);
        muros.get(clave)!.push(g);
      };
      const largo = Math.hypot(s[0] - p[0], s[1] - p[1]);
      if (color === "piedra") { // mampostería vista, sin huecos genéricos
        if (techo - desde > 0.05) pano("piedra", desde, techo, [0, largo / 3], [0, (techo - desde) / 3, 0, (techo - desde) / 3]);
        return;
      }
      const conHuecos = vivienda && largo >= 3;
      if (planta - desde > 0.05) {
        const ga = suelo(p[0], p[1]), gs = suelo(s[0], s[1]), arriba = Math.min(techo, planta);
        const va = [(desde - ga) / M, (arriba - ga) / M, (desde - gs) / M, (arriba - gs) / M];
        const u0 = (n % 2) / 2; // alterna puerta y ventana entre volúmenes
        pano(conHuecos ? (n % 9 === 4 ? "bajoOcre" : "bajo") : "liso", desde, arriba, conHuecos ? [u0, u0 + Math.max(1, Math.round(largo / 4)) / 2] : [0, largo / 8], va);
      }
      const ya = Math.max(desde, planta);
      if (techo - ya > 0.05) {
        const v0 = (ya - planta) / M, v1 = (techo - planta) / M;
        // Con alturas medidas ya no son múltiplos de planta: se reparten filas enteras para no cortar ventanas.
        const filas = v0 + Math.max(1, Math.round(v1 - v0));
        if (conHuecos && !relieve && v1 - v0 > 0.7) pano("alto", ya, techo, [0, Math.max(1, Math.round(largo / 4))], [v0, filas, v0, filas]);
        else pano("liso", ya, techo, [0, largo / 8], [0.8, 0.95, 0.8, 0.95]);
      }
    };
    const cubierta = (anillos: P[][], y: number, color: string) => {
      const [x, z] = anillos[0].reduce((s, p) => [s[0] + p[0] / anillos[0].length, s[1] + p[1] / anillos[0].length], [0, 0]);
      const t = tejado(anillos, y, rumboCalle(x, z), Math.abs(Math.round(x * 7 + z * 13)), { daACalle, suelo });
      tejados.push(conOrto(t.cubierta));
      adornos.push(...t.adornos);
      tubos.push(...t.tubos);
      if (t.muro) {
        const clave = color === "piedra" ? "piedra|piedra" : `liso|${color}`;
        if (color === "piedra") {
          const q = t.muro.getAttribute("position"), uv = t.muro.getAttribute("uv");
          for (let k = 0; k < q.count; k++) uv.setXY(k, (q.getX(k) + q.getZ(k)) / 3, q.getY(k) / 3);
        }
        if (!muros.has(clave)) muros.set(clave, []);
        muros.get(clave)!.push(t.muro);
      }
    };
    const colocar = () => {
      const antes = mundo.children.length;
      muros.forEach((l, clave) => {
        const [tipo, tono] = clave.split("|"), color = tono === "piedra" ? "#ffffff" : tono;
        const mapa = fachada[tipo as keyof typeof fachada];
        // Un poco de luz propia: la cal se ve blanca también en sombra.
        unir(l, mat(color, { map: mapa, emissive: "#3a3a3a", emissiveMap: mapa }));
      });
      unir(tejados, matTejado);
      const remates = crearAdornos(adornos, tubos, mat);
      mundo.add(remates);
      return { mallas: mundo.children.slice(antes), paredes };
    };
    return { muro, cubierta, colocar, paredes };
  };
  const ajusteDe = (id: string, edificio: string) => ajustes.edificios?.[id] ?? ajustes.edificios?.[edificio];

  const anterior = obra();
  escena.edificios.forEach((e, n) => {
    const aj = ajusteDe(e.id, e.edificio);
    const { base, suelo: mayor } = apoyo(e.anillos, cotaEn);
    const altura = aj?.altura ?? e.altura, techo = mayor + altura; // una sola cota de apoyo por volumen
    const planta = altura > M + 0.1 ? mayor + M : techo; // una planta: todo es planta baja
    for (const anillo of e.anillos)
      anillo.forEach((p, i) => {
        const s = anillo[(i + 1) % anillo.length];
        anterior.muro(p, s, base, techo, planta, aj?.color ?? tonos[n % tonos.length], e.uso === "1_residential", n);
        anterior.paredes.push([p[0], p[1], s[0], s[1]]);
      });
    anterior.cubierta(e.anillos, techo, aj?.color ?? tonos[n % tonos.length]);
  });

  const enAnillos = (anillos: P[][], x: number, z: number) => anillos.reduce((dentro, a) => {
    for (let i = 0, j = a.length - 1; i < a.length; j = i++)
      if (a[i][1] > z !== a[j][1] > z && x < ((a[j][0] - a[i][0]) * (z - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) dentro = !dentro;
    return dentro;
  }, false);
  // Fachadas a la calle cuya planta alta va en relieve (balcones.ts); las modeladas a mano quedan fuera.
  const aLaCalle: (Pared & { edificio: string })[] = [];
  const sinBalcones = new Set([IGLESIA, BAR_SOL.edificio, MARQUESINA.edificio, EDIFICIO_PARADA, HOSTAL, "1749701QC6514N", "1951213QC6515S", "1753201QC6515S", "1653801QC6515S", "1852001QC6515S", GARAY, ...COMERCIOS, ...ZONA_SILO]);
  const enCasa = (x: number, z: number) => escena.envolventes.some((c) => c.niveles[0].some((pol) => enAnillos(pol, x, z)));
  const fachadaACalle = (a: number[], b: number[]) => {
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    if (largo < 3) return null;
    for (const lado of [1, -1]) {
      const nx = (-(b[1] - a[1]) / largo) * lado, nz = ((b[0] - a[0]) / largo) * lado;
      if (!enCasa(mx + nx * 0.6, mz + nz * 0.6) && daACalle(mx, mz, nx, nz)) return { nx, nz };
    }
    return null;
  };
  const nueva = obra();
  /** Apoyo común de cada cuerpo: el terreno más alto de su contorno en planta baja. */
  const apoyos = escena.envolventes.map((c) => apoyo(c.niveles[0].flat(), cotaEn));
  // Cada parte conserva el tono y la alternancia puerta/ventana que ya tenía en la extrusión anterior.
  const orden = new Map<string, number>();
  escena.edificios.forEach((e, i) => orden.has(e.id) || orden.set(e.id, i));
  escena.envolventes.forEach((c, n) => {
    const { base, suelo: mayor } = apoyos[n];
    if (ine === "06139" && c.edificio === MARQUESINA.edificio) { // marquesina abierta: la dibuja su modelo
      const q = c.niveles[0][0][0];
      const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cz = q.reduce((s, p) => s + p[1], 0) / q.length;
      if (Math.hypot(cx - MARQUESINA.centro[0], cz - MARQUESINA.centro[1]) < MARQUESINA.radio) return;
    }
    if (ine === "06139" && c.edificio === EDIFICIO_PARADA) return; // la pone parada.ts
    if (ine === "06139" && sustituido(c)) return; // tanatorio, nave, gimnasio y pista: los pone zona-silo
    if (ajustes.modelos?.[c.edificio] || (ine === "06139" && c === cuerpoObra(escena.envolventes))) { // conserva la colisión de la planta; el volumen lo pone el modelo
      for (const m of murosDe(c)) if (!m.h0) nueva.paredes.push([...m.a, ...m.b]);
      return;
    }
    for (const m of murosDe(c)) {
      const parte = c.partes[m.parte], i = orden.get(parte.id) ?? n;
      const fuera = !m.h0 && c.uso === "1_residential" && !sinBalcones.has(c.edificio) && !(Math.hypot(m.a[0] + 3800, m.a[1] - 4590) < 20) // La Vieja Escuela
        ? fachadaACalle(m.a, m.b) : null;
      if (fuera) aLaCalle.push({ a: m.a, b: m.b, techo: mayor + m.h1, ...fuera, n: i, edificio: c.edificio });
      nueva.muro(m.a, m.b, m.h0 ? mayor + m.h0 : base, mayor + m.h1, mayor + M,
        ajusteDe(parte.id, c.edificio)?.color ?? (c.edificio === HOSTAL ? "piedra" : tonos[i % tonos.length]), c.uso === "1_residential", i, !!fuera);
      if (!m.h0) nueva.paredes.push([...m.a, ...m.b]);
    }
    for (const t of c.cubiertas) nueva.cubierta(t.anillos, mayor + t.h, (c.edificio === HOSTAL ? "piedra" : tonos[n % tonos.length]));
  });
  // Elementos del agua: modelo o marcador, con su colisión en ambas geometrías.
  const capaAgua = crearAgua(agua.elementos, suelo, mat);
  mundo.add(capaAgua.grupo);
  nueva.paredes.push(...capaAgua.paredes);
  anterior.paredes.push(...capaAgua.paredes);
  const obras = { envolvente: nueva.colocar(), anterior: anterior.colocar() };
  const modeloIglesia = ajustes.modelos?.[IGLESIA] === "iglesia" ? escena.envolventes.findIndex((c) => c.edificio === IGLESIA) : -1;
  if (modeloIglesia >= 0) {
    const { base, suelo: mayor } = apoyos[modeloIglesia], propios = materiales(mat);
    const antes = mundo.children.length;
    iglesia(base, mayor, suelo).forEach((lista: THREE.BufferGeometry[], m: Material) =>
      unir(m === "teja" ? lista.map((g) => vestir(conOrto(g))) : lista, m === "teja" ? matTejado : propios[m]));
    obras.envolvente.mallas.push(...mundo.children.slice(antes));
    for (const o of mundo.children.slice(antes) as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) { // la torre hace su sombra
      o.castShadow = true;
      o.material.shadowSide = THREE.BackSide;
    }
  }
  const barSol = ine === "06139" ? crearBarSol(suelo, mat) : null;
  if (barSol) mundo.add(barSol.grupo);
  const movimiento: Movimiento | undefined = await pedir(`ajustes/${ine}-movimiento.json`).then((r) => r.json()).catch(() => undefined);
  const modelos = ine === "06139" ? await cargarModelos(mat, !esQuest && q.get("personas") !== "simples", puebloVisto).catch((e) => (console.warn("Sin modelos GLB:", e.message), undefined)) : undefined;
  let alzaAceras = (_x: number, _z: number) => 0; // la pone la calle Extremadura, que se crea a la vez que la vida
  const alzaCapas = crearPisableCapas([...Object.entries(escena.superficies).flatMap(([clase, piezas]) =>
    piezas.map((anillos) => ({ anillos, alza: colores[clase][1] }))), ...(ine === "06139" ? LOSAS : [])]);
  const alturaPisable = (x: number, z: number) => suelo(x, z) + Math.max(alzaCapas(x, z), alzaAceras(x, z), pisable(x, z)?.alza ?? 0);
  // Edificios que ya tienen modelo propio en otro módulo: las calles nuevas no les ponen fachada.
  const EDIFICIOS_APARTE = ["1545901QC6514N", "1551203QC6515S", "1653801QC6515S", "1749420QC6514N", "1749701QC6514N", "1749708QC6514N", "1753301QC6515S", "1547302QC6514N", "1750504QC6515S", "1750505QC6515S", "1750507QC6515S", "1753201QC6515S", "1753303QC6515S", "1851401QC6515S", "1854701QC6515S", "1950820QC6515S", "1951213QC6515S", EDIFICIO_PARADA, "1953701QC6515S", "1953704QC6515S", "2053402QC6525S", "2054901QC6525S"];
  const castillo = ine === "06139" ? crearCastillo(escena.envolventes, suelo, mat, [IGLESIA, BAR_SOL.edificio, MARQUESINA.edificio, EDIFICIO_PARADA, HOSTAL, "1749420QC6514N", "1749701QC6514N", "1749708QC6514N", "1753301QC6515S", "1547302QC6514N", "1951213QC6515S", OBRA, ...ZONA_SILO], fachadasMedidas,
    NUEVAS.map((n) => ({ eje: n.eje ?? (escena.ejes.filter((e) => e.nombre === n.nombre).sort((a, b) => b.pts.length - a.pts.length)[0].pts as [number, number][]), alcance: 8.5, giro: 0.75, izq: n.izq, der: n.der,
      omitir: EDIFICIOS_APARTE }))) : null; // antes que la vida: pone sus aceras
  if (castillo) alzaAceras = castillo.alzaEn;
  const hitos = ine === "06139" ? { gasolinera: crearGasolinera(suelo, mat), silo: crearSilo(suelo, mat), hostal: crearHostal(suelo, mat), vieja: crearViejaEscuela(suelo, mat), plaza: crearPlaza(suelo, mat), castillo: castillo!, vida: crearVida(escena.ejes, escena.envolventes, alturaPisable, mat, movimiento, modelos), piscina: crearPiscina(suelo, mat), consultorio: crearConsultorio(suelo, mat), cuartel: crearCuartel(suelo, mat), fuente: crearFuente(escena.envolventes, suelo, mat), arroyo: crearArroyo(escena.ejes, suelo, mat), garay: crearGaray(escena.envolventes, suelo, mat)!, bares: crearBaresPlaza(escena.envolventes, suelo, mat), presa: crearPresa(suelo, mat), obra: crearObra(escena.envolventes, suelo, mat) } : null;
  if (hitos) { const antes = alzaAceras, { presa, fuente } = hitos; alzaAceras = (x, z) => Math.max(antes(x, z), presa.alzaEn(x, z), fuente.alzaEn(x, z)); } // pasarela y aceras
  // ?t=segundos adelanta la simulación y ?pausa la congela: escenas repetibles.
  for (let t = Number(q.get("t")) || 0; t > 0; t -= 0.25) hitos?.vida.sim?.avanzar(Math.min(t, 0.25));
  const ejeCallejon = ine === "06139" ? escena.ejes.find((e) => e.nombre === "Callejón del Pilar") : undefined;
  const callejon = ejeCallejon ? crearCallejon(ejeCallejon.pts, escena.envolventes, suelo, mat, escena.ejes.filter((e) => e !== ejeCallejon).map((e) => e.pts), hitos?.castillo.vestidas) : null;
  if (callejon) { mundo.add(callejon.grupo); for (const obra of [nueva, anterior]) obra.paredes.push(...callejon.paredes); callejon.grupo.userData.portones = `${callejon.puestos}/${callejon.pedidos}`; callejon.grupo.name = "callejon"; }
  const tapias = ine === "06139" ? crearTapias(escena.ejes, escena.envolventes.flatMap((v) => v.niveles[0].map((pol) => pol[0])), suelo, mat) : null;
  if (tapias) { mundo.add(tapias.grupo); for (const obra of [nueva, anterior]) obra.paredes.push(...tapias.paredes); }
  // Las calles en relieve ya traen sus balcones: ahí no se repiten.
  const yaVestida = ({ a, b }: Pared) => {
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    return [...(hitos?.castillo.vestidas ?? []), ...(callejon?.vestidas ?? [])].some(([p, q]) => {
      const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < 0.4;
    });
  };
  const balcones = crearBalcones(aLaCalle.filter((f) => !yaVestida(f)), suelo, mat);
  mundo.add(balcones.grupo);
  obras.envolvente.mallas.push(balcones.grupo as unknown as (typeof obras.envolvente.mallas)[number]);
  const bordes = ine === "06139" ? crearCarretera(escena.ejes, escena.envolventes, suelo, mat) : null;
  if (bordes) { const antes = alzaAceras; alzaAceras = (x, z) => Math.max(antes(x, z), bordes.alzaEn(x, z)); }
  if (bordes) { mundo.add(bordes.grupo); for (const obra of [nueva, anterior]) obra.paredes.push(...bordes.paredes); }
  const trafico = bordes ? crearTrafico(bordes.eje, suelo, mat, modelos) : null;
  if (trafico) { mundo.add(trafico.grupo); for (let t = Number(q.get("t")) || 0; t > 0; t -= 0.25) trafico.actualizar(Math.min(t, 0.25), { x: 0, z: 0 }, null); }
  const bus = ine === "06139" ? crearParadas(suelo, mat) : null;
  if (bus) { mundo.add(bus.grupo); for (const obra of [nueva, anterior]) obra.paredes.push(...bus.paredes); }
  const gente = bordes ? crearGente(escena.ejes, escena.envolventes, alturaPisable, bordes.borde, mat, modelos, esQuest) : null;
  if (gente) { mundo.add(gente.grupo); for (let t = Number(q.get("t")) || 0; t > 0; t -= 0.25) gente.actualizar(Math.min(t, 0.25), { x: -3563, z: 4425 }, null); }
  const zonaSilo = ine === "06139" ? crearZonaSilo(suelo, mat) : null;
  if (zonaSilo) { mundo.add(zonaSilo.grupo); for (const obra of [nueva, anterior]) obra.paredes.push(...zonaSilo.paredes); }
  const camposanto = ine === "06139" ? crearCementerioYCampo(suelo, mat) : null;
  if (camposanto) { mundo.add(camposanto.grupo); for (const obra of [nueva, anterior]) obra.paredes.push(...camposanto.paredes); }
  const alpacas = ine === "06139" ? crearAlpacas(suelo, mat, cfgAmbiente?.trigo?.rastrojos ?? []) : null;
  if (alpacas) mundo.add(alpacas.grupo);
  const enVolumen = (x: number, z: number) => escena.envolventes.some((v) => v.niveles[0].some((pol) => pol[0].reduce((dentro, [ax, az], i) => {
    const [bx, bz] = pol[0][(i + 1) % pol[0].length];
    return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !dentro : dentro;
  }, false)));
  const camino = ine === "06139" ? crearCamino(suelo, mat, enVolumen) : null;
  if (camino) { mundo.add(camino.grupo); for (const obra of [nueva, anterior]) obra.paredes.push(...camino.paredes); }
  if (hitos) for (const obra of [nueva, anterior]) obra.paredes.push(...hitos.piscina.paredes, ...hitos.arroyo.paredes, ...hitos.presa.paredes);
  if (hitos) { // el suelo y las calzadas se abren sobre el cauce
    const suelos = new Set<THREE.Material>([matTerreno, ...suelosExtra.map((s) => s.m)]);
    for (const c of calzadas) c.traverse((o) => { if (o instanceof THREE.Mesh) suelos.add(o.material as THREE.Material); });
    suelos.forEach(recortador());
  }
  for (const h of Object.values(hitos ?? {})) mundo.add(h.grupo);
  let cual: keyof typeof obras = q.get("geometria") === "anterior" ? "anterior" : "envolvente";

  // --- Pasos de peatones y mobiliario ---
  const porId = new Map(escena.ejes.map((e) => [e.id, e]));
  const enEje = (e: Eje, f: number) => {
    const t = e.pts.slice(1).map((p, i) => Math.hypot(p[0] - e.pts[i][0], p[1] - e.pts[i][1]));
    let d = Math.min(1, Math.max(0, f)) * t.reduce((s, v) => s + v, 0);
    let i = 0;
    while (i < t.length - 1 && d > t[i]) d -= t[i++];
    const [a, b] = [e.pts[i], e.pts[i + 1]], k = d / (t[i] || 1);
    return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, dx: (b[0] - a[0]) / t[i], dz: (b[1] - a[1]) / t[i] };
  };
  const cebras: THREE.BufferGeometry[] = [];
  const paso = (x: number, z: number, dx: number, dz: number, ancho: number) => {
    for (let o = -ancho / 2 + 0.3; o < ancho / 2 - 0.2; o += 0.9) {
      const esquina = (a: number, l: number) => {
        const px = x - dz * a + dx * l, pz = z + dx * a + dz * l;
        return [px, suelo(px, pz) + 0.18, pz];
      };
      cebras.push(geom([esquina(o, -1.4), esquina(o + 0.45, -1.4), esquina(o + 0.45, 1.4), esquina(o, 1.4)].flat(), [0, 1, 2, 0, 2, 3]));
    }
  };
  for (const c of escena.cruces) {
    let mejor = { d: 8, x: 0, z: 0, dx: 1, dz: 0, w: 0 };
    for (const e of escena.ejes)
      for (let f = 0; f <= 1; f += 0.02) {
        const p = enEje(e, f), d = Math.hypot(p.x - c.x, p.z - c.z);
        if (d < mejor.d) mejor = { d, ...p, w: e.ancho };
      }
    if (mejor.w) paso(c.x, c.z, mejor.dx, mejor.dz, mejor.w);
  }
  const huerfano = (id: string) => console.warn("Ajuste sin vía correspondiente:", id);
  for (const c of ajustes.cruces ?? []) {
    const e = porId.get(c.via);
    if (!e) { huerfano(c.via); continue; }
    const p = enEje(e, c.fraccion);
    paso(p.x, p.z, p.dx, p.dz, e.ancho);
  }
  unir(cebras, mat("#f6f6f2"));
  for (const m of ajustes.mobiliario ?? []) {
    const e = porId.get(m.via);
    if (!e) { huerfano(m.via); continue; }
    const p = enEje(e, m.fraccion), o = (e.ancho / 2 + 0.3) * m.lado;
    const x = p.x - p.dz * o, z = p.z + p.dx * o;
    const farola = m.tipo === "farola";
    const obj = new THREE.Mesh(farola ? new THREE.CylinderGeometry(0.07, 0.1, 3.6, 8) : new THREE.BoxGeometry(1.6, 0.5, 0.5), mat(farola ? "#2b2e33" : "#7a4f2a"));
    obj.position.set(x, suelo(x, z) + (farola ? 1.8 : 0.3), z);
    if (!farola) obj.rotation.y = Math.atan2(-p.dz, p.dx);
    mundo.add(obj);
  }

  // --- Árboles (capa opcional) ---
  const datosArboles: { arboles: Arbol[] } = await pedir(`datos/${ine}/arboles.json`).then((r) => r.json())
    .catch(() => ({ arboles: [] }));
  const fuentePilar = agua.elementos.find((e: ElementoAgua) => e.id === "agua/pilar-plaza" && e.x !== undefined);
  const pilar = fuentePilar ? crearPilar(fuentePilar.x!, fuentePilar.z!, fuentePilar.orientacion ?? 0, suelo, mat) : null;
  if (pilar) mundo.add(pilar.grupo);
  // Con LiDAR, un árbol puesto a ojo sobra si hay una copa medida a menos de 4 m.
  const aMano = [...(fuentePilar ? arbolesDelPilar(fuentePilar.x!, fuentePilar.z!, fuentePilar.orientacion ?? 0) : []), ...(ine === "06139" ? [...arbolesDelHostal(), ...arbolesDeLaVieja(), ...arbolesDeExtremadura(), ...arbolesDeLaPiscina(), ...arbolesDePublicos(), ...arbolesDeLaRibera()] : [])]
    .filter((a) => a.id.startsWith("vista/matorral") || !datosArboles.arboles.some((b) => Math.hypot(b.x! - a.x!, b.z! - a.z!) < 4));
  const arboles = crearArboles([...datosArboles.arboles, ...aMano].filter((a) => ine !== "06139" || (!enCauce(a.x!, a.z!) && ![...SIN_ARBOLES_SILO, ...SIN_ARBOLES_NORTE].some((R) => enAnillos([R], a.x!, a.z!)))), cotaEn);
  mundo.add(arboles.grupo);
  const selectorArboles = $<HTMLSelectElement>("arboles");
  selectorArboles.hidden = !datosArboles.arboles.length;
  if (datosArboles.arboles.some((b) => b.fuente === "lidar")) selectorArboles.value = "todos";
  if ([...selectorArboles.options].some((o) => o.value === q.get("arboles"))) selectorArboles.value = q.get("arboles")!;
  arboles.modo(selectorArboles.value as ModoArboles);
  selectorArboles.onchange = () => { arboles.modo(selectorArboles.value as ModoArboles); $("ficha").hidden = true; selectorArboles.blur(); };

  // --- Rótulos ---
  const rotulo = (texto: string, x: number, y: number, z: number, fondo: string) => {
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    g.font = "600 40px system-ui";
    c.width = Math.ceil(g.measureText(texto).width) + 36; c.height = 60;
    g.fillStyle = fondo; g.roundRect(0, 0, c.width, 60, 12); g.fill();
    g.font = "600 40px system-ui"; g.fillStyle = "#fff"; g.textBaseline = "middle"; g.fillText(texto, 18, 31);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, fog: false }));
    s.position.set(x, y, z);
    s.userData.aspecto = c.width / c.height;
    mundo.add(s);
    rotulos.push(s);
  };
  const rotulos: THREE.Sprite[] = [];
  const largo = (e: Eje) => e.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - e.pts[i][0], p[1] - e.pts[i][1]), 0);
  const calles = new Map<string, Eje>();
  for (const e of escena.ejes) if (e.nombre && (!calles.has(e.nombre) || largo(e) > largo(calles.get(e.nombre)!))) calles.set(e.nombre, e);
  calles.forEach((e, nombre) => { const p = enEje(e, 0.5); rotulo(nombre, p.x, suelo(p.x, p.z) + 4.5, p.z, "rgba(30,41,59,.82)"); });
  for (const l of escena.lugares) {
    const nombre = ajustes.lugares?.[l.id]?.nombre ?? l.nombre;
    if (!nombre) continue;
    if (l.sinVerificar) rotulo(`${nombre} (sin verificar)`, l.x, suelo(l.x, l.z) + 8, l.z, "rgba(100,116,139,.9)");
    else rotulo(nombre, l.x, suelo(l.x, l.z) + (ajustes.modelos?.[IGLESIA] && l.clase === "place_of_worship" ? 23 : 10), l.z, "rgba(154,52,18,.9)");
  }

  if (hitos) rotulo("Parque de la Presa", -3070, suelo(-3070, 4280) + 9, 4280, "rgba(22,101,52,.9)");
  for (const e of agua.elementos)
    if (e.x !== undefined) rotulo(e.nombre, e.x, suelo(e.x, e.z!) + (e.modelo === "pila" ? 3.2 : 3.6), e.z!, "rgba(3,105,161,.92)");

  // --- Cámaras y controles ---
  const orbita = new OrbitControls(camara, renderer.domElement);
  orbita.maxPolarAngle = Math.PI * 0.47;
  orbita.screenSpacePanning = false;
  const centro = new THREE.Vector3(escena.inicio.x, suelo(escena.inicio.x, escena.inicio.z), escena.inicio.z);
  const pie = { x: escena.inicio.x, z: escena.inicio.z, rumbo: escena.inicio.rumbo, inclina: 0 };
  const num = (k: string, v: number) => (q.has(k) && Number.isFinite(+q.get(k)!) ? +q.get(k)! : v);
  pie.x = num("x", pie.x); pie.z = num("z", pie.z); pie.rumbo = num("rumbo", pie.rumbo);
  // Para comparar con fotos tomadas en el mismo sitio: altura de los ojos, campo horizontal y cabeceo.
  const ojos = num("ojos", OJOS);
  pie.inclina = (num("inclina", 0) * Math.PI) / 180;
  if (q.has("limpio")) { // solo la escena, para comparar con fotos
    const estilo = document.createElement("style");
    estilo.textContent = "body > *:not(canvas), #minimapa { display: none !important }";
    document.head.append(estilo);
  }
  let aPie = q.get("vista") === "pie";
  if (!aPie) centro.set(pie.x, suelo(pie.x, pie.z), pie.z); // ?x=&z= también centran la vista aérea

  const aerea = () => {
    orbita.target.copy(centro);
    const d = (camara.aspect < 1 ? 1.7 : 1) * (num("d", 700) / 700); // ?d= acerca o aleja
    camara.position.set(centro.x, centro.y + 620 * d, centro.z + 330 * d); // norte arriba
    orbita.update();
  };
  let libre = false; // vuelo pilotado por el usuario
  let alCambiarModo = () => {}; // dejar el coche si se pasa a otra vista
  const modo = (v: boolean) => {
    alCambiarModo();
    aPie = v;
    libre = false;
    document.body.classList.remove("libre");
    $("libre").textContent = "Volar";
    orbita.enabled = !v;
    document.body.classList.toggle("a-pie", v);
    aplicarFoto(v);
    $("ficha").hidden = true;
    $("modo").textContent = v ? "Vista aérea" : "Recorrer a pie";
    if (!v) { document.exitPointerLock?.(); aerea(); }
  };
  $("modo").onclick = () => { const volaba = document.body.classList.contains("volando"); parar(); if (libre) aterrizar(); else modo(volaba ? true : !aPie); $("modo").blur(); };
  const botonFoto = $<HTMLButtonElement>("foto");
  botonFoto.hidden = !orto;
  const pintarBoton = () => (botonFoto.textContent = conFoto ? "Ver maqueta" : "Ver foto aérea");
  botonFoto.onclick = () => { conFoto = !conFoto; pintarBoton(); aplicarFoto(aPie); };
  pintarBoton();

  /** Empuja el círculo del peatón fuera de los muros cercanos. */
  let paredes: [number, number, number, number][] = [];
  const rejilla = new Map<string, number[]>();
  const geometria = (v: keyof typeof obras) => {
    cual = v;
    for (const [k, o] of Object.entries(obras)) for (const m of o.mallas) m.visible = k === v;
    paredes = obras[v].paredes;
    rejilla.clear();
    paredes.forEach(([ax, az, bx, bz], n) => {
    for (let i = Math.floor((Math.min(ax, bx) - 1) / 10); i <= Math.floor((Math.max(ax, bx) + 1) / 10); i++)
      for (let j = Math.floor((Math.min(az, bz) - 1) / 10); j <= Math.floor((Math.max(az, bz) + 1) / 10); j++) {
        const k = `${i},${j}`;
        if (!rejilla.has(k)) rejilla.set(k, []);
        rejilla.get(k)!.push(n);
      }
    });
  };
  geometria(cual);
  const selectorGeometria = $<HTMLSelectElement>("geometria");
  selectorGeometria.value = cual;
  selectorGeometria.onchange = () => { geometria(selectorGeometria.value as keyof typeof obras); $("ficha").hidden = true; selectorGeometria.blur(); };
  // --- Lo que no se atraviesa: se completa al final, cuando existen el coche y los árboles. ---
  let chocarCuerpos = (x: number, z: number, _r: number): [number, number] => [x, z];
  const mover = (dx: number, dz: number) => {
    const pasos = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (RADIO * 0.6))); // subpasos: no atravesar muros
    for (let s = 0; s < pasos; s++) {
      let x = pie.x + dx / pasos, z = pie.z + dz / pasos;
      for (let it = 0; it < 3; it++)
        for (const n of rejilla.get(`${Math.floor(x / 10)},${Math.floor(z / 10)}`) ?? []) {
          const [ax, az, bx, bz] = paredes[n];
          const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
          const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
          const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t, d = Math.hypot(x - cx, z - cz);
          if (d < RADIO && d > 1e-6) { x = cx + ((x - cx) / d) * RADIO; z = cz + ((z - cz) / d) * RADIO; }
        }
      if (alpacas) [x, z] = alpacas.empujar(x, z, RADIO);
      [x, z] = chocarCuerpos(x, z, RADIO);
      if (cotaEn(x, z) === null) return;
      pie.x = x; pie.z = z;
    }
  };

  const teclas = new Set<string>();
  addEventListener("keydown", (e) => { if (e.code.startsWith("Arrow") || (e.code === "Space" && (aPie || libre))) e.preventDefault(); teclas.add(e.code); });
  addEventListener("keyup", (e) => teclas.delete(e.code));
  addEventListener("blur", () => teclas.clear());
  const lienzo = renderer.domElement;
  let arrastre: { id: number; x: number; y: number } | null = null;
  let juego: ReturnType<typeof crearJuego> | null = null; // misiones
  let vaiven = 0; // balanceo de la vista al andar, solo en la misión
  const mirar = (dx: number, dy: number) => {
    const k = 0.0035 * (juego?.sensibilidad ?? 1);
    pie.rumbo -= dx * k;
    pie.inclina = Math.min(1.2, Math.max(-1.2, pie.inclina - dy * k));
  };
  lienzo.addEventListener("pointerdown", (e) => { if (aPie || libre) { arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY }; lienzo.setPointerCapture(e.pointerId); } });
  lienzo.addEventListener("pointermove", (e) => {
    if (!aPie && !libre) return;
    if (document.pointerLockElement === lienzo) mirar(e.movementX, e.movementY);
    else if (arrastre?.id === e.pointerId) { mirar(e.clientX - arrastre.x, e.clientY - arrastre.y); arrastre.x = e.clientX; arrastre.y = e.clientY; }
  });
  const soltar = (e: PointerEvent) => { if (arrastre?.id === e.pointerId) arrastre = null; };
  lienzo.addEventListener("pointerup", soltar);
  lienzo.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("dblclick", () => { if (aPie || libre) lienzo.requestPointerLock?.(); });
  const tactil = { adelante: 0, lado: 0 };
  // Joystick analógico: el desplazamiento del mando respecto al centro da dirección y velocidad.
  const palanca = $("joystick"), mando = $("mando");
  let dedo: number | null = null;
  const inclinar = (e: PointerEvent) => {
    const c = palanca.getBoundingClientRect(), radio = c.width / 2 - mando.offsetWidth / 4;
    let x = (e.clientX - c.left - c.width / 2) / radio, y = (e.clientY - c.top - c.height / 2) / radio;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    mando.style.transform = `translate(${x * radio}px, ${y * radio}px)`;
    const muerta = m < 0.15; // zona muerta para que el pulgar en reposo no ande
    tactil.lado = muerta ? 0 : x;
    tactil.adelante = muerta ? 0 : -y;
  };
  const centrar = (e?: PointerEvent) => {
    if (e && e.pointerId !== dedo) return;
    dedo = null; tactil.adelante = tactil.lado = 0; mando.style.transform = "";
  };
  palanca.onpointerdown = (e) => {
    e.preventDefault(); dedo = e.pointerId;
    try { palanca.setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ }
    inclinar(e);
  };
  palanca.onpointermove = (e) => { if (e.pointerId === dedo) inclinar(e); };
  palanca.onpointerup = palanca.onpointercancel = palanca.onlostpointercapture = centrar;
  palanca.oncontextmenu = (e) => e.preventDefault();
  addEventListener("blur", () => centrar());

  // Un toque corto (sin arrastrar) sobre un edificio muestra de dónde sale su altura.
  const rayo = new THREE.Raycaster(), ficha = $("ficha");
  let toque: { x: number; y: number } | null = null;
  lienzo.addEventListener("pointerdown", (e) => {
    toque = volando === null ? { x: e.clientX, y: e.clientY } : null; // el toque que para el vuelo no hace nada más
    parar();
  });
  lienzo.addEventListener("pointerup", (e) => {
    if (!toque || Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 6) return;
    rayo.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camara);
    // A pie se mira dentro de los grupos (los sitios). Los que cubren calles enteras, no: ahí vale la ficha de la casa.
    const extensos = new Set(["castillo", "fuente", "carretera", "camino"]);
    const seVe = (o: THREE.Object3D | null): boolean => !o || (o.visible && seVe(o.parent));
    const golpe = rayo.intersectObjects([...mundo.children.filter((o) => o instanceof THREE.Mesh), ...arboles.grupo.children, ...capaAgua.grupo.children, ...(barSol ? [barSol.grupo] : []), ...(zonaSilo ? [zonaSilo.grupo] : []), ...(camposanto ? [camposanto.grupo] : []), ...Object.values(hitos ?? {}).map((h) => h.grupo), ...(pilar ? [pilar.grupo] : []),
      ...(obraCalle && obraCalle.grupo.visible && obraCalle.detalle.visible ? obraCalle.tocables : [])]
      .filter((o) => o.visible), aPie)
      .find((g) => seVe(g.object) && !(aPie && g.object.parent !== mundo && extensos.has(g.object.userData.hito as string)));
    ficha.hidden = true;
    if (!golpe || libre || document.pointerLockElement === lienzo) return;
    const punto = golpe.object.userData.agua as ElementoAgua | undefined;
    if (punto) { ficha.replaceChildren(...capaAgua.ficha(punto)); ficha.hidden = false; return; }
    if (golpe.object.userData.barSol && barSol) { ficha.textContent = barSol.ficha; ficha.hidden = false; return; }
    if (golpe.object.userData.pilar && pilar) { ficha.textContent = pilar.ficha; ficha.hidden = false; return; }
    const hito = golpe.object.userData.hito as "gasolinera" | "silo" | "hostal" | "vieja" | "plaza" | "castillo" | "vida" | "piscina" | "consultorio" | "cuartel" | "fuente" | "arroyo" | "garay" | "bares" | "presa" | undefined;
    if ((golpe.object.userData.hito as string) === "trafico" && trafico) { ficha.textContent = trafico.ficha; ficha.hidden = false; return; }
    if ((golpe.object.userData.hito as string) === "camposanto" && camposanto) { ficha.textContent = camposanto.ficha; ficha.hidden = false; return; }
    if ((golpe.object.userData.hito as string) === "zonasilo" && zonaSilo) { ficha.textContent = zonaSilo.ficha; ficha.hidden = false; return; }
    if ((golpe.object.userData.hito as string) === "gente" && gente) { ficha.textContent = gente.ficha; ficha.hidden = false; return; }
    if ((golpe.object.userData.hito as string) === "parada" && bus) { ficha.textContent = bus.ficha; ficha.hidden = false; return; }
    if ((golpe.object.userData.hito as string) === "carretera" && bordes) { ficha.textContent = bordes.ficha; ficha.hidden = false; return; }
    if (hito && hitos) { ficha.textContent = hitos[hito].ficha; ficha.hidden = false; return; }
    const pieza = golpe.object.userData.calle;
    if (pieza && obraCalle) { ficha.textContent = obraCalle.ficha(pieza); ficha.hidden = false; return; }
    const arbol = arboles.en(golpe.object, golpe.instanceId);
    if (arbol) { ficha.textContent = arboles.ficha(arbol); ficha.hidden = false; return; }
    if (!aPie) { bajarCercaDe(golpe.point.x, golpe.point.z); return; }
    // Se avanza 5 cm más allá del impacto para caer dentro de la planta del volumen tocado.
    const p = golpe.point.clone().addScaledVector(rayo.ray.direction, 0.05);
    const b = escena.edificios.find((v) => {
      if (!enAnillos(v.anillos, p.x, p.z)) return false;
      const { base, suelo: mayor } = apoyo(v.anillos, cotaEn);
      // En la envolvente la cota de apoyo es la del cuerpo entero: basta con la posición en planta.
      return cual === "envolvente" || (p.y > base - 0.1 && p.y < mayor + (ajusteDe(v.id, v.edificio)?.altura ?? v.altura) + 0.2);
    });
    if (!b) { // suelo: caminar hasta allí, como en Street View
      if (Math.hypot(golpe.point.x - pie.x, golpe.point.z - pie.z) < 90) destino = { x: golpe.point.x, z: golpe.point.z };
      return;
    }
    const manual = ajusteDe(b.id, b.edificio)?.altura;
    const altura = (manual ?? b.altura).toLocaleString("es-ES");
    const origen = manual !== undefined ? "fijada a mano en los ajustes"
      : b.origenAltura.includes("reserva") ? "ESTIMADA de reserva: el Catastro no indica plantas"
      : b.origenAltura.startsWith("medida") ? `MEDIDA hasta el alero en LiDAR PNOA 2023 (${b.plantas ?? "?"} planta${b.plantas === 1 ? "" : "s"})`
      : `ESTIMADA: ${b.plantas} planta${b.plantas === 1 ? "" : "s"} × ${M.toLocaleString("es-ES")} m`;
    if (cual === "envolvente" && ajustes.modelos?.[b.edificio]) {
      ficha.textContent = `Iglesia: MODELO APROXIMADO, formas y alturas estimadas a ojo. El Catastro solo registra 1 planta (${b.edificio}).`;
      ficha.hidden = false;
      return;
    }
    ficha.textContent = `Altura ${altura} m · ${origen} · Catastro ${b.id}`;
    ficha.hidden = false;
  });

  // Botón de correr: se queda pulsado, para no necesitar un tercer dedo.
  let corre = false;
  const botonCorrer = $<HTMLButtonElement>("correr");
  botonCorrer.onclick = () => { corre = !corre; botonCorrer.setAttribute("aria-pressed", String(corre)); };

  // --- Ir a cualquier calle ---
  let destino: { x: number; z: number } | null = null;
  const ocupado = (x: number, z: number) => cual === "anterior"
    ? escena.edificios.some((v) => enAnillos(v.anillos, x, z))
    : escena.envolventes.some((c) => !(ine === "06139" && sustituido(c)) && c.niveles[0].some((pol) => enAnillos(pol, x, z)))
      || (ine === "06139" && HUELLAS_SILO.some((R) => enAnillos([R], x, z)));
  const colocar = (x: number, z: number, dx: number, dz: number) => {
    pie.x = x; pie.z = z; pie.rumbo = Math.atan2(-dx, -dz); pie.inclina = 0; destino = null;
    if (!aPie) modo(true);
  };
  /** Punto libre de la vía, probando desde el centro hacia los extremos. */
  const irAVia = (e: Eje) => {
    for (const f of [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95]) {
      const p = enEje(e, f);
      if (cotaEn(p.x, p.z) !== null && !ocupado(p.x, p.z)) { colocar(p.x, p.z, p.dx, p.dz); return true; }
    }
    return false;
  };
  const bajarCercaDe = (x: number, z: number) => {
    let mejor: { d: number; x: number; z: number; dx: number; dz: number } | null = null;
    for (const e of escena.ejes)
      for (let f = 0; f <= 1; f += Math.min(0.5, 2 / Math.max(2, largo(e)))) {
        const p = enEje(e, f), d = Math.hypot(p.x - x, p.z - z);
        if (d < (mejor?.d ?? 60) && cotaEn(p.x, p.z) !== null && !ocupado(p.x, p.z)) mejor = { d, ...p };
      }
    if (mejor) colocar(mejor.x, mejor.z, mejor.dx, mejor.dz);
  };
  const selector = $<HTMLSelectElement>("ir");
  for (const nombre of [...calles.keys()].sort((a, b) => a.localeCompare(b, "es"))) selector.add(new Option(nombre, nombre));
  selector.onchange = () => {
    // De las vías con ese nombre, primero la más larga; si está tapada, las siguientes.
    escena.ejes.filter((e) => e.nombre === selector.value).sort((a, b) => largo(b) - largo(a)).some(irAVia);
    selector.value = "";
    selector.blur(); // para que las flechas vuelvan a mover al peatón
  };

  // --- Patrimonio del agua: ir a un elemento, o ver por qué no está situado ---
  const selectorAgua = $<HTMLSelectElement>("agua");
  selectorAgua.hidden = !agua.elementos.length;
  for (const [titulo, lista] of [["Localizados", agua.elementos.filter((e) => e.x !== undefined)], ["Pendientes de ubicar", agua.elementos.filter((e) => e.x === undefined)]] as const) {
    const g = document.createElement("optgroup");
    g.label = titulo;
    g.append(...lista.map((e) => new Option(e.nombre, e.id)));
    if (lista.length) selectorAgua.append(g);
  }
  const irAAgua = (id: string) => {
    const e = agua.elementos.find((v) => v.id === id);
    if (!e) return;
    parar();
    if (e.x !== undefined) { // a 7 m, por el lado que esté libre, mirando hacia él
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const x = e.x + dx * 7, z = e.z! + dz * 7;
        if (cotaEn(x, z) !== null && !ocupado(x, z)) { colocar(x, z, -dx, -dz); pie.inclina = -0.12; break; }
      }
    }
    ficha.replaceChildren(...capaAgua.ficha(e));
    ficha.hidden = false;
  };
  // --- Recorrido guiado ---
  let cerrarRecorrido = () => {}; // al subir al coche: taparía el salpicadero
  let autoRecorrido = () => {}; // ?recorrido=1: se lanza cuando todo está montado
  if (ine === "06139") {
    const recorrido = crearRecorrido(PARADAS_06139, (p) => {
      parar();
      alCambiarModo(); // si se iba en coche, se baja
      colocar(p.x, p.z, p.mira[0] - p.x, p.mira[1] - p.z);
      ficha.hidden = true;
    });
    const boton = $("guiado");
    boton.hidden = false;
    cerrarRecorrido = recorrido.cerrar;
    boton.onclick = () => { boton.blur(); recorrido.empezar(); };
    if (q.get("recorrido") === "1") autoRecorrido = recorrido.empezar;
  }

  selectorAgua.onchange = () => { irAAgua(selectorAgua.value); selectorAgua.value = ""; selectorAgua.blur(); };

  // --- Cabecera plegable (plegada de inicio en pantallas estrechas) ---
  const plegar = (v: boolean) => {
    $("cabecera").classList.toggle("plegada", v);
    $("menu").setAttribute("aria-expanded", String(!v));
  };
  // Ocultar la barra entera (tecla M o ?menu=0); los créditos se quedan, por las licencias.
  const sinMenu = (v?: boolean) => document.body.classList.toggle("sin-menu", v);
  $("ocultar").onclick = () => sinMenu(true);
  $("mostrar").onclick = () => sinMenu(false);
  addEventListener("keydown", (e) => { if (e.code === "KeyM" && !e.repeat && !e.ctrlKey && !e.metaKey) sinMenu(); });
  if (q.get("menu") === "0") sinMenu(true);
  $("menu").onclick = () => plegar(!$("cabecera").classList.contains("plegada"));
  plegar(innerWidth < 600);

  // --- Vuelo virtual ---
  const paradas: Parada[] = (() => {
    const c = escena.inicio, templo = escena.lugares.find((l) => l.clase === "place_of_worship") ?? c;
    const barrio = calles.get("Calle Primera del Castillo");
    const b = barrio ? enEje(barrio, 0.5) : c;
    const sobre = (o: { x: number; z: number }, dx: number, alto: number, dz: number, texto: string, s: number): Parada =>
      ({ p: [o.x + dx, alto, o.z + dz], m: [o.x, 4, o.z], s, texto });
    const iglesiaTxt = "Iglesia de Nuestra Señora de la Asunción";
    return [
      sobre(c, 0, 420, 420, escena.nombre, 0),
      sobre(c, 260, 190, 230, escena.nombre, 7),
      sobre(c, 90, 55, 90, "Plaza de España", 7),
      sobre(templo, 0, 26, 62, iglesiaTxt, 6),
      sobre(templo, 55, 30, 5, iglesiaTxt, 6),
      sobre(templo, 5, 34, -55, iglesiaTxt, 6),
      sobre(templo, -52, 30, 0, iglesiaTxt, 6),
      sobre(templo, -30, 28, 48, iglesiaTxt, 5),
      sobre(b, 45, 40, 60, "Calles del Castillo", 7),
      sobre(b, -90, 55, 20, "Calles del Castillo", 6),
      sobre(c, 0, 300, 330, escena.nombre, 9),
    ];
  })();
  const vuelo = crearVuelo(paradas, suelo);
  let volando: number | null = null; // segundos de vuelo transcurridos
  const botonVuelo = $<HTMLButtonElement>("vuelo");
  const volar = () => {
    if (aPie || libre) modo(false);
    volando = 0;
    orbita.enabled = false;
    aplicarFoto(true); // a baja altura las calzadas se ven mejor que la foto sola
    document.body.classList.add("volando");
    botonVuelo.textContent = "Parar vuelo";
  };
  /** Deja la cámara donde está para seguir explorando desde ahí. */
  const parar = () => {
    if (volando === null) return;
    volando = null;
    orbita.enabled = true;
    orbita.target.copy(vuelo.objetivo);
    aplicarFoto(false);
    document.body.classList.remove("volando");
    botonVuelo.textContent = "Vuelo virtual";
    $("calle").textContent = "";
  };
  botonVuelo.onclick = () => (volando === null ? volar() : parar());
  addEventListener("keydown", (e) => { if (e.code === "Escape") parar(); });

  // --- Volar libremente ---
  let alto = 0; // altura pedida (y de la escena); nunca se baja por debajo de los tejados
  const subida = { arriba: false, abajo: false };
  /** Altura mínima en un punto: sobre el suelo en la calle, sobre la cubierta encima de un edificio. */
  const piso = (x: number, z: number) => {
    const n = escena.envolventes.findIndex((c) => c.niveles[0].some((pol) => enAnillos(pol, x, z)));
    if (n < 0) return suelo(x, z) + 3;
    const c = escena.envolventes[n];
    return apoyos[n].suelo + (ajustes.modelos?.[c.edificio] ? 23 : c.alturas[c.alturas.length - 1] + 2); // 23 m: la torre
  };
  const despegar = () => {
    parar();
    let altura = suelo(pie.x, pie.z) + 25;
    if (!aPie) { // desde la vista aérea: sobre el punto mirado y con el mismo rumbo
      const d = camara.getWorldDirection(new THREE.Vector3());
      pie.x = orbita.target.x; pie.z = orbita.target.z;
      pie.rumbo = Math.atan2(-d.x, -d.z);
      altura = suelo(pie.x, pie.z) + 60;
    }
    modo(false);
    libre = true;
    alto = altura;
    pie.inclina = -0.35;
    destino = null;
    orbita.enabled = false;
    aplicarFoto(true);
    camara.position.set(pie.x, alto, pie.z);
    document.body.classList.add("libre");
    $("libre").textContent = "Vista aérea";
    $("modo").textContent = "Aterrizar";
  };
  const aterrizar = () => {
    const { x, z } = pie;
    if (ocupado(x, z)) bajarCercaDe(x, z); // encima de una casa: a la calle más cercana
    pie.inclina = 0;
    modo(true);
  };
  $("libre").onclick = () => (libre ? modo(false) : despegar());
  for (const [id, k] of [["subir", "arriba"], ["bajar", "abajo"]] as const) {
    const b = $<HTMLButtonElement>(id);
    b.onpointerdown = (e) => { e.preventDefault(); subida[k] = true; };
    b.onpointerup = b.onpointerleave = b.onpointercancel = () => (subida[k] = false);
    b.oncontextmenu = (e) => e.preventDefault();
  }
  addEventListener("blur", () => (subida.arriba = subida.abajo = false));

  const ajustar = () => {
    if (renderer.xr.isPresenting) return;
    renderer.setSize(innerWidth, innerHeight);
    document.documentElement.style.setProperty("--pie-creditos", `${$("creditos").offsetHeight + 12}px`);
    camara.aspect = innerWidth / innerHeight;
    if (q.has("fovh")) camara.fov = (2 * Math.atan(Math.tan((Number(q.get("fovh")) * Math.PI) / 360) / camara.aspect) * 180) / Math.PI;
    camara.updateProjectionMatrix();
  };
  addEventListener("resize", ajustar);
  // Minimapa: arriba a la derecha; si la cabecera llega hasta ahí, justo debajo.
  const lienzoMapa = $<HTMLCanvasElement>("minimapa");
  const minimapa = crearMinimapa(escena, lienzoMapa, IGLESIA, ine === "06139");
  const colocarMapa = () => {
    const cab = $("cabecera").getBoundingClientRect(), lado = Math.min(160, Math.max(96, Math.min(innerWidth, innerHeight) * 0.26));
    const arriba = cab.right + 8 > innerWidth - lado - 10 ? cab.bottom + 8 : 10;
    document.documentElement.style.setProperty("--mapa-arriba", `${arriba}px`);
    // Con el menú abierto en pantallas bajas no queda sitio sin tapar los botones.
    lienzoMapa.style.visibility = arriba + lado > innerHeight * 0.66 && !lienzoMapa.classList.contains("grande") ? "hidden" : "";
  };
  lienzoMapa.onclick = () => { lienzoMapa.setAttribute("aria-pressed", String(lienzoMapa.classList.toggle("grande"))); colocarMapa(); };
  new ResizeObserver(colocarMapa).observe($("cabecera"));
  addEventListener("resize", colocarMapa);
  ajustar();
  aerea();
  modo(aPie);
  if (q.get("vuelo") === "1") volar();
  requestAnimationFrame(ajustar); // cuando los créditos ya ocupan su alto real
  $("titulo").textContent = escena.nombre;
  const enlaces: [RegExp, string][] = [[/OpenStreetMap/, "https://www.openstreetmap.org/copyright"],
    [/IGN/, "https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf"],
    [/PNOA/, "https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf"],
    [/Overture/, "https://docs.overturemaps.org/attribution/"],
    [/Poly Pizza/, "https://poly.pizza/bundle/Ultimate-Modular-Women-Pack-aCBDXDdTNN"],
    [/Catastro/, "https://www.catastro.hacienda.gob.es/webinspire/documentos/Licencia.pdf"]];
  if (ine === "06139") escena.creditos.push("Ultimate Modular Women Pack · Quaternius [CC-BY] vía Poly Pizza");
  $("creditos").replaceChildren(...escena.creditos.flatMap((texto, i) => {
    const a = document.createElement("a");
    a.textContent = texto; a.target = "_blank"; a.rel = "noopener";
    a.href = enlaces.find(([r]) => r.test(texto))?.[1] ?? "#";
    return i ? [" · ", a] : [a];
  }));

  // Los modelos quietos se agrupan por material y zona: muchas menos llamadas de dibujo. ?lotes=0 lo quita.
  const lotes = q.get("lotes") !== "0" ? agrupar([...Object.entries(hitos ?? {}).filter(([k]) => k !== "vida").map(([, h]) => h.grupo), ...(esQuest ? [capaAgua.grupo] : []), ...(bordes ? [bordes.grupo] : []), ...(barSol ? [barSol.grupo] : []), ...(pilar ? [pilar.grupo] : []), ...(zonaSilo ? [zonaSilo.grupo] : []), ...(camposanto ? [camposanto.grupo] : []), ...(callejon ? [callejon.grupo] : []), ...(tapias ? [tapias.grupo] : [])]) : null;
  if (lotes) console.log(`[lotes] ${lotes.antes} mallas agrupadas en ${lotes.despues}`);

  // Acabado de superficies (ruido, relieve, rugosidad y oclusión); ?detalle=0 lo quita.
  if (q.get("detalle") !== "0") {
    const t = escena.terreno;
    aplicarDetalle(mundo, { x0: t.x0, z0: t.z0, ancho: (t.ancho - 1) * t.paso, fondo: (t.alto - 1) * t.paso }, suelo, escena.envolventes);
  }
  // Día y noche: el control de la cabecera o ?hora=22.
  // Sombras del sol; ?sombras=0 las quita. En las Quest no se hacen.
  const sombras = !esQuest && q.get("sombras") !== "0" ? crearSombras({
    renderer, mundo, sol, apoyos, arboles: arboles.todos, suelo,
    volumenes: escena.envolventes.map((v) => (v.edificio === EDIFICIO_PARADA || (modeloIglesia >= 0 && v.edificio === IGLESIA) ? { ...v, niveles: [] } : v)),
  }) : null;
  const noche = crearNoche(mundo, cielo, ambiente, sol, suelo, esQuest, aGrados(rej, escena.geo, TORRE.x, TORRE.z), !!sombras);
  const deslizador = $<HTMLInputElement>("hora"), calendario = $<HTMLInputElement>("fecha");
  const hoy = new Date(), pad = (v: number) => String(v).padStart(2, "0");
  const fechaPedida = q.get("fecha") ?? "";
  calendario.value = /^\d{4}-\d\d-\d\d$/.test(fechaPedida) ? fechaPedida : "";
  const fechaDeHoy = `${hoy.getFullYear()}-${pad(hoy.getMonth() + 1)}-${pad(hoy.getDate())}`;
  if (!calendario.value) calendario.value = fechaDeHoy;
  let horaActual = Number(deslizador.value), sinRepintar = 0, ultimoTic = performance.now(), aviso = 0;
  const repintarHora = () => {
    const minutos = Math.floor(horaActual * 60 + 1e-6);
    $("hora-texto").textContent = `${Math.floor(minutos / 60) % 24}:${pad(minutos % 60)}`;
    noche.poner(horaActual, calendario.value || fechaDeHoy);
  };
  const fijarHora = (h: number) => {
    horaActual = h;
    deslizador.value = String(h);
    repintarHora();
  };
  /** Las campanas de la torre, atenuadas y retrasadas según lo lejos que se esté. */
  const tocar = (hora: number) => {
    const ojo = renderer.xr.isPresenting ? renderer.xr.getCamera() : camara;
    const dx = TORRE.x - ojo.matrixWorld.elements[12], dz = TORRE.z - ojo.matrixWorld.elements[14], d = Math.hypot(dx, dz);
    const lado = (dx * ojo.matrixWorld.elements[0] + dz * ojo.matrixWorld.elements[2]) / Math.max(d, 1);
    sonido.campanadas(hora % 12 || 12, Math.min(0.5, Math.max(0.06, 25 / (d + 30))), Math.max(-1, Math.min(1, lado)), d / 343);
  };
  /** El reloj de la escena anda a la velocidad real desde la hora elegida; ?pausa lo para. */
  const andarReloj = () => {
    const ahora = performance.now(), dt = (ahora - ultimoTic) / 1000;
    ultimoTic = ahora;
    if (q.has("pausa")) return;
    const antes = horaActual;
    horaActual = (horaActual + dt / 3600) % 24;
    if (Math.floor(antes) !== Math.floor(horaActual) && dt < 5) tocar(Math.floor(horaActual));
    if ((sinRepintar += dt) > 10) { sinRepintar = 0; deslizador.value = String(horaActual); repintarHora(); }
  };
  deslizador.addEventListener("input", () => fijarHora(Number(deslizador.value)));
  deslizador.addEventListener("change", () => { // al soltar en una hora en punto, la da
    clearTimeout(aviso);
    const h = Number(deslizador.value);
    if (Number.isInteger(h)) aviso = window.setTimeout(() => tocar(h), 600);
  });
  calendario.addEventListener("change", () => { repintarHora(); calendario.blur(); });
  fijarHora(q.has("hora") ? Math.min(24, Math.max(0, Number(q.get("hora")) || 0)) : horaActual);
  // Tiempo atmosférico: el selector de la cabecera o ?tiempo=despejado|nublado|lluvia|tormenta.
  const rumboViento = ((cfgAmbiente?.viento.hacia ?? 110) * Math.PI) / 180;
  // Rayos de sol (luz volumétrica); ?volumen=0 los quita.
  const rayos = !esQuest && q.get("volumen") !== "0" ? crearRayos(renderer, crearSiluetas({
    suelos: mundo.children.flatMap((o) => (o instanceof THREE.Mesh && (o.material === matTerreno || suelosExtra.some((e) => e.m === o.material)) ? [o.geometry] : [])),
    volumenes: escena.envolventes.map((v) => (v.edificio === EDIFICIO_PARADA ? { ...v, niveles: [] } : v)), apoyos, arboles: arboles.todos, suelo,
  })) : null;
  const tiempo = crearTiempo({
    mundo, ligero: esQuest, hacia: new THREE.Vector2(Math.sin(rumboViento), -Math.cos(rumboViento)),
    repintar: repintarHora, trueno: sonido.trueno,
  });
  const selectorTiempo = $<HTMLSelectElement>("tiempo");
  const fijarTiempo = (t: Tiempo, yaMismo = false) => { selectorTiempo.value = t; tiempo.poner(t, yaMismo); };
  selectorTiempo.addEventListener("change", () => { fijarTiempo(selectorTiempo.value as Tiempo); selectorTiempo.blur(); });
  const pedido = q.get("tiempo");
  if (esTiempo(pedido)) fijarTiempo(pedido, true);
  const reloj = new THREE.Clock(), brinco = crearSalto();
  const trigo = cfgAmbiente?.trigo?.activo && orto && q.get("trigo") !== "0" ? crearTrigo({
    config: cfgAmbiente.trigo, rejilla: rej, foto: orto.image as CanvasImageSource, suelo, ejes: escena.ejes, arboles: arboles.todos, enCauce,
    casas: escena.envolventes.flatMap((c) => c.niveles[0].map((pol) => pol[0])), ligero: esQuest,
  }) : null;
  if (trigo) { mundo.add(trigo.matas, trigo.campo); trigo.tenir(matTerreno); }
  const esCampo = (x: number, z: number) => cotaEn(x, z) !== null && !enCasa(x, z) && !enCauce(x, z) && !calleEn(escena.ejes, x, z, 1.5) && alturaPisable(x, z) - suelo(x, z) < 0.01;
  // Geometría generada y relieve del campo; ?relieve=0 los quita.
  const conRelieve = q.get("relieve") !== "0";
  if (conRelieve) mundo.add(crearColinas({ cotaEn, ligero: esQuest, zonas: [rej, ...agua.tramos.filter((t) => t.z0 < rej.z0 + (rej.alto - 1) * rej.paso + 50 && t.z0 > rej.z0)]
    .map((t) => ({ x0: t.x0, z0: t.z0, x1: t.x0 + (t.ancho - 1) * t.paso, z1: t.z0 + (t.alto - 1) * t.paso })) }));
  const labranza = conRelieve && trigo ? crearCampo({
    suelo, abierto: (x, z) => trigo.abierto(x, z) && esCampo(x, z), sembrado: trigo.es, terreno: matTerreno, uv: conOrto, ligero: esQuest,
  }) : null;
  if (labranza) mundo.add(labranza.grupo);
  const ambienteVivo = cfgAmbiente ? crearAmbiente({
    config: cfgAmbiente, mundo, suelo, nubes, arboles,
    cajas: escena.envolventes.flatMap((c, n) => c.niveles.map((pol, k) => ({
      anillos: pol.flat(), techo: apoyos[n].suelo + (ajusteDe(c.edificio, c.edificio)?.altura ?? c.alturas[k]) }))),
    campo: esCampo,
    matas: (hitos?.arroyo.grupo.children ?? []).filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh),
    cantar: sonido.cantar, altas: [trigo?.material, hitos?.presa.canas],
  }) : null;
  if (ambienteVivo) mundo.add(ambienteVivo.grupo);
  let adelanto = ambienteVivo ? Number(q.get("t")) || 0 : 0;
  const mirada = new THREE.Vector3();
  // --- VR ---
  const arbolado = recortarInstancias(arboles.grupo);
  let piePrevio = { ...pie };
  // --- Conducir ---
  const miCoche = crearCoche({
    material: mat, modelos: modelos ?? fabrica(mat), suelo: alturaPisable, dentro: (x, z) => cotaEn(x, z) !== null,
    paredes: (x, z) => (rejilla.get(`${Math.floor(x / 10)},${Math.floor(z / 10)}`) ?? []).map((n) => paredes[n]),
    empujar: (x, z, r) => chocarCuerpos(...(alpacas?.empujar(x, z, r) ?? [x, z]), r), ejes: escena.ejes,
  });
  mundo.add(miCoche.grupo);
  const botonCoche = document.createElement("button");
  botonCoche.id = "conducir"; botonCoche.type = "button"; botonCoche.textContent = "🚗 Conducir";
  document.body.appendChild(botonCoche);
  let persecucion = false;
  const subirAlCoche = () => {
    cerrarRecorrido();
    const enVR = vr.activo;
    if (!enVR && !aPie) modo(true);
    const c = enVR ? vr.cabeza() : pie, d = enVR ? vr.ojo.getWorldDirection(new THREE.Vector3()) : null;
    miCoche.subir(c.x, c.z, d ? Math.atan2(-d.x, -d.z) : pie.rumbo);
    miCoche.ver(true);
    rotularMarcha();
    persecucion = false; destino = null;
    pie.rumbo = miCoche.estado.rumbo; pie.inclina = 0;
    botonCoche.textContent = "Bajar del coche";
    document.body.classList.add("conduciendo");
  };
  const bajarDelCoche = () => {
    const p = miCoche.puerta(), f = miCoche.estado.rumbo;
    miCoche.bajar();
    const sitio = ocupado(p.x, p.z) ? miCoche.estado : p;
    pie.x = sitio.x; pie.z = sitio.z; pie.rumbo = f;
    if (vr.activo) vr.situar({ x: sitio.x, z: sitio.z, mirando: [sitio.x - Math.sin(f) * 10, sitio.z - Math.cos(f) * 10] });
    else camara.position.set(sitio.x, alturaPisable(sitio.x, sitio.z) + 1.65, sitio.z);
    botonCoche.textContent = "🚗 Conducir"; document.body.classList.remove("conduciendo");
  };
  // Pedales en pantalla (se ven solo al volante): se mantienen pulsados; admiten dos dedos a la vez.
  const pedales = { acelerar: 0, frenar: 0 };
  const boton = (id: string, texto: string) => {
    const b = document.createElement("button");
    b.id = id; b.type = "button"; b.textContent = texto; b.className = "coche";
    b.oncontextmenu = (e) => e.preventDefault();
    document.body.appendChild(b);
    return b;
  };
  for (const [id, texto] of [["acelerar", "Gas"], ["frenar", "Freno"]] as const) {
    const b = boton(id, texto);
    b.onpointerdown = (e) => {
      e.preventDefault(); pedales[id] = 1;
      try { b.setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ }
    };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { pedales[id] = 0; };
  }
  addEventListener("blur", () => { pedales.acelerar = pedales.frenar = 0; });
  const botonMarcha = boton("marcha", "");
  const rotularMarcha = () => { botonMarcha.textContent = miCoche.atras ? "Marcha: R" : "Marcha: D"; botonMarcha.setAttribute("aria-pressed", String(miCoche.atras)); };
  const cambiarMarcha = () => { miCoche.cambiarMarcha(); rotularMarcha(); };
  botonMarcha.onclick = () => { botonMarcha.blur(); cambiarMarcha(); };
  addEventListener("keydown", (e) => { if (e.code === "KeyR" && miCoche.activo && !vr.activo && !e.repeat) cambiarMarcha(); });
  // Cuerpos de los demás: coches, camiones y personas donde estén en cada momento; muebles y troncos, fijos.
  const cuerpo = (o: Ocupante["o"], tipo: Ocupante["tipo"]): Solido[] => {
    const { x, z } = o.position, giro = o.rotation.y;
    if (tipo === "persona") return [{ x, z, r: 0.3 }];
    if (tipo === "cabeza") return vehiculo(x, z, giro, -1.1, 4.1, 2.45);
    if (tipo === "remolque") return vehiculo(x, z, giro, -2.4, 7.2, 2.5);
    const t = TIPOS[tipo], cola = (t.largo - t.batalla) / 2; // origen en el eje trasero
    return vehiculo(x, z, giro, -cola, t.largo - cola, t.ancho);
  };
  const muebles = (ine === "06139" ? MUEBLES : []).map(([x, z, r]) => ({ x, z, r }));
  let arbolesDe: unknown = null, fijosCerca = rejillaSolidos(muebles);
  chocarCuerpos = (x, z, r) => {
    if (arbolesDe !== arboles.visibles) { // cambia al elegir qué árboles se ven
      arbolesDe = arboles.visibles;
      fijosCerca = rejillaSolidos([...muebles, ...arboles.visibles.filter((a) => !a.id.includes("matorral")).map((a) => ({ x: a.x!, z: a.z!, r: 0.2 }))]);
    }
    const ocupantes: Ocupante[] = [...(hitos?.vida.solidos() ?? []), ...(gente?.solidos() ?? []), ...(trafico?.solidos() ?? []), ...(vecindario?.solidos() ?? [])];
    const moviles = ocupantes
      .filter(({ o }) => Math.abs(o.position.x - x) < 14 && Math.abs(o.position.z - z) < 14)
      .flatMap(({ o, tipo }) => cuerpo(o, tipo));
    if (!miCoche.activo && miCoche.grupo.visible) moviles.push(...cuerpo(miCoche.grupo, "turismo")); // aparcado
    [x, z] = apartar(x, z, r, moviles);
    return apartar(x, z, r, fijosCerca(x, z));
  };
  /** Lo que ocupa el coche del visitante, para que los demás se paren en vez de atravesarlo. */
  const miHueco = (): [number, number][] => (miCoche.grupo.visible ? cuerpo(miCoche.grupo, "turismo").map((s): [number, number] => [s.x, s.z]) : []);
  alCambiarModo = () => { if (miCoche.activo && !vr.activo) { miCoche.bajar(); botonCoche.textContent = "🚗 Conducir"; document.body.classList.remove("conduciendo"); } };
  // Mientras se conduce, «Correr» no pinta nada.
  botonCoche.onclick = () => { botonCoche.blur(); if (miCoche.activo) bajarDelCoche(); else subirAlCoche(); };
  addEventListener("keydown", (e) => { if (e.code === "KeyC" && miCoche.activo && !e.repeat) { persecucion = !persecucion; miCoche.ver(!persecucion); } });

  const vr = crearVR({
    renderer, mundo, simular: q.get("vr") === "sim", medir: q.has("medir"),
    // Un enlace a un sitio concreto (?x=&z=&rumbo=) hace que la VR empiece allí; si no, en la plaza.
    inicio: q.has("x") && q.has("z") ? (() => {
      const x = Number(q.get("x")), z = Number(q.get("z")), r = Number(q.get("rumbo")) || 0;
      return { x, z, mirando: [x - Math.sin(r) * 10, z - Math.cos(r) * 10] as [number, number] };
    })() : PLAZA_VR,
    terreno: {
      cota: cotaEn, apoyo: alturaPisable, ocupado,
      paredes: (x, z) => (rejilla.get(`${Math.floor(x / 10)},${Math.floor(z / 10)}`) ?? []).map((n) => paredes[n]),
      muebles: ine === "06139" ? MUEBLES : [],
    },
    calle: (x, z) => {
      const via = calleEn(escena.ejes, x, z), portal = via && portalEn(escena.direcciones, via, x, z);
      return via ? (portal ? `${via}, ${portal}` : via) : "";
    },
    andar: (desde, dx, dz) => { pie.x = desde.x; pie.z = desde.z; mover(dx, dz); return { x: pie.x, z: pie.z }; },
    // Menú de acciones dentro del visor (botón B / Y, o pulgar y anular).
    cosas: alpacas ?? undefined,
    coche: miCoche,
    acciones: [
      ...(ine === "06139" ? ([["Plaza", 0, 0, 0], ["Iglesia", -3402, 4363, 0.25], ["Bar Sol", -3480, 4107, 0.655], ["Lagartino", -3669, 4252, 0.645], ["Piscina", -3491.3, 4213, 0.9], ["Vieja Escuela", -3808.5, 4591, 1.45], ["Pádel", -3303, 4062, 0.35], ["Trigal", -3262, 4215, 2.36], ["Fútbol", -3501, 3962, -1.55], ["Cementerio", -3636, 3742, 1.74]] as const)
        .map(([texto, x, z, r]) => ({ texto, ir: texto === "Plaza" ? PLAZA_VR : { x, z, mirando: [x - Math.sin(r) * 10, z - Math.cos(r) * 10] as [number, number] } })) : []),
      { texto: "Coche", hacer: () => (miCoche.activo ? bajarDelCoche() : subirAlCoche()) },
      { texto: "Día / noche", hacer: () => fijarHora(Number(deslizador.value) >= 8 && Number(deslizador.value) < 19 ? 22 : 12) },
      { texto: "Tiempo", hacer: () => { const orden: Tiempo[] = ["despejado", "nublado", "lluvia", "tormenta"]; fijarTiempo(orden[(orden.indexOf(tiempo.actual) + 1) % 4]); } },
      { texto: "Sonido", hacer: () => botonSonido.click() },
    ],
    alEntrar: () => { piePrevio = { ...pie }; destino = null; parar(); aplicarFoto(true); document.body.classList.add("en-vr"); }, // suelo y calzadas de a pie
    alSalir: (resumen) => {
      if (miCoche.activo) { miCoche.bajar(); botonCoche.textContent = "🚗 Conducir"; document.body.classList.remove("conduciendo"); }
      arbolado.restaurar();
      Object.assign(pie, piePrevio);
      document.body.classList.remove("en-vr");
      ajustar();
      aplicarFoto(aPie || libre);
      if (resumen) { ficha.textContent = `Última medida en VR: ${resumen}`; ficha.hidden = false; }
    },
  });
  const giroVR = $<HTMLSelectElement>("giro-vr");
  giroVR.value = String(vr.angulo);
  giroVR.onchange = () => { vr.fijarAngulo(Number(giroVR.value)); giroVR.blur(); };
  $<HTMLInputElement>("marcha-vr").onchange = (e) => vr.fijarContinua((e.target as HTMLInputElement).checked);
  if (q.has("coche")) subirAlCoche(); // enlace que empieza al volante
  let cargado = false;
  // Mando de consola: se lee en cada fotograma, fuera de VR (allí mandan los del visor).
  const leerMando = crearMando();
  let consola: ReturnType<typeof leerMando> = null;
  const atenderMando = (dt: number) => {
    consola = vr.activo ? null : leerMando(navigator.getGamepads?.() ?? []);
    document.body.classList.toggle("con-mando", !!consola);
    if (!consola) return;
    const p = consola, pulsar = (id: string) => $(id).click(), alVolante = miCoche.activo && aPie && !libre && volando === null;
    if (volando !== null) { if (p.nuevo(BOTON.a) || p.nuevo(BOTON.b)) parar(); return; }
    if (p.nuevo(BOTON.menu)) sinMenu();
    if (p.nuevo(BOTON.vista)) lienzoMapa.click();
    if (juego?.activa) { // en una misión: X actúa, RB enseña la foto; sin vuelo ni relojes
      if (p.nuevo(BOTON.x)) juego.interactuar();
      if (p.nuevo(BOTON.rb)) juego.verFoto();
      if (alVolante) { if (p.nuevo(BOTON.b) || p.nuevo(BOTON.lb)) cambiarMarcha(); }
      else if (p.nuevo(BOTON.a)) brinco.saltar();
      mirar(p.giroX * 750 * dt, p.giroY * 550 * dt);
      return;
    }
    if (p.nuevo(BOTON.y)) pulsar("conducir");
    if (p.nuevo(BOTON.arriba)) {
      const opciones = [...selectorTiempo.options].map((o) => o.value);
      fijarTiempo(opciones[(opciones.indexOf(selectorTiempo.value) + 1) % opciones.length] as Tiempo);
    }
    if (p.nuevo(BOTON.abajo) && !alVolante) pulsar("libre");
    if (p.nuevo(BOTON.izquierda)) fijarHora((Math.ceil(horaActual) + 23) % 24);
    if (p.nuevo(BOTON.derecha)) fijarHora((Math.floor(horaActual) + 1) % 24);
    if (alVolante) {
      if (p.nuevo(BOTON.b) || p.nuevo(BOTON.lb)) cambiarMarcha();
      if (p.nuevo(BOTON.x)) { persecucion = !persecucion; miCoche.ver(!persecucion); }
    } else if (p.nuevo(BOTON.b) || p.nuevo(BOTON.palancaIzq)) pulsar("correr");
    if (aPie || libre) {
      if (aPie && !libre && !alVolante && p.nuevo(BOTON.a)) brinco.saltar();
      mirar(p.giroX * 750 * dt, p.giroY * 550 * dt); // `mirar` cuenta en píxeles de arrastre
    } else {
      // Vista aérea: la izquierda desplaza, la derecha gira y acerca, A baja a la calle.
      if (p.nuevo(BOTON.a)) pulsar("modo");
      const desde = camara.position.clone().sub(orbita.target), paso = desde.length() * 0.7 * dt;
      const frente = new THREE.Vector3(-desde.x, 0, -desde.z).normalize();
      const salto = frente.clone().multiplyScalar(p.adelante * paso).addScaledVector(new THREE.Vector3(-frente.z, 0, frente.x), p.lado * paso);
      orbita.target.add(salto);
      desde.applyAxisAngle(new THREE.Vector3(0, 1, 0), -p.giroX * 1.6 * dt);
      desde.setLength(THREE.MathUtils.clamp(desde.length() * (1 + p.giroY * 1.2 * dt), 25, 1500));
      camara.position.copy(orbita.target).add(desde);
    }
  };
  renderer.setAnimationLoop((ahora: number) => {
    if (q.has("captura")) { document.getElementById("cargando")?.remove(); avisarVisto(); } // las capturas, sin cargador
    if (!cargado) { // el pueblo se ve a partir del siguiente fotograma
      cargado = true;
      requestAnimationFrame(() => { clearInterval(progreso); const c = document.getElementById("cargando"); c?.classList.add("listo"); avisarVisto(); setTimeout(() => c?.remove(), 600); });
    }
    const dt = Math.min(reloj.getDelta(), 0.05);
    atenderMando(dt);
    const enVR = vr.activo;
    if (enVR) {
      vr.actualizar(dt, ahora);
    } else if (volando !== null) {
      volando += dt;
      const texto = vuelo.mover(camara, volando);
      if (texto === null) parar();
      else if ($("calle").textContent !== texto) $("calle").textContent = texto;
      $("estado").textContent = "Toca la pantalla para parar";
    } else if (libre) {
      const k = (...c: string[]) => (c.some((x) => teclas.has(x)) ? 1 : 0);
      const ad = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + tactil.adelante + (consola?.adelante ?? 0);
      const la = k("KeyD") - k("KeyA") + tactil.lado + (consola?.lado ?? 0);
      const sube = (subida.arriba || k("Space") || consola?.pulsado(BOTON.rb) ? 1 : 0) - (subida.abajo || k("KeyC") || consola?.pulsado(BOTON.lb) ? 1 : 0);
      const rapido = corre || k("ShiftLeft", "ShiftRight") ? 2.5 : 1;
      pie.rumbo += (k("ArrowLeft", "KeyQ") - k("ArrowRight", "KeyE")) * 1.8 * dt;
      const v = (20 * rapido * dt) / Math.max(1, Math.hypot(ad, la));
      const sx = -Math.sin(pie.rumbo), sz = -Math.cos(pie.rumbo);
      const x = pie.x + (sx * ad - sz * la) * v, z = pie.z + (sz * ad + sx * la) * v;
      if (cotaEn(x, z) !== null) { pie.x = x; pie.z = z; } // sin salirse del terreno
      const minimo = piso(pie.x, pie.z);
      if (sube) alto = Math.min(suelo(pie.x, pie.z) + 500, Math.max(minimo, alto) + sube * 15 * rapido * dt);
      const y = camara.position.y;
      camara.position.set(pie.x, y + (Math.max(alto, minimo) - y) * Math.min(1, dt * 6), pie.z); // sin saltos al pasar sobre casas
      camara.rotation.set(pie.inclina, pie.rumbo, 0, "YXZ");
      const via = calleEn(escena.ejes, pie.x, pie.z, 25) ?? "";
      if ($("calle").textContent !== via) $("calle").textContent = via;
      $("estado").textContent = `Volando a ${Math.round(camara.position.y - suelo(pie.x, pie.z))} m`;
    } else if (miCoche.activo && aPie) {
      const k = (...c: string[]) => (c.some((x) => teclas.has(x)) ? 1 : 0);
      // Acelerador según la marcha; S frena y, parado, va hacia atrás. Espacio y el pedal de freno solo frenan.
      const acelera = Math.max(k("KeyW", "ArrowUp"), pedales.acelerar, consola?.rt ?? 0), baja = k("KeyS", "ArrowDown");
      const gas = miCoche.atras ? -acelera : acelera - baja;
      const freno = Math.max(k("Space"), pedales.frenar, consola?.lt ?? 0, consola?.pulsado(BOTON.a) ? 1 : 0, miCoche.atras ? baja : 0);
      const mando = THREE.MathUtils.clamp(k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + tactil.lado + (consola?.lado ?? 0), -1, 1);
      const antes = miCoche.estado.rumbo;
      miCoche.conducir(gas, mando, dt, freno);
      const e = miCoche.estado;
      pie.rumbo += e.rumbo - antes; // la mirada gira con el coche
      pie.x = e.x; pie.z = e.z;
      if (persecucion) {
        const fx = -Math.sin(e.rumbo), fz = -Math.cos(e.rumbo), y = alturaPisable(e.x, e.z);
        camara.position.lerp(new THREE.Vector3(e.x - fx * 6, y + 3, e.z - fz * 6), Math.min(1, dt * 6));
        camara.lookAt(e.x + fx * 2, y + 1, e.z + fz * 2);
      } else {
        camara.position.copy(miCoche.ojo());
        camara.rotation.set(pie.inclina, pie.rumbo, 0, "YXZ");
      }
      $("estado").textContent = `${Math.round(Math.abs(e.v) * 3.6)} km/h · C: cambiar de vista`;
      const via = calleEn(escena.ejes, e.x, e.z) ?? "";
      if ($("calle").textContent !== via) $("calle").textContent = via;
    } else if (aPie) {
      const k = (...c: string[]) => (c.some((x) => teclas.has(x)) ? 1 : 0);
      const ad = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + tactil.adelante + (consola?.adelante ?? 0);
      const la = k("KeyD") - k("KeyA") + tactil.lado + (consola?.lado ?? 0);
      pie.rumbo += (k("ArrowLeft", "KeyQ") - k("ArrowRight", "KeyE")) * 1.8 * dt;
      const v = (corre || k("ShiftLeft", "ShiftRight") ? 9 : 3.5) * dt / Math.max(1, Math.hypot(ad, la)); // con el joystick a medias, anda más despacio
      const sx = -Math.sin(pie.rumbo), sz = -Math.cos(pie.rumbo);
      if (ad || la) { destino = null; mover((sx * ad - sz * la) * v, (sz * ad + sx * la) * v); }
      else if (destino) {
        const dx = destino.x - pie.x, dz = destino.z - pie.z, falta = Math.hypot(dx, dz), antes = { x: pie.x, z: pie.z };
        const avance = Math.min(falta, 18 * dt);
        if (falta > 0.3) mover((dx / falta) * avance, (dz / falta) * avance);
        // Parar al llegar o si un muro impide seguir avanzando.
        if (falta <= 0.3 || Math.hypot(pie.x - antes.x, pie.z - antes.z) < avance * 0.2) destino = null;
      }
      // Los ojos siguen la superficie pisada; el bordillo se suaviza, un salto a otra calle no.
      const bajo = pisable(pie.x, pie.z), meta = Math.max(suelo(pie.x, pie.z) + (bajo?.alza ?? 0), alturaPisable(pie.x, pie.z)) + ojos;
      const andado = Math.hypot(pie.x - camara.position.x, pie.z - camara.position.z);
      const base = camara.position.y - brinco.alto - vaiven; // sin el salto ni el balanceo, para suavizar solo el suelo
      if (teclas.has("Space") && !libre) brinco.saltar();
      const y = andado < 2 && Math.abs(meta - base) < 0.6 ? base + (meta - base) * Math.min(1, dt * 12) : meta;
      sonido.andar(andado, bajo?.firme ?? (calleEn(escena.ejes, pie.x, pie.z, 0.5) ? "calzada" : "tierra"));
      vaiven = juego?.balanceo(andado) ?? 0;
      camara.position.set(pie.x, y + brinco.avanzar(dt) + vaiven, pie.z);
      camara.rotation.set(pie.inclina, pie.rumbo, 0, "YXZ");
      $("estado").textContent = "";
      const via = calleEn(escena.ejes, pie.x, pie.z);
      const portal = via && portalEn(escena.direcciones, via, pie.x, pie.z);
      const rotuloCalle = via ? (portal ? `${via}, ${portal}` : via) : "";
      if ($("calle").textContent !== rotuloCalle) $("calle").textContent = rotuloCalle;
      // Enlace (no incrustado) a Street View en el mismo punto y con el mismo rumbo.
      const [lat, lon] = aGrados(rej, escena.geo, pie.x, pie.z);
      const grados = (((Math.atan2(-Math.sin(pie.rumbo), Math.cos(pie.rumbo)) * 180) / Math.PI) + 360) % 360;
      const url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lon.toFixed(6)}&heading=${Math.round(grados)}`;
      const enlace = $<HTMLAnchorElement>("streetview");
      if (enlace.href !== url) enlace.href = url;
    } else {
      orbita.update();
      $("estado").textContent = "Arriba = norte";
    }
    if (miCoche.activo && !enVR && (libre || volando !== null)) alCambiarModo(); // al echar a volar se deja el coche
    const vista = enVR ? vr.ojo : camara;
    if (enVR) arbolado.acercar(vista.position.x, vista.position.z, vr.alcance + 30);
    for (const s of rotulos) {
      const d = vista.position.distanceTo(s.position);
      s.material.depthTest = aPie || enVR; // desde el aire los rótulos quedan por encima de los tejados
      s.visible = enVR ? d > 15 && d < 60 : volando === null && (aPie ? d > 15 && d < 120 : d < (libre ? 250 : 1500)); // de cerca ya lo dice el rótulo inferior
      const h = Math.min(aPie || enVR ? 1.6 : 16, Math.max(0.5, d * 0.02));
      s.scale.set(h * s.userData.aspecto, h, 1);
    }
    if (enVR) giroVR.value = String(vr.angulo);
    if (enVR) { /* sin minimapa en el visor */ }
    else if (volando !== null) {
      const d = camara.getWorldDirection(new THREE.Vector3());
      minimapa.actualizar(camara.position.x, camara.position.z, Math.atan2(-d.x, -d.z), lienzoMapa.classList.contains("grande") ? 320 : 180);
    } else if (aPie || libre) minimapa.actualizar(pie.x, pie.z, pie.rumbo, lienzoMapa.classList.contains("grande") ? 320 : libre ? 160 : 70);
    obraCalle?.acercar(vista.position.x, vista.position.z);
    balcones.acercar(vista.position.x, vista.position.z);
    if (esQuest) lotes?.acercar(vista.position.x, vista.position.z, enVR ? vr.alcance : 1e9);
    hitos?.vida.actualizar(q.has("pausa") ? 0 : dt, vista.position, enVR ? [vista.position.x, vista.position.z] : aPie && !libre && volando === null ? [pie.x, pie.z] : null, miHueco());
    trafico?.encender(cielo.material.uniforms.noche.value);
    trafico?.actualizar(q.has("pausa") ? 0 : dt, vista.position, enVR ? [vista.position.x, vista.position.z] : aPie && !libre && volando === null ? [pie.x, pie.z] : null, enVR ? vr.alcance : undefined, miHueco());
    gente?.actualizar(q.has("pausa") ? 0 : dt, vista.position, enVR ? [vista.position.x, vista.position.z] : aPie && !libre && volando === null ? [pie.x, pie.z] : null, enVR ? vr.alcance : undefined, miHueco());
    alpacas?.actualizar(dt);
    if (!enVR) juego?.actualizar(q.has("pausa") ? 0 : dt);
    cielo.position.copy(vista.position);
    tiempo.actualizar(q.has("pausa") ? 0 : dt, vista.position.y - suelo(vista.position.x, vista.position.z));
    andarReloj();
    if (vecindario) {
      const e = vista.matrixWorld.elements;
      vecindario.actualizar(q.has("pausa") ? 0 : dt, {
        mes: Number((calendario.value || fechaDeHoy).slice(5, 7)), hora: horaActual, lluvia: clima.lluvia.value,
        noche: cielo.material.uniforms.noche.value, ojo: vista.position, derecha: [e[0], e[2]],
        visitante: enVR ? [vista.position.x, vista.position.z] : aPie && !libre && volando === null ? [pie.x, pie.z] : null,
        viento: [Math.sin(rumboViento) * 0.5, -Math.cos(rumboViento) * 0.5], altoPx: renderer.domElement.height,
      });
    }
    if (sombras) { // a pie, alrededor del visitante; desde el aire, alrededor de lo que se mira y más amplio
      const desdeArriba = !enVR && !aPie && !libre && volando === null, c = desdeArriba ? orbita.target : vista.position;
      const alcance = (desdeArriba ? camara.position.distanceTo(orbita.target) * 0.7 : (vista.position.y - suelo(vista.position.x, vista.position.z)) * 1.5);
      sombras.seguir(dt, c.x, c.z, Math.min(560, alcance), enVR ? 0 : (1 - cielo.material.uniforms.noche.value) * (1 - 0.95 * clima.cubierto.value));
    }
    sonido.estado.lluvia = clima.lluvia.value;
    trigo?.acercar(vista.position);
    labranza?.acercar(vista.position);
    if (ambienteVivo) {
      // El foco es lo que se está mirando: el suelo delante del visitante o el centro de la vista aérea.
      const foco: [number, number] = enVR || aPie || libre ? [vista.position.x, vista.position.z]
        : volando !== null ? [camara.position.x + camara.getWorldDirection(mirada).x * 80, camara.position.z + mirada.z * 80] : [orbita.target.x, orbita.target.z];
      // Con lluvia los pájaros se recogen, como de noche.
      ambienteVivo.actualizar(adelanto + (q.has("pausa") ? 0 : dt), vista as THREE.Camera, foco, Math.max(cielo.material.uniforms.noche.value, clima.lluvia.value));
      ambienteVivo.viento.fuerza.value *= 1 + 0.5 * clima.lluvia.value + 1.5 * clima.tormenta.value;
      nubes.sombra.value *= 1 - clima.cubierto.value;
      adelanto = 0;
    }
    { // Sonido: ambiente y los vehículos que hay alrededor.
      const motores: Motor[] = [];
      if (miCoche.activo) motores.push({ id: "mio", x: miCoche.estado.x, y: miCoche.grupo.position.y + 0.6, z: miCoche.estado.z, v: Math.abs(miCoche.estado.v), camion: false });
      trafico?.vehiculos.forEach((v, i) => {
        const p = (v.camion?.cabeza ?? v.coche!.grupo).position;
        motores.push({ id: `t${i}`, x: p.x, y: p.y, z: p.z, v: v.actual, camion: !!v.camion });
      });
      hitos?.vida.sim?.coches.forEach((m, i) => {
        const [x, z] = enTrazado(m.trazado, m.s);
        motores.push({ id: `p${i}`, x, y: suelo(x, z), z, v: m.rapidez, camion: false });
      });
      const e = vista.matrixWorld.elements;
      sonido.ambiente(q.has("pausa") ? 0 : dt, vista.position, [e[0], e[2]], cielo.material.uniforms.noche.value, motores);
    }
    renderer.render(mundo, enVR ? vr.camara : camara);
    if (rayos && !enVR) rayos.dibujar(camara, cielo.material.uniforms.sol.value, 0.6 * (1 - clima.cubierto.value) * (1 - cielo.material.uniforms.noche.value));
  });
  // Vida en la calle según la fecha y la hora; ?vecinos=0 la quita.
  const chimeneas: THREE.Vector3[] = [];
  for (const m of obras.envolvente.mallas) m.traverse((h) => chimeneas.push(...(h.userData.chimeneas ?? [])));
  const vecindario = ine === "06139" && q.get("vecinos") !== "0" ? crearVecindario({
    ejes: escena.ejes, plantas: escena.envolventes.flatMap((c) => c.niveles[0].map((pol) => pol[0])), chimeneas,
    suelo, altura: alturaPisable, material: mat, modelos, ligero: esQuest, ladrar: sonido.ladrar, maullar: sonido.maullar,
  }) : null;
  if (vecindario) mundo.add(vecindario.grupo);
  sombras?.moviles([trafico?.grupo, gente?.grupo, hitos?.vida.grupo, miCoche.grupo, alpacas?.grupo, vecindario?.grupo].filter((g): g is THREE.Group => !!g));
  // Acceso para las pruebas automáticas.
  autoRecorrido();
  // Misiones y paseo libre. En el visor no se ofrecen: sus avisos son de pantalla.
  if (ine === "06139" && modelos && !esQuest) {
    const chorros: THREE.Object3D[] = [];
    capaAgua.grupo.traverse((o) => { if (o.userData.chorro) chorros.push(o); });
    juego = crearJuego({
      mundo, renderer, mat, pisado: alturaPisable, ocupado, persona: modelos.persona, pie, chorros, torre: TORRE, sonido,
      acercar: (x, z) => { obraCalle?.acercar(x, z); balcones.acercar(x, z); if (esQuest) lotes?.acercar(x, z, 1e9); },
      moviles: () => [trafico?.grupo, gente?.grupo, hitos?.vida.grupo, miCoche.grupo, alpacas?.grupo, vecindario?.grupo],
      aPie: () => { parar(); cerrarRecorrido(); if (miCoche.activo && aPie && !libre) bajarDelCoche(); else if (libre || !aPie) modo(true); else alCambiarModo(); },
      alVolante: subirAlCoche,
      saltar: () => { destino = null; vaiven = 0; camara.position.set(pie.x, Math.max(suelo(pie.x, pie.z), alturaPisable(pie.x, pie.z)) + ojos, pie.z); },
      hora: () => horaActual, ponerHora: fijarHora,
      fecha: () => calendario.value, ponerFecha: (f) => { calendario.value = f; repintarHora(); },
      tiempo: () => selectorTiempo.value, ponerTiempo: (t) => fijarTiempo(t as Tiempo, true),
      silenciar: () => $("sonido").click(),
    });
    const boton = $<HTMLButtonElement>("aventura");
    boton.hidden = false;
    boton.onclick = () => { boton.blur(); juego!.abrirMenu(); };
    // ?mision=1 es el enlace ya publicado de la del agua; las demás, por su nombre.
    const pedida = q.get("mision"), enlaceConcreto = ["vista", "x", "z", "recorrido", "coche", "d", "vr", "captura", "limpio"].some((k) => q.has(k));
    if (pedida) juego.entrar(pedida === "1" ? "agua" : pedida);
    else if (!enlaceConcreto) { const a = juego.pendiente(); if (a) juego.entrar(a); else juego.ofrecer(); }
  }
  Object.assign(window, { replica: { juego, vecindario, mundo, despegar, aterrizar, piso, subida, camara, volar, parar, irA: (t: number) => (volando = t), vuelo, geometria, apoyos, pisable, sonido, calle, arboles, irAAgua, agua, irAVia, bajarCercaDe, ocupado, pie, mover, cotaEn, get paredes() { return paredes; }, ambienteVivo, trigo, escena, renderer, balcones, vr, lotes, trafico, gente } });
}

// Cuánto se lleva descargado, para que se vea que avanza.
const progreso = setInterval(() => {
  const mb = performance.getEntriesByType("resource").reduce((n, r) => n + (r as PerformanceResourceTiming).decodedBodySize, 0) / 1e6;
  const t = document.getElementById("carga-texto");
  if (t && mb > 0.5) t.textContent = `Cargando el pueblo… ${mb.toFixed(0)} MB`;
}, 300);
iniciar().catch((e) => {
  console.error(e);
  clearInterval(progreso);
  $("estado").textContent = `No se pudo cargar: ${e.message}`;
  document.getElementById("cargando")?.classList.add("fallo");
  const t = document.getElementById("carga-texto");
  if (t) t.textContent = `No se pudo cargar: ${e.message}`;
});
// Aplicación instalable: el trabajador guarda lo descargado (solo con HTTPS o en localhost).
if ("serviceWorker" in navigator && (import.meta as { env?: { PROD?: boolean } }).env?.PROD) navigator.serviceWorker.register("./sw.js")
  .then(() => sinConexion(document.getElementById("offline") as HTMLButtonElement, /OculusBrowser/.test(navigator.userAgent) ? /modelos\/realistas\// : undefined))
  .catch((e) => console.warn("Sin modo sin conexión:", e.message));
