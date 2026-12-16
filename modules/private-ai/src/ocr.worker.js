// Keep this a classic worker served as its own asset. A blob entry point would
// inherit the document's CSP, which deliberately forbids WebAssembly compilation.
// Tesseract 7 sends corePath in its first load message. Import only the local
// blob assembled from verified bytes in createOcr, then forward that message
// once to the newly registered Tesseract listener.
self.addEventListener("message", ({ data }) => {
  const url = data?.payload?.options?.corePath;
  const prefix = `blob:${self.location.origin}/`;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (data?.action !== "load" || typeof url !== "string" || !url.startsWith(prefix) || !uuid.test(url.slice(prefix.length))) {
    throw new Error("Invalid local OCR engine.");
  }
  importScripts(url);
  self.dispatchEvent(new MessageEvent("message", { data }));
}, { once: true });
