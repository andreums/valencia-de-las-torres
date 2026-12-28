/** Las dos paradas de autobús del pueblo, dibujadas a ojo a partir de Street View (septiembre de 2025). */
import * as THREE from "three";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

/** En el Catastro, la parada de la calle de la Fuente figura como un edificio de 5×6 m: no se dibuja como casa. */
export const EDIFICIO_PARADA = "1752301QC6515S";

/** Sitio (x, z), punto al que mira el frente abierto, nombre, ancho y modelo. */
export const PARADAS: { x: number; z: number; mira: P; nombre: string; ancho: number; modelo: "verde" | "junta" }[] = [
  { x: -3793.8, z: 4564.5, mira: [-3799.8, 4572.5], nombre: "Cartuja", ancho: 4.4, modelo: "verde" }, // esquina de Cartuja con la EX-103
  { x: -3484.4, z: 4176.2, mira: [-3493, 4176.2], nombre: "La Fuente", ancho: 4.4, modelo: "junta" }, // calle de la Fuente, 20
];

export function crearParadas(suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [];
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string) => mats.get(color) ?? mats.set(color, material(color)).get(color)!;
  const rotulo = (ancho: number, alto: number, fondo: string, tinta: string, lineas: string[]) => {
    const c = document.createElement("canvas");
    c.width = 512; c.height = Math.round((512 * alto) / ancho);
    const t = c.getContext("2d")!;
    t.fillStyle = fondo; t.fillRect(0, 0, c.width, c.height);
    t.fillStyle = tinta; t.textAlign = "center"; t.textBaseline = "middle";
    const paso = c.height / (lineas.length + 0.4);
    t.font = `700 ${Math.round(paso * 0.68)}px Arial, sans-serif`;
    lineas.forEach((s, i) => t.fillText(s, 256, paso * (i + 0.7), 490));
    const mapa = new THREE.CanvasTexture(c);
    mapa.colorSpace = THREE.SRGBColorSpace;
    mapa.anisotropy = 8;
    return new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), material("#ffffff", { map: mapa }));
  };

  for (const p of PARADAS) {
    const giro = Math.atan2(p.mira[0] - p.x, p.mira[1] - p.z), g = new THREE.Group(), w = p.ancho;
    g.position.set(p.x, suelo(p.x, p.z) + 0.1, p.z);
    g.rotation.y = giro; // +z local mira al frente abierto
    const pon = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => {
      o.position.set(x, y, z);
      g.add(o);
      return o;
    };
    const caja = (color: string, x: number, y: number, z: number, lx: number, ly: number, lz: number) =>
      pon(new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), m(color)), x, y, z);

    if (p.modelo === "junta") { // obra encalada con zócalo de piedra, frente en arco y tejadillo
      const blanco = "#f4f2ec", piedra = "#a8957a", teja = "#a4553a";
      caja("#b3ada2", 0, -0.15, 0.1, w + 0.8, 0.42, 2.7); // acera
      caja(blanco, 0, 1.45, -0.9, w, 2.7, 0.2);
      for (const lado of [-1, 1]) {
        caja(blanco, lado * (w / 2 - 0.1), 1.45, -0.1, 0.2, 2.7, 1.4);
        caja(piedra, lado * (w / 2 - 0.1), 0.45, -0.1, 0.24, 0.8, 1.44);
        const v = new THREE.Shape().moveTo(-0.22, 0).lineTo(0.22, 0).lineTo(0.22, 0.6).absarc(0, 0.6, 0.22, 0, Math.PI, false).lineTo(-0.22, 0);
        pon(new THREE.Mesh(new THREE.ShapeGeometry(v), m("#4b4a44")), lado * (w / 2 + 0.005), 1.15, -0.15).rotation.y = (lado * Math.PI) / 2;
      }
      caja(piedra, 0, 0.45, -0.78, w - 0.4, 0.8, 0.06);
      const a = w / 2, f = new THREE.Shape().moveTo(-a, 0).lineTo(-a, 2.8).lineTo(a, 2.8).lineTo(a, 0).lineTo(a - 0.3, 0)
        .lineTo(a - 0.3, 1.4).quadraticCurveTo(a - 0.35, 2.15, a - 1.1, 2.15).lineTo(1.1 - a, 2.15).quadraticCurveTo(0.35 - a, 2.15, 0.3 - a, 1.4).lineTo(0.3 - a, 0).lineTo(-a, 0);
      pon(new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: 0.2, bevelEnabled: false }), m(blanco)), 0, 0.1, 0.6);
      pon(rotulo(2.9, 0.48, blanco, "#55564f", ["JUNTA DE EXTREMADURA", "PARADA DE AUTOBUSES"]), 0, 2.56, 0.806);
      caja(teja, 0, 2.99, -0.1, w + 0.3, 0.13, 2.1).rotation.x = 0.07;
      for (const x of [-0.95, 0.95]) { // bancos de hormigón
        caja("#e4e1d8", x, 0.52, -0.5, 1.6, 0.14, 0.45);
        for (const d of [-0.66, 0.66]) caja("#e4e1d8", x + d, 0.27, -0.5, 0.2, 0.4, 0.4);
      }
      pon(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.6, 12), m("#3a3d42")), a - 0.35, 0.75, 1.1);
      for (const x of [a - 0.6, a - 0.1]) caja("#8d9297", x, 0.45, 1.1, 0.04, 0.8, 0.04);
    } else { // postes verdes, cubierta curva y respaldo de paneles blancos
      const verde = "#2f8a4c", blanco = "#eeede8";
      caja("#d9d6cd", 0, -0.1, 0.1, w + 1.2, 0.42, 2.6); // andén
      caja(blanco, 0.15, 1.2, -0.7, w - 0.2, 1.9, 0.1);
      for (const y of [0.75, 1.3, 1.85]) caja("#b9b8b2", 0.15, y, -0.645, w - 0.2, 0.015, 0.005);
      for (const x of [-w / 2, w / 2]) for (const z of [-0.75, 0.6]) caja(verde, x, 1.4, z, 0.1, 2.6, 0.1);
      for (const y of [0.35, 2.05]) caja(verde, w / 2, y, -0.07, 0.07, 0.07, 1.35);
      caja(verde, w / 2 - 0.45, 1.2, 0.6, 0.06, 2.1, 0.06);
      caja(verde, w / 2 - 0.22, 2.22, 0.6, 0.5, 0.06, 0.06);
      const R = 2.2, arco = 0.9;
      const techo = new THREE.Mesh(new THREE.CylinderGeometry(R, R, w + 0.6, 14, 1, true, Math.PI / 2 - arco / 2, arco), material("#b9bcb6", { side: THREE.DoubleSide, roughness: 0.6 }));
      pon(techo, 0, 2.85 - R, -0.05).rotation.z = Math.PI / 2;
      caja(blanco, 0.1, 0.56, -0.45, w - 0.7, 0.08, 0.42); // banco corrido
      for (const x of [-w * 0.32, 0, w * 0.32]) caja(verde, x, 0.32, -0.45, 0.06, 0.42, 0.3);
      // Tótem a un lado y banco rojo al otro.
      caja(verde, -w / 2 - 1.2, 1.55, 0.2, 0.12, 3.1, 0.12);
      caja("#e9e8e2", -w / 2 - 0.95, 1.25, 0.2, 0.4, 1.9, 0.06);
      caja(verde, -w / 2 - 0.95, 2.95, 0.2, 0.75, 0.4, 0.1);
      const rojo = "#b8322c", x = w / 2 + 1.5;
      caja(rojo, x, 0.36, 0.55, 1.7, 0.08, 0.45);
      caja(rojo, x, 0.72, 0.3, 1.7, 0.4, 0.06);
      pon(rotulo(1.55, 0.3, rojo, "#ffffff", ["VALENCIA DE LAS TORRES"]), x, 0.74, 0.335);
      for (const d of [-0.8, 0.8]) caja("#c9cacc", x + d, 0.2, 0.45, 0.07, 0.6, 0.5);
    }
    grupo.add(g);
    // Trasera y costados cuentan como pared al andar; por delante se entra.
    const mundo = (x: number, z: number): P => [p.x + x * Math.cos(giro) + z * Math.sin(giro), p.z - x * Math.sin(giro) + z * Math.cos(giro)];
    const fondo = p.modelo === "junta" ? -0.9 : -0.7;
    for (const [a, b] of [[mundo(-w / 2, fondo), mundo(w / 2, fondo)], [mundo(-w / 2, fondo), mundo(-w / 2, 0.6)], [mundo(w / 2, fondo), mundo(w / 2, 0.6)]])
      paredes.push([...a, ...b]);
  }
  grupo.traverse((o) => (o.userData.hito = "parada"));
  return { grupo, paredes, ficha: "Parada de autobús · Dibujada a partir de Street View (septiembre de 2025)" };
}
