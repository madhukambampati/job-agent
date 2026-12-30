/* Offline support. vite.config.ts fills in the version and file lists below at build time.
   Nothing here talks to another origin: it only caches this site's own files on this device. */
const VERSION = "__VERSION__";
const BASE = "__BASE__";
const PYTHON = "__PYTHON__"; // versioned folder of the Python runtime
const SHELL = __SHELL__; // canonical base URL, entry script/style, fonts and icons: cached at install
const ASSETS = __ASSETS__; // every other built script, style, font and decoder: cached after install
const PRECACHE = `precache-${VERSION}`;
const RUNTIME = "runtime-v2";
const assetBytes = __SIZES__;
const keywords = __KEYWORDS__;
const related = __RELATED__; // [owner, ...runtime files] by index in ASSETS
let transfer;
const isProgram = new Set([...SHELL, ...ASSETS]);

// A first visit loaded its route before this worker could intercept fetches.
// Ask the document for those files during install, before it can see an
// activated controller. Older tabs and pages navigating away may never reply.
function openedAssets(client, timeout = 400) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = urls => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(Array.isArray(urls) ? urls.slice(0, ASSETS.length) : []);
    };
    const timer = setTimeout(finish, timeout);
    channel.port1.onmessage = event => finish(event.data);
    try { client.postMessage({ type: "opened-assets" }, [channel.port2]); }
    catch { finish([]); } // This tab closed. Other tabs can still reply.
  });
}

const warmedWindows = new Set();
async function cacheFirstVisit(handover = false) {
  // An upgrade already has a controller. The incoming build may use
  // different hashes, so let controllerchange refresh those tabs instead.
  if (!handover && self.registration.active) return;
  const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  // Navigation can replace the original window while the shell downloads.
  // During activation ask only new clients, before claiming the new page.
  const lists = await Promise.all(tabs.filter(tab => !warmedWindows.has(tab.id)).map(async tab => {
    let paths = await openedAssets(tab);
    // A replacement window may still be loading the listener for this message.
    if (handover && !paths.length) paths = await openedAssets(tab, 600);
    if (paths.length) warmedWindows.add(tab.id);
    return paths;
  }));
  // Only this build's optional assets. The shell downloads in parallel.
  const paths = new Set(lists.flat());
  if (!paths.size) return;
  // A slow optional download must not block shell activation. Once
  // control changes the page asks again for any files still missing.
  const pending = new AbortController();
  let timer;
  const deadline = new Promise(resolve => {
    timer = setTimeout(() => { pending.abort(); resolve(); }, 2000);
  });
  try {
    await Promise.race([fillRest(ASSETS.filter(url => paths.has(url)), pending.signal), deadline]);
  } finally { clearTimeout(timer); }
}

let firstInstall = false;
self.addEventListener("install", (event) => {
  firstInstall = !self.registration.active;
  event.waitUntil(Promise.all([
    caches.open(PRECACHE).then(c => c.addAll(SHELL)),
    cacheFirstVisit().catch(() => {}), // A closed tab must not prevent installation of the shell.
  ]).then(() => self.skipWaiting()));
});

