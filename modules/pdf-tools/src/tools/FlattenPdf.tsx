import { useEffect, useState } from "react";
import { Button } from "@platform/ui";
import { flattenForms, openPdf, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfOutput, usePdfResults } from "../components/usePdfOutput";

/** Turns filled-in form fields into ordinary page content so they can't be changed. */
export default function FlattenPdf() {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport, setInputError } = usePdfResults([list.items]);
  const [hasFields, setHasFields] = usePdfOutput<boolean | null>([it], null);
  useEffect(() => {
    if (!it?.view) return;
    void it.view.getFieldObjects().then(fields => {
      setHasFields(!!fields?.size);
    }).catch(e => setInputError(errorText(e)));
  }, [it, setHasFields, setInputError]);
  const run = async () => {
    if (!it?.bytes || !hasFields) return;
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      const doc = await openPdf(it.bytes, it.password);
      const n = flattenForms(doc);
      if (!n) throw new Error("This PDF has no form fields to flatten.");
      setResults([{ name: outName(it.file.name, "-flattened"), blob: pdfBlob(await savePdf(doc)), note: `${n} field${n === 1 ? "" : "s"} flattened` }]);
    } catch (e) { setError(e instanceof Error && e.message.startsWith("This PDF has no") ? e.message : errorText(e)); }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a filled-in PDF form" onFiles={list.add} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it && hasFields === null && !error && <p role="status" className="text-sm">Checking for form fields…</p>}
      {hasFields === false && <p role="alert" className="rounded-xl border bg-card p-4 text-sm">This PDF has no form fields to flatten.</p>}
      {it && hasFields && (
        <section className="space-y-3 rounded-2xl border bg-card p-4" aria-label="Flatten">
          <p className="text-sm text-muted-foreground">The values you typed stay visible and print as before, but can no longer be edited. Keep the original if you may need to change answers later.</p>
          <Button variant="primary" disabled={busy} onClick={() => void run()}>{busy ? "Flattening…" : "Flatten form"}</Button>
        </section>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="flattened.zip" error={error} />
    </div>
  );
}
