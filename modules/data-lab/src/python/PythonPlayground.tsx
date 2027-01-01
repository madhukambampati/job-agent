import { beginToolOperation } from "@platform/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { CodeBox } from "../CodeBox";
import { DATA_FILES, DOWNLOAD_MB, PYODIDE_PATH, PYTHON_VERSION, SCRIPT_FILES } from "./files";
import workerUrl from "./python.worker.js?url&no-inline";
import { EXAMPLES } from "./examples";

type Line = [kind: "out" | "err", text: string];
type State = "off" | "loading" | "ready" | "running";
type Message = { type: "ready" | "done" | "limit" } | { type: "failed" | "error"; text: string } | { type: "out"; lines: Line[] };

/** Fetches every runtime file through the page, so the offline cache keeps them too. */
async function runtimeFiles(base: string, onProgress: (done: number) => void): Promise<Record<string, ArrayBuffer>> {
  const files: Record<string, ArrayBuffer> = {};
  let done = 0;
  await Promise.all([...DATA_FILES, ...SCRIPT_FILES].map(async name => {
    const r = await fetch(base + name);
    if (!r.ok) throw new Error(name);
    const body = await r.arrayBuffer();
    if ((DATA_FILES as readonly string[]).includes(name)) files[name] = body;
    onProgress(++done);
  }));
  return files;
}

export default function PythonPlayground() {
  const [code, setCode] = useState(EXAMPLES[0]!.code);
  const [input, setInput] = useState("");
  const [state, setState] = useState<State>("off");
  const [status, setStatus] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const worker = useRef<Worker | null>(null);
  const files = useRef<Record<string, ArrayBuffer> | null>(null);
  const output = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const operation = useRef<ReturnType<typeof beginToolOperation> | null>(null);
  const began = useRef(0);

  const stop = useCallback(() => { worker.current?.terminate(); worker.current = null; }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); }; }, [stop]);
  useEffect(() => { const el = output.current; if (el) el.scrollTop = el.scrollHeight; }, [lines]);

  /** Starts a worker; resolves when Python is ready for code. */
  const start = async (): Promise<boolean> => {
    setState("loading");
    setStatus(files.current ? "Starting Python…" : "Downloading Python…");
    const base = new URL((import.meta.env.BASE_URL ?? "/") + PYODIDE_PATH, location.href).href;
    try {
      files.current ??= await runtimeFiles(base, n => { if (alive.current) setStatus(`Downloading Python… ${n} of ${DATA_FILES.length + SCRIPT_FILES.length} files`); });
      if (!alive.current) return false;
      setStatus("Starting Python…");
      const w = new Worker(workerUrl, { type: "module" });
      worker.current = w;
      await new Promise<void>((resolve, reject) => {
        w.onmessage = ({ data }: MessageEvent<Message>) => data.type === "ready" ? resolve() : reject(new Error("text" in data ? data.text : ""));
        w.onerror = () => reject(new Error("worker"));
        w.postMessage({ type: "start", base, files: { ...files.current } });
      });
      w.onmessage = ({ data }: MessageEvent<Message>) => {
        if (worker.current !== w) return;
        if (data.type === "done") operation.current?.success();
        if (data.type === "error" || data.type === "limit" || data.type === "failed") operation.current?.failure();
        if (data.type === "out") setLines(old => [...old, ...data.lines]);
        else if (data.type === "limit") { stop(); setState("off"); setStatus("Stopped: the program printed too much."); }
        else {
          if (data.type === "error") setLines(old => [...old, ["err", data.text]]);
          setState("ready");
          setStatus(`${data.type === "error" ? "Finished with an error" : "Finished"} in ${((performance.now() - began.current) / 1000).toFixed(2)} seconds.`);
        }
      };
      w.onerror = () => { if (worker.current === w) operation.current?.failure(); stop(); setState("off"); setStatus("Python stopped unexpectedly. It may have run out of memory. Press Run to start it again."); };
      return true;
    } catch {
      stop();
      if (alive.current) { setState("off"); setStatus(files.current ? "Python couldn't start in this browser. Update the browser and try again." : "Python couldn't be downloaded. Check your connection and try again."); }
      return false;
    }
  };

  const run = async () => {
    if (state === "loading" || state === "running") return;
    setLines([]);
    if (!worker.current && !(await start())) return;
    if (!alive.current) return;
    setState("running"); setStatus("Running…");
    began.current = performance.now();
    operation.current = beginToolOperation();
    worker.current!.postMessage({ type: "run", code, input: input === "" ? [] : input.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n") });
  };
  const cancel = () => { stop(); setState("off"); setStatus("Stopped."); };

  return <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
    <div className="min-w-0 space-y-3 rounded-2xl border bg-card p-4">
      <Field label="Start from an example">
        {p => <select {...p} className={inputClass} value="" onChange={e => { const x = EXAMPLES[Number(e.target.value)]; if (x) { setCode(x.code); setInput(x.input ?? ""); setLines([]); } }}><option value="">Choose an example…</option>{EXAMPLES.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}</select>}
      </Field>
      <CodeBox label="Python code" value={code} onChange={setCode} onRun={() => void run()} colon />
      <Field label="Input for input()" hint="One answer per line, in the order your program asks.">
        {p => <textarea {...p} rows={2} className={`${inputClass} font-mono`} value={input} spellCheck={false} onChange={e => setInput(e.target.value)} />}
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={state === "loading" || state === "running" || !code.trim()} onClick={() => void run()}>Run</Button>
        <Button disabled={state !== "running" && state !== "loading"} onClick={cancel}>Stop</Button>
      </div>
      {state === "off" && !files.current && <p className="text-sm text-muted-foreground">The first run downloads Python {PYTHON_VERSION} from this site (about {DOWNLOAD_MB} MB). After that it also works offline.</p>}
    </div>
    <section aria-label="Output" className="min-w-0 space-y-2 rounded-2xl border bg-card p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Output</h2><Button variant="ghost" disabled={!lines.length || state === "running"} onClick={() => setLines([])}>Clear</Button></div>
      <div ref={output} role="log" aria-label="Program output" tabIndex={0} className="h-80 overflow-auto rounded-lg border bg-background p-3 font-mono text-sm whitespace-pre-wrap break-words">
        {lines.length ? lines.map(([kind, text], i) => <div key={i} className={kind === "err" ? "text-destructive" : undefined}>{text || "\u00a0"}</div>) : <span className="font-sans text-muted-foreground">What your program prints appears here.</span>}
      </div>
      <p role="status" className="text-sm">{status}</p>
      <p className="text-xs text-muted-foreground">Your code runs only on this device, in a sealed worker with no internet and no access to this site's saved data. It isn't saved: copy anything you want to keep.</p>
    </section>
  </div>;
}
