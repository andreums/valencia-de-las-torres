/** «El agua que recuerda»: la escena de la misión. Los estados están en `agua-estado.ts`.
 *  La atarjea, la rejilla, la vecina y el incidente son FICTICIOS; el pilar y el Callejón del Pilar son los del proyecto. */
import * as THREE from "three";
import { abierta, detalle, examinar, fase, hablar, leer, nueva, rejilla, OBJETIVO, PUNADOS, type Fase, type Partida as Estados } from "./agua-estado.ts";
import type { Accion, Contexto, Mision, Partida } from "./tipos.ts";

type P = [number, number];

const HORAS: Record<Fase, number> = { llegada: 18.75, seguir: 19.1, volver: 19.6, libre: 19.75 };
const SALIDA = { x: -3483, z: 4249.5, rumbo: -1.68 };
/** Del pilar a la rejilla, por el eje del Callejón del Pilar (el agua baja en sentido contrario). */
const EJE: P[] = [[-3467.3, 4254.6], [-3461.8, 4263.1], [-3445.8, 4271.8], [-3428.4, 4278.8], [-3413.3, 4284], [-3391.6, 4288.8], [-3373, 4293.2], [-3364.2, 4294.2]];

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

function crear(o: Contexto): Partida {
  const { grupo, mat } = o;
  let partida: Estados = nueva();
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
  const decir = (...lineas: string[]) => { hablando = lineas[0].startsWith("Candela:") ? reloj + 4 : 0; o.decir(...lineas); };

  let imagen = "";
  /** La foto antigua: con el agua corriendo por la atarjea y sin la vecina. */
  const foto = () => {
    if (imagen) return imagen;
    const estaba = { agua: agua.visible, vecina: vecina.grupo.visible, rango: agua.geometry.drawRange.count };
    agua.visible = true;
    agua.geometry.setDrawRange(0, Infinity);
    vecina.grupo.visible = false;
    imagen = o.fotografiar({ x: -3392, z: 4289 }, { x: -3412, z: 4284.6 });
    agua.visible = estaba.agua;
    agua.geometry.setDrawRange(0, estaba.rango);
    vecina.grupo.visible = estaba.vecina;
    return imagen;
  };
  // --- El agua: `frente` es hasta dónde ha llegado, en metros desde el pilar (total = aún en la rejilla). ---
  let frente = total;
  const pintarAgua = () => {
    const corre = abierta(partida);
    agua.visible = mojado.visible = corre && frente < total;
    const cuantos = Math.max(0, Math.ceil((total - frente) / paso)) * 6;
    agua.geometry.setDrawRange(0, cuantos);
    mojado.geometry.setDrawRange(0, cuantos);
    for (const c of o.chorros) c.visible = corre && frente <= 0;
    punados.forEach((h, i) => (h.visible = i >= partida.retirado));
    remanso.visible = !corre;
    caida.visible = corre && frente <= 0;
  };


  const cambiar = (p: Estados) => { partida = p; pintarAgua(); };
  /** Lo que se puede hacer aquí: las pistas mandan sobre la vecina, que suele andar al lado. */
  const aMano = (): Accion | null => {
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
          foto();
          decir("Candela: ¡Anda, tú por aquí! ¿A hacerle fotos al pilar? Pues ha dejado de correr.",
            "Candela: Toma esta foto. El agua bajaba por la atarjea desde arriba: fíjate en las puertas verdes y en la tapia con remate de teja.",
            "Candela: Acompáñame hasta donde se la oía correr.", "(Tienes la foto. Ábrela con «📷 Foto» o con la tecla G.)");
        } else if (antes === "volver") decir("Candela: ¡Mírala! Corre otra vez.", `Candela: ${detalle(partida)}`, "(Misión completada.)");
        else if (antes === "libre") decir(`Candela: ${detalle(partida)}`);
        else decir("Candela: Calle arriba, pegado a la atarjea. Yo voy contigo.");
      },
    };
    return null;
  };

  const manantial = o.sonido.chorro(520), corriente = o.sonido.chorro(1500), canos = o.sonido.chorro(2600);
  let oido = false, ciguena = 8;
  const preparar = () => {
    const corre = abierta(partida);
    frente = corre ? 0 : total;
    sVecina = partida.pos ? Math.max(0, Math.min(total - 4, proyectar(partida.pos.x, partida.pos.z) + (fase(partida) === "seguir" ? 2.5 : -2.5))) : 0;
    if (fase(partida) === "llegada") sVecina = 0;
    oido = false;
    pintarAgua();
    if (fase(partida) === "llegada") decir("(Vienes a fotografiar el pilar al atardecer. No se oye el agua.)");
  };

  const actualizar = (dt: number) => {
    reloj += dt;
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

    // Sonido del agua: apagado tras la rejilla; suelta, sigue al frente y luego al punto mojado más cercano.
    const derecha: P = [Math.cos(o.pie.rumbo), -Math.sin(o.pie.rumbo)];
    const oir = (q: { x: number; z: number }, radio: number, maximo: number): [number, number] => {
      const dx = q.x - o.pie.x, dz = q.z - o.pie.z, d = Math.hypot(dx, dz);
      return [maximo * Math.max(0, 1 - d / radio) ** 1.4, d > 0.5 ? (dx * derecha[0] + dz * derecha[1]) / d : 0];
    };
    manantial(...(corre ? [0, 0] as [number, number] : oir(reja, 30, 0.6)));
    corriente(...(corre ? oir(enAtarjea(frente > 0 ? frente : mio), 16, frente > 0 ? 0.5 : 0.22) : [0, 0] as [number, number]));
    canos(...(corre && frente <= 0 ? oir(atarjea[0], 18, 0.3) : [0, 0] as [number, number]));
    if (!corre && !oido && !partida.sonido && Math.hypot(reja.x - o.pie.x, reja.z - o.pie.z) < 26 && o.callado()) {
      oido = true;
      decir(`(Se oye agua ${o.haciaDonde(reja)}.)`);
    }
    if ((ciguena -= dt) <= 0) {
      ciguena = 22 + Math.random() * 25;
      const [, lado] = oir(o.torre, 1e4, 1);
      o.sonido.crotorar(0.35, lado);
      if (o.callado()) decir("(Una cigüeña castañetea sobre los tejados.)");
    }

  };

  return {
    empezar: (g) => { partida = leer(g) ?? nueva(); imagen = ""; preparar(); },
    reiniciar: () => { partida = nueva(); imagen = ""; preparar(); },
    guardar: () => JSON.stringify({ ...partida, activa: true, pos: { x: o.pie.x, z: o.pie.z, rumbo: o.pie.rumbo } }),
    salida: () => partida.pos ?? SALIDA,
    objetivo: () => OBJETIVO[fase(partida)],
    hora: () => HORAS[fase(partida)],
    terminada: () => fase(partida) === "libre",
    aMano, actualizar,
    guia: () => (fase(partida) === "llegada" ? vecina.grupo.position : null), // lo demás se sigue con los ojos y el oído
    hayFotos: () => partida.foto,
    fotos: () => (partida.foto ? [{ url: foto(), pie: "«El agua bajaba por aquí.» Busca las puertas (son verdes) y la tapia con remate de teja. (Recreación: no es una fotografía histórica.)" }] : []),
    salir: () => { manantial(0, 0); corriente(0, 0); canos(0, 0); for (const c of o.chorros) c.visible = true; },
  };
}

export const agua: Mision = {
  id: "agua", titulo: "El agua que recuerda", fecha: "2026-09-20",
  resumen: "El pilar ha dejado de correr. Sigue la atarjea y averigua por qué.",
  estado: (g) => { const p = leer(g); return !p ? "nueva" : p.fin ? "hecha" : p.foto || p.retirado || p.rejilla ? "a medias" : "nueva"; },
  crear,
};
