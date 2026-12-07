/* Offline support. vite.config.ts fills in the version and file lists below at build time.
   Nothing here talks to another origin: it only caches this site's own files on this device. */
const VERSION = "__VERSION__";
const BASE = "__BASE__";
const SHELL = __SHELL__; // index.html, its entry script/style, fonts and icons: cached at install
const ASSETS = __ASSETS__; // every other built script, style, font and decoder: cached after install
const PRECACHE = `precache-${VERSION}`;
const RUNTIME = "runtime-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PRECACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

async function fillRest() {
  const c = await caches.open(PRECACHE);
  const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
  for (const url of ASSETS) {
    if (have.has(url)) continue;
    try { await c.add(url); } catch { /* offline or interrupted: tried again on the next visit */ }
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("precache-") && k !== PRECACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "fill") event.waitUntil(fillRest().then(() => status()).then((s) => event.source && event.source.postMessage({ type: "status", ...s })));
  if (msg.type === "status") event.waitUntil(status().then((s) => event.source && event.source.postMessage({ type: "status", ...s })));
});

async function status() {
  const c = await caches.open(PRECACHE);
  const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
  const all = [...SHELL, ...ASSETS];
  return { version: VERSION, cached: all.filter((u) => have.has(u)).length, total: all.length };
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    // Network first so updates show at once; the cached page when offline. Every route is the same SPA page.
    event.respondWith(fetch(req).catch(async () => (await caches.match(req, { ignoreVary: true })) || (await caches.match(`${BASE}index.html`)) || Response.error()));
    return;
  }
  if (url.pathname.startsWith(`${BASE}assets/`)) {
    // Hashed file names never change, so a cached copy is always right. ignoreVary: module imports send an
    // Origin header and servers answer "Vary: Origin", which would otherwise miss the copy cached at install.
    event.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(PRECACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (url.pathname === `${BASE}sw.js`) return;
  // Private AI models are stored by the model manager only after the user agrees; never cache them here.
  if (url.pathname.startsWith(`${BASE}models/`)) return;
  // Other files of this site (PDF reader data, images, licences): network first, kept for offline use.
  event.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(RUNTIME).then((c) => c.put(req, copy)); }
    return res;
  }).catch(async () => (await caches.match(req, { ignoreVary: true })) || Response.error()));
});
