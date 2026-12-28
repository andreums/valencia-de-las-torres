/** Personas (Quaternius) y coches (Kenney) en GLB, CC0: ver public/modelos/PROCEDENCIA.md.
 *  Devuelve las mismas funciones que `fabrica` (figuras.ts), que queda como reserva y para la distancia. */
import { fabricaCoches } from "./coches.ts";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { fabrica } from "./figuras.ts";
import { TIPOS, type Tipo } from "./movimiento.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;

export const PERSONAS = ["casual", "mujer_casual", "sudadera", "mujer_vestido", "campo", "mujer_traje", "obrero", "mujer_obrera", "traje"];
/** Avance del clip «Walk» con la figura a su tamaño (1,82 m): medido sobre el pie apoyado. */
export const VELOCIDAD_CLIP = 1.36, ALTURA_MODELO = 1.82;
/** El paso de las mujeres es más lento: el clip dura 1,67 s. */
export const velocidadDe = (nombre: string) => (nombre.startsWith("mujer_") ? 1.073 : VELOCIDAD_CLIP);
const COCHES: Record<Tipo, string> = { turismo: "sedan", utilitario: "hatchback-sports", furgoneta: "van" };
/** Material de la prenda de arriba de cada modelo: es el que toma el color `ropa`. */
const PRENDA: Record<string, string> = { casual: "LightBrown", sudadera: "Purple", campo: "Brown", traje: "Suit", obrero: "Worker_Vest", mujer_casual: "White", mujer_vestido: "LimeGreen", mujer_traje: "Black", mujer_obrera: "Worker_Vest" };

/** Postura de un clon animado: el paso sale de la distancia recorrida, así el pie no patina. */
export function animar(raiz: THREE.Object3D, clips: THREE.AnimationClip[], escala: number, semilla: number, velocidad = VELOCIDAD_CLIP) {
  const mezclador = new THREE.AnimationMixer(raiz);
  const accion = (nombre: string) => {
    const a = mezclador.clipAction(clips.find((c) => c.name.endsWith("|" + nombre))!);
    a.play();
    return a;
  };
  const andar = accion("Walk"), quieto = accion("Idle_Neutral"), gesto = accion("Interact");
  return (recorrido: number, andando: boolean, hablando: boolean, reloj: number) => {
    const t = reloj + semilla * 1.3, habla = hablando && Math.sin(t * 0.9) > 0.35;
    andar.weight = andando ? 1 : 0;
    quieto.weight = !andando && !habla ? 1 : 0;
    gesto.weight = !andando && habla ? 1 : 0;
    andar.time = (recorrido / (velocidad * escala)) % andar.getClip().duration;
    quieto.time = t % quieto.getClip().duration;
    gesto.time = t % gesto.getClip().duration;
    mezclador.update(0);
  };
}

