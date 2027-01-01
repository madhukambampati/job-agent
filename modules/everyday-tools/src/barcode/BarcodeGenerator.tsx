import { useEffect, useRef, useState } from "react";
import { Button, Field, OutputFile, SendTo, focusResult, inputClass } from "@platform/ui";
import { beginToolOperation } from "@platform/core";
import { makeZip } from "@platform/image-tools/ui";
import { barcode, BarcodeError, draw, fileName, FORMATS, type Barcode, type Format } from "./engine";

const MAX = 200;
interface Made { code: Barcode; png: File; svg: File }

const errorOf = (e: unknown) => e instanceof BarcodeError ? e.message : "The barcode couldn't be made. Try a shorter value.";

export default function BarcodeGenerator() {
  const [format, setFormat] = useState<Format>("CODE128");
  const [text, setText] = useState("");
  const [scale, setScale] = useState(4);
  const [height, setHeight] = useState(60);
  const [label, setLabel] = useState(true);
  const [made, setMade] = useState<Made[]>([]);
  const [zip, setZip] = useState<Blob>();
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const example = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const info = FORMATS.find(f => f.id === format)!;
  const values = [...new Set(text.split(/\r?\n/).map(s => s.trim()).filter(Boolean))];
  useEffect(() => { if (made.length) focusResult(heading.current); }, [made]);
  const clear = () => { setMade([]); setZip(undefined); setErrors([]); };

  async function create() {
    const operation = example.current ? undefined : beginToolOperation();
    clear();
    setBusy(true);
    const out: Made[] = [], problems: string[] = [];
    const canvas = document.createElement("canvas");
    for (const v of values.slice(0, MAX)) {
      try {
        const code = barcode(v, format, { scale, height, label });
        draw(code, canvas);
        const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/png"));
        if (!blob) throw new Error();
        const name = fileName(code.value);
        out.push({ code, png: new File([blob], `${name}.png`, { type: "image/png" }), svg: new File([code.svg], `${name}.svg`, { type: "image/svg+xml" }) });
      } catch (e) { problems.push(values.length > 1 ? `${v.slice(0, 40)}: ${errorOf(e)}` : errorOf(e)); }
    }
    if (out.length > 1) setZip(await makeZip(out.flatMap(m => [{ name: m.png.name, blob: m.png }, { name: m.svg.name, blob: m.svg }])));
    setMade(out); setErrors(problems); setBusy(false);
    if (out.length && out.length === values.length && out.every(m => m.png.size && m.svg.size)) operation?.success();
    else operation?.failure();
  }

  return <div className="grid min-w-0 items-start gap-5 md:grid-cols-2">
    <div className="min-w-0 space-y-4 rounded-2xl border bg-card p-4">
      <Field label="Barcode type">
        {p => <select {...p} className={inputClass} value={format} disabled={busy} onChange={e => { setFormat(e.target.value as Format); clear(); }}>{FORMATS.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select>}
      </Field>
      <Field label="Values, one per line" hint={info.hint} error={values.length > MAX ? `Use up to ${MAX} values at a time. This has ${values.length}.` : undefined}>
        {p => <textarea {...p} rows={5} value={text} spellCheck={false} autoComplete="off" disabled={busy} className={`${inputClass} resize-y font-mono`} onChange={e => { example.current = false; setText(e.target.value); clear(); }} />}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Size">
          {p => <select {...p} className={inputClass} value={scale} disabled={busy} onChange={e => { setScale(Number(e.target.value)); clear(); }}><option value={2}>Small</option><option value={4}>Medium</option><option value={8}>Large (print)</option></select>}
        </Field>
        <Field label="Bar height">
          {p => <select {...p} className={inputClass} value={height} disabled={busy} onChange={e => { setHeight(Number(e.target.value)); clear(); }}><option value={30}>Short</option><option value={60}>Normal</option><option value={90}>Tall</option></select>}
        </Field>
      </div>
      <label className="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" checked={label} disabled={busy} onChange={e => { setLabel(e.target.checked); clear(); }} /> Write the value under the bars</label>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy || !values.length || values.length > MAX} onClick={() => void create()}>{values.length > 1 ? `Create ${values.length} barcodes` : "Create barcode"}</Button>
        <Button disabled={busy} onClick={() => { example.current = true; setText(info.sample); clear(); }}>Use an example</Button>
      </div>
    </div>
    <section className="min-w-0 space-y-3 rounded-2xl border bg-card p-4" aria-label="Result">
      <h2 ref={heading} tabIndex={-1} className="font-semibold" aria-live="polite">{made.length ? made.length === 1 ? "Your barcode" : `${made.length} barcodes` : "Preview"}</h2>
      {errors.length > 0 && <ul role="alert" className="space-y-1 text-sm font-medium text-destructive">{errors.slice(0, 10).map(e => <li key={e} className="break-words">{e}</li>)}{errors.length > 10 && <li>And {errors.length - 10} more.</li>}</ul>}
      {!made.length && !errors.length && <p className="text-sm text-muted-foreground">Enter one or more values, then create the barcodes.</p>}
      {zip && <OutputFile name="barcodes.zip" blob={zip} note={`${made.length} PNG and ${made.length} SVG files`} />}
      {made.length === 1 && <>
        <Preview file={made[0]!.svg} text={made[0]!.code.text} />
        <OutputFile name={made[0]!.png.name} blob={made[0]!.png} note={`${made[0]!.code.width} × ${made[0]!.code.height} px`} />
        <OutputFile name={made[0]!.svg.name} blob={made[0]!.svg} note="Sharp at any size, best for printing" />
        <SendTo files={[made[0]!.png]} from="Barcode Generator" />
      </>}
      {made.length > 1 && <ul className="grid max-h-[32rem] gap-3 overflow-y-auto sm:grid-cols-2" tabIndex={0} aria-label="Barcodes">{made.map(m => <li key={m.code.value}><Preview file={m.svg} text={m.code.text} /></li>)}</ul>}
    </section>
  </div>;
}

function Preview({ file, text }: { file: File; text: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  return url ? <img src={url} alt={`Barcode for ${text}`} className="mx-auto max-h-48 w-full rounded-lg border bg-white object-contain p-1" /> : null;
}
