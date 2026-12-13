import { Info } from "lucide-react";
import { ToolText } from "@platform/ui";
import { safeguard } from "./safeguards";

const headings = new Map([
  ["learning-academy", "About completion certificates"],
  ["certificate-decoder", "Certificate limits"],
  ["sign-pdf", "Before you sign"],
  ["invoice-generator", "Before you send an invoice"],
  ["careers", "How to read match scores"],
  ...["ai-models", "image-to-text", "pdf-ocr"].map(id => [id, "Download size and data charges"] as const),
]);

export function SafetyNotice({ id, parent }: { id: string; parent?: string }) {
  const message = safeguard(id, parent);
  if (!message) return null;
  const title = headings.get(id) ?? (parent && headings.get(parent));
  return <div role="note" data-safeguard={id} className="no-print mb-4 flex items-start gap-3 rounded-2xl border border-primary/20 bg-accent px-4 py-3 text-sm leading-relaxed text-accent-foreground">
    <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
    <div className="min-w-0 max-w-4xl">{title && <strong className="mb-0.5 block"><ToolText text={title}/></strong>}
      <p className="text-foreground"><ToolText text={message}/></p>
    </div>
  </div>;
}