/** Personas realistas (Microsoft Rocketbox, MIT): malla propia de cada una y animaciones compartidas por sexo. */
const ADULTOS = ["mujer_1", "hombre_1", "mujer_2", "hombre_2", "mujer_3", "hombre_3", "mujer_4", "hombre_4", "mujer_5", "hombre_5"];
const REALISTAS = [...ADULTOS, "nina_1", "nino_1", "nina_2", "nino_2"]; // los niños, al final: nunca se sientan
const deMujer = (nombre: string) => /^(mujer|nina)/.test(nombre);
async function cargarRealistas(cargador: GLTFLoader, base: string) {
  const [mallas, animaciones] = await Promise.all([
    Promise.all(REALISTAS.map(async (n) => {
      const modelo = await cargador.loadAsync(`${base}realistas/${n}.glb`);
      modelo.scene.traverse((o) => { if (o instanceof THREE.Mesh) Object.assign(o.material, { metalness: 0, roughness: 0.9 }); });
      return modelo;
    })),
    Promise.all(["mujer", "hombre"].map(async (sexo) => {
      const r = await fetch(`${base}realistas/animaciones_${sexo}.json`);
      if (!r.ok) throw new Error(`animaciones_${sexo}: ${r.status}`);
      const { velocidad, clips } = (await r.json()) as { velocidad: number; clips: object[] };
      return { velocidad, clips: clips.map((c) => {
        const clip = THREE.AnimationClip.parse(c as never);
        clip.tracks = clip.tracks.filter((t) => t.name.startsWith("Bip01")); // solo los huesos del cuerpo
        return clip;
      }) };
    })),
  ]);
  // Las animaciones son de adultos: a los niños se les encogen según la altura de su cadera.
  const esqueleto = (k: number) => (mallas[k].scene.getObjectByName("Bip02") ? "Bip02" : "Bip01"); // los niños usan otro nombre
  const cadera = (k: number) => (mallas[k].scene.updateMatrixWorld(true), mallas[k].scene.getObjectByName(esqueleto(k))!.getWorldPosition(new THREE.Vector3()).y);
  const propias = REALISTAS.map((nombre, k) => {
    const { clips, velocidad } = animaciones[deMujer(nombre) ? 0 : 1];
    if (k < ADULTOS.length) return { clips, velocidad, talla: 1 };
    const talla = cadera(k) / cadera(deMujer(nombre) ? 0 : 1);
    return {
      talla, velocidad: velocidad * talla,
      clips: clips.map((original) => {
        const clip = original.clone();
        for (const t of clip.tracks) {
          t.name = t.name.replace(/^Bip01/, esqueleto(k));
          if (t.name.endsWith(".position")) t.values = t.values.map((v) => v * talla);
        }
        return clip;
      }),
    };
  });
  return (semilla: number, seSienta = false) => {
    const n = semilla % REALISTAS.length, k = seSienta && n >= ADULTOS.length ? semilla % ADULTOS.length : n;
    const figura = SkeletonUtils.clone(mallas[k].scene), { clips, velocidad, talla } = propias[k];
    const escala = 0.98 + (semilla % 5) * 0.01;
    figura.scale.setScalar(0.01 * escala); // vienen en centímetros
    figura.rotation.y = Math.PI / 2; // miran a +z; aquí se anda hacia +x
    const mezclador = new THREE.AnimationMixer(figura);
    const [quieta, andar, sentada] = ["quieta", "andar", "sentada"].map((n) => {
      const a = mezclador.clipAction(THREE.AnimationClip.findByName(clips, n)!);
      a.play();
      return a;
    });
    let sentado = false;
    const posar = (recorrido: number, andando: boolean, _hablando: boolean, reloj: number) => {
      const t = reloj + semilla * 1.3;
      andar.weight = andando && !sentado ? 1 : 0;
      quieta.weight = !andando && !sentado ? 1 : 0;
      sentada.weight = sentado ? 1 : 0;
      andar.time = (recorrido / (velocidad * escala)) % andar.getClip().duration;
      quieta.time = t % quieta.getClip().duration;
      sentada.time = t % sentada.getClip().duration;
      mezclador.update(0);
    };
    posar(0, false, false, 0);
    return { figura, talla, posar, sentar: () => { sentado = true; posar(0, false, false, 0); } };
  };
}

