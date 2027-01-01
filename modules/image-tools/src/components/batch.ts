import { beginToolOperation } from "@platform/core";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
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

/** For tools that only read headers (dimensions, metadata): any recognised image will do, whatever its size. */
export function checkReadable(f: LoadedFile): void {
  if (!f.info) throw new ImageError(`${f.file.name} is not an image these tools can read, or its header is damaged.`);
}

// File read errors describe the source itself, so editing options must preserve them.
function resetResult(item: BatchItem): BatchItem {
  return item.loaded ? { ...item, status: "ready", result: undefined, error: undefined } : item;
}

/** Process one file at a time. Settings contain the input values and immutable option objects used by the encoder. */
export function useBatch(settings: readonly unknown[], check: (f: LoadedFile) => void = checkDecodable) {
  const [items, setItemsState] = useState<BatchItem[]>([]);
  const list = useRef<BatchItem[]>([]);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const activeJob = useRef<{ settings: readonly unknown[]; stopped: boolean } | null>(null);

  const commit = useCallback((next: BatchItem[]) => {
    list.current = next;
    setItemsState(next);
  }, []);
  const update = useCallback((id: number, patch: Partial<BatchItem>) => commit(list.current.map((i) => (i.id === id ? { ...i, ...patch } : i))), [commit]);

  const invalidate = useCallback((next: BatchItem[]) => {
    activeJob.current = null;
    setRunning(false);
    commit(next);
  }, [commit]);

  // Revoke both finished outputs and any in-flight encoder before the edited controls paint.
  useLayoutEffect(() => {
    const previous = activeJob.current?.settings;
    if (!previous || (previous.length === settings.length && previous.every((v, i) => Object.is(v, settings[i])))) return;
    invalidate(list.current.map(resetResult));
  }, [settings, invalidate]);
  useLayoutEffect(() => () => { activeJob.current = null; }, []);

  const add = useCallback(
    (files: File[]) => {
      const room = MAX_BATCH - list.current.length;
      setNotice(files.length > room ? `Only ${MAX_BATCH} files can be processed at once. ${files.length - Math.max(room, 0)} were not added.` : null);
      const fresh = files.slice(0, Math.max(room, 0)).map((file) => ({ id: ++ids, file, status: "loading" as const }));
      if (!fresh.length) return;
      // An expanded selection needs a new run before a ZIP or handoff can represent it.
      invalidate([...list.current.map(resetResult), ...fresh]);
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
    [check, invalidate, update],
  );

  // Each file is processed independently. Removing one keeps its siblings' valid outputs.
  const remove = (id: number) => commit(list.current.filter((i) => i.id !== id));
  const clear = () => {
    invalidate([]);
    setNotice(null);
  };

  /** Runs `op` for every readable item, one at a time. Earlier results are replaced. */
  const run = async (op: (f: LoadedFile) => Promise<BatchResult>) => {
    const operation = beginToolOperation();
    const job = { settings, stopped: false };
    activeJob.current = job;
    setRunning(true);
    const todo = list.current.filter((i) => i.loaded);
    commit(list.current.map(resetResult));
    for (const it of todo) {
      if (job.stopped) break;
      update(it.id, { status: "working", error: undefined, result: undefined });
      try {
        const result = await op(it.loaded!);
        if (activeJob.current !== job) return;
        // Two inputs can map to the same output name (photo.heic and photo.jpg → photo.jpg): number the later one.
        const taken = list.current.filter((i) => i.id !== it.id && i.result).map((i) => i.result!.name);
        result.name = uniqueNames([...taken, result.name]).at(-1)!;
        update(it.id, { status: "done", result });
      } catch (e) {
        if (activeJob.current !== job) return;
        update(it.id, { status: "error", error: errorMessage(e) });
      }
    }
    setRunning(false);
    // One terminal event per explicit run, never per file or during preview.
    // Ignore cancelled batches and files removed or superseded while running.
    if (job.stopped || !todo.length || activeJob.current !== job) return;
    const current = list.current.filter(i => i.loaded);
    if (current.length !== todo.length) return;
    const complete = current.every(({ result }) => {
      if (!result?.blob.size) return false;
      const { targetBytes, minimumBytes } = result.compression ?? {};
      return (targetBytes === undefined || result.blob.size <= targetBytes)
        && (minimumBytes === undefined || result.blob.size >= minimumBytes);
    });
    if (complete) operation.success();
    else operation.failure();
  };
  const cancel = () => {
    if (activeJob.current) activeJob.current.stopped = true;
  };

  const results = useMemo(() => items.filter((i) => i.result).map((i) => i.result!), [items]);
  const readable = items.filter((i) => i.loaded);
  return { items, readable, add, remove, clear, run, cancel, running, results, notice, update };
}
