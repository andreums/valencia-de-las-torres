import * as THREE from "three";
import { GLSL_CIELO } from "./atmosfera";
import { clima } from "./tiempo";

/** Cielo GENERADO: degradado y nubes que se desplazan con el viento (ambiente.ts). No refleja el tiempo real. */
export function crearCielo(nubes: Record<string, THREE.IUniform>, dispersion = true) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    defines: dispersion ? { DISPERSION: "" } : {},
    uniforms: { noche: { value: 0 }, ocaso: { value: 0 }, sol: { value: new THREE.Vector3(-400, 600, 300).normalize() }, cubierto: clima.cubierto, tormenta: clima.tormenta, relampago: clima.relampago, ...nubes },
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
      uniform vec3 sol;
      uniform float cubierto, tormenta, relampago;
      varying vec3 dir;
      ${GLSL_CIELO}
      float azar(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }
      void main() {
        vec3 d = normalize(dir);
        float alto = max(d.y, 0.0);
        #ifdef DISPERSION
          vec3 color = colorCielo(vec3(d.x, alto, d.z), sol);
        #else
          vec3 color = mix(vec3(0.80, 0.89, 0.96), vec3(0.31, 0.57, 0.87), pow(alto, 0.6));
        #endif
        // Las nubes van en un plano a 300 m: se juntan hacia el horizonte y coinciden con sus sombras.
        float n = texture2D(nubes, (cameraPosition.xz + d.xz / (alto + 0.12) * 300.0 - desplaz) / 1200.0).r;
        float nube = smoothstep(umbral - 0.06, umbral + 0.2, n) * smoothstep(0.0, 0.12, d.y);
        vec3 blanco = mix(vec3(0.84, 0.86, 0.90), vec3(1.0), smoothstep(umbral + 0.05, 1.0, n));
        #ifdef DISPERSION
          // Disco del sol, y nubes teñidas por la luz que les llega.
          color += smoothstep(0.99985, 0.99995, dot(d, sol)) * luzSol(sol) * step(0.0, d.y);
          blanco *= mix(vec3(1.0), pow(luzSol(sol), vec3(0.15)) * 1.08, ocaso);
          color = mix(color, blanco, nube);
        #else
          color = mix(color, blanco, nube);
          color = mix(color, vec3(0.98, 0.56, 0.30), ocaso * pow(1.0 - min(alto * 2.2, 1.0), 2.0) * 0.85);
        #endif
        // Cubierto: un techo gris con bultos, más oscuro en tormenta; tapa el sol y el azul.
        vec2 bajo = cameraPosition.xz + d.xz / (alto + 0.2) * 300.0 - desplaz * 1.7;
        float bulto = texture2D(nubes, bajo / 700.0).r * 0.65 + texture2D(nubes, bajo.yx / 260.0).r * 0.35;
        vec3 techo = mix(vec3(0.62, 0.65, 0.69), vec3(0.27, 0.30, 0.36), tormenta) + (bulto - 0.5) * mix(0.22, 0.3, tormenta);
        color = mix(color, mix(techo, techo * 1.12, pow(1.0 - alto, 3.0)), cubierto);
        // Noche: azul oscuro, nubes apagadas y estrellas.
        vec3 oscuro = mix(vec3(0.07, 0.10, 0.19), vec3(0.01, 0.02, 0.07), pow(alto, 0.5)) + nube * 0.04;
        color = mix(color, mix(oscuro, vec3(0.05, 0.06, 0.08) + (bulto - 0.5) * 0.04, cubierto), noche);
        // Pocas estrellas, pequeñas y sueltas: una celda de la esfera de cada tantas tiene un punto.
        vec3 celda = floor(d * 110.0), dentro = fract(d * 110.0) - 0.5;
        float suerte = fract(sin(dot(celda, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float estrella = step(0.996, suerte) * smoothstep(0.34, 0.08, length(dentro));
        color += estrella * (0.25 + 0.45 * fract(suerte * 913.7)) * noche * (1.0 - nube) * (1.0 - cubierto) * smoothstep(0.05, 0.3, d.y);
        color += relampago * (0.35 + 0.5 * bulto) * vec3(0.8, 0.83, 0.95);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), material);
  cielo.renderOrder = -1;
  cielo.frustumCulled = false;
  cielo.raycast = () => {}; // que un toque nunca "camine" hasta el cielo
  return cielo;
}
