import { createFileRoute } from "@tanstack/react-router";
import PdfText from "@platform/pdf-tools/text";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-word-counter")({
  component: () => (
    <ToolPage id="pdf-word-counter">
      <PdfText mode="words" />
    </ToolPage>
  ),
});
