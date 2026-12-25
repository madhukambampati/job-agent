import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { PdfResults, type PdfResult } from "@platform/pdf-tools/results";
import { certificate, idCard } from "./draw";
import { fileNames, fill, peopleFrom, unknownNames, type People } from "./data";
import { bitmap, MM, paint, pictureSheets, zipOf } from "./output";

const COLOURS: [string, string][] = [["#1f4e8c", "Blue"], ["#0b6b5b", "Green"], ["#8a2f3b", "Maroon"], ["#5a3d8a", "Purple"], ["#333333", "Black"]];
const EXAMPLE = { certificate: "Name\tEvent\tPlace\nAsha Reddy\tEssay contest\tFirst\nRavi Kumar\tEssay contest\tSecond", id: "Name\tRoll no.\tClass\tPhone\nAsha Reddy\t101\t8 B\t00000 00000\nRavi Kumar\t102\t8 B\t00000 00000" };

/** Certificates or identity cards for a whole list of people, from pasted rows, CSV or Excel. */
export default function BulkCards({ kind }: { kind: "certificate" | "id" }) {
  const tx = useToolText(), cert = kind === "certificate";
  const [list, setList] = useState(EXAMPLE[kind]);
  const [v, setV] = useState({ design: "classic", colour: "#1f4e8c", org: "Example School", title: cert ? "Certificate of Achievement" : "Student identity card", intro: "This certificate is presented to", name: "{Name}", body: "for winning {Place} place in the {Event}.", date: "", sign1: "Class Teacher", sign2: "Principal", footer: "If found, please return to the school office" });
  const [logo, setLogo] = useState<ImageBitmap>(), [photos, setPhotos] = useState<File[]>([]);
  const [as, setAs] = useState<"pdf" | "png">("pdf");
  const [shown, setShown] = useState(0);
  const [results, setResults] = useState<PdfResult[]>([]), [error, setError] = useState<string | null>(null), [status, setStatus] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null), stop = useRef(false);
  const read = useMemo((): { people?: People; error?: string } => { try { return { people: peopleFrom(rowsOf(list)) }; } catch (e) { return { error: (e as Error).message }; } }, [list]);
  const people = read.people, busy = !!status;
  const nameColumn = people?.columns.find(c => /name|పేరు|नाम/i.test(c)) ?? people?.columns[0] ?? "Name";
  const photoColumn = people?.columns.find(c => /^(photo|picture|image)$/i.test(c));
  const unknown = people && cert ? unknownNames([v.name, v.body, v.intro, v.title].join(" "), people.columns) : [];
  const key = (s: string) => s.replace(/\.[a-z]+$/i, "").trim().toLowerCase();
  const photoFor = (row: Record<string, string>) => { const wanted = photoColumn ? [row[photoColumn]!] : Object.values(row); return photos.find(f => wanted.some(w => w && key(w) === key(f.name))); };
  const [w, h] = cert ? [297, 210] : [85.6, 54];
  const draw = (c: CanvasRenderingContext2D, cw: number, ch: number, row: Record<string, string>, photo?: ImageBitmap) => {
    const f = (s: string) => fill(s, row);
    if (cert) certificate(c, cw, ch, { ...v, title: f(v.title), intro: f(v.intro), name: f(v.name), body: f(v.body), logo });
    else idCard(c, cw, ch, { colour: v.colour, org: v.org, title: v.title, name: row[nameColumn] ?? "", footer: v.footer, logo, photo, lines: people!.columns.filter(x => x !== nameColumn && x !== photoColumn && row[x]).slice(0, 6).map(x => [x, row[x]!]) });
  };
  useEffect(() => {
    let live = true;
    const row = people?.rows[Math.min(shown, people.rows.length - 1)], c = canvas.current?.getContext("2d");
    if (!row || !c) return;
    const f = cert ? undefined : photoFor(row);
    void (f ? bitmap(f).catch(() => undefined) : Promise.resolve(undefined)).then(p => { if (live) draw(c, c.canvas.width, c.canvas.height, row, p); p?.close(); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draw depends on exactly these
  }, [people, v, logo, photos, shown]);
  useEffect(() => { setResults([]); setError(null); }, [list, v, logo, photos, as]);

  const openList = async (file?: File) => {
    if (!file) return;
    try {
      let rows: unknown[][];
      if (/\.xlsx?$|\.xlsm$/i.test(file.name)) { const { readExcel } = await import("@platform/data-lab/excel-files"); rows = (await readExcel(file)).find(s => s.rows.length)?.rows ?? []; }
      else rows = rowsOf(await file.text());
      setList(rows.map(r => r.map(c => c instanceof Date ? c.toISOString().slice(0, 10) : String(c ?? "").replace(/[\t\n]/g, " ")).join("\t")).join("\n")); setShown(0);
    } catch (e) { setError((e as Error).message); }
  };
  const make = async () => {
    if (!people) return;
    setResults([]); setError(null); stop.current = false;
    try {
      const names = fileNames(people.rows, nameColumn), made: Uint8Array[] = []; let without = 0;
      for (const [i, row] of people.rows.entries()) {
        if (stop.current) { setStatus(""); return; }
        setStatus(tx("{done} of {total}", { done: i + 1, total: people.rows.length }));
        const f = cert ? undefined : photoFor(row), p = f ? await bitmap(f) : undefined;
        if (!cert && !p) without++;
        // 200 dots an inch is plenty for A4 text; small cards get 300.
        const k = MM * (cert ? 2 / 3 : 1);
        made.push(await paint(w * k, h * k, c => draw(c, c.canvas.width, c.canvas.height, row, p), as === "png" ? "image/png" : "image/jpeg")); p?.close();
      }
      setStatus(tx("Saving…"));
      const note = [tx("{count} people", { count: made.length }), without ? tx("{count} without a photo", { count: without }) : ""].filter(Boolean).join(" · "), base = cert ? "certificates" : "id-cards";
      setResults([as === "pdf" ? { name: `${base}.pdf`, blob: await pictureSheets(made, w, h, !cert, v.title), note } : { name: `${base}.zip`, blob: await zipOf(Object.fromEntries(made.map((b, i) => [`${names[i]}.png`, b]))), note }]);
    } catch (e) { setError(tx((e as Error).message)); }
    setStatus("");
  };
  const field = (k: keyof typeof v, label: string, area = false, hint?: string) => <Field label={tx(label)} hint={hint && tx(hint)} className={area ? "sm:col-span-2" : ""}>{p => area ? <textarea {...p} rows={2} maxLength={500} className={inputClass} value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} /> : <input {...p} maxLength={120} className={inputClass} value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} />}</Field>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <form className="space-y-4 rounded-2xl border bg-card p-4" onSubmit={e => { e.preventDefault(); void make(); }}>
        <Field label={tx("People, one per line")} hint={tx("Paste from Excel with the headings, or type one name per line.")} error={read.error && tx(read.error)}>{p => <textarea {...p} rows={6} className={`${inputClass} font-mono text-sm`} value={list} onChange={e => { setList(e.target.value); setShown(0); }} />}</Field>
        <Field label={tx("Or open an Excel or CSV file")}>{p => <input {...p} type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt" className={inputClass} onChange={e => void openList(e.target.files?.[0])} />}</Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {cert && <Field label={tx("Design")}>{p => <select {...p} className={inputClass} value={v.design} onChange={e => setV({ ...v, design: e.target.value })}><option value="classic">{tx("Classic border")}</option><option value="modern">{tx("Modern corners")}</option><option value="simple">{tx("Simple frame")}</option></select>}</Field>}
          <Field label={tx("Colour")}>{p => <select {...p} className={inputClass} value={v.colour} onChange={e => setV({ ...v, colour: e.target.value })}>{COLOURS.map(([c, l]) => <option key={c} value={c}>{tx(l)}</option>)}</select>}</Field>
          {field("org", "School or organisation")}{field("title", "Title")}
          {cert ? <>{field("intro", "Words above the name")}{field("name", "Name")}{field("body", "Words below the name", true, "Write a column heading in braces, such as {Place}, to fill it in for each person.")}{field("date", "Date")}{field("sign1", "First signature")}{field("sign2", "Second signature")}</> : field("footer", "Line at the bottom")}
          <Field label={tx("Your logo")}>{p => <input {...p} type="file" accept="image/png,image/jpeg,image/webp" className={inputClass} onChange={e => { const f = e.target.files?.[0]; if (f) void bitmap(f).then(setLogo, x => setError(tx((x as Error).message))); else setLogo(undefined); }} />}</Field>
          {!cert && <Field label={tx("Photos")} hint={tx("Name each photo after the person or the roll number, such as 101.jpg.")}>{p => <input {...p} type="file" multiple accept="image/png,image/jpeg,image/webp" className={inputClass} onChange={e => setPhotos([...e.target.files ?? []])} />}</Field>}
          <Field label={tx("Save as")}>{p => <select {...p} className={inputClass} value={as} onChange={e => setAs(e.target.value as "pdf")}><option value="pdf">{tx(cert ? "One PDF, a page each" : "A4 PDF sheets to cut")}</option><option value="png">{tx("PNG pictures in a ZIP")}</option></select>}</Field>
        </div>
        {unknown.length > 0 && <p role="alert" className="text-sm font-medium text-destructive">{tx("No column is called: {names}", { names: unknown.join(", ") })}</p>}
        <div className="flex flex-wrap items-center gap-2"><Button type="submit" variant="primary" disabled={busy || !people || unknown.length > 0}>{people ? tx("Make {count}", { count: people.rows.length }) : tx("Make")}</Button>{busy && <Button onClick={() => { stop.current = true; }}>{tx("Cancel")}</Button>}<p role="status" className="text-sm text-muted-foreground">{status}</p></div>
      </form>
      <div className="space-y-4">
        <canvas ref={canvas} width={cert ? 1188 : 1011} height={cert ? 840 : 638} role="img" aria-label={`${tx("Preview")}: ${people?.rows[shown]?.[nameColumn] ?? ""}`} className="h-auto w-full rounded-lg border shadow-sm" />
        {people && people.rows.length > 1 && <Field label={tx("Preview")}>{p => <select {...p} className={inputClass} value={shown} onChange={e => setShown(Number(e.target.value))}>{people.rows.map((r, i) => <option key={i} value={i}>{r[nameColumn] || i + 1}</option>)}</select>}</Field>}
        <PdfResults results={results} zipName="cards.zip" error={error} />
      </div>
    </div>
  );
}

/** Tab-separated rows pasted from a sheet, or CSV with quotes. */
function rowsOf(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (t.includes("\t")) return t.split("\n").map(l => l.split("\t"));
  return t.split("\n").map(l => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => m[1]?.replaceAll('""', '"') ?? m[2] ?? ""));
}
