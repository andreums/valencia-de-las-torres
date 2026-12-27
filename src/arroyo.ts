/** Arroyo Riscal encauzado a su paso por el pueblo, con sus puentes. Trazado, ancho y fondo medidos en el LiDAR
 *  PNOA 2023 (`cauce.ts`); muros, barandillas y puentes están dibujados a ojo (Street View). */
import * as THREE from "three";

import { TRAZA } from "./cauce.ts";
import { PASARELA, VADO } from "./presa.ts";

type P = [number, number];
type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Suelo = (x: number, z: number) => number;
type Eje = { pts: number[][]; ancho: number };

/** Muestras cada 2 m con la normal (hacia el sur) y el semiancho. */
function muestras() {
  const m: { x: number; z: number; nx: number; nz: number; w: number; fondo: number }[] = [];
  for (let i = 1; i < TRAZA.length; i++) {
    const [ax, az, aw, af] = TRAZA[i - 1], [bx, bz, bw, bf] = TRAZA[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2);
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      const t = k / n;
      m.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, nx: -(bz - az) / L, nz: (bx - ax) / L, w: aw + (bw - aw) * t, fondo: af + (bf - af) * t });
    }
  }
  // En los quiebros, normal media para que las orillas no se crucen.
  const normales = m.map((_, i) => {
    let nx = 0, nz = 0;
    for (const s of m.slice(Math.max(0, i - 3), i + 4)) { nx += s.nx; nz += s.nz; }
    const l = Math.hypot(nx, nz);
    return [nx / l, nz / l];
  });
  m.forEach((s, i) => ([s.nx, s.nz] = normales[i]));
  return m;
}

/** ¿Cae (x, z) dentro del cauce? */
export function enCauce(x: number, z: number, margen = 0) {
  return TRAZA.slice(1).some(([bx, bz, bw], i) => {
    const [ax, az, aw] = TRAZA[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < aw + (bw - aw) * t + margen;
  });
}

/** Puntos donde una calle cruza el arroyo: centro, dirección de la calle, medio largo del tablero y ancho. */
export function cruces(ejes: Eje[]) {
  const salida: { x: number; z: number; dx: number; dz: number; medio: number; ancho: number }[] = [];
  for (const e of ejes)
    for (let i = 1; i < e.pts.length; i++)
      for (let k = 1; k < TRAZA.length; k++) {
        const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i], [cx, cz, w] = TRAZA[k - 1], [ex, ez] = TRAZA[k];
        const rx = bx - ax, rz = bz - az, sx = ex - cx, sz = ez - cz, den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = ax + rx * t, z = az + rz * t, L = Math.hypot(rx, rz), seno = Math.abs(den) / L / Math.hypot(sx, sz);
        // Una calle que muere en la orilla no es un puente.
        if ([e.pts[0], e.pts[e.pts.length - 1]].some(([px, pz]) => Math.hypot(px - x, pz - z) < w + 0.5)) continue;
        if (salida.some((c) => Math.hypot(c.x - x, c.z - z) < 9)) continue;
        salida.push({ x, z, dx: rx / L, dz: rz / L, medio: (w + 1) / Math.max(seno, 0.5), ancho: e.ancho + 0.8 });
      }
  return salida;
}

