import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { openPdf, PdfError, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";

/** Adds a password (AES-256) to a PDF. */
export default function ProtectPdf() {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [printing, setPrinting] = useState(true);
  const [copying, setCopying] = useState(true);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<PdfResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pwError = pw && pw.length < 6 ? "Use at least 6 characters; longer is safer." : undefined;
  const confirmError = confirm && confirm !== pw ? "The passwords don't match." : undefined;

  const run = async () => {
    if (!it?.bytes) return;
    setBusy(true);
    setError(null);
    setResults([]);
    try {
      const doc = await openPdf(it.bytes, it.password);
      const bytes = await savePdf(doc, { password: { user: pw, allowPrinting: printing, allowCopying: copying, allowEditing: editing } });
      // Check that the saved file really needs the password, and that the password opens it.
      let locked = false;
      try {
        await openPdf(bytes);
      } catch (e) {
        locked = e instanceof PdfError && e.code === "needs-password";
      }
      if (!locked) throw new Error("The saved file opened without the password, so it was not kept.");
      await openPdf(bytes, pw);
      setResults([{ name: outName(it.file.name, "-protected"), blob: pdfBlob(bytes), note: "Checked: it needs the password to open." }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => { list.add(f); setResults([]); }} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      <form
        aria-labelledby="protect-heading"
        className="space-y-3 rounded-2xl border bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <h2 id="protect-heading" className="font-semibold">Set a password</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Password" error={pwError}>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={inputClass} value={pw} onChange={(e) => setPw(e.target.value)} />}
          </Field>
          <Field label="Type it again" error={confirmError}>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          </Field>
        </div>
        <fieldset className="space-y-1 text-sm">
          <legend className="font-medium">Once opened, allow</legend>
          {([["Printing", printing, setPrinting], ["Copying text", copying, setCopying], ["Editing and comments", editing, setEditing]] as const).map(([label, v, set]) => (
            <label key={label} className="flex items-center gap-2">
              <input type="checkbox" className="accent-[var(--primary)]" checked={v} onChange={(e) => set(e.target.checked)} />
              {label}
            </label>
          ))}
          <p className="text-xs text-muted-foreground">These limits are requests that most viewers honour; anyone with the password can still read the content.</p>
        </fieldset>
        <Button type="submit" variant="primary" disabled={!it || busy || !pw || Boolean(pwError) || confirm !== pw}>
          {busy ? "Protecting…" : "Protect PDF"}
        </Button>
        <p className="text-xs text-muted-foreground">Uses AES-256 encryption. The password is not stored anywhere and can't be recovered: if you forget it, the file can't be opened.</p>
      </form>
      <PdfResults busy={Boolean(busy)} onRestart={() => { list.clear(); setResults([]); }} results={results} zipName="protected.zip" error={error} />
    </div>
  );
}
