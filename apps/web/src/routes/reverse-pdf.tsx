import { createFileRoute } from "@tanstack/react-router";
import PageTools from "@platform/pdf-tools/page-tools";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/reverse-pdf")({
  component: () => (
    <ToolPage id="reverse-pdf">
      <PageTools mode="reverse" />
    </ToolPage>
  ),
});
