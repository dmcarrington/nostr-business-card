// Keeps saved business cards usable offline.
//
// - Card pages (/card/...): network first, falling back to the saved copy if the
//   network fails or takes longer than NETWORK_TIMEOUT_MS (weak signal at an event).
// - Next.js build assets (/_next/static/...): never change, so cache first.
// - Images (profile picture, banner, home-screen icon) and the manifest: serve the
//   saved copy straight away and refresh it in the background.

const VERSION = "v1";
const PAGES = `pages-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const IMAGES = `images-${VERSION}`;
const NETWORK_TIMEOUT_MS = 3000;
const MAX_IMAGES = 60;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, ASSETS, IMAGES];
      for (const name of await caches.keys()) if (!keep.includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

// The page that registered this worker loaded before it was active, so it sends
// the URLs it already used; save them now so the first visit works offline too.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "cache-urls" || !Array.isArray(event.data.urls)) return;
  event.waitUntil(Promise.all(event.data.urls.map((url) => saveUrl(url).catch(() => {}))));
});

async function saveUrl(url) {
  const parsed = new URL(url, self.location.origin);
  const sameOrigin = parsed.origin === self.location.origin;
  if (!sameOrigin) {
    // Cross-origin images can only be fetched opaquely, as an <img> would.
    const res = await fetch(parsed, { mode: "no-cors" });
    await putImage(parsed.href, res);
    return;
  }
  const res = await fetch(parsed, { credentials: "same-origin" });
  if (!res.ok) return;
  const kind = classify(parsed, res.headers.get("content-type") ?? "");
  if (kind === "page") await (await caches.open(PAGES)).put(parsed.href, res);
  else if (kind === "asset") await (await caches.open(ASSETS)).put(parsed.href, res);
  else if (kind === "image") await putImage(parsed.href, res);
}

function classify(url, contentType = "") {
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/_next/static/")) return "asset";
    if (url.pathname.startsWith("/card/")) {
      if (url.pathname.endsWith("/app-icon") || url.pathname.endsWith("/manifest.webmanifest")) return "image";
      if (contentType.includes("text/html")) return "page";
    }
    return null;
  }
  return contentType === "" || contentType.startsWith("image/") ? "image" : null;
}

async function putImage(key, res) {
  if (!(res.ok || res.type === "opaque")) return;
  const cache = await caches.open(IMAGES);
  await cache.put(key, res);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_IMAGES))) await cache.delete(old);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (request.mode === "navigate" && sameOrigin && url.pathname.startsWith("/card/")) {
    event.respondWith(networkFirst(request));
  } else if (sameOrigin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
  } else if (
    request.destination === "image" ||
    (sameOrigin && (url.pathname.endsWith("/app-icon") || url.pathname.endsWith("/manifest.webmanifest")))
  ) {
    event.respondWith(staleWhileRevalidate(event, request));
  }
});

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  const network = fetch(request).then(async (res) => {
    if (res.ok) await cache.put(request, res.clone());
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  try {
    const res = await Promise.race([network, timeout]);
    if (res) return res;
  } catch {
    // offline: fall through to the cache
  }
  // Same card saved under a different theme is better than nothing.
  const saved = (await cache.match(request)) ?? (await cache.match(request, { ignoreSearch: true }));
  if (saved) return saved;
  return network.catch(
    () =>
      new Response("<!doctype html><meta name=viewport content='width=device-width'><p style='font:16px system-ui;padding:24px'>You're offline and this card hasn't been saved on this device yet. Open it once while online.</p>", {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(IMAGES);
  const saved = await cache.match(request.url);
  const refresh = fetch(request)
    .then(async (res) => {
      await putImage(request.url, res.clone());
      return res;
    })
    .catch(() => undefined);
  if (saved) {
    event.waitUntil(refresh);
    return saved;
  }
  return (await refresh) ?? Response.error();
}
