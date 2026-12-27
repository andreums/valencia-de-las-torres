/** Cuerpos que no se atraviesan (personas, vehículos, muebles, troncos), como círculos en planta. Sin Three.js. */
export interface Solido { x: number; z: number; r: number }
/** Algo que ocupa sitio: su objeto 3D (posición y giro) y qué forma tiene. */
export interface Ocupante { o: { position: { x: number; z: number }; rotation: { y: number } }; tipo: "persona" | "turismo" | "utilitario" | "furgoneta" | "cabeza" | "remolque" }

/** Círculos que cubren un vehículo que mira hacia `giro` (como rotation.y: su +x local), entre `desde` y `hasta` metros. */
export function vehiculo(x: number, z: number, giro: number, desde: number, hasta: number, ancho: number): Solido[] {
  const r = ancho / 2, a = desde + r, b = Math.max(a, hasta - r), n = Math.ceil((b - a) / r) + 1;
  const ux = Math.cos(giro), uz = -Math.sin(giro);
  return Array.from({ length: n }, (_, i) => {
    const s = n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1);
    return { x: x + ux * s, z: z + uz * s, r };
  });
}

/** Aparta un círculo de radio `radio` de todos los sólidos; devuelve dónde queda. */
export function apartar(x: number, z: number, radio: number, solidos: Iterable<Solido>): [number, number] {
  for (const s of solidos) {
    const dx = x - s.x, dz = z - s.z, min = radio + s.r;
    if (Math.abs(dx) >= min || Math.abs(dz) >= min) continue;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    if (d < 1e-6) { x = s.x + min; continue; }
    x = s.x + (dx / d) * min;
    z = s.z + (dz / d) * min;
  }
  return [x, z];
}

/** Rejilla para los sólidos que no se mueven. */
export function rejillaSolidos(solidos: Solido[], lado = 5) {
  const celdas = new Map<string, Solido[]>();
  for (const s of solidos) {
    const k = `${Math.floor(s.x / lado)},${Math.floor(s.z / lado)}`;
    (celdas.get(k) ?? celdas.set(k, []).get(k)!).push(s);
  }
  return (x: number, z: number): Solido[] => {
    const i = Math.floor(x / lado), j = Math.floor(z / lado), cerca: Solido[] = [];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) cerca.push(...(celdas.get(`${a},${b}`) ?? []));
    return cerca;
  };
}
