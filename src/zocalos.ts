/** Texturas de zócalo y cerco DIBUJADAS por código, imitando los acabados que se ven en la calle. No son fotos. */
import * as THREE from "three";

export type Acabado = "granito" | "azulejo" | "gotele" | "lajas" | "chino";

/** 256 px = 1,6 m. Claras: el material las tiñe. */
function pintar(tipo: Acabado) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  let semilla = tipo.length * 6139;
  const azar = (n: number) => { semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0; return Math.floor((semilla / 4294967296) * n); };
  g.fillStyle = tipo === "lajas" || tipo === "azulejo" ? "#c9c6c0" : "#e8e6e2"; // junta
  g.fillRect(0, 0, 256, 256);
  const grano = (tonos: string[], n: number, min: number, max: number) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = tonos[azar(tonos.length)];
      const t = min + azar(max - min + 1);
      g.fillRect(azar(256), azar(256), t, t);
    }
  };
  if (tipo === "granito") grano(["#ffffff", "#a9a4a0", "#d8d2cc", "#8f8a88", "#f3ede8"], 9000, 1, 3);
  if (tipo === "chino") grano(["#ffffff", "#b9aa9c", "#dccbbd", "#8f8278", "#f1e6da"], 2600, 3, 6);
  if (tipo === "gotele") for (let i = 0; i < 1500; i++) {
    const x = azar(256), y = azar(256), r = 2 + azar(3);
    g.fillStyle = "rgba(0,0,0,.16)"; g.beginPath(); g.arc(x + 1, y + 1.5, r, 0, 7); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  if (tipo === "azulejo") for (let f = 0; f < 16; f++) // piezas de 20 × 10 cm a matajunta
    for (let k = -1; k < 8; k++) {
      g.fillStyle = ["#ffffff", "#e9e4da", "#f6f2ea", "#ddd8cf"][azar(4)];
      g.fillRect(k * 32 + (f % 2) * 16, f * 16 + 1, 31, 14);
    }
  if (tipo === "lajas") for (let y = 0; y < 256; ) { // piedra en tiras de largos desiguales
    const alto = 8 + azar(8);
    for (let x = -azar(30); x < 256; ) {
      const ancho = 24 + azar(60);
      g.fillStyle = ["#f4efe6", "#d9cbb5", "#b7a893", "#e7ded0", "#a99f92"][azar(5)];
      g.fillRect(x, y, ancho - 2, alto - 2);
      x += ancho;
    }
    y += alto;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function acabados() {
  const hechos = new Map<Acabado, THREE.Texture>();
  return (tipo: Acabado) => hechos.get(tipo) ?? hechos.set(tipo, pintar(tipo)).get(tipo)!;
}
