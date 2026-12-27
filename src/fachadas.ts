import * as THREE from "three";

/** Texturas de fachada GENERADAS (no son fotos ni las fachadas reales). Claras para que el material las tiña. */
function lienzo(ancho: number, dibujar: (g: CanvasRenderingContext2D) => void, ajusteV: THREE.Wrapping) {
  const c = document.createElement("canvas");
  c.width = ancho; c.height = 256; // 256 px = una planta de 3,2 m; 80 px = 1 m
  const g = c.getContext("2d")!;
  g.fillStyle = "#fbfaf6"; g.fillRect(0, 0, ancho, 256);
  let semilla = ancho; // grano del encalado: pseudoaleatorio pero igual en cada carga
  const azar = (n: number) => { semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0; return Math.floor((semilla / 4294967296) * n); };
  for (let i = 0; i < ancho * 6; i++) {
    g.fillStyle = i % 2 ? "rgba(0,0,0,.03)" : "rgba(255,255,255,.5)";
    g.fillRect(azar(ancho), azar(256), 2, 2);
  }
  dibujar(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = ajusteV; t.anisotropy = 4;
  return t;
}

const reja = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  g.fillStyle = "#dddcd8"; g.fillRect(x - 8, y - 8, w + 16, h + 18);
  g.fillStyle = "#3d4a55"; g.fillRect(x, y, w, h);
  g.fillStyle = "#1d1f22";
  for (let i = 0; i <= 4; i++) g.fillRect(x + (i * (w - 3)) / 4, y - 4, 3, h + 8);
  for (const f of [0.15, 0.5, 0.85]) g.fillRect(x - 4, y + h * f, w + 8, 3);
};
const zocalo = (g: CanvasRenderingContext2D, ancho: number, color = "#a5a5a2", filo = "#858582") => {
  g.fillStyle = color; g.fillRect(0, 184, ancho, 72);
  g.fillStyle = filo; g.fillRect(0, 184, ancho, 5);
};

/** Grano de árido repetible, sin azar. Gris medio claro: solo modula el color de debajo. */
export function texturaFirme() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e6e6e6"; g.fillRect(0, 0, 256, 256);
  const tonos = ["#ffffff", "#c6c6c6", "#f4f4f4", "#b8b8b8", "#d8d8d8"];
  let semilla = 6139; // generador congruencial: mismo dibujo en cada carga, sin patrón visible
  const azar = (n: number) => { semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0; return Math.floor((semilla / 4294967296) * n); };
  for (let i = 0; i < 11000; i++) {
    g.fillStyle = tonos[azar(tonos.length)];
    const t = 1 + azar(3);
    g.fillRect(azar(256), azar(256), t, t);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/** Planta baja: tramo de 8 m con una ventana y una puerta. */
function puertaYVentana(g: CanvasRenderingContext2D, color?: string, filo?: string) {
  zocalo(g, 640, color, filo);
  reja(g, 120, 84, 84, 96);
  g.fillStyle = "#c2c1bd"; g.fillRect(410, 62, 110, 194);
  g.fillStyle = "#6b4a30"; g.fillRect(420, 72, 90, 184);
  g.fillStyle = "#4f3522"; for (const y of [86, 140, 196]) { g.fillRect(430, y, 30, 42); g.fillRect(470, y, 30, 42); }
  g.fillStyle = "#c9a54a"; g.fillRect(498, 164, 6, 6);
}

export function texturasFachada() {
  return {
    bajo: lienzo(640, (g) => puertaYVentana(g), THREE.ClampToEdgeWrapping),
    bajoOcre: lienzo(640, (g) => puertaYVentana(g, "#c49a3f", "#a57f2c"), THREE.ClampToEdgeWrapping),
    // Plantas altas que no dan a la calle: tramo de 4 m con una ventana (las que dan llevan relieve: balcones.ts).
    alto: lienzo(320, (g) => reja(g, 122, 62, 76, 130), THREE.RepeatWrapping),
    // Naves, corrales y paños cortos: solo encalado y zócalo.
    liso: lienzo(640, (g) => zocalo(g, 640), THREE.ClampToEdgeWrapping),
  };
}
