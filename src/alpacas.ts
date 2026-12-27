/** Alpacas de paja sobre el rastrojo. AMBIENTACIÓN: dónde están es inventado. En VR se pueden coger, mover y apilar. */
import * as THREE from "three";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
const [L, H, F] = [1.6, 0.7, 0.9];

export function crearAlpacas(suelo: (x: number, z: number) => number, material: Material, parcelas: number[][][]) {
  // [x, z, giro, piso]
  const sitios: [number, number, number, number][] = [
    [-3272, 4221, 0.4, 0], [-3281, 4236, 1.9, 0], [-3265, 4242, 0.9, 0], [-3293, 4228, 2.6, 0], [-3252, 4231, 0.2, 0], [-3305, 4247, 1.3, 0],
    [-3238, 4212, 2.1, 0], [-3318, 4222, 0.7, 0], [-3288, 4200, 1.5, 0], [-3244, 4190, 0.1, 0], [-3330, 4196, 2.3, 0], [-3214, 4222, 1.1, 0],
  ];
  const montones: [number, number, number][] = [[-3258, 4219, 0.75], [-3300, 4240, 2.2], [-3215, 4205, 0.2]];
  for (const [px, pz, giro] of montones) {
    const u = [Math.cos(giro), -Math.sin(giro)];
    for (const [piso, cuantas] of [[0, 3], [1, 2], [2, 1]])
      for (let k = 0; k < cuantas; k++) { const s = (k - (cuantas - 1) / 2) * (L + 0.04); sitios.push([px + u[0] * s, pz + u[1] * s, giro, piso]); }
  }
  // En hileras por todo el rastrojo, como las va dejando la empacadora, con algo de desorden.
  const azar = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const dentro = (x: number, z: number) => parcelas.some((R) => R.reduce((d, [ax, az], i) => {
    const [bx, bz] = R[(i + 1) % R.length];
    return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !d : d;
  }, false));
  for (let i = 0; i < 24; i++) for (let j = 0; j < 12; j++) {
    const x = -3385 + i * 12 + azar(i, j) * 4, z = 4140 + j * 13 + azar(j, i) * 4;
    // Lejos del borde, de los montones y del punto de vista del menú.
    if (![[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([a, b]) => dentro(x + a, z + b))) continue;
    if (montones.some(([px, pz]) => Math.hypot(x - px, z - pz) < 8) || Math.hypot(x + 3262, z - 4215) < 6) continue;
    if (sitios.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 5)) continue;
    sitios.push([x, z, 0.35 + azar(i + 7, j) * 0.5, 0]);
  }

  const paja = material("#cfae6a", { roughness: 1 }), cuerda = material("#8a6a3c");
  const balas = new THREE.InstancedMesh(new THREE.BoxGeometry(L, H, F), paja, sitios.length);
  const cuerdas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, H + 0.02, F + 0.02), cuerda, sitios.length * 2);
  const estado = sitios.map(([x, z, g, piso]) => ({ p: new THREE.Vector3(x, suelo(x, z) + H * (piso + 0.5), z), g, v: 0, cogida: false }));
  const o = new THREE.Object3D(), t = new THREE.Matrix4();
  const poner = (i: number) => {
    o.position.copy(estado[i].p);
    o.rotation.set(0, estado[i].g, 0);
    o.updateMatrix();
    balas.setMatrixAt(i, o.matrix);
    for (const [k, s] of [-0.4, 0.4].entries()) cuerdas.setMatrixAt(i * 2 + k, t.makeTranslation(s, 0, 0).premultiply(o.matrix));
    balas.instanceMatrix.needsUpdate = cuerdas.instanceMatrix.needsUpdate = true;
  };
  estado.forEach((_, i) => poner(i));
  const grupo = new THREE.Group();
  for (const m of [balas, cuerdas]) { m.computeBoundingSphere(); grupo.add(m); }

  let cayendo = false;
  /** Altura a la que descansa el centro: el suelo o encima de la alpaca que tenga debajo. */
  const apoyo = (i: number) => {
    const a = estado[i];
    let y = suelo(a.p.x, a.p.z) + H / 2;
    for (const b of estado)
      if (b !== a && !b.cogida && b.p.y < a.p.y - H / 2 && Math.hypot(b.p.x - a.p.x, b.p.z - a.p.z) < 0.9) y = Math.max(y, b.p.y + H);
    return y;
  };
  return {
    grupo, estado,
    /** La alpaca que se está tocando (a menos de 1,2 m) o señalando (hasta 7 m). */
    elegir(origen: THREE.Vector3, direccion: THREE.Vector3): number | null {
      let mejor: number | null = null, cerca = Infinity;
      const d = new THREE.Vector3();
      estado.forEach((a, i) => {
        if (a.cogida) return;
        d.copy(a.p).sub(origen);
        const lejos = d.length(), t0 = d.dot(direccion);
        const vale = lejos < 1.2 ? lejos : t0 > 0 && t0 < 7 && Math.sqrt(Math.max(0, lejos * lejos - t0 * t0)) < 0.7 ? t0 : Infinity;
        if (vale < cerca) { cerca = vale; mejor = i; }
      });
      if (mejor !== null) { estado[mejor].cogida = true; cayendo = true; }
      return mejor;
    },
    llevar(i: number, origen: THREE.Vector3, direccion: THREE.Vector3, dt: number) {
      const a = estado[i], meta = origen.clone().addScaledVector(direccion, 1.3);
      meta.y = Math.max(meta.y, suelo(meta.x, meta.z) + H / 2);
      a.p.lerp(meta, Math.min(1, dt * 14));
      a.g = Math.atan2(-direccion.x, -direccion.z);
      a.v = 0;
      poner(i);
      balas.frustumCulled = cuerdas.frustumCulled = false;
    },
    soltar(i: number) { estado[i].cogida = false; cayendo = true; },
    actualizar(dt: number) {
      if (!cayendo) return;
      cayendo = false;
      estado.forEach((a, i) => {
        if (a.cogida) return;
        const y = apoyo(i);
        if (a.p.y > y + 0.001) {
          a.v += 9.8 * dt;
          a.p.y = Math.max(y, a.p.y - a.v * dt);
          if (a.p.y === y) a.v = 0; else cayendo = true;
          poner(i);
        }
      });
      if (!cayendo && !estado.some((a) => a.cogida)) {
        for (const m of [balas, cuerdas]) { m.computeBoundingSphere(); m.frustumCulled = true; }
      }
    },
    /** Saca al peatón (círculo de radio r) de las alpacas que estén en el suelo. */
    empujar(x: number, z: number, r: number): [number, number] {
      for (const a of estado) {
        if (a.cogida || Math.abs(a.p.x - x) > 2 || Math.abs(a.p.z - z) > 2 || a.p.y - suelo(a.p.x, a.p.z) > 1) continue;
        const c = Math.cos(a.g), s = Math.sin(a.g), dx = x - a.p.x, dz = z - a.p.z;
        let u = dx * c - dz * s, v = dx * s + dz * c;
        const mu = L / 2 + r - Math.abs(u), mv = F / 2 + r - Math.abs(v);
        if (mu <= 0 || mv <= 0) continue;
        if (mu < mv) u += Math.sign(u || 1) * mu; else v += Math.sign(v || 1) * mv;
        x = a.p.x + u * c + v * s;
        z = a.p.z - u * s + v * c;
      }
      return [x, z];
    },
  };
}
