/** Junta las mallas quietas de cada modelo por material y por cuadrícula, para hacer pocas llamadas de dibujo
 *  y en las Quest poder ocultar lo lejano. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const LADO = 60; // m
const sinRetoque = THREE.Material.prototype.onBeforeCompile;

/** Materiales creados por separado pero idénticos comparten lote; los retocados o translúcidos, no. */
function firma(m: THREE.Material) {
  const s = m as THREE.MeshStandardMaterial;
  if (!(m instanceof THREE.MeshStandardMaterial) || s.transparent || m.onBeforeCompile !== sinRetoque) return m.uuid;
  return [s.color.getHexString(), s.emissive.getHexString(), s.emissiveIntensity, s.roughness, s.metalness, s.side, s.flatShading, s.alphaTest,
    s.map?.uuid, s.normalMap?.uuid, s.roughnessMap?.uuid, s.emissiveMap?.uuid, s.userData.acabado, s.normalScale.x].join("|");
}

export function agrupar(raices: THREE.Object3D[]) {
  const trozos: THREE.Mesh[] = [];
  let antes = 0;
  for (const raiz of raices) {
    raiz.updateMatrixWorld(true);
    const inversa = raiz.matrixWorld.clone().invert();
    const lotes = new Map<string, { material: THREE.Material; datos: THREE.Object3D["userData"]; mallas: THREE.Mesh[]; formas: THREE.BufferGeometry[] }>();
    raiz.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o instanceof THREE.SkinnedMesh || Array.isArray(o.material) || o.children.length) return;
      const base = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      base.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inversa, o.matrixWorld));
      base.computeBoundingSphere();
      const c = base.boundingSphere!.center, atributos = Object.keys(base.attributes).sort().join();
      const clave = `${o.userData.barSol ?? ""}|${o.userData.pilar ?? ""}|${o.userData.hito ?? ""}|${firma(o.material)}|${atributos}|${Math.floor(c.x / LADO)},${Math.floor(c.z / LADO)}`;
      const lote = lotes.get(clave) ?? lotes.set(clave, { material: o.material, datos: o.userData, mallas: [], formas: [] }).get(clave)!;
      lote.mallas.push(o);
      lote.formas.push(base);
    });
    for (const { material, datos, mallas, formas } of lotes.values()) {
      const unida = mergeGeometries(formas);
      if (!unida) continue; // atributos incompatibles: se quedan como estaban
      antes += mallas.length;
      for (const m of mallas) m.removeFromParent();
      const malla = new THREE.Mesh(unida, material);
      const { hito, barSol, pilar } = datos; // lo que mira la ficha al pulsar
      Object.assign(malla.userData, { hito, barSol, pilar });
      unida.computeBoundingSphere();
      // En coordenadas de mundo: hay modelos (Bar Sol) con posición y giro propios.
      malla.userData.centro = unida.boundingSphere!.center.clone().applyMatrix4(raiz.matrixWorld);
      malla.userData.radio = unida.boundingSphere!.radius;
      raiz.add(malla);
      trozos.push(malla);
    }
  }
  const acercar = (x: number, z: number, alcance: number) => {
    for (const m of trozos) m.visible = Math.hypot(m.userData.centro.x - x, m.userData.centro.z - z) - m.userData.radio < alcance;
  };
  return { acercar, antes, despues: trozos.length };
}

/** Instancias repetidas por todo el término (árboles): en VR solo se dibujan las cercanas. Al salir se devuelven todas. */
export function recortarInstancias(grupo: THREE.Object3D) {
  let guardado: { malla: THREE.InstancedMesh; n: number; matrices: Float32Array; colores: Float32Array | null }[] | null = null;
  let ux = Infinity, uz = Infinity, ur = 0;
  const marcar = (m: THREE.InstancedMesh, n: number) => {
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.boundingSphere = null;
  };
  const acercar = (x: number, z: number, radio: number) => {
    guardado ??= grupo.children.filter((m): m is THREE.InstancedMesh => m instanceof THREE.InstancedMesh)
      .map((m) => ({ malla: m, n: m.count, matrices: (m.instanceMatrix.array as Float32Array).slice(), colores: m.instanceColor ? (m.instanceColor.array as Float32Array).slice() : null }));
    if (radio === ur && Math.hypot(x - ux, z - uz) < 8) return;
    ux = x; uz = z; ur = radio;
    for (const { malla, n, matrices, colores } of guardado) {
      const destino = malla.instanceMatrix.array as Float32Array;
      let k = 0;
      for (let i = 0; i < n; i++) {
        if (Math.hypot(matrices[i * 16 + 12] - x, matrices[i * 16 + 14] - z) > radio) continue;
        destino.set(matrices.subarray(i * 16, i * 16 + 16), k * 16);
        if (colores) malla.instanceColor!.array.set(colores.subarray(i * 3, i * 3 + 3), k * 3);
        k++;
      }
      marcar(malla, k);
    }
  };
  const restaurar = () => {
    for (const { malla, n, matrices, colores } of guardado ?? []) {
      (malla.instanceMatrix.array as Float32Array).set(matrices);
      if (colores) malla.instanceColor!.array.set(colores);
      marcar(malla, n);
    }
    guardado = null; ur = 0;
  };
  return { acercar, restaurar };
}
