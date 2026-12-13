import { Pause, Play } from "lucide-react";
import { ActionIcon } from "../ActionIcon";
import { ToolText } from "@platform/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { availableTools } from "@platform/core";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { registry } from "@/lib/site";

const ROWS = [
  ["merge-pdf", "image-converter", "invoice-generator", "photo-studio", "compress-pdf", "collage-maker", "passport-photo", "trim-video"],
  ["design-studio", "emi-calculator", "compress-video", "image-resizer", "image-to-text", "audio-studio", "bill-splitter", "csv-to-json"],
];
const EXAMPLES: { id: string; kind: string; body: MessageKey; input: string; setting: string; output: string }[] = [
  { id: "merge-pdf", kind: "merge", body: "motion.pdfBody", input: "PDF · 2", setting: "PDF · 1", output: "PDF · 3" },
  { id: "image-compressor", kind: "compress", body: "motion.imageBody", input: "BMP", setting: "14,454 B", output: "WebP · 668 B" },
  { id: "invoice-generator", kind: "invoice", body: "motion.invoiceBody", input: "2 × 25", setting: "3 × 10", output: "USD 80" },
  { id: "passport-photo", kind: "portrait", body: "motion.passportBody", input: "", setting: "", output: "" },
  { id: "trim-video", kind: "video", body: "motion.videoBody", input: "0:00–0:05", setting: "0:01–0:04", output: "0:03" },
  { id: "emi-calculator", kind: "emi", body: "motion.emiBody", input: "₹100,000", setting: "12% · 12 mo", output: "₹8,884.88 / mo" },
  { id: "csv-to-json", kind: "csv", body: "motion.csvBody", input: "code", setting: "001", output: '{"code":"001"}' },
  { id: "design-studio", kind: "design", body: "motion.designBody", input: "Aa", setting: "▰", output: "HELLO" },
];

export default function Discovery() {
  const t = useT(), { locale } = useLocale();
  const root = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  const tools = useMemo(() => availableTools(registry), []);
  const count = tools.filter(x => !x.variantOf).length;
  const numbers = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const byId = useMemo(() => new Map(tools.map(x => [x.id, x])), [tools]);
  useEffect(() => {
    let cancelled = false, dispose: (() => void) | undefined;
    void import("./discovery-motion").then(({ startDiscoveryMotion }) => { if (!cancelled && root.current) dispose = startDiscoveryMotion(root.current); }).catch(() => { if (!cancelled) { if (root.current) root.current.dataset.reduced = "true"; } });
    return () => { cancelled = true; dispose?.(); };
  }, []);
  return <section ref={root} aria-labelledby="discovery-heading" className="motion-discovery space-y-4" data-paused={paused} data-hidden="false" data-reduced="false" onTouchStart={e => { if ((e.target as Element).closest(".marquee-row")) setPaused(true); }}>
    <div className="flex items-center justify-between gap-3">
      <div><h2 id="discovery-heading" className="text-2xl font-semibold">{t("motion.title")}</h2><p data-tool-counter data-motion-item data-visible="false" className="mt-1 min-h-5 text-sm tabular-nums text-muted-foreground">{t("motion.inventory", { count: numbers.format(count) })}</p></div>
      <button type="button" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border bg-card px-3 sm:px-4 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? <Play aria-hidden className="size-4 text-primary" /> : <Pause aria-hidden className="size-4 text-primary" />}<span className="max-sm:sr-only">{t(paused ? "motion.resume" : "motion.pause")}</span></button>
    </div>
    <div className="space-y-2" aria-label={t("motion.tools")}>
      {ROWS.map((ids, row) => <div key={row} className={`marquee-row marquee-${row}`} data-motion-item data-visible="false" dir="ltr" onFocusCapture={e => {
        const target = e.target;
        e.currentTarget.dataset.keyboard = "true";
        requestAnimationFrame(() => target.scrollIntoView({ block: "nearest", inline: "nearest" }));
      }} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) delete e.currentTarget.dataset.keyboard; }}>
        <div className="marquee-track">{[false, true].map(copy => <ul key={String(copy)} aria-hidden={copy || undefined} className={`marquee-group ${copy ? "marquee-copy" : ""}`}>{ids.flatMap(id => byId.get(id) ?? []).map(tool => <li key={tool.id}><Link to={tool.route} tabIndex={copy ? -1 : undefined} className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium shadow-sm hover:border-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"><span className="text-primary"><ActionIcon id={tool.id} /></span><ToolText text={tool.name} /></Link></li>)}</ul>)}</div>
      </div>)}
    </div>
    <details className="rounded-xl border bg-card p-3"><summary className="cursor-pointer py-1 text-sm font-semibold text-primary">{t("motion.showExamples")}</summary>
    <p className="my-3 text-xs text-muted-foreground">{t("motion.exampleNote")}</p>
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{EXAMPLES.flatMap(sample => { const tool = byId.get(sample.id); return tool ? [{ ...sample, tool }] : []; }).map(sample => <li key={sample.id} data-motion-item data-visible="false">
      <Link to={sample.tool.route} className="group block h-full rounded-2xl border bg-card p-4 shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary">
        <div aria-hidden className={`demo-art demo-${sample.kind}`}>
          {sample.kind === "portrait" ? <div className="demo-crop"><svg viewBox="0 0 80 100"><circle cx="40" cy="32" r="17" fill="currentColor" /><path d="M8 100V85a32 32 0 0 1 64 0v15" fill="currentColor" /></svg></div> : <>
            <span className="demo-input demo-input-a">{sample.input}</span><span className="demo-input demo-input-b">{sample.setting}</span><span className="demo-output">{sample.output}</span>
          </>}
          {sample.kind === "video" && <div className="demo-timeline"><i /><i /><i /><i /><i /><span className="demo-trim" /></div>}
        </div>
        <h3 className="mt-3 text-sm font-semibold group-hover:text-primary"><ToolText text={sample.tool.name} /></h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t(sample.body)}</p>
      </Link>
    </li>)}</ul></details>
  </section>;
}
