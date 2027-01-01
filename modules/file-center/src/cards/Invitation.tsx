import { beginToolOperation } from "@platform/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { PdfResults, type PdfResult } from "@platform/pdf-tools/results";
import { DESIGNS, invitation, type Invitation } from "./draw";
import { paint, picturePage } from "./output";

type Lang = "en" | "te" | "hi";
type Event = "wedding" | "home" | "birthday" | "naming";
const WORDS: Record<Lang, Record<Event, [occasion: string, invite: string]> & { and: string }> = {
  en: { and: "&", wedding: ["Wedding Ceremony", "warmly invite you and your family to bless the couple at the"], home: ["Housewarming", "warmly invite you and your family to our new home for the"], birthday: ["Birthday Celebration", "warmly invite you and your family to the"], naming: ["Naming Ceremony", "warmly invite you and your family to our baby's"] },
  te: { and: "❖", wedding: ["వివాహ మహోత్సవం", "వధూవరులను ఆశీర్వదించడానికి మీరు కుటుంబ సమేతంగా రావాలని కోరుతున్నాము"], home: ["గృహప్రవేశం", "మా నూతన గృహానికి మీరు కుటుంబ సమేతంగా రావాలని కోరుతున్నాము"], birthday: ["పుట్టినరోజు వేడుక", "మీరు కుటుంబ సమేతంగా రావాలని కోరుతున్నాము"], naming: ["నామకరణ మహోత్సవం", "మా చిన్నారిని ఆశీర్వదించడానికి మీరు కుటుంబ సమేతంగా రావాలని కోరుతున్నాము"] },
  hi: { and: "❖", wedding: ["शुभ विवाह", "वर-वधू को आशीर्वाद देने के लिए आप सपरिवार सादर आमंत्रित हैं"], home: ["गृह प्रवेश", "हमारे नए घर में आप सपरिवार सादर आमंत्रित हैं"], birthday: ["जन्मदिन समारोह", "आप सपरिवार सादर आमंत्रित हैं"], naming: ["नामकरण संस्कार", "हमारे शिशु को आशीर्वाद देने के लिए आप सपरिवार सादर आमंत्रित हैं"] },
};
const W = 1500, H = 2100;

export default function InvitationMaker() {
  const tx = useToolText();
  const [lang, setLang] = useState<Lang>("en"), [event, setEvent] = useState<Event>("wedding"), [design, setDesign] = useState("marigold");
  const [v, setV] = useState({ top: "", hosts: "Lakshmi and Mohan Reddy", name1: "Asha", name2: "Ravi", date: "2027-02-14", time: "10:30", where: "Example Function Hall, Lake Road, Hyderabad", note: "" });
  const [own, setOwn] = useState<{ occasion?: string; invite?: string }>({});
  const [results, setResults] = useState<PdfResult[]>([]), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = WORDS[lang];
  const card = useMemo((): Invitation => {
    const [y, m, d] = v.date.split("-").map(Number), [hh, mm] = v.time.split(":").map(Number), locale = lang === "en" ? "en-GB" : `${lang}-IN`;
    const date = y ? new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(y, m! - 1, d)) : "", time = v.time ? new Intl.DateTimeFormat(lang === "en" ? "en-IN" : locale, { timeStyle: "short" }).format(new Date(2000, 0, 1, hh, mm)) : "";
    return { design, top: v.top, hosts: v.hosts, invite: own.invite ?? words[event][1], occasion: own.occasion ?? words[event][0], names: [v.name1, v.name2].filter(s => s.trim()).join(event === "wedding" ? `\n${words.and}\n` : "\n"), when: [date, time].filter(Boolean).join("\n"), where: v.where, note: v.note };
  }, [design, v, own, words, event, lang]);
  useEffect(() => { const c = canvas.current?.getContext("2d"); if (c) invitation(c, 750, 1050, card); setResults([]); }, [card]);

  const save = async () => {
    const operation = beginToolOperation();
    setBusy(true); setError(null);
    try {
      const png = await paint(W, H, c => invitation(c, W, H, card), "image/png");
      setResults([{ operation, name: "invitation.png", blob: new Blob([png as BlobPart], { type: "image/png" }), note: tx("Picture to send in a message") }, { name: "invitation.pdf", blob: await picturePage(png, 127, 177.8, card.occasion), note: tx("5 × 7 inch page to print") }]);
    } catch (e) { operation.failure(); setError(e instanceof Error ? tx(e.message) : String(e)); }
    setBusy(false);
  };
  const field = (key: keyof typeof v, label: string, o: { type?: string; area?: boolean; wide?: boolean } = {}) => <Field label={tx(label)} className={o.wide ? "sm:col-span-2" : ""}>{p => o.area ? <textarea {...p} rows={2} maxLength={300} className={inputClass} value={v[key]} onChange={e => setV({ ...v, [key]: e.target.value })} /> : <input {...p} type={o.type ?? "text"} maxLength={o.type ? undefined : 120} className={inputClass} value={v[key]} onChange={e => setV({ ...v, [key]: e.target.value })} />}</Field>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <form className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
        <Field label={tx("Event")}>{p => <select {...p} className={inputClass} value={event} onChange={e => { setEvent(e.target.value as Event); setOwn({}); }}><option value="wedding">{tx("Wedding")}</option><option value="home">{tx("Housewarming")}</option><option value="birthday">{tx("Birthday")}</option><option value="naming">{tx("Naming ceremony")}</option></select>}</Field>
        <Field label={tx("Language on the card")}>{p => <select {...p} className={inputClass} value={lang} onChange={e => { setLang(e.target.value as Lang); setOwn({}); }}><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select>}</Field>
        <Field label={tx("Design")} className="sm:col-span-2">{p => <select {...p} className={inputClass} value={design} onChange={e => setDesign(e.target.value)}>{Object.keys(DESIGNS).map(d => <option key={d} value={d}>{tx(({ marigold: "Marigold garland", leaf: "Green leaves", night: "Night sky", rose: "Rose" } as Record<string, string>)[d]!)}</option>)}</select>}</Field>
        {field("top", "Line at the top", { wide: true })}
        {field("hosts", "Hosts", { wide: true })}
        <Field label={tx("Invitation words")} className="sm:col-span-2">{p => <textarea {...p} rows={2} maxLength={300} className={inputClass} value={card.invite} onChange={e => setOwn({ ...own, invite: e.target.value })} />}</Field>
        <Field label={tx("Event title")} className="sm:col-span-2">{p => <input {...p} maxLength={80} className={inputClass} value={card.occasion} onChange={e => setOwn({ ...own, occasion: e.target.value })} />}</Field>
        {field("name1", event === "wedding" ? "First name" : "Name")}{field("name2", event === "wedding" ? "Second name" : "Second line")}
        {field("date", "Date", { type: "date" })}{field("time", "Time", { type: "time" })}
        {field("where", "Place", { area: true, wide: true })}{field("note", "Notes", { area: true, wide: true })}
        <div className="sm:col-span-2"><Button type="submit" variant="primary" disabled={busy}>{busy ? tx("Working…") : tx("Make invitation")}</Button></div>
      </form>
      <div className="space-y-4">
        <canvas ref={canvas} width={750} height={1050} role="img" aria-label={`${tx("Preview")}: ${[card.top, card.hosts, card.invite, card.occasion, card.names, card.when, card.where, card.note].filter(Boolean).join(". ")}`} className="mx-auto h-auto w-full max-w-md rounded-lg border shadow-sm" />
        <PdfResults results={results} zipName="invitation.zip" error={error} />
      </div>
    </div>
  );
}
