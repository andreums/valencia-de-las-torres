/** Luz volumétrica del sol («rayos crepusculares»): se dibuja a baja resolución qué tapa el cielo (en negro sobre
 *  blanco) y se arrastra esa luz desde el sol por la pantalla. Aproximación en el plano de la imagen: solo aparece con
 *  el sol a la vista y sin cielo cubierto. No se usa en VR ni en el perfil Quest (dobla el trabajo del fotograma). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Volumen = { niveles: number[][][][][]; alturas: number[] };
/** Maqueta mínima de lo que tapa el sol: el suelo, las casas como bloques y las copas. Tres o cuatro llamadas de
 *  dibujo en vez de las miles de la escena. */
export function crearSiluetas(o: {
  suelos: THREE.BufferGeometry[]; volumenes: Volumen[]; apoyos: { base: number; suelo: number }[];
  arboles: { x: number; z: number; altura: number; copa: number }[]; suelo: (x: number, z: number) => number;
}) {
  const escena = new THREE.Scene();
  const negro = new THREE.MeshBasicMaterial({ color: "#000000", side: THREE.DoubleSide });
  for (const g of o.suelos) escena.add(new THREE.Mesh(g, negro));
  const bloques = o.volumenes.flatMap((v, n) => v.niveles.flatMap((nivel, k) => nivel.map(([anillo]) => {
    const { base, suelo } = o.apoyos[n];
    const forma = new THREE.Shape(anillo.map(([x, z]) => new THREE.Vector2(x, -z)));
    return new THREE.ExtrudeGeometry(forma, { depth: Math.max(0.5, suelo + v.alturas[k] - base), bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, base, 0);
  })));
  if (bloques.length) escena.add(new THREE.Mesh(mergeGeometries(bloques)!, negro));
  const copas = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), negro, o.arboles.length), obj = new THREE.Object3D();
  o.arboles.forEach((a, i) => {
    obj.position.set(a.x, o.suelo(a.x, a.z) + a.altura - a.copa * 0.45, a.z);
    obj.scale.setScalar(a.copa * 0.9);
    obj.updateMatrix();
    copas.setMatrixAt(i, obj.matrix);
  });
  escena.add(copas);
  return escena;
}

export function crearRayos(renderer: THREE.WebGLRenderer, siluetas: THREE.Scene) {
  const diana = new THREE.WebGLRenderTarget(4, 4);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { mascara: { value: diana.texture }, sol: { value: new THREE.Vector2() }, luz: { value: new THREE.Color() }, forma: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D mascara; uniform vec2 sol; uniform vec3 luz; uniform float forma;
      varying vec2 vUv;
      void main() {
        const int N = 48;
        vec2 paso = (sol - vUv) / float(N);
        // Un desfase por píxel cambia las bandas por un grano fino.
        vec2 uv = vUv + paso * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float suma = 0.0, peso = 1.0;
        for (int i = 0; i < N; i++, uv += paso) {
          float cerca = 1.0 - smoothstep(0.03, 0.11, length((uv - sol) * vec2(forma, 1.0))); // la fuente: poco más que el sol
          suma += texture2D(mascara, uv).r * cerca * peso;
          peso *= 0.985;
        }
        float alcance = 1.0 - smoothstep(0.05, 0.75, length((vUv - sol) * vec2(forma, 1.0)));
        gl_FragColor = vec4(luz * suma * alcance / 11.0, 1.0);
      }`,
  });
  const lienzo = new THREE.BufferGeometry();
  lienzo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const plano = new THREE.Scene(), ojo = new THREE.Camera(), malla = new THREE.Mesh(lienzo, material);
  malla.frustumCulled = false;
  plano.add(malla);
  const punto = new THREE.Vector3(), mira = new THREE.Vector3(), talla = new THREE.Vector2(), antes = new THREE.Color();

  /** Después de dibujar la escena. */
  const dibujar = (camara: THREE.PerspectiveCamera, haciaSol: THREE.Vector3, fuerza: number) => {
    camara.getWorldDirection(mira);
    if (fuerza < 0.01 || haciaSol.y < 0 || mira.dot(haciaSol) < 0.35) return false;
    punto.copy(haciaSol).multiplyScalar(1000).add(camara.position).project(camara);
    const fuera = Math.max(Math.abs(punto.x), Math.abs(punto.y));
    if (fuera > 1.6) return false;
    renderer.getDrawingBufferSize(talla);
    const w = Math.ceil(talla.x / 4), h = Math.ceil(talla.y / 4);
    if (diana.width !== w || diana.height !== h) diana.setSize(w, h);
    const color = renderer.getClearAlpha();
    renderer.getClearColor(antes);
    renderer.setClearColor("#ffffff", 1);
    renderer.setRenderTarget(diana);
    renderer.render(siluetas, camara);
    renderer.setRenderTarget(null);
    renderer.setClearColor(antes, color);

    material.uniforms.sol.value.set(punto.x * 0.5 + 0.5, punto.y * 0.5 + 0.5);
    material.uniforms.forma.value = camara.aspect;
    // Dorada con el sol bajo, casi blanca arriba; se apaga al salir el sol del encuadre.
    material.uniforms.luz.value.setRGB(1, 0.72, 0.42).lerp(new THREE.Color(1, 0.96, 0.88), Math.min(1, haciaSol.y * 1.6))
      .multiplyScalar(fuerza * (1 - THREE.MathUtils.smoothstep(fuera, 1, 1.6)));
    renderer.autoClear = false;
    renderer.render(plano, ojo);
    renderer.autoClear = true;
    return true;
  };
  return { dibujar };
}