/** Hace que un material del suelo no se pinte sobre el cauce. */
export function recortador() {
  const [x0, z0, ancho, alto, ppm] = [-3850, 4200, 760, 210, 4];
  const c = document.createElement("canvas");
  c.width = ancho * ppm; c.height = alto * ppm;
  const g = c.getContext("2d")!;
  // El mismo contorno que la malla: cuadrilátero a cuadrilátero entre muestras, sin sobresalir por los extremos.
  g.fillStyle = g.strokeStyle = "#fff"; g.lineWidth = 1;
  const m = muestras();
  for (let i = 1; i < m.length; i++) {
    g.beginPath();
    for (const [s, lado] of [[m[i - 1], -1], [m[i], -1], [m[i], 1], [m[i - 1], 1]] as const)
      g.lineTo((s.x + s.nx * s.w * lado - x0) * ppm, (s.z + s.nz * s.w * lado - z0) * ppm);
    g.closePath(); g.fill(); g.stroke();
  }
  const mascara = new THREE.CanvasTexture(c);
  mascara.flipY = false;
  return (m: THREE.Material) => {
    const antes = m.onBeforeCompile, clave = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => {
      antes.call(m, s, r);
      s.uniforms.cauce = { value: mascara };
      s.vertexShader = "varying vec2 vCauce;\n" + s.vertexShader.replace("#include <begin_vertex>",
        `#include <begin_vertex>\n  vCauce = ((modelMatrix * vec4(position, 1.0)).xz - vec2(${x0}.0, ${z0}.0)) / vec2(${ancho}.0, ${alto}.0);`);
      s.fragmentShader = "uniform sampler2D cauce;\nvarying vec2 vCauce;\n" + s.fragmentShader.replace("#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\n  if (vCauce.x > 0.0 && vCauce.x < 1.0 && vCauce.y > 0.0 && vCauce.y < 1.0 && texture2D(cauce, vCauce).r > 0.5) discard;");
    };
    m.customProgramCacheKey = () => "cauce|" + clave;
    m.needsUpdate = true;
  };
}

