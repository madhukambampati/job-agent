import { createFileRoute } from "@tanstack/react-router";
import SplitPdf from "@platform/pdf-tools/split";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/split-pdf")({
  component: () => (
    <ToolPage id="split-pdf">
      <SplitPdf />
    </ToolPage>
  ),
});
