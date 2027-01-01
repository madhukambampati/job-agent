import { useState } from "react";
import { Button } from "@platform/ui";
import { openPdf, savePdf, scanPdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

/**
 * Removes the password from a PDF whose password the user knows. It never guesses or bypasses a
 * password: the file has to be opened with it first.
 */
export default function UnlockPdf() {
  const list = usePdfList(false, "manage");
  const it = list.ready[0];
  const [authorised, setAuthorised] = useState(false);
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items, authorised]);
  const encrypted = Boolean(it?.scan?.encrypted);

  const run = async () => {
    if (!it?.bytes || !encrypted || !it.password || !authorised || busy) return;
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      const bytes = await savePdf(await openPdf(it.bytes, it.password));
      if (scanPdf(bytes).encrypted) throw new Error("The saved file is still encrypted.");
      await openPdf(bytes);
      setResults([{ name: outName(it.file.name, "-unlocked"), blob: pdfBlob(bytes), note: "Checked: it opens without a password." }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => { list.add(f); setAuthorised(false); }} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it && !encrypted && <p className="text-sm text-muted-foreground">This PDF has no password or restrictions, so there is nothing to remove.</p>}
      {it && encrypted && !it.password && <p role="alert">This file opens without a password. Toolkit cannot verify authorization for a restrictions-only PDF. Ask the owner for an authorized copy.</p>}
      {it && encrypted && it.password && (
        <section aria-labelledby="unlock-heading" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="unlock-heading" className="font-semibold">Remove password</h2>
          <p className="text-sm text-muted-foreground">The password you entered opened the file. The new copy has no password and no restrictions.</p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={authorised} onChange={(e) => setAuthorised(e.target.checked)} />
            <span>I own this document or am allowed to remove its protection.</span>
          </label>
          <Button variant="primary" disabled={!authorised || busy} onClick={() => void run()}>
            {busy ? "Unlocking…" : "Remove password"}
          </Button>
          <p className="text-xs text-muted-foreground">The title, author and other document details are not kept in the unlocked copy (a limitation of the PDF library used). Pages, text and links are.</p>
        </section>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={() => { list.clear(); setAuthorised(false); }} results={results} zipName="unlocked.zip" error={error} />
    </div>
  );
}
