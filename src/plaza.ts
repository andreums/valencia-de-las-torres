/** Plaza de España sin carpa: ayuntamiento, plataforma, farola, bancos y empedrado. APROXIMADO: plantas según Catastro y
 *  PNOA; aspecto mirando Street View de agosto de 2021, a ojo; sin imágenes ni medidas de Google. */
import * as THREE from "three";
import { cristalFarol, forjaFarol, CRISTAL, FORJA } from "./farol.ts";
import { rotulo } from "./barsol";
import { marco } from "./hitos";
import { piezas } from "./comercios";
import { cantos } from "./pilar";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

/** Losas pisables y muebles (x, z, radio): los usan el apoyo de peatones y sus pruebas. */
export const LOSAS: { anillos: P[][]; alza: number }[] = [
  { anillos: [[[-3570, 4416.5], [-3563, 4411.5], [-3556.5, 4411], [-3562.5, 4438.5], [-3570, 4437]]], alza: 0.2 },
  { anillos: [[[-3584.5, 4429.9], [-3571.2, 4417.8], [-3569.3, 4417.2], [-3567.9, 4419.3], [-3569.7, 4434.6], [-3579.5, 4432.8]]], alza: 0.32 },
  { anillos: [[[-3430.1, 4349.2], [-3400.5, 4347.3], [-3399.3, 4349.4], [-3407.6, 4363.3], [-3425.5, 4370.4], [-3427, 4362.5]]], alza: 0.19 }, // plaza de la iglesia
];
export const MUEBLES: [number, number, number][] = [
  [-3572.5, 4421.5, 0.4], [-3570.6, 4421.8, 0.85], [-3573, 4419.9, 0.85], [-3571.2, 4430, 0.85],
  [-3576.8, 4424.2, 0.35], [-3580.6, 4427.6, 0.35], [-3570.2, 4425.6, 0.35], [-3577.5, 4432, 0.35], [-3583.6, 4427, 0.65], [-3580.5, 4424, 0.55],
];

