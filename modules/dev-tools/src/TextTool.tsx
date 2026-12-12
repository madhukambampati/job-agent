import { useEffect, useMemo, useRef, useState } from "react";
import { Button, downloadFile, Field, inputClass, useHandoff } from "@platform/ui";
import { META } from "./meta";
import { SPECS, type Out, type Values } from "./specs";

const MAX_TEXT = 5_000_000;
const MAX_FILE = 1_000_000_000;

function initial(id: string): Values {
  const meta = META.find((m) => m.id === id);
  const spec = SPECS[meta?.of ?? id]!;
  return { ...Object.fromEntries((spec.options ?? []).map((o) => [o.key, o.default])), ...(meta?.defaults ?? {}) };
}

/** One page for every text-in, result-out tool: options, live result, copy and download. Nothing leaves the page. */
export default function TextTool({ id }: { id: string }) {
  const meta = META.find((m) => m.id === id);
  const spec = SPECS[meta?.of ?? id];
  if (!spec) throw new Error(`Unknown tool ${id}`);
  const [text, setText] = useState("");
  const [text2, setText2] = useState("");
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [opts, setOpts] = useState<Values>(() => initial(id));
  const [nonce, setNonce] = useState(1);
  const [out, setOut] = useState<Out>({});
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [fileError, setFileError] = useState("");
  const fileRevision = useRef(0);
  const revision = useRef(0);
  const received = useHandoff((f) => void f[0]!.text().then((t) => setText(t.slice(0, MAX_TEXT))), (f) => f.type.startsWith("text/") && f.size <= MAX_TEXT);

  const ready = spec.input === "none" || (spec.input === "file" ? !!file : !!spec.allowEmpty || text.length > 0);
  const values = useMemo(() => ({ ...opts, __nonce: nonce }), [opts, nonce]);
  const example = typeof spec.sample === "function" ? spec.sample(values) : meta?.sample ?? spec.sample;
  const resultText = out.text ?? out.rows?.map(([label, value]) => `${label}: ${value}`).join("\n") ?? (out.table ? [out.table.head, ...out.table.rows].map((row) => row.join("\t")).join("\n") : undefined);

  useEffect(() => { revision.current++; setMsg(""); }, [text, text2, file, values]);

  useEffect(() => {
    if (!ready) { setOut({}); setBusy(false); return; }
    if (text.length > MAX_TEXT) { setOut({ error: "This is more than 5 MB of text, the most this tool handles." }); return; }
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await spec.run({ text, text2, bytes: file?.bytes, name: file?.name }, values);
        if (live) setOut(r);
      } catch (e) {
        if (live) setOut({ error: e instanceof Error ? e.message : String(e) });
      }
      if (live) setBusy(false);
    }, spec.input === "text" && text.length > 20000 ? 250 : 60);
    return () => { live = false; clearTimeout(t); };
  }, [text, text2, file, values, ready, spec]);

  const copy = async () => {
    const version = revision.current;
    try { await navigator.clipboard.writeText(resultText ?? ""); if (version === revision.current) setMsg("Copied."); } catch { if (version === revision.current) setMsg("Copying was blocked by the browser: select the result and copy it."); }
  };
  const set = (k: string, v: string | number | boolean) => setOpts((p) => ({ ...p, [k]: v }));

  return (
    <div className="space-y-4">
      {spec.input === "text" && (
        <div className="space-y-2">
          {fileError && <p role="alert" className="text-sm text-destructive">{fileError}</p>}
          {spec.short ? (
            <Field label={spec.inputLabel ?? "Input"}>
              {(p) => (
                <div className="flex gap-2">
                  <input {...p} type={spec.secret && !show ? "password" : "text"} autoComplete="off" spellCheck={false} className={`${inputClass} font-mono`} value={text} placeholder={spec.placeholder} onChange={e => { fileRevision.current++; setFileError(""); setText(e.target.value); }} />
                  {spec.secret && <Button onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Hide" : "Show"}</Button>}
                </div>
              )}
            </Field>
          ) : (
            <Field label={spec.inputLabel ?? "Input"}>
              {(p) => <textarea {...p} rows={9} spellCheck={false} className={`${inputClass} font-mono`} value={text} placeholder={spec.placeholder} onChange={e => { fileRevision.current++; setFileError(""); setText(e.target.value); }} />}
            </Field>
          )}
          {spec.second && (
            <Field label={spec.second.label}>
              {(p) => <textarea {...p} rows={9} spellCheck={false} className={`${inputClass} font-mono`} value={text2} onChange={(e) => setText2(e.target.value)} />}
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            {example && <Button onClick={() => { setText(example); if (spec.second?.sample) setText2(spec.second.sample); }}>Try an example</Button>}
            {!spec.short && (
              <label className="inline-flex cursor-pointer items-center rounded-lg border bg-card px-3 py-2 text-sm font-medium hover:bg-muted focus-within:outline-2 focus-within:outline-primary">
                Open a text file
                <input type="file" className="sr-only" accept=".txt,.json,.csv,.tsv,.xml,.yaml,.yml,.md,.html,.log,text/*" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = "";
                  if (!f) return;
                  const version = ++fileRevision.current;
                  if (f.size > MAX_TEXT) { setFileError("That file is larger than 5 MB. Choose a smaller text file. Your current input is unchanged."); return; }
                  try {
                    const contents = await f.text();
                    if (fileRevision.current === version) { setFileError(""); setText(contents); }
                  } catch { if (fileRevision.current === version) setFileError("Could not read that file. Try a different text file."); } }} />
              </label>
            )}
            {(text || text2) && <Button variant="ghost" onClick={() => { fileRevision.current++; setFileError(""); setText(""); setText2(""); setMsg(""); }}>Clear</Button>}
          </div>
        </div>
      )}
      {spec.input === "file" && (
        <div className="space-y-2">
          <label className="block rounded-2xl border-2 border-dashed bg-card p-6 text-center text-sm hover:bg-muted">
            <span className="font-medium">{spec.inputLabel ?? "Choose a file"}</span>
            <input type="file" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > MAX_FILE) { setMsg("Files up to 1 GB can be checked."); return; } setBusy(true); setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); e.target.value = ""; }} />
            <span className="mt-1 block text-xs text-muted-foreground">{file ? `${file.name} · ${file.bytes.length.toLocaleString("en")} bytes` : "Read on this device; never uploaded."}</span>
          </label>
        </div>
      )}
      {!!spec.options?.length && (
        <fieldset className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="px-1 text-sm font-semibold">Options</legend>
          {spec.options.map((o) => o.type === "check" ? (
            <label key={o.key} className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={!!opts[o.key]} onChange={(e) => set(o.key, e.target.checked)} />{o.label}</label>
          ) : (
            <Field key={o.key} label={o.label}>
              {(p) => o.type === "select" ? (
                <select {...p} className={inputClass} value={String(opts[o.key])} onChange={(e) => set(o.key, e.target.value)}>{o.choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              ) : o.type === "number" ? (
                <input {...p} type="number" inputMode={o.step && o.step < 1 ? "decimal" : "numeric"} step={o.step ?? 1} min={o.min} max={o.max} className={inputClass} value={String(opts[o.key])} onChange={(e) => { if (id === "dice-roller" && o.key === "count") { set(o.key, e.target.value); return; } const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) set(o.key, Math.min(o.max, Math.max(o.min, v))); }} />
              ) : (
                <input {...p} type={o.key === "key" ? "password" : "text"} autoComplete="off" spellCheck={false} className={`${inputClass} font-mono`} value={String(opts[o.key])} placeholder={o.placeholder} onChange={(e) => set(o.key, e.target.value)} />
              )}
            </Field>
          ))}
        </fieldset>
      )}
      {spec.regenerate && <Button variant="primary" onClick={() => setNonce((n) => n + 1)}>{spec.regenerate}</Button>}

      <section aria-label="Result" aria-busy={busy} className="space-y-3">
        {out.error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">{out.error}</p>}
        {!out.error && out.meter && (
          <div className="space-y-1">
            <div className="flex gap-1" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <div key={i} className={`h-2 flex-1 rounded ${i <= out.meter!.value ? ["bg-red-600", "bg-orange-500", "bg-yellow-500", "bg-lime-600", "bg-green-700"][out.meter!.value] : "bg-muted"}`} />)}</div>
            <p className="text-sm font-semibold" data-testid="meter">{out.meter.label}</p>
          </div>
        )}
        {!out.error && out.swatch && <div className="h-16 w-full max-w-xs rounded-xl border" style={{ background: out.swatch }} role="img" aria-label={`Colour sample ${out.swatch}`} />}
        {!out.error && out.rows && (
          <dl className="divide-y rounded-2xl border bg-card text-sm">
            {out.rows.map(([k, v]) => (
              <div key={k} className="grid gap-1 p-3 sm:grid-cols-[14rem_1fr]">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="break-all font-mono" data-label={k}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {!out.error && out.table && (
          <div className="max-h-[28rem] overflow-auto rounded-2xl border focus-visible:outline-2 focus-visible:outline-primary" tabIndex={0} role="region" aria-label="Result table">
            <table className="w-full text-start text-sm">
              <thead className="sticky top-0 bg-muted"><tr>{out.table.head.map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>{out.table.rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className="break-all px-3 py-1.5 font-mono">{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
        {!out.error && out.text !== undefined && (
          <div className="space-y-2">
            <Field label={spec.outputLabel ?? "Result"}>
              {(p) => <textarea {...p} readOnly rows={Math.min(18, Math.max(3, out.text!.split("\n").length + 1))} spellCheck={false} className={`${inputClass} font-mono`} value={out.text} />}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void copy()}>Copy</Button>
              {spec.file && <Button onClick={() => downloadFile(spec.file!(opts, file?.name), out.text!, spec.mime ? `${spec.mime};charset=utf-8` : undefined)}>Download {spec.file(opts, file?.name)}</Button>}
              {spec.input === "text" && <Button variant="ghost" onClick={() => setText(out.text!)}>Use result as input</Button>}
            </div>
          </div>
        )}
        {!out.error && out.note && <p className="text-sm text-muted-foreground" data-testid="note">{out.note}</p>}
        {!out.error && out.text === undefined && resultText !== undefined && <div className="flex flex-wrap gap-2">
          <Button onClick={() => void copy()}>Copy result</Button>
          <Button onClick={() => downloadFile(spec.file?.(opts, file?.name) ?? `${id}.txt`, resultText, "text/plain;charset=utf-8")}>Download result</Button>
        </div>}
        <p role="status" className="text-sm">{msg || received}</p>
      </section>
    </div>
  );
}
