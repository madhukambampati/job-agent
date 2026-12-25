import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/markdown-to-pdf")({
  component: () => (
    <ToolPage id="markdown-to-pdf">
      <Tool kind="markdown" />
    </ToolPage>
  ),
});
