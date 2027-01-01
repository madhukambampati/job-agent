import { beginToolOperation } from "@platform/core";
import { useState } from "react";
import { Button, inputClass } from "@platform/ui";
import { clean, convertCase, type CaseMode, type CleanOptions } from "./engine";

const CASES: [CaseMode, string][] = [["upper", "UPPER CASE"], ["lower", "lower case"], ["title", "Title Case"], ["sentence", "Sentence case"], ["camel", "camelCase"], ["snake", "snake_case"], ["kebab", "kebab-case"], ["alternating", "aLtErNaTiNg"]];
const OPTS: [keyof CleanOptions, string][] = [["trimLines", "Trim spaces at the start and end of lines"], ["collapseSpaces", "Collapse repeated spaces"], ["removeBlankLines", "Remove blank lines"], ["removeDuplicates", "Remove duplicate lines"], ["duplicatesIgnoreCase", "Duplicates ignore upper/lower case"], ["removeLineBreaks", "Join all lines into one"]];

/** Case conversion, duplicate-line removal, whitespace clean-up and line sorting. */
export default function TextCleaner() {
  const [text, setText] = useState("");
  const [o, setO] = useState<CleanOptions>({ trimLines: true, removeDuplicates: true, sort: "none" });
  const [msg, setMsg] = useState("");
  const apply = (mode?: CaseMode, label?: string) => {
    const operation = beginToolOperation();
    const result = mode ? { text: convertCase(text, mode), removed: 0 } : clean(text, o);
    setText(result.text);
    setMsg(mode ? `Converted to ${label}.` : o.removeDuplicates
      ? `Done. ${result.removed} duplicate line${result.removed === 1 ? "" : "s"} removed.` : "Done.");
    if (result.text && result.text !== text) operation.success();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(text); setMsg("Copied."); } catch { setMsg("Copying was blocked; select the text and copy it."); } };
  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium">Text
        <textarea rows={10} className={`${inputClass} mt-1 font-mono`} value={text} maxLength={2_000_000} onChange={(e) => setText(e.target.value)} />
      </label>
      <section aria-labelledby="case" className="space-y-2 rounded-2xl border bg-card p-4">
        <h2 id="case" className="font-semibold">Change case</h2>
        <div className="flex flex-wrap gap-2">{CASES.map(([m, l]) => <Button key={m} onClick={() => apply(m, l)} disabled={!text}>{l}</Button>)}</div>
      </section>
      <section aria-labelledby="lines" className="space-y-2 rounded-2xl border bg-card p-4">
        <h2 id="lines" className="font-semibold">Clean up lines</h2>
        <div className="grid gap-1 sm:grid-cols-2">
          {OPTS.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={!!o[k]} onChange={(e) => setO({ ...o, [k]: e.target.checked })} />{l}</label>)}
        </div>
        <label className="block max-w-xs text-xs font-medium text-muted-foreground">Sort lines
          <select className={inputClass} value={o.sort} onChange={(e) => setO({ ...o, sort: e.target.value as CleanOptions["sort"] })}>
            <option value="none">Keep order</option><option value="asc">A to Z</option><option value="desc">Z to A</option><option value="natural">Natural (2 before 10)</option><option value="length">Shortest first</option><option value="reverse">Reverse order</option>
          </select>
        </label>
        <div className="flex gap-2"><Button variant="primary" onClick={() => apply()} disabled={!text}>Clean up</Button><Button onClick={() => void copy()} disabled={!text}>Copy</Button></div>
      </section>
      <p role="status" className="text-sm">{msg}</p>
    </div>
  );
}
