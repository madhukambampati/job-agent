import { beginToolOperation } from "@platform/core";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@platform/ui";

export interface Line { kind: "log" | "warn" | "error" | "info"; text: string }

declare const __TOOLKIT_RUNNER_DOC__: string;
const TIMEOUT_MS = 3000;
const sandboxUrl = () => `${import.meta.env.BASE_URL ?? "/"}sandbox/runner/`;

/**
 * JavaScript editor whose code runs in an isolated sandbox: a sandboxed iframe with an opaque origin
 * (no access to this site's storage or pages) and a worker inside it with no network. A run is
 * stopped after 3 seconds by destroying the sandbox (D-054).
 */
export function Playground({ initial = "", label = "Code playground", expected, onPass }: { initial?: string; label?: string; expected?: string; onPass?: () => void }) {
  const uid = useId();
  const [code, setCode] = useState(initial);
  const [out, setOut] = useState<Line[]>([]);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [frameKey, setFrameKey] = useState(0);
  const [embedded, setEmbedded] = useState(() => !navigator.onLine);
  // Reading a lesson should not fetch a separate runner document. Offline
  // loads keep using the bundled sandbox, including when the connection
  // drops between opening a lesson and starting the first exercise.
  const [started, setStarted] = useState(false);
  const prepare = () => {
    if (started) return;
    if (!navigator.onLine) setEmbedded(true);
    setStarted(true);
  };
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const pending = useRef<{ id: number; code: string } | null>(null);
  const runId = useRef(0);
  const operation = useRef<ReturnType<typeof beginToolOperation> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lines = useRef<Line[]>([]);

  const finish = (msg: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setRunning(false);
    const attempt = operation.current;
    operation.current = null;
    if (attempt && msg !== "Stopped.") {
      if (msg || lines.current.some(line => line.kind === "error")) attempt.failure();
      else if (lines.current.length) attempt.success();
    }
    if (expected !== undefined && !msg) {
      const got = lines.current.filter((l) => l.kind !== "error").map((l) => l.text).join("\n").trim();
      const pass = got === expected.trim() && !lines.current.some((l) => l.kind === "error");
      setStatus(pass ? "Correct: the output matches." : "The output doesn't match the expected output yet.");
      if (pass) onPass?.();
    } else setStatus(msg || "Finished.");
  };

  const reset = () => {
    runId.current++;
    pending.current = null;
    ready.current = false;
    if (!navigator.onLine) setEmbedded(true);
    setStarted(false);
    setFrameKey(k => k + 1);
  };
  const execute = (job: { id: number; code: string }) => {
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    timer.current = setTimeout(() => {
      reset();
      finish(`Stopped after ${TIMEOUT_MS / 1000} seconds. Check for an endless loop.`);
    }, TIMEOUT_MS);
    frame.current!.contentWindow!.postMessage({ type: "run", ...job }, "*");
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const d = e.data as { type?: string; id?: number; level?: string; text?: string };
      if (d.type === "ready") {
        ready.current = true;
        if (pending.current?.id === runId.current) execute(pending.current);
        return;
      }
      if (d.id !== runId.current) return;
      if (d.type === "log" || d.type === "error") {
        const kind: Line["kind"] = d.type === "error" || d.level === "error" ? "error" : d.level === "warn" ? "warn" : "log";
        lines.current = [...lines.current, { kind, text: String(d.text ?? "") }];
        setOut(lines.current);
      } else if (d.type === "done") finish("");
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expected]);

  const run = () => {
    if (running) return;
    if (code.length > 100_000) { setStatus("Use at most 100,000 characters."); return; }
    operation.current = expected === undefined && code.trim() ? beginToolOperation() : null;
    const job = { id: ++runId.current, code };
    lines.current = [];
    setOut([]);
    setStatus("Running…");
    setRunning(true);
    if (ready.current && frame.current?.contentWindow) execute(job);
    else {
      pending.current = job;
      prepare();
      // Only start the execution timeout after the sandbox signals ready.
      timer.current = setTimeout(() => {
        reset();
        setEmbedded(true);
        finish("The code runner could not start. Try Run again.");
      }, TIMEOUT_MS);
    }
  };
  const stop = () => { reset(); finish("Stopped."); };
  const resetCode = () => {
    if (running) stop();
    setCode(initial);
    setOut([]);
    setStatus("");
  };

  return (
    <section aria-label={label} className="space-y-2 rounded-2xl border bg-card p-4">
      <label className="block text-xs font-medium text-muted-foreground" htmlFor={`${uid}-code`}>JavaScript code</label>
      <textarea id={`${uid}-code`} spellCheck={false} className="h-48 w-full rounded-lg border bg-background p-2 font-mono text-sm" value={code}
        onFocus={prepare}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); }
          if (e.key === "Tab" && !e.shiftKey && !e.altKey) { e.preventDefault(); const t = e.currentTarget, s = t.selectionStart; setCode(code.slice(0, s) + "  " + code.slice(t.selectionEnd)); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 2; }); }
        }} />
      <p className="text-xs text-muted-foreground">Tab inserts spaces; press Escape then Tab to move on. Ctrl+Enter runs.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={run} disabled={running}>Run</Button>
        <Button onClick={stop} disabled={!running}>Stop</Button>
        <Button variant="ghost" onClick={resetCode}>Reset code</Button>
      </div>
      <div role="log" aria-label="Output" className="max-h-60 min-h-16 overflow-auto rounded-lg border bg-background p-2 font-mono text-sm">
        {out.length === 0 ? <span className="text-muted-foreground">Output appears here.</span> : out.map((l, i) => <div key={i} className={l.kind === "error" ? "text-destructive" : l.kind === "warn" ? "text-amber-700 dark:text-amber-400" : ""}>{l.text}</div>)}
      </div>
      <p role="status" className="text-sm">{status}</p>
      {expected !== undefined && <details className="text-sm"><summary className="cursor-pointer">Expected output</summary><pre className="mt-1 whitespace-pre-wrap rounded border bg-background p-2 font-mono">{expected}</pre></details>}
      {(started || embedded) && <iframe key={frameKey} ref={frame} title="Code sandbox" sandbox="allow-scripts" src={embedded ? undefined : sandboxUrl()} srcDoc={embedded ? __TOOLKIT_RUNNER_DOC__ : undefined} className="hidden" />}
    </section>
  );
}
