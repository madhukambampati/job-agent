import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, OutputFile, SendTo, inputClass } from "@platform/ui";
import { FilePicker } from "../components/FilePicker";
import { defaults, rename, type Rules } from "../engine/rename";
import { formatBytes } from "../engine/names";

const startWorker = () => new Worker(new URL("../browser/rename.worker.ts", import.meta.url), { type: "module" });

export default function BatchRename() {
  const [files, setFiles] = useState<File[]>([]);
  const [rules, setRules] = useState(defaults);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [zip, setZip] = useState<File | null>(null);
  const job = useRef<Worker | null>(null);
  // Load the encoder with the tool so the first export can work after going offline.
  const ready = useRef<Worker | null>(null);
  useEffect(() => {
    const warm = () => {
      try {
        const worker = startWorker();
        ready.current = worker;
        worker.onerror = () => { worker.terminate(); ready.current = null; };
      } catch { /* Retry on demand and show an error if workers are unavailable. */ }
    };
    warm();
    return () => { ready.current?.terminate(); job.current?.terminate(); };
  }, []);
  const cancel = () => { job.current?.terminate(); job.current = null; setBusy(false); };
  const change = (update: Partial<Rules>) => {
    setRules({ ...rules, ...update }); setZip(null); setError("");
  };
  const add = (more: File[]) => {
    if (job.current) return;
    const next = files.concat(more);
    setZip(null);
    if (next.length > 100 || next.reduce((n, f) => n + f.size, 0) > 100 * 1024 * 1024) {
      setError("Selection not added. Choose up to 100 files and 100 MB in total.");
      return;
    }
    setError(""); setFiles(next);
  };
  let proposed: string[] = [], invalid = "";
  try { proposed = rename(files.map(f => f.name), rules); }
  catch (e) { invalid = (e as Error).message; }
  const create = () => {
    const operation = beginToolOperation();
    setError(""); setZip(null); setBusy(true);
    const fail = () => { operation.failure(); cancel(); setError("Could not create the archive. Try a smaller batch."); };
    try {
      const worker = ready.current ?? startWorker();
      ready.current = null;
      job.current = worker;
      worker.onmessage = ({ data }) => {
        if (worker !== job.current) return;
        cancel();
        if (data.error || !data.blob?.size) operation.failure();
        else operation.success();
        if (data.error) setError(data.error);
        else setZip(new File([data.blob], "renamed-files.zip", { type: "application/zip" }));
      };
      worker.onerror = () => { if (worker === job.current) fail(); };
      worker.postMessage(files.map((blob, i) => ({ name: proposed[i], blob })));
    } catch { fail(); }
  };
  const field = (key: "prefix" | "suffix" | "base" | "find" | "replace" | "start", label: string) =>
    <label className="min-w-0 space-y-1"><span>{label}</span><input className={inputClass} maxLength={key === "start" ? 7 : 100} inputMode={key === "start" ? "numeric" : "text"} disabled={!!rules.base && (key === "find" || key === "replace")} value={rules[key]} onChange={e => change({ [key]: e.target.value })} /></label>;

  return <div lang="en" className="space-y-4 text-sm">
    <FilePicker label="Choose files" accept="" disabled={busy} hint="Any file type. Up to 100 files and 100 MB in total." onFiles={add} />
    {!!files.length && <>
      <fieldset disabled={busy} className="min-w-0 space-y-4 rounded-2xl border bg-card p-4">
        <legend className="px-1 font-semibold">Naming rules</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("prefix", "Prefix")}{field("suffix", "Suffix")}
          {field("find", "Find in original name")}{field("replace", "Replace with")}
          {field("base", "New base name (optional)")}
          <p className="self-center text-muted-foreground">A new base name replaces the original name instead of applying find and replace. Extensions stay the same.</p>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={rules.numbered} onChange={e => change({ numbered: e.target.checked })} />Add sequential numbers</label>
        {rules.numbered && <div className="grid gap-3 sm:grid-cols-2">{field("start", "Start at")}
          <label className="space-y-1"><span>Minimum digits</span><select className={inputClass} value={rules.digits} onChange={e => change({ digits: e.target.value })}>{[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
        </div>}
        <Button variant="ghost" onClick={() => change(defaults)}>Reset rules</Button>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Preview · {files.length} {files.length === 1 ? "file" : "files"} · {formatBytes(files.reduce((n,f) => n + f.size, 0))}</h2>
        <Button disabled={busy} onClick={() => { setFiles([]); setZip(null); setError(""); }}>Clear files</Button></div>
      <p className="text-muted-foreground">Check the final names below. Conflicts get a number in brackets. Your originals stay unchanged.</p>
      <ul aria-label="Filename preview" className="max-h-96 divide-y overflow-auto rounded-xl border bg-card">
        {files.map((f,i) => <li key={i} className="grid grid-cols-[1fr_auto] items-center gap-x-2 p-3 sm:grid-cols-[1fr_1fr_auto]">
          <span className="break-all text-muted-foreground">{f.name}</span>
          <strong className="col-start-1 break-all sm:col-start-2">{proposed[i] || "—"}</strong>
          <Button variant="ghost" className="col-start-2 row-span-2 row-start-1 sm:col-start-3" disabled={busy} aria-label={"Remove " + f.name} onClick={() => { setFiles(files.filter((_, j) => i !== j)); setZip(null); setError(""); }}>×</Button>
        </li>)}
      </ul>
      {busy ? <div role="status">Creating ZIP… <Button onClick={cancel}>Cancel</Button></div> : <Button variant="primary" disabled={!!invalid} onClick={create}>Create ZIP</Button>}
      {zip && <><OutputFile name={zip.name} blob={zip} /><SendTo files={[zip]} from="Batch File Renamer" /></>}
    </>}
    {(error || invalid) && <p role="alert" className="text-destructive">{error || invalid}</p>}
  </div>;
}
