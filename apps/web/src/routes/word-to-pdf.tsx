import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/word-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/word-to-pdf")({
  component: () => (
    <ToolPage id="word-to-pdf">
      <Tool />
    </ToolPage>
  ),
});
