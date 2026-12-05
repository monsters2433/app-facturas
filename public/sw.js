// Service worker mínimo: solo recibe los archivos compartidos desde Android
// (menú Compartir → Facturas) y los deja listos para la pantalla de subir.
// No guarda en caché nada más de la app.
const SHARE_CACHE = "compartido";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.pathname !== "/compartir") return;

  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        const file = form.get("factura");
        if (file && typeof file === "object" && "arrayBuffer" in file) {
          const cache = await caches.open(SHARE_CACHE);
          await cache.put(
            "/compartido/factura",
            new Response(file, {
              headers: {
                "content-type": file.type || "application/octet-stream",
                "x-file-name": encodeURIComponent(file.name || "factura"),
              },
            }),
          );
          return Response.redirect("/subir?compartido=1", 303);
        }
      } catch {
        /* sin archivo */
      }
      return Response.redirect("/subir?compartido=0", 303);
    })(),
  );
});
