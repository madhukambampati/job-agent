import { createFileRoute } from "@tanstack/react-router";
import PdfText from "@platform/pdf-tools/text";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-to-html")({
  component: () => (
    <ToolPage id="pdf-to-html">
      <PdfText mode="html" />
    </ToolPage>
  ),
});
