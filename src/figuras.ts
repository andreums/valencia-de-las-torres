/** Figuras y coches propios, dibujados por código. Ruedas y piernas articuladas. */
import * as THREE from "three";
import { MARCHA, TIPOS, pie, piernas, type Tipo } from "./movimiento.ts";

type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type P = [number, number];

export function fabrica(material: Material) {
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (color: string, extra?: THREE.MeshStandardMaterialParameters) =>
    mats.get(color + JSON.stringify(extra)) ?? mats.set(color + JSON.stringify(extra), material(color, extra)).get(color + JSON.stringify(extra))!;
  const geos = new Map<string, THREE.BufferGeometry>();
  const geo = (clave: string, hacer: () => THREE.BufferGeometry) => geos.get(clave) ?? geos.set(clave, hacer()).get(clave)!;
  const pieza = (padre: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    padre.add(o);
    return o;
  };
  const capsula = (r: number, l: number, baja = 0) => geo(`c${r}-${l}-${baja}`, () => new THREE.CapsuleGeometry(r, l, 3, 8).translate(0, -baja, 0));

  /** Persona que mira hacia +x. `posar(recorrido, andando, hablando, reloj)` mueve piernas y brazos. */
  function persona(ropa: string, semilla: number) {
    const elegir = <T>(a: T[], k: number) => a[(semilla * k + k) % a.length];
    const g = new THREE.Group(), cuerpo = new THREE.Group(), detalle = new THREE.Group(), simple = new THREE.Group();
    g.add(detalle, simple);
    detalle.add(cuerpo);
    detalle.position.y = 0.05; // la suela queda bajo el tobillo
    const pantalon = mat(elegir(["#2b3340", "#4a4a4d", "#6b5a45", "#1f2126"], 3)), piel = mat(elegir(["#e0b193", "#c98f6d", "#a8714f"], 5));
    const tela = mat(ropa), pelo = mat(elegir(["#2a1c14", "#5a4330", "#8d8a86", "#161412"], 7)), zapato = mat("#232020");
    const patas = [-0.11, 0.11].map((z) => {
      const cadera = new THREE.Group(), rodilla = new THREE.Group(), tobillo = new THREE.Group();
      cadera.position.set(0, MARCHA.cadera, z);
      pieza(cadera, capsula(0.078, MARCHA.muslo - 0.08, MARCHA.muslo / 2), pantalon);
      rodilla.position.y = -MARCHA.muslo;
      pieza(rodilla, capsula(0.062, MARCHA.pierna - 0.08, MARCHA.pierna / 2), pantalon);
      tobillo.position.y = -MARCHA.pierna;
      pieza(tobillo, geo("zapato", () => new THREE.BoxGeometry(0.24, 0.07, 0.11)), zapato, 0.06, -0.015, 0).name = "zapato";
      rodilla.add(tobillo); cadera.add(rodilla); detalle.add(cadera);
      return { cadera, rodilla, tobillo };
    });
    pieza(cuerpo, capsula(0.18, 0.36), tela, 0, 1.17, 0).scale.set(0.72, 1, 1.12);
    pieza(cuerpo, capsula(0.16, 0.04), pantalon, 0, 0.9, 0).scale.set(0.74, 0.8, 1.05);
    const brazos = [-0.255, 0.255].map((z) => {
      const hombro = new THREE.Group(), codo = new THREE.Group();
      hombro.position.set(0, 1.4, z);
      pieza(hombro, capsula(0.055, 0.22, 0.14), tela);
      codo.position.y = -0.29;
      pieza(codo, capsula(0.042, 0.2, 0.13), semilla % 2 ? tela : piel);
      pieza(codo, geo("mano", () => new THREE.SphereGeometry(0.045, 8, 6)), piel, 0, -0.29, 0);
      hombro.add(codo); cuerpo.add(hombro);
      return { hombro, codo };
    });
    pieza(cuerpo, geo("cuello", () => new THREE.CylinderGeometry(0.052, 0.058, 0.1, 8)), piel, 0, 1.51, 0);
    pieza(cuerpo, geo("cabeza", () => new THREE.SphereGeometry(0.115, 14, 12)), piel, 0, 1.64, 0).scale.set(0.95, 1.1, 0.9);
    pieza(cuerpo, geo("pelo", () => new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), pelo, -0.014, 1.66, 0).rotation.z = 0.3;
    pieza(simple, capsula(0.2, 1.3), tela, 0, 0.85, 0);
    simple.visible = false;
    g.scale.setScalar(0.95 + (semilla % 5) * 0.02);
    const posar = (recorrido: number, andando: boolean, hablando: boolean, reloj: number) => {
      const escala = g.scale.x, fase = recorrido / (MARCHA.ciclo * escala);
      const cadera = andando ? MARCHA.cadera + 0.006 * Math.cos(fase * Math.PI * 4) : MARCHA.cadera + 0.035;
      patas.forEach((p, k) => {
        const t = andando ? pie(fase + k / 2) : { x: 0, y: 0, apoyado: true };
        const a = piernas(t.x, t.y, cadera);
        p.cadera.position.y = cadera;
        p.cadera.rotation.z = a.muslo;
        p.rodilla.rotation.z = -a.rodilla;
        p.tobillo.rotation.z = a.rodilla - a.muslo; // la suela, horizontal
      });
      cuerpo.position.y = cadera - MARCHA.cadera;
      brazos.forEach((b, k) => {
        const vaiven = andando ? Math.cos((fase + k / 2) * Math.PI * 2) * -0.4 : 0;
        const gesto = hablando ? Math.max(0, Math.sin(reloj * 1.7 + semilla * 2 + k * 2.4)) : 0;
        b.hombro.rotation.z = vaiven + gesto * 0.5;
        b.codo.rotation.z = 0.15 + gesto * 1.3;
      });
    };
    posar(0, false, false, 0);
    /** Sentado en una silla de 45 cm: muslos al frente, espinillas abajo y manos sobre las piernas. */
    const sentar = () => {
      const cadera = 0.52;
      for (const p of patas) {
        p.cadera.position.y = cadera;
        p.cadera.rotation.z = Math.PI / 2;
        p.rodilla.rotation.z = -Math.PI / 2;
        p.tobillo.rotation.z = 0;
      }
      cuerpo.position.y = cadera - MARCHA.cadera;
      for (const b of brazos) { b.hombro.rotation.z = 0.35; b.codo.rotation.z = 0.85; }
    };
    g.userData.sentar = sentar; // solo la figura sencilla sabe sentarse
    return { grupo: g, detalle, simple, posar };
  }

  /** Perfil lateral extruido a lo ancho, con los pasos de rueda recortados. */
  const extruir = (puntos: P[], ancho: number) =>
    new THREE.ExtrudeGeometry(new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y))), { depth: ancho - 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 })
      .translate(0, 0, -(ancho - 0.08) / 2);

  /** Coche que mira hacia +x, con el centro del eje TRASERO en el origen y el suelo en y=0. */
  function coche(tipo: Tipo, color: string, matricula?: THREE.Material) {
    const { largo, ancho, alto, batalla, rueda } = TIPOS[tipo];
    const g = new THREE.Group(), carroceria = new THREE.Group();
    g.add(carroceria);
    const pintura = mat(color, { roughness: 0.35, metalness: 0.35 }), cristal = mat("#1d2a36", { roughness: 0.08, metalness: 0.6 });
    const goma = mat("#141516", { roughness: 0.95 }), llanta = mat("#b9bdc2", { roughness: 0.3, metalness: 0.8 }), negro = mat("#202225", { roughness: 0.7 });
    const vuelo = (largo - batalla) / 2, x0 = -vuelo, x1 = batalla + vuelo, R = rueda + 0.06;
    const paso = (cx: number): P[] => Array.from({ length: 9 }, (_, k): P => {
      const a = Math.PI - (k * Math.PI) / 8;
      return [cx + Math.cos(a) * R, rueda + Math.sin(a) * R - 0.03];
    });
    const bajo = 0.29, cintura = tipo === "furgoneta" ? 1.05 : 0.86;
    pieza(carroceria, geo(`casco-${tipo}`, () => extruir([[x0, bajo + 0.1], ...paso(0), ...paso(batalla), [x1, bajo + 0.1], [x1, cintura - 0.2], [x1 - 0.25, cintura - 0.08], [batalla - 0.35, cintura + 0.08], [x0 + 0.05, cintura + 0.1], [x0, cintura - 0.15]], ancho)), pintura);
    const techo = alto - 0.05;
    if (tipo === "furgoneta") {
      pieza(carroceria, geo("caja-f", () => extruir([[x0 + 0.03, cintura], [batalla - 0.95, cintura], [batalla - 0.95, techo], [x0 + 0.1, techo]], ancho - 0.03)), pintura);
      pieza(carroceria, geo("cabina-f", () => extruir([[batalla - 0.95, cintura], [batalla + 0.35, cintura], [batalla - 0.15, techo - 0.25], [batalla - 0.95, techo - 0.18]], ancho - 0.1)), cristal);
      pieza(carroceria, geo("tapa-f", () => extruir([[batalla - 0.97, techo - 0.22], [batalla - 0.12, techo - 0.27], [batalla - 0.32, techo - 0.08], [batalla - 0.97, techo]], ancho - 0.08)), pintura);
    } else {
      const cola = tipo === "turismo" ? x0 + 0.75 : x0 + 0.12;
      pieza(carroceria, geo(`luna-${tipo}`, () => extruir([[cola, cintura + 0.06], [batalla - 0.4, cintura + 0.04], [batalla - 1.05, techo - 0.03], [cola + (tipo === "turismo" ? 0.6 : 0.25), techo - 0.03]], ancho - 0.14)), cristal);
      pieza(carroceria, geo(`capota-${tipo}`, () => extruir([[cola + (tipo === "turismo" ? 0.52 : 0.2), techo - 0.07], [batalla - 0.98, techo - 0.07], [batalla - 1.15, techo + 0.03], [cola + (tipo === "turismo" ? 0.72 : 0.38), techo + 0.03]], ancho - 0.12)), pintura);
      pieza(carroceria, geo(`pilar-${tipo}`, () => new THREE.BoxGeometry(0.09, techo - cintura, ancho - 0.12)), pintura, batalla * 0.42, (techo + cintura) / 2, 0);
    }
    for (const z of [-1, 1]) {
      pieza(carroceria, geo("faro", () => new THREE.BoxGeometry(0.05, 0.12, 0.34)), mat("#eef2f4", { roughness: 0.1 }), x1 + 0.03, cintura - 0.28, z * (ancho / 2 - 0.3));
      pieza(carroceria, geo("piloto", () => new THREE.BoxGeometry(0.05, 0.18, 0.2)), mat("#b3241f", { roughness: 0.25 }), x0 - 0.03, cintura - 0.1, z * (ancho / 2 - 0.2));
      pieza(carroceria, geo("espejo", () => new THREE.BoxGeometry(0.12, 0.11, 0.2)), negro, batalla - 0.45, cintura + 0.14, z * (ancho / 2 + 0.07));
    }
    for (const [x, l] of [[x0 - 0.01, 0.14], [x1 + 0.01, 0.14]] as const) pieza(carroceria, geo(`golpe-${tipo}`, () => new THREE.BoxGeometry(l, 0.2, ancho - 0.04)), negro, x, bajo + 0.16, 0);
    if (matricula) {
      const placa = geo("placa", () => new THREE.PlaneGeometry(0.52, 0.112));
      pieza(carroceria, placa, matricula, x1 + 0.09, bajo + 0.18, 0).rotation.y = Math.PI / 2;
      pieza(carroceria, placa, matricula, x0 - 0.09, bajo + 0.18, 0).rotation.y = -Math.PI / 2;
    }
    const neumatico = geo(`goma-${rueda}`, () => new THREE.CylinderGeometry(rueda, rueda, 0.22, 18).rotateX(Math.PI / 2));
    const disco = geo(`disco-${rueda}`, () => new THREE.CylinderGeometry(rueda * 0.6, rueda * 0.6, 0.235, 12).rotateX(Math.PI / 2));
    const radio = geo(`radio-${rueda}`, () => new THREE.BoxGeometry(rueda * 1.05, rueda * 0.14, 0.245));
    const ruedas = [0, batalla].flatMap((x) => [-1, 1].map((z) => {
      const direccion = new THREE.Group(), giro = new THREE.Group(); // padre dirige, hijo rueda
      direccion.position.set(x, rueda, z * (ancho / 2 - 0.13));
      pieza(giro, neumatico, goma); pieza(giro, disco, llanta);
      for (const a of [0, Math.PI / 2]) pieza(giro, radio, negro).rotation.z = a;
      direccion.add(giro); g.add(direccion);
      return { direccion, giro, delantera: x > 0 };
    }));
    const simple = new THREE.Group(); // dos cajas, para lejos
    pieza(simple, geo(`bajo-${tipo}`, () => new THREE.BoxGeometry(largo, 0.62, ancho)), pintura, batalla / 2, 0.6, 0);
    pieza(simple, geo(`alto-${tipo}`, () => new THREE.BoxGeometry(largo * 0.55, alto - 0.91, ancho - 0.1)), cristal, batalla / 2 - 0.2, (alto + 0.91) / 2, 0);
    simple.visible = false;
    g.add(simple);
    /** `cerca`: modelo completo; si no, las dos cajas. */
    const detallar = (cerca: boolean) => {
      carroceria.visible = cerca;
      for (const r of ruedas) r.direccion.visible = cerca;
      simple.visible = !cerca;
    };
    return { grupo: g, carroceria, ruedas, detallar };
  }
  return { persona, coche };
}
