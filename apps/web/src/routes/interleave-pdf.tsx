import { createFileRoute } from "@tanstack/react-router";
import PageTools from "@platform/pdf-tools/page-tools";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/interleave-pdf")({
  component: () => (
    <ToolPage id="interleave-pdf">
      <PageTools mode="interleave" />
    </ToolPage>
  ),
});
