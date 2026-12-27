/** Paradas de autobús AÑADIDAS a petición: en Street View no se ve ninguna en estos dos puntos. */
import * as THREE from "three";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

/** Sitio (x, z), punto al que mira la marquesina y nombre del poste. */
export const PARADAS: { x: number; z: number; mira: P; nombre: string; ancho: number }[] = [
  { x: -3817.6, z: 4588, mira: [-3811, 4589.2], nombre: "La Vieja Escuela", ancho: 3.6 }, // EX-103, al otro lado del local
  { x: -3496.1, z: 4209.3, mira: [-3486.8, 4209.3], nombre: "Piscina", ancho: 3 }, // calle de la Fuente, frente a la portada
];

export function crearParadas(suelo: (x: number, z: number) => number, material: Material) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [];
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const m = (color: string) => mats.get(color) ?? mats.set(color, material(color)).get(color)!;
  const azul = "#1f5fa8", gris = "#8d9297";
  const vidrio = material("#9fc3cf", { transparent: true, opacity: 0.35, roughness: 0.15, depthWrite: false });
  for (const p of PARADAS) {
    const giro = Math.atan2(p.mira[0] - p.x, p.mira[1] - p.z), g = new THREE.Group(), w = p.ancho;
    g.position.set(p.x, suelo(p.x, p.z) + 0.1, p.z);
    g.rotation.y = giro; // +z local mira a la calzada
    const caja = (mat: THREE.Material, x: number, y: number, z: number, lx: number, ly: number, lz: number) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), mat);
      o.position.set(x, y, z);
      g.add(o);
      return o;
    };
    caja(m("#b7b2a8"), 0, -0.2, 0, w + 0.9, 0.42, 1.6); // solera
    for (const x of [-w / 2, w / 2]) for (const z of [-0.55, 0.45]) caja(m(gris), x, 1.25, z, 0.08, 2.5, 0.08);
    caja(m(azul), 0, 2.55, -0.02, w + 0.35, 0.12, 1.4); // cubierta
    caja(vidrio, 0, 1.35, -0.55, w - 0.08, 1.9, 0.03);
    for (const x of [-w / 2, w / 2]) caja(vidrio, x, 1.35, -0.1, 0.03, 1.9, 0.9);
    for (const y of [0.38, 2.32]) caja(m(gris), 0, y, -0.55, w, 0.06, 0.06);
    caja(m("#6a4a30"), 0, 0.46, -0.3, w * 0.72, 0.07, 0.4); // banco
    caja(m("#6a4a30"), 0, 0.78, -0.47, w * 0.72, 0.28, 0.05);
    for (const x of [-w * 0.3, w * 0.3]) caja(m("#2b2d30"), x, 0.22, -0.3, 0.07, 0.44, 0.32);

    // Poste con el rótulo, a un lado.
    const c = document.createElement("canvas");
    c.width = 256; c.height = 320;
    const t = c.getContext("2d")!;
    t.fillStyle = "#1f5fa8"; t.fillRect(0, 0, 256, 320);
    t.fillStyle = "#fff"; t.textAlign = "center"; t.font = "800 92px Arial, sans-serif"; t.fillText("BUS", 128, 120);
    t.fillRect(20, 150, 216, 150);
    t.fillStyle = "#111"; t.font = "700 46px Arial, sans-serif";
    const palabras = p.nombre === "La Vieja Escuela" ? ["La Vieja", "Escuela"] : [p.nombre];
    palabras.forEach((s, i) => t.fillText(s, 128, 232 - (palabras.length - 1) * 22 + i * 46, 200));
    const mapa = new THREE.CanvasTexture(c);
    mapa.colorSpace = THREE.SRGBColorSpace;
    mapa.anisotropy = 8;
    const rotulo = material("#ffffff", { map: mapa, emissive: new THREE.Color("#ffffff"), emissiveMap: mapa, emissiveIntensity: 0.18, side: THREE.FrontSide });
    const poste = w / 2 + 0.55;
    caja(m(gris), poste, 1.2, 0.4, 0.07, 2.4, 0.07);
    for (const lado of [1, -1]) { // el rótulo se lee desde los dos sentidos
      const cara = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.8), rotulo);
      cara.position.set(poste + lado * 0.045, 2.6, 0.4);
      cara.rotation.y = (lado * Math.PI) / 2;
      g.add(cara);
    }
    grupo.add(g);
    // Trasera y costados cuentan como pared al andar; por delante se entra.
    const mundo = (x: number, z: number): P => [p.x + x * Math.cos(giro) + z * Math.sin(giro), p.z - x * Math.sin(giro) + z * Math.cos(giro)];
    for (const [a, b] of [[mundo(-w / 2, -0.55), mundo(w / 2, -0.55)], [mundo(-w / 2, -0.55), mundo(-w / 2, 0.35)], [mundo(w / 2, -0.55), mundo(w / 2, 0.35)]])
      paredes.push([...a, ...b]);
  }
  grupo.traverse((o) => (o.userData.hito = "parada"));
  return { grupo, paredes, ficha: "Parada de autobús añadida a la réplica · No se ve en Street View; ubicación y diseño inventados" };
}
