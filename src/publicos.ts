/** Consultorio médico y cuartel de la Guardia Civil. Los muros son los del Catastro; huecos, zócalos, remates y
 *  cierres, APROXIMADOS a partir de capturas de Street View (2025-2026). Sin texturas copiadas; alturas estimadas. */
import * as THREE from "three";
import { marco } from "./hitos";
import { rotulo } from "./barsol";
import type { Arbol } from "./arboles";

type P = [number, number];
type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Suelo = (x: number, z: number) => number;
type Fachada = ReturnType<typeof marco>;

const CAL = "#f4f2ec", OCRE = "#d3a24a", HIERRO = "#3a3d40", VIDRIO = "#27323c";

const dentro = ([x, z]: P, q: P[]) => q.reduce((d, [ax, az], i) => {
  const [bx, bz] = q[(i + 1) % q.length];
  return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !d : d;
}, false);

/** Muros de un contorno, orientados hacia fuera (el +z de `marco` es la derecha al andar de a hacia b). */
const lados = (q: P[]) => q.map((a, i): [P, P] => {
  const b = q[(i + 1) % q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const medio: P = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / L) * 0.3, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / L) * 0.3];
  return dentro(medio, q) ? [b, a] : [a, b];
});

/** Ventana con reja: en rombos, como las del consultorio, o de barrotes, como las del cuartel. */
function ventana(f: Fachada, u: number, abajo: number, w: number, h: number, rombos: boolean, arco = false) {
  f.caja("#e4e2dc", u, abajo - 0.08, 0.12, w + 0.16, h + 0.16, 0.05);
  f.caja(VIDRIO, u, abajo, 0.15, w, h, 0.04);
  if (arco) f.poner(new THREE.CircleGeometry(w / 2, 20, 0, Math.PI), f.m(VIDRIO), u, abajo + h + 0.08, 0.16);
  if (rombos) {
    for (const s of [1, -1])
      for (let c = -(w + h) / 2; c <= (w + h) / 2; c += 0.26) {
        // recta y = s·x + c recortada al rectángulo
        const x0 = Math.max(-w / 2, s > 0 ? -h / 2 - c : c - h / 2), x1 = Math.min(w / 2, s > 0 ? h / 2 - c : c + h / 2);
        if (x1 - x0 < 0.05) continue;
        const xm = (x0 + x1) / 2;
        f.poner(new THREE.BoxGeometry((x1 - x0) * Math.SQRT2, 0.022, 0.02).rotateZ((s * Math.PI) / 4), f.m(HIERRO), u + xm, abajo + h / 2 + s * xm + c, 0.21);
      }
  } else {
    for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) f.caja(HIERRO, u + x, abajo - 0.05, 0.21, 0.03, h + 0.1, 0.03);
    for (const y of [abajo, abajo + h / 2, abajo + h]) f.caja(HIERRO, u, y, 0.21, w + 0.06, 0.03, 0.03);
  }
}

export function arbolesDePublicos(): Arbol[] {
  return ([[-3441.5, 4072.1, 6, 4], [-3432.1, 4064.7, 6, 4], [-3474, 4051, 8, 4.5], [-3470, 4057, 8, 4.5], [-3466, 4063, 8, 4.5],
    [-3514, 4146.5, 6, 4.5], [-3509, 4142.5, 6, 4.5]] as const).map(([x, z, altura, copa], i) => ({
    id: `vista/publicos-${i + 1}`, x, z, altura, copa, fuente: "vista", certeza: "estimado", origenAltura: "a ojo", origenCopa: "a ojo", revisar: [],
  }));
}

