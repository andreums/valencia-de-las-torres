/** Bares y comercios: fachadas dibujadas a ojo mirando Street View. Sin imágenes ni medidas de Google. */
import * as THREE from "three";
import { marco } from "./hitos";
import { rotulo } from "./barsol";
import { dentro } from "./pisable.ts";
import { cristalFarol, forjaFarol, CRISTAL, FORJA } from "./farol.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Suelo = (x: number, z: number) => number;
type P = [number, number];
export type Frente = ReturnType<typeof marco>;

/** Piezas comunes; u de izquierda a derecha visto desde la calle, alturas sobre la base del marco. */
export function piezas(F: Frente) {
  const hierro = "#2b2d30";
  const reja = (u: number, abajo: number, w: number, h: number, z = 0.25) => {
    for (let k = 0, n = Math.round(w / 0.13); k <= n; k++) F.caja(hierro, u - w / 2 + (k * w) / n, abajo, z, 0.022, h, 0.022);
    for (const y of [0.06, h / 2, h - 0.08]) F.caja(hierro, u, abajo + y, z, w, 0.03, 0.03);
  };
  const hueco = (u: number, abajo: number, w: number, h: number, marcoColor = "#e9e7e1", vidrio = "#3a4a52", z = 0.13) => {
    F.caja(marcoColor, u, abajo - 0.08, z, w + 0.16, h + 0.16, 0.06);
    F.caja(vidrio, u, abajo, z + 0.04, w, h, 0.02);
    F.caja(marcoColor, u, abajo, z + 0.055, 0.05, h, 0.02);
  };
  const arco = (u: number, abajo: number, w: number, h: number, carpinteria = "#6a4a30", z = 0.19) => {
    const s = new THREE.Shape(), r = w / 2;
    s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
    F.poner(new THREE.ShapeGeometry(s, 14), F.m("#26333c"), u, abajo, z);
    F.caja(carpinteria, u, abajo, z + 0.01, 0.07, h - 0.05, 0.02);
    for (const y of [0.02, h - r]) F.caja(carpinteria, u, abajo + y, z + 0.01, w, 0.07, 0.02);
    for (const du of [-r, r]) F.caja(carpinteria, u + du, abajo, z + 0.01, 0.06, h - r, 0.02);
    F.poner(new THREE.TorusGeometry(r + 0.04, 0.05, 6, 24, Math.PI), F.m("#e4e2dc"), u, abajo + h - r, z + 0.02);
  };
  const balcon = (u: number, abajo: number, w: number, losa = "#e4e2dc") => {
    F.caja(losa, u, abajo - 0.14, 0.4, w, 0.14, 0.6);
    for (let k = 0, n = Math.round(w / 0.14); k <= n; k++) F.caja(hierro, u - w / 2 + (k * w) / n, abajo, 0.68, 0.022, 0.98, 0.022);
    F.caja(hierro, u, abajo + 0.98, 0.68, w, 0.05, 0.05);
    for (const du of [-w / 2, w / 2]) F.caja(hierro, u + du, abajo + 0.98, 0.42, 0.04, 0.05, 0.55);
  };
  const farol = (u: number, y: number) => {
    F.caja(hierro, u, y - 0.25, 0.3, 0.04, 0.04, 0.45);
    F.poner(cristalFarol(), F.m(CRISTAL), u, y, 0.55);
    F.poner(forjaFarol(0.45), F.m(FORJA), u, y, 0.55);
  };
  /** Rótulo redondo de cerveza, perpendicular a la fachada. */
  const redondo = (u: number, y: number) => {
    F.caja(hierro, u, y, 0.45, 0.04, 0.04, 0.6);
    for (const [r, color, g] of [[0.36, "#f2f0ea", 0.09], [0.29, "#c4202b", 0.11], [0.12, "#f2f0ea", 0.13]] as const)
      F.poner(new THREE.CylinderGeometry(r, r, g, 24).rotateZ(Math.PI / 2), F.m(color), u, y, 0.8);
  };
  return { reja, hueco, arco, balcon, farol, redondo };
}

