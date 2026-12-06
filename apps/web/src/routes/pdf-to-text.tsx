import { createFileRoute } from "@tanstack/react-router";
import PdfText from "@platform/pdf-tools/text";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-to-text")({
  component: () => (
    <ToolPage id="pdf-to-text">
      <PdfText mode="text" />
    </ToolPage>
  ),
});