export function crearConsultorio(suelo: Suelo, material: Material) {
  const grupo = new THREE.Group();
  // Contornos del Catastro (1753201QC6515S): planta baja y cuerpo de dos alturas.
  const BAJA: P[] = [[-3500.1, 4140.9], [-3502.2, 4142.6], [-3502.8, 4141.9], [-3512.2, 4149.2], [-3511.7, 4149.8], [-3514.7, 4152.1], [-3511.1, 4156.9],
    [-3508.1, 4154.5], [-3506.8, 4156.1], [-3503.7, 4153.7], [-3503.04, 4154.31], [-3502.03, 4154.61], [-3501.03, 4154.37], [-3500.27, 4153.66],
    [-3499.97, 4152.66], [-3500.21, 4151.65], [-3500.53, 4151.22], [-3497.4, 4148.8], [-3498.5, 4147.3], [-3496.4, 4145.7]];
  const ALTA: P[] = [[-3511.7, 4149.8], [-3508.1, 4154.5], [-3506.8, 4156.1], [-3503.7, 4153.7], [-3500.5, 4151.2], [-3497.4, 4148.8], [-3498.5, 4147.3],
    [-3502.2, 4142.6], [-3502.8, 4141.9], [-3512.2, 4149.2]];
  const mayor = Math.max(...BAJA.map((p) => suelo(...p)));
  for (const [anillo, alta] of [[BAJA, false], [ALTA, true]] as const)
    for (const [a, b] of lados(anillo)) {
      const f = marco(a, b, suelo, material), L = f.largo, y = mayor - f.grupo.position.y;
      const medio: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      const bajoCuerpo = dentro([medio[0] - n[0] * 0.4, medio[1] - n[1] * 0.4], ALTA); // el muro sube hasta arriba
      const libre = !dentro([medio[0] + n[0] * 0.4, medio[1] + n[1] * 0.4], BAJA);
      const desde = alta ? y + 3.2 : -0.5, hasta = y + (alta || bajoCuerpo ? 6.4 : 3.2);
      f.caja(CAL, L / 2, desde, 0.02, L + 0.02, hasta - desde, 0.14);
      if (!alta && libre) f.caja("#d2ab62", L / 2, -0.5, 0.07, L + 0.04, y + 1.6, 0.14); // zócalo de piedra ocre
      f.caja("#e9e6dd", L / 2, hasta - 0.18, 0.12, L + 0.1, 0.18, 0.2); // cornisa
      if (L > 1.6) {
        const huecos = Math.max(1, Math.floor(L / 3.2));
        for (let k = 0; k < huecos; k++) {
          const u = ((k + 0.5) * L) / huecos;
          if (!alta) ventana(f, u, y + 1.45, 0.8, 1.15, true);
          if (alta || (bajoCuerpo && libre)) {
            f.caja("#e4e2dc", u, y + 4.1, 0.12, 0.96, 1.46, 0.05);
            f.caja("#8a5a38", u, y + 4.18, 0.15, 0.8, 1.3, 0.04); // persiana
          }
        }
      }
      if (!alta && !bajoCuerpo && L > 2) { // pretil con celosía sobre las alas de una planta
        f.caja(CAL, L / 2, hasta + 0.62, 0, L, 0.14, 0.16);
        for (let u = 0.25; u < L; u += 0.5)
          for (const giro of [0.75, -0.75]) f.poner(new THREE.BoxGeometry(0.8, 0.07, 0.07).rotateZ(giro), f.m(CAL), u, hasta + 0.33, 0);
      }
      grupo.add(f.grupo);
    }
  const pieza = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(g, material(color, { side: THREE.DoubleSide }));
    o.position.set(x, y, z);
    grupo.add(o);
    return o;
  };
  // Alero de teja del mirador semicircular.
  pieza(new THREE.CylinderGeometry(1.75, 2.25, 0.4, 24, 1, true), "#b5654a", -3502, mayor + 3.35, 4152.6);

  // Isleta: murete curvo con barandilla, corazón rojo y dos palmeras.
  const isleta: P[] = [[-3516.4, 4152.8], [-3509, 4159.8], [-3502, 4163.2], [-3496, 4159.5], [-3495.3, 4146.5], [-3501, 4139.8]];
  for (let i = 1; i < isleta.length; i++) {
    const f = marco(isleta[i - 1], isleta[i], suelo, material);
    for (let u = 0; u < f.largo - 0.1; u += 1) {
      const x = isleta[i - 1][0] + ((isleta[i][0] - isleta[i - 1][0]) * (u + 0.5)) / f.largo;
      const z = isleta[i - 1][1] + ((isleta[i][1] - isleta[i - 1][1]) * (u + 0.5)) / f.largo, y = suelo(x, z) - f.grupo.position.y;
      f.caja(CAL, u + 0.5, y - 0.4, 0, 1.02, 0.85, 0.22);
      f.caja(HIERRO, u + 0.5, y + 0.95, 0, 1.02, 0.04, 0.04);
      for (let k = 0; k < 5; k++) f.caja(HIERRO, u + 0.1 + k * 0.2, y + 0.45, 0, 0.022, 0.52, 0.022);
    }
    grupo.add(f.grupo);
  }
  const corazon = new THREE.Shape();
  corazon.moveTo(0, -1);
  corazon.bezierCurveTo(-1.5, 0.1, -1.1, 1.15, 0, 0.55);
  corazon.bezierCurveTo(1.1, 1.15, 1.5, 0.1, 0, -1);
  const c: P = [-3501.4, 4164.2], yc = suelo(...c);
  pieza(new THREE.ExtrudeGeometry(corazon, { depth: 0.18, bevelEnabled: false }), "#c0352f", c[0], yc + 1.05, c[1]);
  const letrero = material("#ffffff", { map: rotulo(512, 160, [["VALENCIA", 52, 66], ["DE LAS TORRES", 118, 50]], "#8f231f") });
  const l = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.45), letrero);
  l.position.set(c[0], yc + 1.15, c[1] + 0.2);
  grupo.add(l);
  for (const [x, z] of [[-3498.3, 4161.6], [-3495.8, 4156]] as P[]) {
    const y = suelo(x, z);
    pieza(new THREE.CylinderGeometry(0.2, 0.28, 4.2, 10), "#8a6a48", x, y + 2.1, z);
    for (let k = 0; k < 11; k++) {
      const hoja = pieza(new THREE.ConeGeometry(0.28, 2.4, 4).scale(1, 1, 0.15).translate(0, 1.2, 0), "#5f7f3c", x, y + 4.2, z);
      hoja.rotation.set(0, (k * Math.PI * 2) / 11, 1.05 + (k % 3) * 0.3, "YXZ");
    }
  }

  grupo.traverse((o) => (o.userData.hito = "consultorio"));
  return { grupo, ficha: "Consultorio médico · muros según Catastro 1753201QC6515S · huecos e isleta APROXIMADOS (Street View) · alturas estimadas" };
}

