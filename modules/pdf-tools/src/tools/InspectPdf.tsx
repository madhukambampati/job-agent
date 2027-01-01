import { useEffect, useState } from "react";
import { DownloadButton, downloadFile } from "@platform/ui";
import { inspectPdf, openPdf, type PdfReport } from "../engine";
import { errorText, formatBytes, PdfFileList, PdfPicker, usePdfReader } from "../components/pdf-list";

export type InspectMode = "all" | "pages" | "sizes" | "version" | "fonts" | "attachments" | "colors" | "size";

const MM = 25.4 / 72;
const mm = (pt: number) => Math.round(pt * MM);
const inch = (pt: number) => (pt / 72).toFixed(2);

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-start text-sm">
        <caption className="mb-1 text-start font-semibold">{caption}</caption>
        <thead><tr className="border-b">{head.map((h) => <th key={h} scope="col" className="px-2 py-1 font-medium text-muted-foreground">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b last:border-0">{r.map((c, j) => <td key={j} className="px-2 py-1 align-top">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Reads a PDF's facts: pages and paper sizes, version, fonts, attachments, colour spaces and what takes up space. Nothing is changed. */
export default function InspectPdf({ mode = "all" }: { mode?: InspectMode }) {
  const { list, add, operation } = usePdfReader();
  const it = list.ready[0];
  const [report, setReport] = useState<PdfReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReport(null); setError(null);
    if (!it?.bytes) return;
    let live = true;
    void openPdf(it.bytes, it.password).then((doc) => {
      if (!live) return;
      const result = inspectPdf(doc, it.bytes!);
      setReport(result);
      if (result.pages.length && result.pages.length === it.pages) operation?.success();
      else operation?.failure();
    }).catch((e) => {
      if (live) { operation?.failure(); setError(errorText(e)); }
    });
    return () => { live = false; };
  }, [it?.id, it?.bytes, it?.password, it?.pages, operation]);

  const show = (m: InspectMode) => mode === "all" || mode === m;
  const r = report;
  const sizeGroups = r ? (() => {
    const map = new Map<string, number[]>();
    r.pages.forEach((p, i) => { const k = `${p.paper} · ${Math.round(p.width)} × ${Math.round(p.height)} pt (${mm(p.width)} × ${mm(p.height)} mm, ${inch(p.width)} × ${inch(p.height)} in)${p.rotation ? ` · rotated ${p.rotation}°` : ""}`; map.set(k, [...(map.get(k) ?? []), i + 1]); });
    return [...map];
  })() : [];
  const ranges = (pages: number[]) => pages.reduce<string[]>((acc, p, i) => { if (i && p === pages[i - 1]! + 1) { const last = acc.pop()!; acc.push(`${last.split("-")[0]}-${p}`); } else acc.push(String(p)); return acc; }, []).join(", ");

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={add} />
      <PdfFileList list={list} label="Chosen PDF" />
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {r && (
        <section aria-label="Report" className="space-y-5 rounded-2xl border bg-card p-4">
          {(show("pages") || show("version")) && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
              {show("pages") && <><dt className="text-muted-foreground">Pages</dt><dd className="text-2xl font-semibold" data-testid="page-count">{r.pages.length}</dd></>}
              {show("pages") && <><dt className="text-muted-foreground">File size</dt><dd>{formatBytes(r.fileSize)}</dd></>}
              {show("version") && <><dt className="text-muted-foreground">PDF version</dt><dd data-testid="pdf-version">{r.version}</dd></>}
              {show("version") && <><dt className="text-muted-foreground">Password or restrictions</dt><dd>{it?.scan?.encrypted ? "Yes" : "No"}</dd></>}
              {show("version") && <><dt className="text-muted-foreground">Tagged (accessibility structure)</dt><dd>{r.tagged ? "Yes" : "No"}</dd></>}
              {show("version") && <><dt className="text-muted-foreground">Fast web view</dt><dd>{r.linearized ? "Yes" : "No"}</dd></>}
              {show("version") && <><dt className="text-muted-foreground">Form fields</dt><dd>{r.hasForms ? "Yes" : "No"}</dd></>}
              {show("version") && <><dt className="text-muted-foreground">Attachments</dt><dd>{r.attachments.length}</dd></>}
            </dl>
          )}
          {(show("pages") || show("sizes")) && (
            <Table caption="Page sizes" head={["Size", "Pages"]} rows={sizeGroups.map(([k, p]) => [k, `${ranges(p)} (${p.length})`])} />
          )}
          {show("fonts") && (r.fonts.length ? (
            <>
              <Table caption={`Fonts (${r.fonts.length})`} head={["Font", "Type", "Embedded", "Pages"]} rows={r.fonts.map((f) => [f.name, f.type || "—", f.embedded ? (f.subset ? "Yes (subset)" : "Yes") : "No", ranges(f.pages)])} />
              {r.fonts.some((f) => !f.embedded) && <p className="text-xs text-muted-foreground">Fonts that aren't embedded are replaced by a similar font on the reader's device, so the text can look different or reflow. Print shops usually ask for every font to be embedded.</p>}
            </>
          ) : <p className="text-sm">No fonts are used: the pages have no real text (they may be scans or pictures).</p>)}
          {show("attachments") && (r.attachments.length ? (
            <div className="space-y-2">
              <h3 className="font-semibold">Attachments ({r.attachments.length})</h3>
              <ul className="space-y-2">
                {r.attachments.map((a, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-3 rounded-lg border p-2 text-sm">
                    <span className="min-w-0 flex-1 truncate"><span className="font-medium">{a.name}</span> · {formatBytes(a.size)}{a.description ? ` · ${a.description}` : ""}</span>
                    <DownloadButton result={a} onClick={() => downloadFile(a.name, new Blob([a.bytes() as BlobPart]))} aria-label={`Save ${a.name}`}>Save</DownloadButton>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">Attachments can contain anything, including programs. Only open ones you expect from someone you trust.</p>
            </div>
          ) : <p className="text-sm">This PDF has no attached files.</p>)}
          {show("colors") && (
            <>
              {Object.keys(r.colorSpaces).length ? <Table caption="Image colour spaces" head={["Colour space", "Images"]} rows={Object.entries(r.colorSpaces)} /> : <p className="text-sm">No images.</p>}
              {Object.keys(r.annotations).length > 0 && <Table caption="Annotations" head={["Type", "Count"]} rows={Object.entries(r.annotations)} />}
              {r.colorSpaces["CMYK (ICC)"] || r.colorSpaces.CMYK ? <p className="text-xs text-muted-foreground">CMYK images are meant for print; screens show them converted to RGB.</p> : null}
            </>
          )}
          {show("size") && (() => {
            const s = r.size, total = Math.max(1, r.fileSize);
            const rows: [string, number][] = [["Images" + (s.imageCount ? ` (${s.imageCount})` : ""), s.images], ["Fonts", s.fonts], ["Page content (text and drawings)", s.content], ["Attachments", s.attachments], ["Metadata", s.metadata], ["Structure and other", s.other]];
            const top = [...rows].sort((a, b) => b[1] - a[1])[0]!;
            return (
              <div className="space-y-2">
                <h3 className="font-semibold">What takes up space</h3>
                <ul className="space-y-1.5 text-sm">
                  {rows.map(([k, v]) => (
                    <li key={k}>
                      <div className="flex justify-between"><span>{k}</span><span className="tabular-nums" title={v + " bytes"}>{formatBytes(v)} · {Math.round((v / total) * 100)}%</span></div>
                      <div className="h-2 overflow-hidden rounded bg-muted" aria-hidden><div className="h-full bg-primary" style={{ width: `${Math.min(100, (v / total) * 100)}%` }} /></div>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">Estimates count stored streams once. Structure and other includes file overhead and unclassified data. Percentages are rounded. {top[0].startsWith("Images") && top[1] / total > 0.5 ? "Images are most of this file: Compress PDF can make it much smaller." : top[0] === "Fonts" ? "Fonts are a large part: this is normal for short documents with embedded fonts." : ""}</p>
              </div>
            );
          })()}
        </section>
      )}
    </div>
  );
}
