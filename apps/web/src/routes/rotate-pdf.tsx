import { createFileRoute } from "@tanstack/react-router";
import PageTools from "@platform/pdf-tools/page-tools";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/rotate-pdf")({
  component: () => (
    <ToolPage id="rotate-pdf">
      <PageTools mode="rotate" />
    </ToolPage>
  ),
});
