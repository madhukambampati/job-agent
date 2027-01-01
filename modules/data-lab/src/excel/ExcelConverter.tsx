import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, Field, focusResult, inputClass, OutputFile, SendTo } from "@platform/ui";
import { FilePicker, makeZip } from "@platform/image-tools/ui";
import type { Delimiter } from "@platform/dev-tools/engine";
import { dateText, sheetToCsv, sheetToJson, SheetError, textToRows, type CellValue, type Sheet } from "./engine";
import { readExcel, writeExcel } from "./files";

export type Direction = "from-excel" | "to-excel";
const base = (n: string) => n.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]+/g, "_").trim() || "table";
const show = (v: CellValue) => v === null ? "" : v instanceof Date ? dateText(v) : String(v);
const errorOf = (e: unknown) => e instanceof SheetError ? e.message : "Something went wrong while converting this file.";

export default function ExcelConverter({ direction: initial = "from-excel", to = "csv" }: { direction?: Direction; to?: "csv" | "json" }) {
  const [direction, setDirection] = useState<Direction>(initial);
  const [source, setSource] = useState<{ file: File; sheets: Sheet[]; hasHidden: boolean; includeHidden: boolean }>();
  const [texts, setTexts] = useState<{ name: string; text: string }[]>([]);
  const [chosen, setChosen] = useState("0");
  const [output, setOutput] = useState(to);
  const [delimiter, setDelimiter] = useState<Delimiter>(",");
  const [header, setHeader] = useState(true);
  const [safe, setSafe] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ files: { name: string; blob: Blob }[]; note: string; zip?: Blob }>();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (result) focusResult(heading.current); }, [result]);
  const fresh = () => { setResult(undefined); setError(""); };
  const reset = () => { setSource(undefined); setTexts([]); fresh(); };

  const load = async (files: File[], includeHidden = false) => {
    fresh(); setBusy(true);
    try {
      if (direction === "from-excel") {
        const f = files[0]!;
        setSource(undefined);
        let hasHidden = false;
        const sheets = await readExcel(f, { includeHidden, onHidden: () => { hasHidden = true; } });
        setSource({ file: f, sheets, hasHidden, includeHidden });
        setChosen(String(Math.max(0, sheets.findIndex(s => s.rows.length))));
      } else {
        const read: { name: string; text: string }[] = [];
        for (const f of files.slice(0, 20)) {
          if (f.size > 20 * 1024 * 1024) throw new SheetError(`${f.name} is larger than 20 MB.`);
          read.push({ name: f.name, text: await f.text() });
        }
        for (const t of read) try { textToRows(t.text, true); } catch (e) { throw new SheetError(`${t.name}: ${errorOf(e)}`); }
        setTexts(read);
      }
    } catch (e) { setError(errorOf(e)); }
    setBusy(false);
  };

  const run = async () => {
    const operation = beginToolOperation();
    fresh(); setBusy(true);
    try {
      if (direction === "from-excel") {
        const picked = chosen === "all" ? source!.sheets.filter(s => s.rows.length) : [source!.sheets[Number(chosen)]!];
        if (!picked.some(s => s.rows.length)) throw new SheetError("This sheet is empty.");
        const used = new Set<string>();
        const files = picked.map(s => {
          let name = picked.length > 1 ? `${base(source!.file.name)}-${base(s.name)}` : base(source!.file.name);
          for (let n = 2; used.has(name); n++) name = `${name}-${n}`;
          used.add(name);
          // The mark at the start tells Excel the file is UTF-8, or it garbles Telugu, Hindi and accents.
          return output === "csv"
            ? { name: `${name}.${delimiter === "\t" ? "tsv" : "csv"}`, blob: new Blob(["\uFEFF" + sheetToCsv(s.rows, delimiter, safe)], { type: "text/csv" }) }
            : { name: `${name}.json`, blob: new Blob([sheetToJson(s.rows, header) + "\n"], { type: "application/json" }) };
        });
        setResult({ files, ...(files.length > 1 ? { zip: await makeZip(files) } : {}), note: picked.map(s => `${s.rows.length.toLocaleString("en")} rows`).join(", ") });
        if (files.length && files.every(f => f.blob.size > 0)) operation.success();
      } else {
        const sheets = texts.map(t => ({ name: t.name, rows: textToRows(t.text, numbers).rows }));
        const blob = await writeExcel(sheets);
        setResult({ files: [{ name: `${texts.length === 1 ? base(texts[0]!.name) : "workbook"}.xlsx`, blob }], note: `${sheets.length} sheet${sheets.length === 1 ? "" : "s"}, ${sheets.reduce((n, s) => n + s.rows.length, 0).toLocaleString("en")} rows` });
        if (blob.size) operation.success();
      }
    } catch (e) { operation.failure(); setError(errorOf(e)); }
    setBusy(false);
  };

  const preview: { title: string; rows: CellValue[][] } | undefined = direction === "from-excel"
    ? source && chosen !== "all" && source.sheets[Number(chosen)] ? { title: source.sheets[Number(chosen)]!.name, rows: source.sheets[Number(chosen)]!.rows } : undefined
    : texts[0] ? { title: texts[0].name, rows: textToRows(texts[0].text.slice(0, 5_000_000), numbers).rows } : undefined;
  const missing = source?.sheets.reduce((n, s, i) =>
    n + (chosen === "all" || i === Number(chosen) ? s.missingResults ?? 0 : 0), 0) ?? 0;
  const ready = direction === "from-excel" ? !!source : texts.length > 0;

  return <div className="space-y-4">
    <Field label="Convert">
      {p => <select {...p} className={`${inputClass} sm:max-w-md`} value={direction} disabled={busy} onChange={e => { setDirection(e.target.value as Direction); reset(); }}><option value="from-excel">Excel to CSV or JSON</option><option value="to-excel">CSV or JSON to Excel</option></select>}
    </Field>
    {direction === "from-excel"
      ? <FilePicker key="xlsx" multiple={false} accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" label="Choose an Excel file" hint=".xlsx or .xlsm, up to 50 MB. Nothing is uploaded." disabled={busy} onFiles={f => void load(f)} />
      : <FilePicker key="text" accept=".csv,.tsv,.json,.txt,text/csv,text/plain,application/json" label="Choose CSV or JSON files" hint="Up to 20 files of 20 MB each. Each file becomes a sheet. Nothing is uploaded." disabled={busy} onFiles={f => void load(f)} />}
    {busy && <p role="status" className="text-sm text-muted-foreground">Working…</p>}
    {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    {ready && <>
      <p className="text-sm font-medium break-words">{source?.file.name ?? texts.map(t => t.name).join(", ")}</p>
      {source?.hasHidden && <div className="space-y-2 rounded-lg border bg-card p-3 text-sm">
        <p role="status">{source.includeHidden ? "Hidden sheets, rows and columns are now included. Check for private information before sharing." : "This workbook contains hidden data. Hidden sheets, rows and columns are excluded from previews and exports."}</p>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5" checked={source.includeHidden} disabled={busy} onChange={e => void load([source.file], e.target.checked)} /> Include hidden sheets, rows and columns for this workbook</label>
      </div>}
      <div className="grid gap-3 sm:grid-cols-3">
        {direction === "from-excel" ? <>
          <Field label="Sheet">
            {p => <select {...p} className={inputClass} value={chosen} disabled={busy} onChange={e => { setChosen(e.target.value); fresh(); }}>
              {source!.sheets.map((s, i) => <option key={i} value={i}>{s.name}{s.rows.length ? "" : " (empty)"}</option>)}
              {source!.sheets.length > 1 && <option value="all">All sheets, one file each</option>}
            </select>}
          </Field>
          <Field label="Save as">
            {p => <select {...p} className={inputClass} value={output} disabled={busy} onChange={e => { setOutput(e.target.value as typeof output); fresh(); }}><option value="csv">CSV</option><option value="json">JSON</option></select>}
          </Field>
          {output === "csv" && <Field label="Separator">
            {p => <select {...p} className={inputClass} value={delimiter} disabled={busy} onChange={e => { setDelimiter(e.target.value as Delimiter); fresh(); }}><option value=",">Comma</option><option value=";">Semicolon</option><option value={"\t"}>Tab</option><option value="|">Pipe</option></select>}
          </Field>}
        </> : null}
      </div>
      {direction === "from-excel"
        ? output === "csv"
          ? <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={safe} onChange={e => { setSafe(e.target.checked); fresh(); }} /> Protect against spreadsheet formulas (adds ' before text that starts with =, +, - or @)</label>
          : <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={header} onChange={e => { setHeader(e.target.checked); fresh(); }} /> The first row has column names</label>
        : <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={numbers} onChange={e => { setNumbers(e.target.checked); fresh(); }} /> Turn numbers in CSV into Excel numbers (codes such as 007 and long IDs stay as text)</label>}
      {missing > 0 && <p role="alert" className="rounded-lg border p-3 text-sm">
        {missing} formula {missing === 1 ? "cell has" : "cells have"} no saved result. The preview and export use <strong>[No saved result]</strong> for these cells.
        {" "}To get calculated values, recalculate and save the workbook in your spreadsheet app, then open it here again.
      </p>}
      {preview && <Preview {...preview} />}
      <Button variant="primary" disabled={busy} onClick={() => void run()}>{direction === "to-excel" ? "Make Excel file" : output === "csv" ? "Convert to CSV" : "Convert to JSON"}</Button>
    </>}
    {result && <section aria-labelledby="excel-result" className="space-y-2">
      <h2 id="excel-result" ref={heading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">Result</h2>
      {result.zip && <OutputFile name={`${base(source?.file.name ?? "sheets")}-sheets.zip`} blob={result.zip} note={`All ${result.files.length} files`} />}
      <ul className="space-y-2">{result.files.map(f => <li key={f.name}><OutputFile name={f.name} blob={f.blob} {...(result.files.length === 1 ? { note: result.note } : {})} /></li>)}</ul>
      {direction === "from-excel" && result.files.length === 1 && <SendTo files={result.files.map(f => new File([f.blob], f.name, { type: "text/plain" }))} from="Excel Converter" />}
    </section>}
  </div>;
}

function Preview({ title, rows }: { title: string; rows: CellValue[][] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">This sheet is empty.</p>;
  const cols = Math.min(20, rows.reduce((n, r) => Math.max(n, r.length), 0));
  return <figure className="space-y-1">
    <figcaption className="text-sm text-muted-foreground">Preview of {title}: first {Math.min(10, rows.length)} of {rows.length.toLocaleString("en")} rows</figcaption>
    <div className="max-w-full overflow-x-auto rounded-lg border bg-card" tabIndex={0} role="region" aria-label="Table preview">
      <table className="text-sm"><tbody>{rows.slice(0, 10).map((r, i) => <tr key={i} className="border-b last:border-0">{Array.from({ length: cols }, (_, c) => <td key={c} className="max-w-64 truncate border-e px-2 py-1 last:border-0">{show(r[c] ?? null)}</td>)}</tr>)}</tbody></table>
    </div>
  </figure>;
}
