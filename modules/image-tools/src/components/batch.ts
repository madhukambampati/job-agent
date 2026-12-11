import { useCallback, useRef, useState } from "react";
import { uniqueNames } from "../engine";
import { checkDecodable, ImageError, loadFile, type LoadedFile } from "../browser/decode";

export const MAX_BATCH = 100;

export interface BatchResult {
  blob: Blob;
  name: string;
  width?: number;
  height?: number;
  /** Shown under the result, e.g. "Kept the original: it was already smaller." */
  note?: string;
  /** Actual compression accounting; the original remains in memory for recovery/download. */
  compression?: { original: File; targetBytes?: number; minimumBytes?: number };
}

export interface BatchItem {
  id: number;
  file: File;
  loaded?: LoadedFile;
  status: "loading" | "ready" | "working" | "done" | "error";
  error?: string;
  result?: BatchResult;
}

let ids = 0;
export const errorMessage = (e: unknown) => (e instanceof ImageError ? e.message : e instanceof Error ? `Something went wrong: ${e.message}` : "Something went wrong.");

/**
 * Holds a list of chosen files, reads them, and runs one operation over them one at a time (to bound
 * memory use). Files the tools can't read (not an image, damaged, too many pixels) are flagged as soon
 * as they are added, not when the operation runs.
 */
/** For tools that only read headers (dimensions, metadata): any recognised image will do, whatever its size. */
export function checkReadable(f: LoadedFile): void {
  if (!f.info) throw new ImageError(`${f.file.name} is not an image these tools can read, or its header is damaged.`);
}

export function useBatch(multiple = true, check: (f: LoadedFile) => void = checkDecodable) {
  const [items, setItemsState] = useState<BatchItem[]>([]);
  const list = useRef<BatchItem[]>([]);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const cancelled = useRef(false);

  const commit = useCallback((next: BatchItem[]) => {
    list.current = next;
    setItemsState(next);
  }, []);
  const update = useCallback((id: number, patch: Partial<BatchItem>) => commit(list.current.map((i) => (i.id === id ? { ...i, ...patch } : i))), [commit]);

  const add = useCallback(
    (files: File[]) => {
      const base = multiple ? list.current : [];
      const room = multiple ? MAX_BATCH - base.length : 1;
      setNotice(files.length > room ? `Only ${MAX_BATCH} files can be processed at once. ${files.length - Math.max(room, 0)} were not added.` : null);
      const fresh = files.slice(0, Math.max(room, 0)).map((file) => ({ id: ++ids, file, status: "loading" as const }));
      commit([...base, ...fresh]);
      for (const it of fresh) {
        loadFile(it.file).then(
          (loaded) => {
            try {
              check(loaded);
              update(it.id, { loaded, status: "ready" });
            } catch (e) {
              update(it.id, { status: "error", error: errorMessage(e) });
            }
          },
          (e) => update(it.id, { status: "error", error: errorMessage(e) }),
        );
      }
    },
    [multiple, check, commit, update],
  );

  const remove = (id: number) => commit(list.current.filter((i) => i.id !== id));
  const clear = () => {
    commit([]);
    setNotice(null);
  };

  /** Runs `op` for every readable item, one at a time. Earlier results are replaced. */
  const run = async (op: (f: LoadedFile) => Promise<BatchResult>) => {
    cancelled.current = false;
    setRunning(true);
    const todo = list.current.filter((i) => i.loaded);
    commit(list.current.map((i) => (i.loaded ? { ...i, result: undefined, error: undefined } : i)));
    for (const it of todo) {
      if (cancelled.current) break;
      update(it.id, { status: "working", error: undefined, result: undefined });
      try {
        const result = await op(it.loaded!);
        // Two inputs can map to the same output name (photo.heic and photo.jpg → photo.jpg): number the later one.
        const taken = list.current.filter((i) => i.id !== it.id && i.result).map((i) => i.result!.name);
        result.name = uniqueNames([...taken, result.name]).at(-1)!;
        update(it.id, { status: "done", result });
      } catch (e) {
        update(it.id, { status: "error", error: errorMessage(e) });
      }
    }
    setRunning(false);
  };
  const cancel = () => {
    cancelled.current = true;
  };

  const results = items.filter((i) => i.result).map((i) => i.result!);
  const readable = items.filter((i) => i.loaded);
  return { items, readable, add, remove, clear, run, cancel, running, results, notice, update };
}
