import { createFileRoute } from "@tanstack/react-router";
import StampPdf from "@platform/pdf-tools/stamp";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/add-date-to-pdf")({
  component: () => (
    <ToolPage id="add-date-to-pdf">
      <StampPdf mode="date" />
    </ToolPage>
  ),
});
