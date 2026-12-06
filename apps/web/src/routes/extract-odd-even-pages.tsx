import { createFileRoute } from "@tanstack/react-router";
import PageTools from "@platform/pdf-tools/page-tools";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/extract-odd-even-pages")({
  component: () => (
    <ToolPage id="extract-odd-even-pages">
      <PageTools mode="odd-even" />
    </ToolPage>
  ),
});