export function crearArroyo(ejes: Eje[], suelo: Suelo, material: Material) {
  const grupo = new THREE.Group(), paredes: [number, number, number, number][] = [];
  // En el parque de la Presa el camino no tiene puente: es un badén con pasarela al lado (presa.ts).
  const esVado = (x: number, z: number) => Math.hypot(x - VADO[0], z - VADO[1]) < 9;
  const pasos = cruces(ejes).filter((c) => !esVado(c.x, c.z));
  const bajoPuente = (x: number, z: number) => (Math.abs(x - VADO[0]) < 3.6 && Math.abs(z - VADO[1]) < 9) || (Math.abs(x - PASARELA.x) < 3 && z > PASARELA.z0 - 3 && z < PASARELA.z1 + 3) || pasos.some((c) => {
    const u = (x - c.x) * c.dx + (z - c.z) * c.dz, v = -(x - c.x) * c.dz + (z - c.z) * c.dx;
    return Math.abs(u) < c.medio + 0.5 && Math.abs(v) < c.ancho / 2;
  });

  const m = muestras();
  const orilla = (s: (typeof m)[number], lado: number): P => [s.x + s.nx * s.w * lado, s.z + s.nz * s.w * lado];
  // Si el terreno de la orilla queda casi a la altura del fondo medido, se asegura un mínimo de cauce.
  for (const s of m) s.fondo = Math.min(s.fondo, Math.min(suelo(...orilla(s, 1)), suelo(...orilla(s, -1))) - 0.4);

  /** Cinta entre dos bordes dados muestra a muestra. */
  const cinta = (a: (s: (typeof m)[number]) => number[], b: (s: (typeof m)[number]) => number[], mat: THREE.Material) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    let recorrido = 0;
    m.forEach((s, i) => {
      if (i) recorrido += Math.hypot(s.x - m[i - 1].x, s.z - m[i - 1].z);
      pos.push(...a(s), ...b(s));
      uv.push(recorrido / 3, 0, recorrido / 3, 1);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    grupo.add(new THREE.Mesh(g, mat));
  };
  const punto = (lado: number, y: (s: (typeof m)[number], p: P) => number) => (s: (typeof m)[number]) => {
    const p = orilla(s, lado);
    return [p[0], y(s, p), p[1]];
  };

  // Lecho de hormigón y tierra, hilo de agua y muros de mampostería.
  cinta(punto(-1, (s) => s.fondo), punto(1, (s) => s.fondo), material("#a59a84"));
  cinta(punto(-0.22, (s) => s.fondo + 0.04), punto(0.16, (s) => s.fondo + 0.04), material("#5f6a52", { roughness: 0.25 }));
  for (const lado of [-1, 1]) {
    cinta(punto(lado, (s) => s.fondo - 0.1), punto(lado, (_, p) => suelo(...p) + 0.12), material(lado < 0 ? "#c3bbac" : "#9d8f7a"));
    cinta(punto(lado, (_, p) => suelo(...p) + 0.12), punto(lado * 1.14, (_, p) => suelo(...p) + 0.1), material("#b9b2a4"));
  }

  // Matas en el lecho (posiciones pseudoaleatorias fijas).
  const mata = new THREE.ConeGeometry(0.28, 0.45, 5), hierba = material("#6f8a3c", { flatShading: true });
  const matas = new THREE.InstancedMesh(mata, hierba, m.length * 2), o = new THREE.Object3D();
  const azar = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  for (let k = 0; k < matas.count; k++) {
    const s = m[k >> 1], lado = (azar(k + 1) * 1.7 - 0.85) * s.w, t = 0.4 + azar(k + 7) * 1.1;
    o.position.set(s.x + s.nx * lado + azar(k + 3) - 0.5, s.fondo + 0.15 * t, s.z + s.nz * lado + azar(k + 5) - 0.5);
    o.scale.set(t, azar(k) < 0.45 ? 0 : t, t);
    o.updateMatrix();
    matas.setMatrixAt(k, o.matrix);
  }
  grupo.add(matas);

  // Paredes invisibles en las orillas: no se puede caer al cauce; bajo los puentes se abre paso.
  for (const lado of [-1, 1])
    for (let i = 1; i < m.length; i++) {
      const a = orilla(m[i - 1], lado), b = orilla(m[i], lado);
      if (!bajoPuente((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) paredes.push([...a, ...b]);
    }

  const caja = (mat: THREE.Material, a: P, ya: number, b: P, yb: number, alto: number, grueso: number) => {
    const d = new THREE.Vector3(b[0] - a[0], yb - ya, b[1] - a[1]);
    const malla = new THREE.Mesh(new THREE.BoxGeometry(d.length(), alto, grueso), mat);
    malla.position.set((a[0] + b[0]) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2);
    malla.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
    grupo.add(malla);
  };
  /** Barandilla de tubo: postes y dos pasamanos, siguiendo cotas dadas. */
  const baranda = (mat: THREE.Material, puntos: [number, number, number][]) => {
    for (let i = 0; i < puntos.length; i++) {
      const [x, y, z] = puntos[i];
      const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), mat);
      poste.position.set(x, y + 0.5, z);
      grupo.add(poste);
      if (!i) continue;
      const [ax, ay, az] = puntos[i - 1];
      for (const h of [0.55, 0.98]) caja(mat, [ax, az], ay + h, [x, z], y + h, 0.06, 0.06);
    }
  };
  const hierro = material("#3c434a", { metalness: 0.4, roughness: 0.5 }), losa = material("#8d8a83");

  // --- Puentes: losa con canto, pila central y barandillas a los dos lados ---
  for (const c of pasos) {
    const en = (u: number, v: number): P => [c.x + c.dx * u - c.dz * v, c.z + c.dz * u + c.dx * v];
    const ya = suelo(...en(-c.medio, 0)), yb = suelo(...en(c.medio, 0));
    caja(losa, en(-c.medio, 0), ya + 0.02, en(c.medio, 0), yb + 0.02, 0.4, c.ancho);
    const cerca = m.reduce((a, b) => (Math.hypot(b.x - c.x, b.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? b : a));
    const fondo = cerca.fondo - 0.2, techo = (ya + yb) / 2 - 0.15;
    caja(losa, en(0, -c.ancho / 2 + 0.2), (fondo + techo) / 2, en(0, c.ancho / 2 - 0.2), (fondo + techo) / 2, techo - fondo, 0.45);
    for (const v of [-c.ancho / 2 + 0.1, c.ancho / 2 - 0.1]) {
      const n = Math.ceil((2 * c.medio) / 1.6);
      const puntos = Array.from({ length: n + 1 }, (_, k): [number, number, number] => {
        const u = -c.medio + (2 * c.medio * k) / n, [x, z] = en(u, v);
        return [x, ya + (yb - ya) * (k / n) + 0.24, z];
      });
      baranda(hierro, puntos);
      for (let i = 1; i < puntos.length; i++) paredes.push([puntos[i - 1][0], puntos[i - 1][2], puntos[i][0], puntos[i][2]]);
    }
  }

  // Testeros que cierran el cauce en sus dos extremos.
  for (const s of [m[0], m[m.length - 1]]) {
    const a = orilla(s, -1), b = orilla(s, 1), arriba = Math.max(suelo(...a), suelo(...b)) + 0.12;
    caja(material("#9d8f7a"), a, (s.fondo + arriba) / 2, b, (s.fondo + arriba) / 2, arriba - s.fondo, 0.3);
  }

  // --- Junto al puente de la calle de la Fuente ---
  // Tapia encalada de la esquina suroeste, desde la barandilla hasta la primera casa (altura a ojo).
  const tapia: [P, P] = [[-3496.6, 4239.4], [-3498.7, 4253]];
  const [t0, t1] = tapia, y0 = suelo(...t0), y1 = suelo(...t1);
  caja(material("#f3f1eb"), t0, y0 + 1.6, t1, y1 + 1.6, 3.4, 0.35);
  caja(material("#b5603f"), t0, y0 + 3.35, t1, y1 + 3.35, 0.14, 0.5);
  paredes.push([...t0, ...t1]);
  // Arco de ladrillo de la fuente junto al Pilar.
  const arco = material("#a9563c"), [fx, fz] = [-3488, 4244.3], fy = suelo(fx, fz);
  caja(arco, [fx, fz - 0.75], fy + 0.8, [fx, fz + 0.75], fy + 0.8, 1.7, 0.45);
  const medio = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.45, 24, 1, false, 0, Math.PI), arco);
  medio.rotation.set(0, 0, Math.PI / 2); // medio disco de canto, con el diámetro a lo largo de z
  medio.position.set(fx, fy + 1.65, fz);
  grupo.add(medio);
  paredes.push([fx, fz - 0.75, fx, fz + 0.75]);
  const tramo = (desde: number, hasta: number) => m.filter((s) => s.x >= desde && s.x <= hasta && !bajoPuente(s.x, s.z));
  // Aguas abajo (oeste): barandilla verde en la orilla norte.
  const verde = material("#7fa07a");
  baranda(verde, tramo(-3550, -3495).map((s) => { const [x, z] = orilla(s, -1.08); return [x, suelo(x, z), z]; }));
  // Aguas arriba (este), junto al Pilar: muro de piedra con albardilla de ladrillo en la orilla sur.
  const piedra = material("#a99a83"), ladrillo = material("#a9563c");
  const muro = tramo(-3489, -3466).map((s) => orilla(s, 1.2));
  for (let i = 1; i < muro.length; i++) {
    const a = muro[i - 1], b = muro[i], ya = suelo(...a), yb = suelo(...b);
    caja(piedra, a, ya + 0.2, b, yb + 0.2, 0.55, 0.4);
    caja(ladrillo, a, ya + 0.53, b, yb + 0.53, 0.14, 0.5);
    paredes.push([...a, ...b]);
  }

  grupo.traverse((o) => (o.userData.hito = "arroyo"));
  return { grupo, paredes, ficha: "Arroyo Riscal y puentes · trazado, ancho y fondo medidos en LiDAR PNOA 2023; muros y barandillas APROXIMADOS (a ojo)" };
}
