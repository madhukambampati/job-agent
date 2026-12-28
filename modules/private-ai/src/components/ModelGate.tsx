import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@platform/ui";
import { detect, unsupportedReason, type Capabilities } from "../capability";
import { browserEnv, filesFor, formatBytes, install, missingFiles, ModelError, type Env } from "../manager";
import type { ModelPack } from "../models";

export interface ModelsState {
  env: Env;
  caps: Capabilities;
  ready: boolean;
}

/**
 * Shows what a tool needs to download (each model's size, licence and source) and downloads it
 * only when the user presses the button. Renders its children once everything is stored and
 * checked. Nothing is downloaded on page load.
 */
export function ModelGate({ packs, children }: { packs: ModelPack[]; children: (s: ModelsState) => ReactNode }) {
  const caps = useMemo(() => detect(), []);
  const env = useMemo(() => (typeof window === "undefined" ? null : browserEnv()), []);
  const blocked = unsupportedReason(caps);
  const key = packs.map((p) => p.id).join("+");
  const [missing, setMissing] = useState<{ pack: ModelPack; bytes: number }[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const check = useCallback(async () => {
    if (!env || blocked) return;
    const out: { pack: ModelPack; bytes: number }[] = [];
    for (const p of packs) {
      const m = await missingFiles(env, p, caps);
      if (m.length) out.push({ pack: p, bytes: m.reduce((n, f) => n + f.bytes, 0) });
    }
    setMissing(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [env, blocked, key, caps]);

  useEffect(() => { setMissing(null); void check().catch((e) => setError(String(e))); }, [check]);
  useEffect(() => () => abort.current?.abort(), []);

  if (blocked) return <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">{blocked}</p>;
  if (!env || missing === null) return <p className="text-sm text-muted-foreground">Checking which models are on this device…</p>;
  if (missing.length === 0) return <>{children({ env, caps, ready: true })}</>;
  if (declined) return <section aria-label="Model download declined" className="space-y-3 rounded-2xl border bg-card p-4">
    <p role="status">No models were downloaded. This tool needs the listed models before it can recognise text.</p>
    <Button onClick={() => setDeclined(false)}>Review download details</Button>
  </section>;

  const total = missing.reduce((n, m) => n + m.bytes, 0);
  const start = async () => {
    // Notify the offline shell only after consent. Never include file or language data.
    window.dispatchEvent(new Event("toolkit:model-download"));
    setError(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    let base = 0;
    setProgress({ done: 0, total });
    try {
      for (const m of missing) {
        await install(env, m.pack, caps, { signal: ctrl.signal, onProgress: (p) => setProgress({ done: base + p.done, total }) });
        base += m.bytes;
      }
      await check();
    } catch (e) {
      setError(e instanceof ModelError || e instanceof Error ? e.message : String(e));
      await check();
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  return (
    <section aria-label="Download the model" className="space-y-3 rounded-2xl border bg-card p-4">
      <h2 className="font-semibold">This tool needs a one-time download</h2>
      <p className="text-sm text-muted-foreground">
        The recognition runs on this device, so it needs the files below. They come from this site, are checked against a fixed fingerprint (SHA-256), and are cached in this browser. You can remove them on the Private AI models page. Clearing site data may require another download. Your own files are never uploaded.
      </p>
      <ul className="space-y-2 text-sm">
        {missing.map(({ pack, bytes }) => (
          <li key={pack.id} className="rounded-xl border p-3">
            <p className="font-medium">{pack.name}: {formatBytes(bytes)}</p>
            <p className="text-muted-foreground">{pack.purpose}</p>
            <p className="text-xs text-muted-foreground">Licence: {pack.licence}. Source: {pack.source}. Files: {filesFor(pack, caps).map((f) => f.path.split("/").pop()).join(", ")}.</p>
          </li>
        ))}
      </ul>
      <p className="text-sm font-medium">Download size: {formatBytes(total)}. On a metered connection, consider waiting for Wi-Fi.</p>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {progress ? (
        <div className="space-y-2">
          <progress className="w-full" max={progress.total} value={progress.done} aria-label="Download progress" />
          <p className="text-sm" aria-live="polite">Downloaded {formatBytes(progress.done)} of {formatBytes(progress.total)}.</p>
          <Button onClick={() => abort.current?.abort()}>Cancel download</Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void start()}>Download {formatBytes(total)} and continue</Button>
          <Button onClick={() => setDeclined(true)}>Not now</Button>
        </div>
      )}
    </section>
  );
}