export async function cargarModelos(material: Material, conRealistas = false, visto: Promise<unknown> = Promise.resolve()) {
  const cargador = new GLTFLoader(), base = "modelos/";
  const gente = conRealistas ? [] : await Promise.all(PERSONAS.map((n) => cargador.loadAsync(`${base}gente/${n}.glb`)));
  const coches = conRealistas ? ({} as never) : Object.fromEntries(await Promise.all(Object.entries(COCHES).map(async ([tipo, n]) => [tipo, await cargador.loadAsync(`${base}coches/${n}.glb`)]))) as Record<Tipo, GLTF>;
  const reserva = fabrica(material);
  // Las realistas pesan: no se esperan. Entretanto (y si fallan) se ven las figuras sencillas.
  const realistas = conRealistas ? visto.then(() => cargarRealistas(cargador, base)).catch((e) => (console.warn("Sin personas realistas:", e.message), null)) : null;

  function persona(ropa: string, semilla: number) {
    if (realistas) {
      const persona = reserva.persona(ropa, semilla), sencillo = persona.grupo.userData.sentar as () => void;
      let sentar = sencillo, sentado = false;
      persona.grupo.userData.sentar = () => { sentado = true; sentar(); };
      void realistas.then((crear) => {
        if (!crear) return;
        const r = crear(semilla, sentado);
        persona.simple.scale.setScalar(r.talla); // de lejos, un niño también es más bajo
        // Lo que ya se le hubiera puesto a la figura sencilla (sombras, ficha) pasa a la nueva.
        const vieja = persona.detalle.getObjectByProperty("type", "Mesh");
        r.figura.traverse((o) => {
          o.userData.hito = persona.grupo.userData.hito;
          if (o instanceof THREE.Mesh) { o.castShadow = vieja?.castShadow ?? false; o.receiveShadow = vieja?.receiveShadow ?? false; }
        });
        persona.detalle.clear();
        persona.detalle.add(r.figura);
        persona.posar = r.posar;
        sentar = r.sentar;
        if (sentado) r.sentar();
      });
      return persona;
    }
    const modelo = gente[semilla % gente.length], figura = SkeletonUtils.clone(modelo.scene);
    const escala = (1.72 / ALTURA_MODELO) * (0.96 + (semilla % 5) * 0.02);
    const prenda = PRENDA[PERSONAS[semilla % gente.length]];
    let tinte: THREE.MeshStandardMaterial | null = null;
    figura.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      if (m.name !== prenda) return;
      if (!tinte) { tinte = m.clone(); tinte.color.set(ropa); }
      o.material = tinte;
    });
    figura.scale.setScalar(escala);
    figura.rotation.y = Math.PI / 2; // el modelo mira a +z; aquí se anda hacia +x
    const lejos = reserva.persona(ropa, semilla), grupo = new THREE.Group(), detalle = new THREE.Group(), simple = lejos.simple;
    detalle.add(figura);
    simple.visible = false;
    grupo.add(detalle, simple);
    const posar = animar(figura, modelo.animations, escala, semilla, velocidadDe(PERSONAS[semilla % gente.length]));
    posar(0, false, false, 0);
    return { grupo, detalle, simple, posar };
  }

  // Carrocería: se reparte por el color de su textura en pintura, cristal, plástico y el resto.
  const pintados = new Map<Tipo, THREE.BufferGeometry>();
  function carroceriaDe(tipo: Tipo, malla: THREE.Mesh, escalar: THREE.Matrix4) {
    const listo = pintados.get(tipo);
    if (listo) return listo;
    const g = (malla.geometry as THREE.BufferGeometry).toNonIndexed();
    const imagen = (malla.material as THREE.MeshStandardMaterial).map!.image as HTMLImageElement, lienzo = document.createElement("canvas");
    lienzo.width = imagen.width; lienzo.height = imagen.height;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(imagen, 0, 0);
    const uv = g.getAttribute("uv"), pos = g.getAttribute("position"), grupos: number[][] = [[], [], [], []];
    const color = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const caras = Array.from({ length: pos.count / 3 }, (_, n) => {
      const t = n * 3, u = (uv.getX(t) + uv.getX(t + 1) + uv.getX(t + 2)) / 3, v = (uv.getY(t) + uv.getY(t + 1) + uv.getY(t + 2)) / 3;
      const [r, v2, az] = ctx.getImageData(Math.min(lienzo.width - 1, Math.floor(u * lienzo.width)), Math.min(lienzo.height - 1, Math.floor(v * lienzo.height)), 1, 1).data;
      color.setRGB(r / 255, v2 / 255, az / 255).getHSL(hsl, THREE.SRGBColorSpace);
      a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1).sub(a); c.fromBufferAttribute(pos, t + 2).sub(a);
      return { t, tono: hsl.h * 360, saturado: Math.max(r, v2, az) - Math.min(r, v2, az) > 60, claro: r > 200 && v2 > 215 && az > 230, oscuro: Math.max(r, v2, az) < 80, area: b.cross(c).length() };
    });
    // La pintura es el tono saturado con más superficie; cada textura es un degradado de ±9°; los pilotos (rojo, menos de 6°) y faros quedan fuera.
    const areas = new Map<number, number>();
    for (const q of caras) if (q.saturado) areas.set(Math.round(q.tono / 6), (areas.get(Math.round(q.tono / 6)) ?? 0) + q.area);
    const banda = [...areas].sort((x, y) => y[1] - x[1])[0]![0];
    const enBanda = caras.filter((q) => q.saturado && Math.round(q.tono / 6) === banda);
    const tono = enBanda.reduce((n, q) => n + q.tono * q.area, 0) / enBanda.reduce((n, q) => n + q.area, 0);
    g.computeBoundingBox();
    const caja = g.boundingBox!, alto = caja.max.y - caja.min.y, medio = (caja.max.z + caja.min.z) / 2;
    const placas = [new THREE.Box3(), new THREE.Box3()]; // delante y detrás: donde el modelo traía la suya
    for (const q of caras) {
      const ys = [0, 1, 2].map((k) => pos.getY(q.t + k)), baja = Math.max(...ys) < caja.min.y + alto * 0.45;
      if (q.claro && baja) { // la placa plateada: se quita y su hueco lo ocupa la matrícula
        const caraCaja = placas[pos.getZ(q.t) > medio ? 0 : 1];
        for (let k = 0; k < 3; k++) caraCaja.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, q.t + k));
        continue;
      }
      const clase = q.saturado && q.tono >= 6 && Math.abs(q.tono - tono) < 11 ? 0 : q.claro ? 1 : q.oscuro ? 2 : 3;
      grupos[clase].push(q.t, q.t + 1, q.t + 2);
    }
    const salida = new THREE.BufferGeometry();
    for (const nombre of ["position", "normal", "uv"]) {
      const a = g.getAttribute(nombre), datos: number[] = [];
      for (const lista of grupos) for (const i of lista) for (let k = 0; k < a.itemSize; k++) datos.push(a.getComponent(i, k));
      salida.setAttribute(nombre, new THREE.Float32BufferAttribute(datos, a.itemSize));
    }
    grupos.reduce((desde, lista, k) => (salida.addGroup(desde, lista.length, k), desde + lista.length), 0);
    salida.applyMatrix4(escalar);
    salida.userData.placas = placas.map((p) => (p.isEmpty() ? null : p.clone().applyMatrix4(escalar)));
    pintados.set(tipo, salida);
    return salida;
  }

  const gomas = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  /** Separa el neumático (oscuro en la textura) de la llanta, cada uno con su material. */
  function ruedaDe(malla: THREE.Mesh) {
    const listo = gomas.get(malla.geometry);
    if (listo) return listo;
    const g = (malla.geometry as THREE.BufferGeometry).toNonIndexed(), imagen = (malla.material as THREE.MeshStandardMaterial).map!.image as HTMLImageElement;
    const lienzo = document.createElement("canvas");
    lienzo.width = imagen.width; lienzo.height = imagen.height;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(imagen, 0, 0);
    const uv = g.getAttribute("uv"), grupos: number[][] = [[], []];
    for (let t = 0; t < uv.count; t += 3) {
      const u = (uv.getX(t) + uv.getX(t + 1) + uv.getX(t + 2)) / 3, v = (uv.getY(t) + uv.getY(t + 1) + uv.getY(t + 2)) / 3;
      const [r, v2, b] = ctx.getImageData(Math.min(lienzo.width - 1, Math.floor(u * lienzo.width)), Math.min(lienzo.height - 1, Math.floor(v * lienzo.height)), 1, 1).data;
      grupos[Math.max(r, v2, b) < 90 ? 0 : 1].push(t, t + 1, t + 2);
    }
    const salida = new THREE.BufferGeometry();
    for (const nombre of ["position", "normal"]) {
      const a = g.getAttribute(nombre), datos: number[] = [];
      for (const lista of grupos) for (const i of lista) for (let k = 0; k < 3; k++) datos.push(a.getComponent(i, k));
      salida.setAttribute(nombre, new THREE.Float32BufferAttribute(datos, 3));
    }
    salida.addGroup(0, grupos[0].length, 0);
    salida.addGroup(grupos[0].length, grupos[1].length, 1);
    gomas.set(malla.geometry, salida);
    return salida;
  }

  const comunes = new Map<string, THREE.Material>();
  const comun = (color: string, extra: THREE.MeshStandardMaterialParameters) =>
    comunes.get(color) ?? comunes.set(color, material(color, { side: THREE.FrontSide, ...extra })).get(color)!;

  const dibujado = conRealistas ? fabricaCoches(material) : null;
  function coche(tipo: Tipo, color: string, matricula?: THREE.Material) {
    if (dibujado) return conLejos(tipo, color, dibujado(tipo, color, matricula));
    const escena = coches[tipo].scene, { largo, ancho, alto, batalla, rueda } = TIPOS[tipo];
    const pieza = (n: string) => escena.getObjectByName(n) as THREE.Mesh;
    const cuerpo = pieza("body"), trasera = pieza("wheel-back-left").position.z;
    cuerpo.geometry.computeBoundingBox();
    const caja = cuerpo.geometry.boundingBox!, sx = ancho / (caja.max.x - caja.min.x), sy = (alto - rueda) / (cuerpo.position.y + caja.max.y - 0.3), sz = largo / (caja.max.z - caja.min.z);
    // De los ejes del modelo (z adelante) a los de aquí (x adelante, origen en el eje trasero).
    const escalar = new THREE.Matrix4().makeTranslation(0, rueda - 0.3 * sy, 0) // los pasos de rueda, centrados en el eje
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))
      .multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
      .multiply(new THREE.Matrix4().makeTranslation(0, cuerpo.position.y, cuerpo.position.z - trasera));
    const g = new THREE.Group(), carroceria = new THREE.Group(), textura = cuerpo.material as THREE.MeshStandardMaterial;
    const forma = carroceriaDe(tipo, cuerpo, escalar);
    carroceria.add(new THREE.Mesh(forma, [
      comun(color, { roughness: 0.35, metalness: 0.35 }),
      comun("#1d2a36", { roughness: 0.08, metalness: 0.6 }),
      comun("#202225", { roughness: 0.7 }),
      textura,
    ]));
    if (matricula) {
      const placa = new THREE.PlaneGeometry(0.52, 0.112), x0 = -(largo - batalla) / 2;
      (forma.userData.placas as (THREE.Box3 | null)[]).forEach((hueco, k) => { // tras la rotación, delante es +x
        const o = new THREE.Mesh(placa, matricula);
        o.position.set(hueco ? (k ? hueco.min.x - 0.012 : hueco.max.x + 0.012) : k ? x0 - 0.02 : x0 + largo + 0.02, hueco ? (hueco.min.y + hueco.max.y) / 2 : 0.55, 0);
        o.rotation.y = k ? -Math.PI / 2 : Math.PI / 2;
        carroceria.add(o);
      });
    }
    g.add(carroceria);
    const ruedas = (["back", "front"] as const).flatMap((eje) => (["left", "right"] as const).map((lado) => {
      const origen = pieza(`wheel-${eje}-${lado}`), direccion = new THREE.Group(), giro = new THREE.Group();
      const malla = new THREE.Mesh(ruedaDe(origen), [comun("#141516", { roughness: 0.95 }), comun("#b9bdc2", { roughness: 0.3, metalness: 0.8 })]);
      malla.rotation.y = Math.PI / 2;
      malla.scale.setScalar(rueda / 0.3);
      direccion.position.set(eje === "front" ? batalla : 0, rueda, -origen.position.x * sx);
      giro.add(malla); direccion.add(giro); g.add(direccion);
      return { direccion, giro, delantera: eje === "front" };
    }));
    return conLejos(tipo, color, { grupo: g, carroceria, ruedas });
  }

  /** Añade las dos cajas de lejos a un coche detallado. */
  function conLejos(tipo: Tipo, color: string, c: ReturnType<ReturnType<typeof fabricaCoches>>) {
    const lejos = reserva.coche(tipo, color);
    lejos.detallar(false);
    lejos.carroceria.removeFromParent();
    for (const r of lejos.ruedas) r.direccion.removeFromParent();
    c.grupo.add(lejos.grupo);
    const detallar = (cerca: boolean) => {
      c.carroceria.visible = cerca;
      for (const r of c.ruedas) r.direccion.visible = cerca;
      lejos.grupo.visible = !cerca;
    };
    detallar(true);
    return { ...c, detallar };
  }
  return { persona, coche };
}
