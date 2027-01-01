import { beginToolOperation } from "@platform/core";
import { useEffect, useState } from "react";
import { Button } from "@platform/ui";
import { countWords } from "../engine/word-count";
import { pageLines } from "../browser/pdfjs";
import { errorText, outName, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfOutput, usePdfResults } from "../components/usePdfOutput";

export type TextMode = "text" | "words" | "html";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Reads the text layer of a PDF: as plain text, as simple HTML, or as word and character counts. */
export default function PdfText({ mode }: { mode: TextMode }) {
  const list = usePdfList(false, "extract");
  const it = list.ready[0];
  const [read, setRead] = usePdfOutput<{ pages: string[]; count: ReturnType<typeof beginToolOperation> | null } | null>([list.items, mode], null);
  const pages = read?.pages;
  const [busy, setBusy] = useState("");
  const { results, error, beginExport } = usePdfResults([list.items, mode]);

  const run = async () => {
    if (!it?.view || !it.pages) return;
    const { setResults, setError, operation } = beginExport();
    setResults([]); setRead(null);
    try {
      const out: string[] = [];
      for (let i = 0; i < it.pages; i++) { setBusy(`Reading page ${i + 1} of ${it.pages}…`); out.push(await pageLines(it.view, i)); }
      setRead({ pages: out, count: mode === "words" ? operation : null });
      if (mode === "text") setResults([{ name: outName(it.file.name, "", "txt"), blob: new Blob([out.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join("\n\n")], { type: "text/plain;charset=utf-8" }) }]);
      if (mode === "html") {
        const body = out.map((t, i) => `<section id="page-${i + 1}">\n<h2>Page ${i + 1}</h2>\n${t.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>\n")}</p>`).join("\n")}\n</section>`).join("\n");
        const html = `<!doctype html>\n<html><head><meta charset="utf-8"><title>${esc(it.file.name)}</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font-family:system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.6}h2{font-size:1rem;color:#666;border-top:1px solid #ddd;padding-top:1rem}</style></head>\n<body>\n${body}\n</body></html>\n`;
        setResults([{ name: outName(it.file.name, "", "html"), blob: new Blob([html], { type: "text/html;charset=utf-8" }) }]);
      }
    } catch (e) { setError(errorText(e)); }
    setBusy("");
  };

  const all = pages?.join("\n") ?? "";
  const words = countWords(all);
  const empty = pages && !all.trim();
  useEffect(() => {
    if (!empty && Number.isFinite(words)) read?.count?.success();
  }, [read, empty, words]);

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} disabled={!!busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it && <Button variant="primary" disabled={!!busy} onClick={() => void run()}>{busy || (mode === "words" ? "Count words" : mode === "html" ? "Convert to HTML" : "Extract text")}</Button>}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {empty && <p role="status" className="text-sm font-medium">No text was found. The pages may be scans or pictures. Try <a href="/pdf-ocr" className="underline underline-offset-2">Scanned PDF to Text (OCR)</a> to recognise printed text on this device.</p>}
      {pages && !empty && mode === "words" && (
        <section aria-label="Counts" className="space-y-3 rounded-2xl border bg-card p-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-muted-foreground">Words</dt><dd className="text-2xl font-semibold" data-testid="word-count">{words.toLocaleString()}</dd></div>
            <div><dt className="text-muted-foreground">Characters</dt><dd className="text-2xl font-semibold">{[...all.replace(/\n/g, "")].length.toLocaleString()}</dd></div>
            <div><dt className="text-muted-foreground">Without spaces</dt><dd className="text-2xl font-semibold">{[...all.replace(/\s/g, "")].length.toLocaleString()}</dd></div>
            <div><dt className="text-muted-foreground">Reading time</dt><dd className="text-2xl font-semibold">{Math.max(1, Math.round(words / 230))} min</dd></div>
          </dl>
          <details><summary className="cursor-pointer text-sm font-medium">Words per page</summary>
            <ol className="mt-2 grid grid-cols-2 gap-1 text-sm sm:grid-cols-4">{pages.map((p, i) => <li key={i}>Page {i + 1}: {countWords(p).toLocaleString()}</li>)}</ol>
          </details>
          <p className="text-xs text-muted-foreground">Counts words in the text layer, including headers, footers and page numbers. Decimals, grouped numbers and hyphenated words count as one each. Text in pictures is excluded.</p>
        </section>
      )}
      {pages && !empty && mode !== "words" && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Preview</span>
          <textarea readOnly value={pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join("\n\n")} rows={14} className="w-full rounded-lg border bg-background p-2 font-mono text-xs" />
        </label>
      )}
      <PdfResults hasContent={!empty} busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="text.zip" error={null} />
    </div>
  );
}
