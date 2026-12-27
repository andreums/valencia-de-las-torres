// Aves: vuelos libres de edificios, despegues a destiempo y cigüeña planeando.
import { readFileSync } from "node:fs";
import { MARGEN_TEJADO, crearBandadas, crearCiguena, crearTecho, perchasDeTejado, type Caja, type ConfigAmbiente, type P3 } from "../src/aves.ts";
import { apoyo, crearMuestreo } from "../src/terreno.ts";

const leer = (r: string) => JSON.parse(readFileSync(r, "utf8"));
const config: ConfigAmbiente = leer("public/ajustes/06139-ambiente.json"), escena = leer("public/datos/06139/escena.json");
const bin = readFileSync("public/datos/06139/terreno.bin");
const cota = crearMuestreo(escena.terreno, new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4), escena.referencia.cotaBase);
const suelo = (x: number, z: number) => cota(x, z) ?? 0;
let fallos = 0;
const comprobar = (que: string, bien: boolean, detalle = "") => { console.log(`${bien ? "ok " : "FALLO"} ${que}${detalle ? ` · ${detalle}` : ""}`); if (!bien) fallos++; };

const cajas: Caja[] = escena.envolventes.flatMap((c: any) => {
  const y = apoyo(c.niveles[0].flat(), cota).suelo;
  return c.niveles.map((pol: any, k: number) => ({ anillos: pol.flat(), techo: y + c.alturas[k] }));
});
const techo = crearTecho(cajas, config.altos, suelo), perchas = perchasDeTejado(cajas, techo);
comprobar("hay aleros donde posarse cerca de la plaza", perchas.filter((p) => Math.hypot(p[0] + 3563, p[2] - 4425) < 60).length > 30, `${perchas.length} en total`);

const copas: P3[] = leer("public/datos/06139/arboles.json").arboles.filter((a: any) => cota(a.x, a.z) !== null).map((a: any): P3 => [a.x, suelo(a.x, a.z) + a.altura * 0.96, a.z]);
const esCopa = new Set(copas), todas = [...perchas, ...copas];
const bandadas = crearBandadas({ enArbol: (p) => esCopa.has(p), perchas: () => todas, techo, suelo, total: config.aves.pajaros, frecuencia: config.aves.frecuencia, foco: [-3563, 4425] });
const choques: string[] = [];
const antes = bandadas.pajaros.map(() => false), salidas: number[][] = bandadas.pajaros.map(() => []), largos = new Set<string>();
const origen: (P3 | null)[] = bandadas.pajaros.map(() => null);
for (let t = 0; t < 600; t += 1 / 30) {
  bandadas.avanzar(1 / 30, [-3563, 4425], true);
  bandadas.pajaros.forEach((p, i) => {
    const v = p.vuelo;
    if (v && !antes[i]) { salidas[i].push(t); largos.add(Math.hypot(v.b[0] - v.a[0], v.b[2] - v.a[2]).toFixed(1)); origen[i] = v.a; }
    antes[i] = !!v;
    if (!v) return;
    const [x, y, z] = p.pos, extremo = Math.min(Math.hypot(x - v.a[0], z - v.a[2]), Math.hypot(x - v.b[0], z - v.b[2]));
    if (extremo > 2 && y < Math.max(techo(x, z) + MARGEN_TEJADO, suelo(x, z) + 0.8) - 0.01) choques.push(`${x.toFixed(1)},${z.toFixed(1)}`);
  });
}
comprobar("los pájaros usan las copas además de los aleros", bandadas.pajaros.filter((p) => copas.some((q) => Math.hypot(q[0] - p.pos[0], q[2] - p.pos[2]) < 14)).length > 15);
comprobar("vuelos cortos", [...largos].filter((l) => +l > 80).length < largos.size * 0.05, `${[...largos].filter((l) => +l > 80).length} de más de 80 m`);
comprobar("los pájaros vuelan por encima de tejados, torre y silo (10 minutos)", !choques.length, choques.slice(0, 5).join(" | "));
const n = salidas.map((s) => s.length);
comprobar("todos despegan de vez en cuando", Math.min(...n) >= 3, `de ${Math.min(...n)} a ${Math.max(...n)} vuelos`);
const primeros = new Set(salidas.map((s) => s[0]?.toFixed(1)));
comprobar("no salen todos a la vez ni repiten recorrido", primeros.size > config.aves.pajaros * 0.6 && largos.size > 200, `${primeros.size} primeros despegues distintos, ${largos.size} longitudes`);

for (const [nombre, c] of [["sin nido", config.aves.ciguena], ["con un nido de prueba en la torre", { ...config.aves.ciguena, nido: [-3410, 4352, 25.2] as P3 }]] as const) {
  const cig = crearCiguena(c, techo, suelo);
  let visible = 0, planea = 0, posada = 0, fuera = 0, baja = 0, salto = 0, previa: P3 | null = null;
  for (let t = 0; t < 1200; t += 1 / 30) {
    const e = cig.avanzar(1 / 30, true), [x, y, z] = e.pos;
    if (e.posada) posada++;
    else if (e.visible) {
      visible++;
      if (!e.aleteo) planea++;
      const alNido = c.nido ? Math.hypot(x - c.nido[0], z - c.nido[1]) : 1e9;
      if (alNido > 45 && y < Math.max(techo(x, z), suelo(x, z)) + 5) baja++;
      if (previa) salto = Math.max(salto, Math.hypot(x - previa[0], y - previa[1], z - previa[2]));
    } else fuera++;
    previa = e.visible && !e.posada ? [x, y, z] : null;
  }
  comprobar(`cigüeña ${nombre}: planea casi todo el vuelo`, planea / visible > (c.nido ? 0.6 : 0.7), `${Math.round((planea / visible) * 100)} %`);
  comprobar(`cigüeña ${nombre}: aparece a ratos`, visible > 0 && (c.nido ? posada : fuera) > visible * 2, `${Math.round(visible / 30)} s volando de 1200`);
  comprobar(`cigüeña ${nombre}: pasa por encima de todo y sin saltos`, baja === 0 && salto < 2, `${baja} muestras bajas, salto máximo ${salto.toFixed(2)} m`);
}
if (fallos) { console.log(`${fallos} fallos`); process.exit(1); }
