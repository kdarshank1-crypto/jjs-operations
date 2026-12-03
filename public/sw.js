const shell = "jjs-public-shell-v1";
self.addEventListener("install", event => {
  event.waitUntil(caches.open(shell).then(cache => cache.addAll(["/offline.html", "/brand/logo.webp"])));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("jjs-public-shell-") && key !== shell).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  if (event.request.mode === "navigate") event.respondWith(fetch(event.request).catch(() => caches.match("/offline.html")));
});
self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data?.json() ?? {}; } catch { /* generic message */ }
  event.waitUntil(self.registration.showNotification(payload.title || "JJS Operations", { body: payload.body || "You have a new operations update.", icon: "/brand/app-192.png", tag: payload.tag || undefined, data: { url: "/?view=notifications" } }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/?view=notifications"));
});
