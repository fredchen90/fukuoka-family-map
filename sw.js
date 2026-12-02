const CACHE = "fukuoka-shell-v1";
const SHELL = [
  "index.html",
  "styles.css",
  "app.js",
  "places.js",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
];

function isShell(url) {
  if (url.origin !== self.location.origin) return false;
  const name = url.pathname.split("/").pop();
  return name === "" || SHELL.includes(name);
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((name) => new URL(name, self.registration.scope).href))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || !isShell(new URL(event.request.url))) return;
  event.respondWith(fetch(event.request).then((response) => {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    return response;
  }).catch(() => caches.match(event.request).then((cached) => cached || caches.match(new URL("index.html", self.registration.scope).href))));
});
