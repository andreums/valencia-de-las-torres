import * as THREE from "three";

/** Cielo GENERADO: degradado y nubes que se desplazan con el viento (ambiente.ts). No refleja el tiempo real. */
export function crearCielo(nubes: Record<string, THREE.IUniform>) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { noche: { value: 0 }, ocaso: { value: 0 }, ...nubes },
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float noche, ocaso, umbral;
      uniform sampler2D nubes;
      uniform vec2 desplaz;
      varying vec3 dir;
      float azar(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }
      void main() {
        vec3 d = normalize(dir);
        float alto = max(d.y, 0.0);
        vec3 color = mix(vec3(0.80, 0.89, 0.96), vec3(0.31, 0.57, 0.87), pow(alto, 0.6));
        // Las nubes van en un plano a 300 m: se juntan hacia el horizonte y coinciden con sus sombras.
        float n = texture2D(nubes, (cameraPosition.xz + d.xz / (alto + 0.12) * 300.0 - desplaz) / 1200.0).r;
        float nube = smoothstep(umbral - 0.06, umbral + 0.2, n) * smoothstep(0.0, 0.12, d.y);
        color = mix(color, mix(vec3(0.84, 0.86, 0.90), vec3(1.0), smoothstep(umbral + 0.05, 1.0, n)), nube);
        // Ocaso: horizonte anaranjado. Noche: azul oscuro, nubes apagadas y estrellas.
        color = mix(color, vec3(0.98, 0.56, 0.30), ocaso * pow(1.0 - min(alto * 2.2, 1.0), 2.0) * 0.85);
        vec3 oscuro = mix(vec3(0.07, 0.10, 0.19), vec3(0.01, 0.02, 0.07), pow(alto, 0.5)) + nube * 0.04;
        color = mix(color, oscuro, noche);
        // Pocas estrellas, pequeñas y sueltas: una celda de la esfera de cada tantas tiene un punto.
        vec3 celda = floor(d * 110.0), dentro = fract(d * 110.0) - 0.5;
        float suerte = fract(sin(dot(celda, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float estrella = step(0.996, suerte) * smoothstep(0.34, 0.08, length(dentro));
        color += estrella * (0.25 + 0.45 * fract(suerte * 913.7)) * noche * (1.0 - nube) * smoothstep(0.05, 0.3, d.y);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), material);
  cielo.renderOrder = -1;
  cielo.frustumCulled = false;
  cielo.raycast = () => {}; // que un toque nunca "camine" hasta el cielo
  return cielo;
}
