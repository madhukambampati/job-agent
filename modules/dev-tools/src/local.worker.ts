import type { Input, Values } from "./specs";
import { csvResult, checksumResult } from "./local-operations";

// Never marshal raw exceptions or the input back to the caller.
self.onmessage = async ({ data }: MessageEvent<{ id: string; input: Input; values: Values }>) => {
  const { id, input, values } = data;
  if (id !== "file-checksum" && id !== "csv-to-json") return;
  try {
    self.postMessage(await (id === "csv-to-json" ? csvResult : checksumResult)(input, values));
  } catch (e) {
    self.postMessage({ error: id === "csv-to-json" && e instanceof Error ? e.message : "Could not compute the checksum. Try a smaller file." });
  }
};
