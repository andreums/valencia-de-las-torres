/** Sombras del sol. Las casas y los árboles las proyectan con una maqueta invisible (tres llamadas de dibujo en vez
 *  de las miles de la escena); la iglesia, la gente y los coches, con sus propias mallas. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Volumen = { niveles: number[][][][][]; alturas: number[] };
const LADO = 2048;

export function crearSombras(o: {
  renderer: THREE.WebGLRenderer; mundo: THREE.Scene; sol: THREE.DirectionalLight;
  volumenes: Volumen[]; apoyos: { base: number; suelo: number }[];
  arboles: { x: number; z: number; altura: number; copa: number }[]; suelo: (x: number, z: number) => number;
}) {
  const { renderer, mundo, sol } = o;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sol.castShadow = true;
  sol.shadow.mapSize.set(LADO, LADO);
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.12;
  sol.shadow.radius = 2;
  mundo.add(sol.target);

  // Maqueta: no pinta color ni profundidad en la imagen; solo cuenta para el mapa de sombras.
  const invisible = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  invisible.shadowSide = THREE.BackSide; // la cara de atrás: las fachadas coinciden con la de delante y se mancharían
  const maqueta = new THREE.Group();
  const proyectar = (m: THREE.Mesh) => { m.castShadow = true; m.raycast = () => {}; maqueta.add(m); };
  const forma = (anillo: number[][]) => anillo.map(([x, z]) => new THREE.Vector2(x, -z));
  const bloques = o.volumenes.flatMap((v, n) => v.niveles.flatMap((nivel, k) => nivel.map(([anillo, ...huecos]) => {
    const { base, suelo } = o.apoyos[n];
    const s = new THREE.Shape(forma(anillo));
    for (const h of huecos) s.holes.push(new THREE.Path(forma(h)));
    return new THREE.ExtrudeGeometry(s, { depth: Math.max(0.5, suelo + v.alturas[k] - base), bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, base, 0);
  })));
  if (bloques.length) proyectar(new THREE.Mesh(mergeGeometries(bloques)!, invisible));
  const copas = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), invisible, o.arboles.length);
  const troncos = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0), invisible, o.arboles.length);
  const obj = new THREE.Object3D();
  o.arboles.forEach((a, i) => {
    const y = o.suelo(a.x, a.z);
    obj.position.set(a.x, y + a.altura - a.copa * 0.45, a.z); obj.scale.setScalar(a.copa * 0.9); obj.updateMatrix();
    copas.setMatrixAt(i, obj.matrix);
    obj.position.y = y; obj.scale.set(0.3, Math.max(0.5, a.altura - a.copa * 0.6), 0.3); obj.updateMatrix();
    troncos.setMatrixAt(i, obj.matrix);
  });
  proyectar(copas); proyectar(troncos);
  mundo.add(maqueta);

  /** Todo lo de material estándar recibe sombra, también lo que se va creando; lo que se mueve, además la proyecta. */
  let moviles: THREE.Object3D[] = [], falta = 0;
  const repasar = () => {
    mundo.traverse((m) => { if (m instanceof THREE.Mesh && m.material instanceof THREE.MeshStandardMaterial) m.receiveShadow = true; });
    for (const g of moviles) g.traverse((m) => { if (m instanceof THREE.Mesh && !(m.material as THREE.Material).transparent) m.castShadow = true; });
  };

  const centro = new THREE.Vector3(), derecha = new THREE.Vector3(), arriba = new THREE.Vector3(), haciaSol = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  let radio = 0;
  /** Cada fotograma: centra el mapa en lo que se mira. `alcance`: medio lado en metros; `fuerza` de 0 a 1. */
  const seguir = (dt: number, x: number, z: number, alcance: number, fuerza: number) => {
    if ((falta -= dt) <= 0) { falta = 1.5; repasar(); }
    sol.shadow.intensity = fuerza;
    renderer.shadowMap.autoUpdate = fuerza > 0.01; // de noche o nublado no se rehace el mapa
    haciaSol.copy(sol.userData.direccion ?? Y);
    const r = 70 * 2 ** (Math.ceil(Math.log2(Math.max(70, alcance) / 70) * 2) / 2); // a escalones
    if (r !== radio) {
      radio = r;
      Object.assign(sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 1400 });
      sol.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    }
    // Se avanza de téxel en téxel para que los bordes no tiemblen al andar.
    derecha.crossVectors(Y, haciaSol).normalize();
    arriba.crossVectors(haciaSol, derecha);
    centro.set(x, o.suelo(x, z), z);
    const paso = (2 * radio) / LADO, ajuste = (eje: THREE.Vector3) => { const v = centro.dot(eje); centro.addScaledVector(eje, Math.round(v / paso) * paso - v); };
    ajuste(derecha); ajuste(arriba);
    sol.target.position.copy(centro);
    sol.position.copy(centro).addScaledVector(haciaSol, 700);
  };
  return { seguir, moviles: (grupos: THREE.Object3D[]) => { moviles = grupos; falta = 0; } };
}
