import { zipSync } from "fflate";
import { uniqueNames } from "../engine";

/**
 * Packs files into a ZIP in the browser. Images are already compressed, so entries are stored
 * (level 0): faster, and deflating them would barely shrink anything.
 */
export async function makeZip(files: readonly { name: string; blob: Blob }[]): Promise<Blob> {
  const names = uniqueNames(files.map((f) => f.name));
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (let i = 0; i < files.length; i++) entries[names[i]] = [new Uint8Array(await files[i].blob.arrayBuffer()), { level: 0 }];
  return new Blob([zipSync(entries) as BlobPart], { type: "application/zip" });
}
