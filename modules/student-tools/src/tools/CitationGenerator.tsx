import { useState } from "react";
import { useSettledOperation, Button, inputClass } from "@platform/ui";
import { cite, type Person, type Source, type SourceType, type Style } from "../engine";
import { card } from "../ui";

const FIELDS: Record<SourceType, [keyof Source, string][]> = {
  book: [["year", "Year"], ["edition", "Edition (e.g. 2nd)"], ["publisher", "Publisher"], ["doi", "DOI (optional)"], ["url", "URL (optional)"]],
  article: [["year", "Year"], ["journal", "Journal"], ["volume", "Volume"], ["issue", "Issue"], ["pages", "Pages (e.g. 45-67)"], ["doi", "DOI"], ["url", "URL (if no DOI)"]],
  website: [["publisher", "Website or organisation"], ["year", "Year published"], ["month", "Month (1–12)"], ["day", "Day"], ["url", "URL"], ["accessed", "Date accessed (MLA, e.g. 5 Dec. 2026)"]],
};

/** APA 7 and MLA 9 references for books, journal articles and web pages, kept as a list in the tab. */
export default function CitationGenerator() {
  const [style, setStyle] = useState<Style>("apa");
  const [src, setSrc] = useState<Source>({ type: "book", authors: [{ given: "", family: "" }], title: "" });
  const [list, setList] = useState<{ text: string; html: string }[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const out = cite(src, style);
  const operation = useSettledOperation(out.error ? "failure" : !out.missing.length && out.text && out.html ? "success" : null);
  const setA = (i: number, p: Partial<Person>) => setSrc({ ...src, authors: src.authors.map((a, j) => (j === i ? { ...a, ...p } : a)) });
  const copy = async (text: string, html: string) => {
    try {
      if ("ClipboardItem" in window) await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
      else await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch { setCopied(null); }
  };
  const sorted = [...list].sort((a, b) => a.text.localeCompare(b.text));
  return (
    <div className="space-y-4" onChangeCapture={() => operation.change()}>
      <div className="flex flex-wrap gap-4 text-sm">
        <fieldset className="flex gap-3"><legend className="sr-only">Style</legend>
          {(["apa", "mla"] as Style[]).map((s) => <label key={s} className="flex items-center gap-1"><input type="radio" name="style" className="accent-[var(--primary)]" checked={style === s} onChange={() => setStyle(s)} />{s === "apa" ? "APA 7th" : "MLA 9th"}</label>)}
        </fieldset>
        <label className="flex items-center gap-2">Source type
          <select className="rounded-lg border bg-background px-2 py-1" value={src.type} onChange={(e) => setSrc({ ...src, type: e.target.value as SourceType })}>
            <option value="book">Book</option><option value="article">Journal article</option><option value="website">Web page</option>
          </select>
        </label>
      </div>
      <section aria-labelledby="src" className={card}>
        <h2 id="src" className="font-semibold">Source details</h2>
        <fieldset className="space-y-2"><legend className="text-xs font-medium text-muted-foreground">Authors (for an organisation, put its name in "Family name")</legend>
          {src.authors.map((a, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <label className="flex-1 text-xs text-muted-foreground">Given names of author {i + 1}<input className={inputClass} value={a.given} onChange={(e) => setA(i, { given: e.target.value })} /></label>
              <label className="flex-1 text-xs text-muted-foreground">Family name of author {i + 1}<input className={inputClass} value={a.family} onChange={(e) => setA(i, { family: e.target.value })} /></label>
              {src.authors.length > 1 && <Button variant="ghost" aria-label={`Remove author ${i + 1}`} onClick={() => setSrc({ ...src, authors: src.authors.filter((_, j) => j !== i) })}>×</Button>}
            </div>
          ))}
          <Button onClick={() => setSrc({ ...src, authors: [...src.authors, { given: "", family: "" }] })} disabled={src.authors.length >= 30}>Add author</Button>
        </fieldset>
        <label className="block text-xs text-muted-foreground">Title<input className={inputClass} value={src.title} onChange={(e) => setSrc({ ...src, title: e.target.value })} /></label>
        <div className="grid gap-2 sm:grid-cols-3">
          {FIELDS[src.type].map(([k, l]) => <label key={k} className="text-xs text-muted-foreground">{l}<input className={inputClass} value={(src[k] as string | undefined) ?? ""} onChange={(e) => setSrc({ ...src, [k]: e.target.value })} /></label>)}
        </div>
      </section>
      <section aria-labelledby="ref" className={card}>
        <h2 id="ref" className="font-semibold">Reference</h2>
        {out.error && <p role="alert" className="text-sm text-destructive">{out.error}</p>}
        <p className="rounded-lg border bg-background p-3 ps-8 -indent-5" data-testid="citation" dangerouslySetInnerHTML={{ __html: out.html || "&nbsp;" }} />
        {out.missing.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-400">Missing: {out.missing.join(", ")}.</p>}
        {style === "apa" && <p className="text-xs text-muted-foreground">APA uses sentence case for titles. Capitalise proper nouns (names, places) yourself; words you typed with capitals inside them are kept.</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void copy(out.text, out.html)} disabled={!out.text}>Copy</Button>
          <Button variant="primary" onClick={() => setList([...list, { text: out.text, html: out.html }])} disabled={!out.text}>Add to list</Button>
        </div>
        {copied === out.text && <p role="status" className="text-sm">Copied with italics.</p>}
      </section>
      {list.length > 0 && (
        <section aria-labelledby="refs" className={card}>
          <h2 id="refs" className="font-semibold">{style === "apa" ? "References" : "Works Cited"} ({list.length})</h2>
          <ol className="space-y-2" aria-label="Reference list">{sorted.map((r) => <li key={r.text} className="ps-8 -indent-5" dangerouslySetInnerHTML={{ __html: r.html }} />)}</ol>
          <div className="flex gap-2">
            <Button onClick={() => void copy(sorted.map((r) => r.text).join("\n"), sorted.map((r) => `<p>${r.html}</p>`).join(""))}>Copy all</Button>
            <Button variant="ghost" onClick={() => setList([])}>Clear list</Button>
          </div>
          <p className="text-xs text-muted-foreground">Sorted alphabetically. The list is not saved when you close the tab. Entries keep the style they were made in.</p>
        </section>
      )}
    </div>
  );
}
