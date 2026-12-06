import { createFileRoute } from "@tanstack/react-router";
import StampPdf from "@platform/pdf-tools/stamp";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/bates-numbering")({
  component: () => (
    <ToolPage id="bates-numbering">
      <StampPdf mode="bates" />
    </ToolPage>
  ),
});