type Volumen = { edificio: string; niveles: P[][][][]; alturas: number[] };
/** Edificios cuya fachada se dibuja aquí: sin balcones ni huecos automáticos. */
export const COMERCIOS = ["1750504QC6515S", "1750505QC6515S", "1551203QC6515S", "1749420QC6514N", "1749708QC6514N", "1753301QC6515S", "1547302QC6514N"]; // farmacia, banco, panadería y barbería

export function crearBaresPlaza(volumenes: Volumen[], suelo: Suelo, material: Material) {
  const grupo = new THREE.Group();
  const frente = (a: P, b: P) => {
    const F = marco(a, b, suelo, material);
    grupo.add(F.grupo);
    return { F, L: F.largo, ...piezas(F) };
  };
  /** Cota, en el marco, del alero del cuerpo que hay justo detrás de la fachada `a`→`b`. */
  const alero = (edificio: string, F: Frente, a: P, b: P) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    const sondas = [0.25, 0.5, 0.75].flatMap((t) => [-0.6, 0.6].map((d): P => [a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + nz * d]));
    let alto = 0, base = -Infinity;
    for (const v of volumenes.filter((c) => c.edificio === edificio)) {
      v.niveles.forEach((nivel, k) => { if (nivel.some((p) => sondas.some(([x, z]) => dentro(p[0], x, z)))) alto = Math.max(alto, v.alturas[k]); });
      base = Math.max(base, ...v.niveles[0].flat(2).map((p) => suelo(...p)));
    }
    return base + alto - F.grupo.position.y;
  };

  { // Café-Bar El Casino: blanco con pilastras y balcón granates, zócalo de azulejo (ag. 2021).
    const { F, L, reja, hueco, balcon, farol, redondo } = frente([-3558.53, 4428.73], [-3560.6, 4439.81]);
    const techo = alero("1750504QC6515S", F, [-3558.53, 4428.73], [-3560.6, 4439.81]), rojo = "#8e2a2a", teja = "#a9623f";
    const y = F.piso(6.1) + 0.5; // la puerta queda sobre los escalones
    F.caja("#f4f2ec", L / 2, -0.6, 0.06, L, techo + 0.6, 0.1);
    F.caja(teja, L / 2, -0.6, 0.12, L, y + 0.75, 0.06);
    for (let u = 0.3; u < L; u += 0.3) F.caja("#7d4a30", u, -0.6, 0.155, 0.02, y + 0.75, 0.01);
    for (const u of [0.18, L - 0.18]) F.caja(rojo, u, -0.6, 0.17, 0.36, techo + 0.6, 0.05);
    F.caja(rojo, L / 2, techo - 0.2, 0.17, L, 0.2, 0.06);
    for (const u of [2.9, 8.7]) { // ventanas con guardapolvo
      hueco(u, y + 0.75, 0.9, 1.6, "#e9e7e1", "#4a4038"); reja(u, y + 0.7, 1.05, 1.75);
      F.caja(rojo, u, y + 2.55, 0.28, 1.35, 0.26, 0.34);
    }
    F.caja("#5c2a1e", 6.1, y, 0.15, 1.35, 2.5, 0.05);
    F.caja("#3a1a12", 6.1, y, 0.19, 0.05, 2.5, 0.02);
    F.caja("#e8ddc2", 5.6, y + 2.62, 0.45, 3, 0.12, 0.8); // toldo recogido
    for (let k = 0; k < 3; k++) F.caja("#b9b4aa", 6.1, y - 0.18 * (k + 1), 0.25 + 0.3 * k, 1.8 + 0.3 * k, 0.18, 0.4);
    reja(6.95, y - 0.4, 1, 0.95, 1);
    F.caja("#e9e7e1", 4.3, y + 1.2, 0.16, 0.3, 0.42, 0.05);
    const piso2 = Math.min(y + 3.55, techo - 2.35);
    for (const u of [2.9, 6.1, 8.9]) {
      F.caja(rojo, u, piso2, 0.13, 1.25, 2.12, 0.05);
      F.caja("#8a5c38", u, piso2, 0.17, 1.05, 2.02, 0.03);
      for (let k = 1; k < 13; k++) F.caja("#5f3d24", u, piso2 + k * 0.155, 0.19, 1.03, 0.02, 0.01);
    }
    balcon(5.9, piso2, 8, rojo);
    farol(1.5, y + 2.8);
    redondo(7.2, y + 3);
    F.cartel(rotulo(640, 110, [["CAFÉ - BAR EL CASINO", 58, 56]], "#f2f0ea", "#8e2a2a"), 2.6, 0.45, 8.6, y + 2.95, 0.2);
  }

  { // Casa crema de al lado, con balcón corrido.
    const { F, L, reja, hueco, balcon } = frente([-3556.83, 4419.54], [-3558.53, 4428.73]);
    const techo = alero("1750505QC6515S", F, [-3556.83, 4419.54], [-3558.53, 4428.73]), crema = "#e8dcb4";
    const y = F.piso(4.8) + 0.25;
    F.caja(crema, L / 2, -0.6, 0.06, L, techo + 0.6, 0.1);
    F.caja("#f4f1e6", L / 2, techo - 0.75, 0.14, L, 0.18, 0.12);
    F.caja("#f4f1e6", L / 2, techo - 0.06, 0.12, L, 0.12, 0.2);
    for (const u of [1.6, 7.6]) { hueco(u, y + 0.75, 0.95, 1.55, "#f6f4ee", "#b9bbb8"); reja(u, y + 0.7, 1.1, 1.7); }
    F.caja("#f6f4ee", 4.8, y, 0.13, 1.7, 2.75, 0.06);
    F.caja("#5a3522", 4.8, y, 0.17, 1.4, 2.6, 0.03);
    F.caja("#3c2316", 4.8, y, 0.2, 0.04, 2.6, 0.01);
    F.caja("#b9b4aa", 4.8, y - 0.3, 0.3, 1.9, 0.3, 0.4);
    F.caja("#d8d6d0", 6.2, y + 1.3, 0.14, 0.45, 0.35, 0.05);
    const piso2 = Math.min(y + 3.4, techo - 2.5);
    for (const u of [2.2, 5.2, 7.9]) { hueco(u, piso2, 1, 1.9, "#f6f4ee", "#d9d6cc"); }
    balcon(L / 2, piso2, L - 0.7);
  }

  { // Hogar/bar de pensionistas: lateral del ayuntamiento a la calle Sierpes (sep. 2025).
    const { F, L, reja, hueco, arco, redondo } = frente([-3571.62, 4451.26], [-3569.52, 4438.51]);
    const y = F.piso(5.3), blanco = "#f5f4ef", gris = "#c9c8c4";
    F.caja(blanco, L / 2, -0.6, 0.08, L, 7.9, 0.14);
    F.caja("#dcdad3", L / 2, y + 3.35, 0.16, L, 0.18, 0.08);
    F.caja(gris, L / 2, -0.6, 0.155, L, y + 0.95, 0.02);
    for (const u of [1.1, 2.55, 4]) { hueco(u, y + 0.7, 1, 1.9, gris, "#4a3b2c", 0.16); reja(u, y + 0.6, 1.15, 2.05, 0.27); }
    F.caja(gris, 5.45, y, 0.16, 1.45, 3.15, 0.06);
    F.caja("#59604f", 5.45, y, 0.2, 1.05, 2.45, 0.03);
    reja(5.45, y + 1.2, 0.95, 1.2, 0.24);
    // Paso al patio, con celosía encima.
    F.caja("#2e3033", 7.35, y, 0.16, 1.5, 2.7, 0.04);
    reja(7.35, y, 1.45, 2.3, 0.22);
    reja(7.35, y + 2.85, 1.5, 3, 0.2);
    for (let k = 1; k < 12; k++) F.caja("#2b2d30", 7.35, y + 2.85 + k * 0.25, 0.2, 1.5, 0.025, 0.025);
    for (const u of [8.9, 9.95, 11, 12.05]) { hueco(u, y + 0.8, 0.65, 1.85, blanco, "#3a4a52", 0.16); reja(u, y + 0.75, 0.72, 1.95, 0.27); }
    for (const u of [1.1, 2.55, 4, 5.45, 9, 10.45, 11.9]) arco(u, y + 3.75, 0.95, 2);
    redondo(6.5, y + 3.3);
    F.cartel(rotulo(640, 110, [["BAR PENSIONISTAS", 58, 58]], "#f2f0ea", "#1f4d8a"), 1.9, 0.33, 5.45, y + 2.85, 0.22);
  }

  { // Café-Bar Lagartino, Av. José Campillo 28 (mar. 2026).
    const { F, L, reja, hueco } = frente([-3681.84, 4246.81], [-3670.9, 4238.65]);
    const techo = alero("1551203QC6515S", F, [-3681.84, 4246.81], [-3670.9, 4238.65]), y = F.piso(1.8) + 0.05;
    F.caja("#f4f3ee", L / 2, -0.6, 0.06, L, techo + 0.6, 0.1);
    F.caja("#d9d8d2", L / 2, -0.6, 0.12, L, y + 3.5, 0.05); // planta baja aplacada
    F.caja("#a9623f", L / 2, techo - 0.05, 0.2, L + 0.2, 0.16, 0.35); // alero de teja
    F.caja("#b08a3e", 1.8, y, 0.17, 1.15, 2.6, 0.04);
    reja(1.8, y + 0.8, 1, 1.7, 0.22);
    for (const [u, w] of [[5.1, 2.4], [9.5, 2.5]]) { // ventanales con persiana
      F.caja("#6b4632", u, y + 0.95, 0.17, w, 1.65, 0.04);
      for (let k = 1; k < 11; k++) F.caja("#503323", u, y + 0.95 + k * 0.15, 0.2, w, 0.02, 0.01);
      reja(u, y + 0.9, w + 0.15, 1.75, 0.26);
    }
    F.caja("#5c2a1e", 12.5, y, 0.17, 1.2, 2.5, 0.04);
    const tejadillo = F.caja("#a8332b", 12.5, y + 2.75, 0.5, 2.1, 0.12, 0.85);
    tejadillo.rotation.x = 0.35;
    for (const u of [1.6, 5.3, 10.6]) {
      const abajo = Math.min(y + 4.6, techo - 1.5);
      hueco(u, abajo, 1.35, 1.25, "#e9e7e1", "#4a5660", 0.14);
      F.caja("#dedbd3", u, abajo + 0.45, 0.22, 1.33, 0.8, 0.02); // persiana a medias
    }
    F.caja("#17181a", 5.9, y + 3.55, 0.17, 7.2, 0.8, 0.08);
    F.cartel(rotulo(1400, 150, [["CAFÉ - BAR LAGARTINO · DESAYUNOS Y TAPAS", 78, 70]]), 7, 0.75, 5.9, y + 3.95, 0.22);
    for (const [u, w, texto] of [[3.3, 5.2, "CAFÉ - BAR LAGARTINO"], [8.9, 5.2, "DESAYUNOS Y TAPAS"]] as const) { // toldos recogidos
      F.caja("#1d2a22", u, y + 2.78, 0.3, w, 0.5, 0.35);
      F.cartel(rotulo(800, 80, [[texto, 42, 52]], "#1d2a22", "#e8c65a"), w * 0.8, 0.4, u, y + 3.03, 0.49);
    }
    // Terraza: mesas y sillas en la acera.
    for (const u of [4, 6.6, 9.2]) {
      F.caja("#c3c8cd", u, y + 0.72, 1.3, 0.75, 0.04, 0.75);
      F.caja("#8d939a", u, y, 1.3, 0.06, 0.72, 0.06);
      for (const du of [-0.65, 0.65]) {
        F.caja("#4b4f55", u + du, y + 0.44, 1.3, 0.44, 0.05, 0.44);
        F.caja("#4b4f55", u + du * 1.3, y + 0.46, 1.3, 0.05, 0.45, 0.44);
        for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) F.caja("#aeb4ba", u + du + dx, y, 1.3 + dz, 0.035, 0.45, 0.035);
      }
    }
  }

  { // Farmacia, calle Sierpes 15 (sep. 2025): de izquierda a derecha, escaparate, puerta de ladrillo y cochera; balcones arriba.
    const a: P = [-3577.11, 4547], b: P = [-3575.44, 4558.64];
    const { F, L, reja, balcon } = frente(a, b);
    const techo = alero("1749420QC6514N", F, a, b), verde = "#1f8a4c", y = F.piso(L * 0.3);
    F.caja("#f4f2ec", L / 2, -0.6, 0.06, L, techo + 0.6, 0.1);
    // Puerta de cristal y escaparate con el nombre.
    F.caja("#d8d9d6", 2.35, y, 0.13, 1.25, 2.6, 0.04);
    F.caja("#6f8690", 2.35, y + 0.06, 0.16, 1.05, 2.1, 0.02);
    F.caja("#d8d9d6", 2.75, y + 0.95, 0.19, 0.04, 0.45, 0.03);
    F.caja("#d8d9d6", 4.3, y + 0.15, 0.13, 2.55, 2.75, 0.04);
    F.caja("#8ea6ae", 4.3, y + 0.23, 0.16, 2.4, 2.59, 0.02);
    F.cartel(rotulo(512, 96, [["FARMACIA", 50, 84]], "#dfe7e6", verde), 2.3, 0.43, 4.3, y + 2.52, 0.18);
    F.cartel(rotulo(256, 128, [["Ortopedia", 30, 34], ["Nutrición", 70, 34], ["SPD gratis", 108, 30]], "#dfe7e6", verde), 0.8, 0.4, 3.55, y + 1.5, 0.18);
    F.caja(verde, 1.15, y + 1.2, 0.22, 0.55, 0.45, 0.22); // caja verde de la pared
    F.caja("#dcd9d0", 1.25, y + 0.55, 0.14, 0.35, 0.6, 0.05);
    for (const [w, h] of [[0.75, 0.25], [0.25, 0.75]]) { // cruz en banderola
      F.caja(verde, 1.2, y + 3.35 - h / 2, 0.55, 0.1, h, w);
      F.caja("#8ff0b4", 1.2, y + 3.35 - h * 0.3, 0.55, 0.12, h * 0.6, w * 0.6);
    }
    F.caja("#3a3d42", 1.2, y + 3.33, 0.16, 0.05, 0.05, 0.2);
    // Puerta oscura con cerco de ladrillo y cochera blanca.
    const y2 = F.piso(7);
    F.caja("#a4603f", 7, y2, 0.13, 2.1, 2.95, 0.05);
    F.caja("#3a241c", 7, y2, 0.17, 1.55, 2.6, 0.03);
    for (let u = 6.35; u < 7.7; u += 0.22) F.caja("#2a1812", u, y2, 0.19, 0.03, 2.6, 0.01);
    const y3 = F.piso(9.9);
    F.caja("#ecebe6", 9.9, y3, 0.14, 2.5, 2.5, 0.04);
    for (let h = 0.2; h < 2.5; h += 0.2) F.caja("#c9c8c2", 9.9, y3 + h, 0.17, 2.5, 0.015, 0.01);
    for (const u of [3.2, 8.4]) { F.caja("#5a4636", u, y + 3.35, 0.13, 1.1, 1.3, 0.04); balcon(u, y + 3.3, 2.1); reja(u, y + 3.4, 1, 1.2, 0.18); }
  }

  { // Banca Pueyo, calle Sierpes (sep. 2025): local encalado con la banda azul del nombre.
    const a: P = [-3581.1, 4514.46], b: P = [-3580.65, 4509.77];
    const { F, L } = frente(a, b);
    const techo = alero("1749708QC6514N", F, a, b), azul = "#1d3f8f", y = F.piso(L / 2);
    F.caja("#f4f2ec", L / 2, -0.6, 0.06, L, techo + 0.6, 0.1);
    F.caja("#c9c2b2", L / 2, -0.6, 0.12, L, y + 0.95, 0.03); // zócalo
    F.caja("#dedbd2", 2.2, y, 0.14, 1.35, 2.5, 0.05); // puerta con persiana verde
    F.caja("#5f8f7a", 2.2, y + 0.05, 0.18, 1.15, 2.35, 0.02);
    for (let h = 0.15; h < 2.35; h += 0.09) F.caja("#4a7260", 2.2, y + h, 0.195, 1.15, 0.015, 0.01);
    F.caja("#c4c7c9", 3.9, y + 0.75, 0.16, 0.95, 0.7, 0.1); // armario del contador
    for (const u of [3.7, 4.1]) for (let h = 0.95; h < 1.35; h += 0.09) F.caja("#7d8286", u, y + h, 0.22, 0.25, 0.02, 0.01);
    F.caja(azul, L / 2, y + 2.75, 0.18, L, 0.72, 0.14);
    F.cartel(rotulo(1024, 140, [["BANCA PUEYO", 56, 92], ["FUNDADA EN 1890", 118, 30]], azul), L - 0.2, (L - 0.2) * (140 / 1024), L / 2, y + 3.11, 0.26);
    F.caja("#e8e6df", L - 0.5, y + 3.6, 0.2, 0.45, 0.3, 0.16); // alarma
  }

  { // Panadería Masther Benítez, nº 6 del Camino del Cementerio (sep. 2025): nave encalada con zócalo azul y portón corredero.
    const a: P = [-3485.25, 4057.77], b: P = [-3491.32, 4049.87];
    const { F, L, reja } = frente(a, b);
    const y = F.piso(4), blanco = "#f4f2ec", azul = "#2456c4";
    // Peto escalonado.
    for (const [u1, u2, alto] of [[0, 2, 4.1], [2, 3.4, 4.45], [3.4, 6.8, 4.9], [6.8, L, 4.55]])
      F.caja(blanco, (u1 + u2) / 2, -0.6, 0.06, u2 - u1, y + alto + 0.6, 0.12);
    F.caja(azul, L / 2, -0.6, 0.13, L, y + 1.9, 0.03);
    // Portón: media hoja de chapa a la izquierda y el hueco abierto a la derecha.
    F.caja("#e9e2c8", 4, y, 0.15, 3.1, 3.05, 0.02);
    F.caja("#2a2724", 4, y, 0.17, 2.95, 2.95, 0.02);
    F.caja("#7a3f38", 3.27, y, 0.2, 1.5, 2.95, 0.03);
    for (let u = 2.62; u < 3.95; u += 0.13) F.caja("#63302a", u, y, 0.22, 0.035, 2.95, 0.02);
    F.cartel(rotulo(64, 80, [["6", 42, 62]], blanco, "#23304a"), 0.16, 0.2, 4, y + 3.25, 0.14);
    F.caja("#d7d8d4", 4, y + 3.65, 0.18, 1.9, 0.11, 0.1); // fluorescente
    F.caja("#2b2d30", 1.55, y + 3.35, 0.13, 1.05, 0.6, 0.03);
    reja(1.55, y + 3.35, 1.05, 0.6, 0.18);
    F.caja("#e8e8e4", 5.85, y + 1.7, 0.14, 0.3, 0.4, 0.02); // aviso junto a la puerta
    F.caja("#d9d9d4", 7.3, y + 2, 0.28, 1.05, 0.75, 0.32); // aire acondicionado
    F.caja("#4a4d50", 7.1, y + 2.08, 0.45, 0.6, 0.6, 0.02);
    F.caja("#8d9094", 9.1, -0.3, 0.18, 0.08, y + 6.2, 0.08); // poste
  }

  /** Pared de perfil quebrado (hastial); `perfil` son puntos [u, alto] de izquierda a derecha. */
  const hastial = (F: Frente, perfil: P[], y: number) => {
    const s = new THREE.Shape(), fin = perfil[perfil.length - 1][0];
    s.moveTo(0, -y - 0.6);
    for (const [u, h] of perfil) s.lineTo(u, h);
    s.lineTo(fin, -y - 0.6);
    F.poner(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }), F.m("#f4f2ec"), 0, y, -0.09);
    for (let i = 1; i < perfil.length; i++) { // remate de teja
      const [u1, h1] = perfil[i - 1], [u2, h2] = perfil[i];
      F.poner(new THREE.BoxGeometry(Math.hypot(u2 - u1, h2 - h1) + 0.08, 0.1, 0.45).rotateZ(Math.atan2(h2 - h1, u2 - u1)), F.m("#a9623f"), (u1 + u2) / 2, y + (h1 + h2) / 2 + 0.04, 0);
    }
  };
  const PIEDRA = "#6f665a";
  const aire = (F: Frente, u: number, y: number) => {
    F.caja("#e2e2de", u, y, 0.3, 0.85, 0.6, 0.32);
    F.caja("#55585c", u - 0.12, y + 0.07, 0.47, 0.46, 0.46, 0.02);
  };

  { // The Barber II, calle Cartuja 39 (sep. 2025): hastial encalado, zócalo de piedra y el letrero sobre la puerta.
    const a: P = [-3767.76, 4575.9], b: P = [-3773.11, 4581.18];
    const { F, reja, hueco, L } = frente(a, b);
    const y = F.piso(3.2);
    hastial(F, [[0, 4.6], [5.9, 6.3], [L, 5.95]], y);
    F.caja(PIEDRA, L / 2, -0.6, 0.13, L, y + 1.95, 0.03);
    for (let h = 0.12; h < 1.35; h += 0.17) F.caja("#857b6c", L / 2, y + h, 0.15, L, 0.035, 0.01);
    // Escaparate y puerta de aluminio.
    F.caja("#d6d0c0", 2.2, y + 1.2, 0.16, 1.25, 1.5, 0.04);
    F.caja("#6f8690", 2.2, y + 1.28, 0.19, 1.1, 1.34, 0.02);
    for (const du of [-0.3, 0.25]) {
      F.caja(du < 0 ? "#3d4a5c" : "#eeeeea", 2.2 + du, y + 1.28, 0.24, 0.32, 0.28, 0.12);
      F.caja("#3f7a3a", 2.2 + du, y + 1.56, 0.24, 0.42, 0.34, 0.12);
    }
    F.caja("#d6d0c0", 3.35, y, 0.17, 0.95, 2.7, 0.04);
    F.caja("#9aa6a8", 3.35, y + 0.1, 0.2, 0.75, 2.45, 0.02);
    F.cartel(rotulo(768, 190, [["Peluquería · Barbería", 42, 30], ["The Barber II", 118, 78]], "#e9ddc4", "#2a2320"), 2.4, 0.6, 2.7, y + 3.12, 0.16);
    for (const u of [1.62, 3.78]) for (let i = 0; i < 5; i++) F.caja(["#b8322c", "#f2f0ea", "#24478f"][i % 3], u, y + 2.86 + i * 0.1, 0.19, 0.16, 0.1, 0.02); // poste de barbero
    hueco(5.9, y + 1.45, 1.55, 1.15, "#d9d9d4", "#4a555c", 0.16);
    reja(5.9, y + 1.4, 1.75, 1.3, 0.27);
    hueco(6.1, y + 4.35, 0.95, 0.95, "#e9e7e1", "#2c3438");
    F.caja("#dedbd2", 6.1, y + 4.65, 0.22, 0.95, 0.68, 0.02); // persiana
    aire(F, 0.7, y + 3.9);
  }

  { // La misma casa, por la calle Pozos (nº 4).
    const a: P = [-3760.28, 4583.73], b: P = [-3767.76, 4575.9];
    const { F, reja, hueco, L } = frente(a, b);
    const y = F.piso(4.5);
    hastial(F, [[0, 4.3], [L, 4.3]], y);
    F.caja(PIEDRA, L / 2, -0.6, 0.13, L, y + 1.95, 0.03);
    for (let h = 0.12; h < 1.35; h += 0.17) F.caja("#857b6c", L / 2, y + h, 0.15, L, 0.035, 0.01);
    F.caja("#4a3f3a", 4.5, y, 0.17, 0.95, 2.5, 0.05); // puerta
    F.caja("#2f2a27", 3.75, y + 1.55, 0.16, 0.4, 0.35, 0.06); // buzón
    for (const [u, w] of [[1.9, 1.3], [7.6, 1.8]]) {
      hueco(u, y + 1.45, w - 0.2, 1.15, "#d9d9d4", "#4a555c", 0.16);
      reja(u, y + 1.4, w, 1.3, 0.27);
    }
    hueco(4.5, y + 3.2, 0.7, 0.7, "#e9e7e1", "#dedbd2");
    aire(F, L - 0.55, y + 3.45);
  }

  grupo.traverse((o) => (o.userData.hito = "bares"));
  return { grupo, ficha: "Bares y comercios: El Casino, el de los pensionistas, Lagartino, la farmacia, Banca Pueyo, la panadería y la barbería · Fachadas APROXIMADAS, a ojo" };
}
