import { beginToolOperation } from "@platform/core";
import { useRef, useState } from "react";
import { Button, downloadFile, Field, inputClass, OutputFile, useToolText } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { baseName, isLocked, lockFile, MAX_LOCK, MAX_UNZIP, unlockFile } from "./engine";

const size = (n: number) => n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1000).toFixed(1)} KB` : `${(n / 1e6).toFixed(1)} MB`;

export default function Archive({ mode }: { mode: "create" | "extract" | "lock" }) { return mode === "create" ? <Create /> : mode === "extract" ? <Extract /> : <Lock />; }

function Create() {
  const tx = useToolText();
  const [files, setFiles] = useState<File[]>([]), [name, setName] = useState("files"), [out, setOut] = useState<Blob | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const total = files.reduce((n, f) => n + f.size, 0), big = total > MAX_UNZIP;
  const change = (f: File[]) => { setFiles(f); setOut(null); setError(""); };
  const make = async () => {
    const operation = beginToolOperation();
    setBusy(true); setError("");
    try {
      const { zip } = await import("fflate"), used = new Set<string>(), entries: Record<string, [Uint8Array, { level: 0 | 6; mtime: Date }]> = {};
      for (const f of files) {
        const m = /^(.*?)(\.[^.]*)?$/s.exec(f.webkitRelativePath || f.name)!; let n = m[0]; for (let k = 2; used.has(n.toLowerCase()); k++) n = `${m[1]}-${k}${m[2] ?? ""}`; used.add(n.toLowerCase());
        const d = new Date(f.lastModified);
        // Photos, videos and archives are compressed already.
        entries[n] = [new Uint8Array(await f.arrayBuffer()), { level: /\.(jpe?g|png|webp|heic|mp[34]|m4a|webm|zip|7z|rar|gz|pdf|docx|xlsx|pptx)$/i.test(n) ? 0 : 6, mtime: d.getFullYear() < 1980 ? new Date(1980, 0, 1) : d }];
      }
      const archive = new Blob([await new Promise<Uint8Array>((ok, no) => zip(entries, (e, b) => e ? no(e) : ok(b))) as BlobPart], { type: "application/zip" });
      setOut(archive);
      if (archive.size && files.length) operation.success();
      else operation.failure();
    } catch { operation.failure(); setError(tx("The ZIP could not be made. Try fewer or smaller files.")); }
    setBusy(false);
  };
  return <div className="space-y-4">
    <FilePicker accept="" label={tx("Choose files")} onFiles={f => change([...files, ...f])} disabled={busy} />
    {files.length > 0 && <section aria-label={tx("Files")} className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="text-sm">{tx("{count} files", { count: files.length })} · {size(total)}</p>
      <ul className="max-h-72 divide-y overflow-auto">{files.map((f, i) => <li key={i} className="flex items-center justify-between gap-2 py-1 text-sm"><span className="min-w-0 break-all">{f.name} <span className="text-muted-foreground">{size(f.size)}</span></span><Button variant="ghost" disabled={busy} aria-label={`${tx("Remove")} ${f.name}`} onClick={() => change(files.filter((_, k) => k !== i))}>{tx("Remove")}</Button></li>)}</ul>
      <Field label={tx("Name of the ZIP")}>{p => <input {...p} maxLength={80} className={inputClass} value={name} onChange={e => setName(e.target.value)} />}</Field>
      {big && <p role="alert" className="text-sm font-medium text-destructive">{tx("Use up to 1 GB in all.")}</p>}
      <div className="flex flex-wrap gap-2"><Button variant="primary" disabled={busy || big} onClick={() => void make()}>{busy ? tx("Working…") : tx("Make ZIP")}</Button><Button variant="ghost" disabled={busy} onClick={() => change([])}>{tx("Clear")}</Button></div>
    </section>}
    {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    {out && <OutputFile name={`${baseName(name).replace(/\.zip$/i, "")}.zip`} blob={out} note={`${size(total)} → ${size(out.size)}`} />}
  </div>;
}

interface Entry { name: string; size: number; encrypted: boolean }
function Extract() {
  const tx = useToolText();
  const [list, setList] = useState<Entry[]>([]), [error, setError] = useState(""), [busy, setBusy] = useState(""), bytes = useRef<Uint8Array>(null);
  const open = async (files: File[]) => {
    setList([]); setError(""); bytes.current = null;
    const f = files[0]; if (!f) return;
    try {
      if (f.size > MAX_UNZIP) throw new Error("Use up to 1 GB in all.");
      const b = new Uint8Array(await f.arrayBuffer()), { listZip } = await import("@platform/image-tools/engine"), z = listZip(b);
      if (!z) throw new Error("This isn't a ZIP file, or it is damaged. RAR and 7z files can't be opened here.");
      if (z.totalSize > MAX_UNZIP) throw new Error("The files inside come to over 1 GB, which is too much for a browser.");
      const inside = z.entries.filter(e => !e.directory);
      if (!inside.length) throw new Error("This ZIP is empty.");
      bytes.current = b; setList(inside);
    } catch (e) { setError(tx((e as Error).message)); }
  };
  const save = async (e: Entry) => {
    const operation = beginToolOperation();
    setBusy(e.name); setError("");
    try {
      const { unzip } = await import("fflate");
      const out = await new Promise<Uint8Array | undefined>((ok, no) => unzip(bytes.current!, { filter: x => x.name === e.name && x.originalSize <= MAX_UNZIP }, (err, r) => err ? no(err) : ok(r[e.name])));
      if (!out) throw new Error();
      downloadFile(baseName(e.name), new Blob([out as BlobPart]), undefined, operation.download);
      if (out.length === e.size) operation.success();
      else operation.failure();
    } catch { operation.failure(); setError(tx("{name} could not be read. It may be damaged or use an uncommon ZIP method.", { name: e.name })); }
    setBusy("");
  };
  return <div className="space-y-4">
    <FilePicker multiple={false} accept=".zip,application/zip" label={tx("Choose a ZIP file")} onFiles={f => void open(f)} disabled={!!busy} />
    {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    {list.length > 0 && <section aria-label={tx("Files")} className="space-y-2 rounded-2xl border bg-card p-4">
      <p className="text-sm">{tx("{count} files", { count: list.length })}</p>
      {list.some(e => e.encrypted) && <p className="text-sm font-medium">{tx("Files with a password can't be opened here.")}</p>}
      <ul className="max-h-[32rem] divide-y overflow-auto">{list.map((e, i) => <li key={i} className="flex items-center justify-between gap-2 py-1 text-sm"><span className="min-w-0 break-all">{e.name} <span className="text-muted-foreground">{size(e.size)}</span></span><Button disabled={!!busy || e.encrypted} aria-label={`${tx("Download")} ${e.name}`} onClick={() => void save(e)}>{busy === e.name ? tx("Working…") : tx("Download")}</Button></li>)}</ul>
      <p className="text-sm text-muted-foreground">{tx("Open files only from people you trust. Files are not checked for viruses.")}</p>
    </section>}
  </div>;
}

function Lock() {
  const tx = useToolText();
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; locked: boolean } | null>(null), [pass, setPass] = useState(""), [again, setAgain] = useState(""), [show, setShow] = useState(false);
  const [out, setOut] = useState<{ name: string; blob: Blob } | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const open = async (files: File[]) => {
    const f = files[0]; setOut(null); setError(""); setFile(null); if (!f) return;
    if (f.size > MAX_LOCK + 70000) return setError(tx("Use a file of up to 500 MB."));
    const bytes = new Uint8Array(await f.arrayBuffer()); setFile({ name: f.name, bytes, locked: isLocked(bytes) });
  };
  const run = async () => {
    if (!file) return; setBusy(true); setError(""); setOut(null);
    const operation = beginToolOperation();
    try {
      if (file.locked) { const r = await unlockFile(file.bytes, pass); setOut({ name: r.name, blob: new Blob([r.bytes as BlobPart]) }); }
      else { if (pass !== again) throw new Error("The two passphrases are not the same."); setOut({ name: `${file.name}.locked`, blob: new Blob([await lockFile(file.name, file.bytes, pass)]) }); }
      setPass(""); setAgain("");
      operation.success();
    } catch (e) { operation.failure(); setError(tx(e instanceof Error ? e.message : "This file is too large for your browser's memory.")); }
    setBusy(false);
  };
  const input = (label: string, value: string, set: (s: string) => void) => <Field label={tx(label)}>{p => <input {...p} type={show ? "text" : "password"} autoComplete="new-password" className={inputClass} value={value} onChange={e => { set(e.target.value); setError(""); }} />}</Field>;
  return <div className="space-y-4">
    <FilePicker multiple={false} accept="" label={tx("Choose a file to lock, or a .locked file to open")} onFiles={f => void open(f)} disabled={busy} />
    {file && <form className="space-y-3 rounded-2xl border bg-card p-4" onSubmit={e => { e.preventDefault(); void run(); }}>
      <p className="break-all text-sm font-semibold">{file.name}</p>
      {input("Passphrase", pass, setPass)}{!file.locked && input("Passphrase again", again, setAgain)}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={show} onChange={e => setShow(e.target.checked)} />{tx("Show the passphrase")}</label>
      {!file.locked && <p className="text-sm font-medium">{tx("If you forget the passphrase, nobody can open the file again. Keep the original until you have tested the locked copy.")}</p>}
      <Button type="submit" variant="primary" disabled={busy || !pass}>{busy ? tx("Working…") : file.locked ? tx("Unlock file") : tx("Lock file")}</Button>
    </form>}
    {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    {out && <OutputFile name={out.name} blob={out.blob} />}
  </div>;
}
