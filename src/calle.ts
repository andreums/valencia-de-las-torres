import { cristalFarol, forjaFarol, CRISTAL, FORJA } from "./farol.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** [s, x, z, nx, nz, centro, mediaCalzada, aceraIzq, aceraDer] */
export type Punto = number[];
export interface Vado { id: string; lado: number; s: number; ancho: number }
export interface Fijo { id: string; tipo: "portal" | "cochera" | "placa" | "farol"; x: number; z: number; giro: number; edificio: string; texto?: string; procedencia?: string; aproximado?: boolean }
export interface Calle { id: string; bordillo: number; perfil: Punto[]; vados: Vado[]; fijos: Fijo[]; tapas: number[]; parches: number[] }

/** Altura de la calzada sobre el terreno y fondo de la rampa de un vado. */
export const CALZADA = 0.155, RAMPA = 0.8;

/** Elevación sobre el terreno en la acera, a distancia `d` del bordillo. Única fuente para dibujar y para pisar. */
export function alzaAcera(c: Calle, lado: number, s: number, d: number) {
  let k = 1; // fracción de bordillo
  for (const v of c.vados) {
    if (v.lado !== lado) continue;
    const dentro = Math.min(1, Math.max(0, (v.ancho / 2 + 0.5 - Math.abs(s - v.s)) / 0.5)); // transición de 50 cm a cada lado
    const rampa = 0.15 + 0.85 * Math.min(1, Math.max(0, d / RAMPA)); // 2 cm en el borde y sube
    k = Math.min(k, 1 - dentro * (1 - rampa));
  }
  return CALZADA + c.bordillo * k;
}

/** Devuelve la altura pisable y el firme en un punto del tramo, o null fuera de él. */
export function crearPisable(c: Calle) {
  const celdas = new Map<string, Punto[]>();
  for (const p of c.perfil) {
    const k = `${Math.floor(p[1] / 8)},${Math.floor(p[2] / 8)}`;
    if (!celdas.has(k)) celdas.set(k, []);
    celdas.get(k)!.push(p);
  }
  return (x: number, z: number): { alza: number; firme: "acera" | "calzada" } | null => {
    let mejor: Punto | null = null, coste = Infinity, t = 0, a = 0;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const p of celdas.get(`${Math.floor(x / 8) + i},${Math.floor(z / 8) + j}`) ?? []) {
          const dx = x - p[1], dz = z - p[2];
          const largo = dx * -p[4] + dz * p[3], lateral = dx * p[3] + dz * p[4]; // a lo largo y a la izquierda
          if (Math.abs(largo) > 0.6 || Math.abs(lateral) > 7) continue;
          const e = dx * dx + dz * dz; // el punto del eje más cercano (en las curvas, otro tramo no puede ganar)
          if (e < coste) { coste = e; mejor = p; t = lateral - p[5]; a = largo; }
        }
    if (!mejor) return null;
    const lado = t > 0 ? 1 : -1, fuera = Math.abs(t) - mejor[6];
    if (fuera <= 0) return { alza: CALZADA, firme: "calzada" };
    if (fuera <= mejor[lado > 0 ? 7 : 8] + 0.05) return { alza: alzaAcera(c, lado, mejor[0] + a, fuera), firme: "acera" };
    return null;
  };
}

