import { useEffect, useMemo, useRef, useState } from "react";
import { beginToolOperation } from "@platform/core";
import { Button, useSettledOperation, downloadFile, Field, inputClass, ToolText, useHandoff, useToolLocale, useToolText } from "@platform/ui";
import { LocaleNumberField } from "@platform/ui/locale-number";
import { parseCanonicalNumber } from "@platform/i18n/numbers";
import { META } from "./meta";
import { httpStatusResult, mimeTypeResult } from "./specs-more";
import { checksumNote } from "./local-operations";
import { SPECS, type Out, type Values } from "./specs";

const checksumOptions: Values = {};
const secretHints = {
  "data-1p-ignore": "true",
  "data-lpignore": "true",
  "data-bwignore": "true",
  autoCapitalize: "none",
  autoCorrect: "off",
};

const MAX_TEXT = 5_000_000;
const MAX_FILE = 64_000_000;
// These generators have their own range and whole-number errors in the engine.
const DRAW_TOOLS = new Set(["dice-roller", "random-number-generator", "random-line-picker", "random-token-generator"]);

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
  const decimal = id === "number-formatter" || id === "number-to-words";
  const [text, setText] = useState("");
  const [text2, setText2] = useState("");
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [opts, setOpts] = useState<Values>(() => initial(id));
  const [nonce, setNonce] = useState(1);
  const [deferredResult, setOut] = useState<Out>({});
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [fileError, setFileError] = useState("");
  const fileRevision = useRef(0);
  const revision = useRef(0);
  const running = useRef<Worker | null>(null);
  const operation = useSettledOperation();
  const sample = useRef(false);
  const intent = useRef<{ explicit?: ReturnType<typeof beginToolOperation> } | null>(null);

  // A fresh intent comes from an edit or explicit regeneration, never from
  // an initial value, the built-in example or a render of the old result.
  function discard() {
    intent.current = null;
    operation.cancel();
  }
  function edit() {
    sample.current = false;
    intent.current = {};
    operation.change();
  }
  function regenerate() {
    discard();
    if (!sample.current) intent.current = { explicit: beginToolOperation() };
    setNonce(n => n + 1);
  }
  function changeText(value: string) {
    fileRevision.current++;
    setFileError("");
    if (value !== text) edit();
    setText(value);
  }
  const readText = async (f: File, selected = false) => {
    discard();
    const token = ++fileRevision.current;
    if (f.size > MAX_TEXT) { setFileError("That file is larger than 5 MB. Choose a smaller text file. Your current input is unchanged."); return; }
    try {
      const contents = new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
      if (contents.includes("\0")) throw new Error();
      if (fileRevision.current === token) {
        if (selected && contents !== text) edit();
        setFileError(""); setText(contents);
      }
    } catch {
      if (fileRevision.current === token) setFileError("Cannot read this file as UTF-8 text. Check the format. Your previous input is unchanged.");
    }
  };
  const received = useHandoff((f) => void readText(f[0]!), (f) => f.type.startsWith("text/") && f.size <= MAX_TEXT);

  // A partial entry such as the "1" in "170" must remain editable. Do not compute
  // with a substituted minimum or maximum, or offer the previous result for download.
  const tx = useToolText();
  const { locale } = useToolLocale();
  const errors: Record<string, string> = {};
  const options = spec.options?.filter(o => o.type !== "number" || !o.visibleWhen || o.visibleWhen(opts));
  if (!DRAW_TOOLS.has(meta?.of ?? id)) {
    for (const option of options ?? []) {
      if (option.type !== "number") continue;
      const { key, min, max, step } = option;
      const raw = opts[key], value = Number(raw);
      if (raw === "" || !Number.isFinite(value)) errors[key] = tx("Enter a number.");
      else if (value < min) errors[key] = tx("Enter {min} or more.", { min });
      else if (value > max) errors[key] = tx("Enter {max} or less.", { max });
      else if (step === undefined && !Number.isInteger(value)) errors[key] = tx("Enter a whole number.");
    }
  }
  // The locale field preserves invalid drafts verbatim. Never let the English engine
  // reinterpret malformed input such as Spanish "1,234,567" as a valid grouped value.
  const invalidDecimal = decimal && text !== "" && parseCanonicalNumber(text) === null;
  const validOptions = Object.keys(errors).length === 0 && !invalidDecimal;
  const sizeError = text.length > MAX_TEXT ? "This is more than 5 MB of text, the most this tool handles." : "";
  const lookup = id === "mime-type-lookup" ? mimeTypeResult : id === "http-status-codes" ? httpStatusResult : undefined;
  // Never clear a small catalogue or expose the preceding query while waiting for a timer.
  const result = useMemo<Out>(() => {
    if (!lookup) return deferredResult;
    if (fileError) return {};
    return sizeError ? { error: sizeError } : lookup(text);
  }, [lookup, deferredResult, text, fileError, sizeError]);
  const lookupResult = lookup ? result : undefined;
  const compared = id === "file-checksum" && result.rows
    ? { ...result, note: checksumNote(result.rows, String(opts.expected ?? ""), result.note) }
    : result;
  const out: Out = invalidDecimal ? { error: tx("Enter a number, for example 1200 or 12.5.") } : validOptions ? compared : {};
  const ready = validOptions && (spec.input === "none" || (spec.input === "file" ? !!file : !!spec.allowEmpty || text.length > 0));
  const values = useMemo(() => ({ ...opts, __nonce: nonce }), [opts, nonce]);
  // The file is hashed once. The optional comparison never starts a worker.
  const runOptions = id === "file-checksum" ? checksumOptions : values;
  const inputLabel = spec.inputLabelFor?.(values) ?? spec.inputLabel;
  const example = typeof spec.sample === "function" ? spec.sample(values) : meta?.sample ?? spec.sample;
  const resultText = out.text ?? out.rows?.map(([label, value]) => `${label}: ${value}`).join("\n") ?? (out.table ? [out.table.head, ...out.table.rows].map((row) => row.join("\t")).join("\n") : undefined);

  useEffect(() => { revision.current++; setMsg(""); }, [text, text2, file, values, fileError]);

  useEffect(() => {
    setBusy(false);
    const request = intent.current;
    function complete(value: Out | null) {
      if (!request || request !== intent.current) return;
      intent.current = null;
      // Notes can be prompts for more input. Do not count them or empty results.
      const produced = value && (value.text?.length || value.rows?.length || value.table?.rows.length || value.meter || value.swatch);
      const status = !value || value.error ? "failure" : produced ? "success" : null;
      if (request.explicit) {
        if (status) request.explicit[status]();
      } else operation.finish(status);
    }
    if (lookupResult) {
      if (text.trim()) complete(lookupResult);
      return;
    }
    // Keep ordinary text transformations mounted while editing so the page
    // doesn't collapse and scroll. Never enable actions on a pending result.
    const keepText = meta?.group === "text" && !DRAW_TOOLS.has(id);
    if (!keepText || !ready || fileError) setOut({});
    if (!ready || fileError) return;
    if (sizeError) { setOut({ error: sizeError }); return; }
    if (id === "password-strength-checker" && text.length > 1024) { setOut({error: "Use at most 1,024 characters."}); return; }
    let live = true;
    if (keepText) setBusy(true);
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        if (id === "file-checksum" || (id === "csv-to-json" && text.length > 20_000)) {
          const worker = new Worker(new URL("./local.worker.ts", import.meta.url), {type: "module"});
          running.current = worker;
          const finish = (result: Out) => {
            worker.terminate();
            if (!live || running.current !== worker) return;
            running.current = null;
            setOut(result);
            complete(result);
            setBusy(false);
          };
          worker.onmessage = e => finish(e.data);
          worker.onerror = e => { e.preventDefault(); finish({error:"The local worker failed. Try a smaller input or reload."}); };
          worker.postMessage({ id, input: { text, bytes: file?.bytes, name: file?.name }, values: runOptions });
          return;
        }
        const r = await spec.run({ text, text2, bytes: file?.bytes, name: file?.name }, runOptions);
        if (live) { setOut(r); complete(r); }
      } catch (e) {
        if (live) {
          setOut({ error: e instanceof Error ? e.message : String(e) });
          complete(null);
        }
      }
      if (live) setBusy(false);
    }, spec.input === "text" && text.length > 20000 ? 250 : keepText ? 0 : 60);
    return () => { live = false; clearTimeout(t); running.current?.terminate(); running.current = null; };
  }, [id, text, text2, file, runOptions, ready, spec, fileError, sizeError, lookupResult, meta?.group, operation]);

  const copy = async () => {
    const version = revision.current;
    try { await navigator.clipboard.writeText(resultText ?? ""); if (version === revision.current) setMsg("Copied."); } catch { if (version === revision.current) setMsg("Copying was blocked by the browser: select the result and copy it."); }
  };
  const set = (k: string, v: string | number | boolean) => {
    // A checksum comparison does not run the file worker a second time.
    if (!sample.current && opts[k] !== v && id !== "file-checksum") edit();
    setOpts((p) => ({ ...p, [k]: v }));
  };

  return (
    <div className="space-y-4">
      {spec.input === "text" && (
        <div className="space-y-2">
          {fileError && <p role="alert" className="text-sm text-destructive">{fileError}</p>}
          {decimal ? (
            <LocaleNumberField label={spec.inputLabel ?? "Number"} value={text} onChange={changeText} />
          ) : spec.short ? (
            <Field label={inputLabel ?? "Input"}>
              {(p) => (
                <div className="flex gap-2">
                  <input {...p} {...(spec.secret ? secretHints : {})} type={spec.secret && !show ? "password" : "text"} autoComplete="off" spellCheck={false} className={`${inputClass} font-mono`} value={text} placeholder={spec.placeholder} onChange={e => changeText(e.target.value)} />
                  {spec.secret && <Button onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Hide" : "Show"}</Button>}
                </div>
              )}
            </Field>
          ) : (
            <Field label={inputLabel ?? "Input"}>
              {(p) => <textarea autoComplete="off" {...p} rows={9} spellCheck={false} className={`${inputClass} font-mono`} value={text} placeholder={spec.placeholder} onChange={e => changeText(e.target.value)} />}
            </Field>
          )}
          {spec.second && (
            <Field label={spec.second.label}>
              {(p) => <textarea autoComplete="off" {...p} rows={9} spellCheck={false} className={`${inputClass} font-mono`} value={text2} onChange={(e) => { edit(); setText2(e.target.value); }} />}
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            {example && <Button onClick={() => { discard(); sample.current = true; fileRevision.current++; setFileError(""); setText(example); if (spec.second?.sample) setText2(spec.second.sample); }}>Try an example</Button>}
            {!spec.short && (
              <label className="inline-flex cursor-pointer items-center rounded-lg border bg-card px-3 py-2 text-sm font-medium hover:bg-muted focus-within:outline-2 focus-within:outline-primary">
                Open a text file
                <input type="file" className="sr-only" accept=".txt,.json,.csv,.tsv,.xml,.yaml,.yml,.md,.html,.log,text/*" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = "";
                  if (!f) return;
                  await readText(f, true);
                }} />
              </label>
            )}
            {(text || text2 || (id === "hmac-generator" && !!opts.key)) && <Button variant="ghost" onClick={() => { fileRevision.current++; setFileError(""); setText(""); setText2(""); setShow(false); if (id === "hmac-generator") set("key", ""); discard(); sample.current = false; setMsg(""); }}>Clear</Button>}
          </div>
        </div>
      )}
      {spec.input === "file" && (
        <div className="space-y-2">
          <label className="block rounded-2xl border-2 border-dashed bg-card p-6 text-center text-sm hover:bg-muted">
            <span className="font-medium">{spec.inputLabel ?? "Choose a file"}</span>
            <input type="file" className="sr-only" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              e.target.value = "";
              discard();
              const token = ++fileRevision.current;
              setFile(null);
              setFileError("");
              if (f.size > MAX_FILE) { setFileError("Files up to 64 MB can be checked."); return; }
              try {
                const bytes = new Uint8Array(await f.arrayBuffer());
                if (token === fileRevision.current) { edit(); setFile({ name:f.name, bytes }); }
              } catch { if (token === fileRevision.current) setFileError("Could not read the file. Select it again."); }
            }} />
            <span className="mt-1 block text-xs text-muted-foreground">{file ? `${file.name} · ${file.bytes.length.toLocaleString("en")} bytes` : "Read on this device; never uploaded."}</span>
          </label>
          {fileError && <p role="alert" className="text-sm text-destructive">{fileError}</p>}
          {file && <Button onClick={() => { discard(); ++fileRevision.current; setFile(null); }}>Clear file</Button>}
        </div>
      )}
      {!!options?.length && (
        <fieldset className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="px-1 text-sm font-semibold">Options</legend>
          {options.map((o) => o.type === "check" ? (
            <label key={o.key} className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={!!opts[o.key]} onChange={(e) => set(o.key, e.target.checked)} />{o.label}</label>
          ) : (
            <Field key={o.key} label={o.label} error={errors[o.key] && <span lang={locale} dir="auto" role="status">{errors[o.key]}</span>}>
              {(p) => o.type === "select" ? (
                <select {...p} className={inputClass} value={String(opts[o.key])} onChange={(e) => set(o.key, e.target.value)}>{o.choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              ) : o.type === "number" ? (
                <input {...p} type="number" inputMode={o.step && o.step < 1 ? "decimal" : "numeric"} step={o.step ?? 1} min={o.min} max={o.max}
                  required autoComplete="off" className={inputClass} value={String(opts[o.key])} onChange={(e) => set(o.key, e.target.value)} />
              ) : (
                <input {...p} {...(o.key === "key" ? secretHints : {})} type={o.key === "key" ? "password" : "text"} autoComplete="off" spellCheck={false} className={`${inputClass} font-mono`} value={String(opts[o.key])} placeholder={o.placeholder} onChange={(e) => set(o.key, e.target.value)} />
              )}
            </Field>
          ))}
        </fieldset>
      )}
      {spec.regenerate && <Button variant="primary" onClick={regenerate}>{spec.regenerate}</Button>}

      {busy && (id === "file-checksum" || id === "csv-to-json") && <div className="flex items-center gap-2">
        <p role="status">Processing on this device…</p>
        <Button onClick={() => { discard(); running.current?.terminate(); running.current = null; setBusy(false); setOut({note:"Cancelled. Change the input to retry."}); }}>Cancel</Button>
      </div>}
      <section aria-label="Result" aria-busy={busy} className="space-y-3 aria-busy:opacity-70">
        {out.error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">
          {/* Extraction errors are static. Other tools can include user text in a parser error. */}
          {spec === SPECS["extract-from-text"] ? <span lang={locale} dir="auto"><ToolText text={out.error} /></span> : out.error}
        </p>}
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
              {(p) => <textarea autoComplete="off" {...p} readOnly rows={Math.min(18, Math.max(3, out.text!.split("\n").length + 1))} spellCheck={false} className={`${inputClass} font-mono`} value={out.text} />}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void copy()}>Copy</Button>
              {spec.file && <Button disabled={busy} onClick={() => downloadFile(spec.file!(opts, file?.name), out.text!, spec.mime ? `${spec.mime};charset=utf-8` : undefined)}>Download {spec.file(opts, file?.name)}</Button>}
              {spec.input === "text" && <Button disabled={busy} variant="ghost" onClick={() => { discard(); setText(out.text!); }}>Use result as input</Button>}
            </div>
          </div>
        )}
        {!out.error && out.note && <p className="text-sm text-muted-foreground" data-testid="note">{out.note}</p>}
        {!out.error && out.text === undefined && resultText !== undefined && <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void copy()}>Copy result</Button>
          <Button disabled={busy} onClick={() => downloadFile(spec.file?.(opts, file?.name) ?? `${id}.txt`, resultText, "text/plain;charset=utf-8")}>Download result</Button>
        </div>}
        <p role="status" className="text-sm">{msg || received}</p>
      </section>
    </div>
  );
}
