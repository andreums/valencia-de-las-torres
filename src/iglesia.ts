import { cristalFarol, forjaFarol, CRISTAL } from "./farol.ts";
/** Modelo APROXIMADO de la iglesia de Nuestra Señora de la Asunción (06139, ref. 1851401QC6515S).
 *  Planta del Catastro; formas y alturas estimadas A OJO (ortofoto PNOA y fotos del pueblo). No es una medición
 *  y no se exporta a IFC. Ejes propios: u = a lo largo de la nave (este), v = hacia la fachada sur. */
import * as THREE from "three";

export const IGLESIA = "1851401QC6515S";
const ORIGEN = { x: -3410, z: 4332.5 }, GIRO = 0.108;
/** Dónde está el campanario (ejes de la escena), para que las campanas suenen desde allí. */
export const TORRE = { x: ORIGEN.x - 19.1 * Math.cos(GIRO) + 3.9 * Math.sin(GIRO), z: ORIGEN.z + 19.1 * Math.sin(GIRO) + 3.9 * Math.cos(GIRO) };

function ladrillo() {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 128;
  g.fillStyle = "#c2ab92"; g.fillRect(0, 0, 128, 128);
  for (let f = 0; f < 16; f++)
    for (let k = -1; k < 4; k++) {
      g.fillStyle = ["#a4603f", "#96553a", "#ae6c49"][(f * 7 + k * 5 + 40) % 3];
      g.fillRect(k * 32 + (f % 2) * 16 + 1, f * 8 + 1, 30, 6);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export type Material = "cal" | "piedra" | "teja" | "ladrillo" | "blanco" | "madera" | "hueco" | "hierro" | "cipres" | "farol";

export function materiales(mat: (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial) {
  const t = ladrillo();
  t.repeat.set(0.5, 0.5);
  return { cal: mat("#d3c29c"), blanco: mat("#f3f1ea"), piedra: mat("#c9bfae"), ladrillo: mat("#ffffff", { map: t }), madera: mat("#6b4127"), farol: mat(CRISTAL),
    hueco: mat("#2a2420"), hierro: mat("#2f3238"), cipres: mat("#2f4a2c") };
}

/** Devuelve las piezas en coordenadas de la escena, agrupadas por material. `y` = cota de apoyo; `base` = arranque. */
export function iglesia(base: number, y: number, suelo: (x: number, z: number) => number) {
  const piezas = new Map<Material, THREE.BufferGeometry[]>();
  const giro = new THREE.Matrix4().makeRotationY(GIRO).setPosition(ORIGEN.x, 0, ORIGEN.z);
  const poner = (m: Material, g: THREE.BufferGeometry, matriz = giro) => {
    const s = g.index ? g.toNonIndexed() : g;
    s.applyMatrix4(matriz);
    if (!piezas.has(m)) piezas.set(m, []);
    piezas.get(m)!.push(s);
  };
  const caja = (m: Material, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number) =>
    poner(m, new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0).translate((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2));
  /** Caras planas a partir de puntos [u, y, v] (abanico). */
  const cara = (m: Material, pts: number[][]) => {
    const pos = pts.slice(2).flatMap((_, i) => [pts[0], pts[i + 1], pts[i + 2]].flat());
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.computeVertexNormals();
    poner(m, g);
  };
  const h = (a: number) => y + a; // altura sobre el apoyo

  // --- Nave: muros, hastiales y cubierta a dos aguas (cumbrera en v = 1,7) ---
  // Alturas de la fachada sur y la cubierta: medidas sobre una foto, con la anchura como escala (±0,5 m).
  const ALERO = 5.4, CUMBRERA = 11, NORTE = 9; // cumbrera y lado norte: a ojo, según una foto desde el trigal
  const alturaSur = (v: number) => CUMBRERA - ((v - 1.7) / 6.2) * (CUMBRERA - ALERO);
  caja("cal", -17, 12, -9.7, 3.9, base, h(NORTE));
  for (const u of [-17, 12])
    cara("cal", [[u, h(NORTE), -9.7], [u, h(CUMBRERA), 1.7], [u, h(alturaSur(3.9)), 3.9], [u, h(NORTE), 3.9]]);
  cara("cal", [[-17, h(NORTE), 3.9], [12, h(NORTE), 3.9], [12, h(alturaSur(3.9)), 3.9], [-17, h(alturaSur(3.9)), 3.9]]);
  cara("teja", [[-17.3, h(NORTE - 0.1), -10.4], [12.3, h(NORTE - 0.1), -10.4], [12.3, h(CUMBRERA), 1.7], [-17.3, h(CUMBRERA), 1.7]]);
  // Fachada norte: tres arcos ciegos altos junto al ábside.
  const norte = new THREE.Shape([[-1, base], [12, base], [12, h(NORTE - 0.2)], [-1, h(NORTE - 0.2)]].map(([u, a]) => new THREE.Vector2(u, a)));
  for (const u of [1.4, 5.5, 9.6]) {
    const arco = new THREE.Path();
    arco.moveTo(u - 1.45, base + 0.05); arco.lineTo(u - 1.45, h(6.7));
    arco.absarc(u, h(6.7), 1.45, Math.PI, 0, true);
    arco.lineTo(u + 1.45, base + 0.05);
    norte.holes.push(arco);
  }
  poner("cal", new THREE.ExtrudeGeometry(norte, { depth: 0.6, bevelEnabled: false }).translate(0, 0, -10.3));
  cara("teja", [[-17.3, h(CUMBRERA), 1.7], [5, h(CUMBRERA), 1.7], [5, h(ALERO - 0.05), 8.2], [-17.3, h(ALERO - 0.05), 8.2]]);
  cara("teja", [[5, h(CUMBRERA), 1.7], [12.3, h(CUMBRERA), 1.7], [12.3, h(alturaSur(3.9)), 3.9], [5, h(alturaSur(3.9)), 3.9]]);

  // --- Fachada sur: cuatro arcos ciegos de distinto ancho; la puerta, en el tercero desde la torre (fotos) ---
  const frente = new THREE.Shape([[-17, base], [5, base], [5, h(ALERO)], [-17, h(ALERO)]].map(([u, a]) => new THREE.Vector2(u, a)));
  for (const [u, medio, clave] of [[-12.9, 1.2, 4.55], [-9.1, 1.8, 4.65], [-4.1, 2.1, 4.8], [1.95, 2.55, 5.05]]) {
    const arco = new THREE.Path(), flecha = Math.min(medio, 1.7);
    arco.moveTo(u - medio, base + 0.05);
    arco.lineTo(u - medio, h(clave - flecha));
    arco.absellipse(u, h(clave - flecha), medio, flecha, Math.PI, 0, true, 0);
    arco.lineTo(u + medio, base + 0.05);
    frente.holes.push(arco);
  }
  poner("cal", new THREE.ExtrudeGeometry(frente, { depth: 0.6, bevelEnabled: false }).translate(0, 0, 7.3));
  caja("cal", -17, 5, 3.9, 6.9, base, h(ALERO)); // fondo de los arcos
  for (const [u, a] of [[-12.9, 3.4], [-9.1, 4], [1.95, 4.2]]) caja("hueco", u - 0.45, u + 0.45, 6.9, 6.93, h(a), h(a + 0.5));
  // Portada blanca con dos columnas, entablamento y puerta apuntada.
  for (const lado of [-1.55, 1.55]) {
    poner("blanco", new THREE.CylinderGeometry(0.15, 0.18, 3.6, 12).translate(-4.1 + lado, h(1.8), 7.2));
    caja("blanco", -4.32 + lado, -3.88 + lado, 6.98, 7.42, base, h(0.3));
    caja("blanco", -4.34 + lado, -3.86 + lado, 6.96, 7.44, h(3.5), h(3.7));
  }
  caja("blanco", -6, -2.2, 6.9, 7.45, h(3.7), h(4));
  caja("blanco", -6.15, -2.05, 6.9, 7.55, h(4), h(4.15));
  const puerta = new THREE.Shape();
  puerta.moveTo(-1.05, 0); puerta.lineTo(1.05, 0); puerta.lineTo(1.05, 2);
  puerta.quadraticCurveTo(0.9, 2.75, 0, 3.15); puerta.quadraticCurveTo(-0.9, 2.75, -1.05, 2); puerta.lineTo(-1.05, 0);
  poner("madera", new THREE.ShapeGeometry(puerta, 12).translate(-4.1, h(0), 6.95));
  for (const u of [-6.75, -0.95]) { // faroles de forja entre arcos
    poner("hierro", forjaFarol(0.45).translate(u, h(4.4), 8.38));
    poner("farol", cristalFarol().translate(u, h(4.4), 8.38));
  }
  for (const u of [-17, 5]) cara("cal", [[u, base, 3.9], [u, base, 7.9], [u, h(ALERO), 7.9], [u, h(alturaSur(3.9)), 3.9]]);

  // --- Ábside al este: poligonal, más alto que la nave, con contrafuertes, pretil, pináculos y espadaña ---
  const ABSIDE = 13;
  caja("cal", 12, 14.8, -3.7, 4.7, base, h(ABSIDE));
  poner("cal", new THREE.CylinderGeometry(4.2, 4.2, h(ABSIDE) - base, 4, 1, false, 0, Math.PI).translate(14.8, (base + h(ABSIDE)) / 2, 0.5));
  caja("piedra", 11.8, 14.8, -3.9, 4.9, h(ABSIDE), h(ABSIDE + 0.45));
  poner("piedra", new THREE.CylinderGeometry(4.45, 4.45, 0.45, 4, 1, false, 0, Math.PI).translate(14.8, h(ABSIDE + 0.22), 0.5));
  const vertices = [0, 1, 2, 3, 4].map((k) => [14.8 + Math.sin((k * Math.PI) / 4) * 4.3, 0.5 + Math.cos((k * Math.PI) / 4) * 4.3]);
  for (const [u, v] of [[12, 4.75], [12, -3.75], ...vertices]) {
    caja("piedra", u - 0.3, u + 0.3, v - 0.3, v + 0.3, base, h(ABSIDE - 1.2));
    poner("piedra", new THREE.ConeGeometry(0.22, 0.9, 8).translate(u, h(ABSIDE + 0.9), v));
  }
  caja("piedra", 15, 15.7, -0.4, 1.4, h(ABSIDE + 0.4), h(ABSIDE + 2.8));
  caja("hueco", 15.71, 15.76, 0.1, 0.9, h(ABSIDE + 1), h(ABSIDE + 2.2));
  caja("piedra", 14.9, 15.8, -0.55, 1.55, h(ABSIDE + 2.8), h(ABSIDE + 3));
  poner("piedra", new THREE.ConeGeometry(0.3, 0.8, 8).translate(15.35, h(ABSIDE + 3.4), 0.5));
  // --- Dependencias bajas junto al ábside ---
  for (const [u0, u1, v0, v1] of [[12, 17.6, 4.7, 10.5], [12, 17.6, -5.6, -3.7]]) {
    caja("cal", u0, u1, v0, v1, base, h(4.2));
    caja("teja", u0 - 0.15, u1 + 0.15, v0 - 0.15, v1 + 0.15, h(4.2), h(4.5));
  }
  // --- Capilla sureste con remate redondeado y espadaña ---
  caja("cal", 5, 12, 3.9, 9.6, base, h(ALERO - 0.2));
  caja("teja", 4.85, 12.15, 3.75, 9.75, h(ALERO - 0.2), h(ALERO + 0.1));
  poner("cal", new THREE.CylinderGeometry(3.1, 3.1, h(ALERO - 0.2) - base, 20).translate(8.5, (base + h(ALERO - 0.2)) / 2, 9.4));
  poner("teja", new THREE.ConeGeometry(3.4, 2.2, 20).translate(8.5, h(ALERO + 0.9), 9.4));
  caja("cal", 7.1, 9.9, 4.2, 4.8, h(ALERO), h(10.4));
  caja("hueco", 8, 9, 4.78, 4.84, h(8.4), h(9.8));
  cara("teja", [[6.8, h(10.4), 4.85], [10.2, h(10.4), 4.85], [8.5, h(11.7), 4.85]]);

  // --- Cuerpo oeste y torre de ladrillo ---
  caja("cal", -21, -17, -3.9, 1.5, base, h(5));
  caja("teja", -21.15, -17, -4.05, 1.5, h(5), h(5.3));
  const torre = { u: -19.1, v: 3.9, lado: 4.6 };
  const cuadro = (m: Material, lado: number, y0: number, y1: number) =>
    caja(m, torre.u - lado / 2, torre.u + lado / 2, torre.v - lado / 2, torre.v + lado / 2, y0, y1);
  cuadro("cal", torre.lado, base, h(10)); // fuste enfoscado
  for (const du of [-1, 1]) for (const dv of [-1, 1]) // esquinas de ladrillo
    caja("ladrillo", torre.u + du * 2.32 - 0.3, torre.u + du * 2.32 + 0.3, torre.v + dv * 2.32 - 0.3, torre.v + dv * 2.32 + 0.3, base, h(10));
  cuadro("ladrillo", torre.lado + 0.15, h(10), h(16.4));
  cuadro("piedra", torre.lado + 0.5, h(16.4), h(16.7));
  for (const du of [-1, 0, 1]) for (const dv of [-1, 0, 1]) { // remates de la cornisa
    if (!du && !dv) continue;
    poner("piedra", new THREE.ConeGeometry(0.2, 0.75, 8).translate(torre.u + du * 2.35, h(17.05), torre.v + dv * 2.35));
  }
  cuadro("ladrillo", 2.1, h(16.7), h(18));
  poner("ladrillo", new THREE.ConeGeometry(1.5, 2.6, 8).translate(torre.u, h(19.3), torre.v));
  caja("hierro", torre.u - 0.05, torre.u + 0.05, torre.v - 0.05, torre.v + 0.05, h(20.5), h(21.4));
  caja("hierro", torre.u - 0.35, torre.u + 0.35, torre.v - 0.04, torre.v + 0.04, h(21), h(21.1));
  const vano = (ancho: number, alto: number) => {
    const f = new THREE.Shape(), m = ancho / 2;
    f.moveTo(-m, 0); f.lineTo(m, 0); f.lineTo(m, alto - m); f.absarc(0, alto - m, m, 0, Math.PI, false); f.lineTo(-m, 0);
    return new THREE.ShapeGeometry(f);
  };
  for (let k = 0; k < 4; k++) // en cada cara, dos huecos grandes y dos pequeños encima
    for (const x of [-0.85, 0.85])
      for (const [ancho, alto, desde] of [[1.05, 2.5, 11], [1, 1.5, 14.2]])
        poner("hueco", vano(ancho, alto).translate(x, h(desde), (torre.lado + 0.15) / 2 + 0.03).rotateY((k * Math.PI) / 2).translate(torre.u, 0, torre.v));

  // --- Plaza, según las fotos: murete blanco con verja y dos pilares, cruz, banco y dos cipreses (sin colisión) ---
  const cota = (u: number, v: number) => suelo(ORIGEN.x + u * Math.cos(GIRO) + v * Math.sin(GIRO), ORIGEN.z - u * Math.sin(GIRO) + v * Math.cos(GIRO));
  /** Caja apoyada en el terreno bajo su centro. */
  const apoyada = (m: Material, u: number, v: number, ancho: number, fondo: number, desde: number, alto: number) => {
    const s = cota(u, v);
    caja(m, u - ancho / 2, u + ancho / 2, v - fondo / 2, v + fondo / 2, s + desde, s + desde + alto);
  };
  const VERJA = 12.6, PUERTA = -4.1;
  for (let u = -17; u <= 5; u += 0.2) {
    if (Math.abs(u - PUERTA) < 1.75) continue; // la cancela
    apoyada("blanco", u, VERJA, 0.21, 0.3, -0.3, 1.1);
    apoyada("hierro", u, VERJA, 0.035, 0.035, 0.8, 1.35);
    apoyada("hierro", u, VERJA, 0.21, 0.04, 1.85, 0.04);
  }
  for (let u = PUERTA - 1.6; u <= PUERTA + 1.6; u += 0.2) apoyada("hierro", u, VERJA, 0.035, 0.035, 0.05, 2);
  for (const lado of [-1.95, 1.95]) {
    apoyada("blanco", PUERTA + lado, VERJA, 0.6, 0.6, -0.2, 2.6);
    apoyada("blanco", PUERTA + lado, VERJA, 0.75, 0.75, 2.4, 0.15);
  }
  // cruz de piedra sobre pedestal con placa oscura
  apoyada("piedra", -14.9, 13.7, 2, 1, -0.2, 0.45);
  apoyada("hierro", -14.9, 13.7, 1.2, 0.65, 0.25, 1.15);
  apoyada("piedra", -14.9, 13.7, 0.7, 0.55, 1.4, 0.2);
  apoyada("piedra", -14.9, 13.7, 0.24, 0.2, 1.6, 1.9);
  apoyada("piedra", -14.9, 13.7, 1.15, 0.2, 2.75, 0.24);
  // banco de forja
  apoyada("hierro", -16.8, 13.3, 2, 0.5, 0.42, 0.07);
  apoyada("hierro", -15.2, 13.07, 2, 0.07, 0.6, 0.35);
  for (const u of [-17.65, -15.95]) apoyada("hierro", u, 13.3, 0.07, 0.5, 0, 0.62);
  // ciprés
  const s = cota(-18.6, 11.2);
  poner("madera", new THREE.CylinderGeometry(0.2, 0.25, 1.6, 8).translate(-18.6, s + 0.8, 11.2));
  poner("cipres", new THREE.CylinderGeometry(1.5, 1.9, 4, 12).translate(-18.6, s + 3.4, 11.2));
  poner("cipres", new THREE.ConeGeometry(1.5, 5, 12).translate(-18.6, s + 7.9, 11.2));
  // el segundo, más alto, junto al arranque de la fachada (Street View, septiembre de 2025)
  const s2 = cota(-13.6, 10.9);
  poner("madera", new THREE.CylinderGeometry(0.18, 0.22, 1.4, 8).translate(-13.6, s2 + 0.7, 10.9));
  poner("cipres", new THREE.CylinderGeometry(1.15, 1.35, 6, 12).translate(-13.6, s2 + 4.3, 10.9));
  poner("cipres", new THREE.ConeGeometry(1.15, 5.5, 12).translate(-13.6, s2 + 10, 10.9));
  return piezas;
}
