import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@platform/ui";
import { detect, unsupportedReason } from "../capability";
import { browserEnv, formatBytes, remove, removeAll, status, type PackStatus } from "../manager";
import { PACKS } from "../models";

/** Private AI models: what this device supports, what is stored, and buttons to remove it. */
export default function ModelManager() {
  const caps = useMemo(() => detect(), []);
  const env = useMemo(() => browserEnv(), []);
  const blocked = unsupportedReason(caps);
  const [list, setList] = useState<PackStatus[] | null>(null);
  const [msg, setMsg] = useState("");
  const [quota, setQuota] = useState<{ usage?: number; quota?: number } | null>(null);

  const refresh = useCallback(async () => {
    if (blocked) return;
    setList(await status(env, caps));
    setQuota(await env.estimate?.().catch(() => null) ?? null);
  }, [env, caps, blocked]);
  useEffect(() => { void refresh(); }, [refresh]);

  const stored = list?.reduce((n, s) => n + s.stored, 0) ?? 0;
  const yes = (b: boolean) => (b ? "Yes" : "No");

  return (
    <div className="space-y-4">
      <section aria-label="This device" className="space-y-2 rounded-2xl border bg-card p-4 text-sm">
        <h2 className="font-semibold">This device</h2>
        <ul className="grid gap-1 sm:grid-cols-2">
          <li>WebAssembly: {yes(caps.wasm)}</li>
          <li>Faster engine (WebAssembly SIMD): {yes(caps.simd)}</li>
          <li>Background workers: {yes(caps.workers)}</li>
          <li>Can store models: {yes(caps.storage)}</li>
          <li>Memory reported: {caps.memoryGb === null ? "not reported by this browser" : `about ${caps.memoryGb} GB`}</li>
          {quota?.quota !== undefined && <li>Storage this site may use: about {formatBytes(quota.quota)}</li>}
        </ul>
        {blocked && <p role="alert" className="font-medium text-destructive">{blocked}</p>}
      </section>
      {list && (
        <section aria-label="Stored models" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 className="font-semibold">Models ({formatBytes(stored)} stored)</h2>
          <p className="text-sm text-muted-foreground">Models download only when a tool asks and you agree. They are files from this site, checked against a fixed SHA-256 fingerprint, and are used only on this device.</p>
          <ul className="space-y-2">
            {list.map((s) => (
              <li key={s.pack.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                <div>
                  <p className="font-medium">{s.pack.name}</p>
                  <p className="text-muted-foreground">{s.installed ? `Stored, ${formatBytes(s.size)}` : s.stored ? `Partly stored, ${formatBytes(s.stored)} of ${formatBytes(s.size)}` : `Not downloaded (${formatBytes(s.size)})`}. {s.pack.purpose}</p>
                  <p className="text-xs text-muted-foreground">Licence: {s.pack.licence}. Source: {s.pack.source}.</p>
                </div>
                {s.stored > 0 && (
                  <Button onClick={() => void remove(env, s.pack, list.filter((o) => o.stored > 0).map((o) => o.pack)).then(refresh).then(() => setMsg(`Removed ${s.pack.name}.`))}>
                    Remove {s.pack.name}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {stored > 0 && <Button onClick={() => void removeAll(env).then(refresh).then(() => setMsg("Removed every model."))}>Remove all models</Button>}
          <p className="text-sm" aria-live="polite">{msg}</p>
        </section>
      )}
      <p className="text-xs text-muted-foreground">Available on this device: {PACKS.length} downloadable models for text recognition. Speech-to-text, background removal and image upscaling are not offered yet: no model with a licence and size we can ship has been added.</p>
    </div>
  );
}
