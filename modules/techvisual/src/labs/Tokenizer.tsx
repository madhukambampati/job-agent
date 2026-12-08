import { useMemo, useState } from "react";
import { tokenize, trainBpe, TOY_CORPUS } from "../engine";

const HUES = [210, 150, 30, 280, 0, 100, 330, 190];

/** A toy byte-pair-encoding tokenizer trained on a tiny built-in text. */
export default function Tokenizer() {
  const [merges, setMerges] = useState(30);
  const [text, setText] = useState("the reader reads tokens");
  const bpe = useMemo(() => trainBpe(TOY_CORPUS, merges), [merges]);
  const tokens = useMemo(() => tokenize(bpe, text), [bpe, text]);
  return (
    <div className="space-y-3">
      <section aria-label="Tokenizer" className="space-y-3 rounded-2xl border bg-card p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-400">Toy model: real language models learn tens of thousands of tokens from huge text collections, so their splits and counts differ.</p>
        <label className="block text-xs font-medium text-muted-foreground">Text to tokenize
          <textarea className="mt-1 h-20 w-full rounded-lg border bg-background p-2 text-sm" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
        </label>
        <label className="block text-xs font-medium text-muted-foreground">Merges learned: {bpe.merges.length}
          <input type="range" min={0} max={30} value={merges} onChange={(e) => setMerges(Number(e.target.value))} className="block w-full" />
        </label>
        <p className="text-sm" aria-live="polite">{tokens.length} token{tokens.length === 1 ? "" : "s"} for {text.length} characters</p>
        <ol aria-label="Tokens" className="flex flex-wrap gap-1">
          {tokens.map((t, i) => (
            <li key={i} className="rounded border px-1.5 py-0.5 font-mono text-sm" style={{ background: `hsl(${HUES[t.word % HUES.length]} 80% 92%)`, color: "#0f172a", marginLeft: i > 0 && tokens[i - 1].word !== t.word ? "0.6rem" : undefined }}>
              {t.text}<sub className="ms-0.5 text-[10px] text-slate-600">{t.id}</sub>
            </li>
          ))}
        </ol>
      </section>
      <details className="rounded-2xl border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-semibold">The training text and the merges</summary>
        <p className="mt-2 text-muted-foreground">{TOY_CORPUS}</p>
        <ol className="mt-2 flex flex-wrap gap-2 font-mono text-xs">{bpe.merges.map(([a, b], i) => <li key={i}>{i + 1}. {a.replace("</w>", "_")}+{b.replace("</w>", "_")}</li>)}</ol>
        <p className="mt-2 text-xs text-muted-foreground">"_" marks the end of a word.</p>
      </details>
    </div>
  );
}
