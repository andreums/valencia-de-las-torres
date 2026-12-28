/** Acabado de superficies, todo generado por código: ruido, relieve (mapa de normales), rugosidad y oclusión ambiental.
 *  El detalle se proyecta en coordenadas del mundo, así no depende de las UV de cada modelo. La oclusión es una
 *  aproximación barata (base de las paredes y suelo junto a las casas), no un cálculo de luz. */
import * as THREE from "three";
import { clima } from "./tiempo";

type P = [number, number];
type Volumen = { niveles: P[][][][] };
type Limites = { x0: number; z0: number; ancho: number; fondo: number };

/** Textura repetible de 256 px: RG = normal, B = rugosidad, A = variación de tono. */
function ruido() {
  const N = 256;
  let semilla = 6139;
  const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
  const alto = new Float32Array(N * N), suave = (t: number) => t * t * (3 - 2 * t);
  for (let celdas = 4, peso = 0.5; celdas <= 128; celdas *= 2, peso *= 0.62) {
    const red = Array.from({ length: celdas * celdas }, azar);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x * celdas) / N, v = (y * celdas) / N, i = Math.floor(u), j = Math.floor(v), a = suave(u - i), b = suave(v - j);
        const en = (p: number, q: number) => red[(q % celdas) * celdas + (p % celdas)];
        alto[y * N + x] += peso * ((en(i, j) * (1 - a) + en(i + 1, j) * a) * (1 - b) + (en(i, j + 1) * (1 - a) + en(i + 1, j + 1) * a) * b);
      }
  }
  let min = Infinity, max = -Infinity;
  for (const h of alto) { min = Math.min(min, h); max = Math.max(max, h); }
  const datos = new Uint8Array(N * N * 4), h = (x: number, y: number) => (alto[((y + N) % N) * N + ((x + N) % N)] - min) / (max - min);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const nx = (h(x - 1, y) - h(x + 1, y)) * 5, ny = (h(x, y - 1) - h(x, y + 1)) * 5, l = Math.hypot(nx, ny, 1), k = (y * N + x) * 4;
      datos[k] = (nx / l) * 127 + 128;
      datos[k + 1] = (ny / l) * 127 + 128;
      datos[k + 2] = 255 * Math.min(1, Math.max(0, 0.5 + (h((x * 3) % N, (y * 3) % N) - 0.5) * 1.4));
      datos[k + 3] = 255 * h(x, y);
    }
  const t = new THREE.DataTexture(datos, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Cota del terreno y manchas de las plantas (difuminadas), para la oclusión. */
function mapas(lim: Limites, suelo: (x: number, z: number) => number, volumenes: Volumen[]) {
  const W = Math.ceil(lim.ancho / 2.5), H = Math.ceil(lim.fondo / 2.5), cotas = new Uint16Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) cotas[j * W + i] = THREE.DataUtils.toHalfFloat(suelo(lim.x0 + ((i + 0.5) / W) * lim.ancho, lim.z0 + ((j + 0.5) / H) * lim.fondo));
  const terreno = new THREE.DataTexture(cotas, W, H, THREE.RedFormat, THREE.HalfFloatType);
  terreno.magFilter = terreno.minFilter = THREE.LinearFilter;
  terreno.needsUpdate = true;

  const c = document.createElement("canvas"), escala = Math.min(2, 2048 / Math.max(lim.ancho, lim.fondo));
  c.width = Math.ceil(lim.ancho * escala); c.height = Math.ceil(lim.fondo * escala);
  const g = c.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
  g.filter = `blur(${Math.max(1, 1.1 * escala)}px)`;
  g.fillStyle = "#fff";
  g.beginPath();
  for (const v of volumenes)
    for (const [anillo] of v.niveles[0]) {
      anillo.forEach(([x, z], i) => g[i ? "lineTo" : "moveTo"]((x - lim.x0) * escala, (z - lim.z0) * escala));
      g.closePath();
    }
  g.fill();
  const plantas = new THREE.CanvasTexture(c);
  plantas.flipY = false;
  return { terreno, plantas };
}

