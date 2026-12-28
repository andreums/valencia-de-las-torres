/** Descarga la app entera a la caché del navegador, para abrirla y entrar en VR sin conexión. */
const CACHE = "valencia-3d-v1"; // el mismo nombre que en public/sw.js
const HECHA = "sin-conexion";

/** `omitir`: lo que este aparato no usa y no merece la pena descargar. */
export function sinConexion(boton: HTMLButtonElement, omitir?: RegExp) {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;
  let ocupada = false;
  const descargar = async (aviso: boolean) => {
    if (ocupada) return;
    ocupada = true;
    try {
      const { version, bytes, ficheros } = (await (await fetch("./precarga.json", { cache: "no-store" })).json()) as { version: string; bytes: number; ficheros: string[] };
      if (localStorage.getItem(HECHA) === version && (await caches.has(CACHE))) { boton.textContent = "✓ Disponible sin conexión"; return; }
      await navigator.serviceWorker.ready;
      await navigator.storage?.persist?.(); // que el navegador no lo borre si le falta sitio
      const cache = await caches.open(CACHE), urls = ficheros.filter((f) => !omitir?.test(f)).map((f) => new URL(f, location.href.split("?")[0]).href);
      let hechos = 0;
      const cola = [...urls];
      await Promise.all(Array.from({ length: 4 }, async () => {
        for (let url = cola.pop(); url; url = cola.pop()) {
          const r = await fetch(url, { cache: "reload" });
          if (!r.ok) throw new Error(`${r.status} en ${url}`);
          await cache.put(url, r);
          boton.textContent = `Descargando ${Math.round((++hechos / urls.length) * 100)} %`;
        }
      }));
      const vigentes = new Set(urls);
      for (const k of await cache.keys()) if (!vigentes.has(k.url)) await cache.delete(k); // restos de versiones anteriores
      localStorage.setItem(HECHA, version);
      boton.textContent = "✓ Disponible sin conexión";
    } catch (e) {
      console.warn("Sin modo sin conexión:", e);
      if (aviso) boton.textContent = `No se pudo descargar (${(e as Error).message.slice(0, 40)}). Reintentar`;
    } finally { ocupada = false; }
  };
  boton.hidden = false;
  boton.onclick = () => { boton.blur(); void descargar(true); };
  // Si ya se descargó, o se abre como aplicación instalada, se pone al día sola.
  if (localStorage.getItem(HECHA) || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches) void descargar(false);
}
