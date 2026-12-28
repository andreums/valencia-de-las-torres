/** Tiempo atmosférico ELEGIDO por quien mira: despejado, nublado, lluvia o tormenta. Es ambientación; no es el tiempo
 *  real ni una previsión. Aquí están los valores, la lluvia que cae y los relámpagos. */
import * as THREE from "three";

export type Tiempo = "despejado" | "nublado" | "lluvia" | "tormenta";
export const TIEMPOS: Record<Tiempo, { cubierto: number; lluvia: number; tormenta: number }> = {
  despejado: { cubierto: 0, lluvia: 0, tormenta: 0 },
  nublado: { cubierto: 0.82, lluvia: 0, tormenta: 0 },
  lluvia: { cubierto: 0.94, lluvia: 0.55, tormenta: 0 },
  tormenta: { cubierto: 1, lluvia: 1, tormenta: 1 },
};
export const esTiempo = (v: string | null): v is Tiempo => !!v && Object.hasOwn(TIEMPOS, v);

/** Estado que leen el cielo, la luz y los materiales; cambia poco a poco al elegir otro tiempo. */
export const clima = { cubierto: { value: 0 }, lluvia: { value: 0 }, tormenta: { value: 0 }, mojado: { value: 0 }, relampago: { value: 0 } };

function crearGotas(cuantas: number) {
  const pos = new Float32Array(cuantas * 6), punta = new Float32Array(cuantas * 2);
  let semilla = 2025;
  const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < cuantas; i++) {
    const p = [azar(), azar(), azar()];
    pos.set([...p, ...p], i * 6);
    punta[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("punta", new THREE.BufferAttribute(punta, 1));
  // Cada gota vive en una caja que acompaña a la cámara; todo el movimiento se calcula en la GPU.
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { avance: { value: new THREE.Vector3() }, viento: { value: new THREE.Vector2() }, opacidad: { value: 0 } },
    vertexShader: `
      attribute float punta;
      uniform vec3 avance; uniform vec2 viento;
      varying float vPunta;
      void main() {
        vec3 caja = vec3(36.0, 22.0, 36.0), vel = vec3(viento.x, -13.0, viento.y);
        vec3 p = cameraPosition + (fract((position * caja + avance - cameraPosition) / caja) - 0.5) * caja;
        vPunta = punta;
        gl_Position = projectionMatrix * viewMatrix * vec4(p - vel * punta * 0.035, 1.0);
      }`,
    fragmentShader: `
      uniform float opacidad; varying float vPunta;
      void main() { gl_FragColor = vec4(0.78, 0.83, 0.9, opacidad * (1.0 - vPunta)); }`,
  });
  const gotas = new THREE.LineSegments(g, material);
  gotas.frustumCulled = false;
  gotas.raycast = () => {};
  gotas.visible = false;
  return { gotas, material };
}

export function crearTiempo(o: {
  mundo: THREE.Scene; ligero: boolean; hacia: THREE.Vector2;
  /** Vuelve a poner la luz de la hora actual, ya con el tiempo que haya. */
  repintar: () => void;
  trueno: (volumen: number, retraso: number) => void;
}) {
  const cuantas = o.ligero ? 3500 : 11000, { gotas, material } = crearGotas(cuantas);
  o.mundo.add(gotas);
  let actual: Tiempo = "despejado", proximo = 3, destello = 99, densidad = 0;
  const claves = ["cubierto", "lluvia", "tormenta"] as const;
  const poner = (nombre: Tiempo, yaMismo = false) => {
    actual = nombre;
    proximo = 1.5;
    if (!yaMismo) return;
    for (const k of claves) clima[k].value = TIEMPOS[nombre][k];
    clima.mojado.value = Math.min(1, TIEMPOS[nombre].lluvia * 1.6);
    o.repintar();
  };
  /** Cada fotograma. `altura` es la de la cámara sobre el suelo: desde el aire la cortina de agua no tapa el pueblo. */
  const actualizar = (dt: number, altura: number) => {
    let cambia = false;
    for (const k of claves) {
      const meta = TIEMPOS[actual][k], v = clima[k].value;
      if (v === meta) continue;
      clima[k].value = Math.abs(meta - v) < 0.01 ? meta : v + (meta - v) * Math.min(1, dt * 0.9);
      cambia = true;
    }
    // El suelo se moja deprisa y tarda en secarse.
    const mojado = Math.min(1, clima.lluvia.value * 1.6), m = clima.mojado.value;
    clima.mojado.value = mojado > m ? Math.min(mojado, m + dt * 0.3) : Math.max(mojado, m - dt * 0.05);
    // Relámpago: dos destellos seguidos, cada 6 a 16 s; el trueno llega después.
    let brillo = 0;
    if (clima.tormenta.value > 0.6 && dt > 0) {
      if ((proximo -= dt) <= 0) {
        proximo = 6 + Math.random() * 10;
        destello = 0;
        const retraso = 0.4 + Math.random() * 3;
        o.trueno(1 - retraso / 5, retraso);
      }
      destello += dt;
      brillo = Math.max(0, 1 - destello / 0.12) + 0.7 * Math.max(0, 1 - Math.abs(destello - 0.26) / 0.1);
    }
    const antes = clima.relampago.value;
    clima.relampago.value = brillo * clima.tormenta.value;
    if (cambia || antes !== clima.relampago.value) o.repintar();
    const lluvia = clima.lluvia.value;
    gotas.visible = lluvia > 0.01;
    gotas.geometry.setDrawRange(0, Math.floor(cuantas * lluvia) * 2);
    material.uniforms.opacidad.value = 0.5 * Math.min(1, lluvia * 2);
    const viento = material.uniforms.viento.value.copy(o.hacia).multiplyScalar(1 + 4 * clima.tormenta.value) as THREE.Vector2;
    // Se acumula lo recorrido: si el viento cambia, las gotas no saltan.
    const avance = material.uniforms.avance.value as THREE.Vector3;
    avance.set((avance.x + viento.x * dt) % 36, (avance.y - 13 * dt) % 22, (avance.z + viento.y * dt) % 36);
    // Niebla: la de siempre, más espesa con nubes y lluvia, pero solo cerca del suelo.
    const cerca = 1 - THREE.MathUtils.smoothstep(altura, 30, 300);
    const niebla = o.mundo.fog as THREE.FogExp2 | null;
    if (niebla) niebla.density = (densidad ||= niebla.density) * (1 + clima.cubierto.value * 0.8 + cerca * (lluvia * 4 + clima.tormenta.value * 2));
  };
  return { poner, actualizar, gotas, get actual() { return actual; } };
}
