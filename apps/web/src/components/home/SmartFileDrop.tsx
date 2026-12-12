import { ToolText } from "@platform/ui";
import { useRef, useState } from "react";
import { ArrowRight, FilePlus2, Upload, X } from "lucide-react";
import { sendFiles, targetsFor } from "@platform/core";
import { useLocale, useT } from "@/i18n";
import type { FileGroup, SmartFile } from "@/lib/smart-files";

const priority = ["/merge-pdf", "/compress-pdf", "/split-pdf", "/organize-pdf", "/pdf-to-images", "/sign-pdf", "/redact-pdf", "/pdf-ocr", "/pdf-watermark-remover", "/image-converter", "/image-compressor", "/image-resizer", "/image-cropper", "/photo-studio", "/collage-maker", "/scan-document", "/images-to-pdf", "/image-metadata", "/passport-photo", "/image-to-text", "/image-watermark-remover", "/trim-video", "/compress-video", "/mov-to-mp4", "/mp4-to-webm", "/webm-to-mp4", "/merge-videos", "/crop-video", "/video-studio", "/extract-audio-from-video", "/audio-converter", "/audio-studio", "/json-formatter", "/json-to-csv", "/csv-to-json", "/txt-to-pdf", "/word-frequency"];
const actionClass = "inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2 text-start text-sm font-medium hover:border-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary";

export function SmartFileDrop() {
  const t = useT();
  const { locale } = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const [files, setFiles] = useState<SmartFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [message, setMessage] = useState("");
  const [groups, setGroups] = useState<[FileGroup, SmartFile[]][]>([]);
  const choose = async (incoming: File[]) => {
    if (!incoming.length) return;
    const id = ++generation.current;
    setBusy(true); setMessage(""); setFiles([]); setGroups([]);
    try {
      const { identifyFile, groupFiles, MAX_DISCOVERY_FILES } = await import("@/lib/smart-files");
      const found: SmartFile[] = [];
      // Bound header reads and memory pressure rather than reading every selected file at once.
      for (const file of incoming.slice(0, MAX_DISCOVERY_FILES)) found.push(await identifyFile(file));
      if (id !== generation.current) return;
      setFiles(found); setGroups(groupFiles(found));
      if (incoming.length > MAX_DISCOVERY_FILES) setMessage(t("drop.limit", { count: MAX_DISCOVERY_FILES }));
    } catch { if (id === generation.current) setMessage(t("drop.failed")); }
    finally { if (id === generation.current) setBusy(false); }
  };
  const open = (route: string, selected: File[]) => {
    if (!sendFiles(route, selected, t("drop.from"))) setMessage(t("drop.failed"));
  };
  const suggestions = (selected: SmartFile[]) => {
    const usable = selected.filter(f => !f.issue);
    if (!usable.length || usable.length !== selected.length) return null;
    const handed = usable.map(f => f.file);
    const targets = targetsFor(handed).filter(a => selected.every(f => f.group === "archive" || f.group === "unknown") ? a.route === "/file-inspector" : priority.includes(a.route)).sort((a, b) => priority.indexOf(a.route) - priority.indexOf(b.route));
    const canScan = handed.length <= 20 && handed.reduce((sum, f) => sum + f.size, 0) <= 100_000_000 &&
      handed.every(f => /^image\/(jpeg|png|webp|heic|heif|avif|gif|bmp|tiff)$/.test(f.type));
    const compatible = targets.filter(a => a.route === "/scan-document" ? canScan : a.route === "/json-formatter" ? selected.every(f => f.dataFormat === "json" || f.dataFormat === "json-array") : a.route === "/json-to-csv" ? selected.every(f => f.dataFormat === "json-array") : a.route === "/csv-to-json" ? selected.every(f => f.dataFormat === "csv") : true);
    if (!compatible.length) return <p className="text-sm text-muted-foreground">{t("drop.noActions")}</p>;
    return <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{compatible.map(a => <li key={a.route}><button type="button" className={`${actionClass} w-full`} onClick={() => open(a.route, handed)}><ToolText text={a.name} /><ArrowRight aria-hidden className="size-4 shrink-0" /></button></li>)}</ul>;
  };
  const size = (bytes: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1, style: "unit", unit: bytes < 1_000_000 ? "kilobyte" : "megabyte", unitDisplay: "short" }).format(bytes / (bytes < 1_000_000 ? 1000 : 1_000_000));
  return <section aria-labelledby="file-drop-heading" className="space-y-4">
    <div onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); void choose([...e.dataTransfer.files]); }} className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors sm:p-7 ${over ? "border-primary bg-accent" : "border-input bg-card"}`}>
      <span aria-hidden className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground"><FilePlus2 className="size-6" /></span>
      <h2 id="file-drop-heading" className="mt-3 text-xl font-semibold">{t("drop.title")}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">{t("drop.body")}</p>
      <input ref={input} type="file" multiple aria-label={t("drop.choose")} className="sr-only" tabIndex={-1} onChange={e => { void choose([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2 font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"><Upload aria-hidden className="size-4" />{t(busy ? "drop.reading" : "drop.choose")}</button>
      <p className="mt-3 text-xs text-muted-foreground">{t("drop.private")}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t("drop.memory")}</p>
    </div>
    <p role="status" className="text-sm text-muted-foreground">{busy ? t("drop.reading") : message || (files.length ? t("drop.selected", { count: files.length }) : "")}</p>
    {files.length > 0 && <section aria-labelledby="file-actions-heading" className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2"><h3 id="file-actions-heading" className="text-lg font-semibold">{t("drop.actions")}</h3><button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm hover:bg-accent" onClick={() => { generation.current++; setFiles([]); setGroups([]); setMessage(""); setBusy(false); }}><X aria-hidden className="size-4" />{t("drop.clear")}</button></div>
      {groups.length > 1 && <p className="text-sm text-muted-foreground">{t("drop.mixed")}</p>}
      {groups.map(([kind, selected]) => <section key={kind} aria-label={t(`drop.kind.${kind}`)} className="space-y-3 border-t pt-4">
        <h4 className="font-semibold">{t(`drop.kind.${kind}`)}</h4>
        <ul className="space-y-2">{selected.map((item, index) => <li key={index} className="min-w-0 text-sm"><p className="break-all font-medium">{item.file.name}</p><p className="text-xs text-muted-foreground">{size(item.file.size)} · {item.format || t("drop.kind.unknown")}</p>{item.mismatch && <p className="text-xs text-muted-foreground">{t("drop.mismatch")}</p>}{item.issue && <p className="text-sm text-destructive">{t(`drop.issue.${item.issue}`)}</p>}</li>)}</ul>
        {(kind === "archive" || kind === "unknown") && <p className="text-sm text-muted-foreground">{t("drop.unsupported")}</p>}
        <>
          {suggestions(selected)}
          {selected.length > 1 && <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{t("drop.individual")}</summary><div className="mt-3 space-y-4">{selected.map((file, i) => <section key={i} className="space-y-2"><h5 className="break-all text-sm font-medium">{file.file.name}</h5>{suggestions([file])}</section>)}</div></details>}
        </>
      </section>)}
      <p className="text-xs text-muted-foreground">{t("drop.validation")}</p>
    </section>}
  </section>;
}
