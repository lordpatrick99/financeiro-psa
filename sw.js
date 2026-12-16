// Guarda a tela do app para abrir rápido e sem internet. Os dados vêm sempre da API (Apps Script).
// VERSAO é trocada automaticamente na publicação (GitHub Actions) pelo código do commit.
const VERSAO = "__VERSAO__";
const C = "fpsa-" + (VERSAO.startsWith("__") ? "v23" : VERSAO);
const ARQ = [
  "./",
  "index.html",
  "css/app.css",
  "css/moderno.css",
  "css/premium.css",
  "css/alenpay.css",
  "js/icones.js",
  "js/calculos.js",
  "js/app.js",
  "js/ui.js",
  "js/mx.js",
  "js/moderno.js",
  "js/premium.js",
  "js/alenpay.js",
  "fonts/inter.woff2",
  "fonts/outfit.woff2",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(ARQ)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const ks = await caches.keys(),
        velhos = ks.filter((k) => k.startsWith("fpsa-") && k !== C);
      await Promise.all(velhos.map((k) => caches.delete(k)));
      await self.clients.claim();
      // havia uma versão anterior aberta: avisa a página para oferecer "Atualizar"
      if (velhos.length)
        (await self.clients.matchAll({ type: "window" })).forEach((c) =>
          c.postMessage({ tipo: "nova-versao" }),
        );
    })(),
  );
});

// Página (HTML): tenta a rede por até 3 s; se demorar ou estiver offline, abre a cópia guardada.
async function pagina(req) {
  const cache = await caches.open(C);
  const rede = fetch(req).then((r) => {
    if (r.ok) cache.put("index.html", r.clone());
    return r;
  });
  rede.catch(() => {});
  const espera = new Promise((ok) => setTimeout(ok, 3000));
  try {
    const r = await Promise.race([rede, espera]);
    if (r) return r;
  } catch {}
  return (await cache.match("index.html")) || rede;
}
// CSS, JS, fontes e ícones: responde na hora com a cópia guardada e atualiza em segundo plano.
async function arquivo(e) {
  const cache = await caches.open(C),
    salvo = await cache.match(e.request, { ignoreSearch: true });
  const rede = fetch(e.request).then((r) => {
    if (r.ok) cache.put(e.request, r.clone());
    return r;
  });
  if (salvo) {
    e.waitUntil(rede.catch(() => {}));
    return salvo;
  }
  return rede;
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // API e PDFs: direto na rede
  e.respondWith(e.request.mode === "navigate" ? pagina(e.request) : arquivo(e));
});
