/*
 * Destiny service worker — keeps a trip readable without signal.
 *
 * Kaza, Spiti and much of the Himalaya have little or no mobile data, and that
 * is exactly where a traveller needs today's stops. Pages are network-first
 * (fresh when online, cached copy when not); static assets, photos and map
 * outlines are cache-first. "Save for offline" on a trip pre-fetches its pages
 * and the photos they reference.
 *
 * Bump VERSION when this file's caching rules change; old caches are dropped.
 */
const VERSION = "v1";
const PAGES = `destiny-pages-${VERSION}`;
const ASSETS = `destiny-assets-${VERSION}`;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("destiny-") && k !== PAGES && k !== ASSETS)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const isAsset = (url) =>
  url.pathname.startsWith("/_next/static/") ||
  url.pathname.startsWith("/api/image") ||
  url.pathname.startsWith("/api/uploads/") ||
  url.pathname.startsWith("/geo/") ||
  url.pathname === "/icon.svg";

/** Pages worth keeping offline: a trip and everything under it. */
const isTripPage = (url) => url.pathname.startsWith("/trip/");

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(ASSETS)).put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok && isTripPage(new URL(request.url))) {
      (await caches.open(PAGES)).put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreVary: true });
    return cached ?? (await caches.match(OFFLINE_URL));
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // React Server Component payloads vary by router state; caching them serves
  // the wrong tree. When offline the router falls back to a full navigation,
  // which is handled below.
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
  } else if (isAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});

/** Pre-fetches a trip's pages and every photo they reference. */
async function saveForOffline(urls, report) {
  const pages = await caches.open(PAGES);
  const assets = await caches.open(ASSETS);
  let done = 0;
  const failed = [];
  for (const path of urls) {
    try {
      const response = await fetch(path, { credentials: "same-origin" });
      if (!response.ok) throw new Error(String(response.status));
      const html = await response.clone().text();
      await pages.put(path, response);
      // Photos and uploads the page shows, so it is not a page of grey boxes.
      const srcs = [...html.matchAll(/src="(\/api\/(?:image|uploads)[^"]*)"/g)].map((m) =>
        m[1].replace(/&amp;/g, "&"),
      );
      await Promise.all(
        [...new Set(srcs)].map(async (src) => {
          if (await assets.match(src)) return;
          const img = await fetch(src).catch(() => null);
          if (img && img.ok) await assets.put(src, img);
        }),
      );
    } catch {
      failed.push(path);
    }
    done++;
    report({ type: "progress", done, total: urls.length });
  }
  report({ type: "done", failed });
}

self.addEventListener("message", (event) => {
  const port = event.ports[0];
  if (!port || event.data?.type !== "save-trip" || !Array.isArray(event.data.urls)) return;
  // Same-origin paths only; never let a page ask the worker to fetch elsewhere.
  const urls = event.data.urls.filter((u) => typeof u === "string" && u.startsWith("/trip/"));
  event.waitUntil(saveForOffline(urls, (msg) => port.postMessage(msg)));
});
