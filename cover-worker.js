"use strict";

// The scope includes the GitHub Pages project path. Other projects on the
// same origin may have their own caches and must be left alone.
const revision = new URL(self.location.href).searchParams.get("v");
const namespace = "nr-covers:" + self.registration.scope + ":";
const cacheName = namespace + revision;
const root = `https://raw.githubusercontent.com/pangyuworld/nr-game-covers/${revision}/covers/`;

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => {
  event.waitUntil(Promise.all([self.clients.claim(), removeOldCovers()]));
});

async function removeOldCovers() {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(namespace) && key !== cacheName)
      .map(key => caches.delete(key)));
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

async function loadCover(request) {
  let cache;
  try {
    cache = await caches.open(cacheName);
    const saved = await cache.match(request);
    if (saved) return saved;
  } catch {
    return fetch(request);
  }
  const response = await fetch(request);
  if (response.status === 200 && !response.redirected &&
      /^image\/(jpeg|png|webp)\b/i.test(response.headers.get("content-type"))) {
    try {
      await cache.put(request, response.clone());
    } catch {
      // A full cache must not prevent the original image from displaying.
    }
  }
  return response;
}

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.destination !== "image" ||
      !/^[0-9a-f]{40}$/.test(revision) || !request.url.startsWith(root) ||
      !/^[a-z0-9-]+\.(?:jpg|png|webp)$/.test(request.url.slice(root.length))) return;
  event.respondWith(loadCover(request));
});
