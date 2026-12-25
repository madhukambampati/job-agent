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

export function loadSignatureFonts(): Promise<boolean[]> {
  // On the first visit these fonts can start loading before the service worker
  // controls the tab. Ask it to cache the same three static assets when ready.
  if (!loads.size) {
    try {
      const sw = navigator.serviceWorker;
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      if (sw && !sw.controller && !saveData) {
        const urls = faces.map(face => new URL(face.url, location.href).pathname);
        void sw.ready.then(reg => reg.active?.postMessage({ type: "warm", urls })).catch(() => {});
      }
    } catch { /* Service workers may be unavailable in sandboxed contexts. */ }
  }
  return Promise.all(faces.map(({ family, url }) => {
    const promise = loads.get(family) ?? register(family, url).catch(() => {
      loads.delete(family);
      return false;
    });
    loads.set(family, promise);
    return promise;
  }));
}
