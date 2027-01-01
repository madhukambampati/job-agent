import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, Field, OutputFile, SendTo, focusResult, inputClass, useToolText } from "@platform/ui";
import { beginToolOperation } from "@platform/core";
import { matrix, maxBytes, vector } from "./engine";

/** `value` comes from a form given as `children`; without it the person types the text. */
export default function QrGenerator({ value, file = "qr-code", check, children }: { value?: string; file?: string; /** What to verify, shown above the downloads. */ check?: ReactNode; children?: ReactNode } = {}) {
  const tx = useToolText();
  const [typed, setText] = useState(""), text = value ?? typed;
  const [result, setResult] = useState<{ png: File; svg: Blob; size: number }>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  useLayoutEffect(() => { revision.current++; }, [text]);
  useEffect(() => { setResult(undefined); setError(false); }, [value]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const size = new TextEncoder().encode(text).length;
  const tooLong = size > maxBytes;
  useEffect(() => { if (result) focusResult(heading.current); }, [result]);

  async function create() {
    const operation = beginToolOperation(), version = revision.current;
    setBusy(true);
    setError(false);
    try {
      const rows = matrix(text);
      const scale = Math.ceil(768 / rows.length);
      const el = canvas.current!;
      el.width = el.height = rows.length * scale;
      const ctx = el.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, el.width, el.height);
      ctx.fillStyle = "#000";
      rows.forEach((row, y) => row.forEach((dark, x) => { if (dark) ctx.fillRect(x * scale, y * scale, scale, scale); }));
      const blob = await new Promise<Blob | null>(done => el.toBlob(done, "image/png"));
      if (!blob?.size || blob.type !== "image/png") throw new Error();
      const png = new File([blob], `${file}.png`, { type: blob.type });
      const svg = new Blob([vector(rows)], { type: "image/svg+xml" });
      setResult({ png, size: el.width, svg });
      if (version === revision.current) {
        if (svg.size > 0) operation.success();
        else operation.failure();
      }
    } catch {
      if (version === revision.current) operation.failure();
      setError(true);
    }
    finally { setBusy(false); }
  }

  return <div className="grid min-w-0 items-start gap-5 md:grid-cols-2">
    <div className="min-w-0 space-y-4 rounded-2xl border bg-card p-4">
      {children ?? <Field label={tx("Text or web address")} hint={tx("{count} bytes", { count: size }) + " / 1,024"} error={tooLong ? tx("Shorten the text to 1,024 bytes or less.") : undefined}>
        {props => <textarea {...props} value={text} rows={5} dir="auto" spellCheck={false} autoComplete="off" className={inputClass + " resize-y"} disabled={busy} onChange={e => { setText(e.target.value); setResult(undefined); setError(false); }} />}
      </Field>}
      {children && tooLong && <p role="alert" className="text-sm font-medium text-destructive">{tx("Shorten the text to 1,024 bytes or less.")}</p>}
      <p className="text-sm text-muted-foreground">{tx("Anyone who scans the code can read its contents. Avoid private information.")}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy || tooLong || !text.trim()} onClick={create}>{tx("Create QR code")}</Button>
        {!children && <Button disabled={busy || !text} onClick={() => { setText(""); setResult(undefined); setError(false); }}>{tx("Clear")}</Button>}
      </div>
      {error && <p role="alert" className="text-destructive">{tx("Could not create the code. Try shorter text.")}</p>}
    </div>
    <section className="min-w-0 space-y-3 rounded-2xl border bg-card p-4">
      <h2 tabIndex={-1} ref={heading} className="font-semibold" aria-live="polite">{tx(result ? "Scan to check your code" : "Preview")}</h2>
      <canvas className="mx-auto w-full max-w-xs" hidden={!result} ref={canvas} role="img" aria-label={tx("QR code preview")} />
      {result ? <>
        {check}
        <OutputFile name={result.png.name} blob={result.png} note={result.size + " × " + result.size + " px"} />
        <OutputFile name={`${file}.svg`} blob={result.svg} />
        <SendTo files={[result.png]} from={tx("QR Code Generator")} />
      </> : <p className="text-sm text-muted-foreground">{tx(children ? "Fill in the form." : "Enter text or a web address.")}</p>}
    </section>
  </div>;
}
