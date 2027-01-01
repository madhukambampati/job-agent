import { useMemo, useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { CHAT_CSS, chatHtml, peopleIn, readChat, type DateOrder } from "../engine/chat";
import { errorText, PdfPreview, PdfResults } from "../components/pdf-list";
import { usePdfOutput, usePdfResults } from "../components/usePdfOutput";

const PICTURE = /\.(jpe?g|png|webp)$/i, MAX = 300 * 1024 * 1024;

/** A chat the person exported themselves (.txt, or .zip with photos) as a readable PDF. */
export default function ChatToPdf() {
  const tx = useToolText();
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [pictures, setPictures] = useState<Record<string, Uint8Array>>({});
  const [order, setOrder] = useState<DateOrder>("auto");
  const [me, setMe] = useState(""), [title, setTitle] = useState("");
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [photos, setPhotos] = useState(true), [hideNumbers, setHideNumbers] = useState(false);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const inputs = [text, order, me, title, from, to, photos, hideNumbers];
  const { results, error, beginExport } = usePdfResults(inputs);
  const [notes, setNotes] = usePdfOutput<string[]>(inputs, []);
  const read = useMemo(() => { if (!text) return null; try { return { chat: readChat(text, order) }; } catch (e) { return { error: errorText(e) }; } }, [text, order]);
  const people = read?.chat ? peopleIn(read.chat) : [];

  const open = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setProblem(""); setText(""); setPictures({}); setMe(""); setFrom(""); setTo(""); setName(f.name);
    try {
      if (f.size > MAX) throw new Error(tx("This file is larger than 300 MB. Export the chat without media, or split it."));
      const { decodeText } = await import("../engine/epub");
      const bytes = new Uint8Array(await f.arrayBuffer());
      let body: Uint8Array | undefined = bytes; const found: Record<string, Uint8Array> = {};
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        const { openZip } = await import("../browser/convert");
        const parts = await openZip(bytes, n => /\.txt$/i.test(n) || PICTURE.test(n));
        const texts = Object.keys(parts).filter(n => /\.txt$/i.test(n)).sort((a, b) => Number(/chat/i.test(b)) - Number(/chat/i.test(a)) || parts[b]!.length - parts[a]!.length);
        body = texts[0] ? parts[texts[0]] : undefined;
        for (const n of Object.keys(parts)) if (PICTURE.test(n)) found[n.split("/").pop()!] = parts[n]!;
      }
      if (!body?.length) throw new Error(tx("There is no chat text in this file."));
      setPictures(found); setText(decodeText(body)); setTitle(f.name.replace(/\.(txt|zip)$/i, "").replace(/^_chat$/, tx("Chat")));
    } catch (e) { setProblem(errorText(e)); }
  };

  const run = async () => {
    if (!read?.chat) return;
    setBusy(tx("Making PDF…"));
    const { setResults, setError } = beginExport();
    setResults([]); setNotes([]);
    try {
      const { htmlToPdf } = await import("../browser/convert");
      const use = photos ? pictures : {};
      const r = chatHtml(read.chat, { me, title: title || tx("Chat"), from, to, hideNumbers, pictures: new Set(Object.keys(use)) });
      const pdf = await htmlToPdf(r.html, { css: CHAT_CSS, files: use, pageNumbers: true, size: 10.5 }, setBusy);
      const base = (title || "chat").replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, "-").slice(0, 80);
      setResults([{ name: `${base}.pdf`, blob: pdf.blob, note: tx("{count} messages · {pages} pages", { count: r.count, pages: pdf.pages }) }]);
      setNotes([...pdf.notes, ...(r.missing ? [tx("{count} files such as videos, voice notes or missing photos are shown by name only.", { count: r.missing })] : [])]);
    } catch (e) { setError(errorText(e)); }
    setBusy("");
  };

  const check = (label: string, on: boolean, set: (v: boolean) => void) => <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={on} onChange={e => set(e.target.checked)} /><span>{label}</span></label>;
  const count = Object.keys(pictures).length;
  return (
    <div className="space-y-4">
      <FilePicker accept=".txt,.zip,text/plain,application/zip" multiple={false} label={tx("Choose the exported chat")} hint={tx("The .txt or .zip file from Export chat. Nothing is uploaded.")} disabled={!!busy} onFiles={f => void open(f)} />
      {(problem || read?.error) && <p role="alert" className="text-sm font-medium text-destructive">{problem || read?.error}</p>}
      {read?.chat && <>
        <p role="status" className="text-sm break-words">{name}: {tx("{count} messages, {people} people, {photos} photos", { count: read.chat.length, people: people.length, photos: count })}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tx("Title")}>{p => <input {...p} className={inputClass} value={title} maxLength={120} onChange={e => setTitle(e.target.value)} />}</Field>
          <Field label={tx("Which one is you?")} hint={tx("Your messages go on the right.")}>{p => <select {...p} className={inputClass} value={me} onChange={e => setMe(e.target.value)}><option value="">{tx("Nobody")}</option>{people.map(n => <option key={n}>{n}</option>)}</select>}</Field>
          <Field label={tx("From date")}>{p => <input {...p} type="date" className={inputClass} value={from} onChange={e => setFrom(e.target.value)} />}</Field>
          <Field label={tx("To date")}>{p => <input {...p} type="date" className={inputClass} value={to} onChange={e => setTo(e.target.value)} />}</Field>
          <Field label={tx("Dates in this file are written")}>{p => <select {...p} className={inputClass} value={order} onChange={e => setOrder(e.target.value as DateOrder)}><option value="auto">{tx("Detect")}</option><option value="dmy">{tx("Day first")}</option><option value="mdy">{tx("Month first")}</option></select>}</Field>
        </div>
        {count > 0 && check(tx("Include photos"), photos, setPhotos)}
        {check(tx("Hide phone numbers"), hideNumbers, setHideNumbers)}
        <Button variant="primary" disabled={!!busy} onClick={() => void run()}>{busy ? tx("Making PDF…") : tx("Make PDF")}</Button>
        <p role="status" className="text-sm text-muted-foreground">{busy}</p>
      </>}
      <PdfResults results={results} zipName="chat.zip" error={error} />
      {results[0] && <PdfPreview blob={results[0].blob} />}
      {notes.length > 0 && <ul className="list-disc space-y-1 rounded-lg border bg-card p-3 ps-8 text-sm">{notes.map(n => <li key={n}>{n}</li>)}</ul>}
    </div>
  );
}
