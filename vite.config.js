import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

/** Lista de todo lo publicado, para poder descargar la app entera y usarla sin conexión. */
function precarga() {
  let salida;
  return {
    name: "precarga",
    apply: "build",
    configResolved(c) { salida = join(c.root, c.build.outDir); },
    closeBundle() {
      const todos = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? todos(join(d, n)) : [join(d, n)]));
      const huella = createHash("sha1");
      let bytes = 0;
      const ficheros = todos(salida).sort().map((f) => [f, relative(salida, f)])
        .filter(([, r]) => !/(^|\/)(\.|sw\.js$|precarga\.json$)|\.md$/.test(r))
        .map(([f, r]) => { const datos = readFileSync(f); huella.update(r).update(datos); bytes += datos.length; return r === "index.html" ? "./" : r; });
      writeFileSync(join(salida, "precarga.json"), JSON.stringify({ version: huella.digest("hex").slice(0, 12), bytes, ficheros }));
    },
  };
}

export default { base: "./", build: { chunkSizeWarningLimit: 900 }, plugins: [precarga()] };
