import { createFileRoute } from "@tanstack/react-router";
import PageTools from "@platform/pdf-tools/page-tools";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/delete-pdf-pages")({
  component: () => (
    <ToolPage id="delete-pdf-pages">
      <PageTools mode="delete" />
    </ToolPage>
  ),
});
