import { beginToolOperation } from "@platform/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Field, inputClass, OutputFile } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { CodeBox } from "../CodeBox";
import { QUERIES, resultCsv, SAMPLE, type SqlResult, type TableInfo } from "./engine";

interface Reply { id: number; tables?: TableInfo[]; results?: SqlResult[]; changed?: number; error?: string; failed?: string; bytes?: Uint8Array }
const MAX_DB = 100 * 1024 * 1024;

export default function SqlPlayground() {
  const [sql, setSql] = useState(QUERIES[2]!.sql);
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [results, setResults] = useState<SqlResult[]>([]);
  const [status, setStatus] = useState("Starting…");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<Blob>();
  const [name, setName] = useState("Practice shop (invented data)");
  const worker = useRef<Worker | null>(null);
  const waiting = useRef(new Map<number, (r: Reply) => void>());
  const next = useRef(0);

  const start = useCallback(() => {
    worker.current?.terminate();
    waiting.current.forEach(f => f({ id: 0, failed: "stopped" }));
    waiting.current.clear();
    const w = new Worker(new URL("./sql.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<Reply>) => { waiting.current.get(e.data.id)?.(e.data); waiting.current.delete(e.data.id); };
    w.onerror = () => { waiting.current.forEach(f => f({ id: 0, failed: "This browser couldn't start the database." })); waiting.current.clear(); };
    worker.current = w;
  }, []);
  const send = useCallback((message: object) => new Promise<Reply>(resolve => {
    const id = next.current++;
    waiting.current.set(id, resolve);
    worker.current!.postMessage({ ...message, id });
  }), []);
  const open = useCallback(async (label: string, message: object) => {
    setBusy(true); setError(""); setResults([]); setSaved(undefined);
    const r = await send({ type: "open", ...message });
    if (r.failed === "stopped") return false;
    setBusy(false);
    if (r.failed) { setError(/not a database|malformed|encrypted/i.test(r.failed) ? "This isn't a SQLite database, or it is encrypted." : r.failed); setStatus(""); return false; }
    setTables(r.tables!); setName(label); setReady(true); setStatus("Ready.");
    return true;
  }, [send]);
  useEffect(() => {
    const queue = waiting.current;
    // Stop an unfinished first load before WebKit cancels the SQLite download.
    // An interrupted page restored from the back/forward cache must start again.
    const dispose = () => {
      worker.current?.terminate();
      worker.current = null;
      queue.clear();
    };
    const boot = () => {
      start();
      window.addEventListener("beforeunload", interrupt);
      void open("Practice shop (invented data)", { sql: SAMPLE }).finally(() => {
        window.removeEventListener("beforeunload", interrupt);
      });
    };
    const interrupt = (event: BeforeUnloadEvent) => {
      if (event.defaultPrevented) return;
      dispose();
      window.addEventListener("pageshow", boot, { once: true });
    };
    boot();
    return () => {
      window.removeEventListener("beforeunload", interrupt);
      window.removeEventListener("pageshow", boot);
      dispose();
    };
  }, [start, open]);

  const run = async () => {
    if (busy || !ready || !sql.trim()) return;
    const operation = beginToolOperation();
    setBusy(true); setError(""); setResults([]); setSaved(undefined); setStatus("Running…");
    const t = performance.now(), r = await send({ type: "run", sql });
    if (r.failed === "stopped") return;
    setBusy(false);
    if (r.failed) { operation.failure(); setError(r.failed); setStatus(""); return; }
    if (r.error) operation.failure();
    else if (r.results?.length || r.changed) operation.success();
    setResults(r.results!); setTables(r.tables!); setError(r.error ?? "");
    setStatus(`${r.error ? "Stopped at an error" : "Done"} in ${((performance.now() - t) / 1000).toFixed(2)} seconds.${r.changed ? ` ${r.changed.toLocaleString("en")} row${r.changed === 1 ? "" : "s"} changed.` : ""}`);
  };
  const stop = () => { start(); void open("Practice shop (invented data)", { sql: SAMPLE }).then(ok => { if (ok) setStatus("Stopped. The practice data was loaded again."); }); };
  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (f.size > MAX_DB) { setError("This database is larger than 100 MB."); return; }
    await open(f.name, { bytes: await f.arrayBuffer() });
  };
  const save = async () => { const r = await send({ type: "export" }); if (r.bytes) setSaved(new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: "application/vnd.sqlite3" })); };

  return <div className="space-y-5">
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3 rounded-2xl border bg-card p-4">
        <Field label="Start from an example">
          {p => <select {...p} className={inputClass} value="" onChange={e => { const q = QUERIES[Number(e.target.value)]; if (q) setSql(q.sql); }}><option value="">Choose an example…</option>{QUERIES.map((q, i) => <option key={q.name} value={i}>{q.name}</option>)}</select>}
        </Field>
        <CodeBox label="SQL" value={sql} onChange={setSql} onRun={() => void run()} indent="  " />
        <div className="flex flex-wrap gap-2"><Button variant="primary" disabled={busy || !ready || !sql.trim()} onClick={() => void run()}>Run</Button><Button disabled={!busy || !ready} onClick={stop}>Stop</Button></div>
        <p role="status" className="text-sm">{status}</p>
        {error && <p role="alert" className="text-sm font-medium break-words text-destructive">{error}</p>}
      </div>
      <section aria-label="Tables" className="min-w-0 space-y-2 rounded-2xl border bg-card p-4">
        <h2 className="font-semibold">Tables</h2>
        <p className="text-sm break-words text-muted-foreground">{name}</p>
        {tables.length ? <ul className="max-h-72 space-y-2 overflow-y-auto text-sm" tabIndex={0} aria-label="Tables and columns">{tables.map(t => <li key={t.name}><span className="font-mono font-semibold break-words">{t.name}</span>{t.type === "view" ? " (view)" : ""}<ul className="ps-3 text-muted-foreground">{t.columns.map(([c, type]) => <li key={c} className="font-mono text-xs break-words">{c} {type.toLowerCase()}</li>)}</ul></li>)}</ul> : <p className="text-sm">No tables yet. Create one with CREATE TABLE.</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void open("Practice shop (invented data)", { sql: SAMPLE })}>Reset practice data</Button>
          <Button disabled={busy} onClick={() => void open("Empty database", {})}>Empty database</Button>
          <Button disabled={busy || !ready} onClick={() => void save()}>Save database</Button>
        </div>
        {saved && <OutputFile name="database.sqlite" blob={saved} />}
      </section>
    </div>
    {results.map((r, i) => <Result key={i} result={r} n={results.length > 1 ? i + 1 : 0} />)}
    <details className="rounded-2xl border bg-card p-4"><summary className="cursor-pointer text-sm font-medium">Open your own SQLite file</summary><div className="mt-3"><FilePicker multiple={false} accept=".sqlite,.sqlite3,.db,.db3" label="Choose a SQLite database" hint="Up to 100 MB. It opens as a copy; your file isn't changed or uploaded." disabled={busy} onFiles={f => void load(f)} /></div></details>
  </div>;
}

