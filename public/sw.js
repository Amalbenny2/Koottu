// Caches only the app's own static files. Accounts, data, photos and chats are never cached.
const V = "koottu-__BUILD__";
const SHELL = ["./", "app.js", "app.css", "offline.html", "manifest.webmanifest", "icon-192.png", "hero.jpg"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || /\/(auth|rest|storage)\/|config\.js$/.test(u.pathname)) return;
  const base = new URL("./", location).pathname;
  if (!SHELL.some((f) => u.pathname === new URL(f, location).pathname) && u.pathname !== base) return;
  // network first, so updates arrive; cache only when offline
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("offline.html") : Response.error()))));
});
