import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { openPdf, PdfError, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, pdfSecretProps, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

/** Adds a password (AES-256) to a PDF. */
export default function ProtectPdf({ change = false }: { change?: boolean } = {}) {
  const list = usePdfList(false, "manage");
  const it = list.ready[0];
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [printing, setPrinting] = useState(true);
  const [copying, setCopying] = useState(true);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items, pw, confirm, printing, copying, editing]);

  const pwError = pw && pw.length < 6 ? "Use at least 6 characters; longer is safer." : undefined;
  const confirmError = confirm && confirm !== pw ? "The passwords don't match." : undefined;

  const canProtect = !!it && !busy && !!pw && !pwError && confirm === pw;
  const run = async () => {
    if (!canProtect || !it?.bytes) return;
    setBusy(true);
    const { setResults, setError } = beginExport();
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
      setResults([{ name: outName(it.file.name, change ? "-new-password" : "-protected"), blob: pdfBlob(bytes), note: "Checked: it needs the password to open." }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const onSecretKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing && !e.repeat) {
      e.preventDefault();
      void run();
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label={change ? "Choose a password-protected PDF" : "Choose a PDF"} onFiles={list.add} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      <section aria-labelledby="protect-heading" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="protect-heading" className="font-semibold">{change ? "Set a new password" : "Set a password"}</h2>
        {change && it && !it.password && <p className="text-sm">This PDF opens without a password. Saving will add one.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={change ? "New password" : "Password"} error={pwError}>
            {(p) => <input {...p} {...pdfSecretProps} onKeyDown={onSecretKey} className={inputClass} value={pw} onChange={(e) => setPw(e.target.value)} />}
          </Field>
          <Field label={change ? "New password again" : "Type it again"} error={confirmError}>
            {(p) => <input {...p} {...pdfSecretProps} onKeyDown={onSecretKey} className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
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
        <Button type="button" variant="primary" disabled={!canProtect} onClick={() => void run()}>
          {busy ? "Protecting…" : change ? "Save with the new password" : "Protect PDF"}
        </Button>
        <p className="text-xs text-muted-foreground">Uses AES-256 encryption. Toolkit cannot recover a forgotten password. If your browser offers to save it, decline on a shared device.</p>
      </section>
      <PdfResults busy={Boolean(busy)} onRestart={() => { setPw(""); setConfirm(""); list.clear(); }} results={results} zipName="protected.zip" error={error} />
    </div>
  );
}
