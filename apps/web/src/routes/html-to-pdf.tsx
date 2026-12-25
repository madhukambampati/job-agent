import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/html-to-pdf")({
  component: () => (
    <ToolPage id="html-to-pdf">
      <Tool kind="html" />
    </ToolPage>
  ),
});
