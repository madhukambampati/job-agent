import { useId, useState, type ComponentType } from "react";
import { Button, DownloadButton, downloadFile, SendTo, useToolLocale, useToolText } from "@platform/ui";
import { ModelGate, type ModelsState } from "../components/ModelGate";
import { OCR_ENGINE, OCR_LANGS, type OcrLang } from "../models";
import type { OcrProgress, Reading } from "../ocr";

const LANG_ORDER: OcrLang[] = ["eng", "hin", "tel"];

export interface OcrRunProps {
  models: ModelsState;
  langs: OcrLang[];
  onFileSelection: (hasFiles: boolean) => void;
}

/** Allow clearing the last checkbox to switch languages, but never run or fetch without a selection. */
export function OcrSetup({ run: Run }: { run: ComponentType<OcrRunProps> }) {
  const tx = useToolText();
  const { locale } = useToolLocale();
  const hint = useId();
  const [langs, setLangs] = useState<OcrLang[]>(["eng"]);
  const [hasFiles, setHasFiles] = useState(false);
  const empty = langs.length === 0;

  function toggle(language: OcrLang, checked: boolean) {
    if (hasFiles && !window.confirm(tx("Change languages? This clears the current scan and unsaved edits. Your original files stay on this device."))) return;
    setHasFiles(false);
    setLangs(LANG_ORDER.filter(l => l === language ? checked : langs.includes(l)));
  }

  return (
    <div className="space-y-4">
      <fieldset className="min-w-0 space-y-1" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} aria-describedby={hint}>
        <legend className="text-sm font-medium">{tx("Languages in the document")}</legend>
        <div className="flex flex-wrap gap-x-5">
          {LANG_ORDER.map(l => (
            <label key={l} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={langs.includes(l)}
                aria-describedby={empty ? hint : undefined}
                onChange={e => toggle(l, e.target.checked)}
              />
              {tx(OCR_LANGS[l].label)}
            </label>
          ))}
        </div>
        {empty
          ? <p id={hint} role="alert" className="text-sm font-medium text-destructive">{tx("Select at least one language to continue.")}</p>
          : <p id={hint} className="text-sm text-muted-foreground">{tx("Select one or more languages. Extra languages can slow recognition and cause errors.")}</p>}
      </fieldset>
      {/* Changing packs must cancel the previous download and ignore stale model checks. */}
      {!empty && <ModelGate key={langs.join("+")} packs={[OCR_ENGINE, ...langs.map(l => OCR_LANGS[l])]}>
        {models => <Run models={models} langs={langs} onFileSelection={setHasFiles} />}
      </ModelGate>}
    </div>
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
            <DownloadButton result={r} disabled={!r.text.trim()} onClick={() => downloadFile(`${r.name.replace(/\.[^.]+$/, "")}.txt`, r.text)}>Download {r.name.replace(/\.[^.]+$/, "")}.txt</DownloadButton>
          </div>
          {r.text && <SendTo files={[new File([r.text], `${r.name.replace(/\.[^.]+$/, "")}.txt`, { type: "text/plain" })]} />}
        </div>
      ))}
      {results.length > 1 && <DownloadButton result={results} disabled={!results.some(r => r.text.trim())} variant="primary" onClick={() => downloadFile(allName, results.map((r) => `=== ${r.name} ===\n${r.text}`).join("\n\n"))}>Download all as {allName}</DownloadButton>}
      <p className="text-xs text-muted-foreground">Recognised by a machine: check names, numbers and dates before you rely on them.</p>
    </section>
  );
}