export function crearPlaza(suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group(), blanco = "#f4f3ee", sombra = "#dcdad3", oscuro = "#222a30", madera = "#4a2f22", hierro = "#2b2d30";

  /** Losa de planta poligonal pegada al terreno, `alza` sobre él; con `borde`, con canto hasta el suelo. */
  const losa = (planta: P[], alza: number, mat: THREE.Material, borde?: string) => {
    const tris = THREE.ShapeUtils.triangulateShape(planta.map(([x, z]) => new THREE.Vector2(x, z)), []);
    const pos: number[] = [], uv: number[] = [];
    const vertice = ([x, z]: P, h: number) => { pos.push(x, suelo(x, z) + h, z); uv.push(x / 1.8, z / 1.8); };
    const dividir = (a: P, b: P, c: P, n: number) => {
      if (!n) return [a, b, c].forEach((v) => vertice(v, alza));
      const m = (p: P, q: P): P => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ab = m(a, b), bc = m(b, c), ca = m(c, a);
      for (const t of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]] as P[][]) dividir(t[0], t[1], t[2], n - 1);
    };
    for (const [i, j, k] of tris) dividir(planta[i], planta[j], planta[k], 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    mat.side = THREE.DoubleSide;
    grupo.add(new THREE.Mesh(g, mat));
    if (!borde) return;
    const canto: number[] = [];
    planta.forEach((a, i) => {
      const b = planta[(i + 1) % planta.length];
      for (let k = 0; k < 16; k++) {
        const [p, q] = [k, k + 1].map((n): P => [a[0] + ((b[0] - a[0]) * n) / 16, a[1] + ((b[1] - a[1]) * n) / 16]);
        const yp = suelo(...p), yq = suelo(...q);
        canto.push(p[0], yp, p[1], q[0], yq, q[1], q[0], yq + alza, q[1], p[0], yp, p[1], q[0], yq + alza, q[1], p[0], yp + alza, p[1]);
      }
    });
    const c = new THREE.BufferGeometry();
    c.setAttribute("position", new THREE.Float32BufferAttribute(canto, 3));
    c.computeVertexNormals();
    grupo.add(new THREE.Mesh(c, material(borde, { side: THREE.DoubleSide })));
  };

  const empedrado = cantos();
  losa(LOSAS[0].anillos[0], LOSAS[0].alza, material("#8e877c", { map: empedrado }));
  losa(LOSAS[1].anillos[0], LOSAS[1].alza, material("#c9c1b4", { map: empedrado }), "#8b7a62");
  losa([[-3576.3, 4425.6], [-3573.7, 4425.2], [-3573.2, 4428.3], [-3575.8, 4428.7]], 0.335, material("#d3a98a"));
  losa([[-3575.4, 4426.3], [-3574.4, 4426.1], [-3574.1, 4427.6], [-3575.1, 4427.8]], 0.345, material("#a8a39a"));

  // Plaza de la iglesia: solera clara de hormigón, según la ortofoto.
  losa(LOSAS[2].anillos[0], LOSAS[2].alza, material("#cbc6bb"));

  const poner = (g: THREE.BufferGeometry, color: string, x: number, alto: number, z: number, giro = 0) => {
    const o = new THREE.Mesh(g, material(color));
    o.position.set(x, suelo(x, z) + alto, z);
    o.rotation.y = giro;
    grupo.add(o);
  };
  // Farola de fundición con cuatro faroles.
  const [fx, fz] = [-3572.5, 4421.5];
  poner(new THREE.CylinderGeometry(0.22, 0.3, 0.6, 10), hierro, fx, 0.6, fz);
  poner(new THREE.CylinderGeometry(0.07, 0.11, 3.8, 10), hierro, fx, 2.7, fz);
  poner(new THREE.BoxGeometry(1.3, 0.05, 0.05), hierro, fx, 4.1, fz);
  poner(new THREE.BoxGeometry(0.05, 0.05, 1.3), hierro, fx, 4.1, fz);
  for (const [dx, dz, y] of [[-0.65, 0, 4.3], [0.65, 0, 4.3], [0, -0.65, 4.3], [0, 0.65, 4.3], [0, 0, 4.8]]) {
    poner(cristalFarol(), CRISTAL, fx + dx, y, fz + dz);
    poner(forjaFarol(), FORJA, fx + dx, y, fz + dz);
  }
  // Bancos de forja mirando hacia fuera de la farola.
  for (const [x, z, giro] of [[-3570.6, 4421.8, Math.PI / 2], [-3573, 4419.9, Math.PI * 0.85], [-3571.2, 4430, Math.PI / 2]] as const) {
    const g = new THREE.Group();
    const pieza = (w: number, h: number, d: number, px: number, py: number, pz: number) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(hierro));
      o.position.set(px, py, pz);
      g.add(o);
    };
    pieza(1.7, 0.06, 0.5, 0, 0.45, 0);
    pieza(1.7, 0.07, 0.04, 0, 0.92, -0.24);
    for (let k = -8; k <= 8; k++) pieza(0.035, 0.46, 0.03, k * 0.1, 0.68, -0.24);
    for (const px of [-0.82, 0.82]) { pieza(0.06, 0.45, 0.46, px, 0.22, 0); pieza(0.06, 0.05, 0.5, px, 0.66, 0); }
    g.position.set(x, suelo(x, z) + 0.32, z);
    g.rotation.y = giro;
    grupo.add(g);
  }
  // Macetones con seto redondo, ciprés y contenedor azul.
  for (const [x, z] of [[-3576.8, 4424.2], [-3580.6, 4427.6], [-3570.2, 4425.6], [-3577.5, 4432]]) {
    poner(new THREE.CylinderGeometry(0.32, 0.24, 0.65, 14), "#77736c", x, 0.62, z);
    poner(new THREE.IcosahedronGeometry(0.34, 1), "#4d6b36", x, 1.18, z);
  }
  poner(new THREE.ConeGeometry(0.65, 4.6, 12), "#3f5b32", -3583.6, 2.6, 4427);
  poner(new THREE.BoxGeometry(0.8, 1.15, 0.7), "#2a55b8", -3580.5, 0.6, 4424, 0.7);

  // Fachada norte del ayuntamiento (Catastro 1749701QC6514N).
  const F = marco([-3569.5, 4438.5], [-3579.8, 4434.3], suelo, material), L = F.largo, frente = 0.34;
  F.caja(blanco, L / 2, -0.5, 0.15, L, 7.9, 0.34);
  F.caja(sombra, L / 2, 3.45, frente, L, 0.22, 0.14);
  F.caja(sombra, L / 2, 7.4, frente, L + 0.2, 0.18, 0.3);
  for (const u of [0.18, L - 0.18]) { F.caja("#fbfaf6", u, -0.5, frente, 0.36, 8.4, 0.1); F.caja(sombra, u, 7.9, 0.2, 0.46, 0.14, 0.46); }
  { // Frontón ancho y bajo, con el reloj dentro.
    const t = new THREE.Shape();
    t.moveTo(-3.7, 0); t.lineTo(3.7, 0); t.lineTo(0, 1.75); t.lineTo(-3.7, 0);
    F.poner(new THREE.ExtrudeGeometry(t, { depth: 0.34, bevelEnabled: false }), F.m(blanco), L / 2, 7.45, frente - 0.34);
  }
  const hueco = (u: number, abajo: number, ancho: number, alto: number, arco: boolean) => {
    const s = new THREE.Shape(), r = ancho / 2;
    s.moveTo(-r, 0); s.lineTo(r, 0);
    if (arco) { s.lineTo(r, alto - r); s.absarc(0, alto - r, r, 0, Math.PI, false); } else { s.lineTo(r, alto); s.lineTo(-r, alto); }
    s.lineTo(-r, 0);
    F.poner(new THREE.ShapeGeometry(s, 14), F.m(oscuro), u, abajo, frente + 0.01);
    F.caja(madera, u, abajo, frente + 0.02, 0.06, alto - (arco ? r : 0), 0.02);
    F.caja(madera, u, abajo + alto - (arco ? r : 0.06), frente + 0.02, ancho, 0.06, 0.02);
    F.caja(sombra, u, abajo - 0.1, frente + 0.03, ancho + 0.2, 0.1, 0.1);
  };
  const { reja, arco, farol } = piezas(F);
  for (let k = 0; k < 7; k++) arco(1.29 + (k * (L - 2.58)) / 6, 4.35, 1, 1.9, madera, frente + 0.02);
  for (const u of [1.55, 3.25, L - 3.25, L - 1.55]) {
    hueco(u, 0.75, 1.1, 2.3, false);
    reja(u, 0.7, 1.2, 2.4, frente + 0.1);
  }
  F.caja(madera, L / 2, -0.1, frente + 0.02, 1.55, 3, 0.04);
  F.caja("#1c120c", L / 2, -0.1, frente + 0.05, 0.05, 3, 0.02);
  reja(L / 2, -0.1, 1.5, 2.95, frente + 0.08);
  for (const du of [-1.05, 1.05]) F.poner(new THREE.CylinderGeometry(0.13, 0.16, 3.1, 12), F.m("#fbfaf6"), L / 2 + du, 1.45, frente + 0.16);
  F.caja("#fbfaf6", L / 2, 3, frente + 0.14, 2.6, 0.28, 0.34);
  F.cartel(rotulo(512, 64, [["CASA AYUNTAMIENTO", 34, 42]], "#f4f3ee", "#2b2d30"), 2.4, 0.3, L / 2, 3.9, frente + 0.09);
  // Reloj en el frontón.
  F.poner(new THREE.CircleGeometry(0.46, 28), F.m(hierro), L / 2, 8.15, frente + 0.02);
  F.poner(new THREE.CircleGeometry(0.39, 28), F.m("#fbfaf6"), L / 2, 8.15, frente + 0.03);
  F.caja(hierro, L / 2, 8.14, frente + 0.05, 0.04, 0.3, 0.01);
  F.caja(hierro, L / 2 + 0.1, 8.13, frente + 0.05, 0.22, 0.04, 0.01);
  // Banderas de la Unión Europea, España y Extremadura, en abanico desde el mismo soporte.
  ([[["#1f3f99", "#1f3f99", "#1f3f99"], 0.45], [["#c8202a", "#f5c518", "#c8202a"], 0], [["#2e8b45", "#f4f4f4", "#1c1c1c"], -0.45]] as const).forEach(([franjas, giro]) => {
    const asta = new THREE.Group();
    const pieza = (color: string, x: number, y: number, z: number, w: number, h: number) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), F.m(color));
      o.position.set(x, y, z);
      asta.add(o);
    };
    pieza("#9aa0a6", 0, 0.95, 0, 0.045, 1.9);
    franjas.forEach((color, i) => pieza(color, 0.04 + 0.13 * i, 1.35, 0, 0.13, 1.05));
    asta.position.set(L / 2, 4.15, frente + 0.3);
    asta.rotation.set(0.5, 0, giro);
    F.grupo.add(asta);
  });
  for (const u of [0.35, L - 0.35]) farol(u, 3.9);
  F.cartel(rotulo(256, 128, [["PLAZA DE", 40, 36], ["ESPAÑA", 88, 44]], "#f4f3ee", "#2b2d30"), 0.55, 0.28, 0.75, 3.05, frente + 0.08);
  for (const u of [0.9, 4.2, L - 4.2, L - 0.9]) {
    F.poner(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 12), F.m("#2e2c2a"), u, 0.3, frente + 0.55);
    F.poner(new THREE.IcosahedronGeometry(0.24, 1), F.m("#4d6b36"), u, 0.68, frente + 0.55);
  }
  grupo.add(F.grupo);
  grupo.traverse((o) => (o.userData.hito = "plaza"));
  return { grupo, ficha: "Plazas de España (con el Ayuntamiento) y de la iglesia · Modelo APROXIMADO, sin carpa (Catastro, PNOA y Street View de agosto de 2021, a ojo)" };
}
