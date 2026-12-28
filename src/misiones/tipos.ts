import type * as THREE from "three";

export type Material = (color: string, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
export interface Persona {
  grupo: THREE.Group; detalle: THREE.Group; simple: THREE.Object3D;
  posar: (recorrido: number, andando: boolean, hablando: boolean, reloj: number) => void;
}
export interface Punto { x: number; z: number }
export interface Accion { texto: string; hacer: () => void }
export interface Foto { url: string; pie: string }
export type Estado = "nueva" | "a medias" | "hecha";

/** Lo que una misión puede usar del juego. */
export interface Contexto {
  grupo: THREE.Group;
  mat: Material;
  pisado: (x: number, z: number) => number;
  ocupado: (x: number, z: number) => boolean;
  persona: (ropa: string, semilla: number) => Persona;
  pie: { x: number; z: number; rumbo: number; inclina: number };
  chorros: THREE.Object3D[];
  torre: Punto;
  /** Muestra subtítulos, uno detrás de otro. Los de una persona empiezan por su nombre y «:». */
  decir: (...lineas: string[]) => void;
  callado: () => boolean;
  /** Volumen (según la distancia) y lado de un sonido situado en `q`. */
  oir: (q: Punto, radio: number, maximo: number) => [number, number];
  /** «a tu izquierda», «delante de ti»… */
  haciaDonde: (q: Punto) => string;
  /** Captura de la escena desde un punto, virada a sepia. */
  fotografiar: (desde: Punto, hacia: Punto) => string;
  sonido: {
    chorro: (tono: number) => (volumen: number, lado: number) => void;
    crotorar: (volumen: number, lado: number) => void;
    cencerro: (volumen: number, lado: number) => void;
  };
}

/** Una misión con su escena ya montada en `Contexto.grupo`. */
export interface Partida {
  /** Carga lo guardado (o empieza de cero) y coloca la escena. */
  empezar: (guardado: string | null) => void;
  reiniciar: () => void;
  guardar: () => string;
  salida: () => { x: number; z: number; rumbo: number };
  objetivo: () => string;
  hora: () => number;
  terminada: () => boolean;
  aMano: () => Accion | null;
  actualizar: (dt: number) => void;
  /** Adónde apunta la flecha, o `null` si no la hay. */
  guia: () => Punto | null;
  /** Si ya hay fotos que enseñar (sin generarlas). */
  hayFotos?: () => boolean;
  fotos?: () => Foto[];
  salir?: () => void;
}

export interface Mision {
  id: string;
  titulo: string;
  resumen: string;
  fecha: string;
  /** Se juega al volante. */
  coche?: boolean;
  estado: (guardado: string | null) => Estado;
  crear: (c: Contexto) => Partida;
}
