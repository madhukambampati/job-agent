import { useState } from "react";
import { Button, downloadFile, SendTo, useToolText } from "@platform/ui";
import { OCR_LANGS, type OcrLang } from "../models";
import type { OcrProgress, Reading } from "../ocr";

export const LANG_ORDER: OcrLang[] = ["eng", "hin", "tel"];

/** Language checkboxes. At least one stays ticked. */
export function LangPicker({ value, onChange, disabled }: { value: OcrLang[]; onChange: (v: OcrLang[]) => void; disabled?: boolean }) {
  return (
    <fieldset className="space-y-1" disabled={disabled}>
      <legend className="text-sm font-medium">Languages in the document</legend>
      <div className="flex flex-wrap gap-4">
        {LANG_ORDER.map((l) => (
          <label key={l} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={value.includes(l)}
              onChange={(e) => {
                const next = e.target.checked ? LANG_ORDER.filter((x) => x === l || value.includes(x)) : value.filter((x) => x !== l);
                if (next.length) onChange(next);
              }}
            />
            {OCR_LANGS[l].label}
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Tick only the languages that appear: each extra one is slower and can add mistakes.</p>
    </fieldset>
  );
}

export function OcrStatus({ progress, onCancel }: { progress: (OcrProgress & { label?: string }) | null; onCancel: () => void }) {
  if (!progress) return null;
  return (
    <div className="space-y-2">
      <progress className="w-full" max={1} value={progress.progress} aria-label="Recognition progress" />
      <p className="text-sm" aria-live="polite">{progress.label ? `${progress.label}: ` : ""}{progress.status}… {Math.round(progress.progress * 100)}%</p>
      <Button onClick={onCancel}>Stop</Button>
    </div>
  );
}

export interface TextResult {
  name: string;
  text: string;
  confidence: number;
  note?: string;
  readings?: Reading[];
}

export function TextResults({ results, allName }: { results: TextResult[]; allName: string }) {
  if (!results.length) return null;
  return <ReviewedText originals={results} allName={allName} />;
}

// Unmounting after a reset drops drafts. Keep corrections to earlier files as a batch grows.
function ReviewedText({ originals, allName }: { originals: TextResult[]; allName: string }) {
  const tx = useToolText();
  const [edits, setEdits] = useState(new Map<TextResult, string>());
  const [notice, setNotice] = useState("");
  const results = originals.map(r => ({ ...r, text: edits.get(r) ?? r.text }));
  const change = (index: number, text: string) => {
    const original = originals[index]!;
    setNotice("");
    setEdits(previous => {
      const next = new Map(previous);
      if (text === original.text) next.delete(original);
      else next.set(original, text);
      return next;
    });
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setNotice(tx("Copied")); }
    catch { setNotice(tx("Select the text and use your device’s Copy command.")); }
  };
  return (
    <section aria-label="Result" className="space-y-4 rounded-2xl border bg-card p-4">
      <p className="text-sm">{tx("Check the text and correct any mistakes here before downloading. Confidence describes the original scan.")}</p>
      <p role="status" className="text-sm">{notice}</p>
      {results.map((r, i) => (
        <div key={i} className="space-y-2">
          <h3 className="font-medium">{r.name}</h3>
          <p className="text-sm text-muted-foreground">
            {r.note ?? (originals[i]!.text ? `Average confidence ${r.confidence}%.${r.confidence < 70 ? " Low: check the text carefully, or try a sharper, straighter scan." : ""}` : "No text was found.")}
          </p>
          {r.readings?.length && !edits.has(originals[i]!) ? (
            <form className="space-y-2 rounded-xl border p-3" onSubmit={event => {
              event.preventDefault();
              const picks = new FormData(event.currentTarget);
              let revised = r.text;
              for (const item of [...r.readings!].reverse()) {
                if (picks.has(String(item.start))) revised = revised.slice(0,item.start) + item.alternative + revised.slice(item.start + item.word.length);
              }
              change(i, revised);
              setNotice(revised === r.text ? "Select a suggestion first." : "Selected readings applied. Check the edited text below.");
            }}>
              <fieldset className="space-y-2">
                <legend className="font-medium">Review uncertain words</legend>
                <p className="text-sm">Compare each crop with the two readings. Check only changes you want. Both readings can be wrong.</p>
                {r.readings.map(({start, word, alternative, sample}) => <label key={start} className="flex min-h-11 flex-wrap items-center gap-3">
                  <canvas aria-hidden="true" width={sample.width} height={sample.height} className="max-w-full rounded border" ref={node => { node?.getContext("2d")?.putImageData(sample,0,0); }} />
                  <input type="checkbox" name={String(start)} />
                  <span>Replace <bdi lang="te">{word}</bdi> with <bdi lang="te">{alternative}</bdi></span>
                </label>)}
              </fieldset>
              <Button type="submit">Apply selected readings</Button>
            </form>
          ) : null}
          <label className="sr-only" htmlFor={`ocr-${i}`}>Text from {r.name}</label>
          <textarea id={`ocr-${i}`} autoComplete="off" spellCheck={false} dir="auto" onChange={e => change(i, e.target.value)} rows={Math.min(14, Math.max(4, r.text.split("\n").length + 1))} className="w-full rounded-lg border bg-background p-2 font-mono text-sm" value={r.text} />
          <div className="flex flex-wrap gap-2">
            {edits.has(originals[i]!) && <Button onClick={() => change(i, originals[i]!.text)}>{tx("Restore recognised text")}</Button>}
            <Button disabled={!r.text.trim()} onClick={() => void copy(r.text)}>Copy text</Button>
            <Button disabled={!r.text.trim()} onClick={() => downloadFile(`${r.name.replace(/\.[^.]+$/, "")}.txt`, r.text)}>Download {r.name.replace(/\.[^.]+$/, "")}.txt</Button>
          </div>
          {r.text && <SendTo files={[new File([r.text], `${r.name.replace(/\.[^.]+$/, "")}.txt`, { type: "text/plain" })]} />}
        </div>
      ))}
      {results.length > 1 && <Button disabled={!results.some(r => r.text.trim())} variant="primary" onClick={() => downloadFile(allName, results.map((r) => `=== ${r.name} ===\n${r.text}`).join("\n\n"))}>Download all as {allName}</Button>}
      <p className="text-xs text-muted-foreground">Recognised by a machine: check names, numbers and dates before you rely on them.</p>
    </section>
  );
}
