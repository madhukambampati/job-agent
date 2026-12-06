import { createFileRoute } from "@tanstack/react-router";
import PageTools from "@platform/pdf-tools/page-tools";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/duplicate-pdf-pages")({
  component: () => (
    <ToolPage id="duplicate-pdf-pages">
      <PageTools mode="duplicate" />
    </ToolPage>
  ),
});
