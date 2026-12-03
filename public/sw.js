// divvy's service worker makes the app installable, shows push notifications
// and stands in for pages when there is no connection. It handles page loads
// (navigations) only: they go to the network as usual, and only when `fetch`
// throws (no connection) does the precached offline page answer instead.
// Every response, Cloudflare Access redirects and errors included, reaches
// the browser untouched, and nothing else is cached, so balances are never
// served stale.

// Bump when public/offline.html or the icon it shows changes.
const CACHE = "divvy-offline-2";
const OFFLINE = "/offline";
const PRECACHE = [OFFLINE, "/icons/icon-192.png"];

self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // `reload` skips the HTTP cache; a sign-in redirect fails the install.
      await cache.addAll(
        PRECACHE.map((url) => new Request(url, { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("divvy-") && name !== CACHE)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);

// The network's answer, whatever it is; the offline page only when there is none.
async function navigate(request) {
  try {
    return await fetch(request);
  } catch {
    return (
      (await caches.match(OFFLINE, { cacheName: CACHE })) ?? Response.error()
    );
  }
}

self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate")
    event.respondWith(navigate(event.request));
});

// Tell divvy a push about an expense reached this device, or was tapped.
const report = (expenseId, event) =>
  expenseId
    ? fetch(`/api/expenses/${expenseId}/seen`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event }),
      }).catch(() => {})
    : undefined;

// `{ title, body, url, expenseId? }` from src/services/notifications.ts.
self.addEventListener("push", (event) => {
  const { title, body, url, expenseId } = event.data?.json() ?? {};
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title ?? "divvy", {
        body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-monochrome-512.png",
        data: { url: url ?? "/", expenseId },
      }),
      report(expenseId, "delivered"),
    ]),
  );
});

// Tapping one opens its page, in an open divvy window when there is one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/", self.location.href);
  event.waitUntil(
    Promise.all([
      report(event.notification.data?.expenseId, "opened"),
      (async () => {
        const windows = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        const open = windows.find((w) => new URL(w.url).origin === url.origin);
        if (!open) return self.clients.openWindow(url.href);
        await open.focus();
        return open.navigate(url.href);
      })(),
    ]),
  );
});

// The browser rotated the subscription: hand the server the new one.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const old = event.oldSubscription;
      const next =
        event.newSubscription ??
        (old && (await self.registration.pushManager.subscribe(old.options)));
      if (!next) return;
      await fetch("/api/push/subscriptions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next.toJSON()),
      });
      if (old)
        await fetch(
          `/api/push/subscriptions?endpoint=${encodeURIComponent(old.endpoint)}`,
          { method: "DELETE" },
        );
    })(),
  );
});