async function fillRest(urls, signal, who) {
  const c = await caches.open(PRECACHE);
  const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
  const requested = new Set(urls);
  // The header can search offline even when it was never focused online.
  if (urls.some(url => isProgram.has(url))) requested.add(keywords);
  for (const [owner, ...dependencies] of related) {
    if (requested.has(ASSETS[owner])) for (const index of dependencies) requested.add(ASSETS[index]);
  }
  const pending = [...requested].filter(url => isProgram.has(url) && !have.has(url));
  // Cache the chunks of the opened tool together before a possible offline
  // reload. The same four-request bound applies to explicit pack downloads.
  const concurrency = 4;
  let next = 0, count = 0;
  async function download() {
    while (!signal?.aborted && next < pending.length) {
      const url = pending[next++];
      try {
        await c.add(new Request(url, { signal }));
        if (who && ++count % 24 === 0) who.postMessage({ type: "status", ...await status() });
      } catch { /* interrupted or offline, available for explicit retry */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, download));
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("precache-") && k !== PRECACHE) await caches.delete(k);
    await caches.delete("runtime-v1");
    const runtime = await caches.open(RUNTIME);
    for (const r of await runtime.keys()) { const p = new URL(r.url).pathname; if (p.startsWith(`${BASE}python/`) && !p.startsWith(PYTHON)) await runtime.delete(r); }
    if (firstInstall) await cacheFirstVisit(true).catch(() => {});
    warmedWindows.clear();
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  // Activation may have claimed clients while the new document was still
  // loading. A ready but uncontrolled client asks to be claimed again.
  if (msg.claim && msg.type === "status") {
    event.waitUntil(self.clients.claim());
  }
  if (msg.type === "cancel") transfer?.abort();
  if (msg.type === "warm" && Array.isArray(msg.urls)) {
    event.waitUntil(fillRest(msg.urls.slice(0, ASSETS.length))
      .then(() => msg.claim ? self.clients.claim() : undefined)
      .then(status).then(s => event.source?.postMessage({type:"status", ...s})));
  }
  if (msg.type === "fill") {
    // A navigation can finish after activate claimed its clients. Include that tab in
    // the completion broadcast and take control before it starts using cached tools.
    const claimed = self.clients.claim();
    if (transfer) {
      event.waitUntil(claimed);
      return;
    }
    transfer = new AbortController();
    event.waitUntil(claimed.then(() => fillRest(ASSETS, transfer.signal, event.source)).finally(async () => {
      transfer = undefined;
      const data = { type:"status", ...await status() };
      for (const client of await self.clients.matchAll()) client.postMessage(data);
    }));
  }
  if (msg.type === "status") event.waitUntil(status().then((s) => event.source && event.source.postMessage({ type: "status", ...s })));
});

async function status() {
  const c = await caches.open(PRECACHE);
  const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
  const all = [...SHELL, ...ASSETS];
  const bytes = ASSETS.reduce((n, url, i) => n + (have.has(url) ? 0 : assetBytes[i]), 0);
  return { version: VERSION, bytes, downloading: !!transfer, cached: all.filter((u) => have.has(u)).length, total: all.length };
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    // Network first so updates show at once; the cached page when offline. Every route is the same SPA page.
    event.respondWith(fetch(req).catch(async () => (await caches.match(req, { ignoreVary: true })) || (await caches.match(BASE)) || Response.error()));
    return;
  }
  // Never record typed queries, unknown paths, signed URLs or model data as runtime keys.
  if (url.search) return;
  if (isProgram.has(url.pathname)) {
    // Hashed file names never change, so a cached copy is always right. ignoreVary: module imports send an
    // Origin header and servers answer "Vary: Origin", which would otherwise miss the copy cached at install.
    event.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); event.waitUntil(caches.open(PRECACHE).then(c => c.put(req, copy)).catch(() => {})); }
      return res;
    })));
    return;
  }
  if (url.pathname === `${BASE}sw.js`) return;
  // Private AI models are stored by the model manager only after the user agrees; never cache them here.
  if (url.pathname.startsWith(`${BASE}models/`)) return;
  if (url.pathname.startsWith(PYTHON)) {
    // The folder name holds the version, so a cached copy is always right.
    event.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); event.waitUntil(caches.open(RUNTIME).then(c => c.put(req, copy)).catch(() => {})); }
      return res;
    })));
    return;
  }
  if (!url.pathname.startsWith(BASE + "pdfjs/") && !url.pathname.startsWith(BASE + "licenses/")) return;
  // Only public PDF resources and licence notices belong in this cache.
  event.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); void caches.open(RUNTIME).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  }).catch(async () => (await caches.match(req, { ignoreVary: true })) || Response.error()));
});