export function crearCuartel(suelo: Suelo, material: Material) {
  const grupo = new THREE.Group();
  // Contorno del Catastro (1653801QC6515S): planta en U de una altura.
  const U: P[] = [[-3472.5, 4039.9], [-3447.4, 4072.9], [-3429.8, 4059.4], [-3454.7, 4026.6], [-3461.2, 4031.3], [-3442, 4056.9], [-3446.6, 4060.4],
    [-3464, 4037.4], [-3465.2, 4034.4]];
  const mayor = Math.max(...U.map((p) => suelo(...p)));
  for (const [a, b] of lados(U)) {
    const f = marco(a, b, suelo, material), L = f.largo, y = mayor - f.grupo.position.y;
    const frente = Math.abs((a[0] + b[0]) / 2 + 3438.6) < 2 && Math.abs((a[1] + b[1]) / 2 - 4066.15) < 2;
    f.caja(CAL, L / 2, -0.5, 0.02, L + 0.02, y + 3.7, 0.14);
    f.caja(OCRE, L / 2, -0.5, 0.07, L + 0.04, y + 1.1, 0.14);
    f.caja(OCRE, L / 2, y + 3.06, 0.12, L + 0.1, 0.16, 0.2);
    if (frente) {
      // Puerta en arco en el centro, tres huecos a cada lado (rectos y en arco) y peto con escudo.
      [0.11, 0.25, 0.39, 0.61, 0.75, 0.89].forEach((k, i) => ventana(f, k * L, y + 0.75, 1.15, i === 1 || i === 4 ? 1.35 : 1.8, false, i === 1 || i === 4));
      f.caja("#23352c", L / 2, y, 0.16, 1.5, 2.2, 0.06);
      f.poner(new THREE.CircleGeometry(0.75, 24, 0, Math.PI), f.m("#23352c"), L / 2, y + 2.2, 0.2);
      for (let x = -0.6; x <= 0.61; x += 0.3) f.caja(HIERRO, L / 2 + x, y, 0.22, 0.03, 2.3, 0.02);
      f.caja(CAL, L / 2, y + 3.2, 0.02, 2.6, 1.5, 0.2);
      f.caja(OCRE, L / 2, y + 4.7, 0.05, 2.8, 0.16, 0.3);
      for (const x of [-1.35, 1.35]) f.caja(OCRE, L / 2 + x, y + 3.2, 0.06, 0.18, 1.7, 0.24);
      f.caja("#6b4a3a", L / 2, y + 3.5, 0.14, 0.9, 1.05, 0.04); // escudo, sin detalle
      f.poner(new THREE.CircleGeometry(0.28, 20), f.m("#c9a43c"), L / 2, y + 4.05, 0.17);
      const lema = material("#ffffff", { map: rotulo(512, 128, [["TODO POR LA PATRIA", 66, 46]], "#1f4030") });
      f.poner(new THREE.PlaneGeometry(1.7, 0.43), lema, L / 2 - 1.9, y + 1.95, 0.18);
      for (const u of [0.15, L - 0.15]) f.caja(OCRE, u, -0.5, 0.14, 0.45, y + 4.7, 0.2); // pilastras de esquina

      // Cierre blanco con albardilla de ladrillo, abierto frente a la puerta, y bandera.
      const FUERA = 6;
      for (const [desde, hasta] of [[-2, L / 2 - 2.6], [L / 2 + 2.6, L + 2]])
        for (let u = desde; u < hasta - 0.05; u += 1) {
          const w = Math.min(1, hasta - u), x = u + w / 2;
          const px = a[0] + ((b[0] - a[0]) * x) / L - ((b[1] - a[1]) / L) * FUERA, pz = a[1] + ((b[1] - a[1]) * x) / L + ((b[0] - a[0]) / L) * FUERA;
          const s = suelo(px, pz) - f.grupo.position.y;
          f.caja(CAL, x, s - 0.4, FUERA, w + 0.02, 1.45, 0.25);
          f.caja("#a5533a", x, s + 1.05, FUERA, w + 0.04, 0.12, 0.34);
        }
      const mx = 0.83 * L;
      f.caja("#c9cbcd", mx, 0, 2.6, 0.08, y + 5.6, 0.08);
      for (const [color, dy, alto] of [["#b4232a", 0.5, 0.2], ["#f1bf00", 0.1, 0.4], ["#b4232a", -0.1, 0.2]] as const)
        f.caja(color, mx + 0.62, y + 4.6 + dy, 2.6, 1.15, alto, 0.03);
    } else if (L > 4) {
      const huecos = Math.floor(L / 4.5);
      for (let k = 0; k < huecos; k++) ventana(f, ((k + 0.5) * L) / huecos, y + 0.95, 1, 1.5, false);
    }
    grupo.add(f.grupo);
  }
  grupo.traverse((o) => (o.userData.hito = "cuartel"));
  return { grupo, ficha: "Cuartel de la Guardia Civil · muros según Catastro 1653801QC6515S · fachada APROXIMADA (Street View) · alturas estimadas" };
}
