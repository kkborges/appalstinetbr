/* Service worker do marketplace: abre sem internet, guarda dados públicos e recebe push. */
const V = "v5";
const STATIC = `static-${V}`;
const PAGES = `pages-${V}`;
const DATA = `data-${V}`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE_URL, "/brand/icon-192.png", "/brand/marketplace-horizontal-color.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![STATIC, PAGES, DATA].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// Dados que podem ser lidos sem internet (último valor visto). Nada de pedidos/avisos/admin aqui.
const DATA_PATHS = [/^\/api\/auth\/session$/, /^\/api\/categories/, /^\/api\/providers\//, /^\/api\/settings\/public$/];

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));

async function networkFirst(req, cacheName, ms, fallbackToOffline) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(req), timeout(ms)]);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    if (fallbackToOffline) return (await caches.match(OFFLINE_URL)) || Response.error();
    return new Response(JSON.stringify({ error: "Sem conexão" }), { status: 503, headers: { "Content-Type": "application/json" } });
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;

  if (p.startsWith("/_next/static/") || p.startsWith("/api/uploads/") || p.startsWith("/brand/")) {
    e.respondWith(cacheFirst(req, STATIC));
    return;
  }
  if (p.startsWith("/api/auth/")) {
    if (p === "/api/auth/session") e.respondWith(networkFirst(req, DATA, 4000, false));
    return; // csrf, callback, signin: nunca em cache
  }
  if (p.startsWith("/api/")) {
    if (DATA_PATHS.some((r) => r.test(p))) e.respondWith(networkFirst(req, DATA, 5000, false));
    return;
  }
  // Páginas (HTML e dados RSC da navegação do Next): rede primeiro, última versão se estiver sem internet
  if (req.mode === "navigate" || req.headers.get("RSC") || url.searchParams.has("_rsc")) {
    e.respondWith(networkFirst(req, PAGES, 4000, req.mode === "navigate"));
  }
});

// Ao sair da conta o app pede para apagar tudo que é do usuário
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "CLEAR_PRIVATE") {
    e.waitUntil(Promise.all([caches.delete(PAGES), caches.delete(DATA)]));
  }
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { title: "Marketplace", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(data.title || "Marketplace", {
      body: data.body || "",
      icon: "/brand/icon-192.png",
      badge: "/brand/badge-96.png",
      data: { url: data.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(target).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