export function aplicarDetalle(
  mundo: THREE.Scene, lim: Limites, suelo: (x: number, z: number) => number, volumenes: Volumen[],
) {
  const { terreno, plantas } = mapas(lim, suelo, volumenes), detalle = ruido();
  const vidrio = new Set(["25313b", "27323b", "27323c", "2c3338", "3a4750", "222a30", "2b3138", "efe6c8"]);
  const hierro = new Set(["1d1f21", "23262a", "2b2d30", "202224", "15171a", "22252a"]);
  const vistos = new Set<THREE.Material>();
  mundo.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of [o.material].flat() as THREE.Material[]) {
      if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent || vistos.has(m)) continue;
      vistos.add(m);
      const hex = m.color.getHexString(), coche = o.userData.hito === "vida";
      // [metros por repetición, relieve, variación de tono, rugosidad]
      const pbr = m.userData.acabado as string | undefined; // ya trae su color, relieve y rugosidad (materiales.ts)
      const [escala, relieve, tono, rugosidad] = pbr ? [2.4, 0, pbr === "vidrio" || pbr === "metal" ? 0 : 0.05, m.roughness] : vidrio.has(hex) ? [2, 0, 0.02, 0.18] : hierro.has(hex) ? [0.4, 0.15, 0.08, 0.45]
        : coche ? [0.5, 0, 0.03, 0.35] : [1.7, 0.55, 0.2, 0.9];
      m.roughness = rugosidad;
      m.metalness = 0;
      const antes = m.onBeforeCompile, clave = m.customProgramCacheKey();
      m.onBeforeCompile = (s, r) => {
        antes.call(m, s, r);
        Object.assign(s.uniforms, {
          uMojado: clima.mojado, uDetalle: { value: detalle }, uTerreno: { value: terreno }, uPlantas: { value: plantas },
          uLim: { value: new THREE.Vector4(lim.x0, lim.z0, lim.ancho, lim.fondo) }, uAcabado: { value: new THREE.Vector3(escala, relieve, tono) },
        });
        s.vertexShader = s.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vMundo, vCerca;")
          .replace("#include <project_vertex>", `#include <project_vertex>
            vec4 pm = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              pm = instanceMatrix * pm;
            #endif
            vMundo = (modelMatrix * pm).xyz;
            vCerca = vMundo - cameraPosition; // números pequeños: las derivadas no pierden precisión`);
        s.fragmentShader = s.fragmentShader
          .replace("#include <common>", `#include <common>
            varying vec3 vMundo, vCerca;
            uniform sampler2D uDetalle, uTerreno, uPlantas;
            uniform vec4 uLim;
            uniform float uMojado;
            uniform vec3 uAcabado;`)
          .replace("#include <map_fragment>", `#include <map_fragment>
            vec3 cara = normalize(cross(dFdx(vCerca), dFdy(vCerca))), ac = abs(cara);
            bool plana = ac.y > max(ac.x, ac.z), lado = ac.x > ac.z;
            vec3 ejeU = plana ? vec3(1, 0, 0) : (lado ? vec3(0, 0, 1) : vec3(1, 0, 0));
            vec3 ejeV = plana ? vec3(0, 0, 1) : vec3(0, 1, 0);
            vec2 uvd = vec2(dot(vMundo, ejeU), dot(vMundo, ejeV)) / uAcabado.x;
            vec4 det = texture2D(uDetalle, uvd);
            float mancha = texture2D(uDetalle, uvd * 0.137 + 0.31).a;
            diffuseColor.rgb *= 1.0 + uAcabado.z * ((det.a - 0.5) * 0.6 + (mancha - 0.5));
            vec2 uvm = (vMundo.xz - uLim.xy) / uLim.zw;
            float sobre = vMundo.y - texture2D(uTerreno, uvm).r;
            float oclusion = plana
              ? 1.0 - 0.42 * texture2D(uPlantas, uvm).r * (1.0 - smoothstep(0.5, 1.2, sobre))
              : mix(0.58, 1.0, smoothstep(0.0, 1.5, sobre));
            diffuseColor.rgb *= oclusion * (1.0 - uMojado * (plana ? 0.3 : 0.1));`)
          .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
            roughnessFactor = clamp((roughnessFactor + (det.b - 0.5) * 0.35) * (1.0 - (plana ? 0.55 : 0.2) * uMojado), 0.05, 1.0);`)
          .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
            vec2 nd = det.rg * 2.0 - 1.0;
            normal = normalize(normal + (viewMatrix * vec4(ejeU * nd.x + ejeV * nd.y, 0.0)).xyz * uAcabado.y);`);
      };
      m.customProgramCacheKey = () => `${clave}|detalle`;
      m.needsUpdate = true;
    }
  });
  return vistos.size;
}
