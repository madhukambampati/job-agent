import greatVibes from "@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff2?url";
import caveat from "@fontsource/caveat/files/caveat-latin-400-normal.woff2?url";
import pacifico from "@fontsource/pacifico/files/pacifico-latin-400-normal.woff2?url";

const faces = [
  { family: "Great Vibes", url: greatVibes },
  { family: "Caveat", url: caveat },
  { family: "Pacifico", url: pacifico },
];
export const signatureFonts: readonly string[] = faces.map(face => face.family);

// Cache requests as well as loaded faces. A failed face can retry on the next visit.
const loads = new Map<string, Promise<boolean>>();
async function register(family: string, url: string) {
  const font = await new FontFace(family, `url("${url}")`).load();
  document.fonts.add(font);
  return true;
}

// The worker caches these fonts with the Sign PDF chunk on first install.
// Also warm them on later visits through an already controlled tab. Only
// start a document font request when the editor has a PDF to sign.
export function prepareOfflineStyles() {
  try {
    const controller = navigator.serviceWorker?.controller;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (controller && navigator.onLine && !saveData) {
      const urls = faces.map(face => new URL(face.url, location.href).pathname);
      controller.postMessage({ type: "warm", urls });
    }
  } catch { /* Service workers may be unavailable in sandboxed contexts. */ }
}

export function loadSignatureFonts(): Promise<boolean[]> {
  return Promise.all(faces.map(({ family, url }) => {
    const promise = loads.get(family) ?? register(family, url).catch(() => {
      loads.delete(family);
      return false;
    });
    loads.set(family, promise);
    return promise;
  }));
}
