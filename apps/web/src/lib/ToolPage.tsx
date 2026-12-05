import type { ReactNode } from "react";
import { Limitations, ToolHeader } from "@platform/ui";
import { toolById, usePageTitle } from "@/lib/site";

/** Standard frame for a tool route: title, privacy note, the tool, known limitations. */
export function ToolPage({ id, children }: { id: string; children: ReactNode }) {
  const tool = toolById(id);
  usePageTitle(tool.name);
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="no-print"><ToolHeader title={tool.name} description={tool.description} /></div>
      {children}
      <div className="no-print"><Limitations items={tool.knownLimitations} /></div>
    </div>
  );
}
