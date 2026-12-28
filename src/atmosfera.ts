/** Cielo por dispersión atmosférica (Rayleigh + Mie, una sola dispersión en forma cerrada, sin recorrer el rayo) y
 *  calima de distancia. APROXIMACIÓN visual, no un modelo meteorológico. La fórmula está dos veces: aquí en
 *  TypeScript (color de la calima y pruebas) y en GLSL (cielo); si se toca una, hay que tocar la otra. */
export type V = [number, number, number];
const RAYLEIGH: V = [0.022, 0.11, 0.31], MIE = 0.015, SOL = 3.2;
/** Relleno por dispersión múltiple: sin él, el cénit del ocaso se queda negro. */
const RELLENO: V = [0.0002, 0.018, 0.14];
/** Espesor de la calima: con 0,00028, un 8 % a 1 km y un 30 % a 2 km. */
export const DENSIDAD = 0.00028;

/** Masas de aire que atraviesa un rayo (Kasten y Young); `y` es el seno de la elevación. */
export function masaAire(y: number) {
  const c = Math.max(0, y), cenit = (Math.acos(Math.min(1, c)) * 180) / Math.PI;
  return 1 / (c + 0.50572 * (96.07995 - cenit) ** -1.6364);
}
const suave = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Color de pantalla (sRGB, 0..1) del cielo despejado y sin sol dibujado, mirando hacia `d` con el sol en `s`. */
export function colorCielo(d: V, s: V): V {
  const mu = d[0] * s[0] + d[1] * s[1] + d[2] * s[2];
  const fr = 0.75 * (1 + mu * mu), fm = (0.25 * (1 - 0.76 ** 2)) / (1 + 0.76 ** 2 - 1.52 * mu) ** 1.5;
  const dia = suave(-0.12, 0.2, s[1]);
  return RAYLEIGH.map((r, i) => {
    const tau = r + MIE, paso = Math.exp(-tau * masaAire(s[1]) * 2);
    const luz = ((paso * (r * fr + MIE * fm)) / tau) * (1 - Math.exp(-tau * masaAire(d[1]))) * suave(-0.1, 0.03, s[1]);
    return (1 - Math.exp(-(luz + RELLENO[i] * dia) * SOL)) ** (1 / 2.2);
  }) as V;
}

/** Color de la calima: el horizonte, promediado en redondo, oscurecido de noche como el cielo. */
export function colorNiebla(s: V, noche: number): V {
  const suma = [0, 0, 0];
  for (let k = 0; k < 8; k++) colorCielo([Math.cos((k * Math.PI) / 4) * 0.999, 0.04, Math.sin((k * Math.PI) / 4) * 0.999], s).forEach((v, i) => (suma[i] += v / 8));
  return suma.map((v, i) => v * (1 - noche) + [0.07, 0.1, 0.19][i] * noche) as V;
}

const v3 = (v: V) => `vec3(${v.join(", ")})`;
export const GLSL_CIELO = `
  float masaAire(float y) {
    float c = clamp(y, 0.0, 1.0);
    return 1.0 / (c + 0.50572 * pow(96.07995 - degrees(acos(c)), -1.6364));
  }
  vec3 luzSol(vec3 s) { return exp(-(${v3(RAYLEIGH)} + ${MIE}) * masaAire(s.y) * 2.0); }
  vec3 colorCielo(vec3 d, vec3 s) {
    float mu = dot(d, s), fr = 0.75 * (1.0 + mu * mu), fm = 0.1056 / pow(1.5776 - 1.52 * mu, 1.5);
    vec3 r = ${v3(RAYLEIGH)}, tau = r + ${MIE};
    vec3 luz = luzSol(s) * (r * fr + ${MIE} * fm) / tau * (1.0 - exp(-tau * masaAire(d.y))) * smoothstep(-0.1, 0.03, s.y);
    return pow(1.0 - exp(-(luz + ${v3(RELLENO)} * smoothstep(-0.12, 0.2, s.y)) * ${SOL}), vec3(1.0 / 2.2));
  }`;

/** Sustituye el fundido de niebla de three por uno que apaga antes el azul. Llamar antes de compilar nada. */
export const NIEBLA_POR_CANAL = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    vec3 fogFactor = 1.0 - exp(-pow(vFogDepth * fogDensity * vec3(0.85, 1.0, 1.2), vec3(2.0)));
  #else
    vec3 fogFactor = vec3(smoothstep(fogNear, fogFar, vFogDepth));
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;
