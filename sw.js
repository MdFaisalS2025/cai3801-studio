/* CAI 3801 Studio service worker: push notifications only (no caching, no offline). */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "CAI 3801", { body: d.body || "", icon: "/icon.svg", badge: "/icon.svg", tag: d.tag || "cai3801", data: { url: d.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const w of list) if (w.url.startsWith(self.location.origin) && "focus" in w) { const hash = new URL(url).hash; if (hash) w.postMessage({ hash }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
