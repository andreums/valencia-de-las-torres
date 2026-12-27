/** Aves, viento y nubes: AMBIENTACIÓN inventada (ajustes/06139-ambiente.json). No es fauna censada ni el tiempo real. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { azarDe, crearBandadas, crearCiguena, crearTecho, perchasDeTejado, type Caja, type ConfigAmbiente, type P2, type P3 } from "./aves.ts";

export const TESELA = 1200; // metros que abarca la textura de nubes
const ALTURA_NUBES = 300;

/** Ruido que casa por los cuatro lados, ecualizado: el umbral equivale a la fracción de cielo cubierta. */
export function texturaNubes(lado = 256) {
  const azar = azarDe(11), v = new Float32Array(lado * lado);
  for (let octava = 0, n = 4, a = 1; octava < 5; octava++, n *= 2, a *= 0.55) {
    const g = Float32Array.from({ length: n * n }, azar);
    for (let j = 0; j < lado; j++) for (let i = 0; i < lado; i++) {
      const x = (i / lado) * n, y = (j / lado) * n, x0 = Math.floor(x), y0 = Math.floor(y);
      const fx = (x - x0) ** 2 * (3 - 2 * (x - x0)), fy = (y - y0) ** 2 * (3 - 2 * (y - y0));
      const en = (p: number, q: number) => g[(q % n) * n + (p % n)];
      v[j * lado + i] += a * ((en(x0, y0) * (1 - fx) + en(x0 + 1, y0) * fx) * (1 - fy) + (en(x0, y0 + 1) * (1 - fx) + en(x0 + 1, y0 + 1) * fx) * fy);
    }
  }
  const orden = Array.from(v.keys()).sort((a, b) => v[a] - v[b]), datos = new Uint8Array(lado * lado);
  orden.forEach((k, puesto) => (datos[k] = Math.round((puesto / (orden.length - 1)) * 255)));
  const t = new THREE.DataTexture(datos, lado, lado, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Uniforms compartidos por el cielo y las sombras: así las dos nubes avanzan a la vez. */
export function uniformsNubes(c: ConfigAmbiente["nubes"]) {
  return { nubes: { value: texturaNubes() }, desplaz: { value: new THREE.Vector2() }, umbral: { value: 1 - c.cobertura }, sombra: { value: 0 } };
}

type Encadenable = THREE.Material & { onBeforeCompile: THREE.Material["onBeforeCompile"] };
function encadenar(m: Encadenable, clave: string, cambio: (s: THREE.WebGLProgramParametersWithUniforms) => void) {
  const antes = m.onBeforeCompile, previa = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { antes.call(m, s, r); cambio(s); };
  m.customProgramCacheKey = () => `${clave}|${previa}`;
  m.needsUpdate = true;
}

const hacia = (grados: number) => new THREE.Vector2(Math.sin((grados * Math.PI) / 180), -Math.cos((grados * Math.PI) / 180));

export function crearAmbiente(opciones: {
  config: ConfigAmbiente; mundo: THREE.Scene; suelo: (x: number, z: number) => number; cajas: Caja[];
  nubes: ReturnType<typeof uniformsNubes>; arboles: { todos: { x: number; z: number; altura: number; copa: number }[]; visibles: { x: number; z: number; altura: number }[]; materialCopa: THREE.Material };
  /** ¿Se puede poner hierba aquí? (ni calle, ni casa, ni cauce). */
  campo: (x: number, z: number) => boolean; matas: THREE.InstancedMesh[]; altas?: (THREE.Material | undefined)[];
  cantar: (volumen: number, lado: number) => void;
}) {
  const { config, mundo, suelo, arboles, nubes } = opciones;
  const grupo = new THREE.Group(), azar = azarDe(2025);
  const dir = hacia(config.viento.hacia);
  const viento = { vientoT: { value: 0 }, vientoDir: { value: dir }, fuerza: { value: config.viento.intensidad } };

  // --- Viento: se desplaza cada ejemplar ya colocado (todos hacia el mismo lado), más cuanto más arriba. ---
  const mecer = (m: THREE.Material, peso: string, amplitud: number) => encadenar(m, `viento${amplitud}`, (s) => {
    Object.assign(s.uniforms, viento);
    s.vertexShader = "uniform float vientoT, fuerza;\nuniform vec2 vientoDir;\n" + s.vertexShader.replace("#include <project_vertex>", `
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        float tam = length(instanceMatrix[1].xyz);
        float fase = dot(instanceMatrix[3].xz, vientoDir) * 0.22 + dot(instanceMatrix[3].xz, vec2(0.13, 0.07));
        float paso = vientoT * (1.2 + 2.6 / sqrt(tam + 0.6)) - fase;
        float empuje = fuerza * ${peso} * ${amplitud.toFixed(3)} * sqrt(tam);
        mvPosition.xz += vientoDir * empuje * (0.55 + 0.45 * sin(paso));
        mvPosition.xz += vec2(-vientoDir.y, vientoDir.x) * empuje * 0.25 * sin(paso * 2.3 + transformed.x * 9.0 + transformed.z * 7.0);
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  });
  mecer(arboles.materialCopa, "clamp(transformed.y + 0.5, 0.0, 1.0)", 0.24);
  for (const m of opciones.matas) mecer(m.material as THREE.Material, "clamp((transformed.y + 0.22) * 2.2, 0.0, 1.0)", 0.2);

  for (const m of opciones.altas ?? []) if (m) mecer(m, "clamp(transformed.y * transformed.y, 0.0, 1.0)", 0.3); // trigo y cañas

  // Matojos al pie de los árboles del pueblo: una sola malla instanciada.
  const hoja = (giro: number, incl: number, alto: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.025, 0, 0, 0.025, 0, 0, incl, alto, 0], 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    return g.rotateY(giro);
  };
  const matojo = mergeGeometries(Array.from({ length: 9 }, (_, i) => hoja(i * 0.7, 0.05 + (i % 3) * 0.06, 0.65 + (i % 4) * 0.12)))!;
  const sitios: P3[] = [];
  for (const a of arboles.todos) {
    if (Math.hypot(a.x + 3500, a.z - 4380) > 500 || sitios.length > 2400) continue;
    for (let i = 0; i < 6; i++) {
      const g = azar() * 6.28, r = 0.4 + azar() * (a.copa / 2 + 1.2), x = a.x + Math.cos(g) * r, z = a.z + Math.sin(g) * r;
      if (opciones.campo(x, z)) sitios.push([x, suelo(x, z), z]);
    }
  }
  const matHierba = new THREE.MeshStandardMaterial({ color: "#8d9c55", side: THREE.DoubleSide });
  const hierba = new THREE.InstancedMesh(matojo, matHierba, Math.max(1, sitios.length)), o = new THREE.Object3D();
  sitios.forEach(([x, y, z], i) => {
    o.position.set(x, y, z); o.rotation.set(0, azar() * 6.28, 0); o.scale.setScalar(0.25 + azar() * 0.25);
    o.updateMatrix(); hierba.setMatrixAt(i, o.matrix);
  });
  hierba.count = sitios.length;
  hierba.raycast = () => {};
  mecer(matHierba, "clamp(transformed.y, 0.0, 1.0)", 0.45);
  grupo.add(hierba);

  // --- Sombras de nubes sobre todo lo que tenga material estándar. ---
  const sombreados = new WeakSet<THREE.Material>();
  const sombrear = () => mundo.traverse((n) => {
    if (!(n instanceof THREE.Mesh)) return;
    for (const m of [n.material].flat()) {
      if (!(m instanceof THREE.MeshStandardMaterial) || sombreados.has(m) || m.userData.sinNube) continue;
      sombreados.add(m);
      encadenar(m, "nube", (s) => {
        Object.assign(s.uniforms, nubes);
        s.vertexShader = "varying vec2 vNube;\n" + s.vertexShader.replace("#include <fog_vertex>", `#include <fog_vertex>
          vec4 pn = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            pn = instanceMatrix * pn;
          #endif
          vNube = (modelMatrix * pn).xz;`);
        s.fragmentShader = "uniform sampler2D nubes;\nuniform vec2 desplaz;\nuniform float umbral, sombra;\nvarying vec2 vNube;\n" +
          s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>
          gl_FragColor.rgb *= 1.0 - sombra * smoothstep(umbral - 0.1, umbral + 0.18, texture2D(nubes, (vNube - desplaz) / ${TESELA}.0).r);`);
      });
    }
  });

  // --- Pájaros: cuerpo y dos alas, tres mallas instanciadas. ---
  const sinNube = (color: string) => { const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, flatShading: true }); m.userData.sinNube = true; return m; };
  const cuerpoG = mergeGeometries([
    new THREE.SphereGeometry(0.055, 6, 5).scale(1.7, 1, 1),
    new THREE.SphereGeometry(0.036, 6, 4).translate(0.1, 0.035, 0),
    new THREE.ConeGeometry(0.035, 0.12, 4).rotateZ(Math.PI / 2).scale(1, 0.3, 1).translate(-0.14, 0.01, 0),
  ].map((g) => g.toNonIndexed()))!;
  const alaG = (lado: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([0.055, 0, 0, -0.06, 0, 0, -0.04, 0, 0.2 * lado], 3));
    g.computeVertexNormals();
    return g;
  };
  const techo = crearTecho(opciones.cajas, config.altos, suelo), aleros = perchasDeTejado(opciones.cajas, techo);
  let nVisibles = -1, perchas: P3[] = [];
  const copasDe = new WeakSet<P3>();
  const huertas = config.aves.huertas.flatMap(([x, z, r]) => Array.from({ length: 12 }, (): P3 => {
    const px = x + (azar() - 0.5) * r * 2, pz = z + (azar() - 0.5) * r * 2;
    return [px, suelo(px, pz) + 0.05, pz];
  }));
  const actuales = () => {
    if (arboles.visibles.length !== nVisibles) { // si se ocultan los árboles, nadie se queda posado en el aire
      nVisibles = arboles.visibles.length;
      perchas = [...aleros, ...huertas, ...arboles.visibles.map((a): P3 => {
        const p: P3 = [a.x, suelo(a.x, a.z) + a.altura * 0.96, a.z];
        copasDe.add(p);
        return p;
      })];
    }
    return perchas;
  };
  const total = Math.max(0, Math.round(config.aves.pajaros));
  let bandadas: ReturnType<typeof crearBandadas> | null = null;
  const matAve = sinNube("#4a3b2e"), n = Math.max(1, total);
  const cuerpos = new THREE.InstancedMesh(cuerpoG, matAve, n), alas = [1, -1].map((l) => new THREE.InstancedMesh(alaG(l), matAve, n));
  for (const m of [cuerpos, ...alas]) { m.frustumCulled = false; m.raycast = () => {}; grupo.add(m); }

  // --- Cigüeña blanca: cuello estirado, patas atrás y plumas de vuelo negras. ---
  const blanco = sinNube("#f4f2ea"), negro = sinNube("#16161a"), rojo = sinNube("#d4452c");
  blanco.emissive.set("#3a3a38");
  const pieza = (g: THREE.BufferGeometry, m: THREE.Material, en: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const p = new THREE.Mesh(g, m);
    p.position.set(x, y, z); p.raycast = () => {}; en.add(p);
    return p;
  };
  const plano = (pts: number[][]) => {
    const g = new THREE.BufferGeometry(), v: number[] = [];
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) v.push(p[0], 0, p[1]);
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  };
  const cig = new THREE.Group(), balanceo = new THREE.Group();
  cig.add(balanceo);
  pieza(new THREE.SphereGeometry(0.17, 8, 6).scale(2, 0.9, 1), blanco, balanceo);
  pieza(new THREE.CylinderGeometry(0.035, 0.065, 0.5, 6).rotateZ(-Math.PI / 2 + 0.12), blanco, balanceo, 0.52, 0.045);
  pieza(new THREE.SphereGeometry(0.065, 7, 5), blanco, balanceo, 0.79, 0.08);
  pieza(new THREE.ConeGeometry(0.03, 0.3, 5).rotateZ(-Math.PI / 2 - 0.08), rojo, balanceo, 0.99, 0.065);
  pieza(plano([[-0.3, -0.09], [-0.58, -0.14], [-0.58, 0.14], [-0.3, 0.09]]), blanco, balanceo);
  const patas = new THREE.Group();
  balanceo.add(patas);
  for (const z of [-0.05, 0.05]) pieza(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 4).rotateZ(Math.PI / 2).translate(-0.31, 0, 0), rojo, patas, -0.22, -0.07, z);
  const alasCig = [1, -1].map((lado) => {
    const ala = new THREE.Group(), L = (pts: number[][]) => plano(pts.map(([x, z]) => [x, z * lado]));
    pieza(L([[0.2, 0.08], [0.18, 0.62], [-0.06, 0.62], [-0.08, 0.08]]), blanco, ala);
    pieza(L([[-0.08, 0.08], [-0.06, 0.62], [-0.27, 0.66], [-0.24, 0.08]]), negro, ala);
    pieza(L([[0.18, 0.62], [0.14, 0.9], [-0.27, 0.86], [-0.27, 0.66]]), negro, ala);
    for (let k = 0; k < 4; k++) pieza(L([[0.14 - k * 0.1, 0.86], [0.1 - k * 0.11, 1.12 - k * 0.02], [0.06 - k * 0.1, 0.87]]), negro, ala);
    balanceo.add(ala);
    return ala;
  });
  grupo.add(cig);
  const ciguena = crearCiguena(config.aves.ciguena, techo, suelo);

  let t = 0, rafaga = 0, enRafaga = 0, proxima = 5, canto = 2, repaso = 0, fase = 0;
  const q = new THREE.Quaternion(), qa = new THREE.Quaternion(), m = new THREE.Matrix4(), base = new THREE.Matrix4(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

  return {
    grupo, techo, ciguena, viento, get bandadas() { return bandadas; },
    /** `foco`: el punto del suelo que mira la cámara. `noche`: 0 a 1. */
    actualizar(dt: number, camara: THREE.Camera, foco: P2, noche: number) {
      const deDia = noche < 0.5;
      t += dt;
      repaso -= dt || 0.016;
      if (repaso <= 0) { repaso = 4; sombrear(); }
      // Ráfagas breves sobre la intensidad base.
      proxima -= dt;
      if (proxima <= 0) { enRafaga = 1.5 + azar() * 2; rafaga = config.viento.rafagas * (0.5 + azar() * 0.5); proxima = 7 + azar() * 14; }
      enRafaga = Math.max(0, enRafaga - dt);
      const pico = enRafaga > 0 ? rafaga * Math.min(1, enRafaga, 1.2) : 0;
      viento.fuerza.value = config.viento.intensidad * (1 + pico * 1.5);
      viento.vientoT.value = t;
      nubes.desplaz.value.set(dir.x, dir.y).multiplyScalar(config.nubes.velocidad * t);
      nubes.sombra.value = config.nubes.sombras * (1 - noche);

      bandadas ??= crearBandadas({ perchas: actuales, techo, suelo, total, frecuencia: config.aves.frecuencia, foco, enArbol: (p) => copasDe.has(p) });
      // ?t=: se adelanta a pasos, como si hubiera corrido ese tiempo.
      for (let resto = dt; resto > 0; resto -= 0.1) bandadas.avanzar(Math.min(0.1, resto), foco, deDia);
      for (let resto = dt; resto > 0; resto -= 0.1) ciguena.avanzar(Math.min(0.1, resto), deDia);

      fase += dt;
      bandadas.pajaros.forEach((p, i) => {
        v.set(...p.pos);
        // Tamaño algo menor que la malla de cerca; solo se agrandan un poco de lejos (más desde el aire).
        const d = v.distanceTo(camara.position), aerea = camara.position.y - suelo(camara.position.x, camara.position.z) > 100;
        const e = aerea ? Math.min(5, Math.max(1, d / 110)) : Math.min(1.3, Math.max(0.65, d / 60));
        q.setFromAxisAngle(Y, -p.rumbo);
        base.compose(v.setY(v.y + 0.05 * e), q, s.setScalar(e));
        cuerpos.setMatrixAt(i, base);
        const bate = p.vuelo ? Math.sin(fase * 34 + i * 2.1) * 1.0 : -1.45; // posado: plegadas
        alas.forEach((ala, k) => {
          qa.setFromAxisAngle(X, (k ? 1 : -1) * bate);
          m.compose(v.set(0, 0.02, 0), qa, s.set(1, 1, p.vuelo ? 1 : 0.55)).premultiply(base);
          ala.setMatrixAt(i, m);
        });
      });
      for (const malla of [cuerpos, ...alas]) { malla.count = bandadas.pajaros.length; malla.instanceMatrix.needsUpdate = true; }

      const c = ciguena.estado;
      cig.visible = c.visible;
      cig.position.set(...c.pos);
      cig.rotation.y = -c.rumbo;
      balanceo.rotation.x = c.alabeo;
      cig.scale.setScalar(Math.min(2.2, Math.max(1, cig.position.distanceTo(camara.position) / 100)));
      patas.rotation.z = c.posada ? Math.PI / 2 : 0;
      cig.position.y += c.posada ? 0.68 : 0;
      alasCig.forEach((ala, k) => {
        ala.rotation.x = (k ? 1 : -1) * (c.posada ? 0 : c.aleteo ? Math.sin(c.aleteo) * 0.55 : 0.07);
        ala.scale.z = c.posada ? 0.15 : 1;
      });

      // Cantos con pausas, desde el pájaro que toque entre los cercanos.
      canto -= dt * Math.max(0.2, config.aves.frecuencia);
      if (canto <= 0 && dt > 0) {
        canto = 0.8 + azar() * azar() * 7;
        const cerca = deDia ? bandadas.pajaros.filter((p) => Math.hypot(p.pos[0] - camara.position.x, p.pos[2] - camara.position.z) < 45) : [];
        if (cerca.length) {
          const p = cerca[Math.floor(azar() * cerca.length)];
          v.set(...p.pos);
          const d = v.distanceTo(camara.position);
          v.applyMatrix4(camara.matrixWorldInverse);
          opciones.cantar(config.aves.canto / (1 + d / 9), Math.max(-1, Math.min(1, v.x / (d || 1))));
        }
      }
    },
  };
}