function lienzo(ancho: number, alto: number, pintar: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = ancho; c.height = alto;
  pintar(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Aceras, bordillos, calzada del tramo, portales, placas y remiendos. */
export function crearCalle(c: Calle, suelo: (x: number, z: number) => number, material: (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial,
  conOrto: (g: THREE.BufferGeometry) => THREE.BufferGeometry) {
  const grupo = new THREE.Group(), detalle = new THREE.Group();
  grupo.add(detalle);
  const losas = lienzo(128, 128, (g) => {
    g.fillStyle = "#b9b7b2"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? "255,255,255" : "70,60,50"},.12)`; g.fillRect((i * 37) % 128, (i * 91) % 128, 2, 2); }
    g.strokeStyle = "#8d8b86"; g.lineWidth = 3;
    g.strokeRect(0, 0, 64, 64); g.strokeRect(64, 0, 64, 64); g.strokeRect(0, 64, 64, 64); g.strokeRect(64, 64, 64, 64);
  });
  losas.wrapS = losas.wrapT = THREE.RepeatWrapping;

  const en = (p: Punto, t: number) => [p[1] + p[3] * (p[5] + t), p[2] + p[4] * (p[5] + t)];
  const vertice = (p: Punto, t: number, alza: number) => { const [x, z] = en(p, t); return [x, suelo(x, z) + alza, z]; };
  const malla = (pos: number[], m: THREE.Material, padre: THREE.Object3D, escalaUv = 1, sobreOrto = false) => {
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const uv = new Float32Array((pos.length / 3) * 2);
    for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3] / escalaUv; uv[i * 2 + 1] = pos[i * 3 + 2] / escalaUv; }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    if (sobreOrto) conOrto(g); // la calzada se ve con la ortofoto, como el resto de calles
    g.computeVertexNormals();
    padre.add(new THREE.Mesh(g, m));
  };
  const cuad = (pos: number[], a: number[], b: number[], d: number[], e: number[]) => pos.push(...a, ...b, ...d, ...b, ...e, ...d);

  const firme: number[] = [], acera: number[] = [], canto: number[] = [];
  for (let i = 1; i < c.perfil.length; i++) {
    const p = c.perfil[i - 1], q = c.perfil[i];
    for (const [a, b] of [[-1, -0.5], [-0.5, 0], [0, 0.5], [0.5, 1]])
      cuad(firme, vertice(p, a * p[6], CALZADA), vertice(q, a * q[6], CALZADA), vertice(p, b * p[6], CALZADA), vertice(q, b * q[6], CALZADA));
    for (const lado of [1, -1]) {
      const wp = p[lado > 0 ? 7 : 8], wq = q[lado > 0 ? 7 : 8];
      if (!wp || !wq) continue;
      const cortes = [0, 0.25, 0.5, RAMPA, 10];
      for (let k = 1; k < cortes.length; k++) {
        const v = (pt: Punto, w: number, d: number) => { const dd = Math.min(w, d); return vertice(pt, lado * (pt[6] + dd), alzaAcera(c, lado, pt[0], dd)); };
        if (cortes[k - 1] < Math.max(wp, wq)) cuad(acera, v(p, wp, cortes[k - 1]), v(q, wq, cortes[k - 1]), v(p, wp, cortes[k]), v(q, wq, cortes[k]));
      }
      cuad(canto, vertice(p, lado * p[6], CALZADA - 0.02), vertice(q, lado * q[6], CALZADA - 0.02),
        vertice(p, lado * p[6], alzaAcera(c, lado, p[0], 0)), vertice(q, lado * q[6], alzaAcera(c, lado, q[0], 0)));
    }
  }
  const matFirme = material("#8d8a86"), matAcera = material("#ffffff", { map: losas });
  malla(firme, matFirme, grupo, 1, true);
  malla(acera, matAcera, grupo, 0.8);
  malla(canto, material("#aeaca7"), grupo);

  // Tapas de registro y parches de firme: decorativos, posición aproximada.
  const enEje = (s: number) => c.perfil.reduce((a, b) => (Math.abs(b[0] - s) < Math.abs(a[0] - s) ? b : a));
  const hierro = material("#3c3a37"), aro = material("#55514b");
  const tapas = new THREE.InstancedMesh(new THREE.CircleGeometry(0.32, 20).rotateX(-Math.PI / 2), hierro, c.tapas.length);
  const aros = new THREE.InstancedMesh(new THREE.RingGeometry(0.32, 0.4, 20).rotateX(-Math.PI / 2), aro, c.tapas.length);
  const o = new THREE.Object3D();
  c.tapas.forEach((s, i) => {
    const [x, y, z] = vertice(enEje(s), (i % 2 ? 0.7 : -0.6), CALZADA + 0.02);
    o.position.set(x, y, z);
    o.updateMatrix();
    tapas.setMatrixAt(i, o.matrix);
    aros.setMatrixAt(i, o.matrix);
  });
  detalle.add(tapas, aros);
  const parches: number[] = [];
  c.parches.forEach((s, i) => {
    const p = enEje(s), q = enEje(s + 1.6), t = i % 2 ? -1.4 : 0.2;
    cuad(parches, vertice(p, t, CALZADA + 0.015), vertice(q, t, CALZADA + 0.015), vertice(p, t + 1.1, CALZADA + 0.015), vertice(q, t + 1.1, CALZADA + 0.015));
  });
  malla(parches, material("#6f6d69"), detalle);

  // Portales y cocheras: marco saliente, hoja rehundida, zócalo y reja. Mirando a +z antes de girar.
  const tocables: THREE.Object3D[] = [];
  let piezas = new Map<string, THREE.BufferGeometry[]>();
  const poner = (color: string, f: Fijo, y: number, g: THREE.BufferGeometry) => {
    g.rotateY(f.giro).translate(f.x, y, f.z);
    if (!piezas.has(color)) piezas.set(color, []);
    piezas.get(color)!.push(g.index ? g.toNonIndexed() : g);
  };
  const caja = (color: string, f: Fijo, y: number, ancho: number, alto: number, fondo: number, u: number, abajo: number, fuera: number) =>
    poner(color, f, y, new THREE.BoxGeometry(ancho, alto, fondo).translate(u, abajo + alto / 2, fuera));
  /** Funde las piezas acumuladas de un elemento en mallas tocables. */
  const publicar = (f: Fijo) => {
    piezas.forEach((lista, color) => {
      const m = new THREE.Mesh(mergeGeometries(lista), material(color));
      m.userData.calle = f;
      detalle.add(m);
      tocables.push(m);
    });
    piezas = new Map();
  };
  for (const f of c.fijos) {
    const y = Math.min(suelo(f.x, f.z), suelo(f.x + Math.sin(f.giro), f.z + Math.cos(f.giro))) + CALZADA;
    if (f.tipo === "placa") {
      const t = lienzo(512, 256, (g) => { // azulejo blanco con cenefa y letras negras
        g.fillStyle = "#f6f4ec"; g.fillRect(0, 0, 512, 256);
        g.strokeStyle = "#1c1c1c"; g.lineWidth = 6; g.strokeRect(6, 6, 500, 244); g.strokeRect(26, 26, 460, 204);
        for (let x = 20; x < 500; x += 18) { g.fillStyle = "#1c1c1c"; g.fillRect(x, 12, 8, 8); g.fillRect(x, 236, 8, 8); }
        const [primera, ...resto] = (f.texto ?? "").toUpperCase().split(" ");
        g.fillStyle = "#1c1c1c"; g.font = "700 70px 'Arial Narrow', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(primera, 256, 92, 420);
        g.fillText(resto.join(" "), 256, 172, 420);
      });
      const placa = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.33), material("#ffffff", { map: t }));
      placa.position.set(f.x + Math.sin(f.giro) * 0.06, y + 2.55, f.z + Math.cos(f.giro) * 0.06);
      placa.rotation.y = f.giro;
      placa.userData.calle = f;
      detalle.add(placa);
      tocables.push(placa);
      continue;
    }
    if (f.tipo === "farol") { // farol de forja en brazo, a unos 3 m
      const alto = y + 2.9;
      poner(FORJA, f, alto, forjaFarol(0.55).translate(0, 0.27, 0.55));
      poner(CRISTAL, f, alto, cristalFarol().translate(0, 0.27, 0.55));
      publicar(f);
      continue;
    }
    const cochera = f.tipo === "cochera", ancho = cochera ? 2.6 : 1.1, alto = cochera ? 2.4 : 2.3, b = c.bordillo;
    const yb = y + (cochera ? 0 : b); // el portal arranca a la altura de la acera
    for (const s of [-1, 1]) {
      caja("#c4c3bf", f, yb, 0.2, alto + 0.3, 0.16, s * (ancho / 2 + 0.1), -0.3, 0.07); // jambas
    }
    caja("#c4c3bf", f, yb, ancho + 0.5, 0.22, 0.2, 0, alto, 0.08); // dintel
    caja("#aaa9a5", f, yb, ancho + 0.2, 0.3, 0.3, 0, -0.22, 0.12); // umbral
    caja(cochera ? "#5d6b5a" : "#5a3a24", f, yb, ancho, alto, 0.04, 0, 0, 0.02); // hoja, rehundida respecto al marco
    if (cochera) for (let k = 1; k < 8; k++) caja("#47533f", f, yb, ancho - 0.1, 0.025, 0.02, 0, k * 0.29, 0.05);
    else {
      for (const s of [-1, 1]) for (const h of [0.25, 1.05]) caja("#492d1b", f, yb, 0.36, 0.62, 0.02, s * 0.25, h, 0.05);
      caja("#c9a227", f, yb, 0.05, 0.05, 0.05, 0.36, 1.05, 0.075);
      for (let k = -2; k <= 2; k++) caja("#26282b", f, yb, 0.025, 0.4, 0.025, k * 0.16, 1.82, 0.07); // reja
    }
    publicar(f);
  }

  const mitad = c.perfil[Math.floor(c.perfil.length / 2)];
  const NOMBRE = { portal: "Portal", cochera: "Cochera con vado", placa: "Placa de calle", farol: "Farol" };
  const ficha = (f: Fijo) => `${NOMBRE[f.tipo]}${f.texto ? ` «${f.texto}»` : ""} · ${f.aproximado === false ? "documentado" : "APROXIMADO"} · ${f.procedencia ?? "sin procedencia"} · ${f.id}`;
  return {
    grupo, matFirme, tocables, detalle, ficha,
    /** El detalle pequeño solo se dibuja cerca. */
    acercar(x: number, z: number) { detalle.visible = Math.hypot(x - mitad[1], z - mitad[2]) < 130; },
  };
}
