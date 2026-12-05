import { createFileRoute } from "@tanstack/react-router";
import MergePdf from "@platform/pdf-tools/merge";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/merge-pdf")({
  component: () => (
    <ToolPage id="merge-pdf">
      <MergePdf />
    </ToolPage>
  ),
});
