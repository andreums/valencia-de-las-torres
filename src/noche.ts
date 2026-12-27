/** Día y noche. La hora es orientativa, con horario de invierno aproximado (amanece hacia las 8:30 y anochece hacia
 *  las 18:30). Las ventanas encendidas y la luz de los faroles son ambientación, no datos. */
import * as THREE from "three";

const SALE = 8.5, PONE = 18.5;
const FAROL = new Set(["efe6c8"]), VENTANA_ENCENDIDA = "27323c";

export function crearNoche(
  mundo: THREE.Scene, cielo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>,
  ambiente: THREE.HemisphereLight, sol: THREE.DirectionalLight, suelo: (x: number, z: number) => number,
  ahorrar = false,
) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,214,140,1)"); grad.addColorStop(0.35, "rgba(255,190,100,0.35)"); grad.addColorStop(1, "rgba(255,180,90,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const brillo = new THREE.CanvasTexture(c);
  const mezcla = { map: brillo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const halo = new THREE.SpriteMaterial(mezcla), charco = new THREE.MeshBasicMaterial(mezcla);

  const luces = new THREE.Group();
  const focos = ([[-3410, 4352, 6], [-3572, 4422, 4.5], [-3471, 4250, 4]] as const).map(([x, z, h]) => {
    const l = new THREE.PointLight("#ffc477", 0, 45, 1.2);
    l.position.set(x, suelo(x, z) + h, z);
    mundo.add(l);
    return l;
  });
  let materiales: THREE.MeshStandardMaterial[] | null = null;
  // Luz volumétrica: un cono aditivo bajo cada farol, instanciado en la GPU. Más denso arriba y de frente.
  const haz = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { fuerza: { value: 0 } },
    vertexShader: `varying float vAlto; varying vec3 vNormal2, vVista;
      void main() {
        vAlto = position.y + 1.0;
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vNormal2 = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vVista = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform float fuerza; varying float vAlto; varying vec3 vNormal2, vVista;
      void main() {
        float frente = pow(abs(dot(normalize(vNormal2), normalize(vVista))), 2.0);
        float cerca = smoothstep(0.6, 4.0, length(vVista));
        gl_FragColor = vec4(1.0, 0.82, 0.52, fuerza * frente * cerca * vAlto * vAlto);
      }`,
  });
  let haces: THREE.InstancedMesh | null = null;

  /** La primera vez recorre la escena ya montada: materiales que cambian y sitio de cada farol. */
  const preparar = () => {
    const vistos = new Set<THREE.MeshStandardMaterial>(), faroles: { centro: THREE.Vector3; n: number }[] = [];
    mundo.updateMatrixWorld(true);
    mundo.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
      const hex = o.material.color.getHexString();
      if (o.material.emissiveMap || FAROL.has(hex) || hex === VENTANA_ENCENDIDA) vistos.add(o.material);
      if (FAROL.has(hex)) { // vértice a vértice: algunos cristales llegan fundidos en una sola malla
        const q = o.geometry.getAttribute("position"), v = new THREE.Vector3();
        for (let k = 0; k < q.count; k++) {
          v.fromBufferAttribute(q, k).applyMatrix4(o.matrixWorld);
          const g = faroles.find((f) => f.centro.distanceTo(v) < 0.45);
          if (g) { g.centro.lerp(v, 1 / ++g.n); } else faroles.push({ centro: v.clone(), n: 1 });
        }
      }
    });
    for (const { centro: p } of faroles) {
      const s = new THREE.Sprite(halo);
      s.position.copy(p);
      s.scale.setScalar(1.15);
      const d = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), charco);
      d.position.set(p.x, suelo(p.x, p.z) + 0.36, p.z);
      for (const o of [s, d]) { o.raycast = () => {}; luces.add(o); }
    }
    if (!ahorrar) { // en las Quest no: los conos transparentes cuestan demasiados píxeles
      haces = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0), haz, faroles.length);
      const t = new THREE.Matrix4();
      faroles.forEach(({ centro: p }, k) => {
        const alto = THREE.MathUtils.clamp(p.y - suelo(p.x, p.z), 1.5, 8);
        haces!.setMatrixAt(k, t.compose(p, new THREE.Quaternion(), new THREE.Vector3(alto * 0.5, alto, alto * 0.5)));
      });
      haces.frustumCulled = false;
      haces.raycast = () => {};
      luces.add(haces);
    }
    mundo.add(luces);
    materiales = [...vistos];
  };

  const poner = (hora: number) => {
    if (!materiales) preparar();
    const deDia = hora >= SALE && hora <= PONE;
    const altura = deDia ? Math.sin((Math.PI * (hora - SALE)) / (PONE - SALE)) : -Math.sin((Math.PI * ((hora - PONE + 24) % 24)) / (24 - PONE + SALE));
    const n = 1 - THREE.MathUtils.smoothstep(altura, -0.22, 0.22), ocaso = Math.exp(-((altura / 0.28) ** 2));
    cielo.material.uniforms.noche.value = n;
    cielo.material.uniforms.ocaso.value = ocaso;
    ambiente.intensity = THREE.MathUtils.lerp(1.7, 0.42, n);
    ambiente.color.set("#ffffff").lerp(new THREE.Color("#7d92c8"), n);
    sol.intensity = THREE.MathUtils.lerp(1.6, 0.18, n);
    sol.color.set("#fff8ec").lerp(new THREE.Color("#ff9a4d"), ocaso * 0.8).lerp(new THREE.Color("#aebfe8"), n * n);
    const giro = (Math.PI * (THREE.MathUtils.clamp(hora, SALE, PONE) - SALE)) / (PONE - SALE);
    sol.position.set(Math.cos(giro) * 600, Math.max(0.12, Math.abs(altura)) * 600, 300);
    for (const m of materiales!) {
      const hex = m.color.getHexString();
      if (FAROL.has(hex)) { m.emissive.set("#ffd38a"); m.emissiveIntensity = n * 0.9; }
      else if (hex === VENTANA_ENCENDIDA) { m.emissive.set("#ffb65c"); m.emissiveIntensity = n * 0.85; }
      else m.emissiveIntensity = 1 - 0.9 * n;
    }
    halo.opacity = 0.6 * n;
    charco.opacity = 0.42 * n;
    haz.uniforms.fuerza.value = 0.2 * n;
    luces.visible = n > 0.02;
    // Siempre visibles (cambiar el número de luces recompila los shaders), salvo en Quest, donde de día pesan.
    for (const l of focos) { l.intensity = 34 * n; l.visible = !ahorrar || n > 0.01; }
  };
  return { poner };
}
