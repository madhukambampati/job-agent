import { useMemo, useState } from "react";
import { useSettledOperation, inputClass } from "@platform/ui";
import { stats, topWords } from "./engine";

const MAX = 2_000_000;
const mins = (m: number) => (m < 1 ? `${Math.max(0, Math.round(m * 60))} sec` : `${Math.floor(m)} min ${Math.round((m % 1) * 60)} sec`);

/** Live word, character, sentence and paragraph counts with reading time. */
export default function WordCounter() {
  const [text, setText] = useState("");
  const s = useMemo(() => stats(text), [text]);
  const top = useMemo(() => topWords(text, 8), [text]);
  const items: [string, string][] = [["Words", s.words.toLocaleString()], ["Characters", s.characters.toLocaleString()], ["Characters without spaces", s.charactersNoSpaces.toLocaleString()], ["Sentences", s.sentences.toLocaleString()], ["Paragraphs", s.paragraphs.toLocaleString()], ["Lines", s.lines.toLocaleString()], ["Reading time", mins(s.readingMinutes)], ["Speaking time", mins(s.speakingMinutes)]];
  const operation = useSettledOperation(s.charactersNoSpaces > 0 ? "success" : null);
  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium">Your text
        <textarea rows={10} className={`${inputClass} mt-1`} value={text} maxLength={MAX} onChange={(e) => { operation.change(); setText(e.target.value); }} />
      </label>
      <dl aria-label="Counts" className="grid grid-cols-2 gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-4">
        {items.map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      {top.length > 0 && <section aria-labelledby="top" className="rounded-2xl border bg-card p-4"><h2 id="top" className="font-semibold">Most used words</h2><p className="mt-1 text-sm wrap-anywhere">{top.map(([w, n]) => `${w} (${n})`).join(" · ")}</p></section>}
      <p className="text-xs text-muted-foreground">Counts characters as you see them (an emoji counts once) and words in any language your browser can segment. Reading time uses 238 words a minute and speaking time 140; individual speeds vary.</p>
    </div>
  );
}
