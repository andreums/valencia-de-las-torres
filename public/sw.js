/* Caché para abrir rápido y sin conexión. La página y los datos se piden primero a la red (así una versión nueva
 * llega enseguida); los ficheros con huella en el nombre, los modelos y las texturas salen de la caché. */
const CACHE = "valencia-3d-v1";
const FIJOS = /\/(assets|modelos|texturas|iconos)\//;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("valencia-3d-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // La página es la misma con cualquier ?x=&z=: se guarda una sola vez.
    const clave = request.mode === "navigate" ? url.origin + url.pathname : request;
    const guardada = await cache.match(clave, { ignoreVary: true });
    if (guardada && FIJOS.test(url.pathname)) return guardada;
    try {
      const nueva = await fetch(request);
      if (nueva.ok && nueva.status === 200 && !(request.mode !== "navigate" && (nueva.headers.get("content-type") || "").includes("text/html")))
        e.waitUntil(cache.put(clave, nueva.clone()));
      // Un servidor caído (o un túnel cerrado) contesta con error: mejor lo guardado.
      return !nueva.ok && guardada ? guardada : nueva;
    } catch (error) {
      if (guardada) return guardada;
      throw error;
    }
  })());
});
