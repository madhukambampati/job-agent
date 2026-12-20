import { makeZip } from "./zip";

self.onmessage = async ({ data }: MessageEvent<{ name: string; blob: File }[]>) => {
  try {
    self.postMessage({ blob: await makeZip(data) });
  } catch {
    self.postMessage({ error: "Could not read these files. Choose them again or try a smaller batch." });
  }
};