function Result({ result: r, n }: { result: SqlResult; n: number }) {
  const [csv, setCsv] = useState<Blob>();
  return <section aria-label={n ? `Result ${n}` : "Result"} className="min-w-0 space-y-2 rounded-2xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{n ? `Result ${n}` : "Result"}: {r.total.toLocaleString("en")} row{r.total === 1 ? "" : "s"}</h2>{r.rows.length > 0 && <Button onClick={() => setCsv(new Blob([resultCsv(r)], { type: "text/csv" }))}>Save as CSV</Button>}</div>
    {csv && <OutputFile name={n ? `result-${n}.csv` : "result.csv"} blob={csv} />}
    <div className="max-h-96 max-w-full overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label="Rows">
      <table className="w-full text-sm"><thead className="sticky top-0 bg-muted"><tr>{r.columns.map((c, i) => <th key={i} scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">{c}</th>)}</tr></thead>
        <tbody>{r.rows.map((row, i) => <tr key={i} className="border-t">{row.map((v, j) => <td key={j} className={`max-w-xs px-3 py-1.5 break-words ${typeof v === "number" ? "text-end tabular-nums" : ""}`}>{v === null ? <span className="text-muted-foreground italic">NULL</span> : String(v)}</td>)}</tr>)}</tbody></table>
    </div>
    {r.total > r.rows.length && <p className="text-sm text-muted-foreground">Only the first {r.rows.length.toLocaleString("en")} rows are shown and saved. Add LIMIT and OFFSET to see others.</p>}
  </section>;
}
