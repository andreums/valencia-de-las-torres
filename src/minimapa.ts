import { TRAZA } from "./cauce.ts";

type P = number[];
type Escena = {
  terreno: { x0: number; z0: number; ancho: number; alto: number; paso: number };
  superficies: Record<string, P[][][]>;
  ejes: { tipo: string; ancho: number; pts: P[] }[];
  envolventes: { edificio: string; niveles: P[][][][] }[];
};

const ESCALA = 2; // píxeles del mapa base por metro
const COLOR: Record<string, string> = { parque: "#b9d29a", piscina: "#4ca9d8", pista: "#d9a184", camino: "#d8c7a4" };
const SENDAS = new Set(["track", "path", "footway"]);

/** Plano del pueblo (norte arriba) que se pinta una vez; cada fotograma solo se recorta alrededor del jugador. */
export function crearMinimapa(escena: Escena, lienzo: HTMLCanvasElement, destacado: string, arroyo: boolean) {
  const { x0, z0, paso } = escena.terreno;
  const base = document.createElement("canvas");
  base.width = Math.ceil((escena.terreno.ancho - 1) * paso * ESCALA);
  base.height = Math.ceil((escena.terreno.alto - 1) * paso * ESCALA);
  const g = base.getContext("2d")!;
  g.fillStyle = "#e9dfca";
  g.fillRect(0, 0, base.width, base.height);
  g.setTransform(ESCALA, 0, 0, ESCALA, -x0 * ESCALA, -z0 * ESCALA); // a partir de aquí, en metros de la escena
  g.lineCap = g.lineJoin = "round";
  const linea = (pts: P[], cerrar = false) => { pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); if (cerrar) g.closePath(); };
  const poligono = (anillos: P[][], color: string) => {
    g.beginPath();
    anillos.forEach((a) => linea(a, true));
    g.fillStyle = g.strokeStyle = color;
    g.lineWidth = 0.6; // tapa las rendijas entre trozos contiguos
    g.fill("evenodd");
    g.stroke();
  };
  for (const [clase, piezas] of Object.entries(escena.superficies))
    if (COLOR[clase] && clase !== "piscina") for (const p of piezas) poligono(p, COLOR[clase]);
  if (arroyo) {
    g.strokeStyle = "#7fb0c9";
    for (let i = 1; i < TRAZA.length; i++) {
      g.beginPath();
      linea([TRAZA[i - 1], TRAZA[i]]);
      g.lineWidth = TRAZA[i][2] * 2;
      g.stroke();
    }
  }
  for (const e of escena.ejes) {
    g.beginPath();
    linea(e.pts);
    g.strokeStyle = SENDAS.has(e.tipo) ? "#d3c19c" : "#ffffff";
    g.lineWidth = Math.max(3, e.ancho);
    g.stroke();
  }
  for (const p of escena.superficies.piscina ?? []) poligono(p, COLOR.piscina);
  for (const c of escena.envolventes)
    for (const p of c.niveles[0]) poligono(p, c.edificio === destacado ? "#a4483a" : "#b89a78");

  const ctx = lienzo.getContext("2d")!;
  let antes = "";
  return {
    /** `rumbo` como el de la cámara: 0 mira al norte y crece hacia el oeste. `radio` en metros. */
    actualizar(x: number, z: number, rumbo: number, radio: number) {
      const lado = Math.round(lienzo.clientWidth * Math.min(devicePixelRatio, 2));
      if (!lado) return; // oculto
      const ahora = `${lado},${radio},${x.toFixed(1)},${z.toFixed(1)},${rumbo.toFixed(2)}`;
      if (ahora === antes) return;
      antes = ahora;
      if (lienzo.width !== lado) lienzo.width = lienzo.height = lado;
      const c = lado / 2, k = c / (radio * ESCALA); // del mapa base al lienzo
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#d8cdb6";
      ctx.fillRect(0, 0, lado, lado);
      ctx.setTransform(k, 0, 0, k, c - (x - x0) * ESCALA * k, c - (z - z0) * ESCALA * k);
      ctx.drawImage(base, 0, 0);
      const u = Math.min(lado / 100, 1.5 * Math.min(devicePixelRatio, 2)); // ampliado, la flecha no crece igual
      ctx.setTransform(1, 0, 0, 1, c, c);
      ctx.fillStyle = "#1f2937";
      ctx.font = `600 ${11 * u}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("N", 0, -c + 13 * u);
      ctx.rotate(-rumbo);
      ctx.beginPath();
      ctx.moveTo(0, -9 * u); ctx.lineTo(6.5 * u, 7 * u); ctx.lineTo(0, 3.5 * u); ctx.lineTo(-6.5 * u, 7 * u);
      ctx.closePath();
      ctx.fillStyle = "#d62828"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * u;
      ctx.stroke(); ctx.fill();
    },
  };
}
